import {sampleLearning,isCaster} from '../public/caster-learning.mjs';
import {creationLearningView} from '../public/characters.mjs';
import {masteryLimit} from '../public/subclasses.mjs';
import {defaultBuild} from '../public/abilities.mjs';
import {ORIGINS,toolChoices,ORIGIN_SPELLS,ARTISAN_TOOLS,INSTRUMENTS,CRAFTER_TOOLS} from '../public/origins.mjs';
import {SK} from '../public/data.mjs';
import {RULES} from '../public/progression.mjs';
import {backgroundBonuses} from '../public/characters.mjs';
export function creation(name='Мой герой',cls='fighter',background=defaultBuild(cls).background){
 const abilityBuild=defaultBuild(cls);abilityBuild.background=background;abilityBuild.bonuses=backgroundBonuses(abilityBuild.base,background);
 const bg=ORIGINS[background],classSkills=RULES.classes[cls].skills.filter(k=>!bg.skills.includes(k)).slice(0,RULES.classes[cls].skillCount);
 const featChoices=bg.feat==='skilled'?Object.keys(SK).filter(k=>![...bg.skills,...classSkills].includes(k)).slice(0,3).map(k=>'skill:'+k):bg.feat==='crafter'?CRAFTER_TOOLS.slice(0,3):bg.feat==='musician'?INSTRUMENTS.slice(0,3):[];
 const input={creationVersion:2,class:cls,name,species:'Эльф',chosenLanguages:['Дварфийский','Эльфийский'],rogueLanguage:'Гномий',speed:30,abilityBuild,classSkills,backgroundTool:toolChoices(background)[0],classTool:cls==='monk'?ARTISAN_TOOLS.find(k=>k!==toolChoices(background)[0]):undefined,featChoices,originMagic:bg.spellList?{ability:'wis',cantrips:ORIGIN_SPELLS[bg.spellList].cantrips.slice(0,2),spell:ORIGIN_SPELLS[bg.spellList].spells[0]}:undefined,masteries:!masteryLimit({class:cls,level:1})?[]:cls==='fighter'?['longsword','javelin','longbow']:cls==='barbarian'?['greataxe','handaxe']:['dagger','shortbow'],style:'defense',expertise:[...bg.skills,...classSkills].slice(0,2),spells:['cure-wounds','goodberry'],cart:{},equipped:[],classInstruments:cls==='bard'?INSTRUMENTS.slice(0,3):[]};
 if(isCaster(cls))Object.assign(input,sampleLearning(creationLearningView(input)));return input;
}
