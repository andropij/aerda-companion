const frame=document.querySelector('#reviewFrame');
document.addEventListener('click',e=>{const b=e.target.closest('[data-width]');if(b){frame.style.width=b.dataset.width;document.querySelectorAll('[data-width]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));}});
