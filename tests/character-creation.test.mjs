import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCharacter,blankBuild,backgroundBonuses,characterLimit} from '../public/characters.mjs';
import {defaultBuild,pointBuy,BACKGROUNDS,KEYS} from '../public/abilities.mjs';
import {derive,mod} from '../public/engine.mjs';
const input=(cls='fighter')=>({class:cls,name:'Мой герой',species:'Эльф',languages:'Общий, Эльфийский',speed:35,hpBonus:0,skills:['athletics','stealth'],expertise:['athletics','stealth'],style:'archery',abilityBuild:defaultBuild(cls)});
test('creation requires explicit identity and point buy, not a premade character',()=>{
 const v=input(),c=createCharacter(v);
 assert.equal(c.name,'Мой герой');assert.equal(c.species,'Эльф');assert.equal(c.speed,35);assert.equal(c.style,'archery');
 assert.deepEqual(c.items,[]);assert.equal(c.coins,0);assert.deepEqual(c.masteries,[]);assert.deepEqual(c.skills,v.skills);assert.equal(c.hp,derive(c).maxHp);
 for(const change of [{name:''},{species:''},{class:'wizard'},{abilityBuild:undefined},{abilityBuild:blankBuild()},{style:''}])assert.throws(()=>createCharacter({...v,...change}));
 assert.throws(()=>createCharacter({...v,abilityBuild:{...v.abilityBuild,base:{str:15,dex:15,con:15,int:15,wis:15,cha:15}}}),/27/);
});
test('creation does not inherit sample spells or expertise',()=>{
 const r=createCharacter(input('ranger'));assert.deepEqual(r.spells,['hunters-mark']);assert.deepEqual(r.expertise,[]);
 const rogue=createCharacter(input('rogue'));assert.deepEqual(rogue.expertise,['athletics','stealth']);
 assert.throws(()=>createCharacter({...input('rogue'),expertise:['perception','stealth']}),/два освоенных/);
 assert.throws(()=>createCharacter({...input('rogue'),expertise:['stealth']}),/два освоенных/);
});
test('background increases are legal and modifiers always follow the total score',()=>{
 for(const background of Object.keys(BACKGROUNDS)){
   const b={...blankBuild(),background};b.bonuses=backgroundBonuses(b.base,background);
   const result=pointBuy(b);assert.equal(result.spent,0);assert.equal(Object.values(b.bonuses).reduce((a,b)=>a+b),3);
   for(const k of KEYS)assert.equal(mod(result.stats[k]),Math.floor((b.base[k]+b.bonuses[k]-10)/2));
   b.bonuses=backgroundBonuses(b.base,background,'all');assert.doesNotThrow(()=>pointBuy(b));
 }
 const base={str:15,dex:13,con:14,int:8,wis:8,cha:8};
 assert.deepEqual(backgroundBonuses(base,'soldier'),{str:2,dex:0,con:1,int:0,wis:0,cha:0});
 assert.throws(()=>backgroundBonuses(base,'soldier','str:int'));
 assert.equal(characterLimit('player'),2);assert.equal(characterLimit('gm'),5);
});
