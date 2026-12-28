'use strict';
/* Ashfall Haven — Phaser 3 isometric town builder.
   Art: Kenney CC0 sprite packs (see CREDITS.md) + code-drawn crops/trees/props. */
const TILE_W = 132, TILE_H = 66, GRID = 13;
const SAVE_KEY = 'ashfall-haven-save-v1';
const $ = id => document.getElementById(id);
const now = () => Date.now();
const rand = (a,b) => Math.floor(a + Math.random()*(b-a+1));
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const fmtTime = s => { s=Math.max(0,Math.ceil(s)); if(s<60) return s+'s'; const m=Math.floor(s/60); if(m<60) return m+'m '+(s%60)+'s'; return Math.floor(m/60)+'h '+(m%60)+'m'; };
const itemName = id => (ITEMS[id]||{}).name || id;
const itemIcon = id => (ITEMS[id]||{}).icon || '📦';

function defaultState(){
  const lots = [];
  const add=(x,y,type,extra={})=>lots.push(Object.assign({id:'lot'+lots.length,x,y,type},extra));
  // Starting haven
  add(6,3,'building',{kind:'hall',queue:[],ruined:false});
  add(4,4,'building',{kind:'shelter',queue:[],ruined:false});
  add(8,4,'building',{kind:'workshop',queue:[],ruined:false});
  add(5,6,'building',{kind:'bakery',queue:[],ruined:true});
  add(8,7,'building',{kind:'waterpump',queue:[],ruined:true});
  add(3,7,'building',{kind:'watchtower',queue:[],ruined:true});
  add(9,9,'building',{kind:'market',queue:[],ruined:true});
  add(2,3,'pen',{animal:'chicken',count:3,readyAt:0});
  add(2,5,'pen',{animal:null,count:0,readyAt:0});
  [[4,9],[5,9],[6,9],[4,10],[5,10],[6,10]].forEach(([x,y])=>add(x,y,'field',{crop:null,readyAt:0}));
  [[10,3],[3,10],[10,6],[7,11]].forEach(([x,y])=>add(x,y,'rubble',{}));
  [[3,2],[9,2],[2,8],[10,8],[7,5],[5,2],[10,10],[2,11],[11,5],[11,11]].forEach(([x,y])=>add(x,y,'empty',{}));
  return {
    version:1, caps:350, xp:0, pop:6, barnCap:140,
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
function save(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }catch(e){} }
function level(){ let l=1; LEVELS.forEach((need,i)=>{ if(S.xp>=need) l=i+1; }); return l; }
function xpNext(){ const l=level(); return LEVELS[l] ?? null; }
function popCap(){ return 6 + S.lots.filter(l=>l.type==='building'&&!l.ruined).reduce((a,l)=>a+(BUILDINGS[l.kind].pop||0),0); }
function defence(){ return 4 + S.lots.filter(l=>l.type==='building'&&!l.ruined).reduce((a,l)=>a+(BUILDINGS[l.kind].defence||0),0) + Math.floor(S.pop/3); }
function foodTotal(){ return Object.entries(S.inv).reduce((a,[id,n])=>a+(ITEMS[id]?ITEMS[id].food*n:0),0); }
function barnUsed(){ return Object.values(S.inv).reduce((a,n)=>a+n,0); }
function addItem(id,n){ S.inv[id]=(S.inv[id]||0)+n; if(S.inv[id]<=0) delete S.inv[id]; }
function hasItems(cost){ return Object.entries(cost).every(([id,n])=> id==='caps' ? S.caps>=n : (S.inv[id]||0)>=n); }
function payCost(cost){ Object.entries(cost).forEach(([id,n])=>{ if(id==='caps') S.caps-=n; else addItem(id,-n); }); }
function costHtml(cost){
  return Object.entries(cost).map(([id,n])=>{
    const have = id==='caps'?S.caps:(S.inv[id]||0);
    const label = id==='caps'?'🪙 '+n:itemIcon(id)+' '+n+' '+itemName(id);
    return `<span class="${have<n?'lack':''}">${label}</span>`;
  }).join(' · ');
}
function gainXp(n){
  const before=level(); S.xp+=n; const after=level();
  if(after>before){ const reward=60*after; S.caps+=reward; toast(`⭐ Level ${after}! +${reward} caps. New buildings & crops unlocked!`,'good'); sfx('level'); if(window.__scene) window.__scene.celebrate(); }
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
  const t=document.createElement('div'); t.className='toast '+cls; t.textContent=msg;
  $('toastWrap').appendChild(t);
  setTimeout(()=>{ t.style.opacity='0'; t.style.transition='opacity .4s'; setTimeout(()=>t.remove(),420); },3400);
  while($('toastWrap').children.length>3) $('toastWrap').firstChild.remove();
}
function refreshHud(){
  $('resCaps').textContent=S.caps; $('resScrap').textContent=S.inv.scrap||0;
  $('resFood').textContent=foodTotal(); $('resPop').textContent=S.pop+'/'+popCap();
  $('resDef').textContent=defence(); $('levelBadge').textContent=level();
  const cur=LEVELS[level()-1]||0, next=xpNext();
  $('xpBar').style.width=(next?clamp((S.xp-cur)/(next-cur)*100,0,100):100)+'%';
  $('xpText').textContent=next?`${S.xp-cur}/${next-cur} XP`:'MAX';
  $('soundBtn').textContent=S.sound?'🔊':'🔇';
  const canOrder=S.orders.some(o=>hasItems(o.want));
  $('ordersBadge').classList.toggle('hidden',!canOrder);
  $('scavBadge').classList.toggle('hidden',!(S.expedition&&S.expedition.readyAt<=now()));
  $('questBadge').classList.toggle('hidden',!QUESTS.some(q=>!S.questsClaimed.includes(q.id)&&questProgress(q)>=q.goal));
  updateHint(); updateRaidBanner();
}
function questProgress(q){ return q.track==='pop'?S.pop:(S.stats[q.track]||0); }
function updateHint(){
  const h=$('hint'); let msg='';
  const field=S.lots.find(l=>l.type==='field');
  const readyField=S.lots.find(l=>l.type==='field'&&l.crop&&l.readyAt<=now());
  const pen=S.lots.find(l=>l.type==='pen'&&l.animal);
  if(buildMode){ msg=`🏗️ Tap a glowing empty lot to build your ${BUILDINGS[buildMode].name}. Tap Build again to cancel.`; }
  else if(S.stats.harvests===0 && !S.lots.some(l=>l.type==='field'&&l.crop)) msg='🌱 Tap a field plot and plant some wheat — the haven needs food!';
  else if(readyField) msg='🌾 Your crop is ready! Tap the field to harvest it.';
  else if(S.stats.harvests>0 && S.stats.eggs===0 && pen && !pen.readyAt) msg='🐔 Tap the chicken pen and feed your chickens wheat.';
  else if(S.stats.orders===0 && S.orders.some(o=>hasItems(o.want))) msg='📋 An order can be filled! Open Orders to earn caps and XP.';
  else if(S.stats.cleared===0) msg='🧱 Tap a rubble pile to clear it — you\'ll find scrap and room to build.';
  if(msg){ h.textContent=msg; h.classList.remove('hidden'); } else h.classList.add('hidden');
}
function updateRaidBanner(){
  const b=$('raidBanner'); const left=S.nextRaid-now();
  if(left<10*60*1000){ b.textContent=`⚠️ Raiders spotted! They arrive in ${fmtTime(left/1000)} — defence ${defence()}`; b.classList.remove('hidden'); }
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
  const tree=(key,dead,pine)=>makeCanvas(scene,key,180,240,(c)=>{
    c.fillStyle='rgba(30,18,8,.28)'; c.beginPath(); c.ellipse(90,222,58,16,0,0,7); c.fill();
    c.strokeStyle=dead?'#4c3a2c':'#6b4423'; c.lineCap='round';
    c.lineWidth=17; c.beginPath(); c.moveTo(90,228); c.quadraticCurveTo(84,170,90,118); c.stroke();
    c.lineWidth=9;
    [[90,150,48,104],[90,138,132,96],[90,118,66,66],[90,112,118,58]].forEach(([x1,y1,x2,y2])=>{c.beginPath();c.moveTo(x1,y1);c.quadraticCurveTo((x1+x2)/2,y1-18,x2,y2);c.stroke();});
    if(dead){ c.lineWidth=5; [[48,104,30,76],[132,96,152,70],[66,66,54,38]].forEach(([x1,y1,x2,y2])=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}); return; }
    if(pine){ const cols=['#2f6b35','#3c8442','#4da354']; for(let i=0;i<4;i++){ const y=150-i*34,w=86-i*15; c.fillStyle=cols[i%3]; c.beginPath(); c.moveTo(90-w/2,y); c.lineTo(90,y-58); c.lineTo(90+w/2,y); c.closePath(); c.fill(); } return; }
    const cols=['#3e7d32','#55a03e','#74bd4e','#93d465'];
    for(let i=0;i<46;i++){ const a=Math.random()*7,r=Math.random()*58; blob(c,90+Math.cos(a)*r,82+Math.sin(a)*r*.72,17+Math.random()*24,cols[i%4]); }
    for(let i=0;i<16;i++) blob(c,58+Math.random()*64,44+Math.random()*58,7+Math.random()*10,'rgba(210,245,150,.55)');
  });
  tree('tree',false,false); tree('pine',false,true); tree('deadtree',true,false);
  makeCanvas(scene,'rubble',220,150,(c)=>{
    c.fillStyle='rgba(30,18,8,.3)'; c.beginPath(); c.ellipse(110,132,88,20,0,0,7); c.fill();
    const cols=['#8d8578','#a39a89','#6f675c','#b7ab96','#7d7466'];
    for(let i=0;i<34;i++){ const x=28+Math.random()*164,y=72+Math.random()*52,w=18+Math.random()*42,h=12+Math.random()*26;
      c.fillStyle=cols[i%5]; c.beginPath(); c.moveTo(x,y); c.lineTo(x+w*.4,y-h); c.lineTo(x+w,y-h*.4); c.lineTo(x+w*.8,y+6); c.closePath(); c.fill();
      c.fillStyle='rgba(255,255,255,.16)'; c.beginPath(); c.moveTo(x,y); c.lineTo(x+w*.4,y-h); c.lineTo(x+w*.62,y-h*.25); c.closePath(); c.fill(); }
    c.strokeStyle='#5a4632'; c.lineWidth=7; c.beginPath(); c.moveTo(48,118); c.lineTo(150,58); c.stroke();
    c.strokeStyle='#8a4a2a'; c.lineWidth=4; c.beginPath(); c.moveTo(160,122); c.quadraticCurveTo(178,88,166,54); c.stroke();
    for(let i=0;i<12;i++) blob(c,40+Math.random()*140,96+Math.random()*34,4+Math.random()*7,'rgba(105,145,70,.8)');
  });
  makeCanvas(scene,'fence',220,130,(c)=>{
    c.strokeStyle='#7a532c'; c.lineCap='round';
    const post=(x,y)=>{ c.lineWidth=9; c.beginPath(); c.moveTo(x,y); c.lineTo(x,y-42); c.stroke(); c.fillStyle='#96693a'; c.beginPath(); c.arc(x,y-44,6,0,7); c.fill(); };
    c.lineWidth=7;
    c.beginPath(); c.moveTo(14,86); c.lineTo(110,118); c.lineTo(206,86); c.stroke();
    c.beginPath(); c.moveTo(14,66); c.lineTo(110,98); c.lineTo(206,66); c.stroke();
    [14,46,78,110,142,174,206].forEach((x,i)=>post(x,86+Math.abs(3-i)*-10+ (i===3?32:Math.abs(3-i)<2?21:10)));
  });
  makeCanvas(scene,'barrel',80,100,(c)=>{
    c.fillStyle='rgba(30,18,8,.3)'; c.beginPath(); c.ellipse(40,92,30,8,0,0,7); c.fill();
    const g=c.createLinearGradient(12,0,68,0); g.addColorStop(0,'#6d4a26'); g.addColorStop(.5,'#a9743d'); g.addColorStop(1,'#5d3d20');
    c.fillStyle=g; c.beginPath(); c.ellipse(40,24,27,11,0,0,7); c.fill(); c.fillRect(13,24,54,62); c.beginPath(); c.ellipse(40,86,27,11,0,0,7); c.fill();
    c.strokeStyle='#4c4c52'; c.lineWidth=5; [36,58,78].forEach(y=>{c.beginPath();c.ellipse(40,y,28,10,0,0,Math.PI);c.stroke();});
  });
  makeCanvas(scene,'crate',110,100,(c)=>{
    c.fillStyle='rgba(30,18,8,.3)'; c.beginPath(); c.ellipse(55,92,46,10,0,0,7); c.fill();
    c.fillStyle='#b0824c'; c.beginPath(); c.moveTo(55,8); c.lineTo(104,32); c.lineTo(55,56); c.lineTo(6,32); c.closePath(); c.fill();
    c.fillStyle='#8a6136'; c.beginPath(); c.moveTo(6,32); c.lineTo(55,56); c.lineTo(55,94); c.lineTo(6,70); c.closePath(); c.fill();
    c.fillStyle='#75502c'; c.beginPath(); c.moveTo(104,32); c.lineTo(55,56); c.lineTo(55,94); c.lineTo(104,70); c.closePath(); c.fill();
    c.strokeStyle='rgba(70,45,20,.65)'; c.lineWidth=4; c.beginPath(); c.moveTo(6,32); c.lineTo(104,70); c.moveTo(104,32); c.lineTo(6,70); c.stroke();
  });
  makeCanvas(scene,'lamp',90,190,(c)=>{
    c.strokeStyle='#3d3a36'; c.lineWidth=8; c.lineCap='round'; c.beginPath(); c.moveTo(45,186); c.lineTo(45,44); c.quadraticCurveTo(45,22,70,24); c.stroke();
    const g=c.createRadialGradient(72,42,2,72,42,34); g.addColorStop(0,'rgba(255,220,130,.95)'); g.addColorStop(1,'rgba(255,190,80,0)');
    c.fillStyle=g; c.beginPath(); c.arc(72,42,34,0,7); c.fill(); blob(c,72,42,10,'#ffe9a8');
  });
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
  makeCanvas(scene,'sprout',120,80,(c)=>{ for(let i=0;i<8;i++){ const x=18+i*13,y=58-(i%3)*8; c.strokeStyle='#5da244'; c.lineWidth=3.5; c.beginPath(); c.moveTo(x,y); c.lineTo(x,y-18); c.stroke(); c.fillStyle='#74bd4e'; c.beginPath(); c.ellipse(x-6,y-20,8,4,-.7,0,7); c.fill(); c.beginPath(); c.ellipse(x+6,y-23,8,4,.7,0,7); c.fill(); } });
}

