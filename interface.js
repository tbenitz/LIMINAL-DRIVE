export const $=s=>document.querySelector(s)
export const modes={empty:'The Empty World',night:'Endless Night',calm:'Atmospheric Drive',lost:'Lost in Suburbia',shift:'Night Shift',storm:'Storm Drive',mystery:'Mystery Expedition'}
export const descriptions={empty:'A familiar street. Lights in the windows. Nobody home.',night:'Permanent night, with no required destination.',calm:'No scares or sightings. Bring a playlist and let the road unfold.',lost:'Look for open doors in the repeating neighborhoods.',shift:'Find the three abandoned work sites and inspect their phones.',storm:'Chase a shifting front of rain, fog and snow.',mystery:'A new seed, a different exchange and a new set of clues.'}
export const bindings={forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',hand:'Space',enter:'KeyF',use:'KeyX',lamp:'KeyL',bright:'KeyJ',horn:'KeyH',signalL:'KeyQ',signalR:'KeyE',hazard:'KeyZ',pilot:'KeyP',recover:'KeyR',camera:'KeyC',map:'KeyM',radio:'KeyB',next:'KeyN',photo:'KeyV',hud:'KeyU',run:'ShiftLeft',crouch:'KeyT',journal:'KeyG',pause:'Escape'}
const keyLabels='Accelerate / walk|Brake / reverse|Left|Right|Handbrake / jump|Enter / leave vehicle|Inspect / interact|Lights / flashlight|High beams|Horn|Left indicator|Right indicator|Hazards|Autopilot|Recover on road|Camera|Map|Radio|Next track|Photo mode|Hide HUD|Run|Crouch|Journal|Pause'.split('|')
export const presets={
 Low:[.66,0,.52,.31,115,.64,.42,3,false,0,2],
 Medium:[.85,1,1,.72,146,.88,.75,5,true,.17,4],
 High:[1,2,1.1,.9,185,1.08,.94,5,true,.21,8],
 Ultra:[1.25,3,1.25,1,225,1.35,1,5,true,.24,12],
 '4K Cinematic':[1,4,1.4,1,275,1.83,1,5,true,.25,16]
}
export function quality(p,name){
 p.preset=name
 const keys=['scale','shadows','reflections','particles','draw','detail','plants','lights','aa','glow','sampling']
 keys.forEach((key,i)=>p[key]=presets[name][i])
 p.adaptive=name!=='4K Cinematic'
 return p
}
export const defaults=quality({weather:'auto',flow:true,fov:65,sensitivity:1,flashlight:1,exposure:1,blur:0,halos:1,autoMode:'scenic',horror:2,anomalies:1,figures:1,jumps:1,jumpVolume:.58,rearrange:true,interference:false,darkness:1,haze:1,music:.49,engine:.68,weatherVolume:.63,environment:.65,steps:.82,horrorVolume:.57,uiVolume:.55,speed:true,compass:true,condition:true,track:true,objective:true,mini:false,map:true,tips:true,keys:bindings},'Medium')
export const pretty=k=>k.replace('Key','').replace('Digit','').replace('ControlLeft','Ctrl').replace('ShiftLeft','Shift').replace('Arrow','')
export const weather={auto:'Automatic',clear:'Clear',overcast:'Overcast',rain:'Light rain',downpour:'Heavy rain',thunder:'Thunderstorm',mist:'Mist',fog:'Dense fog',wind:'Wind',moon:'Moonlit night',snow:'Snow',blizzard:'Blizzard'}
const tabs=['Drive','Graphics','Atmosphere','Audio','HUD','Controls']
export const autoModes={scenic:'Scenic cruise',normal:'Normal',slow:'Slow night drive',random:'Random exploration',destination:'Map destination'}
export function options(values){return Object.entries(values).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}
export function button(host,label,act,cls=''){
 let b=document.createElement('button');b.textContent=label;b.className=cls;b.onclick=act;host.appendChild(b);return b
}
export function slider(host,p,key,name,lo=0,hi=1,step=.01,fn=()=>{}){
 const el=document.createElement('label');el.textContent=name
 const input=document.createElement('input'),out=document.createElement('output')
 Object.assign(input,{type:'range',min:lo,max:hi,step,value:p[key]})
 input.oninput=()=>{p[key]=+input.value;out.value=input.value;fn(p[key])};out.value=p[key]
 el.append(input,out);host.append(el)
}
export class Menu{
 constructor(game){
  this.game=game;this.body=$('main');this.radio=game.sound.radio
  this.radio.onchange=()=>{if(this.tab==='Radio')this.radioPage()}
  $('#back').onclick=()=>game.close()
  $('#shade').onmousedown=e=>{if(e.target===$('#shade'))game.close()}
 }
 base(name,tab){
  this.tab=tab;this.bind='';$('#shade').hidden=false;$('h2').textContent=name
  $('nav').replaceChildren();this.body.replaceChildren();this.body.scrollTop=0
 }
 txt(t,cls=''){let p=document.createElement('p');p.textContent=t;p.className=cls;this.body.append(p);return p}
 actions(){const el=document.createElement('div');el.className='actions';this.body.append(el);return el}
 settings(tab='Drive'){
  const g=this.game,s=g.s,p=s.settings,h=this.body
  this.base(g.title?'Settings':'Paused',tab)
  for(let t of tabs)button($('nav'),t,()=>this.settings(t),tab===t?'on':'')
  const slide=(...a)=>slider(h,p,...a)
  const line=(key,label,values,fn)=>{let el=document.createElement('label');el.textContent=label
   let c=document.createElement(values?'select':'input')
   if(values){c.innerHTML=options(values);c.value=p[key]}
   else{c.type='checkbox';c.checked=p[key]}
   c.onchange=()=>{p[key]=values?c.value:c.checked;fn?.(p[key])};el.append(c);h.append(el);return c}
  switch(tab){
   case 'Drive':{
    if(!g.title){
     let a=this.actions()
     button(a,'Resume',()=>g.close(),'selected')
     button(a,'Journal',()=>g.journal())
     button(a,'Radio',()=>g.open('Radio'))
     if(p.map)button(a,'Map',()=>g.open('Map'))
     button(a,'Photo mode',()=>g.photoMode())
     button(a,'Save & quit',()=>g.quit())
    }
    line('autoMode','Autopilot',autoModes,()=>g.cancelPilot())
    line('weather','Weather',weather,w=>{if(w==='moon')s.hour=23})
    if(!g.title&&s.mode!=='night')slider(h,s,'hour','Hour of day',0,23.99,.01,()=>{if(p.weather==='moon'){p.weather='clear';this.settings(tab)}})
    line('flow','Passage of time')
    slide('fov','Field of view',42,95,1);slide('sensitivity','Look speed',.2,2.8,.1)
    slide('flashlight','Flashlight power',.3,2,.1)
    if(s.mode==='night')this.txt('Endless Night keeps the sky dark throughout the clock cycle.','label')
    this.txt('On foot, click to look around or drag the view. Use the arrow keys to look without a mouse. Press Escape to release the pointer. Windshield views sit just ahead of the exterior model.','')
    this.txt('Progress saves on this device. Starting a new journey replaces the current autosave.','label')
    let a=this.actions()
    button(a,'Credits',()=>this.credits())
    button(a,document.fullscreenElement?'Windowed':'Fullscreen',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();this.settings(tab)}catch{g.notify('Fullscreen unavailable')}})
    break}
   case 'Graphics':{
    line('preset','Quality',Object.fromEntries(Object.keys(presets).map(v=>[v,v])),v=>{quality(p,v);g.quality();this.settings(tab)})
    line('adaptive','Adaptive resolution')
    if(p.preset!=='4K Cinematic')slide('scale','Resolution scale',.48,1.65,.01,()=>g.quality())
    else this.txt('16∶9 preview up to 1080p. In Photo mode both save buttons render 3840 × 2160. Texture detail is limited by the source.','label')
    slide('sampling','Texture filtering',1,16,1,()=>g.quality());slide('shadows','Shadow quality',0,4,1)
    slide('reflections','Reflections',0,1.6,.05);slide('exposure','Exposure',.45,2,.05);slide('glow','Lens glow',0,.45,.01)
    slide('halos','Light scattering',0,1.6,.1);slide('lights','Active local lights',1,5,1)
    slide('draw','Draw distance (m)',100,290,5);slide('plants','Vegetation density',.24,1,.02)
    slide('detail','Model & interior detail',.5,2,.1);slide('particles','Weather particles',0,1,.02)
    line('aa','Edge smoothing');slide('blur','Motion blur',0,1,.02)
    this.txt('Medium uses adaptive resolution. Lower the draw distance and shadows first if driving feels slow.','label')
    break}
   case 'Atmosphere':{
    if(s.mode!=='calm'||g.title){
     line('horror','Intensity',{0:'Peaceful',1:'Atmospheric',2:'Psychological',3:'Unsettling'},v=>{p.horror=+v})
     slide('anomalies','Event frequency',0,2,.1);slide('figures','Distant figures',0,2,.1);slide('jumps','Startle frequency',0,2,.1);slide('jumpVolume','Startle volume')
     line('rearrange','Changes behind you');line('interference','Radio interruptions')
    }else this.txt('Atmospheric Drive is always peaceful.')
    slide('darkness','Darkness',.55,1.65,.05);slide('haze','Fog density',0,1.8,.05)
    break}
   case 'Audio':{
    for(let [k,v] of Object.entries({music:'Music',engine:'Engine',environment:'Environment',weatherVolume:'Weather',steps:'Footsteps',horrorVolume:'Anomalies',uiVolume:'Interface'}))slide(k,v,0,1,.01,()=>this.radio.volume=p.music)
    button(this.actions(),'Open radio',()=>g.open('Radio'));break}
   case 'HUD':{
    for(let [k,v] of Object.entries({speed:'Speed',compass:'Compass',condition:'Vehicle condition',track:'Music title',objective:'Current clue',map:'Navigation map',mini:'Small map',tips:'Driving tips'}))line(k,v)
    break}
   case 'Controls':{
    this.txt('Select a binding, then press a key. Duplicate bindings swap places. A gamepad uses the left stick, triggers, A for handbrake or jump, Y for vehicles and X to inspect.')
    Object.keys(bindings).forEach((k,i)=>{
     let el=document.createElement('div');el.className='row';el.textContent=keyLabels[i]
     button(el,pretty(p.keys[k]),()=>{this.bind=k;el.querySelector('button').textContent='Press a key'},'bind')
     h.append(el)
    })
    button(this.actions(),'Reset bindings',()=>{p.keys={...bindings};this.settings(tab)})
   }
  }
 }
 credits(){
  this.base('Credits','Credits')
  this.txt('The streets, weather, sound design and story were created for LIMINAL DRIVE. Buildings, vehicles, props and scanned landscapes come from four collections maintained by tbenitz.')
  for(let name of ['Game-Assets','Photoreal-Nature-3D','Photoreal-Terrain-PBR','Photoreal-Skies-HDRI']){
   let a=document.createElement('a');a.href='https://github.com/tbenitz/'+name;a.target='_blank';a.textContent=name;this.txt('').append(a)
  }
  this.txt('Original models by Mint and contributors. Scans and skies by Poly Haven artists. Three.js and meshoptimizer power the renderer.')
  let a=document.createElement('a');a.href='CREDITS.md';a.target='_blank';a.textContent='Full credits & licenses';this.body.append(a)
 }
 map(){
  const g=this.game,s=g.s
  this.base('Explored roads','Map')
  const canvas=document.createElement('canvas');canvas.id='atlas';this.body.append(canvas)
  const paint=()=>{
   let w=canvas.clientWidth,h=Math.min(w*.63,innerHeight*.48)
   canvas.style.height=h+'px';canvas.width=Math.round(w*1.5);canvas.height=Math.round(h*1.5)
   g.atlas.draw(canvas,s,g.scenery,g.zoom)
  }
  paint()
  canvas.onclick=e=>{
   let pos=g.atlas.select(canvas,e,s,g.zoom)
   if(pos){s.dest=pos;s.settings.autoMode='destination';g.cancelPilot();g.atlas.update(s,g.scenery);this.map()}
  }
  slider(this.body,g,'zoom','Zoom',.12,4,.01,paint)
  this.txt('Click a discovered road to set a destination.','label')
  let a=this.actions()
  if(s.dest&&!s.foot)button(a,'Drive there',()=>{g.close();g.togglePilot()},'selected')
  if(s.dest)button(a,'Clear route',()=>{g.cancelPilot();s.dest=null;s.settings.autoMode='scenic';this.map()})
  button(a,'Close map',()=>g.close())
 }
 radioPage(){
  const r=this.radio,a=r.audio,scroll=this.body.scrollTop
  this.base('Local radio','Radio')
  let top=this.actions()
  for(let folder of [false,true]){
   const i=document.createElement('input');i.type='file';i.accept='audio/*';i.multiple=true
   if(folder)i.setAttribute('webkitdirectory','')
   i.onchange=async()=>{await r.add(i.files);if(this.tab==='Radio')this.radioPage()}
   button(top,folder?'Add folder':'Add music',()=>i.click())
  }
  button(top,'Clear playlist',()=>r.clear())
  this.txt(r.error||r.title||'Choose music from your device. Playback and storage stay in this browser.','story')
  let seek={at:a.currentTime||0};slider(this.body,seek,'at','Seek',0,a.duration||1,.1,v=>{if(a.duration)a.currentTime=v})
  let input=this.body.querySelector('input')
  a.ontimeupdate=()=>{if(!input.isConnected)return;input.max=a.duration||1;input.value=a.currentTime;input.nextSibling.value=Math.floor(a.currentTime/60)+'m '+Math.floor(a.currentTime%60)+'s'}
  slider(this.body,this.game.s.settings,'music','Volume',0,1,.01,v=>r.volume=v)
  if(r.tracks.length){
   let bar=this.actions()
   button(bar,'Previous',()=>r.prev());button(bar,a.paused?'Play':'Pause',()=>r.toggle(),'selected');button(bar,'Next',()=>r.next())
   button(bar,'Shuffle',()=>r.shuffle=!r.shuffle,r.shuffle?'selected':'')
   button(bar,'Repeat',()=>r.repeat=!r.repeat,r.repeat?'selected':'')
   let playlist=document.createElement('div');playlist.id='playlist';this.body.append(playlist)
   r.tracks.forEach((name,i)=>button(playlist,(i+1)+'   '+name,()=>r.select(i),r.index===i?'accent':''))
  }
  this.body.scrollTop=scroll
 }
}
