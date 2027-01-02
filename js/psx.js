/* NO SIGNAL: 03:17 — PS1/PS2/Dreamcast renderer core
 * - low internal resolution render target, nearest upscale
 * - vertex snapping (the authentic PS1 jitter + texture warp side-effect)
 * - flat/Gouraud shading, no filtering, ordered Bayer dither, 15-bit colour banding
 * Original code. No external shaders. */
import * as THREE from "three";

export const PSX = {
  internalWidth: 480,
  internalHeight: 270,
  jitter: 1,
  dither: 1,
  colorDepth: 5,
  enabled: true,
};

/* Live analog state driven by the game every frame. */
export const Analog = {
  grain: 0.06, static: 0, band: 1.2, bandAmp: 0.02,
  dark: 1, bleed: 1, warp: 0.035,
};

/* ---------- vertex jitter injection ----------
   Snapping clip-space XY to the internal pixel grid produces the PS1 vertex
   jitter AND, as a side effect of the rasterizer, the classic texture warp. */
const JITTER_DECL = `
uniform vec2 uPsxRes;
uniform float uPsxJitter;
`;
const JITTER_BODY = `
  vec4 mvPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  vec4 psxClip = projectionMatrix * mvPosition;
  if( uPsxJitter > 0.5 ){
    float psxW = max( abs( psxClip.w ), 0.0001 );
    vec3 psxNdc = psxClip.xyz / psxW;
    psxNdc.x = floor( psxNdc.x * uPsxRes.x * 0.5 + 0.5 ) / ( uPsxRes.x * 0.5 );
    psxNdc.y = floor( psxNdc.y * uPsxRes.y * 0.5 + 0.5 ) / ( uPsxRes.y * 0.5 );
    psxClip = vec4( psxNdc * psxW, psxW );
  }
  gl_Position = psxClip;
`;

export function makePSXMaterial(opts = {}) {
  const kind = (opts.shading || "lambert").toLowerCase();
  let mat;
  if (kind === "basic" || opts.unlit) {
    mat = new THREE.MeshBasicMaterial(opts);
  } else if (kind === "flat") {
    mat = new THREE.MeshLambertMaterial(Object.assign({ flatShading: true }, opts));
  } else {
    // PS2/Dreamcast look: Gouraud-ish lambert, cheap and period-correct
    mat = new THREE.MeshLambertMaterial(Object.assign({ flatShading: opts.flat !== false }, opts));
  }
  mat.userData.psx = true;
  return mat;
}

/* Patch a material so its vertices snap to the internal pixel grid. */
export function patchMaterial(mat) {
  if (!mat || !mat.userData || mat.userData.psxDone) return mat;
  mat.userData.psxDone = true;
  mat.flatShading = mat.flatShading !== false;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) { try { prev(shader, renderer); } catch (e) {} }
    if (!shader || !shader.vertexShader || shader.vertexShader.indexOf("#include <project_vertex>") < 0) return;
    shader.uniforms.uPsxRes = PSX_RES_UNIFORM;
    shader.uniforms.uPsxJitter = PSX_JITTER_UNIFORM;
    shader.vertexShader = JITTER_DECL + shader.vertexShader.replace("#include <project_vertex>", JITTER_BODY);
  };
  mat.needsUpdate = true;
  return mat;
}

export const PSX_RES_UNIFORM = { value: new THREE.Vector2(PSX.internalWidth, PSX.internalHeight) };
export const PSX_JITTER_UNIFORM = { value: 1 };

/* Walk a scene once and patch every material found. */
export function patchScene(scene) {
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    list.forEach((m) => m && patchMaterial(m));
  });
}

/* ---------- post chain: low-res target + Bayer dither + banding ---------- */
const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime;
uniform float uGrain;    // tape grain
uniform float uStatic;   // TV snow replacing picture
uniform float uDither;
uniform float uDepth;    // colour bits
uniform float uBleed;    // chroma shift
uniform float uBand;     // head-switching noise band (0..1)
uniform float uBandAmp;
uniform float uDark;
uniform float uWarp;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float bayer4(vec2 p){
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int idx = y * 4 + x;
  int m[16];
  m[0]=0; m[1]=8; m[2]=2;  m[3]=10; m[4]=12; m[5]=4;  m[6]=14; m[7]=6;
  m[8]=3; m[9]=11; m[10]=1; m[11]=9; m[12]=15; m[13]=7; m[14]=13; m[15]=5;
  float v = 0.0;
  for(int i=0;i<16;i++){ if(i==idx) v = float(m[i]); }
  return v / 16.0;
}

