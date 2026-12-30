import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/meshopt_decoder.module.js'
import {buildRoom} from './interiors.js'
import {World} from './world.js'
import {VEHICLES,createCar} from './vehicle.js'
import {clamp} from './environment.js'
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),cache=new Map()
const V=T.Vector3,Q=T.Quaternion,M=T.Matrix4,Y=new V(0,1,0),PI=Math.PI,cos=Math.cos,sin=Math.sin
const house=/^house/,fars=/^(house|office|shop|factory|tree|lamp|signal|bush|motel|barn|gas|rock)/
export function glb(path){
 if(!cache.has(path))cache.set(path,loader.loadAsync(path).then(g=>{
  if(path==='models/figure.glb'){
   const body=g.scene,clip=g.animations.find(c=>c.name==='parado')
   if(clip){
    const pose=new T.AnimationMixer(body);pose.clipAction(clip).play();pose.setTime(.37);body.updateMatrixWorld(true)
    const still=new T.Group()
    body.traverse(m=>{
     if(!m.isSkinnedMesh)return
     const geo=m.geometry.clone(),a=geo.attributes.position,data=new Float32Array(a.count*3),p=new V()
     for(let i=0;i<a.count;i++)m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld).toArray(data,i*3)
     geo.setAttribute('position',new T.BufferAttribute(data,3));geo.computeBoundingBox();geo.computeBoundingSphere()
     still.add(new T.Mesh(geo,m.material))
    })
    if(still.children.length)return still
   }
  }
  return g.scene
 }).catch(e=>{cache.delete(path);throw e}))
 return cache.get(path).then(root=>root.clone())
}
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const size={lamp:7,signal:3.65,figure:1.79,hydrant:.9,bench:1.8,dumpster:2,shelter:3.8,sofa:2.3,cabinet:1,desk:1.62,phone:.24,chair:.63,vending:1.03,book:.88,shelf:1.85,bed:1.8}
const footprints={house:[14,12],shop:[20,14],office:[22,20],factory:[27,22],barn:[14,18],motel:[30,14],gas:[25,18]}
const uid=id=>{let x=547;for(let c of id)x=Math.imul(x^c.charCodeAt(),16777619);return (x>>>0)/4294967296}
const c0=new T.Color(),m0=new M(),m1=new M(),q0=new Q(),vec=new V(),pos=new V()
function coord(o,x,y,z){
 return new V(o.x+x*cos(o.yaw)+z*sin(o.yaw),o.y+y,o.z-x*sin(o.yaw)+z*cos(o.yaw))
}
function variant(key,object,view,near){
 object.updateMatrixWorld(true)
 let b=new T.Box3().setFromObject(object,true),s=b.getSize(new V()),c=b.getCenter(new V())
 let scale=/^tree|lamp|signal|figure|hydrant/.test(key)?(size[key]||({tree0:9,tree1:10,tree2:8,tree3:12.4})[key]||10)/s.y:(size[key]||(/^rock/.test(key)?3:2))/s.x
 let v=new V(scale,scale,scale),foot=footprints[key.replace(/[0-9]/g,'')]
 if(foot){
  v.x=foot[0]/s.x;v.z=foot[1]/s.z;v.y=v.x*(house.test(key)?.85:1)
 }
 const pivot={tree0:[.444,.324],tree1:[.517,.494],tree2:[.48,.276],tree3:[.495,.525]}[key]
 if(pivot){c.x=b.min.x+s.x*pivot[0];c.z=b.min.z+s.z*pivot[1]}
 let rot=PI
 if(key==='lamp'){rot=PI;c.z=b.min.z+s.z*.12414}
 if(key==='figure')v.x*=.71
 if(key==='bush1')v.multiplyScalar(.49)
 if(key==='bush0')v.set(.77,.71,.77)
 const mt=new M().makeRotationY(rot).scale(v).multiply(new M().makeTranslation(-c.x,-b.min.y,-c.z))
 let parts=[]
 object.traverse(child=>{
  if(!child.isMesh)return
  let mat=child.material,geo=child.geometry,ref=near?.[parts.length]?.mat||near?.[0]?.mat
  if(ref){
   for(let k of ['map','normalMap','metalnessMap','roughnessMap','aoMap','alphaMap']){
    if(mat[k]&&ref[k]){
     const small=mat[k],full=ref[k].clone()
     full.offset.copy(small.offset);full.repeat.copy(small.repeat);full.rotation=small.rotation;full.needsUpdate=true
     mat[k]=full;small.dispose()
    }
   }
  }
  if(key==='figure'){mat=new T.MeshBasicMaterial({color:0x090e1b})}
  else if(/tree|bush/.test(key)){
   mat.alphaTest=mat.alphaTest||mat.transparent?.16:0;mat.transparent=false;mat.side=T.DoubleSide;mat.depthWrite=true
   mat.envMapIntensity=.32;mat.roughness=1
  }else if(foot)view.patch(mat,key)
  if(mat.map)mat.map.anisotropy=4
  const local=mt.clone().multiply(child.matrixWorld)
  parts.push({geo,mat,local})
 })
 return parts
}
class Batch {
 constructor(scene,parts,shadow){
  this.scene=scene;this.parts=parts;this.shadow=shadow;this.allocate(4)
 }
 allocate(n){
  this.release();this.n=n
  this.items=this.parts.map(p=>{
   let mesh=new T.InstancedMesh(p.geo,p.mat,n)
   mesh.castShadow=this.shadow;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.count=0
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   mesh.setColorAt(0,new T.Color());mesh.instanceColor.setUsage(T.DynamicDrawUsage)
   this.scene.add(mesh);return mesh
  })
 }
 draw(list){
  if(list.length>this.n)this.allocate(2**Math.ceil(Math.log2(list.length)))
  for(let i=0;i<this.items.length;i++){
   let mesh=this.items[i];mesh.count=list.length;mesh.visible=!!list.length
   for(let j=0;j<list.length;j++){
    let o=list[j]
    m0.compose(pos.set(o.x,o.y,o.z),q0.setFromAxisAngle(Y,o.yaw),vec.setScalar(o.scale||1))
    mesh.setMatrixAt(j,m1.multiplyMatrices(m0,this.parts[i].local))
    let tint=o.tint??1
    mesh.setColorAt(j,c0.setRGB(tint,tint*(o.green??1),tint*(o.blue??1)))
   }
   mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true
  }
 }
 release(){for(let m of this.items||[]){this.scene.remove(m);m.dispose()}}
}
const textureKeys=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap']
class Library {
 constructor(view){this.view=view;this.active=new Map();this.queue=[];this.loads=0;this.pending=0;this.fail=new Set()}
 load(key){
  let a=this.active.get(key)
  if(a){a.mark=performance.now();return a}
  a={key,mark:performance.now()};this.active.set(key,a)
  this.queue.push(a);this.pump();return a
 }
 pump(){
  while(this.pending<5&&this.queue.length){
   let a=this.queue.shift();this.pending++
   this.prepare(a).catch(e=>{
    a.retries=(a.retries||0)+1
    if(a.retries<=3){
     setTimeout(()=>{if(this.active.get(a.key)===a){this.queue.unshift(a);this.pump()}},1100*a.retries*a.retries)
    }else{
     console.warn('Asset',a.key,e);this.fail.add(a.key)
     setTimeout(()=>{if(this.active.get(a.key)===a&&!a.close)this.active.delete(a.key)},45000)
    }
   }).finally(()=>{this.pending--;this.loads++;this.pump()})
  }
 }
 async prepare(a){
  let k=a.key
  if(k.startsWith('car')){
   a.model=await createCar(+k.slice(3),glb)
   return
  }
  const root=await glb('models/'+k+'.glb')
  let parts=a.close?.parts||variant(k,root,this.view)
  a.close??=new Batch(this.view.scene,parts,true)
  if(fars.test(k)){
   let far=await glb('far/'+k+'.glb')
   a.far=new Batch(this.view.scene,variant(k,far,this.view,parts),false)
  }
 }
 collect(){
  const t=performance.now()
  for(let [k,a] of this.active){
   if(!a.close||t-a.mark<48000||this.pending)continue
   for(let b of [a.close,a.far])if(b){
    b.release()
    for(let p of b.parts){
     p.geo.dispose()
     for(let k of textureKeys)p.mat[k]?.dispose()
     p.mat.dispose()
    }
   }
   for(let dir of ['models','far'])cache.delete(dir+'/'+k+'.glb')
   this.active.delete(k)
  }
 }
}
function optical(scene){
 const g=new T.InstancedBufferGeometry(),q=new T.PlaneGeometry(1,1)
 g.setAttribute('position',q.attributes.position);g.setIndex(q.index)
 let data=new T.InstancedBufferAttribute(new Float32Array(768*4),4),colors=new T.InstancedBufferAttribute(new Float32Array(768*3),3)
 g.setAttribute('offset',data);g.setAttribute('tint',colors);g.instanceCount=0
 const mesh=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec4 offset;attribute vec3 tint;varying vec3 c;varying vec2 uv0;
 void main(){vec4 p=modelViewMatrix*vec4(offset.xyz,1.);uv0=position.xy*2.;c=tint;
 p.xy+=position.xy*offset.w;p.z+=.12;gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec2 uv0;varying vec3 c;void main(){float r=length(uv0);
 float g=exp(-r*6.)*.35+exp(-r*32.)*1.8+exp(-r*r*360.)*2.;
 gl_FragColor=vec4(c,g*(1.-smoothstep(.7,1.,r)));}`}))
 mesh.frustumCulled=false;mesh.renderOrder=4;scene.add(mesh)
 return {begin(){g.instanceCount=0},add(p,size,col,intensity){
  let j=g.instanceCount;if(j>=768||intensity<.001)return
  g.instanceCount++;data.setXYZW(j,p.x,p.y,p.z,size);c0.set(col).multiplyScalar(intensity);colors.setXYZ(j,c0.r,c0.g,c0.b)
 },end(){data.needsUpdate=true;colors.needsUpdate=true}}
}
export class Scenery {
 constructor(view){
  this.view=view;this.scene=view.scene;this.lib=new Library(view);this.shine=optical(this.scene)
  this.extras=new Map();this.parked=new Map();this.rooms=[];this.cars=[];this.lamps=[];this.records=[];this.signals=[];this.stuff=[]
 }
 reset(s){
  this.world?.dispose()
  for(let obj of this.parked.values())this.scene.remove(obj)
  this.parked.clear();this.state=s
  const world=this.world=new World(s.seed,s.mode,this.view.materials,c=>this.add(c),c=>this.remove(c))
  const contact=world.collide.bind(world)
  world.collide=(x,z,r)=>{
   let a=contact(x,z,r);if(a)return a
   for(let o of this.rooms){
    if(Math.abs(o.x-x)>9+r||Math.abs(o.z-z)>9+r)continue
    if(r>.59){let a=this.box(x,z,r,o,12,10);if(a)return a}
    let b=o.room.collide(x,z,r);if(b)return b
   }
   for(let o of [...this.cars,...s.abandoned]){
    if(s.taken[o.id]||Math.abs(x-o.x)>7+r||Math.abs(z-o.z)>7+r)continue
    const spec=VEHICLES[o.vehicle];let a=this.box(x,z,r,o,spec.width*.95,spec.length*.95)
    if(a)return a
   }
   return null
  }
  this.world.update(s.x,s.z,s.yaw,s.settings.draw)
  this.dirty=true;this.lastCull=-10;this.lastClean=0
 }
 box(x,z,r,o,w,d){
  let dx=x-o.x,dz=z-o.z,c=cos(o.yaw),s=sin(o.yaw),a=dx*c-dz*s,b=dx*s+dz*c
  let da=w/2+r-Math.abs(a),db=d/2+r-Math.abs(b)
  if(da<0||db<0)return null
  if(da<db){a+=Math.sign(a||1)*da}else b+=Math.sign(b||1)*db
  return {x:o.x+a*c+b*s,z:o.z-a*s+b*c,object:o}
 }
 add(chunk){
  this.scene.add(chunk.group)
  // The cul-de-sac occasionally repeats a familiar street's row of homes.
  const state=this.state
  const repeat=state.mode!=='calm'&&state.settings.rearrange&&state.settings.horror>=2&&
   (state.mode==='lost'?Math.abs(chunk.j)%3===2:chunk.region.id===20&&Math.abs(chunk.i)%4===0)
  let homeIndex=0
  for(let o of chunk.objects){
   o.chunk=chunk.id;o.u=uid(o.id)
   if(repeat&&/^house/.test(o.key)){
    o.key='house'+[2,1,5,7,0,3,4,6][homeIndex++%8]
    o.u=uid('echo'+homeIndex)
   }
   if(o.key==='room'){
    o.room=buildRoom(o,this.view.materials);this.scene.add(o.room.group);this.rooms.push(o)
    if(!(o.id in this.state.outages)&&(o.region===22||this.state.mode==='shift'&&o.u>.32))this.state.outages[o.id]=true
    o.room.power(!this.state.outages[o.id])
   }else if(o.key==='car')this.cars.push(o)
   else{
    if(o.key==='lamp'){
     o.light=coord(o,0,6.79*o.scale,-2.67*o.scale)
     o.warm=![2,6,9,12,23].includes(o.region)&&o.u>.12
     this.lamps.push(o)
    }else if(o.key==='signal')this.signals.push(o)
    if(footprints[o.key.replace(/\d/g,'')]){
     o.green=.88+uid('y'+o.id)*.2;o.blue=.8+uid('b'+o.id)*.34
     o.tint=.71+o.u*.37
    }
    this.records.push(o)
   }
  }
 }
 remove(chunk){
  this.scene.remove(chunk.group)
  for(let o of chunk.objects)if(o.room){
   this.scene.remove(o.room.group)
   o.room.group.traverse(m=>{if(m.geometry)m.geometry.dispose()})
   o.room.dispose?.()
  }
  for(let k of ['rooms','cars','records','lamps','signals'])this[k]=this[k].filter(o=>o.chunk!==chunk.id)
 }
 targets(type){
  if(type==='lamp')return this.lamps
  if(type==='house'||type==='change')return this.records.filter(o=>house.test(o.key))
  if(type==='car')return this.cars.filter(o=>!this.state.taken[o.id])
  if(type==='figure')return this.records.filter(o=>o.key.startsWith('tree')).map(o=>({...o,x:o.x+1.24}))
  if(type==='crossing')return [...this.world.chunks.values()].filter(o=>[-1,0].every(di=>{
   const e=this.world._edge(o.i+di,o.j,false);return e&&!e.cul
  })).map(o=>this.world.node(o.i,o.j))
  return []
 }
 render(s,dt,e){
  const {view,world,scene,lib}=this,cam=view.camera,p=s.settings,now=view.visualTime
  if(e?.type==='change'&&e.first&&e.target){
   const key=s.changes[e.target.id]||e.target.key
   s.changes[e.target.id]='house'+((+key.slice(-1)+1)%8)
  }
  let drawn=new Set(),f=cam.getWorldDirection(new V()),at=cam.position
  const face=(o,d,extra=12)=>d<extra+16||(o.x-at.x)*f.x+(o.z-at.z)*f.z>d*.19-extra
  if(e?.type==='figure'&&distance(s,e.target)>19){
   let o=e.target
   if(!this.sight){this.sight={...o,key:'figure',yaw:Math.atan2(o.x-s.x,o.z-s.z),scale:1,y:world.height(o.x,o.z)}}
  }else if(this.sight&&(!face(this.sight,distance(s,this.sight),0)||distance(s,this.sight)>107||!s.settings.horror||distance(s,this.sight)<18))this.sight=null
  if(e?.type==='crossing'){
   let o=e.target,x=o.x+(e.age/e.duration-.5)*85
   if(!this.visitor)this.visitor={id:'traveler',vehicle:1,yaw:-PI/2}
   Object.assign(this.visitor,{x,z:o.z,y:world.height(x,o.z)})
  }else this.visitor=null
  const carList=[...this.cars,...s.abandoned]
  if(this.visitor)carList.push(this.visitor)
  for(let o of carList){
   let d=distance(at,o)
   if(s.taken[o.id]||d>Math.min(p.draw,111)||!face(o,d))continue
   let m=this.parked.get(o.id)
   if(!m){
    let resource=lib.load('car'+o.vehicle)
    if(!resource.model)continue
    m=resource.model.root.clone();this.parked.set(o.id,m);scene.add(m)
   }
   drawn.add(o.id);m.position.set(o.x,o.y,o.z);m.rotation.y=o.yaw
  }
  for(let [id,m] of this.parked)if(!drawn.has(id)){scene.remove(m);this.parked.delete(id)}
  let current=e?.type==='house'?e.target.id:''
  if(now-this.lastCull>.12||this.dirty||this.loadCount!==lib.loads||current||this.current||this.sight||this.hadSight||this.lastView?.dot(f)<.99){
   this.current=current;this.hadSight=!!this.sight;this.lastView=f.clone()
   this.lastCull=now;this.dirty=false;this.loadCount=lib.loads
   let jobs=[],lists=new Map()
   for(let o of this.rooms){
    let d=distance(at,o)
    o.room.group.visible=d<p.draw+10&&face(o,d,14)
    if(d<47*p.detail&&o.room.group.visible)jobs.push(...o.room.fixtures)
   }
   if(this.sight)jobs.push(this.sight)
   for(let o of this.records){
    let d=distance(at,o)
    if(d>p.draw+15)continue
    if(/^tree|^bush/.test(o.key)&&o.u>p.plants&&d>42)continue
    if(!fars.test(o.key)&&d>82)continue
    if(o.key.startsWith('bush')&&d>61)continue
    if(d<75||face(o,d,19)){o.dist=d;jobs.push(o)}
   }
   jobs.sort((a,b)=>(a.dist||distance(a,at))-(b.dist||distance(b,at)))
   for(let o of jobs){
    let k=s.changes[o.id]||o.key,d=o.dist??distance(at,o)
    let asset=lib.load(k)
    if(!asset.close||!face(o,d,16))continue
    let cutoff=(/^tree|^bush/.test(k)?30:/lamp|signal/.test(k)?35:68)*p.detail
    let batch=d>cutoff&&asset.far?asset.far:asset.close
    if(!lists.has(batch))lists.set(batch,[])
    lists.get(batch).push(o.id===current?{...o,tint:e.level<.1?.18:1.15}:o)
   }
   for(let a of lib.active.values())for(let b of [a.close,a.far])if(b)b.draw(lists.get(b)||[])
  }
  if(now-this.lastClean>8){this.lastClean=now;lib.collect()}
  let shine=this.shine;shine.begin()
  let lamps=[],sources=[]
  for(let o of this.lamps){
   let d=distance(o.light,at)
   if(d>p.draw)continue
   let level=!s.gridOn&&o.region===22&&o.u>.12?0:clamp((s.night-.08-o.u*.14)*4)
   if(e?.type==='lamp'&&e.target.id===o.id)level=e.level
   level*=o.u<.027?.58+.39*sin(now*12):1
   const col=o.warm?0xffb269:0xb3dfff
   if(d>p.draw*.76)level*=clamp((p.draw-d)/(.24*p.draw))
   shine.add(o.light,5+4*s.fog,col,level*(.94+s.fog)*p.halos)
   if(level>.001){
    let a={d,level,pos:o.light,color:col,warm:o.warm}
    lamps.push(a);sources.push(a)
   }
  }
  for(let o of this.signals){
   if(distance(o,at)>p.draw)continue
   let phase=world.phase(o.node,o.edge),red=phase==='red',g=phase==='green'
   shine.add(coord(o,0,red?2.96:g?1.21:2.08,-.55),3.3,red?0xff2010:g?0x1dff9b:0xffae20,1.25)
  }
  for(let o of this.rooms){
   let d=distance(at,o)
   if(d>p.draw||s.outages[o.id])continue
   let pos=coord(o,0,2.43,-4.78)
   shine.add(pos,2.68,0xffba68,.65)
   if(d<38){
    sources.push({d:d-6,pos:o.room.bulbs[0],level:.51,color:0xffc88c,room:true})
    sources.push({d:d+1,pos:o.room.bulbs[1]||o.room.bulbs[0],level:.32,color:0xffdfb3,room:true})
   }
  }
  for(let o of carList)if(o===this.visitor||e?.type==='car'&&o.id===e.target.id){
   let [x,y,z]=VEHICLES[o.vehicle].head
   for(let sign of [-1,1])shine.add(coord(o,x*sign,y,z-.1),3.4,0xfff0bd,o===this.visitor?2:e.level*2)
  }
  shine.end()
  lamps.sort((a,b)=>a.d-b.d);sources.sort((a,b)=>a.d-b.d)
  view.local.forEach((l,i)=>{
   let o=sources[i]
   if(!o||i>=p.lights){l.intensity=0;return}
   l.position.copy(o.pos);l.color.set(o.color);l.distance=o.room?7.6:18
   l.intensity=(o.room?27:93)*o.level*clamp((48-o.d)/16)
  })
  view.lamps.forEach((v,i)=>{
   let o=lamps[i];if(!o)v.set(0,0,0,0);else v.set(o.pos.x,o.pos.y,o.pos.z,o.level*(o.warm?1:-1))
  })
 }
}
