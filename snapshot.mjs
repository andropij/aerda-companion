import {schema} from './db.mjs';

// The order preserves foreign keys. SQL identifiers never come from a backup.
export const tables = {
  users: ['id','name','role','password','active'],
  sessions: ['hash','user_id','csrf','expires'],
  invites: ['hash','label','expires','used'],
  characters: ['id','owner','state','version','allowed','undo','undo_version'],
  character_groups: ['id','gm_id','name','name_key','version'],
  character_group_members: ['gm_id','character_id','group_id'],
  tabletop_rooms: ['id','gm_id','group_id','name','state','version'],
  tabletop_assets: ['id','room_id','object_key','bytes','width','height'],
  tabletop_library: ['id','owner_id','kind','name','folder','object_key','bytes','metadata','status'],
  notes: ['id','title','category','source','path','body','shared'],
  grants: ['note_id','user_id'],
  feedback: ['id','user_id','kind','body','time'],
  settings: ['key','value']
};

export async function snapshot(db) {
  return db.transaction(async () => {
    const data = {};
    for (const [table, columns] of Object.entries(tables)) data[table] = await db.all(`SELECT ${columns.join(',')} FROM ${table}`);
    return {format:'aerda-database-1', created:new Date().toISOString(), tables:data};
  }, {write:false});
}

export async function restore(db, data) {
  if(data?.format==='aerda-database-1'&&data.tables&&!('tabletop_library' in data.tables))data={...data,tables:{...data.tables,tabletop_library:[]}};
  if(data?.format==='aerda-database-1'&&data.tables&&!('tabletop_rooms' in data.tables)&&!('tabletop_assets' in data.tables))data={...data,tables:{...data.tables,tabletop_rooms:[],tabletop_assets:[]}};
  // Pre-group backups remain restorable into an empty database.
  if(data?.format==='aerda-database-1'&&data.tables&&!('character_groups' in data.tables)&&!('character_group_members' in data.tables))data={...data,tables:{...data.tables,character_groups:[],character_group_members:[]}};
  if (data?.format !== 'aerda-database-1' || !data.tables ||
      Object.keys(data.tables).sort().join() !== Object.keys(tables).sort().join()) throw Error('Неверный формат полной копии.');
  for (const [table, columns] of Object.entries(tables)) {
    if (!Array.isArray(data.tables[table])) throw Error('Неверный формат таблицы.');
    for (const row of data.tables[table]) {
      if (!row || typeof row !== 'object' || Object.keys(row).sort().join() !== [...columns].sort().join()) throw Error('Неверный формат строки.');
    }
  }
  await db.transaction(async () => {
    await db.exec(schema);
    for (const table of Object.keys(tables)) {
      if (Number((await db.get(`SELECT count(*) n FROM ${table}`)).n)) throw Error('Восстановление возможно только в пустую базу. Существующие данные сохранены.');
    }
    for (const [table, columns] of Object.entries(tables)) {
      for (const row of data.tables[table]) await db.run(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`, ...columns.map(c=>row[c]));
    }
  });
}
