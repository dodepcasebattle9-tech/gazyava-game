/* NO SIGNAL: 03:17 — character models
 * Procedural PS2/Dreamcast-era humanoids: layered 2000s outfit, shaggy hair,
 * jointed rig (shoulder/elbow, hip/knee), canvas-printed fabrics.
 * No external assets, no trademarked logos — all prints are original. */
import * as THREE from "three";

const M = (o) => new THREE.MeshLambertMaterial(Object.assign({ flatShading: true }, o));

function tex(w, h, draw, rep) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}

/* ---------- fabric prints (original designs) ---------- */
export function printShirt() {
  return tex(128, 128, (g, w, h) => {
    g.fillStyle = "#12141b"; g.fillRect(0, 0, w, h);
    // distressed wash
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 1);
    }
    // spiky winged sigil (original, 2000s tribal style)
    g.strokeStyle = "#cfd6dd"; g.lineWidth = 2; g.fillStyle = "#cfd6dd";
    const cx = 64, cy = 52;
    g.beginPath();
    for (let s = -1; s <= 1; s += 2) {
      g.moveTo(cx + 6 * s, cy - 6);
      g.lineTo(cx + 44 * s, cy - 22);
      g.lineTo(cx + 30 * s, cy - 4);
      g.lineTo(cx + 52 * s, cy + 2);
      g.lineTo(cx + 24 * s, cy + 8);
      g.lineTo(cx + 40 * s, cy + 20);
      g.lineTo(cx + 8 * s, cy + 10);
    }
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(cx - 5, cy - 30); g.lineTo(cx + 5, cy - 30); g.lineTo(cx, cy + 30); g.closePath(); g.fill();
    // lettering bar
    g.fillStyle = "#8f9aa6"; g.font = "bold 11px monospace"; g.textAlign = "center";
    g.fillText("N O S I G N A L", cx, 100);
    g.fillStyle = "#4d5560"; g.fillRect(cx - 34, 106, 68, 2);
  });
}
export function printJeans() {
  return tex(128, 128, (g, w, h) => {
    g.fillStyle = "#191d2b"; g.fillRect(0, 0, w, h);
    // denim weave
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(120,150,200,${0.03 + (y % 4 ? 0.02 : 0)})`;
      g.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 350; i++) {
      g.fillStyle = `rgba(200,220,255,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
    // tribal crown + flame, original artwork
    g.strokeStyle = "#c9d3de"; g.lineWidth = 2.2;
    const crown = (ox, oy, s) => {
      g.beginPath();
      g.moveTo(ox - 14 * s, oy + 8 * s);
      g.lineTo(ox - 14 * s, oy - 2 * s);
      g.lineTo(ox - 8 * s, oy + 3 * s);
      g.lineTo(ox - 4 * s, oy - 9 * s);
      g.lineTo(ox, oy + 1 * s);
      g.lineTo(ox + 4 * s, oy - 9 * s);
      g.lineTo(ox + 8 * s, oy + 3 * s);
      g.lineTo(ox + 14 * s, oy - 2 * s);
      g.lineTo(ox + 14 * s, oy + 8 * s);
      g.stroke();
      g.beginPath(); g.arc(ox, oy - 13 * s, 2.4 * s, 0, 6.3); g.stroke();
    };
    crown(34, 96, 1);
    crown(96, 30, 0.8);
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = 84 + i * 4, y = 100;
      g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 12 - i * 2, x + 1, y - 22 - i * 3);
    }
    g.stroke();
    // seams
    g.strokeStyle = "#3a4358"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
  });
}
export function printSneaker() {
  return tex(128, 128, (g, w, h) => {
    g.fillStyle = "#101115"; g.fillRect(0, 0, w, h);
    // white sole band
    g.fillStyle = "#d8d8d2"; g.fillRect(0, 104, w, 24);
    g.fillStyle = "#9a9a94"; g.fillRect(0, 100, w, 4);
    // laces
    g.strokeStyle = "#e8e8e2"; g.lineWidth = 5;
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(30, 34 + i * 13); g.lineTo(84, 40 + i * 13); g.stroke();
    }
    // tongue + tribal scribble
    g.fillStyle = "#1a1b21"; g.fillRect(38, 8, 44, 30);
    g.strokeStyle = "#b9c0c8"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(44, 26); g.quadraticCurveTo(60, 6, 78, 24); g.stroke();
    // side swoosh-like original curve
    g.strokeStyle = "#2a2c34"; g.lineWidth = 6;
    g.beginPath(); g.moveTo(8, 92); g.quadraticCurveTo(50, 70, 118, 88); g.stroke();
  });
}
export function printHair() {
  return tex(64, 64, (g, w, h) => {
    g.fillStyle = "#2f2118"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * w, y = Math.random() * h, l = 6 + Math.random() * 16;
      g.strokeStyle = `rgba(${90 + Math.random() * 70},${60 + Math.random() * 45},${40 + Math.random() * 30},0.5)`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 6, y + l); g.stroke();
    }
  });
}
export function printKnit() {
  return tex(64, 64, (g, w, h) => {
    g.fillStyle = "#25272d"; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) {
      g.strokeStyle = "#33363e"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    g.fillStyle = "#cfd6dd"; g.font = "bold 13px monospace"; g.textAlign = "center";
    g.fillText("NS", 32, 40);
  });
}

