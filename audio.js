// All radio playback is in an isolated <audio>. Only a selected track is opened,
// and even the fallback for exhausted storage keeps the original Files local.
const rnd=(a=0,b=1)=>a+(b-a)*Math.random(), clamp=(x,max=1)=>Math.min(Math.max(0,x),max);
function openLibrary(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('liminal-radio',1);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Library busy'));
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('media');
      req.result.createObjectStore('playlist');
    };
    req.onsuccess=()=>resolve(req.result);
  });
}
function dbOp(db,store,method,...args){
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction(store,method==='get'?'readonly':'readwrite');
    const req=transaction.objectStore(store)[method](...args);
    transaction.oncomplete=()=>resolve(req.result);
    transaction.onabort=()=>reject(transaction.error);
    transaction.onerror=()=>reject(transaction.error);
  });
}
export class Radio {
  constructor(){
    this.audio=new Audio();
    this.audio.preload='metadata';
    this.audio.volume=this._volume=.45;
    this._shuffle=this._repeat=false;
    this.entries=[]; this.tracks=[]; this.index=-1; this.lastWrite=Date.now(); this.ids=new Set();
    this.error=''; this.rev=0; this.clearRev=0; this.history=[]; this.bag=[];
    this.audio.onplay=this.audio.onpause=()=>this.notify();
    this.audio.onended=()=>this.repeat?this.select(this.index):this.next();
    this.audio.onerror=()=>{
      if(this.audio.src) { this.error='Cannot decode this track. Try another file.'; this.notify(); }
    };
    this.ready=this.restore();
    this.audio.addEventListener('timeupdate',()=>{
      if(this.audio.currentTime>0&&Date.now()-this.lastWrite>2800)this.savePosition();
    });
    this.audio.addEventListener('seeked',()=>this.savePosition());
    window.addEventListener('pagehide',()=>this.savePosition());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.savePosition()});
  }
  get title(){return this.tracks[this.index]||''}
  get shuffle(){return this._shuffle}
  set shuffle(v){this._shuffle=!!v; this.bag=[];this.persist();this.notify()}
  get repeat(){return this._repeat}
  set repeat(v){this._repeat=!!v;this.persist();this.notify()}
  get volume(){return this._volume}
  set volume(v){this._volume=clamp(v);this.audio.volume=this._volume*(this.ducked?.27:1)}
  duck(active){this.ducked=active;this.volume=this._volume}
  notify(){this.onchange?.()}
  async restore(){
    try {
      this.db=await openLibrary();
      const [saved,last]=await Promise.all([
        dbOp(this.db,'playlist','get','list'),
        dbOp(this.db,'playlist','get','position')
      ]);
      if(!saved)return;
      this._shuffle=saved.shuffle; this._repeat=saved.repeat;
      this.entries=saved.entries||[];
      this.tracks=this.entries.map(e=>e.name); this.ids=new Set(this.entries.map(e=>e.id));
      if(this.tracks.length){
        const index=clamp(saved.index,this.tracks.length-1);
        await this.select(index,false,last?.id===this.entries[index]?.id?last.at:0);
      }
    } catch { this.error='Radio storage unavailable. Files will play for this visit.'; }
    finally {this.restored=true;this.notify()}
  }
  savePosition(){
    const entry=this.entries[this.index];
    if(!this.db||!this.restored||!entry||entry.file||this.audio.readyState<1)return;
    this.lastWrite=Date.now();
    const position={id:entry.id,at:this.audio.currentTime};
    dbOp(this.db,'playlist','put',position,'position').catch(()=>{});
  }
  persist(){
    if(!this.db||!this.restored)return;
    const entries=this.entries.filter(e=>!e.file);
    const index=entries.indexOf(this.entries[this.index]);
    const snapshot={entries,shuffle:this.shuffle,repeat:this.repeat,index};
    dbOp(this.db,'playlist','put',snapshot,'list').catch(()=>{
      this.error='No storage available to save playlist.';this.notify()
    });
  }
  async add(files){
    const selected=Array.from(files).filter(f=>f.type.startsWith('audio/')||/\.(wav|mp3|m4a|ogg|oga|flac|opus|weba|aac|mp4|webm)$/i.test(f.name));
    await this.ready;
    this.error=selected.length?'':'Select an audio file or a folder containing music.';
    const rev=this.clearRev;
    const seen=this.ids;
    let imported=0, storage=!!this.db;
    for(const f of selected){
      if(rev!==this.clearRev)break;
      const id=[f.webkitRelativePath||f.name,f.size,f.lastModified].join('|');
      if(seen.has(id))continue;
      seen.add(id);
      const entry={id,name:f.name.replace(/\.[^.]+$/,'')};
      if(storage){
        try{await dbOp(this.db,'media','put',f,id)}catch{storage=false}
      }
      if(rev!==this.clearRev)break;
      if(!storage){
        entry.file=f;
        this.error='Storage unavailable. Unsaved tracks will play for this visit.';
      }
      this.entries.push(entry); this.tracks.push(entry.name); this.bag=[];
      if(this.index===-1)await this.select(0);
      if(++imported%12===0){this.persist();this.notify()}
    }
    this.persist();this.notify();
  }
  release(){
    this.audio.pause();
    this.audio.onloadedmetadata=null;
    this.audio.removeAttribute('src');this.audio.load();
    if(this.url)URL.revokeObjectURL(this.url);
    this.url=null;
  }
  async clear(){
    await this.ready;
    ++this.rev; ++this.clearRev; this.release();
    this.index=-1; this.entries=[];this.tracks=[];this.ids=new Set();this.history=[];this.bag=[];this.error='';
    this.persist();this.notify();
    if(this.db)try{await Promise.all([dbOp(this.db,'media','clear'),dbOp(this.db,'playlist','delete','position')])}catch{this.error='Could not clear radio storage.';this.notify()}
  }
  async select(index,play=true,offset=0){
    index=Number(index);
    const entry=this.entries[index];
    if(!entry)return;
    const rev=++this.rev;
    this.release();
    this.index=index;
    this.error='';
    try{
      const file=entry.file||await dbOp(this.db,'media','get',entry.id);
      if(rev!==this.rev)return;
      if(!file)throw Error('Missing');
      this.url=URL.createObjectURL(file);
      this.audio.src=this.url;
      this.audio.onloadedmetadata=()=>{
        if(offset>0&&offset<this.audio.duration-1)this.audio.currentTime=offset;
        else this.savePosition();
        this.notify();
      };
      if(play)this.resume();
    }catch{this.error='Cannot open this track. Add it again.'}
    this.persist();this.notify();
  }
  resume(){
    const rev=this.rev;
    this.audio.play().catch(e=>{
      if(rev!==this.rev||e.name==='AbortError')return;
      this.error=e.name==='NotAllowedError'?'Press play to start music.':'Cannot decode this track. Try another file.';
      this.notify()
    });
  }
  toggle(){
    if(!this.tracks.length){this.error='Add music to begin playback.';this.notify();return}
    if(!this.audio.paused){this.audio.pause();this.savePosition();return}
    if(!this.url)return this.select(this.index);
    this.resume()
  }
  next(){
    const n=this.tracks.length;
    if(!n)return;
    this.history.push(this.index); if(this.history.length>100)this.history.shift();
    if(this.shuffle&&n>1){
      this.bag=this.bag.filter(i=>i!==this.index);
      if(!this.bag.length)this.bag=this.tracks.map((_,i)=>i).filter(i=>i!==this.index);
      return this.select(this.bag.splice(Math.floor(Math.random()*this.bag.length),1)[0]);
    }
    return this.select((this.index+1)%n);
  }
  prev(){
    const n=this.tracks.length;
    if(n)return this.select(this.shuffle&&this.history.length?this.history.pop():(this.index+n-1)%n)
  }
}

