import {template,roomPlan,terrain,colors,lights,cleanMap} from './exploration.mjs';

export function workshop({getRoom,dialog,modal,act,esc,icon,command,report,viewMap,manage,editor}){
 const state=()=>getRoom().state;
 const rooms=()=>state().dungeon?.rooms||[];
 const find=id=>rooms().find(r=>r.id===id);
 const here=()=>state().dungeon?.groups.find(g=>g.id===state().dungeon.focus)?.current;
 const options=(list,id)=>list.map(r=>'<option value="'+esc(r.id)+'" '+(id===r.id?'selected':'')+'>'+esc(r.name)+'</option>').join('');
 const optionsFrom=(obj,id)=>options(Object.entries(obj).map(([id,name])=>({id,name})),id);
 const button=(label,k,id='',style='ghost')=>act(label,'work:'+k,'data-id="'+esc(id)+'"',style);
 const back=()=>button('← В конструктор','home');
 const save=label=>'<div class="xp-line">'+back()+'<button type="submit" class="btn primary write-btn">'+label+'</button></div>';
 const search=items=>items.length>10?'<input type="search" class="ds-search" aria-label="Поиск" placeholder="Найти…">':'';
 let draft;
 function home(){
  const pages=rooms(),fields=state().scenes,book=state().dungeon;
  const list=pages.map((r,i)=>'<article class="xp-page"><div class="xp-line"><strong>'+String(i+1).padStart(2,'0')+' · '+esc(r.name)+'</strong>'+button('Рассказ','edit',r.id)+'</div>'+
   '<p class="hint">'+(r.event?'Событие · ':'')+(r.battle?'Есть бой · ':'')+(r.plan?'Свой план':'Базовый план')+'</p>'+
   '<div class="xp-line">'+button('План','plan',r.id)+button('Добавить путь','link',r.id)+button('Поле боя','bind',r.id)+'</div></article>').join('');
  const sceneList=fields.map(f=>'<div class="xp-line xp-field"><span>'+esc(f.name)+' · '+f.cols+' × '+f.rows+'</span>'+button('Рисовать','field',f.id)+button('Открыть','view',f.id)+'</div>').join('');
  modal('Конструктор игровых ситуаций','<div class="stack xp-builder">'+
   '<div class="xp-line">'+act('← Исследование','manage')+act('Настройки','settings')+'</div>'+
   '<h3>1. Расскажи, где герои</h3><p class="hint">Начни с одной комнаты. В рассказе есть иллюстрация, звук и событие. Новая комната может сразу получить обратный проход.</p>'+
   '<div class="xp-line">'+act('＋ Комната','new','','primary')+(pages.length?button('Схема развилок','graph')+button('Старт отрядов','starts'):'')+'</div>'+
   '<h3>2. Нарисуй план и свяжи комнаты</h3><p class="hint">Можно оставить готовый план. Для развилки добавь несколько путей из одной комнаты. Игроки увидят только подписи доступных путей.</p>'+
   (pages.length>10?'<input type="search" data-filter=".xp-page" placeholder="Найти комнату…">':'')+
   '<div class="xp-catalog">'+(list||'<p class="hint">Здесь появятся твои комнаты.</p>')+'</div>'+
   '<h3>3. Подготовь бой</h3><p class="hint">Нарисуй поле. У нужной комнаты нажми «Поле боя» и выбери сцену. Открой её, чтобы расставить фигурки.</p>'+
   button('＋ Нарисовать поле боя','field','','primary')+(fields.length>10?'<input type="search" data-filter=".xp-field" placeholder="Найти поле…">':'')+sceneList+
   (pages.length?'<h3>4. Начни исследование</h3><p class="hint">Настройки старта действуют только при новом запуске. Прежнее прохождение будет заменено.</p>'+
    '<form class="stack" data-work="restart"><label>Первая комната'+search(pages)+'<select name="first">'+options(pages,book?.entry||pages[0].id)+'</select></label>'+
    (state().story?'<label class="xp-check"><input type="checkbox" required>Начать заново для всех, сбросить прохождение и туман</label>':'')+
    '<button class="btn primary write-btn">Начать для всех</button></form>':'')+'</div>');
 }
 function graph(id){
  const r=find(id)||find(here())||rooms()[0];
  const tree=r.exits.map(e=>'<div class="xp-path"><span>'+esc(e.label)+'<small>'+(e.when==='after'?'Во время события':e.when==='before'?'До события':'Всегда')+'</small></span><i>→</i>'+button(esc(find(e.to).name),'graph',e.to)+'</div>').join('');
  modal('Схема развилок','<div class="stack xp-builder">'+back()+'<label>Смотреть от комнаты'+search(rooms())+'<select data-change="graph">'+options(rooms(),r.id)+'</select></label>'+
   '<div class="xp-graph"><h3>'+esc(r.name)+'</h3>'+(tree||'<p class="hint">Пока нет выходов</p>')+'</div><p class="hint">Нажми на название справа, чтобы пройти дальше по схеме. Игроки останутся на месте.</p>'+
   '<div class="xp-line">'+button('Изменить рассказ','edit',r.id)+button('Добавить путь','link',r.id,'primary')+'</div></div>');
 }
 function link(r){
  const others=rooms().filter(x=>x!==r);
  modal('Путь из комнаты «'+r.name+'»','<div class="stack xp-builder">'+
   '<p class="hint">Один путь — один вариант выбора в рассказе. Добавь ещё один, чтобы сделать развилку.</p>'+
   button('＋ В новую комнату','child',r.id,'gold')+(others.length?
    '<form data-work="link" data-id="'+r.id+'" class="stack"><label>В существующую комнату'+search(others)+'<select name="to">'+options(others)+'</select></label>'+
    '<label>Что увидит игрок<input maxlength="80" name="label" placeholder="Например, Спуститься по лестнице" required></label>'+
    '<label>Когда доступен путь<select name="when"><option value="always">Всегда</option>'+(r.event?'<option value="before">До события</option><option value="after">Во время события</option>':'')+'</select></label>'+
    '<label class="xp-check"><input type="checkbox" name="back" checked>Добавить обратный проход</label>'+save('Связать комнаты')+'</form>':back())+'</div>');
 }
 function starts(){
  const owners=new Map();
  for(const c of getRoom().roster.filter(c=>!c.master)){
   owners.set(c.owner,[...(owners.get(c.owner)||[]),c.name]);
  }
  const lines=Array.from(owners,([owner,names])=>{
   const selected=state().dungeon.starts?.find(s=>s.owner===owner)?.room;
   return '<label class="xp-start">'+esc(names.join(' / '))+search(rooms())+'<select name="start" data-owner="'+esc(owner)+'"><option value="">Вместе со всеми</option>'+options(rooms(),selected)+'</select></label>';
  }).join('');
  modal('Старт отрядов','<form data-work="starts" class="stack xp-builder"><p class="hint">Обычно все начинают вместе. Чтобы разделить группу на старте, выбери другие комнаты. Игроки с одной стартовой комнатой окажутся в одном отряде.</p>'+
   (owners.size>10?'<input type="search" data-filter=".xp-start" placeholder="Найти героя…">':'')+(lines||'<p>Сначала добавь группу игроков к столу.</p>')+save('Сохранить старт')+'</form>');
 }
 function bind(r){
  const list=state().scenes;
  modal('Поле боя · '+r.name,'<form data-work="bind" data-id="'+r.id+'" class="stack xp-builder"><p class="hint">Когда начнётся бой, нажми «К бою» в комнате. Вернуться можно с поля кнопкой «Вернуть отряд».</p>'+
   '<label>Боевая сцена'+search(list)+'<select name="battle"><option value="">Без боя</option>'+options(list,r.battle)+'</select></label>'+
   button('Нарисовать новое поле','field','','gold')+save('Привязать')+'</form>');
 }
 function paint(id,battle){
  const item=battle?state().scenes.find(f=>f.id===id):find(id);
  const m=battle?{...template(item?.cols||16,item?.rows||12,'empty'),...item?.field}:structuredClone(roomPlan(item));
  draft={id,battle,m,brush:'#',mode:'single',undo:[],redo:[],item};
  modal(battle?'Поле боя':'План · '+item.name,'<form class="stack xp-builder xp-painter" data-work="paint">'+
   '<div class="xp-line">'+back()+'<button type="submit" class="btn primary write-btn">Сохранить '+(battle?'поле':'план')+'</button></div>'+
   (battle?'<label>Название поля<input name="title" value="'+esc(item?.name||'Новое поле')+'" maxlength="80" required></label>':'')+
   (battle&&item?.assetId?'<label class="xp-check"><input type="checkbox" required>Заменить фон сцены рисунком. Файл останется в библиотеке.</label>':'')+
   '<p class="hint">'+(battle?'Рисунок станет фоном тактической сетки. Расставить фигурки можно на самой сцене.':'Каждая комната — часть подземелья. Поставь старт и пронумерованные выходы. Сохранение обновит туман и позиции в этой комнате.')+'</p>'+
   '<div class="xp-line xp-presets">'+Object.entries({hall:'Зал',bridge:'Мост',vault:'Коридоры',empty:'Чистый лист'}).map(([v,n])=>button(n,'preset',v)).join('')+'</div>'+
   '<details><summary>Размер сетки и заготовки</summary><div class="xp-line"><label>Ширина<input name="cols" type="number" min="8" max="60" value="'+m.cols+'"></label><label>Высота<input name="rows" type="number" min="8" max="60" value="'+m.rows+'"></label>'+button('Применить','resize')+'</div></details>'+
   '<div class="xp-line xp-brushes">'+Object.entries(terrain).map(([v,n])=>button('<i style="--tile:'+colors[v]+'"></i>'+n,'brush',v)).join('')+
   (battle?'':button('⚑ Старт','brush','spawn')+item.exits.map((e,i)=>button((i+1)+' · '+esc(e.label),'brush','exit'+i)).join(''))+'</div>'+
   '<div class="xp-line xp-tools">'+button('Тайл','mode','single')+button('Кисть','mode','pen')+button('Прямая','mode','line')+button('↶ Отмена','undo')+button('↷ Повтор','redo')+'</div>'+
   '<p class="hint" id="xp-tip"></p><div class="xp-scroller"><div class="xp-board xp-canvas"></div></div>'+
   (battle?'':'<div class="ds-pair"><label>Освещение<select name="light">'+optionsFrom(lights,m.light)+'</select></label><label>Обзор, клеток<input type="number" name="radius" value="'+m.radius+'" min="1" max="12" required></label></div>'+
    '<label class="xp-check"><input type="checkbox" name="discover" '+(m.discover?'checked':'')+'>Показывать путь в голосовании, только когда отряд увидит выход</label>'+
    '<p class="hint">В полумраке обзор вдвое меньше. Во тьме видно на одну клетку и вокруг факелов. Стены и пустота преграждают путь и свет.</p>')+
   save('Сохранить')+'</form>');
  draw();
 }
 function draw(){
  const {m,brush,mode}=draft,board=dialog.querySelector('.xp-canvas');
  if(!board)return;
  board.style.setProperty('--width',m.cols);
  board.innerHTML=Array.from(m.tiles,(t,i)=>{
   const exit=m.markers.indexOf(i),mark=draft.battle?'':m.spawn===i?'⚑':exit>=0?exit+1:'';
   return '<button type="button" class="xp-square" data-cell="'+i+'" style="--tile:'+colors[t]+'" aria-label="'+terrain[t]+' '+(i%m.cols+1)+', '+(Math.floor(i/m.cols)+1)+'">'+(mark||(t==='+'?'✦':t==='~'?'≈':''))+'</button>';
  }).join('');
  for(const k of ['mode','brush'])for(const b of dialog.querySelectorAll('[data-action="story:work:'+k+'"]'))b.setAttribute('aria-pressed',String(b.dataset.id===draft[k]));
  for(const k of ['undo','redo'])dialog.querySelector('[data-action="story:work:'+k+'"]').disabled=!draft[k].length;
  board.classList.toggle('xp-draw',mode!=='single');
  dialog.querySelector('#xp-tip').textContent=brush.length>1?'Нажми на свободную клетку, чтобы поставить метку.':mode==='pen'?'Проведи по сетке, чтобы рисовать.':mode==='line'?'Потяни от первой клетки к последней.':'Выбери материал и нажми на клетку. Сетку можно прокручивать.';
 }
 function remember(){
  draft.undo.push(structuredClone(draft.m));if(draft.undo.length>60)draft.undo.shift();draft.redo=[];
 }
 function dot(i){
  const {m,brush}=draft;
  if(brush==='spawn')m.spawn=i;
  else if(brush.startsWith('exit'))m.markers[Number(brush.slice(4))]=i;
  else m.tiles=m.tiles.slice(0,i)+brush+m.tiles.slice(i+1);
 }
 function stroke(a,b){
  const w=draft.m.cols,x=a%w,y=Math.floor(a/w),dx=b%w-x,dy=Math.floor(b/w)-y,n=Math.max(Math.abs(dx),Math.abs(dy),1);
  for(let i=0;i<=n;i++)dot(Math.round(y+dy*i/n)*w+Math.round(x+dx*i/n));
 }
 let drag=null;
 dialog.addEventListener('pointerdown',e=>{
  const node=e.target.closest('[data-cell]');
  if(!node||draft.mode==='single'||e.button!==0)return;
  e.preventDefault();const board=node.closest('.xp-canvas');
  board.setPointerCapture(e.pointerId);
  remember();drag={from:Number(node.dataset.cell),pointer:e.pointerId};
  dot(drag.from);draw();
 });
 dialog.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const node=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell]');
  if(!node)return;
  const i=Number(node.dataset.cell);
  if(draft.mode==='line')draft.m=structuredClone(draft.undo.at(-1));
  stroke(drag.from,i);
  if(draft.mode==='pen')drag.from=i;
  draw();
 });
 for(const key of ['pointerup','pointercancel','lostpointercapture'])dialog.addEventListener(key,()=>{drag=null;});
 dialog.addEventListener('click',e=>{
  const cell=e.target.closest('[data-cell]');
  if(cell&&(draft.mode==='single'||e.detail===0)){remember();dot(Number(cell.dataset.cell));draw();}
 });
 dialog.addEventListener('change',e=>{if(e.target.dataset.change==='graph')graph(e.target.value);});
 function resize(preset){
  const f=dialog.querySelector('.xp-painter'),w=Number(f.elements.cols.value),h=Number(f.elements.rows.value);
  if(![w,h].every(n=>Number.isInteger(n)&&n>=8&&n<=60))throw Error('Размер стороны — от 8 до 60 клеток');
  remember();
  const old=draft.m,m=template(w,h,preset||'empty');
  if(!preset){
   m.tiles=Array.from(m.tiles,(t,i)=>i%w<old.cols&&Math.floor(i/w)<old.rows?old.tiles[Math.floor(i/w)*old.cols+i%w]:t).join('');
   const place=i=>i%old.cols<w&&Math.floor(i/old.cols)<h?Math.floor(i/old.cols)*w+i%old.cols:null;
   m.spawn=place(old.spawn)??m.spawn;
   m.markers=old.markers.map(place);
  }
  draft.m=draft.battle?m:roomPlan({...draft.item,plan:m});draw();
 }
 async function click(key,node){
  const id=node.dataset.id;
  switch(key){
   case 'home':return home();
   case 'graph':return graph(id);
   case 'link':return link(find(id));
   case 'edit':return editor('room',id);
   case 'child':await editor('room');dialog.querySelector('[name=from]').value=id;return;
   case 'starts':return starts();
   case 'bind':return bind(find(id));
   case 'plan':case 'field':return paint(id,key==='field');
   case 'view':dialog.close();return viewMap(id);
   case 'preset':return resize(id);
   case 'resize':return resize();
   case 'mode':case 'brush':
    draft[key]=id;
    if(draft.brush.length>1)draft.mode='single';
    return draw();
   case 'undo':case 'redo':{
    if(!draft[key].length)return;
    draft[key==='undo'?'redo':'undo'].push(draft.m);
    draft.m=draft[key].pop();
    node.form.elements.cols.value=draft.m.cols;node.form.elements.rows.value=draft.m.rows;
    return draw();
   }
  }
 }
 dialog.addEventListener('submit',async e=>{
  const f=e.target,k=f.dataset.work;if(!k)return;
  e.preventDefault();
  const data=new FormData(f),v=name=>data.get(name),id=f.dataset.id;
  try{
   if(k==='paint'){
    const {m,battle}=draft;
    if(m.cols!==Number(v('cols'))||m.rows!==Number(v('rows')))throw Error('Нажми «Применить» у размера сетки');
    if(!battle)Object.assign(m,{light:v('light'),radius:Number(v('radius')),discover:data.has('discover')});
    const plan=cleanMap(m,battle);
    if(await command(battle?'paintField':'storyPlan',{id:draft.id,name:v('title'),plan}))home();
   }else if(k==='link'){
    if(await command('storyLink',{from:id,to:v('to'),label:v('label'),when:v('when'),back:data.has('back')}))graph(id);
   }else if(k==='bind'){
    if(await command('storyRoom',{...find(id),battle:v('battle')}))home();
   }else if(k==='starts'){
    const starts=Array.from(f.querySelectorAll('[name=start]')).filter(n=>n.value).map(n=>({owner:n.dataset.owner,room:n.value}));
    if(await command('storyStarts',{starts}))home();
   }else if(k==='restart'){
    if(await command('storyStart',{id:v('first'),restart:true}))dialog.close();
   }
  }catch(err){report(err);}
 });
 return {home,click};
}
