import * as E from '../public/engine.mjs';
import * as MC from '../public/multiclass.mjs';
import * as L from '../public/caster-learning.mjs';
import {RULES} from '../public/progression.mjs';
import {IT,STYLES} from '../public/data.mjs';
import {INSTRUMENTS,ARTISAN_TOOLS,LANGUAGES,RARE_LANGUAGES} from '../public/origins.mjs';
import {MANEUVERS} from '../public/class-rules.mjs';
import {SPELLS} from '../public/spells.mjs';
export function advanceChoice(c,cls=c.class,sub=RULES.classes[cls].subclasses[0]){
 const cv=MC.classView(c,cls),q=E.requirements(c,sub,cls),v={classId:cls,feat:'asi',style:Object.keys(STYLES).find(k=>k!=='blessedWarrior'&&!MC.styles(c).includes(k)),secondStyle:Object.keys(STYLES).find(k=>k!=='blessedWarrior'&&!MC.styles(c).includes(k)),hunterPrey:'colossusSlayer',hunterDefense:'multiattackDefense',classSkill:q.skillOptions.find(k=>!c.skills.includes(k)),artisan:ARTISAN_TOOLS.find(k=>!c.tools?.includes(k)),companion:'land',wildAspect:'panther',multiInstrument:INSTRUMENTS[0]};
 if(q.subclass)v.subclass=sub;
 const stats={...c.stats};v.asi=Array.from({length:2},()=>{const key=Object.keys(stats).find(k=>stats[k]<20);stats[key]++;return key;});
 if(q.multiSkill)v.multiSkill=RULES.classes[cls].skills.find(k=>!MC.skillProficiencies(c).includes(k));
 v.expertise=[...new Set([...MC.skillProficiencies(c),...(v.multiSkill?[v.multiSkill]:[])])].filter(k=>!MC.expertiseSkills(c).includes(k)).slice(0,q.expertise);
 if(q.rogueLanguage)v.rogueLanguage=[...LANGUAGES,...RARE_LANGUAGES].find(k=>!c.languages.split(', ').includes(k));
 if(q.multiMasteries)v.multiMasteries=Object.keys(IT).filter(k=>IT[k].mastery&&E.masteryEligible({...cv,level:1},IT[k])).slice(0,q.multiMasteries);
 if(q.rangerSpells)v.rangerSpells=['cure-wounds','goodberry'];
 if(q.maneuvers)v.maneuvers=Object.keys(MANEUVERS).slice(0,q.maneuvers);
 if(q.arcane){v.cantripChoices=[...new Set([...(sub==='arcaneTrickster'?['mage-hand']:[]),...cv.cantrips,...SPELLS.filter(s=>!s.level&&s.lists.includes('wizard')).map(s=>s.id)])].slice(0,q.cantrips);v.spellChoices=[...new Set([...cv.spells,...SPELLS.filter(s=>s.level>0&&s.lists.includes('wizard')&&q.spellSlots[s.level-1]).map(s=>s.id)])].slice(0,q.prepared);}
 if(L.isCaster(cls))Object.assign(v,L.sampleLearning(cv,q.subclass?sub:cv.subclass));
 return v;
}
export function advance(c,cls,level,sub){while(E.classLevel(c,cls)<level)E.levelUp(c,advanceChoice(c,cls,sub));return c;}
export function hero(cls,level=1,sub){const c=E.create(cls,'Тест');c.stats=Object.fromEntries(Object.keys(c.stats).map(k=>[k,16]));c.hp=E.derive(c).maxHp;return advance(c,cls,level,sub);}
