import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {prepareMedia} from '../tabletop-images.mjs';
import {openDatabase,schema} from '../db.mjs';
import * as E from '../public/engine.mjs';
import {createTabletop} from '../tabletop.mjs';
import {createLibrary} from '../tabletop-library.mjs';
import {initialTable,transition,visibleTable} from '../public/tabletop-model.mjs';

const uuid=n=>`40000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
test('world party: only GM moves or changes art; old rooms acquire a marker without losing data',()=>{
 const state=initialTable(),ctx={gm:true,userId:'gm',roster:[]};
 transition(state,'moveParty',{x:9001,y:102},ctx);assert.equal(state.world.party.x,9001);
 transition(state,'partySettings',{name:'North',imageId:uuid(1)},ctx);assert.equal(state.world.party.imageId,uuid(1));
 assert.throws(()=>transition(state,'moveParty',{x:1,y:1},{...ctx,gm:false}),e=>e.status===403);
 assert.throws(()=>transition(state,'partySettings',{name:'Cheat',imageId:null},{...ctx,gm:false}),e=>e.status===403);
 assert.throws(()=>transition(state,'moveParty',{x:10001,y:1},ctx),e=>e.status===400);
 delete state.world.party;const old=visibleTable(state,[],false,'p');assert.equal(old.world.party.name,'Отряд');assert.deepEqual(old.world.locations,[]);
});
test('12000 × 12000 map retains every pixel coordinate, creates bounded tiles and packs exact JPEG ranges', {timeout:120000}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),'aerda-large-'));let out;
 try{const source=join(dir,'large.png');await sharp({create:{width:12000,height:12000,channels:3,background:'#b1b29b'}}).png().toFile(source);
 out=await prepareMedia(source,'map');assert.equal(out.width,12000);assert.equal(out.height,12000);assert.equal(out.metadata.maxLevel,4);assert.ok(Object.keys(out.metadata.index).length>100);
 const packed=await readFile(out.pack),last=out.metadata.index['4/11_11'];assert.ok(last);const corner=await sharp(packed.subarray(last.offset,last.offset+last.length)).metadata();assert.equal(corner.width,736);assert.equal(corner.height,736);
 assert.ok((await sharp(out.preview).metadata()).width<=1536);assert.ok(out.bytes<10*1024*1024);
 }finally{if(out)await rm(out.dir,{recursive:true,force:true});await rm(dir,{recursive:true,force:true});}
});
test('custom token keeps transparency and aspect ratio; invalid or undersized images are rejected',async()=>{
 let out;try{const input=await sharp({create:{width:96,height:48,channels:4,background:{r:200,g:30,b:20,alpha:.5}}}).png().toBuffer();out=await prepareMedia(input,'token');const meta=await sharp(out.preview).metadata();assert.equal(meta.width,512);assert.equal(meta.height,512);assert.equal(meta.hasAlpha,true);const {data,info}=await sharp(out.preview).raw().toBuffer({resolveWithObject:true});assert.equal(data[3],0);assert.ok(data[(256*512+256)*info.channels+3]>100);
 await assert.rejects(prepareMedia(Buffer.from('<svg/>'),'map'),e=>e.status===400);
 const tiny=await sharp({create:{width:31,height:40,channels:3,background:'red'}}).png().toBuffer();await assert.rejects(prepareMedia(tiny,'token'),e=>e.status===400);
 }finally{if(out)await rm(out.dir,{recursive:true,force:true});}
});
test('master library is private across owners and rooms; hidden token art stays hidden until published',async()=>{
 const db=await openDatabase({filename:':memory:'});let tt;
 try{await db.exec(schema);for(const id of ['gm','other','p'])await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)',id,id,id==='p'?'player':'gm','unused');
 const gm={id:'gm',role:'gm'},other={id:'other',role:'gm'},p={id:'p',role:'player'};tt=createTabletop(db);
 const meta={width:512,height:512,tiled:false,mime:'image/webp'};
 for(const [n,owner,kind]of [[1,'gm','token'],[2,'other','token'],[3,'gm','map']])await db.run('INSERT INTO tabletop_library(id,owner_id,kind,name,folder,object_key,bytes,metadata) VALUES(?,?,?,?,?,?,?,?)',uuid(n),owner,kind,'Private art '+n,'Secret folder','test/'+n,100,JSON.stringify(meta));
 assert.equal((await tt.api(gm,'/api/tabletop/library','GET',{})).assets.length,2);await assert.rejects(tt.api(p,'/api/tabletop/library','GET',{}),e=>e.status===403);
 await assert.rejects(tt.api(other,'/api/tabletop/library/'+uuid(1),'POST',{name:'Theft'}),e=>e.status===400);
 const hero=E.create('fighter','P');await db.run('INSERT INTO characters(id,owner,state) VALUES(?,?,?)',hero.id,'p',JSON.stringify(hero));await db.run('INSERT INTO character_groups(id,gm_id,name,name_key) VALUES(?,?,?,?)','g','gm','Group','group');await db.run('INSERT INTO character_group_members(gm_id,character_id,group_id) VALUES(?,?,?)','gm',hero.id,'g');
 let room=await tt.api(gm,'/api/tabletop/rooms','POST',{name:'Room',groupId:'g'});const path='/api/tabletop/rooms/'+room.id;
 await assert.rejects(tt.api(gm,path+'/action','POST',{version:room.version,action:'partySettings',payload:{name:'P',imageId:uuid(2)}}),e=>e.status===400);
 room=await tt.api(gm,path+'/action','POST',{version:room.version,action:'worldMap',payload:{assetId:uuid(3)}});assert.equal(room.media[0].id,uuid(3));assert.ok(!JSON.stringify(room.media).includes('Secret folder'));
 const second=await tt.api(gm,'/api/tabletop/rooms','POST',{name:'Another room'});assert.equal((await tt.api(gm,'/api/tabletop/rooms/'+second.id+'/action','POST',{version:second.version,action:'worldMap',payload:{assetId:uuid(3)}})).state.world.assetId,uuid(3));
 // ACL is checked before contacting storage; knowing the ID does not grant access.
 await assert.rejects(tt.library.read(other,uuid(1),null,'preview'),e=>e.status===404);
 await assert.rejects(tt.library.read(p,uuid(1),room.id,'preview'),e=>e.status===404);
 room=await tt.api(gm,path+'/action','POST',{version:room.version,action:'createScene',payload:{name:'Hidden'}});const sceneId=room.state.scenes[0].id;
 room=await tt.api(gm,path+'/action','POST',{version:room.version,action:'token',payload:{sceneId,name:'Hidden NPC',hp:5,maxHp:5,ac:10,x:1,y:1,size:1,initiative:10,visible:false,imageId:uuid(1)}});
 room=await tt.api(gm,path+'/action','POST',{version:room.version,action:'showScene',payload:{sceneId}});
 assert.ok(!(await tt.api(p,path,'GET',{})).media.some(a=>a.id===uuid(1)));await assert.rejects(tt.library.read(p,uuid(1),room.id,'preview'),e=>e.status===404);
 const token=room.state.scenes[0].tokens[0];room=await tt.api(gm,path+'/action','POST',{version:room.version,action:'token',payload:{...token,sceneId,visible:true}});assert.ok((await tt.api(p,path,'GET',{})).media.some(a=>a.id===uuid(1)));
 for(const [n,owner] of [[4,'gm'],[5,'other']])await db.run('INSERT INTO tabletop_library(id,owner_id,kind,name,folder,object_key,bytes,metadata) VALUES(?,?,?,?,?,?,?,?)',uuid(n),owner,'audio','Voice','Secret folder','test/'+n,840,JSON.stringify({mime:'audio/mpeg',tiled:false}));
 const page={name:'Room',description:'Public',exits:[]};
 const story=(action,payload)=>tt.api(gm,path+'/action','POST',{version:room.version,action,payload});
 await assert.rejects(story('storyRoom',{...page,voice:uuid(5)}),e=>e.status===400);
 await assert.rejects(story('storyRoom',{...page,art:uuid(4)}),e=>e.status===400);
 room=await story('storyRoom',{...page,event:{name:'Bell',voice:uuid(4)}});
 room=await story('storyStart',{id:room.state.dungeon.rooms[0].id});
 assert.ok(!JSON.stringify(await tt.api(p,path,'GET',{})).includes(uuid(4)));
 await assert.rejects(tt.library.read(p,uuid(4),room.id,'preview'),e=>e.status===404);
 room=await story('storyEvent',{turn:room.state.story.turn});
 assert.ok((await tt.api(p,path,'GET',{})).media.some(a=>a.id===uuid(4)));
 room=await story('storyStop',{});
 await assert.rejects(tt.library.read(p,uuid(4),room.id,'preview'),e=>e.status===404);
 await db.run('DELETE FROM character_group_members WHERE character_id=?',hero.id);await assert.rejects(tt.library.read(p,uuid(1),room.id,'preview'),e=>e.status===404);
 }finally{tt?.close();await db.close();}
});
test('library upload streams, stores two bounded objects, serves ranges, and cleans reservations after failure',async()=>{
 const db=await openDatabase({filename:':memory:'}),objects=new Map();let fail=false;
 const s3={async send(command){const q=command.input;if(command.constructor.name==='PutObjectCommand'){if(fail)throw Error('offline');const chunks=[];for await(const b of q.Body)chunks.push(b);objects.set(q.Key,Buffer.concat(chunks));return{};}if(command.constructor.name==='DeleteObjectCommand'){objects.delete(q.Key);return{};}const data=objects.get(q.Key);if(!data)throw Error('missing');const range=q.Range?.match(/bytes=(\d+)-(\d+)/),bytes=range?data.subarray(Number(range[1]),Number(range[2])+1):data;return{ContentLength:bytes.length,Body:{transformToByteArray:async()=>bytes}};}};
 try{await db.exec(schema);await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)','gm','GM','gm','unused');const u={id:'gm',role:'gm'},lib=createLibrary(db,{s3,bucket:'test',roomFor:async()=>{throw Object.assign(Error(),{status:404});},rosterFor:async()=>[]});
 const png=await sharp({create:{width:1800,height:900,channels:3,background:'#bbccdd'}}).png().toBuffer();const request=()=>Object.assign(Readable.from([png.subarray(0,32),png.subarray(32)]),{headers:{'content-type':'image/png','content-length':String(png.length)}});
 const map=await lib.upload(u,'map','Test','Folder',request());assert.equal(objects.size,2);assert.equal((await lib.list(u)).assets[0].folder,'Folder');
 const tile=await lib.read(u,map.id,null,'1/1_0');assert.equal((await sharp(tile.bytes).metadata()).width,776);
 await assert.rejects(lib.read(u,map.id,null,'14/99_99'),e=>e.status===404);
 fail=true;await assert.rejects(lib.upload(u,'map','Failure','',request()),e=>e.status===503);assert.equal((await db.get('SELECT count(*) n FROM tabletop_library')).n,1);assert.equal(objects.size,2);
 // A failed cleanup must release the processing lock too.
 const originalRun=db.run.bind(db);db.run=async(sql,...params)=>{if(sql.startsWith('DELETE FROM tabletop_library'))throw Error('cleanup unavailable');return originalRun(sql,...params);};
 try{await assert.rejects(lib.upload(u,'map','Cleanup failure','',request()),/cleanup unavailable/);}finally{db.run=originalRun;}
 fail=false;const token=await lib.upload(u,'token','Token','',request());assert.equal(token.kind,'token');
 const mp3=Buffer.alloc(417*2);for(const offset of [0,417])mp3.set([255,251,144,0],offset);
 const audio=(data,size=data.length)=>Object.assign(Readable.from([data]),{headers:{'content-type':'audio/mpeg','content-length':String(size)}});
 await assert.rejects(lib.upload(u,'audio','Oversize','',audio(mp3,12*1024*1024+1)),e=>e.status===413);
 await assert.rejects(lib.upload(u,'audio','Not music','',audio(png)),e=>e.status===400);
 await assert.rejects(lib.upload(u,'audio','Incomplete','',audio(mp3.subarray(0,421))),e=>e.status===400);
 const voice=await lib.upload(u,'audio','Voice','',audio(mp3));assert.equal(voice.mime,'audio/mpeg');
 assert.deepEqual((await lib.read(u,voice.id,null,'preview')).bytes,mp3);
 const first=await lib.read(u,voice.id,null,'preview','bytes=0-1');
 assert.equal(first.contentRange,'bytes 0-1/834');assert.deepEqual(first.bytes,mp3.subarray(0,2));
 assert.equal((await lib.read(u,voice.id,null,'preview','bytes=-20')).contentRange,'bytes 814-833/834');
 assert.equal((await lib.read(u,voice.id,null,'preview','bytes=834-')).unsatisfiable,true);
 }finally{await db.close();}
});
