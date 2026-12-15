import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {openDatabase} from '../db.mjs';
import {restore,snapshot} from '../snapshot.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {defaultBuild} from '../public/abilities.mjs';
import {creation} from './creation-fixture.mjs';
import {tabletopHTTP} from './tabletop-http.mjs';
for (const storage of ['sqlite', ...(process.env.TEST_DATABASE_URL ? ['postgres'] : [])]) test(`HTTP ${storage}: login, invitations, ownership, hidden lore, CSRF, concurrency, backup, persistence`, {timeout:120000}, async()=>{
 let dir=await mkdtemp(join(tmpdir(),'aerda-test-')); const dirs=[dir],token=randomBytes(24).toString('hex'),password=randomBytes(16).toString('hex');
 const env={...process.env,DATABASE_URL:'',DATABASE_URL_UNPOOLED:'',RENDER:'',AERDA_REQUIRE_POSTGRES:'0',AERDA_SECURE_COOKIE:'0',AERDA_PUBLIC_URL:'',AERDA_PREVIEW:'0',AERDA_SETUP_TOKEN:token};
 let admin,namespace;
 if(storage==='postgres'){
   const direct=new URL(process.env.TEST_DATABASE_URL);
   for(const production of [process.env.DATABASE_URL,process.env.DATABASE_URL_UNPOOLED].filter(Boolean)){
     assert.notEqual(direct.hostname.replace('-pooler.','.'),new URL(production).hostname.replace('-pooler.','.'),'TEST_DATABASE_URL must point to a separate test database branch');
   }
   admin=await openDatabase({url:direct.href});
   namespace='qa_'+randomBytes(12).toString('hex');
   await admin.exec(`CREATE SCHEMA ${namespace}`);
   direct.searchParams.set('options',`-c search_path=${namespace}`);
   env.DATABASE_URL=direct.href;
   env.DATABASE_URL_UNPOOLED=direct.href;
 }
 let proc,base;
 async function start(){
   proc=spawn(process.execPath,['server.mjs','--port','0'],{cwd:new URL('..',import.meta.url),env:{...env,AERDA_DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
   await new Promise((resolve,reject)=>{
     let out='';const timer=setTimeout(()=>reject(Error('server timeout')),45000).unref();
     proc.stdout.on('data',b=>{out+=b;const m=out.match(/на порту (\d+)/);if(m){base='http://127.0.0.1:'+m[1];clearTimeout(timer);resolve();}});
     proc.once('exit',code=>{clearTimeout(timer);reject(Error('server exit '+code));});
   });
 }
 async function stop(){const ended=once(proc,'exit');proc.kill('SIGTERM');await ended;}
 async function req(path,data,actor={},extra={}){const res=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'content-type':'application/json',...(actor.cookie?{cookie:actor.cookie,'x-csrf-token':actor.csrf}:{}),...extra},body:data===undefined?undefined:JSON.stringify(data)});const json=await res.json();return {status:res.status,json,cookie:res.headers.get('set-cookie')?.split(';')[0],csrf:json.csrf};}
 try{await start();assert.equal((await req('/api/characters')).status,401);assert.equal((await req('/seed/lore.json')).status,404);assert.equal((await req('/server.mjs')).status,404);assert.equal((await req('/demo.html')).status,404);assert.equal((await req('/demo.mjs')).status,404);
 const setupRace=await Promise.all([req('/api/setup',{token,name:'QA Master',password}),req('/api/setup',{token,name:'QA Master',password})]);assert.deepEqual(setupRace.map(x=>x.status).sort(),[201,403]);const gm=setupRace.find(x=>x.status===201);assert.match(gm.cookie,/aerda_session=/);assert.equal((await req('/api/setup',{token,password})).status,403);assert.equal((await req('/api/login',{id:gm.json.user.id,password:'incorrect'})).status,401);
 assert.equal((await req('/api/gm/invite',{},gm,{'x-csrf-token':'bad'})).status,403);assert.equal((await req('/api/gm/invite',{},gm,{origin:'https://other.invalid'})).status,403);
 const invite=await req('/api/gm/invite',{},gm);const joinRace=await Promise.all([req('/api/join',{code:invite.json.code,name:'QA Player',password}),req('/api/join',{code:invite.json.code,name:'QA Player',password})]);assert.deepEqual(joinRace.map(x=>x.status).sort(),[201,403]);const p=joinRace.find(x=>x.status===201);assert.equal((await req('/api/join',{code:invite.json.code,password})).status,403);
 assert.equal((await req('/api/gm/dashboard',undefined,p)).status,403);assert.equal((await req('/api/characters',undefined,p)).json.characters.length,0);
 const initial=(await req('/api/characters',undefined,gm)).json;assert.equal(initial.characters.length,0);assert.equal(initial.characterLimit,5);assert.equal((await req('/api/characters',undefined,p)).json.characterLimit,2);const masterChar=(await req('/api/characters',creation('Master test'),gm)).json;assert.equal((await req('/api/characters/'+masterChar.character.id,undefined,p)).status,404);
 const hidden=(await req('/api/knowledge',undefined,gm)).json.notes;assert.equal(hidden.length,47);assert.equal((await req('/api/knowledge',undefined,p)).json.notes.length,0);
 await req('/api/gm/note',{id:hidden[0].id,title:'Visible QA',category:'Test',body:'Approved text',grants:[p.json.user.id]},gm);const visible=(await req('/api/knowledge',undefined,p)).json.notes;assert.equal(visible.length,1);assert.deepEqual(Object.keys(visible[0]).sort(),['body','category','id','title']);assert.ok(!JSON.stringify(visible).includes(hidden[0].source));
 let c=(await req('/api/characters',creation(),p)).json;const path='/api/characters/'+c.character.id+'/action';assert.equal((await req(path,{kind:'level',version:c.version},p)).status,403);await req('/api/gm/level',{id:c.character.id,level:2},gm);let up=await req(path,{kind:'level',version:c.version,payload:{}},p);assert.equal(up.json.character.level,2);assert.equal(up.json.canUndo,true);assert.equal((await req(path,{kind:'heal',version:c.version,payload:{amount:1}},p)).status,409);c=(await req(path,{kind:'undoLevel',version:up.json.version},p)).json;assert.equal(c.character.level,1);
 // Groups are a GM-only organization layer; they never edit the character sheet.
 assert.equal((await req('/api/gm/groups/create',{name:'Denied'},p)).status,403);
 assert.equal((await req('/api/gm/groups/create',{name:'Denied'},gm,{'x-csrf-token':'bad'})).status,403);
 assert.equal((await req('/api/gm/groups/create',{name:'   '},gm)).status,400);
 const groupRace=await Promise.all([req('/api/gm/groups/create',{name:'Север'},gm),req('/api/gm/groups/create',{name:'север'},gm)]);assert.deepEqual(groupRace.map(r=>r.status).sort(),[201,409]);
 let group=groupRace.find(r=>r.status===201).json;const otherGroup=(await req('/api/gm/groups/create',{name:'Восток'},gm)).json;
 group=(await req('/api/gm/groups/rename',{id:group.id,version:group.version,name:'Северный отряд'},gm)).json;
 assert.equal((await req('/api/gm/groups/rename',{id:group.id,version:1,name:'Stale'},gm)).status,409);
 assert.equal((await req('/api/gm/groups/move',{characterId:masterChar.character.id,groupId:group.id,expectedGroupId:''},gm)).status,400);
 assert.equal((await req('/api/gm/groups/move',{characterId:c.character.id,groupId:group.id,expectedGroupId:''},gm)).status,200);
 assert.equal((await req('/api/gm/groups/move',{characterId:c.character.id,groupId:'missing',expectedGroupId:group.id},gm)).status,404);
 assert.equal((await req('/api/gm/groups/move',{characterId:c.character.id,groupId:otherGroup.id,expectedGroupId:''},gm)).status,409);
 assert.deepEqual((await req('/api/characters/'+c.character.id,undefined,p)).json.character,c.character);
 assert.equal((await req('/api/gm/groups/delete',{id:group.id,version:group.version},gm)).status,200);
 let dashboard=(await req('/api/gm/dashboard',undefined,gm)).json;assert.ok(!dashboard.memberships.some(m=>m.character_id===c.character.id));
 assert.equal((await req('/api/characters/'+c.character.id,undefined,p)).status,200);
 assert.equal((await req('/api/gm/groups/move',{characterId:c.character.id,groupId:otherGroup.id,expectedGroupId:''},gm)).status,200);
 c=(await req(path,{kind:'noteAdd',version:c.version,payload:{body:'PRIVATE_DIARY_QA'}},p)).json;assert.equal(c.character.notes.length,1);const exp=(await req('/api/gm/export',undefined,gm)).json;assert.ok(!JSON.stringify(exp).includes('PRIVATE_DIARY_QA'));
 const alias='qa_player';let account=await req('/api/account',{login:alias,name:'Renamed Player'},p);assert.equal(account.status,200);assert.equal(account.json.user.id,p.json.user.id);assert.equal(account.json.user.login,alias);
 assert.equal((await req('/api/login',{id:'QA_PLAYER',password})).status,200);
 assert.equal((await req('/api/login',{id:p.json.user.id,password})).status,200);
 assert.equal((await req('/api/account',{login:alias,name:'Master'},gm)).status,409);
 assert.equal((await req('/api/account',{login:'AR-12345678'},p)).status,400);
 const gmList=(await req('/api/characters',undefined,gm)).json.characters;const gmCard=gmList.find(x=>x.character.id===c.character.id);assert.ok(gmCard.privateNotes);assert.deepEqual(gmCard.character.notes,[]);assert.ok(!JSON.stringify(gmList).includes('PRIVATE_DIARY_QA'));
 assert.equal((await req(path,{kind:'noteDelete',version:c.version,payload:{id:c.character.notes[0].id}},gm)).status,403);
 const gmEdit=await req(path,{kind:'edit',version:c.version,payload:{name:'Edited by GM',species:'Человек',background:'Солдат',languages:'Общий',speed:30,hpBonus:0,skills:c.character.skills}},gm);assert.equal(gmEdit.status,200);assert.deepEqual(gmEdit.json.character.notes,[]);
 c=(await req('/api/characters/'+c.character.id,undefined,p)).json;assert.equal(c.character.name,'Edited by GM');assert.equal(c.character.notes[0].body,'PRIVATE_DIARY_QA');
 assert.equal((await req(path,{kind:'pointBuy',version:c.version,payload:{base:{str:30,dex:15,con:15,int:15,wis:15,cha:15},background:'soldier',bonuses:{str:1,dex:1,con:1,int:0,wis:0,cha:0}}},p)).status,400);
 assert.equal((await req(path,{kind:'edit',version:c.version,payload:{stats:{...c.character.stats,str:30}}},p)).status,400);
 assert.equal((await req('/api/characters',{...creation(),cart:{plate:1}},p)).status,400);
 assert.equal((await req('/api/characters',{...creation(),classSkills:[]},p)).status,400);
 // Only the GM can revive a dead character, including a character owned by a player.
 const dead=await req(path,{kind:'damage',version:c.version,payload:{amount:1000}},p);
 assert.equal(dead.status,200);
 assert.equal(dead.json.character.hp,0);
 assert.equal(dead.json.character.deaths.failure,3);
 const revive=(actor,amount,version=dead.json.version)=>req(path,{kind:'revive',version,payload:{amount}},actor);
 assert.equal((await revive(p,1)).status,403);
 assert.equal((await revive(gm,0)).status,400);
 assert.equal((await revive(gm,1000)).status,400);
 assert.equal((await revive(gm,1.5)).status,400);
 const revived=await revive(gm,2);
 assert.equal(revived.status,200);
 assert.equal(revived.json.character.hp,2);
 assert.deepEqual(revived.json.character.deaths,{success:0,failure:0});
 assert.ok(!revived.json.character.conditions.includes('unconscious'));
 assert.ok(revived.json.character.conditions.includes('prone'));
 assert.equal((await revive(gm,2)).status,409);
 assert.equal((await revive(gm,2,revived.json.version)).status,400);
 c=(await req('/api/characters/'+c.character.id,undefined,p)).json;
 assert.equal(c.character.hp,2);
 assert.equal(c.character.notes[0].body,'PRIVATE_DIARY_QA');
 // Creation is atomic, owner-scoped and bounded even across concurrent tabs.
 assert.equal((await req('/api/characters',{class:'fighter',name:'Incomplete'},p)).status,400);
 const slotRace=await Promise.all([req('/api/characters',creation('Slot A'),p),req('/api/characters',creation('Slot B'),p)]);
 assert.deepEqual(slotRace.map(x=>x.status).sort(),[201,409]);
 const extra=slotRace.find(x=>x.status===201).json;const deletion='/api/characters/'+extra.character.id+'/delete';
 assert.equal(extra.owner,p.json.user.id);assert.equal(extra.character.items.length,0);assert.equal(extra.character.coins,205);
 assert.equal((await req(deletion,{version:extra.version,confirmDelete:true},gm)).status,403);
 assert.equal((await req(deletion,{version:extra.version,confirmDelete:true},p,{'x-csrf-token':'bad'})).status,403);
 assert.equal((await req(deletion,{version:extra.version},p)).status,400);
 assert.equal((await req(deletion,{version:extra.version-1,confirmDelete:true},p)).status,409);
 assert.equal((await req('/api/characters/'+extra.character.id,undefined,p)).status,200);
 assert.equal((await req('/api/gm/groups/move',{characterId:extra.character.id,groupId:otherGroup.id,expectedGroupId:''},gm)).status,200);
 assert.equal((await req(deletion,{version:extra.version,confirmDelete:true},p)).status,200);
 assert.ok(!(await req('/api/gm/dashboard',undefined,gm)).json.memberships.some(m=>m.character_id===extra.character.id));
 assert.equal((await req('/api/characters/'+extra.character.id,undefined,p)).status,404);
 assert.equal((await req(deletion,{version:extra.version,confirmDelete:true},p)).status,404);
 const replacement=await req('/api/characters',creation('Replacement','monk'),p);assert.equal(replacement.status,201);
 for(let i=0;i<4;i++)assert.equal((await req('/api/characters',creation('Master '+i),gm)).status,201);
 assert.equal((await req('/api/characters',creation('Sixth'),gm)).status,409);
 assert.equal((await req('/api/characters/'+masterChar.character.id+'/delete',{version:masterChar.version,confirmDelete:true},p)).status,404);
 assert.equal((await req('/api/characters/'+masterChar.character.id+'/delete',{version:masterChar.version,confirmDelete:true},gm)).status,200);
 // Persist the expanded class, subclass, resource and effect state through HTTP and restart.
 const barbarianCreated=await req('/api/characters',creation('Master barbarian','barbarian'),gm);assert.equal(barbarianCreated.status,201);let barbarian=barbarianCreated.json;
 const barbPath='/api/characters/'+barbarian.character.id;
 async function barbAction(kind,payload={}){const response=await req(barbPath+'/action',{kind,version:barbarian.version,payload},gm);assert.equal(response.status,200,JSON.stringify(response.json));barbarian=response.json;}
 await barbAction('level');
 await barbAction('level',{subclass:'zealot',classSkill:['animalHandling','athletics','intimidation','nature','perception','survival'].find(k=>!barbarian.character.skills.includes(k))});
 await barbAction('rage');await barbAction('resource',{key:'warriorGods',count:1});
 await barbAction('itemAdd',{key:'giant-hill',qty:1});await barbAction('itemUse',{id:barbarian.character.items.at(-1).id});
 assert.equal(barbarian.character.subclass,'zealot');assert.equal(barbarian.character.used.rage,1);assert.equal(barbarian.character.used.warriorGods,1);assert.equal(barbarian.character.effects[0].effect.strength,21);
 const savedBarbarian=structuredClone(barbarian.character);
 const monkPath='/api/characters/'+replacement.json.character.id;let monkRow=replacement.json;
 async function monkAction(kind,payload={}){const response=await req(monkPath+'/action',{kind,version:monkRow.version,payload},gm);assert.equal(response.status,200,JSON.stringify(response.json));monkRow=response.json;}
 await monkAction('level',{classId:'monk'});
 await monkAction('level',{classId:'fighter',style:'archery',multiMasteries:['longbow','longsword','spear']});
 await monkAction('level',{classId:'monk',subclass:'shadow'});
 await monkAction('monkAction',{type:'darkness'});
 assert.deepEqual(monkRow.character.classLevels,{monk:3,fighter:1});assert.equal(monkRow.character.used.focus,1);assert.equal(monkRow.character.concentration,'darkness');
 const savedMonk=structuredClone(monkRow.character);
 assert.deepEqual((await req('/api/gm/dashboard',undefined,gm)).json.characters.find(c=>c.id===monkRow.character.id).classLevels,{monk:3,fighter:1});

 const loginRace=await Promise.all([req('/api/account',{login:'contested',name:'GM'},gm),req('/api/account',{login:'contested',name:'Player'},p)]);assert.deepEqual(loginRace.map(x=>x.status).sort(),[200,409]);
 await req('/api/account',{login:alias,name:'Renamed Player'},p);
 const races=await Promise.all([req(path,{kind:'heal',version:c.version,payload:{amount:1}},p),req(path,{kind:'heal',version:c.version,payload:{amount:1}},p)]);assert.deepEqual(races.map(x=>x.status).sort(),[200,409]);
 const tabletopId=await tabletopHTTP(req,gm,p,c.character.id,otherGroup.id,base);
 const snap=join(dir,storage==='postgres'?'backup.json':'backup.sqlite');
 const backed=spawnSync(process.execPath,['scripts/backup.mjs',snap],{cwd:new URL('..',import.meta.url),env:{...env,AERDA_DATA_DIR:dir},timeout:45000});assert.equal(backed.status,0,'backup failed');
 let full;
 if(storage==='sqlite'){
   const copied=new DatabaseSync(snap,{readOnly:true});assert.equal(copied.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(copied.prepare('SELECT count(*) n FROM users').get().n,2);copied.close();
   const source=await openDatabase({filename:snap});try{full=await snapshot(source);}finally{await source.close();}
 }else full=JSON.parse(await readFile(snap,'utf8'));
 const target=await openDatabase({filename:join(dir,'restored.sqlite')});
 try{
   await restore(target,full);assert.ok(await target.get('SELECT id FROM tabletop_rooms WHERE id=?',tabletopId));assert.equal((await target.get('SELECT group_id FROM character_group_members WHERE character_id=?',c.character.id)).group_id,otherGroup.id);assert.equal((await target.get('SELECT count(*) n FROM users')).n,2);
   assert.ok(full.tables.settings.some(x=>x.key==='login:'+alias));assert.ok(!full.tables.characters.some(x=>x.id===extra.character.id));
   assert.equal((await target.get('SELECT password FROM users WHERE id=?',p.json.user.id)).password,full.tables.users.find(u=>u.id===p.json.user.id).password);
   assert.equal((await target.get('SELECT state FROM characters WHERE id=?',c.character.id)).state,full.tables.characters.find(x=>x.id===c.character.id).state);
   await assert.rejects(restore(target,full),/пустую базу/);assert.equal((await target.get('SELECT count(*) n FROM users')).n,2);
 }finally{await target.close();}
 await stop();
 if(storage==='postgres'){dir=await mkdtemp(join(tmpdir(),'aerda-new-instance-'));dirs.push(dir);}
 await start();assert.equal((await req('/api/gm/dashboard',undefined,gm)).json.memberships.find(m=>m.character_id===c.character.id).group_id,otherGroup.id);assert.equal((await req('/api/session',undefined,gm)).json.user.id,gm.json.user.id);
 const restoredTable=(await req('/api/tabletop/rooms/'+tabletopId,undefined,p)).json.state;
 assert.equal(restoredTable.scenes[0].combat.round,2);
 assert.equal(restoredTable.story.mode,'battle');
 assert.equal(restoredTable.story.event.description,'Bell');
 assert.equal(restoredTable.story.history[0].description,'Read this');
 assert.ok(!JSON.stringify(restoredTable).includes('PRIVATE_NOTES'));
 assert.deepEqual((await req(barbPath,undefined,gm)).json.character,savedBarbarian);
 assert.deepEqual((await req(monkPath,undefined,p)).json.character,savedMonk);
 const relog=await req('/api/login',{id:alias,password});assert.equal(relog.status,200);const persisted=(await req('/api/characters/'+c.character.id,undefined,relog)).json;assert.equal(persisted.character.notes[0].body,'PRIVATE_DIARY_QA');
 await req('/api/gm/access',{id:p.json.user.id,active:false},gm);assert.equal((await req('/api/characters',undefined,relog)).status,401);assert.equal((await req('/api/login',{id:p.json.user.id,password})).status,401);
 }finally{if(proc&&proc.exitCode===null)await stop();for(const d of dirs)await rm(d,{recursive:true,force:true});if(admin){try{await admin.exec(`DROP SCHEMA ${namespace} CASCADE`);}finally{await admin.close();}}}
});
