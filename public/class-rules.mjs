import * as MC from './multiclass.mjs';
import * as Caster from './caster-rules.mjs';
import * as Learning from './caster-learning.mjs';
import {CASTER_DEFINITIONS} from './caster-data.mjs';
import * as Monk from './monk-rules.mjs';
import {CL,IT,SK} from './data.mjs';
import {RULES} from './progression.mjs';
import {ARTISAN_TOOLS} from './origins.mjs';
import {SPELLS,SPELL_BY_ID} from './spells.mjs';
import {THIRD_SLOTS,THIRD_PREP,SUBCLASS_SPELLS,rageDamage,psiDie,superiorityDie,maneuverLimit,DAMAGE_TYPES} from './subclasses.mjs';
import * as E from './engine.mjs';

export const subclassId=(c,cls=c.class)=>MC.subclassFor(c,cls);
export const isSubclass=MC.hasSubclass;
export const subclassName=c=>MC.classIds(c).map(cls=>RULES.subclasses[subclassId(c,cls)]?.name).filter(Boolean).join(' · ')||'Подкласс на 3-м уровне класса';
export const isArcane=c=>MC.classIds(c).some(cls=>MC.isArcaneClass(c,cls));
const legacyAlwaysFor=(c,cls)=>(cls==='ranger'&&MC.classLevel(c,cls)?['hunters-mark']:[]).concat((SUBCLASS_SPELLS[subclassId(c,cls)]||[]).filter(([l])=>MC.classLevel(c,cls)>=l).map(([,id])=>id),cls==='monk'?(isSubclass(c,'shadow')?['minor-illusion']:isSubclass(c,'elements')?['elementalism']:[]):[]);
export const alwaysFor=(c,cls)=>[...new Set([...legacyAlwaysFor(c,cls),...Learning.alwaysSpells(c,cls)])];
export const alwaysPrepared=c=>[...new Set(MC.classIds(c).flatMap(cls=>alwaysFor(c,cls)))];
export const spellsFor=(c,cls)=>[...new Set([...(MC.classValue(c,cls,'spells')||[]),...(MC.classValue(c,cls,'cantrips')||[]),...alwaysFor(c,cls)])];
export const knownSpells=c=>[...new Set(MC.classIds(c).flatMap(cls=>spellsFor(c,cls)))];
export const spellList=(c,cls=MC.spellClasses(c)[0])=>Learning.isCaster(cls)?cls:cls==='ranger'?'ranger':MC.isArcaneClass(c,cls)?'wizard':'';
export const spellAbility=(c,cls=MC.spellClasses(c)[0])=>CASTER_DEFINITIONS[cls]?.ability||(MC.isArcaneClass(c,cls)?'int':'wis');
export const hasMagic=c=>MC.spellClasses(c).length>0||alwaysPrepared(c).length>0;
export const cantripsLimit=c=>Learning.isCaster(c.class)?Learning.cantripCount(c):MC.isArcaneClass(c,c.class)?(subclassId(c)==='arcaneTrickster'?3:2)+(MC.classLevel(c,c.class)>=10?1:0):0;
export const activeEffects=c=>c.effects||[];
export const effectFlag=(c,key)=>activeEffects(c).some(e=>e.effect?.[key]);
export const raging=c=>MC.classLevel(c,'barbarian')>0&&!!c.raging&&!c.items.some(i=>i.equipped&&i.type==='armor'&&i.category==='heavy')&&!c.conditions.some(x=>(MC.classLevel(c,'barbarian')>=15?['unconscious']:['unconscious','incapacitated','paralyzed','petrified','stunned']).includes(x));
export const effectiveStats=c=>{const form=c.casterState?.wildForm,stats=form?{...c.stats,str:form.str,dex:form.dex,con:form.con}:{...c.stats};stats.str=Math.max(stats.str,...activeEffects(c).map(e=>e.effect?.strength||0));return stats;};
export const untrainedShield=c=>!c.casterState?.wildForm&&c.items.some(i=>i.equipped&&i.type==='shield'&&!MC.armorTraining(c).includes('shield'));
export const resistances=c=>[...new Set([...Caster.extraResistances(c),
 ...activeEffects(c).flatMap(e=>e.effect?.resist||[]),
 ...Monk.monkResistances(c),
 ...(raging(c)?isSubclass(c,'wildHeart')&&c.wildAnimal==='bear'?Object.keys(DAMAGE_TYPES).filter(k=>!['force','necrotic','psychic','radiant'].includes(k)):['bludgeoning','piercing','slashing']:[]),
 ...(isSubclass(c,'psiWarrior')&&MC.classLevel(c,'fighter')>=10?['psychic']:[]),
 ...(c.godlyForm&&isSubclass(c,'zealot')&&c.hp>0?['necrotic','psychic','radiant']:[])
])];
export function extraResources(c){const r={};for(const cls of MC.classIds(c)){const s=subclassId(c,cls),l=MC.classLevel(c,cls);
 if(cls==='barbarian')r.rage=l>=17?6:l>=12?5:l>=6?4:l>=3?3:2;
 if(s==='battleMaster'){r.superiority=l>=15?6:l>=7?5:4;if(l>=7)r.knowEnemy=1;}
 if(['psiWarrior','soulknife'].includes(s))r[MC.psiKey(c,cls)]=2*E.pb(c.level);
 if(s==='psiWarrior'){r.telekineticMovement=1;if(l>=7)r.psiLeap=1;if(l>=15)r.bulwark=1;if(l>=18)r.telekinesis=1;}
 if(s==='soulknife'){r.psychicWhispers=1;if(l>=13)r.psychicVeil=1;if(l>=17)r.rendMind=1;}
 if(s==='arcaneTrickster'&&l>=17)r.spellThief=1;
 if(s==='gloomStalker')r.dreadAmbusher=Math.max(1,E.mod(c.stats.wis));
 if(s==='berserker'&&l>=14)r.intimidatingPresence=1;
 if(s==='zealot'){r.warriorGods=l>=17?7:l>=12?6:l>=6?5:4;if(l>=10)r.zealousPresence=1;if(l>=14)r.rageGods=1;}
 if(s==='feyWanderer'){if(l>=11)r.summonFey=1;if(l>=15)r.mistyStep=Math.max(1,E.mod(c.stats.wis));}
 }return {...r,...Monk.monkResources(c)};
}
export function movementModes(c,speed,armor){return {
 climb:effectFlag(c,'climb')||isSubclass(c,'thief')||isSubclass(c,'wildHeart')&&MC.classLevel(c,'barbarian')>=6&&c.wildAspect==='panther'||MC.classLevel(c,'ranger')>=6?speed:0,
 swim:Monk.elementalFlight(c)||isSubclass(c,'wildHeart')&&MC.classLevel(c,'barbarian')>=6&&c.wildAspect==='salmon'||MC.classLevel(c,'ranger')>=6?speed:0,
 fly:Monk.elementalFlight(c)||effectFlag(c,'fly')||c.godlyForm||raging(c)&&isSubclass(c,'wildHeart')&&MC.classLevel(c,'barbarian')>=14&&c.wildPower==='falcon'&&!armor?speed:0
};}
export function classRequirements(c,candidate){const next=c.level+1,s=next===3?(candidate||''):subclassId(c),preview={...c,level:next,subclass:s};return {
 subclass:next===3,selectedSubclass:s,
 classSkill:next===3&&(c.class==='barbarian'||s==='battleMaster'||s==='feyWanderer'),
 skillOptions:s==='feyWanderer'?['deception','performance','persuasion']:RULES.classes[c.class].skills,
 artisan:next===3&&s==='battleMaster',
 maneuvers:s==='battleMaster'&&[3,7,10,15].includes(next)?maneuverLimit(next):0,
 companion:next===3&&s==='beastMaster',wildAspect:next===6&&s==='wildHeart',
 arcane:['eldritchKnight','arcaneTrickster'].includes(s),cantrips:cantripsLimit(preview),prepared:THIRD_PREP[next],spellSlots:THIRD_SLOTS[next]
};}
export function applyLevelChoices(c,v){const q=classRequirements(c,v.subclass),s=q.selectedSubclass;if(!q.subclass&&v.subclass&&v.subclass!==subclassId(c))throw Error('Подкласс уже выбран.');
 if(q.subclass){if(!RULES.classes[c.class].subclasses.includes(v.subclass))throw Error('Выбери подкласс своего класса из PHB 2024.');c.subclass=v.subclass;}
 if(q.classSkill){const available=q.skillOptions.filter(k=>!c.skills.includes(k));if(available.length){if(!available.includes(v.classSkill))throw Error('Выбери дополнительный навык подкласса.');c.skills.push(v.classSkill);}}
 if(q.artisan){if(!ARTISAN_TOOLS.includes(v.artisan)||c.tools?.includes(v.artisan))throw Error('Выбери новое владение ремесленным инструментом.');c.tools=[...(c.tools||[]),v.artisan];}
 if(q.maneuvers){const choices=v.maneuvers||[];if(new Set(choices).size!==q.maneuvers||choices.some(k=>!MANEUVERS[k]))throw Error(`Выбери ${q.maneuvers} разных боевых приёмов.`);if((c.maneuvers||[]).filter(k=>!choices.includes(k)).length>1)throw Error('Можно заменить только один ранее известный приём.');c.maneuvers=[...choices];}
 if(q.companion){if(!['land','sea','sky'].includes(v.companion))throw Error('Выбери первичного зверя.');c.companion={form:v.companion,name:E.text(v.companionName,60)||'Спутник',damage:0};}
 if(q.wildAspect){if(!['salmon','panther','owl'].includes(v.wildAspect))throw Error('Выбери аспект животного.');c.wildAspect=v.wildAspect;}
 if(q.arcane){const spells=v.spellChoices??c.spells??[],cantrips=v.cantripChoices??c.cantrips??[];
  if(new Set(spells).size!==q.prepared||spells.some(id=>{const x=SPELL_BY_ID[id];return !x?.lists.includes('wizard')||!q.spellSlots?.[x.level-1];}))throw Error(`Выбери ${q.prepared} заклинаний волшебника доступных кругов.`);
  if(new Set(cantrips).size!==q.cantrips||cantrips.some(id=>{const x=SPELL_BY_ID[id];return !x?.lists.includes('wizard')||x.level!==0;})||s==='arcaneTrickster'&&!cantrips.includes('mage-hand'))throw Error(`Выбери ${q.cantrips} заговоров${s==='arcaneTrickster'?', включая Волшебную руку':''}.`);
  if((c.spells||[]).filter(k=>!spells.includes(k)).length>1||(c.cantrips||[]).filter(k=>!cantrips.includes(k)).length>1)throw Error('При повышении можно заменить не больше одного заклинания и одного заговора.');
  c.spells=[...spells];c.cantrips=[...cantrips];
 }
 if(q.subclass&&s==='mercy'){c.skills=[...new Set([...c.skills,'medicine','insight'])];c.tools=[...new Set([...(c.tools||[]),'herbalism'])];}
 if(q.subclass&&s==='assassin'){c.tools=[...new Set([...(c.tools||[]),'disguise','poisoner'])];for(const key of ['disguise','poisoner'])c.items.push(E.newItem(key));}
}
export function restClasses(c,type){c.raging=false;c.reckless=false;c.godlyForm=false;c.relentlessDC=10;c.fanaticalUsed=false;
 if(type==='short'){if(MC.classLevel(c,'barbarian'))c.used.rage=Math.max(0,(c.used.rage||0)-1);if(isSubclass(c,'battleMaster'))c.used.superiority=0;for(const cls of MC.classIds(c))if(['psiWarrior','soulknife'].includes(subclassId(c,cls))){const key=MC.psiKey(c,cls);c.used[key]=Math.max(0,(c.used[key]||0)-1);}c.used.focus=0;for(const k of ['telekineticMovement','psiLeap'])c.used[k]=0;}
 else{c.tempSource='';c.wildAspectChange=true;c.companionChange=true;c.persistentRecovery=false;}
}
export function stopFragileInvisibility(c){c.effects=(c.effects||[]).filter(e=>!e.effect?.fragileInvisible);}
export function companionStats(c){if(!isSubclass(c,'beastMaster')||!c.companion)return null;const f=c.companion.form,w=E.mod(c.stats.wis),maxHp=(f==='sky'?4:5)*(MC.classLevel(c,'ranger')+1);return {name:c.companion.name,form:f,ac:13+w,maxHp,hp:Math.max(0,maxHp-c.companion.damage),attack:E.pb(c.level)+w,damage:`1d${f==='sky'?4:f==='sea'?6:8}+${f==='sky'?3:2}${E.sign(w)}`,speed:f==='sky'?10:f==='sea'?5:40,climb:f==='land'?40:0,swim:f==='sea'?60:0,fly:f==='sky'?60:0,attacks:MC.classLevel(c,'ranger')>=11?2:1};}

