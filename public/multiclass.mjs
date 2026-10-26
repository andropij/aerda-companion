import {AB,CL,SLOTS,PREP} from './data.mjs';
import {RULES} from './progression.mjs';
import {THIRD_SLOTS,THIRD_PREP,masteryLimit} from './subclasses.mjs';

// Legacy sheets keep their original fields. Only additional classes need a new state bucket.
export const classLevels=c=>c.classLevels||{[c.class]:c.level??1};
export const classLevel=(c,id)=>classLevels(c)[id]||0;
export const classIds=c=>Object.keys(classLevels(c)).filter(id=>classLevel(c,id)>0);
export const isMulticlass=c=>classIds(c).length>1;
export const classValue=(c,id,key)=>id===c.class?c[key]:c.classData?.[id]?.[key];
export function setClassValue(c,id,key,value){if(id===c.class)c[key]=value;else{c.classData??={};c.classData[id]??={};c.classData[id][key]=value;}}
export const CLASS_FIELDS=['subclass','style','secondStyle','spells','cantrips','masteries','swapBudget'];
export function classView(c,id){const view={...c,class:id,level:classLevel(c,id),classLevels:undefined,classData:undefined};for(const key of CLASS_FIELDS)view[key]=classValue(c,id,key);view.subclass??=view.level>=3?CL[id]?.subId:'';view.spells??=[];view.cantrips??=[];view.masteries??=[];return view;}
export function mergeClassView(c,id,view){for(const key of CLASS_FIELDS)setClassValue(c,id,key,view[key]);for(const key of ['skills','tools','items','maneuvers','companion','wildAspect'])if(view[key]!==undefined)c[key]=view[key];}
export const styles=c=>[...new Set(classIds(c).flatMap(id=>[classValue(c,id,'style'),classValue(c,id,'secondStyle')]).filter(Boolean))];
export const knownMasteries=c=>[...new Set(classIds(c).flatMap(id=>classValue(c,id,'masteries')||[]))];
export const classSummary=c=>classIds(c).map(id=>`${CL[id].name} ${classLevel(c,id)}`).join(' / ');
export const PRIMARY={barbarian:[['str']],fighter:[['str','dex']],ranger:[['dex'],['wis']],rogue:[['dex']],monk:[['dex'],['wis']]};
export function multiclassReason(c,id){
 if(!CL[id])return 'Этот класс пока недоступен';
 if(c.level>=20)return 'Достигнут общий 20-й уровень';
 if(classLevel(c,id))return '';
 const missing=[...new Set([...classIds(c),id])].flatMap(k=>(PRIMARY[k]||[]).filter(group=>!group.some(a=>c.stats[a]>=13)).map(group=>`${CL[k].name}: ${group.map(a=>AB[a]).join(' или ')} ≥ 13`));
 return missing.length?'Нужны постоянные характеристики: '+missing.join('; '):'';
}
export function armorTraining(c){const all=new Set(RULES.classes[c.class]?.armor||[]);for(const id of classIds(c))if(id!==c.class)for(const type of ({fighter:['light','medium','shield'],ranger:['light','medium','shield'],rogue:['light'],barbarian:['shield'],monk:[]}[id]||[]))all.add(type);return [...all];}
export function weaponTraining(c,w){
 if(w.unarmed)return true;
 if(['fighter','ranger','barbarian'].some(id=>classLevel(c,id)))return true;
 if(c.class==='monk')return w.category==='simple'||!!w.light;
 return w.category==='simple'||w.ability==='finesse'||!!w.light;
}
export const classMasteryLimit=(c,id)=>classLevel(c,id)?masteryLimit(classView(c,id)):0;
export function hitDice(c){const totals={};for(const id of classIds(c)){const die=CL[id].die;totals[die]=(totals[die]||0)+classLevel(c,id);}return Object.entries(totals).map(([die,total])=>({die:Number(die),total,used:c.hdUsedByDie?.[die]??(Number(die)===CL[c.class].die?c.hdUsed||0:0)}));}
export function spendHitDie(c,die){const pool=hitDice(c).find(x=>x.die===Number(die));if(!pool||pool.used>=pool.total)throw Error('Кости здоровья этого типа исчерпаны');c.hdUsedByDie=Object.fromEntries(hitDice(c).map(x=>[x.die,x.used]));c.hdUsedByDie[die]++;c.hdUsed=Object.values(c.hdUsedByDie).reduce((n,x)=>n+x,0);}
export const hitDiceText=c=>hitDice(c).map(x=>`${x.total-x.used}/${x.total}d${x.die}`).join(' · ');
export const subclassFor=(c,id)=>classLevel(c,id)<3?'':classValue(c,id,'subclass')??CL[id]?.subId??'';
export const hasSubclass=(c,id)=>classIds(c).some(cls=>subclassFor(c,cls)===id);
export const subclassLevel=(c,id)=>classLevel(c,RULES.subclasses[id]?.class);
export const isArcaneClass=(c,id)=>['eldritchKnight','arcaneTrickster'].includes(subclassFor(c,id));
export const spellClasses=c=>classIds(c).filter(id=>id==='ranger'||isArcaneClass(c,id));
export const classSlots=(c,id)=>id==='ranger'?SLOTS[classLevel(c,id)]||[0,0,0,0,0]:isArcaneClass(c,id)?THIRD_SLOTS[classLevel(c,id)]:[0,0,0,0,0];
export const classPrepared=(c,id)=>id==='ranger'?PREP[classLevel(c,id)]||0:isArcaneClass(c,id)?THIRD_PREP[classLevel(c,id)]:0;
const FULL_SLOTS=[[0,0,0,0,0],[2,0,0,0,0],[3,0,0,0,0],[4,2,0,0,0],[4,3,0,0,0],[4,3,2,0,0],[4,3,3,0,0],[4,3,3,1,0],[4,3,3,2,0],[4,3,3,3,1],[4,3,3,3,2]];
export function spellSlots(c){const ids=spellClasses(c);if(ids.length<2)return ids.length?classSlots(c,ids[0]):[0,0,0,0,0];const n=ids.reduce((sum,id)=>sum+(id==='ranger'?Math.ceil(classLevel(c,id)/2):Math.floor(classLevel(c,id)/3)),0);return FULL_SLOTS[n]||FULL_SLOTS[10];}
export const psiKey=(c,id)=>id===c.class?'psi':'psi_'+id;
