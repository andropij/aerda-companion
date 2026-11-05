import {randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {prepareMedia,MAX_SOURCE_BYTES} from './tabletop-images.mjs';
import {bad,visibleTable} from './public/tabletop-model.mjs';

export const librarySchema=`CREATE TABLE IF NOT EXISTS tabletop_library(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,name TEXT NOT NULL,folder TEXT NOT NULL DEFAULT '',object_key TEXT NOT NULL,bytes INTEGER NOT NULL,metadata TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'ready');
CREATE INDEX IF NOT EXISTS tabletop_library_owner_idx ON tabletop_library(owner_id);`;
const clean=(v,max,empty=false)=>{if(typeof v!=='string'||(!empty&&!v.trim())||v.trim().length>max)bad(400,`Текст: ${empty?0:1}–${max} символов`);return v.trim();};
export const publicMedia=a=>{const m=JSON.parse(a.metadata);return{id:a.id,kind:a.kind,width:m.width,height:m.height,tiled:m.tiled,tileSize:m.tileSize,minLevel:m.minLevel,maxLevel:m.maxLevel,mime:m.mime};};
export function createLibrary(db,{s3,bucket,roomFor,rosterFor}){
 let processing=false;
 const requireGM=u=>{if(u.role!=='gm')bad(403,'Библиотека доступна только мастеру');};
 async function own(u,id,kind){const a=await db.get('SELECT * FROM tabletop_library WHERE id=? AND owner_id=? AND status=?',id,u.id,'ready');if(!a||(kind&&a.kind!==kind))bad(400,'Выбери файл нужного типа из своей библиотеки');return a;}
 async function list(u){requireGM(u);return{uploads:!!s3,assets:(await db.all('SELECT * FROM tabletop_library WHERE owner_id=? AND status=? ORDER BY name',u.id,'ready')).map(a=>({...publicMedia(a),name:a.name,folder:a.folder,bytes:a.bytes})),maxBytes:400*1024*1024};}
 async function edit(u,id,b){requireGM(u);await own(u,id);await db.run('UPDATE tabletop_library SET name=?,folder=? WHERE id=? AND owner_id=?',clean(b.name,80),clean(b.folder||'',60,true),id,u.id);return list(u);}
 async function reserve(u,id,key,kind,name,folder){
  await db.transaction(async()=>{
   const count=Number((await db.get('SELECT count(*) n FROM tabletop_library WHERE owner_id=?',u.id)).n);
   if(count>=200)bad(400,'В библиотеке мастера может быть до 200 файлов');
   const used=Number((await db.get('SELECT coalesce(sum(bytes),0) n FROM tabletop_library')).n)+Number((await db.get('SELECT coalesce(sum(bytes),0) n FROM tabletop_assets')).n);
   if(used+1024*1024>400*1024*1024)bad(400,'Хранилище заполнено (400 МБ)');
   await db.run('INSERT INTO tabletop_library(id,owner_id,kind,name,folder,object_key,bytes,metadata,status) VALUES(?,?,?,?,?,?,?,?,?)',id,u.id,kind,name,folder,key,0,'{}','pending');
  });
 }
 async function upload(u,kind,name,folder,req){
  requireGM(u);if(!s3)bad(503,'Хранилище файлов не настроено');
  if(!['map','token'].includes(kind))bad(400,'Выбери карту или токен');name=clean(name,80);folder=clean(folder||'',60,true);
  if(processing)bad(429,'Сейчас обрабатывается другое изображение. Подожди немного и повтори.');
  if(!['image/png','image/jpeg','image/webp'].includes(req.headers['content-type']))bad(415,'Нужен PNG, JPEG или WebP');
  if(Number(req.headers['content-length'])>MAX_SOURCE_BYTES)bad(413,'Исходный файл больше 160 МБ');
  processing=true;let dir,prepared,stored=false,reserved=false;const id=randomUUID(),key=`library/${u.id}/${id}`;
  try{
   await reserve(u,id,key,kind,name,folder);reserved=true;dir=await mkdtemp(join(tmpdir(),'aerda-upload-'));const input=join(dir,'source');const file=await open(input,'w');let length=0;
   try{for await(const chunk of req){length+=chunk.length;if(length>MAX_SOURCE_BYTES)bad(413,'Исходный файл больше 160 МБ');await file.write(chunk);}}finally{await file.close();}
   prepared=await prepareMedia(input,kind);
   await db.transaction(async()=>{
    const used=Number((await db.get('SELECT coalesce(sum(bytes),0) n FROM tabletop_library')).n)+Number((await db.get('SELECT coalesce(sum(bytes),0) n FROM tabletop_assets')).n);
    if(used+prepared.bytes>400*1024*1024)bad(400,'Недостаточно места для этой карты (общий лимит 400 МБ)');
    await db.run('UPDATE tabletop_library SET bytes=?,metadata=? WHERE id=?',prepared.bytes,JSON.stringify(prepared.metadata),id);
   });
   for(const [part,path,mime] of [['preview',prepared.preview,prepared.metadata.mime],...(prepared.pack?[['tiles',prepared.pack,'application/octet-stream']]:[])]){
    await s3.send(new PutObjectCommand({Bucket:bucket,Key:key+'/'+part,Body:createReadStream(path),ContentLength:(await stat(path)).size,ContentType:mime}),{abortSignal:AbortSignal.timeout(90000)});
   }
   await db.transaction(()=>db.run('UPDATE tabletop_library SET status=? WHERE id=?','ready',id));stored=true;
   return {...publicMedia({id,kind,metadata:JSON.stringify(prepared.metadata)}),name,folder,bytes:prepared.bytes};
  }catch(e){if(e.status)throw e;bad(503,'Не удалось сохранить изображение. Повтори загрузку.');}
  finally{
   try{
    if(reserved&&!stored){for(const part of ['preview','tiles'])await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key+'/'+part}),{abortSignal:AbortSignal.timeout(15000)}).catch(()=>{});await db.transaction(()=>db.run('DELETE FROM tabletop_library WHERE id=?',id));}
   }finally{
    try{if(prepared?.dir)await rm(prepared.dir,{recursive:true,force:true});}finally{
     try{if(dir)await rm(dir,{recursive:true,force:true});}finally{processing=false;}
    }
   }
  }
 }
 async function authorize(u,id,roomId){
  const a=await db.get('SELECT * FROM tabletop_library WHERE id=? AND status=?',id,'ready');if(!a)bad(404,'Файл не найден');
  if(a.owner_id===u.id)return a;
  if(!roomId)bad(404,'Файл недоступен');const r=await roomFor(u,roomId);if(r.gm_id!==a.owner_id)bad(404,'Файл недоступен');
  const st=visibleTable(JSON.parse(r.state),await rosterFor(r),false,u.id);
  const ids=[st.world.assetId,st.world.party?.imageId,...st.scenes.flatMap(s=>[s.assetId,...s.tokens.map(t=>t.imageId)])];
  if(!ids.includes(id))bad(404,'Файл недоступен');return a;
 }
 async function read(u,id,roomId,part){
  const a=await db.transaction(()=>authorize(u,id,roomId),{write:false}),m=JSON.parse(a.metadata);if(!s3)bad(503,'Хранилище недоступно');
  const tile=part!=='preview'?m.index?.[part]:null;if(part!=='preview'&&!tile)bad(404,'Фрагмент не найден');
  try{const out=await s3.send(new GetObjectCommand({Bucket:bucket,Key:a.object_key+(tile?'/tiles':'/preview'),...(tile?{Range:`bytes=${tile.offset}-${tile.offset+tile.length-1}`}:{})}),{abortSignal:AbortSignal.timeout(25000)});
   if(tile&&out.ContentLength!==tile.length)throw Error('Invalid range');
   return {bytes:await out.Body.transformToByteArray(),mime:tile?'image/jpeg':m.mime};
  }catch{bad(503,'Не удалось открыть изображение. Повтори попытку.');}
 }
 async function visibleMedia(state){
  const ids=[...new Set([state.world.assetId,state.world.party?.imageId,...state.scenes.flatMap(s=>[s.assetId,...s.tokens.map(t=>t.imageId)])].filter(Boolean))];
  const found=[];for(const id of ids){const a=await db.get('SELECT * FROM tabletop_library WHERE id=? AND status=?',id,'ready');if(a)found.push(publicMedia(a));}return found;
 }
 return {own,list,edit,upload,read,visibleMedia};
}