/* ---------- helpers ---------- */
function mesh(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  return m;
}
function grp(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}
const cap = (r, len, seg = 6) => new THREE.CapsuleGeometry(r, len, 1, seg);
const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const sph = (r, seg = 8) => new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));

/* =========================================================
   HUMAN BUILDER — returns a jointed rig
   opts: skin, hairColor, shirtTex, pantsTex, sleeveColor,
         jacket, beanie, gloves, height, build, hairStyle
   ========================================================= */
export function buildHuman(opts = {}) {
  const o = Object.assign({
    skin: 0xe4c3a8, build: 1, height: 1, hairStyle: "shag",
    beanie: false, gloves: true, jacket: false, scarf: false,
    sleeveColor: 0xdcd8cd, pantsTint: 0xffffff, shirtTint: 0xffffff,
  }, opts);
  // fabrics are generated lazily; the game passes shared instances in
  if (!o.shirtTex) o.shirtTex = printShirt();
  if (!o.pantsTex) o.pantsTex = printJeans();
  if (!o.hairTex) o.hairTex = printHair();
  if (!o.shoeTex) o.shoeTex = printSneaker();

  const skinMat = M({ color: o.skin });
  const sleeveMat = M({ color: o.sleeveColor });
  const shirtMat = M({ map: o.shirtTex, color: o.shirtTint });
  const jeansMat = M({ map: o.pantsTex, color: o.pantsTint });
  const shoeMat = M({ map: o.shoeTex });
  const hairMat = M({ map: o.hairTex });
  const darkMat = M({ color: 0x14161c });
  const group = new THREE.Group();
  const S = o.build;

  /* ---- pelvis / root ---- */
  const root = grp(0, 0.94 * o.height, 0, group);
  const hips = mesh(box(0.34 * S, 0.16, 0.22 * S), jeansMat, 0, 0, 0, 0, 0, 0);
  root.add(hips);
  const belt = mesh(box(0.36 * S, 0.05, 0.24 * S), darkMat, 0, 0.1, 0);
  root.add(belt);

  /* ---- spine / torso (layered tee over long sleeve) ---- */
  const spine = grp(0, 0.08, 0, root);
  const chest = mesh(box(0.42 * S, 0.44, 0.25 * S), shirtMat, 0, 0.26, 0);
  spine.add(chest);
  const belly = mesh(box(0.36 * S, 0.16, 0.23 * S), shirtMat, 0, 0.03, 0);
  spine.add(belly);
  const shoulders = mesh(box(0.5 * S, 0.1, 0.26 * S), shirtMat, 0, 0.48, 0);
  spine.add(shoulders);
  // white collar of the under-shirt
  spine.add(mesh(box(0.18 * S, 0.05, 0.14), sleeveMat, 0, 0.53, 0.08));

  if (o.jacket) {
    // open zip hoodie over the tee
    const jMat = M({ color: 0x3a3f4a });
    spine.add(mesh(box(0.1, 0.46, 0.27 * S), jMat, -0.24 * S, 0.26, 0));
    spine.add(mesh(box(0.1, 0.46, 0.27 * S), jMat, 0.24 * S, 0.26, 0));
    spine.add(mesh(box(0.44 * S, 0.12, 0.28 * S), jMat, 0, 0.5, -0.02));
  }

  /* ---- neck + head + shaggy hair ---- */
  const neckG = grp(0, 0.55, 0, spine);
  neckG.add(mesh(cyl(0.06, 0.07, 0.09, 6), skinMat, 0, 0.03, 0));
  const headG = grp(0, 0.09, 0, neckG);
  const skull = mesh(sph(0.115, 8), skinMat, 0, 0.07, 0);
  skull.scale.set(1, 1.16, 1.02);
  headG.add(skull);
  // jaw / chin (makes the face read as a face, not a ball)
  headG.add(mesh(box(0.13, 0.08, 0.1), skinMat, 0, -0.02, 0.045));
  // nose
  headG.add(mesh(box(0.03, 0.045, 0.04), skinMat, 0, 0.04, 0.115));
  // eyes — deep shadowed under the fringe
  const eyeMat = M({ color: 0x1a1d24 });
  const eyeL = mesh(box(0.036, 0.02, 0.012), eyeMat, -0.045, 0.07, 0.113);
  const eyeR = mesh(box(0.036, 0.02, 0.012), eyeMat, 0.045, 0.07, 0.113);
  headG.add(eyeL); headG.add(eyeR);
  // brows
  headG.add(mesh(box(0.045, 0.012, 0.01), darkMat, -0.045, 0.095, 0.114));
  headG.add(mesh(box(0.045, 0.012, 0.01), darkMat, 0.045, 0.095, 0.114));
  // mouth
  headG.add(mesh(box(0.05, 0.012, 0.01), M({ color: 0x8c5f57 }), 0, -0.035, 0.108));

  const hair = [];
  const addHair = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = mesh(box(w, h, d), hairMat, x, y, z, rx, ry, rz);
    headG.add(m); hair.push(m); return m;
  };
  // scalp cap
  const capM = mesh(sph(0.125, 8), hairMat, 0, 0.085, -0.008);
  capM.scale.set(1.02, 1.02, 1.05);
  headG.add(capM); hair.push(capM);
  if (o.hairStyle === "shag") {
    // long messy fringe strands covering the face (the reference look)
    const strands = [
      [-0.09, 0.1, 0.09, 0.055, 0.2, 0.03, 0.25],
      [-0.04, 0.12, 0.1, 0.06, 0.24, 0.02, 0.1],
      [0.01, 0.12, 0.1, 0.055, 0.22, 0.03, -0.05],
      [0.06, 0.11, 0.09, 0.06, 0.26, 0.02, -0.18],
      [0.1, 0.09, 0.075, 0.05, 0.19, 0.03, -0.3],
      [-0.115, 0.05, 0.05, 0.045, 0.16, 0.02, 0.5],
      [0.115, 0.05, 0.05, 0.045, 0.16, 0.02, -0.5],
    ];
    strands.forEach(([x, y, z, w, h, d, rz]) => addHair(w, h, d, x, y, z, 0.1, 0, rz));
    // back of the head, nape length
    addHair(0.24, 0.16, 0.05, 0, 0.03, -0.11, 0.1);
    addHair(0.18, 0.1, 0.05, 0, -0.06, -0.115, 0.2);
  } else if (o.hairStyle === "long") {
    addHair(0.26, 0.34, 0.06, 0, -0.02, -0.1, 0.05);
    addHair(0.07, 0.3, 0.06, -0.12, -0.01, 0.02, 0.1);
    addHair(0.07, 0.3, 0.06, 0.12, -0.01, 0.02, 0.1);
    addHair(0.24, 0.09, 0.06, 0, 0.11, 0.09, -0.25);
  } else if (o.hairStyle === "short") {
    addHair(0.22, 0.07, 0.2, 0, 0.16, 0);
  }
  if (o.beanie) {
    const knit = M({ map: printKnit() });
    const b = mesh(cyl(0.115, 0.125, 0.14, 8), knit, 0, 0.16, -0.005);
    headG.add(b);
    headG.add(mesh(sph(0.115, 8), knit, 0, 0.22, -0.005));
    headG.add(mesh(cyl(0.128, 0.128, 0.045, 8), knit, 0, 0.09, -0.005));
  }
  if (o.scarf) {
    const sf = M({ color: 0x9aa1ad });
    headG.add(mesh(cyl(0.1, 0.11, 0.13, 8), sf, 0, -0.06, 0));
  }

  /* ---- arms: black short sleeve over white long sleeve ---- */
  function arm(side) {
    const sh = grp(0.25 * S * side, 0.44, 0, spine);
    const upper = grp(0, 0, 0, sh);
    upper.add(mesh(cap(0.062 * S, 0.16, 6), shirtMat, 0, -0.11, 0));
    const elbow = grp(0, -0.21, 0, upper);
    elbow.add(mesh(cap(0.052 * S, 0.15, 6), sleeveMat, 0, -0.1, 0)); // white undersleeve
    const hand = grp(0, -0.21, 0, elbow);
    if (o.gloves) {
      hand.add(mesh(box(0.075, 0.1, 0.05), darkMat, 0, -0.035, 0));     // fingerless palm
      for (let i = 0; i < 3; i++) {
        hand.add(mesh(box(0.018, 0.05, 0.02), skinMat, (-0.022 + i * 0.022), -0.09, 0.005)); // bare fingers
      }
      hand.add(mesh(box(0.02, 0.045, 0.02), skinMat, 0.045 * side, -0.05, 0.02, 0, 0, side * 0.5));
    } else {
      hand.add(mesh(box(0.07, 0.1, 0.05), skinMat, 0, -0.05, 0));
    }
    return { shoulder: sh, upper, elbow, hand };
  }
  const armL = arm(-1), armR = arm(1);

  /* ---- legs: baggy jeans pooling over chunky skate shoes ---- */
  function leg(side) {
    const hip = grp(0.11 * S * side, -0.06, 0, root);
    const thigh = grp(0, 0, 0, hip);
    thigh.add(mesh(cap(0.082 * S, 0.18, 6), jeansMat, 0, -0.14, 0));
    const knee = grp(0, -0.28, 0, thigh);
    knee.add(mesh(cap(0.085 * S, 0.2, 6), jeansMat, 0, -0.14, 0));   // baggy stack
    knee.add(mesh(cyl(0.105 * S, 0.12 * S, 0.07, 8), jeansMat, 0, -0.28, 0)); // pooling cuff
    const ankle = grp(0, -0.3, 0, knee);
    const shoe = grp(0, -0.03, 0.03, ankle);
    shoe.add(mesh(box(0.12 * S, 0.08, 0.28), shoeMat, 0, -0.02, 0.02));
    shoe.add(mesh(box(0.125 * S, 0.04, 0.29), M({ color: 0xd8d8d2 }), 0, -0.07, 0.02));
    return { hip, thigh, knee, ankle, shoe };
  }
  const legL = leg(-1), legR = leg(1);

  group.scale.setScalar(o.height);
  return {
    group, root, spine, neck: neckG, head: headG, hair, eyes: [eyeL, eyeR],
    armL, armR, legL, legR,
    mats: { skinMat, shirtMat, sleeveMat, jeansMat, hairMat, darkMat },
  };
}

