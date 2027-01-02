// NO SIGNAL: 03:17 — WebAudio synth engine: ambient, synthwave, SFX
export class AudioEngine {
  constructor() {
    this.ctx = null; this.master = null; this.musicGain = null; this.sfxGain = null;
    this.musicVol = 0.6; this.sfxVol = 0.8;
    this.currentZone = "mall"; this.musicTimer = null; this.step = 0;
    this.ambientNodes = [];
  }
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 1; this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = this.musicVol * 0.5; this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = this.sfxVol; this.sfxGain.connect(this.master);
    this.startAmbient("mall");
    this.startMusic();
  }
  setMusicVol(v) { this.musicVol = v; if (this.musicGain) this.musicGain.gain.value = v * 0.5; }
  setSfxVol(v) { this.sfxVol = v; if (this.sfxGain) this.sfxGain.gain.value = v; }
  blip(freq=880, dur=0.08, type="square", vol=0.15) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + dur + 0.02);
  }
  uiMove() { this.blip(660, 0.05, "square", 0.08); }
  uiSelect() { this.blip(990, 0.09, "square", 0.12); this.blip(1320, 0.07, "square", 0.08); }
  pickup() { this.blip(523, 0.08, "square", 0.12); setTimeout(()=>this.blip(784,0.1,"square",0.12),70); setTimeout(()=>this.blip(1046,0.12,"square",0.1),140); }
  staticBurst(dur=0.4) {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i=0;i<len;i++) d[i] = (Math.random()*2-1) * (1 - i/len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type="bandpass"; f.frequency.value=1800; f.Q.value=0.6;
    const g = this.ctx.createGain(); g.gain.value=0.25;
    src.connect(f); f.connect(g); g.connect(this.sfxGain); src.start();
  }
  hit() { this.blip(120, 0.18, "sawtooth", 0.25); this.staticBurst(0.25); }
  hurt() { this.blip(80, 0.25, "sawtooth", 0.3); this.staticBurst(0.35); }
  glitchScreech() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i=0;i<5;i++) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type="sawtooth"; o.frequency.setValueAtTime(200+Math.random()*1800, t+i*0.07);
      o.frequency.exponentialRampToValueAtTime(60, t+i*0.07+0.09);
      g.gain.setValueAtTime(0.12, t+i*0.07); g.gain.exponentialRampToValueAtTime(0.001, t+i*0.07+0.1);
      o.connect(g); g.connect(this.sfxGain); o.start(t+i*0.07); o.stop(t+i*0.07+0.12);
    }
  }
  win() { [523,659,784,1046].forEach((f,i)=>setTimeout(()=>this.blip(f,0.15,"square",0.14),i*110)); }
  lose() { [400,300,200,120].forEach((f,i)=>setTimeout(()=>this.blip(f,0.2,"sawtooth",0.15),i*140)); }
  startAmbient(zone) {
    if (!this.ctx) return;
    this.currentZone = zone;
    // stop old
    this.ambientNodes.forEach(n=>{ try{n.stop&&n.stop()}catch(e){} try{n.disconnect()}catch(e){} });
    this.ambientNodes = [];
    const t = this.ctx.currentTime;
    // low hum
    const hum = this.ctx.createOscillator(); hum.type="sine";
    hum.frequency.value = zone==="server" ? 55 : zone==="arcade" ? 65 : 50;
    const humG = this.ctx.createGain(); humG.gain.value = 0.05;
    hum.connect(humG); humG.connect(this.musicGain); hum.start(t); this.ambientNodes.push(hum);
    // filtered noise for electronics
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i=0;i<len;i++) d[i]=(Math.random()*2-1)*0.3;
    const noise = this.ctx.createBufferSource(); noise.buffer=buf; noise.loop=true;
    const nf = this.ctx.createBiquadFilter(); nf.type="lowpass"; nf.frequency.value = zone==="arcade"? 2500 : 900;
    const ng = this.ctx.createGain(); ng.gain.value = zone==="server"? 0.06 : 0.03;
    noise.connect(nf); nf.connect(ng); ng.connect(this.musicGain); noise.start(t);
    this.ambientNodes.push(noise);
    // pad chord (slow)
    const chords = { mall:[110,164.8,220], arcade:[130.8,196,261.6], food:[98,146.8,196], service:[82.4,123.5,164.8], server:[55,82.4,110,164.8] };
    (chords[zone]||chords.mall).forEach(f=>{
      const o=this.ctx.createOscillator(); o.type="triangle"; o.frequency.value=f;
      const g=this.ctx.createGain(); g.gain.value=0.025;
      const lfo=this.ctx.createOscillator(); lfo.frequency.value=0.07+Math.random()*0.08;
      const lg=this.ctx.createGain(); lg.gain.value=0.015;
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(this.musicGain); o.start(t); lfo.start(t);
      this.ambientNodes.push(o,lfo);
    });
  }
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    // simple synthwave loop: bass + arp, 8 steps
    const bassNotes = [55,55,65.4,55, 49,49,58.3,65.4];
    const arpNotes = [220,261.6,329.6,261.6, 220,261.6,329.6,392];
    const tick = () => {
      if (!this.ctx) return;
      const s = this.step % 8;
      const t = this.ctx.currentTime;
      // bass
      const bo=this.ctx.createOscillator(), bg=this.ctx.createGain();
      bo.type="sawtooth"; bo.frequency.value=bassNotes[s];
      const bf=this.ctx.createBiquadFilter(); bf.type="lowpass"; bf.frequency.value=500;
      bg.gain.setValueAtTime(0.09,t); bg.gain.exponentialRampToValueAtTime(0.001,t+0.22);
      bo.connect(bf); bf.connect(bg); bg.connect(this.musicGain); bo.start(t); bo.stop(t+0.25);
      // arp (quieter in service/server)
      if (this.currentZone==="arcade" || this.currentZone==="mall") {
        const ao=this.ctx.createOscillator(), ag=this.ctx.createGain();
        ao.type="square"; ao.frequency.value=arpNotes[s]*2;
        ag.gain.setValueAtTime(0.03,t); ag.gain.exponentialRampToValueAtTime(0.001,t+0.12);
        ao.connect(ag); ag.connect(this.musicGain); ao.start(t); ao.stop(t+0.14);
      }
      // hat noise tick
      if (s%2===0) {
        const len=Math.floor(this.ctx.sampleRate*0.03);
        const buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
        const dd=buf.getChannelData(0); for(let i=0;i<len;i++) dd[i]=(Math.random()*2-1)*(1-i/len);
        const src=this.ctx.createBufferSource(); src.buffer=buf;
        const hf=this.ctx.createBiquadFilter(); hf.type="highpass"; hf.frequency.value=6000;
        const hg=this.ctx.createGain(); hg.gain.value=0.02;
        src.connect(hf); hf.connect(hg); hg.connect(this.musicGain); src.start(t);
      }
      this.step++;
    };
    tick();
    this.musicTimer = setInterval(tick, 240);
  }
  setZone(zone) { if (zone!==this.currentZone) this.startAmbient(zone); }

  // ---------- ANALOG HORROR LAYER ----------
  _noiseBuf(dur=0.2){
    const ctx=this.ctx; if(!ctx) return null;
    const len=Math.max(1,Math.floor(ctx.sampleRate*dur));
    const buf=ctx.createBuffer(1,len,ctx.sampleRate);
    const d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    return buf;
  }
  foot(surface="tile"){
    if(!this.ctx) return;
    const t=this.ctx.currentTime;
    const src=this.ctx.createBufferSource(); src.buffer=this._noiseBuf(0.09);
    if(!src.buffer) return;
    const f=this.ctx.createBiquadFilter();
    const cfg={ tile:[1400,4], carpet:[420,2.5], concrete:[800,3], metal:[2600,7], water:[600,1.6] }[surface]||[1000,3];
    f.type="bandpass"; f.frequency.value=cfg[0]; f.Q.value=cfg[1];
    const g=this.ctx.createGain(); g.gain.value=(this.sfxVol||0.8)*0.16;
    src.connect(f); f.connect(g); g.connect(this.sfxGain||this.master);
    src.start(t); src.stop(t+0.1);
  }
  thump(freq=52, dur=0.22, vol=0.5){
    if(!this.ctx) return;
    const t=this.ctx.currentTime;
    const o=this.ctx.createOscillator(); o.type="sine"; o.frequency.setValueAtTime(freq,t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20,freq*0.45),t+dur);
    const g=this.ctx.createGain(); g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(vol*(this.sfxVol||0.8),t+0.015);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(this.sfxGain||this.master); o.start(t); o.stop(t+dur+0.02);
  }
  heartbeat(on){
    if(on){
      if(this._hb) return;
      const tick=()=>{ this.thump(58,0.16,0.55); setTimeout(()=>this.thump(46,0.2,0.42),190); };
      tick(); this._hb=setInterval(tick, 900 - Math.min(380, (this.dread||0)*380));
    } else if(this._hb){ clearInterval(this._hb); this._hb=null; }
  }
  setDread(v){ this.dread=Math.max(0,Math.min(1,v)); }
  drone(on, freq=41){
    if(on===this._droneOn) return; this._droneOn=on;
    if(!this.ctx) return;
    if(on){
      const o=this.ctx.createOscillator(); o.type="sawtooth"; o.frequency.value=freq;
      const f=this.ctx.createBiquadFilter(); f.type="lowpass"; f.frequency.value=170; f.Q.value=6;
      const g=this.ctx.createGain(); g.gain.value=0.0; o.connect(f); f.connect(g); g.connect(this.master);
      o.start(); this._drone={o,g,f};
    } else if(this._drone){
      try{ this._drone.g.gain.setTargetAtTime(0,this.ctx.currentTime,0.4); const d=this._drone; this._drone=null;
        setTimeout(()=>{ try{ d.o.stop(); }catch(e){} },1500); }catch(e){ this._drone=null; }
    }
  }
  setDroneLevel(v){
    if(this._drone) this._drone.g.gain.setTargetAtTime(Math.min(0.3,(this.sfxVol||0.8)*v*0.3), this.ctx.currentTime, 0.5);
  }
  staticLoop(on, vol=0.12){
    if(on===this._snowOn) return; this._snowOn=on;
    if(!this.ctx) return;
    if(on){
      const src=this.ctx.createBufferSource(); const b=this._noiseBuf(2.2); if(!b) return;
      src.buffer=b; src.loop=true;
      const f=this.ctx.createBiquadFilter(); f.type="highpass"; f.frequency.value=900;
      const g=this.ctx.createGain(); g.gain.value=vol*(this.sfxVol||0.8);
      src.connect(f); f.connect(g); g.connect(this.sfxGain||this.master); src.start(); this._snow={src,g};
    } else if(this._snow){
      try{ this._snow.g.gain.setTargetAtTime(0.0001,this.ctx.currentTime,0.25); const s=this._snow; this._snow=null;
        setTimeout(()=>{ try{ s.src.stop(); }catch(e){} },900); }catch(e){ this._snow=null; }
    }
  }
  // EAS / SAME-style two-tone emergency alert
  easAlarm(dur=2.4){
    if(!this.ctx) return;
    const t=this.ctx.currentTime;
    const g=this.ctx.createGain(); g.gain.value=0.16*(this.sfxGain?1:1); g.connect(this.sfxGain||this.master);
    [1050,1650].forEach((hz,i)=>{
      const o=this.ctx.createOscillator(); o.type="square"; o.frequency.value=hz;
      const og=this.ctx.createGain(); og.gain.value=0;
      o.connect(og); og.connect(g);
      let tt=t;
      for(let k=0;k<Math.ceil(dur/0.6);k++){
        og.gain.setValueAtTime(0.9,tt); og.gain.setValueAtTime(0,tt+0.3); tt+=0.6;
      }
      o.start(t); o.stop(t+dur);
      void i;
    });
  }
  tapeStop(){
    if(!this.ctx) return;
    const t=this.ctx.currentTime;
    const o=this.ctx.createOscillator(); o.type="sawtooth";
    o.frequency.setValueAtTime(420,t); o.frequency.exponentialRampToValueAtTime(28,t+0.7);
    const g=this.ctx.createGain(); g.gain.setValueAtTime(0.22*(this.sfxVol||0.8),t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.75);
    o.connect(g); g.connect(this.sfxGain||this.master); o.start(t); o.stop(t+0.8);
  }
  whisper(){
    if(!this.ctx) return;
    const src=this.ctx.createBufferSource(); const b=this._noiseBuf(0.9); if(!b) return;
    src.buffer=b;
    const f=this.ctx.createBiquadFilter(); f.type="bandpass"; f.frequency.value=1100; f.Q.value=9;
    const g=this.ctx.createGain(); g.gain.value=0.1*(this.sfxVol||0.8);
    f.connect(g); g.connect(this.sfxGain||this.master); src.connect(f); src.start();
  }
  battery(){ this.blip(300,0.12,"triangle",0.2); setTimeout(()=>this.blip(900,0.1,"triangle",0.14),80); }
  door(){ if(!this.ctx) return; this.thump(90,0.28,0.4); this.foot("concrete"); }
  breathe(){ if(!this.ctx) return; const src=this.ctx.createBufferSource(); const b=this._noiseBuf(0.7); if(!b) return;
    src.buffer=b; const f=this.ctx.createBiquadFilter(); f.type="lowpass"; f.frequency.value=480;
    const g=this.ctx.createGain(); g.gain.value=0.05*(this.sfxVol||0.8);
    src.connect(f); f.connect(g); g.connect(this.sfxGain||this.master); src.start(); }
}