// Full maneuver list; target-dependent outcomes remain with the table.
export const DAMAGE_MANEUVERS=['commandersStrike','disarmingAttack','distractingStrike','feintingAttack','goadingAttack','lungingAttack','maneuveringAttack','menacingAttack','pushingAttack','riposte','tripAttack'];
export const MANEUVERS={
 ambush:['Засада','Добавь кость к Скрытности или инициативе, пока дееспособен.'],baitAndSwitch:['Приманка и подмена','В свой ход потрать 5 футов перемещения и обменяйся местами с согласным существом в 5 футах; кость к КД одного из вас до начала следующего хода.'],commandersStrike:['Удар командующего','В действии Атака замени одну атаку командой: союзник реакцией атакует, добавляя кость к урону при попадании.'],commandingPresence:['Командирское присутствие','Добавь кость к Запугиванию, Выступлению или Убеждению.'],disarmingAttack:['Обезоруживающая атака','При попадании добавь кость к урону; Сила против СЛ приёма или цель роняет выбранный удерживаемый предмет.'],distractingStrike:['Отвлекающий удар','При попадании добавь кость к урону; следующая атака другого существа по цели до начала твоего хода с преимуществом.'],evasiveFootwork:['Маневренный шаг','Бонусным действием Отход; кость к КД до начала твоего следующего хода.'],feintingAttack:['Обманная атака','Бонусным действием обмани цель в 5 футах; следующая атака по ней в этот ход с преимуществом и костью к урону.'],goadingAttack:['Провоцирующая атака','При попадании добавь кость к урону; Мудрость против СЛ или помеха атакам цели по другим до конца твоего следующего хода.'],lungingAttack:['Выпад','Бонусным действием Рывок; после 5 футов прямого перемещения к цели добавь кость к первому рукопашному попаданию в этот ход.'],maneuveringAttack:['Маневрирующая атака','При попадании добавь кость к урону; союзник реакцией проходит половину скорости без провоцированной атаки от поражённой цели.'],menacingAttack:['Угрожающая атака','При попадании добавь кость к урону; Мудрость против СЛ или испуг до конца твоего следующего хода.'],parry:['Парирование','Реакция на урон рукопашной атаки: уменьшение на кость + Сила или Ловкость.'],precisionAttack:['Точная атака','При промахе добавь кость к броску атаки.'],pushingAttack:['Толкающая атака','При попадании добавь кость к урону; Большая или меньшая цель: Сила против СЛ или отталкивание до 15 футов.'],rally:['Сплочение','Бонусным действием союзник в 30 футах, который видит или слышит тебя, получает временные ХП = кость + половина уровня воина вниз.'],riposte:['Ответная атака','Реакция после промаха по тебе рукопашной атакой: ответная рукопашная атака оружием или безоружная, кость к урону при попадании.'],sweepingAttack:['Размашистая атака','При рукопашном попадании второе существо в 5 футах от первой цели и в досягаемости получает урон кости, если исходный бросок попал бы по его КД.'],tacticalAssessment:['Тактическая оценка','Добавь кость к Анализу, Истории или Проницательности.'],tripAttack:['Опрокидывающая атака','При попадании добавь кость к урону; Большая или меньшая цель: Сила против СЛ или падает ничком.']
};

