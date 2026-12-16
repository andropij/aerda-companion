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

test('master library S3: streamed map, exact private tile ranges and transparent token', {skip:process.env.AERDA_VERIFY_MAP_STORAGE!=='1',timeout:90000},async()=>{
 assert.ok(process.env.AWS_ENDPOINT_URL_S3?.includes('br-lively-poetry-b8i9ht0q.'));
 const {Readable}=await import('node:stream'),{default:sharp}=await import('sharp');
 const db=await openDatabase({filename:':memory:'});let tt;const client=new S3Client({region:process.env.AWS_REGION,endpoint:process.env.AWS_ENDPOINT_URL_S3,forcePathStyle:true,credentials:{accessKeyId:process.env.AWS_ACCESS_KEY_ID,secretAccessKey:process.env.AWS_SECRET_ACCESS_KEY},maxAttempts:1});
 try{
  await db.exec(schema);await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)','gm','QA','gm','unused');tt=createTabletop(db);const u={id:'gm',role:'gm'};
  const png=await sharp({create:{width:1300,height:700,channels:4,background:{r:120,g:180,b:140,alpha:.6}}}).png().toBuffer();
  const request=()=>Object.assign(Readable.from([png]),{headers:{'content-type':'image/png','content-length':String(png.length)}});
  const map=await tt.library.upload(u,'map','QA tiles','QA',request());assert.equal(map.width,1300);
  const tile=await tt.library.read(u,map.id,null,'1/1_0');assert.equal((await sharp(tile.bytes).metadata()).width,276);
  await assert.rejects(tt.library.read({id:'outsider'},map.id,null,'preview'),e=>e.status===404);
  const token=await tt.library.upload(u,'token','QA token','QA',request());const art=await tt.library.read(u,token.id,null,'preview');assert.equal(art.mime,'image/webp');assert.equal((await sharp(art.bytes).metadata()).hasAlpha,true);
  const sample=Buffer.alloc(834);for(const n of [0,417])sample.set([255,251,144,0],n);
  const sound=await tt.library.upload(u,'audio','QA narration','QA',Object.assign(Readable.from([sample]),{headers:{'content-type':'audio/mpeg','content-length':'834'}}));
  const part=await tt.library.read(u,sound.id,null,'preview','bytes=417-');
  assert.equal(part.mime,'audio/mpeg');assert.equal(part.contentRange,'bytes 417-833/834');
  assert.deepEqual(Buffer.from(part.bytes),sample.subarray(417));
  await assert.rejects(tt.library.read({id:'outsider'},sound.id,null,'preview','bytes=0-1'),e=>e.status===404);
 }finally{
  for(const a of await db.all('SELECT object_key,kind FROM tabletop_library'))for(const part of a.kind==='map'?['preview','tiles']:['preview'])await client.send(new DeleteObjectCommand({Bucket:process.env.AERDA_MAP_BUCKET,Key:a.object_key+'/'+part}));
  tt?.close();client.destroy();await db.close();
 }
});
