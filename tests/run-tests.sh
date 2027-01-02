#!/usr/bin/env bash
# Smoke tests: run the real game modules under Node with DOM/Three stubs and
# play through the whole campaign (quests, combat, saves, secrets, horror layer).
set -e
cd "$(dirname "$0")"
ROOT=".."
rm -rf .work && mkdir -p .work
python3 - << 'PY'
import re, pathlib
root = pathlib.Path("..")
out  = pathlib.Path(".work")
def rewrite(t):
    t = t.replace('from "three"', 'from "./three.stub.mjs"').replace("from 'three'", "from './three.stub.mjs'")
    t = t.replace('import * as THREE from "./three.stub.mjs";', 'import THREE from "./three.stub.mjs";')
    t = t.replace("import * as THREE from './three.stub.mjs';", "import THREE from './three.stub.mjs';")
    return t
for name in ("data.js", "audio.js"):
    (out / name).write_text((root / "js" / name).read_text())
(out / "psx.mjs").write_text(rewrite((root / "js" / "psx.js").read_text()))
(out / "models.mjs").write_text(rewrite((root / "js" / "models.js").read_text()))
g = rewrite((root / "js" / "game.js").read_text())
g = g.replace('"./psx.js"', '"./psx.mjs"').replace("'./psx.js'", "'./psx.mjs'")
g = g.replace('"./models.js"', '"./models.mjs"').replace("'./models.js'", "'./models.mjs'")
g = g.replace("from './data.js'", "from './data.js'").replace('from "./data.js"', 'from "./data.js"')
g = g.replace("from './audio.js'", "from './audio.js'").replace('from "./audio.js"', 'from "./audio.js"')
g += '''

export const __t = {
  get S(){return S}, set S(v){S=v},
  get gameState(){return gameState}, set gameState(v){gameState=v},
  get battery(){return battery}, set battery(v){battery=v},
  get firstPerson(){return firstPerson},
  get entity(){return entity}, get dread(){return dread}, get Analog(){return Analog},
  interactables:()=>interactables, npcs:()=>npcs, colliders:()=>colliders,
  get glitch(){return glitchState}, glitchMesh:()=>glitchMesh,
  api:{ addItem, removeItem, addCatalog, startQuest, completeQuest, showDialogue, advanceDialogue,
        pickChoice, startCombat, combatAction, updateCombatUI, winCombat, loseCombat, endCombat,
        startMinigame, minigameHit, closeMinigame, triggerEnding, openCatalog, closeCatalog,
        openInventory, closeInventory, useItem, saveGame, loadGame, resetWorld, newGame, continueGame,
        updatePlayer, updateNPCs, updateEntity, updateAnalog, toggleFlashlight, toggleView, playEas,
        renderCatalog, renderInventory, applyLoadedState, toast, updateObjective, updateHudBars,
        tryMove, onInteractKey, vhsTimecode, openingBroadcast, startPlayingUI,
        startCutscene, updateCutscene, loop,
        get currentInteract(){return currentInteract}, get player(){return player},
        keys:()=>keys, setKey:(k,v)=>{keys[k]=v},
        get camYaw(){return camYaw}, set camYaw(v){camYaw=v},
        get zoneId(){return zoneId}, get flashOn(){return flashOn} },
  ITEMS, CATALOG, QUESTS, DIALOGUES
};
'''
(out / "game.mjs").write_text(g)
for f in ("dom.stub.mjs", "three.stub.mjs"):
    shutil = pathlib.Path(f).read_text()
    (out / f).write_text(shutil)
PY
for t in play horror; do
  cp $t.mjs .work/$t.mjs
done
echo "──── campaign flow ────"
node .work/play.mjs
echo "──── analog horror layer ────"
node .work/horror.mjs

# Optional third stage: the standalone .exe launcher. Needs a zig build
# (python3 exe/build-exe.sh), so it is skipped rather than failed when absent.
LINUX_BIN="$ROOT/exe/dist/NO-SIGNAL-03.17-linux"
if [ -x "$LINUX_BIN" ]; then
  echo "──── standalone launcher (linux build of the .exe) ────"
  NS_BIN="$LINUX_BIN" python3 "$ROOT/exe/test-exe.py" || exit 1
  python3 "$ROOT/exe/verify-bundle.py" "$ROOT/exe/dist/NO-SIGNAL-03.17.exe" || exit 1
else
  echo "(skip: exe/dist/NO-SIGNAL-03.17-linux not built — run bash exe/build-exe.sh)"
fi
