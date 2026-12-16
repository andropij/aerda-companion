// Fictional, local-only fixture. Never reads or writes the campaign database.
import {temple} from './dungeon-demo.mjs';
import * as E from './engine.mjs';
import {initialTable,newScene,transition,visibleTable} from './tabletop-model.mjs';
const roomId='10000000-0000-4000-8000-000000000001',sceneId='20000000-0000-4000-8000-000000000001';
const roles=['Мастер','Роланд','Эйрин','Силь'].map((name,i)=>({name,id:i?'DEMO-PLAYER-'+i:'DEMO-MASTER',role:i?'player':'gm'}));
let user=roles[0],version=1;
const roster=['fighter','ranger','rogue'].map((cls,i)=>{const c=E.create(cls,['Роланд','Эйрин','Силь'][i]),d=E.derive(c);return{id:c.id,owner:roles[i+1].id,name:c.name,hp:c.hp,maxHp:d.maxHp,ac:d.ac,speed:d.speed,conditions:[],source:c};});
const state=initialTable(),scene=newScene(sceneId,'Засада на лесной дороге');state.scenes.push(scene);
state.world.locations=[{id:E.id(),name:'Тихая гавань',description:'Небольшой порт у южной дороги. Здесь отряд собирается перед следующим походом.',x:290,y:580,visible:true,sceneId:null},{id:E.id(),name:'Лесная дорога',description:'Между соснами замечены свежие следы. Торговцы говорят о разбойниках — стоит быть начеку.',x:470,y:420,visible:true,sceneId},{id:E.id(),name:'Северный перевал',description:'Старая тропа поднимается к горному хребту. С вершины видны дальние долины.',x:570,y:230,visible:true,sceneId:null},{id:E.id(),name:'Забытое святилище',description:'Скрытая заметка мастера: здесь отряд найдёт следующую зацепку.',x:750,y:590,visible:false,sceneId:null}];
const ctx=()=>({gm:user.role==='gm',userId:user.id,roster,id:E.id,rollDice:f=>E.dice(f),rollInitiative:(t,c)=>c?E.rollTest(c.source,'initiative',null,t.initiativeMode||'normal').total:E.d20(t.bonus,t.initiativeMode||'normal').total});
for(const [i,c] of roster.entries())transition(state,'token',{sceneId,characterId:c.id,x:7+i*2,y:10-i,size:1,visible:true,initiative:15-i*3},ctx());
for(let i=0;i<3;i++)transition(state,'token',{sceneId,name:i===2?'Дозорный в лесу':'Разбойник '+(i+1),hp:11,maxHp:11,ac:12,bonus:1,x:15+i,y:5+i*2,size:1,visible:i!==2,initiative:13-i*3},ctx());
const mapId='30000000-0000-4000-8000-000000000001',heroArt='30000000-0000-4000-8000-000000000002',enemyArt='30000000-0000-4000-8000-000000000003',partyArt='30000000-0000-4000-8000-000000000004';
const library=[{id:mapId,kind:'map',name:'Лесная дорога',folder:'Северный поход',width:1200,height:800,bytes:1438,previewUrl:'/tabletop-encounter.svg',tiled:false},...[['Герой со щитом',heroArt,'hero'],['Разбойник',enemyArt,'bandit'],['Отряд путешественников',partyArt,'party']].map(([name,id,file])=>({id,kind:'token',name,folder:'Северный поход',width:256,height:256,bytes:1024,previewUrl:`/tabletop-token-${file}.svg`,tiled:false}))];
for(const t of scene.tokens)t.imageId=t.characterId?heroArt:enemyArt;
state.world.party={name:'Северный отряд',x:3500,y:5400,imageId:partyArt};
scene.assetId=mapId;
transition(state,'startCombat',{sceneId},ctx());
const templeBattle=structuredClone(scene);
templeBattle.id=E.id();templeBattle.name='Алтарь под водой';
const floor={id:E.id(),kind:'map',name:'Алтарь под водой',folder:'Храм',width:1200,height:800,bytes:4800,previewUrl:'/dungeon-floor.svg',tiled:false};
library.push(floor);templeBattle.assetId=floor.id;
templeBattle.tokens.filter(t=>!t.characterId).forEach((t,i)=>{t.name=['Служитель','Монах','Тень'][i];t.imageId=null;});
state.scenes.push(templeBattle);
const shrine={id:E.id(),name:'Затопленный храм',description:'Из вод залива выступает колокольня. Под ней уцелели ступени.',x:750,y:340,visible:true,sceneId:null};
state.world.locations.push(shrine);
temple(state,ctx(),templeBattle.id,shrine.id);
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const present=()=>({id:roomId,name:'Северный поход',groupId:'demo-group',version,isGM:user.role==='gm',uploads:true,media:user.role==='gm'?library:library.filter(a=>JSON.stringify(visibleTable(state,roster,false,user.id)).includes(a.id)).map(({id,kind,previewUrl,width,height})=>({id,kind,previewUrl,width,height})),state:visibleTable(state,roster,user.role==='gm',user.id),roster:(user.role==='gm'?roster:roster.filter(c=>c.owner===user.id)).map(({source,...c})=>c),assets:[]});
window.fetch=async(path,options={})=>{
 const b=typeof options.body==='string'?JSON.parse(options.body):{};
 try{
  if(path==='/api/tabletop/library')return response({uploads:true,assets:library});
  if(path.startsWith('/api/tabletop/library/upload?')){
   const params=new URL(path,location.href).searchParams,file=options.body,kind=params.get('kind');
   if(file.size>20*1024*1024)throw Error('В демо — файлы до 20 МБ. Большие карты до 160 МБ загружаются в настоящей тестовой комнате.');
   if(kind==='audio'){
    if(file.size>12*1024*1024||!['audio/mpeg','audio/mp3'].includes(file.type))throw Error('Нужен MP3 до 12 МБ');
    const item={id:E.id(),kind,name:params.get('name'),folder:params.get('folder'),bytes:file.size,previewUrl:URL.createObjectURL(file)};library.push(item);return response(item,201);
   }
   const bitmap=await createImageBitmap(file),max=kind==='map'?2048:512,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
   const blob=await new Promise(r=>canvas.toBlob(r,'image/webp',.85));if(!blob)throw Error('Изображение не обработано');
   const item={id:E.id(),kind,name:params.get('name'),folder:params.get('folder'),width:canvas.width,height:canvas.height,bytes:blob.size,tiled:false,previewUrl:URL.createObjectURL(blob)};library.push(item);return response(item,201);
  }
  if(path.startsWith('/api/tabletop/library/')){const item=library.find(a=>path.endsWith('/'+a.id));if(!item)throw Error('Файл не найден');item.name=b.name;item.folder=b.folder;return response({assets:library});}
  if(path==='/api/session')return response({user,roles,csrf:'demo',preview:true,demo:true});
  if(path==='/api/tabletop/demoRole'){
   user=roles.find(u=>u.id===b.user)||(user.role==='gm'?roles[1]:roles[0]);
   if(user.role==='player'&&state.dungeon?.groups.every(g=>!g.current)&&!state.activeSceneId)state.activeSceneId=sceneId;
   return response({ok:true});
  }
  if(path==='/api/tabletop/rooms')return response({rooms:[{id:roomId,name:'Северный поход',isGM:user.role==='gm'}],groups:[{id:'demo-group',name:'Северный отряд'}]});
  if(path===`/api/tabletop/rooms/${roomId}`)return response(present());
  if(path===`/api/tabletop/rooms/${roomId}/action`){if(b.version!==version)return response({error:'Стол изменился'},409);const draft=structuredClone(state);transition(draft,b.action,{...b.payload,actor:user.name},ctx());Object.assign(state,draft);version++;return response(present());}
  throw Error('Эта настройка доступна в тестовом приложении после входа. Демонстрация работает только в этой вкладке.');
 }catch(e){return response({error:e.message},e.status||400);}
};
if(new URLSearchParams(location.search).get('scene')==='encounter')state.activeSceneId=sceneId;
location.hash=roomId;
await import('./tabletop-ui.mjs');
