export function createMediaLibrary({api,session,modal,dialog,toast,report,esc,afterUpload}){
 let items=[],kind='map',choose=null,folder='',uploading=false,search='';
 const url=a=>a.previewUrl||`/api/tabletop/media/${a.id}/preview`;
 const labels={map:'Карты и арты',token:'Токены',audio:'Звук'};
 const maxUploadMB=()=>kind==='audio'?12:session().demo?20:160;
 const sizeLabel=bytes=>bytes<1024*1024?Math.max(1,Math.round(bytes/1024))+' КБ':(bytes/1024/1024).toFixed(1)+' МБ';
 function render(){
  const folders=[...new Set(items.filter(a=>a.kind===kind).map(a=>a.folder).filter(Boolean))].sort();
  modal('Библиотека мастера',`<div class="library">${session().demo?'<p class="intro-note">Демо: файлы до 20 МБ, хранятся до обновления вкладки.</p>':'<p class="hint">Личная библиотека для всех твоих комнат. Группе доступны только материалы, открытые мастером.</p>'}<div class="library-tabs" role="tablist" aria-label="Тип файлов">${Object.entries(labels).map(([k,label])=>`<button class="btn ${k===kind?'primary':'ghost'}" data-library="tab" data-kind="${k}" role="tab" aria-selected="${k===kind}" ${choose?'disabled':''}>${label}</button>`).join('')}</div><div class="library-filters"><input id="library-search" aria-label="Поиск файлов" placeholder="Найти по названию или папке" value="${esc(search)}"><select id="library-folder" aria-label="Папка библиотеки"><option value="">Все папки</option>${folders.map(f=>`<option ${f===folder?'selected':''} value="${esc(f)}">${esc(f)}</option>`).join('')}</select></div><div class="library-grid">${items.filter(a=>a.kind===kind).map(a=>`<article class="library-card" data-file-id="${a.id}" data-folder="${esc(a.folder)}" data-search="${esc((a.name+' '+a.folder).toLocaleLowerCase('ru'))}">${kind==='audio'?`<audio controls preload="none" aria-label="${esc(a.name)}" src="${url(a)}"></audio>`:`<div class="library-art ${kind==='token'?'token-art':''}"><img src="${url(a)}" alt="${esc(a.name)}" loading="lazy"></div>`}<strong>${esc(a.name)}</strong><small>${esc(a.folder||'Без папки')} · ${kind==='audio'?'MP3':a.width+' × '+a.height}</small><small>${sizeLabel(a.bytes)}${a.tiled?' · подробная карта':''}</small><div class="row">${choose?`<button class="btn primary" data-library="choose" data-id="${a.id}">Выбрать</button>`:''}<button class="btn ghost" data-library="edit" data-id="${a.id}">Название / папка</button></div></article>`).join('')}</div><p id="library-empty" class="hint">Пока ничего не найдено. Загрузи файл ниже.</p><details class="library-upload" ${!items.some(a=>a.kind===kind)?'open':''}><summary>＋ Загрузить ${kind==='map'?'карту или иллюстрацию':kind==='audio'?'аудиозапись':'токен'}</summary><form data-library-form="upload" class="form-stack"><label>Название<input name="name" required maxlength="80" placeholder="${kind==='map'?'Например, Купель':kind==='audio'?'Например, Голос мастера':'Например, Разбойник'}"></label><label>Папка<input name="folder" maxlength="60" placeholder="Например, Северный поход" value="${esc(folder)}"></label><label>Файл<input name="file" type="file" accept="${kind==='audio'?'audio/mpeg,.mp3':'image/png,image/jpeg,image/webp'}" required></label><p class="hint">${kind==='audio'?'MP3 до 12 МБ. Для музыки, фоновых звуков и записи рассказа мастера.':session().demo?'PNG, JPEG или WebP до 20 МБ. Карты в демо уменьшаются до 2048 пикселей. Для больших карт и постоянного хранения используй тестовую комнату после входа.':kind==='map'?'PNG, JPEG или WebP до 160 МБ. От 256 до 16 384 пикселей по стороне, до 160 мегапикселей. Карта 12 000 × 12 000 подходит. Сохраняем всю карту без обрезки: сжатая копия и фрагменты для приближения. Исходный файл храни у себя.':'PNG, JPEG или WebP до 160 МБ, от 32 пикселей. Токен впишется в квадрат 512 × 512; прозрачность сохранится.'}</p><button class="btn primary" type="submit">Загрузить в библиотеку</button><p class="hint" id="upload-progress" role="status"></p></form></details>${choose?'<button class="btn ghost" data-library="cancel">Вернуться без изменений</button>':''}</div>`);
  filter();
 }
 function filter(){let count=0;for(const card of dialog.querySelectorAll('[data-file-id]')){card.hidden=(folder&&card.dataset.folder!==folder)||!card.dataset.search.includes(search.toLocaleLowerCase('ru'));if(!card.hidden)count++;}dialog.querySelector('#library-empty').hidden=count>0;}
 async function open({type='map',onChoose=null,onCancel=null}={}){kind=type;choose=onChoose;cancel=onCancel;folder='';search='';const result=await api('/api/tabletop/library');items=result.assets;render();}
 let cancel=null;
 dialog.addEventListener('input',e=>{if(e.target.id==='library-search'){search=e.target.value;filter();}});
 dialog.addEventListener('change',e=>{if(e.target.id==='library-folder'){folder=e.target.value;filter();}});
 dialog.addEventListener('click',async e=>{
  const node=e.target.closest('[data-library]');if(!node||uploading)return;try{
   const a=node.dataset.library;
   if(a==='tab'){kind=node.dataset.kind;folder='';search='';render();}
   if(a==='choose'){const item=items.find(x=>x.id===node.dataset.id);await choose(item);}
   if(a==='cancel'){if(cancel)cancel();else dialog.close();}
   if(a==='back')render();
   if(a==='edit'){const item=items.find(x=>x.id===node.dataset.id);modal('Название и папка',`<form data-library-form="edit" data-id="${item.id}" class="form-stack"><label>Название<input name="name" value="${esc(item.name)}" required maxlength="80"></label><label>Папка<input name="folder" value="${esc(item.folder)}" maxlength="60"></label><div class="form-actions"><button type="button" class="btn ghost" data-library="back">Назад</button><button class="btn primary" type="submit">Сохранить</button></div></form>`);}
  }catch(error){report(error);}
 });
 dialog.addEventListener('submit',async e=>{
  const form=e.target;if(!form.dataset.libraryForm)return;e.preventDefault();if(uploading)return;const f=new FormData(form);
  try{
   if(form.dataset.libraryForm==='edit'){items=(await api('/api/tabletop/library/'+form.dataset.id,{name:f.get('name'),folder:f.get('folder')})).assets;render();return;}
   const file=f.get('file'),audio=kind==='audio';
   if(!file?.size||!(audio?['audio/mpeg','audio/mp3']:['image/png','image/jpeg','image/webp']).includes(file.type)||file.size>maxUploadMB()*1024*1024)throw Error(audio?'Выбери MP3 до 12 МБ':`Выбери PNG, JPEG или WebP до ${maxUploadMB()} МБ`);
   uploading=true;form.querySelector('button[type=submit]').disabled=true;const status=form.querySelector('#upload-progress');status.textContent=audio?'Загружаем звук…':'Загружаем и обрабатываем изображение. Большая карта может занять до двух минут…';
   const params=new URLSearchParams({kind,name:f.get('name'),folder:f.get('folder')});
   const r=await fetch('/api/tabletop/library/upload?'+params,{method:'POST',headers:{'Content-Type':file.type,'X-CSRF-Token':session().csrf},body:file,signal:AbortSignal.timeout(240000)}),result=await r.json();
   if(!r.ok)throw Error(result.error||'Не удалось загрузить файл');
   items=(await api('/api/tabletop/library')).assets;await afterUpload?.(result);uploading=false;render();toast('Сохранено в библиотеке мастера');
  }catch(error){const status=dialog.querySelector('#upload-progress');if(status)status.textContent='';report(error);}finally{uploading=false;const button=dialog.querySelector('[data-library-form="upload"] button[type=submit]');if(button)button.disabled=false;}
 });
 return {open};
}
