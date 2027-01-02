import { documentStub, windowStub, localStorageStub } from './dom.stub.mjs';
globalThis.document=documentStub; globalThis.window=windowStub; globalThis.localStorage=localStorageStub;
Object.defineProperty(globalThis,"navigator",{value:{getGamepads:()=>[]},configurable:true});
globalThis.innerWidth=1280; globalThis.innerHeight=720; globalThis.devicePixelRatio=1;
globalThis.requestAnimationFrame=(cb)=>0; globalThis.cancelAnimationFrame=()=>{}; globalThis.addEventListener=()=>{};
windowStub.addEventListener=()=>{};
const T=(await import('./game.mjs')).__t, api=T.api;
const assert=(c,m)=>{ if(!c){console.log('  ❌ FAIL:',m); process.exitCode=1;} else console.log('  ✓',m); };
const find=id=>T.interactables().find(i=>i.id===id);
const drain=()=>{ let g=0; while(T.gameState==='dialogue'&&g++<14) api.advanceDialogue(); };

documentStub.getElementById('btnNewGame')._onclick();
documentStub.getElementById('btnIntroStart')._onclick();
assert(T.gameState==='cutscene','intro starts the opening cutscene');
// drive the cutscene to its end
for(let i=0;i<400 && T.gameState==='cutscene';i++) api.updateCutscene(0.05);
assert(T.gameState==='broadcast','cutscene ends into the EAS broadcast');
assert(T.api.player.visible===false||T.firstPerson===false,'rig left in a sane state');
assert(documentStub.getElementById('cutText').textContent.length>0,'cutscene subtitle shown');
assert(Object.keys(T.S.catalog).includes('heroSelf'),'reflection catalog entry added');
await new Promise(r=>setTimeout(r,9200));
assert(T.gameState==='playing','broadcast ends back to playing');

assert(T.firstPerson===true,'first person by default');
assert(T.api.player.visible===false,'body hidden in FP after cutscene');
find('pick_flashlight').onInteract();
api.toggleFlashlight();
assert(T.api.flashOn===true,'flashlight on');
const b0=T.battery;
for(let i=0;i<200;i++) api.updatePlayer(0.05);
assert(T.battery<b0,`battery drained ${b0.toFixed(1)} -> ${T.battery.toFixed(1)}`);
const b1=T.battery; api.addItem('battery'); api.useItem('battery');
assert(T.battery>b1 && T.battery===100,`battery item recharges ${b1.toFixed(1)} -> ${T.battery.toFixed(1)} (cap 100)`);
assert(T.api.vhsTimecode().split(':').length===4,'timecode format '+T.api.vhsTimecode());
api.toggleView();
assert(T.firstPerson===false && T.api.player.visible===true,'third person shows body');
api.toggleView();

// power on -> entity hunts
find('pick_cassette').onInteract(); find('tv').onInteract(); drain(); api.pickChoice(0);
find('pick_fuse').onInteract(); find('breaker').onInteract(); drain();
assert(T.S.powerOn===true,'power on');
assert(T.glitchMesh().visible===true,'entity visible in world');
api.startCombat; // noop
const d0=Math.hypot(T.entity.x-T.api.player.position.x, T.entity.z-T.api.player.position.z);
T.api.player.position.set(T.entity.x+3,0,T.entity.z+3);
api.updateEntity(0.05);
assert(T.entity.mode==='chase','entity starts chasing when close');
const p0={x:T.entity.x,z:T.entity.z};
for(let i=0;i<40;i++) api.updateEntity(0.05);
assert(Math.hypot(T.entity.x-p0.x,T.entity.z-p0.z)>0.4,'entity moves toward player');
assert(T.Analog.dread>0.2||T.Analog.grain>0.05,'analog reacts: grain='+T.Analog.grain.toFixed(3));
T.battery=1; for(let i=0;i<80;i++) api.updatePlayer(0.05);
assert(T.battery===0 && T.api.flashOn===false,'flashlight dies at 0 battery');
api.toggleFlashlight();
assert(T.api.flashOn===false,'cannot turn on dead flashlight');
console.log(process.exitCode?'HORROR: FAILS':'HORROR: ALL PASS');
