import * as E from './engine.mjs';
import * as Learning from './caster-learning.mjs';
import {masteryLimit} from './subclasses.mjs';
import {CL,STYLES,SK,IT} from './data.mjs';
import {RULES} from './progression.mjs';
import {SPELLS} from './spells.mjs';
import {ORIGINS,ORIGIN_FEATS,TOOLS,INSTRUMENTS,ARTISAN_TOOLS,CRAFTER_TOOLS,START_GOLD,toolChoices,ORIGIN_SPELLS,LANGUAGES,RARE_LANGUAGES} from './origins.mjs';
import {KEYS,BACKGROUNDS,pointBuy} from './abilities.mjs';

export const characterLimit = role => role === 'gm' ? 5 : 2;
export function blankBuild() {
  return {base:Object.fromEntries(KEYS.map(k=>[k,8])),background:'',bonuses:Object.fromEntries(KEYS.map(k=>[k,0]))};
}
// Background increases are distinct from the derived D20 modifier.
export function backgroundBonuses(base,background,choice='auto') {
  const eligible=BACKGROUNDS[background]?.[1]||[], bonuses=Object.fromEntries(KEYS.map(k=>[k,0]));
  if(!eligible.length)return bonuses;
  if(choice==='all')for(const k of eligible)bonuses[k]=1;
  else {
    const keys=choice==='auto'?[...eligible].sort((a,b)=>base[b]-base[a]):choice.split(':');
    if(keys.length<2||keys[0]===keys[1]||keys.slice(0,2).some(k=>!eligible.includes(k)))throw Error('Проверьте бонусы предыстории');
    bonuses[keys[0]]=2;bonuses[keys[1]]=1;
  }
  return bonuses;
}
export function bonusChoice(b) {
  const two=KEYS.find(k=>b.bonuses[k]===2),one=KEYS.find(k=>b.bonuses[k]===1);
  return two?two+':'+one:'all';
}
export function createCharacter(input) {
  if(input.creationVersion!==2)throw Error('Обновите страницу и создайте героя через пошаговое меню.');
  return createFromSteps(input);
}

