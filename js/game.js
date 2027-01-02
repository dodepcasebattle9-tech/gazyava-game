import * as THREE from 'three';
import { ITEMS, CATALOG, QUESTS, DIALOGUES, ZONES } from './data.js';
import { AudioEngine } from './audio.js';
import { PSX, PostFX, Analog, patchScene } from './psx.js';
import { buildHuman, poseRig, poseState, buildGlitchModel, animateGlitch, printShirt, printJeans, printSneaker, printHair, printKnit } from './models.js';

const $ = id => document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+Math.random()*(b-a);
const audio = new AudioEngine();

// ---------- STATE ----------
const DEFAULT_STATE = () => ({
  started:false, hp:100, maxHp:100, signal:50, maxSignal:50,
  pos:{x:0,z:15}, yaw:Math.PI, battery:100, view:"first", inventory:[], catalog:{}, flags:{}, quests:{wake:"active",secrets:"active"},
  secrets:0, kills:0, playTime:0, checkpoint:{x:0,z:15}, hasFlashlightOn:false, powerOn:false, glitchDefeated:false
});
let S = DEFAULT_STATE();
let settings = { music:60, sfx:80, sens:100, crt:true, quality:"med", invertY:false, brightness:100, analog:100 };
try { const s=localStorage.getItem("nosignal_settings"); if(s) settings={...settings,...JSON.parse(s)}; } catch(e){}
function saveSettings(){ try{localStorage.setItem("nosignal_settings",JSON.stringify(settings))}catch(e){} }
function saveGame(slot){
  S.battery=battery; S.view=firstPerson?"first":"third";
  try{
    const data={...S, savedAt:new Date().toISOString(), version:"03.17"};
    localStorage.setItem("nosignal_save_slot"+slot, JSON.stringify(data));
    toast("Сохранено в слот "+slot);
    audio.pickup();
  }catch(e){ toast("Не удалось сохранить"); }
}
function loadGame(slot){
  try{
    const raw=localStorage.getItem("nosignal_save_slot"+slot);
    if(!raw) return false;
    const d=JSON.parse(raw);
    S={...DEFAULT_STATE(),...d};
    return true;
  }catch(e){ return false; }
}
function hasSave(){ for(let i=1;i<=3;i++){ if(localStorage.getItem("nosignal_save_slot"+i)) return true; } return false; }
function saveInfoText(){
  for(let i=1;i<=3;i++){ const r=localStorage.getItem("nosignal_save_slot"+i); if(r){ try{const d=JSON.parse(r); return "SLOT "+i+" · "+(d.savedAt||"").slice(0,16).replace("T"," ")+" · HP "+d.hp;}catch(e){} } }
  return "NO SAVE DATA";
}

// ---------- THREE SETUP ----------
let renderer, scene, camera, clock3;
let player, playerParts={}, npcs=[], glitchMesh=null, glitchState={hp:120,maxHp:120,active:false,weakness:null};
let colliders=[], interactables=[], flickerLights=[], tvScreens=[], clockMeshes=[];
let camYaw=Math.PI, camPitch=0.35, camDist=5.2;
let keys={}, pointerLocked=false, gameState="menu"; // menu, playing, dialogue, combat, paused, catalog, inventory, minigame, ending
let currentInteract=null, dialogueQueue=[], dialogueChoices=[], dialogueCb=null, combatBusy=false, defending=false;
let flashlight=null, flashOn=false, postfx=null, viewmodel=null, vmParts={};
let firstPerson=true, battery=100, dread=0, stepAcc=0, lastStepAt=0;
let entity={ x:20, z:-12, mode:"idle", speed:2.15, cool:0, seen:false, tx:20, tz:-12 };
let signalLoss=0, baseLights=[], ANALOG_SCALE=1;
let cut={ active:false, t:0, dur:14, phase:0 };
const worldRefs={vending:null,vendingCollider:null,door:null,doorCollider:null,pickups:[]};
let walkTime=0, idleAnim=0, zoneId="atrium", mgAnim=null, gpPrevA=false, overlayReturn="playing", dragLook=null, damageFlash=0;
let canvas=$("gameCanvas");

function setLoad(p,t){ $("loadBar").style.width=p+"%"; $("loadText").textContent=t; }

function initThree(){
  renderer = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:"high-performance"});
  renderer.setSize(innerWidth, innerHeight);
  applyQuality();
  // period-correct pipeline: no tone mapping, hard contrast, no filtering
  if("toneMapping" in renderer) renderer.toneMapping = THREE.NoToneMapping;
  // keep the light scaling we authored for (punctual lights in candela would be pitch black)
  if("useLegacyLights" in renderer) renderer.useLegacyLights = true;
  renderer.sortObjects = true;
  renderer.shadowMap.enabled = false; // PS2: no dynamic shadows for perf
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02060f);
  scene.fog = new THREE.FogExp2(0x04101f, 0.028);
  camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, 0.05, 120);
  camera.rotation.order = "YXZ";
  scene.add(camera);
  clock3 = new THREE.Clock();
  postfx = new PostFX(renderer, innerWidth, innerHeight);
  applyBrightness();
  // lights
  // very low fill: the dark is the point. flashlight + practicals carry the scene.
  const amb = new THREE.AmbientLight(0x223355, 0.55); scene.add(amb);
  const hemi = new THREE.HemisphereLight(0x3a6ea8, 0x05060a, 0.5); scene.add(hemi);
  const dir = new THREE.DirectionalLight(0x6f9ede, 0.22); dir.position.set(10,20,10); scene.add(dir);
  [amb,hemi,dir].forEach(l=>{ l.userData.base=l.intensity; baseLights.push(l); });
  // key point lights (limited)
  addPoint(0,4.5,0,0x00c8ff,1.2,28);       // atrium cyan
  addPoint(20,3.5,-12,0xff2d95,1.0,20);    // arcade magenta
  addPoint(-20,3.5,-12,0xffb347,0.9,20);   // food warm
  addPoint(-20,3.5,12,0x7CFC00,0.5,16);    // service green dim
  addPoint(-20,3.5,27,0x00ff9d,1.1,18);    // server green
  addPoint(22,3,15,0xffffff,0.6,14);       // security
  // store base intensities so power/reset never compound
  scene.traverse(o=>{ if(o.isPointLight) o.userData.base=o.intensity; });
  window.__mallLights=scene.children.filter(o=>o.isPointLight);
  // flashlight
  flashlight = new THREE.SpotLight(0xfff0c8, 0, 26, 0.5, 0.45, 1);
  camera.add(flashlight);
  flashlight.position.set(0.14,-0.11,-0.2);
  flashlight.target.position.set(0,0,-1);
  camera.add(flashlight.target);
  buildViewmodel();
  window.addEventListener("resize", ()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });
}
function applyBrightness(){
  const b=clamp((settings.brightness||100)/100,0.6,1.6);
  baseLights.forEach((l,i)=>{ if(l.isAmbientLight||l.isHemisphereLight||l.isDirectionalLight) l.intensity=(l.userData.base||1)*b; });
  if(postfx) postfx.mat.uniforms.uDark.value=b;
}
function applyAnalogAmount(){
  const a=clamp((settings.analog||100)/100,0,1.5);
  ANALOG_SCALE=a;
}
function applyQuality(){
  const q=settings.quality;
  // internal render resolution = the whole retro look
  PSX.internalWidth = q==="low"?320 : q==="med"?448 : 576;
  PSX.dither = 1; PSX.colorDepth = q==="high"?6:5;
  if(renderer){
    renderer.setPixelRatio(1);
    if(postfx) postfx.setSize(PSX.internalWidth, PSX.internalHeight);
  }
}
/* First-person hands + flashlight body, parented to the camera. */
function buildViewmodel(){
  viewmodel = new THREE.Group();
  const f=fabrics();
  const skin  = new THREE.MeshLambertMaterial({color:0xd9b394, flatShading:true});
  const shirt = new THREE.MeshLambertMaterial({map:f.shirt, flatShading:true, color:0x2a2c36});
  const under = new THREE.MeshLambertMaterial({color:0xdedbd2, flatShading:true});
  const glove = new THREE.MeshLambertMaterial({color:0x14161c, flatShading:true});
  const metal = new THREE.MeshLambertMaterial({color:0x8d949c, flatShading:true});
  const lamp  = new THREE.MeshBasicMaterial({color:0xfff3c4});

  // RIGHT ARM: black short band-tee sleeve -> white long undersleeve -> fingerless glove -> flashlight
  const armR=new THREE.Group();
  const shortSleeve=new THREE.Mesh(new THREE.CylinderGeometry(0.062,0.058,0.17,6), shirt);
  shortSleeve.rotation.x=Math.PI/2; shortSleeve.position.set(0,0,-0.10); armR.add(shortSleeve);
  const fore=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.046,0.20,6), under);
  fore.rotation.x=Math.PI/2; fore.position.set(0,-0.01,-0.27); armR.add(fore);
  const palm=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.075,0.09), glove);
  palm.position.set(0,-0.02,-0.40); armR.add(palm);
  for(let i=0;i<3;i++){
    const fg=new THREE.Mesh(new THREE.BoxGeometry(0.018,0.05,0.055), skin);
    fg.position.set(-0.022+i*0.022,-0.02,-0.46); armR.add(fg);
  }
  const thumb=new THREE.Mesh(new THREE.BoxGeometry(0.022,0.05,0.05), skin);
  thumb.position.set(0.045,-0.03,-0.43); thumb.rotation.z=0.5; armR.add(thumb);
  // flashlight body
  const fbody=new THREE.Mesh(new THREE.CylinderGeometry(0.032,0.035,0.22,8), metal);
  fbody.rotation.x=Math.PI/2; fbody.position.set(0,-0.025,-0.52); armR.add(fbody);
  const fhead=new THREE.Mesh(new THREE.CylinderGeometry(0.048,0.038,0.05,8), glove);
  fhead.rotation.x=Math.PI/2; fhead.position.set(0,-0.025,-0.645); armR.add(fhead);
  const glass=new THREE.Mesh(new THREE.CylinderGeometry(0.042,0.042,0.012,8), lamp);
  glass.rotation.x=Math.PI/2; glass.position.set(0,-0.025,-0.672); armR.add(glass);
  armR.position.set(0.22,-0.30,-0.58);
  armR.rotation.set(0.06,-0.10,0.05);

  // LEFT ARM: sleeve + glove, hangs in front (holds the tape / camera strap)
  const armL=new THREE.Group();
  const ssL=new THREE.Mesh(new THREE.CylinderGeometry(0.062,0.058,0.16,6), shirt);
  ssL.rotation.x=Math.PI/2; ssL.position.set(0,0,-0.09); armL.add(ssL);
  const foreL=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.046,0.20,6), under);
  foreL.rotation.x=Math.PI/2; foreL.position.set(0,-0.01,-0.26); armL.add(foreL);
  const palmL=new THREE.Mesh(new THREE.BoxGeometry(0.075,0.075,0.085), glove);
  palmL.position.set(0,-0.02,-0.385); armL.add(palmL);
  for(let i=0;i<3;i++){
    const fg=new THREE.Mesh(new THREE.BoxGeometry(0.018,0.05,0.05), skin);
    fg.position.set(-0.022+i*0.022,-0.02,-0.44); armL.add(fg);
  }
  armL.position.set(-0.24,-0.34,-0.52);
  armL.rotation.set(0.16,0.16,-0.08);

  viewmodel.add(armR); viewmodel.add(armL);
  vmParts.armR=armR; vmParts.armL=armL; vmParts.glass=glass; vmParts.lampMat=lamp;
  camera.add(viewmodel);
}
function addPoint(x,y,z,color,intensity,dist){
  const l=new THREE.PointLight(color,intensity,dist,1.6); l.position.set(x,y,z); scene.add(l); return l;
}