/* ---------- Phaser scene ---------- */
let buildMode=null;
const iso=(x,y)=>({x:(x-y)*(TILE_W/2), y:(x+y)*(TILE_H/2)});
class HavenScene extends Phaser.Scene{
  constructor(){ super('haven'); this.lotViews=new Map(); this.dragging=false; }
  preload(){
    // Phaser's loader rejects data: URIs, so decode each embedded sprite to a Blob URL.
    const blobUrl=uri=>{ const comma=uri.indexOf(','), mime=uri.slice(5,uri.indexOf(';')), bin=atob(uri.slice(comma+1));
      const bytes=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([bytes],{type:mime})); };
    const img=(key,file)=>this.load.image(key,blobUrl(window.ASSETS[file]));
    ['grass','grass2','dirt','dirt2','road','water','sand','pavement','plaza','grasspath'].forEach(k=>img(k,k));
    [1,3,4,14,18,21,30,36,37,42,49,85,93,99,100,101,106,107,108,109,113,114,115,116,117,122,123,124,125].forEach(n=>img('building'+n,'building'+n));
    [57,62,65,66,69,70,71,74,75,76,77,81,82,83,84,88,90,91,96,98,112].forEach(n=>img('roof'+n,'roof'+n));
    ['chicken','cow','goat','pig','duck','rabbit','dog'].forEach(a=>img('animal-'+a,'animal-'+a));
    ['survivor-f','survivor-m','townie-f','townie-m','zombie'].forEach(k=>{ ['idle','walk0','walk1','walk2','walk3'].forEach(p=>img(`${k}-${p}`,`${k}-${p}`)); });
    ['vehicle-taxi-se','vehicle-police-se','vehicle-ambulance-se'].forEach(k=>img(k,k));
    this.load.on('progress',p=>{ $('loadingFill').style.width=(5+p*95)+'%'; });
    this.load.on('loaderror',f=>console.warn('asset failed',f.key));
  }
  create(){
    window.__scene=this;
    generateTextures(this);
    this.world=this.add.container(0,0);
    this.drawTerrain(); this.drawDecor(); this.refreshLots();
    this.spawnWanderers(); this.atmosphere();
    const cam=this.cameras.main;
    cam.setBackgroundColor('#87a8b8');
    const c=iso(6,6); cam.centerOn(c.x,c.y+40); cam.setZoom(Math.min(1.05,Math.max(.46,innerWidth/780)));
    this.setupInput();
    $('loading').style.display='none';
    refreshHud(); ensureOrders(); save();
    this.time.addEvent({delay:1000,loop:true,callback:()=>this.tick()});
    if(S.stats.harvests===0) setTimeout(()=>toast('🏚️ Welcome to Ashfall Haven! Rebuild the town, feed your people, keep raiders out.'),600);
  }
  terrainAt(x,y){
    if(x>=10&&y>=10) return 'water';
    if(x===11&&y===9||x===9&&y===11) return 'sand';
    if(x===6||y===6) return 'road';
    if(x>=5&&x<=7&&y>=5&&y<=7) return 'plaza';
    if(y>=9&&x>=3&&x<=7) return (x+y)%2?'dirt':'dirt2';
    if((x*7+y*13)%11===0) return 'grasspath';
    return (x+y)%3===0?'grass2':'grass';
  }
  drawTerrain(){
    // water backdrop
    const g=this.add.graphics().setDepth(-100);
    g.fillGradientStyle(0x9fc3cf,0x9fc3cf,0x5f8a9c,0x5f8a9c,1); g.fillRect(-1600,-700,3200,2200);
    g.fillStyle(0xe8d9ae,.55); g.fillEllipse(0,470,1250,760);
    for(let y=0;y<GRID;y++) for(let x=0;x<GRID;x++){
      const p=iso(x,y), key=this.terrainAt(x,y);
      const t=this.add.image(p.x,p.y,key).setOrigin(.5,0).setDepth(x+y);
      t.setDisplaySize(TILE_W*1.02,TILE_W*1.02*(99/132));
      if(key==='grass'||key==='grass2') t.setTint((x*3+y)%4===0?0xd8e6b8:0xffffff);
      if(key==='water') this.tweens.add({targets:t,alpha:.82,duration:1600+((x+y)%5)*220,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    }
    // scattered detail: flowers, stones, grass tufts
    const dg=this.add.graphics().setDepth(40);
    for(let i=0;i<130;i++){
      const x=Math.random()*GRID,y=Math.random()*GRID,p=iso(x,y);
      if(this.terrainAt(Math.floor(x),Math.floor(y))==='water') continue;
      const r=Math.random();
      if(r<.45){ dg.fillStyle([0xffd23a,0xff8fb3,0xffffff,0xc39bff][i%4],.95); dg.fillCircle(p.x,p.y+30,2.6); }
      else if(r<.75){ dg.lineStyle(2,0x5da244,.9); dg.lineBetween(p.x,p.y+34,p.x-3,p.y+24); dg.lineBetween(p.x+3,p.y+34,p.x+6,p.y+25); }
      else { dg.fillStyle(0x9a9184,.9); dg.fillEllipse(p.x,p.y+33,9,5); }
    }
  }
  drawDecor(){
    const decor=[
      [0,2,'tree',150],[1,0,'pine',160],[0,6,'deadtree',145],[1,11,'tree',155],[11,1,'pine',165],
      [12,4,'tree',150],[12,8,'deadtree',140],[4,0,'tree',135],[8,0,'pine',150],[0,10,'pine',150],
      [12,9,'tree',140],[3,12,'deadtree',135],[9,12,'tree',145]
    ];
    decor.forEach(([x,y,key,h])=>{ const p=iso(x,y); const s=this.add.image(p.x,p.y+52,key).setOrigin(.5,1).setDepth(x+y+8); s.setDisplaySize(h*.75,h); });
    const props=[[7,6,'lamp',95],[5,6,'lamp',95],[6,5,'barrel',52],[7,7,'crate',64],[5,7,'barrel',52],[8,6,'crate',60]];
    props.forEach(([x,y,key,h])=>{ const p=iso(x,y); const s=this.add.image(p.x+26,p.y+58,key).setOrigin(.5,1).setDepth(x+y+9); s.setDisplaySize(h*(key==='lamp'?.47:key==='crate'?1.1:.8),h); });
    // rusted wrecks
    [[10,5,'vehicle-taxi-se'],[2,9,'vehicle-police-se'],[11,7,'vehicle-ambulance-se']].forEach(([x,y,key])=>{
      if(!this.textures.exists(key)) return;
      const p=iso(x,y); const s=this.add.image(p.x,p.y+56,key).setOrigin(.5,1).setDepth(x+y+8).setTint(0x8f7460);
      s.setDisplaySize(128,128*(s.height/s.width)); s.setAngle(x%2?2:-2);
    });
  }
  lotDepth(lot){ return 100+(lot.x+lot.y)*2; }
  refreshLots(){ S.lots.forEach(lot=>this.renderLot(lot)); }
  renderLot(lot){
    const old=this.lotViews.get(lot.id); if(old) old.destroy();
    const p=iso(lot.x,lot.y);
    const cont=this.add.container(p.x,p.y).setDepth(this.lotDepth(lot));
    const shadow=this.add.image(0,58,'shadow').setDisplaySize(150,72).setAlpha(.8);
    cont.add(shadow);
    const addImg=(key,x,y,w,h,originY=1)=>{ const im=this.add.image(x,y,key).setOrigin(.5,originY); if(w) im.setDisplaySize(w,h||w*(im.height/im.width)); cont.add(im); return im; };
    let badge=null, label='';
    if(lot.type==='rubble'){
      addImg('rubble',0,66,178,122);
      label='🧱 Rubble';
      badge=this.makeBadge(cont,'⛏️');
    } else if(lot.type==='empty'){
      const g=this.add.graphics(); const glow=!!buildMode;
      g.lineStyle(3,glow?0xffd23a:0xffffff,glow?.95:.35);
      g.beginPath(); g.moveTo(0,4); g.lineTo(58,33); g.lineTo(0,62); g.lineTo(-58,33); g.closePath(); g.strokePath();
      if(glow){ g.fillStyle(0xffd23a,.16); g.fillPath(); }
      cont.add(g); label='';
      if(glow) this.tweens.add({targets:g,alpha:.35,duration:650,yoyo:true,repeat:-1});
    } else if(lot.type==='field'){
      const soil=this.add.image(0,0,(lot.x+lot.y)%2?'dirt':'dirt2').setOrigin(.5,0);
      soil.setDisplaySize(TILE_W*1.02,TILE_W*1.02*(99/132)); soil.setTint(0xc9a06a); cont.add(soil);
      if(lot.crop){
        const crop=CROPS[lot.crop], total=crop.time*1000, left=lot.readyAt-now();
        const stage=left<=0?2:(left<total*.45?1:0);
        const im=addImg(`crop-${lot.crop}-${stage}`,0,64,190,130);
        this.tweens.add({targets:im,angle:1.1,duration:1500+lot.x*90,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
        label='';
        if(left<=0) badge=this.makeBadge(cont,'🌾');
        else this.makeProgress(cont,1-left/total);
      } else { addImg('sprout',0,58,110,74).setAlpha(.55); label=''; }
    } else if(lot.type==='pen'){
      addImg('fence',0,72,196,116);
      if(lot.animal){
        const a=ANIMALS[lot.animal];
        for(let i=0;i<Math.min(lot.count,4);i++){
          const im=addImg(a.img,-36+i*24,58+(i%2)*9,40,40);
          this.tweens.add({targets:im,y:im.y-4,duration:620+i*130,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
        }
        label='';
        if(lot.readyAt&&lot.readyAt<=now()) badge=this.makeBadge(cont,itemIcon(a.product));
        else if(lot.readyAt) this.makeProgress(cont,1-(lot.readyAt-now())/(a.time*1000));
        else badge=this.makeBadge(cont,'🍽️');
      } else label='';
    } else if(lot.type==='building'){
      const b=BUILDINGS[lot.kind];
      const base=addImg(b.img,0,66,138);
      if(b.roof) addImg(b.roof,0,66-48,138);
      if(lot.kind==='watchtower'){ addImg('building37',0,66-76,98); addImg('roof88',0,66-116,98); }
      if(lot.ruined){
        base.setTint(0x8f8578);
        addImg('rubble',-34,72,110,76).setAlpha(.92);
        const g=this.add.graphics(); g.lineStyle(3,0x3a332b,.75);
        g.lineBetween(-28,-38,-8,8); g.lineBetween(-8,8,-22,34); g.lineBetween(30,-52,18,-8);
        cont.add(g);
        label=`Ruined ${b.name}`;
        badge=this.makeBadge(cont,'🔨');
      } else {
        label=`${b.icon} ${b.name}`;
        const ready=(lot.queue||[]).some(q=>q.readyAt<=now());
        if(ready) badge=this.makeBadge(cont,'🎁');
        else if((lot.queue||[]).length) this.makeProgress(cont,.5);
        if(['bakery','workshop','kitchen','shelter','hall'].includes(lot.kind)) this.smoke(cont,34,-92);
      }
    }
    // label
    if(label){
      const txt=this.add.text(0,74,label,{fontFamily:'Nunito',fontSize:'12.5px',fontStyle:'bold',color:'#fff7e8',backgroundColor:'rgba(35,24,15,.72)',padding:{x:7,y:3}}).setOrigin(.5,0);
      cont.add(txt);
    }
    // hit area
    const zone=this.add.zone(0,10,150,150).setInteractive({useHandCursor:true});
    zone.on('pointerdown',()=>{ this.downLot=lot; this.downAt={x:this.input.activePointer.x,y:this.input.activePointer.y}; });
    cont.add(zone); cont.sendToBack(shadow);
    this.lotViews.set(lot.id,cont);
    return cont;
  }
  makeBadge(cont,emoji){
    const bg=this.add.circle(46,-66,21,0xffc44d).setStrokeStyle(3,0xffffff);
    const t=this.add.text(46,-66,emoji,{fontSize:'21px'}).setOrigin(.5);
    cont.add([bg,t]);
    this.tweens.add({targets:[bg,t],y:'-=8',duration:620,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    return bg;
  }
  makeProgress(cont,frac){
    const bg=this.add.rectangle(0,-58,86,11,0x2b2118,.85).setStrokeStyle(1,0xc98d4b);
    const bar=this.add.rectangle(-41,-58,82*clamp(frac,0,1),7,0x8fd95e).setOrigin(0,.5);
    cont.add([bg,bar]);
  }
  smoke(cont,x,y){
    const emitter=this.add.particles(x,y,'smoke',{speed:{min:6,max:16},angle:{min:245,max:295},scale:{start:.35,end:1.1},alpha:{start:.5,end:0},lifespan:3400,frequency:520,blendMode:'NORMAL'});
    cont.add(emitter);
  }
  spawnWanderers(){
    this.wanderers=[];
    const keys=['survivor-f','survivor-m','townie-f','townie-m'];
    for(let i=0;i<5;i++){
      const p=iso(6,3+i);
      const s=this.add.image(p.x,p.y+56,keys[i%4]+'-idle').setOrigin(.5,1).setDepth(220).setDisplaySize(44,59);
      this.wanderers.push(s); this.wander(s,keys[i%4]);
    }
    const dogP=iso(4,6);
    const dog=this.add.image(dogP.x,dogP.y+54,'animal-dog').setOrigin(.5,1).setDepth(221).setDisplaySize(42,42);
    this.wanderers.push(dog); this.wander(dog,null);
  }
  wander(sprite,key){
    const tx=rand(2,10), ty=Math.random()<.5?6:rand(2,10), p=iso(tx,ty);
    const dist=Phaser.Math.Distance.Between(sprite.x,sprite.y,p.x,p.y+56);
    sprite.setFlipX(p.x<sprite.x);
    let frame=0;
    const anim=key?this.time.addEvent({delay:170,loop:true,callback:()=>{ frame=(frame+1)%4; sprite.setTexture(`${key}-walk${frame}`); }}):null;
    this.tweens.add({targets:sprite,x:p.x,y:p.y+56,duration:Math.max(1200,dist*14),ease:'Sine.easeInOut',onComplete:()=>{
      if(anim) anim.remove(); if(key) sprite.setTexture(key+'-idle');
      this.time.delayedCall(rand(600,2600),()=>this.wander(sprite,key));
    }});
  }
  atmosphere(){
    // warm sun glow + drifting fog + ash fall
    const sun=this.add.circle(-520,-330,150,0xffdf9e,.5).setDepth(400).setScrollFactor(.25);
    this.tweens.add({targets:sun,alpha:.34,duration:4200,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    for(let i=0;i<5;i++){
      const fog=this.add.image(-700+i*360,120+i*105,'fog').setDepth(390).setAlpha(.32).setScale(1.6);
      this.tweens.add({targets:fog,x:fog.x+260,duration:26000+i*5000,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
    }
    this.add.particles(0,-420,'ashdot',{
      x:{min:-900,max:900}, speedY:{min:22,max:58}, speedX:{min:-16,max:10},
      scale:{min:.35,max:1.15}, alpha:{min:.25,max:.8}, lifespan:15000, frequency:90, blendMode:'ADD'
    }).setDepth(410);
  }
  celebrate(){
    for(let i=0;i<46;i++){
      const p=iso(6,6);
      const s=this.add.image(p.x+rand(-160,160),p.y-40,'ashdot').setDepth(500).setTint([0xffd23a,0x8fd95e,0xff8fb3,0x7ec8ff][i%4]).setScale(1.6);
      this.tweens.add({targets:s,y:s.y-rand(90,240),x:s.x+rand(-70,70),alpha:0,angle:rand(-180,180),duration:rand(900,1700),onComplete:()=>s.destroy()});
    }
  }
  burst(lot,emoji){
    const p=iso(lot.x,lot.y);
    const t=this.add.text(p.x,p.y-30,emoji,{fontSize:'34px'}).setOrigin(.5).setDepth(510);
    this.tweens.add({targets:t,y:p.y-110,alpha:0,scale:1.5,duration:950,ease:'Cubic.easeOut',onComplete:()=>t.destroy()});
    for(let i=0;i<14;i++){
      const s=this.add.image(p.x,p.y,'ashdot').setDepth(505).setTint(0xffd98a).setScale(1.2);
      this.tweens.add({targets:s,x:p.x+rand(-80,80),y:p.y-rand(30,120),alpha:0,duration:rand(500,950),onComplete:()=>s.destroy()});
    }
  }
  setupInput(){
    const cam=this.cameras.main;
    this.input.addPointer(2);
    let lastDist=0;
    this.input.on('pointermove',pointer=>{
      const pointers=this.input.manager.pointers.filter(p=>p.isDown);
      if(pointers.length===2){
        const d=Phaser.Math.Distance.Between(pointers[0].x,pointers[0].y,pointers[1].x,pointers[1].y);
        if(lastDist) cam.setZoom(clamp(cam.zoom*(d/lastDist),.42,1.9));
        lastDist=d; this.dragging=true; return;
      }
      if(pointer.isDown && pointer.getDistance()>7){
        this.dragging=true;
        cam.scrollX-=(pointer.x-pointer.prevPosition.x)/cam.zoom;
        cam.scrollY-=(pointer.y-pointer.prevPosition.y)/cam.zoom;
      }
    });
    this.input.on('pointerup',pointer=>{
      lastDist=0;
      const moved=this.downAt?Phaser.Math.Distance.Between(pointer.x,pointer.y,this.downAt.x,this.downAt.y):99;
      if(this.downLot && moved<12 && !this.dragging) onLotTap(this.downLot);
      else if(this.downLot && moved<12) onLotTap(this.downLot);
      this.downLot=null; this.downAt=null;
      setTimeout(()=>this.dragging=false,30);
    });
    this.input.on('wheel',(pointer,objs,dx,dy)=>{ cam.setZoom(clamp(cam.zoom*(dy>0?.9:1.11),.42,1.9)); });
  }
  tick(){
    let changed=false;
    S.lots.forEach(lot=>{
      const wasReady=lot._readyShown;
      const isReady=(lot.type==='field'&&lot.crop&&lot.readyAt<=now())||(lot.type==='pen'&&lot.readyAt&&lot.readyAt<=now())||(lot.type==='building'&&(lot.queue||[]).some(q=>q.readyAt<=now()));
      if(isReady&&!wasReady){ lot._readyShown=true; this.renderLot(lot); }
      if(!isReady&&wasReady){ lot._readyShown=false; }
      if((lot.type==='field'&&lot.crop&&lot.readyAt>now())||(lot.type==='pen'&&lot.readyAt>now())) this.renderLot(lot);
    });
    // survivors eat + arrive
    if(now()-S.lastFed>5*60*1000){
      S.lastFed=now();
      const need=Math.ceil(S.pop/2);
      let eaten=0;
      const foods=Object.keys(S.inv).filter(id=>ITEMS[id]&&ITEMS[id].food>0).sort((a,b)=>ITEMS[a].food-ITEMS[b].food);
      for(const id of foods){ while(eaten<need&&(S.inv[id]||0)>0){ addItem(id,-1); eaten+=ITEMS[id].food; } if(eaten>=need) break; }
      if(eaten<need){ toast('🍞 Your survivors are hungry! Grow and cook more food.','bad'); }
      else if(S.pop<popCap()&&Math.random()<.65){ S.pop++; toast('🧑 A new survivor joined Ashfall Haven!','good'); this.spawnWanderers(); }
      changed=true;
    }
    if(now()>=S.nextRaid) resolveRaid();
    if(S.expedition&&S.expedition.readyAt<=now()&&!S.expedition.notified){ S.expedition.notified=true; toast('🎒 Your scavengers are back! Collect their haul.','good'); sfx('coin'); }
    refreshHud(); if(changed) save();
  }
}

/* ---------- actions ---------- */
function afterAction(lot,emoji){
  save(); refreshHud();
  if(window.__scene&&lot){ window.__scene.renderLot(lot); if(emoji) window.__scene.burst(lot,emoji); }
}
function onLotTap(lot){
  sfx('tap');
  if(buildMode){
    if(lot.type==='empty'){ placeBuilding(lot,buildMode); return; }
    toast('🏗️ Pick a glowing empty lot for that building.'); return;
  }
  if(lot.type==='rubble') return openRubble(lot);
  if(lot.type==='empty') return openPanel('build');
  if(lot.type==='field') return openField(lot);
  if(lot.type==='pen') return openPen(lot);
  if(lot.type==='building') return lot.ruined?openRepair(lot):openBuilding(lot);
}
function placeBuilding(lot,kind){
  const b=BUILDINGS[kind];
  if(level()<b.level) return toast(`🔒 Unlocks at level ${b.level}`,'bad');
  if(!hasItems(b.cost)) return toast('Not enough resources for that yet.','bad');
  payCost(b.cost);
  if(kind==='field'){ lot.type='field'; lot.crop=null; lot.readyAt=0; }
  else if(kind==='coop'){ lot.type='pen'; lot.animal=null; lot.count=0; lot.readyAt=0; }
  else { lot.type='building'; lot.kind=kind; lot.queue=[]; lot.ruined=false; }
  S.stats.built++; gainXp(12); buildMode=null; closeSheet();
  toast(`${b.icon} ${b.name} built!`,'good'); sfx('build'); afterAction(lot,'🏗️');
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
    toast(`🛡️ Raiders turned away! Defence ${def} beat ${strength}. Looted +${loot} caps.`,'good'); sfx('level');
  } else {
    const lost=Math.min(S.caps,rand(30,80)); S.caps-=lost;
    const foods=Object.keys(S.inv).filter(id=>ITEMS[id]&&ITEMS[id].food>0);
    if(foods.length) addItem(foods[0],-Math.min(3,S.inv[foods[0]]));
    toast(`⚠️ Raiders slipped in (defence ${def} vs ${strength}) and stole ${lost} caps + food. Build a watchtower!`,'bad'); sfx('bad');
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
function closeSheet(){ $('sheet').classList.add('hidden'); $('sheetBackdrop').classList.add('hidden'); currentPanel=null; }
$('sheetClose').onclick=closeSheet;
$('sheetBackdrop').onclick=closeSheet;
$('soundBtn').onclick=()=>{ S.sound=!S.sound; save(); refreshHud(); if(S.sound) sfx('coin'); };
document.querySelectorAll('#bottomNav button').forEach(btn=>{
  btn.onclick=()=>{ sfx('tap'); if(buildMode&&btn.dataset.panel==='build'){ buildMode=null; window.__scene.refreshLots(); refreshHud(); closeSheet(); return; } openPanel(btn.dataset.panel); };
});
function openPanel(name){
  currentPanel=name;
  ({build:panelBuild,orders:panelOrders,scavenge:panelScavenge,barn:panelBarn,quests:panelQuests,town:panelTown}[name]||panelBuild)();
}
function thumbHtml(kind){
  const b=BUILDINGS[kind];
  return b&&b.img?`<img class="thumb" src="${window.ASSETS[b.img]}" alt="">`:`<div class="emoji-thumb">${b?b.icon:'🏗️'}</div>`;
}
function panelBuild(){
  const cards=Object.entries(BUILDINGS).map(([kind,b])=>{
    const locked=level()<b.level, afford=hasItems(b.cost);
    return `<div class="card">${thumbHtml(kind)}<h3>${b.icon} ${b.name}</h3><p>${b.desc}</p>
      <p class="cost">${locked?`🔒 Level ${b.level}`:costHtml(b.cost)}</p>
      <button class="btn small ${afford&&!locked?'amber':''}" ${locked||!afford?'disabled':''} onclick="startBuild('${kind}')">${locked?'Locked':'Build'}</button></div>`;
  }).join('');
  openSheet('🏗️ Build',`<p class="muted">Pick a building, then tap a glowing empty lot. Clear rubble to make room. Caps 🪙 ${S.caps} · Scrap 🔩 ${S.inv.scrap||0} · Wood 🪵 ${S.inv.wood||0}</p><div class="grid">${cards}</div>`);
}
window.startBuild=kind=>{
  buildMode=kind; closeSheet(); window.__scene.refreshLots(); refreshHud();
  toast(`🏗️ Tap a glowing empty lot to build the ${BUILDINGS[kind].name}.`);
};
function openRubble(lot){
  openSheet('🧱 Rubble Pile',`<div class="card"><div class="row"><div class="emoji-thumb">🧱</div><div class="grow">
    <h3>Clear this rubble</h3><p>Salvage scrap and wood, and free the lot for building.</p>
    <p class="cost">Cost 🪙 15 caps</p></div></div>
    <button class="btn big-cta" ${S.caps<15?'disabled':''} onclick="clearRubble('${lot.id}')">⛏️ Clear rubble</button></div>`);
}
window.clearRubble=id=>{
  const lot=S.lots.find(l=>l.id===id); if(!lot||S.caps<15) return;
  S.caps-=15; const scrap=rand(5,12), wood=rand(2,7);
  addItem('scrap',scrap); addItem('wood',wood);
  lot.type='empty'; S.stats.cleared++; gainXp(8); closeSheet();
  toast(`🧱 Cleared! +${scrap} scrap, +${wood} wood.`,'good'); sfx('build'); afterAction(lot,'🔩');
};
function openRepair(lot){
  const b=BUILDINGS[lot.kind], cost=repairCost(lot);
  openSheet(`🔨 Ruined ${b.name}`,`<div class="card"><div class="row">${thumbHtml(lot.kind)}<div class="grow">
    <h3>Repair the ${b.name}</h3><p>${b.desc}</p><p class="cost">${costHtml(cost)}</p></div></div>
    <button class="btn big-cta" ${hasItems(cost)?'':'disabled'} onclick="repairBuilding('${lot.id}')">🔨 Repair it</button>
    <p class="muted">Scavenge expeditions and clearing rubble are great sources of scrap.</p></div>`);
}
window.repairBuilding=id=>{
  const lot=S.lots.find(l=>l.id===id); if(!lot) return;
  const cost=repairCost(lot); if(!hasItems(cost)) return toast('Not enough resources.','bad');
  payCost(cost); lot.ruined=false; S.stats.built++; gainXp(14); closeSheet();
  toast(`${BUILDINGS[lot.kind].icon} ${BUILDINGS[lot.kind].name} repaired!`,'good'); sfx('build'); afterAction(lot,'✨');
};
function openField(lot){
  if(lot.crop){
    const crop=CROPS[lot.crop], left=lot.readyAt-now();
    if(left<=0){
      openSheet('🌾 Ready to Harvest',`<div class="card"><h3>${crop.name} is ripe!</h3>
        <p>Harvest for ${crop.yield}× ${itemName(lot.crop)} and +${crop.xp} XP.</p>
        <button class="btn big-cta" onclick="harvestField('${lot.id}')">🌾 Harvest</button></div>`);
    } else {
      const total=crop.time*1000;
      openSheet('🌱 Growing',`<div class="card"><h3>${crop.name}</h3><p>Ready in <b>${fmtTime(left/1000)}</b></p>
        <div class="progress"><div style="width:${clamp(100-left/total*100,0,100)}%"></div></div>
        <p class="muted">Crops keep growing while you're away.</p></div>`);
    }
    return;
  }
  const cards=Object.entries(CROPS).map(([id,c])=>{
    const locked=level()<c.level;
    return `<div class="card"><div class="emoji-thumb">${itemIcon(id)}</div><h3>${c.name}</h3>
      <p>⏱️ ${fmtTime(c.time)} · yields ${c.yield} · +${c.xp} XP</p>
      <p class="cost">${locked?`🔒 Level ${c.level}`:'🪙 '+c.cost+' caps'}</p>
      <button class="btn small" ${locked||S.caps<c.cost?'disabled':''} onclick="plantCrop('${lot.id}','${id}')">${locked?'Locked':'Plant'}</button></div>`;
  }).join('');
  openSheet('🌱 Plant a Crop',`<div class="grid">${cards}</div>`);
}
window.plantCrop=(lotId,cropId)=>{
  const lot=S.lots.find(l=>l.id===lotId), c=CROPS[cropId];
  if(!lot||S.caps<c.cost) return;
  S.caps-=c.cost; lot.crop=cropId; lot.readyAt=now()+c.time*1000; lot._readyShown=false;
  closeSheet(); toast(`🌱 ${c.name} planted — ready in ${fmtTime(c.time)}.`); sfx('harvest'); afterAction(lot,'🌱');
};
window.harvestField=lotId=>{
  const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.crop||lot.readyAt>now()) return;
  const c=CROPS[lot.crop];
  addItem(lot.crop,c.yield); gainXp(c.xp); S.stats.harvests++;
  toast(`🌾 Harvested ${c.yield}× ${itemName(lot.crop)}!`,'good'); sfx('harvest');
  lot.crop=null; lot.readyAt=0; lot._readyShown=false; closeSheet(); afterAction(lot,itemIcon(lot.crop||'wheat'));
};
function openPen(lot){
  if(!lot.animal){
    const cards=Object.entries(ANIMALS).map(([id,a])=>{
      const locked=level()<a.level;
      return `<div class="card"><img class="thumb" src="${window.ASSETS[a.img]}" alt=""><h3>${a.name}</h3>
        <p>Eats ${Object.entries(a.feed).map(([f,n])=>n+' '+itemName(f)).join(', ')} → ${itemIcon(a.product)} ${itemName(a.product)} every ${fmtTime(a.time)}</p>
        <p class="cost">${locked?`🔒 Level ${a.level}`:'🪙 '+a.buy+' caps for 2'}</p>
        <button class="btn small" ${locked||S.caps<a.buy?'disabled':''} onclick="buyAnimals('${lot.id}','${id}')">${locked?'Locked':'Buy 2'}</button></div>`;
    }).join('');
    openSheet('🐔 Choose Animals',`<div class="grid">${cards}</div>`);
    return;
  }
  const a=ANIMALS[lot.animal], left=lot.readyAt?lot.readyAt-now():0;
  let action='';
  if(lot.readyAt&&left<=0) action=`<button class="btn big-cta" onclick="collectPen('${lot.id}')">🧺 Collect ${lot.count}× ${itemName(a.product)}</button>`;
  else if(lot.readyAt) action=`<p>Producing… ready in <b>${fmtTime(left/1000)}</b></p><div class="progress"><div style="width:${clamp(100-left/(a.time*1000)*100,0,100)}%"></div></div>`;
  else action=`<button class="btn big-cta" ${hasItems(a.feed)?'':'disabled'} onclick="feedPen('${lot.id}')">🍽️ Feed (${costHtml(a.feed)})</button>`;
  openSheet(`${itemIcon(a.product)} ${a.name}`,`<div class="card"><div class="row">
    <img class="thumb big" src="${window.ASSETS[a.img]}" alt=""><div class="grow">
    <h3>${a.name} ×${lot.count}</h3><p>Feed them ${Object.entries(a.feed).map(([f,n])=>n+' '+itemName(f)).join(', ')} and they'll produce ${itemName(a.product)}.</p></div></div>
    ${action}
    <p style="margin-top:12px"><button class="btn ghost small" ${S.caps<Math.round(a.buy/2)||lot.count>=6?'disabled':''} onclick="addAnimal('${lot.id}')">➕ Add one (🪙 ${Math.round(a.buy/2)})</button></p></div>`);
}
window.buyAnimals=(lotId,animal)=>{
  const lot=S.lots.find(l=>l.id===lotId), a=ANIMALS[animal];
  if(!lot||S.caps<a.buy) return;
  S.caps-=a.buy; lot.animal=animal; lot.count=2; lot.readyAt=0; gainXp(8);
  toast(`${itemIcon(a.product)} ${a.name} moved in! Feed them to start producing.`,'good'); sfx('coin');
  afterAction(lot,'🐾'); openPen(lot);
};
window.addAnimal=lotId=>{
  const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.animal) return;
  const cost=Math.round(ANIMALS[lot.animal].buy/2); if(S.caps<cost||lot.count>=6) return;
  S.caps-=cost; lot.count++; sfx('coin'); afterAction(lot,'🐾'); openPen(lot);
};
window.feedPen=lotId=>{
  const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.animal) return;
  const a=ANIMALS[lot.animal]; if(!hasItems(a.feed)) return toast('Not enough feed in the barn.','bad');
  payCost(a.feed); lot.readyAt=now()+a.time*1000; lot._readyShown=false;
  toast(`🍽️ Fed! ${itemName(a.product)} ready in ${fmtTime(a.time)}.`); sfx('harvest');
  afterAction(lot,'🍽️'); openPen(lot);
};
window.collectPen=lotId=>{
  const lot=S.lots.find(l=>l.id===lotId); if(!lot||!lot.animal||!lot.readyAt||lot.readyAt>now()) return;
  const a=ANIMALS[lot.animal];
  addItem(a.product,lot.count); gainXp(a.xp);
  if(a.product==='egg') S.stats.eggs+=lot.count;
  toast(`🧺 Collected ${lot.count}× ${itemName(a.product)}!`,'good'); sfx('coin');
  lot.readyAt=0; lot._readyShown=false; afterAction(lot,itemIcon(a.product)); openPen(lot);
};
function openBuilding(lot){
  const b=BUILDINGS[lot.kind];
  const queue=lot.queue||[];
  const ready=queue.filter(q=>q.readyAt<=now());
  let html=`<div class="card"><div class="row">${thumbHtml(lot.kind)}<div class="grow"><h3>${b.icon} ${b.name}</h3><p>${b.desc}</p></div></div>`;
  if(ready.length) html+=`<button class="btn big-cta" onclick="collectBuilding('${lot.id}')">🎁 Collect ${ready.length} finished item${ready.length>1?'s':''}</button>`;
  if(queue.length){
    html+='<p style="margin-top:10px">'+queue.map(q=>{
      const r=RECIPES[q.recipe], left=q.readyAt-now();
      return `<span class="pill ${left<=0?'ok':''}">${r.icon} ${r.name} ${left<=0?'✓ ready':fmtTime(left/1000)}</span>`;
    }).join('')+'</p>';
  }
  html+='</div>';
  if(b.recipes){
    html+='<div class="grid">'+b.recipes.map(rid=>{
      const r=RECIPES[rid];
      const cost=Object.assign({},r.inputs); if(r.scrapCost) cost.scrap=r.scrapCost;
      const can=hasItems(cost)&&queue.length<3;
      return `<div class="card"><div class="emoji-thumb">${r.icon}</div><h3>${r.name}</h3>
        <p>⏱️ ${fmtTime(r.time)} · +${r.xp} XP</p><p class="cost">${Object.keys(cost).length?costHtml(cost):'Free'}</p>
        <p class="muted">Makes ${Object.entries(r.output).map(([id,n])=>n+'× '+itemName(id)).join(', ')}</p>
        <button class="btn small" ${can?'':'disabled'} onclick="startRecipe('${lot.id}','${rid}')">${queue.length>=3?'Queue full':'Make'}</button></div>`;
    }).join('')+'</div>';
  } else if(b.pop) html+=`<div class="card"><p>🛏️ Beds: ${S.pop}/${popCap()} survivors housed. Keep food stocked and new survivors will arrive.</p></div>`;
  else if(b.defence) html+=`<div class="card"><p>🛡️ Town defence: <b>${defence()}</b>. Next raid in <b>${fmtTime((S.nextRaid-now())/1000)}</b>.</p></div>`;
  else if(b.market) html+=`<div class="card"><p>📋 Orders pay +25% caps while the Trading Post stands.</p></div>`;
  openSheet(`${b.icon} ${b.name}`,html);
}
window.startRecipe=(lotId,rid)=>{
  const lot=S.lots.find(l=>l.id===lotId), r=RECIPES[rid]; if(!lot||!r) return;
  const cost=Object.assign({},r.inputs); if(r.scrapCost) cost.scrap=r.scrapCost;
  if(!hasItems(cost)||(lot.queue||[]).length>=3) return toast('Can\'t make that right now.','bad');
  payCost(cost); lot.queue=lot.queue||[]; lot.queue.push({recipe:rid,readyAt:now()+r.time*1000}); lot._readyShown=false;
  toast(`${r.icon} ${r.name} started — ready in ${fmtTime(r.time)}.`); sfx('tap');
  afterAction(lot,r.icon); openBuilding(lot);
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
  toast(`🎁 Collected ${ready.length} crafted item${ready.length>1?'s':''}!`,'good'); sfx('coin');
  afterAction(lot,'🎁'); openBuilding(lot);
};
function panelOrders(){
  ensureOrders();
  const cards=S.orders.map(o=>{
    const can=hasItems(o.want);
    const want=Object.entries(o.want).map(([id,n])=>{
      const have=S.inv[id]||0;
      return `<span class="pill ${have>=n?'ok':'no'}">${itemIcon(id)} ${itemName(id)} ${have}/${n}</span>`;
    }).join('');
    return `<div class="card"><div class="row"><img class="thumb" src="${window.ASSETS[['survivor-f','survivor-m','townie-f','townie-m'][o.name.length%4]+'-idle']}" alt="">
      <div class="grow"><h3>${o.name} needs supplies</h3><p>“${o.line}”</p><p>${want}</p>
      <p class="cost">Pays 🪙 ${o.caps} caps · ⭐ ${o.xp} XP</p></div></div>
      <div class="row" style="margin-top:8px"><button class="btn grow" ${can?'':'disabled'} onclick="fillOrder('${o.id}')">${can?'📦 Send order':'Missing items'}</button>
      <button class="btn ghost small" onclick="refreshOrder('${o.id}')">↻ New (🪙10)</button></div></div>`;
  }).join('');
  openSheet('📋 Survivor & Trader Orders',cards+'<p class="muted">Orders are the best way to earn caps and XP. A Trading Post boosts payouts by 25%.</p>');
}
window.fillOrder=id=>{
  const i=S.orders.findIndex(o=>o.id===id); if(i<0) return;
  const o=S.orders[i]; if(!hasItems(o.want)) return;
  payCost(o.want); S.caps+=o.caps; gainXp(o.xp); S.stats.orders++;
  S.orders.splice(i,1); ensureOrders();
  toast(`📦 Order sent! +${o.caps} caps, +${o.xp} XP.`,'good'); sfx('coin');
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
    html+=`<div class="card"><h3>${e.icon} ${e.name}</h3>`+
      (left<=0?`<p>Your scavengers are back, packs bulging.</p><button class="btn big-cta" onclick="collectExpedition()">🎒 Collect the haul</button>`
        :`<p>Out in the ruins… back in <b>${fmtTime(left/1000)}</b></p><div class="progress"><div style="width:${clamp(100-left/(e.time*1000)*100,0,100)}%"></div></div>`)+'</div>';
  }
  html+=EXPEDITIONS.map(e=>{
    const locked=level()<e.level;
    return `<div class="card"><div class="row"><div class="emoji-thumb">${e.icon}</div><div class="grow">
      <h3>${e.name}</h3><p>${e.desc}</p><p class="cost">⏱️ ${fmtTime(e.time)} · finds ${Object.keys(e.rewards).map(id=>id==='caps'?'🪙 caps':itemIcon(id)+' '+itemName(id)).join(', ')}</p></div></div>
      <button class="btn small amber" ${locked||S.expedition?'disabled':''} onclick="startExpedition('${e.id}')">${locked?`🔒 Level ${e.level}`:S.expedition?'Team already out':'Send scavengers'}</button></div>`;
  }).join('');
  openSheet('🎒 Scavenging Expeditions',html+'<p class="muted">One team at a time. Expeditions keep running while you\'re away.</p>');
}
window.startExpedition=id=>{
  const e=EXPEDITIONS.find(x=>x.id===id); if(!e||S.expedition) return;
  S.expedition={id,readyAt:now()+e.time*1000,notified:false};
  toast(`🎒 Scavengers headed to ${e.name} — back in ${fmtTime(e.time)}.`); sfx('tap');
  save(); refreshHud(); panelScavenge();
};
window.collectExpedition=()=>{
  if(!S.expedition||S.expedition.readyAt>now()) return;
  const e=EXPEDITIONS.find(x=>x.id===S.expedition.id);
  const got=[];
  Object.entries(e.rewards).forEach(([id,[a,b]])=>{
    const n=rand(a,b); if(n<=0) return;
    if(id==='caps'){ S.caps+=n; got.push(`🪙 ${n} caps`); }
    else { addItem(id,n); got.push(`${itemIcon(id)} ${n} ${itemName(id)}`); }
  });
  gainXp(16); S.stats.trips++; S.expedition=null;
  toast(`🎒 Haul collected: ${got.join(' · ')}`,'good'); sfx('coin');
  save(); refreshHud(); panelScavenge();
};
function panelBarn(){
  const items=Object.entries(S.inv).filter(([,n])=>n>0).sort((a,b)=>ITEMS[b[0]].sell-ITEMS[a[0]].sell);
  const rows=items.length?items.map(([id,n])=>{
    const it=ITEMS[id];
    const thumb=it.img?`<img class="thumb" src="${window.ASSETS[it.img]}" alt="">`:`<div class="emoji-thumb">${it.icon}</div>`;
    return `<div class="card"><div class="row">${thumb}<div class="grow"><h3>${it.name} ×${n}</h3>
      <p>${it.food?`🍞 ${it.food} food each · `:''}sells for 🪙 ${it.sell}</p></div>
      <div><button class="btn small amber" onclick="sellItem('${id}',1)">Sell 1</button>
      <button class="btn small ghost" onclick="sellItem('${id}',${n})">Sell all</button></div></div></div>`;
  }).join(''):'<div class="card"><p>The barn is empty. Grow, gather and craft!</p></div>';
  const upCost=150+Math.floor(S.barnCap/2);
  openSheet('🧺 Barn',`<div class="card"><p><b>${barnUsed()}/${S.barnCap}</b> stored · 🍞 ${foodTotal()} total food</p>
    <div class="progress"><div style="width:${clamp(barnUsed()/S.barnCap*100,0,100)}%"></div></div>
    <button class="btn small" ${S.caps<upCost?'disabled':''} onclick="upgradeBarn()">⬆️ Expand barn +60 (🪙 ${upCost})</button></div>`+rows);
}
window.sellItem=(id,n)=>{
  n=Math.min(n,S.inv[id]||0); if(n<=0) return;
  addItem(id,-n); S.caps+=ITEMS[id].sell*n; sfx('coin');
  toast(`🪙 Sold ${n}× ${itemName(id)} for ${ITEMS[id].sell*n} caps.`,'good');
  save(); refreshHud(); panelBarn();
};
window.upgradeBarn=()=>{
  const cost=150+Math.floor(S.barnCap/2); if(S.caps<cost) return;
  S.caps-=cost; S.barnCap+=60; gainXp(10); sfx('build');
  toast('🧺 Barn expanded!','good'); save(); refreshHud(); panelBarn();
};
function panelQuests(){
  const cards=QUESTS.map(q=>{
    const prog=Math.min(questProgress(q),q.goal), claimed=S.questsClaimed.includes(q.id), done=prog>=q.goal;
    return `<div class="card"><div class="row"><div class="emoji-thumb">${claimed?'✅':done?'⭐':'🎯'}</div><div class="grow">
      <h3>${q.name}</h3><p>${q.desc} — <b>${prog}/${q.goal}</b></p>
      <div class="progress"><div style="width:${prog/q.goal*100}%"></div></div>
      <p class="cost">Reward ${Object.entries(q.reward).map(([id,n])=>id==='caps'?`🪙 ${n}`:`${itemIcon(id)} ${n}`).join(' · ')} · ⭐ ${q.xp} XP</p></div>
      <button class="btn small" ${!done||claimed?'disabled':''} onclick="claimQuest('${q.id}')">${claimed?'Claimed':'Claim'}</button></div></div>`;
  }).join('');
  openSheet('⭐ Quests',cards);
}
window.claimQuest=id=>{
  const q=QUESTS.find(x=>x.id===id); if(!q||S.questsClaimed.includes(id)||questProgress(q)<q.goal) return;
  Object.entries(q.reward).forEach(([rid,n])=>{ if(rid==='caps') S.caps+=n; else addItem(rid,n); });
  gainXp(q.xp); S.questsClaimed.push(id);
  toast(`⭐ Quest complete: ${q.name}!`,'good'); sfx('level');
  if(window.__scene) window.__scene.celebrate();
  save(); refreshHud(); panelQuests();
};
function panelTown(){
  const next=xpNext();
  openSheet('🏘️ Ashfall Haven',`
    <div class="card"><h3>⭐ Level ${level()} ${next?`· ${S.xp}/${next} XP`:'· MAX'}</h3>
      <p>🧑‍🤝‍🧑 Survivors <b>${S.pop}/${popCap()}</b> · 🛡️ Defence <b>${defence()}</b> · 🍞 Food <b>${foodTotal()}</b></p>
      <p>⚠️ Next raid in <b>${fmtTime((S.nextRaid-now())/1000)}</b> (raiders beaten so far: ${S.raidCount})</p>
      <p class="muted">Survivors eat every 5 minutes. Keep food stocked, beds built, and defence high — watchtowers, clinics and the Town Hall all help.</p></div>
    <div class="card"><h3>🎮 How to play</h3>
      <p>Drag to pan, pinch or scroll to zoom, tap buildings, fields and pens. Plant crops → feed animals → craft goods → fill orders → level up → rebuild more of the town.</p></div>
    <div class="card"><h3>⚙️ Settings</h3>
      <p><button class="btn ghost small" onclick="toggleSound()">${S.sound?'🔊 Sound on':'🔇 Sound off'}</button>
      <button class="btn red small" onclick="resetGame()">🗑️ Reset town</button></p>
      <p class="muted">Progress saves automatically on this device. Art by Kenney (CC0) — see CREDITS.md in the repo.</p></div>`);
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