export function psychicWeapon(c,id){if(!['psychic-blade','psychic-blade-bonus'].includes(id))return null;if(!isSubclass(c,'soulknife'))throw Error('Нет психических клинков');const occupied=c.items.filter(i=>i.equipped&&['weapon','shield'].includes(i.type)).reduce((n,i)=>n+(i.two?2:1),0);if(occupied>(id==='psychic-blade-bonus'?0:1))throw Error('Освободи руку для клинка; для второго клинка нужны обе свободные руки.');return {id,base:id,name:id==='psychic-blade-bonus'?'Второй психический клинок':'Психический клинок',type:'weapon',category:'simple',dice:id==='psychic-blade-bonus'?'1d4':'1d6',damage:'психический',ability:'finesse',thrown:true,range:'60/120',mastery:'Vex',equipped:true};}
export function bonusDamage(c,w,v){let f='';const ability=E.weapon(c,w).ability,own=!v.offTurn;
 if(own&&raging(c)&&ability==='str'&&c.reckless&&isSubclass(c,'berserker')&&!c.frenzyUsed){f+=`+${rageDamage(MC.classLevel(c,'barbarian'))}d6`;c.frenzyUsed=true;}
 if(own&&raging(c)&&isSubclass(c,'zealot')&&!c.divineFuryUsed){f+=`+1d6+${Math.floor(MC.classLevel(c,'barbarian')/2)}`;c.divineFuryUsed=true;}
 if(v.brutalDamage){if(!c.brutalPending||!own)throw Error('Сначала соверши Жестокий удар без преимущества.');f+=MC.classLevel(c,'barbarian')>=17?'+2d10':'+1d10';c.brutalPending=false;}
 if(v.dread){if(!isSubclass(c,'gloomStalker')||c.dreadUsed)throw Error('Угроза из засады недоступна в этот ход');E.spend(c,'dreadAmbusher');f+=MC.classLevel(c,'ranger')>=11?'+2d8':'+2d6';c.dreadUsed=true;}
 if(v.fey){if(!isSubclass(c,'feyWanderer'))throw Error('Нет Ужасающих ударов');const target=E.text(v.target,80);if(!target)throw Error('Укажи цель Ужасающих ударов');if(c.feyTargets?.includes(target.toLowerCase()))throw Error('Эта цель уже получила Ужасающий удар в этот ход');c.feyTargets=[...(c.feyTargets||[]),target.toLowerCase()];f+=MC.classLevel(c,'ranger')>=11?'+1d6':'+1d4';}
 if(v.assassinate){if(!isSubclass(c,'assassin')||!v.sneak||!v.firstRound)throw Error('Ликвидация требует Скрытой атаки в первом раунде.');f+=`+${MC.classLevel(c,'rogue')}`;}
 return f;
}
const output=(message,result=null)=>({message,result});
const canAct=c=>{if(E.derive(c).incapacitated)throw Error('Персонаж не может действовать');};
const canCast=c=>{canAct(c);if(E.derive(c).untrainedArmor)throw Error('Без обучения надетому доспеху нельзя колдовать.');if(raging(c))throw Error('В ярости нельзя сотворять заклинания.');};
export function scrollEligibility(c,item){const s=SPELL_BY_ID[item.spell];if(!s)return {allowed:false,reason:'Заклинание не найдено'};const thief=isSubclass(c,'thief')&&MC.classLevel(c,'rogue')>=13;
 const candidates=MC.classIds(c).filter(cls=>s.lists.includes(spellList(c,cls))||alwaysFor(c,cls).includes(s.id));
 if(!thief&&!candidates.length)return {allowed:false,reason:'Свиток не входит в список заклинаний твоих классов или подклассов.'};
 const cls=candidates.sort((a,b)=>E.mod(c.stats[spellAbility(c,b)])-E.mod(c.stats[spellAbility(c,a)]))[0];
 const max=Math.max(0,...E.derive(c).slots.map((n,i)=>n?i+1:0),MC.pactSlots(c).level,...Object.keys(Learning.casting(c,'warlock').arcanum||{}).map(Number));
 return {allowed:true,check:thief?s.level>=2:s.level>max&&!alwaysFor(c,cls).includes(s.id),thief,ability:thief?'int':spellAbility(c,cls),dc:10+s.level};
}
export function prepareAction(c,v){const cls=v.classId||'ranger',sp=SPELL_BY_ID[v.id];if(cls!=='ranger'||!MC.classLevel(c,cls)||!sp?.lists.includes('ranger'))throw Error('Изменение недоступно: заклинания подкласса выбираются при повышении уровня своего класса');if(alwaysFor(c,cls).includes(sp.id))throw Error('Это заклинание всегда подготовлено');let spells=MC.classValue(c,cls,'spells')||[],budget=MC.classValue(c,cls,'swapBudget')??1;
 if(spells.includes(sp.id)){if(budget<1)throw Error('После долгого отдыха можно заменить одно заклинание');MC.setClassValue(c,cls,'swapBudget',budget-1);spells=spells.filter(x=>x!==sp.id);}else{if(!MC.classSlots(c,cls)[sp.level-1])throw Error('Круг недоступен для уровня рейнджера');if(spells.filter(x=>!alwaysFor(c,cls).includes(x)).length>=MC.classPrepared(c,cls))throw Error('Лимит подготовки исчерпан');spells=[...spells,sp.id];}MC.setClassValue(c,cls,'spells',spells);for(const scene of ['combat','social'])c.favorites[scene]=c.favorites[scene].filter(x=>x!==sp.id||knownSpells(c).includes(x));const o=output('Подготовка заклинаний обновлена');E.log(c,o.message,null);return o;}
