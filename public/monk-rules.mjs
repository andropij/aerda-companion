import * as E from './engine.mjs';
import {classLevel,hasSubclass} from './multiclass.mjs';
import {martialDie,monkSpeed} from './monk-data.mjs';
export {martialDie,monkSpeed};
export const monkWeapon=w=>w.unarmed||!w.ranged&&(w.category==='simple'||w.category==='martial'&&w.light);
export const unarmored=c=>!c.items.some(i=>i.equipped&&['armor','shield'].includes(i.type));
export const martialActive=c=>classLevel(c,'monk')>0&&unarmored(c)&&!c.items.some(i=>i.equipped&&i.type==='weapon'&&!monkWeapon(i));
export const elementalFlight=c=>classLevel(c,'monk')>=11&&hasSubclass(c,'elements')&&!!c.elementalAttunement;
export const monkResistances=c=>[...(c.superiorDefense?['acid','cold','fire','lightning','thunder','necrotic','radiant','psychic','poison','bludgeoning','piercing','slashing']:[]),...(c.elementalAttunement&&classLevel(c,'monk')>=17&&c.elementResistance?[c.elementResistance]:[])];
export const unarmedWeapon=c=>({id:'unarmed',base:'unarmed',name:'Безоружный удар',unarmed:true,type:'weapon',category:'simple',ability:'str',dice:martialActive(c)?'1d'+martialDie(classLevel(c,'monk')):'1',damage:'дробящий',equipped:true});
export function weaponDice(c,w,base=w.dice){if(!martialActive(c)||!monkWeapon(w))return base;const match=/^1d(\d+)$/.exec(base);return base==='1'||match&&Number(match[1])<martialDie(classLevel(c,'monk'))?'1d'+martialDie(classLevel(c,'monk')):base;}
export function monkResources(c){const l=classLevel(c,'monk'),r={};if(l>=2){r.focus=l;r.metabolism=1;}if(hasSubclass(c,'openHand')&&l>=6)r.wholeness=Math.max(1,E.mod(c.stats.wis));if(hasSubclass(c,'mercy')&&l>=11)r.mercyFlurry=Math.max(1,E.mod(c.stats.wis));if(hasSubclass(c,'mercy')&&l>=17)r.ultimateMercy=1;return r;}
export function normalizeMonk(c){if(c.conditions.some(x=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(x))){c.superiorDefense=false;c.elementalAttunement=false;c.shadowCloak=false;}}
export function resetMonkTurn(c){for(const k of ['stunningUsed','handHarmUsed','elementDamageUsed','shadowAdvantage','elementStep','mercyFlurryActive'])c[k]=false;c.flurryRemaining=0;c.flurryHealing=0;c.redirectReady=false;}
const out=(message,result=null)=>({message,result});
const elements=['acid','cold','fire','lightning','thunder'];
function focus(c,n){if((c.used.focus||0)+n>classLevel(c,'monk'))throw Error('Недостаточно очков сосредоточенности');c.used.focus=(c.used.focus||0)+n;}
function effect(c,key,on){c[key]=on;return out(on?'Эффект включён. Окончи его по истечении игрового времени.':'Эффект окончен');}
export function hitRiders(c,w,v,rng){let formula='';const l=classLevel(c,'monk'),die=martialDie(l);if(v.stunning){if(l<5||!monkWeapon(w)||c.stunningUsed)throw Error('Ошеломляющий удар недоступен: нужно подходящее попадание и неиспользованное применение в этот ход');focus(c,1);c.stunningUsed=true;}
 if(v.handHarm){if(!hasSubclass(c,'mercy')||!w.unarmed||c.handHarmUsed)throw Error('Повреждающая рука недоступна');if(!(v.flurry&&c.mercyFlurryActive&&c.flurryRemaining>0))focus(c,1);formula+=`+1d${die}${E.sign(E.mod(c.stats.wis))}`;c.handHarmUsed=true;}
 if(v.flurry){if(!w.unarmed||!c.flurryRemaining)throw Error('Сначала примени Шквал ударов');c.flurryRemaining--;}
 if(!v.offTurn&&w.unarmed&&c.elementalAttunement&&l>=17&&!c.elementDamageUsed){formula+=`+1d${die}`;c.elementDamageUsed=true;}
 return formula;
}
export function applyMonk(c,kind,v,rng){
 const resource=kind==='resource'&&['focus','metabolism','wholeness','mercyFlurry','ultimateMercy'].includes(v.key);
 if(!kind.startsWith('monk')&&!resource)return null;
 const l=classLevel(c,'monk'),d=E.derive(c),die=martialDie(l),wis=d.m.wis;
 if(!l)throw Error('Нет уровней монаха');
 const type=resource?v.key:v.type;
 if(!['monkReroll','monkRestore','monkStance'].includes(kind)&&!['metabolism','perfectFocus'].includes(type)&&d.incapacitated)throw Error('Персонаж не может действовать');
 if(kind==='monkStance'){if(!['auto','str','dex'].includes(v.value))throw Error('Выбери характеристику атак');c.monkAbility=v.value;return out('Характеристика монашеских атак обновлена');}
 if(kind==='monkEnd'){if(!['superiorDefense','elementalAttunement','shadowCloak'].includes(v.key))throw Error('Эффект не найден');return effect(c,v.key,false);}
 if(kind==='monkRestore'){if(l<10||!['charmed','poisoned','frightened'].includes(v.condition))throw Error('Восстановление себя недоступно');c.conditions=c.conditions.filter(k=>k!==v.condition);return out('Состояние снято в конце своего хода');}
 if(kind==='monkReroll'){if(l<14)throw Error('Нужен 14-й уровень монаха');focus(c,1);if(v.ability==='death'){if(!c.lastDeathFailure)throw Error('Переброс смерти доступен сразу после проваленного спасброска');c.deaths=c.lastDeathFailure;c.lastDeathFailure=null;const r=E.apply(c,'death',{},undefined,rng);return out('Дисциплина сохранения: новый спасбросок смерти',r.result);}const result=E.rollTest(c,'save',v.ability,v.mode||'normal',rng);if(result.autoFail)throw Error('Автоматический провал не является броском для переброса');return out('Дисциплина сохранения: используй новый результат',result);}
 if(kind==='monkDeflect'){if(l<3)throw Error('Нужен 3-й уровень монаха');if(l<13&&!['bludgeoning','piercing','slashing'].includes(v.damageType))throw Error('До 13-го уровня атака должна включать физический урон');const amount=E.num(v.amount,0,10000),roll=E.dice(`1d10${E.sign(d.m.dex+l)}`,false,rng),remaining=Math.max(0,amount-roll.total);c.redirectReady=remaining===0;const result=E.damage(c,remaining,v.resistance||'normal',false,v.damageType);return out(`Отражено ${Math.min(amount,roll.total)} урона; после сопротивления получено ${result.taken}${c.redirectReady?' · доступно перенаправление за 1 очко':''}`,{...roll,damage:result});}
 if(kind==='monkRedirect'){if(l<3||!c.redirectReady)throw Error('Сначала сведи урон атаки к нулю Отражением');focus(c,1);c.redirectReady=false;return out(`Перенаправление: Ловкость СЛ ${d.monkDC} отменяет урон. Примени к подходящей цели.`,E.dice(`2d${die}${E.sign(d.m.dex)}`,false,rng));}
 if(kind==='monkFall'){if(l<4)throw Error('Нужен 4-й уровень монаха');const n=Math.max(0,E.num(v.amount,0,10000)-5*l),r=E.damage(c,n,'normal',false,'bludgeoning');return out('Медленное падение: получено '+r.taken+' урона',r);}
 if(type==='metabolism'){if(l<2)throw Error('Нужен 2-й уровень монаха');E.spend(c,'metabolism');c.used.focus=0;const r=E.dice(`1d${die}+${l}`,false,rng);r.gained=E.heal(c,r.total);return out('При инициативе: очки восстановлены, лечение '+r.gained+' ХП',r);}
 if(type==='perfectFocus'){if(l<15)throw Error('Нужен 15-й уровень монаха');c.used.focus=Math.min(c.used.focus||0,l-4);return out('При инициативе: осталось не меньше четырёх очков');}
 if(type==='wholeness'){if(!hasSubclass(c,'openHand')||l<6)throw Error('Нет Целостности тела');E.spend(c,'wholeness');const r=E.dice(`1d${die}${E.sign(wis)}`,false,rng);r.gained=E.heal(c,Math.max(1,r.total));return out('Целостность тела: +'+r.gained+' ХП',r);}
 if(type==='ultimateMercy'){if(!hasSubclass(c,'mercy')||l<17)throw Error('Нет этого умения');E.spend(c,'ultimateMercy');focus(c,5);return out('Мастер возвращает подходящую цель к жизни и вносит ХП в её лист',E.dice(`4d10${E.sign(wis)}`,false,rng));}
 if(type==='handHealing'){if(!hasSubclass(c,'mercy'))throw Error('Нет Исцеляющей руки');if(v.flurry){if(!c.flurryRemaining||(!c.mercyFlurryActive&&c.flurryHealing))throw Error('Нет доступной замены удара Шквала лечением');c.flurryRemaining--;c.flurryHealing=(c.flurryHealing||0)+1;}else focus(c,1);const r=E.dice(`1d${die}${E.sign(wis)}`,false,rng);if(!v.other){r.gained=E.heal(c,Math.max(0,r.total));if(v.condition){if(l<6||!['deafened','blinded','poisoned','stunned','paralyzed'].includes(v.condition))throw Error('Это состояние нельзя снять');c.conditions=c.conditions.filter(k=>k!==v.condition);}}return out(v.other?'Исцеляющая рука: внеси результат и снятие состояния в лист цели':'Исцеляющая рука: +'+r.gained+' ХП',r);}
 if(type==='flurry'||type==='mercyFlurry'){if(l<2)throw Error('Нужен 2-й уровень монаха');if(type==='mercyFlurry'){if(!hasSubclass(c,'mercy')||l<11)throw Error('Улучшение ещё недоступно');E.spend(c,'mercyFlurry');}if(!c.shadowCloak)focus(c,1);c.mercyFlurryActive=type==='mercyFlurry';c.flurryRemaining=l>=10?3:2;c.flurryHealing=0;return out(`Шквал: ${c.flurryRemaining} безоружных удара. Бросай атаки отдельно; в уроне отмечай попадание Шквалом.`);}
 if(['patientDefense','stepWind'].includes(type)){if(l<2)throw Error('Нужен 2-й уровень монаха');if(v.paid)focus(c,1);let result=null;if(type==='patientDefense'&&v.paid&&l>=10){result=E.dice(`2d${die}`,false,rng);if(result.total>c.temp){c.temp=result.total;c.tempSource='';}}if(type==='stepWind'&&c.elementalAttunement&&l>=17)c.elementStep=true;return out(type==='patientDefense'?(v.paid?'Отход и Уклонение до начала следующего хода':'Отход бонусным действием'):(v.paid?'Рывок и Отход, прыжки ×2 до конца хода':'Рывок бонусным действием'),result);}
 if(type==='superiorDefense'){if(l<18)throw Error('Нужен 18-й уровень монаха');if(c.superiorDefense)throw Error('Защита уже действует');focus(c,3);return effect(c,'superiorDefense',true);}
 if(type==='attunement'){if(!hasSubclass(c,'elements'))throw Error('Нет Сродства со стихиями');if(c.elementalAttunement)throw Error('Сродство уже действует');focus(c,1);c.elementResistance=elements.includes(v.damageType)?v.damageType:'fire';return effect(c,'elementalAttunement',true);}
 if(type==='elementResistance'){if(!c.elementalAttunement||l<17||!elements.includes(v.damageType))throw Error('Выбор сопротивления недоступен');c.elementResistance=v.damageType;return out('Сопротивление обновлено в начале хода');}
 if(type==='elementalBurst'){if(!hasSubclass(c,'elements')||l<6||!elements.includes(v.damageType))throw Error('Стихийный выброс недоступен');focus(c,2);return out(`Стихийный выброс: Ловкость СЛ ${d.monkDC}, при успехе половина урона.`,E.dice(`3d${die}`,false,rng));}
 if(type==='darkness'){if(!hasSubclass(c,'shadow')||d.untrainedArmor||E.raging(c))throw Error('Тьма сейчас недоступна');focus(c,1);c.concentration='darkness';return out('Тьма: концентрация, до 10 минут. Область и видимость отслеживаются за столом.');}
 if(type==='shadowStep'){if(!hasSubclass(c,'shadow')||l<6)throw Error('Шаг в тень недоступен');if(v.paid){if(l<11)throw Error('Нужен 11-й уровень монаха');focus(c,1);}c.shadowAdvantage=true;return out(v.paid?'Телепортация и безоружный удар; следующая рукопашная атака с преимуществом':'Телепортация между тенями; следующая рукопашная атака с преимуществом');}
 if(type==='shadowCloak'){if(!hasSubclass(c,'shadow')||l<17)throw Error('Покров теней недоступен');if(c.shadowCloak)throw Error('Покров уже действует');focus(c,3);return effect(c,'shadowCloak',true);}
 if(type==='palm'){if(!hasSubclass(c,'openHand')||l<17||!E.text(v.target,80))throw Error('Нужны умение и цель попадания');focus(c,4);c.palmTarget=E.text(v.target,80);return out('Колебания оставлены: '+c.palmTarget+'. Срок '+l+' дней, предыдущая цель заменена.');}
 if(type==='palmEnd'){if(!c.palmTarget||!hasSubclass(c,'openHand'))throw Error('Нет цели Дрожащей ладони');const name=c.palmTarget;c.palmTarget='';return out(`Дрожащая ладонь: ${name}. Телосложение СЛ ${d.monkDC}, при успехе половина.`,E.dice('10d12',false,rng));}
 if(type==='palmCancel'){c.palmTarget='';return out('Колебания прекращены без урона');}
 throw Error('Выбери конкретное умение монаха');
}
