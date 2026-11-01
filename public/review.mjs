const frame=document.querySelector('#reviewFrame');
document.addEventListener('click',e=>{const b=e.target.closest('[data-width]');if(b){frame.style.width=b.dataset.width;document.querySelectorAll('[data-width]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));}});

for(const id of ['reviewClass','reviewLevel'])document.getElementById(id).addEventListener('change',()=>{const cls=document.getElementById('reviewClass').value,level=document.getElementById('reviewLevel').value;document.getElementById('reviewFrame').src='/demo.html?class='+encodeURIComponent(cls)+'&level='+level;});