// ---------- TEXTURE HELPERS (canvas, low-res PS2 style) ----------
function canvasTex(w,h,draw,repeat){
  const c=document.createElement("canvas"); c.width=w; c.height=h;
  const g=c.getContext("2d"); draw(g,w,h);
  const t=new THREE.CanvasTexture(c);
  t.magFilter=THREE.NearestFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  if(repeat){ t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(repeat[0],repeat[1]); }
  return t;
}
function tileTexture(){
  return canvasTex(256,256,(g,w,h)=>{
    g.fillStyle="#0b1e33"; g.fillRect(0,0,w,h);
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){
      const v=18+Math.random()*22;
      g.fillStyle=`rgb(${v},${v+22},${v+38})`;
      g.fillRect(x*32+1,y*32+1,30,30);
    }
    g.strokeStyle="#04101f"; g.lineWidth=2;
    for(let i=0;i<=8;i++){ g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32,h);g.stroke(); g.beginPath();g.moveTo(0,i*32);g.lineTo(w,i*32);g.stroke(); }
    // dirt
    for(let i=0;i<120;i++){ g.fillStyle=`rgba(0,0,0,${Math.random()*0.25})`; g.fillRect(Math.random()*w,Math.random()*h,3,3); }
  },[12,12]);
}
function wallTexture(base="#0e2238"){
  return canvasTex(256,256,(g,w,h)=>{
    g.fillStyle=base; g.fillRect(0,0,w,h);
    for(let i=0;i<800;i++){ g.fillStyle=`rgba(${Math.random()>0.5?255:0},${Math.random()>0.5?255:0},${Math.random()>0.5?255:0},${Math.random()*0.05})`; g.fillRect(Math.random()*w,Math.random()*h,4,4); }
    g.fillStyle="rgba(0,0,0,0.35)"; g.fillRect(0,h-40,w,40);
    g.fillStyle="rgba(0,229,255,0.08)"; g.fillRect(0,0,w,6);
  },[4,1]);
}
function signTexture(text, fg="#eafcff", bg="#04101f", accent="#00e5ff"){
  return canvasTex(512,128,(g,w,h)=>{
    g.fillStyle=bg; g.fillRect(0,0,w,h);
    g.strokeStyle=accent; g.lineWidth=4; g.strokeRect(6,6,w-12,h-12);
    g.fillStyle=fg; g.font="bold 52px Courier New"; g.textAlign="center"; g.textBaseline="middle";
    g.shadowColor=accent; g.shadowBlur=18; g.fillText(text,w/2,h/2);
  });
}
function clockTexture(){
  return canvasTex(256,256,(g,w,h)=>{
    g.fillStyle="#e8f4ff"; g.beginPath(); g.arc(128,128,110,0,7); g.fill();
    g.strokeStyle="#0a1e33"; g.lineWidth=10; g.stroke();
    g.fillStyle="#0a1e33"; g.font="bold 64px Courier New"; g.textAlign="center";
    g.fillText("03:17",128,150);
    g.strokeStyle="#ff2d55"; g.lineWidth=6;
    g.beginPath(); g.moveTo(128,128); g.lineTo(128,60); g.stroke();
    g.beginPath(); g.moveTo(128,128); g.lineTo(180,128); g.stroke();
  });
}
function posterTexture(title, sub, c1="#00e5ff", c2="#ff2d95"){
  return canvasTex(256,384,(g,w,h)=>{
    const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,c1); gr.addColorStop(1,c2);
    g.fillStyle=gr; g.fillRect(0,0,w,h);
    g.fillStyle="rgba(0,0,0,0.55)"; g.fillRect(16,16,w-32,h-32);
    g.fillStyle="#fff"; g.font="bold 34px Courier New"; g.textAlign="center";
    g.fillText(title,w/2,150);
    g.font="18px Courier New"; g.fillText(sub,w/2,200);
    g.font="14px Courier New"; g.fillText("03:17",w/2,320);
  });
}
function staticTexture(){
  const c=document.createElement("canvas"); c.width=128; c.height=96;
  const g=c.getContext("2d");
  const t=new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter;
  t.userData={c,g};
  return t;
}
function updateStatic(t, bright){
  const {c,g}=t.userData;
  const img=g.createImageData(c.width,c.height);
  for(let i=0;i<img.data.length;i+=4){
    const v=Math.random()*255*bright;
    img.data[i]=v*0.8; img.data[i+1]=v; img.data[i+2]=v*1.2; img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
  t.needsUpdate=true;
}
function arcadeScreenTexture(label, hue){
  return canvasTex(128,128,(g,w,h)=>{
    g.fillStyle="#02060f"; g.fillRect(0,0,w,h);
    g.fillStyle=hue; g.font="bold 18px Courier New"; g.textAlign="center";
    g.fillText(label,w/2,50);
    g.font="12px Courier New"; g.fillText("INSERT COIN",w/2,80);
    g.fillText("03:17",w/2,104);
    for(let i=0;i<40;i++){ g.fillStyle=`rgba(255,255,255,${Math.random()*0.2})`; g.fillRect(Math.random()*w,Math.random()*h,2,2); }
  });
}

// ---------- WORLD BUILDING ----------
function box(w,h,d,mat,x,y,z,ry=0){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  m.position.set(x,y,z); m.rotation.y=ry; scene.add(m); return m;
}
function addCollider(x,z,w,d){
  colliders.push({x,z,w,d});
}
function addInteract(id,name,x,z,radius,onInteract,opts={}){
  interactables.push({id,name,x,z,radius,onInteract,once:!!opts.once,done:false,mesh:opts.mesh||null,visible:opts.visible!==false});
}
function buildWorld(){
  const floorMat=new THREE.MeshStandardMaterial({map:tileTexture(),roughness:0.9,metalness:0.1});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(60,55),floorMat);
  floor.rotation.x=-Math.PI/2; floor.position.set(0,0,7.5); scene.add(floor);
  const ceilMat=new THREE.MeshStandardMaterial({color:0x0a1626,roughness:1});
  const ceil=new THREE.Mesh(new THREE.PlaneGeometry(60,55),ceilMat);
  ceil.rotation.x=Math.PI/2; ceil.position.set(0,5,7.5); scene.add(ceil);
  const wallMat=new THREE.MeshStandardMaterial({map:wallTexture(),roughness:0.95});
  const wallMat2=new THREE.MeshStandardMaterial({map:wallTexture("#122a44"),roughness:0.95});
  const darkMat=new THREE.MeshStandardMaterial({color:0x0a1626,roughness:1});
  const glassMat=new THREE.MeshStandardMaterial({color:0x113355,roughness:0.2,metalness:0.6,transparent:true,opacity:0.55});
  const neonCyan=new THREE.MeshBasicMaterial({color:0x00e5ff});
  const neonPink=new THREE.MeshBasicMaterial({color:0xff2d95});
  const neonGreen=new THREE.MeshBasicMaterial({color:0x00ff9d});
  const neonAmber=new THREE.MeshBasicMaterial({color:0xffb347});

  // perimeter walls (h=5)
  const H=5;
  function wall(x,z,w,d,mat=wallMat){ const m=box(w,H,d,mat,x,H/2,z); addCollider(x,z,w,d); return m; }
  wall(0,-20,60,1); wall(0,35,60,1); wall(-30,7.5,1,55); wall(30,7.5,1,55);
  // internal dividers with door gaps
  // arcade divider x=10, z -20..-5 with gap at z=-12
  wall(10,-16,1,8,wallMat2); wall(10,-8,1,4,wallMat2);
  // food divider x=-10
  wall(-10,-16,1,8,wallMat2); wall(-10,-8,1,4,wallMat2);
  // service divider z=5, x -30..-10 gap at x=-20
  wall(-25,5,10,1,wallMat2); wall(-15,5,10,1,wallMat2);
  // server divider z=20, x -30..-10 gap at x=-20 (door)
  const serverDoor=box(4,3.2,0.4,new THREE.MeshStandardMaterial({color:0x1a3a5a,roughness:0.6,metalness:0.4}),-20,1.6,20);
  serverDoor.name="serverDoor"; addCollider(-20,20,4,0.6);
  worldRefs.door=serverDoor; worldRefs.doorCollider=colliders[colliders.length-1];
  wall(-26,20,8,1,wallMat2); wall(-14,20,8,1,wallMat2);
  // security office walls: x 15..30, z 10..20, gap at x=15,z=15
  wall(15,13,1,6,wallMat2); wall(15,18,1,4,wallMat2); wall(22,10,14,1,wallMat2);
  // secret room walls: x 24..30, z 2..8, entrance at z=5 blocked by vending
  wall(24,2,1,6,wallMat2); wall(27,8,6,1,wallMat2);
  // ceiling light strips (emissive boxes)
  for(let i=-2;i<=2;i++){ const s=box(20,0.08,0.4,neonCyan,i*10,4.9,0); s.name="strip"; }
  for(let i=0;i<3;i++){ const s=box(0.4,0.08,10,neonPink,20,4.9,-12+i*0); }
  const flick=box(14,0.08,0.4,neonGreen,-20,4.9,27); flickerLights.push(flick);
  const flick2=box(10,0.08,0.4,neonAmber,-20,4.9,-12); flickerLights.push(flick2);

  // signs
  function sign(text,x,y,z,ry,fg,bg,ac){ const t=signTexture(text,fg,bg,ac); const m=new THREE.Mesh(new THREE.PlaneGeometry(6,1.5),new THREE.MeshBasicMaterial({map:t})); m.position.set(x,y,z); m.rotation.y=ry; scene.add(m); return m; }
  sign("MALL 2009",0,4.2,-19.4,0);
  sign("THE ARCADE",20,3.8,-19.4,0,"#ff9ad5","#1a0512","#ff2d95");
  sign("FOOD COURT",-20,3.8,-19.4,0,"#ffe27a","#1a1205","#ffb347");
  sign("SERVICE",-20,3.8,5.6,Math.PI);
  sign("SERVER // 03:17",-20,3.8,20.6,Math.PI,"#9dffd0","#051a10","#00ff9d");
  sign("SECURITY",22,3.5,10.6,Math.PI);
  sign("NEON MART",-5,3.2,-19.4,0);
  sign("VIDEO KING",5,3.2,-19.4,0,"#c9a0ff","#0d0518","#b26bff");
  // clocks
  const ct=clockTexture();
  [[0,-19.3,0],[20,-19.3,0],[-20,-19.3,0],[0,34.3,Math.PI]].forEach(([x,z,ry])=>{
    const m=new THREE.Mesh(new THREE.CircleGeometry(0.9,24),new THREE.MeshBasicMaterial({map:ct}));
    m.position.set(x,3.2,z); m.rotation.y=ry; scene.add(m); clockMeshes.push(m);
  });
  // escalators (broken, center)
  const escMat=new THREE.MeshStandardMaterial({color:0x2a4a6e,roughness:0.6,metalness:0.4});
  const esc1=box(2.2,0.4,8,escMat,-1.5,1.2,-4); esc1.rotation.x=0.35; addCollider(-1.5,-4,2.4,8);
  const esc2=box(2.2,0.4,8,escMat,1.5,1.2,-4); esc2.rotation.x=-0.35; addCollider(1.5,-4,2.4,8);
  box(6,0.3,2,darkMat,0,0.15,-8); // debris platform
  // pillars
  const pilMat=new THREE.MeshStandardMaterial({color:0x1e3a5a,roughness:0.8});
  [[-8,0],[8,0],[-8,10],[8,10],[0,-12]].forEach(([x,z])=>{ box(1.2,5,1.2,pilMat,x,2.5,z); addCollider(x,z,1.4,1.4); });
  // info desk
  box(4,1.1,1.6,new THREE.MeshStandardMaterial({color:0x14304d}),0,0.55,5); addCollider(0,5,4.2,1.8);
  // storefronts (glass + posters)
  const posters=[["NEON MART","OPEN 24H"],["VIDEO KING","RENTALS"],["CAFE 03:17","COFFEE"],["PHOTO","1 MIN"],["HM.COM","SALE"]];
  posters.forEach((p,i)=>{
    const x=-12+i*6, z=-19.3;
    const pt=posterTexture(p[0],p[1], i%2?"#ff2d95":"#00e5ff", i%2?"#b26bff":"#0a3a5a");
    const m=new THREE.Mesh(new THREE.PlaneGeometry(2.2,3.3),new THREE.MeshStandardMaterial({map:pt,roughness:0.8}));
    m.position.set(x,1.8,z); scene.add(m);
    box(3,3.6,0.3,glassMat,x,1.8,z+0.2);
  });
  // arcade cabinets
  const cabMat=new THREE.MeshStandardMaterial({color:0x1a1a2e,roughness:0.7});
  const cabPos=[[14,-8],[17,-8],[20,-8],[23,-8],[14,-16],[17,-16],[20,-16],[23,-16],[26,-12]];
  cabPos.forEach(([x,z],i)=>{
    const cab=box(1.1,1.9,0.9,cabMat,x,0.95,z); addCollider(x,z,1.2,1.0);
    const scr=new THREE.Mesh(new THREE.PlaneGeometry(0.8,0.8),new THREE.MeshBasicMaterial({map:arcadeScreenTexture("GAME "+(i+1), i%2?"#00e5ff":"#ff2d95")}));
    scr.position.set(x,1.45,z+0.46); scene.add(scr);
    const top=box(1.1,0.3,0.9,new THREE.MeshBasicMaterial({color:i%2?0x00e5ff:0xff2d95}),x,2.05,z);
  });
  // vending machines (east wall) — one is movable secret
  const vendMat=new THREE.MeshStandardMaterial({color:0x8a1a3a,roughness:0.5,metalness:0.3});
  const vend1=box(1.2,2.2,1.0,vendMat,28.8,1.1,3); addCollider(28.8,3,1.3,1.1);
  const vend2=box(1.2,2.2,1.0,vendMat,28.8,1.1,4.4); vend2.name="vendSecret"; vend2.userData.cid=colliders.length; addCollider(28.8,4.4,1.3,1.1);
  worldRefs.vending=vend2; worldRefs.vendingCollider=colliders[colliders.length-1];
  const vend3=box(1.2,2.2,1.0,new THREE.MeshStandardMaterial({color:0x1a4a6e}),28.8,1.1,5.8); addCollider(28.8,5.8,1.3,1.1);
  // food court tables + TV
  const tableMat=new THREE.MeshStandardMaterial({color:0x3a3a4a,roughness:0.8});
  [[-24,-10],[-18,-10],[-14,-14],[-24,-16]].forEach(([x,z])=>{ box(2,0.1,1.2,tableMat,x,0.8,z); box(0.2,0.8,0.2,tableMat,x,0.4,z); addCollider(x,z,2.1,1.3); });
  const tvTex=staticTexture();
  const tv=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.1,1.0),new THREE.MeshStandardMaterial({color:0x222222}));
  tv.position.set(-20,1.4,-19); scene.add(tv);
  const tvScr=new THREE.Mesh(new THREE.PlaneGeometry(1.3,0.8),new THREE.MeshBasicMaterial({map:tvTex}));
  tvScr.position.set(-20,1.4,-18.48); scene.add(tvScr); tvScreens.push(tvTex);
  box(1.8,0.9,1.2,new THREE.MeshStandardMaterial({color:0x4a3a2a}),-20,0.45,-19); addCollider(-20,-19,2,1.4);
  // server racks
  const rackMat=new THREE.MeshStandardMaterial({color:0x0d2a1a,roughness:0.6,metalness:0.3});
  for(let i=0;i<6;i++){ const x=-28+i*1.6; box(1.2,3.4,1.0,rackMat,x,1.7,30); addCollider(x,30,1.3,1.1);
    const led=box(0.9,0.1,0.05,new THREE.MeshBasicMaterial({color:0x00ff9d}),x,2.8,29.48); }
  // terminal
  const term=box(1.4,1.6,0.8,new THREE.MeshStandardMaterial({color:0x111111}),-20,0.8,24); addCollider(-20,24,1.5,0.9);
  const termScr=new THREE.Mesh(new THREE.PlaneGeometry(1.1,0.9),new THREE.MeshBasicMaterial({color:0x00ff9d}));
  termScr.position.set(-20,1.2,23.58); termScr.rotation.x=-0.2; scene.add(termScr);
  // breaker box in service
  box(1.2,1.8,0.5,new THREE.MeshStandardMaterial({color:0x5a5a2a,metalness:0.5,roughness:0.5}),-28,0.9,12);
  // debris
  for(let i=0;i<40;i++){
    const x=rand(-28,28), z=rand(-18,32);
    if(Math.abs(x)<3&&Math.abs(z+4)<5) continue;
    box(rand(0.3,1.2),rand(0.1,0.4),rand(0.3,1.2),darkMat,x,0.15,z,rand(0,3));
  }
  // plants (dead)
  const plantMat=new THREE.MeshStandardMaterial({color:0x2a3a2a,roughness:1});
  [[-6,2],[6,2],[0,-14]].forEach(([x,z])=>{ box(0.8,0.6,0.8,plantMat,x,0.3,z); addCollider(x,z,0.9,0.9); });
  buildPlayer(); buildNPCs(); buildGlitch(); buildInteractables();
  setLoad(85,"Мир построен");
}

