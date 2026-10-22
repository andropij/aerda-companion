import * as E from './engine.mjs';
import {CL,STYLES} from './data.mjs';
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
  if(!CL[input.class])throw Error('Выберите класс');
  if(!E.text(input.name,60))throw Error('Введите имя персонажа');
  if(!E.text(input.species,60))throw Error('Укажите вид персонажа');
  if(!input.abilityBuild)throw Error('Распределите характеристики в редакторе');
  pointBuy(input.abilityBuild);
  if(input.class==='fighter'&&!STYLES[input.style])throw Error('Выберите боевой стиль');
  const c=E.create(input.class,input.name);
  c.items=[];c.coins=0;c.skills=[];c.expertise=[];c.masteries=[];
  c.spells=input.class==='ranger'?['hunters-mark']:[];
  c.style='';c.languages='';
  E.apply(c,'pointBuy',input.abilityBuild);
  E.apply(c,'edit',{...input,stats:undefined,skills:input.skills||[],speed:input.speed??30,hpBonus:input.hpBonus??0,portrait:input.portrait||''});
  if(input.class==='rogue') {
    const chosen=[...new Set(input.expertise||[])];
    if(chosen.length!==2||chosen.some(k=>!c.skills.includes(k)))throw Error('Плут: выберите два освоенных навыка для экспертизы');
    c.expertise=chosen;
  }
  c.hp=E.derive(c).maxHp;c.log=[];E.log(c,'Персонаж создан в редакторе');
  return c;
}