// Cylinder count, exhaust resonance, induction gain, cylinder imbalance.
// Each four-stroke rhythm spans two revolutions of the crankshaft.
const motors=[
  [6,295,.91,.13],[8,225,.82,.18],[4,360,.65,.08],
  [8,465,1.15,.065],[4,227,1,.21],[8,340,.94,.13],
  [6,371,.71,.075],[8,235,1.1,.21],[6,189,1.22,.31]
];
const groups={engine:.68,environment:.76,weatherVolume:.7,steps:.8,horrorVolume:.85,uiVolume:.65};
const stepMaterial={
  // thump resonance, texture pitch, crunch duration, grain count, grain brightness
  asphalt:[115,1530,.105,5,2500], concrete:[152,2020,.087,3,3700],
  gravel:[130,1210,.16,18,3340], dirt:[98,790,.12,9,1760],
  grass:[85,2720,.21,10,2780], wood:[170,750,.078,2,2140],
  carpet:[82,740,.15,2,1320], snow:[120,1360,.25,16,1750],
  water:[95,1930,.25,12,2730]
};
let audioTime=0;
function smooth(param,value,t=.05){
  if(Number.isFinite(value))param.setTargetAtTime(value,audioTime,t);
}
function connectChain(...nodes){
  for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i]);
  return nodes[nodes.length-1];
}
function noiseBuffer(ctx,duration,stereo=false,metal=false){
  const n=Math.floor(ctx.sampleRate*duration);
  const b=ctx.createBuffer(stereo?2:1,n,ctx.sampleRate);
  for(let c=0;c<b.numberOfChannels;c++){
    const d=b.getChannelData(c);
    if(!metal){
      for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
      continue;
    }
    // Uneven drops on a resonant metal roof. Baked once into a seamless loop.
    for(let i=0;i<duration*104;i++){
      const start=Math.floor(rnd(0,n)), f=rnd(525,1690)*6.283/ctx.sampleRate, amount=rnd(.015,.25)**1.3;
      for(let j=0;j<ctx.sampleRate*.028;j++){
        const t=j/ctx.sampleRate, a=amount*Math.exp(-t*193);
        d[(start+j)%n]+=a*(Math.sin(f*j)+rnd(-1,1)*1.7);
      }
    }
  }
  return b;
}
function exhaustWaves(ctx){
  return motors.map(([cylinders,_,__,imbalance],v)=>{
    const re=new Float32Array(81),im=new Float32Array(81);
    for(let h=1;h<re.length;h++){
      // Sum pressure pulses with unequal ignition intervals and exhaust delay.
      for(let j=0;j<cylinders;j++){
        const phase=2*Math.PI*h*(j+imbalance*.44*Math.sin(4.8*j+v))/cylinders;
        const amp=(1+imbalance*Math.cos(3*j+v))*Math.exp(-h/cylinders*.46)*Math.min(1,h/4);
        re[h]+=amp*Math.cos(phase); im[h]+=amp*Math.sin(phase);
      }
    }
    return ctx.createPeriodicWave(re,im);
  });
}
export class Sound {
  constructor(){
    this.radio=new Radio();
    this.loop={};this.groups={};this.effects=new Set();
    this.acc=0;this.step=0;this.ambient=5;this.time=0;this.duck=0;
    this.paused=false;
  }
  start(){
    if(this.ctx){if(!this.paused)this.ctx.resume().catch(()=>{});return}
    if(!window.AudioContext)return;
    const c=this.ctx=new AudioContext({latencyHint:'interactive'});
    const limiter=c.createDynamicsCompressor();
    limiter.threshold.value=-12;limiter.knee.value=12;limiter.ratio.value=5;limiter.release.value=.23;
    this.master=c.createGain();this.master.gain.value=.86;
    connectChain(this.master,limiter,c.destination);
    for(const [key,g] of Object.entries(groups)){
      const n=this.groups[key]=c.createGain();n.gain.value=g;n.connect(this.master);
    }
    this.beds={white:noiseBuffer(c,2.61),rain:noiseBuffer(c,4.217,true),roof:noiseBuffer(c,4.913,true,true)};
    this.ir=exhaustWaves(c);
    this.voice('motor','engine','lowpass',520,1.4,'wave');
    this.voice('rumble','engine','lowpass',245,.66,'wave');
    this.voice('induct','engine','bandpass',245,1.3);
    this.voice('rubber','engine','bandpass',480,.57);
    this.voice('grit','engine','bandpass',1870,1.3,'rain');
    this.voice('skid','engine','bandpass',770,8);
    this.voice('wind','weatherVolume','lowpass',570,.8,'rain');
    this.voice('spray','weatherVolume','highpass',1950,.45,'rain');
    this.voice('pour','weatherVolume','bandpass',1310,.61,'rain');
    this.voice('drops','weatherVolume','lowpass',3500,1.1,'roof');
    this.voice('leaves','environment','bandpass',2870,.8,'rain');
    this.voice('surf','environment','lowpass',550,.6,'rain');
    this.voice('mains','environment','bandpass',240,2.75,'sawtooth');
    this.voice('electric','environment','bandpass',1400,4.1);
    this.voice('hum','environment','lowpass',100,1.45,'triangle');
    this.buzzPan=c.createStereoPanner();
    for(const k of ['electric','mains']){
      this.loop[k].out.disconnect();this.loop[k].out.connect(this.buzzPan)
    }
    this.buzzPan.connect(this.groups.environment);
    this.verb=c.createGain();this.verb.gain.value=0;
    for(const key of ['steps','horrorVolume','environment','weatherVolume'])this.groups[key].connect(this.verb);
    for(const side of [-1,1]){
      const delay=c.createDelay(.2);delay.delayTime.value=side===-1?.041:.071;
      const filter=c.createBiquadFilter();filter.frequency.value=2750;
      const pan=c.createStereoPanner();pan.pan.value=side*.74;
      const feedback=c.createGain();feedback.gain.value=.42;
      connectChain(this.verb,delay,filter,pan,this.master);connectChain(filter,feedback,delay);
    }
    c.resume().catch(()=>{});
  }
  pause(v=true){
    this.paused=v;
    if(v)this.radio.duck(false);
    if(this.ctx)this.ctx[v?'suspend':'resume']().catch(()=>{});
  }
  voice(name,group,filter,hz,q,source='white'){
    const c=this.ctx,f=c.createBiquadFilter(),out=c.createGain();
    let n;
    if(this.beds[source]){
      n=c.createBufferSource();n.loop=true;n.buffer=this.beds[source];
    }else{
      n=c.createOscillator();
      if(source==='wave')n.setPeriodicWave(this.ir[0]);else n.type=source;
      n.frequency.value=60;
    }
    f.type=filter;f.frequency.value=hz;f.Q.value=q;out.gain.value=0;
    connectChain(n,f,out,this.groups[group]);n.start(0,n.buffer?rnd(0,n.buffer.duration):0);
    this.loop[name]={n,f,out};
  }
  mix(k,gain,hz,rate,slew=.065){
    const v=this.loop[k];
    smooth(v.out.gain,clamp(gain,2),slew);
    if(hz!==undefined)smooth(v.f.frequency,hz,slew);
    if(rate!==undefined)smooth(v.n.frequency||v.n.playbackRate,rate,slew);
  }
  // A single stationary emitter can contain a cluster of synchronized transients.
  emitter(group,x,z,volume=1,delay=0){
    const c=this.ctx,source=c.createGain();
    source.gain.value=volume;
    let tail=source;
    if(Number.isFinite(x)&&Number.isFinite(z)){
      const p=c.createPanner();p.panningModel='equalpower';p.rolloffFactor=.41;
      p.distanceModel='inverse';p.refDistance=9;
      p.positionX.value=x;p.positionZ.value=z;
      const f=c.createBiquadFilter();
      f.frequency.value=clamp(11500/(1+Math.hypot(x-this.x,z-this.z)*.065),14000)||4000;
      tail=connectChain(source,f,p);
    }
    tail.connect(this.groups[group]);
    const begin=c.currentTime+delay;
    return (type,t,hz,level,duration,attack=.005,endHz=hz,q=.9)=>{
      const start=begin+t;
      const m=c.createGain();
      const a=Math.min(duration*.52,attack);
      m.gain.setValueAtTime(0,start);
      m.gain.linearRampToValueAtTime(level,start+a);
      m.gain.exponentialRampToValueAtTime(.00001,start+duration);
      let n,p;
      if(type==='lowpass'||type==='bandpass'||type==='highpass'){
        n=c.createBufferSource();n.buffer=this.beds.white;n.loop=true;
        const f=c.createBiquadFilter();f.type=type;f.Q.value=q;
        p=f.frequency;
        connectChain(n,f,m);
      }else{
        n=c.createOscillator();n.type=type;p=n.frequency;n.connect(m);
      }
      p.setValueAtTime(Math.max(hz,1),start);
      if(endHz!==hz)p.exponentialRampToValueAtTime(Math.max(endHz,1),start+duration);
      m.connect(source);
      if(group==='horrorVolume'){
        this.effects.add(n);
        n.onended=()=>this.effects.delete(n);
      }
      n.start(start,n.buffer?rnd(0,n.buffer.duration):0);n.stop(start+duration+.015);
    };
  }
  hush(){
    this.duck=0;
    if(this.radio.ducked)this.radio.duck(false);
    for(const n of this.effects)try{n.stop()}catch{}
    this.effects.clear();
  }
  footstep(surface,speed,gain=1){
    const material=stepMaterial[surface]||stepMaterial.asphalt;
    const grain=surface==='gravel'||surface==='snow', water=surface==='water';
    const [thump,hz,dur,count,upper]=material;
    const v=rnd(.82,1.07)*(this.side?.95:1.03)*gain;
    const scale=rnd(.87,1.09),toe=rnd(.046,.084)*(speed>3?.7:1);
    const hit=this.emitter('steps',null,null,v*(.56+clamp(speed*.18)));
    // Heel impact, sole roll, then small scattered grains and toe release.
    hit('lowpass',0,thump*2.8*scale,.98,.22,.003,70,1.9);
    hit('sine',.003,thump*scale,.054,.105,.004,thump*.47);
    hit('bandpass',.002,hz*scale,grain?.17:.115,dur,.003,hz*.5);
    hit('lowpass',toe,thump*4.7,.31,.17,.012,140);
    hit('bandpass',toe*.74,hz*.75,grain?.154:.087,dur*1.47,.016,hz*1.5,.65);
    if(surface==='wood'){
      hit('sine',.015,rnd(285,330),.026,.24);
      hit('bandpass',toe,555,.05,.16,.01,360,3.8);
    }
    if(water)hit('bandpass',.02,490,.36,.43,.026,1980,1.4);
    for(let i=0;i<count;i++){
      const freq=rnd(.5,1.65)*upper;
      const start=i/count*dur*.77+rnd(0,.012);
      hit('bandpass',start,freq,rnd(.015,.077),rnd(.021,.078),.002,freq*rnd(.52,.87),rnd(.6,3.9));
      if(water&&i%3===0)hit('sine',start+.05,freq*.4,.012,.058,.003,freq*.92);
    }
    this.side=!this.side;
  }
  play(name,x,z,volume=1,options={}){
    if(!this.ctx)return;
    const {delay=0,pitch=1,group,seconds}=options;
    const bus=group||({
      horn:'engine',door:'engine',gear:'engine',gravel:'engine',bump:'engine',brake:'engine',
      click:'uiVolume',switch:'uiVolume',power:'environment',thunder:'weatherVolume',
      robin:'environment',creak:'environment',water:'environment',chirp:'environment'
    })[name]||'horrorVolume';
    const hit=this.emitter(bus,x,z,volume,delay+(name==='thunder'?rnd(.98,3.7):0));
    const f=rnd(.96,1.04)*pitch;
    switch(name){
      case 'click':
        hit('bandpass',0,1500,.1,.07,.001,670,2);
        hit('sine',0,860,.017,.065,.002,640); break;
      case 'switch':
        hit('highpass',0,2100,.054,.024,.001);
        hit('bandpass',.018,1250,.21,.076,.002,650,1.6);break;
      case 'gear':
      case 'bump':
      case 'knock':
      case 'tap':
      case 'door':
      case 'slam': {
        const k=name==='knock'?1.77:name==='tap'?3.65:name==='gear'?.8:name==='bump'?.55:1;
        const door=name==='door'||name==='slam';
        if(door){
          hit('bandpass',0,1750,.29,.046,.002,525);
          hit('bandpass',.039,1100,.22,.103,.003,410);
        }
        const t=door?.105:0;
        hit('lowpass',t,406*k*f,1.23,.28,.003,65,2.5);
        hit('sine',t,136*k*f,.096,.165,.002,65*k*f);
        hit('bandpass',t+.018,620*k,.31,.14,.004,410*k*f,4.2);
        hit('lowpass',t+.044,208*k,.55,.39,.008,120*k);
        if(door||name==='bump'){
          hit('bandpass',t+.011,2270,.29,.134,.004,1310);
          hit('triangle',t+.013,rnd(229,250),.057,.33,.002,138);
        }
        if(name==='bump')hit('lowpass',.015,1000,.43,.47,.003,140);
        break;
      }
      case 'brake':
      case 'gravel':
        hit('bandpass',0,name==='brake'?562:1580,.22,.22,.028,1320,1.35);
        hit('highpass',.008,1200,.056,.18,.005,2010);
        break;
      case 'power':
      case 'relay':
      case 'arc':
        hit('highpass',0,2170,.081,.062,.001,2400);
        hit('bandpass',.026,540,.34,.15,.002,375,3);
        hit('triangle',.035,120,.116,.47,.022,name==='power'?120:56);
        if(name==='arc'){
          hit('bandpass',.04,3560,.21,.42,.004,530);
          hit('sawtooth',.03,119,.044,.36,.01,105);
        }
        break;
      case 'horn':
      case 'alarm':
      case 'truck':
      case 'beep': {
        const hz=(name==='horn'?[345,385,410,485,357,420,395,311,212][this.v||0]:
          name==='alarm'?465:name==='truck'?210:815)*pitch;
        const d=seconds||(name==='horn'?.69:name==='alarm'?.54:.42);
        for(const m of [1,1.24,2.017,2.475]){
          const a=hz*m;
          hit('triangle',0,a,m<2?.093:.031,d,.035,a*.979);
          hit('sine',0,a*.993,.022,d,.085,a*.986);
        }
        hit('bandpass',0,hz*1.7,.13,d,.035,hz*1.25,4.8);
        break;
      }
      case 'thunder':
        hit('lowpass',0,1050,.55,1.14,.063,117);
        hit('bandpass',.009,230,.77,2.27,.07,74);
        for(let n=0;n<6;n++){
          const t=n*rnd(.21,.46);
          hit('lowpass',t,rnd(100,185),rnd(.86,1.88),rnd(2.65,5.94),rnd(.15,.48),49,2);
        }
        break;
      case 'robin':
      case 'chirp':
        for(let n=0;n<(name==='robin'?3:5);n++){
          const a=(name==='robin'?rnd(1730,2680):3570)*f;
          hit('sine',n*(name==='robin'?.124:.049),a,.046,name==='robin'?.23:.064,.016,a*rnd(1.04,1.31));
        }break;
      case 'water':
      case 'drip':
        hit('sine',0,644*f,.057,.14,.003,1960*f);
        hit('bandpass',0,1150*f,.125,.28,.008,2730);
        hit('bandpass',.064,1510*f,.094,.19,.003,2270);break;
      case 'creak':
      case 'hinge':
      case 'wire':
      case 'rail': {
        const hz=(name==='wire'?975:name==='rail'?196:name==='hinge'?520:340)*f;
        for(let n=0;n<7;n++){
          const t=n*(name==='creak'?.043:.071);
          const a=hz*(1+Math.sin(n*.58)*.31);
          hit('bandpass',t,a,.43,.163,.008,a*.93,9);
          hit('triangle',t,a,.025,.118,.005,a*1.15);
          hit('bandpass',t,a*2.91,.067,.247,.008,a*3.05,5);
        }
        break;
      }
      case 'rattle':
      case 'glass':
      case 'chime':
        for(let n=0;n<(name==='rattle'?6:2);n++){
          const t=n*.067,hz=(name==='glass'?1600:name==='chime'?460:640)*f*rnd(.92,1.12);
          hit('bandpass',t,hz,.17,.16,.002,hz*.85,1.85);
          for(const m of [1,2.61,4.94])hit('sine',t+.002,hz*m,.049/m,name==='rattle'?.26:1.18,.002);
        }break;
      case 'step':
      case 'scuff':
        hit('lowpass',0,340*f,.95,.24,.006,118);
        hit('bandpass',.024,1650*f,.16,.19,.013,740);
        hit('bandpass',.09,2240*f,.17,name==='step'?.14:.44,.026,1030);
        break;
      case 'hiss':
      case 'static':
      case 'breath':
      case 'rustle':
        hit('bandpass',0,(name==='breath'?670:2660)*f,.245,seconds||.86,.13,660,.6);
        hit('bandpass',.078,1270*f,.12,seconds||.73,.095,1640);
        if(name==='static'){
          hit('highpass',.006,1670,.085,.44,.003,2900);
          hit('sine',.059,1130*f,.04,.37,.016,490*f);
        }
        if(name==='rustle')hit('highpass',.06,2400,.09,.37,.055);
        break;
      case 'bell':
      case 'tone':
      case 'ring': {
        const a=(name==='bell'?341:name==='tone'?717:471)*pitch;
        hit('sine',0,a,.106,seconds||1.78,.018,a*.997);
        hit('sine',.001,a*1.008,.068,seconds||1.61,.007,a);
        hit('triangle',0,a*2.47,.039,seconds||.64,.012);
        break;
      }
      case 'engine':
      case 'pump':
      case 'brakeHiss':
      case 'motor':
      case 'drone': {
        const hz=(name==='pump'?118:name==='motor'?237:165)*pitch;
        const d=seconds||2.18;
        hit('bandpass',0,hz,1.46,d,.18,hz*.4,1.6);
        hit('triangle',0,hz*.61,.143,d,.22,hz*.21);
        hit('lowpass',.08,hz*2.5,.51,d,.12,hz,2);
        if(name==='brakeHiss')hit('highpass',.04,1340,.079,.72,.063,2380);
        break;
      }
    }
  }
  update(s,dt){
    const settings=s.settings||{};
    if(settings.music!=null)this.radio.volume=settings.music;
    if(!this.ctx||this.paused)return;
    this.time+=dt;
    this.duck=Math.max(0,this.duck-dt);
    if(this.radio.ducked&&(!settings.interference||!this.duck))this.radio.duck(false);
    this.x=s.x;this.z=s.z;
    if(s.foot&&s.grounded!==false){
      const speed=Math.abs(s.walkSpeed||0);
      if(speed>.22){
        this.step+=speed*dt;
        const stride=.55+.46*clamp(speed*.22);
        if(this.step>=stride){
          let material=String(s.surface||'asphalt').toLowerCase();
          if(s.indoor&&!['wood','concrete','carpet'].includes(material))material='wood';
          if(!s.indoor&&s.snow>.45)material='snow';
          if(!s.indoor&&s.rain>.54&&Math.random()<s.rain*.43)material='water';
          if(material==='sand')material='dirt';
          if(material==='rock')material='gravel';
          this.footstep(material,speed);
          this.step%=stride;
        }
      }else this.step=.38;
      if(this.air) this.footstep(s.surface||'asphalt',4,1.1);
    }
    this.air=s.foot&&s.grounded===false;
    const speed=Math.abs(s.speed||0);
    if(!s.foot){
      if(this.gear!==undefined&&this.gear!==s.gear)this.play('gear',null,null,.23);
      if(s.hit>.1&&!(this.hit>.1))this.play('bump',null,null,.27+.52*s.hit);
      if(s.braking&&!this.braking&&speed>7)this.play('brake',null,null,.32);
      this.gear=s.gear;
      this.hit=s.hit;this.braking=s.braking;
      if(s.signal&&(!this.signal||this.time-this.lastTick>.51)){
        this.play('switch',null,null,.32);this.lastTick=this.time;
      }
      this.signal=s.signal;
    }else this.gear=undefined;
    // Continuous beds are interpolated on the audio thread. Never schedule
    // hundreds of gain ramps just because a monitor has a high refresh rate.
    this.acc+=dt;
    if(this.acc<1/28)return;
    const elapsed=this.acc;this.acc=0;
    const c=this.ctx, l=c.listener; audioTime=c.currentTime;
    const yaw=s.viewYaw??s.yaw??0, sn=Math.sin(yaw), cs=Math.cos(yaw);
    if(l.positionX){
      l.positionX.value=s.x;l.positionZ.value=s.z;
      l.forwardX.value=-sn;l.forwardZ.value=-cs;
    }else{
      l.setPosition(s.x,0,s.z);l.setOrientation(-sn,0,-cs,0,1,0);
    }
    for(const key in groups)smooth(this.groups[key].gain,clamp(settings[key]??groups[key]));
    smooth(this.verb.gain,s.indoor?.18:.009,.21);
    const t=this.time,indoor=!!s.indoor,cabin=!!s.cabin&&!s.foot;
    const outside=indoor?.22:cabin?.47:1;
    const rain=clamp(s.rain||0),snow=clamp(s.snow||0),wind=clamp(s.wind||0);
    const rate=clamp(speed/28,1.5),rolling=s.foot?0:Math.sqrt(clamp(speed*.055));
    const gravel=/gravel|dirt|grass|rock|sand/.test(s.surface||'');
    const v=motors[s.vehicle]?Number(s.vehicle):0;
    if(this.v!==v){
      this.v=v;
      for(const k of ['motor','rumble'])this.loop[k].n.setPeriodicWave(this.ir[v]);
    }
    const [cyl,hz,gain]=motors[v];
    const rpm=Math.max(610,s.rpm||800)*(1+.006*Math.sin(11*t)+.0025*Math.sin(29*t));
    const throttle=clamp(s.throttle??(s.braking?0:.24*rate)),load=clamp((rpm-720)/4500);
    const level=s.foot?0:(cabin?.71:1)*gain*(.128+.078*load+.097*throttle);
    const pitch=rpm/120;
    const filt=hz*(cabin?.79:1.24)*(1+1.13*load+.45*throttle);
    this.mix('motor',level,filt,pitch,.041);
    this.mix('rumble',level*.66,184+169*load,pitch*.501,.052);
    this.mix('induct',level*(.56+1.22*throttle),pitch*cyl*1.55+111,1+load,.053);
    this.mix('rubber',outside*rolling*(.121+.11*rate)*(gravel?1.37:1),305+420*rate,.67+.66*rate);
    this.mix('grit',outside*rolling*((gravel?.106:.012)+.11*rain+.042*snow),gravel?1170:2240,.8+rate*.7);
    this.mix('skid',rolling*(clamp(s.slip||0)*.65+(s.braking?.13:0))*(gravel?.32:1),672+rate*305+15*Math.sin(28*t),1.2);
    if(gravel&&rolling&&Math.random()<elapsed*4*rolling)this.play('gravel',null,null,.21*rolling);
    const gust=clamp(.46+.23*Math.sin(t*.47)+.15*Math.cos(t*1.18)+.16*Math.cos(t*.062));
    this.mix('wind',outside*((.042+.41*wind+.23*snow)*(.42+gust)+rolling*rate*.36),260+wind*500+gust*165+rate*133,.61+.42*gust,.25);
    this.mix('pour',outside*rain*.28,960+580*rain+130*gust,.91+.22*gust,.26);
    this.mix('spray',outside*rain*(.058+gust*.023+rolling*.016),1720+415*gust,1+rain*.24,.24);
    this.mix('drops',rain*(cabin?.65:indoor?.12:.22),cabin?2350:5350,.63+rain*.6,.18);
    const zone=String(s.zone?.name||s.zone||'');
    const coast=/coast|resort/i.test(zone),forest=/forest|valley|rural|mountain/i.test(zone);
    const industrial=/park|office|industrial|downtown|service/i.test(zone);
    const wave=.5+.25*Math.sin(.81*t)+.25*Math.sin(1.16*t);
    const quiet=clamp(.64+Math.sin(.075*t)*.54);
    this.mix('surf',coast?outside*(.12+.25*wave):0,447+147*wave,.79+.26*wave,.4);
    this.mix('hum',(industrial?.062:indoor?.04:.006)*quiet,125,59.95+.15*Math.sin(t),.5);
    this.mix('leaves',outside*(forest?.058:.014)*gust*quiet,1300+810*gust,.77+.36*gust,.27);
    if(!this.check||t>this.check){
      this.check=t+.53;this.lamp=null;
      let dist=23;
      for(const target of s.targets?.('lamp')||[]){
        const d=Math.hypot(s.x-target.x,s.z-target.z);
        if(d<dist&&target.lit!==false){dist=d;this.lamp=target}
      }
    }
    const dx=(this.lamp?.x??s.x)-s.x,dz=(this.lamp?.z??s.z)-s.z;
    const buzz=this.lamp?outside*(s.night??1)*clamp(1-Math.hypot(dx,dz)/21)**2:0;
    smooth(this.buzzPan.pan,Math.max(-1,Math.min(1,(dx*cs-dz*sn)/9)),.1);
    this.mix('electric',.062*buzz,1140+gust*57,.99,.15);
    this.mix('mains',.079*buzz,255,119.9,.15);
    this.ambient-=elapsed;
    if(this.ambient<=0){
      const angle=rnd(0,6.28),d=indoor?rnd(4,9):rnd(14,38);
      let name=indoor?'creak':coast&&wind<.5?'water':industrial?'pump':s.night>.41?'chirp':'robin';
      if(rain>.4&&!indoor)name='water';
      if(quiet>.14&&snow<.36&&!/darkened|desert|last road/i.test(zone))
        this.play(name,s.x+d*Math.cos(angle),s.z+d*Math.sin(angle),rnd(.12,.39)*(indoor?1:outside),{group:'environment'});
      this.ambient=rnd(4,14)*(forest?.71:1.41);
    }
  }
}
