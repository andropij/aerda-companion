import {IT} from './data.mjs';
import {equipmentDetails} from './equipment.mjs';
export const CATEGORIES={all:'Все предметы',weapon:'Оружие',armor:'Доспехи и щиты',consumable:'Все расходники',potion:'Зелья и масла',scroll:'Свитки · все',scroll0:'Свитки · заговоры',scroll1:'Свитки · 1 круг',scroll2:'Свитки · 2 круг',tool:'Инструменты',gear:'Походные вещи'};
export const categoryOf=i=>i.category==='potion'||i.category==='scroll'?i.category:i.type==='shield'?'armor':i.type==='gear'&&i.tool?'tool':i.type;
export function catalogEntries(query='',category='all',sort='name'){
 const q=String(query).trim().toLocaleLowerCase('ru').replaceAll('ё','е');
 const rows=Object.entries(IT).filter(([,i])=>(category==='all'||category==='consumable'&&i.type==='consumable'||categoryOf(i)===category||category==='scroll'+i.level&&i.category==='scroll')&&(!q||(i.name+' '+equipmentDetails(i)).toLocaleLowerCase('ru').replaceAll('ё','е').includes(q)));
 return rows.sort((a,b)=>sort==='price'?(a[1].cost??Infinity)-(b[1].cost??Infinity)||a[1].name.localeCompare(b[1].name,'ru'):sort==='type'?categoryOf(a[1]).localeCompare(categoryOf(b[1]))||a[1].name.localeCompare(b[1].name,'ru'):a[1].name.localeCompare(b[1].name,'ru'));
}
export const gold=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:3})+' зм';
