// Native controls remain the source of truth for FormData and validation.
const normalize = value => String(value).toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let current = null;
let sequence = 0;
const singleButtons = new WeakMap();
const groupButtons = new WeakMap();
const listSearches = new WeakMap();

function enhanceLongLists(root) {
  const rowSelector='.skill,.resource,.condition,.inventory-row,.journal-note,.activity,.feature,.fav';
  const parents=new Set([...root.querySelectorAll(rowSelector)].map(row=>row.parentElement));
  for(const parent of parents){
    const rows=[...parent.children].filter(row=>row.matches(rowSelector));
    if(rows.length<=10&&!listSearches.has(parent))continue;
    let search=listSearches.get(parent);
    if(!search?.label.isConnected){
      const title=parent.querySelector(':scope > .card-head h2, :scope > h2')?.textContent || parent.closest('.card')?.querySelector('h2')?.textContent || parent.closest('dialog')?.querySelector('h2')?.textContent || (parent.matches('.conditions')?'Состояния':'Список');
      const label=document.createElement('label');label.className='long-list-search';
      label.innerHTML=`<span class="sr-only">Поиск: ${escape(title)}</span><input type="search" placeholder="Найти в списке…" autocomplete="off"><small aria-live="polite"></small>`;
      parent.insertBefore(label,rows[0]);
      search={label,input:label.querySelector('input'),status:label.querySelector('small'),rows};listSearches.set(parent,search);
      search.input.addEventListener('input',()=>filterList(search));
    }
    search.rows=rows;filterList(search);
  }
}
function filterList(search){
  const query=normalize(search.input.value);let visible=0;
  for(const row of search.rows){row.classList.add('filterable-row');row.hidden=!normalize(row.textContent).includes(query);if(!row.hidden)visible++;}
  const text=query?(visible?`Найдено ${visible} из ${search.rows.length}`:'Ничего не найдено'):'';
  if(search.status.textContent!==text)search.status.textContent=text;
}

