// Short-lived road effects. Each pool is a fixed ring, independent of the
// distance travelled. Particle attributes change at birth only; the GPU
// integrates spray ballistics and the expansion of each rain impact.
import * as T from 'three'
import {VEHICLES} from './vehicle.js'

const SEGMENTS=320, PARTICLES=620, TAU=Math.PI*2
const rand=Math.random
const attr=(count,stride)=>new T.BufferAttribute(new Float32Array(count*stride),stride).setUsage(T.DynamicDrawUsage)
const instance=count=>new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
const opt={transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}

function impressions(uniforms){
 const g=new T.BufferGeometry(),idx=[]
 g.setAttribute('position',attr(SEGMENTS*8,3))
 g.setAttribute('tread',attr(SEGMENTS*8,4))
 for(let a=0;a<SEGMENTS*8;a+=4)idx.push(a,a+1,a+2,a+2,a+1,a+3)
 g.setIndex(idx);g.setDrawRange(0,0)
 const mat=new T.ShaderMaterial({...opt,uniforms,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
  vertexShader:`
   uniform float clock;
   attribute vec4 tread;
   varying vec3 mark;
   void main(){
    vec4 mv=modelViewMatrix*vec4(position,1.);
    float fade=(1.-smoothstep(20.,54.,clock-tread.z))*(1.-smoothstep(38.,101.,-mv.z));
    mark=vec3(tread.xy,fade*tread.w);
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`
   varying vec3 mark;
   uniform float night;
   void main(){
    float side=abs(mark.x);
    float groove=1.-smoothstep(.26,.48,abs(fract(mark.y*7.8-side*.72)-.5));
    groove*=smoothstep(.035,.10,abs(side-.42));
    float alpha=(1.-smoothstep(.69,.995,side))*(.30+.18*groove)*mark.z;
    gl_FragColor=vec4(mix(vec3(.077,.10,.13),vec3(.014,.019,.027),night),alpha);
   }`})
 return new T.Mesh(g,mat)
}

function splashes(uniforms){
 const g=new T.InstancedBufferGeometry(),plane=new T.PlaneGeometry(1,1)
 g.setAttribute('position',plane.attributes.position)
 g.setIndex(plane.index)
 g.setAttribute('originTime',instance(PARTICLES))
 g.setAttribute('motion',instance(PARTICLES))
 g.instanceCount=0
 const mat=new T.ShaderMaterial({...opt,uniforms,
  vertexShader:`
   attribute vec4 originTime,motion;
   uniform float clock;
   varying vec2 uv0;
   varying float age,fade,kind;
   void main(){
    float life=abs(motion.w);
    float t=max(0.,clock-originTime.w);
    age=t/max(.01,life);kind=sign(motion.w);uv0=position.xy*2.;
    if(age>=1.){gl_Position=vec4(2.,2.,2.,1.);fade=0.;return;}
    vec3 p=originTime.xyz;
    vec4 mv;
    if(kind<0.){
     // Thin expanding ring left where a drop hits the road.
     p.xz+=position.xy*motion.x*(.35+age);
     mv=modelViewMatrix*vec4(p,1.);
     fade=(1.-age)*motion.y;
    }else{
     p+=motion.xyz*t;
     p.y-=4.87*t*t;
     mv=modelViewMatrix*vec4(p,1.);
     mv.xy+=position.xy*(.032+age*.21)*(.53+life);
     fade=(1.-age*age)*smoothstep(-.09,.035,p.y-originTime.y);
    }
    fade*=smoothstep(.3,1.1,-mv.z)*(1.-smoothstep(11.,28.,-mv.z));
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`
   varying vec2 uv0;
   varying float age,fade,kind;
   uniform float night,powder;
   void main(){
    float r=length(uv0);
    float a=kind<0.?(.31*(1.-smoothstep(.045,.28,abs(r-.71)))+
     .52*(1.-smoothstep(.02,.22,r))*(1.-smoothstep(.05,.48,age))):
     (.25+.17*powder)*(1.-smoothstep(.04,.98,r));
    vec3 light=mix(vec3(.78,.87,.94),vec3(.147,.185,.24),night);
    gl_FragColor=vec4(light,a*fade);
   }`})
 const mesh=new T.Mesh(g,mat)
 mesh.renderOrder=3
 return mesh
}

export class Tracks{
 constructor(scene){
  this.u={clock:{value:0},night:{value:0},powder:{value:0}}
  this.marks=impressions(this.u);this.drops=splashes(this.u)
  this.marks.frustumCulled=this.drops.frustumCulled=false
  scene.add(this.marks,this.drops)
  this.reset()
 }
 reset(){
  this.prev=null
  this.distance=this.cursor=this.next=this.rainDebt=this.sprayDebt=this.u.clock.value=0
  this.lastTrack=this.lastDrop=-100
  this.marks.geometry.setDrawRange(0,0)
  this.drops.geometry.instanceCount=0
  this.marks.visible=this.drops.visible=false
 }
 dispose(){
  for(const m of [this.marks,this.drops]){m.removeFromParent();m.geometry.dispose();m.material.dispose()}
 }
 _spawn(x,y,z,a,b,c,life){
  const g=this.drops.geometry,k=this.next
  g.attributes.originTime.setXYZW(k,x,y,z,this.u.clock.value)
  g.attributes.motion.setXYZW(k,a,b,c,life)
  this.next=(k+1)%PARTICLES
  g.instanceCount=Math.min(PARTICLES,g.instanceCount+1)
  this.lastDrop=this.u.clock.value
 }
 _print(s,world,v,sn,cs,strength){
  const x=s.x+sn*v.base*.5,z=s.z+cs*v.base*.5
  const old=this.prev,d=old?Math.hypot(old.x-x,old.z-z):0
  if(old&&old.v===v&&d<.38)return
  const spread=v.width*.374
  const y0=world.height(x-cs*spread,z+sn*spread)
  const y1=world.height(x+cs*spread,z-sn*spread)
  const cur={x,z,v,y0,y1,sn,cs}
  this.prev=cur
  if(!old||old.v!==v||d>9||Math.abs(y0-old.y0)+Math.abs(y1-old.y1)>1.2)return
  const g=this.marks.geometry,{position,tread}=g.attributes,clock=this.u.clock.value
  const half=v.width*.072
  let index=this.cursor*8
  for(let side of [-1,1]){
   for(let p of [old,cur]){
    for(let a of [-1,1]){
     const offset=side*spread+a*half
     position.setXYZ(index,p.x+p.cs*offset,(side===1?p.y1:p.y0)+.013,p.z-p.sn*offset)
     tread.setXYZW(index++,a,this.distance+(p===cur?d:0),clock,strength)
    }
   }
  }
  this.distance+=d;this.lastTrack=clock
  this.cursor=(this.cursor+1)%SEGMENTS
  g.setDrawRange(0,Math.min(SEGMENTS*12,g.drawRange.count+12))
  position.needsUpdate=tread.needsUpdate=true
 }
 update(s,world,dt){
  const clock=this.u.clock.value+=Math.max(0,dt)
  const quality=Math.max(0,Math.min(1,s.settings?.particles??1))
  const indoor=!!s.indoor,rain=indoor?0:s.rain||0
  const driving=!s.foot&&!indoor&&VEHICLES[s.vehicle]
  const speed=Math.abs(s.speed||0),sn=Math.sin(s.yaw),cs=Math.cos(s.yaw)
  const frost=Math.max(s.frost||0,s.snow||0)
  this.u.night.value=s.night??.5;this.u.powder.value=frost
  if(driving&&frost>.06&&speed>.06)this._print(s,world,driving,sn,cs,frost)
  else if(!driving||frost<=.06)this.prev=null
  this.marks.visible=!indoor&&frost>.025&&clock-this.lastTrack<54
  const spray=driving&&speed>1.7?Math.max(s.wet||0,frost):0
  if(dt>0&&quality&&(spray>.02||rain>.02)){
   const period=Math.min(.09,dt)*quality,anchor=this.next
   if(rain>.02){
    this.rainDebt+=period*rain*915
    while(this.rainDebt>=1){
     this.rainDebt--
     const theta=rand()*TAU,dist=1+rand()*12
     const x=s.x+Math.sin(theta)*dist-sn*3,z=s.z+Math.cos(theta)*dist-cs*3
     this._spawn(x,world.height(x,z)+.023,z,.09+rand()*.19,.45+rand()*.5,0,-(.13+rand()*.21))
    }
   }
   if(spray>.02){
    const power=Math.min(1,speed/18)
    this.sprayDebt+=period*spray*425*power
    const back=Math.sign(s.speed)
    while(this.sprayDebt>=1){
     this.sprayDebt--
     const side=rand()<.5?-1:1
     const across=side*driving.width*(.354+rand()*.07)
     const behind=back*(driving.base*.5+driving.radius*.75+rand()*speed*Math.min(dt,.06))
     const x=s.x+sn*behind+cs*across,z=s.z+cs*behind-sn*across
     const lateral=side*power*(.22+rand()*1.75),along=back*power*(1.3+rand()*2.9)
     const vy=.31+rand()*2.9*power
     this._spawn(x,s.y+.073,z,cs*lateral+sn*along,vy,cs*along-sn*lateral,.15+vy*.16)
    }
   }
   if(anchor!==this.next){
    this.drops.geometry.attributes.motion.needsUpdate=true
    this.drops.geometry.attributes.originTime.needsUpdate=true
   }
  }
  this.drops.visible=!indoor&&quality>0&&clock-this.lastDrop<.71
 }
}