// ---------- PLAYER / NPC / GLITCH MODELS ----------
function limb(w,h,d,color,x,y,z){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:0.8}));
  m.position.set(x,y,z); scene.add(m); return m;
}
/* Shared printed fabrics — generated once, reused by the hero and every NPC. */
let FABRIC=null;
function fabrics(){
  if(!FABRIC) FABRIC={ shirt:printShirt(), jeans:printJeans(), shoe:printSneaker(), hair:printHair(), knit:printKnit() };
  return FABRIC;
}
function buildPlayer(){
  const f=fabrics();
  // 2000s look: band tee over a white long sleeve, baggy tribal denim,
  // fingerless gloves, shaggy hair falling over the face.
  playerParts=buildHuman({
    skin:0xd9b394, hairStyle:"shag", gloves:true, jacket:false, beanie:false,
    shirtTex:f.shirt, pantsTex:f.jeans, shoeTex:f.shoe, hairTex:f.hair,
    sleeveColor:0xdedbd2, height:1.0, build:0.98,
  });
  player=playerParts.group;
  player.position.set(S.pos.x,0,S.pos.z);
}
function buildNPCs(){
  const f=fabrics();
  const defs=[
    {id:"mannequin", x:-5, z:-2, name:"Девушка-манекен",
     opt:{ skin:0xe8e0d0, hairStyle:"long", gloves:false, height:0.98, build:0.9,
       shirtTex:f.shirt, pantsTex:f.jeans, shoeTex:f.shoe, hairTex:f.hair,
       sleeveColor:0xb9b3a8, shirtTint:0xff6fa5, pantsTint:0x9aa0b8 }},
    {id:"guard", x:-20, z:12, name:"Охранник-статика",
     opt:{ skin:0x9a9a9a, hairStyle:"short", gloves:false, height:1.05, build:1.08,
       shirtTex:f.shirt, pantsTex:f.jeans, shoeTex:f.shoe, hairTex:f.hair,
       sleeveColor:0x1e3a2c, shirtTint:0x4a6a5a, pantsTint:0x2a2a2f }},
    {id:"kid", x:22, z:-10, name:"Ребёнок в аркаде",
     opt:{ skin:0xf2c9a0, hairStyle:"shag", gloves:false, beanie:true, height:0.82, build:0.92,
       shirtTex:f.shirt, pantsTex:f.jeans, shoeTex:f.shoe, hairTex:f.hair,
       sleeveColor:0xf0efe8, shirtTint:0xff9f0a, pantsTint:0x30364a }},
  ];
  npcs.length=0;
  defs.forEach(d=>{
    const r=buildHuman(d.opt);
    r.group.position.set(d.x,0,d.z);
    r.group.rotation.y=rand(0,6.28);
    npcs.push(Object.assign({},d,{ rig:r, parts:r, phase:rand(0,6.28), baseY:0 }));
  });
}
function buildGlitch(){
  glitchMesh=buildGlitchModel();
  glitchMesh.position.set(20,0,-12);
  glitchMesh.visible=false;
  scene.add(glitchMesh);
  glitchState={hp:120,maxHp:120,active:false,weakness:null};
}
function buildInteractables(){
  interactables=[];
  // pickups helper
  function pickup(id,x,z,catalogId){
    const it=ITEMS[id];
    const mesh=box(0.5,0.5,0.5,new THREE.MeshStandardMaterial({color:0x00e5ff,emissive:0x004455,roughness:0.4}),x,0.6,z);
    worldRefs.pickups.push(mesh);
    addInteract("pick_"+id, it.name, x,z, 2.2, ()=>{
      addItem(id); if(catalogId) addCatalog(catalogId);
      mesh.visible=false;
      if(id==="flashlight"){ completeQuest("wake"); startQuest("cassette"); toast("Фонарь найден! [F] — свет"); }
      if(id==="cassette"){ toast("Кассета «03:17» найдена. Посмотри её на ТВ в фудкорте."); }
      if(id==="fuse"){ toast("Предохранитель найден. Иди к щитку в сервисном коридоре."); }
      if(id==="secretCart"){ S.secrets++; toast("Секрет! Картридж CRYP7"); checkSecrets(); }
      if(id==="photo1"){ toast("Фотография добавлена в каталог"); }
      autosave();
    }, {once:true, mesh});
  }
  pickup("flashlight",22,15,"flashlightDev");
  pickup("phone",0,6,"phoneDev");
  pickup("camera",8,-4,"cameraDev");
  pickup("radio",-20,-12,"radioDev");
  pickup("console",18,-14,"consoleDev");
  pickup("cassette",24,-8,"cassette317");
  pickup("fuse",-25,15,null);
  pickup("battery",-14,-14,null);
  pickup("battery",14,2,null);
  pickup("medkit",-6,8,null);
  pickup("secretCart",27,5,"cartCrypt");
  pickup("photo1",0,18,"photoMall");
  // photo secret in storage (service)
  const phMesh=box(0.4,0.4,0.1,new THREE.MeshStandardMaterial({color:0xffe27a,emissive:0x443300}),-15,0.6,8);
  addInteract("pick_photoSecret","Фотография (серверная)",-15,8,2.2,()=>{
    addCatalog("photoSecret"); phMesh.visible=false; S.secrets++; toast("Секретное фото!"); checkSecrets(); autosave();
  },{once:true,mesh:phMesh});
  // clocks
  addInteract("clocks","Часы",0,-16,3,()=>{ addCatalog("clock317"); showDialogue({name:"ЧАСЫ",lines:["03:17. 03:17. 03:17. Стрелки не двигаются. Время остановилось, но устройства продолжают работать."],choices:[]}); });
  // TV
  addInteract("tv","Телевизор",-20,-17,2.5,()=>{
    addCatalog("tvStatic");
    if(S.inventory.includes("cassette") && S.quests.cassette==="active"){
      audio.staticBurst(0.8);
      showDialogue({name:"ТЕЛЕВИЗОР",lines:["Ты вставляешь кассету. На экране — пустой зал молла. Голос считает: «…два… один… ноль… снова».","На обороте кассеты — схема щитка. Предохранитель в сервисном коридоре."],choices:[{text:"Понятно. Иду за предохранителем.",reply:""}]});
      completeQuest("cassette"); startQuest("power");
    } else {
      audio.staticBurst(0.4);
      showDialogue({name:"ТЕЛЕВИЗОР",lines:["Только статика. Иногда в помехах мелькает силуэт. Он смотрит на тебя."],choices:[]});
    }
  });
  // breaker
  addInteract("breaker","Электрощиток",-27,12,2.5,()=>{
    if(!S.inventory.includes("fuse")){ showDialogue({name:"ЩИТОК",lines:["Предохранитель сгорел. Без него света не будет. Ищи предохранитель в подсобке."],choices:[]}); return; }
    S.powerOn=true; removeItem("fuse");
    // brighten lights (absolute, from stored base)
    scene.traverse(o=>{ if(o.isPointLight&&o.userData.base) o.intensity=o.userData.base*1.6; });
    scene.fog.density=0.018;
    showDialogue({name:"ЩИТОК",lines:["Свет включается. Молл оживает: неон, автоматы, гул. Где-то в аркаде что-то просыпается."],choices:[]});
    completeQuest("power"); startQuest("glitch");
    glitchMesh.visible=true; glitchState.active=true;
    toast("Питание восстановлено! Глитч проснулся в аркаде.");
    autosave();
  });
  // vending secret
  addInteract("vending","Торговые автоматы",28.5,4.4,2.5,()=>{
    if(!S.flags.vendingMoved){
      S.flags.vendingMoved=true;
      worldRefs.vending.position.x=27.2;
      worldRefs.vendingCollider.x=999; worldRefs.vendingCollider.z=999; worldRefs.vendingCollider.w=0.01; worldRefs.vendingCollider.d=0.01;
      addCatalog("vendingSecret"); S.secrets++; toast("Секретный проход открыт!");
      showDialogue({name:"АВТОМАТЫ",lines:["Автомат отодвигается. За ним — узкий проход в подсобку, которой нет на плане. Там что-то блестит."],choices:[]});
      checkSecrets(); autosave();
    } else {
      showDialogue({name:"АВТОМАТЫ",lines:["Проход открыт. В подсобке — картридж CRYP7."],choices:[]});
    }
  });
  // NPCs
  npcs.forEach(n=>{
    addInteract("npc_"+n.id, n.name, n.x, n.z, 2.4, ()=>{
      const d=DIALOGUES[n.id];
      if(n.id==="kid" && !S.flags.kidGame){
        showDialogue({name:d.name, lines:d.lines, choices:[...d.choices, {text:"Сыграть в автомат", reply:"", minigame:true}]});
      } else {
        showDialogue({name:d.name, lines:d.lines, choices:d.choices});
      }
      addCatalog(n.id==="mannequin"?"mannequin":n.id==="guard"?"guard":"kid");
    });
  });
  // glitch trigger
  addInteract("glitch","Глитч",20,-12,2.8,()=>{
    if(S.glitchDefeated){ showDialogue({name:"АРКАДА",lines:["Здесь был Глитч. Теперь только гул автоматов."],choices:[]}); return; }
    if(!S.powerOn){ showDialogue({name:"АРКАДА",lines:["Что-то спит в автоматах. Без света оно не проснётся. Восстанови питание."],choices:[]}); return; }
    startCombat();
  });
  // server door
  addInteract("serverDoor","Дверь серверной",-20,19,2.5,()=>{
    if(S.flags.serverOpen){ showDialogue({name:"СЕРВЕРНАЯ",lines:["Дверь открыта. Внутри — гул и зелёный свет."],choices:[]}); return; }
    if(!S.inventory.includes("serverKey")){ showDialogue({name:"СЕРВЕРНАЯ",lines:["Дверь заперта. Нужен ключ. Глитч в аркаде что-то охраняет."],choices:[]}); return; }
    S.flags.serverOpen=true;
    worldRefs.door.visible=false;
    worldRefs.doorCollider.x=999; worldRefs.doorCollider.z=999; worldRefs.doorCollider.w=0.01; worldRefs.doorCollider.d=0.01;
    showDialogue({name:"СЕРВЕРНАЯ",lines:["Ключ поворачивается. Дверь открывается. За ней — серверная."],choices:[]});
    autosave();
  });
  // terminal
  addInteract("terminal","Терминал",-20,23,2.5,()=>{
    if(!S.flags.serverOpen){ showDialogue({name:"ТЕРМИНАЛ",lines:["Сначала открой серверную."],choices:[]}); return; }
    const d=DIALOGUES.terminal;
    showDialogue({name:d.name, lines:d.lines, choices:d.choices});
    addCatalog("serverRoom");
  });
  // arcade cabinets (minigame)
  addInteract("arcadeCab","Игровой автомат",20,-7,2.2,()=>{
    startMinigame();
  });
  // shop-window mirror: actually look at the character model
  addInteract("mirror","Витрина с отражением",4,-3,2.4,()=>{
    S.flags.sawSelf=true;
    gameState="mirror";
    player.visible=true;
    if(viewmodel) viewmodel.visible=false;
    audio.blip(1400,0.1,"sine",0.1);
    addCatalog("heroSelf");
    poseState(playerParts,"stand",0);
    const start=performance.now();
    const oldZone=zoneId;
    (function mirrorFrame(){
      const t=(performance.now()-start)/1000;
      poseState(playerParts,"stand",t);
      const a2=Math.sin(t*0.35)*0.9;
      camera.position.set(player.position.x+Math.sin(a2)*1.5, 1.5+Math.sin(t*0.6)*0.12, player.position.z+Math.cos(a2)*1.5);
      camera.lookAt(player.position.x,1.35,player.position.z);
      Analog.grain=0.10; Analog.bleed=3;
      if(gameState==="mirror" && t<7) requestAnimationFrame(mirrorFrame);
      else {
        gameState="playing";
        player.visible=!firstPerson;
        if(viewmodel) viewmodel.visible=firstPerson;
        Analog.grain=0.05;
        showDialogue({name:"ВИТРИНА",lines:[
          "В стекле — ты. Каскад падает на глаза, двухслойная футболка, балахон с трайблом, перчатки без пальцев.",
          "На бирке, торчащей из воротника, набрано: «MALL 2009 · КАДР 03:17 · СОБСТВЕННОСТЬ СИСТЕМЫ».",
          "Отражение моргает на долю секунды позже, чем ты."
        ],choices:[]});
        toast("Записано в каталог: ОТРАЖЕНИЕ");
        autosave();
      }
    })();
  });
  // info desk lore
  addInteract("info","Стойка информации",0,4,2.2,()=>{
    showDialogue({name:"СТОЙКА",lines:["Брошюра: «MALL 2009 — ОТКРЫТО 24 ЧАСА». На обороте от руки: «Не верь часам. Они врут все вместе»."],choices:[]});
  });
}

