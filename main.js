import * as T from 'three'
import {View,clamp,mix} from './environment.js'
import {Scenery,distance,glb} from './scenery.js'
import {VEHICLES,createCar,drive,recover,resetPilot,pilot} from './vehicle.js'
import {Sound} from './audio.js'
import {Director} from './director.js'
import {Atlas} from './atlas.js'
import {Tracks} from './tracks.js'
import {Menu,$,options,modes,descriptions,defaults,autoModes,bindings,pretty,button,slider} from './interface.js'
import {storage} from './save.js'
import {hint,journal,interact,nearby,discovery} from './mystery.js'
const V=T.Vector3,PI=Math.PI,cos=Math.cos,sin=Math.sin
const cameras=['Chase','Windshield · driver','Windshield · passenger','Close chase','High chase','Hood','Bumper','Side tracking','Orbit','Drone']
const bearing=y=>['N','NW','W','SW','S','SE','E','NE'][((Math.round(y*4/PI)%8)+8)%8]
const timeString=h=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor(h%1*60)).padStart(2,'0')
function fresh(settings){
 return {x:2,y:.061,z:0,yaw:0,pitch:0,roll:0,vehicle:1,speed:0,gear:1,steer:0,lights:1,condition:100,rpm:770,signal:0,foot:false,torch:false,seed:1717,mode:'empty',settings,time:0,hour:19.84,distance:0,taken:{},abandoned:[],log:[],changes:{},outages:{},inspected:{},work:0,zone:'Endless Suburbia',region:0,grounded:true,cam:0,walkSpeed:0}
}
function handleError(e){
 console.error(e);$('#fatal').hidden=false
 $('#fatal').textContent='The road could not load. Check that hardware acceleration and WebGL 2 are enabled in Chrome, then reload. '+(e.message||e)
}
class Game{
 constructor(){
  this.canvas=$('#world');this.view=new View(this.canvas);this.scenery=new Scenery(this.view)
  this.sound=new Sound();this.tracks=new Tracks(this.view.scene);this.menu=new Menu(this)
  this.title=true;this.paused=false;this.keys=new Set();this.zoom=1.52;this.reel=[];this.looking=0;this.up=0;this.recenter=0;this.s=fresh(structuredClone(defaults))
  this.s.targets=t=>this.scenery.targets(t);this.swap=0;this.pad=[];this.dirty=true
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.save();handleError('Graphics context lost. Try Low quality.')})
 }
 async init(){
  const current=await storage('settings').catch(()=>null)
  this.saved=await storage('save').catch(()=>null)
  let p=this.s.settings
  Object.assign(p,current||{});p.keys={...bindings,...p.keys}
  this.sound.radio.volume=p.music
  $('#mode').innerHTML=options(modes);$('#vehicle').innerHTML=options(VEHICLES.map(v=>v.name));$('#vehicle').value=1
  $('#mode').onchange=()=>{$('#notice').textContent=descriptions[$('#mode').value]}
  $('#vehicle').onchange=async()=>{
   if(this.loading)return
   const old=this.s.vehicle
   this.s.vehicle=+$('#vehicle').value
   try{await this.vehicle();this.dirty=true}
   catch{this.s.vehicle=old;$('#vehicle').value=old;$('#notice').textContent='Could not load that vehicle. Try again.'}
  }
  $('#options').onclick=()=>this.open('Drive');$('#manual').onclick=()=>this.open('Controls');$('#library').onclick=()=>this.open('Radio')
  $('#start').onclick=()=>this.start(false);$('#resume').onclick=()=>this.start(true)
  this.input()
  this.scenery.reset(this.s);this.atlas=new Atlas();this.quality()
  await Promise.all([this.vehicle(),this.view.ready])
  this.view.climate(this.s,.01)
  this.camera(0);this.scenery.render(this.s,0)
  let start=performance.now()
  await new Promise(done=>{
   const check=()=>{
    let lib=this.scenery.lib
    $('#start').textContent='Loading '+Math.round(100*lib.loads/Math.max(1,lib.loads+lib.pending+lib.queue.length))+'%'
    if(!lib.pending||performance.now()-start>21000)done()
    else setTimeout(check,150)
   };check()
  })
  this.draw(0);this.refreshTitle();this.waitingAssets=this.scenery.lib.pending>0
  this.last=performance.now();this.running=true;requestAnimationFrame(t=>this.tick(t))
 }
 refreshTitle(){
  $('#resume').hidden=!this.saved;$('#start').textContent=this.saved?'New journey':'Start driving'
  $('#start').disabled=false
  $('#where').textContent=this.saved?'Saved   /   '+this.saved.state.zone:'Endless Suburbia   /   19:50'
  if(this.saved)$('#notice').textContent='Continue your saved drive or start over with a new journey.'
 }
 async vehicle(){
  const ticket=++this.swap,model=await createCar(this.s.vehicle,glb)
  if(ticket!==this.swap){model.dispose();return}
  if(this.car){this.view.scene.remove(this.car.root);this.car.dispose()}
  this.car=model;this.view.scene.add(model.root);this.dirty=true
 }
 quality(){
  let p=this.s.settings,v=this.view
  v.scale=1
  for(let t of v.maps){t.anisotropy=Math.min(v.r.capabilities.getMaxAnisotropy(),p.sampling);t.needsUpdate=true}
  this.scenery.dirty=true;this.dirty=true
 }
 async start(resuming){
  if(this.loading||!this.running)return
  this.sound.start();this.sound.pause(false)
  this.loading=true
  const save=resuming?this.saved:null
  const p=structuredClone(this.s.settings)
  const previous=this.s
  let s=save?structuredClone(save.state):fresh(p)
  if(save){s.settings=p;s.auto=false}
  else{
   s.vehicle=+$('#vehicle').value;s.mode=$('#mode').value
   if(s.mode==='mystery')s.seed=Math.floor(Math.random()*2147483647)
   if(s.mode==='night'||s.mode==='shift')s.hour=23.25
   if(s.mode==='storm')p.weather='auto'
   if(s.mode==='empty'||s.mode==='mystery'||s.mode==='lost'){
    s.hour=19.42
   }
  }
  try{await glb('cars/'+VEHICLES[s.vehicle].file+'.glb')}
  catch{
   this.s=previous;this.loading=false
   $('#notice').textContent='Vehicle download interrupted. Retry or select another car.';return
  }
  this.s=s;s.targets=t=>this.scenery.targets(t)
  this.atlas=new Atlas(save?.atlas);this.director=new Director(this.sound,save?.director)
  this.event=null;this.scenery.sight=null;this.reel=[]
  this.scenery.reset(s);this.tracks.reset()
  this.atlas.update(s,this.scenery)
  await this.vehicle()
  this.view.climate(s,.01);this.view.scale=1;this.title=false;this.loading=false
  this.keys.clear();this.looking=this.up=0;this.lastSave=this.mapTime=this.lastMini=0;this.adapt=0;this.frames=0
  this.eye=1.65;this.jump=0;this.vy=0;this.stride=0;this.snap=true
  $('#title').hidden=true;$('#hud').hidden=false;this.canvas.style.cursor='grab'
  this.last=performance.now();this.notify(modes[s.mode]);this.save()
 }
 async quit(){
  this.save()
  this.close();this.sound.pause(true);this.sound.hush();this.title=true;this.scenery.sight=null
  this.s=fresh(this.s.settings);this.s.vehicle=+$('#vehicle').value;this.s.targets=t=>this.scenery.targets(t)
  this.scenery.reset(this.s);this.view.climate(this.s,.01)
  this.event=null;this.tracks.reset();await this.vehicle()
  $('#title').hidden=false;$('#hud').hidden=true;this.refreshTitle();this.dirty=true
 }
 save(){
  if(this.title||this.loading||!this.director)return
  if(this.capturing)return
  const {targets,...state}=this.s
  this.saved={state:structuredClone(state),director:this.director.save(),atlas:this.atlas.save()}
  storage('save',this.saved).catch(()=>this.notify('Autosave unavailable · browser storage full or disabled'))
  storage('settings',state.settings).catch(()=>{})
  this.lastSave=this.s.time
 }
 open(tab){
  if(tab==='Map'&&!this.s.settings.map)return
  document.exitPointerLock?.();this.drag=false;this.paused=true;this.keys.clear();this.sound.pause(true)
  $('#hud').hidden=true
  if(tab==='Map'){this.atlas.update(this.s,this.scenery);this.menu.map()}
  else if(tab==='Radio')this.menu.radioPage()
  else if(tab==='Journal'||tab==='Line'||tab==='Detail')this.menu.base(tab,tab)
  else this.menu.settings(tab)
 }
 close(){
  if(this.photo){this.photo=null;$('#photo').hidden=true;this.snap=true;this.view.screen.uniforms.dof.value=0;this.quality()}
  this.menu.tab='';this.menu.bind='';$('#shade').hidden=true;$('#hud').hidden=this.title||!!this.hide
  this.paused=false;this.keys.clear();this.last=performance.now();this.dirty=true
  if(!this.title){this.sound.pause(false);this.save()}else{this.view.climate(this.s,18);this.scenery.dirty=true}
  storage('settings',this.s.settings).catch(()=>{})
 }
 notify(t,d=3){
  $('#toast').textContent=t;this.until=this.s.time+d
 }
 cancelPilot(){this.s.auto=false;resetPilot(this.s)}
 togglePilot(){
  let s=this.s
  if(s.foot)return
  resetPilot(s)
  if(!s.auto&&s.settings.autoMode==='destination'&&!s.dest){if(s.settings.map)this.open('Map');else this.notify('Enable the navigation map first');return}
  s.auto=!s.auto;this.notify(s.auto?autoModes[s.settings.autoMode]+' · manual input takes over':'Manual driving')
 }
 journal(){journal(this)}
 input(){
  window.addEventListener('keydown',e=>{
   const k=e.code,bind=this.menu.bind,p=this.s.settings
   if(bind){
    e.preventDefault()
    const old=Object.keys(p.keys).find(a=>p.keys[a]===k);if(old)p.keys[old]=p.keys[bind]
    p.keys[bind]=k;this.menu.settings('Controls');return
   }
   if(this.paused&&!this.photo){
    if(!e.repeat&&(k==='Escape'||k===p.keys.pause||(this.menu.tab==='Map'&&k===p.keys.map)||(this.menu.tab==='Radio'&&k===p.keys.radio)||(this.menu.tab==='Journal'&&k===p.keys.journal))){e.preventDefault();this.close()}
    return
   }
   if(this.title||this.loading||this.capturing||e.altKey||e.metaKey)return
   this.keys.add(k)
   let act=Object.keys(p.keys).find(a=>p.keys[a]===k)
   if(k.startsWith('Arrow')||act)e.preventDefault()
   if(e.repeat)return
   if(this.photo){
    if(act==='photo'||act==='pause'||k==='Escape')this.close()
    else if(act==='hud')$('#photo').hidden=!$('#photo').hidden
    return
   }
   if(act)this.action(act)
  })
  window.addEventListener('keyup',e=>this.keys.delete(e.code))
  window.addEventListener('blur',()=>{this.keys.clear();this.drag=false})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!this.title){this.save();if(!this.paused)this.open('Drive')}})
  window.addEventListener('pagehide',()=>this.save())
  window.addEventListener('resize',()=>{this.dirty=true;if(this.menu.tab==='Map')this.menu.map()})
  this.canvas.onpointerdown=e=>{
   if(this.title||this.paused&&!this.photo)return
   this.drag=true
   if(this.s.foot&&!this.photo&&e.pointerType==='mouse'&&!document.pointerLockElement){
    try{this.canvas.requestPointerLock()?.catch(()=>{})}catch{}
   }
  }
  window.addEventListener('pointerup',()=>this.drag=false)
  window.addEventListener('mousemove',e=>{
   if(!this.title&&!this.capturing&&(!this.paused||this.photo)&&(document.pointerLockElement===this.canvas||this.drag))
    this.look(-e.movementX*.003,-e.movementY*.003)
  })
  this.canvas.onwheel=e=>{this.orbit=clamp((this.orbit||6)+e.deltaY*.01,2.4,24)}
 }
 look(dx,dy){
  let s=this.s,n=s.settings.sensitivity
  if(this.photo){
   this.photo.euler.y+=dx*n;this.photo.euler.x=clamp(this.photo.euler.x+dy*n,-1.53,1.53)
  }else{
   if(s.foot)s.yaw+=dx*n;else this.looking+=dx*n
   this.up=clamp(this.up+dy*n,-1.34,1.32);this.recenter=1.9
  }
 }
 action(act){
  const s=this.s
  switch(act){
   case 'pause':this.open('Drive');break
   case 'map':this.open('Map');break
   case 'radio':this.open('Radio');break
   case 'journal':this.journal();break
   case 'next':if(this.sound.radio.tracks.length)this.sound.radio.next();else this.open('Radio');break
   case 'photo':this.photoMode();break
   case 'hud':this.hide=!this.hide;$('#hud').hidden=this.hide;break
   case 'enter':this.enter();break
   case 'hand':if(s.foot&&s.grounded){this.vy=4.1;s.grounded=false}break
   case 'use':if(s.foot)interact(this);break
   case 'recover':if(s.foot)this.enter(true);else{this.cancelPilot();recover(s,this.scenery.world);this.snap=true;this.notify('Returned to the road')}break
   case 'lamp':if(s.foot)s.torch=!s.torch;else s.lights=+!s.lights;this.sound.play('switch');break
   case 'bright':if(!s.foot){s.lights=s.lights===2?1:2;this.notify(s.lights===2?'High beams':'Low beams')}break
   case 'horn':if(!s.foot)this.sound.play('horn');break
   case 'signalL':case 'signalR':case 'hazard':if(!s.foot){
    let signal=act==='signalL'?-1:act==='signalR'?1:2;s.signal=s.signal===signal?0:signal
   }break
   case 'camera':if(!s.foot){s.cam=(s.cam+1)%cameras.length;this.looking=this.up=0;this.snap=true;this.notify(cameras[s.cam],1.9)}break
   case 'pilot':this.togglePilot();break
  }
 }
 closestCar(){
  let s=this.s
  return [s.park,...this.scenery.cars,...s.abandoned].filter(o=>o&&!s.taken[o.id]&&distance(s,o)<Math.max(3.4,VEHICLES[o.vehicle].length*.61)).sort((a,b)=>distance(s,a)-distance(s,b))[0]
 }
 async enter(force=false){
  const s=this.s,a=this.scenery,w=a.world
  if(this.switching||this.capturing)return
  this.cancelPilot()
  if(!s.foot){
   if(Math.abs(s.speed)>2)return this.notify('Brake to a stop before getting out')
   const spec=VEHICLES[s.vehicle]
   let p
   for(let h of [0,.8,-.8,1.5,-1.5])for(let side of [-1,1]){
    if(p)continue
    let off=side*(spec.width*.5+.75)
    let x=s.x+cos(s.yaw)*off+sin(s.yaw)*h,z=s.z-sin(s.yaw)*off+cos(s.yaw)*h
    if(!w.collide(x,z,.35))p={x,y:w.height(x,z),z}
   }
   if(!p)return this.notify('Both doors are blocked. Move the vehicle.')
   const {x,y,z,yaw,pitch,roll,vehicle,condition,lights,signal}=s
   s.park={x,y,z,yaw,pitch,roll,vehicle,condition,lights,signal,speed:0,id:'own-'+Math.trunc(s.time*100)}
   Object.assign(s,p,{foot:true,speed:0,walkSpeed:0,grounded:true,indoor:false});s.yaw+=this.looking
  }else{
   let car=force?s.park:this.closestCar()
   if(!car)return this.notify('Stand next to a vehicle or recover your own')
   if(car!==s.park){
    this.switching=true
    try{
     await glb('cars/'+VEHICLES[car.vehicle].file+'.glb')
     s.abandoned=s.abandoned.filter(o=>o!==car)
     s.abandoned.push(s.park)
     if(s.abandoned.length>40)s.abandoned.shift()
     if(car.key)s.taken[car.id]=true
     s.vehicle=car.vehicle
     await this.vehicle()
    }catch{this.notify('Vehicle unavailable. Try again.');return}finally{this.switching=false}
   }
   Object.assign(s,{x:car.x,y:car.y,z:car.z,yaw:car.yaw,roll:car.roll||0,pitch:car.pitch||0,foot:false,condition:car.condition??100,park:null,lights:car.lights??1,signal:car.signal||0,indoor:false,speed:0,lateral:0,yawRate:0,steer:0,ride:car.y,rideVel:0,walkSpeed:0,torch:false})
   document.exitPointerLock?.()
   if(force)recover(s,w)
  }
  this.reel=[];this.sound.play('door');this.jump=this.vy=this.looking=this.up=0;this.snap=true;this.save()
 }
 returnHome(){
  const s=this.s;this.cancelPilot()
  Object.assign(s,{x:2,y:.064,z:0,yaw:0,pitch:0,roll:0,foot:false,park:null,indoor:false,speed:0,cam:0,lights:1,ride:.04,hour:19.84,lateral:0,yawRate:0})
  this.reel=[];this.scenery.reset(s);this.snap=true;this.looking=this.up=0
 }
 walk(s,w,dt,pad){
  const down=name=>this.keys.has(s.settings.keys[name])
  let x=(+down('right')-down('left'))+pad.stick,z=(+down('back')-down('forward'))+pad.move
  let speed=(down('crouch')?1.25:down('run')?5.6:2.55)/Math.max(1,Math.hypot(x,z))
  s.walkSpeed=Math.hypot(x,z)*speed
  this.stride+=s.walkSpeed*dt*2.9;this.eye=mix(this.eye,down('crouch')?1.08:1.63,1-Math.exp(-dt*10))
  this.vy-=dt*10.3;this.jump=Math.max(0,this.jump+dt*this.vy);s.grounded=!this.jump;if(s.grounded)this.vy=0
  let i=Math.max(1,Math.ceil(dt*s.walkSpeed/.14))
  while(i--){
   let step=dt*speed/Math.max(1,Math.ceil(dt*s.walkSpeed/.14))
   let xx=s.x+(cos(s.yaw)*x+sin(s.yaw)*z)*step,zz=s.z+(-sin(s.yaw)*x+cos(s.yaw)*z)*step
   let hit=w.collide(xx,zz,.31)
   if(hit){xx=hit.x;zz=hit.z}
   let pushed=this.scenery.box(xx,zz,.31,s.park,VEHICLES[s.vehicle].width,VEHICLES[s.vehicle].length)
   if(pushed){xx=pushed.x;zz=pushed.z}
   if(w.surface(xx,zz)!=='water'&&w.height(xx,zz)-s.y<.42+this.jump){s.x=xx;s.z=zz}
  }
  this.room=this.scenery.rooms.find(o=>o.room.contains(s.x,s.z))
  s.indoor=!!this.room
  s.y=mix(s.y,this.room?this.room.y+.065:w.height(s.x,s.z),1-Math.exp(-dt*32))
 }
 controller(){
  try{return navigator.getGamepads?.()[0]||null}catch{return null}
 }
 gamepad(){
  const pad=this.controller(),axis=i=>Math.abs(pad?.axes[i])>.14?pad.axes[i]:0
  const b=i=>pad?.buttons[i]?.value||0
  if(pad)for(let [i,act] of [[0,'hand'],[2,'use'],[3,'enter'],[4,'camera'],[5,'pilot'],[9,'pause']]){
   if(b(i)&&!this.pad[i])this.action(act);this.pad[i]=b(i)
  }
  return {stick:axis(0),move:axis(1),look:axis(2),tilt:axis(3),gas:b(7),brake:b(6),hand:b(0)}
 }
 step(dt){
  const s=this.s,p=s.settings,a=this.scenery,w=a.world,down=name=>+this.keys.has(p.keys[name])
  s.time+=dt;w.time=s.time
  if(p.flow)s.hour=(s.hour+dt/125)%24
  let pad=this.gamepad(),k=this.keys
  const dx=(+k.has('ArrowLeft')-k.has('ArrowRight')-pad.look)*dt*1.8,dy=(+k.has('ArrowUp')-k.has('ArrowDown')-pad.tilt)*dt*1.42
  if(dx||dy)this.look(dx,dy)
  if(s.foot)this.walk(s,w,dt,pad)
  else{
   const input={gas:Math.max(down('forward'),pad.gas),brake:Math.max(down('back'),pad.brake),steer:clamp(down('left')-down('right')-pad.stick,-1,1),hand:down('hand')||pad.hand}
   if(s.auto&&(input.gas||input.brake||input.steer||input.hand))this.cancelPilot()
   const action=s.auto?pilot(s,w,p.autoMode,s.dest,dt):input
   drive(s,action,w,dt)
   const last=this.reel.at(-1)
   if(!last||s.time-last.time>.072){
    if(last&&distance(s,last)>9)this.reel=[]
    const {time,x,y,z,yaw,pitch,roll,steer,speed,heave,lean,sway,vehicle,signal,lights,braking,gear}=s
    this.reel.push({time,x,y,z,yaw,pitch,roll,steer,speed,heave,lean,sway,vehicle,signal,lights,braking,gear})
    while(this.reel.length>128||distance(this.reel[0],s)>93)this.reel.shift()
   }
   if(s.arrived){this.cancelPilot();s.dest=null;p.autoMode='scenic';this.notify('Destination reached')}
  }
  const region=w.region(s.x,s.z)
  if(s.zone!==region.name){this.notify(region.name);s.zone=region.name;s.region=region.id}
  s.distance+=(s.foot?s.walkSpeed:Math.abs(s.speed))*dt
  w.update(s.x,s.z,s.yaw,p.draw)
  this.view.climate(s,dt,this.sound);discovery(this)
  s.surface=s.indoor?(this.room.type==='house'?'wood':this.room.type==='office'?'carpet':'concrete'):s.snow>.32?'snow':w.surface(s.x,s.z)
  s.cabin=!s.foot&&[1,2].includes(s.cam)
  this.event=this.director.update(s,dt);this.sound.update(s,dt)
  this.tracks.update(s,w,dt)
  if(s.time-this.mapTime>.36){this.atlas.update(s,a);this.mapTime=s.time}
  if(s.time-this.lastSave>10)this.save()
  this.hud()
 }
 camera(dt){
  let v=this.view,cam=v.camera,s=this.s,spec=VEHICLES[s.vehicle],p=s.settings
  let setFov=n=>{if(cam.fov!==n){cam.fov=n;cam.updateProjectionMatrix()}}
  if(this.photo){
   let ph=this.photo,keys=this.keys
   setFov(ph.fov);cam.rotation.copy(ph.euler)
   let d=dt*(keys.has('ShiftLeft')?12:3.4),down=k=>+keys.has(p.keys[k])
   cam.translateZ((down('back')-down('forward'))*d);cam.translateX((down('right')-down('left'))*d)
   cam.position.y+=(down('signalR')-down('signalL'))*d
   let u=v.screen.uniforms;u.focus.value=ph.focus;u.dof.value=ph.dof;u.exposure.value=ph.exposure
   return
  }
  if(this.title){
   const l=spec.length
   setFov(61);cam.position.set(2-l*.76,1.16,l*1.23);cam.lookAt(2-l*.28,1.63,-7)
   return
  }
  setFov(p.fov)
  if(s.foot){
   cam.position.set(s.x,s.y+this.eye+this.jump+(s.walkSpeed&&s.grounded?.029*sin(this.stride*2):0),s.z)
   cam.rotation.set(this.up,s.yaw,0,'YXZ')
  }else{
   const i=s.cam,L=spec.length,H=spec.height,c=s.yaw
   if(!this.drag&&i!==8&&(this.recenter-=dt)<0){this.looking*=Math.exp(-dt*3);this.up*=Math.exp(-dt*3)}
   if([1,2,5,6].includes(i)){
    let driver=i<=2,offset=new V(driver?spec.width*(i===1?-.21:.21):0,driver?H*.94:i===5?H*.68:.46,driver?-L*.291:i===5?-L*.47:-L*.52)
    offset.applyEuler(new T.Euler(s.pitch,c,s.roll,'YXZ'));cam.position.copy(offset).add(new V(s.x,s.y,s.z))
    cam.rotation.set(this.up+s.pitch*.74-(driver?.058:.035),c+this.looking,s.roll*.5,'YXZ')
   }else{
    let target=new V(s.x,s.y+H*.58,s.z),y=c+this.looking+(i===7?1.36:i===9?sin(s.time*.12)*1.8:0)
    let len=i===3?L*.93:i===4?L*1.9:i===8?this.orbit||L*1.48:i===9?L*3.4:i===7?L*1.6:L*.68+3.85
    let height=(i===4?5.7:i===9?11+3*sin(s.time*.21):i===3?.92:i===7?.82:1.86)+this.up*len
    let desired=new V(s.x+sin(y)*len,target.y+height,s.z+cos(y)*len),w=this.scenery.world
    desired.y=Math.max(w.height(desired.x,desired.z)+.49,desired.y)
    if(i!==9)for(let j=1;j<=12;j++){
     let pt=target.clone().lerp(desired,j/12)
     if(w.collide(pt.x,pt.z,.19)){desired.lerp(target,1-(j-1)/12);break}
    }
    let smooth=this.snap||this.drag?1:1-Math.exp(-dt*(i===9?4.8:14))
    cam.position.lerp(desired,smooth);cam.position.y=Math.max(cam.position.y,w.height(cam.position.x,cam.position.z)+.34)
    target.y+=.15;target.x-=sin(c)*.95;target.z-=cos(c)*.95
    cam.lookAt(target)
   }
  }
  this.snap=false
  let dir=cam.getWorldDirection(new V());s.viewYaw=Math.atan2(-dir.x,-dir.z)
 }
 replay(dt){
  const ph=this.photo,frames=this.reel
  if(!ph?.playing||!frames.length)return null
  const end=frames.at(-1).time,start=frames[0].time
  ph.play+=dt*.72
  if(ph.play>end)ph.play=start
  let n=1
  while(n<frames.length-1&&frames[n].time<ph.play)n++
  const a=frames[n-1],b=frames[n],u=clamp((ph.play-a.time)/(b.time-a.time))
  const cur={...a}
  for(let k of ['x','y','z','pitch','roll','steer','speed','lean','sway','heave'])cur[k]=mix(a[k]||0,b[k]||0,u)
  const delta=b.yaw-a.yaw
  cur.yaw=a.yaw+u*Math.atan2(sin(delta),cos(delta))
  let cam=this.view.camera,orbit=cur.yaw+.6*sin((ph.play-start)*.5)+.36
  const target=new V(cur.x,cur.y+1.12,cur.z),path=new V(sin(orbit)*8,1.45+1.5*sin((ph.play-start)*.39),cos(orbit)*8)
  cam.position.copy(target).add(path);cam.position.y=Math.max(cam.position.y,this.scenery.world.height(cam.position.x,cam.position.z)+.5)
  cam.lookAt(target);ph.euler.setFromQuaternion(cam.quaternion,'YXZ')
  return cur
 }
 draw(dt){
  let v=this.view,s=this.s,car=s.foot?s.park:s,p=s.settings,cinema=!this.title&&p.preset==='4K Cinematic'
  v.resize(p,cinema);this.camera(dt)
  const replay=this.replay(dt)
  if(replay)car=replay
  if(this.photo)this.scenery.dirty=true
  this.car.root.position.set(car.x,car.y,car.z);this.car.root.rotation.set(car.pitch||0,car.yaw,car.roll||0,'YXZ')
  this.car.root.visible=!!replay||this.title||s.foot||![1,2,6].includes(s.cam)||!!this.photo&&distance(v.camera.position,s)>VEHICLES[s.vehicle].length*.55
  this.car.animate(car,this.photo?(replay?dt*.72:0):dt,replay?.time??s.time)
  v.update(s,this.photo?0:dt,car,this.photo?false:s.cabin)
  this.scenery.render(s,dt,this.event);v.render()
  this.dirty=false
 }
 hud(){
  if(this.hide)return
  let s=this.s,p=s.settings,K=a=>'<kbd>'+pretty(p.keys[a])+'</kbd>',track=this.sound.radio
  let mph=!s.foot&&p.speed?Math.round(Math.abs(s.speed)*2.23694)+'<small>MPH</small>':''
  if(mph!==this.mph){this.mph=mph;$('#speed').innerHTML=mph}
  $('#condition').textContent=s.foot?'':(s.auto?'AUTO  ·  ':'')+(s.signal===-1?'◀ ':s.signal===1?'▶ ':s.signal===2?'◀ ▶ ':'')+(p.condition?(s.gear<0?'R':'D'+s.gear)+'  /  '+Math.round(s.condition)+'%':'')
  $('#north').textContent=p.compass?bearing(s.viewYaw||s.yaw)+'  ·  '+s.zone+'  ·  '+timeString(s.hour):''
  $('#clue').textContent=p.objective?hint(s):''
  $('#track').textContent=p.track&&!track.audio.paused?'♫   '+track.title:''
  if(s.time>=this.until)$('#toast').textContent=''
  let help=''
  if(s.foot){
   let item=nearby(s,this.scenery)
   if(item)help=K('use')+' '+item.label
   else if(this.closestCar())help=K('enter')+' Enter '+VEHICLES[this.closestCar().vehicle].name
   else if(p.tips&&s.indoor)help='Find the desk phone   ·   '+K('lamp')+' Flashlight'
   else if(p.tips&&s.time<60)help='Click to look   ·   '+K('run')+' Run   ·   '+K('lamp')+' Flashlight'
  }else if(p.tips&&s.time<14&&!s.auto)help=K('forward')+' Drive　 '+K('enter')+' Exit　 '+K('pilot')+' Autopilot　 '+K('pause')+' Menu'
  if(this.tip!==help){this.tip=help;$('#hint').innerHTML=help}
  $('#mini').hidden=!(p.map&&p.mini)
  if(p.map&&p.mini&&(!this.lastMini||s.time-this.lastMini>.14)){this.atlas.draw($('#mini'),s,this.scenery,1,true);this.lastMini=s.time}
 }
 photoMode(){
  if(this.title)return
  this.open('Photo');$('#shade').hidden=true;this.menu.tab='Photo'
  const v=this.view,cam=v.camera,h=$('#photo')
  let ph=this.photo={euler:new T.Euler().setFromQuaternion(cam.quaternion,'YXZ'),exposure:v.screen.uniforms.exposure.value,focus:9,dof:0,fov:cam.fov}
  h.hidden=false;h.innerHTML='<small>Drag to look · WASD move · Q/E height · U hide</small>'
  slider(h,ph,'exposure','Exposure',.22,3,.02)
  slider(h,ph,'fov','Field of view',16,94,1)
  slider(h,ph,'focus','Focus (m)',.5,120,.5)
  slider(h,ph,'dof','Aperture',0,1,.01)
  let a=document.createElement('div');a.className='actions';h.append(a)
  if(this.reel.length>4&&!this.s.foot&&this.reel.some(o=>Math.abs(o.speed)>1)){
   let btn=button(a,'Replay',()=>{
    if(this.capturing)return
    ph.playing=!ph.playing;ph.play=this.reel[0].time
    btn.textContent=ph.playing?'Freeze':'Replay'
   })
  }
  button(a,'Save PNG',()=>this.capture(false));button(a,'Save 4K',()=>this.capture(true));button(a,'Exit',()=>{if(!this.capturing)this.close()})
 }
 async capture(high){
  if(this.capturing)return
  this.capturing=true;this.keys.clear()
  const v=this.view,p=this.s.settings,restore={...p},label=$('#photo small'),msg=label.textContent
  const sm=v.r.shadowMap,ph=this.photo
  let canvas=this.canvas,success=false
  try{
   if(high||p.preset==='4K Cinematic'){
    // Overlap tiles so the bloom, anti-aliasing and focus filter agree across boundaries.
    canvas=document.createElement('canvas');canvas.width=3840;canvas.height=2160
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
    Object.assign(p,{shadows:4,detail:1.48,reflections:1.38,plants:1,aa:true,blur:0})
    this.scenery.dirty=true
    sm.autoUpdate=false;sm.needsUpdate=true
    for(let i=0;i<6;i++){
     if(ph!==this.photo)return
     label.textContent='Rendering 4K   '+(i+1)+' / 6'
     await new Promise(done=>requestAnimationFrame(done))
     if(ph!==this.photo)return
     const x=i%3*1280,y=Math.floor(i/3)*1080
     v.tile={x:x-14,y:y-14,w:1308,h:1108}
     this.draw(0)
     ctx.drawImage(this.canvas,14,14,1280,1080,x,y,1280,1080)
     if(v.r.getContext().isContextLost())throw Error('Renderer unavailable')
    }
   }else this.draw(0)
   const blob=await new Promise(done=>canvas.toBlob(done,'image/png'))
   if(!blob)throw Error('Encoding failed')
   const a=document.createElement('a');a.download='Liminal-Drive-'+Date.now()+'.png';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
   success=true
  }catch(err){console.warn(err);label.textContent='Capture failed. Try the standard size.'}
  finally{
   v.tile=null;sm.autoUpdate=true;Object.assign(p,restore);this.scenery.dirty=true;this.capturing=false
   if(success)label.textContent=msg
  }
 }
 tick(t){
  let raw=(t-this.last)/1000,dt=clamp(raw,.001,.0833);this.last=t
  if(this.paused&&!this.title&&!this.capturing){
   const b=this.controller()?.buttons[9]?.pressed
   if(b&&!this.pad[9])this.close()
   this.pad[9]=b
  }
  if(!this.loading&&!this.capturing){
   const v=this.view,s=this.s,p=s.settings
   if(this.photo)this.draw(dt)
   else if(!this.paused&&!this.title){
    this.step(dt);this.draw(dt)
    if(p.adaptive&&!this.paused){
     this.adapt+=raw;this.frames++
     if(this.adapt>1.75){
      let fps=this.frames/this.adapt
      v.scale=clamp(v.scale+(fps<26?-.11:fps>46?.055:0),.58,1)
      this.frames=0;this.adapt=0
     }
    }
   }else if(this.dirty||this.waitingAssets&&!this.scenery.lib.pending){
    this.waitingAssets=false;this.draw(0)
   }
  }
  requestAnimationFrame(t=>this.tick(t))
 }
}
try{
 const game=new Game()
 game.init().catch(handleError)
}catch(e){handleError(e)}
