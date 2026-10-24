import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/engine.mjs';
import {IT} from '../public/data.mjs';
import {pointBuy,pointCost,defaultBuild} from '../public/abilities.mjs';
import {checkPortraitFile,portraitSize} from '../public/portrait.mjs';
const fixed=n=>()=>n;
const equip=(c,key)=>{E.apply(c,'itemAdd',{key});const item=c.items.at(-1);E.apply(c,'equip',{id:item.id,on:true});return item;};
test('27-point buy rejects overspending, fractions, out-of-range and illegal background bonuses',()=>{
 for(const cls of ['fighter','ranger','rogue'])assert.equal(pointBuy(defaultBuild(cls)).spent,27);
 const b=defaultBuild('fighter');
 for(const bad of [16,7,15.5,NaN,'15'])assert.throws(()=>pointBuy({...b,base:{...b.base,str:bad}}));
 assert.throws(()=>pointBuy({...b,base:{...b.base,wis:15}}),/27/);
 assert.throws(()=>pointBuy({...b,bonuses:{str:2,dex:2,con:0,int:0,wis:0,cha:0}}));
 assert.throws(()=>pointBuy({...b,bonuses:{str:2,dex:0,con:0,int:1,wis:0,cha:0}}));
 assert.equal(pointBuy({...b,bonuses:{str:2,dex:0,con:1,int:0,wis:0,cha:0}}).stats.str,17);
 assert.equal(pointCost({str:8,dex:8,con:8,int:8,wis:8,cha:8}),0);
});
test('point buy is a level-one action; generic edit cannot bypass limits',()=>{
 const c=E.create('fighter');E.apply(c,'pointBuy',defaultBuild('rogue'));assert.equal(c.stats.dex,16);
 assert.throws(()=>E.apply(c,'edit',{stats:{...c.stats,str:30}}),/закупку/);
 E.levelUp(c,{});assert.throws(()=>E.apply(c,'pointBuy',defaultBuild('fighter')),/1 уровне/);
});
test('catalog contains all 38 standard 2024 weapons and 12 armor types plus shield',()=>{
 assert.equal(Object.values(IT).filter(x=>x.type==='weapon').length,38);
 assert.equal(Object.values(IT).filter(x=>x.type==='armor').length,12);
 for(const [key,i] of Object.entries(IT).filter(([,i])=>i.type==='weapon')){assert.ok(i.mastery,key);assert.ok(['simple','martial'].includes(i.category),key);assert.ok(Number.isFinite(E.dice(i.dice).total),key);}
 assert.equal(IT.shield.type,'shield');assert.equal(IT.trident.dice,'1d8');assert.equal(IT.lance.dice,'1d10');
});
test('AC responds to dexterity, each armor category, shields, Defense and deletion',()=>{
 const c=E.create('fighter');c.items=[];c.stats.dex=18;assert.equal(E.derive(c).ac,14);
 equip(c,'studded');assert.equal(E.derive(c).ac,17);
 equip(c,'halfplate');assert.equal(E.derive(c).ac,18);
 c.stats.dex=8;assert.equal(E.derive(c).ac,15);
 equip(c,'plate');assert.equal(E.derive(c).ac,19);
 const shield=equip(c,'shield');assert.equal(E.derive(c).ac,21);
 E.apply(c,'itemDelete',{id:shield.id});assert.equal(E.derive(c).ac,19);
 c.style='archery';assert.equal(E.derive(c).ac,18);
 c.stats.str=14;assert.equal(E.derive(c).speed,20);c.stats.str=15;assert.equal(E.derive(c).speed,30);
});
test('rogue weapon training follows simple, finesse or light categories',()=>{
 const c=E.create('rogue');for(const key of ['club','quarterstaff','whip','handCrossbow','javelin'])assert.equal(E.weapon(c,E.newItem(key)).trained,true,key);
 for(const key of ['longsword','longbow','musket'])assert.equal(E.weapon(c,E.newItem(key)).trained,false,key);
});
test('untrained armor penalizes physical tests and blocks casting; untrained shield gives no AC',()=>{
 const c=E.create('ranger');equip(c,'plate');assert.equal(E.rollTest(c,'save','str','normal',fixed(10)).mode,'disadvantage');
 assert.equal(E.rollTest(c,'skill','stealth','normal',fixed(10)).mode,'disadvantage');assert.equal(E.rollTest(c,'ability','wis','normal',fixed(10)).mode,'normal');
 assert.throws(()=>E.apply(c,'cast',{id:'cure-wounds',level:1}),/обучения/);
 assert.throws(()=>E.apply(c,'resource',{key:'favoredEnemy'}),/обучения/);
 const r=E.create('rogue');const before=E.derive(r).ac;equip(r,'shield');assert.equal(E.derive(r).ac,before);
});
test('heavy weapon threshold, free hands and fixed blowgun damage',()=>{
 const c=E.create('fighter');c.stats.str=12;const w=equip(c,'greatsword');assert.equal(E.apply(c,'attack',{id:w.id},undefined,fixed(10)).result.mode,'disadvantage');
 const sword=equip(c,'longsword');equip(c,'shield');assert.throws(()=>E.apply(c,'weaponDamage',{id:sword.id,twoHands:true}),/руки/);
 E.apply(c,'equip',{id:sword.id,on:false});const blowgun=equip(c,'blowgun');assert.equal(E.apply(c,'weaponDamage',{id:blowgun.id,critical:true},undefined,fixed(3)).result.total,1+E.mod(c.stats.dex));
});
test('legacy inventory is upgraded in memory without changing identity, quantity or magic bonuses',()=>{
 const c=E.create('rogue'),old=c.items[0];c.items[0]={id:old.id,base:'rapier',name:'Рапира',type:'weapon',dice:'1d8',ability:'finesse',qty:2,equipped:true,bonus:1};delete c.abilityBuild;
 E.normalize(c);assert.equal(c.items[0].category,'martial');assert.equal(c.items[0].id,old.id);assert.equal(c.items[0].qty,2);assert.equal(c.items[0].bonus,1);assert.equal(c.abilityBuild,undefined);
});
test('portrait validation gives clear format, file size and dimensions errors',()=>{
 assert.throws(()=>checkPortraitFile({type:'image/svg+xml',size:500}),/PNG/);
 assert.throws(()=>checkPortraitFile({type:'image/png',size:11*1024*1024}),/10 МБ/);
 assert.throws(()=>portraitSize(63,512),/64 × 64/);assert.deepEqual(portraitSize(1024,2048),[256,512]);assert.deepEqual(portraitSize(64,64),[64,64]);
});
