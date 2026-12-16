// Maps contain only terrain codes. Hidden codes are removed before sending the player snapshot.
export const terrain={'.':'Камень','#':'Стена','~':'Вода','=':'Доски',':':'Щебень','+':'Факел','_':'Мрак','x':'Пустота'};
export const colors={'.':'#536259','#':'#293536','~':'#315767','=':'#80694b',':':'#645d50','+':'#b68343','_':'#393549','x':'#131e1d'};
export const lights={day:'Свет',dusk:'Полумрак',night:'Темнота'};
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
const wall=t=>t==='#'||t==='x';
const valid=(map,i)=>Number.isInteger(i)&&i>=0&&i<map.tiles.length&&!wall(map.tiles[i]);
export const distance=(m,a,b)=>Math.max(Math.abs(a%m.cols-b%m.cols),Math.abs(Math.floor(a/m.cols)-Math.floor(b/m.cols)));
export function neighbors(m,i){
 const x=i%m.cols;
 return [i-m.cols,x?i-1:-1,x<m.cols-1?i+1:-1,i+m.cols].filter(n=>valid(m,n));
}
export function template(cols=15,rows=11,style='hall'){
 const spawn=Math.floor(rows/2)*cols+Math.floor(cols/2);
 let tiles='';
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const edge=x===0||x===cols-1||y===0||y===rows-1;
  let t=edge?'#':'.';
  if(!edge&&style==='hall'&&(x===3||x===cols-4)&&(y===3||y===rows-4))t='#';
  if(!edge&&style==='bridge'&&Math.abs(x-Math.floor(cols/2))<2)t=Math.abs(y-Math.floor(rows/2))<1?'=':'~';
  if(!edge&&style==='vault'&&x%5===0&&Math.abs(y-Math.floor(rows/2))>1)t='#';
  if(style==='empty')t='.';
  tiles+=y*cols+x===spawn?'.':t;
 }
 return {cols,rows,spawn,tiles,light:'day',radius:5,markers:[],discover:false};
}
export function cleanMap(m,battle=false){
 if(!m||![m.cols,m.rows].every(n=>Number.isInteger(n)&&n>=8&&n<=60)||
    typeof m.tiles!=='string'||m.tiles.length!==m.cols*m.rows||[...m.tiles].some(t=>!Object.hasOwn(terrain,t)))fail('Проверь сетку и тайлы карты (от 8 до 60 клеток по стороне)');
 const out={cols:m.cols,rows:m.rows,tiles:m.tiles};
 if(battle)return out;
 if(!valid(out,m.spawn))fail('Поставь старт на свободную клетку');
 if(!Object.hasOwn(lights,m.light)||typeof m.light!=='string'||!Number.isInteger(m.radius)||m.radius<1||m.radius>12)fail('Укажи освещение и обзор от 1 до 12 клеток');
 if(!Array.isArray(m.markers)||m.markers.length>8||m.markers.some(n=>n!==null&&!valid(out,n)))fail('Поставь выходы на проходимые клетки');
 const pins=m.markers.filter(n=>n!==null);
 if(new Set(pins).size!==pins.length||pins.includes(m.spawn))fail('Старт и выходы должны стоять на разных клетках');
 const reached=reachable(out,m.spawn);
 if(pins.some(n=>!reached.has(n)))fail('До одного из выходов нельзя дойти. Сделай проход в стене.');
 return {...out,spawn:m.spawn,markers:m.markers.slice(),light:m.light,radius:m.radius,discover:m.discover===true};
}
function reachable(m,origin){
 const visited=new Set([origin]);
 for(const n of visited)for(const near of neighbors(m,n))visited.add(near);
 return visited;
}
export function roomPlan(room){
 const m=room.plan||template(),{cols:w,rows:h}=m;
 const markers=m.markers.slice(0,room.exits.length),used=new Set([m.spawn,...markers]);
 const preferred=[[1,2],[w-2,2],[Math.floor(w/2),1],[Math.floor(w/2),h-2],[1,h-3],[w-2,h-3],[1,Math.floor(h/2)],[w-2,Math.floor(h/2)]];
 let choices;
 room.exits.forEach((e,i)=>{
  if(markers[i]!=null)return;
  choices??=[...reachable(m,m.spawn)];
  const [x,y]=preferred[i],target=y*w+x;
  const n=choices.filter(a=>!used.has(a)).sort((a,b)=>distance(m,a,target)-distance(m,b,target))[0];
  if(n==null)fail('Оставь на плане свободные клетки для всех выходов');
  markers[i]=n;used.add(n);
 });
 return {...m,markers};
}
// Supercover ray: two touching corners do not let light through a diagonal gap.
function clear(m,a,b){
 const w=m.cols,dx=b%w-a%w,dy=Math.floor(b/w)-Math.floor(a/w);
 const nx=Math.abs(dx),ny=Math.abs(dy),sx=Math.sign(dx),sy=Math.sign(dy)*w;
 let x=0,y=0,i=a;
 while(x<nx||y<ny){
  const d=(1+2*x)*ny-(1+2*y)*nx;
  if(!d&&wall(m.tiles[i+sx])&&wall(m.tiles[i+sy]))return false;
  if(d<=0){i+=sx;x++;}
  if(d>=0){i+=sy;y++;}
  if(i!==b&&wall(m.tiles[i]))return false;
 }
 return true;
}
export function sight(m,positions){
 const lit=new Set(),w=m.cols;
 for(const n of new Set(positions)){
  const r=m.radius,c=n%w,row=Math.floor(n/w);
  const local=m.tiles[n]==='_'?1:m.light==='night'?1:m.light==='dusk'?Math.ceil(r/2):r;
  for(let y=Math.max(0,row-r);y<=Math.min(m.rows-1,row+r);y++){
   for(let x=Math.max(0,c-r);x<=Math.min(w-1,c+r);x++){
    const i=y*w+x,dist=distance(m,n,i),t=m.tiles[i];
    if(dist>1&&(t==='_'||dist>local)&&t!=='+'){
     let bright=false;
     for(let v=Math.max(0,y-2);v<=Math.min(m.rows-1,y+2)&&!bright;v++)
      for(let u=Math.max(0,x-2);u<=Math.min(w-1,x+2);u++)
       if(m.tiles[v*w+u]==='+'&&clear(m,v*w+u,i)){bright=true;break;}
     if(!bright)continue;
    }
    if(clear(m,n,i))lit.add(i);
   }
  }
 }
 return lit;
}
export function explore(group,room,heroes,actor,gm=false,step=null){
 const map=roomPlan(room),memories=group.maps??={};
 const memory=memories[room.id]??={positions:{},seen:''};
 const tokens=heroes.map(c=>({id:c.id,name:c.name,own:gm||c.owner===actor,
  at:valid(map,memory.positions[c.id])?memory.positions[c.id]:map.spawn}));
 if(step){
  const token=tokens.find(t=>t.id===step.hero&&t.own);
  if(!token)fail('Можно передвигать только своего героя',403);
  if(token.at!==step.from)fail('Герой уже переместился',409);
  if(!neighbors(map,token.at).includes(step.to))fail('Выбери соседнюю свободную клетку');
  token.at=step.to;
 }
 const lit=sight(map,tokens.length?tokens.map(t=>t.at):[map.spawn]);
 const visible=Array.from(map.tiles,(_,i)=>lit.has(i)?'1':'0').join('');
 memory.seen=Array.from(visible,(v,i)=>v==='1'||memory.seen[i]==='1'?'1':'0').join('');
 memory.positions=Object.fromEntries(tokens.map(t=>[t.id,t.at]));
 const tiles=Array.from(map.tiles,(v,i)=>gm||memory.seen[i]==='1'?v:'?').join('');
 return {cols:map.cols,rows:map.rows,light:map.light,radius:map.radius,tiles,visible,seen:memory.seen,
  tokens,discover:map.discover,markers:map.markers.map(i=>memory.seen[i]==='1'?i:null)};
}
