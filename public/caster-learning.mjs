import * as MC from './multiclass.mjs';
import {CASTER_IDS,CASTER_DEFINITIONS} from './caster-data.mjs';
import {CASTING_TABLES,INVOCATION_COUNTS} from './caster-tables.mjs';
import {CASTER_SUBCLASS_SPELLS,LAND_SPELLS,WIZARD_SCHOOLS} from './caster-subclasses.mjs';
import {METAMAGIC,INVOCATIONS,metamagicLimit,invocationParts,hasInvocation,DAMAGE_CANTRIPS,ATTACK_CANTRIPS,LAND_NAMES,ELEMENT_NAMES} from './caster-options.mjs';
import {SPELLS,SPELL_BY_ID} from './spells.mjs';
import {SK} from './data.mjs';
import {ORIGIN_FEATS,TOOLS,INSTRUMENTS,CRAFTER_TOOLS} from './origins.mjs';

export const isCaster=id=>CASTER_IDS.includes(id);
export const casting=(c,id=c.class)=>MC.classValue(c,id,'casting')||{};
export const bardicDie=l=>l>=15?12:l>=10?10:l>=5?8:6;
export const scholarSkills=['arcana','history','investigation','medicine','nature','religion'];
export const unique=(list,label)=>{if(!Array.isArray(list)||new Set(list).size!==list.length||list.some(x=>typeof x!=='string'))throw Error('Проверь '+label+': варианты должны быть разными');return list;};
const exact=(list,n,label)=>{unique(list,label);if(list.length!==n)throw Error(`${label}: выбери ${n}`);return list;};
export function alwaysSpells(c,cls){
 const l=MC.classLevel(c,cls),o=casting(c,cls),s=MC.subclassFor(c,cls);if(!l)return [];
 const ids=(CASTER_SUBCLASS_SPELLS[s]||[]).filter(([n])=>n<=l).map(([,id])=>id);
 if(cls==='bard'){if(s==='glamour'&&l>=6)ids.push('command');if(l>=20)ids.push('power-word-heal','power-word-kill');if(s==='lore'&&l>=6)ids.push(...(o.discoveries||[]));}
 if(cls==='cleric'&&o.order==='thaumaturge'){} // the extra cantrip is selected within its own limit
 if(cls==='druid'){ids.push('speak-with-animals');if(l>=2)ids.push('find-familiar');if(s==='land')ids.push(...(LAND_SPELLS[o.land]||[]).filter(([n])=>n<=l).map(([,id])=>id));}
 if(cls==='paladin'){if(l>=2)ids.push('divine-smite');if(l>=5)ids.push('find-steed');}
 if(cls==='warlock'){
  if(l>=9)ids.push('contact-other-plane');
  for(const token of o.invocations||[]){const inv=INVOCATIONS[invocationParts(token)[0]];if(inv?.spell)ids.push(inv.spell);}
  if(hasInvocation(o,'pactTome'))ids.push(...(o.tomeCantrips||[]),...(o.tomeRituals||[]));
  ids.push(...Object.values(o.arcanum||{}));if(MC.invocationFeats(c).includes('magicInitiate')&&o.lessonMagic)ids.push(...o.lessonMagic.cantrips,o.lessonMagic.spell);
 }
 if(cls==='wizard'){if(s==='diviner'&&c.casterState?.thirdEye==='invisible')ids.push('see-invisibility');ids.push(...(o.masterySpells||[]),...(o.signatureSpells||[]));if(s==='illusionist'&&o.illusionCantrip)ids.push(o.illusionCantrip);}
 return [...new Set(ids)];
}
export const maxCircle=(c,cls=c.class)=>Math.max(0,...MC.classSlots(c,cls).map((n,i)=>n?i+1:0));
export function cantripCount(c,cls=c.class){const l=MC.classLevel(c,cls),o=casting(c,cls);return (CASTING_TABLES[cls]?.cantrips[l]||0)+(cls==='cleric'&&o.order==='thaumaturge'||cls==='druid'&&o.order==='magician'?1:0)+(cls==='paladin'&&l>=2&&MC.classValue(c,cls,'style')==='blessedWarrior'?2:0);}
export function spellEligible(c,cls,s){
 if(!s)return false;
 if(cls==='paladin'&&s.level===0)return s.lists.includes('cleric')&&MC.classValue(c,cls,'style')==='blessedWarrior';
 if(cls==='bard'&&MC.classLevel(c,cls)>=10&&s.level>0)return s.lists.some(id=>['bard','cleric','druid','wizard'].includes(id));
 return s.lists.includes(cls);
}
export const prepMode=cls=>['cleric','druid','wizard'].includes(cls)?'restAny':cls==='paladin'||cls==='ranger'?'restOne':'level';
export const selectedInvocation=(token)=>INVOCATIONS[invocationParts(token)[0]];
export function invocationReason(c,token,tokens=casting(c,'warlock').invocations||[]){
 const [id,choice,...rest]=invocationParts(token),inv=INVOCATIONS[id],l=MC.classLevel(c,'warlock'),o=casting(c,'warlock');
 if(!inv||rest.length)return 'Неизвестное воззвание';
 if(l<inv.level)return `Нужен ${inv.level}-й уровень колдуна`;
 if(inv.requires&&!tokens.some(k=>invocationParts(k)[0]===inv.requires))return 'Сначала выбери «'+INVOCATIONS[inv.requires].name+'»';
 if(inv.choice==='originFeat'){
  if(!ORIGIN_FEATS[choice])return 'Выбери черту происхождения';
  if(c.feats?.includes(choice))return 'Эта черта уже получена';
 }else if(inv.choice){
  const known=[...(MC.classValue(c,'warlock','cantrips')||[]),...(hasInvocation({...o,invocations:tokens},'pactTome')?o.tomeCantrips||[]:[]),...(MC.subclassFor(c,'warlock')==='celestial'?['light','sacred-flame']:[])];
  if(!known.includes(choice)||!DAMAGE_CANTRIPS.includes(choice))return 'Нужен известный наносящий урон заговор колдуна';
  if(inv.choice==='attackCantrip'&&!ATTACK_CANTRIPS.includes(choice))return 'Заговор должен требовать бросок атаки';
  if(inv.choice==='rangeCantrip'&&['chill-touch','shocking-grasp','shillelagh','thunderclap','word-of-radiance','true-strike'].includes(choice))return 'Дальность заговора должна быть не меньше 10 футов';
 }else if(choice)return 'У этого воззвания нет дополнительного выбора';
 return '';
}
export function invocationChoices(c){const o=casting(c,'warlock'),known=[...(MC.classValue(c,'warlock','cantrips')||[]),...(o.tomeCantrips||[]),...(MC.subclassFor(c,'warlock')==='celestial'?['sacred-flame']:[])];return Object.entries(INVOCATIONS).flatMap(([id,x])=>x.choice==='originFeat'?Object.entries(ORIGIN_FEATS).map(([feat,f])=>[id+':'+feat,x.name+' · '+f.name,x.text]):x.choice?[...new Set(known)].filter(k=>DAMAGE_CANTRIPS.includes(k)).map(k=>[id+':'+k,x.name+' · '+SPELL_BY_ID[k].name,x.text]):[[id,x.name,x.text]]);}

