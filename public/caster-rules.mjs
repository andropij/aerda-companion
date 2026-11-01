import {ORIGINS} from './origins.mjs';
import * as E from './engine.mjs';
import * as MC from './multiclass.mjs';
import {CL,IT,SK,RESOURCE_NAMES} from './data.mjs';
import {SPELLS,SPELL_BY_ID} from './spells.mjs';
import {CASTER_DEFINITIONS} from './caster-data.mjs';
import {CASTER_SUBCLASS_SPELLS,LAND_SPELLS} from './caster-subclasses.mjs';
import {casting,alwaysSpells,bardicDie,isCaster,prepMode,maxCircle,spellEligible,sampleLearning,validateLearning,unique} from './caster-learning.mjs';
import {METAMAGIC,INVOCATIONS,hasInvocation,invocationParts,SLOT_COST,SLOT_MIN_LEVEL,LAND_NAMES,ELEMENT_NAMES} from './caster-options.mjs';

const l=MC.classLevel,sub=MC.hasSubclass,mod=(c,k)=>E.mod(c.stats[k]),minimum=(c,k)=>Math.max(1,mod(c,k));
const state=c=>c.casterState??={};
const out=(message,result=null)=>({message,result});
const requireAct=c=>{if(E.derive(c).incapacitated)throw Error('Персонаж не может действовать');};
const temp=(c,n)=>{if(n>c.temp){c.temp=n;c.tempSource='';}};
export const CASTER_RESOURCE_NAMES={bardicInspiration:'Бардовское вдохновение',clericChannel:'Проведение · жрец',paladinChannel:'Проведение · паладин',layHands:'Возложение рук · ХП',wildShape:'Дикий облик',sorceryPoints:'Очки чародейства',innateSorcery:'Врождённое чародейство',arcaneRecovery:'Магическое восстановление',naturalRecovery:'Естественное восстановление',magicalCunning:'Магическая искусность',sorcerousRestoration:'Чародейское восстановление',freeDivineSmite:'Божественная кара без ячейки',freeSteed:'Скакун без ячейки',divineIntervention:'Божественное вмешательство',beguilingMagic:'Чарующая магия',mantleMajesty:'Ореол величия',unbreakableMajesty:'Несокрушимое величие',warPriest:'Боевой священник',wardingFlare:'Ограждающая вспышка',coronaLight:'Корона света',landSpell:'Заклинание круга земли без ячейки',starGuiding:'Направляющий снаряд без ячейки',cosmicOmen:'Космическое знамение',moonlightStep:'Шаг в лунный свет',gloriousDefense:'Блестящая оборона',undyingSentinel:'Бессмертный страж',paladinCapstone:'Высшая сила клятвы',restoreBalance:'Восстановление баланса',warpingImplosion:'Искажающий взрыв',tranceOrder:'Транс упорядоченности',clockworkCavalcade:'Заводная кавалькада',dragonWings:'Крылья дракона',freeDragon:'Дракон без ячейки',tidesChaos:'Волны хаоса',tamedSurge:'Укрощённый всплеск',contactPatron:'Связь с покровителем',feyStep:'Шаг феи без ячейки',beguilingDefenses:'Чарующая защита',clairvoyantCombatant:'Провидящий боец',darkLuck:'Удача темнейшего',hurlHell:'Бросок через преисподнюю',healingLight:'Лечащий свет · к6',searingVengeance:'Опаляющее возмездие',giftDepths:'Дар глубин',giftProtectors:'Дар защитников',thirdEye:'Третий глаз',illusorySelf:'Собственная иллюзорность',phantasmalBeast:'Призрачный зверь',phantasmalFey:'Призрачная фея',arcanum6:'Арканум · 6 круг',arcanum7:'Арканум · 7 круг',arcanum8:'Арканум · 8 круг',arcanum9:'Арканум · 9 круг',signature0:'Фирменное заклинание · 1',signature1:'Фирменное заклинание · 2',lessonMagic:'Заклинание черты без ячейки'};
Object.assign(RESOURCE_NAMES,CASTER_RESOURCE_NAMES);
export function casterResources(c){const r={},w=minimum(c,'wis'),a=minimum(c,'cha'),add=(key,yes,n=1)=>{if(yes)r[key]=n;};
 add('bardicInspiration',l(c,'bard'),a);add('clericChannel',l(c,'cleric')>=2,l(c,'cleric')>=18?4:l(c,'cleric')>=6?3:2);add('divineIntervention',l(c,'cleric')>=10);
 add('wildShape',l(c,'druid')>=2,l(c,'druid')>=17?4:l(c,'druid')>=6?3:2);
 add('layHands',l(c,'paladin'),5*l(c,'paladin'));add('paladinChannel',l(c,'paladin')>=3,l(c,'paladin')>=11?3:2);add('freeDivineSmite',l(c,'paladin')>=2);add('freeSteed',l(c,'paladin')>=5);add('paladinCapstone',l(c,'paladin')===20);
 add('sorceryPoints',l(c,'sorcerer')>=2,l(c,'sorcerer'));add('innateSorcery',l(c,'sorcerer'),2);add('sorcerousRestoration',l(c,'sorcerer')>=5);
 add('magicalCunning',l(c,'warlock')>=2);add('contactPatron',l(c,'warlock')>=9);for(const n of [6,7,8,9])add('arcanum'+n,l(c,'warlock')>=2*n-1);
 add('arcaneRecovery',l(c,'wizard'));add('signature0',l(c,'wizard')===20);add('signature1',l(c,'wizard')===20);
 for(const [s,cls,key,level,count] of [['glamour','bard','beguilingMagic',3,1],['glamour','bard','mantleMajesty',6,1],['glamour','bard','unbreakableMajesty',14,1],['war','cleric','warPriest',3,w],['light','cleric','wardingFlare',3,w],['light','cleric','coronaLight',17,w],['land','druid','naturalRecovery',6,1],['land','druid','landSpell',6,1],['stars','druid','starGuiding',3,w],['stars','druid','cosmicOmen',6,w],['moon','druid','moonlightStep',10,w],['glory','paladin','gloriousDefense',15,a],['ancients','paladin','undyingSentinel',15,1],['clockwork','sorcerer','restoreBalance',3,a],['clockwork','sorcerer','tranceOrder',14,1],['clockwork','sorcerer','clockworkCavalcade',18,1],['aberrant','sorcerer','warpingImplosion',18,1],['draconic','sorcerer','dragonWings',14,1],['draconic','sorcerer','freeDragon',18,1],['wildMagic','sorcerer','tidesChaos',3,1],['wildMagic','sorcerer','tamedSurge',18,1],['archfey','warlock','feyStep',3,a],['archfey','warlock','beguilingDefenses',10,1],['greatOldOne','warlock','clairvoyantCombatant',6,1],['fiend','warlock','darkLuck',6,a],['fiend','warlock','hurlHell',14,1],['celestial','warlock','healingLight',3,l(c,'warlock')+1],['celestial','warlock','searingVengeance',14,1],['diviner','wizard','thirdEye',10,1],['illusionist','wizard','illusorySelf',10,1],['illusionist','wizard','phantasmalBeast',6,1],['illusionist','wizard','phantasmalFey',6,1]])add(key,sub(c,s)&&l(c,cls)>=level,count);
 for(const key of ['giftDepths','giftProtectors'])add(key,hasInvocation(casting(c,'warlock'),key));add('lessonMagic',!!casting(c,'warlock').lessonMagic&&MC.invocationFeats(c).includes('magicInitiate'));
 return r;
}
export function spendCount(c,key,count=1){const max=casterResources(c)[key]||0,n=E.num(count,1,max,'Расход'),used=c.used[key]||0;if(used+n>max)throw Error('Недостаточно ресурса: '+(CASTER_RESOURCE_NAMES[key]||key));c.used[key]=used+n;return n;}
export function initializeCaster(c){if(!isCaster(c.class))return;c.skills=[...new Set([...c.skills,...(ORIGINS[c.abilityBuild?.background]?.skills||[])])];const cv={...c,level:0,spells:[],cantrips:[]};const v=sampleLearning(cv);validateLearning(cv,v,1);c.casting=cv.casting;c.spells=cv.spells;c.cantrips=cv.cantrips;c.masteries=c.class==='paladin'?c.masteries:[];c.tools??=[];if(c.class==='druid'){c.tools.push('herbalism');c.languages+=', Друидический';}if(c.class==='bard')c.tools.push('lute','flute','drum');}
export function normalizeCaster(c){const s=c.casterState;if(!s)return;if(s.mantleMajesty&&c.concentration!=='feature:mantleMajesty')delete s.mantleMajesty;if(c.conditions.some(k=>['incapacitated','unconscious','paralyzed','petrified','stunned'].includes(k))){for(const k of ['wildForm','starryForm','seaAura','duplicity','unbreakableMajesty'])delete s[k];}if(!c.items.some(i=>i.id===s.pactWeapon))delete s.pactWeapon;if(!c.items.some(i=>i.id===s.sacredWeapon))delete s.sacredWeapon;}
export function extraAc(c,m,shield){const a=[];if(sub(c,'dance')&&!shield)a.push({id:'dance',value:10+m.dex+m.cha,label:`Танец: 10 ${E.sign(m.dex)} Ловкость ${E.sign(m.cha)} Харизма`});if(sub(c,'draconic'))a.push({id:'draconic',value:10+m.dex+m.cha,label:`Драконья защита: 10 ${E.sign(m.dex)} Ловкость ${E.sign(m.cha)} Харизма`});if(c.casterState?.mageArmor)a.push({id:'mageArmor',value:13+m.dex,label:`Доспех мага: 13 ${E.sign(m.dex)} Ловкость`});return a;}
export const extraHp=c=>sub(c,'draconic')?l(c,'sorcerer'):0;
export const auraBonus=c=>l(c,'paladin')>=6&&!c.conditions.some(k=>['incapacitated','unconscious','paralyzed','petrified','stunned'].includes(k))?minimum(c,'cha'):0;
export const skillBonus=(c,k,p)=>{
 let n=l(c,'bard')>=2&&!MC.skillProficiencies(c).includes(k)?Math.floor(p/2):0;
 if(casting(c,'cleric').order==='thaumaturge'&&['arcana','religion'].includes(k))n+=minimum(c,'wis');
 if(casting(c,'druid').order==='magician'&&['arcana','nature'].includes(k))n+=minimum(c,'wis');return n;
};
export function extraResistances(c){const a=[],s=c.casterState||{},o=casting(c,'sorcerer');
 if(sub(c,'war')&&l(c,'cleric')>=17||sub(c,'stars')&&l(c,'druid')>=14&&s.starryForm)a.push('bludgeoning','piercing','slashing');
 if(sub(c,'ancients')&&l(c,'paladin')>=7&&auraBonus(c))a.push('necrotic','psychic','radiant');
 if(sub(c,'aberrant')&&l(c,'sorcerer')>=6||sub(c,'greatOldOne')&&l(c,'warlock')>=10)a.push('psychic');
 if(sub(c,'draconic')&&l(c,'sorcerer')>=6&&ELEMENT_NAMES[o.dragonType])a.push(o.dragonType);
 if(sub(c,'land')&&l(c,'druid')>=10)a.push({arid:'fire',polar:'cold',temperate:'lightning',tropical:'poison'}[casting(c,'druid').land]);
 if(sub(c,'sea')&&l(c,'druid')>=10&&s.seaAura)a.push('cold','lightning','thunder');
 if(sub(c,'fiend')&&l(c,'warlock')>=10&&s.fiendResistance)a.push(s.fiendResistance);
 if(sub(c,'celestial')&&l(c,'warlock')>=6)a.push('radiant');return a.filter(Boolean);
}
export function immuneCondition(c,k){return k==='frightened'&&l(c,'paladin')>=10&&auraBonus(c)||k==='charmed'&&(sub(c,'devotion')&&l(c,'paladin')>=7&&auraBonus(c)||sub(c,'archfey')&&l(c,'warlock')>=10)||k==='poisoned'&&sub(c,'land')&&l(c,'druid')>=10;}
export function extraMovement(c,speed){const s=c.casterState||{};return {swim:sub(c,'sea')&&l(c,'druid')>=6||hasInvocation(casting(c,'warlock'),'giftDepths')?speed:s.revelations?.includes('swim')?2*speed:0,fly:s.dragonWings?60:s.paladinCapstone&&sub(c,'vengeance')?60:s.seaAura&&l(c,'druid')>=10?speed:s.starryForm==='dragon'&&l(c,'druid')>=10?20:s.revelations?.includes('fly')?speed:0};}
export function spellStats(c,cls,id){const lesson=casting(c,'warlock').lessonMagic,lessonSpell=id&&MC.invocationFeats(c).includes('magicInitiate')&&[...(lesson?.cantrips||[]),lesson?.spell].includes(id);const a=lessonSpell?lesson.ability:CASTER_DEFINITIONS[cls]?.ability||(MC.isArcaneClass(c,cls)?'int':'wis'),innate=cls==='sorcerer'&&c.casterState?.innateSorcery;return {ability:a,dc:8+E.pb(c.level)+mod(c,a)+(innate?1:0),attack:E.pb(c.level)+mod(c,a)-2*c.exhaustion,advantage:!!innate};}
export function casterAttacks(c){return Math.max(l(c,'paladin')>=5?2:1,sub(c,'valor')&&l(c,'bard')>=6?2:1);}
export const pactAttacks=c=>hasInvocation(casting(c,'warlock'),'devouringBlade')?3:hasInvocation(casting(c,'warlock'),'thirstingBlade')?2:1;
export function weaponBonus(c,w){return {attack:c.casterState?.sacredWeapon&&c.casterState.sacredWeapon===w.id?minimum(c,'cha'):0,damage:MC.styles(c).includes('dueling')&&!w.unarmed&&!w.ranged&&!w.two&&!c.items.some(i=>i.type==='weapon'&&i.equipped&&i.id!==w.id)?2:0};}
export function damageRiders(c,w,v){let f='',s=state(c);s.turnUsed??={};if(l(c,'paladin')>=11&&(w.unarmed||!w.ranged))f+='+1d8';
 if(!v.offTurn&&!w.unarmed){for(const [cls,key,level] of [['cleric','blessedStrike',14],['druid','primalStrike',15]])if(l(c,cls)>=7&&casting(c,cls).boost==='weapon'&&!s.turnUsed[key]){f+=l(c,cls)>=level?'+2d8':'+1d8';s.turnUsed[key]=true;}}
 if(v.eldritchSmite){if(!hasInvocation(casting(c,'warlock'),'eldritchSmite')||s.pactWeapon!==w.id||s.turnUsed.eldritchSmite)throw Error('Мистическая кара требует оружие договора и доступное применение в этот ход');spendPact(c);s.turnUsed.eldritchSmite=true;f+=`+${MC.pactSlots(c).level+1}d8`;}
 if(v.lifedrinker){if(!hasInvocation(casting(c,'warlock'),'lifedrinker')||s.pactWeapon!==w.id||s.turnUsed.lifedrinker)throw Error('Пьющий жизни недоступен в этот ход');s.turnUsed.lifedrinker=true;f+='+1d6';}
 if(v.thrown&&w.thrown&&MC.styles(c).includes('thrownWeaponFighting'))f+='+2';return f;
}
export function spendSlot(c,circle){const n=E.num(circle,1,9,'Круг'),slots=MC.spellSlots(c);if((c.slotsUsed[n-1]||0)>=(slots[n-1]||0))throw Error('Нет доступной ячейки этого круга');c.slotsUsed[n-1]=(c.slotsUsed[n-1]||0)+1;return n;}
export function spendPact(c){const p=MC.pactSlots(c);if(!p.total||p.used>=p.total)throw Error('Ячейки договора исчерпаны');c.pactUsed=p.used+1;return p.level;}
const grantSlot=(c,n)=>{c.extraSlots??=[];c.extraSlots[n-1]=(c.extraSlots[n-1]||0)+1;};
export function freeCastOptions(c,cls,sp){const o=casting(c,cls),s=MC.subclassFor(c,cls),lv=l(c,cls),rows=[];const add=(key,condition)=>{if(condition)rows.push(['feature:'+key,CASTER_RESOURCE_NAMES[key]]);};
 if(cls==='bard'&&s==='glamour'&&lv>=6&&sp.id==='command'&&c.casterState?.mantleMajesty)rows.push(['mantleCommand','Ореол величия · без ячейки']);
 if(cls==='cleric'&&s==='war'&&lv>=6&&['shield-of-faith','spiritual-weapon'].includes(sp.id))rows.push(['warBlessing','Благословение бога войны · Проведение, без концентрации']);
 if(cls==='paladin'){add('freeDivineSmite',sp.id==='divine-smite'&&lv>=2);add('freeSteed',sp.id==='find-steed'&&lv>=5);}
 if(cls==='druid'){if(lv>=2&&sp.id==='find-familiar')rows.push(['wildCompanion','Дикий спутник · применение Дикого облика']);add('landSpell',s==='land'&&lv>=6&&sp.level>0&&(LAND_SPELLS[o.land]||[]).some(([n,id])=>n<=lv&&id===sp.id));add('starGuiding',s==='stars'&&sp.id==='guiding-bolt');}
 if(cls==='sorcerer'){add('freeDragon',s==='draconic'&&lv>=18&&sp.id==='summon-dragon');if(s==='aberrant'&&lv>=6&&sp.level>0&&(CASTER_SUBCLASS_SPELLS.aberrant||[]).some(([n,id])=>n<=lv&&id===sp.id))rows.push(['psionic','Псионика · '+sp.level+' очк.']);}
 if(cls==='warlock'){
  add('lessonMagic',MC.invocationFeats(c).includes('magicInitiate')&&o.lessonMagic?.spell===sp.id);add('contactPatron',lv>=9&&sp.id==='contact-other-plane');add('feyStep',s==='archfey'&&sp.id==='misty-step');
  if(o.arcanum?.[sp.level]===sp.id)rows.push(['arcanum:'+sp.level,'Арканум · без ячейки']);
  for(const token of o.invocations||[]){const key=invocationParts(token)[0],inv=INVOCATIONS[key];if(inv?.spell===sp.id)rows.push([inv.limited?'feature:'+key:'invocation:'+key,inv.name+' · без ячейки']);}
 }
 if(cls==='wizard'){
  if(o.masterySpells?.includes(sp.id))rows.push(['mastery','Мастерство · без ячейки']);
  if(o.signatureSpells?.includes(sp.id))rows.push(['feature:signature'+o.signatureSpells.indexOf(sp.id),'Фирменное · без ячейки']);
  add('phantasmalBeast',s==='illusionist'&&lv>=6&&sp.id==='summon-beast');add('phantasmalFey',s==='illusionist'&&lv>=6&&sp.id==='summon-fey');
  if(s==='diviner'&&state(c).thirdEye==='invisible'&&sp.id==='see-invisibility')rows.push(['thirdEye','Третий глаз · без ячейки']);
 }
 return rows;
}
export function payCasting(c,v,sp,cls){const method=v.method||(v.ritual?'ritual':v.free?'legacy:'+v.free:'slot:'+v.level),s=state(c);let circle=sp.level,spent=false;
 if(s.wildForm&&l(c,'druid')<18&&!(cls==='druid'&&sub(c,'moon')&&alwaysSpells(c,'druid').includes(sp.id)))throw Error('В этом зверином облике заклинание недоступно');
 if(s.wildForm&&l(c,'druid')>=18&&(sp.costlyMaterial||sp.materialConsumed||sp.costGold))throw Error('В облике нельзя сотворять это заклинание с дорогим или расходуемым компонентом');
 if(method==='ritual'){if(!sp.ritual)throw Error('Это не ритуал');}
 else if(method.startsWith('legacy:')){const key=method.slice(7),match={summonFey:'summon-fey',mistyStep:'misty-step',telekinesis:'telekinesis'};if(match[key]!==sp.id)throw Error('Нет бесплатного применения');E.spend(c,key);}
 else if(!sp.level){circle=0;}
 else if(method==='pact'){circle=MC.pactSlots(c).level;if(circle<sp.level)throw Error('Круг договора слишком низкий');spendPact(c);spent=true;}
 else if(method.startsWith('slot:')){circle=E.num(method.slice(5),sp.level,9,'Круг');spendSlot(c,circle);spent=true;}
 else{
  if(!freeCastOptions(c,cls,sp).some(([key])=>key===method))throw Error('Этот способ сотворения недоступен');
  if(method.startsWith('feature:'))spendCount(c,method.slice(8));
  if(method.startsWith('arcanum:'))spendCount(c,'arcanum'+sp.level);
  if(method==='warBlessing'){spendCount(c,'clericChannel');v.noConcentration=true;}
  if(method==='wildCompanion')spendCount(c,'wildShape');
  if(method==='psionic')spendCount(c,'sorceryPoints',sp.level);
  if(method==='invocation:oneShadows'&&!v.dimLight)throw Error('Один среди теней требует тусклый свет или тьму');
 }
 const mm=unique(v.metamagic||[],'Метамагию');if(mm.length){const known=casting(c,'sorcerer').metamagic||[];if(mm.some(k=>!known.includes(k)))throw Error('Эта Метамагия не изучена');const normal=mm.filter(k=>!METAMAGIC[k].stack);if(normal.length>(l(c,'sorcerer')>=7&&s.innateSorcery?2:1))throw Error('Слишком много вариантов Метамагии');if(mm.includes('quickened')&&(sp.castingTime!=='Действие'||!v.quickenedLegal))throw Error('Ускоренное: требуется заклинание-действие и соблюдение ограничения 1+ в этот ход');let cost=mm.reduce((n,k)=>n+METAMAGIC[k].cost,0);if(v.apotheosis){if(l(c,'sorcerer')!==20||!s.innateSorcery||s.turnUsed?.apotheosis)throw Error('Бесплатная Метамагия недоступна');cost-=Math.max(...mm.map(k=>METAMAGIC[k].cost));s.turnUsed??={};s.turnUsed.apotheosis=true;}if(cost)spendCount(c,'sorceryPoints',cost);s.extendedConcentration=mm.includes('extended')&&sp.concentration?sp.id:'';}
 if(sp.concentration&&!v.noConcentration)c.concentration=sp.id;
 if(v.noConcentration&&method!=='warBlessing'&&!((sub(c,'draconic')&&l(c,'sorcerer')>=18&&sp.id==='summon-dragon')||(sub(c,'greatOldOne')&&l(c,'warlock')>=14&&sp.id==='summon-aberration')||(sub(c,'feyWanderer')&&l(c,'ranger')>=11&&sp.id==='summon-fey')))throw Error('Для этого заклинания нельзя убрать концентрацию');
 if(method==='invocation:armorShadows'){if(c.items.some(i=>i.equipped&&i.type==='armor'))throw Error('Доспех мага требует отсутствие доспеха');s.mageArmor=true;}
 if(method==='invocation:fiendishVigor')temp(c,12);
 if(spent&&sub(c,'abjurer')&&sp.school==='Ограждение'){const max=wardMax(c);if(!s.wardCreated){s.wardCreated=true;s.wardHp=max;}else s.wardHp=Math.min(max,(s.wardHp||0)+2*circle);}
 if(spent&&cls==='wizard'&&sub(c,'diviner')&&l(c,'wizard')>=6&&sp.school==='Прорицание'&&sp.level>=2)s.divinationRecovery=Math.min(5,circle-1);
 if(spent&&cls==='sorcerer'&&sub(c,'wildMagic')&&(c.used.tidesChaos||0)){c.used.tidesChaos=0;s.pendingSurge=true;}
 if(spent)s.prepBudget={...(s.prepBudget||{}),[cls]:false};if(cls==='wizard')s.cantripSwap=false;s.lastCast={id:sp.id,classId:cls,circle,spent};return {circle,method,spent};
}
export const wardMax=c=>Math.max(0,2*l(c,'wizard')+mod(c,'int'));
export function absorbWard(c,taken){const s=c.casterState;if(!s?.wardCreated)return {taken,ward:0};const ward=Math.min(taken,s.wardHp||0);s.wardHp-=ward;return {taken:taken-ward,ward};}
export function resetCasterTurn(c){if(!c.casterState)return;c.casterState.turnUsed={};delete c.casterState.moonAdvantage;if(c.casterState.paladinCapstone&&sub(c,'ancients')&&c.hp>0)E.heal(c,10);}
export function restCaster(c,type,rng=E.die){const s=state(c);resetCasterTurn(c);delete s.wildForm;delete s.starryForm;delete s.seaAura;delete s.innateSorcery;delete s.thirdEye;
 c.pactUsed=0;
 if(type==='short'){
  for(const key of ['clericChannel','paladinChannel','wildShape'])if(casterResources(c)[key])c.used[key]=Math.max(0,(c.used[key]||0)-1);
  const reset=['unbreakableMajesty','warPriest','clairvoyantCombatant','illusorySelf','thirdEye','signature0','signature1'];if(l(c,'bard')>=5)reset.push('bardicInspiration');if(l(c,'cleric')>=6&&sub(c,'light'))reset.push('wardingFlare');for(const key of reset)c.used[key]=0;
  s.shortRestReady=true;s.memorizeBudget=l(c,'wizard')>=5?1:0;
 }else{
  c.extraSlots=[];s.shortRestReady=false;s.memorizeBudget=0;s.prepBudget={cleric:true,druid:true,wizard:true,paladin:1};s.cantripSwap=true;s.masterySwap=true;s.landSwap=true;s.tomeSwap=true;s.beastSwap=true;s.fiendSwap=true;s.wardHp=0;s.wardCreated=false;s.overchannel=0;s.wildSlotUsed=false;s.archdruidUsed=false;s.wardRegain=false;s.pendingSurge=false;s.bastion=0;
  for(const key of ['mageArmor','dragonWings','revelations','paladinCapstone','tranceOrder','sacredWeapon','duplicity','mantleMajesty','unbreakableMajesty'])delete s[key];
  if(sub(c,'diviner'))s.portents=Array.from({length:l(c,'wizard')>=14?3:2},()=>rng(20));
  if(sub(c,'stars')&&l(c,'druid')>=6)s.omen=rng(2)===2?'weal':'woe';
  if(s.interventionRests>0){s.interventionRests--;if(s.interventionRests)c.used.divineIntervention=1;}
 }
 if(sub(c,'celestial')&&l(c,'warlock')>=10)temp(c,l(c,'warlock')+mod(c,'cha'));
 s.fiendSwap=true;s.tomeSwap=true;
}
export function prepareCaster(c,v){const cls=v.classId,o=casting(c,cls),sp=SPELL_BY_ID[v.id],list=MC.classValue(c,cls,'spells')||[];
 if(!isCaster(cls)||!l(c,cls)||prepMode(cls)==='level')return null;
 if(!sp||!sp.level||sp.level>maxCircle(c,cls)||!spellEligible(c,cls,sp)||alwaysSpells(c,cls).includes(sp.id)||cls==='wizard'&&!o.book?.includes(sp.id))throw Error('Заклинание недоступно для подготовки этим классом');
 let result=[...list],s=state(c);s.prepBudget??={cleric:true,druid:true,wizard:true,paladin:1};
 if(list.includes(sp.id)){
  if(['cleric','druid'].includes(cls)&&s.prepBudget[cls]===false)throw Error('Подготовка меняется после долгого отдыха');
  if(cls==='paladin'){const budget=MC.classValue(c,cls,'swapBudget')??1;if(budget<1)throw Error('После долгого отдыха можно заменить одно заклинание');MC.setClassValue(c,cls,'swapBudget',budget-1);}
  if(cls==='wizard'&&s.prepBudget.wizard===false){if(!(s.memorizeBudget>0))throw Error('Подготовка меняется после отдыха');s.memorizeBudget--;}
  result=result.filter(k=>k!==sp.id);
 }else{if(list.length>=MC.classPrepared(c,cls))throw Error('Лимит подготовки: сначала освободи место');result.push(sp.id);}
 MC.setClassValue(c,cls,'spells',result);return out('Подготовка заклинаний обновлена');
}