// ---------- INPUT ----------
function initInput(){
  window.addEventListener("keydown", e=>{
    keys[e.code]=true;
    if(e.code==="KeyE") onInteractKey();
    if(e.code==="KeyF") toggleFlashlight();
    if(e.code==="KeyV") toggleView();
    if(e.code==="KeyQ") toggleCatalog();
    if(e.code==="Tab"){ e.preventDefault(); toggleInventory(); }
    if(e.code==="Escape") onEscape();
    if(e.code==="KeyJ") toggleQuests();
    if(e.code==="Enter" && gameState==="dialogue") advanceDialogue();
    if(["Digit1","Digit2","Digit3","Digit4"].includes(e.code) && gameState==="dialogue") pickChoice(parseInt(e.code.slice(-1))-1);
  });
  window.addEventListener("keyup", e=>{ keys[e.code]=false; });
  canvas.addEventListener("click", ()=>{
    if(gameState==="playing" && !pointerLocked) canvas.requestPointerLock();
  });
  document.addEventListener("pointerlockchange", ()=>{ pointerLocked=document.pointerLockElement===canvas; });
  document.addEventListener("mousemove", e=>{
    if(gameState!=="playing") return;
    const s=settings.sens/100*0.0028;
    if(pointerLocked){
      camYaw -= e.movementX*s;
      camPitch += e.movementY*s*(settings.invertY?-1:1);
    } else if(dragLook){
      // fallback for environments where pointer lock is unavailable
      camYaw -= (e.clientX-dragLook.x)*s*1.4;
      camPitch += (e.clientY-dragLook.y)*s*1.4;
      dragLook.x=e.clientX; dragLook.y=e.clientY;
    }
    camPitch=clamp(camPitch, firstPerson?-1.25:-0.2, firstPerson?1.25:1.1);
  });
  canvas.addEventListener("mousedown", e=>{ if(gameState==="playing"&&!pointerLocked){ dragLook={x:e.clientX,y:e.clientY}; } });
  window.addEventListener("mouseup", ()=>{ dragLook=null; });
  // menu buttons
  $("btnNewGame").onclick=()=>{ audio.init(); audio.uiSelect(); newGame(); };
  $("btnContinue").onclick=()=>{ audio.init(); audio.uiSelect(); continueGame(); };
  $("btnCollection").onclick=()=>{ audio.init(); audio.uiSelect(); openCatalog(); };
  $("btnSettings").onclick=()=>{ audio.init(); audio.uiSelect(); openSettings(); };
  $("btnExit").onclick=()=>{ audio.uiSelect(); toast("Спасибо за игру. 03:17 ждёт тебя."); setTimeout(()=>{ document.body.innerHTML="<div style='color:#7fd4ff;font-family:monospace;padding:40px;text-align:center'>NO SIGNAL: 03:17<br>До встречи в 03:17.<br><br><button onclick='location.reload()' style='background:#0e2a44;color:#fff;border:1px solid #00e5ff;padding:10px 20px;cursor:pointer'>RELOAD</button></div>"; },600); };
  $("btnResume").onclick=()=>{ audio.uiSelect(); closePause(); };
  $("btnPauseCatalog").onclick=()=>{ audio.uiSelect(); $("pauseMenu").classList.add("hidden"); openCatalog(); };
  $("btnPauseInventory").onclick=()=>{ audio.uiSelect(); $("pauseMenu").classList.add("hidden"); openInventory(); };
  $("btnPauseSave").onclick=()=>{ audio.uiSelect(); $("pauseMenu").classList.add("hidden"); openSaveMenu("save"); };
  $("btnPauseSettings").onclick=()=>{ audio.uiSelect(); $("pauseMenu").classList.add("hidden"); openSettings(); };
  $("btnPauseQuit").onclick=()=>{ audio.uiSelect(); quitToMenu(); };
  $("btnSettingsBack").onclick=()=>{ audio.uiSelect(); saveSettings(); $("settingsMenu").classList.add("hidden"); if(gameState==="paused") $("pauseMenu").classList.remove("hidden"); else if(gameState==="menu") $("mainMenu").classList.remove("hidden"); };
  $("btnSaveBack").onclick=()=>{ audio.uiSelect(); $("saveMenu").classList.add("hidden"); if(gameState==="paused") $("pauseMenu").classList.remove("hidden"); else if(gameState==="menu") $("mainMenu").classList.remove("hidden"); };
  $("btnCatalogClose").onclick=()=>{ audio.uiSelect(); closeCatalog(); };
  $("btnInvClose").onclick=()=>{ audio.uiSelect(); closeInventory(); };
  $("btnQuestClose").onclick=()=>{ audio.uiSelect(); $("questLog").classList.add("hidden"); if(gameState==="playing") gameState="playing"; };
  $("btnIntroStart").onclick=()=>{
    audio.init(); audio.uiSelect();
    $("intro").classList.add("hidden");
    $("hud").classList.remove("hidden");
    const vc=$("vhsChrome"); if(vc) vc.classList.remove("hidden");
    updateObjective();
    startCutscene();
  };
  $("btnRetry").onclick=()=>{ audio.uiSelect(); retryCheckpoint(); };
  $("btnGoMenu").onclick=()=>{ audio.uiSelect(); quitToMenu(); };
  $("btnEndMenu").onclick=()=>{ audio.uiSelect(); quitToMenu(); };
  $("btnMgClose").onclick=()=>{ audio.uiSelect(); closeMinigame(); };
  // settings
  $("setMusic").value=settings.music; $("setSfx").value=settings.sfx; $("setSens").value=settings.sens; $("setCrt").checked=settings.crt; $("setQuality").value=settings.quality; $("setInvertY").checked=settings.invertY;
  $("setMusic").oninput=e=>{ settings.music=+e.target.value; audio.setMusicVol(settings.music/100); saveSettings(); };
  $("setSfx").oninput=e=>{ settings.sfx=+e.target.value; audio.setSfxVol(settings.sfx/100); saveSettings(); };
  $("setSens").oninput=e=>{ settings.sens=+e.target.value; saveSettings(); };
  $("setCrt").onchange=e=>{ settings.crt=e.target.checked; $("crtOverlay").style.display=settings.crt?"block":"none"; saveSettings(); };
  $("setQuality").onchange=e=>{ settings.quality=e.target.value; applyQuality(); saveSettings(); toast("РЕЖИМ: "+e.target.value.toUpperCase()); };
  $("setBrightness").value=settings.brightness||100;
  $("setAnalog").value=settings.analog||100;
  $("setView").value=firstPerson?"first":"third";
  $("setBrightness").oninput=e=>{ settings.brightness=+e.target.value; applyBrightness(); saveSettings(); };
  $("setAnalog").oninput=e=>{ settings.analog=+e.target.value; applyAnalogAmount(); saveSettings(); };
  $("setView").onchange=e=>{ const want=(e.target.value==="first"); if(want!==firstPerson) toggleView(); saveSettings(); };
  $("setInvertY").onchange=e=>{ settings.invertY=e.target.checked; saveSettings(); };
  $("crtOverlay").style.display=settings.crt?"block":"none";
  // combat buttons
  document.querySelectorAll(".combatBtn").forEach(b=>{ b.onclick=()=>combatAction(b.dataset.act); });
}
function onEscape(){
  if(gameState==="playing"){ gameState="paused"; $("pauseMenu").classList.remove("hidden"); document.exitPointerLock&&document.exitPointerLock(); }
  else if(gameState==="paused"){ closePause(); }
  else if(gameState==="catalog"){ closeCatalog(); }
  else if(gameState==="inventory"){ closeInventory(); }
}
function toggleView(){
  firstPerson=!firstPerson;
  S.view=firstPerson?"first":"third";
  player.visible=!firstPerson;
  if(viewmodel) viewmodel.visible=firstPerson;
  camDist=firstPerson?0.6:5.2;
  audio.uiSelect();
  toast(firstPerson?"ВИД: ОТ ПЕРВОГО ЛИЦА [V]":"ВИД: ОТ ТРЕТЬЕГО ЛИЦА [V]");
}
function vhsTimecode(){
  const p=String(Math.floor(S.playTime/3600)%100).padStart(2,"0");
  const m=String(Math.floor(S.playTime/60)%60).padStart(2,"0");
  const sec=String(Math.floor(S.playTime)%60).padStart(2,"0");
  const f=String(Math.floor((S.playTime%1)*30)).padStart(2,"0");
  return p+":"+m+":"+sec+":"+f;
}
/* ---------- ANALOG BROADCAST / EAS INTERLUDES ---------- */
let easTimer=null;
function playEas(cfg){
  const el=$("eas"); if(!el) { if(cfg.then) cfg.then(); return; }
  gameState="broadcast";
  document.exitPointerLock&&document.exitPointerLock();
  el.classList.remove("hidden");
  el.className="eas "+(cfg.kind||"eas");
  $("easHeader").textContent=cfg.header||"EMERGENCY ALERT SYSTEM";
  $("easSub").textContent=cfg.sub||"NO SIGNAL BROADCAST · CH-04";
  $("easBody").innerHTML=(cfg.lines||[]).map(l=>"<p>"+l+"</p>").join("");
  $("easStamp").textContent=cfg.stamp||"TAPE 03:17 AM · SP · PLAY";
  audio.easAlarm(cfg.alarm||2.2);
  const dur=cfg.dur||7000, t0=performance.now();
  clearTimeout(easTimer);
  (function tick(){
    const p=(performance.now()-t0)/dur;
    Analog.static=Math.min(0.8,0.22+Math.abs(Math.sin(p*9))*0.36);
    Analog.grain=0.28;
    if(p<1) requestAnimationFrame(tick);
  })();
  easTimer=setTimeout(()=>{
    el.classList.add("hidden");
    Analog.static=0; Analog.grain=0.05;
    if(gameState==="broadcast") gameState="playing";
    if(cfg.then) cfg.then();
  },dur);
}
function showNoSignalCard(text, then){
  const el=$("eas");
  gameState="broadcast";
  if(el){ el.classList.remove("hidden"); el.className="eas nosignal"; }
  if($("easHeader")) $("easHeader").textContent="NO SIGNAL";
  if($("easSub")) $("easSub").textContent="";
  if($("easBody")) $("easBody").innerHTML="<p>"+(text||"")+"</p>";
  if($("easStamp")) $("easStamp").textContent="INPUT — NONE";
  audio.tapeStop();
  Analog.static=0.9;
  clearTimeout(easTimer);
  easTimer=setTimeout(()=>{
    if(el) el.classList.add("hidden");
    Analog.static=0;
    if(gameState==="broadcast") gameState="playing";
    if(then) then();
  },3200);
}
function toggleFlashlight(){
  if(!S.inventory.includes("flashlight")){ toast("Нужен фонарь"); return; }
  if(battery<=0 && !flashOn){ toast("Батарея пуста. Нужны элементы."); audio.blip(160,0.15,"square",0.1); return; }
  flashOn=!flashOn; S.hasFlashlightOn=flashOn;
  if(!flashOn) flashlight.intensity=0;
  audio.blip(flashOn?1250:520,0.06,"square",0.12);
  toast(flashOn?"Фонарь вкл [F]":"Фонарь выкл [F]");
}
function onInteractKey(){
  if(gameState==="dialogue"){ advanceDialogue(); return; }
  if(gameState==="minigame"){ minigameHit(); return; }
  if(gameState!=="playing") return;
  if(currentInteract && currentInteract.visible){
    if(currentInteract.once && currentInteract.done) return;
    currentInteract.onInteract();
    if(currentInteract.once) currentInteract.done=true;
    audio.uiSelect();
  }
}

