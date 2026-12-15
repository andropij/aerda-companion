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
 return {name:'Новое подземелье',locationId:null,music:'depths',ambience:'water',instant:false,
  rooms:[],current:null,mode:'idle',event:false,open:true,votes:[],turn:null,history:[]};
}
const find=(d,id)=>d.rooms.find(r=>r.id===id)||fail(400,'Комната подземелья не найдена');
const doors=(d,r)=>r.exits.filter(e=>e.when==='always'||e.when===(d.event?'after':'before'));
function record(d,r,page){
 d.history.push({name:r.name,event:page===r?'':page.name,description:page.description});
 d.history=d.history.slice(-30);
}
function refresh(d,id){d.votes=[];d.turn=id();}
function arrive(state,r,id){
 const d=state.dungeon;
 d.mode='explore';d.current=r.id;d.event=false;d.open=true;
 state.activeSceneId=null;
 refresh(d,id);record(d,r,r);
}
export function pauseDungeon(state){
 const d=state.dungeon;
 if(d){d.mode='idle';d.votes=[];d.turn=null;}
}
export function activeVoters(d,roster){
 return d.votes.filter(v=>roster.some(c=>c.owner===v.user));
}
// Only this projection (including explicitly revealed journal entries) reaches players.
export function storyView(d,roster,userId){
 if(!d||d.mode==='idle'||!d.current)return null;
 const r=find(d,d.current),event=d.event?r.event:null;
 const votes=activeVoters(d,roster);
 const exits=d.open&&d.mode==='explore'?doors(d,r).map(e=>({
  id:e.id,label:e.label,count:votes.filter(v=>v.exit===e.id).length,
  mine:votes.some(v=>v.user===userId&&v.exit===e.id)
 })):[];
 return {name:d.name,mode:d.mode,room:r.name,description:r.description,art:event?.art||r.art||'font',
  voice:r.voice,event:event?{name:event.name,description:event.description,voice:event.voice,cue:event.cue}:null,
  music:event?.music||r.music||d.music,ambience:event?.ambience||r.ambience||d.ambience,
  exits,open:d.open,instant:d.instant,turn:d.turn,history:d.history};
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
  if(d.current===room.id && d.mode==='battle' && old.battle!==room.battle)fail(400,'Сначала вернись из боя');
  Object.assign(old,room);
  if(d.current===room.id){
   if(!room.event)d.event=false;
   refresh(d,id);
  }
 }
 // New rooms can be linked in both directions in a single transaction.
 if(!old && p.from){
  const from=find(d,p.from);
  check(from.exits.length<8,'В исходной комнате уже восемь проходов');
  from.exits.push({id:id(),label:text(p.label,80)||room.name,to:room.id,when:'always'});
  if(p.back){
   check(room.exits.length<8,'Нет места для обратного прохода');
   room.exits.push({id:id(),label:'Назад · '+from.name,to:from.id,when:'always'});
  }
  if(d.current===from.id)refresh(d,id);
 }
}
export function dungeonAction(state,action,p,{gm,userId,roster,id}){
 if(!gm && action!=='storyChoose')fail(403,'Подземельем управляет мастер');
 const d=state.dungeon??=blankDungeon();
 if(action==='storySettings'){
  const loc=p.locationId||null;
  if(loc)check(state.world.locations.some(l=>l.id===loc),'Локация не найдена');
  const next={name:text(p.name,70,true),locationId:loc,instant:p.instant===true,...sound(p)};
  next.music||='depths';next.ambience||='water';
  Object.assign(d,next);refresh(d,id);return;
 }
 if(action==='storyRoom')return writeRoom(state,p,id);
 if(action==='storyDelete'){
  const r=find(d,p.id);
  check(p.confirm===true,'Подтверди удаление');
  check(r.id!==d.current||d.mode==='idle','Сначала выведи отряд из комнаты');
  if(d.current===r.id){d.current=null;d.event=false;}
  d.rooms=d.rooms.filter(x=>x!==r);
  for(const x of d.rooms)x.exits=x.exits.filter(e=>e.to!==r.id);
  refresh(d,id);return;
 }
 if(action==='storyStart'){
  const r=find(d,p.id);
  if(p.resume && d.current===r.id){d.mode='explore';state.activeSceneId=null;refresh(d,id);return;}
  return arrive(state,r,id);
 }
 if(action==='storyStop'){pauseDungeon(state);state.activeSceneId=null;return;}
 if(d.mode!=='explore'||!d.current||p.turn!==d.turn)fail(409,'Сцена изменилась. Выбери действие ещё раз.');
 const r=find(d,d.current);
 if(action==='storyChoose'){
  if(!gm&&!roster.some(c=>c.owner===userId))fail(403,'Выбор доступен участникам группы');
  if(!gm&&!d.open)fail(403,'Дождись решения мастера');
  const exit=doors(d,r).find(e=>e.id===p.exit);
  if(!exit)fail(400,'Проход недоступен');
  if(gm||d.instant)return arrive(state,find(d,exit.to),id);
  d.votes=activeVoters(d,roster).filter(v=>v.user!==userId);
  d.votes.push({user:userId,exit:exit.id});return;
 }
 if(action==='storyLock'){d.open=!d.open;refresh(d,id);return;}
 if(action==='storyEvent'){
  check(r.event,'Сначала добавь событие');
  d.event=!d.event;refresh(d,id);
  if(d.event)record(d,r,r.event);return;
 }
 if(action==='storyBattle'){
  check(r.battle&&state.scenes.some(s=>s.id===r.battle),'Сначала привяжи боевую сцену');
  d.mode='battle';state.activeSceneId=r.battle;refresh(d,id);return;
 }
 fail(404,'Действие не найдено');
}
