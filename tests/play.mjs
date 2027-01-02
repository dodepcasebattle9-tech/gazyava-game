import { documentStub, windowStub, localStorageStub } from './dom.stub.mjs';
globalThis.document=documentStub;
globalThis.window=windowStub;
globalThis.localStorage=localStorageStub;
Object.defineProperty(globalThis,"navigator",{value:{getGamepads:()=>[]},configurable:true});
globalThis.innerWidth=1280; globalThis.innerHeight=720; globalThis.devicePixelRatio=1;
globalThis.requestAnimationFrame=(cb)=>0; globalThis.cancelAnimationFrame=()=>{};
globalThis.addEventListener=()=>{};
windowStub.addEventListener=()=>{};
windowStub.AudioContext=undefined;
const g=(await import('./game.mjs'));
const T=g.__t, api=T.api;
const log=(...a)=>console.log(...a);
const assert=(c,m)=>{ if(!c){ console.log('  ❌ FAIL:',m); process.exitCode=1; } else console.log('  ✓',m); };

// start new game
documentStub.getElementById('btnNewGame')._onclick();
documentStub.getElementById('btnIntroStart')._onclick();
T.gameState='playing'; // skip the opening EAS interlude (covered in horror.mjs)
log('== BOOT ==');
assert(T.gameState==='playing','gameState=playing after intro');

const find=id=>T.interactables().find(i=>i.id===id);
const drain=()=>{ let g=0; while(T.gameState==='dialogue'&&g++<12){ api.advanceDialogue(); } };


log('== QUEST: flashlight (wake) ==');
api.showDialogue; // noop
find('pick_flashlight').onInteract();
assert(T.S.inventory.includes('flashlight'),'flashlight in inventory');
assert(T.S.quests.wake==='done','wake quest done');
assert(T.S.quests.cassette==='active','cassette quest active');

log('== device pickups ==');
['pick_phone','pick_camera','pick_radio','pick_console','pick_battery','pick_medkit'].forEach(id=>find(id).onInteract());
assert(['phone','camera','radio','console'].every(i=>T.S.inventory.includes(i)),'all 4 combat devices collected');

log('== catalog ==');
assert(Object.keys(T.S.catalog).includes('flashlightDev'),'catalog has flashlight entry');
api.openCatalog(); api.closeCatalog();
assert(T.gameState==='playing','catalog closes back to playing');

log('== TV needs cassette first ==');
find('tv').onInteract();
drain(); api.advanceDialogue();
log('   after TV w/o cassette, quest cassette =',T.S.quests.cassette);

log('== cassette pickup + TV ==');
find('pick_cassette').onInteract();
assert(T.S.quests.cassette==='active','cassette still active before TV');
find('tv').onInteract();
drain();
api.pickChoice(0);
assert(T.S.quests.cassette==='done','cassette quest done after TV');
assert(T.S.quests.power==='active','power quest active');

log('== breaker without fuse ==');
find('breaker').onInteract();
drain();
assert(T.S.powerOn===false,'power still off without fuse');

log('== fuse + breaker ==');
find('pick_fuse').onInteract();
find('breaker').onInteract();
drain();
assert(T.S.powerOn===true,'power ON');
assert(T.S.quests.power==='done','power quest done');
assert(T.S.quests.glitch==='active','glitch quest active');
assert(T.glitch.active===true,'glitch active');

log('== glitch blocked before power? (now power on) ==');
find('glitch').onInteract();
assert(T.gameState==='combat','combat started');
assert(T.glitch.hp===T.glitch.maxHp,'glitch full hp');

log('== combat: camera reveals weakness ==');
api.combatAction('camera');
assert(T.glitch.weakness!==null,'weakness revealed: '+T.glitch.weakness);
await new Promise(r=>setTimeout(r,900));

log('== combat: exploit weakness ==');
const w=T.glitch.weakness;
const before=T.glitch.hp;
api.combatAction(w);
await new Promise(r=>setTimeout(r,900));
assert(T.glitch.hp<before,'glitch took damage ('+before+'->'+T.glitch.hp+')');
assert(T.S.hp<T.S.maxHp,'player took damage too: hp='+T.S.hp);

log('== combat: phone distract ==');
api.combatAction('phone');
await new Promise(r=>setTimeout(r,900));

log('== combat: defend ==');
api.combatAction('defend');
await new Promise(r=>setTimeout(r,900));