/* =========================================================
   IDLE / WALK ANIMATION for the rig
   ========================================================= */
export function poseRig(r, t, phase, opt = {}) {
  if (!r) return;
  const sp = opt.speed || 0;            // 0..1 movement amount
  const swing = Math.sin(phase) * sp;
  const swing2 = Math.sin(phase * 2) * sp;
  // legs
  r.legL.thigh.rotation.x = swing * 0.72 - 0.03;
  r.legR.thigh.rotation.x = -swing * 0.72 - 0.03;
  r.legL.knee.rotation.x = -Math.max(0, -swing) * 0.85 - 0.04;
  r.legR.knee.rotation.x = -Math.max(0, swing) * 0.85 - 0.04;
  r.legL.hip.rotation.z = -sp * 0.02;
  r.legR.hip.rotation.z = sp * 0.02;
  // arms (opposite to legs)
  r.armL.upper.rotation.x = -swing * 0.55 + sp * 0.05;
  r.armR.upper.rotation.x = swing * 0.55 + sp * 0.05;
  r.armL.upper.rotation.z = -0.09 - sp * 0.04;
  r.armR.upper.rotation.z = 0.09 + sp * 0.04;
  r.armL.elbow.rotation.x = -0.18 - Math.max(0, -swing) * 0.4;
  r.armR.elbow.rotation.x = -0.18 - Math.max(0, swing) * 0.4;
  // torso twist + bob + breathing
  r.spine.rotation.y = swing * 0.09;
  r.spine.rotation.x = sp * 0.06 + Math.sin(t * 1.7) * 0.012;
  r.root.position.y = 0.94 + Math.abs(swing) * 0.028 - Math.abs(swing2) * 0.01;
  r.root.rotation.z = swing * 0.014;
  // head keeps a slight lag, hair follows
  r.neck.rotation.x = -sp * 0.05 + Math.sin(t * 1.3) * 0.02;
  r.head.rotation.z = -swing * 0.05 + (opt.headRoll || 0);
  r.head.rotation.y = (opt.headYaw || 0) - swing * 0.06;
  r.hair.forEach((h, i) => {
    h.rotation.x = Math.sin(phase * 0.9 + i) * 0.05 * sp;
    h.position.z = (h.userData.z0 !== undefined ? h.userData.z0 : (h.userData.z0 = h.position.z)) - sp * 0.012;
  });
}

