'use strict';
/* Ashfall Haven — game data. All timers in seconds. */
const ITEMS = {
  wheat:   {name:'Wheat',      icon:'🌾', sell:4,  food:1},
  corn:    {name:'Corn',       icon:'🌽', img:'icon-corn', sell:6, food:1},
  carrot:  {name:'Carrots',    icon:'🥕', img:'icon-carrot', sell:8, food:1},
  potato:  {name:'Potatoes',   icon:'🥔', sell:10, food:2},
  pumpkin: {name:'Pumpkin',    icon:'🎃', img:'icon-pumpkin', sell:16, food:3},
  tomato:  {name:'Tomatoes',   icon:'🍅', img:'icon-tomato', sell:14, food:1},
  strawberry:{name:'Strawberries',icon:'🍓',img:'icon-strawberry',sell:18,food:1},
  egg:     {name:'Eggs',       icon:'🥚', img:'icon-egg', sell:9, food:1},
  milk:    {name:'Milk',       icon:'🥛', sell:11, food:1},
  wool:    {name:'Wool',       icon:'🧶', sell:13, food:0},
  bacon:   {name:'Bacon',      icon:'🥓', img:'icon-bacon', sell:20, food:2},
  bread:   {name:'Bread',      icon:'🍞', img:'icon-bread', sell:18, food:3},
  cheese:  {name:'Cheese',     icon:'🧀', img:'icon-cheese', sell:26, food:2},
  cloth:   {name:'Cloth',      icon:'🧵', sell:30, food:0},
  meal:    {name:'Hot Meal',   icon:'🍲', img:'icon-pot-stew', sell:42, food:5},
  pie:     {name:'Pumpkin Pie',icon:'🥧', img:'icon-pie', sell:48, food:4},
  honey:   {name:'Honey',      icon:'🍯', img:'icon-honey', sell:34, food:2},
  medicine:{name:'Medicine',   icon:'💊', sell:40, food:0},
  water:   {name:'Clean Water',icon:'💧', sell:7, food:1},
  wood:    {name:'Wood',       icon:'🪵', sell:5, food:0},
  scrap:   {name:'Scrap',      icon:'🔩', sell:6, food:0},
};
const CROPS = {
  wheat:   {name:'Wheat',   time:45,  cost:3,  yield:2, xp:2, level:1, color:0xe8c95a},
  corn:    {name:'Corn',    time:90,  cost:5,  yield:2, xp:3, level:1, color:0xf2d13d},
  carrot:  {name:'Carrots', time:150, cost:7,  yield:2, xp:4, level:2, color:0xf07f2e},
  potato:  {name:'Potatoes',time:240, cost:9,  yield:3, xp:5, level:3, color:0xb98a56},
  tomato:  {name:'Tomatoes',time:300, cost:12, yield:2, xp:6, level:4, color:0xe2452e},
  pumpkin: {name:'Pumpkin', time:420, cost:16, yield:2, xp:8, level:5, color:0xe8761e},
  strawberry:{name:'Strawberries',time:480,cost:20,yield:2,xp:10,level:6,color:0xe83a5a},
};
const ANIMALS = {
  chicken:{name:'Chickens', img:'animal-chicken', feed:{wheat:1}, product:'egg',   time:75,  xp:3, buy:60,  level:1},
  goat:   {name:'Goats',    img:'animal-goat',    feed:{corn:1},  product:'wool',  time:150, xp:5, buy:140, level:2},
  cow:    {name:'Cows',     img:'animal-cow',     feed:{corn:2},  product:'milk',  time:210, xp:7, buy:240, level:3},
  pig:    {name:'Pigs',     img:'animal-pig',     feed:{potato:1},product:'bacon', time:300, xp:9, buy:320, level:4},
};
const BUILDINGS = {
  shelter:  {name:'Shelter',      icon:'🏠', img:'building21', roof:'roof74', cost:{caps:120,scrap:10,wood:8},  level:1, desc:'Beds for +4 survivors.', pop:4},
  field:    {name:'Reclaimed Field',icon:'🌱',cost:{caps:60,scrap:4}, level:1, desc:'Another plot to grow crops.'},
  coop:     {name:'Animal Pen',   icon:'🐔', img:'building49', roof:'roof82', cost:{caps:150,scrap:12,wood:10}, level:1, desc:'Home for chickens, goats, cows or pigs.'},
  workshop: {name:'Workshop',     icon:'🔨', img:'building1',  roof:'roof81', cost:{caps:200,scrap:25,wood:10}, level:1, desc:'Turn scrap & wood into useful goods.', recipes:['planks','medicine']},
  bakery:   {name:'Bakery',       icon:'🍞', img:'building4',  roof:'roof69', cost:{caps:260,scrap:18,wood:14}, level:2, desc:'Bake bread and pies.', recipes:['bread','pie']},
  waterpump:{name:'Water Pump',   icon:'💧', img:'building124',cost:{caps:180,scrap:20}, level:2, desc:'Produces clean water over time.', recipes:['water']},
  dairy:    {name:'Dairy',        icon:'🧀', img:'building3',  roof:'roof83', cost:{caps:340,scrap:22,wood:16}, level:3, desc:'Milk into cheese.', recipes:['cheese']},
  watchtower:{name:'Watchtower',  icon:'🗼', img:'building85', roof:'roof88', cost:{caps:300,scrap:30,wood:20}, level:3, desc:'+12 defence. Raiders think twice.', defence:12},
  market:   {name:'Trading Post', icon:'🏪', img:'building108',cost:{caps:380,scrap:24,wood:18}, level:4, desc:'Orders pay +25% caps.', market:true},
  textile:  {name:'Textile Hut',  icon:'🧵', img:'building18', roof:'roof90', cost:{caps:420,scrap:26,wood:20}, level:4, desc:'Wool into warm cloth.', recipes:['cloth']},
  kitchen:  {name:'Soup Kitchen', icon:'🍲', img:'building99', roof:'roof76', cost:{caps:520,scrap:30,wood:24}, level:5, desc:'Cook hearty hot meals.', recipes:['meal']},
  clinic:   {name:'Clinic',       icon:'🏥', img:'building125',roof:'roof91', cost:{caps:650,scrap:40,wood:26}, level:6, desc:'Healthier survivors, +8 defence, medicine.', defence:8, recipes:['medicine2']},
  hall:     {name:'Town Hall',    icon:'🏛️', img:'building14', roof:'roof82', cost:{caps:900,scrap:60,wood:40}, level:7, desc:'Heart of the haven. +10 defence, +6 beds.', defence:10, pop:6},
};
const RECIPES = {
  planks:  {name:'Saw Wood',     icon:'🪵', inputs:{}, scrapCost:2, output:{wood:3}, time:60, xp:4},
  medicine:{name:'Herbal Medicine',icon:'💊',inputs:{strawberry:1}, output:{medicine:1}, time:180, xp:8},
  medicine2:{name:'Medicine',    icon:'💊', inputs:{honey:1}, output:{medicine:2}, time:240, xp:10},
  bread:   {name:'Bread',        icon:'🍞', inputs:{wheat:2}, output:{bread:1}, time:120, xp:6},
  pie:     {name:'Pumpkin Pie',  icon:'🥧', inputs:{pumpkin:1,wheat:1}, output:{pie:1}, time:300, xp:12},
  water:   {name:'Pump Water',   icon:'💧', inputs:{}, output:{water:2}, time:90, xp:3},
  cheese:  {name:'Cheese',       icon:'🧀', inputs:{milk:2}, output:{cheese:1}, time:240, xp:10},
  cloth:   {name:'Cloth',        icon:'🧵', inputs:{wool:2}, output:{cloth:1}, time:240, xp:10},
  meal:    {name:'Hot Meal',     icon:'🍲', inputs:{potato:1,carrot:1,bacon:1}, output:{meal:1}, time:300, xp:14},
};
const EXPEDITIONS = [
  {id:'ruins', name:'Collapsed Supermarket', icon:'🏚️', time:120, level:1, desc:'Shelves picked clean… mostly.', rewards:{scrap:[6,14],caps:[15,40],honey:[0,1]}},
  {id:'depot', name:'Old Bus Depot', icon:'🚌', time:300, level:2, desc:'Fuel cans, tyres and forgotten toolboxes.', rewards:{scrap:[14,28],wood:[4,10],caps:[30,70]}},
  {id:'hospital',name:'Abandoned Hospital',icon:'🏥',time:480,level:3,desc:'Careful in there. Medicine is worth it.',rewards:{medicine:[1,3],scrap:[10,22],caps:[50,110]}},
  {id:'mall',  name:'The Dead Mall', icon:'🏬', time:720, level:5, desc:'A whole mall of supplies — and things that shuffle.', rewards:{scrap:[30,60],caps:[120,260],medicine:[1,2],honey:[1,2]}},
];
const QUESTS = [
  {id:'q1', name:'First Harvest', desc:'Harvest any crop', goal:1, track:'harvests', reward:{caps:40}, xp:10},
  {id:'q2', name:'Clear the Rubble', desc:'Clear 2 rubble piles', goal:2, track:'cleared', reward:{caps:60,scrap:10}, xp:15},
  {id:'q3', name:'Egg Collector', desc:'Collect 3 eggs', goal:3, track:'eggs', reward:{caps:70}, xp:15},
  {id:'q4', name:'Good Neighbour', desc:'Fill 2 orders', goal:2, track:'orders', reward:{caps:100}, xp:20},
  {id:'q5', name:'Into the Ruins', desc:'Complete 1 scavenging trip', goal:1, track:'trips', reward:{caps:90,scrap:15}, xp:20},
  {id:'q6', name:'Builder', desc:'Build or repair 2 structures', goal:2, track:'built', reward:{caps:150,wood:10}, xp:30},
  {id:'q7', name:'Bread Winner', desc:'Produce 3 crafted goods', goal:3, track:'crafted', reward:{caps:180}, xp:35},
  {id:'q8', name:'Haven Keeper', desc:'Reach 10 survivors', goal:10, track:'pop', reward:{caps:300,scrap:30}, xp:60},
];
const ORDER_NAMES = ['Mabel','Old Tom','Priya','Des','Wren','Hector','June','Silas','Ada','Marco','Nell','Gus'];
const ORDER_LINES = ['For the road ahead.','The kids are hungry.','Trade you fair, promise.','Winter is coming.','For tonight\'s stew.','You\'re a lifesaver.','Keep the haven strong.','My caravan leaves at dawn.'];
const LEVELS = [0,60,150,300,520,820,1200,1700,2400,3300,4500];
