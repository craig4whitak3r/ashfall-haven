'use strict';
/* Surface runtime errors as a slim banner instead of a silent frozen screen. */
window.addEventListener('error',e=>{
 try{
  let b=document.getElementById('errorBanner');
  if(!b){ b=document.createElement('div'); b.id='errorBanner';
   b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:999;background:#b3382c;color:#fff;'+
    'font:600 12px Nunito,sans-serif;padding:6px 10px;text-align:center';
   document.body.appendChild(b); }
  b.textContent='Something hiccuped: '+((e&&e.message)||'unknown error')+' — tap to dismiss';
  b.onclick=()=>b.remove();
 }catch(_){}
});
/* Ashfall Haven — Phaser 3 isometric town builder.
  Art: original AI-generated hand-painted sprites (see CREDITS.md) + code-drawn crops/icons.
  v3: open spaced-out world (28x22), free placement + movable buildings, minimal on-screen text. */
const TILE_W = 132, TILE_H = 66, WORLD_W = 28, WORLD_H = 22;
const FOOT = {building:[2,2], field:[2,2], pen:[2,2], rubble:[2,2]};
/* Path network — placement is forbidden on these cells, so paths never run under buildings. */
const PATH_CELLS = new Set(), PLAZA_CELLS = new Set(), WATER_CELLS = new Set(), FOREST_CELLS = new Set();
(function buildMap(){
 const add=(set,x,y)=>set.add(x+','+y);
 for(let x=2;x<=25;x++) add(PATH_CELLS,x,11);      // main east-west road
 for(let y=4;y<=19;y++) add(PATH_CELLS,14,y);      // north-south road
 for(let y=11;y<=18;y++) add(PATH_CELLS,11,y);      // farm lane
 for(let x=14;x<=21;x++) add(PATH_CELLS,x,16);      // south-east lane
 for(let x=12;x<=15;x++) for(let y=9;y<=10;y++){ add(PLAZA_CELLS,x,y); PATH_CELLS.delete(x+','+y); }
 for(let x=23;x<=26;x++) for(let y=17;y<=20;y++) if(!((x===23||x===26)&&(y===17||y===20))) add(WATER_CELLS,x,y); // pond
 for(let y=1;y<=6;y++){ add(WATER_CELLS,26,y); if(y>2) add(WATER_CELLS,25,y); } // river, north-east
 for(let x=0;x<WORLD_W;x++){ add(FOREST_CELLS,x,0); add(FOREST_CELLS,x,WORLD_H-1); }
 for(let y=0;y<WORLD_H;y++){ add(FOREST_CELLS,0,y); add(FOREST_CELLS,WORLD_W-1,y); }
 [[1,2],[2,1],[1,5],[3,2],[22,1],[23,2],[1,13],[1,18],[6,20],[17,20],[21,19],[24,14],[2,20],[19,2],[9,1],[16,1]]
  .forEach(([x,y])=>add(FOREST_CELLS,x,y));
})();
const BLOCKED = new Set([...PATH_CELLS,...PLAZA_CELLS,...WATER_CELLS,...FOREST_CELLS]);
const cellKey=(x,y)=>x+','+y;
function lotFoot(lot){ return FOOT[lot.type]||[2,2]; }
function placementValid(x,y,w,h,ignoreId){
 if(x<1||y<1||x+w>WORLD_W-1||y+h>WORLD_H-1) return false;
 for(let cx=x;cx<x+w;cx++) for(let cy=y;cy<y+h;cy++) if(BLOCKED.has(cellKey(cx,cy))) return false;
 return !S.lots.some(l=>{ if(l.id===ignoreId) return false; const [lw,lh]=lotFoot(l);
  return x<l.x+lw && x+w>l.x && y<l.y+lh && y+h>l.y; });
}
function findFreeSpot(w,h,ignoreId){
 for(let r=0;r<16;r++) for(let y=2;y<WORLD_H-3;y++) for(let x=2;x<WORLD_W-3;x++){
  if(Math.abs(x-13)+Math.abs(y-10)!==r) continue;
  if(placementValid(x,y,w,h,ignoreId)) return {x,y};
 }
 return null;
}
const SAVE_KEY = 'ashfall-haven-save-v1';
const $ = id => document.getElementById(id);
const now = () => Date.now();
const rand = (a,b) => Math.floor(a + Math.random()*(b-a+1));
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const fmtTime = s => { s=Math.max(0,Math.ceil(s)); if(s<60) return s+'s'; const m=Math.floor(s/60); if(m<60) return m+'m '+(s%60)+'s'; return Math.floor(m/60)+'h '+(m%60)+'m'; };
const itemName = id => (ITEMS[id]||{}).name || id;
const svgIcon=(name,cls='')=>`<svg class="ic ${cls}"><use href="#i-${name}"/></svg>`;
const ITEM_SVG={wheat:'leaf',corn:'leaf',carrot:'leaf',potato:'leaf',pumpkin:'leaf',tomato:'leaf',strawberry:'leaf',
 egg:'basket',milk:'basket',wool:'basket',bacon:'bread',bread:'bread',cheese:'bread',cloth:'basket',meal:'bread',
 pie:'bread',honey:'basket',medicine:'shield',water:'leaf',wood:'hammer',scrap:'gear',caps:'coin'};
const itemIcon = id => svgIcon(ITEM_SVG[id]||'basket');