export function castAction(c,v){v={...v,ritual:v.ritual||v.method==='ritual'};canCast(c);const sp=SPELL_BY_ID[v.id],owners=MC.classIds(c).filter(cls=>spellsFor(c,cls).includes(v.id)||cls==='wizard'&&v.ritual&&Learning.casting(c,cls).book?.includes(v.id)&&sp?.ritual),cls=v.classId||owners[0];if(!sp||!owners.includes(cls))throw Error('Заклинание не подготовлено выбранным классом');
 if(subclassId(c,cls)==='wildHeart'&&alwaysFor(c,cls).includes(sp.id)&&!v.ritual)throw Error('Магия дикого сердца доступна только ритуалом');
 const result=Caster.payCasting(c,v,sp,cls);stopFragileInvisibility(c);return output(`Сотворено: ${sp.name} · ${CL[cls].name}${v.ritual?' · ритуал':result.spent?' · ячейка '+result.circle:sp.level?' · без ячейки':' · заговор'}${v.noConcentration?' · без концентрации, 1 минута':''}`);
}

function useMagicItem(c,v,rng){const i=c.items.find(x=>x.id===v.id&&x.qty>0);if(!i||!['potion','scroll'].includes(i.category))return null;canAct(c);let result=null,detail='',poisoned=!!(c.effects||[]).find(e=>e.base===i.base)?.effect?.poisoned;
 if(i.category==='scroll'){
  canCast(c);const rule=scrollEligibility(c,i);if(!rule.allowed)throw Error(rule.reason);const sp=SPELL_BY_ID[i.spell];
  if(v.interrupted)return output('Сотворение прервано. Свиток сохранён.');
  if(rule.check){result=rule.thief?E.rollTest(c,'skill','arcana','normal',rng):E.rollTest(c,'ability',rule.ability,'normal',rng);result.dc=rule.dc;result.success=result.total>=rule.dc;}
  if(!rule.check||result.success){if(sp.concentration)c.concentration=sp.id;detail=' · СЛ 13, атака +5; эффект на цель по описанию';stopFragileInvisibility(c);}else detail=' · проверка провалена, свиток утрачен';
 }else if(v.other){if(i.weaponOil)throw Error('Выбери оружие для масла.');if(i.heal)result=E.dice(i.heal,false,rng);detail=' · передано другому существу: результат внесите в его лист';}
 else{
  if(i.weaponOil){const w=c.items.find(x=>x.id===v.weaponId&&x.type==='weapon');if(!w||w.ranged||w.bonus||w.magic||!['колющий','рубящий'].includes(w.damage))throw Error('Нужно немагическое рукопашное колющее или рубящее оружие.');w.bonus=3;detail=' · оружие теперь +3';}
  if(i.heal){result=E.dice(i.heal,false,rng);result.gained=E.heal(c,result.total);detail=` · +${result.gained} ХП`;}
  if(i.clear)c.conditions=c.conditions.filter(k=>!i.clear.includes(k));
  if(i.vitality){c.exhaustion=0;c.conditions=c.conditions.filter(k=>k!=='poisoned');}
  if(i.temp&&i.temp>=c.temp){c.temp=i.temp;c.tempSource=i.base;}
  if(i.poison){const roll=E.dice('4d6',false,rng),damage=E.damage(c,roll.total,'normal',false,'poison'),save=E.rollTest(c,'save','con','normal',rng);if(save.total<13&&!c.conditions.includes('poisoned')){c.conditions.push('poisoned');poisoned=true;}result={...roll,taken:damage.taken,save:save.total};detail=` · ${damage.taken} урона ядом; спасбросок ${save.total} / СЛ 13`;} 
  if(i.duration){const effect={id:E.id(),base:i.base,name:i.name,duration:i.duration,description:i.description,effect:{...i.effect,...(poisoned?{poisoned:true}:{})}};c.effects=[...(c.effects||[]).filter(e=>e.base!==i.base),effect];detail+=' · длительность отмечена в «Состояниях и эффектах»';}
 }
 i.qty--;if(!i.qty){c.items=c.items.filter(x=>x.id!==i.id);for(const s of ['combat','social'])c.favorites[s]=c.favorites[s].filter(x=>x!==i.id);}return output(`Использовано: ${i.name}${detail}`,result);
}
export function applyClassAction(c,kind,v,rng){
 const monk=Monk.applyMonk(c,kind,v,rng);if(monk)return monk;
 if(kind==='itemUse')return useMagicItem(c,v,rng);
 if(kind==='damage'&&MC.classLevel(c,'barbarian')>0&&MC.classLevel(c,'barbarian')>=11&&raging(c)&&v.relentless){const oldHp=c.hp;const result=E.damage(c,v.amount,v.type,!!v.critical,v.damageType);if(oldHp>0&&c.hp===0&&!result.massive&&c.deaths.failure<3){const dc=c.relentlessDC||10,save=E.rollTest(c,'save','con','normal',rng);result.relentless={total:save.total,dc};c.relentlessDC=dc+5;if(save.total>=dc){E.heal(c,2*MC.classLevel(c,'barbarian'));c.raging=true;}}return output(`Получено ${result.taken} урона${result.relentless?` · Непреклонная ярость: ${result.relentless.total} / СЛ ${result.relentless.dc}${c.hp>0?' · устоял':' · провал'}`:''}`,result);}
 if(kind==='godlyEnd'){c.godlyForm=false;return output('Облик Ярости богов окончен');}
 if(kind==='treeLife'){canAct(c);if(!isSubclass(c,'worldTree')||!raging(c)||c.treeLifeUsed)throw Error('Живительная сила недоступна в этот ход');c.treeLifeUsed=true;return output('Временные хиты другому существу в 10 футах; внесите в его лист',E.dice(`${rageDamage(MC.classLevel(c,'barbarian'))}d6`,false,rng));}
 if(kind==='effectEnd'){const e=(c.effects||[]).find(x=>x.id===v.id);if(!e)throw Error('Эффект уже окончен');c.effects=c.effects.filter(x=>x.id!==v.id);if(c.tempSource===e.base){c.temp=0;c.tempSource='';}if(e.effect?.poisoned)c.conditions=c.conditions.filter(k=>k!=='poisoned');return output('Эффект окончен: '+e.name);}
 if(kind==='rage'){
  if(!MC.classLevel(c,'barbarian'))throw Error('Ярость доступна варвару');if(v.end){c.raging=false;c.godlyForm=false;return output('Ярость окончена');}canAct(c);if(c.items.some(i=>i.equipped&&i.type==='armor'&&i.category==='heavy'))throw Error('Ярость недоступна в тяжёлом доспехе');
  if(isSubclass(c,'wildHeart')&&(!['bear','eagle','wolf'].includes(v.animal)||MC.classLevel(c,'barbarian')>=14&&!['falcon','lion','ram'].includes(v.power)))throw Error('Выбери силы животных для этой ярости');
  if(v.godly&&(!isSubclass(c,'zealot')||MC.classLevel(c,'barbarian')<14||(c.used.rageGods||0)>=1))throw Error('Ярость богов недоступна');
  E.spend(c,'rage');c.raging=true;c.concentration='';c.fanaticalUsed=false;c.wildAnimal=v.animal;c.wildPower=v.power;
  if(v.godly){E.spend(c,'rageGods');c.godlyForm=true;}
  if(isSubclass(c,'berserker')&&MC.classLevel(c,'barbarian')>=6)c.conditions=c.conditions.filter(x=>!['charmed','frightened'].includes(x));if(isSubclass(c,'worldTree')&&MC.classLevel(c,'barbarian')>c.temp){c.temp=MC.classLevel(c,'barbarian');c.tempSource='';}
  return output('Ярость началась · продление и 10 минут отслеживай по ходам');
 }
 if(kind==='reckless'){canAct(c);if(!MC.classLevel(c,'barbarian')||MC.classLevel(c,'barbarian')<2)throw Error('Безрассудная атака ещё недоступна');c.reckless=!c.reckless;return output(c.reckless?'Безрассудная атака: преимущество атак Силой и атак по тебе до следующего хода':'Безрассудная атака отменена');}
 if(kind==='primalKnowledge'){if(!MC.classLevel(c,'barbarian')||MC.classLevel(c,'barbarian')<3)throw Error('Первобытное знание ещё недоступно');c.primalKnowledge=!c.primalKnowledge;return output(c.primalKnowledge?'В ярости избранные навыки используют Силу':'Навыки используют обычные характеристики');}
 if(kind==='firstTurn'){c.firstTurn=!c.firstTurn;return output(c.firstTurn?'Отмечен первый ход боя':'Первый ход завершён');}
 if(kind==='wildAspect'){if(!isSubclass(c,'wildHeart')||MC.classLevel(c,'barbarian')<6||!c.wildAspectChange||!['salmon','panther','owl'].includes(v.value))throw Error('Аспект меняется после долгого отдыха');c.wildAspect=v.value;c.wildAspectChange=false;return output('Аспект обновлён');}
 if(kind==='persistentRecovery'){if(!MC.classLevel(c,'barbarian')||MC.classLevel(c,'barbarian')<15||c.persistentRecovery)throw Error('Восстановление ярости сейчас недоступно');c.used.rage=0;c.persistentRecovery=true;return output('Все ярости восстановлены при инициативе');}
 if(kind==='fanaticalFocus'){if(!isSubclass(c,'zealot')||MC.classLevel(c,'barbarian')<6||!raging(c)||c.fanaticalUsed)throw Error('Переброс недоступен');const result=E.rollTest(c,'save',v.ability,v.mode||'normal',rng);result.bonus+=rageDamage(MC.classLevel(c,'barbarian'));result.total+=rageDamage(MC.classLevel(c,'barbarian'));c.fanaticalUsed=true;return output('Фанатичная сосредоточенность: используй новый результат',result);}
 if(kind==='maneuver'){canAct(c);if(!isSubclass(c,'battleMaster')||!c.maneuvers?.includes(v.id))throw Error('Приём не изучен');let die=superiorityDie(MC.classLevel(c,'fighter'));if(v.free){if(MC.classLevel(c,'fighter')<15||c.freeManeuverUsed)throw Error('Бесплатный приём уже использован в этот ход');c.freeManeuverUsed=true;die=8;}else E.spend(c,'superiority');if(v.critical&&!DAMAGE_MANEUVERS.includes(v.id))throw Error('Этот приём не добавляет урон попадания; крит не удваивает его кость.');const result=E.dice(`1d${die}`,!!v.critical,rng);if(v.id==='parry')result.total+=Math.max(E.mod(c.stats.str),E.mod(c.stats.dex));if(v.id==='rally')result.total+=Math.floor(MC.classLevel(c,'fighter')/2);return output(MANEUVERS[v.id][0]+': примени результат к соответствующему эффекту',result);}
 if(kind==='psiAbility'){canAct(c);const cls=v.classId||MC.classIds(c).find(id=>['psiWarrior','soulknife'].includes(subclassId(c,id))),l=MC.classLevel(c,cls),key=MC.psiKey(c,cls);if(!['psiWarrior','soulknife'].includes(subclassId(c,cls)))throw Error('Нет псионики');const type=v.type;
  const allowed=subclassId(c,cls)==='psiWarrior'?['protection','strike',...(l>=10?['guardedMind']:[])]:['knack',...(l>=9?['homing','teleport']:[])];if(!allowed.includes(type))throw Error('Псионическая способность недоступна');if(type==='strike'&&c.psiStrikeUsed)throw Error('Псионический удар уже использован в свой ход');if((c.used[key]||0)>=extraResources(c)[key])throw Error('Псионические кости исчерпаны');
  if(['knack','homing'].includes(type)&&!v.confirmSuccess)throw Error('Сначала брось пробную пси-кость; подтверди расход только если добавление изменило провал на успех.');
  E.spend(c,key);let result=['knack','homing'].includes(type)?{total:E.num(v.rolled,1,psiDie(l)),formula:'Результат ранее брошенной пси-кости',parts:[]}:E.dice(`1d${psiDie(l)}`,false,rng);if(['protection','strike'].includes(type)){result.total+=E.mod(c.stats.int);if(type==='protection')result.total=Math.max(1,result.total);else c.psiStrikeUsed=true;}
  if(type==='teleport')result.total*=10;if(type==='guardedMind'){c.conditions=c.conditions.filter(x=>!['charmed','frightened'].includes(x));result=null;}return output('Псионическая способность применена',result);
 }
 if(kind==='resource'&&Object.hasOwn(extraResources(c),v.key)){
  canAct(c);const key=v.key;if(['rage','superiority','psi','psi_fighter','psi_rogue','focus','dreadAmbusher','rageGods'].includes(key))throw Error('Используй соответствующую кнопку способности.');
  if((c.used[key]||0)>=(extraResources(c)[key]||0)){
   const refill={intimidatingPresence:['rage',1],zealousPresence:['rage',1],knowEnemy:['superiority',1],telekineticMovement:['psi',1],psiLeap:['psi',1],bulwark:['psi',1],psychicWhispers:['psi',1],psychicVeil:['psi',1],rendMind:['psi',3],telekinesis:['psi',1]}[key];
   if(!v.refill||!refill)throw Error('Ресурс исчерпан');const rk=refill[0]==='psi'?MC.psiKey(c,['psychicWhispers','psychicVeil','rendMind'].includes(key)?'rogue':'fighter'):refill[0];if((E.resources(c)[rk]||0)-(c.used[rk]||0)<refill[1])throw Error('Недостаточно ресурса для повторного применения');c.used[rk]=(c.used[rk]||0)+refill[1];c.used[key]=0;
  }
  if(['summonFey','mistyStep','telekinesis'].includes(key))return castAction(c,{id:{summonFey:'summon-fey',mistyStep:'misty-step',telekinesis:'telekinesis'}[key],free:key,noConcentration:!!v.noConcentration});
  if(key==='warriorGods'){const count=E.num(v.count||1,1,extraResources(c).warriorGods-(c.used.warriorGods||0));c.used.warriorGods=(c.used.warriorGods||0)+count;const result=E.dice(`${count}d12`,false,rng);result.gained=E.heal(c,result.total);return output('Воин богов: восстановлено '+result.gained+' ХП',result);}
  E.spend(c,key);if(key==='psychicWhispers')return output('Психический шёпот: длительность в часах; получателей выбери по описанию',E.dice(`1d${psiDie(MC.classLevel(c,'rogue'))}`,false,rng));if(key==='psychicVeil')c.effects=[...(c.effects||[]),{id:E.id(),base:'psychicVeil',name:'Психическая завеса',duration:'1 час / до урона или спасброска цели',description:'Сними эффект после нанесения урона или вызова спасброска.',effect:{invisible:true}}];return output('Способность применена; цель и условия разрешаются по описанию');
 }
 if(kind.startsWith('companion')){const b=companionStats(c);if(!b)throw Error('Нет первичного спутника');
  if(kind==='companionChange'){if(!c.companionChange||!['land','sea','sky'].includes(v.form))throw Error('Зверя можно заменить после долгого отдыха');c.companion={form:v.form,name:E.text(v.name,60)||'Спутник',damage:0};c.companionChange=false;return output('Призван новый спутник');}
  if(kind==='companionHp'){c.companion.damage=b.maxHp-E.num(v.hp,0,b.maxHp);return output('Хиты спутника обновлены');}
  if(kind==='companionRevive'){if(b.hp>0)throw Error('Спутник жив');const d=E.derive(c),l=E.num(v.level,1,5);if(!d.slots[l-1]||c.slotsUsed[l-1]>=d.slots[l-1])throw Error('Нет ячейки');c.slotsUsed[l-1]++;c.companion.damage=0;return output('После минуты восстановления спутник возвращается с полными ХП');}
  if(!b.hp)throw Error('Спутник погиб');if(kind==='companionAttack')return output('Атака спутника',E.d20(b.attack,v.mode||'normal',0,rng));
  if(kind==='companionDamage'){let f=b.damage;if(v.charge){if(b.form!=='land')throw Error('Разбег есть только у земного зверя');f+='+1d6';}if(v.mark){if(MC.classLevel(c,'ranger')<11||c.concentration!=='hunters-mark'||c.beastMarkUsed)throw Error('Урон Метки зверя недоступен');f+=MC.classLevel(c,'ranger')>=20?'+1d10':'+1d6';c.beastMarkUsed=true;}return output('Урон спутника',E.dice(f,!!v.critical,rng));}
 }
 return null;
}
