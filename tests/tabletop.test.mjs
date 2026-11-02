import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialTable,newScene,transition,visibleTable} from '../public/tabletop-model.mjs';
import {jpegInfo,createTabletop} from '../tabletop.mjs';
import {openDatabase,schema} from '../db.mjs';
import * as E from '../public/engine.mjs';

function fixture(){
 const state=initialTable();state.scenes.push(newScene('scene','Forest'));state.activeSceneId='scene';
 const roster=[{id:'hero',owner:'player',name:'Hero',hp:8,maxHp:10,ac:16,speed:30,conditions:[]}];let n=0;
 const ctx={gm:true,userId:'gm',roster,id:()=>String(++n),rollDice:()=>({formula:'1d20',total:14,parts:[]}),rollInitiative:()=>15};
 const act=(action,p={})=>transition(state,action,{sceneId:'scene',...p},ctx);
 act('token',{characterId:'hero',x:2,y:3,visible:true,size:1,initiative:12});
 act('token',{name:'Hidden enemy',hp:10,maxHp:10,ac:12,x:12,y:6,visible:false,initiative:17});
 return{state,roster,ctx,act};
}
test('tabletop hides unshared scenes, NPCs, location secrets and character internals',()=>{
 const {state,roster,act}=fixture();act('createScene',{name:'Secret scene'});act('location',{name:'Secret location',description:'SECRET',x:300,y:400,visible:false});
 const p=visibleTable(state,roster,false,'player');assert.equal(p.scenes.length,1);assert.equal(p.scenes[0].tokens.length,1);assert.ok(!JSON.stringify(p).includes('Secret'));assert.ok(!JSON.stringify(p).includes('Hidden'));assert.equal(p.scenes[0].tokens[0].hp,8);assert.equal(p.scenes[0].tokens[0].canMove,true);
 assert.equal(visibleTable(state,roster,true,'gm').scenes.length,2);
});
test('tabletop enforces own-token movement, active scene, turns, bounds and removes departed characters',()=>{
 const {state,roster,ctx,act}=fixture();ctx.gm=false;ctx.userId='player';
 act('moveToken',{id:'1',x:5,y:5});assert.equal(state.scenes[0].tokens[0].x,5);
 assert.throws(()=>act('moveToken',{id:'2',x:3,y:3}),/своего/);
 assert.throws(()=>act('moveToken',{id:'1',x:24,y:3}),/Число/);
 assert.throws(()=>act('createScene',{name:'hack'}),/мастер/);
 state.activeSceneId=null;assert.throws(()=>act('moveToken',{id:'1',x:3,y:3}),/своего/);state.activeSceneId='scene';
 ctx.gm=true;act('startCombat');ctx.gm=false;assert.throws(()=>act('moveToken',{id:'1',x:3,y:3}),/другого/);
 const p=visibleTable(state,roster,false,'player');assert.equal(p.scenes[0].combat.turnId,null);assert.deepEqual(p.scenes[0].combat.order,['1']);
 assert.equal(visibleTable(state,[],false,'player').scenes[0].tokens.length,0);
});
test('tabletop initiative round, reorder, deletion and sheet-derived values stay consistent',()=>{
 const {state,roster,act}=fixture();act('startCombat');const s=state.scenes[0];assert.equal(s.combat.turnId,'2');act('nextTurn');assert.equal(s.combat.turnId,'1');act('nextTurn');assert.equal(s.combat.round,2);
 assert.throws(()=>act('order',{order:['1','1']}),/порядок/);act('order',{order:['1','2']});assert.equal(s.combat.turnId,'2');
 roster[0].hp=1;roster[0].ac=20;assert.equal(visibleTable(state,roster,true,'gm').scenes[0].tokens[0].ac,20);
 act('deleteToken',{id:'2'});assert.equal(s.combat.turnId,'1');act('deleteToken',{id:'1'});assert.equal(s.combat.round,0);
 assert.throws(()=>act('startCombat'),/Сначала/);
});
test('JPEG uploads reject non-images, truncation, tiny and oversized dimensions',()=>{
 assert.throws(()=>jpegInfo(Buffer.from('<svg onload="alert(1)">')),/JPEG/);
 const jpeg=(width,height)=>Buffer.from([255,216,255,192,0,17,8,height>>8,height&255,width>>8,width&255,3,1,17,0,2,17,0,3,17,0,255,218,0,2,1,2,255,217]);
 assert.deepEqual(jpegInfo(jpeg(1024,768)),{width:1024,height:768});assert.throws(()=>jpegInfo(jpeg(64,64)),/256/);assert.throws(()=>jpegInfo(jpeg(5000,5000)),/4096/);assert.throws(()=>jpegInfo(Buffer.alloc(4*1024*1024)),/3 МБ/);
});
test('identical NPCs share initiative, surprise mode is explicit and late entrants join the order',()=>{
 const {state,ctx,act}=fixture();let rolls=0;ctx.rollInitiative=()=>++rolls;
 for(const name of ['Bandit A','Bandit B'])act('token',{name,hp:10,maxHp:10,ac:12,x:8,y:8,visible:true,size:1,initiative:null,initiativeGroup:'bandits',initiativeMode:'disadvantage'});
 act('rollInitiative');const s=state.scenes[0];assert.equal(rolls,3);assert.equal(s.tokens[2].initiative,s.tokens[3].initiative);assert.equal(s.tokens[2].initiativeMode,'disadvantage');
 act('startCombat');const oldTurn=s.combat.turnId;act('token',{name:'Late arrival',hp:10,maxHp:10,ac:12,x:9,y:9,visible:true,size:1,initiative:null});assert.equal(s.combat.order.at(-1),s.tokens.at(-1).id);assert.equal(s.combat.turnId,oldTurn);assert.equal(s.tokens.at(-1).initiative,4);
});
test('room ACL excludes unrelated GMs, enforces membership and strips private diary from all views',async()=>{
 const db=await openDatabase({filename:':memory:'});
 try{await db.exec(schema);for(const [id,role] of [['gm','gm'],['other','gm'],['player','player']])await db.run('INSERT INTO users(id,name,role,password) VALUES(?,?,?,?)',id,id,role,'unused');
 const c=E.create('fighter','Private hero');c.notes=[{body:'PRIVATE_DIARY_SENTINEL'}];await db.run('INSERT INTO characters(id,owner,state) VALUES(?,?,?)',c.id,'player',JSON.stringify(c));
 await db.run('INSERT INTO character_groups(id,gm_id,name,name_key) VALUES(?,?,?,?)','group','gm','Group','group');await db.run('INSERT INTO character_group_members(gm_id,character_id,group_id) VALUES(?,?,?)','gm',c.id,'group');
 const tt=createTabletop(db),gm={id:'gm',role:'gm'},p={id:'player',role:'player'},other={id:'other',role:'gm'};
 const r=await db.transaction(()=>tt.api(gm,'/api/tabletop/rooms','POST',{name:'Test',groupId:'group'})),path='/api/tabletop/rooms/'+r.id;
 assert.ok(!JSON.stringify(r).includes('PRIVATE_DIARY'));assert.ok(!JSON.stringify(r).includes('source'));
 await assert.rejects(tt.api(other,path,'GET',{}),e=>e.status===404);
 assert.equal((await tt.api(p,'/api/tabletop/rooms','GET',{})).rooms.length,1);
 const pg=await tt.api(p,path,'GET',{});assert.equal(pg.isGM,false);assert.ok(!JSON.stringify(pg).includes('PRIVATE_DIARY'));
 await db.run('DELETE FROM character_group_members WHERE character_id=?',c.id);await assert.rejects(tt.api(p,path,'GET',{}),e=>e.status===404);
 tt.close();
 }finally{await db.close();}
});
