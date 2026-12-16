import {explore,cleanMap,roomPlan} from './exploration.mjs';
import {control,syncGroups,partyFor,heroesFor,partyList,regroup,startAll,startAssignments,fresh} from './expeditions.mjs';
// Exploration is part of the versioned table snapshot, never a separate client save.
export const artwork={font:'Купель',cells:'Кельи',refectory:'Трапезная',baths:'Зал омовения',altar:'Молитвенный зал',light:'Свет колокола'};
export const music={depths:'Глубины',sanctum:'Обитель',dread:'Тревога',silent:'Без музыки'};
export const ambience={water:'Капли и вода',wind:'Дальний ветер',fire:'Огонь',silent:'Тишина'};
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const check=(condition,message)=>{if(!condition)fail(400,message);};
const text=(value,max,required=false)=>{
 const s=value??'';
 check(typeof s==='string' && s.trim().length<=max && (!required||s.trim()),'Проверь заполнение полей и длину текста');
 return s.trim();
};
function choice(v,options,defaultValue=''){
 if(!v)return defaultValue;
 check(options.includes(v),'Неизвестный вариант настройки');
 return v;
}
const fileId=v=>{
 if(!v)return null;
 check(typeof v==='string' && /^[a-f0-9-]{36}$/.test(v),'Выбери файл из библиотеки');
 return v;
};
const track=(v,bank)=>typeof v==='string' && Object.hasOwn(bank,v) ? v : fileId(v)||'';
function sound(data){
 return {music:track(data.music,music),ambience:track(data.ambience,ambience)};
}
function content(p,required=false){
 return {name:text(p.name,70,true),description:text(p.description,3500,required),art:typeof p.art==='string'&&Object.hasOwn(artwork,p.art)?p.art:fileId(p.art),
  voice:fileId(p.voice),...sound(p)};
}
// Validate all user-supplied media references against the GM's own library.
export function storyAssets(page){
 const items=[];
 if(!page)return items;
 if(page.art&&!Object.hasOwn(artwork,page.art))items.push([page.art,'map']);
 if(page.voice)items.push([page.voice,'audio']);
 for(const [key,bank] of [['music',music],['ambience',ambience]]){
  if(page[key]&&!Object.hasOwn(bank,page[key]))items.push([page[key],'audio']);
 }
 return items;
}
export function blankDungeon(){
 return {name:'Новое подземелье',locationId:null,music:'depths',ambience:'water',control:'gm',freeSplit:true,rooms:[],starts:[]};
}
const find=(d,id)=>d.rooms.find(r=>r.id===id)||fail(400,'Комната подземелья не найдена');
const doors=(g,r,map)=>r.exits.filter((e,i)=>(e.when==='always'||e.when===(g.event?'after':'before'))&&(!map.discover||map.markers[i]!=null));
function record(g,r,page){
 g.history.push({name:r.name,event:page===r?'':page.name,description:page.description});
 g.history=g.history.slice(-30);
}
function arrive(g,r,id,roster){
 g.mode='explore';g.current=r.id;g.event=false;g.open=true;
 fresh(g,id);record(g,r,r);
 const memory=g.maps[r.id];
 if(memory)memory.positions={};
 explore(g,r,heroesFor(g,roster),null);
}
export function pauseDungeon(state){
 const d=state.dungeon;
 if(d)for(const g of d.groups||[]){g.mode='idle';g.votes=[];g.turn=null;}
}
export function activeBattle(d,g){
 return g?.mode==='battle'?find(d,g.current).battle:null;
}
export function storyView(d,roster,userId,gm=false){
 if(!d)return null;
 const g=partyFor(d,userId,gm);
 if(!g||g.mode==='idle'||!g.current)return null;
 const r=find(d,g.current),event=g.event?r.event:null;
 const map=explore(g,r,heroesFor(g,roster),userId,gm);
 const exits=g.open&&g.mode==='explore'?doors(g,r,map).map(e=>({
  id:e.id,label:e.label,count:g.votes.filter(v=>v.exit===e.id).length,
  pin:map.markers[r.exits.indexOf(e)],mine:g.votes.some(v=>v.user===userId&&v.exit===e.id)
 })):[];
 delete map.markers;
 return {name:d.name,mode:g.mode,room:r.name,description:r.description,art:event?.art||r.art||'font',
  voice:r.voice,event:event?{name:event.name,description:event.description,voice:event.voice,cue:event.cue}:null,
  music:event?.music||r.music||d.music,ambience:event?.ambience||r.ambience||d.ambience,
  exits,open:g.open,control:g.control||control(d),turn:g.turn,history:g.history,map,
  party:g.id,parties:partyList(d,g,roster,gm),freeSplit:d.freeSplit!==false,
  total:g.members.length,needed:Math.floor(g.members.length/2)+1};
}
function refreshRoom(d,key,id,resetMap=false){
 for(const team of d.groups){
  if(resetMap)delete team.maps[key];
  if(team.current===key){
   if(!find(d,key).event)team.event=false;
   fresh(team,id);
  }
 }
}
function planFor(room){
 if(room.plan&&room.plan.markers.length>room.exits.length)room.plan.markers.length=room.exits.length;
 if(room.plan)room.plan=roomPlan(room);
}
function writeRoom(state,p,id){
 const d=state.dungeon,old=p.id?find(d,p.id):null;
 if(!old)check(d.rooms.length<40,'До 40 комнат в подземелье');
 const room={id:old?.id||id(),...content(p,true),notes:text(p.notes,3000),event:p.event?content(p.event):null,
  battle:p.battle||null,exits:[]};
 if(room.battle)check(state.scenes.some(s=>s.id===room.battle),'Боевая сцена не найдена');
 if(room.event)room.event.cue=choice(p.event.cue,['bell','rumble','silent'],'bell');
 check(Array.isArray(p.exits)&&p.exits.length<=8,'До 8 проходов из комнаты');
 room.exits=p.exits.map(e=>{
  check(e && typeof e==='object' && e.to!==room.id,'Проверь проход');
  const to=find(d,e.to).id;
  const when=choice(e.when,['always','after','before'],'always');
  check(when==='always'||room.event,'Для условного прохода нужно событие');
  return {id:id(),label:text(e.label,80,true),to,when};
 });
 if(!old)d.rooms.push(room);
 else{
  if(d.groups.some(g=>g.current===room.id&&g.mode==='battle')&&old.battle!==room.battle)fail(400,'Сначала вернись из боя');
  if(old.plan){
   const used=new Set();
   room.plan={...old.plan,markers:room.exits.map(e=>{
    const i=old.exits.findIndex((x,n)=>x.to===e.to&&!used.has(n));
    used.add(i);return old.plan.markers[i]??null;
   })};
   planFor(room);
  }
  Object.assign(old,room);
  refreshRoom(d,room.id,id);
 }
 if(!old&&p.from)link(d,find(d,p.from),room,p,id);
}
function link(d,from,to,p,id){
 check(from!==to,'Выбери другую комнату');
 check(from.exits.length<8&&(!p.back||to.exits.length<8),'До восьми проходов из комнаты');
 const when=choice(p.when,['always','after','before'],'always');
 check(when==='always'||from.event,'Сначала добавь событие в исходную комнату');
 const label=text(p.label,80)||to.name;
 check(!from.exits.some(e=>e.label===label&&e.when===when),'Уже есть проход с такой подписью');
 from.exits.push({id:id(),label,to:to.id,when});
 planFor(from);refreshRoom(d,from.id,id);
 if(p.back&&!to.exits.some(e=>e.to===from.id&&e.when==='always')){
  to.exits.push({id:id(),label:'Назад · '+from.name,to:from.id,when:'always'});
  planFor(to);refreshRoom(d,to.id,id);
 }
}
export function dungeonAction(state,action,p,ctx){
 const {gm,userId,roster,id}=ctx;
 if(!gm&&!['storyChoose','storyStep','storySplit','storyJoin'].includes(action))fail(403,'Подземельем управляет мастер');
 const d=state.dungeon??=blankDungeon();
 syncGroups(d,roster);
 const g=partyFor(d,userId,gm);
 if(!g)fail(403,'Действие доступно участникам группы');
 const enter=(team,r)=>arrive(team,r,id,roster);
 if(action==='storySettings'){
  const loc=p.locationId||null;
  if(loc)check(state.world.locations.some(l=>l.id===loc),'Локация не найдена');
  const next={name:text(p.name,70,true),locationId:loc,control:choice(p.control,['gm','players'],p.instant?'players':control(d)),freeSplit:p.freeSplit??d.freeSplit??true,...sound(p)};
  check(typeof next.freeSplit==='boolean','Проверь режим разделения');
  next.music||='depths';next.ambience||='water';
  Object.assign(d,next);
  for(const team of d.groups){delete team.control;fresh(team,id);}
  return;
 }
 if(action==='storyRoom')return writeRoom(state,p,id);
 if(action==='storyLink')return link(d,find(d,p.from),find(d,p.to),p,id);
 if(action==='storyStarts')return startAssignments(d,p.starts,roster);
 if(action==='storyPlan'){
  const r=find(d,p.id);
  r.plan=cleanMap(p.plan);planFor(r);
  refreshRoom(d,r.id,id,true);return;
 }
 if(action==='storyDelete'){
  const r=find(d,p.id);
  check(p.confirm===true,'Подтверди удаление');
  check(!d.groups.some(team=>team.current===r.id&&team.mode!=='idle'),'Сначала выведи отряды из комнаты');
  d.starts=d.starts.filter(s=>s.room!==r.id);
  d.rooms=d.rooms.filter(x=>x!==r);
  for(const x of d.rooms){
   if(x.plan)x.plan.markers=x.plan.markers.filter((_,i)=>x.exits[i]?.to!==r.id);
   x.exits=x.exits.filter(e=>e.to!==r.id);
  }
  for(const team of d.groups){
   delete team.maps[r.id];
   if(team.current===r.id){team.current=null;team.event=false;}
   fresh(team,id);
  }
  return;
 }
 if(action==='storyFocus'){
  check(d.groups.some(q=>q.id===p.party),'Отряд уже изменился');d.focus=p.party;
  state.activeSceneId=activeBattle(d,partyFor(d,null,true));return;
 }
 if(action==='storyStart'){
  const r=find(d,p.id);
  if(p.resume&&g.current===r.id){
   for(const team of d.groups)if(team===g||team.mode==='idle'&&team.current){
    team.mode='explore';fresh(team,id);
   }
  }else if(p.restart===true||d.groups.every(q=>q.mode==='idle'))startAll(d,r,roster,id,enter);
  else enter(g,r);
  state.activeSceneId=null;return;
 }
 if(action==='storyStop'){pauseDungeon(state);state.activeSceneId=null;return;}
 if(g.mode!=='explore'||!g.current||p.turn!==g.turn)fail(409,'Сцена изменилась. Выбери действие ещё раз.');
 const r=find(d,g.current);
 if(action==='storySplit'||action==='storyJoin')return regroup(d,g,action,p,ctx);
 if(action==='storyControl'){
  check(['gm','players'].includes(p.control),'Выбери, кто ведёт отряд');
  g.control=p.control;fresh(g,id);
  return;
 }
 if(action==='storyStep'){
  explore(g,r,heroesFor(g,roster),userId,gm,p);return;
 }
 if(action==='storyChoose'){
  if(!g.open)fail(403,'Дождись решения мастера');
  const map=explore(g,r,heroesFor(g,roster),userId,gm);
  const exit=doors(g,r,map).find(e=>e.id===p.exit);
  if(!exit)fail(400,'Проход недоступен');
  if(gm){
   if((g.control||control(d))!=='gm')fail(403,'Сейчас путь выбирают игроки');
   return enter(g,find(d,exit.to));
  }
  g.votes=g.votes.filter(v=>v.user!==userId);
  g.votes.push({user:userId,exit:exit.id});
  if((g.control||control(d))==='players'&&g.votes.filter(v=>v.exit===exit.id).length>g.members.length/2)enter(g,find(d,exit.to));
  return;
 }
 if(action==='storyLock'){g.open=!g.open;fresh(g,id);return;}
 if(action==='storyEvent'){
  check(r.event,'Сначала добавь событие');
  g.event=!g.event;fresh(g,id);
  if(g.event)record(g,r,r.event);return;
 }
 if(action==='storyBattle'){
  check(r.battle&&state.scenes.some(s=>s.id===r.battle),'Сначала привяжи боевую сцену');
  check(!d.groups.some(q=>activeBattle(d,q)===r.battle),'На этом поле уже сражается другой отряд');
  g.mode='battle';state.activeSceneId=r.battle;fresh(g,id);return;
 }
 fail(404,'Действие не найдено');
}
