import {classSummary} from './multiclass.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(text,action,extra='',style='ghost')=>`<button type="button" class="btn ${style}" data-action="${action}" ${extra}>${text}</button>`;
const normalized=s=>String(s).toLocaleLowerCase('ru').replaceAll('ё','е').trim();
export function playerCharacters(admin){const players=new Set(admin.players.filter(p=>p.role==='player').map(p=>p.id));return admin.characters.filter(c=>players.has(c.owner));}
export function groupList(admin,openGroups,query=''){
  const characters=playerCharacters(admin),members=new Map((admin.memberships||[]).map(m=>[m.character_id,m.group_id])),players=new Map(admin.players.map(p=>[p.id,p.name]));
  const groups=[...(admin.groups||[]),{id:'',name:'Без группы'}],q=normalized(query);
  return groups.map(g=>{
    const all=characters.filter(c=>(members.get(c.id)||'')===g.id),match=normalized(g.name).includes(q),rows=all.filter(c=>!q||match||normalized(c.name+' '+players.get(c.owner)+' '+classSummary(c)).includes(q));
    if(q&&!match&&!rows.length)return '';
    const open=q||openGroups.has(g.id)||(!(admin.groups||[]).length&&!g.id);
    return `<details class="gm-group" data-group-id="${g.id}" ${open?'open':''}><summary><span class="group-emblem" aria-hidden="true">▱</span><span class="group-title"><strong>${esc(g.name)}</strong><small>${g.id?'Персонажи игроков':'Герои, ещё не добавленные в группу'}</small></span><span class="group-count">${all.length}</span><span class="group-chevron" aria-hidden="true">⌄</span></summary><div class="gm-group-body">${g.id?`<div class="group-actions">${button('Переименовать','renameGroup',`data-id="${g.id}"`,'small ghost')}${button('Удалить группу','deleteGroup',`data-id="${g.id}"`,'small ghost')}</div>`:''}<div class="group-characters">${rows.map(c=>`<article class="gm-character-row"><div><h3>${esc(c.name)}</h3><p>${esc(players.get(c.owner)||'Игрок')} · ${classSummary(c)}</p><small>Уровень ${c.level} · разрешено до ${c.allowed}</small></div><div class="gm-character-actions">${button('Открыть лист','gmCharacter',`data-id="${c.id}"`,'small primary')}${button('Переместить','moveGroupCharacter',`data-id="${c.id}"`,'small ghost')}${button('Разрешить уровень','grantLevel',`data-id="${c.id}" data-level="${Math.min(20,c.level+1)}" ${c.level===20?'disabled':''}`,'small ghost')}</div></article>`).join('')||'<p class="group-empty">Здесь пока нет персонажей. Нажми «Переместить» у героя в другой группе или в разделе «Без группы».</p>'}</div></div></details>`;
  }).join('')||'<p class="empty">Персонажи и группы не найдены.</p>';
}
export function groupDirectory(admin,openGroups,query=''){
  if(!admin)return '';
  const count=playerCharacters(admin).length;
  return `<section class="card gm-directory"><div class="card-head"><div><span class="eyebrow">Кабинет мастера</span><h2>Персонажи игроков</h2></div>${button('+ Создать группу','newGroup','','primary')}</div><p class="hint">Собирай героев по отрядам или приключениям. В каждой группе можно открыть лист и разрешить повышение уровня.</p>${count>10||(admin.groups||[]).length>10||query?`<label class="field section-gap">Найти группу или персонажа<input type="search" id="gmGroupQuery" value="${esc(query)}" placeholder="Группа, имя героя или игрока"></label>`:''}<div id="gmGroupList" class="group-list">${groupList(admin,openGroups,query)}</div></section>`;
}