function defaultState(){
 const lots = [];
 const add=(x,y,type,extra={})=>lots.push(Object.assign({id:'lot'+lots.length,x,y,type},extra));
 // Spaced-out starting haven on the open map — farm in its own meadow, off every path.
 add(12,7,'building',{kind:'hall',queue:[],ruined:false});
 add(8,7,'building',{kind:'shelter',queue:[],ruined:false});
 add(17,7,'building',{kind:'workshop',queue:[],ruined:false});
 add(17,13,'building',{kind:'bakery',queue:[],ruined:true});
 add(20,9,'building',{kind:'waterpump',queue:[],ruined:true});
 add(21,14,'building',{kind:'watchtower',queue:[],ruined:true});
 add(12,13,'building',{kind:'market',queue:[],ruined:true});
 add(3,4,'pen',{animal:'chicken',count:3,readyAt:0});
 add(6,4,'pen',{animal:null,count:0,readyAt:0});
 [[2,14],[5,14],[2,17],[5,17],[8,14],[8,17]].forEach(([x,y])=>add(x,y,'field',{crop:null,readyAt:0}));
 [[20,4],[23,12],[4,12],[16,18]].forEach(([x,y])=>add(x,y,'rubble',{}));
 return {
  version:1, mapV:3, caps:350, xp:0, pop:6, barnCap:140,
  inv:{wheat:6,corn:3,wood:14,scrap:26,egg:2,bread:2,water:3,honey:1},
  lots, orders:[], expedition:null, nextRaid:now()+12*60*1000, raidCount:0,
  lastFed:now(), questsClaimed:[], stats:{harvests:0,cleared:0,eggs:0,orders:0,trips:0,built:0,crafted:0},
  sound:true, started:now()
 };
}
let S;
try { S = JSON.parse(localStorage.getItem(SAVE_KEY)) || defaultState(); }
catch(e){ S = defaultState(); }
if(!S || S.version!==1 || !Array.isArray(S.lots)) S = defaultState();
(function sanitize(){
 const d=defaultState();
 ['caps','xp','pop','barnCap','nextRaid','raidCount','lastFed'].forEach(k=>{ if(!Number.isFinite(S[k])) S[k]=d[k]; });
 if(!S.inv||typeof S.inv!=='object') S.inv=d.inv;
 if(!S.stats||typeof S.stats!=='object') S.stats=d.stats;
 Object.keys(d.stats).forEach(k=>{ if(!Number.isFinite(S.stats[k])) S.stats[k]=0; });
 if(!Array.isArray(S.orders)) S.orders=[];
 if(!Array.isArray(S.questsClaimed)) S.questsClaimed=[];
 S.lots=S.lots.filter(l=>l&&['building','field','pen','rubble','empty'].includes(l.type)
  &&Number.isFinite(l.x)&&Number.isFinite(l.y)
  &&(l.type!=='building'||BUILDINGS[l.kind])
  &&(l.type!=='field'||!l.crop||CROPS[l.crop])
  &&(l.type!=='pen'||!l.animal||ANIMALS[l.animal]));
 S.lots.forEach((l,i)=>{ if(!l.id) l.id='lot-fix'+i;
  if(l.type==='building'&&!Array.isArray(l.queue)) l.queue=[];
  if(l.queue) l.queue=l.queue.filter(q=>q&&RECIPES[q.recipe]&&Number.isFinite(q.readyAt));
  if(!Number.isFinite(l.readyAt)) l.readyAt=0; });
})();
if(S.mapV!==3){
 /* Migrate a v2 save: keep every building/field/pen/rubble and its state,
   drop the old fixed empty lots, and spread everything over the open map. */
 const slots={hall:[12,7],shelter:[8,7],workshop:[17,7],bakery:[17,13],waterpump:[20,9],
  watchtower:[21,14],market:[12,13]};
 const penSlots=[[3,4],[6,4],[3,7],[6,7]];
 const fieldSlots=[[2,14],[5,14],[2,17],[5,17],[8,14],[8,17],[2,8],[5,8]];
 const rubbleSlots=[[20,4],[23,12],[4,12],[16,18]];
 S.lots=S.lots.filter(l=>l.type!=='empty');
 const placed=[];
 const overlaps=(x,y)=>placed.some(p=>x<p.x+2&&x+2>p.x&&y<p.y+2&&y+2>p.y);
 const freeAt=(x,y)=>x>=1&&y>=1&&x+2<=WORLD_W-1&&y+2<=WORLD_H-1&&
  ![0,1].some(dx=>[0,1].some(dy=>BLOCKED.has(cellKey(x+dx,y+dy))))&&!overlaps(x,y);
 S.lots.forEach(lot=>{
  let slot=null;
  if(lot.type==='building'&&slots[lot.kind]&&freeAt(...slots[lot.kind])) slot=slots[lot.kind];
  else if(lot.type==='pen') slot=penSlots.find(p=>freeAt(...p));
  else if(lot.type==='field') slot=fieldSlots.find(p=>freeAt(...p));
  else if(lot.type==='rubble') slot=rubbleSlots.find(p=>freeAt(...p));
  if(!slot){ const cand=[]; for(let y=2;y<WORLD_H-3;y++) for(let x=2;x<WORLD_W-3;x++)
   if(freeAt(x,y)) cand.push([Math.abs(x-13)+Math.abs(y-10),x,y]);
   cand.sort((a,b)=>a[0]-b[0]); if(cand.length) slot=[cand[0][1],cand[0][2]]; }
  if(slot){ lot.x=slot[0]; lot.y=slot[1]; placed.push({x:slot[0],y:slot[1]}); }
  delete lot._readyShown;
 });
 S.mapV=3; delete S.showLabels;
}
function save(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }catch(e){} }
function level(){ let l=1; LEVELS.forEach((need,i)=>{ if(S.xp>=need) l=i+1; }); return l; }
function xpNext(){ const l=level(); return LEVELS[l] ?? null; }
function popCap(){ return 6 + S.lots.filter(l=>l.type==='building'&&!l.ruined).reduce((a,l)=>a+((BUILDINGS[l.kind]||{}).pop||0),0); }
function defence(){ return 4 + S.lots.filter(l=>l.type==='building'&&!l.ruined).reduce((a,l)=>a+((BUILDINGS[l.kind]||{}).defence||0),0) + Math.floor(S.pop/3); }
function foodTotal(){ return Object.entries(S.inv).reduce((a,[id,n])=>a+(ITEMS[id]?ITEMS[id].food*n:0),0); }
function barnUsed(){ return Object.values(S.inv).reduce((a,n)=>a+n,0); }
function addItem(id,n){ S.inv[id]=(S.inv[id]||0)+n; if(S.inv[id]<=0) delete S.inv[id]; }
function hasItems(cost){ return Object.entries(cost).every(([id,n])=> id==='caps' ? S.caps>=n : (S.inv[id]||0)>=n); }
function payCost(cost){ Object.entries(cost).forEach(([id,n])=>{ if(id==='caps') S.caps-=n; else addItem(id,-n); }); }
function costHtml(cost){
 return Object.entries(cost).map(([id,n])=>{
  const have = id==='caps'?S.caps:(S.inv[id]||0);
  const label = id==='caps'?svgIcon('coin','gold')+' '+n:itemIcon(id)+' '+n+' '+itemName(id);
  return `<span class="${have<n?'lack':''}">${label}</span>`;
 }).join(' · ');
}
function gainXp(n){
 const before=level(); S.xp+=n; const after=level();
 if(after>before){ const reward=60*after; S.caps+=reward; toast(`Level ${after}! +${reward} caps. New buildings & crops unlocked!`,'good'); sfx('level'); if(window.__scene) window.__scene.celebrate(); }
}
let audioCtx=null;
function sfx(kind){
 if(!S.sound) return;
 try{
  audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
  const notes={tap:[520],coin:[880,1320],harvest:[660,880,1100],build:[392,523,659],level:[523,659,784,1046],bad:[220,185]}[kind]||[520];
  notes.forEach((f,i)=>{
   const o=audioCtx.createOscillator(), g=audioCtx.createGain();
   o.type='sine'; o.frequency.value=f;
   g.gain.setValueAtTime(.12,audioCtx.currentTime+i*.09);
   g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+i*.09+.22);
   o.connect(g).connect(audioCtx.destination); o.start(audioCtx.currentTime+i*.09); o.stop(audioCtx.currentTime+i*.09+.25);
  });
 }catch(e){}
}
function toast(msg,cls=''){
 const t=document.createElement('div'); t.className='toast '+cls;
 t.textContent=msg.replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu,'').replace(/^\s+/,'');
 $('toastWrap').appendChild(t);
 setTimeout(()=>{ t.style.opacity='0'; t.style.transition='opacity .4s'; setTimeout(()=>t.remove(),420); },3400);
 while($('toastWrap').children.length>3) $('toastWrap').firstChild.remove();
}
function refreshHud(){
 $('resCaps').textContent=S.caps; $('resScrap').textContent=S.inv.scrap||0;
 $('resFood').textContent=foodTotal(); $('resPop').textContent=S.pop+'/'+popCap();
 $('levelBadge').textContent=level();
 const cur=LEVELS[level()-1]||0, next=xpNext();
 $('xpBar').style.width=(next?clamp((S.xp-cur)/(next-cur)*100,0,100):100)+'%';
 $('soundUse').setAttribute('href',S.sound?'#i-sound':'#i-mute');
 const canOrder=S.orders.some(o=>hasItems(o.want));
 $('ordersBadge').classList.toggle('hidden',!canOrder);
 $('scavBadge').classList.toggle('hidden',!(S.expedition&&S.expedition.readyAt<=now()));
 $('questBadge').classList.toggle('hidden',!QUESTS.some(q=>!S.questsClaimed.includes(q.id)&&questProgress(q)>=q.goal));
 updateHint(); updateRaidBanner();
}
function lotReady(l){ return !!(l.readyAt&&l.readyAt<=now()); }
function questProgress(q){ return q.track==='pop'?S.pop:(S.stats[q.track]||0); }
let hintDismissed=false;
function updateHint(){
 const h=$('hint'); let msg='';
 if(placement) msg=placement.mode==='move'?'Drag to move — green means it fits':'Drag to position — green means it fits';
 else if(S.stats.harvests===0 && !S.lots.some(l=>l.type==='field'&&l.crop)) msg='Tap a field in the farm meadow and plant wheat';
 else if(S.lots.some(l=>l.type==='field'&&l.crop&&l.readyAt<=now())) msg='A crop is ready — tap the field to harvest';
 else if(S.stats.harvests>0 && S.stats.eggs===0 && S.lots.some(l=>l.type==='pen'&&l.animal&&!l.readyAt)) msg='Tap the chicken pen and feed them wheat';
 else if(S.stats.orders===0 && S.orders.some(o=>hasItems(o.want))) msg='An order can be filled — open Orders';
 else if(S.stats.cleared===0) msg='Tap a rubble pile to clear it for scrap';
 if(msg&&!hintDismissed){ $('hintText').textContent=msg; h.classList.remove('hidden'); }
 else h.classList.add('hidden');
}
function updateRaidBanner(){
 const b=$('raidBanner'); const left=S.nextRaid-now();
 if(left<10*60*1000){ b.textContent=`Raiders in ${fmtTime(left/1000)} · defence ${defence()}`; b.classList.remove('hidden'); }
 else b.classList.add('hidden');
}

/* ---------- code-drawn textures (crops, trees, props) ---------- */
function makeCanvas(scene,key,w,h,draw){
 const c=document.createElement('canvas'); c.width=w; c.height=h;
 draw(c.getContext('2d'),w,h); scene.textures.addCanvas(key,c);
}
function blob(ctx,x,y,r,color){ ctx.fillStyle=color; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); }
function generateTextures(scene){
 makeCanvas(scene,'shadow',160,80,(c)=>{ const g=c.createRadialGradient(80,40,4,80,40,76); g.addColorStop(0,'rgba(20,12,5,.42)'); g.addColorStop(1,'rgba(20,12,5,0)'); c.fillStyle=g; c.beginPath(); c.ellipse(80,40,78,36,0,0,7); c.fill(); });
 makeCanvas(scene,'ashdot',16,16,(c)=>{ const g=c.createRadialGradient(8,8,1,8,8,8); g.addColorStop(0,'rgba(255,244,220,.95)'); g.addColorStop(1,'rgba(255,244,220,0)'); c.fillStyle=g; c.fillRect(0,0,16,16); });
 makeCanvas(scene,'smoke',72,72,(c)=>{ for(let i=0;i<7;i++) blob(c,20+Math.random()*32,20+Math.random()*32,12+Math.random()*14,'rgba(235,230,222,.20)'); });
 makeCanvas(scene,'fog',520,220,(c)=>{ for(let i=0;i<26;i++){ const x=40+Math.random()*440,y=70+Math.random()*90,r=44+Math.random()*80; const g=c.createRadialGradient(x,y,2,x,y,r); g.addColorStop(0,'rgba(240,232,216,.16)'); g.addColorStop(1,'rgba(240,232,216,0)'); c.fillStyle=g; c.beginPath(); c.arc(x,y,r,0,7); c.fill(); } });
 // Crops: 3 growth stages each, drawn as rows of plants
 Object.entries(CROPS).forEach(([id,crop])=>{
  [0,1,2].forEach(stage=>{
   makeCanvas(scene,`crop-${id}-${stage}`,220,150,(c)=>{
    const col='#'+crop.color.toString(16).padStart(6,'0');
    for(let row=0;row<3;row++) for(let i=0;i<6;i++){
     const x=34+i*31+(row%2)*12, y=58+row*34, h=[22,44,68][stage]+((i*7+row*3)%9);
     c.strokeStyle='#4c7d2e'; c.lineWidth=4; c.lineCap='round';
     c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x-3,y-h*.6,x,y-h); c.stroke();
     c.fillStyle='#5da244';
     c.beginPath(); c.ellipse(x-9,y-h*.55,11,5,-.7,0,7); c.fill();
     c.beginPath(); c.ellipse(x+9,y-h*.7,11,5,.7,0,7); c.fill();
     if(stage===2){
      if(id==='wheat'||id==='corn'){ c.strokeStyle=col; c.lineWidth=3;
       for(let k=0;k<5;k++){ c.beginPath(); c.moveTo(x,y-h); c.lineTo(x-9+k*4.5,y-h-15); c.stroke(); }
       blob(c,x,y-h-4,7,col);
      } else if(id==='carrot'){ blob(c,x,y-4,8,col); c.fillStyle='#3e7d32'; c.beginPath(); c.ellipse(x,y-14,10,6,0,0,7); c.fill(); }
      else if(id==='potato'){ blob(c,x-6,y-3,8,'#c9a06a'); blob(c,x+7,y-2,7,'#b98a56'); }
      else { blob(c,x,y-h+4,id==='pumpkin'?13:9,col); blob(c,x-4,y-h,id==='pumpkin'?5:3.5,'rgba(255,255,255,.5)'); }
     } else if(stage===1 && id!=='wheat'){ blob(c,x,y-h+3,5,col); }
    }
   });
  });
 });
 /* Crisp drawn status icons (no emoji): white glyphs on transparent, tinted by badge */
 const icon=(key,draw)=>makeCanvas(scene,key,96,96,c=>{ c.strokeStyle='#fff'; c.fillStyle='#fff';
  c.lineWidth=9; c.lineCap='round'; c.lineJoin='round'; draw(c); });
 icon('ic-check',c=>{ c.lineWidth=13; c.beginPath(); c.moveTo(20,52); c.lineTo(40,72); c.lineTo(78,26); c.stroke(); });
 icon('ic-hammer',c=>{ c.beginPath(); c.moveTo(58,16); c.quadraticCurveTo(84,22,80,46); c.lineTo(64,34); c.lineTo(52,46); c.lineTo(42,36); c.lineTo(54,24); c.closePath(); c.fill();
  c.lineWidth=11; c.beginPath(); c.moveTo(46,50); c.lineTo(22,76); c.stroke(); });
 icon('ic-leaf',c=>{ c.beginPath(); c.moveTo(24,76); c.quadraticCurveTo(24,34,76,22); c.quadraticCurveTo(78,66,38,76); c.closePath(); c.fill();
  c.strokeStyle='rgba(0,0,0,.22)'; c.lineWidth=5; c.beginPath(); c.moveTo(28,72); c.quadraticCurveTo(44,52,66,36); c.stroke(); });
 icon('ic-bowl',c=>{ c.beginPath(); c.arc(48,46,30,0.15*Math.PI,0.85*Math.PI); c.closePath(); c.fill();
  c.fillRect(14,38,68,8); c.beginPath(); c.arc(38,30,7,0,7); c.arc(56,27,8,0,7); c.fill(); });
 icon('ic-gift',c=>{ c.fillRect(20,42,56,38); c.fillRect(15,30,66,14); c.fillRect(43,30,10,50);
  c.beginPath(); c.arc(36,24,10,0,7); c.arc(60,24,10,0,7); c.stroke(); });
 icon('ic-pick',c=>{ c.lineWidth=10; c.beginPath(); c.moveTo(16,34); c.quadraticCurveTo(48,8,82,30); c.stroke();
  c.beginPath(); c.moveTo(50,24); c.lineTo(38,80); c.stroke(); });
 icon('ic-paw',c=>{ c.beginPath(); c.ellipse(48,64,19,15,0,0,7); c.fill();
  [[24,42],[40,32],[58,32],[73,43]].forEach(([x,y])=>{ c.beginPath(); c.ellipse(x,y,8,11,0,0,7); c.fill(); }); });
 icon('ic-plus',c=>{ c.lineWidth=14; c.beginPath(); c.moveTo(48,22); c.lineTo(48,74); c.moveTo(22,48); c.lineTo(74,48); c.stroke(); });
 makeCanvas(scene,'sprout',120,80,(c)=>{ for(let i=0;i<8;i++){ const x=18+i*13,y=58-(i%3)*8; c.strokeStyle='#5da244'; c.lineWidth=3.5; c.beginPath(); c.moveTo(x,y); c.lineTo(x,y-18); c.stroke(); c.fillStyle='#74bd4e'; c.beginPath(); c.ellipse(x-6,y-20,8,4,-.7,0,7); c.fill(); c.beginPath(); c.ellipse(x+6,y-23,8,4,.7,0,7); c.fill(); } });
}

