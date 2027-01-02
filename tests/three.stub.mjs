// Faithful-enough mini-Three for Node smoke tests (harness only, never shipped).
export class Vector2 {
  constructor(x=0,y=0){this.x=x;this.y=y;}
  set(x,y){this.x=x;this.y=y;return this;}
  copy(v){this.x=v.x;this.y=v.y;return this;}
}
export class Vector3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;}
  clone(){return new Vector3(this.x,this.y,this.z);}
  setScalar(v){this.x=v;this.y=v;this.z=v;return this;}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  normalize(){const l=this.length()||1;this.x/=l;this.y/=l;this.z/=l;return this;}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;}
  multiplyScalar(v){this.x*=v;this.y*=v;this.z*=v;return this;}
  length(){return Math.hypot(this.x,this.y,this.z);}
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}
}
export class Euler { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }
export class Color {
  constructor(hex=0xffffff){ this.hex=hex; this.r=0;this.g=0;this.b=0; }
  setHex(h){ this.hex=h; return this; }
  set(h){ this.hex=h; return this; }
  setRGB(r,g,b){ this.r=r;this.g=g;this.b=b; return this; }
}
export class Object3D {
  constructor(){
    this.position=new Vector3(); this.rotation=new Euler(); this.scale=new Vector3(1,1,1);
    this.children=[]; this.parent=null; this.visible=true; this.userData={}; this.name="";
    this.castShadow=false; this.receiveShadow=false;
  }
  add(...o){ o.forEach(c=>{ if(c){ c.parent=this; this.children.push(c);} }); return this; }
  remove(...o){ o.forEach(c=>{ const i=this.children.indexOf(c); if(i>=0){ this.children.splice(i,1); c.parent=null; } }); return this; }
  traverse(cb){ cb(this); this.children.forEach(c=>c.traverse&&c.traverse(cb)); }
  clone(){ const n=new Object3D(); n.position.copy(this.position); return n; }
  lookAt(x,y,z){ if(typeof x==="object"){ this.rotation.y=Math.atan2(x.x-this.position.x, x.z-this.position.z); } else { this.rotation.y=Math.atan2(x-this.position.x, z-this.position.z); } }
}
export class Group extends Object3D { constructor(){super();this.isGroup=true;} }
class Geometry { constructor(kind,a,b,c){ this.type=kind; this.parameters={width:a,height:b,depth:c}; } }
export class BoxGeometry extends Geometry { constructor(w=1,h=1,d=1){super("BoxGeometry",w,h,d);} }
export class PlaneGeometry extends Geometry { constructor(w=1,h=1){super("PlaneGeometry",w,h);} }
export class CircleGeometry extends Geometry { constructor(r=1){super("CircleGeometry",r);} }
export class CylinderGeometry extends Geometry { constructor(a,b,h){super("CylinderGeometry",a,b,h);} }
export class SphereGeometry extends Geometry { constructor(r,w,b){super("SphereGeometry",r,w,b);} }
export class CapsuleGeometry extends Geometry { constructor(r,l){super("CapsuleGeometry",r,l);} }
export class IcosahedronGeometry extends Geometry { constructor(r){super("IcosahedronGeometry",r);} }
export class MeshBasicMaterial {
  constructor(p={}){ this.userData={}; Object.assign(this,p); this.color=new Color(p.color!==undefined?p.color:0xffffff); this.transparent=!!p.transparent; this.opacity=p.opacity!==undefined?p.opacity:1; this.map=p.map||null; this.side=p.side; }
}
export class MeshStandardMaterial extends MeshBasicMaterial {
  constructor(p={}){ super(p); this.roughness=p.roughness; this.metalness=p.metalness;
    this.emissive=new Color(p.emissive!==undefined?p.emissive:0x000000); this.emissiveIntensity=p.emissiveIntensity!==undefined?p.emissiveIntensity:1; }
}
export class MeshLambertMaterial extends MeshBasicMaterial {}
export class Mesh extends Object3D {
  constructor(geometry,newMaterial){ super(); this.isMesh=true; this.geometry=geometry; this.material=newMaterial; }
}
class Light extends Object3D {
  constructor(color,intensity){ super(); this.color=new Color(color); this.intensity=intensity; this.distance=0; this.decay=0; }
}
export class AmbientLight extends Light { constructor(c,i){super(c,i);this.isAmbientLight=true;} }
export class HemisphereLight extends Light { constructor(s,g,i){super(s,i);this.groundColor=new Color(g);this.isHemisphereLight=true;} }
export class DirectionalLight extends Light { constructor(c,i){super(c,i);this.isDirectionalLight=true;this.target=new Object3D();} }
export class PointLight extends Light { constructor(c,i,d,dec){super(c,i);this.isPointLight=true;this.distance=d||0;this.decay=dec||0;} }
export class SpotLight extends Light { constructor(c,i,d,a,pen,dec){super(c,i);this.isSpotLight=true;this.distance=d||0;this.angle=a||0.5;this.penumbra=pen||0;this.decay=dec||0;this.target=new Object3D();} }
export class FogExp2 { constructor(color,density){ this.color=new Color(color); this.density=density; } }
export class Fog { constructor(color,near,far){ this.color=new Color(color); this.near=near; this.far=far; } }
export class Scene extends Object3D { constructor(){ super(); this.isScene=true; this.background=null; this.fog=null; } }
export class PerspectiveCamera extends Object3D {
  constructor(fov=50,aspect=1,near=0.1,far=2000){ super(); this.isCamera=true; this.fov=fov; this.aspect=aspect; this.near=near; this.far=far; }
  updateProjectionMatrix(){ this.updated=(this.updated||0)+1; }
}
export class Clock {
  constructor(){ this.t=Date.now(); }
  getDelta(){ const n=Date.now(); const d=(n-this.t)/1000; this.t=n; return Math.min(d,0.05); }
  getElapsedTime(){ return (Date.now()-this.t)/1000; }
}
export class CanvasTexture {
  constructor(canvas){ this.image=canvas; this.wrapS=null; this.wrapT=null; this.magFilter=null; this.minFilter=null;
    this.repeat=new Vector3(1,1,1); this.offset=new Vector3(0,0,0); this.anisotropy=1; }
  clone(){ return new CanvasTexture(this.image); }
}
export class DataTexture { constructor(data,w,h){ this.image={data,width:w,height:h}; } }
export class WebGLRenderer {
  constructor(params={}){ this.domElement=params.canvas; this.shadowMap={enabled:false}; this.info={render:{}}; this.calls=0; }
  setPixelRatio(){} setSize(w,h){ this.width=w; this.height=h; }
  getRenderTarget(){ return this._rt||null; } setRenderTarget(t){ this._rt=t; } clear(){}
  setClearColor(){} dispose(){}
  render(scene){ this.calls++; if(!scene||!scene.isScene) throw new Error("render(): invalid scene"); }
}
export class WebGLRenderTarget {
  constructor(w,h,opt={}){ this.width=w; this.height=h; this.texture={needsUpdate:true, dispose(){}}; this.dispose=()=>{}; }
}
export class OrthographicCamera extends Object3D { constructor(l,r,t,b,n,f){ super(); this.left=l;this.right=r;this.top=t;this.bottom=b;this.near=n;this.far=f; } }
export class ShaderMaterial extends MeshBasicMaterial { constructor(p={}){ super(p); this.uniforms=p.uniforms||{}; this.vertexShader=p.vertexShader; this.fragmentShader=p.fragmentShader; } }

