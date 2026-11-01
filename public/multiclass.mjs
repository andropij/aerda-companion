import {AB,CL,SLOTS,PREP} from './data.mjs';
import {RULES} from './progression.mjs';
import {THIRD_SLOTS,THIRD_PREP,masteryLimit} from './subclasses.mjs';
import {FULL_CASTERS,CASTER_IDS} from './caster-data.mjs';
import {FULL_SLOTS,CASTING_TABLES} from './caster-tables.mjs';

// Legacy sheets keep their original fields. Only additional classes need a new state bucket.
export const classLevels=c=>c.classLevels||{[c.class]:c.level??1};
export const classLevel=(c,id)=>classLevels(c)[id]||0;
export const classIds=c=>Object.keys(classLevels(c)).filter(id=>classLevel(c,id)>0);
export const isMulticlass=c=>classIds(c).length>1;
export const classValue=(c,id,key)=>id===c.class?c[key]:c.classData?.[id]?.[key];
export function setClassValue(c,id,key,value){if(id===c.class)c[key]=value;else{c.classData??={};c.classData[id]??={};c.classData[id][key]=value;}}
export const CLASS_FIELDS=['subclass','style','secondStyle','spells','cantrips','masteries','swapBudget','casting'];
export function classView(c,id){const view={...c,class:id,level:classLevel(c,id),classLevels:undefined,classData:undefined};for(const key of CLASS_FIELDS)view[key]=classValue(c,id,key);view.subclass??=view.level>=3?CL[id]?.subId:'';view.spells??=[];view.cantrips??=[];view.masteries??=[];return view;}
export function mergeClassView(c,id,view){for(const key of CLASS_FIELDS)setClassValue(c,id,key,view[key]);for(const key of ['skills','tools','items','maneuvers','companion','wildAspect'])if(view[key]!==undefined)c[key]=view[key];}
export const styles=c=>[...new Set(classIds(c).flatMap(id=>[classValue(c,id,'style'),classValue(c,id,'secondStyle')]).filter(Boolean))];
export const knownMasteries=c=>[...new Set(classIds(c).flatMap(id=>classValue(c,id,'masteries')||[]))];
export const classSummary=c=>classIds(c).map(id=>`${CL[id].name} ${classLevel(c,id)}`).join(' / ');
export const invocationFeats=c=>(classValue(c,'warlock','casting')?.invocations||[]).filter(k=>k.startsWith('lessonsFirst:')).map(k=>k.split(':')[1]);
export const allFeats=c=>[...new Set([...(c.feats||[]),...invocationFeats(c)])];
export const skillProficiencies=c=>[...new Set([...(c.skills||[]),...(classValue(c,'bard','casting')?.loreSkills||[]),...(invocationFeats(c).includes('skilled')?classValue(c,'warlock','casting')?.lessonSkills||[]:[]).filter(k=>!k.startsWith('tool:'))])];
export const expertiseSkills=c=>[...new Set([...(c.expertise||[]),...(classValue(c,'wizard','casting')?.scholar?[classValue(c,'wizard','casting').scholar]:[])])];
export const toolProficiencies=c=>[...new Set([...(c.tools||[]),...(invocationFeats(c).includes('skilled')?classValue(c,'warlock','casting')?.lessonSkills||[]:[]).filter(k=>k.startsWith('tool:')).map(k=>k.slice(5)),...Object.values(classValue(c,'warlock','casting')?.lessonTools||{}).flat()])];
export const PRIMARY={bard:[['cha']],cleric:[['wis']],druid:[['wis']],paladin:[['str'],['cha']],sorcerer:[['cha']],warlock:[['cha']],wizard:[['int']],barbarian:[['str']],fighter:[['str','dex']],ranger:[['dex'],['wis']],rogue:[['dex']],monk:[['dex'],['wis']]};
export function multiclassReason(c,id){
 if(!CL[id])return 'Этот класс пока недоступен';
 if(c.level>=20)return 'Достигнут общий 20-й уровень';
 if(classLevel(c,id))return '';
 const missing=[...new Set([...classIds(c),id])].flatMap(k=>(PRIMARY[k]||[]).filter(group=>!group.some(a=>c.stats[a]>=13)).map(group=>`${CL[k].name}: ${group.map(a=>AB[a]).join(' или ')} ≥ 13`));
 return missing.length?'Нужны постоянные характеристики: '+missing.join('; '):'';
}
export function armorTraining(c){const all=new Set(RULES.classes[c.class]?.armor||[]);for(const id of classIds(c))if(id!==c.class)for(const type of ({fighter:['light','medium','shield'],ranger:['light','medium','shield'],paladin:['light','medium','shield'],cleric:['light','medium','shield'],druid:['light','shield'],bard:['light'],warlock:['light'],rogue:['light'],barbarian:['shield'],monk:[]}[id]||[]))all.add(type);if(classValue(c,'cleric','casting')?.order==='protector')all.add('heavy');if(classValue(c,'druid','casting')?.order==='warden')all.add('medium');if(subclassFor(c,'bard')==='valor'){all.add('medium');all.add('shield');}return [...all];}
export function weaponTraining(c,w){
 if(w.unarmed)return true;
 if(['fighter','ranger','barbarian','paladin'].some(id=>classLevel(c,id))||subclassFor(c,'bard')==='valor'||classValue(c,'cleric','casting')?.order==='protector'||classValue(c,'druid','casting')?.order==='warden'||c.casterState?.pactWeapon&&c.casterState.pactWeapon===w.id)return true;
 if(c.class==='monk')return w.category==='simple'||!!w.light;
 return w.category==='simple'||c.class==='rogue'&&(w.ability==='finesse'||!!w.light);
}
export const classMasteryLimit=(c,id)=>classLevel(c,id)?masteryLimit(classView(c,id)):0;
export function hitDice(c){const totals={};for(const id of classIds(c)){const die=CL[id].die;totals[die]=(totals[die]||0)+classLevel(c,id);}return Object.entries(totals).map(([die,total])=>({die:Number(die),total,used:c.hdUsedByDie?.[die]??(Number(die)===CL[c.class].die?c.hdUsed||0:0)}));}
export function spendHitDie(c,die){const pool=hitDice(c).find(x=>x.die===Number(die));if(!pool||pool.used>=pool.total)throw Error('Кости здоровья этого типа исчерпаны');c.hdUsedByDie=Object.fromEntries(hitDice(c).map(x=>[x.die,x.used]));c.hdUsedByDie[die]++;c.hdUsed=Object.values(c.hdUsedByDie).reduce((n,x)=>n+x,0);}
export const hitDiceText=c=>hitDice(c).map(x=>`${x.total-x.used}/${x.total}d${x.die}`).join(' · ');
export const subclassFor=(c,id)=>classLevel(c,id)<3?'':classValue(c,id,'subclass')??CL[id]?.subId??'';
export const hasSubclass=(c,id)=>classIds(c).some(cls=>subclassFor(c,cls)===id);
export const subclassLevel=(c,id)=>classLevel(c,RULES.subclasses[id]?.class);
export const isArcaneClass=(c,id)=>['eldritchKnight','arcaneTrickster'].includes(subclassFor(c,id));
export const spellClasses=c=>classIds(c).filter(id=>id==='ranger'||CASTER_IDS.includes(id)||isArcaneClass(c,id));
export const pactSlots=c=>{const l=classLevel(c,'warlock');return {total:l>=17?4:l>=11?3:l>=2?2:l?1:0,level:l?Math.min(5,Math.ceil(l/2)):0,used:c.pactUsed||0};};
export const classSlots=(c,id)=>FULL_CASTERS.includes(id)?FULL_SLOTS[classLevel(c,id)]||FULL_SLOTS[0]:['ranger','paladin'].includes(id)?SLOTS[classLevel(c,id)]||[0,0,0,0,0]:id==='warlock'?Array.from({length:5},(_,i)=>i+1===pactSlots(c).level?pactSlots(c).total:0):isArcaneClass(c,id)?THIRD_SLOTS[classLevel(c,id)]:[0,0,0,0,0];
export const classPrepared=(c,id)=>CASTING_TABLES[id]?.prepared[classLevel(c,id)]??(id==='ranger'?PREP[classLevel(c,id)]||0:isArcaneClass(c,id)?THIRD_PREP[classLevel(c,id)]:0);
export function spellSlots(c){const ids=spellClasses(c).filter(id=>id!=='warlock');let slots;if(ids.length<2)slots=ids.length?classSlots(c,ids[0]):[0,0,0,0,0];else{const n=ids.reduce((sum,id)=>sum+(FULL_CASTERS.includes(id)?classLevel(c,id):['ranger','paladin'].includes(id)?Math.ceil(classLevel(c,id)/2):Math.floor(classLevel(c,id)/3)),0);slots=FULL_SLOTS[n]||FULL_SLOTS[20];if(!ids.some(id=>FULL_CASTERS.includes(id)))slots=slots.slice(0,5);}return Array.from({length:Math.max(slots.length,c.extraSlots?.length||0)},(_,i)=>(slots[i]||0)+(c.extraSlots?.[i]||0));}
export const psiKey=(c,id)=>id===c.class?'psi':'psi_'+id;
