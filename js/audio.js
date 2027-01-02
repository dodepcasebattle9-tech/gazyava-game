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
    this.startAmbientMusic();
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
  setZone(zone) { this.setMood(zone); if (zone!==this.currentZone) this.startAmbient(zone); }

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

  /* ============ AMBIENT MUSIC ENGINE ============
     Generative, original, no samples: slow evolving pads over a synthesised
     reverb tail, sparse music-box motifs, sub drone, tape flutter.
     Each location has its own chord set, timbre and tempo. */
  MOODS_ = {
    mall:      { chords:[[110,164.81,220,246.94],[98,146.83,196,233.08],[87.31,130.81,174.61,207.65]], root:55,  cutoff:760,  wet:0.55, rate:11, box:0.30, drift:0.9 },
    atrium:    { chords:[[110,164.81,220,246.94],[98,146.83,196,233.08]], root:55, cutoff:820, wet:0.6, rate:12, box:0.32, drift:1 },
    arcade:    { chords:[[130.81,196,261.63,329.63],[116.54,174.61,233.09,293.66]], root:65.4, cutoff:1200, wet:0.42, rate:8, box:0.55, drift:1.4 },
    food:      { chords:[[98,146.83,196,246.94],[87.31,130.81,174.61,207.65]], root:49, cutoff:620, wet:0.5, rate:13, box:0.22, drift:0.7 },
    service:   { chords:[[73.42,110,146.83,164.81],[65.41,98,130.81,146.83]], root:36.7, cutoff:420, wet:0.35, rate:15, box:0.1, drift:0.5 },
    security:  { chords:[[92.5,138.59,185,220],[82.41,123.47,164.81,196]], root:41.2, cutoff:520, wet:0.45, rate:14, box:0.18, drift:0.6 },
    server:    { chords:[[146.83,220,293.66,369.99],[130.81,196,261.63,311.13]], root:73.4, cutoff:1500, wet:0.6, rate:7, box:0.42, drift:1.8 },
    residential:{ chords:[[87.31,130.81,174.61,220],[77.78,116.54,155.56,196]], root:43.6, cutoff:600, wet:0.58, rate:13, box:0.26, drift:0.8 },
    underground:{ chords:[[65.41,98,130.81,155.56],[58.27,87.31,116.54,138.59]], root:29.1, cutoff:340, wet:0.7, rate:16, box:0.12, drift:0.4 },
    combat:    { chords:[[116.54,174.61,233.09,277.18]], root:58.27, cutoff:900, wet:0.3, rate:5, box:0.6, drift:2.2 },
  };
  initReverb() {
    if (!this.ctx || this.reverb) return;
    const ctx = this.ctx, dur = 2.8, sr = ctx.sampleRate;
    const buf = ctx.createBuffer(2, Math.floor(sr * dur), sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (1 - t * 0.2);
      }
    }
    const cv = ctx.createConvolver(); cv.buffer = buf;
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    cv.connect(wet); wet.connect(this.master);
    this.reverb = cv;
  }
  setMood(zone) {
    if (!this.ctx) return;
    const m = this.MOODS_[zone] || this.MOODS_.mall;
    this.mood = m;
    if (this.ambFilter) this.ambFilter.frequency.setTargetAtTime(m.cutoff, this.ctx.currentTime, 2.5);
    if (this.ambWet) this.ambWet.gain.setTargetAtTime(m.wet * 0.6, this.ctx.currentTime, 2.5);
    if (this.ambDetune) this.ambDetune.setTargetAtTime((Math.random() - 0.5) * 14 * m.drift, this.ctx.currentTime, 4);
    if (this.ambRoot) this.ambRoot.frequency.setTargetAtTime(m.root, this.ctx.currentTime, 3);
  }
  startAmbientMusic() {
    if (!this.ctx || this._ambStarted) return;
    this._ambStarted = true;
    this.initReverb();
    const ctx = this.ctx, m = this.mood = this.MOODS_.mall;
    const bus = ctx.createGain(); bus.gain.value = 0.0001;
    const filter = this.ambFilter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = m.cutoff; filter.Q.value = 0.9;
    const wet = this.ambWet = ctx.createGain(); wet.gain.value = m.wet * 0.6;
    bus.connect(filter); filter.connect(this.musicGain || ctx.destination);
    filter.connect(wet); wet.connect(this.reverb);
    // slow swell LFO on the bus
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.12;
    lfo.connect(lfoG); lfoG.connect(bus.gain); lfo.start();
    bus.gain.setTargetAtTime(0.30, ctx.currentTime, 6);
    this.ambBus = bus;
    // sub drone
    const sub = ctx.createOscillator(); sub.type = "sine"; sub.frequency.value = m.root;
    this.ambRoot = sub.frequency;
    const subG = ctx.createGain(); subG.gain.value = 0.20;
    sub.connect(subG); subG.connect(bus); sub.start();
    // three detuned pads
    this.ambDetune = ctx.createGain();
    this.pads = [0, 1, 2].map(i => {
      const o = ctx.createOscillator();
      o.type = i === 1 ? "triangle" : "sawtooth";
      o.frequency.value = 220;
      const g = ctx.createGain(); g.gain.value = 0.07 - i * 0.015;
      o.connect(g); g.connect(bus);
      o.detune.value = (i - 1) * 7;
      o.start();
      return { o, g };
    });
    // tape flutter on the pads
    const fl = ctx.createOscillator(); fl.frequency.value = 5.2;
    const flG = ctx.createGain(); flG.gain.value = 6 * m.drift;
    fl.connect(flG); flG.connect(this.pads[0].o.detune); fl.start();
    this._padChord = 0;
    const stepChord = () => {
      if (!this.ctx) return;
      const mm = this.mood || m;
      const ch = mm.chords[this._padChord % mm.chords.length]; this._padChord++;
      const t = this.ctx.currentTime;
      this.pads.forEach((p, i) => {
        const f = ch[i % ch.length] * (i === 2 ? 2 : 1);
        p.o.frequency.cancelScheduledValues(t);
        p.o.frequency.setTargetAtTime(f, t, 2.4);
        p.g.gain.setTargetAtTime(0.055 - i * 0.012, t, 2.0);
      });
      this._ambTimer = setTimeout(stepChord, (mm.rate + Math.random() * 4) * 1000);
    };
    stepChord();
    // sparse music-box motifs
    const boxNote = () => {
      if (!this.ctx) return;
      const mm = this.mood || m;
      if (Math.random() < (mm.box || 0.3)) {
        const ch = mm.chords[Math.floor(Math.random() * mm.chords.length)];
        const f = ch[Math.floor(Math.random() * ch.length)] * (Math.random() < 0.35 ? 4 : 2);
        this.blipTone(f, 1.6, "sine", 0.055, this.ambBus);
        if (Math.random() < 0.4) setTimeout(() => this.blipTone(f * 1.5, 1.4, "sine", 0.04, this.ambBus), 620);
      }
      this._boxTimer = setTimeout(boxNote, 2600 + Math.random() * 5200);
    };
    boxNote();
  }
  blipTone(freq, dur, type, vol, dest) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type || "sine"; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, (vol || 0.1) * (this.musicVol || 0.6)), t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain || this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  duckAmbient(on) {
    if (!this.ctx || !this.ambBus) return;
    this.ambBus.gain.setTargetAtTime(on ? 0.09 : 0.30, this.ctx.currentTime, 0.9);
  }
}
