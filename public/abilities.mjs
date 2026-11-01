export const COST = Object.freeze({8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9});
export const BUDGET = 27;
export const KEYS = ['str','dex','con','int','wis','cha'];
// PHB 2024 background ability choices; names are our Russian labels.
export const BACKGROUNDS = {
  acolyte:['Послушник',['int','wis','cha']], artisan:['Ремесленник',['str','dex','int']],
  charlatan:['Шарлатан',['dex','con','cha']], criminal:['Преступник',['dex','con','int']],
  entertainer:['Артист',['str','dex','cha']], farmer:['Фермер',['str','con','wis']],
  guard:['Стражник',['str','int','wis']], guide:['Проводник',['dex','con','wis']],
  hermit:['Отшельник',['con','wis','cha']], merchant:['Торговец',['con','int','cha']],
  noble:['Дворянин',['str','int','cha']], sage:['Мудрец',['con','int','wis']],
  sailor:['Моряк',['str','dex','wis']], scribe:['Писарь',['dex','int','wis']],
  soldier:['Солдат',['str','dex','con']], wayfarer:['Бродяга',['dex','wis','cha']]
};
export const AB_HELP = {
  str:'Физическая сила: Атлетика, перенос тяжестей и большинство рукопашных атак. Для тяжёлых доспехов может требоваться определённая Сила, иначе скорость ниже.',
  dex:'Ловкость: инициатива, Скрытность, Акробатика, Ловкость рук и дальнобойное оружие. Повышает КД без доспеха и в лёгком доспехе; в среднем прибавка не больше +2, в тяжёлом не учитывается.',
  con:'Телосложение: запас здоровья и стойкость. Изменение модификатора пересчитывает максимум хитов за все уровни. Спасбросок Телосложения помогает удержать концентрацию после урона.',
  int:'Интеллект: знания, память и поиск закономерностей. Используется в Магии, Истории, Анализе, Природе и Религии. Не заменяет Мудрость в заклинаниях рейнджера.',
  wis:'Мудрость: замечать детали и понимать окружающих. Влияет на Внимательность, Проницательность, Выживание, Медицину и Уход за животными, а также заклинания рейнджера.',
  cha:'Харизма: уверенность и влияние на людей. Помогает Убеждению, Обману, Запугиванию и Выступлению; сама по себе не заставляет других подчиняться.'
};
export function pointCost(base) {
  if (!base || KEYS.some(k=>!Number.isInteger(base[k]) || !(base[k] in COST))) throw Error('Закупка: каждая базовая характеристика должна быть целым числом от 8 до 15.');
  return KEYS.reduce((s,k)=>s+COST[base[k]],0);
}
export function pointBuy({base,background,bonuses}) {
  const spent=pointCost(base), bg=BACKGROUNDS[background];
  if(spent>BUDGET) throw Error('Закупка: доступно только 27 очков.');
  if(!bg) throw Error('Выберите предысторию 2024.');
  if(!bonuses || KEYS.some(k=>!Number.isInteger(bonuses[k]) || bonuses[k]<0 || bonuses[k]>2 || bonuses[k] && !bg[1].includes(k))) throw Error('Бонусы доступны только трём характеристикам выбранной предыстории.');
  const pattern=KEYS.map(k=>bonuses[k]).filter(Boolean).sort().join(',');
  if(!['1,2','1,1,1'].includes(pattern)) throw Error('Предыстория: +2 и +1 к разным характеристикам либо +1 к трём.');
  return {spent,remaining:BUDGET-spent,stats:Object.fromEntries(KEYS.map(k=>[k,base[k]+bonuses[k]]))};
}
export function defaultBuild(cls) {
  const [background,values]=({bard:['entertainer',[8,15,14,10,10,14]],cleric:['hermit',[10,14,14,10,15,8]],druid:['hermit',[8,14,14,12,15,8]],paladin:['noble',[15,10,14,8,10,14]],sorcerer:['merchant',[8,14,14,10,10,15]],warlock:['merchant',[8,14,14,10,10,15]],wizard:['sage',[8,14,14,15,10,10]],monk:['hermit',[10,15,13,8,15,10]],barbarian:['soldier',[15,13,15,8,12,8]],fighter:['soldier',[15,12,15,10,11,8]],ranger:['guide',[12,15,14,8,13,10]],rogue:['criminal',[8,15,13,14,12,10]]})[cls];
  return {base:Object.fromEntries(KEYS.map((k,i)=>[k,values[i]])),background,bonuses:Object.fromEntries(KEYS.map(k=>[k,BACKGROUNDS[background][1].includes(k)?1:0]))};
}
