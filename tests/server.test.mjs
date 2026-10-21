import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
test('HTTP: login, invitations, ownership, hidden lore, CSRF, concurrency, level grants, persistence',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'aerda-test-')),token=randomBytes(24).toString('hex'),password=randomBytes(16).toString('hex');
 let proc,base;async function start(){proc=spawn(process.execPath,['server.mjs','--port','0'],{cwd:new URL('..',import.meta.url),env:{...process.env,AERDA_DATA_DIR:dir,AERDA_SETUP_TOKEN:token},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{let out='';proc.stdout.on('data',b=>{out+=b;const m=out.match(/на порту (\d+)/);if(m){base='http://127.0.0.1:'+m[1];resolve();}});proc.once('exit',code=>reject(Error('server exit '+code)));setTimeout(()=>reject(Error('server timeout')),5000).unref();});}
 async function stop(){const ended=once(proc,'exit');proc.kill('SIGTERM');await ended;}
 async function req(path,data,actor={},extra={}){const res=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'content-type':'application/json',...(actor.cookie?{cookie:actor.cookie,'x-csrf-token':actor.csrf}:{}),...extra},body:data===undefined?undefined:JSON.stringify(data)});const json=await res.json();return {status:res.status,json,cookie:res.headers.get('set-cookie')?.split(';')[0],csrf:json.csrf};}
 try{await start();assert.equal((await req('/api/characters')).status,401);assert.equal((await req('/seed/lore.json')).status,404);assert.equal((await req('/server.mjs')).status,404);
 const gm=await req('/api/setup',{token,name:'QA Master',password});assert.equal(gm.status,201);assert.match(gm.cookie,/aerda_session=/);assert.equal((await req('/api/setup',{token,password})).status,403);assert.equal((await req('/api/login',{id:gm.json.user.id,password:'incorrect'})).status,401);
 assert.equal((await req('/api/gm/invite',{},gm,{'x-csrf-token':'bad'})).status,403);assert.equal((await req('/api/gm/invite',{},gm,{origin:'https://other.invalid'})).status,403);
 const invite=await req('/api/gm/invite',{},gm);const p=await req('/api/join',{code:invite.json.code,name:'QA Player',password});assert.equal(p.status,201);assert.equal((await req('/api/join',{code:invite.json.code,password})).status,403);
 assert.equal((await req('/api/gm/dashboard',undefined,p)).status,403);assert.equal((await req('/api/characters',undefined,p)).json.characters.length,0);
 const chars=(await req('/api/characters',undefined,gm)).json.characters;assert.equal(chars.length,3);assert.equal((await req('/api/characters/'+chars[0].character.id,undefined,p)).status,404);
 const hidden=(await req('/api/knowledge',undefined,gm)).json.notes;assert.equal(hidden.length,47);assert.equal((await req('/api/knowledge',undefined,p)).json.notes.length,0);
 await req('/api/gm/note',{id:hidden[0].id,title:'Visible QA',category:'Test',body:'Approved text',grants:[p.json.user.id]},gm);const visible=(await req('/api/knowledge',undefined,p)).json.notes;assert.equal(visible.length,1);assert.deepEqual(Object.keys(visible[0]).sort(),['body','category','id','title']);assert.ok(!JSON.stringify(visible).includes(hidden[0].source));
 let c=(await req('/api/characters',{class:'fighter',name:'Test Fighter'},p)).json;const path='/api/characters/'+c.character.id+'/action';assert.equal((await req(path,{kind:'level',version:c.version},p)).status,403);await req('/api/gm/level',{id:c.character.id,level:2},gm);let up=await req(path,{kind:'level',version:c.version,payload:{}},p);assert.equal(up.json.character.level,2);assert.equal(up.json.canUndo,true);assert.equal((await req(path,{kind:'heal',version:c.version,payload:{amount:1}},p)).status,409);c=(await req(path,{kind:'undoLevel',version:up.json.version},p)).json;assert.equal(c.character.level,1);
 c=(await req(path,{kind:'noteAdd',version:c.version,payload:{body:'PRIVATE_DIARY_QA'}},p)).json;assert.equal(c.character.notes.length,1);const exp=(await req('/api/gm/export',undefined,gm)).json;assert.ok(!JSON.stringify(exp).includes('PRIVATE_DIARY_QA'));
 const snap=join(dir,'backup.sqlite');const backed=spawnSync(process.execPath,['scripts/backup.mjs',snap],{cwd:new URL('..',import.meta.url),env:{...process.env,AERDA_DATA_DIR:dir}});assert.equal(backed.status,0,backed.stderr.toString());const copied=new DatabaseSync(snap,{readOnly:true});assert.equal(copied.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(copied.prepare('SELECT count(*) n FROM users').get().n,2);copied.close();await stop();await start();const relog=await req('/api/login',{id:p.json.user.id,password});assert.equal(relog.status,200);const persisted=(await req('/api/characters/'+c.character.id,undefined,relog)).json;assert.equal(persisted.character.notes[0].body,'PRIVATE_DIARY_QA');
 await req('/api/gm/access',{id:p.json.user.id,active:false},gm);assert.equal((await req('/api/characters',undefined,relog)).status,401);assert.equal((await req('/api/login',{id:p.json.user.id,password})).status,401);
 }finally{if(proc&&proc.exitCode===null)await stop();await rm(dir,{recursive:true,force:true});}
});