void main(){
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  uv = 0.5 + cc * (1.0 + uWarp * dot(cc, cc));   // CRT barrel

  // horizontal tear rows
  float row = floor(uv.y * uRes.y);
  float tear = (hash(vec2(row, floor(uTime * 12.0))) > 0.985) ? (hash(vec2(row * 3.1, uTime)) - 0.5) * 0.06 : 0.0;
  uv.x += tear;

  // head-switching noise band near the bottom of the tape
  float bd = abs(uv.y - uBand);
  float band = smoothstep(0.018, 0.0, bd);
  uv.x += band * uBandAmp * (noise(vec2(uv.y * 320.0, uTime * 24.0)) - 0.5);
  uv.x = clamp(uv.x, 0.0, 1.0);
  uv.y = clamp(uv.y, 0.0, 1.0);

  float px = 1.0 / uRes.x;
  vec3 col;
  col.r = texture2D(tScene, uv + vec2(px * uBleed, 0.0)).r;
  col.g = texture2D(tScene, uv).g;
  col.b = texture2D(tScene, uv - vec2(px * uBleed, 0.0)).b;

  // tape grain
  float g = hash(gl_FragCoord.xy + vec2(uTime * 60.0, -uTime * 41.0));
  col += (g - 0.5) * uGrain;

  // VHS snow taking over the picture
  float snow = noise(vec2(gl_FragCoord.xy * 0.9 + uTime * 300.0, uTime * 90.0));
  snow = smoothstep(0.35, 0.75, snow) * uStatic;
  col = mix(col, vec3(snow * 1.1), uStatic > 0.001 ? clamp(snow + uStatic * 0.5, 0.0, 1.0) : 0.0);
  float bandSnow = band * 0.9;
  col = mix(col, vec3(0.75 + 0.25 * g), bandSnow);

  // palette quantisation with ordered dither
  float levels = pow(2.0, uDepth);
  float d = bayer4(floor(gl_FragCoord.xy)) - 0.5;
  col = (floor(col * levels + d * uDither) + 0.5) / levels;

  // scanlines inside the pixel grid
  col *= 1.0 - 0.10 * step(0.5, fract(gl_FragCoord.y * 0.5));
  // vignette
  col *= 1.0 - 0.62 * dot(cc, cc);
  col *= uDark;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;
const VERT = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export class PostFX {
  constructor(renderer, width, height) {
    this.renderer = renderer;
    this.setSize(width, height);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        uRes: { value: new THREE.Vector2(this.iw, this.ih) },
        uTime: { value: 0 },
        uGrain: { value: 0.06 },
        uStatic: { value: 0 },
        uDither: { value: 1 },
        uDepth: { value: 5 },
        uBleed: { value: 1 },
        uBand: { value: 1.2 },
        uBandAmp: { value: 0.02 },
        uDark: { value: 1 },
        uWarp: { value: 0.035 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.enabled = true;
  }
  setSize(w, h) {
    const scale = PSX.internalWidth / Math.max(1, w);
    this.iw = PSX.internalWidth;
    this.ih = Math.max(120, Math.round(PSX.internalWidth * (h / Math.max(1, w))));
    PSX.internalHeight = this.ih;
    PSX_RES_UNIFORM.value.set(this.iw, this.ih);
    if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(this.iw, this.ih, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
    });
    void scale;
  }
  render(scene, camera, time) {
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(prevTarget || null);
    const u = this.mat.uniforms;
    u.tScene.value = this.rt.texture;
    u.uTime.value = time || 0;
    u.uDither.value = PSX.dither;
    u.uDepth.value = PSX.colorDepth;
    u.uGrain.value = Analog.grain;
    u.uStatic.value = Analog.static;
    u.uBand.value = Analog.band;
    u.uBandAmp.value = Analog.bandAmp;
    u.uDark.value = Analog.dark;
    u.uBleed.value = Analog.bleed;
    u.uWarp.value = Analog.warp;
    u.uRes.value.set(this.iw, this.ih);
    r.render(this.scene, this.camera);
  }
}
