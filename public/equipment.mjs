// Standard equipment, SRD 5.2.1 / 2024. Distances and weights use feet/pounds.
const w=(name,category,dice,damage,mastery,extra={})=>({name,type:'weapon',category,dice,damage,mastery,ability:'str',...extra});
const a=(name,category,ac,weight,cost,extra={})=>({name,type:'armor',category,ac,cap:category==='light'?99:category==='medium'?2:0,weight,cost,...extra});
const P='колющий',S='рубящий',B='дробящий';
export const EQUIPMENT={
 club:w('Дубинка','simple','1d4',B,'Slow',{light:true,weight:2,cost:.1}),
 dagger:w('Кинжал','simple','1d4',P,'Nick',{ability:'finesse',light:true,thrown:true,range:'20/60',weight:1,cost:2}),
 greatclub:w('Палица','simple','1d8',B,'Push',{two:true,weight:10,cost:.2}),
 handaxe:w('Одноручный топор','simple','1d6',S,'Vex',{light:true,thrown:true,range:'20/60',weight:2,cost:5}),
 javelin:w('Метательное копьё','simple','1d6',P,'Slow',{thrown:true,range:'30/120',weight:2,cost:.5}),
 lightHammer:w('Лёгкий молот','simple','1d4',B,'Nick',{light:true,thrown:true,range:'20/60',weight:2,cost:2}),
 mace:w('Булава','simple','1d6',B,'Sap',{weight:4,cost:5}),
 quarterstaff:w('Боевой посох','simple','1d6',B,'Topple',{versatile:'1d8',weight:4,cost:.2}),
 sickle:w('Серп','simple','1d4',S,'Nick',{light:true,weight:2,cost:1}),
 spear:w('Копьё','simple','1d6',P,'Sap',{thrown:true,range:'20/60',versatile:'1d8',weight:3,cost:1}),
 dart:w('Дротик','simple','1d4',P,'Vex',{ability:'finesse',ranged:true,thrown:true,range:'20/60',weight:.25,cost:.05}),
 lightCrossbow:w('Лёгкий арбалет','simple','1d8',P,'Slow',{ability:'dex',ranged:true,two:true,loading:true,ammo:'bolts',range:'80/320',weight:5,cost:25}),
 shortbow:w('Короткий лук','simple','1d6',P,'Vex',{ability:'dex',ranged:true,two:true,ammo:'arrows',range:'80/320',weight:2,cost:25}),
 sling:w('Праща','simple','1d4',B,'Slow',{ability:'dex',ranged:true,ammo:'slingBullets',range:'30/120',weight:0,cost:.1}),
 battleaxe:w('Боевой топор','martial','1d8',S,'Topple',{versatile:'1d10',weight:4,cost:10}),
 flail:w('Цеп','martial','1d8',B,'Sap',{weight:2,cost:10}),
 glaive:w('Глефа','martial','1d10',S,'Graze',{heavy:true,reach:true,two:true,weight:6,cost:20}),
 greataxe:w('Секира','martial','1d12',S,'Cleave',{heavy:true,two:true,weight:7,cost:30}),
 greatsword:w('Двуручный меч','martial','2d6',S,'Graze',{heavy:true,two:true,weight:6,cost:50}),
 halberd:w('Алебарда','martial','1d10',S,'Cleave',{heavy:true,reach:true,two:true,weight:6,cost:20}),
 lance:w('Кавалерийское копьё','martial','1d10',P,'Topple',{heavy:true,reach:true,two:true,mountedOneHand:true,weight:6,cost:10}),
 longsword:w('Длинный меч','martial','1d8',S,'Sap',{versatile:'1d10',weight:3,cost:15}),
 maul:w('Молот','martial','2d6',B,'Topple',{heavy:true,two:true,weight:10,cost:10}),
 morningstar:w('Моргенштерн','martial','1d8',P,'Sap',{weight:4,cost:15}),
 pike:w('Пика','martial','1d10',P,'Push',{heavy:true,reach:true,two:true,weight:18,cost:5}),
 rapier:w('Рапира','martial','1d8',P,'Vex',{ability:'finesse',weight:2,cost:25}),
 scimitar:w('Скимитар','martial','1d6',S,'Nick',{ability:'finesse',light:true,weight:3,cost:25}),
 shortsword:w('Короткий меч','martial','1d6',P,'Vex',{ability:'finesse',light:true,weight:2,cost:10}),
 trident:w('Трезубец','martial','1d8',P,'Topple',{thrown:true,range:'20/60',versatile:'1d10',weight:4,cost:5}),
 warhammer:w('Боевой молот','martial','1d8',B,'Push',{versatile:'1d10',weight:5,cost:15}),
 warPick:w('Клевец','martial','1d8',P,'Sap',{versatile:'1d10',weight:2,cost:5}),
 whip:w('Кнут','martial','1d4',S,'Slow',{ability:'finesse',reach:true,weight:3,cost:2}),
 blowgun:w('Духовая трубка','martial','1',P,'Vex',{ability:'dex',ranged:true,loading:true,ammo:'needles',range:'25/100',weight:1,cost:10}),
 handCrossbow:w('Одноручный арбалет','martial','1d6',P,'Vex',{ability:'dex',ranged:true,light:true,loading:true,ammo:'bolts',range:'30/120',weight:3,cost:75}),
 heavyCrossbow:w('Тяжёлый арбалет','martial','1d10',P,'Push',{ability:'dex',ranged:true,heavy:true,two:true,loading:true,ammo:'bolts',range:'100/400',weight:18,cost:50}),
 longbow:w('Длинный лук','martial','1d8',P,'Slow',{ability:'dex',ranged:true,heavy:true,two:true,ammo:'arrows',range:'150/600',weight:2,cost:50}),
 musket:w('Мушкет','martial','1d12',P,'Slow',{ability:'dex',ranged:true,two:true,loading:true,ammo:'bullets',range:'40/120',weight:10,cost:500}),
 pistol:w('Пистоль','martial','1d10',P,'Vex',{ability:'dex',ranged:true,loading:true,ammo:'bullets',range:'30/90',weight:3,cost:250}),
 padded:a('Стёганый доспех','light',11,8,5,{stealth:true}),
 leather:a('Кожаный доспех','light',11,10,10),
 studded:a('Проклёпанная кожа','light',12,13,45),
 hide:a('Шкурный доспех','medium',12,12,10),
 chainShirt:a('Кольчужная рубаха','medium',13,20,50),
 scale:a('Чешуйчатый доспех','medium',14,45,50,{stealth:true}),
 breastplate:a('Кираса','medium',14,20,400),
 halfplate:a('Полулаты','medium',15,40,750,{stealth:true}),
 ringMail:a('Колечный доспех','heavy',14,40,30,{stealth:true}),
 chain:a('Кольчуга','heavy',16,55,75,{strength:13,stealth:true}),
 splint:a('Пластинчатый доспех','heavy',17,60,200,{strength:15,stealth:true}),
 plate:a('Латы','heavy',18,65,1500,{strength:15,stealth:true}),
 shield:{name:'Щит',type:'shield',weight:6,cost:10},
 bolts:{name:'Болты',type:'consumable',cost:.05,buyQty:20},needles:{name:'Иглы',type:'consumable',cost:.02,buyQty:50},
 bullets:{name:'Пули для огнестрельного оружия',type:'consumable',cost:.3,buyQty:10},slingBullets:{name:'Снаряды для пращи',type:'consumable',cost:.002,buyQty:20}
};
export function equipmentDetails(i) {
  if(i.type==='weapon')return [i.category==='simple'?'Простое':'Воинское',i.ranged?'дальнобойное':'рукопашное',i.dice+' '+i.damage,i.ability==='finesse'?'Фехтовальное':'',i.light?'Лёгкое':'',i.heavy?'Тяжёлое':'',i.two?'Двуручное':'',i.reach?'Досягаемость 10 фт':'',i.versatile?'Универсальное '+i.versatile:'',i.thrown?'Метательное':'',i.range?i.range+' фт':'',i.ammo?'Нужны боеприпасы и свободная рука для заряжания':'',i.loading?'Перезарядка: один выстрел за действие/бонусное действие/реакцию':'',i.mountedOneHand?'Верхом допускается одна рука':'',i.mastery].filter(Boolean).join(' · ');
  if(i.type==='armor')return `КД ${i.ac}${i.category==='heavy'?'':i.category==='medium'?' + Ловкость (макс. +2)':' + Ловкость'}${i.strength?' · Сила '+i.strength:''}${i.stealth?' · помеха Скрытности':''}`;
  return i.type==='shield'?'+2 КД при обучении щитам':i.description||'Предмет в рюкзаке';
}
