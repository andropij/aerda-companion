// Fictional, local-only fixture. Never reads or writes the campaign database.
import * as E from './engine.mjs';
import {initialTable,newScene,transition,visibleTable} from './tabletop-model.mjs';
const roomId='10000000-0000-4000-8000-000000000001',sceneId='20000000-0000-4000-8000-000000000001';
let user={id:'DEMO-MASTER',name:'Мастер',role:'gm'},version=1;
const roster=['fighter','ranger','rogue'].map((cls,i)=>{const c=E.create(cls,['Роланд','Эйрин','Силь'][i]),d=E.derive(c);return{id:c.id,owner:i===0?'DEMO-PLAYER':'DEMO-ALLY',name:c.name,hp:c.hp,maxHp:d.maxHp,ac:d.ac,speed:d.speed,conditions:[],source:c};});
const state=initialTable(),scene=newScene(sceneId,'Засада на лесной дороге');state.scenes.push(scene);
state.world.locations=[{id:E.id(),name:'Тихая гавань',description:'Небольшой порт у южной дороги. Здесь отряд собирается перед следующим походом.',x:290,y:580,visible:true,sceneId:null},{id:E.id(),name:'Лесная дорога',description:'Между соснами замечены свежие следы. Торговцы говорят о разбойниках — стоит быть начеку.',x:470,y:420,visible:true,sceneId},{id:E.id(),name:'Северный перевал',description:'Старая тропа поднимается к горному хребту. С вершины видны дальние долины.',x:570,y:230,visible:true,sceneId:null},{id:E.id(),name:'Забытое святилище',description:'Скрытая заметка мастера: здесь отряд найдёт следующую зацепку.',x:750,y:590,visible:false,sceneId:null}];
const ctx=()=>({gm:user.role==='gm',userId:user.id,roster,id:E.id,rollDice:f=>E.dice(f),rollInitiative:(t,c)=>c?E.rollTest(c.source,'initiative',null,t.initiativeMode||'normal').total:E.d20(t.bonus,t.initiativeMode||'normal').total});
for(const [i,c] of roster.entries())transition(state,'token',{sceneId,characterId:c.id,x:7+i*2,y:10-i,size:1,visible:true,initiative:15-i*3},ctx());
for(let i=0;i<3;i++)transition(state,'token',{sceneId,name:i===2?'Дозорный в лесу':'Разбойник '+(i+1),hp:11,maxHp:11,ac:12,bonus:1,x:15+i,y:5+i*2,size:1,visible:i!==2,initiative:13-i*3},ctx());
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const present=()=>({id:roomId,name:'Северный поход',groupId:'demo-group',version,isGM:user.role==='gm',uploads:false,state:visibleTable(state,roster,user.role==='gm',user.id),roster:(user.role==='gm'?roster:roster.filter(c=>c.owner===user.id)).map(({source,...c})=>c),assets:[]});
window.fetch=async(path,options={})=>{
 const b=options.body?JSON.parse(options.body):{};
 try{
  if(path==='/api/session')return response({user,csrf:'demo',preview:true,demo:true});
  if(path==='/api/tabletop/demoRole'){user=user.role==='gm'?{id:'DEMO-PLAYER',name:'Роланд · игрок',role:'player'}:{id:'DEMO-MASTER',name:'Мастер',role:'gm'};if(user.role==='player')state.activeSceneId=sceneId;return response({ok:true});}
  if(path==='/api/tabletop/rooms')return response({rooms:[{id:roomId,name:'Северный поход',isGM:user.role==='gm'}],groups:[{id:'demo-group',name:'Северный отряд'}]});
  if(path===`/api/tabletop/rooms/${roomId}`)return response(present());
  if(path===`/api/tabletop/rooms/${roomId}/action`){if(b.version!==version)return response({error:'Стол изменился'},409);transition(state,b.action,{...b.payload,actor:user.name},ctx());version++;return response(present());}
  throw Error('Эта настройка доступна в тестовом приложении после входа. Демонстрация работает только в этой вкладке.');
 }catch(e){return response({error:e.message},e.status||400);}
};
if(new URLSearchParams(location.search).get('scene')==='encounter')state.activeSceneId=sceneId;
location.hash=roomId;
await import('./tabletop-ui.mjs');
