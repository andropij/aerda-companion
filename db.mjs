import {AsyncLocalStorage} from 'node:async_hooks';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import pg from 'pg';
import {tabletopSchema} from './tabletop.mjs';

// Serialize writes for this small campaign, including across server instances.
// Every transaction uses one connection; responses are sent only after COMMIT.
const WRITE_LOCK = 1979042024;
export function postgresOptions(connectionString) {
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw Error('Нужен PostgreSQL DATABASE_URL.');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) url.searchParams.delete(key);
  return {connectionString: url.href, ssl: local ? false : {rejectUnauthorized: true},
    enableChannelBinding: true, max: 4, idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 20000, statement_timeout: 15000};
}

export async function openDatabase({url, filename}) {
  const context = new AsyncLocalStorage();
  let sqlite, pool, queue = Promise.resolve();
  if (url) {
    pool = new pg.Pool(postgresOptions(url));
    pool.on('error', () => console.error('Соединение с PostgreSQL прервано; следующий запрос подключится снова.'));
  } else {
    mkdirSync(dirname(filename), {recursive: true, mode: 0o700});
    const {DatabaseSync} = await import('node:sqlite');
    sqlite = new DatabaseSync(filename);
    sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  }
  const exclusive = fn => {
    const result = queue.then(fn);
    queue = result.catch(() => {});
    return result;
  };
  async function query(sql, params = [], mode = 'run') {
    const active = context.getStore();
    if (pool) {
      let n = 0;
      // Only application-owned SQL uses this adapter; values are always parameters.
      const result = await (active || pool).query(sql.replace(/\?/g, () => '$' + ++n), params);
      return mode === 'all' ? result.rows : mode === 'get' ? result.rows[0] : {changes: result.rowCount};
    }
    const execute = () => {
      if (mode === 'exec') return sqlite.exec(sql);
      const statement = sqlite.prepare(sql);
      return statement[mode](...params);
    };
    return active ? execute() : exclusive(execute);
  }
  return {
    kind: pool ? 'postgres' : 'sqlite',
    get: (sql, ...params) => query(sql, params, 'get'),
    all: (sql, ...params) => query(sql, params, 'all'),
    run: (sql, ...params) => query(sql, params),
    exec: sql => query(sql, [], 'exec'),
    async transaction(fn, {write = true} = {}) {
      if (context.getStore()) return fn();
      if (pool) {
        const client = await pool.connect();
        try {
          await client.query(write ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
          if (write) await client.query('SELECT pg_advisory_xact_lock($1)', [WRITE_LOCK]);
          const result = await context.run(client, fn);
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK').catch(() => {});
          throw error;
        } finally { client.release(); }
      }
      return exclusive(async () => {
        sqlite.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
        try {
          const result = await context.run(sqlite, fn);
          sqlite.exec('COMMIT');
          return result;
        } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
      });
    },
    close: async () => { if (pool) await pool.end(); else { await queue; sqlite.close(); } }
  };
}

export const schema = `
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,role TEXT NOT NULL,password TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),csrf TEXT,expires BIGINT);
CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY,label TEXT,expires BIGINT,used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS characters(id TEXT PRIMARY KEY,owner TEXT REFERENCES users(id),state TEXT NOT NULL,version INTEGER DEFAULT 1,allowed INTEGER DEFAULT 1,undo TEXT,undo_version INTEGER);
CREATE TABLE IF NOT EXISTS character_groups(id TEXT PRIMARY KEY,gm_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,name_key TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,UNIQUE(gm_id,name_key),UNIQUE(id,gm_id));
CREATE TABLE IF NOT EXISTS character_group_members(gm_id TEXT NOT NULL REFERENCES users(id),character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,group_id TEXT NOT NULL,PRIMARY KEY(gm_id,character_id),FOREIGN KEY(group_id,gm_id) REFERENCES character_groups(id,gm_id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS group_members_group_idx ON character_group_members(group_id);
CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,title TEXT,category TEXT,source TEXT DEFAULT '',path TEXT DEFAULT '',body TEXT DEFAULT '',shared INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS grants(note_id TEXT REFERENCES notes(id),user_id TEXT REFERENCES users(id),PRIMARY KEY(note_id,user_id));
CREATE TABLE IF NOT EXISTS feedback(id TEXT PRIMARY KEY,user_id TEXT,kind TEXT,body TEXT,time TEXT);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS characters_owner_idx ON characters(owner);
${tabletopSchema}
`;
