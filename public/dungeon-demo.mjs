import {transition} from './tabletop-model.mjs';
import {template} from './exploration.mjs';

// A disposable example; connected tables start empty.
export function temple(state,ctx,battle,locationId){
 const send=(a,p)=>transition(state,a,p,ctx);
 send('storySettings',{name:'Затопленный храм',locationId,music:'depths',ambience:'water',control:'gm',freeSplit:true});
 const rooms=[
  {name:'Купель',art:'font',description:'Цепь уходит под воду. Над самой чашей висит колокол, и на его бронзовом боку дрожит отражение огня. Свечи вокруг давно погасли.\n\nСлева хлопает дверь. Справа кто-то медленно накрывает на стол.',notes:'Сделай паузу после слова «погасли». Если тянут за цепь — запусти событие. Новый проход ведёт прямо к чашам.',event:{name:'Удар колокола',description:'Вода отступает от стены. На месте глухой кладки из темноты выступают мокрые ступени. Внизу горит золотой свет.',art:'light',music:'sanctum',cue:'bell'}},
  {name:'Кельи',art:'cells',ambience:'wind',description:'В каждой келье подушка аккуратно разрезана надвое. На пороге последней лежит раскрытая книга. Чернила плывут вверх, к потолку.',notes:'Предложи прочесть запись вслух. Последняя фраза написана чужой рукой.',event:{name:'Страница из дневника',description:'«Мы разучились дышать воздухом на третий день. На четвёртый настоятель повелел открыть окна».',cue:'silent',music:'dread'}},
  {name:'Трапезная',art:'refectory',ambience:'fire',description:'Одна из мисок ещё тёплая. В конце зала висит железная клетка. Из неё доносятся три коротких стука и один долгий.',notes:'Пленник отвечает стуком. Дай игрокам время повторить ритм.',event:{name:'Ответ из клетки',description:'«Тише! Он слышит нас через воду». Ложки разом поворачиваются в сторону алтаря.',cue:'rumble',music:'dread'}},
  {name:'Зал омовения',art:'baths',music:'sanctum',description:'В трёх чашах отражаются три разных потолка. В первой видны звёзды. Во второй — корни. В третьей склонилось лицо человека, которого среди вас нет.',notes:'Спроси каждого, в какую чашу он смотрит. Прежде чем описать незнакомца, дождись ответов.',event:{name:'Третья чаша',description:'В отражении человек открывает рот. Где-то за стеной начинается служба.',cue:'bell',music:'dread'}},
  {name:'Молитвенный зал',art:'altar',music:'dread',description:'У алтаря стоит одинокая фигура. Голова опущена. Из-под рясы по ступеням стекает морская вода.\n\n«Вы опоздали. Я уже назвал ваши имена».',notes:'Если начнётся бой, открой привязанную сцену. Вернись к чтению, когда отряд решит исход встречи.',battle,event:{name:'Последняя молитва',description:'Все свечи разом гаснут. На миг в темноте слышны только ваши сердца. Затем к ним присоединяется ещё одно.',cue:'rumble',ambience:'wind',music:'silent'}}
 ];
 for(const r of rooms)send('storyRoom',{...r,exits:[]});
 const ids=state.dungeon.rooms.map(r=>r.id);
 const paths=[
  [['За скрипучую дверь',1],['На звон посуды',2],['Спуститься по ступеням',3,'after']],
  [['К каменным чашам',3],['Назад к купели',0]],
  [['В дверь за клеткой',3],['Назад к купели',0]],
  [['На голос из зала',4],['К кельям',1],['В трапезную',2],['К купели',0]],
  [['Вернуться к чашам',3]]
 ];
 rooms.forEach((r,i)=>send('storyRoom',{...r,id:ids[i],exits:paths[i].map(([label,n,when])=>({label,to:ids[n],when}))}));
 rooms.forEach((r,i)=>{
  const plan=template(15,11,['hall','vault','empty','bridge','hall'][i]);
  plan.radius=5;plan.light=['dusk','night','day','dusk','night'][i];
  const tiles=[...plan.tiles];
  for(const n of [4*15+4,4*15+10])tiles[n]='+';
  if(i===0)for(const n of [5*15+4,5*15+5,5*15+9,5*15+10])tiles[n]='~';
  plan.tiles=tiles.join('');
  plan.markers=[5*15+5,5*15+9,3*15+7,7*15+7].slice(0,paths[i].length);
  send('storyPlan',{id:ids[i],plan});
 });
 if(new URLSearchParams(location.search).get('scene')==='dungeon')send('storyStart',{id:ids[0]});
}
