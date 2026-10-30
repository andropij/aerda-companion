import * as E from './engine.mjs';
import * as L from './caster-learning.mjs';
import * as MC from './multiclass.mjs';
import {RULES} from './progression.mjs';
export function sampleCaster(cls,level=5,sub){
 if(!L.isCaster(cls))throw Error('Неизвестный класс демонстрации');
 const c=E.create(cls,'Пример · '+RULES.classes[cls].name);sub=RULES.classes[cls].subclasses.includes(sub)?sub:RULES.classes[cls].subclasses[0];
 while(c.level<Math.min(20,Math.max(1,level))){const q=E.requirements(c,sub),v=L.sampleLearning(c,q.subclass?sub:c.subclass);if(q.expertise)v.expertise=MC.skillProficiencies(c).filter(k=>!MC.expertiseSkills(c).includes(k)).slice(0,q.expertise);if(q.style)v.style='defense';if(q.feat){v.feat='asi';const stats={...c.stats};v.asi=Array.from({length:2},()=>{const k=Object.keys(stats).find(k=>stats[k]<20);stats[k]++;return k;});}E.levelUp(c,v);}
 E.rest(c,'long');return c;
}
