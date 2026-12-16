import {storyAssets} from './public/dungeon-model.mjs';
import {resetParties} from './public/expeditions.mjs';
import {randomUUID,randomInt} from 'node:crypto';
import {initialTable,visibleTable,transition,reconcile,bad} from './public/tabletop-model.mjs';
import * as E from './public/engine.mjs';
import {createLibrary,librarySchema} from './tabletop-library.mjs';
import {S3Client,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';

export const tabletopSchema=`
${librarySchema}
CREATE TABLE IF NOT EXISTS tabletop_rooms(id TEXT PRIMARY KEY,gm_id TEXT NOT NULL REFERENCES users(id),group_id TEXT REFERENCES character_groups(id) ON DELETE SET NULL,name TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS tabletop_gm_idx ON tabletop_rooms(gm_id);
CREATE TABLE IF NOT EXISTS tabletop_assets(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES tabletop_rooms(id) ON DELETE CASCADE,object_key TEXT NOT NULL,bytes INTEGER NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS tabletop_assets_room_idx ON tabletop_assets(room_id);
`;
export function jpegInfo(bytes){
 if(bytes.length>3*1024*1024)bad(413,'Карта должна занимать не больше 3 МБ после сжатия');
 if(bytes.length<20||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)bad(400,'Нужен корректный JPEG');
 let offset=2,dimensions;
 while(offset<bytes.length-4){
  if(bytes[offset++]!==255)bad(400,'Повреждённый JPEG');
  while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];if(marker===218)break;
  const length=bytes.readUInt16BE(offset);if(length<2||offset+length>bytes.length)bad(400,'Повреждённый JPEG');
  if([192,193,194].includes(marker)){
   if(length<8)bad(400,'Повреждённый JPEG');
   dimensions={width:bytes.readUInt16BE(offset+5),height:bytes.readUInt16BE(offset+3)};
  }
  offset+=length;
 }
 if(!dimensions||Math.min(dimensions.width,dimensions.height)<256||Math.max(dimensions.width,dimensions.height)>4096)bad(400,'Размер карты: от 256 до 4096 пикселей по каждой стороне');
 return dimensions;
}
export function createTabletop(db){
 const bucket=process.env.AERDA_MAP_BUCKET;
 const configured=!!(bucket&&process.env.AWS_ENDPOINT_URL_S3&&process.env.AWS_ACCESS_KEY_ID&&process.env.AWS_SECRET_ACCESS_KEY);
 const s3=configured?new S3Client({region:process.env.AWS_REGION||'us-east-1',endpoint:process.env.AWS_ENDPOINT_URL_S3,forcePathStyle:true,credentials:{accessKeyId:process.env.AWS_ACCESS_KEY_ID,secretAccessKey:process.env.AWS_SECRET_ACCESS_KEY},requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED',maxAttempts:2}):null;
 const listeners=new Set();
 const library=createLibrary(db,{s3,bucket,roomFor,rosterFor});
 async function roomFor(u,id){
  const r=await db.get('SELECT * FROM tabletop_rooms WHERE id=?',id);if(!r)bad(404,'Комната не найдена');
  if(r.gm_id!==u.id&&!await db.get('SELECT c.id FROM characters c JOIN character_group_members m ON m.character_id=c.id WHERE c.owner=? AND m.group_id=? AND m.gm_id=? LIMIT 1',u.id,r.group_id,r.gm_id))bad(404,'Комната недоступна');
  return r;
 }
 async function rosterFor(r){
  const rows=await db.all('SELECT DISTINCT c.id,c.owner,c.state FROM characters c JOIN users u ON u.id=c.owner LEFT JOIN character_group_members m ON m.character_id=c.id AND m.gm_id=? WHERE u.active=1 AND (c.owner=? OR m.group_id=?)',r.gm_id,r.gm_id,r.group_id);
  return rows.map(row=>{const c=E.normalize(JSON.parse(row.state)),d=E.derive(c);return {id:row.id,owner:row.owner,master:row.owner===r.gm_id,name:c.name,hp:c.hp,maxHp:d.maxHp,ac:d.ac,speed:d.speed,conditions:c.conditions,source:c};});
 }
 async function present(r,u){
  const roster=await rosterFor(r),gm=r.gm_id===u.id,state=visibleTable(JSON.parse(r.state),roster,gm,u.id);
  return {id:r.id,name:r.name,groupId:r.group_id,version:r.version,isGM:gm,uploads:configured,state,media:await library.visibleMedia(state),roster:gm?roster.map(({source,...c})=>c):roster.filter(c=>c.owner===u.id).map(({source,...c})=>c),assets:gm?await db.all('SELECT id,bytes,width,height FROM tabletop_assets WHERE room_id=?',r.id):[]};
 }
 async function api(u,path,method,b){
  if(path==='/api/tabletop/library'&&method==='GET')return library.list(u);
  const edit=path.match(/^\/api\/tabletop\/library\/([a-f0-9-]{36})$/);
  if(edit&&method==='POST')return library.edit(u,edit[1],b);
  if(path==='/api/tabletop/rooms'){
   if(method==='GET'){
    const rooms=await db.all('SELECT DISTINCT r.id,r.name,r.gm_id,r.group_id FROM tabletop_rooms r LEFT JOIN character_group_members m ON m.group_id=r.group_id AND m.gm_id=r.gm_id LEFT JOIN characters c ON c.id=m.character_id WHERE r.gm_id=? OR c.owner=? ORDER BY r.name',u.id,u.id);
    return {rooms:rooms.map(r=>({id:r.id,name:r.name,isGM:r.gm_id===u.id,groupId:r.group_id})),groups:u.role==='gm'?await db.all('SELECT id,name FROM character_groups WHERE gm_id=? ORDER BY name',u.id):[]};
   }
   if(u.role!=='gm')bad(403,'Комнату создаёт мастер');
   if(Number((await db.get('SELECT count(*) n FROM tabletop_rooms WHERE gm_id=?',u.id)).n)>=10)bad(400,'Можно создать до 10 комнат');
   const name=roomName(b.name),groupId=await group(u,b.groupId),id=randomUUID();
   await db.run('INSERT INTO tabletop_rooms(id,gm_id,group_id,name,state) VALUES(?,?,?,?,?)',id,u.id,groupId,name,JSON.stringify(initialTable()));
   return present(await roomFor(u,id),u);
  }
  const match=path.match(/^\/api\/tabletop\/rooms\/([a-f0-9-]{36})(?:\/(action|settings))?$/);if(!match)bad(404,'Не найдено');
  const r=await roomFor(u,match[1]);
  if(method==='GET'&&!match[2])return present(r,u);
  if(method!=='POST'||!match[2])bad(405,'Метод не поддерживается');
  // Concurrent votes may share a version. The turn nonce guards against stale exits.
  const vote=match[2]==='action'&&['storyChoose','storyStep'].includes(b.action)&&Number.isInteger(b.version)&&b.version>0&&b.version<r.version;
  if(b.version!==r.version&&!vote)bad(409,'Стол уже изменился. Получены свежие данные; повторите действие.');
  const gm=r.gm_id===u.id;
  if(match[2]==='settings'){
   if(!gm)bad(403,'Только мастер комнаты');
   r.name=roomName(b.name);
   const nextGroup=await group(u,b.groupId);
   if(nextGroup!==r.group_id){
    const state=JSON.parse(r.state);
    if(state.dungeon){
     if(state.dungeon.mode==='battle'||state.dungeon.groups?.some(g=>g.mode==='battle'))state.activeSceneId=null;
     resetParties(state.dungeon);
     r.state=JSON.stringify(state);
    }
   }
   r.group_id=nextGroup;
  }else{
   const roster=await rosterFor(r),state=JSON.parse(r.state),p={...(b.payload||{})};
   if(b.action==='roll')p.actor=u.name;
   if(p.assetId&&!await db.get('SELECT id FROM tabletop_assets WHERE id=? AND room_id=?',p.assetId,r.id))await library.own({id:r.gm_id},p.assetId,'map');
   if(p.imageId)await library.own({id:r.gm_id},p.imageId,'token');
   transition(state,b.action,p,{gm,userId:u.id,roster,id:randomUUID,rollDice:formula=>E.dice(formula,false,d=>randomInt(1,d+1)),rollInitiative:(t,c)=>c?E.rollTest(c.source,'initiative',null,t.initiativeMode||'normal',d=>randomInt(1,d+1)).total:E.d20(t.bonus,t.initiativeMode||'normal',0,d=>randomInt(1,d+1)).total});
   if(b.action==='storyRoom'||b.action==='storySettings'){
    const d=state.dungeon;
    const page=b.action==='storySettings'?d:p.id?d.rooms.find(x=>x.id===p.id):d.rooms.at(-1);
    for(const [mediaId,kind] of [...storyAssets(page),...storyAssets(page.event)])await library.own(u,mediaId,kind);
   }
   r.state=JSON.stringify(state);
  }
  await db.run('UPDATE tabletop_rooms SET name=?,group_id=?,state=?,version=version+1 WHERE id=?',r.name,r.group_id,r.state,r.id);r.version++;
  return present(r,u);
 }
 function roomName(name){if(typeof name!=='string'||!name.trim()||name.trim().length>80)bad(400,'Название комнаты: от 1 до 80 символов');return name.trim();}
 async function group(u,id){if(!id)return null;if(!await db.get('SELECT id FROM character_groups WHERE id=? AND gm_id=?',id,u.id))bad(400,'Группа не найдена');return id;}
 async function upload(u,roomId,bytes){
  if(!s3)bad(503,'Хранилище карт ещё не настроено');
  const dimensions=jpegInfo(bytes),id=randomUUID(),key=`${roomId}/${id}.jpg`;
  // Reserve quota in a short transaction. S3 requests never hold a DB connection.
  await db.transaction(async()=>{
   const r=await roomFor(u,roomId);if(r.gm_id!==u.id)bad(403,'Карты загружает мастер комнаты');
   if(Number((await db.get('SELECT count(*) n FROM tabletop_assets WHERE room_id=?',roomId)).n)>=30)bad(400,'Лимит комнаты: 30 загруженных карт');
   if(Number((await db.get('SELECT coalesce(sum(bytes),0) n FROM tabletop_assets')).n)+Number((await db.get('SELECT coalesce(sum(bytes),0) n FROM tabletop_library')).n)+bytes.length>400*1024*1024)bad(400,'Лимит карт приложения: 400 МБ');
   await db.run('INSERT INTO tabletop_assets(id,room_id,object_key,bytes,width,height) VALUES(?,?,?,?,?,?)',id,roomId,key,bytes.length,dimensions.width,dimensions.height);
  });
  try{await s3.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:bytes,ContentType:'image/jpeg'}),{abortSignal:AbortSignal.timeout(20000)});}
  catch{await db.transaction(()=>db.run('DELETE FROM tabletop_assets WHERE id=?',id));bad(503,'Не удалось сохранить карту. Повторите загрузку.');}
  return {id,...dimensions,bytes:bytes.length};
 }
 async function asset(u,id){
  const a=await db.transaction(async()=>{
   const a=await db.get('SELECT * FROM tabletop_assets WHERE id=?',id);if(!a)bad(404,'Карта не найдена');
   const r=await roomFor(u,a.room_id),state=visibleTable(JSON.parse(r.state),await rosterFor(r),r.gm_id===u.id,u.id);
   if(r.gm_id!==u.id&&a.id!==state.world.assetId&&!state.scenes.some(s=>s.id===state.activeSceneId&&s.assetId===a.id))bad(404,'Карта недоступна');return a;
  },{write:false});
  if(!s3)bad(503,'Хранилище карт недоступно');
  try{const result=await s3.send(new GetObjectCommand({Bucket:bucket,Key:a.object_key}),{abortSignal:AbortSignal.timeout(20000)});return await result.Body.transformToByteArray();}catch{bad(503,'Не удалось открыть карту. Повторите попытку.');}
 }
 function broadcast(){for(const listener of listeners)listener.signal();}
 async function stream(req,res,readSession,roomId){
  const u=await db.transaction(async()=>{const u=await readSession(req);if(!u)bad(401,'Войдите в приложение');await roomFor(u,roomId);return u;},{write:false});
  if(listeners.size>=100||[...listeners].filter(l=>l.userId===u.id).length>=3)bad(429,'Слишком много открытых столов. Закройте лишние вкладки.');
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();
  let checking=false,timer;
  const cleanup=()=>{clearInterval(timer);listeners.delete(listener);};
  const listener={userId:u.id,close(){res.end();},signal(){if(!res.destroyed&&!res.writableEnded&&!res.write('event: sync\ndata: {}\n\n'))res.end();}};
  listeners.add(listener);res.on('close',cleanup);listener.signal();
  timer=setInterval(async()=>{
   if(checking)return;checking=true;
   try{await db.transaction(async()=>{const current=await readSession(req);if(!current)bad(401,'Сессия закрыта');await roomFor(current,roomId);},{write:false});if(!res.write(': heartbeat\n\n'))res.end();}catch{res.end();}finally{checking=false;}
  },25000);timer.unref();
 }
 return {api,upload,asset,stream,broadcast,library,close(){for(const l of listeners)l.close();s3?.destroy();},reconcile};
}