export function startingEquipment(input){
 const allowance=START_GOLD[input.class];if(!allowance)throw Error('Выберите класс');
 const discount=ORIGINS[input.abilityBuild?.background]?.feat==='crafter';
 const cart=input.cart||{};if(!cart||typeof cart!=='object'||Array.isArray(cart))throw Error('Проверьте список покупок');
 let spent=0;const items=[];
 for(const [key,count] of Object.entries(cart)){
   const i=IT[key];if(!i||!Number.isFinite(i.cost))throw Error('Предмет недоступен для стартовой покупки');
   E.num(count,0,999,'Количество');if(!count)continue;
   const quantity=(i.buyQty||1)*count;if(quantity>999)throw Error('Слишком много одинаковых предметов');
   const price=Math.ceil(Math.round(i.cost*(i.buyQty||1)*100)*(discount&&!i.magic?0.8:1));
   spent+=price*count;items.push({key,quantity,price:price*count});
 }
 const budget=(allowance+50)*100;if(spent>budget)throw Error('Не хватает стартовых денег. Уберите часть покупок.');
 return {budget,spent,remaining:budget-spent,items,discount};
}
export function unitPrice(input,key){const i=IT[key];return Math.ceil(Math.round(i.cost*(i.buyQty||1)*100)*(ORIGINS[input.abilityBuild?.background]?.feat==='crafter'&&!i.magic?0.8:1));}
const unique=(values,label)=>{if(!Array.isArray(values)||new Set(values).size!==values.length)throw Error('Проверьте '+label);return values;};
export function originTraining(input){
 const bg=ORIGINS[input.abilityBuild?.background],cl=RULES.classes[input.class];if(!bg||!cl)throw Error('Выберите класс и предысторию');
 if(!toolChoices(input.abilityBuild.background).includes(input.backgroundTool))throw Error('Выберите инструмент предыстории');
 const chosen=unique(input.classSkills||[],'навыки класса');
 const overlap=bg.skills.filter(k=>cl.skills.includes(k)).length;
 if(chosen.length!==cl.skillCount||chosen.some(k=>!SK[k]||bg.skills.includes(k))||chosen.filter(k=>!cl.skills.includes(k)).length>overlap)throw Error(`Выберите ${cl.skillCount} новых навыка класса. Совпадения с предысторией можно заменить любым навыком.`);
 const skills=[...bg.skills,...chosen],tools=[input.backgroundTool,...(input.class==='rogue'?['tools']:[])];
 if(input.class==='monk'){if(![...ARTISAN_TOOLS,...INSTRUMENTS].includes(input.classTool)||tools.includes(input.classTool))throw Error('Монах: выбери новый ремесленный или музыкальный инструмент');tools.push(input.classTool);}
 if(input.class==='bard'){const instruments=unique(input.classInstruments||[],'инструменты барда');if(instruments.length!==3||instruments.some(k=>!INSTRUMENTS.includes(k)))throw Error('Бард: выбери три музыкальных инструмента');tools.push(...instruments);}
 if(input.class==='druid')tools.push('herbalism');
 const featChoices=unique(input.featChoices||[],'выборы черты');
 if(bg.feat==='skilled'){
   if(featChoices.length!==3)throw Error('Одарённый: выберите три новых владения');
   for(const key of featChoices){if(key.startsWith('skill:')&&SK[key.slice(6)]&&!skills.includes(key.slice(6)))skills.push(key.slice(6));else if(key.startsWith('tool:')&&TOOLS[key.slice(5)]&&!tools.includes(key.slice(5)))tools.push(key.slice(5));else throw Error('Одарённый: выберите новые навыки или инструменты');}
 }else if(['crafter','musician'].includes(bg.feat)){
   const allowed=bg.feat==='crafter'?CRAFTER_TOOLS:INSTRUMENTS;
   if(featChoices.length!==3||featChoices.some(k=>!allowed.includes(k)))throw Error('Выберите три разных инструмента черты');tools.push(...featChoices);
 }else if(featChoices.length)throw Error('Эта черта не даёт дополнительные владения на выбор');
 let magic=null;
 if(bg.spellList){const m=input.originMagic||{},list=ORIGIN_SPELLS[bg.spellList];
   if(!['int','wis','cha'].includes(m.ability)||unique(m.cantrips||[],'заговоры').length!==2||m.cantrips.some(x=>!list.cantrips.includes(x))||!list.spells.includes(m.spell))throw Error('Посвящённый в магию: выберите характеристику, два заговора и заклинание 1 круга');
   magic={list:bg.spellList,ability:m.ability,cantrips:[...m.cantrips],spell:m.spell};
 }
 return {skills,tools:[...new Set(tools)],magic,feat:bg.feat};
}
export function validateCreationStep(input,step){
 if(!CL[input.class])throw Error('Выберите класс');if(step===0)return;
 if(!E.text(input.name,60)||!E.text(input.species,60))throw Error('Заполните имя и вид персонажа');
 if(!ORIGINS[input.abilityBuild?.background])throw Error('Выберите предысторию');
 const langs=unique(input.chosenLanguages||[],'языки');if(langs.length!==2||langs.some(k=>!LANGUAGES.includes(k)))throw Error('Выберите два разных языка; Общий уже известен');
 if(input.class==='rogue'&&(![...LANGUAGES,...RARE_LANGUAGES].includes(input.rogueLanguage)||langs.includes(input.rogueLanguage)))throw Error('Плут: выберите ещё один новый язык');
 E.num(input.speed,0,120,'Скорость');if(step===1)return;
 const t=originTraining(input);
 if(input.class==='fighter'&&(!STYLES[input.style]||input.style==='blessedWarrior'))throw Error('Выберите боевой стиль');
 const mastery=unique(input.masteries||[],'мастерства оружия');if(mastery.length!==masteryLimit({class:input.class,level:1})||mastery.some(k=>!IT[k]?.mastery||!E.masteryEligible({class:input.class},IT[k])))throw Error('Выберите мастерства оружия по лимиту класса');
 if(input.class==='rogue'){const expert=unique(input.expertise||[],'компетентности');if(expert.length!==2||expert.some(k=>!t.skills.includes(k)))throw Error('Плут: выберите два освоенных навыка для компетентности');}
 if(input.class==='ranger'){const spells=unique(input.spells||[],'заклинания');if(spells.length!==2||spells.some(k=>!SPELLS.some(s=>s.id===k&&s.level===1&&s.lists?.includes('ranger')&&k!=='hunters-mark')))throw Error('Рейнджер: выберите два заклинания 1 круга. Метка охотника уже известна.');}
 if(Learning.isCaster(input.class)){const cv=creationLearningView(input,t);Learning.validateLearning(cv,input,1);}
 if(step===2)return;startingEquipment(input);if(step===3)return;pointBuy(input.abilityBuild);
}
export function creationLearningView(input,training){const bg=ORIGINS[input.abilityBuild?.background];return {class:input.class,level:0,subclass:'',spells:[],cantrips:[],casting:{},style:'',skills:training?.skills||[...(bg?.skills||[]),...(input.classSkills||[])],tools:training?.tools||[],expertise:[],feats:bg?[bg.feat]:[]};}
function createFromSteps(input){
 validateCreationStep(input,5);const training=originTraining(input),stock=startingEquipment(input);
 const c=E.create(input.class,input.name);c.items=[];c.coins=stock.remaining/100;c.skills=training.skills;c.expertise=[];c.feats=[training.feat];c.tools=training.tools;c.masteries=[...input.masteries];
 c.spells=input.class==='ranger'?['hunters-mark',...input.spells]:[];c.cantrips=[];c.casting={};c.style='';
 if(Learning.isCaster(input.class)){const cv=creationLearningView(input,training);Learning.validateLearning(cv,input,1);c.casting=cv.casting;c.spells=cv.spells;c.cantrips=cv.cantrips;}
 c.origin={version:1,background:input.abilityBuild.background,tool:input.backgroundTool,feat:training.feat,featChoices:[...(input.featChoices||[])],magic:training.magic,source:ORIGINS[input.abilityBuild.background].source};
 E.apply(c,'pointBuy',input.abilityBuild);
 E.apply(c,'edit',{...input,stats:undefined,skills:training.skills,hpBonus:0,languages:['Общий',...input.chosenLanguages,...(input.class==='rogue'?['Воровской жаргон',input.rogueLanguage]:input.class==='druid'?['Друидический']:[])].join(', '),portrait:input.portrait||''});
 c.alignment=E.text(input.alignment,80);c.ancestryNotes=E.text(input.ancestryNotes,2000);
 if(input.class==='rogue')c.expertise=[...input.expertise];
 c.items=stock.items.map(({key,quantity})=>E.newItem(key,quantity));
 // Only player-selected equipment is worn; never infer two-hand/shield compatibility.
 const equipped=unique(input.equipped||[],'экипировку');
 const worn=equipped.map(k=>IT[k]);if(worn.some(i=>!i)||worn.filter(i=>i.type==='armor').length>1||worn.filter(i=>i.type==='shield').length>1||worn.filter(i=>['weapon','shield'].includes(i.type)).reduce((n,i)=>n+(i.two?2:1),0)>2)throw Error('Проверьте экипировку: один доспех и две свободные руки.');
 for(const key of equipped){const item=c.items.find(i=>i.base===key);if(!item||!['weapon','armor','shield'].includes(item.type))throw Error('Нельзя экипировать некупленный предмет');E.apply(c,'equip',{id:item.id,on:true});}
 c.hp=E.derive(c).maxHp;c.log=[];E.log(c,'Персонаж создан: происхождение, владения и стартовые покупки сохранены');return c;
}
