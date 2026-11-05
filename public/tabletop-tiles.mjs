// Only visible image fragments are requested. The small preview stays underneath.
export function mountTiles({viewport,board,layer,media,url}){
 let frame=0,closed=false;const images=new Map([...layer.querySelectorAll('img[data-tile-key]')].map(img=>[img.dataset.tileKey,img]));
 function update(){
  frame=0;if(closed||!media?.tiled)return;
  const b=board.getBoundingClientRect(),v=viewport.getBoundingClientRect();if(!b.width||!b.height)return;
  const scale=Math.max(b.width/media.width,b.height/media.height)*Math.min(2,devicePixelRatio||1);
  const level=Math.max(media.minLevel,Math.min(media.maxLevel,Math.ceil(media.maxLevel+Math.log2(scale))));
  const factor=2**(media.maxLevel-level),w=Math.ceil(media.width/factor),h=Math.ceil(media.height/factor),size=media.tileSize;
  const left=Math.max(0,(v.left-b.left)/b.width*w),top=Math.max(0,(v.top-b.top)/b.height*h);
  const right=Math.min(w,(v.right-b.left)/b.width*w),bottom=Math.min(h,(v.bottom-b.top)/b.height*h),wanted=new Set();
  for(let y=Math.max(0,Math.floor(top/size)-1);y<=Math.min(Math.ceil(h/size)-1,Math.floor(bottom/size)+1);y++)
   for(let x=Math.max(0,Math.floor(left/size)-1);x<=Math.min(Math.ceil(w/size)-1,Math.floor(right/size)+1);x++){
    const key=`${level}/${x}_${y}`;wanted.add(key);if(images.has(key))continue;
    const image=document.createElement('img');image.alt='';image.draggable=false;image.decoding='async';
    image.style.cssText=`left:${100*x*size/w}%;top:${100*y*size/h}%;width:${100*Math.min(size,w-x*size)/w}%;height:${100*Math.min(size,h-y*size)/h}%`;
    image.dataset.tileKey=key;image.onerror=()=>{image.remove();images.delete(key);};image.src=url(key);layer.append(image);images.set(key,image);
   }
  for(const [key,image]of images)if(!wanted.has(key)){image.remove();images.delete(key);}
 }
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
 viewport.addEventListener('scroll',schedule,{passive:true});const observer=new ResizeObserver(schedule);observer.observe(board);schedule();
 return()=>{closed=true;cancelAnimationFrame(frame);observer.disconnect();viewport.removeEventListener('scroll',schedule);};
}