/* ---------- Phaser scene ---------- */
let placement=null;
let selectedLotId=null;
const iso=(x,y)=>({x:(x-y)*(TILE_W/2), y:(x+y)*(TILE_H/2)});
class HavenScene extends Phaser.Scene{
 constructor(){ super('haven'); this.lotViews=new Map(); this.overlayViews=new Map(); this.dragging=false; }
 preload(){
  // Phaser's loader rejects data: URIs, so decode each embedded sprite to a Blob URL.
  const blobUrl=uri=>{ const comma=uri.indexOf(','), mime=uri.slice(5,uri.indexOf(';')), bin=atob(uri.slice(comma+1));
   const bytes=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
   return URL.createObjectURL(new Blob([bytes],{type:mime})); };
  Object.keys(window.ASSETS||{}).forEach(key=>{ try{ this.load.image(key,blobUrl(window.ASSETS[key])); }
   catch(err){ console.warn('asset decode failed',key,err); } });
  this.load.on('progress',p=>{ $('loadingFill').style.width=(5+p*95)+'%'; });
  this.load.on('loaderror',f=>console.warn('asset failed',f.key));
 }
 create(){
  window.__scene=this;
  generateTextures(this);
  this.drawTerrain();
  try{ this.drawDecor(); }catch(err){ console.warn('decor failed',err); }
  this.refreshLots();
  try{ this.spawnWanderers(); this.atmosphere(); }catch(err){ console.warn('ambient failed',err); }
  const cam=this.cameras.main;
  cam.setBackgroundColor('#9cc47e');
  const tl=iso(-2,0), br=iso(WORLD_W,0), bt=iso(0,WORLD_H), bb=iso(WORLD_W,WORLD_H);
  cam.setBounds(Math.min(tl.x,bt.x)-260,-420,Math.abs(br.x-tl.x)+520,bb.y+760);
  const c=iso(13.5,10.5); cam.centerOn(c.x,c.y);
  cam.setZoom(innerWidth<520?0.58:0.85);
  this.setupInput();
  $('loading').style.display='none';
  refreshHud(); ensureOrders(); save();
  this.time.addEvent({delay:1000,loop:true,callback:()=>this.tick()});
  if(S.stats.harvests===0) setTimeout(()=>toast('Welcome to Ashfall Haven — rebuild the town, feed your people, keep raiders out.'),600);
 }
 terrainAt(x,y){
  const k=cellKey(x,y);
  if(WATER_CELLS.has(k)) return 'tile-water';
  if(PLAZA_CELLS.has(k)) return 'tile-plaza';
  if(PATH_CELLS.has(k)) return 'tile-path';
  return 'tile-grass';
 }
 drawTerrain(){
  const g=this.add.graphics().setDepth(-100);
  g.fillGradientStyle(0xc4e2ee,0xc4e2ee,0x8fbf6d,0x74a856,1); g.fillRect(-2400,-1100,4800,3400);
  g.fillStyle(0x7fb069,.5); g.fillEllipse(-900,-420,1700,560); g.fillEllipse(950,-460,1800,600);
  g.fillStyle(0x95c47a,.6); g.fillEllipse(0,-330,2100,540);
  const c=iso(WORLD_W/2,WORLD_H/2);
  g.fillStyle(0x86b95e,1); g.fillEllipse(c.x,c.y+80,2650,1500);
  for(let y=0;y<WORLD_H;y++) for(let x=0;x<WORLD_W;x++){
   const p=iso(x,y), key=this.terrainAt(x,y);
   const t=this.add.image(p.x,p.y,key).setOrigin(.5,0).setDepth(x+y);
   const ts=key==='tile-grass'?1.18:1.07; t.setDisplaySize(TILE_W*ts,TILE_H*ts);
   if(key==='tile-grass'){
    if((x+y)%2===0) t.setFlipX(true);
    t.setTint([0xffffff,0xf8ffe9,0xf1fad9,0xffffff,0xf5fbe2][(x*3+y*7)%5]);
   }
   if(key==='tile-water') this.tweens.add({targets:t,alpha:.88,duration:1900+((x+y)%5)*260,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
  }
  const wash=this.add.graphics().setDepth(55);
  [[6,6,900,420,0xbfe39a],[20,7,980,460,0xa8d98a],[8,16,1020,480,0xc6e8a4],[19,15,900,430,0xb2dc92],[13,11,1100,520,0xd2efb2]]
   .forEach(([x,y,w,h,col])=>{ const p=iso(x,y); wash.fillStyle(col,.16); wash.fillEllipse(p.x,p.y+40,w,h); });
  // sparse meadow detail, kept away from paths and plots
  const dg=this.add.graphics().setDepth(60);
  for(let i=0;i<150;i++){
   const x=1+Math.random()*(WORLD_W-2), y=1+Math.random()*(WORLD_H-2), p=iso(x,y);
   if(this.terrainAt(Math.floor(x),Math.floor(y))!=='tile-grass') continue;
   if(S.lots.some(l=>x>=l.x-.4&&x<l.x+2.4&&y>=l.y-.4&&y<l.y+2.4)) continue;
   if(Math.random()<.5){ dg.fillStyle([0xffd23a,0xff8fb3,0xffffff][i%3],.95); dg.fillCircle(p.x,p.y+30,3); }
   else { dg.lineStyle(2.6,0x4e8f35,.85); dg.lineBetween(p.x,p.y+36,p.x-4,p.y+24); dg.lineBetween(p.x+4,p.y+36,p.x+9,p.y+25); }
  }
 }
 drawDecor(){
  // forest edges + scattered trees/bushes on blocked cells, so placement never collides visually
  const keys=['tree-painted','pine-painted','tree-painted','bush','pine-painted','deadtree-painted'];
  let i=0;
  FOREST_CELLS.forEach(k=>{
   const [x,y]=k.split(',').map(Number);
   if((x+y)%2===1 && x>0 && y>0 && x<WORLD_W-1 && y<WORLD_H-1) return;
   const p=iso(x,y), key=keys[(x*5+y*3)%keys.length];
   const h=key==='bush'?105:185+((x*7+y*11)%40);
   this.add.image(p.x,p.y+60,'shadow').setDisplaySize(h*.9,h*.4).setAlpha(.5).setDepth(80+x+y);
   const s=this.add.image(p.x,p.y+64,key).setOrigin(.5,1).setDepth(81+x+y);
   s.setDisplaySize(h*(s.width/s.height),h); i++;
  });
  const props=[[12,9,'lamp-painted',118],[15,10,'lamp-painted',118],[16,10,'crates',84],[11,12,'hay',78],
   [18,11,'bush',80],[7,11,'lamp-painted',118],[14,5,'lamp-painted',118],[10,16,'fence-painted',84],[19,15,'crates',80]];
  props.forEach(([x,y,key,h])=>{ const p=iso(x,y);
   this.add.image(p.x+34,p.y+62,'shadow').setDisplaySize(84,38).setAlpha(.45).setDepth(90+x+y);
   const s=this.add.image(p.x+34,p.y+64,key).setOrigin(.5,1).setDepth(91+x+y);
   s.setDisplaySize(h*(s.width/s.height),h); });
  const tp=iso(23,8);
  this.add.image(tp.x,tp.y+62,'shadow').setDisplaySize(190,72).setAlpha(.55).setDepth(112);
  const truck=this.add.image(tp.x,tp.y+64,'truck').setOrigin(.5,1).setDepth(113);
  truck.setDisplaySize(190,190*(truck.height/truck.width));
 }
 lotCenter(lot){ return iso(lot.x+0.5,lot.y+0.5); }
 lotDepth(lot){ return 200+(lot.x+lot.y)*2; }
 refreshLots(){ S.lots.forEach(lot=>this.renderLot(lot)); }
 footprintPoints(lot,pad=0){
  const [w,h]=lotFoot(lot), c=this.lotCenter(lot);
  return [iso(lot.x,lot.y),iso(lot.x+w,lot.y),iso(lot.x+w,lot.y+h),iso(lot.x,lot.y+h)]
   .map(p=>({x:p.x-c.x,y:p.y-c.y+33}));
 }
 plotPad(cont,lot){
  if(lot.type==='field') return;
  const g=this.add.graphics(), pts=this.footprintPoints(lot);
  g.fillStyle(0xd9c48f,lot.type==='rubble'?.35:.42);
  g.beginPath(); g.moveTo(pts[0].x,pts[0].y); pts.slice(1).forEach(p=>g.lineTo(p.x,p.y)); g.closePath();
  g.fillPath(); cont.add(g);
 }
 selectionRing(cont,lot){
  const g=this.add.graphics(), pts=this.footprintPoints(lot);
  g.lineStyle(5,0xffd23a,.95);
  g.beginPath(); g.moveTo(pts[0].x,pts[0].y-3); pts.slice(1).forEach(p=>g.lineTo(p.x,p.y)); g.closePath(); g.strokePath();
  cont.add(g);
  this.tweens.add({targets:g,alpha:.45,duration:560,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
 }
 renderLot(lot){
  try{ this.renderLotInner(lot); }
  catch(err){ console.warn('renderLot failed',lot&&lot.id,err); }
 }
 renderLotInner(lot){
  const killView=v=>{ if(!v) return;
   try{ (v.list||[]).forEach(c=>this.tweens.killTweensOf(c)); this.tweens.killTweensOf(v); }catch(_){}
   v.destroy(); };
  killView(this.lotViews.get(lot.id));
  killView(this.overlayViews.get(lot.id));
  const p=this.lotCenter(lot);
  const cont=this.add.container(p.x,p.y).setDepth(this.lotDepth(lot));
  const overlay=this.add.container(p.x,p.y).setDepth(700+(lot.x+lot.y));
  this.overlayViews.set(lot.id,overlay);
  this.plotPad(cont,lot);
  cont.add(this.add.image(0,88,'shadow').setDisplaySize(250,104).setAlpha(.7));
  if(lot.type!=='field'){ const tg=this.add.graphics();
   for(let i=0;i<14;i++){ const tx=-105+((i*37+lot.x*13)%210), ty=78+((i*17+lot.y*7)%26);
    tg.lineStyle(3,0x4e9a3a,.9); tg.lineBetween(tx,ty,tx-4,ty-11); tg.lineBetween(tx+4,ty,tx+8,ty-10);
    if(i%4===0){ tg.fillStyle([0xffd23a,0xff8fb3,0xffffff][i%3],1); tg.fillCircle(tx+2,ty-12,3.4); } }
   cont.add(tg); }
  const addImg=(key,x,y,w,h,originY=1)=>{ const im=this.add.image(x,y,key).setOrigin(.5,originY);
   if(w) im.setDisplaySize(w,h||w*(im.height/im.width)); cont.add(im); return im; };
  const addH=(key,x,y,h)=>{ const im=this.add.image(x,y,key).setOrigin(.5,1);
   im.setDisplaySize(h*(im.width/im.height),h); cont.add(im); return im; };
  let name='';
  if(lot.type==='rubble'){
   addImg('rubble-painted',0,92,225); name='Rubble';
   this.makeStatus(overlay,{icon:'ic-pick',attention:true});
  } else if(lot.type==='field'){
   const soil=addImg('tile-soil',0,-33,TILE_W*2.02,TILE_H*2.02,0);
   name='Field';
   if(lot.crop){
    const crop=CROPS[lot.crop], total=crop.time*1000, left=lot.readyAt-now();
    const stage=left<=0?2:(left<total*.45?1:0);
    const painted={wheat:'crop-wheat-painted',corn:'crop-corn-painted',pumpkin:'crop-pumpkin-painted',strawberry:'crop-strawberry-painted'}[lot.crop];
    let im;
    if(painted){ im=addH(painted,0,92,[84,120,158][stage]);
     if(stage<2) addImg('sprout',0,86,140,94).setAlpha(.9); }
    else im=addImg(`crop-${lot.crop}-${stage}`,0,92,252,172);
    this.tweens.add({targets:im,angle:.7,duration:1800+lot.x*80,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    name=crop.name;
    if(left<=0) this.makeStatus(overlay,{icon:'ic-check',ready:true});
    else this.makeStatus(overlay,{icon:'ic-leaf',frac:1-left/total});
   } else {
    addImg('sprout',0,84,140,94).setAlpha(.65);
    this.makeStatus(overlay,{icon:'ic-leaf',attention:true});
   }
  } else if(lot.type==='pen'){
   addImg('b-coop',0,94,248); name='Animal pen';
   if(lot.animal){
    const a=ANIMALS[lot.animal]; name=a.name;
    const spots=[[-54,98],[-18,106],[20,104],[54,96]];
    for(let i=0;i<Math.min(lot.count,4);i++){
     const im=addH(a.img,spots[i][0],spots[i][1],lot.animal==='chicken'?46:56);
     if(i%2) im.setFlipX(true);
     this.tweens.add({targets:im,y:im.y-3,duration:660+i*140,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    }
    if(lot.readyAt&&lot.readyAt<=now()) this.makeStatus(overlay,{icon:'ic-check',ready:true});
    else if(lot.readyAt) this.makeStatus(overlay,{icon:'ic-bowl',frac:1-(lot.readyAt-now())/(a.time*1000)});
    else this.makeStatus(overlay,{icon:'ic-bowl',attention:true});
   } else this.makeStatus(overlay,{icon:'ic-paw',attention:true});
  } else if(lot.type==='building'){
   const b=BUILDINGS[lot.kind]; name=b.name;
   const heights={shelter:188,workshop:188,bakery:192,dairy:196,watchtower:248,market:180,textile:184,kitchen:190,clinic:186,hall:218,waterpump:198,coop:188};
   if(lot.ruined){
    name='Ruined '+b.name;
    if(lot.kind==='bakery') addH('ruin-bakery',0,92,190);
    else if(['waterpump','watchtower','market'].includes(lot.kind)){
     addH(b.img,0,92,heights[lot.kind]||188).setTint(0x9a8f80);
     addImg('rubble-painted',-48,96,130);
    } else addH('ruin-house',0,92,190);
    this.makeStatus(overlay,{icon:'ic-hammer',attention:true});
   } else {
    addH(b.img,0,92,heights[lot.kind]||188);
    const queue=lot.queue||[];
    const ready=queue.filter(q=>q.readyAt<=now());
    const working=queue.filter(q=>q.readyAt>now()).sort((a,b2)=>a.readyAt-b2.readyAt)[0];
    if(ready.length) this.makeStatus(overlay,{icon:'ic-gift',ready:true});
    else if(working) this.makeStatus(overlay,{icon:'ic-hammer',frac:1-(working.readyAt-now())/(RECIPES[working.recipe].time*1000)});
    if(['bakery','workshop','kitchen','shelter','hall'].includes(lot.kind)) this.smoke(cont,38,-158);
   }
  }
  if(selectedLotId===lot.id){
   this.selectionRing(cont,lot);
   const txt=this.add.text(0,-196,name,{fontFamily:'Nunito',fontSize:'17px',fontStyle:'bold',color:'#fff7e8',
    backgroundColor:'rgba(43,32,20,.85)',padding:{x:11,y:5}}).setOrigin(.5,1);
   overlay.add(txt);
  }
  const zone=this.add.zone(0,0,230,250).setInteractive({useHandCursor:true});
  zone.on('pointerdown',pointer=>{ this.downLot=lot; this.downAt={x:pointer.x,y:pointer.y};
   this.longPress=this.time.delayedCall(550,()=>{
    if(this.downLot===lot&&!this.dragging&&lot.type!=='rubble'&&!placement){ startMove(lot); this.downLot=null; }
   }); });
  cont.add(zone);
  this.lotViews.set(lot.id,cont);
  return cont;
 }
 /* Small crisp status badge: icon + optional progress ring. No text. */
 makeStatus(cont,{icon,frac=null,ready=false,attention=false}){
  const x=86,y=-128,r=19;
  const ring=this.add.graphics();
  ring.fillStyle(ready?0x55a832:attention?0xf2a81d:0xfff6df,1);
  ring.lineStyle(3.5,0xffffff,1);
  ring.fillCircle(x,y,r); ring.strokeCircle(x,y,r);
  if(frac!==null){
   ring.lineStyle(5,0x55a832,1);
   ring.beginPath(); ring.arc(x,y,r+3.5,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(frac,0,1),false); ring.strokePath();
  }
  const t=this.add.image(x,y,icon).setDisplaySize(25,25);
  if(!ready&&!attention) t.setTint(0x8a5a1d);
  cont.add([ring,t]);
  if(ready) this.tweens.add({targets:[ring,t],y:'-=8',duration:560,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
  return ring;
 }
 smoke(cont,x,y){
  const emitter=this.add.particles(x,y,'smoke',{speed:{min:5,max:13},angle:{min:248,max:292},
   scale:{start:.3,end:.95},alpha:{start:.3,end:0},lifespan:3200,frequency:750,blendMode:'NORMAL'});
  cont.add(emitter);
 }
 spawnWanderers(){
  if(this.wanderers) this.wanderers.forEach(w=>w.destroy());
  this.wanderers=[];
  const keys=['person-wren','person-des','person-mabel','person-marco'];
  for(let i=0;i<5;i++){
   const p=iso(12+i,11);
   const s=this.add.image(p.x,p.y+40,keys[i%4]).setOrigin(.5,1).setDepth(400);
   s.setDisplaySize(66*(s.width/s.height),66);
   this.wanderers.push(s); this.wander(s);
  }
  const dogP=iso(10,11);
  const dog=this.add.image(dogP.x,dogP.y+40,'animal-dog').setOrigin(.5,1).setDepth(401);
  dog.setDisplaySize(48*(dog.width/dog.height),48);
  this.wanderers.push(dog); this.wander(dog);
 }
 wander(sprite){
  if(!sprite.active) return;
  const spots=[[6,11],[10,11],[14,8],[14,14],[18,11],[13,10],[11,15],[20,11],[14,17]];
  const [tx,ty]=spots[rand(0,spots.length-1)], p=iso(tx,ty);
  const targetY=p.y+40;
  const dist=Phaser.Math.Distance.Between(sprite.x,sprite.y,p.x,targetY);
  sprite.setFlipX(p.x<sprite.x);
  const bob=this.tweens.add({targets:sprite,scaleY:sprite.scaleY*1.03,duration:240,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
  this.tweens.add({targets:sprite,x:p.x,y:targetY,duration:Math.max(1600,dist*16),ease:'Sine.easeInOut',
   onUpdate:()=>sprite.setDepth(380+sprite.y/5),
   onComplete:()=>{ bob.stop(); this.time.delayedCall(rand(800,3000),()=>this.wander(sprite)); }});
 }
 atmosphere(){
  const grade=this.add.graphics().setDepth(640).setScrollFactor(0);
  grade.fillGradientStyle(0xffdf9e,0xffdf9e,0xff9e5e,0xff9e5e,.10,.10,.05,.05);
  grade.fillRect(-innerWidth,-innerHeight,innerWidth*3,innerHeight*3);
  const sun=this.add.circle(-760,-480,190,0xffdf9e,.35).setDepth(600).setScrollFactor(.2);
  this.tweens.add({targets:sun,alpha:.24,duration:4800,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
  this.add.particles(0,-520,'ashdot',{
   x:{min:-1300,max:1300}, speedY:{min:14,max:32}, speedX:{min:-9,max:6},
   scale:{min:.25,max:.7}, alpha:{min:.1,max:.34}, lifespan:17000, frequency:420, blendMode:'ADD'
  }).setDepth(610);
 }
 celebrate(){
  for(let i=0;i<46;i++){
   const p=iso(13.5,10);
   const s=this.add.image(p.x+rand(-200,200),p.y-40,'ashdot').setDepth(800)
    .setTint([0xffd23a,0x8fd95e,0xff8fb3,0x7ec8ff][i%4]).setScale(1.7);
   this.tweens.add({targets:s,y:s.y-rand(100,260),x:s.x+rand(-80,80),alpha:0,angle:rand(-180,180),
    duration:rand(900,1700),onComplete:()=>s.destroy()});
  }
 }
 burst(lot){
  const p=this.lotCenter(lot);
  const t=this.add.image(p.x,p.y-70,'ic-check').setDisplaySize(44,44).setTint(0x55a832).setDepth(810);
  this.tweens.add({targets:t,y:p.y-150,alpha:0,scale:1.4,duration:900,ease:'Cubic.easeOut',onComplete:()=>t.destroy()});
  for(let i=0;i<14;i++){
   const s=this.add.image(p.x,p.y,'ashdot').setDepth(805).setTint(0xffd98a).setScale(1.3);
   this.tweens.add({targets:s,x:p.x+rand(-90,90),y:p.y-rand(30,130),alpha:0,duration:rand(500,950),onComplete:()=>s.destroy()});
  }
 }
 /* ---- placement ghost (build / move) ---- */
 showGhost(){
  this.hideGhost();
  if(!placement) return;
  const lot=placement.lotId?S.lots.find(l=>l.id===placement.lotId):null;
  const kind=placement.kind;
  const cont=this.add.container(0,0).setDepth(900);
  const g=this.add.graphics(); cont.add(g); cont.setData('pad',g);
  let imgKey=null,h=188;
  if(lot){
   if(lot.type==='field'){ imgKey='tile-soil'; }
   else if(lot.type==='pen'){ imgKey='b-coop'; }
   else { imgKey=BUILDINGS[lot.kind].img; }
  } else if(kind==='field') imgKey='tile-soil';
  else if(kind==='coop') imgKey='b-coop';
  else imgKey=BUILDINGS[kind].img;
  if(imgKey==='tile-soil'){
   const im=this.add.image(0,-33,'tile-soil').setOrigin(.5,0).setDisplaySize(TILE_W*2.02,TILE_H*2.02).setAlpha(.9);
   cont.add(im);
  } else {
   const im=this.add.image(0,92,imgKey).setOrigin(.5,1).setAlpha(.88);
   im.setDisplaySize(h*(im.width/im.height),h); cont.add(im);
  }
  this.ghost=cont; this.updateGhost();
 }
 updateGhost(){
  if(!this.ghost||!placement) return;
  const c=iso(placement.x+0.5,placement.y+0.5);
  this.ghost.setPosition(c.x,c.y);
  const [w,h]=placement.foot;
  const pts=[iso(placement.x,placement.y),iso(placement.x+w,placement.y),
   iso(placement.x+w,placement.y+h),iso(placement.x,placement.y+h)]
   .map(p=>({x:p.x-c.x,y:p.y-c.y+33}));
  const g=this.ghost.getData('pad'); g.clear();
  g.fillStyle(placement.valid?0x8fd95e:0xe05a3a,.4);
  g.lineStyle(4,placement.valid?0x55a832:0xcf3d20,.95);
  g.beginPath(); g.moveTo(pts[0].x,pts[0].y); pts.slice(1).forEach(p=>g.lineTo(p.x,p.y)); g.closePath();
  g.fillPath(); g.strokePath();
  $('placeConfirm').disabled=!placement.valid;
 }
 hideGhost(){ if(this.ghost){ this.ghost.destroy(); this.ghost=null; } }
 pointerCell(pointer){
  const wp=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
  const gx=(wp.x/(TILE_W/2)+wp.y/(TILE_H/2))/2, gy=(wp.y/(TILE_H/2)-wp.x/(TILE_W/2))/2;
  return {x:Math.round(gx-1),y:Math.round(gy-1)};
 }
 setupInput(){
  const cam=this.cameras.main;
  this.input.addPointer(2);
  let lastDist=0, panMode=false;
  this.input.on('pointerdown',pointer=>{
   panMode=false;
   if(placement&&this.ghost){
    const gp=cam.getWorldPoint(pointer.x,pointer.y);
    panMode=Phaser.Math.Distance.Between(gp.x,gp.y,this.ghost.x,this.ghost.y)>300;
   }
  });
  this.input.on('pointermove',pointer=>{
   const pointers=this.input.manager.pointers.filter(p=>p.isDown);
   if(pointers.length===2){
    const d=Phaser.Math.Distance.Between(pointers[0].x,pointers[0].y,pointers[1].x,pointers[1].y);
    if(lastDist) cam.setZoom(clamp(cam.zoom*(d/lastDist),.3,1.7));
    lastDist=d; this.dragging=true; return;
   }
   if(!pointer.isDown) return;
   if(placement&&!panMode){
    const cell=this.pointerCell(pointer);
    if(cell.x!==placement.x||cell.y!==placement.y){
     placement.x=cell.x; placement.y=cell.y;
     placement.valid=placementValid(cell.x,cell.y,placement.foot[0],placement.foot[1],placement.lotId);
     this.updateGhost();
    }
    this.dragging=true; return;
   }
   if(pointer.getDistance()>7){
    this.dragging=true;
    if(this.longPress) this.longPress.remove(false);
    cam.scrollX-=(pointer.x-pointer.prevPosition.x)/cam.zoom;
    cam.scrollY-=(pointer.y-pointer.prevPosition.y)/cam.zoom;
   }
  });
  this.input.on('pointerup',pointer=>{
   lastDist=0;
   if(this.longPress) this.longPress.remove(false);
   const moved=this.downAt?Phaser.Math.Distance.Between(pointer.x,pointer.y,this.downAt.x,this.downAt.y):99;
   if(placement){
    if(!panMode&&moved<14){
     const cell=this.pointerCell(pointer);
     placement.x=cell.x; placement.y=cell.y;
     placement.valid=placementValid(cell.x,cell.y,placement.foot[0],placement.foot[1],placement.lotId);
     this.updateGhost();
    }
   } else if(this.downLot&&moved<12) onLotTap(this.downLot);
   this.downLot=null; this.downAt=null;
   setTimeout(()=>this.dragging=false,30);
  });
  this.input.on('wheel',(pointer,objs,dx,dy)=>{ cam.setZoom(clamp(cam.zoom*(dy>0?.9:1.11),.3,1.7)); });
 }
 tick(){
  this.tickCount=(this.tickCount||0)+1;
  let changed=false;
  S.lots.forEach(lot=>{ try{
   const wasReady=lot._readyShown;
   const isReady=(lot.type==='field'&&lot.crop&&lot.readyAt<=now())||(lot.type==='pen'&&lot.readyAt&&lot.readyAt<=now())||(lot.type==='building'&&(lot.queue||[]).some(q=>q.readyAt<=now()));
   if(isReady&&!wasReady){ lot._readyShown=true; this.renderLot(lot); }
   if(!isReady&&wasReady){ lot._readyShown=false; }
   if((lot.type==='field'&&lot.crop&&lot.readyAt>now())||(lot.type==='pen'&&lot.readyAt>now())||(lot.type==='building'&&(lot.queue||[]).some(q=>q.readyAt>now())&&(this.tickCount||0)%5===0)) this.renderLot(lot);
  }catch(err){ console.warn('tick lot failed',lot&&lot.id,err); } });
  // survivors eat + arrive
  if(now()-S.lastFed>5*60*1000){
   S.lastFed=now();
   const need=Math.ceil(S.pop/2);
   let eaten=0;
   const foods=Object.keys(S.inv).filter(id=>ITEMS[id]&&ITEMS[id].food>0).sort((a,b)=>ITEMS[a].food-ITEMS[b].food);
   for(const id of foods){ while(eaten<need&&(S.inv[id]||0)>0){ addItem(id,-1); eaten+=ITEMS[id].food; } if(eaten>=need) break; }
   if(eaten<need){ toast(' Your survivors are hungry! Grow and cook more food.','bad'); }
   else if(S.pop<popCap()&&Math.random()<.65){ S.pop++; toast(' A new survivor joined Ashfall Haven!','good'); this.spawnWanderers(); }
   changed=true;
  }
  if(now()>=S.nextRaid) resolveRaid();
  if(S.expedition&&S.expedition.readyAt<=now()&&!S.expedition.notified){ S.expedition.notified=true; toast(' Your scavengers are back! Collect their haul.','good'); sfx('coin'); }
  refreshHud(); if(changed) save();
 }
}

/* ---------- actions ---------- */
function afterAction(lot,emoji){
 save(); refreshHud();
 if(window.__scene&&lot){ window.__scene.renderLot(lot); if(emoji) window.__scene.burst(lot); }
}
function onLotTap(lot){
 sfx('tap');
 const prev=S.lots.find(l=>l.id===selectedLotId); selectedLotId=lot.id;
 if(window.__scene){ if(prev&&prev!==lot) window.__scene.renderLot(prev); window.__scene.renderLot(lot); }
 if(lot.type==='rubble') return openRubble(lot);
 if(lot.type==='field') return openField(lot);
 if(lot.type==='pen') return openPen(lot);
 if(lot.type==='building') return lot.ruined?openRepair(lot):openBuilding(lot);
}
function lotDisplayName(lot){
 if(lot.type==='field') return lot.crop?CROPS[lot.crop].name+' field':'Field';
 if(lot.type==='pen') return lot.animal?ANIMALS[lot.animal].name+' pen':'Animal pen';
 if(lot.type==='building') return BUILDINGS[lot.kind].name;
 return 'Rubble';
}
function startPlacement(p){
 placement=p;
 placement.valid=placementValid(p.x,p.y,p.foot[0],p.foot[1],p.lotId);
 $('placeName').textContent=p.mode==='move'?'Move '+p.name:'Place '+p.name;
 $('placeBar').classList.remove('hidden');
 closeSheet();
 if(window.__scene){
  const c=iso(p.x+0.5,p.y+0.5);
  window.__scene.cameras.main.pan(c.x,c.y,450,'Sine.easeInOut');
  window.__scene.showGhost();
 }
 refreshHud();
}
function endPlacement(){
 placement=null;
 $('placeBar').classList.add('hidden');
 if(window.__scene) window.__scene.hideGhost();
 refreshHud();
}
function startMove(lot){
 if(!lot||lot.type==='rubble') return;
 sfx('tap');
 startPlacement({mode:'move',lotId:lot.id,kind:lot.kind||lot.type,name:lotDisplayName(lot),
  x:lot.x,y:lot.y,foot:lotFoot(lot)});
 toast('Drag it to a new spot, then tap the tick.');
}
window.startMoveById=id=>startMove(S.lots.find(l=>l.id===id));
function confirmPlacement(){
 if(!placement||!placement.valid) return;
 if(placement.mode==='move'){
  const lot=S.lots.find(l=>l.id===placement.lotId); if(!lot) return endPlacement();
  lot.x=placement.x; lot.y=placement.y;
  endPlacement(); save(); refreshHud();
  if(window.__scene){ window.__scene.renderLot(lot); window.__scene.burst(lot); }
  toast(lotDisplayName(lot)+' moved.','good'); sfx('build');
  return;
 }
 const kind=placement.kind, b=BUILDINGS[kind];
 if(level()<b.level) return toast('Unlocks at level '+b.level,'bad');
 if(!hasItems(b.cost)) return toast('Not enough resources for that yet.','bad');
 payCost(b.cost);
 const lot={id:'lot'+Date.now().toString(36),x:placement.x,y:placement.y};
 if(kind==='field') Object.assign(lot,{type:'field',crop:null,readyAt:0});
 else if(kind==='coop') Object.assign(lot,{type:'pen',animal:null,count:0,readyAt:0});
 else Object.assign(lot,{type:'building',kind,queue:[],ruined:false});
 S.lots.push(lot);
 S.stats.built++; gainXp(12);
 endPlacement();
 toast(b.name+' built!','good'); sfx('build'); afterAction(lot,true);
}
function repairCost(lot){
 const b=BUILDINGS[lot.kind], cost={};
 Object.entries(b.cost).forEach(([id,n])=>cost[id]=Math.ceil(n*.45));
 return cost;
}
function resolveRaid(){
 S.raidCount++;
 const strength=8+S.raidCount*4+level()*2;
 const def=defence();
 S.nextRaid=now()+rand(11,16)*60*1000;
 if(def>=strength){
  const loot=rand(50,110)+S.raidCount*15; S.caps+=loot; addItem('scrap',rand(4,12)); gainXp(18);
  toast(` Raiders turned away! Defence ${def} beat ${strength}. Looted +${loot} caps.`,'good'); sfx('level');
 } else {
  const lost=Math.min(S.caps,rand(30,80)); S.caps-=lost;
  const foods=Object.keys(S.inv).filter(id=>ITEMS[id]&&ITEMS[id].food>0);
  if(foods.length) addItem(foods[0],-Math.min(3,S.inv[foods[0]]));
  toast(` Raiders slipped in (defence ${def} vs ${strength}) and stole ${lost} caps + food. Build a watchtower!`,'bad'); sfx('bad');
 }
 save(); refreshHud();
}
function ensureOrders(){
 while(S.orders.length<3) S.orders.push(makeOrder());
}
function makeOrder(){
 const pool=['wheat','corn','egg','bread','water','carrot','milk','potato','cheese','bacon','cloth','meal','pie','medicine','honey','tomato','pumpkin'].filter(id=>{
  if(['cheese','bacon','cloth'].includes(id)) return level()>=3;
  if(['meal','pie','medicine'].includes(id)) return level()>=4;
  return true;
 });
 const want={}; const kinds=rand(1,2);
 for(let i=0;i<kinds;i++){ const id=pool[rand(0,pool.length-1)]; want[id]=(want[id]||0)+rand(1,3); }
 const value=Object.entries(want).reduce((a,[id,n])=>a+ITEMS[id].sell*n,0);
 const market=S.lots.some(l=>l.type==='building'&&l.kind==='market'&&!l.ruined)?1.25:1;
 return {id:'o'+Math.random().toString(36).slice(2,8), name:ORDER_NAMES[rand(0,ORDER_NAMES.length-1)],
  line:ORDER_LINES[rand(0,ORDER_LINES.length-1)], want,
  caps:Math.round(value*1.7*market)+rand(5,20), xp:Math.round(value*.55)+6};
}

/* ---------- sheets / panels ---------- */
let currentPanel=null;
function openSheet(title,html){
 $('sheetTitle').textContent=title; $('sheetBody').innerHTML=html;
 $('sheet').classList.remove('hidden'); $('sheetBackdrop').classList.remove('hidden');
}
function closeSheet(){ $('sheet').classList.add('hidden'); $('sheetBackdrop').classList.add('hidden'); currentPanel=null;
 const prev=S.lots.find(l=>l.id===selectedLotId); selectedLotId=null;
 if(prev&&window.__scene) window.__scene.renderLot(prev); }
$('sheetClose').onclick=closeSheet;
$('sheetBackdrop').onclick=closeSheet;
$('soundBtn').onclick=()=>{ S.sound=!S.sound; save(); refreshHud(); if(S.sound) sfx('coin'); };
$('hintClose').onclick=()=>{ hintDismissed=true; $('hint').classList.add('hidden'); };
$('placeConfirm').onclick=confirmPlacement;
$('placeCancel').onclick=()=>{ endPlacement(); toast('Placement cancelled.'); };
document.querySelectorAll('#bottomNav button').forEach(btn=>{
 btn.onclick=()=>{ sfx('tap'); openPanel(btn.dataset.panel); };
});
function openPanel(name){
 currentPanel=name;
 ({build:panelBuild,orders:panelOrders,scavenge:panelScavenge,barn:panelBarn,quests:panelQuests,town:panelTown}[name]||panelBuild)();
}
const moveBtn=lot=>`<button class="btn ghost small" onclick="startMoveById('${lot.id}')">${svgIcon('move')} Move</button>`;
function thumbHtml(kind){
 const b=BUILDINGS[kind];
 return b&&b.img?`<img class="thumb" src="${window.ASSETS[b.img]}" alt="">`:`<div class="icon-thumb">${svgIcon('hammer')}</div>`;
}
function panelBuild(){
 const cards=Object.entries(BUILDINGS).map(([kind,b])=>{
  const locked=level()<b.level, afford=hasItems(b.cost);
  return `<div class="card">${thumbHtml(kind)}<h3>${b.name}</h3><p>${b.desc}</p>
   <p class="cost">${locked?`${svgIcon('lock')} Level ${b.level}`:costHtml(b.cost)}</p>
   <button class="btn small ${afford&&!locked?'amber':''}" ${locked||!afford?'disabled':''} onclick="startBuild('${kind}')">${locked?'Locked':'Build'}</button></div>`;
 }).join('');
 openSheet('Build',`<p class="muted">Pick a building, then drag it to any open spot on the map. Long-press a building to move it later.</p><div class="grid">${cards}</div>`);
}
window.startBuild=kind=>{
 const b=BUILDINGS[kind];
 const spot=findFreeSpot(2,2,null)||{x:16,y:13};
 startPlacement({mode:'build',kind,name:b.name,x:spot.x,y:spot.y,foot:[2,2]});
 toast('Drag the '+b.name+' to where you want it, then tap the tick.');
};
function openRubble(lot){
 openSheet('Rubble Pile',`<div class="card"><div class="row"><div class="icon-thumb"></div><div class="grow">
  <h3>Clear this rubble</h3><p>Salvage scrap and wood, and free the lot for building.</p>
  <p class="cost">Cost ${svgIcon('coin','gold')} 15 caps</p></div></div>
  <button class="btn big-cta" ${S.caps<15?'disabled':''} onclick="clearRubble('${lot.id}')">Clear rubble</button></div>`);
}
window.clearRubble=id=>{
 const lot=S.lots.find(l=>l.id===id); if(!lot||S.caps<15) return;
 S.caps-=15; const scrap=rand(5,12), wood=rand(2,7);
 addItem('scrap',scrap); addItem('wood',wood);
 S.lots=S.lots.filter(l=>l!==lot); S.stats.cleared++; gainXp(8); closeSheet();
 if(window.__scene){ const v=window.__scene.lotViews.get(lot.id); if(v)v.destroy(); const o=window.__scene.overlayViews.get(lot.id); if(o)o.destroy(); }
 toast(`Cleared! +${scrap} scrap, +${wood} wood.`,'good'); sfx('build'); save(); refreshHud();
};
function openRepair(lot){
 const b=BUILDINGS[lot.kind], cost=repairCost(lot);
 openSheet(` Ruined ${b.name}`,`<div class="card"><div class="row">${thumbHtml(lot.kind)}<div class="grow">
  <h3>Repair the ${b.name}</h3><p>${b.desc}</p><p class="cost">${costHtml(cost)}</p></div></div>
  <div class="btn-row"><button class="btn" ${hasItems(cost)?'':'disabled'} onclick="repairBuilding('${lot.id}')">${svgIcon('hammer')} Repair</button>${moveBtn(lot)}</div>
  <p class="muted">Scavenge expeditions and clearing rubble are great sources of scrap.</p></div>`);
}
window.repairBuilding=id=>{
 const lot=S.lots.find(l=>l.id===id); if(!lot) return;
 const cost=repairCost(lot); if(!hasItems(cost)) return toast('Not enough resources.','bad');
 payCost(cost); lot.ruined=false; S.stats.built++; gainXp(14); closeSheet();
 toast(`${BUILDINGS[lot.kind].name} repaired!`,'good'); sfx('build'); afterAction(lot,'');
};
function openField(lot){
 if(lot.crop){
  const crop=CROPS[lot.crop], left=lot.readyAt-now();
  if(left<=0){
   openSheet('Ready to Harvest',`<div class="card"><h3>${crop.name} is ripe!</h3>
    <p>Harvest for ${crop.yield}× ${itemName(lot.crop)} and +${crop.xp} XP.</p>
    <div class="btn-row"><button class="btn" onclick="harvestField('${lot.id}')">Harvest</button>${moveBtn(lot)}</div></div>`);
  } else {
   const total=crop.time*1000;
   openSheet('Growing',`<div class="card"><h3>${crop.name}</h3><p>Ready in <b>${fmtTime(left/1000)}</b></p>
    <div class="progress"><div style="width:${clamp(100-left/total*100,0,100)}%"></div></div>
    <p class="muted">Crops keep growing while you're away.</p><div class="btn-row">${moveBtn(lot)}</div></div>`);
  }
  return;
 }
 const cards=Object.entries(CROPS).map(([id,c])=>{
  const locked=level()<c.level;
  return `<div class="card"><div class="icon-thumb">${itemIcon(id)}</div><h3>${c.name}</h3>
   <p> ${fmtTime(c.time)} · yields ${c.yield} · +${c.xp} XP</p>
   <p class="cost">${locked?`${svgIcon('lock')} Level ${c.level}`:' '+c.cost+' caps'}</p>
   <button class="btn small" ${locked||S.caps<c.cost?'disabled':''} onclick="plantCrop('${lot.id}','${id}')">${locked?'Locked':'Plant'}</button></div>`;
 }).join('');
 openSheet('Plant a Crop',`<div class="grid">${cards}</div><div class="btn-row">${moveBtn(lot)}</div>`);
}
window.plantCrop=(lotId,cropId)=>{
 const lot=S.lots.find(l=>l.id===lotId), c=CROPS[cropId];
 if(!lot||S.caps<c.cost) return;
 S.caps-=c.cost; lot.crop=cropId; lot.readyAt=now()+c.time*1000; lot._readyShown=false;
 closeSheet(); toast(`${c.name} planted — ready in ${fmtTime(c.time)}.`); sfx('harvest'); afterAction(lot,'');
};
window.harvestField=lotId=>{
 const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.crop||lot.readyAt>now()) return;
 const c=CROPS[lot.crop];
 addItem(lot.crop,c.yield); gainXp(c.xp); S.stats.harvests++;
 toast(` Harvested ${c.yield}× ${itemName(lot.crop)}!`,'good'); sfx('harvest');
 lot.crop=null; lot.readyAt=0; lot._readyShown=false; closeSheet(); afterAction(lot,true);
};
function openPen(lot){
 if(!lot.animal){
  const cards=Object.entries(ANIMALS).map(([id,a])=>{
   const locked=level()<a.level;
   return `<div class="card"><img class="thumb" src="${window.ASSETS[a.img]}" alt=""><h3>${a.name}</h3>
    <p>Eats ${Object.entries(a.feed).map(([f,n])=>n+' '+itemName(f)).join(', ')} → ${itemIcon(a.product)} ${itemName(a.product)} every ${fmtTime(a.time)}</p>
    <p class="cost">${locked?`${svgIcon('lock')} Level ${a.level}`:' '+a.buy+' caps for 2'}</p>
    <button class="btn small" ${locked||S.caps<a.buy?'disabled':''} onclick="buyAnimals('${lot.id}','${id}')">${locked?'Locked':'Buy 2'}</button></div>`;
  }).join('');
  openSheet('Choose Animals',`<div class="grid">${cards}</div><div class="btn-row">${moveBtn(lot)}</div>`);
  return;
 }
 const a=ANIMALS[lot.animal], left=lot.readyAt?lot.readyAt-now():0;
 let action='';
 if(lot.readyAt&&left<=0) action=`<button class="btn big-cta" onclick="collectPen('${lot.id}')">Collect ${lot.count}× ${itemName(a.product)}</button>`;
 else if(lot.readyAt) action=`<p>Producing… ready in <b>${fmtTime(left/1000)}</b></p><div class="progress"><div style="width:${clamp(100-left/(a.time*1000)*100,0,100)}%"></div></div>`;
 else action=`<button class="btn big-cta" ${hasItems(a.feed)?'':'disabled'} onclick="feedPen('${lot.id}')">Feed (${costHtml(a.feed)})</button>`;
 openSheet(a.name,`<div class="card"><div class="row">
  <img class="thumb big" src="${window.ASSETS[a.img]}" alt=""><div class="grow">
  <h3>${a.name} ×${lot.count}</h3><p>Feed them ${Object.entries(a.feed).map(([f,n])=>n+' '+itemName(f)).join(', ')} and they'll produce ${itemName(a.product)}.</p></div></div>
  ${action}
  <div class="btn-row"><button class="btn ghost small" ${S.caps<Math.round(a.buy/2)||lot.count>=6?'disabled':''} onclick="addAnimal('${lot.id}')">Add one (${svgIcon('coin','gold')} ${Math.round(a.buy/2)})</button>${moveBtn(lot)}</div></div>`);
}
window.buyAnimals=(lotId,animal)=>{
 const lot=S.lots.find(l=>l.id===lotId), a=ANIMALS[animal];
 if(!lot||S.caps<a.buy) return;
 S.caps-=a.buy; lot.animal=animal; lot.count=2; lot.readyAt=0; gainXp(8);
 toast(`${a.name} moved in! Feed them to start producing.`,'good'); sfx('coin');
 afterAction(lot,''); openPen(lot);
};
window.addAnimal=lotId=>{
 const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.animal) return;
 const cost=Math.round(ANIMALS[lot.animal].buy/2); if(S.caps<cost||lot.count>=6) return;
 S.caps-=cost; lot.count++; sfx('coin'); afterAction(lot,''); openPen(lot);
};
window.feedPen=lotId=>{
 const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.animal) return;
 const a=ANIMALS[lot.animal]; if(!hasItems(a.feed)) return toast('Not enough feed in the barn.','bad');
 payCost(a.feed); lot.readyAt=now()+a.time*1000; lot._readyShown=false;
 toast(` Fed! ${itemName(a.product)} ready in ${fmtTime(a.time)}.`); sfx('harvest');
 afterAction(lot,''); openPen(lot);
};
window.collectPen=lotId=>{
 const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.animal||!lot.readyAt||lot.readyAt>now()) return;
 const a=ANIMALS[lot.animal];
 addItem(a.product,lot.count); gainXp(a.xp);
 if(a.product==='egg') S.stats.eggs+=lot.count;
 toast(` Collected ${lot.count}× ${itemName(a.product)}!`,'good'); sfx('coin');
 lot.readyAt=0; lot._readyShown=false; afterAction(lot,true); openPen(lot);
};
function openBuilding(lot){
 const b=BUILDINGS[lot.kind];
 const queue=lot.queue||[];
 const ready=queue.filter(q=>q.readyAt<=now());
 let html=`<div class="card"><div class="row">${thumbHtml(lot.kind)}<div class="grow"><h3>${b.name}</h3><p>${b.desc}</p></div>${moveBtn(lot)}</div>`;
 if(ready.length) html+=`<button class="btn big-cta" onclick="collectBuilding('${lot.id}')">Collect ${ready.length} finished item${ready.length>1?'s':''}</button>`;
 if(queue.length){
  html+='<p style="margin-top:10px">'+queue.map(q=>{
   const r=RECIPES[q.recipe], left=q.readyAt-now();
   return `<span class="pill ${left<=0?'ok':''}">${r.name} ${left<=0?' ready':fmtTime(left/1000)}</span>`;
  }).join('')+'</p>';
 }
 html+='</div>';
 if(b.recipes){
  html+='<div class="grid">'+b.recipes.map(rid=>{
   const r=RECIPES[rid];
   const cost=Object.assign({},r.inputs); if(r.scrapCost) cost.scrap=r.scrapCost;
   const can=hasItems(cost)&&queue.length<3;
   return `<div class="card"><div class="icon-thumb">${svgIcon('hammer')}</div><h3>${r.name}</h3>
    <p> ${fmtTime(r.time)} · +${r.xp} XP</p><p class="cost">${Object.keys(cost).length?costHtml(cost):'Free'}</p>
    <p class="muted">Makes ${Object.entries(r.output).map(([id,n])=>n+'× '+itemName(id)).join(', ')}</p>
    <button class="btn small" ${can?'':'disabled'} onclick="startRecipe('${lot.id}','${rid}')">${queue.length>=3?'Queue full':'Make'}</button></div>`;
  }).join('')+'</div>';
 } else if(b.pop) html+=`<div class="card"><p> Beds: ${S.pop}/${popCap()} survivors housed. Keep food stocked and new survivors will arrive.</p></div>`;
 else if(b.defence) html+=`<div class="card"><p> Town defence: <b>${defence()}</b>. Next raid in <b>${fmtTime((S.nextRaid-now())/1000)}</b>.</p></div>`;
 else if(b.market) html+=`<div class="card"><p> Orders pay +25% caps while the Trading Post stands.</p></div>`;
 openSheet(b.name,html);
}
window.startRecipe=(lotId,rid)=>{
 const lot=S.lots.find(l=>l.id===lotId), r=RECIPES[rid]; if(!lot||!r) return;
 const cost=Object.assign({},r.inputs); if(r.scrapCost) cost.scrap=r.scrapCost;
 if(!hasItems(cost)||(lot.queue||[]).length>=3) return toast('Can\'t make that right now.','bad');
 payCost(cost); lot.queue=lot.queue||[]; lot.queue.push({recipe:rid,readyAt:now()+r.time*1000}); lot._readyShown=false;
 toast(`${r.name} started — ready in ${fmtTime(r.time)}.`); sfx('tap');
 afterAction(lot,true); openBuilding(lot);
};
window.collectBuilding=lotId=>{
 const lot=S.lots.find(l=>l.id===lotId); if(!lot) return;
 const ready=(lot.queue||[]).filter(q=>q.readyAt<=now());
 if(!ready.length) return;
 ready.forEach(q=>{ const r=RECIPES[q.recipe];
  Object.entries(r.output).forEach(([id,n])=>addItem(id,n));
  gainXp(r.xp); S.stats.crafted++;
 });
 lot.queue=lot.queue.filter(q=>q.readyAt>now()); lot._readyShown=false;
 toast(` Collected ${ready.length} crafted item${ready.length>1?'s':''}!`,'good'); sfx('coin');
 afterAction(lot,''); openBuilding(lot);
};
function panelOrders(){
 ensureOrders();
 const cards=S.orders.map(o=>{
  const can=hasItems(o.want);
  const want=Object.entries(o.want).map(([id,n])=>{
   const have=S.inv[id]||0;
   return `<span class="pill ${have>=n?'ok':'no'}">${itemIcon(id)} ${itemName(id)} ${have}/${n}</span>`;
  }).join('');
  return `<div class="card"><div class="row"><img class="thumb" src="${window.ASSETS[['person-wren','person-des','person-mabel','person-marco'][o.name.length%4]]}" alt="">
   <div class="grow"><h3>${o.name} needs supplies</h3><p>“${o.line}”</p><p>${want}</p>
   <p class="cost">Pays ${o.caps} caps · ${o.xp} XP</p></div></div>
   <div class="row" style="margin-top:8px"><button class="btn grow" ${can?'':'disabled'} onclick="fillOrder('${o.id}')">${can?' Send order':'Missing items'}</button>
   <button class="btn ghost small" onclick="refreshOrder('${o.id}')">New (10)</button></div></div>`;
 }).join('');
 openSheet('Orders',cards+'<p class="muted">Orders are the best way to earn caps and XP. A Trading Post boosts payouts by 25%.</p>');
}
window.fillOrder=id=>{
 const i=S.orders.findIndex(o=>o.id===id); if(i<0) return;
 const o=S.orders[i]; if(!hasItems(o.want)) return;
 payCost(o.want); S.caps+=o.caps; gainXp(o.xp); S.stats.orders++;
 S.orders.splice(i,1); ensureOrders();
 toast(` Order sent! +${o.caps} caps, +${o.xp} XP.`,'good'); sfx('coin');
 save(); refreshHud(); panelOrders();
};
window.refreshOrder=id=>{
 if(S.caps<10) return toast('Need 10 caps to refresh.','bad');
 S.caps-=10; const i=S.orders.findIndex(o=>o.id===id);
 if(i>=0) S.orders[i]=makeOrder();
 save(); refreshHud(); panelOrders();
};
function panelScavenge(){
 let html='';
 if(S.expedition){
  const e=EXPEDITIONS.find(x=>x.id===S.expedition.id), left=S.expedition.readyAt-now();
  html+=`<div class="card"><h3>${e.name}</h3>`+
   (left<=0?`<p>Your scavengers are back, packs bulging.</p><button class="btn big-cta" onclick="collectExpedition()">Collect the haul</button>`
    :`<p>Out in the ruins… back in <b>${fmtTime(left/1000)}</b></p><div class="progress"><div style="width:${clamp(100-left/(e.time*1000)*100,0,100)}%"></div></div>`)+'</div>';
 }
 html+=EXPEDITIONS.map(e=>{
  const locked=level()<e.level;
  return `<div class="card"><div class="row"><div class="icon-thumb">${svgIcon('pack')}</div><div class="grow">
   <h3>${e.name}</h3><p>${e.desc}</p><p class="cost"> ${fmtTime(e.time)} · finds ${Object.keys(e.rewards).map(id=>id==='caps'?' caps':itemIcon(id)+' '+itemName(id)).join(', ')}</p></div></div>
   <button class="btn small amber" ${locked||S.expedition?'disabled':''} onclick="startExpedition('${e.id}')">${locked?`${svgIcon('lock')} Level ${e.level}`:S.expedition?'Team already out':'Send scavengers'}</button></div>`;
 }).join('');
 openSheet('Scavenging',html+'<p class="muted">One team at a time. Expeditions keep running while you\'re away.</p>');
}
window.startExpedition=id=>{
 const e=EXPEDITIONS.find(x=>x.id===id); if(!e||S.expedition) return;
 S.expedition={id,readyAt:now()+e.time*1000,notified:false};
 toast(` Scavengers headed to ${e.name} — back in ${fmtTime(e.time)}.`); sfx('tap');
 save(); refreshHud(); panelScavenge();
};
window.collectExpedition=()=>{
 if(!S.expedition||S.expedition.readyAt>now()) return;
 const e=EXPEDITIONS.find(x=>x.id===S.expedition.id);
 const got=[];
 Object.entries(e.rewards).forEach(([id,[a,b]])=>{
  const n=rand(a,b); if(n<=0) return;
  if(id==='caps'){ S.caps+=n; got.push(`${n} caps`); }
  else { addItem(id,n); got.push(`${n} ${itemName(id)}`); }
 });
 gainXp(16); S.stats.trips++; S.expedition=null;
 toast(` Haul collected: ${got.join(' · ')}`,'good'); sfx('coin');
 save(); refreshHud(); panelScavenge();
};
function panelBarn(){
 const items=Object.entries(S.inv).filter(([,n])=>n>0).sort((a,b)=>ITEMS[b[0]].sell-ITEMS[a[0]].sell);
 const rows=items.length?items.map(([id,n])=>{
  const it=ITEMS[id];
  const thumb=it.img?`<img class="thumb" src="${window.ASSETS[it.img]}" alt="">`:`<div class="icon-thumb">${itemIcon(id)}</div>`;
  return `<div class="card"><div class="row">${thumb}<div class="grow"><h3>${it.name} ×${n}</h3>
   <p>${it.food?` ${it.food} food each · `:''}sells for ${it.sell}</p></div>
   <div><button class="btn small amber" onclick="sellItem('${id}',1)">Sell 1</button>
   <button class="btn small ghost" onclick="sellItem('${id}',${n})">Sell all</button></div></div></div>`;
 }).join(''):'<div class="card"><p>The barn is empty. Grow, gather and craft!</p></div>';
 const upCost=150+Math.floor(S.barnCap/2);
 openSheet('Barn',`<div class="card"><p><b>${barnUsed()}/${S.barnCap}</b> stored · ${foodTotal()} total food</p>
  <div class="progress"><div style="width:${clamp(barnUsed()/S.barnCap*100,0,100)}%"></div></div>
  <button class="btn small" ${S.caps<upCost?'disabled':''} onclick="upgradeBarn()">Expand barn +60 ( ${upCost})</button></div>`+rows);
}
window.sellItem=(id,n)=>{
 n=Math.min(n,S.inv[id]||0); if(n<=0) return;
 addItem(id,-n); S.caps+=ITEMS[id].sell*n; sfx('coin');
 toast(` Sold ${n}× ${itemName(id)} for ${ITEMS[id].sell*n} caps.`,'good');
 save(); refreshHud(); panelBarn();
};
window.upgradeBarn=()=>{
 const cost=150+Math.floor(S.barnCap/2); if(S.caps<cost) return;
 S.caps-=cost; S.barnCap+=60; gainXp(10); sfx('build');
 toast(' Barn expanded!','good'); save(); refreshHud(); panelBarn();
};
function panelQuests(){
 const cards=QUESTS.map(q=>{
  const prog=Math.min(questProgress(q),q.goal), claimed=S.questsClaimed.includes(q.id), done=prog>=q.goal;
  return `<div class="card"><div class="row"><div class="icon-thumb">${svgIcon(claimed?'check':done?'star':'clip')}</div><div class="grow">
   <h3>${q.name}</h3><p>${q.desc} — <b>${prog}/${q.goal}</b></p>
   <div class="progress"><div style="width:${prog/q.goal*100}%"></div></div>
   <p class="cost">Reward ${Object.entries(q.reward).map(([id,n])=>id==='caps'?`${svgIcon('coin','gold')} ${n}`:`${itemIcon(id)} ${n}`).join(' · ')} · ${q.xp} XP</p></div>
   <button class="btn small" ${!done||claimed?'disabled':''} onclick="claimQuest('${q.id}')">${claimed?'Claimed':'Claim'}</button></div></div>`;
 }).join('');
 openSheet('Quests',cards);
}
window.claimQuest=id=>{
 const q=QUESTS.find(x=>x.id===id); if(!q||S.questsClaimed.includes(id)||questProgress(q)<q.goal) return;
 Object.entries(q.reward).forEach(([rid,n])=>{ if(rid==='caps') S.caps+=n; else addItem(rid,n); });
 gainXp(q.xp); S.questsClaimed.push(id);
 toast(` Quest complete: ${q.name}!`,'good'); sfx('level');
 if(window.__scene) window.__scene.celebrate();
 save(); refreshHud(); panelQuests();
};
function panelTown(){
 const next=xpNext();
 openSheet('Ashfall Haven',`
  <div class="card"><h3> Level ${level()} ${next?`· ${S.xp}/${next} XP`:'· MAX'}</h3>
   <p>‍‍ Survivors <b>${S.pop}/${popCap()}</b> · Defence <b>${defence()}</b> · Food <b>${foodTotal()}</b></p>
   <p> Next raid in <b>${fmtTime((S.nextRaid-now())/1000)}</b> (raiders beaten so far: ${S.raidCount})</p>
   <p class="muted">Survivors eat every 5 minutes. Keep food stocked, beds built, and defence high — watchtowers, clinics and the Town Hall all help.</p></div>
  <div class="card"><h3> How to play</h3>
   <p>Drag to pan, pinch to zoom, tap a building to open it. Long-press any building, field or pen to move it anywhere on the open map. Plant crops, feed animals, craft goods, fill orders and level up.</p></div>
  <div class="card"><h3> Settings</h3>
   <p><button class="btn ghost small" onclick="toggleSound()">${S.sound?' Sound on':' Sound off'}</button>
   <button class="btn red small" onclick="resetGame()">Reset town</button></p>
   <p class="muted">Progress saves automatically on this device. Original painted art — see CREDITS.md in the repo.</p></div>`);
}
window.toggleSound=()=>{ S.sound=!S.sound; save(); refreshHud(); panelTown(); };
window.resetGame=()=>{
 if(!confirm('Start a brand-new haven? Your current town will be lost.')) return;
 localStorage.removeItem(SAVE_KEY); location.reload();
};

/* ---------- boot ---------- */
ensureOrders();
new Phaser.Game({
 type:Phaser.AUTO, parent:'game', backgroundColor:'#87a8b8',
 scale:{mode:Phaser.Scale.RESIZE, width:innerWidth, height:innerHeight},
 render:{antialias:true, roundPixels:false},
 scene:[HavenScene]
});
window.AshfallGame={get state(){return S;}, level, defence, popCap, foodTotal, save, resolveRaid, makeOrder};
window.addEventListener('beforeunload',save);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) save(); });
