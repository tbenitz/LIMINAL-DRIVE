import * as T from 'three'

// Dimensions are metres, mass kg, torque N·m and top speed m/s. Axle centres
// were measured on the nine Game-Assets meshes before extracting wheel faces.
function spec(name,file,[length,width,height,base,radius,scale,hx,hy,hz,tx,ty,tz],mass,torque,redline,top,lock,stopping,clearance,spring){
  return {name,file,length,width,height,base,radius,scale,head:[hx,hy,hz],tail:[tx,ty,tz],mass,torque,redline,top,lock,stopping,clearance,spring}
}
export const VEHICLES=[
  spec('Compact pickup','compact-pickup-truck',[3.72,1.834,1.921,2.104,.322,1.932,.58,.912,-1.777,.676,.62,1.77],1140,142,5850,39,.59,8.2,.21,12),
  spec('Black SUV','black-suv',[4.74,2.219,2.097,2.809,.447,2.515,.699,1.202,-2.187,.797,1.328,2.205],2310,429,6100,52,.58,8.85,.25,11),
  spec('Silver sedan','silver-sedan-car',[4.74,2.074,1.563,2.858,.361,2.497,.666,.708,-2.195,.68,.916,2.215],1560,283,6500,54,.60,9.3,.16,13),
  spec('Sports car','red-sports-car',[4.46,2.096,1.261,2.634,.352,2.347,.678,.639,-1.952,.678,.847,2.07],1430,515,7850,76,.56,10.7,.115,17),
  spec('Delivery van','white-delivery-van',[5.68,2.398,2.587,3.691,.366,2.993,.765,.998,-2.658,.898,1.097,2.775],2950,363,4600,42,.63,8,.20,11),
  spec('Patrol car','black-and-white-police-car',[5.15,2.14,1.7,2.859,.348,2.723,.65,.726,-2.407,.787,.862,2.41],1920,423,6150,62,.605,9.6,.17,14),
  spec('City taxi','black-city-taxi',[4.45,1.904,1.977,2.681,.35,2.331,.66,.919,-2.118,.712,.803,2.041],1780,231,4800,43,.74,8.45,.18,11.5),
  spec('Ambulance','box-ambulance-truck',[6.4,2.466,2.986,3.94,.467,3.361,.878,1.027,-3.004,.896,1.102,2.962],4650,665,4250,45,.61,7.9,.255,10.5),
  spec('Transit bus','city-transit-bus',[9.28,2.994,3.505,4.547,.545,4.901,1.143,.626,-4.507,1.28,.572,4.639],11000,1190,2680,31,.69,6.9,.20,9)
]
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x)), sq=x=>x*x
const approach=(x,t,rate,dt)=>t+(x-t)*Math.exp(-rate*dt)
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const flip=Math.PI