// ---------- DIALOGUE ----------
function showDialogue(d){
  gameState="dialogue";
  dialogueQueue=[{name:d.name, lines:[...d.lines]}];
  dialogueChoices=d.choices||[];
  dialogueCb=null;
  $("dialogue").classList.remove("hidden");
  document.exitPointerLock&&document.exitPointerLock();
  advanceDialogue();
}
function advanceDialogue(){
  if(!dialogueQueue.length){ endDialogue(); return; }
  const cur=dialogueQueue[0];
  if(cur.lineIdx===undefined) cur.lineIdx=0;
  if(cur.lineIdx<cur.lines.length){
    $("dlgName").textContent=cur.name;
    $("dlgText").textContent=cur.lines[cur.lineIdx];
    $("dlgChoices").innerHTML="";
    cur.lineIdx++;
    audio.blip(440,0.05,"square",0.06);
    if(cur.lineIdx>=cur.lines.length) buildChoices();
  } else if(dialogueChoices.length){
    buildChoices();
  } else {
    endDialogue();
  }
}
function buildChoices(){
  const c=$("dlgChoices"); c.innerHTML="";
  if(!dialogueChoices.length){ endDialogue(); return; }
  dialogueChoices.forEach((ch,i)=>{
    const b=document.createElement("button");
    b.textContent=(i+1)+". "+ch.text;
    b.onclick=()=>pickChoice(i);
    c.appendChild(b);
  });
  $("dlgName").textContent=dialogueQueue[0].name;
}
function pickChoice(i){
  const ch=dialogueChoices[i]; if(!ch) return;
  if(ch.minigame){ endDialogue(); startMinigame(); return; }
  if(ch.ending){ endDialogue(); triggerEnding(ch.ending); return; }
  audio.uiSelect();
  if(ch.reply){ showDialogue({name:"ОТВЕТ", lines:[ch.reply], choices:[]}); }
  else endDialogue();
}
function endDialogue(){
  dialogueQueue=[]; dialogueChoices=[];
  $("dialogue").classList.add("hidden");
  if(gameState==="dialogue") gameState="playing";
}

// ---------- QUESTS ----------
function startQuest(id){ S.quests[id]="active"; updateObjective(); toast("НОВЫЙ КВЕСТ: "+QUESTS[id].title); audio.blip(660,0.1,"square",0.1); }
function completeQuest(id){
  if(S.quests[id]==="active"){ S.quests[id]="done"; toast("КВЕСТ ВЫПОЛНЕН: "+QUESTS[id].title); audio.win(); }
  updateObjective();
}
function updateObjective(){
  const active=Object.keys(QUESTS).filter(k=>S.quests[k]==="active");
  const q=active.length?QUESTS[active[0]]:null;
  $("hudObjective").textContent=q?q.desc:"Свободно исследуй молл. Ищи секреты.";
  $("hudQuestHint").textContent=q?q.hint:"";
}
function checkSecrets(){
  if(!S.quests.secrets) S.quests.secrets="active";
  if(S.secrets>=3) completeQuest("secrets");
}

// ---------- CATALOG / INVENTORY ----------
function addCatalog(id){
  if(!CATALOG[id]) return;
  if(!S.catalog[id]){
    S.catalog[id]=new Date().toISOString();
    toast("НОВАЯ ЗАПИСЬ В КАТАЛОГЕ: "+CATALOG[id].name);
    audio.pickup();
  }
}
function addItem(id){
  if(!S.inventory.includes(id)){ S.inventory.push(id); toast("ПРЕДМЕТ: "+ITEMS[id].name); audio.pickup(); }
  renderHudDevices();
}
function removeItem(id){ S.inventory=S.inventory.filter(x=>x!==id); renderHudDevices(); }
function renderHudDevices(){
  const el=$("hudDeviceList");
  el.innerHTML=S.inventory.map(id=>`<span style="color:#7fd4ff">▸ ${ITEMS[id].icon} ${ITEMS[id].name}</span>`).join("<br>");
}
let catalogSel=null;
function openCatalog(){
  overlayReturn = gameState==="paused" ? "paused" : "playing";
  gameState="catalog";
  $("catalog").classList.remove("hidden");
  document.exitPointerLock&&document.exitPointerLock();
  renderCatalog();
}
function closeCatalog(){
  $("catalog").classList.add("hidden");
  if(gameState==="catalog"){
    if(overlayReturn==="paused"){ gameState="paused"; $("pauseMenu").classList.remove("hidden"); }
    else gameState="playing";
  }
}
function renderCatalog(){
  const grid=$("catalogGrid"); grid.innerHTML="";
  const found=Object.keys(CATALOG).filter(id=>S.catalog[id]);
  const total=Object.keys(CATALOG).length;
  $("catalogCount").textContent=found.length+" / "+total;
  Object.keys(CATALOG).forEach(id=>{
    const known=!!S.catalog[id];
    const c=CATALOG[id];
    const d=document.createElement("div");
    d.className="catCard"+(catalogSel===id?" sel":"");
    d.innerHTML=known?`<div class="ci">${c.icon}</div><div class="cn">${c.name}</div><div class="cr rarity ${c.rarity}">${c.rarity}</div>`:`<div class="ci">?</div><div class="cn">Не найдено</div><div class="cr">???</div>`;
    d.onclick=()=>{ catalogSel=id; renderCatalog(); };
    grid.appendChild(d);
  });
  if(catalogSel && CATALOG[catalogSel]){
    const c=CATALOG[catalogSel]; const known=!!S.catalog[catalogSel];
    $("catIcon").textContent=known?c.icon:"?";
    $("catName").textContent=known?c.name:"Не найдено";
    $("catRarity").textContent=known?c.rarity:"???";
    $("catRarity").className="rarity "+(known?c.rarity:"");
    $("catDesc").textContent=known?c.desc:"Эта запись ещё не открыта. Исследуй мир.";
    $("catMeta").innerHTML=known?`Категория: ${c.cat}<br>Найдено: ${(S.catalog[catalogSel]||"").slice(0,10)}<br>${c.found}`:"";
  }
}
let invSel=null;
function openInventory(){
  overlayReturn = gameState==="paused" ? "paused" : "playing";
  gameState="inventory";
  $("inventory").classList.remove("hidden");
  document.exitPointerLock&&document.exitPointerLock();
  invSel=null; renderInventory();
}
function closeInventory(){
  $("inventory").classList.add("hidden");
  if(gameState==="inventory"){
    if(overlayReturn==="paused"){ gameState="paused"; $("pauseMenu").classList.remove("hidden"); }
    else gameState="playing";
  }
}
function renderInventory(){
  const el=$("invList"); el.innerHTML="";
  if(!S.inventory.length){ el.innerHTML="<div style='color:#5f7f9f;font-size:13px'>Пусто.</div>"; $("invDetail").textContent=""; return; }
  S.inventory.forEach(id=>{
    const it=ITEMS[id]; if(!it) return;
    const d=document.createElement("div");
    d.className="invCard"+(invSel===id?" sel":"");
    d.innerHTML=`<b>${it.icon} ${it.name}</b><span>${it.desc.slice(0,42)}…</span>`;
    d.onclick=()=>{ invSel=id; renderInventory(); };
    el.appendChild(d);
  });
  if(invSel && ITEMS[invSel]){
    $("invDetail").innerHTML=`<b style="color:#eafcff">${ITEMS[invSel].name}</b><br>${ITEMS[invSel].desc}<br><button class="menuBtn" style="margin-top:10px" id="invUseBtn">ИСПОЛЬЗОВАТЬ</button>`;
    $("invUseBtn").onclick=()=>useItem(invSel);
  } else {
    $("invDetail").textContent="Выбери предмет.";
  }
}
function useItem(id){
  const it=ITEMS[id];
  if(id==="battery"){
    battery=clamp(battery+45,0,100); S.signal=clamp(S.signal+20,0,S.maxSignal); S.battery=battery;
    removeItem(id); toast("Заряд фонаря +45% · SIGNAL +20"); audio.battery();
  }
  else if(id==="medkit"){ S.hp=clamp(S.hp+40,0,S.maxHp); removeItem(id); toast("HP +40"); audio.pickup(); }
  else if(id==="flashlight"){ toggleFlashlight(); }
  else if(it.usable){ toast(it.useText); audio.blip(880,0.06,"square",0.08); }
  else toast("Этот предмет нельзя использовать вручную.");
  renderInventory();
}
function toggleCatalog(){
  if(gameState==="catalog") closeCatalog();
  else if(gameState==="playing"||gameState==="paused"){ openCatalog(); }
}
function toggleInventory(){
  if(gameState==="inventory") closeInventory();
  else if(gameState==="playing"||gameState==="paused"){ openInventory(); }
}
function toggleQuests(){
  if(gameState==="playing"){
    const el=$("questList");
    el.innerHTML=Object.keys(QUESTS).map(k=>{
      const st=S.quests[k]||"locked";
      return `<div class="qItem ${st==="done"?"done":""}"><b>${QUESTS[k].title}</b> · ${st==="active"?"АКТИВЕН":st==="done"?"ВЫПОЛНЕН":"СКРЫТ"}<br>${st==="locked"?"???" : QUESTS[k].desc}</div>`;
    }).join("");
    $("questLog").classList.remove("hidden");
  } else {
    $("questLog").classList.add("hidden");
  }
}