export function applyCaster(c,kind,v,rng){if(!kind.startsWith('caster'))return null;const s=state(c),d=E.derive(c),r=casterResources(c);
 if(kind==='casterEnd'){const allowed=['innateSorcery','mageArmor','starryForm','seaAura','wildForm','dragonWings','revelations','tranceOrder','paladinCapstone','sacredWeapon','duplicity','mantleMajesty','unbreakableMajesty','pactWeapon','vowTarget'];if(!allowed.includes(v.key))throw Error('Неизвестный эффект');delete s[v.key];return out('Эффект окончен');}
 if(kind==='casterPrepare')return prepareCaster(c,v);
 if(kind==='casterCantripSwap'){
  const cls='wizard',known=MC.classValue(c,cls,'cantrips')||[],sp=SPELL_BY_ID[v.id];
  if(v.classId!==cls||!l(c,cls)||!s.cantripSwap)throw Error('Волшебник может заменить один заговор после долгого отдыха, до сотворения заклинаний');
  if(!known.includes(v.replace)||!sp||sp.level!==0||!sp.lists.includes(cls)||known.includes(sp.id)||alwaysSpells(c,cls).includes(sp.id))throw Error('Выбери известный заговор волшебника и другой заговор из его списка');
  MC.setClassValue(c,cls,'cantrips',known.map(id=>id===v.replace?sp.id:id));s.cantripSwap=false;return out('Заговор волшебника заменён');
 }
 if(kind==='casterPortent'){
  if(!sub(c,'diviner')||!Array.isArray(s.portents))throw Error('Знамения появятся после долгого отдыха');const i=E.num(v.index,0,s.portents.length-1);if(s.portents[i]===null||s.turnUsed?.portent)throw Error('Это Знамение уже потрачено или Знамение применялось в этот ход');const n=s.portents[i];s.portents[i]=null;s.turnUsed??={};s.turnUsed.portent=true;return out('Знамение: замени к20 до броска, модификатор добавляется отдельно',{total:n});
 }
 if(kind==='casterRecover'){
  const key=v.key;if(!['arcaneRecovery','naturalRecovery','sorcerousRestoration'].includes(key)||!r[key]||!s.shortRestReady)throw Error('Восстановление доступно после короткого отдыха');
  if(key==='sorcerousRestoration'){spendCount(c,key);const n=Math.min(c.used.sorceryPoints||0,Math.floor(l(c,'sorcerer')/2));if(!n)throw Error('Нет потраченных очков');c.used.sorceryPoints-=n;return out('Восстановлено очков: '+n);}
  const levels=(v.levels||[]).map(n=>E.num(n,1,5,'Круг')),sum=levels.reduce((a,b)=>a+b,0),max=Math.ceil(l(c,key==='arcaneRecovery'?'wizard':'druid')/2);if(!levels.length||sum>max)throw Error('Сумма кругов не должна превышать '+max);
  const used=[...c.slotsUsed];for(const n of levels){if(!(used[n-1]>0))throw Error('Эта ячейка не потрачена');used[n-1]--;}
  spendCount(c,key);c.slotsUsed=used;return out('Ячейки восстановлены · сумма кругов '+sum);
 }
 if(kind==='casterConvert'){
  requireAct(c);if(v.type==='slotToPoints'){if(!r.sorceryPoints)throw Error('Источник магии ещё недоступен');const n=v.slot==='pact'?spendPact(c):spendSlot(c,v.slot);if(!(c.used.sorceryPoints>0))throw Error('Очки уже полны');c.used.sorceryPoints=Math.max(0,c.used.sorceryPoints-n);return out('Ячейка преобразована в очки чародейства');}
  if(v.type==='pointsToSlot'){const n=E.num(v.level,1,5);if(l(c,'sorcerer')<SLOT_MIN_LEVEL[n])throw Error('Этот круг нельзя создать на текущем уровне чародея');spendCount(c,'sorceryPoints',SLOT_COST[n]);grantSlot(c,n);return out('Создана ячейка '+n+' круга до долгого отдыха');}
  if(v.type==='inspiration'){if(l(c,'bard')<5||!(c.used.bardicInspiration>0))throw Error('Восстановление вдохновения недоступно');v.slot==='pact'?spendPact(c):spendSlot(c,v.slot);c.used.bardicInspiration--;return out('Восстановлено одно вдохновение');}
  if(v.type==='wildShape'){if(l(c,'druid')<5||(c.used.wildShape||0)<r.wildShape||s.turnUsed?.wildResurgence)throw Error('Нужен пустой запас Дикого облика и свободное применение в этот ход');v.slot==='pact'?spendPact(c):spendSlot(c,v.slot);c.used.wildShape--;s.turnUsed??={};s.turnUsed.wildResurgence=true;return out('Восстановлен один Дикий облик');}
  if(v.type==='wildSlot'){if(l(c,'druid')<5||s.wildSlotUsed)throw Error('Обмен доступен раз за долгий отдых с 5-го уровня');spendCount(c,'wildShape');s.wildSlotUsed=true;grantSlot(c,1);return out('Создана ячейка 1-го круга');}
  if(v.type==='archdruid'){if(l(c,'druid')!==20||s.archdruidUsed)throw Error('Архидруид: раз за долгий отдых');const n=spendCount(c,'wildShape',v.count);grantSlot(c,2*n);s.archdruidUsed=true;return out('Создана ячейка '+2*n+' круга');}
  throw Error('Неизвестный обмен ресурсов');
 }
 if(kind==='casterInnate'){requireAct(c);if((c.used.innateSorcery||0)>=2){if(l(c,'sorcerer')<7)throw Error('Применения исчерпаны');spendCount(c,'sorceryPoints',2);}else spendCount(c,'innateSorcery');s.innateSorcery=true;return out('Врождённое чародейство · 1 минута; СЛ и преимущество атак обновлены');}
 if(kind==='casterCunning'){requireAct(c);spendCount(c,'magicalCunning');const p=MC.pactSlots(c),n=Math.min(p.used,l(c,'warlock')>=20?p.total:Math.ceil(p.total/2));if(!n)throw Error('Ячейки договора уже полны');c.pactUsed-=n;if(sub(c,'celestial')&&l(c,'warlock')>=10)temp(c,l(c,'warlock')+mod(c,'cha'));return out('Ритуал на минуту: восстановлено ячеек договора '+n);}
 if(kind==='casterInitiative'){requireAct(c);if(l(c,'bard')>=18)c.used.bardicInspiration=Math.min(c.used.bardicInspiration||0,Math.max(0,r.bardicInspiration-2));if(l(c,'druid')===20&&(c.used.wildShape||0)>=r.wildShape)c.used.wildShape=r.wildShape-1;return out('Восстановление ресурсов при инициативе применено');}
 if(kind==='casterLayHands'){requireAct(c);const conditions=unique(v.conditions||[],'снимаемые состояния'),allowed=['poisoned',...(l(c,'paladin')>=14?['blinded','deafened','charmed','frightened','paralyzed','stunned']:[])];if(conditions.some(k=>!allowed.includes(k)))throw Error('Это состояние нельзя снять Возложением рук');const amount=E.num(v.amount||0,0,r.layHands||0,'Лечение'),cost=amount+5*conditions.length;spendCount(c,'layHands',cost);let gained=amount;if(v.self){gained=E.heal(c,amount);c.conditions=c.conditions.filter(k=>!conditions.includes(k));}return out(`Возложение рук: ${gained} ХП${conditions.length?' · снято состояний '+conditions.length:''}${v.self?'':' · внеси в лист цели'}`);}
 if(kind==='casterChannel'){requireAct(c);const cls=v.classId,key=cls==='cleric'?'clericChannel':cls==='paladin'?'paladinChannel':'';if(!key)throw Error('Выбери класс Проведения');const options=channelOptions(c,cls);if(!options.some(x=>x[0]===v.effect))throw Error('Этот эффект Проведения недоступен');spendCount(c,key);let result=null,message=options.find(x=>x[0]===v.effect)[1];
  if(v.effect==='divineSpark')result=E.dice(`${l(c,'cleric')>=18?4:l(c,'cleric')>=13?3:l(c,'cleric')>=7?2:1}d8${E.sign(mod(c,'wis'))}`,false,rng);
  if(v.effect==='turnUndead'&&l(c,'cleric')>=5)result=E.dice(`${minimum(c,'wis')}d8`,false,rng);
  if(v.effect==='preserveLife'){result={total:5*l(c,'cleric')};message+=' · распределить между окровавленными целями, не выше половины максимума';}
  if(v.effect==='radianceDawn')result=E.dice(`2d10+${l(c,'cleric')}`,false,rng);
  if(v.effect==='guidedStrike')result={total:10};
  if(v.effect==='duplicity')s.duplicity=true;
  if(v.effect==='sacredWeapon'){const w=c.items.find(i=>i.id===v.weaponId&&i.type==='weapon'&&!i.ranged&&i.equipped);if(!w)throw Error('Выбери экипированное рукопашное оружие');s.sacredWeapon=w.id;}
  if(v.effect==='vowEnmity'){if(!E.text(v.target,80))throw Error('Укажи цель Обета');s.vowTarget=E.text(v.target,80);}
  if(v.effect==='inspiringSmite')result=E.dice(`2d8+${l(c,'paladin')}`,false,rng);
  return out(message+' · цели и длительность по описанию умения',result);
 }
 if(kind==='casterUse'){if(!['undyingSentinel','searingVengeance'].includes(v.key))requireAct(c);const key=v.key;if(!r[key])throw Error('Способность недоступна');if(['layHands','wildShape','sorceryPoints','clericChannel','paladinChannel','innateSorcery','arcaneRecovery','naturalRecovery','sorcerousRestoration','magicalCunning','divineIntervention'].includes(key))throw Error('Используй отдельное меню способности');
  if(['freeDivineSmite','freeSteed','freeDragon','starGuiding','landSpell','feyStep','contactPatron','giftDepths','signature0','signature1','arcanum6','arcanum7','arcanum8','arcanum9','phantasmalBeast','phantasmalFey'].includes(key))throw Error('Сотвори заклинание через книгу, выбрав бесплатное применение');
  let result=null,message=CASTER_RESOURCE_NAMES[key];
  if(key==='healingLight'){const n=E.num(v.count,1,minimum(c,'cha'),'Кости');spendCount(c,key,n);result=E.dice(`${n}d6`,false,rng);if(v.self)result.gained=E.heal(c,result.total);}
  else {if((c.used[key]||0)>=r[key]&&v.refill){const cost=refillCost(c,key);if(!cost)throw Error('Восстановление недоступно');if(cost.pool)spendCount(c,cost.pool,cost.n);else if(cost.pact)spendPact(c);else{const n=Number(v.slot);if(n<cost.slot)throw Error('Нужна ячейка не ниже '+cost.slot+' круга');spendSlot(c,n);}c.used[key]--;}spendCount(c,key);if(key==='bardicInspiration')message+=` · передай союзнику к${bardicDie(l(c,'bard'))} на час`;if(key==='darkLuck')result=E.dice('1d10',false,rng);if(key==='cosmicOmen'){result=E.dice('1d6',false,rng);message+=(s.omen==='weal'?' · прибавить':' · вычесть');}if(key==='wardingFlare'&&l(c,'cleric')>=6){result=E.dice('2d6'+E.sign(mod(c,'wis')),false,rng);message+=' · временные ХП цели атаки';}if(key==='warpingImplosion')result=E.dice('3d10',false,rng);if(key==='hurlHell')result=E.dice('8d10',false,rng);}
  if(['dragonWings','tranceOrder','paladinCapstone','unbreakableMajesty'].includes(key))s[key]=true;
  if(key==='moonlightStep')s.moonAdvantage=true;
  if(key==='mantleMajesty'){s.mantleMajesty=true;c.concentration='feature:mantleMajesty';}
  if(key==='thirdEye'){if(!['darkvision','languages','invisible'].includes(v.value))throw Error('Выбери чувство Третьего глаза');s.thirdEye=v.value;}
  if(key==='undyingSentinel'){if(c.hp!==0||c.deaths.failure>=3)throw Error('Применяй при падении до 0 без мгновенной смерти');E.heal(c,3*l(c,'paladin'));}
  if(key==='searingVengeance'){if(c.hp!==0||c.deaths.failure>=3)throw Error('Применяй перед спасброском смерти');E.heal(c,Math.floor(d.maxHp/2));c.conditions=c.conditions.filter(k=>k!=='prone');result=E.dice('2d8'+E.sign(mod(c,'cha')),false,rng);}
  return out(message,result);
 }
 if(kind==='casterBardRoll'){requireAct(c);const type=v.type,lv=l(c,'bard');if(type==='cuttingWords'&&!sub(c,'lore')||type==='peerlessSkill'&&(!sub(c,'lore')||lv<14)||type==='mantleInspiration'&&!sub(c,'glamour')||type==='tandemFootwork'&&(!sub(c,'dance')||lv<6)||!['cuttingWords','peerlessSkill','mantleInspiration','tandemFootwork'].includes(type))throw Error('Эта способность недоступна');if(type==='peerlessSkill'&&!v.success)throw Error('При провале Непревзойдённый навык не тратит вдохновение: сначала проверь пробный бросок');spendCount(c,'bardicInspiration');const result=type==='peerlessSkill'?{total:E.num(v.rolled,1,bardicDie(lv),'Бросок вдохновения')}:E.dice('1d'+bardicDie(lv),false,rng);if(type==='mantleInspiration')result.total*=2;return out({cuttingWords:'Вычти из броска цели',peerlessSkill:'Добавь к своему результату',mantleInspiration:'Временные ХП каждому выбранному союзнику',tandemFootwork:'Бонус инициативы тебе и союзникам'}[type],result);}
 if(kind==='casterPactWeapon'){requireAct(c);if(!hasInvocation(casting(c,'warlock'),'pactBlade'))throw Error('Договор клинка не изучен');let w=c.items.find(i=>i.id===v.weaponId);if(v.summon){const template=IT[v.summon];if(template?.type!=='weapon'||template.ranged)throw Error('Призвать можно простое или воинское рукопашное оружие');c.items=c.items.filter(i=>!i.pactSummoned);w=E.newItem(v.summon);w.pactSummoned=true;c.items.push(w);}if(!w||w.type!=='weapon'||w.ranged&&!w.bonus)throw Error('Нужно рукопашное или магическое оружие');s.pactWeapon=w.id;return out('Оружие договора связано · экипируй его в инвентаре');}
 if(kind==='casterWard'){requireAct(c);if(!sub(c,'abjurer')||!s.wardCreated)throw Error('Сначала создай щит заклинанием Ограждения с ячейкой');if(v.mode==='restore'){const n=v.slot==='pact'?spendPact(c):spendSlot(c,v.slot);s.wardHp=Math.min(wardMax(c),(s.wardHp||0)+2*n);return out('Щит восстановлен: '+s.wardHp+'/'+wardMax(c));}if(v.mode==='project'&&l(c,'wizard')>=6){const n=E.num(v.amount,0,10000),absorbed=Math.min(n,s.wardHp||0);s.wardHp-=absorbed;return out('Щит поглотил '+absorbed+' · цель получает остаток '+(n-absorbed));}throw Error('Неизвестное действие щита');}
 if(kind==='casterDivinationRecover'){const n=E.num(v.level,1,s.divinationRecovery||0);if(!(c.slotsUsed[n-1]>0))throw Error('Ячейка не потрачена');c.slotsUsed[n-1]--;delete s.divinationRecovery;return out('Эксперт прорицания: восстановлена ячейка '+n);}
 if(kind==='casterBookCopy'){requireAct(c);if(!l(c,'wizard'))throw Error('Нет книги волшебника');const sp=SPELL_BY_ID[v.id],o=casting(c,'wizard');if(!sp||!sp.level||sp.level>maxCircle(c,'wizard')||!sp.lists.includes('wizard')||o.book?.includes(sp.id))throw Error('Это заклинание нельзя добавить в книгу');if(!v.sourceFound)throw Error('Подтверди, что письменный источник найден в игре');const cost=50*sp.level;if(c.coins<cost)throw Error('Переписывание требует '+cost+' зм');c.coins-=cost;MC.setClassValue(c,'wizard','casting',{...o,book:[...(o.book||[]),sp.id]});return out('Заклинание добавлено в книгу · '+(2*sp.level)+' ч, '+cost+' зм');}
 if(kind==='casterLand'){if(!sub(c,'land')||!s.landSwap||!LAND_NAMES[v.land])throw Error('Местность выбирается после долгого отдыха');MC.setClassValue(c,'druid','casting',{...casting(c,'druid'),land:v.land});s.landSwap=false;const always=alwaysSpells(c,'druid');MC.setClassValue(c,'druid','spells',(MC.classValue(c,'druid','spells')||[]).filter(k=>!always.includes(k)));return out('Местность изменена; при совпадении заклинаний освобождены места подготовки');}
 if(kind==='casterFiendResistance'){if(!sub(c,'fiend')||l(c,'warlock')<10||!s.fiendSwap||!['acid','cold','fire','lightning','poison','necrotic','psychic','radiant','thunder','bludgeoning','piercing','slashing'].includes(v.value))throw Error('Сопротивление выбирается после отдыха; силовой урон исключён');s.fiendResistance=v.value;s.fiendSwap=false;return out('Сопротивление обновлено');}
 if(kind==='casterStarry'){requireAct(c);if(!sub(c,'stars')||!['archer','chalice','dragon'].includes(v.form))throw Error('Выбери созвездие');if(v.change){if(!s.starryForm||l(c,'druid')<10||s.turnUsed?.constellation)throw Error('Смена созвездия доступна в начале хода с 10-го уровня');s.turnUsed??={};s.turnUsed.constellation=true;}else spendCount(c,'wildShape');s.starryForm=v.form;return out('Звёздный облик · 10 минут');}
 if(kind==='casterStarryRoll'){requireAct(c);if(!s.starryForm||!['archer','chalice'].includes(s.starryForm))throw Error('Нужно созвездие Лучника или Чаши');const result=E.dice(`${l(c,'druid')>=10?2:1}d8${E.sign(mod(c,'wis'))}`,false,rng);return out(s.starryForm==='archer'?'Урон световой стрелы после попадания':'Лечение Чаши после заклинания с ячейкой',result);}
 if(kind==='casterSea'){requireAct(c);if(!sub(c,'sea'))throw Error('Нужен Круг моря');if(!s.seaAura||v.start){spendCount(c,'wildShape');s.seaAura=true;}return out('Гнев морей: Телосложение отменяет урон и толчок',E.dice(`${minimum(c,'wis')}d6`,false,rng));}
 if(kind==='casterLandAid'){requireAct(c);if(!sub(c,'land'))throw Error('Нужен Круг земли');spendCount(c,'wildShape');return out('Помощь земли: урон целям (Телосложение — половина) и отдельное лечение одной цели',E.dice(`${l(c,'druid')>=14?4:l(c,'druid')>=10?3:2}d6`,false,rng));}
 if(kind==='casterConcentration'){if(!c.concentration)throw Error('Нет концентрации');const dc=E.num(v.dc,1,30,'СЛ'),adv=MC.allFeats(c).includes('warCaster')||hasInvocation(casting(c,'warlock'),'eldritchMind')||s.extendedConcentration===c.concentration;const result=E.d20(d.saves.con,adv?'advantage':'normal',s.starryForm==='dragon'?10:0,rng);result.dc=dc;result.success=result.total>=dc;if(!result.success)c.concentration='';return out(result.success?'Концентрация сохранена':'Концентрация потеряна',result);}
 if(kind==='casterFeature'){requireAct(c);let result=null;
  if(v.feature==='bendLuck'){if(!sub(c,'wildMagic')||l(c,'sorcerer')<6)throw Error('Умение недоступно');spendCount(c,'sorceryPoints',1);result=E.dice('1d4',false,rng);return out('Подчинение удачи: прибавь или вычти из броска другого существа',result);}
  if(v.feature==='bastion'){if(!sub(c,'clockwork')||l(c,'sorcerer')<6)throw Error('Умение недоступно');const n=E.num(v.count,1,5);spendCount(c,'sorceryPoints',n);if(v.self)s.bastion=n;return out('Бастион закона: '+n+'к8 до долгого отдыха · при уроне потрать любое количество костей');}
  if(v.feature==='bastionReduce'){const n=E.num(v.count,1,s.bastion||0);s.bastion-=n;return out('Снизь полученный урон до внесения в лист',E.dice(n+'d8',false,rng));}
  if(v.feature==='revelations'){if(!sub(c,'aberrant')||l(c,'sorcerer')<14)throw Error('Умение недоступно');const forms=unique(v.forms||[],'преобразования');if(!forms.length||forms.some(k=>!['swim','fly','see','slip'].includes(k)))throw Error('Выбери преобразования');spendCount(c,'sorceryPoints',forms.length);s.revelations=forms;return out('Откровение во плоти · 10 минут; скорость обновлена');}
  if(v.feature==='wildSurge'){if(!sub(c,'wildMagic'))throw Error('Нужен подкласс Дикая магия');const chance=s.pendingSurge||v.force?20:rng(20);if(v.force){spendCount(c,'tamedSurge');const choice=E.num(v.effect,1,96,'Эффект вне последней строки');s.pendingSurge=false;return out('Укрощённый всплеск: выбран эффект '+choice+' из таблицы PHB 2024',{total:choice});}s.pendingSurge=false;result={total:chance,rolls:[chance]};if(chance===20){result.table=rng(100);if(l(c,'sorcerer')>=14&&!v.force)result.alternative=rng(100);}return out(chance===20?'Всплеск: найди эффект '+result.table+(result.alternative?' или '+result.alternative+' на выбор':'')+' в таблице PHB 2024':'Всплеск не произошёл',result);}
  throw Error('Неизвестное умение');
 }
 if(kind==='casterIntervention'){requireAct(c);if(!r.divineIntervention)throw Error('Вмешательство ещё недоступно');let sp=SPELL_BY_ID[v.id];if(v.wish){if(l(c,'cleric')!==20)throw Error('Желание доступно с 20-го уровня жреца');sp=SPELL_BY_ID.wish;s.interventionRests=rng(4)+rng(4);}else if(!sp||!sp.lists.includes('cleric')||!sp.level||sp.level>5||sp.castingTime.includes('Реакция'))throw Error('Выбери заклинание жреца 1–5 круга без Реакции');spendCount(c,'divineIntervention');if(sp.concentration)c.concentration=sp.id;return out('Божественное вмешательство: '+sp.name+(v.wish?' · восстановление через '+s.interventionRests+' долгих отдыхов':' · без ячейки и материальных компонентов'));}
 if(kind==='casterLateMetamagic'){requireAct(c);if(!['empowered','seeking'].includes(v.type)||!casting(c,'sorcerer').metamagic?.includes(v.type))throw Error('Эта Метамагия не изучена');spendCount(c,'sorceryPoints');return out(METAMAGIC[v.type].text);}
 if(kind==='casterTome'){requireAct(c);const o=casting(c,'warlock');if(!hasInvocation(o,'pactTome')||!s.tomeSwap)throw Error('Книга теней призывается после отдыха');const a=unique(v.cantrips||[],'заговоры'),b=unique(v.rituals||[],'ритуалы'),known=[...(MC.classValue(c,'warlock','cantrips')||[]),...(MC.classValue(c,'warlock','spells')||[])];if(a.length!==3||b.length!==2||a.some(k=>SPELL_BY_ID[k]?.level!==0||known.includes(k))||b.some(k=>SPELL_BY_ID[k]?.level!==1||!SPELL_BY_ID[k].ritual||known.includes(k)))throw Error('Нужны три новых заговора и два новых ритуала 1-го круга');MC.setClassValue(c,'warlock','casting',{...o,tomeCantrips:a,tomeRituals:b});s.tomeSwap=false;return out('Книга теней призвана');}
 if(kind==='casterMastery'){const o=casting(c,'wizard'),ids=unique(v.spells||[],'Мастерство');if(l(c,'wizard')<18||!s.masterySwap||ids.length!==2||![1,2].every(n=>ids.some(k=>SPELL_BY_ID[k]?.level===n))||ids.some(k=>!o.book?.includes(k)||!SPELL_BY_ID[k].castingTime.startsWith('Действие')))throw Error('После долгого отдыха: по одному заклинанию 1-го и 2-го круга из книги со временем Действие');const changed=(o.masterySpells||[]).filter(k=>!ids.includes(k));if(changed.length>1)throw Error('Можно заменить только одно заклинание Мастерства');MC.setClassValue(c,'wizard','casting',{...o,masterySpells:ids});s.masterySwap=false;return out('Мастерство обновлено');}
 if(kind==='casterLearnBeast'){requireAct(c);const limits=wildLimits(c),o=casting(c,'druid'),forms=[...(o.beasts||[])];if(l(c,'druid')<2||!v.confirmed||!E.text(v.name,60)||!/^https:\/\//.test(v.source||''))throw Error('Нужен подтверждённый блок зверя 2024 и ссылка');const cr=Number(v.cr);if(![0,.125,.25,.5,1,2,3,4,5,6].includes(cr)||cr>limits.cr)throw Error('Опасность превышает лимит класса');const f={name:E.text(v.name,60),cr,str:E.num(v.beast_str,1,30),dex:E.num(v.beast_dex,1,30),con:E.num(v.beast_con,1,30),ac:E.num(v.ac,1,30),speed:E.num(v.speed,0,200),fly:E.num(v.fly||0,0,limits.fly?200:0),swim:E.num(v.swim||0,0,200),attack:E.num(v.attack,-5,30),damage:E.text(v.damage,40),proficiencies:{},notes:E.text(v.notes,1500),source:E.text(v.source,500)};for(let i=0;i<6;i++){const key=v['prof'+i];if(key){if(!SK[key]&&!['str','dex','con','int','wis','cha'].some(k=>key==='save:'+k)||Object.hasOwn(f.proficiencies,key))throw Error('Проверь владения зверя');f.proficiencies[key]=E.num(v['profBonus'+i],-5,30);}}E.dice(f.damage,false,()=>1);if(v.replace==='new'){if(forms.length>=limits.known)throw Error('Лимит известных форм достигнут');forms.push(f);}else{if(!s.beastSwap)throw Error('Известную форму можно заменить после долгого отдыха');forms[E.num(v.replace,0,forms.length-1)]=f;s.beastSwap=false;}MC.setClassValue(c,'druid','casting',{...o,beasts:forms});return out('Форма зверя сохранена');}
 if(kind==='casterWildShape'){requireAct(c);const forms=casting(c,'druid').beasts||[],f=forms[E.num(v.index,0,forms.length-1)],limit=wildLimits(c);if(!f||f.cr>limit.cr||f.fly&&!limit.fly)throw Error('Форма недоступна на этом уровне');spendCount(c,'wildShape');s.wildForm=structuredClone(f);temp(c,l(c,'druid')*(sub(c,'moon')?3:1));return out('Дикий облик: '+f.name+' · до '+Math.floor(l(c,'druid')/2)+' ч; снаряжение слито с формой');}
 if(kind==='casterBeastAttack'||kind==='casterBeastDamage'){requireAct(c);const f=s.wildForm;if(!f)throw Error('Сначала прими Дикий облик');if(kind==='casterBeastAttack'){const result=E.d20(f.attack-2*c.exhaustion,s.moonAdvantage?'advantage':'normal',0,rng);delete s.moonAdvantage;return out('Атака зверя: '+f.name,result);}let formula=f.damage;if(sub(c,'moon')&&l(c,'druid')>=14&&!s.turnUsed?.moonHit){formula+='+2d10';s.turnUsed??={};s.turnUsed.moonHit=true;}return out('Урон зверя: '+f.name,E.dice(formula,!!v.critical,rng));}
 throw Error('Неизвестное классовое действие');
}
export function channelOptions(c,cls){if(cls==='cleric')return [['divineSpark','Божественная искра'],['turnUndead','Изгнание нежити'],...(sub(c,'life')?[['preserveLife','Сохранение жизни']]:[]),...(sub(c,'light')?[['radianceDawn','Сияние рассвета']]:[]),...(sub(c,'trickery')?[['duplicity','Двуличность']]:[]),...(sub(c,'war')?[['guidedStrike','Направленный удар']]:[])];if(cls==='paladin')return [['divineSense','Божественное чувство'],...(l(c,'paladin')>=9?[['abjureFoes','Отречение врагов']]:[]),...(sub(c,'devotion')?[['sacredWeapon','Священное оружие']]:[]),...(sub(c,'glory')?[['peerlessAthlete','Несравненный атлет'],['inspiringSmite','Воодушевляющий удар']]:[]),...(sub(c,'ancients')?[['naturesWrath','Гнев природы']]:[]),...(sub(c,'vengeance')?[['vowEnmity','Обет вражды']]:[])];return [];}

export function wildLimits(c){const level=l(c,'druid');return {known:level>=8?8:level>=4?6:4,cr:sub(c,'moon')?Math.floor(level/3):level>=8?1:level>=4?.5:.25,fly:level>=8};}
export function refillCost(c,key){const map={beguilingMagic:{pool:'bardicInspiration',n:1,label:'1 вдохновение'},mantleMajesty:{slot:3,label:'ячейка 3+'},paladinCapstone:{slot:5,label:'ячейка 5+'},moonlightStep:{slot:2,label:'ячейка 2+'},illusorySelf:{slot:2,label:'ячейка 2+'},dragonWings:{pool:'sorceryPoints',n:3,label:'3 очка чародейства'},warpingImplosion:{pool:'sorceryPoints',n:5,label:'5 очков чародейства'},tranceOrder:{pool:'sorceryPoints',n:5,label:'5 очков чародейства'},clockworkCavalcade:{pool:'sorceryPoints',n:7,label:'7 очков чародейства'},beguilingDefenses:{pact:true,label:'ячейка договора'},clairvoyantCombatant:{pact:true,label:'ячейка договора'},hurlHell:{pact:true,label:'ячейка договора'}};return casterResources(c)[key]?map[key]:undefined;}

export const danceActive=c=>sub(c,'dance')&&!c.items.some(i=>i.equipped&&['armor','shield'].includes(i.type));