export function learningPlan(c,subclass,values={}){
 const cls=c.class,n=c.level+1,old=casting(c),o={...old,...(values.casting||{})};
 const next={...c,level:n,subclass:n===3?subclass||'':c.subclass,casting:o,style:values.style||c.style};
 const school=WIZARD_SCHOOLS[next.subclass];
 return {next,cls,level:n,casting:o,cantrips:cantripCount(next),prepared:MC.classPrepared(next,cls),circle:maxCircle(next),bookAdd:cls==='wizard'?(n===1?6:2):0,savantAdd:cls==='wizard'&&school?(n===3?2:n>=5&&n%2===1&&n<=17?1:0):0,school,
  scholar:cls==='wizard'&&n===2,loreSkills:cls==='bard'&&next.subclass==='lore'&&n===3,discoveries:cls==='bard'&&next.subclass==='lore'&&n>=6,metamagic:cls==='sorcerer'?metamagicLimit(n):0,invocations:cls==='warlock'?INVOCATION_COUNTS[n]:0,order:n===1&&['cleric','druid'].includes(cls),boost:n===7&&['cleric','druid'].includes(cls),dragonType:cls==='sorcerer'&&next.subclass==='draconic'&&n===6,land:cls==='druid'&&next.subclass==='land'&&n===3,illusionCantrip:cls==='wizard'&&next.subclass==='illusionist'&&n===3,mastery:cls==='wizard'&&n===18,signature:cls==='wizard'&&n===20};
}
export function validateLearning(c,v={},level=c.level+1){
 const cls=c.class;if(!isCaster(cls))return;
 const old=casting(c),p=learningPlan({...c,level:level-1},v.subclass||c.subclass,v),next=p.next,o=p.casting;
 if(p.order){const choices=cls==='cleric'?['protector','thaumaturge']:['warden','magician'];if(!choices.includes(o.order))throw Error('Выбери орден класса');}
 else if(o.order!==old.order)throw Error('Орден выбран при получении класса');
 if(p.boost&&!['weapon','cantrip'].includes(o.boost))throw Error('Выбери усиление ударов или заговоров');
 if(!p.boost&&o.boost!==old.boost)throw Error('Вариант усиления уже выбран');
 if(p.land&&!LAND_NAMES[o.land])throw Error('Выбери местность круга земли');
 if(!p.land&&o.land!==old.land)throw Error('Местность меняется после долгого отдыха');
 if(p.dragonType&&!ELEMENT_NAMES[o.dragonType])throw Error('Выбери стихию дракона');
 if(!p.dragonType&&o.dragonType!==old.dragonType)throw Error('Стихия дракона уже выбрана');
 if(p.loreSkills){exact(o.loreSkills||[],Math.min(3,Object.keys(SK).filter(k=>!MC.skillProficiencies(c).includes(k)).length),'Дополнительные навыки');if(o.loreSkills.some(k=>!SK[k]||MC.skillProficiencies(c).includes(k)))throw Error('Выбери новые навыки');}
 else if(JSON.stringify(o.loreSkills)!==JSON.stringify(old.loreSkills))throw Error('Навыки коллегии уже выбраны');
 if(p.scholar){const eligible=scholarSkills.filter(k=>MC.skillProficiencies(c).includes(k)&&!c.expertise?.includes(k));if(eligible.length&&!eligible.includes(o.scholar))throw Error('Выбери освоенный навык для Академических знаний');}
 else if(o.scholar!==old.scholar)throw Error('Академический навык уже выбран');
 if(cls==='sorcerer'){
  exact(o.metamagic||[],p.metamagic,'Метамагия');o.metamagic??=[];if(o.metamagic.some(k=>!METAMAGIC[k])||(old.metamagic||[]).filter(k=>!o.metamagic.includes(k)).length>1)throw Error('Можно заменить только один вариант Метамагии');
 }
 const previousAlways=alwaysSpells(c,cls);
 if(p.illusionCantrip){const known=c.cantrips||[];if(!known.includes('minor-illusion'))o.illusionCantrip='minor-illusion';else if(!SPELL_BY_ID[o.illusionCantrip]?.lists.includes('wizard')||SPELL_BY_ID[o.illusionCantrip].level!==0||known.includes(o.illusionCantrip))throw Error('Малая иллюзия уже известна: выбери другой заговор волшебника');}
 else if(o.illusionCantrip!==old.illusionCantrip)throw Error('Дополнительный заговор уже выбран');
 if(p.discoveries){exact(o.discoveries||[],2,'Магические открытия');if(o.discoveries.some(k=>{const s=SPELL_BY_ID[k];return !s||s.level>p.circle||!s.lists.some(l=>['cleric','druid','wizard'].includes(l));})||(old.discoveries||[]).filter(k=>!o.discoveries.includes(k)).length>1)throw Error('Магические открытия: два доступных заклинания, не более одной замены за уровень');}
 if(p.bookAdd){
  const added=exact(v.bookAdditions||[],p.bookAdd,'Новые заклинания в книгу'),savant=exact(v.savantAdditions||[],p.savantAdd,'Заклинания своей школы');
  const prior=old.book||[];unique([...prior,...added,...savant],'книгу заклинаний');
  if([...added,...savant].some(k=>{const s=SPELL_BY_ID[k];return !s||s.level<1||s.level>p.circle||!s.lists.includes('wizard');})||savant.some(k=>SPELL_BY_ID[k].school!==p.school))throw Error('Выбери доступные круги и нужную школу для книги');
  o.book=[...prior,...added,...savant];
 }
 if(p.mastery){exact(o.masterySpells||[],2,'Мастерство заклинателя');if(![1,2].every(n=>o.masterySpells.some(k=>SPELL_BY_ID[k]?.level===n))||o.masterySpells.some(k=>!o.book.includes(k)||!SPELL_BY_ID[k].castingTime.startsWith('Действие')))throw Error('Мастерство: по одному заклинанию 1-го и 2-го круга из книги со временем Действие');}
 else if(JSON.stringify(o.masterySpells)!==JSON.stringify(old.masterySpells))throw Error('Мастерство меняется после долгого отдыха');
 if(p.signature){exact(o.signatureSpells||[],2,'Фирменные заклинания');if(o.signatureSpells.some(k=>!o.book.includes(k)||SPELL_BY_ID[k].level!==3))throw Error('Выбери два заклинания 3-го круга из книги');}
 else if(JSON.stringify(o.signatureSpells)!==JSON.stringify(old.signatureSpells))throw Error('Фирменные заклинания уже выбраны');
 next.casting=o;
 const always=alwaysSpells(next,cls),spells=v.spellChoices??c.spells??[],cantrips=v.cantripChoices??c.cantrips??[];
 exact(spells,p.prepared,'Подготовленные заклинания');exact(cantrips,cantripCount(next),'Заговоры класса');
 if(spells.some(k=>{const s=SPELL_BY_ID[k];return !s||!s.level||s.level>p.circle||!spellEligible(next,cls,s)||always.includes(k)||cls==='wizard'&&!o.book.includes(k);}))throw Error('Проверь круг, список класса и всегда подготовленные заклинания');
 if(cantrips.some(k=>!SPELL_BY_ID[k]||SPELL_BY_ID[k].level!==0||!spellEligible(next,cls,SPELL_BY_ID[k])||always.includes(k)))throw Error('Выбери доступные заговоры, не повторяя полученные от подкласса');
 if(prepMode(cls)==='level'&&(c.spells||[]).filter(k=>!spells.includes(k)&&!always.includes(k)&&!previousAlways.includes(k)).length>1)throw Error('За уровень можно заменить только одно подготовленное заклинание');
 const removedCantrips=(c.cantrips||[]).filter(k=>!cantrips.includes(k)&&!always.includes(k)).length;
 if(cls==='wizard'&&removedCantrips)throw Error('Заговор волшебника заменяется после долгого отдыха в меню класса');
 if(removedCantrips>1)throw Error('За уровень можно заменить только один заговор');
 next.spells=spells;next.cantrips=cantrips;
 if(cls==='warlock'){
  exact(o.invocations||[],p.invocations,'Воззвания');
  if((old.invocations||[]).filter(k=>!o.invocations.includes(k)).length>1)throw Error('За уровень можно заменить только одно воззвание');
  if(hasInvocation(o,'pactTome')){
   exact(o.tomeCantrips||[],3,'Книга теней: заговоры');exact(o.tomeRituals||[],2,'Книга теней: ритуалы');
   const otherAlways=always.filter(k=>!(o.tomeCantrips||[]).includes(k)&&!(o.tomeRituals||[]).includes(k));
   if([...o.tomeCantrips,...o.tomeRituals].some(k=>cantrips.includes(k)||spells.includes(k)||otherAlways.includes(k))||o.tomeCantrips.some(k=>SPELL_BY_ID[k]?.level!==0)||o.tomeRituals.some(k=>SPELL_BY_ID[k]?.level!==1||!SPELL_BY_ID[k].ritual))throw Error('Книга теней: выбери новые заговоры и ритуалы 1-го круга');
  }else {delete o.tomeCantrips;delete o.tomeRituals;}
  for(const token of o.invocations){const reason=invocationReason(next,token,o.invocations);if(reason)throw Error(reason);}
  const arcanum=o.arcanum||{};if(Object.keys(old.arcanum||{}).filter(k=>arcanum[k]!==old.arcanum[k]).length>1)throw Error('За уровень можно заменить только один арканум');for(const circle of [6,7,8,9]){
   const available=level>=2*circle-1,k=arcanum[circle];if(available&&(!SPELL_BY_ID[k]?.lists.includes('warlock')||SPELL_BY_ID[k].level!==circle))throw Error(`Выбери арканум ${circle}-го круга`);if(!available&&k)throw Error('Арканум этого круга ещё недоступен');
  }o.arcanum=arcanum;validateLessons(next);
 }
 c.casting=structuredClone(o);c.spells=[...spells];c.cantrips=[...cantrips];
}
function validateLessons(c){const o=c.casting,feats=(o.invocations||[]).filter(t=>t.startsWith('lessonsFirst:')).map(t=>t.split(':')[1]),skills=MC.skillProficiencies({...c,casting:{...o,lessonSkills:[]}}),tools=MC.toolProficiencies({...c,casting:{...o,lessonTools:[]}});
 if(feats.includes('skilled')){exact(o.lessonSkills||[],3,'Одарённый: новые навыки/инструменты');if(o.lessonSkills.some(k=>k.startsWith('tool:')?!TOOLS[k.slice(5)]||tools.includes(k.slice(5)):!SK[k]||skills.includes(k)))throw Error('Одарённый: выбери новые владения');}else o.lessonSkills=[];
 let choices=o.lessonTools||{};for(const key of ['crafter','musician'])if(feats.includes(key)){exact(choices[key]||[],3,ORIGIN_FEATS[key].name);const allowed=key==='crafter'?CRAFTER_TOOLS:INSTRUMENTS;if(choices[key].some(k=>!allowed.includes(k)))throw Error('Проверь инструменты черты');}else delete choices[key];o.lessonTools=choices;
 if(feats.includes('magicInitiate')){const m=o.lessonMagic||{};if(!['cleric','druid','wizard'].includes(m.list)||!['int','wis','cha'].includes(m.ability))throw Error('Посвящённый в магию: выбери список и характеристику');exact(m.cantrips||[],2,'Заговоры черты');if(m.cantrips.some(k=>SPELL_BY_ID[k]?.level!==0||!SPELL_BY_ID[k]?.lists.includes(m.list))||SPELL_BY_ID[m.spell]?.level!==1||!SPELL_BY_ID[m.spell]?.lists.includes(m.list))throw Error('Проверь заклинания черты');}else delete o.lessonMagic;
}