// Shared contact occlusion and optical halos. Neither substitutes geometry
// for a car part. The lamp emission is applied to the actual body surface.
const footprint=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
const shade=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
  vertexShader:'varying vec2 p;void main(){p=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 p;void main(){vec2 q=abs(p);float a=length(q*q*q);gl_FragColor=vec4(.004,.003,.008,.69*(1.-smoothstep(.1,1.,a)));}'
})
const lensSizes=[
  [.078,.078,.091,.049],[.168,.063,.069,.13],[.17,.047,.128,.052],
  [.138,.064,.123,.043],[.125,.09,.067,.23],[.178,.063,.077,.083],
  [.093,.092,.079,.055],[.095,.074,.103,.095],[.186,.066,.107,.084]
]
const carParts=new Map()
function lamps(i,base){
  if(carParts.has(i))return carParts.get(i)
  const v=VEHICLES[i], material=base.clone()
  const param={
    lampA:{value:new T.Vector3(...v.head)},lampB:{value:new T.Vector3(...v.tail)},
    lensSizes:{value:new T.Vector4(...lensSizes[i])},lampScale:{value:v.scale},lampState:{value:new T.Vector4()},blink:{value:new T.Vector2()}
  }
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,param)
    shader.vertexShader='varying vec3 lampLocal; uniform float lampScale;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlampLocal=position*lampScale;')
    shader.fragmentShader='varying vec3 lampLocal;uniform vec3 lampA,lampB; uniform vec4 lampState,lensSizes;uniform vec2 blink;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    bool forwardLamp=lampLocal.z<0.;
    vec3 dLamp=vec3(abs(lampLocal.x),lampLocal.yz)-(forwardLamp?lampA:lampB);
    float signalValue=lampLocal.x<0.?blink.x:blink.y;
    vec2 lens=dLamp.xy/(forwardLamp?lensSizes.xy:lensSizes.zw);
    float shape=pow(dot(lens*lens,lens*lens),.25);
    float edge=1.-smoothstep(.115,.255,abs(dLamp.z));
    vec3 lit=forwardLamp?vec3(.92,.97,1.)*lampState.x:vec3(1.,.009,.003)*lampState.y;
    if(dLamp.x>.038&&signalValue>.5)lit=vec3(7.,1.72,.04);
    if(!forwardLamp&&dLamp.x<-.05&&lampState.z>.5)lit=vec3(3.2,3.6,4.);
    float facets=.71+.21*abs(sin(230.*dLamp.y))+.08*abs(sin(120.*dLamp.x));
    totalEmissiveRadiance+=lit*edge*(facets*(1.-smoothstep(.72,1.05,shape))+.13*exp(-1.4*shape));
    `)
  }
  material.customProgramCacheKey=()=> 'liminal-car-v2'
  const data={material,param}
  carParts.set(i,data)
  return data
}

export async function createCar(index,glb){
  const v=VEHICLES[index],root=new T.Group(),model=await glb('cars/'+v.file+'.glb')
  root.add(model)
  let wheels=[],body
  model.traverse(m=>{
    if(!m.isMesh)return
    m.castShadow=true;m.receiveShadow=true
    if(m.name.startsWith('Wheel')){
      wheels.push({m,front:m.name[5]==='F',rest:m.position.y})
      // Restrain jagged triangles at the separation from the wheel arch.
      const a=m.geometry.attributes.position
      if(!m.geometry.userData.trimmed){
        for(let j=0;j<a.count;j++){
          let y=a.getY(j),z=a.getZ(j),f=v.radius/(v.scale*Math.hypot(y,z))
          if(f<1)a.setXYZ(j,a.getX(j),y*f,z*f)
        }
        a.needsUpdate=true;m.geometry.userData.trimmed=true
      }
    }
    else body=m
  })
  const shadow=new T.Mesh(footprint,shade)
  shadow.scale.set(v.width*1.35,1,v.length*1.24);shadow.position.y=.025;shadow.renderOrder=1;root.add(shadow)
  let turn=0,lit
  function animate(s,dt,time){
    if(!lit){
      // Uniforms belong to this vehicle instance (parked copies stay dark).
      const src=lamps(index,body.material)
      lit=T.UniformsUtils.clone(src.param)
      const m=body.material=src.material.clone()
      m.customProgramCacheKey=src.material.customProgramCacheKey
      m.onBeforeCompile=shader=>{src.material.onBeforeCompile(shader);Object.assign(shader.uniforms,lit)}
    }
    let flash=(time%1.06)<.53
    lit.blink.value.set(+(flash&&(s.signal===-1||s.signal===2)),+(flash&&s.signal>0))
    lit.lampState.value.set(s.lights===2?12:s.lights?6:0,s.braking?5:s.lights?1.2:0,+(s.gear<0),0)
    turn=(turn-(s.speed||0)*dt/v.radius)%(2*Math.PI)
    for(const {m,front,rest} of wheels){
      m.rotation.set(turn,front?(s.steer||0):0,0,'YXZ')
      m.position.y=rest+clamp((s.heave||0)+m.position.z*(s.lean||0)-m.position.x*(s.sway||0),-.14,.14)
    }
    shadow.rotation.set(-(s.lean||0),0,-(s.sway||0))
    shadow.position.y=.025+(s.heave||0)
  }
  function dispose(){if(lit)body.material.dispose()}
  return {root,animate,dispose}
}

// Body-space longitudinal and lateral velocity. Two contact patches, load
// transfer and a yaw moment are integrated at a maximum step of 1/100 s.
const ratios=[0,4.14,2.54,1.72,1.26,.965,.75]
function forces(s,input,v,dt,grip,rollDrag,grade){
  const m=v.mass,L=v.base,V=s.speed,absV=Math.abs(V),g=9.81,lat=s.lateral||0,w=s.yawRate||0
  const gas=input.gas||0,brake=input.brake||0,hand=!!input.hand
  const reverse=brake>0&&V<=.15&&!gas&&!input.hold
  const decel=reverse?0:V<-.12?gas:brake
  const power=reverse?brake:V<-.12?0:gas
  const diff=v.redline*.89*v.radius*Math.PI/(30*ratios[6]*v.top)
  let gear=reverse||V<-.15?-1:Math.max(1,s.gear||1)
  let rev=absV*diff*30/(Math.PI*v.radius)
  s.shift=Math.max(0,(s.shift||0)-dt)
  if(gear>0&&!s.shift){
    if(gear<6&&rev*ratios[gear]>v.redline*(.72+.17*power)){gear++;s.shift=.17}
    else if(gear>1&&rev*ratios[gear]<v.redline*.35){gear--;s.shift=.1}
  }
  const ratio=gear<0?4.35:ratios[gear]
  const rpm=Math.max(Math.min(790,v.redline*.22)+power*v.redline*.16,rev*ratio)
  s.rpm=approach(s.rpm||780,Math.min(rpm,v.redline),13,dt)
  s.throttle=power;s.gear=gear;s.braking=!!(hand||decel>.02||input.hold)
  const engine=v.torque*(1-.74*sq(rpm/v.redline-.60))*power*(s.shift?.27:1)
  const thrust=engine*diff*ratio*.88/v.radius*(gear<0?-1:1)*clamp((gear<0?9:v.top)-absV,0,1)
  const maxTurn=Math.min(v.lock,.042+Math.atan(10.5*L/(10+sq(V))))
  const req=clamp(input.angle??((input.steer||0)*maxTurn),-v.lock,v.lock)
  s.steer=approach(s.steer||0,req,(input.angle!=null?12:7.2)*Math.min(1,14/v.spring+.11),dt)
  const transfer=clamp((s.accel||0)*v.height*.34/L/g,-.24,.24)
  const nf=m*g*(.535-transfer),nr=m*g*(.465+transfer)
  const a=L*.465,b=L*.535,mu=grip*v.stopping/9.05
  const slipF=Math.atan2((lat+w*a)*Math.cos(s.steer)-V*Math.sin(s.steer),Math.max(1.7,absV))
  const slipR=Math.atan2(lat-w*b,Math.max(1.7,absV))
  const front=-nf*mu*Math.tanh(8.9*slipF),rear=-nr*mu*Math.tanh(10.2*slipR)*(hand?.24:1)
  const side=front*Math.cos(s.steer)+rear
  const moment=a*front*Math.cos(s.steer)-b*rear
  const gripX=Math.max(.25,Math.sqrt(Math.max(0,1-sq(side/(m*g*mu)))))
  const longitud=clamp(thrust,-m*g*mu*gripX,m*g*mu*gripX)
  const drag=.194*v.width*v.height*V*absV
  const ax=(longitud-drag-front*Math.sin(s.steer))/m-g*grade+w*lat
  let next=V+dt*ax
  const hold=(!power&&absV<.12)?1.85:0
  const resistance=rollDrag*g+.008*absV+hold+Math.min((decel+(hand?.83:0))*v.stopping,g*mu*gripX)
  next=Math.sign(next)*Math.max(0,Math.abs(next)-resistance*dt)
  s.accel=approach(s.accel||0,(next-V)/dt,10,dt)
  s.sideForce=approach(s.sideForce||0,side/m,11,dt)
  s.speed=clamp(next,-11,v.top+2)
  s.lateral=clamp(lat+dt*(side/m-w*V),-12,12)
  s.yawRate=clamp((w+dt*moment/(m*(sq(v.length)+sq(v.width))*.083))*Math.exp(-dt*(hand?.84:1.65)),-2,2)
  s.slip=clamp((Math.max(Math.abs(slipF),Math.abs(slipR))-.125)*2.8+(hand?absV*.13:0),0,1)
  s.yaw=wrap(s.yaw+s.yawRate*dt)
  let sn=Math.sin(s.yaw),cs=Math.cos(s.yaw)
  s.x+=(-sn*s.speed-cs*s.lateral)*dt;s.z+=(-cs*s.speed+sn*s.lateral)*dt
}
function impact(s,v,world){
  const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw),radius=v.width*.436,reach=v.length*.48-radius
  const count=Math.max(2,Math.ceil(1.5*reach/radius))
  for(let n=0;n<=count;n++){
    let h=reach*(2*n/count-1),px=s.x-sn*h,pz=s.z-cs*h
    const c=world.collide(px,pz,radius)
    if(!c)continue
    let dx=c.x-px,dz=c.z-pz,d=Math.hypot(dx,dz)
    if(d<1e-7)continue
    s.x+=dx;s.z+=dz
    let forward=(-sn*dx-cs*dz)/d,left=(-cs*dx+sn*dz)/d
    let hit=-s.speed*forward-s.lateral*left
    if(hit>0){
      let j=hit*1.12
      s.speed=(s.speed+forward*j)*.83;s.lateral=(s.lateral+left*j)*.53
      s.yawRate=clamp(s.yawRate*.65+j*left*h/(v.length*v.length*.37),-1.4,1.4)
      s.hit=Math.max(s.hit,Math.min(1,hit/8))
      s.condition=Math.max(0,(s.condition??100)-Math.max(0,hit-1.65)*.9)
    }
  }
}
function spring(s,key,target,k,dt){
  const vel=key+'Vel'
  s[key]??=0
  s[vel]=((s[vel]||0)+dt*sq(k)*(target-s[key]))/(1+1.55*k*dt+sq(k*dt))
  s[key]+=dt*s[vel]
}
export function drive(s,input,world,elapsed){
  const v=VEHICLES[s.vehicle],dt=clamp(elapsed,0,.14)
  if(!dt)return
  const type=world.surface(s.x,s.z),off=/grass|dirt|gravel|sand|soil|mud/.test(type)
  let snow=Math.max(s.snow||0,/snow|ice/.test(type)?.84:0)
  const grip=(off?.55+v.clearance*.88:1)*(1-.22*(s.wet||0))*(1-snow*.53)
  const drag=off?.068-v.clearance*.105:.014+snow*.02
  let sn=Math.sin(s.yaw),cs=Math.cos(s.yaw)
  let [a,b]=[v.base*.5,v.width*.35]
  const H=(x,z)=>world.height(s.x-sn*z+cs*x,s.z-cs*z-sn*x)
  let f=H(0,a),r=H(0,-a),left=H(-b,0),right=H(b,0)
  let grade=clamp((f-r)/v.base,-.51,.51)
  const steps=Math.ceil(dt*100)
  s.hit=Math.max(0,(s.hit||0)-dt*3.7)
  for(let k=0;k<steps;k++){
    forces(s,input,v,dt/steps,grip,drag,grade)
    if((k%2===0||k===steps-1)&&(Math.abs(s.speed)+Math.abs(s.lateral)>.008||s.hit))impact(s,v,world)
  }
  const bed=Math.max((f+r)*.5,(left+right)*.5-v.clearance*.18,H(0,0)-.04)
  let bump=off?Math.sin(s.z*2+s.x)*Math.min(.024,Math.abs(s.speed)*.003):0
  if(!Number.isFinite(s.ride)||Math.abs(s.ride-bed)>1.4){s.ride=bed;s.rideVel=0}
  spring(s,'ride',bed+bump,v.spring*1.9,dt)
  s.y=clamp(s.ride,bed-.08,bed+.12)+.014
  s.heave=bed+.014-s.y
  spring(s,'lean',clamp(s.accel*.004*v.height,-.058,.058),v.spring,dt)
  spring(s,'sway',clamp(-s.sideForce*.0055*v.height,-.104,.104),v.spring,dt)
  s.pitch=approach(s.pitch||0,Math.atan(grade)+s.lean,18,dt)
  s.roll=approach(s.roll||0,Math.atan(clamp((right-left)/(2*b),-.36,.36))+s.sway,15,dt)
}

// A directed edge parameter always increases in the direction of travel.
// Autopilot uses the very same steering, tyre and engine inputs as the driver.
const routes=new WeakMap()
const edgeView=(edge,forward)=>({
  edge,forward,from:forward?edge.a:edge.b,to:forward?edge.b:edge.a,
  lane:Math.min(3.05,edge.width*.223),length:edge.length
})
const at=(e,t,shift=0)=>{
  let p=e.edge.point(e.forward?t:1-t)
  const yaw=wrap(p.yaw+(e.forward?0:flip))
  return {x:p.x+Math.cos(yaw)*(Math.min(e.lane,p.width*.223)+shift),y:p.y,z:p.z-Math.sin(yaw)*(Math.min(e.lane,p.width*.223)+shift),yaw}
}
function fraction(edge,s){
  const {from:a,to:b}=edge
  return clamp(edge.edge.vertical?(s.z-a.z)/(b.z-a.z):(s.x-a.x)/(b.x-a.x),0,1)
}
export function resetPilot(s){
  routes.delete(s);s.arrived=false
}
export function recover(s,world){
  const road=world.nearestRoad(s.x,s.z)
  const path=edgeView(road.edge,Math.cos(s.yaw-road.yaw)>=0)
  const v=VEHICLES[s.vehicle]
  let p
  for(const off of [0,-8,8,-18,18,-32,32,48,-48]){
    p=at(path,clamp((path.forward?road.t:1-road.t)+off/path.length,.119,.881))
    if(!world.collide(p.x,p.z,v.length*.49))break
  }
  Object.assign(s,p,{pitch:0,roll:0,speed:0,gear:1,rpm:760,hit:0,steer:0,slip:0,lateral:0,
    yawRate:0,accel:0,sideForce:0,heave:0,sway:0,lean:0,swayVel:0,leanVel:0,rideVel:0,ride:p.y,y:p.y+.043})
  resetPilot(s)
}
function incident(world,node){
  return world.edges(node).map(e=>edgeView(e,e.a.id===node.id))
}
// Bounded A* to either end of the destination edge. For extremely distant
// waypoints, commit just one edge toward the closest frontier and plan again.
function headToward(world,path,goal){
  let heap=[{node:path.to,cost:0,score:0}],seen=new Set(),best=null
  for(let step=0;heap.length&&step<160;step++){
    heap.sort((a,b)=>b.score-a.score)
    const item=heap.pop(),node=item.node
    if(seen.has(node.id))continue
    seen.add(node.id)
    if(item.first&&(!best||gap(node,goal)<gap(best.node,goal)))best=item
    if(node.id===goal.edge.a.id||node.id===goal.edge.b.id){
      if(item.first)return item.first
      if(path.edge.id!==goal.edge.id)return edgeView(goal.edge,node.id===goal.edge.a.id)
    }
    for(let e of incident(world,node)){
      if(seen.has(e.to.id)||(!item.first&&e.edge.id===path.edge.id)||e.to.terminal)continue
      let cost=item.cost+e.length
      heap.push({cost,score:cost+gap(e.to,goal)*1.085,node:e.to,first:item.first||e})
    }
  }
  return best?.first
}
function choose(world,r){
  const path=r.path
  if(r.goal){
    const route=headToward(world,path,r.goal)
    if(route)return route
  }
  const options=incident(world,path.to).filter(q=>q.edge.id!==path.edge.id&&!q.to.terminal)
  const straightBias=r.mode==='random'?.03:r.mode==='scenic'?.2:.48
  let high=-Infinity,best
  for(const e of options){
    const straight=e.edge.vertical===path.edge.vertical
    const score=Math.random()+(straight?straightBias:0)-(r.history.includes(e.to.id)?4:0)
    if(score>high){best=e;high=score}
  }
  return best||edgeView(path.edge,!path.forward)
}
function newRoute(s,world,mode,dest){
  const road=world.nearestRoad(s.x,s.z)
  const path=edgeView(road.edge,Math.cos(s.yaw-road.yaw)>=0)
  const r={world,path,mode,x:dest?.x,z:dest?.z,history:[path.from.id],idle:0,shift:0,
    goal:mode==='destination'&&dest?world.nearestRoad(dest.x,dest.z):null}
  r.next=choose(world,r);s.arrived=false
  routes.set(s,r)
  return r
}
const stopped={gas:0,brake:1,steer:0,hold:true}
export function pilot(s,world,mode,dest,dt){
  let r=routes.get(s)
  const v=VEHICLES[s.vehicle],speed=Math.abs(s.speed)
  if(!r||r.world!==world||r.mode!==mode||r.x!==dest?.x||r.z!==dest?.z||gap(r.last||s,s)>7)
    r=newRoute(s,world,mode,dest)
  r.last={x:s.x,z:s.z}
  if(s.arrived)return stopped
  let e=r.path,t=fraction(e,s),left=(1-t)*e.length
  const endHere=r.goal&&e.edge.id===r.goal.edge.id
  const dGoal=endHere?((e.forward?r.goal.t:1-r.goal.t)-t)*e.length:Infinity
  if(r.goal&&(gap(s,r.goal)<4.4||endHere&&dGoal>=-3)){
    if(dGoal<1.4&&dGoal>=-3||gap(s,r.goal)<3.5&&speed<1){
      if(speed<.17)s.arrived=true
      return stopped
    }
  }
  let turn=e.edge.vertical!==r.next.edge.vertical
  if(left<=(turn?1.55:1.1)){
    if(e.edge.id===r.next.edge.id){
      // The far end of a cul-de-sac has no forward road.
      s.yaw=wrap(s.yaw+flip);recover(s,world);return stopped
    }
    r.history.push(e.to.id);if(r.history.length>20)r.history.shift()
    e=r.path=r.next;r.next=choose(world,r);t=fraction(e,s);left=(1-t)*e.length
    turn=e.edge.vertical!==r.next.edge.vertical;r.committed=false
  }
  const limit=e.edge.limit||13
  let target=Math.min(mode==='slow'?7.5:mode==='scenic'?13:22,limit*(mode==='scenic'?.83:.98))
  target*=1-.22*(s.wet||0)-.34*(s.snow||0)
  const stopAt=5.4+.48*Math.max(...world.edges(e.to).map(k=>k.width))+v.length*.5
  const braking=2.95-.88*(s.snow||0)
  const reduce=(d,to)=>{target=Math.min(target,Math.sqrt(sq(to)+Math.max(0,2*braking*d)))}
  if(turn)reduce(left-10,v.length>6?4.7:5.5)
  if(dGoal>=-3)reduce(dGoal-1,0)
  if(e.to.signal&&!r.committed){
    if(world.red(e.to,e.edge))reduce(left-stopAt,0)
    else if(left<stopAt+1)r.committed=true
    if(left<stopAt-3&&speed>3)r.committed=true
  }
  const routePoint=(d,offset=0)=>{
    const path=d<left?e:r.next,ratio=d<left?t+d/e.length:(d-left)/r.next.length
    const clearance=v.length>6?Math.min(.71,path.lane*.36):0
    return at(path,ratio,offset-clearance)
  }
  // Inspect upcoming geometry, slow before bends, and ease around obstacles
  // using the free lane only when the path through it is clear.
  let offset=0,blocked=false
  for(let d=v.length*.5;d<Math.max(14,speed*2.05);d+=2.25){
    let p=routePoint(d)
    if(e.edge.bend&&d<left){
      const q=routePoint(Math.max(0,d-3.5))
      let curvature=Math.abs(wrap(p.yaw-q.yaw))/3.5
      if(curvature>.003)reduce(d-7,Math.sqrt((v.length>6?1.95:3.2)/curvature))
    }
    if(!world.collide(p.x,p.z,v.width*.52))continue
    let alt=routePoint(d,-e.lane*1.75)
    if(!world.collide(alt.x,alt.z,v.width*.62)){
      offset=-e.lane*1.75;reduce(d-4,5)
    }else{blocked=true;reduce(d-v.length*.5-2,0)}
    break
  }
  r.shift=approach(r.shift,offset,offset?3:1.2,dt)
  const look=clamp(2.5+v.base*.35+speed*.46,3.8,13)
  const p=routePoint(look,r.shift)
  const dx=p.x-s.x-Math.sin(s.yaw)*v.base*.5,dz=p.z-s.z-Math.cos(s.yaw)*v.base*.5
  const err=wrap(Math.atan2(-dx,-dz)-s.yaw)
  const angle=Math.atan2(2*v.base*Math.sin(err),Math.max(1.1,Math.hypot(dx,dz)))
  if(Math.abs(angle)>.145)target=Math.min(target,Math.max(4.75,Math.sqrt(v.base*3.75/Math.abs(angle))))
  if(Math.abs(err)>.46)target=Math.min(target,5.3)
  if(Math.abs(err)>1.1)target=Math.min(target,3.8)
  r.idle=speed<.55&&(target>1||blocked)?r.idle+dt:0
  const pathErr=gap(s,at(e,t))
  if(r.idle>4||pathErr>17){
    if(blocked||r.idle>4){let p=routePoint(13);s.x=p.x;s.z=p.z;s.yaw=p.yaw}
    recover(s,world);return stopped
  }
  if(target<.12)return {...stopped,angle}
  let diff=target-s.speed
  return {angle,steer:angle/v.lock,gas:clamp(diff*.32+.065,0,1),brake:clamp(-diff*.31,0,1),hold:target<.1,hand:false}
}