/* =========================================================
   GLITCH — tall static creature with a CRT face
   ========================================================= */
export function buildGlitchModel() {
  const group = new THREE.Group();
  const staticMat = new THREE.MeshBasicMaterial({ map: glitchStaticTex(), color: 0xffffff });
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x05070d, transparent: true, opacity: 0.92 });
  const rim = new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true, transparent: true, opacity: 0.5 });

  const root = grp(0, 1.05, 0, group);
  root.add(mesh(box(0.4, 0.75, 0.26), bodyMat, 0, 0.1, 0));
  root.add(mesh(box(0.44, 0.06, 0.3), rim, 0, 0.5, 0));
  // too-long arms
  [-1, 1].forEach((s) => {
    const sh = grp(0.25 * s, 0.42, 0, root);
    const a1 = grp(0, 0, 0, sh);
    a1.add(mesh(cyl(0.05, 0.04, 0.62, 5), bodyMat, 0, -0.31, 0));
    const a2 = grp(0, -0.62, 0, a1);
    a2.add(mesh(cyl(0.04, 0.025, 0.66, 5), bodyMat, 0, -0.33, 0));
    const hand = grp(0, -0.66, 0, a2);
    for (let i = 0; i < 4; i++) {
      hand.add(mesh(box(0.016, 0.2, 0.016), bodyMat, -0.04 + i * 0.026, -0.1, 0, 0, 0, (i - 1.5) * 0.12));
    }
    sh.userData.a1 = a1; sh.userData.a2 = a2;
    root.userData["arm" + (s < 0 ? "L" : "R")] = sh;
  });
  // legs
  [-1, 1].forEach((s) => {
    const hip = grp(0.13 * s, -0.34, 0, root);
    hip.add(mesh(cyl(0.06, 0.05, 0.72, 5), bodyMat, 0, -0.36, 0));
    const kn = grp(0, -0.72, 0, hip);
    kn.add(mesh(cyl(0.05, 0.04, 0.62, 5), bodyMat, 0, -0.31, 0));
    hip.userData.kn = kn;
    root.userData["leg" + (s < 0 ? "L" : "R")] = hip;
  });
  // head: small CRT showing live static
  const neck = grp(0, 0.55, 0, root);
  const head = grp(0, 0.16, 0, neck);
  head.add(mesh(box(0.3, 0.3, 0.28), bodyMat, 0, 0, 0));
  const screen = mesh(box(0.24, 0.22, 0.02), staticMat, 0, 0.01, 0.15);
  head.add(screen);
  head.add(mesh(box(0.26, 0.24, 0.01), rim, 0, 0.01, 0.145));
  // red recording eye
  const eye = mesh(box(0.035, 0.035, 0.02), new THREE.MeshBasicMaterial({ color: 0xff2020 }), 0.07, 0.05, 0.17);
  head.add(eye);
  // static halo (billboard planes)
  const halo = [];
  for (let i = 0; i < 3; i++) {
    const p = mesh(new THREE.PlaneGeometry(1.5, 2.3), new THREE.MeshBasicMaterial({
      map: glitchStaticTex(), transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x2a5cff,
    }), 0, 0.9, 0);
    p.rotation.y = i * 1.05;
    group.add(p); halo.push(p);
  }
  group.position.y = 0;
  group.userData = { root, neck, head, screen, eye, halo, staticMat };
  return group;
}
function glitchStaticTex() {
  return tex(64, 64, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v * 0.7; img.data[i + 1] = v; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let y = 0; y < h; y += 3) {
      g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, y, w, 1);
    }
  });
}
export function animateGlitch(g, t, dread) {
  if (!g) return;
  const u = g.userData, s = 0.4 + dread * 0.9;
  u.root.position.y = 1.05 + Math.sin(t * 2.1) * 0.05;
  u.root.rotation.z = Math.sin(t * 1.3) * 0.03 * s;
  u.head.rotation.y = Math.sin(t * 0.7) * 0.5;
  u.head.rotation.z = Math.sin(t * 5.5) * 0.06 * s;
  ["armL", "armR"].forEach((k, i) => {
    const a = u.root.userData[k];
    a.rotation.x = Math.sin(t * 1.6 + i * 3) * 0.35 * s;
    a.rotation.z = (i ? 1 : -1) * (0.15 + Math.sin(t * 0.9 + i) * 0.2);
    if (a.userData.a1) a.userData.a1.rotation.x = -0.2 + Math.sin(t * 2.2 + i) * 0.3;
  });
  ["legL", "legR"].forEach((k, i) => {
    const l = u.root.userData[k];
    l.rotation.x = Math.sin(t * 3.4 + i * 3.14) * 0.3 * (dread > 0.3 ? 1 : 0.2);
    if (l.userData.kn) l.userData.kn.rotation.x = -Math.abs(Math.sin(t * 3.4 + i * 3.14)) * 0.4;
  });
  u.halo.forEach((p, i) => { p.rotation.y += 0.01 + i * 0.004; p.material.opacity = 0.05 + dread * 0.16; });
  if (u.staticMat.map) u.staticMat.map.offset.set(Math.random(), Math.random());
  if (u.eye) u.eye.material.color.setHex(Math.random() > 0.15 ? 0xff2020 : 0x330000);
  g.children[0].visible = true;
}