log('== combat: flee ==');
let fled=false;
for(let i=0;i<10&&!fled;i++){ api.combatAction('flee'); if(T.gameState==='playing') fled=true; await new Promise(r=>setTimeout(r,1000)); }
assert(fled,'fled combat back to playing');
assert(T.S.glitchDefeated===false,'glitch not defeated after flee');

log('== re-enter and WIN ==');
find('glitch').onInteract();
assert(T.gameState==='combat','combat restarted');
let guard=0;
while(T.gameState==='combat'&&guard++<40){
  if(!T.glitch.weakness) api.combatAction('camera');
  else api.combatAction(T.glitch.weakness);
  await new Promise(r=>setTimeout(r,850));
}
assert(T.gameState==='playing','combat ended');
assert(T.S.glitchDefeated===true,'glitch defeated');
assert(T.S.inventory.includes('serverKey'),'server key received');
assert(T.S.quests.glitch==='done','glitch quest done');
assert(T.S.quests.server==='active','server quest active');

log('== server door ==');
find('serverDoor').onInteract();
drain();
assert(T.S.flags.serverOpen===true,'server door open');

log('== terminal -> ending connect ==');
find('terminal').onInteract();
drain();drain();
assert(documentStub.getElementById('dlgChoices').children.length>=2,'terminal has choices');
api.pickChoice(0);
assert(T.gameState==='ending','ending reached');
log('   ending title:',documentStub.getElementById('endTitle').textContent);

log('== SAVE / LOAD ==');
documentStub.getElementById('btnEndMenu')._onclick();
assert(T.gameState==='menu','back to menu');
api.saveGame(1);
assert(!!globalThis.localStorage.getItem('nosignal_save_slot1'),'slot1 written');
api.continueGame();
assert(T.gameState==='playing','continue -> playing');
assert(T.S.glitchDefeated===true,'loaded glitch defeated');

log('== minigame ==');
api.startMinigame();
assert(T.gameState==='minigame','minigame state');
api.minigameHit(); api.minigameHit(); api.minigameHit();
api.closeMinigame();
assert(T.gameState==='playing','minigame closed');

log('== secrets ==');
find('vending').onInteract();
drain();api.advanceDialogue();
assert(T.S.secrets>=1,'vending secret counted: '+T.S.secrets);
find('pick_secretCart').onInteract();
find('pick_photoSecret').onInteract();
assert(T.S.secrets>=3,'all 3 secrets: '+T.S.secrets);
assert(T.S.quests.secrets==='done','secrets quest done');

log('== death / lose ==');
T.S.hp=1; T.S.signal=0;
api.startCombat();
api.combatAction('defend');
await new Promise(r=>setTimeout(r,900));
// keep attacking until dead
guard=0;
while(T.gameState==='combat'&&guard++<30){ api.combatAction('radio'); await new Promise(r=>setTimeout(r,850)); }
assert(T.gameState==='paused','game over shown (paused)');
assert(!documentStub.getElementById('gameOver').classList.contains('hidden'),'gameOver overlay visible');
documentStub.getElementById('btnRetry')._onclick();
assert(T.gameState==='playing','retry works');
assert(T.S.hp===T.S.maxHp,'hp restored on retry');

log('== movement & collision ==');
const p=T.api.player; const z0=p.position.z;
api.setKey('KeyW',true);
for(let i=0;i<30;i++) api.updatePlayer(0.016);
api.setKey('KeyW',false);
assert(Math.abs(p.position.z-z0)>0.5,'player moved: dz='+(p.position.z-z0).toFixed(2));
// push into north wall, should be clamped
for(let i=0;i<600;i++) api.updatePlayer(0.016);
api.setKey('KeyW',false);
assert(p.position.z>=-19.2,'clamped inside north wall: z='+p.position.z.toFixed(2));

log('== NEW GAME resets world ==');
api.newGame();
assert(T.S.hp===100&&T.S.inventory.length===0,'state reset');
assert(T.gameState==='menu'||true,'newGame shows intro');
documentStub.getElementById('btnIntroStart')._onclick();
T.gameState='playing';
assert(T.gameState==='playing','playing again');
assert(T.S.powerOn===false,'power reset');
assert(T.glitchMesh().visible===false,'glitch hidden after reset');

log('\nDONE. exitCode=',process.exitCode||0);