// Deterministic choices for fictional fixtures only. The real creator never uses these defaults.
export function sampleLearning(c,subclass){
 const cls=c.class,p=learningPlan(c,subclass),v={subclass,casting:structuredClone(c.casting||{})},o=v.casting;
 if(p.order)o.order=cls==='cleric'?'protector':'warden';if(p.boost)o.boost='weapon';if(p.land)o.land='temperate';if(p.dragonType)o.dragonType='fire';
 if(p.scholar)o.scholar=scholarSkills.find(k=>MC.skillProficiencies(c).includes(k)&&!c.expertise.includes(k));
 if(p.loreSkills)o.loreSkills=Object.keys(SK).filter(k=>!MC.skillProficiencies(c).includes(k)).slice(0,3);
 if(p.metamagic)o.metamagic=[...new Set([...(o.metamagic||[]),...Object.keys(METAMAGIC)])].slice(0,p.metamagic);
 const next={...p.next,casting:o};
 if(p.discoveries)o.discoveries=o.discoveries||SPELLS.filter(s=>s.level===1&&s.lists.some(k=>['cleric','druid','wizard'].includes(k))&&!c.spells.includes(s.id)).slice(0,2).map(s=>s.id);
 if(p.illusionCantrip)o.illusionCantrip=!c.cantrips?.includes('minor-illusion')?'minor-illusion':SPELLS.find(s=>s.level===0&&s.lists.includes('wizard')&&!c.cantrips.includes(s.id)).id;
 let available=SPELLS.filter(s=>s.level>0&&s.level<=p.circle&&spellEligible(next,cls,s)).sort((a,b)=>b.level-a.level);
 if(p.bookAdd){v.bookAdditions=available.filter(s=>!(o.book||[]).includes(s.id)).slice(0,p.bookAdd).map(s=>s.id);v.savantAdditions=available.filter(s=>s.school===p.school&&!(o.book||[]).includes(s.id)&&!v.bookAdditions.includes(s.id)).slice(0,p.savantAdd).map(s=>s.id);o.book=[...(o.book||[]),...v.bookAdditions,...v.savantAdditions];}
 if(p.mastery)o.masterySpells=[1,2].map(l=>available.find(s=>s.level===l&&s.castingTime.startsWith('Действие')&&o.book.includes(s.id))?.id);
 if(p.signature)o.signatureSpells=available.filter(s=>s.level===3&&o.book.includes(s.id)).slice(0,2).map(s=>s.id);
 if(p.invocations){o.invocations=[...new Set([...(o.invocations||[]),...Object.keys(INVOCATIONS).filter(k=>!INVOCATIONS[k].choice&&k!=='pactTome'&&INVOCATIONS[k].level<=p.level)])].filter(k=>!INVOCATIONS[k]?.requires||(o.invocations||[]).includes(INVOCATIONS[k].requires)).slice(0,p.invocations);o.arcanum??={};for(const n of [6,7,8,9])if(p.level>=2*n-1)o.arcanum[n]??=SPELLS.find(s=>s.level===n&&s.lists.includes('warlock')).id;}
 const always=alwaysSpells(next,cls);available=available.filter(s=>!always.includes(s.id)&&(cls!=='wizard'||o.book.includes(s.id)));
 v.spellChoices=[...new Set([...(c.spells||[]).filter(k=>available.some(s=>s.id===k)),...available.map(s=>s.id)])].slice(0,p.prepared);
 v.cantripChoices=[...new Set([...(c.cantrips||[]).filter(k=>!always.includes(k)),...SPELLS.filter(s=>s.level===0&&spellEligible(next,cls,s)&&!always.includes(s.id)).map(s=>s.id)])].slice(0,cantripCount(next));
 if(p.bookAdd)o.book=c.casting?.book||[]; // additions are applied by the validator
 return v;
}