// ---------- COMBAT ----------
function startCombat(){
  audio.duckAmbient(true); audio.setMood("combat");
  if(!glitchMesh.visible) glitchMesh.visible=true;
  glitchState.hp=glitchState.maxHp; glitchState.active=true; glitchState.weakness=null;
  gameState="combat";
  $("combat").classList.remove("hidden");
  document.exitPointerLock&&document.exitPointerLock();
  audio.glitchScreech();
  $("combatEnemyName").textContent="GLITCH";
  $("combatEnemyDesc").textContent="Сущность помех. Атакует сигнал.";
  combatLog("ГЛИТЧ: «Ты — ошибка. Я — исправление».");
  updateCombatUI();
}
function combatLog(t){
  const el=$("combatLog");
  el.innerHTML+=`<div>${t}</div>`;
  el.scrollTop=el.scrollHeight;
}
function updateCombatUI(){
  $("combatEnemyHp").style.width=(glitchState.hp/glitchState.maxHp*100)+"%";
  $("combatEnemyHpText").textContent=Math.max(0,glitchState.hp)+"/"+glitchState.maxHp;
  $("combatHpText").textContent=S.hp+"/"+S.maxHp;
  $("combatSigText").textContent=S.signal+"/"+S.maxSignal;
  $("combatWeakness").textContent=glitchState.weakness?("УЯЗВИМОСТЬ: "+glitchState.weakness):"";
  document.querySelectorAll(".combatBtn").forEach(b=>{
    const act=b.dataset.act;
    b.disabled = combatBusy || (act==="flee" && S.signal<10) || (act==="medkit" && !S.inventory.includes("medkit"));
  });
}
function combatAction(act){
  if(combatBusy || gameState!=="combat") return;
  combatBusy=true;
  let dmg=0, playerText="", enemyText="", skipEnemy=false;
  const weak=glitchState.weakness;
  const has=(id)=>S.inventory.includes(id);
  if(act==="phone"){
    if(!has("phone")){ combatLog("У тебя нет телефона."); combatBusy=false; return; }
    S.signal=clamp(S.signal-3,0,S.maxSignal);
    glitchState.distracted=2;
    dmg=weak==="phone"?18+rand(0,6):6;
    playerText="📱 Ты набираешь номер. Из динамиков Глитча идёт гудок."+(weak==="phone"?" СЛАБОЕ МЕСТО!":"");
    audio.blip(440,0.12,"square",0.14);
  } else if(act==="radio"){
    if(!has("radio")){ combatLog("Нет радио."); combatBusy=false; return; }
    S.signal=clamp(S.signal-6,0,S.maxSignal);
    dmg=(12+rand(0,6))*(weak==="radio"?2.2:1);
    if(weak==="radio"||Math.random()<0.25){ glitchState.stunned=true; }
    playerText="📻 Широковещание в упор."+(weak==="radio"?" КРИТ ПО УЯЗВИМОСТИ!":"");
    audio.staticBurst(0.35);
  } else if(act==="console"){
    if(!has("console")){ combatLog("Нет приставки."); combatBusy=false; return; }
    if(S.signal<10){ combatLog("SIGNAL слишком мал для спец-атаки."); combatBusy=false; return; }
    S.signal=clamp(S.signal-12,0,S.maxSignal);
    dmg=(14+rand(0,10))*(weak==="console"?2.4:1.3);
    playerText="🎮 КОД ВВЕДЁН: ↑↑↓↓ — спец-атака!"+(weak==="console"?" КРИТ!":"");
    audio.blip(880,0.1,"square",0.16); setTimeout(()=>audio.blip(1320,0.12,"square",0.14),90);
  } else if(act==="camera"){
    if(!has("camera")){ combatLog("Нет камеры."); combatBusy=false; return; }
    S.signal=clamp(S.signal-2,0,S.maxSignal);
    const w=["radio","console","phone"][Math.floor(Math.random()*3)];
    glitchState.weakness=w;
    dmg=4;
    playerText="📷 Вспышка. Слой за слоем: слабое место — "+w.toUpperCase()+".";
    audio.blip(1500,0.08,"square",0.12);
    signalLoss=Math.max(signalLoss,0.45);
  } else if(act==="medkit"){
    if(!has("medkit")){ combatLog("Нет аптечки."); combatBusy=false; return; }
    removeItem("medkit"); S.hp=clamp(S.hp+45,0,S.maxHp);
    playerText="💊 Аптечка. HP +45."; audio.pickup();
  } else if(act==="defend"){
    defending=true; playerText="🛡 Ты прижимаешься к стене и закрываешься."; dmg=0;
  } else if(act==="flee"){
    S.fleeTries=(S.fleeTries||0)+1;
    if(Math.random()<0.45+S.fleeTries*0.18){
      S.fleeTries=0; combatLog("Ты вырываешься и убегаешь в зал."); endCombat(false,true); return;
    }
    playerText="Помехи сцепляются — убежать не удалось!"; dmg=0;
  }
  if(dmg) glitchState.hp-=Math.round(dmg);
  combatLog(playerText+(dmg?` (-${Math.round(dmg)} HP)`:""));
  updateCombatUI();
  if(glitchState.hp<=0){ setTimeout(()=>winCombat(),520); return; }
  setTimeout(()=>{
    if(glitchState.stunned){
      glitchState.stunned=false;
      enemyText="Глитч рассыпается на кадры и не может ударить.";
    } else if(glitchState.distracted>0){
      glitchState.distracted--;
      const d=2+Math.floor(Math.random()*3);
      S.hp-=d; enemyText=`Глитч бьёт невпопад (-${d} HP).`;
    } else {
      const base=defending?4:(9+Math.floor(Math.random()*8));
      S.hp-=base;
      enemyText=`Глитч проходит сквозь тебя (-${base} HP).`;
      damageFlash=defending?0.18:0.45;
      audio.hurt(); signalLoss=Math.max(signalLoss,defending?0.2:0.55);
    }
    defending=false;
    combatLog(enemyText);
    updateCombatUI();
    if(S.hp<=0){ setTimeout(()=>loseCombat(),520); return; }
    combatBusy=false;
  }, 640);
}
function winCombat(){
  S.kills++; S.glitchDefeated=true;
  glitchMesh.visible=false; glitchState.active=false;
  endCombat(true);
  addItem("serverKey"); addCatalog("glitch");
  completeQuest("glitch"); startQuest("server");
  toast("Глитч повержен! Найден ключ от серверной.");
  audio.win();
}
function loseCombat(){
  endCombat(false);
  gameState="paused";
  $("gameOver").classList.remove("hidden");
  audio.lose();
}
function endCombat(won,fled){
  $("combat").classList.add("hidden");
  combatBusy=false;
  S.fleeTries=0;
  audio.duckAmbient(false);
  audio.setMood(zoneId);
  if(won){ gameState="playing"; }
  else if(fled){ gameState="playing"; combatLog(""); $("combatLog").innerHTML=""; }
  else { gameState="paused"; }
  if(won){ S.checkpoint={x:S.pos.x,z:S.pos.z}; }
}
function retryCheckpoint(){
  S.hp=S.maxHp; S.signal=Math.max(30,S.signal);
  S.pos={...S.checkpoint};
  player.position.set(S.pos.x,0,S.pos.z);
  $("gameOver").classList.add("hidden");
  gameState="playing";
  updateCombatUI();
}

// ---------- MINIGAME (arcade timing) ----------
let mg=null;
function startMinigame(){
  gameState="minigame";
  $("minigame").classList.remove("hidden");
  $("mgResult").textContent="";
  const track=$("mgTrack"), cursor=$("mgCursor"), zone=$("mgZone");
  const zoneW=90;
  const zx=rand(40, Math.max(120, track.clientWidth-zoneW-20));
  zone.style.left=zx+"px"; zone.style.width=zoneW+"px";
  let x=0, dir=1, speed=260, running=true, attempts=0, raf=0;
  let last=performance.now();
  function step(now){
    if(!running) return;
    const dt=(now-last)/1000; last=now;
    x+=dir*speed*dt;
    if(x<0){x=0;dir=1;speed+=20}
    if(x>track.clientWidth-8){x=track.clientWidth-8;dir=-1;speed+=20}
    cursor.style.left=x+"px";
    raf=requestAnimationFrame(step);
  }
  mg={
    hit(){
      if(!running) return;
      attempts++;
      const inZone=x>=zx && x<=zx+zoneW;
      if(inZone){
        running=false; cancelAnimationFrame(raf);
        $("mgResult").textContent="ПОБЕДА! Картридж «NEON RACE» — твоя.";
        addCatalog("cartRace");
        S.flags.kidGame=true;
        audio.win();
      } else {
        audio.hit();
        speed+=60;
        if(attempts>=3){
          running=false; cancelAnimationFrame(raf);
          $("mgResult").textContent="Проигрыш. Глитч слышит твоё поражение…";
          S.hp=Math.max(1,S.hp-10);
          audio.lose();
        } else {
          $("mgResult").textContent="Мимо! Попытка "+attempts+". Нажми E.";
        }
      }
    },
    close(){ running=false; cancelAnimationFrame(raf); }
  };
}
function minigameHit(){ if(mg) mg.hit(); }
function closeMinigame(){
  if(mg) mg.close();
  $("minigame").classList.add("hidden");
  if(gameState==="minigame") gameState="playing";
}

// ---------- ENDINGS ----------
function triggerEnding(type){
  audio.duckAmbient(true);
  gameState="ending";
  $("ending").classList.remove("hidden");
  document.exitPointerLock&&document.exitPointerLock();
  audio.staticBurst(1.2);
  if(type==="connect"){
    $("endTitle").textContent="END 1 · ЧАСТЬ ЗАПИСИ";
    $("endText").textContent="Ты подключаешься. Зелёный свет заполняет зал.\n\nГород больше не пустой: ты слышишь шаги, голоса, музыку автоматов. Ты — часть 03:17 теперь. Ты не помнишь, кто ты был. Ты помнишь только время.\n\nНа всех часах: 03:17. На всех экранах: твоё лицо.\n\nГлитч был не врагом. Он был предыдущей записью.";
    audio.win();
  } else {
    $("endTitle").textContent="END 2 · ЗАПИСЬ ЗАКОНЧЕНА";
    $("endText").textContent="Ты отключаешь сервер. Свет гаснет. Неон умирает. Автоматы замолкают.\n\nТы идёшь к выходу. За дверями — рассвет, которого не было 15 лет. 03:17 сменяется 03:18.\n\nТы забываешь город. Но иногда, в 3:17 ночи, ты слышишь гул автоматов.\n\nНекоторые записи нельзя перемотать. Но можно закончить.";
    audio.win();
  }
  const mins=Math.floor(S.playTime/60), secs=Math.floor(S.playTime%60);
  $("endStats").textContent=`Секретов найдено: ${S.secrets}/3 · Глитчей побеждено: ${S.kills} · Время: ${mins}:${secs<10?"0":""}${secs}`;
  // mark game complete in menu save info
  try{ localStorage.setItem("nosignal_completed","1"); }catch(e){}
}

