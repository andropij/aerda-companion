// Isolated UI fixture: no authentication, campaign data or server API calls.
import * as E from './engine.mjs';
import {createCharacter,characterLimit} from './characters.mjs';
let user={id:'DEMO-MASTER',name:'Мастер · демонстрация',role:'gm',login:'demo_master'};
const settings={hpMode:'fixed',formURL:''};
const undo=new Map();
let rows=['fighter','ranger','rogue'].map((cls,i)=>({character:E.create(cls,['Роланд','Эйрин','Силь'][i]),owner:i===2?'DEMO-PLAYER':user.id,ownerName:i===2?'Игрок · пример':user.name,privateNotes:i===2,version:1,allowed:20,canUndo:false}));
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
window.fetch=async(path,options={})=>{
  if(!String(path).startsWith('/api/'))throw Error('В демонстрации сетевые запросы отключены.');
  const b=options.body?JSON.parse(options.body):null;
  try{
    if(path==='/api/session')return response({user,csrf:'demo',setupRequired:false,preview:true,demo:true});
    if(path==='/api/characters'&&!b)return response({characters:user.role==='gm'?rows:rows.filter(r=>r.owner===user.id),settings,characterLimit:characterLimit(user.role)});
    if(path==='/api/characters'&&b){if(rows.filter(r=>r.owner===user.id).length>=characterLimit(user.role))return response({error:'Все слоты заняты'},409);const row={character:createCharacter(b),owner:user.id,ownerName:user.name,version:1,allowed:20,privateNotes:false};rows.push(row);return response(row,201);}
    if(path==='/api/demo/role'){user=b.role==='player'?{id:'DEMO-PLAYER',name:'Игрок · пример',role:'player',login:'demo_player'}:{id:'DEMO-MASTER',name:'Мастер · демонстрация',role:'gm',login:'demo_master'};rows.forEach(r=>{r.privateNotes=r.owner!==user.id;});return response({user});}
    const deletion=String(path).match(/^\/api\/characters\/([a-f0-9-]+)\/delete$/);
    if(deletion){const row=rows.find(r=>r.character.id===deletion[1]);if(!row||row.owner!==user.id)return response({error:'Можно удалить только своего персонажа'},403);if(row.version!==b.version)return response({error:'Персонаж изменился'},409);if(b.confirmDelete!==true)throw Error('Подтвердите безвозвратное удаление');rows=rows.filter(r=>r!==row);undo.delete(row.character.id);return response({ok:true,id:row.character.id});}
    if(path==='/api/account'){user={...user,login:b.login.toLowerCase(),name:b.name};return response({user});}
    if(path==='/api/knowledge')return response({notes:[]});
    if(path==='/api/gm/dashboard')return response({players:[{...user,active:true},{id:'DEMO-PLAYER',name:'Игрок · пример',role:'player',active:true}],characters:rows.map(r=>({...r.character,owner:r.owner,allowed:r.allowed})),feedback:[],settings});
    if(path==='/api/gm/settings'){Object.assign(settings,b);return response(settings);}
    if(path==='/api/gm/level'){rows.find(r=>r.character.id===b.id).allowed=b.level;return response({ok:true});}
    const match=String(path).match(/^\/api\/characters\/([a-f0-9-]+)\/action$/);
    if(match){const row=rows.find(r=>r.character.id===match[1]);if(!row)throw Error('Персонаж не найден');let copy=structuredClone(row.character),result;if(b.kind==='undoLevel'){if(!undo.has(row.character.id))throw Error('Повышение уже нельзя отменить');copy=undo.get(row.character.id);undo.delete(copy.id);row.canUndo=false;result={message:'Повышение отменено'};}else{const before=structuredClone(copy);result=E.apply(copy,b.kind,b.payload,settings);if(b.kind==='level'){undo.set(copy.id,before);row.canUndo=true;}else{undo.delete(copy.id);row.canUndo=false;}}row.character=copy;row.version++;return response({...row,...result});}
    throw Error('Эта операция доступна в тестовом приложении после входа. Демонстрация проверяет интерфейс на вымышленных персонажах.');
  }catch(e){return response({error:e.message},400);}
};
await import('./app.mjs');