function labelFor(control) {
  const label = control.labels?.[0];
  return control.getAttribute('aria-label') || (label && [...label.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()) || control.name || 'Выбор';
}
function optionData(source, multiple) {
  if (source.matches('input')) return [...document.getElementById(source.dataset.choiceList).options].map(option => ({value:option.value,label:option.label || option.value,reason:'',disabled:false,selected:option.value===source.value,native:option}));
  if (multiple) {
    const inputs=[...source.querySelectorAll('input[type="checkbox"]')];
    const limit=source.dataset.choiceLimit===undefined?Infinity:Number(source.dataset.choiceLimit);
    const atLimit=inputs.filter(input=>input.checked).length>=limit;
    return inputs.map(input=>{
      const limited=atLimit&&!input.checked;
      return {value:input.value,label:input.dataset.label || input.closest('label').textContent.trim(),reason:input.dataset.reason || (limited?`Выбрано ${limit} из ${limit}. Сначала сними другой выбор.`:''),disabled:input.disabled || limited,selected:input.checked,native:input};
    });
  }
  return [...source.options].map(option => ({value:option.value, label:option.textContent, reason:option.dataset.reason || '', disabled:option.disabled, selected:option.selected, native:option}));
}
function makeTrigger(label) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'choice-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-label', label);
  return trigger;
}
function updateSingle(select, button) {
  const label = select.selectedOptions[0]?.textContent || 'Выбери…';
  const value = button.querySelector('.choice-value');
  if (value.textContent !== label) value.textContent = label;
  if (button.disabled !== select.disabled) button.disabled = select.disabled;
  button.classList.toggle('has-value', !!select.value);
  button.setAttribute('aria-description', label);
}
export function enhanceChoices(root = document) {
  enhanceLongLists(root);
  for (const input of root.querySelectorAll('input[list]')) {
    const list=document.getElementById(input.getAttribute('list'));
    if(!list)continue;
    input.dataset.choiceList=list.id;
    input.removeAttribute('list');
    const shell=document.createElement('span');shell.className='choice-suggestion';
    input.before(shell);shell.append(input);
    const button=makeTrigger('Выбрать: '+labelFor(input));
    button.innerHTML='<span class="choice-chevron" aria-hidden="true"></span>';
    shell.append(button);singleButtons.set(input,button);
    button.addEventListener('click',e=>{e.preventDefault();openMenu(input,button,false);});
  }
  for (const select of root.querySelectorAll('select')) {
    let button = singleButtons.get(select);
    if (!button?.isConnected) {
      button = makeTrigger(labelFor(select));
      button.innerHTML = '<span class="choice-value"></span><span class="choice-chevron" aria-hidden="true"></span>';
      select.hidden = true;
      select.dataset.choiceNative = 'true';
      select.after(button);
      singleButtons.set(select, button);
      button.addEventListener('click', e => {e.preventDefault();openMenu(select, button, false);});
      select.addEventListener('change', () => updateSingle(select, button));
    }
    updateSingle(select, button);
  }
  for (const group of root.querySelectorAll('.choice-checks,.check-grid')) {
    const inputs = [...group.querySelectorAll('input[type="checkbox"]')];
    if (!inputs.length || (inputs.length <= 10 && !group.matches('.choice-checks'))) continue;
    const existing=groupButtons.get(group), selectedNow=inputs.filter(i=>i.checked);
    const selectionKey=JSON.stringify(selectedNow.map(i=>i.value));
    if(existing?.isConnected){
      if(group.dataset.choiceSelection!==selectionKey){
        group.dataset.choiceSelection=selectionKey;
        existing.previousElementSibling.innerHTML=selectedNow.map(i=>`<span>${escape(i.dataset.label || i.closest('label').textContent.trim())}</span>`).join('') || '<span class="choice-placeholder">Пока ничего не выбрано</span>';
        existing.querySelector('.choice-value').textContent=selectedNow.length?'Изменить выбор':'Выбрать варианты';
        existing.querySelector('.choice-count').textContent=selectedNow.length+(group.dataset.choiceLimit?'/'+group.dataset.choiceLimit:'');
      }
      continue;
    }
    group.dataset.choiceSelection=selectionKey;
    const name = inputs[0].name;
    if (!name || inputs.some(i => i.name !== name)) continue;
    group.dataset.choiceName = name;
    const title = group.dataset.choiceLabel || group.parentElement.querySelector(':scope > h3')?.textContent || group.closest('section')?.querySelector('h3,h2')?.textContent || group.closest('dialog')?.querySelector('h2')?.textContent || 'Варианты';
    group.dataset.choiceLabel = title;
    const shell = document.createElement('div');
    shell.className = 'choice-multi';
    const selected = inputs.filter(i => i.checked);
    shell.innerHTML = `<div class="choice-chips">${selected.map(i => `<span>${escape(i.dataset.label || i.closest('label').textContent.trim())}</span>`).join('') || '<span class="choice-placeholder">Пока ничего не выбрано</span>'}</div>`;
    const button = makeTrigger('Выбрать: ' + title);
    button.innerHTML = `<span class="choice-value">${selected.length?'Изменить выбор':'Выбрать варианты'}</span><span class="choice-count">${selected.length}${group.dataset.choiceLimit?'/'+group.dataset.choiceLimit:''}</span><span class="choice-chevron" aria-hidden="true"></span>`;
    shell.append(button);
    group.hidden = true;
    group.after(shell);
    groupButtons.set(group, button);
    button.addEventListener('click', e => {e.preventDefault();openMenu(group, button, true);});
  }
}
function closeMenu(restore = true) {
  if (!current) return;
  const previous = current;
  current = null;
  previous.controller.abort();
  previous.button.setAttribute('aria-expanded', 'false');
  previous.button.removeAttribute('aria-controls');
  previous.button.popoverTargetElement = null;
  previous.panel.remove();
  if (restore && previous.button.isConnected) previous.button.focus({preventScroll:true});
}
// A top-layer popover needs viewport coordinates even inside a scrolling dialog.
function anchorMenu({panel, button, source, multiple, controller}) {
  const viewport = window.visualViewport;
  const margin = 10, gap = 6;
  const position = () => {
    const rect = (button.closest('.choice-suggestion') || button).getBoundingClientRect();
    const left = (viewport?.offsetLeft ?? 0) + margin;
    const top = (viewport?.offsetTop ?? 0) + margin;
    const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 2*margin;
    const bottom = top + (viewport?.height ?? innerHeight) - 2*margin;
    const editing = panel.querySelector('input:focus');
    if (!editing && (rect.bottom < top || rect.top > bottom || !button.getClientRects().length)) return closeMenu(false);
    const above = rect.top - gap - top, below = bottom - rect.bottom - gap;
    const width = Math.min(right-left, Math.max(multiple ? 300 : 240, Math.min(rect.width, 420)));
    const x = source.id === 'switcher' ? rect.right-width : rect.left;
    panel.style.width = width+'px';
    const limit = multiple ? 390 : 350;
    // Leave room for the search, options and confirmation in landscape or above a keyboard.
    const minHeight = Math.min(bottom-top, 110 + (multiple ? 54 : 0) + (panel.querySelector('input') ? 48 : 0));
    const flip = below < limit && above > below;
    const available = Math.min(limit, Math.max(minHeight, flip ? above : below));
    panel.style.maxHeight = available+'px';
    panel.style.left = Math.max(left, Math.min(x, right-width))+'px';
    panel.style.top = flip ? 'auto' : Math.max(top, Math.min(rect.bottom+gap, bottom-available))+'px';
    panel.style.bottom = flip ? innerHeight-Math.min(bottom, Math.max(top+available, rect.top-gap))+'px' : 'auto';
  };
  const {signal} = controller;
  window.addEventListener('resize', position, {signal});
  viewport?.addEventListener('resize', position, {signal});
  viewport?.addEventListener('scroll', position, {signal});
  document.addEventListener('scroll', event => {
    if (!panel.contains(event.target)) position();
  }, {capture:true, signal});
  position();
}
function openMenu(source, button, multiple, previous = {}) {
  if (current?.button === button) return closeMenu();
  closeMenu(false);
  const panel = document.createElement('div');
  panel.className = 'selection-menu';
  panel.id = 'selection-menu-' + ++sequence;
  panel.setAttribute('popover', 'auto');
  panel.setAttribute('role', 'dialog');
  const title = multiple ? (source.dataset.choiceLabel || button.getAttribute('aria-label').replace('Выбрать: ', '')) : labelFor(source);
  panel.setAttribute('aria-label', title);
  const entries = optionData(source, multiple);
  const searchable = entries.filter(e => e.value !== '').length > 10;
  const ctx = {source, button, multiple, panel, controller:new AbortController(), query:previous.query || '', root:source.closest('dialog') || document, title};
  current = ctx;
  const search = searchable ? `<label class="selection-search"><span class="sr-only">Поиск: ${escape(title)}</span><input type="search" placeholder="${source.id==='switcher'?'Найти персонажа…':'Найти вариант…'}" autocomplete="off" value="${escape(ctx.query)}"></label>` : '';
  const status = `<span class="selection-status${multiple?'':' sr-only'}" aria-live="polite"></span>`;
  panel.innerHTML = `${search}<div class="selection-options"></div>${multiple?`<div class="selection-footer">${status}<button type="button" class="btn primary selection-done">Готово</button></div>`:status}`;
  (source.closest('dialog') || document.body).append(panel);
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', panel.id);
  button.popoverTargetElement = panel;
  const draw = () => {
    const filtered = entries.filter(e => normalize(e.label+' '+e.reason).includes(normalize(ctx.query)));
    const selected = entries.filter(e => e.selected).length;
    const count = source.dataset.choiceLimit ? selected+' из '+source.dataset.choiceLimit : selected;
    panel.querySelector('.selection-status').textContent = multiple ? `Выбрано: ${count}${ctx.query?' · найдено '+filtered.length:''}` : `Вариантов: ${filtered.length}`;
    panel.querySelector('.selection-options').innerHTML = filtered.map(e => `<button type="button" class="selection-option ${e.selected?'selected':''}" data-value="${escape(e.value)}" ${multiple?`role="checkbox" aria-checked="${e.selected}"`:`aria-pressed="${e.selected}"`} ${e.disabled?'disabled':''}><span class="selection-mark" aria-hidden="true">${e.selected?'✓':multiple?'+':''}</span><span><strong>${escape(e.label)}</strong>${e.disabled?`<small>${escape(e.reason || 'Этот вариант сейчас недоступен')}</small>`:''}</span></button>`).join('') || '<p class="selection-empty">Ничего не найдено. Попробуй другое название.</p>';
  };
  draw();
  if (multiple) panel.querySelector('.selection-done').onclick = () => closeMenu();
  panel.querySelector('input')?.addEventListener('input', e => {ctx.query=e.target.value;draw();});
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') {e.preventDefault();closeMenu();return;}
    if (!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
    if (e.target.matches('input') && e.key !== 'ArrowDown') return;
    const options = [...panel.querySelectorAll('.selection-option:not(:disabled)')];
    if (!options.length) return;
    e.preventDefault();
    const index=options.indexOf(document.activeElement);
    const next=e.key==='Home'?0:e.key==='End'?options.length-1:e.key==='ArrowDown'?(index+1)%options.length:(index-1+options.length)%options.length;
    options[next].focus();
  });
  panel.addEventListener('click', e => {
    const target=e.target.closest('.selection-option');
    if (!target || target.disabled) return;
    e.preventDefault();
    const entry=entries.find(item=>item.value===target.dataset.value);
    if (!entry || entry.disabled) return;
    const name=multiple?source.dataset.choiceName:source.name;
    const sourceId=source.id;
    const root=ctx.root;
    const scroll=panel.querySelector('.selection-options').scrollTop;
    const query=ctx.query;
    closeMenu(false);
    if (multiple) entry.native.checked=!entry.native.checked;
    else source.value=entry.value;
    (multiple?entry.native:source).dispatchEvent(new Event('change',{bubbles:true}));
    queueMicrotask(()=>{
      enhanceChoices(root);
      const next=multiple?root.querySelector(`[data-choice-name="${CSS.escape(name)}"]`):source.isConnected?source:root.querySelector(sourceId?'#'+CSS.escape(sourceId):`[name="${CSS.escape(name)}"]`);
      const nextButton=next&&(multiple?groupButtons:singleButtons).get(next);
      if (!nextButton) return;
      if (multiple) openMenu(next,nextButton,true,{query,scroll,focusValue:entry.value});
      else nextButton.focus({preventScroll:true});
    });
  });
  panel.addEventListener('toggle', e => {if(e.newState==='closed'&&current===ctx)closeMenu(false);});
  panel.showPopover();
  anchorMenu(ctx);
  if (!panel.isConnected) return;
  panel.querySelector('.selection-options').scrollTop=previous.scroll || 0;
  const selectedButton=previous.focusValue!==undefined?[...panel.querySelectorAll('.selection-option')].find(b=>b.dataset.value===previous.focusValue&&!b.disabled):null;
  const focus = selectedButton || panel.querySelector('input') || panel.querySelector('.selection-option.selected:not(:disabled)') || panel.querySelector('.selection-option:not(:disabled)') || panel.querySelector('.selection-done');
  focus?.focus({preventScroll:true});
  if (focus?.matches('.selection-option') && !previous.scroll) focus.scrollIntoView({block:'nearest'});
}
export function installChoiceMenus() {
  enhanceChoices();
  new MutationObserver(()=>{
    if (current && (!current.button.isConnected || !current.panel.isConnected)) closeMenu(false);
    enhanceChoices();
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  document.addEventListener('close',()=>closeMenu(false),true);
}