// ---------- SAVE MENU ----------
function openSaveMenu(mode){
  gameState=mode==="save"?"paused":"menu";
  $("saveTitle").textContent=mode==="save"?"SAVE · СОХРАНИТЬ":"LOAD · ЗАГРУЗИТЬ";
  const el=$("saveSlots"); el.innerHTML="";
  for(let i=1;i<=3;i++){
    const raw=localStorage.getItem("nosignal_save_slot"+i);
    let info="Пустой слот";
    if(raw){ try{ const d=JSON.parse(raw); info=`HP ${d.hp} · секретов ${(d.secrets||0)} · ${new Date(d.savedAt).toLocaleString()}`; }catch(e){} }
    const d=document.createElement("div"); d.className="saveSlot";
    d.innerHTML=`<span>${i}. ${info}</span>`;
    const b=document.createElement("button");
    b.textContent=mode==="save"?"СОХРАНИТЬ":"ЗАГРУЗИТЬ";
    b.onclick=()=>{
      if(mode==="save"){ saveGame(i); openSaveMenu("save"); }
      else { if(loadGame(i)){ applyLoadedState(); $("saveMenu").classList.add("hidden"); startPlayingUI(); } else toast("Слот пуст"); }
    };
    d.appendChild(b); el.appendChild(d);
  }
  $("saveMenu").classList.remove("hidden");
  if(mode==="save"&&gameState==="paused") $("pauseMenu").classList.add("hidden");
}
function applyLoadedState(){
  battery=clamp(S.battery!==undefined?S.battery:100,0,100);
  firstPerson=(S.view!=="third");
  player.visible=!firstPerson;
  if(viewmodel) viewmodel.visible=firstPerson;
  camDist=firstPerson?0.6:5.2;
  player.position.set(S.pos.x,0,S.pos.z);
  camYaw=S.yaw!==undefined?S.yaw:Math.PI;
  renderHudDevices(); updateObjective(); updateHudBars();
  glitchMesh.visible=(!!S.powerOn)&&(!S.glitchDefeated);
  if(glitchMesh.visible){ entity.x=20; entity.z=-12; entity.mode="idle"; glitchMesh.position.set(entity.x,0,entity.z); }
  if(S.powerOn){ scene.traverse(o=>{ if(o.isPointLight&&o.userData.base) o.intensity=o.userData.base*1.6; }); scene.fog.density=0.018; }
  else { scene.traverse(o=>{ if(o.isPointLight&&o.userData.base) o.intensity=o.userData.base; }); scene.fog.density=0.028; }
  toast("Игра загружена");
}
function autosave(){ try{ localStorage.setItem("nosignal_autosave",JSON.stringify({...S,savedAt:new Date().toISOString()})); }catch(e){} }
function quitToMenu(){
  audio.duckAmbient(false);
  gameState="menu";
  $("pauseMenu").classList.add("hidden");
  $("mainMenu").classList.remove("hidden");
  $("hud").classList.add("hidden");
  $("menuSaveInfo").textContent=saveInfoText()+(localStorage.getItem("nosignal_completed")?" · ENDING ПРОЙДЕНА":"");
  document.exitPointerLock&&document.exitPointerLock();
}
/* ---------- OPENING CUTSCENE: see who you are ---------- */
function startCutscene(){
  cut.active=true; cut.t=0;
  gameState="cutscene";
  player.visible=true;
  if(viewmodel) viewmodel.visible=false;
  $("cutsceneHint").classList.remove("hidden");
  $("cutText").textContent="";
  poseState(playerParts,"lie",0);
  playerParts.group.position.set(S.pos.x,0.24,S.pos.z);
}
const CUT_LINES=[
  [0.2,"03:17"],
  [1.8,"Ты не помнишь, как сюда попал."],
  [4.4,"Пол холодный. Кафель. Молл."],
  [6.6,"На всех витринах — одно и то же время."],
  [8.9,"Встать."],
  [11.2,"Семнадцать. Двухслойная футболка, балах на коленях, перчатки без пальцев. Как будто ты всё ещё ждёшь, что двор откроется."],
];
function updateCutscene(dt){
  cut.t+=dt;
  const tt=cut.t, p=Math.min(1,tt/cut.dur);
  poseState(playerParts, p<0.28?"lie" : (p<0.55?"sit":"stand"), tt);
  if(p>=0.55) playerParts.group.rotation.y=Math.PI;
  const a=0.6+tt*0.16, rad=2.6-p*0.7;
  camera.position.set(player.position.x+Math.sin(a)*rad, 0.55+p*0.75+Math.sin(tt*0.8)*0.04, player.position.z+Math.cos(a)*rad);
  camera.lookAt(player.position.x, 0.55+p*0.62, player.position.z);
  let line="";
  for(const [t0,txt] of CUT_LINES) if(tt>=t0) line=txt;
  const el=$("cutText");
  if(el && el.textContent!==line){ el.textContent=line; if(line) audio.blip(300,0.06,"square",0.05); }
  Analog.grain=0.22; Analog.static=0.14; Analog.bandAmp=0.05;
  if(tt>=cut.dur || keys["Space"]||keys["Enter"]||keys["KeyE"]) endCutscene();
}
function endCutscene(){
  cut.active=false;
  const ch=$("cutsceneHint"); if(ch) ch.classList.add("hidden");
  poseState(playerParts,"stand",0);
  playerParts.group.rotation.set(0,Math.PI,0);
  playerParts.group.position.y=0;
  player.visible=!firstPerson;
  if(viewmodel) viewmodel.visible=firstPerson;
  Analog.grain=0.05; Analog.static=0; Analog.bandAmp=0.02;
  gameState="playing";
  $("hud").classList.remove("hidden");
  const vc=$("vhsChrome"); if(vc) vc.classList.remove("hidden");
  addCatalog("heroSelf");
  openingBroadcast();
}
function openingBroadcast(){
  playEas({
    kind:"eas", header:"EMERGENCY ALERT SYSTEM",
    sub:"МЕСТНОЕ ОПОВЕЩЕНИЕ · КАНАЛ 03:17",
    lines:[
      "ВНИМАНИЕ. В СЕКТОРЕ «МАЛЛ-2009» ОБНАРУЖЕНА АНОМАЛИЯ СИГНАЛА.",
      "НА ВСЕХ УСТРОЙСТВАХ ОТОБРАЖАЕТСЯ 03:17. ЭТО НЕ ОШИБКА.",
      "НЕ ПЫТАЙТЕСЬ ПОКИНУТЬ ЗДАНИЕ. ВЫХОД ПЕРЕОПРЕДЕЛЁН.",
      "ЕСЛИ ВЫ СЛЫШИТЕ ЭТУ ЗАПИСЬ — ВЫ УЖЕ ВНУТРИ КАТАЛОГА."
    ],
    stamp:"TAPE 001 · SP · 03:17 AM", dur:9000, alarm:2.6
  });
}
function startPlayingUI(){
  gameState="playing";
  $("mainMenu").classList.add("hidden");
  $("hud").classList.remove("hidden");
  const vc=$("vhsChrome"); if(vc) vc.classList.remove("hidden");
  canvas.requestPointerLock&&canvas.requestPointerLock();
  updateObjective();
}
function newGame(){
  S=DEFAULT_STATE();
  resetWorld();
  $("mainMenu").classList.add("hidden");
  $("intro").classList.remove("hidden");
  renderHudDevices(); updateObjective(); updateHudBars();
}
function continueGame(){
  // try autosave first
  let ok=false;
  try{ const raw=localStorage.getItem("nosignal_autosave"); if(raw){ S={...DEFAULT_STATE(),...JSON.parse(raw)}; ok=true; } }catch(e){}
  if(!ok){ ok=loadGame(1); }
  if(!ok){ newGame(); return; }
  player.position.set(S.pos.x,0,S.pos.z);
  camYaw=S.yaw!==undefined?S.yaw:Math.PI;
  $("mainMenu").classList.add("hidden");
  startPlayingUI();
  applyLoadedState();
}

// ---------- HUD / UI ----------
let toastTimer=null;
function toast(t){
  $("toast").textContent=t;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{ $("toast").textContent=""; }, 4000);
}
function updateHudBars(){
  const bf=$("battFill"); if(bf){ bf.style.width=clamp(battery,0,100)+"%"; bf.className="barFill batt"+(battery<22?" low":""); }
  const bt=$("battText"); if(bt) bt.textContent=Math.round(clamp(battery,0,100))+"%";
  const tc=$("timecode"); if(tc && gameState==="playing") tc.textContent=vhsTimecode();
  $("hudHpBar").style.width=clamp(S.hp/S.maxHp*100,0,100)+"%";
  $("hudHpText").textContent=Math.max(0,Math.round(S.hp))+"/"+S.maxHp;
  $("hudSigBar").style.width=clamp(S.signal/S.maxSignal*100,0,100)+"%";
  $("hudSigText").textContent=Math.round(S.signal)+"/"+S.maxSignal;
}

// ---------- MOVEMENT & COLLISION ----------
function tryMove(dx,dz){
  const r=0.35;
  let nx=player.position.x+dx, nz=player.position.z+dz;
  for(const c of colliders){
    if(nx+r>c.x-c.w/2 && nx-r<c.x+c.w/2 && nz+r>c.z-c.d/2 && nz-r<c.z+c.d/2){
      // resolve: push out along smallest axis
      const ox=(c.w/2+r)-Math.abs(nx-c.x);
      const oz=(c.d/2+r)-Math.abs(nz-c.z);
      if(ox<oz) nx = c.x + Math.sign(nx-c.x)*(c.w/2+r);
      else nz = c.z + Math.sign(nz-c.z)*(c.d/2+r);
    }
  }
  player.position.x=clamp(nx,-29.2,29.2);
  player.position.z=clamp(nz,-19.2,34.2);
}
function updatePlayer(dt){
  const running=keys["ShiftLeft"]||keys["ShiftRight"];
  const speed=(running?6.2:3.6);
  let ix=0,iz=0;
  if(keys["KeyW"])iz-=1; if(keys["KeyS"])iz+=1;
  if(keys["KeyA"])ix-=1; if(keys["KeyD"])ix+=1;
  // gamepad
  const gp=navigator.getGamepads&&navigator.getGamepads()[0];
  if(gp){
    const ax=gp.axes[0]||0, ay=gp.axes[1]||0;
    if(Math.abs(ax)>0.15)ix+=ax; if(Math.abs(ay)>0.15)iz+=ay;
    const aDown=!!(gp.buttons[0]&&gp.buttons[0].pressed);
    if(aDown && !gpPrevA) onInteractKey();
    gpPrevA=aDown;
    if(gp.buttons[10]&&gp.buttons[10].pressed) running=true; // L3 run
  }
  const len=Math.hypot(ix,iz);
  if(len>0.01){
    ix/=len; iz/=len;
    const sin=Math.sin(camYaw), cos=Math.cos(camYaw);
    const dx=(ix*cos - iz*sin)*speed*dt;
    const dz=(ix*sin + iz*cos)*speed*dt;
    tryMove(dx,dz);
    player.rotation.y=Math.atan2(dx,dz);
    walkTime+=dt*(running?9.2:6.2);
    poseRig(playerParts, performance.now()*0.001, walkTime, { speed: running?1:0.72 });
  } else {
    idleAnim+=dt;
    poseRig(playerParts, performance.now()*0.001, idleAnim*1.5, { speed:0, headYaw:Math.sin(idleAnim*0.5)*0.14 });
  }
  const moving=len>0.01;
  const px=player.position.x, pz=player.position.z;
  // ---------- FOOTSTEPS (surface aware) ----------
  if(moving){
    stepAcc += dt*(running?2.6:1.75);
    if(stepAcc>1){ stepAcc=0; audio.foot(surfaceUnder(px,pz)); }
  }
  // head bob / breathing
  const bob = moving ? Math.sin(walkTime*9)*(running?0.055:0.03) : Math.sin(performance.now()*0.0016)*0.012;
  const roll = moving ? Math.cos(walkTime*4.5)*0.012 : 0;
  if(firstPerson){
    player.visible=false;
    camera.position.set(px, 1.64+bob*0.6, pz);
    camera.rotation.set(-camPitch, camYaw, roll);
  } else {
    player.visible=true;
    const cd=camDist;
    const cx=px+Math.sin(camYaw)*Math.cos(camPitch)*cd;
    const cz=pz+Math.cos(camYaw)*Math.cos(camPitch)*cd;
    const cy=1.62+Math.sin(camPitch)*cd;
    camera.position.set(cx,clamp(cy,0.6,4.6),cz);
    camera.position.x=clamp(camera.position.x,-29,29);
    camera.position.z=clamp(camera.position.z,-19,34);
    camera.lookAt(px,1.5,pz);
    camera.rotation.z=roll*0.4;
  }
  // viewmodel sway
  if(viewmodel){
    const tp=performance.now()*0.001;
    viewmodel.position.set(bob*0.55 + Math.cos(tp*1.1)*0.004, -Math.abs(bob)*0.8 - Math.sin(tp*1.6)*0.007, bob*0.4);
    viewmodel.rotation.z = roll*1.5;
    viewmodel.rotation.x = -Math.sin(walkTime*4.6)*0.03*(moving?1:0.2) + camPitch*0.06;
    if(vmParts.armR) vmParts.armR.rotation.x = -camPitch*0.10 + Math.sin(walkTime*4.6)*0.05*(moving?1:0.25);
    if(vmParts.armL) vmParts.armL.rotation.x = -camPitch*0.06 - Math.sin(walkTime*4.6)*0.04*(moving?1:0.25);
  }
  // ---------- FLASHLIGHT + BATTERY ----------
  if(flashlight){
    if(flashOn && battery>0){
      battery=Math.max(0,battery-dt*(running?1.35:0.95));
      const weak=battery<22 ? (0.35+Math.random()*0.65) : 1;
      const flick = battery<8 ? (Math.random()>0.55?0.2:1) : 1;
      flashlight.intensity=(2.9+Math.sin(performance.now()*0.02)*0.18)*weak*flick;
      if(vmParts.lampMat) vmParts.lampMat.color.setHex(weak<0.7?0x8a7a4a:0xfff3c4);
      if(battery<=0){ flashOn=false; audio.tapeStop(); toast("ФОНАРЬ РАЗРЯЖЕН."); }
      else if(battery<15 && !S.flags.lowBattWarned){ S.flags.lowBattWarned=true; toast("Батарея почти села."); audio.blip(220,0.2,"square",0.1); }
    } else {
      flashlight.intensity=0;
      if(vmParts.lampMat) vmParts.lampMat.color.setHex(0x2a2a2a);
    }
    updateAnalog(dt);
  }
  // zone detection
  let zone="atrium";
  for(const z of ZONES){ if(px>=z.minX&&px<=z.maxX&&pz>=z.minZ&&pz<=z.maxZ){ zone=z.id; } }
  if(zone!==zoneId){
    zoneId=zone;
    const zn=ZONES.find(z=>z.id===zone);
    $("zoneLabel").textContent=zn?zn.name:"MALL 2009";
    audio.setZone(zone);
    toast(zn?zn.name:"");
  }
  // interact detection
  currentInteract=null;
  let best=1e9;
  for(const it of interactables){
    if(!it.visible) continue;
    const d=Math.hypot(it.x-px,it.z-pz);
    if(d<it.radius && d<best){ best=d; currentInteract=it; }
  }
  const ip=$("interactPrompt");
  if(currentInteract && !(currentInteract.once&&currentInteract.done)){
    ip.textContent="[E] "+currentInteract.name;
    ip.classList.remove("hidden");
  } else ip.classList.add("hidden");
  // damage flash decay
  if(damageFlash>0){
    damageFlash=Math.max(0,damageFlash-dt*1.4);
    $("damageFlash").style.background=`rgba(255,0,60,${damageFlash.toFixed(3)})`;
  }
}

