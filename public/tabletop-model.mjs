import {dungeonAction,pauseDungeon,storyView,activeBattle} from './dungeon-model.mjs';
import {syncGroups,partyFor} from './expeditions.mjs';
import {cleanMap} from './exploration.mjs';
// Shared state transitions. The server supplies the authorized roster and role.
export const bad=(status,message)=>{throw Object.assign(Error(message),{status});};
const str=(v,max=80)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)bad(400,`Текст: от 1 до ${max} символов`);return v.trim();};
const int=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)bad(400,`Число: от ${min} до ${max}`);return v;};
const bool=v=>{if(typeof v!=='boolean')bad(400,'Укажите видимость');return v;};
export const initialTable=()=>({world:{assetId:null,locations:[],party:{name:'Отряд',x:3000,y:5500,imageId:null}},scenes:[],activeSceneId:null,rolls:[]});
export const newScene=(id,name)=>({id,name,assetId:null,cols:24,rows:16,tokens:[],combat:{round:0,turnId:null,order:[]}});
const sceneFor=(state,id)=>state.scenes.find(s=>s.id===id)||bad(404,'Сцена не найдена');
export function reconcile(state,roster){
 syncGroups(state.dungeon,roster);
 state.world.party??={name:'Отряд',x:3000,y:5500,imageId:null};
 const ids=new Set(roster.map(c=>c.id));
 for(const s of state.scenes){s.tokens=s.tokens.filter(t=>!t.characterId||ids.has(t.characterId));cleanOrder(s);}
 return state;
}
function cleanOrder(s){
 s.combat.order=s.combat.order.filter(id=>s.tokens.some(t=>t.id===id));
 if(!s.combat.order.length){s.combat={round:0,turnId:null,order:[]};return;}
 if(!s.combat.order.includes(s.combat.turnId))s.combat.turnId=s.combat.order[0];
}
export function visibleTable(source,roster,gm,userId){
 const state=reconcile(structuredClone(source),roster);
 const d=state.dungeon,party=d&&partyFor(d,userId,gm);
 if(d?.groups.some(q=>q.mode!=='idle'))state.activeSceneId=activeBattle(d,party);
 state.story=storyView(d,roster,userId,gm);
 if(!gm)delete state.dungeon;
 state.world.locations=state.world.locations.filter(l=>gm||l.visible).map(l=>({...l,sceneId:gm||l.sceneId===state.activeSceneId?l.sceneId:null}));
 state.scenes=state.scenes.filter(s=>gm||s.id===state.activeSceneId).map(s=>{
  s.tokens=s.tokens.filter(t=>gm||t.visible&&(!state.story||!t.characterId||party.members.includes(roster.find(c=>c.id===t.characterId)?.owner))).map(t=>{
   const c=roster.find(c=>c.id===t.characterId);
   return {...t,...(c?{name:c.name,hp:c.hp,maxHp:c.maxHp,ac:c.ac,speed:c.speed,conditions:c.conditions}:{}),canMove:gm||c?.owner===userId};
  });
  const ids=new Set(s.tokens.map(t=>t.id));
  s.combat={...s.combat,order:s.combat.order.filter(id=>ids.has(id)),turnId:ids.has(s.combat.turnId)?s.combat.turnId:null};
  return s;
 });
 return state;
}
export function transition(state,action,p,{gm,userId,roster,id=()=>crypto.randomUUID(),rollInitiative,rollDice}){
 if(!p||typeof p!=='object'||Array.isArray(p))bad(400,'Некорректное действие');
 if(!['moveToken','roll','storyChoose','storyStep','storySplit','storyJoin'].includes(action)&&!gm)bad(403,'Этим управляет мастер');
 reconcile(state,roster);
 if(typeof action==='string'&&action.startsWith('story'))return dungeonAction(state,action,p,{gm,userId,roster,id});
 const requireAsset=v=>{if(v!==null&&(typeof v!=='string'||!/^[a-f0-9-]{36}$/.test(v)))bad(400,'Карта не найдена');return v;};
 if(action==='moveParty'){state.world.party.x=int(p.x,0,10000);state.world.party.y=int(p.y,0,10000);return;}
 if(action==='partySettings'){state.world.party.name=str(p.name,60);state.world.party.imageId=requireAsset(p.imageId??null);return;}
 if(action==='worldMap'){state.world.assetId=requireAsset(p.assetId);return;}
 if(action==='location'){
  const current=state.world.locations.find(l=>l.id===p.id);
  if(p.id&&!current)bad(404,'Локация не найдена');
  if(!current&&state.world.locations.length>=100)bad(400,'На карте уже 100 локаций');
  if(p.sceneId)sceneFor(state,p.sceneId);
  const location={id:current?.id||id(),name:str(p.name),description:typeof p.description==='string'?p.description.trim().slice(0,2000):'',x:int(p.x,0,1000),y:int(p.y,0,1000),visible:bool(p.visible),sceneId:p.sceneId||null};
  if(current)Object.assign(current,location);else state.world.locations.push(location);return;
 }
 if(action==='deleteLocation'){if(!state.world.locations.some(l=>l.id===p.id))bad(404,'Локация не найдена');if(state.dungeon?.locationId===p.id)state.dungeon.locationId=null;state.world.locations=state.world.locations.filter(l=>l.id!==p.id);return;}
 if(action==='paintField'){
  const field=cleanMap(p.plan,true);
  let s;
  if(p.id)s=sceneFor(state,p.id);
  else{
   if(state.scenes.length>=20)bad(400,'В комнате уже 20 сцен');
   s=newScene(id(),str(p.name));state.scenes.push(s);
  }
  if(s.tokens.some(t=>t.x+t.size>field.cols||t.y+t.size>field.rows))bad(400,'Увеличь поле, чтобы все фигурки поместились');
  Object.assign(s,{name:str(p.name),cols:field.cols,rows:field.rows,field,assetId:null});
  return;
 }
 if(action==='createScene'){if(state.scenes.length>=20)bad(400,'В комнате уже 20 сцен');state.scenes.push(newScene(id(),str(p.name)));return;}
 if(action==='showScene'){if(p.sceneId!==null)sceneFor(state,p.sceneId);pauseDungeon(state);state.activeSceneId=p.sceneId;return;}
 if(action==='roll'){
  const result=rollDice(str(p.formula,40));state.rolls.unshift({id:id(),name:str(p.actor,60),formula:result.formula,total:result.total,parts:result.parts,time:Date.now()});state.rolls=state.rolls.slice(0,30);return;
 }
 const s=sceneFor(state,p.sceneId);
 if(action==='editScene'){
  const cols=int(p.cols,8,60),rows=int(p.rows,8,60);
  if(s.tokens.some(t=>t.x+t.size>cols||t.y+t.size>rows))bad(400,'Сначала переместите фигурки внутрь новой сетки');
  if(s.field&&!p.assetId&&(cols!==s.cols||rows!==s.rows))bad(400,'Измени размер нарисованного поля в конструкторе');
  if(p.assetId)delete s.field;
  s.name=str(p.name);s.cols=cols;s.rows=rows;s.assetId=requireAsset(p.assetId);return;
 }
 if(action==='deleteScene'){
  if(p.confirm!==true)bad(400,'Подтвердите удаление сцены');
  if(state.dungeon){
   for(const g of state.dungeon.groups)if(activeBattle(state.dungeon,g)===s.id){g.mode='explore';g.turn=id();}
   for(const r of state.dungeon.rooms)if(r.battle===s.id)r.battle=null;
  }
  state.scenes=state.scenes.filter(x=>x!==s);if(state.activeSceneId===s.id)state.activeSceneId=null;
  for(const l of state.world.locations)if(l.sceneId===s.id)l.sceneId=null;return;
 }
 if(action==='token'){
  const current=s.tokens.find(t=>t.id===p.id);
  if(p.id&&!current)bad(404,'Фигурка не найдена');
  if(!current&&s.tokens.length>=60)bad(400,'На сцене уже 60 фигурок');
  const characterId=current?.characterId||p.characterId||null,c=roster.find(c=>c.id===characterId);
  if(characterId&&!c)bad(400,'Персонаж не состоит в этой группе');
  if(characterId&&s.tokens.some(t=>t.characterId===characterId&&t!==current))bad(409,'Персонаж уже на сцене');
  const size=int(p.size??1,1,4),maxHp=c?.maxHp??int(p.maxHp,1,9999);
  const token={id:current?.id||id(),characterId,name:c?.name||str(p.name,60),size,x:int(p.x,0,s.cols-size),y:int(p.y,0,s.rows-size),visible:bool(p.visible),hp:c?.hp??int(p.hp,0,maxHp),maxHp,ac:c?.ac??int(p.ac,0,40),initiative:p.initiative===null?null:int(p.initiative,-30,100),bonus:int(p.bonus??0,-20,30)};
  token.imageId=requireAsset(p.imageId===undefined?(current?.imageId||null):p.imageId);
  token.initiativeMode=p.initiativeMode||'normal';if(!['normal','advantage','disadvantage'].includes(token.initiativeMode))bad(400,'Режим инициативы не найден');
  token.initiativeGroup=!characterId&&p.initiativeGroup?str(p.initiativeGroup,60):'';
  if(s.combat.round&&token.initiative===null)token.initiative=rollInitiative(token,c);
  if(current)Object.assign(current,token);else {s.tokens.push(token);if(s.combat.round)s.combat.order.push(token.id);}return;
 }
 if(action==='moveToken'){
  const t=s.tokens.find(t=>t.id===p.id);if(!t)bad(404,'Фигурка не найдена');
  const d=state.dungeon;
  const active=d?.groups.some(g=>g.mode!=='idle')?activeBattle(d,partyFor(d,userId,gm)):state.activeSceneId;
  if(!gm&&(active!==s.id||!t.visible||!roster.some(c=>c.id===t.characterId&&c.owner===userId)))bad(403,'Можно двигать только своего героя на общей сцене');
  if(!gm&&s.combat.round&&s.combat.turnId!==t.id)bad(403,'Сейчас ход другого участника');
  t.x=int(p.x,0,s.cols-t.size);t.y=int(p.y,0,s.rows-t.size);return;
 }
 if(action==='deleteToken'){if(!s.tokens.some(t=>t.id===p.id))bad(404,'Фигурка не найдена');s.tokens=s.tokens.filter(t=>t.id!==p.id);cleanOrder(s);return;}
 if(action==='rollInitiative'){
  const groups=new Map();
  for(const t of s.tokens){
   const key=!t.characterId&&t.initiativeGroup,previous=key&&groups.get(key);
   if(previous){if(previous.bonus!==t.bonus||previous.mode!==(t.initiativeMode||'normal'))bad(400,'Одинаковым противникам задайте одинаковые бонус и режим инициативы');t.initiative=previous.value;}
   else {t.initiative=rollInitiative(t,roster.find(c=>c.id===t.characterId));if(key)groups.set(key,{value:t.initiative,bonus:t.bonus,mode:t.initiativeMode||'normal'});}
  }return;
 }
 if(action==='startCombat'){
  if(!s.tokens.length||s.tokens.some(t=>t.initiative===null))bad(400,'Сначала задайте или бросьте инициативу всем участникам');
  const order=[...s.tokens].sort((a,b)=>b.initiative-a.initiative).map(t=>t.id);s.combat={round:1,turnId:order[0],order};return;
 }
 if(action==='stopCombat'){s.combat={round:0,turnId:null,order:[]};return;}
 if(action==='nextTurn'){
  if(!s.combat.round)bad(400,'Сначала начните бой');
  let n=s.combat.order.indexOf(s.combat.turnId)+1;if(n>=s.combat.order.length){n=0;s.combat.round++;}
  s.combat.turnId=s.combat.order[n];return;
 }
 if(action==='order'){
  if(!s.combat.round||!Array.isArray(p.order)||p.order.length!==s.combat.order.length||new Set(p.order).size!==p.order.length||p.order.some(x=>!s.combat.order.includes(x)))bad(400,'Проверьте порядок инициативы');
  s.combat.order=p.order;return;
 }
 bad(404,'Действие не найдено');
}
