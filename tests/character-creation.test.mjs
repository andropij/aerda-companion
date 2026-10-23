import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCharacter,blankBuild,backgroundBonuses,characterLimit} from '../public/characters.mjs';
import {defaultBuild,pointBuy,BACKGROUNDS,KEYS} from '../public/abilities.mjs';
import {derive,mod} from '../public/engine.mjs';
import {creation} from './creation-fixture.mjs';
test('creation requires explicit identity and valid point buy',()=>{
 const v=creation(),c=createCharacter(v);assert.equal(c.name,v.name);assert.deepEqual(c.items,[]);assert.equal(c.coins,205);assert.equal(c.hp,derive(c).maxHp);
 for(const change of [{name:''},{species:''},{class:'wizard'},{creationVersion:1},{abilityBuild:undefined},{abilityBuild:blankBuild()},{style:''},{classSkills:[]},{masteries:['dagger','dagger','longbow']}])assert.throws(()=>createCharacter({...v,...change}));
 assert.throws(()=>createCharacter({...v,abilityBuild:{...v.abilityBuild,base:{str:15,dex:15,con:15,int:15,wis:15,cha:15}}}),/27/);
});
test('class spell and expertise choices are explicit and bounded',()=>{
 const r=createCharacter(creation('Рейнджер','ranger'));assert.deepEqual(r.spells,['hunters-mark','cure-wounds','goodberry']);assert.deepEqual(r.expertise,[]);
 const v=creation('Плут','rogue'),rogue=createCharacter(v);assert.deepEqual(rogue.expertise,v.expertise);
 assert.throws(()=>createCharacter({...v,expertise:['nature','nature']}));
 assert.throws(()=>createCharacter({...creation('Рейнджер','ranger'),spells:['hunters-mark','goodberry']}));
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