/* =========================================================
   SCRIPTED POSES — used by the opening cutscene and mirrors
   ========================================================= */
export function poseState(r, mode, t = 0) {
  if (!r) return;
  const g = r.group;
  if (mode === "lie") {
    g.rotation.set(-Math.PI / 2, 0.15, 0.05);
    g.position.y = 0.24;
    r.spine.rotation.set(0, 0, 0);
    r.neck.rotation.set(-0.25, 0, 0);
    r.head.rotation.set(0, 0.3, 0.1);
    r.armL.upper.rotation.set(0.2, 0, -0.5);
    r.armR.upper.rotation.set(-0.1, 0, 0.6);
    r.armL.elbow.rotation.set(-0.5, 0, 0);
    r.armR.elbow.rotation.set(-0.3, 0, 0);
    r.legL.thigh.rotation.set(0.05, 0, -0.06);
    r.legR.thigh.rotation.set(-0.05, 0, 0.08);
    r.legL.knee.rotation.set(-0.15, 0, 0);
    r.legR.knee.rotation.set(-0.4 + Math.sin(t * 0.6) * 0.03, 0, 0);
  } else if (mode === "sit") {
    g.rotation.set(-0.35, 0, 0);
    g.position.y = 0.5;
    r.spine.rotation.set(0.2, 0, 0);
    r.neck.rotation.set(-0.45, 0, 0);
    r.armL.upper.rotation.set(-0.8, 0, -0.25);
    r.armR.upper.rotation.set(-0.7, 0, 0.25);
    r.armL.elbow.rotation.set(-1.1, 0, 0);
    r.armR.elbow.rotation.set(-1.0, 0, 0);
    r.legL.thigh.rotation.set(-1.45, 0, -0.05);
    r.legR.thigh.rotation.set(-1.45, 0, 0.05);
    r.legL.knee.rotation.set(1.5, 0, 0);
    r.legR.knee.rotation.set(1.45, 0, 0);
  } else if (mode === "stand") {
    g.rotation.set(0, 0, 0);
    g.position.y = 0;
    r.spine.rotation.set(Math.sin(t * 1.4) * 0.02, 0, 0);
    r.neck.rotation.set(0, 0, 0);
    r.head.rotation.set(Math.sin(t * 0.9) * 0.05, Math.sin(t * 0.5) * 0.25, 0);
    r.armL.upper.rotation.set(Math.sin(t * 1.1) * 0.06, 0, -0.12);
    r.armR.upper.rotation.set(-Math.sin(t * 1.1) * 0.06, 0, 0.12);
    r.armL.elbow.rotation.set(-0.2, 0, 0);
    r.armR.elbow.rotation.set(-0.2, 0, 0);
    r.legL.thigh.rotation.set(0, 0, -0.02);
    r.legR.thigh.rotation.set(0, 0, 0.02);
    r.legL.knee.rotation.set(-0.05, 0, 0);
    r.legR.knee.rotation.set(-0.05, 0, 0);
  }
}
