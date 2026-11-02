import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {S3Client,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {openDatabase,schema} from '../db.mjs';
import {createTabletop} from '../tabletop.mjs';

// Opt-in only on preview infrastructure. Own ephemeral object, never campaign files.
test('private map storage: JPEG upload, exact download, hidden asset ACL and cleanup', {skip:process.env.AERDA_VERIFY_MAP_STORAGE!=='1',timeout:60000},async()=>{
 assert.ok(process.env.AWS_ENDPOINT_URL_S3?.includes('br-lively-poetry-b8i9ht0q.'),'Storage probe must use the isolated preview branch');
 const db=await openDatabase({filename:':memory:'});const client=new S3Client({region:process.env.AWS_REGION,endpoint:process.env.AWS_ENDPOINT_URL_S3,forcePathStyle:true,credentials:{accessKeyId:process.env.AWS_ACCESS_KEY_ID,secretAccessKey:process.env.AWS_SECRET_ACCESS_KEY},maxAttempts:1});let objectKey,tt;
 try{
  await db.exec(schema);await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)','gm','QA','gm','unused');await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)','outsider','QA','player','unused');
  tt=createTabletop(db);const u={id:'gm',role:'gm'},r=await db.transaction(()=>tt.api(u,'/api/tabletop/rooms','POST',{name:'Disposable map probe'}));
  const bytes=await readFile(new URL('../docs/qa/remaining-classes-390.jpg',import.meta.url));
  const asset=await tt.upload(u,r.id,bytes);objectKey=(await db.get('SELECT object_key FROM tabletop_assets WHERE id=?',asset.id)).object_key;
  assert.deepEqual(Buffer.from(await tt.asset(u,asset.id)),bytes);
  await assert.rejects(tt.asset({id:'outsider',role:'player'},asset.id),e=>e.status===404);
  await assert.rejects(tt.upload({id:'outsider',role:'player'},r.id,bytes),e=>e.status===404);
 }finally{
  if(objectKey)await client.send(new DeleteObjectCommand({Bucket:process.env.AERDA_MAP_BUCKET,Key:objectKey}));
  tt?.close();client.destroy();await db.close();
 }
});
