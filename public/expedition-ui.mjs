import {terrain,colors,lights,neighbors} from './exploration.mjs';

export function expeditionUI({getRoom,dialog,modal,act,esc,icon,command,report,viewMap}){
 const story=()=>getRoom().state.story;
 const focus=()=>story()?.parties.find(q=>q.here);
 const gm=()=>getRoom().isGM;
 let hero='',asPlayer=true;
 const mini=(k,v)=>'<span class="xp-stat">'+esc(k)+' <b>'+esc(v)+'</b></span>';
 function vote(s){
  const n=s.exits.reduce((sum,e)=>sum+e.count,0),auto=s.control==='players',spectator=gm()&&auto;
  const header=gm()?'<div class="xp-switch" role="group" aria-label="Кто ведёт отряд">'+
   ['gm','players'].map((key,i)=>act(i?'Игроки':'Мастер','control','data-id="'+key+'" aria-pressed="'+(s.control===key)+'" '+(s.control===key?'disabled':''),'write-btn')).join('')+'</div>':'';
  const need=s.needed,phrase=need+' '+(new Intl.PluralRules('ru').select(need)==='one'?'голос':new Intl.PluralRules('ru').select(need)==='few'?'голоса':'голосов');
  let hint=auto?(s.total?'За один путь нужно '+phrase+'. Отряд перейдёт сам.':'Добавь игроков или передай управление мастеру.'):
   gm()?'Выбери проход, чтобы вести отряд.':'Голосуй за путь. Переход подтвердит мастер.';
  if(!s.open)hint='Мастер закрыл выбор на время рассказа.';
  else if(!s.exits.length)hint=s.map.discover?'Найди выход на плане или дождись события.':'Дальнейший путь откроет мастер.';
  else if(auto&&s.total&&n===s.total){
   const counts=s.exits.map(e=>e.count),max=Math.max(...counts);
   hint=(counts.filter(c=>c===max).length>1?'Ничья. ':'Нет большинства. ')+'Можно изменить голос или передать выбор мастеру.';
  }
  const passages=s.exits.map((e,i)=>{
   const num=String(i+1).padStart(2,'0'),mine=e.mine;
   const content='<span class="ds-num">'+num+'</span><span>'+esc(e.label)+'</span><small class="xp-count">'+(mine?'✓ ':'')+e.count+' / '+s.total+'</small>'+(spectator?'':icon('arrow'));
   const cls='ds-exit '+(mine?'ds-voted':'');
   if(spectator)return '<div class="xp-pass '+cls+'">'+content+'</div>';
   return act(content,'exit','data-id="'+e.id+'" '+(gm()?'':'aria-pressed="'+mine+'"')+' aria-label="'+esc((gm()?'Вести отряд: ':'Голосовать: ')+e.label+'. Голосов: '+e.count)+'"',cls+' write-btn');
  }).join('');
  return '<section class="ds-choice"><div class="ds-caption"><span class="ds-compass" aria-hidden="true">✧</span><h2>Куда дальше?</h2></div>'+
   (gm()?'<div class="xp-captain"><span>Ведёт</span>'+header+'</div>':'')+
   '<p class="hint" role="status">'+hint+'</p>'+
   (s.open&&s.exits.length?'<div class="xp-tally" aria-live="polite">'+mini('Голоса',n+' из '+s.total)+mini(auto?'Решают':'Решает',auto?'игроки':'мастер')+'</div>':'')+
   '<div class="ds-ways">'+passages+'</div>'+
   (s.exits.some(e=>e.mine)?'<p class="ds-myvote" role="status">Голос учтён. Чтобы изменить его, выбери другой путь.</p>':'')+'</section>';
 }
 function partyButton(){
  return act('Отряды · '+story().parties.length,'parties','','ghost xp-party-btn');
 }
 function members(p){
  const seen=new Map();
  for(const c of p.heroes){
   if(!seen.has(c.owner))seen.set(c.owner,[]);
   seen.get(c.owner).push(c.name);
  }
  return seen;
 }
 function parties(){
  const s=story(),here=focus(),list=s.parties,person=gm();
  const items=list.map(p=>'<article class="xp-party '+(p.here?'xp-current':'')+'"><div><strong>'+esc(p.name)+'</strong> · '+p.count+
    '<p class="hint">'+(p.here?'Твой отряд':person?esc(p.room||'Нет комнаты')+(p.mode==='battle'?' · бой':''):p.near?'В одной комнате':'В другом месте')+'</p>'+
    (p.heroes.length?'<p>'+p.heroes.map(c=>esc(c.name)).join(' · ')+'</p>':'')+'</div>'+
    (person&&!p.here?act('Наблюдать','focus','data-id="'+p.id+'"','ghost write-btn'):'')+'</article>').join('');
  const targets=list.filter(p=>!p.here&&(person?p.mode==='explore':p.near));
  let tools='';
  if(s.mode!=='explore')tools='<p class="hint">Для разделения вернитесь из боя.</p>';
  else if(!person&&!s.freeSplit)tools='<p class="hint">Составом управляет мастер.</p>';
  else if(here.count>1||targets.length){
   const choices=targets.map(p=>'<option value="'+p.id+'">'+esc(p.name)+(person?' · '+esc(p.room):'')+'</option>').join('');
   tools='<form class="stack xp-group-form">'+
    (person?'<h3>Кого переместить</h3>'+Array.from(members(here),([u,n])=>'<label class="xp-check"><input type="checkbox" name="member" value="'+esc(u)+'">'+esc(n.join(' / '))+'</label>').join(''):'')+
    (here.count>1?'<label>Новый отряд<input name="partyName" maxlength="40" placeholder="Например, Разведчики"></label>'+act(person?'Выделить в новый отряд':'Отделиться','split','','primary write-btn'):'')+
    (targets.length?'<label>Существующий отряд<select name="target">'+choices+'</select></label>'+act(person?'Перевести выбранных':'Присоединиться','join','','gold write-btn'):'')+'</form>';
  }else if(!person)tools='<p class="hint">Чтобы объединиться, встретьтесь в одной комнате в одной стадии события.</p>';
  else tools='<p class="hint">Для разделения нужно хотя бы два игрока в отряде.</p>';
  modal('Исследовательские отряды','<div class="stack" data-story-live="parties"><p class="hint">'+(person?'«Наблюдать» переключает твою сцену. Разделение сохраняет уже открытый путь.':'Можно отделиться и встретиться снова в той же комнате.')+'</p>'+items+tools+'</div>');
 }
 function selected(m){return m.tokens.find(t=>t.id===hero&&t.own)||m.tokens.find(t=>t.own);}
 function mapHTML(s){
  const m=s.map,t=selected(m),moves=t?neighbors(m,t.at):[],full=gm()&&!asPlayer;
  const tags=m.tokens.map((tok,i)=>act('<b>'+String(i+1)+'</b> '+esc(tok.name),'hero','data-id="'+tok.id+'" aria-pressed="'+(tok===t)+'" '+(tok.own?'':'disabled'),'ghost xp-hero')).join('');
  const cards=[];
  for(let i=0;i<m.tiles.length;i++){
   const lit=m.visible[i]==='1',known=m.seen[i]==='1',v=full||known?m.tiles[i]:'?';
   const pin=s.exits.findIndex(e=>e.pin===i);
   const party=m.tokens.filter(c=>c.at===i);
   const active=t?.at===i;
   const body=party.length?'<span class="xp-pawn">'+(party.length>1?party.length+'×':m.tokens.indexOf(party[0])+1)+'</span>':
    pin!==-1?'<b class="xp-pin">'+(pin+1)+'</b>':v==='+'?'✦':v==='~'?'≈':v==='='?'≡':v===':'?'∴':'';
   const title=party.length?party.map(q=>q.name).join(', '):pin!==-1?s.exits[pin].label:terrain[v]||'Туман войны';
   const cls='xp-square '+(full||lit?'':known?'xp-past':'xp-fog')+(moves.includes(i)?' xp-can':'')+(active?' xp-selected':'');
   const attr='class="'+cls+'" style="--tile:'+(colors[v]||'#0d1616')+'" title="'+esc(title)+'"';
   cards.push(moves.includes(i)?'<button type="button" '+attr+' data-action="story:step" data-id="'+i+'" aria-label="Шаг: '+esc(title)+' · '+(i%m.cols+1)+', '+(Math.floor(i/m.cols)+1)+'">'+body+'</button>':'<div '+attr+'>'+body+'</div>');
  }
  return '<section class="xp-map"><div class="xp-line"><h3>План комнаты</h3>'+mini(lights[m.light],'обзор '+(m.light==='night'?1:m.light==='dusk'?Math.ceil(m.radius/2):m.radius)+' кл.')+'</div>'+
   '<div class="xp-line xp-team">'+(tags||'<span class="hint">Для движения добавь игроков в группу стола.</span>')+'</div>'+
   '<div class="xp-scroller"><div class="xp-board" style="--width:'+m.cols+'">'+cards.join('')+'</div></div>'+
   '<div class="xp-key"><span>● Герой</span><span>◇ Выход</span><span>✦ Свет</span><span>▧ Пройдено</span></div>'+
   '<p class="hint">Выбери героя и нажми на соседнюю клетку с обводкой. Номер выхода соответствует пути в голосовании.</p>'+
   (gm()?act(asPlayer?'Весь план мастера':'Глазами отряда','vision','','ghost'):'')+'</section>';
 }
 function center(){
  const cell=document.querySelector('.xp-selected'),box=cell?.closest('.xp-scroller');
  if(!box)return;
  box.scrollLeft=cell.offsetLeft+(cell.offsetWidth-box.clientWidth)/2;
  box.scrollTop=cell.offsetTop+(cell.offsetHeight-box.clientHeight)/2;
 }
 async function click(key,node){
  const s=story(),send=(a,p)=>command(a,{turn:s?.turn,...p});
  const id=node.dataset.id;
  if(key==='control')return send('storyControl',{control:id});
  if(key==='parties')return parties();
  if(key==='focus'){
   if(await command('storyFocus',{party:id}))dialog.close();return;
  }
  if(key==='split'||key==='join'){
   const f=new FormData(node.form);
   if(await send(key==='split'?'storySplit':'storyJoin',{members:f.getAll('member'),name:f.get('partyName'),target:f.get('target')}))dialog.close();
   return;
  }
  if(key==='hero'||key==='vision'){
   if(key==='hero')hero=id;
   else asPlayer=!asPlayer;
   document.querySelector('.xp-map').outerHTML=mapHTML(s);center();return;
  }
  if(key==='step'){
   const t=selected(s.map);
   if(t)await send('storyStep',{hero:t.id,from:t.at,to:Number(id)});
  }
 }
 return {vote,partyButton,mapHTML,center,click,focus};
}
