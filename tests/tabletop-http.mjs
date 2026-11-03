import assert from 'node:assert/strict';
export async function tabletopHTTP(req,gm,p,characterId,groupId,base){
 assert.equal((await req('/api/tabletop/rooms')).status,401);
 assert.equal((await req('/api/tabletop/rooms',{name:'Denied'},p)).status,403);
 assert.equal((await req('/api/tabletop/rooms',{name:'Denied'},gm,{'x-csrf-token':'bad'})).status,403);
 const created=await req('/api/tabletop/rooms',{name:'QA shared table',groupId},gm);assert.equal(created.status,200,JSON.stringify(created.json));let room=created.json;
 const path='/api/tabletop/rooms/'+room.id;
 assert.equal((await req('/api/tabletop/library',undefined,p)).status,403);
 assert.equal((await req('/api/tabletop/library',undefined,gm)).status,200);
 assert.equal((await req(path+'/action',{version:room.version,action:'moveParty',payload:{x:2500,y:7400}},p)).status,403);
 const moved=await req(path+'/action',{version:room.version,action:'moveParty',payload:{x:2500,y:7400}},gm);assert.equal(moved.status,200);room=moved.json;
 assert.deepEqual((await req(path,undefined,p)).json.state.world.party,{name:'Отряд',x:2500,y:7400,imageId:null});
 assert.equal((await req(path,undefined,p)).status,200);
 assert.equal((await req(path,undefined,p)).json.isGM,false);
 const act=async(action,payload={})=>{const r=await req(path+'/action',{version:room.version,action,payload},gm);assert.equal(r.status,200,JSON.stringify(r.json));room=r.json;return r;};
 await act('createScene',{name:'Secret encounter'});const sceneId=room.state.scenes[0].id;
 await act('location',{name:'Hidden location sentinel',description:'PRIVATE_MAP_SECRET',x:300,y:400,visible:false,sceneId});
 await act('token',{sceneId,characterId,x:3,y:3,visible:true,size:1,initiative:20});const tokenId=room.state.scenes[0].tokens[0].id;
 await act('token',{sceneId,name:'Invisible enemy sentinel',x:10,y:7,hp:10,maxHp:10,ac:12,visible:false,size:1,initiative:15});
 assert.deepEqual((await req(path,undefined,p)).json.state.scenes,[]);
 const abort=new AbortController();let reader;
 try{
  const response=await fetch(base+path+'/events',{headers:{cookie:p.cookie},signal:abort.signal});assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/event-stream/);reader=response.body.getReader();const first=await reader.read();assert.match(new TextDecoder().decode(first.value),/event: sync/);
  await act('showScene',{sceneId});
  const event=await reader.read();assert.match(new TextDecoder().decode(event.value),/event: sync/);assert.ok(!new TextDecoder().decode(event.value).includes('sentinel'));
 }finally{abort.abort();await reader?.cancel().catch(()=>{});}
 let shown=(await req(path,undefined,p)).json;assert.equal(shown.state.scenes[0].tokens.length,1);assert.ok(!JSON.stringify(shown).includes('sentinel'));assert.ok(!JSON.stringify(shown).includes('PRIVATE_'));
 assert.equal((await req(path+'/action',{version:room.version,action:'token',payload:{sceneId,name:'Cheat'}},p)).status,403);
 const race=await Promise.all([req(path+'/action',{version:room.version,action:'moveToken',payload:{sceneId,id:tokenId,x:4,y:4}},p),req(path+'/action',{version:room.version,action:'moveToken',payload:{sceneId,id:tokenId,x:5,y:5}},p)]);assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);room=(await req(path,undefined,gm)).json;
 assert.equal((await req(path+'/action',{version:room.version,action:'moveToken',payload:{sceneId,id:tokenId,x:1000,y:1}},p)).status,400);
 await act('startCombat',{sceneId});await act('nextTurn',{sceneId});assert.equal((await req(path,undefined,p)).json.state.scenes[0].combat.turnId,null);
 assert.equal((await req(path+'/action',{version:room.version,action:'moveToken',payload:{sceneId,id:tokenId,x:6,y:6}},p)).status,403);
 await act('nextTurn',{sceneId});assert.equal(room.state.scenes[0].combat.round,2);
 let sheet=(await req('/api/characters/'+characterId,undefined,p)).json;
 const hurt=await req('/api/characters/'+characterId+'/action',{version:sheet.version,kind:'damage',payload:{amount:1}},p);assert.equal(hurt.status,200);
 shown=(await req(path,undefined,p)).json;assert.equal(shown.state.scenes[0].tokens[0].hp,hurt.json.character.hp);
 assert.equal((await req('/api/gm/groups/move',{characterId,groupId:'',expectedGroupId:groupId},gm)).status,200);assert.equal((await req(path,undefined,p)).status,404);
 assert.equal((await req('/api/gm/groups/move',{characterId,groupId,expectedGroupId:''},gm)).status,200);
 await act('roll',{formula:'2d6+3'});assert.ok(room.state.rolls[0].total>=5&&room.state.rolls[0].total<=15);
 assert.equal((await req('/tabletop-demo.html')).status,404);assert.equal((await req('/tabletop-review.html')).status,404);
 return room.id;
}