// ---------- NPC / GLITCH ANIM ----------
function surfaceUnder(x,z){
  if(z>8) return "concrete";
  if(x>14&&z<-6) return "carpet";
  if(Math.abs(x)<6&&Math.abs(z)<6) return "tile";
  return "tile";
}
/* Analog filter response: dread drives grain, snow, colour bleed. */
function updateAnalog(dt){
  const near = entity.mode!=="idle" ? clamp(1-distTo(entity,player)/16,0,1) : 0;
  dread = Math.max(near, S.signal<30?0.5:0.18) * (S.powerOn?0.8:1.1);
  dread = clamp(dread + (flashOn?0:0.18) - (S.signal/400), 0, 1);
  audio.setDread(dread);
  audio.heartbeat(dread>0.62 && gameState==="playing");
  audio.staticLoop(dread>0.72, 0.05+dread*0.12);
  Analog.grain = (0.05 + dread*0.16)*ANALOG_SCALE;
  Analog.static = (dread>0.8 ? (dread-0.8)*1.6 : 0)*ANALOG_SCALE + signalLoss*0.9;
  Analog.dark = clamp(((S.powerOn?1.0:0.82) + (flashOn?0.06:0) - dread*0.12) * ((settings.brightness||100)/100), 0.45, 1.7);
  Analog.bleed = 1 + Math.round(dread*2.5*ANALOG_SCALE);
  Analog.warp = (0.03 + dread*0.02)*ANALOG_SCALE;
  Analog.band = 1.05 - ((performance.now()*0.00006)%1)*0.12;
  Analog.bandAmp = (0.012 + dread*0.05)*ANALOG_SCALE;
  signalLoss=Math.max(0,signalLoss-dt*1.6);
}
function updateEntity(dt){
  if(!S.glitchDefeated && glitchState.active && glitchMesh.visible){
    const d=distTo(entity,player);
    if(entity.mode!=="chase" && d<13) { entity.mode="chase"; audio.glitchScreech(); toast("ОНО ТЕБЯ УСЛЫШАЛО."); }
    if(entity.mode==="chase"){
      const a=Math.atan2(player.position.x-entity.x, player.position.z-entity.z);
      entity.x+=Math.sin(a)*entity.speed*dt; entity.z+=Math.cos(a)*entity.speed*dt;
      glitchMesh.position.set(entity.x, 0, entity.z);
      glitchMesh.rotation.y=Math.atan2(player.position.x-entity.x, player.position.z-entity.z);
      glitchMesh.visible=true;
      if(d<1.5){
        entity.cool-=dt;
        if(entity.cool<=0){
          entity.cool=2.4; signalLoss=1; audio.glitchScreech();
          if(gameState==="playing") startCombat();
        }
      }
      if(d>22) entity.mode="wander";
    } else {
      entity.cool-=dt;
      if(entity.cool<=0){ entity.cool=rand(2,5); entity.tx=rand(12,26); entity.tz=rand(-16,-4); }
      const a=Math.atan2((entity.tx??entity.x)-entity.x,(entity.tz??entity.z)-entity.z);
      entity.x+=Math.sin(a)*0.9*dt; entity.z+=Math.cos(a)*0.9*dt;
      glitchMesh.position.set(entity.x,0,entity.z);
      glitchMesh.rotation.y=Math.atan2(entity.x-player.position.x,entity.z-player.position.z)+Math.PI;
    }
  } else if(glitchMesh.visible && !S.glitchDefeated){
    glitchMesh.position.set(entity.x,0,entity.z);
  }
}
function distTo(a,b){ const bx=b.position?b.position.x:b.x, bz=b.position?b.position.z:b.z; return Math.hypot(a.x-bx,a.z-bz); }
function updateNPCs(t){
  npcs.forEach(n=>{
    if(!n.rig) return;
    n.phase+=0.012;
    const breathe=Math.sin(t*0.0012+n.x)*0.5+0.5;
    n.rig.group.rotation.y+=Math.sin(t*0.001+n.x)*0.0006;
    poseRig(n.rig, t*0.001, n.phase, { speed:0.04+breathe*0.05, headYaw:Math.sin(t*0.0007+n.z)*0.5 });
    n.rig.head.rotation.x=Math.sin(t*0.0009+n.x)*0.12;
    if(n.id==="mannequin" && Math.random()<0.004) n.rig.group.rotation.y+=rand(-0.6,0.6);
  });
  if(glitchMesh.visible) animateGlitch(glitchMesh, t*0.001, dread);
  // flickering lights
  flickerLights.forEach((f,i)=>{ f.material.color.setHex(Math.random()>0.15?(i?0xffb347:0x00ff9d):0x331100); });
  // TV static
  tvScreens.forEach((tx,i)=>{ if(Math.random()>0.5) updateStatic(tx, S.powerOn?0.8:0.5); });
  // clocks flicker
  clockMeshes.forEach(c=>{ c.visible=Math.random()>0.02; });
}

// ---------- GAME LOOP ----------
let lastZoneMusic="mall";
function loop(){
  requestAnimationFrame(loop);
  const dt=Math.min(clock3.getDelta(),0.05);
  const t=performance.now();
  if(gameState==="cutscene"){ updateCutscene(dt); }
  if(gameState==="playing"){
    updatePlayer(dt);
    S.playTime+=dt;
    updateHudBars();
    // autosave every 20s
    if(Math.floor(S.playTime)%20===0 && Math.floor(S.playTime)!==S._lastAuto){ S._lastAuto=Math.floor(S.playTime); autosave(); }
  }
  if(gameState==="playing"){ updateEntity(dt); }
  if(gameState==="playing"||gameState==="dialogue"||gameState==="combat"||gameState==="minigame"||gameState==="cutscene"){
    updateNPCs(t);
  }
  if(postfx) postfx.render(scene,camera,t*0.001); else renderer.render(scene,camera);
}

// ---------- BOOT ----------
function boot(){
  setLoad(5,"Инициализация…");
  initThree();
  setLoad(40,"Загрузка Mall 2009…");
  buildWorld();
  setLoad(75,"Сборка персонажей…");
  patchScene(scene);
  initInput();
  renderHudDevices(); updateHudBars();
  $("menuSaveInfo").textContent=saveInfoText()+(localStorage.getItem("nosignal_completed")?" · ENDING ПРОЙДЕНА":"");
  $("btnContinue").style.opacity=hasSave()?"1":"0.4";
  setLoad(100,"Готово.");
  setTimeout(()=>{
    $("loading").classList.add("hidden");
    $("mainMenu").classList.remove("hidden");
    loop();
  },400);
}
boot();

// ---------- WORLD RESET (for New Game) ----------
function resetWorld(){
  // lights / fog
  scene.traverse(o=>{ if(o.isPointLight&&o.userData.base) o.intensity=o.userData.base; });
  scene.fog.density=0.028;
  // vending machine
  if(worldRefs.vending){ worldRefs.vending.position.x=28.8; worldRefs.vending.position.z=4.4; }
  if(worldRefs.vendingCollider){ Object.assign(worldRefs.vendingCollider,{x:28.8,z:4.4,w:1.3,d:1.1}); }
  // server door
  if(worldRefs.door) worldRefs.door.visible=true;
  if(worldRefs.doorCollider){ Object.assign(worldRefs.doorCollider,{x:-20,z:20,w:4,d:0.6}); }
  // pickups
  worldRefs.pickups.forEach(m=>{ m.visible=true; });
  // glitch
  glitchMesh.visible=false; glitchState.active=false; glitchState.hp=glitchState.maxHp;
  // interactables reset
  interactables.forEach(it=>{ it.done=false; it.visible=true; });
  // player
  player.position.set(S.pos.x,0,S.pos.z);
  if(playerParts.spine) poseRig(playerParts, 0, 0, { speed:0 });
  walkTime=0; idleAnim=0;
  camYaw=Math.PI; camPitch=0.35; walkTime=0;
  zoneId="atrium";
  $("zoneLabel").textContent="MALL 2009 · ЗАЛ";
  flashOn=false; if(flashlight) flashlight.intensity=0;
  battery=100; dread=0; signalLoss=0; S.battery=100;
  entity.x=20; entity.z=-12; entity.tx=20; entity.tz=-12; entity.mode="idle"; entity.cool=0;
  firstPerson=(S.view!=="third"); player.visible=!firstPerson;
  if(viewmodel) viewmodel.visible=firstPerson;
  camDist=firstPerson?0.6:5.2;
  if($("eas")) $("eas").classList.add("hidden");
  Analog.static=0; Analog.grain=0.05; Analog.dark=1;
}

// ---------- SETTINGS ----------
function openSettings(){
  overlayReturn = gameState==="paused" ? "paused" : "menu";
  $("settingsMenu").classList.remove("hidden");
  if(gameState==="paused") $("pauseMenu").classList.add("hidden");
  else if(gameState==="menu") $("mainMenu").classList.add("hidden");
}
