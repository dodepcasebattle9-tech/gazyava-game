// Minimal DOM/window stub for Node smoke tests of the game module.
function ctx2d(){
  const base={
    createLinearGradient(){return {addColorStop(){}}},
    createRadialGradient(){return {addColorStop(){}}},
    createImageData(w,h){return {data:new Uint8ClampedArray(Math.max(1,w|0)*Math.max(1,h|0)*4), width:w, height:h}},
    getImageData(x,y,w,h){return {data:new Uint8ClampedArray(Math.max(1,w|0)*Math.max(1,h|0)*4), width:w, height:h}},
    measureText(t){return {width:String(t||"").length*6}},
  };
  return new Proxy(base,{ get(t,k){ return (k in t)?t[k]:(()=>{}); }, set(t,k,v){ t[k]=v; return true; } });
}
const registry=new Map();
export function makeEl(id){
  const el={
    id, children:[], style:{}, dataset:{}, value:"", checked:false, textContent:"", innerHTML:"",
    clientWidth:400, clientHeight:200, scrollTop:0, scrollHeight:0, disabled:false, opacity:"1", width:32, height:32,
    classList:{ _s:new Set(),
      add(...c){c.forEach(x=>this._s.add(x))}, remove(...c){c.forEach(x=>this._s.delete(x))},
      toggle(c){this._s.has(c)?this._s.delete(c):this._s.add(c)}, contains(c){return this._s.has(c)} },
    appendChild(c){this.children.push(c); return c},
    addEventListener(){}, removeEventListener(){},
    requestPointerLock(){},
    getContext(){ return ctx2d(); },
    getBoundingClientRect(){return {left:0,top:0,width:400,height:200}},
    querySelectorAll(){return []}, querySelector(){return null}, focus(){}, click(){},
    toDataURL(){return "data:,"}
  };
  Object.defineProperty(el,'onclick',{set(fn){this._onclick=fn},get(){return this._onclick}});
  Object.defineProperty(el,'oninput',{set(fn){this._oninput=fn},get(){return this._oninput}});
  Object.defineProperty(el,'onchange',{set(fn){this._onchange=fn},get(){return this._onchange}});
  return el;
}
export function getEl(id){
  if(!registry.has(id)) registry.set(id,makeEl(id));
  return registry.get(id);
}
export const documentStub={
  getElementById:getEl,
  createElement:(t)=>makeEl("dynamic_"+t),
  querySelectorAll:(sel)=>{
    if(sel===".combatBtn") return ["phone","radio","console","camera","defend","flee"].map(a=>{const e=makeEl("cb_"+a);e.dataset.act=a;return e});
    return [];
  },
  addEventListener(){}, exitPointerLock(){}, body:makeEl("body"), pointerLockElement:null
};
export const windowStub={
  addEventListener(){}, innerWidth:1280, innerHeight:720, devicePixelRatio:1,
  AudioContext:undefined, webkitAudioContext:undefined
};
export const localStorageStub={
  _d:new Map(),
  getItem(k){return this._d.has(k)?this._d.get(k):null},
  setItem(k,v){this._d.set(k,String(v))},
  removeItem(k){this._d.delete(k)}
};
