import {blankDungeon,artwork,music,ambience} from './dungeon-model.mjs';
import {createSound} from './dungeon-audio.mjs';
import {workshop} from './workshop.mjs';
import {expeditionUI} from './expedition-ui.mjs';

export function createDungeonUI({root,getRoom,api,dialog,modal,command,btn,esc,icon,mediaURL,toast,report,actions,viewMap}){
 const state=()=>getRoom().state;
 const book=()=>state().dungeon||blankDungeon();
 const getPage=id=>book().rooms.find(r=>r.id===id);
 const scene=()=>state().story;
 const act=(label,key,attrs='',style='ghost')=>btn(label,'story:'+key,attrs,style);
 const tools=()=>act('Журнал','log')+act(icon('dice')+' Броски','rolls');
 const current=()=>book().groups?.find(g=>g.id===book().focus)?.current;
 const now=()=>getPage(current());
 const xp=expeditionUI({getRoom,dialog,modal,act,esc,icon,command,report,viewMap});
 window.addEventListener('resize',()=>{if(root.querySelector('.xp-scroller'))xp.center();});
 const builder=workshop({getRoom,dialog,modal,act,esc,icon,command,report,viewMap,manage,editor});
 const mixer=createSound({url:mediaURL,toast,refresh:refreshSound});
 let files=[],lastTurn='',lastEvent='',oldStory=null;
 function refreshSound(){
  for(const node of document.querySelectorAll('[data-action="story:sound"]')){
   node.setAttribute('aria-pressed',String(mixer.enabled));
   node.textContent=mixer.enabled?'♫ Звук включён':'♫ Включить звук';
  }
  for(const node of document.querySelectorAll('[data-action="story:voice"]')){
   const playing=mixer.speaking===node.dataset.id;
   node.textContent=playing?'■ Остановить запись':'▷ Слушать мастера';
   node.setAttribute('aria-pressed',String(playing));
  }
 }
 function audioBar(){
  return `<div class="ds-audio">${act('♫ Включить звук','sound','','ghost ds-listen')}${act(icon('settings'),'mix','aria-label="Громкость музыки и окружения"','ghost icon')}</div>`;
 }
 function sync(room){
  const next=room?.state.story;
  if(!room||!next){lastTurn='';lastEvent='';}
  mixer.sync(next||null,room?.id);
  if(dialog.open&&dialog.querySelector('[data-story-live]')&&oldStory!==next){
   if(!next)dialog.close();
   else if(dialog.querySelector('[data-story-live="parties"]')){if(oldStory?.turn!==next.turn||JSON.stringify(oldStory?.parties)!==JSON.stringify(next.parties))dialog.close();}
   else if(dialog.querySelector('[data-story-live="log"]'))journal();
   else if(dialog.querySelector('[data-story-live="rolls"]'))rolls();
   else if(oldStory?.turn!==next.turn)dialog.close();
  }
  oldStory=next;
 }
 const source=art=>Object.hasOwn(artwork,art)?'/dungeon-'+art+'.webp':mediaURL(art);
 const narration=id=>id?act('▷ Слушать мастера','voice',`data-id="${esc(id)}"`,'ghost ds-voice'):'';
 function reading(s){
  return `<div class="ds-reading"><p>${esc(s.description)}</p>${narration(s.voice)}
  ${s.event?`<section class="ds-reveal"><div class="eyebrow">Событие</div><h3>${esc(s.event.name)}</h3><p>${esc(s.event.description)}</p>${narration(s.event.voice)}</section>`:''}</div>`;
 }
 function navigation(){
  const s=scene(),gm=getRoom().isGM;
  if(!gm&&!s)return '';
  return `<section class="ds-entry">${gm?act('Исследование','manage','','gold ds-go')+act('Конструктор','work:home','','ghost ds-go'):''}${s?act(s.mode==='battle'?'Рассказ и журнал':'К отряду · '+esc(s.room),s.mode==='battle'?'log':'return','','ghost ds-go'):''}</section>`;
 }
 function battleBar(){
  const s=scene(),gm=getRoom().isGM;
  if(!s)return '';
  return `<div class="ds-battle">${act('Рассказ','log')}${gm?xp.partyButton():''}${s.mode==='battle'&&gm?act('Вернуть отряд','resume','','primary'):s.mode==='explore'?act('К отряду','return','','primary'):act('К полю боя','fightView')}${audioBar()}</div>`;
 }
 function render(){
  const s=scene(),gm=getRoom().isGM,r=gm?now():null;
  const event=r?.event;
  const panel=gm?`<section class="ds-director"><div class="ds-director-top"><span class="eyebrow">Только мастер</span>${act('Конструктор','work:home')}${act(icon('settings')+' Редактор','manage')}</div>
    ${r.notes?`<details class="ds-notes"><summary>Заметки к рассказу</summary><p>${esc(r.notes)}</p></details>`:''}
    <div class="ds-actions">${event?act(s.event?'Завершить событие':'Событие · '+esc(event.name),'event','','ds-event write-btn'):''}
    ${act(s.open?'Закрыть выбор':'Открыть выбор','lock','','ghost write-btn')}
    ${r.battle?act(icon('swords')+' К бою','fight','','primary write-btn'):''}</div>
   </section>`:'';
  return `<main class="ds-stage">
   <nav class="ds-bar" aria-label="Исследование"><div class="ds-title">${act('← Карта','map','','ghost')}<span class="ds-separator"></span><span>${esc(s.name)}</span></div>
    <div class="ds-utility">${xp.partyButton()}${tools()}${audioBar()}</div>
   </nav>
   <div class="xp-party-title"><span>${esc(xp.focus()?.name)}</span><span>Игроков: ${s.total}</span>${act('К плану','gotoPlan','','ghost xp-shortcut')}${act('К выбору','gotoVote','','ghost xp-shortcut')}</div>
   <div class="ds-spread"><div class="xp-pages"><article class="ds-page">
    <button class="ds-hero" data-action="story:picture" aria-label="Рассмотреть иллюстрацию"><img src="${source(s.art)}" alt="${esc(s.room)}"><span class="ds-expand" aria-hidden="true">⤢</span></button>
    <div class="ds-prose"><div class="ds-kicker"><span></span>Исследование<span></span></div>
     <h1>${esc(s.room)}</h1>${reading(s)}
    </div>
   </article>${xp.mapHTML(s)}</div>
   <aside class="ds-side">${xp.vote(s)}${panel}</aside></div>
  </main>`;
 }
 function refresh(){
  const s=scene(),hero=root.querySelector('.ds-hero img');
  if(!s)return;
  if(hero)hero.onerror=()=>{hero.onerror=null;hero.src='/dungeon-font.webp';toast('Иллюстрация недоступна, показан фон по умолчанию.',true);};
  if(lastTurn!==s.turn&&lastEvent!==s.room)window.scrollTo(0,0);
  lastTurn=s.turn;lastEvent=s.room;refreshSound();xp.center();
 }
 function journal(){
  const s=scene();
  modal('Журнал отряда',`<div data-story-live="log" class="ds-log"><h2>${esc(s.room)}</h2>${reading(s)}
   <h3>Путь отряда</h3>
   <div class="xp-trail">${s.history.filter(h=>!h.event).map(h=>'<span>'+esc(h.name)+'</span>').join('<i aria-hidden="true">→</i>')||esc(s.room)}</div>
   <h3>Хроника · последние 30 записей</h3>${s.history.slice().reverse().map(h=>`<details><summary>${esc(h.name)}${h.event?' · '+esc(h.event):''}</summary><p>${esc(h.description)}</p></details>`).join('')||'<p class="hint">Пока нет записей.</p>'}</div>`);
  refreshSound();
 }
 function rolls(){
  const input=dialog.querySelector('#ds-roll'),value=input?.value||'1d20';
  modal('Общие броски',`<section data-story-live="rolls"><form class="dice-form" data-form="roll"><input aria-label="Формула" id="ds-roll" name="formula" value="${esc(value)}" maxlength="40" required><button class="btn primary write-btn">Бросить</button></form>
   <div class="rolls">${state().rolls.map(r=>`<div class="roll-entry"><span>${esc(r.name)}<small>${esc(r.formula)}</small></span><strong>${r.total}</strong></div>`).join('')}</div></section>`);
 }
 const input=(name,label,value='',max=70,attr='')=>`<label>${label}<input name="${name}" maxlength="${max}" value="${esc(value||'')}" ${attr}></label>`;
 const area=(name,label,value='',max=3500)=>`<label>${label}<textarea name="${name}" maxlength="${max}" rows="4">${esc(value)}</textarea></label>`;
 const opt=(value,name,selected)=>`<option value="${esc(value)}" ${selected===value?'selected':''}>${esc(name)}</option>`;
 const select=(name,label,values,current,empty='Нет')=>`<label>${label}${values.length>10?'<input type="search" class="ds-search" aria-label="Поиск: '+label+'" placeholder="Найти в списке…">':''}<select name="${name}">${empty?opt('',empty,current):''}${values.map(([id,text])=>opt(id,text,current)).join('')}</select></label>`;
 const custom=kind=>files.filter(f=>f.kind===kind).map(f=>[f.id,(f.folder?f.folder+' / ':'')+f.name]);
 function trackFields(v,prefix='',inherit='Как в локации'){
  const audio=custom('audio');
  return `<div class="ds-pair">${select(prefix+'music','Музыка',[...Object.entries(music),...audio],v.music,inherit)}${select(prefix+'ambience','Эмбиент',[...Object.entries(ambience),...audio],v.ambience,inherit)}</div>`;
 }
 function artFields(v,prefix=''){
  return select(prefix+'art','Иллюстрация',[...Object.entries(artwork),...custom('map')],v.art,prefix?'Оставить иллюстрацию комнаты':'Купель · по умолчанию')+
   trackFields(v,prefix,prefix?'Как в комнате':'Как в локации')+select(prefix+'voice','Запись голоса мастера',custom('audio'),v.voice,'Без записи');
 }
 async function editor(kind,id){
  const level=getRoom().id;
  files=(await api('/api/tabletop/library')).assets;
  if(level!==getRoom()?.id||!getRoom().isGM)return;
  const d=book(),r=id?getPage(id):{};
  if(!r)throw Error('Комната уже удалена');
  const help='<p class="hint">Свои иллюстрации и MP3 загрузи заранее через «Библиотеку» в шапке стола.</p>';
  if(kind==='settings'){
   modal('Настройки подземелья',`<form data-dungeon="settings" class="form-stack">
    ${input('name','Название локации',d.name,70,'required')}
    ${select('locationId','Вход с мировой карты',state().world.locations.map(l=>[l.id,l.name]),d.locationId,'Без метки')}
    ${select('control','Управление для всех отрядов',[['gm','Мастер · игроки голосуют'],['players','Игроки · по большинству голосов']],d.control||'gm','')}
    <label class="xp-check"><input type="checkbox" name="freeSplit" ${d.freeSplit!==false?'checked':''}>Игроки могут отделяться и объединяться сами</label>
    ${trackFields(d,'','')}${help}${footer()}</form>`);return;
  }
  const ev=r.event||{},others=d.rooms.filter(x=>x.id!==id).map(x=>[x.id,x.name]);
  modal(id?'Изменить комнату':'Новая комната',`<form class="form-stack" data-dungeon="room" data-id="${id||''}">
   ${input('name','Название',r.name,70,'required')}
   ${area('description','Для игроков · текст рассказа',r.description).replace('<textarea','<textarea required')}
   ${area('notes','Заметки мастера · скрыто от игроков',r.notes,3000)}
   ${!id&&others.length?`<fieldset class="ds-fields"><legend>Связать с другой комнатой</legend>${select('from','Откуда ведёт проход',others,current()||others[0][0],'Создать отдельно')}${input('label','Подпись прохода · иначе название комнаты','',80)}<label class="ds-check"><input type="checkbox" name="back" checked>Добавить обратный проход</label></fieldset>`:''}
   <details class="ds-edit" open><summary>Иллюстрация и звук</summary><div>${artFields(r)}${help}</div></details>
   <details class="ds-edit" ${r.event?'open':''}><summary>Событие в комнате</summary><div>
    <p class="hint">Дай событию название. Мастер сможет запустить его и вернуть исходное состояние. Очисти название, чтобы убрать событие.</p>
    ${input('event_name','Название события',ev.name)}${area('event_description','Что изменится для игроков',ev.description)}
    ${select('cue','Звук в момент события',[['bell','Колокол'],['rumble','Гул'],['silent','Без эффекта']],ev.cue,'')}${artFields(ev,'event_')}
   </div></details>
   <details class="ds-edit" ${r.exits?.length?'open':''}><summary>Проходы · до 8</summary><div>
    <div class="ds-exits">${(r.exits||[]).map(e=>exitRow(e,others)).join('')}</div>
    ${others.length?act('＋ Добавить проход','addExit'):'<p class="hint">Добавь вторую комнату, чтобы связать их.</p>'}
   </div></details>
   ${select('battle','Боевая сцена',state().scenes.map(s=>[s.id,s.name]),r.battle,'Без боя')}${footer()}
   ${id?act('Удалить комнату','delete',`data-id="${id}"`,'danger'):''}
  </form>`);
 }
 const footer=()=>`<div class="form-actions">${act('Назад','manage')}<button class="btn primary write-btn" type="submit">Сохранить</button></div>`;
 function exitRow(e,others){
  return `<fieldset class="ds-fields ds-exit-row">${input('exitLabel','Что увидит отряд',e.label,80,'required')}${select('to','Куда ведёт',others,e.to,'')}${select('when','Когда открыт',[['always','Всегда'],['before','До события'],['after','Во время события']],e.when,'')}${act('Убрать проход','removeExit')}</fieldset>`;
 }
 function manage(){
  const d=book();
  modal('Исследование',`<div class="ds-manager stack">
    <h2>${esc(d.name)}</h2><p class="hint">${(scene()?.control||d.control)==='players'?'Решает большинство':'Решает мастер'} · ${d.rooms.length} из 40 комнат</p>
    <div class="row">${act(icon('settings')+' Настройки','settings')}${act('＋ Комната','new','','primary')}</div>
    ${act('Конструктор игровых ситуаций','work:home','','gold')}
    ${!d.rooms.length?'<p class="intro-note">Создай первую комнату и опиши её. Добавь следующую, выбрав, откуда ведёт проход. Открой стартовую комнату для группы, когда будешь готов.</p>':''}
    ${current()?act(scene()?.mode==='explore'?'Вернуться к рассказу':'Продолжить · '+esc(now()?.name),'resume','','primary'):''}
    ${d.rooms.length>10?'<input type="search" data-filter=".ds-room" aria-label="Поиск комнат" placeholder="Найти комнату…">':''}
    ${d.rooms.map(r=>`<article class="ds-room"><strong>${esc(r.name)}</strong><small>${r.exits.length} прох. ${r.event?' · событие':''} ${r.battle?' · бой':''}</small>
     <div class="row">${act('Изменить','edit',`data-id="${r.id}"`)}${act('Показать группе','start',`data-id="${r.id}"`,'write-btn')}</div></article>`).join('')}
    ${scene()?act('Вывести все отряды на карту','stop','','ghost write-btn'):''}
  </div>`);
 }
 dialog.addEventListener('input',e=>{
  if(e.target.matches('.ds-search')){
   const select=e.target.nextElementSibling;
   for(const option of select.options)option.hidden=!!option.value&&!option.text.toLowerCase().includes(e.target.value.trim().toLowerCase());
  }
  if(e.target.dataset.volume){
   mixer.volume(e.target.dataset.volume,Number(e.target.value));
   e.target.previousElementSibling.textContent=e.target.value+'%';
  }
 });
 dialog.addEventListener('submit',async e=>{
  const form=e.target;if(!form.dataset.dungeon)return;
  e.preventDefault();
  const data=new FormData(form),v=k=>data.get(k)||'';
  const sound=prefix=>({music:v(prefix+'music'),ambience:v(prefix+'ambience')});
  const read=prefix=>({name:v(prefix+'name'),description:v(prefix+'description'),art:v(prefix+'art'),voice:v(prefix+'voice'),...sound(prefix)});
  try{
   if(form.dataset.dungeon==='settings'){
    if(await command('storySettings',{name:v('name'),locationId:v('locationId'),control:v('control'),freeSplit:data.has('freeSplit'),...sound('')}))manage();
   }else{
    const exits=Array.from(form.querySelectorAll('.ds-exit-row'),row=>({label:row.querySelector('input[name=exitLabel]').value,to:row.querySelector('[name=to]').value,when:row.querySelector('[name=when]').value}));
    const event=v('event_name').trim()?{...read('event_'),cue:v('cue')}:null;
    const payload={id:form.dataset.id,...read(''),notes:v('notes'),battle:v('battle'),event,exits,from:v('from'),label:v('label'),back:data.has('back')};
    if(await command('storyRoom',payload))manage();
   }
  }catch(err){report(err);}
 });
 async function click(key,node){
  const id=node.dataset.id,s=scene();
  const send=(a,p={})=>command(a,{turn:s?.turn,...p});
  if(key==='gotoPlan'||key==='gotoVote'){root.querySelector(key==='gotoPlan'?'.xp-map':'.ds-choice').scrollIntoView({block:'start'});return;}
  if(key.startsWith('work:'))return builder.click(key.slice(5),node);
  if(['control','parties','focus','split','join','hero','vision','step'].includes(key))return xp.click(key,node);
  switch(key){
   case 'manage':return manage();
   case 'settings':return editor('settings');
   case 'new':return editor('room');
   case 'edit':return editor('room',id);
   case 'delete':return modal('Удалить комнату?',`<div class="stack"><p>Комната «${esc(getPage(id).name)}» и ведущие к ней проходы будут удалены безвозвратно. Записи в журнале сохранятся.</p>${act('Отмена','manage')}${act('Удалить безвозвратно','confirmDelete',`data-id="${id}"`,'danger write-btn')}</div>`);
   case 'confirmDelete':if(await send('storyDelete',{id,confirm:true}))manage();return;
   case 'addExit':{
    const list=dialog.querySelector('.ds-exits');
    if(list.children.length>=8)throw Error('Максимум 8 проходов');
    list.insertAdjacentHTML('beforeend',exitRow({},book().rooms.filter(r=>r.id!==node.form.dataset.id).map(r=>[r.id,r.name])));
    list.lastElementChild.querySelector('input').focus();return;
   }
   case 'removeExit':node.closest('fieldset').remove();return;
   case 'start':case 'resume':
    if(key==='resume'&&s?.mode==='explore'){dialog.close();viewMap('story');return;}
    if(await send('storyStart',{id:id||current(),resume:key==='resume'}))dialog.close();return;
   case 'exit':await send('storyChoose',{exit:id});return;
   case 'event':await send('storyEvent');return;
   case 'lock':await send('storyLock');return;
   case 'fight':await send('storyBattle');return;
   case 'stop':if(await send('storyStop'))dialog.close();return;
   case 'return':viewMap('story');return;
   case 'map':viewMap('world');return;
   case 'fightView':viewMap(state().activeSceneId);return;
   case 'log':return journal();
   case 'rolls':return rolls();
   case 'picture':return modal(s.room,`<img class="ds-large" data-story-live="picture" alt="${esc(s.room)}" src="${source(s.art)}">`);
   case 'sound':return mixer.toggle();
   case 'voice':return mixer.listen(id);
   case 'mix':{
    const slider=(k,l)=>`<label class="ds-volume">${l}<output>${mixer.levels[k]}%</output><input type="range" min="0" max="100" value="${mixer.levels[k]}" data-volume="${k}"></label>`;
    modal('Твой звук',`<div class="stack" data-story-live="mix">${slider('music','Музыка')}${slider('ambience','Эмбиент')}<p class="hint">Эти настройки слышишь только ты. Запись рассказа приглушит фон.</p>${act('♫ Включить звук','sound')}${act('Готово','done','','primary')}</div>`);refreshSound();return;
   }
   case 'done':dialog.close();return;
  }
 }
 return {navigation,battleBar,render,refresh,sync,click};
}
