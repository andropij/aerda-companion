export function openPortrait(source,name){
 if(!source)return;
 const dialog=document.createElement('dialog');dialog.className='portrait-viewer';dialog.setAttribute('aria-label','Портрет: '+name);
 const header=document.createElement('div');header.className='portrait-toolbar';
 const title=document.createElement('strong');title.textContent=name;header.append(title);
 const actions=document.createElement('div');actions.className='button-row';header.append(actions);
 const viewport=document.createElement('div');viewport.className='portrait-viewport';
 const image=new Image();image.src=source;image.alt='Портрет '+name;viewport.append(image);
 let zoom=1;
 const output=document.createElement('output');output.setAttribute('aria-label','Масштаб портрета');
 const zoomTo=n=>{zoom=Math.max(1,Math.min(3,n));image.style.width=(zoom*100)+'%';image.style.maxHeight=zoom===1?'75dvh':'none';output.textContent=Math.round(zoom*100)+'%';};
 for(const [label,title,run] of [['−','Уменьшить портрет',()=>zoomTo(zoom-.25)],['+','Увеличить портрет',()=>zoomTo(zoom+.25)],['×','Закрыть портрет',()=>dialog.close()]]){const b=document.createElement('button');b.className='btn ghost';b.type='button';b.textContent=label;b.setAttribute('aria-label',title);b.onclick=run;actions.append(b);if(label==='−')actions.append(output);}
 dialog.append(header,viewport);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});zoomTo(1);dialog.showModal();
}
