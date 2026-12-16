import {explore} from './exploration.mjs';

const bad=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const allowed=(ok,message)=>{if(!ok)bad(message,403);};
const label=(v,fallback)=>{
 if(v!=null&&(typeof v!=='string'||v.trim().length>40))bad('Название отряда — до 40 символов');
 return v?.trim()||fallback;
};
export function control(d){
 return d.control||(d.instant?'players':'gm');
}
export function players(roster){
 return [...new Set(roster.filter(c=>!c.master).map(c=>c.owner))];
}
export const partyFor=(d,user,gm)=>gm?d.groups.find(g=>g.id===d.focus)||d.groups[0]:d.groups.find(g=>g.members.includes(user));
export const heroesFor=(g,roster)=>roster.filter(c=>g.members.includes(c.owner)&&!c.master);
export function fresh(g,id){g.votes=[];g.turn=id();}
export function groupState(key,name,members){
 return {id:key,name,members,current:null,mode:'idle',event:false,open:true,votes:[],turn:null,history:[],maps:{}};
}
export function syncGroups(d,roster){
 if(!d)return;
 const owners=players(roster);
 if(!d.groups){
  const first=groupState('party','Основной отряд',owners);
  for(const key of ['current','mode','event','open','votes','turn','history']){
   if(d[key]!==undefined)first[key]=d[key];
   delete d[key];
  }
  d.groups=[first];d.focus=first.id;
  d.control=control(d);delete d.instant;
 }
 const assigned=new Set();
 for(const g of d.groups){
  g.members=g.members.filter(u=>owners.includes(u)&&!assigned.has(u)&&assigned.add(u));
  g.votes=g.votes.filter(v=>g.members.includes(v.user));
 }
 d.groups[0].members.push(...owners.filter(u=>!assigned.has(u)));
 if(owners.length)d.groups=d.groups.filter(g=>g.members.length);
 else d.groups=d.groups.slice(0,1);
 d.focus=partyFor(d,null,true).id;
 d.starts=(d.starts||[]).filter(s=>owners.includes(s.owner));
}
export function resetParties(d){
 const first=groupState('party','Основной отряд',[]);
 d.groups=[first];d.focus=first.id;d.starts=[];
 for(const key of ['current','mode','event','open','votes','turn','history'])delete d[key];
}
export function startAssignments(d,starts,roster){
 if(!Array.isArray(starts)||starts.length>players(roster).length)bad('Проверь стартовые группы');
 const active=new Set(players(roster));
 d.starts=starts.map(s=>{
  if(!s||!active.delete(s.owner)||!d.rooms.some(r=>r.id===s.room))bad('Выбери игрока и стартовую комнату');
  return {owner:s.owner,room:s.room};
 });
}
export function startAll(d,room,roster,id,arrive){
 const byRoom=new Map([[room.id,[]]]);
 for(const owner of players(roster)){
  const key=d.starts.find(s=>s.owner===owner)?.room||room.id;
  if(!byRoom.has(key))byRoom.set(key,[]);
  byRoom.get(key).push(owner);
 }
 if(byRoom.size>1&&!byRoom.get(room.id).length)byRoom.delete(room.id);
 d.groups=Array.from(byRoom,([key,members],i)=>{
  const g=groupState(id(),i?'Отряд '+(i+1):'Основной отряд',members);
  arrive(g,d.rooms.find(r=>r.id===key));return g;
 });
 d.focus=d.groups[0].id;
}
const matches=(g,other)=>g.mode==='explore'&&other.mode==='explore'&&g.current===other.current&&g.event===other.event;
export function partyList(d,g,roster,gm){
 return d.groups.map(p=>({id:p.id,name:p.name,count:p.members.length,here:p.id===g.id,near:matches(g,p),
  ...(gm?{room:d.rooms.find(r=>r.id===p.current)?.name,mode:p.mode}:{}),
  heroes:gm||g.id===p.id?heroesFor(p,roster).map(c=>({name:c.name,...(gm?{owner:c.owner}:{})})):[]}));
}
export function regroup(d,g,action,p,{gm,userId,roster,id}){
 const self=!gm;
 allowed(gm||d.freeSplit!==false,'Разделением управляет мастер');
 const picked=self?[userId]:p.members;
 if(!Array.isArray(picked)||!picked.length||new Set(picked).size!==picked.length||
    picked.some(u=>!g.members.includes(u)))bad('Выбери участников текущего отряда');
 const members=g.members.filter(u=>!picked.includes(u));
 let dest;
 if(action==='storySplit'){
  if(!members.length)bad('В исходном отряде должен остаться хотя бы один игрок');
  const next=Array.from({length:d.groups.length+1},(_,i)=>'Отряд '+(i+1)).find(n=>d.groups.every(q=>q.name!==n));
  const name=label(p.name,next);
  if(d.groups.some(q=>q.name===name))bad('Такой отряд уже есть');
  dest={...structuredClone(g),id:id(),name,members:[]};
  d.groups.push(dest);
 }else{
  dest=d.groups.find(q=>q.id===p.target);
  if(!dest||dest===g||dest.mode!=='explore')bad('Выбери другой отряд в исследовании');
  if(self&&!matches(g,dest))bad('Сначала встретьтесь в одной комнате в одной стадии события');
  if(matches(g,dest)){
   const memory=dest.maps[g.current],from=g.maps[g.current];
   if(memory&&from){
    for(const c of heroesFor(g,roster))if(picked.includes(c.owner))memory.positions[c.id]=from.positions[c.id];
   }
  }
 }
 dest.members.push(...picked);
 g.members=members;
 fresh(dest,id);fresh(g,id);
 for(const team of [g,dest]){
  const heroes=heroesFor(team,roster);
  for(const mem of Object.values(team.maps)){
   for(const hero of Object.keys(mem.positions))if(!heroes.some(c=>c.id===hero))delete mem.positions[hero];
  }
  if(heroes.length)explore(team,d.rooms.find(r=>r.id===team.current),heroes,null);
 }
 if(!members.length){
  d.groups=d.groups.filter(q=>q!==g);
  if(d.focus===g.id)d.focus=dest.id;
 }
}