export const NearestFilter="NearestFilter";
export const LinearFilter="LinearFilter";
export const LinearMipmapLinearFilter="LinearMipmapLinearFilter";
export const RepeatWrapping="RepeatWrapping";
export const ClampToEdgeWrapping="ClampToEdgeWrapping";
export const DoubleSide="DoubleSide";
export const FrontSide="FrontSide";
export const BackSide="BackSide";
export const PCFSoftShadowMap="PCFSoftShadowMap";
export const sRGBEncoding="sRGBEncoding";
export const SRGBColorSpace="srgb";
const NS = {
  Vector2, Vector3, Euler, Color, Object3D, Group, Geometry, BoxGeometry, PlaneGeometry, CircleGeometry,
  CylinderGeometry, SphereGeometry, CapsuleGeometry, IcosahedronGeometry, MeshBasicMaterial, MeshStandardMaterial, MeshLambertMaterial, Mesh,
  AmbientLight, HemisphereLight, DirectionalLight, PointLight, SpotLight, FogExp2, Fog, Scene,
  PerspectiveCamera, Clock, CanvasTexture, DataTexture, WebGLRenderer, WebGLRenderTarget,
  OrthographicCamera, ShaderMaterial,
  NearestFilter, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping,
  DoubleSide, FrontSide, BackSide, PCFSoftShadowMap, sRGBEncoding, SRGBColorSpace,
  NoToneMapping:"NoToneMapping", RGBAFormat:"RGBAFormat",
};
export default NS;

