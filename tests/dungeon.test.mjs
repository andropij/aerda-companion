import test from 'node:test';
import assert from 'node:assert/strict';
import {initialTable,transition,visibleTable,newScene} from '../public/tabletop-model.mjs';

function table(control='gm'){
 const state=initialTable();
 const roster=[{id:'a',owner:'p'},{id:'b',owner:'p'},{id:'c',owner:'q'}];
 const act=(action,p={},userId='gm')=>transition(state,action,{turn:state.dungeon?.groups?.[0].turn,...p},{gm:userId==='gm',userId,roster});
 const view=(user='p')=>visibleTable(state,roster,false,user);
 state.scenes.push(newScene('boss','secret enemy'));
 act('storySettings',{name:'Храм',control,music:'sanctum',ambience:'wind'});
 act('storyRoom',{name:'secret exit',description:'secret text',art:'altar',exits:[]});
 const dest=state.dungeon.rooms[0].id;
 act('storyRoom',{name:'Зал',description:'Тишина',notes:'secret notes',battle:'boss',art:'font',ambience:'water',
  event:{name:'Колокол',description:'secret event',art:'light',music:'dread'},
  exits:[{label:'К свету',to:dest},{label:'К чаше',to:dest,when:'before'},{label:'secret stairs',to:dest,when:'after'}]});
 const room=state.dungeon.rooms[1];
 act('storyStart',{id:room.id});
 return {act,view,state,room,roster,dest};
}

test('exploration conceals private text, hidden exits and unplayed events until the GM reveals them',()=>{
 const {act,view,room,dest}=table();
 const s=view();
 assert.ok(!('dungeon' in s));
 assert.doesNotMatch(JSON.stringify(s),/secret/);
 assert.ok(!JSON.stringify(s).includes(dest));
 assert.deepEqual(s.story.exits.map(e=>e.label),['К свету','К чаше']);
 assert.equal(s.story.music,'sanctum');assert.equal(s.story.ambience,'water');
 assert.throws(()=>act('storyEvent',{},'p'),{status:403});
 assert.throws(()=>act('storyChoose',{exit:room.exits[2].id},'p'),{status:400});
 act('storyEvent');
 const event=view().story;
 assert.equal(event.description,'Тишина');assert.equal(event.event.description,'secret event');
 assert.equal(event.art,'light');assert.equal(event.music,'dread');assert.equal(event.ambience,'water');
 assert.deepEqual(event.exits.map(e=>e.label),['К свету','secret stairs']);
 assert.throws(()=>act('storyChoose',{exit:room.exits[0].id,turn:s.story.turn},'p'),{status:409});
 act('storyEvent');
 assert.equal(view().story.art,'font');assert.equal(view().story.history.at(-1).description,'secret event');
});

test('one vote per player, even with multiple heroes; GM can suspend decisions and choose a route',()=>{
 const {act,view,room,roster}=table();
 const vote=(user,n)=>act('storyChoose',{exit:room.exits[n].id},user);
 vote('p',0);vote('q',0);vote('p',1);
 assert.deepEqual(view().story.exits.map(e=>[e.count,e.mine]),[[1,false],[1,true]]);
 assert.deepEqual(view('q').story.exits.map(e=>e.mine),[true,false]);
 roster.pop();
 assert.deepEqual(view().story.exits.map(e=>e.count),[0,1]);
 assert.throws(()=>vote('q',0),{status:403});
 act('storyLock');
 assert.deepEqual(view().story.exits,[]);
 assert.throws(()=>vote('p',1),{status:403});
 act('storyLock');
 assert.deepEqual(view().story.exits.map(e=>e.count),[0,0]);
 vote('gm',0);
 assert.equal(view().story.room,'secret exit');
});

test('a majority moves the party once, rejecting stale responses and clearing the event',()=>{
 const {act,view}=table('players');
 act('storyEvent');
 const {turn,exits}=view().story,p={turn,exit:exits.at(-1).id};
 act('storyChoose',p,'p');
 assert.equal(view('q').story.room,'Зал');
 act('storyChoose',p,'q');
 assert.throws(()=>act('storyChoose',p,'q'),{status:409});
 assert.equal(view('q').story.room,'secret exit');assert.equal(view('q').story.event,null);
 assert.deepEqual(view().story.history.map(h=>h.description),['Тишина','secret event','secret text']);
});

test('combat and resuming from the world map preserve the active story without duplicate journal entries',()=>{
 const {act,view,room}=table();
 act('storyEvent');const before=view().story;
 act('storyBattle');assert.equal(view().scenes[0].id,'boss');
 assert.deepEqual(view().story.exits,[]);assert.deepEqual(view().story.event,before.event);
 assert.throws(()=>act('storyChoose',{exit:room.exits[0].id},'p'),{status:409});
 act('storyStart',{id:room.id,resume:true});
 assert.equal(view().scenes.length,0);assert.deepEqual(view().story.event,before.event);
 act('showScene',{sceneId:null});assert.equal(view().story,null);
 act('storyStart',{id:room.id,resume:true});assert.deepEqual(view().story.history,before.history);
 assert.throws(()=>act('storyDelete',{id:room.id,confirm:true}),{status:400});
});

test('new passages work both ways; deleting a room removes inbound passages and invalidates votes',()=>{
 const {act,view,room,state}=table();
 act('storyRoom',{name:'Сад',description:'Туман',from:room.id,back:true,exits:[]});
 const garden=state.dungeon.rooms.at(-1);
 assert.equal(garden.exits[0].to,room.id);
 const exit=view().story.exits.at(-1);assert.equal(exit.label,'Сад');
 act('storyChoose',{exit:exit.id},'p');
 assert.throws(()=>act('storyDelete',{id:garden.id}),{status:400});
 act('storyDelete',{id:garden.id,confirm:true});
 assert.equal(room.exits.some(e=>e.to===garden.id),false);assert.equal(state.dungeon.groups[0].votes.length,0);
 assert.throws(()=>act('storyRoom',{name:'X',description:'Y',exits:[{to:garden.id,label:'Z'}]}),{status:400});
});
