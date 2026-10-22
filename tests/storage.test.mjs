import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {postgresOptions} from '../db.mjs';

test('hosted startup refuses ephemeral storage; remote TLS stays verified',()=>{
  const result=spawnSync(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),timeout:5000,
    env:{...process.env,DATABASE_URL:'',DATABASE_URL_UNPOOLED:'',RENDER:'true'}});
  assert.equal(result.status,1);
  assert.match(result.stderr.toString(),/DATABASE_URL/);
  const options=postgresOptions('postgresql://example:example@db.invalid/test?sslmode=no-verify');
  assert.deepEqual(options.ssl,{rejectUnauthorized:true});
  assert.equal(new URL(options.connectionString).searchParams.has('sslmode'),false);
});
