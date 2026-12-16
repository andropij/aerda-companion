import {music,ambience} from './dungeon-model.mjs';

// Each listener opts in. Keep nodes outside the DOM so table sync never restarts a track.
export function createSound({url,toast,refresh}){
 let ctx,master,tracks={},enabled=false,story=null,currentKey='',voice=null,levels={music:42,ambience:48};
 const banks={music,ambience};
 try{
  const saved=JSON.parse(localStorage.getItem('aerda-audio')||'{}');
  for(const key in levels)if(Number.isFinite(saved[key]))levels[key]=Math.max(0,Math.min(100,saved[key]));
 }catch{}
 function fade(node,value,time=.25){
  node.gain.cancelScheduledValues(ctx.currentTime);
  node.gain.setTargetAtTime(value,ctx.currentTime,time);
 }
 function tone(bus,hz,delay,duration,volume,type='sine'){
  const t=ctx.currentTime+delay,osc=ctx.createOscillator(),env=ctx.createGain();
  osc.type=type;osc.frequency.value=hz;
  env.gain.setValueAtTime(.0001,t);
  env.gain.exponentialRampToValueAtTime(volume,t+Math.min(.4,duration*.08));
  env.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(env).connect(bus);osc.start(t);osc.stop(t+duration+.01);
  osc.onended=()=>{osc.disconnect();env.disconnect();};
 }
 function cue(name){
  if(name==='bell') [196,392,587,823,1068,1416].forEach((n,i)=>tone(master,n,0,6-i*.65,.19/(i+1)));
  if(name==='rumble') [41,43,61,83].forEach((n,i)=>tone(master,n,i*.15,4,.09,'triangle'));
 }
 function compose(name,bus){
  const notes={depths:[0,7,12,15,14,7,10,3],sanctum:[0,7,12,16,19,14,12,7],dread:[0,1,7,6,12,13,6,1]}[name];
  const base=name==='sanctum'?130.81:name==='dread'?82.41:98;
  let bar=0;
  function play(){
   const root=base*(bar++%2?Math.pow(2,-5/12):1);
   tone(bus,root/2,0,14,.32,'triangle');
   tone(bus,root*.75,0,13,.2);
   notes.forEach((v,i)=>{
    const freq=root*Math.pow(2,v/12);
    tone(bus,freq,i*1.35,6,.17);tone(bus,freq*2.003,i*1.35+.3,4,.045);
   });
  }
  play();const loop=setInterval(play,10800);
  return ()=>clearInterval(loop);
 }
 function landscape(name,bus){
  const buf=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate),samples=buf.getChannelData(0);
  for(let i=0;i<samples.length;i++){
   const t=i/ctx.sampleRate;
   samples[i]=(Math.random()*2-1)*(.55+.16*Math.sin(t*2*Math.PI/5)+.1*Math.sin(t*4*Math.PI/5));
  }
  const hiss=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
  hiss.buffer=buf;hiss.loop=true;filter.type='lowpass';filter.frequency.value={water:610,fire:1340,wind:340}[name];
  hiss.connect(filter).connect(bus);hiss.start();
  let timer;
  function details(){
   if(name==='water'){const f=400+Math.random()*400;tone(bus,f,0,.7,.08);tone(bus,f*1.03,.12,.6,.025);}
   if(name==='fire')tone(bus,160+Math.random()*630,0,.06,.052,'triangle');
   if(name==='wind')tone(bus,162+Math.random()*50,0,5,.05);
   timer=setTimeout(details,(.4+Math.random()*2)*(name==='fire'?220:1800));
  }
  details();return ()=>{clearTimeout(timer);hiss.stop();filter.disconnect();};
 }
 function custom(name,bus){
  const a=new Audio(url(name));a.loop=true;
  const source=ctx.createMediaElementSource(a);source.connect(bus);
  a.play().catch(e=>{if(e.name!=='AbortError')toast('Не удалось воспроизвести дорожку. Проверь аудиофайл.',true);});
  return ()=>{a.pause();a.removeAttribute('src');a.load();source.disconnect();};
 }
 function layer(key,name){
  const old=tracks[key];
  if(old?.name===name)return;
  if(old){
   fade(old.bus,0,.13);delete tracks[key];
   setTimeout(()=>{old.stop();old.bus.disconnect();},650);
  }
  if(!name||name==='silent')return;
  const bus=ctx.createGain();bus.gain.value=0;bus.connect(master);
  const stop=Object.hasOwn(banks[key],name)?(key==='music'?compose:landscape)(name,bus):custom(name,bus);
  tracks[key]={name,bus,stop};fade(bus,levels[key]/100);
 }
 function stopVoice(){
  if(!voice)return;
  voice.pause();voice=null;
  if(master)fade(master,.74,.15);
  refresh();
 }
 async function listen(id){
  const same=voice?.dataset.id===id;
  stopVoice();
  if(same||!id)return;
  const a=new Audio(url(id));voice=a;a.dataset.id=id;
  a.onended=()=>{if(voice===a)stopVoice();};
  a.onerror=()=>{if(voice===a){stopVoice();toast('Запись недоступна',true);}};
  if(master)fade(master,.18,.05);
  refresh();
  try{await a.play();}catch{if(voice===a){stopVoice();toast('Нажми ещё раз, чтобы включить запись',true);}}
 }
 function sync(next,roomId){
  const changed=next?.turn!==story?.turn||roomId!==currentKey;
  if(!next||roomId!==currentKey||story?.room!==next.room||
     (voice&&![next.voice,next.event?.voice].includes(voice.dataset.id)))stopVoice();
  const strike=next?.event && (!story?.event||changed&&next.event.name!==story.event.name);
  story=next;currentKey=roomId;
  if(!story)enabled=false;
  if(ctx){
   for(const k in levels)layer(k,enabled?story[k]:null);
   if(enabled&&strike)cue(story.event.cue);
  }
  refresh();
 }
 async function toggle(){
  if(!enabled){
   if(!ctx){ctx=new AudioContext();master=ctx.createGain();master.gain.value=voice?.paused===false ? .18 : .74;master.connect(ctx.destination);}
   await ctx.resume();
  }
  enabled=!enabled;
  sync(story,currentKey);
  if(enabled&&story?.event)cue(story.event.cue);
 }
 function volume(key,n){
  if(!Object.hasOwn(levels,key))return;
  levels[key]=Math.max(0,Math.min(100,n));
  if(tracks[key])fade(tracks[key].bus,levels[key]/100,.03);
  try{localStorage.setItem('aerda-audio',JSON.stringify(levels));}catch{}
 }
 return {sync,toggle,volume,levels,listen,get enabled(){return enabled;},get speaking(){return voice?.dataset.id;}};
}
