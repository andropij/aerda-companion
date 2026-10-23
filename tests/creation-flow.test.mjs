import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCharacter,startingEquipment,validateCreationStep} from '../public/characters.mjs';
import {BACKGROUNDS} from '../public/abilities.mjs';
import {derive,mod,apply,levelUp,create,damage} from '../public/engine.mjs';
import {ORIGINS} from '../public/origins.mjs';
import {catalogEntries} from '../public/catalog.mjs';
import {creation} from './creation-fixture.mjs';
test('all 16 backgrounds persist skills, tool and feat; origin cannot be silently replaced',()=>{
 for(const background of Object.keys(BACKGROUNDS)){const v=creation('Проверка','fighter',background),c=createCharacter(v);assert.equal(c.origin.background,background);assert.ok(c.feats.includes(ORIGINS[background].feat));for(const k of ORIGINS[background].skills)assert.ok(c.skills.includes(k));assert.ok(c.tools.includes(v.backgroundTool));assert.equal(c.origin.magic?.cantrips.length,ORIGINS[background].spellList?2:undefined);}
 const c=createCharacter(creation());assert.throws(()=>apply(c,'pointBuy',creation('Другой','fighter','farmer').abilityBuild),/Предыстория/);
 assert.doesNotThrow(()=>validateCreationStep({class:'fighter'},0));assert.throws(()=>validateCreationStep({class:'fighter'},1));
});
test('gold allowance, copper precision, ammunition bundles and Crafter discount are server-enforced',()=>{
 const v={...creation(),cart:{chain:1,longsword:1,shield:1,arrows:2,torch:1},equipped:['chain','longsword','shield']},c=createCharacter(v);assert.equal(c.coins,102.99);assert.equal(c.items.find(i=>i.base==='arrows').qty,40);assert.equal(derive(c).ac,19);
 for(const cart of [{plate:1},{longsword:-1},{longsword:.5},{arrows:50},{madeUp:1}])assert.throws(()=>startingEquipment({...v,cart}));
 assert.throws(()=>createCharacter({...v,cart:{greatsword:1,shield:1},equipped:['greatsword','shield']}),/экипировку/);
 assert.equal(startingEquipment(creation('Рейнджер','ranger')).budget,20000);assert.equal(startingEquipment(creation('Плут','rogue')).budget,15000);
 assert.equal(startingEquipment({...creation('Ремесленник','fighter','artisan'),cart:{longsword:1,potion:1}}).spent,6200);
 apply(c,'coins',{value:102.99});assert.equal(c.coins,102.99);assert.throws(()=>apply(c,'coins',{value:1.001}));
});
test('Tough scales, Alert affects initiative and origin resources reset on long rest',()=>{
 const farmer=createCharacter(creation('Фермер','fighter','farmer'));assert.equal(derive(farmer).maxHp,10+mod(farmer.stats.con)+2);assert.equal(levelUp(farmer,{}).gain,6+mod(farmer.stats.con)+2);
 const guard=createCharacter(creation('Стражник','fighter','guard'));assert.equal(derive(guard).initiative,mod(guard.stats.dex)+2);
 const lucky=createCharacter(creation('Торговец','fighter','merchant'));apply(lucky,'originLuck');apply(lucky,'originLuck');assert.throws(()=>apply(lucky,'originLuck'));apply(lucky,'rest',{type:'long'});assert.equal(lucky.used.lucky,undefined);
 const sage=createCharacter(creation('Мудрец','fighter','sage'));apply(sage,'originMagic');assert.throws(()=>apply(sage,'originMagic'));apply(sage,'rest',{type:'long'});assert.doesNotThrow(()=>apply(sage,'originMagic'));
});
test('death and stabilization are explicit; waking grants one HP only to living characters',()=>{
 const c=create('fighter','Тест');damage(c,c.hp);c.deaths.failure=2;assert.match(apply(c,'death',{},undefined,()=>2).message,/персонаж мёртв/);assert.throws(()=>apply(c,'condition',{id:'unconscious'}),/мёртв/);assert.equal(c.hp,0);
 const s=create('rogue','Тест');damage(s,s.hp);s.deaths.success=2;assert.match(apply(s,'death',{},undefined,()=>10).message,/стабилизирован.*без сознания/);assert.equal(s.hp,0);assert.ok(s.conditions.includes('unconscious'));
 assert.match(apply(s,'condition',{id:'unconscious'}).message,/в сознании.*1 ХП/);assert.equal(s.hp,1);assert.deepEqual(s.deaths,{success:0,failure:0});assert.ok(!s.conditions.includes('unconscious'));assert.ok(s.conditions.includes('prone'));
 apply(s,'condition',{id:'unconscious'});apply(s,'condition',{id:'unconscious'});assert.equal(s.hp,1);
});
test('catalog search normalizes case and ё, filters categories and sorts prices',()=>{
 assert.ok(catalogEntries('  КОПЬЕ  ','weapon').some(([k])=>k==='spear'));assert.equal(catalogEntries('несуществующее').length,0);
 assert.ok(catalogEntries('','armor').some(([k])=>k==='shield'));assert.ok(catalogEntries('','tool').every(([,i])=>i.tool));assert.ok(catalogEntries('','consumable').every(([,i])=>i.type==='consumable'));
 const rows=catalogEntries('','weapon','price');assert.ok(rows.every(([,i],n)=>!n||i.cost>=rows[n-1][1].cost));
});
