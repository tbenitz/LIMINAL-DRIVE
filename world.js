// A district is four by four blocks. A road belongs to its north or west
// junction; all four adjoining blocks evaluate the same curve at a seam.
import * as T from 'three'
const B=136, H=B/2, P=Math.PI, sin=Math.sin,cos=Math.cos,
  clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t,
  smooth=x=>(x=clamp(x),x*x*(3-2*x)), axis=x=>smooth((x-19)/(B-38)),
  key=(i,j)=>i+','+j
function hash(seed,i,j,k=0){
  let h=(seed ^ Math.imul(i,0x1c17433d) ^ Math.imul(j,0x718bcd9d) ^ Math.imul(k,0x6a31d2a7))|0
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/4294967296
}
// Population recipes: parcel type, planting per block, lot occupancy,
// lane width (both directions), light pairs, ground, road speed.
export const REGIONS=[
 ['Endless Suburbia','house',11,.98,9.2,3,'grass',13],
 ['The Cul-de-Sac','house',17,.86,8,2,'grass',11],
 ['Midnight Downtown','office',3,1,15,4,'concrete',15],
 ['The Industrial District','factory',3,.78,12,2,'gravel',15],
 ['Forest Highway','woods',90,.04,9,0,'grass',23],
 ['The Forgotten Town','town',9,.54,8,2,'dirt',13],
 ['Infinite Parking','parking',1,0,11,4,'concrete',12],
 ['The Mountain Pass','pass',22,0,8,0,'rock',16],
 ['The Desert Highway','desert',0,.06,10,0,'sand',27],
 ['The Office District','office',8,.88,13,3,'grass',15],
 ['The Coastal Road','coast',10,.27,9,1,'sand',19],
 ['The Rain District','town',14,.87,10,3,'grass',13],
 ['Frozen Suburbia','house',17,.79,8.6,2,'snow',11],
 ['The Abandoned Development','house',6,.33,8,1,'dirt',12],
 ['The Empty Resort','resort',23,.47,8,2,'grass',12],
 ['The Highway Interchange','express',1,0,16,4,'gravel',26],
 ['The Rural Crossroads','farm',6,.21,8,1,'grass',21],
 ['The Fog Valley','valley',28,.18,8.4,1,'grass',17],
 ['The Service Road','factory',1,.29,6.8,1,'dirt',11],
 ['The Forest Community','house',49,.37,7.6,1,'grass',14],
 ['The Endless Neighborhood','house',7,1,9,4,'grass',14],
 ['The Twilight District','town',10,.73,10.5,2,'grass',14],
 ['The Darkened Town','town',14,.79,9,1,'grass',12],
 ['The Empty Business Park','office',5,.54,12.5,3,'grass',16],
 ['The Last Road','last',3,.035,9,0,'dirt',22]
].map(([name,kind,trees,occupancy,width,lights,ground,limit],id)=>({id,name,kind,trees,occupancy,width,lights,ground,limit}))
const urban=r=>[0,1,2,3,5,6,9,11,12,13,14,20,21,22,23].includes(r.id)
const rural=r=>[4,7,8,10,15,16,17,18,19,24].includes(r.id)
const gridMap={
 '0,-1':11,'0,-2':4,'0,-3':7,'0,-4':17,'0,-5':5,'0,-6':10,
 '1,0':9,'2,0':2,'3,0':3,'4,0':6,'5,0':15,'6,0':8,
 '0,1':1,'0,2':20,'0,3':22,'0,4':21,'0,5':13,'0,6':24,
 '-1,0':19,'-2,0':16,'-3,0':12,'-4,0':14,'-5,0':23,'-6,0':18
}
export class World {
 constructor(seed,mode,materials,addChunk=()=>{},removeChunk=()=>{}) {
  this.seed=0x53414c54
  for(const ch of String(seed)) this.seed=Math.imul(this.seed^ch.charCodeAt(0),16777619)
  Object.assign(this,{mode,materials,addChunk,removeChunk,time:0})
  this.chunks=new Map(); this._nodes=new Map(); this._edges=new Map()
  this._bodies=new Map()
  this.edits={} // optional sparse per-block revisions; roads are never reseeded.
 }
 _district(i,j) {
  let u=Math.floor((i+2)/4), v=Math.floor((j+2)/4)
  let r=hash(this.seed,u,v,28)
  let id=this.mode==='shift' ? [3,9,2,23,18,6,15][Math.floor(r*7)] :
    this.mode==='lost' ? [0,1,13,19,20,22,20][Math.floor(r*7)] :
    this.mode==='mystery' ? Math.floor(r*25) :
    gridMap[key(u,v)]??Math.floor(r*25)
  if(u===0&&v===0) id=this.mode==='shift'?9:0
  return REGIONS[id]
 }
 region(x,z) {
  const j=Math.floor((z+H)/B),i=this._col(x,z,j)
  return this._district(i,j)
 }
 node(i,j) {
  let id=key(i,j), n=this._nodes.get(id); if(n) return n
  let r=this._district(i,j), rv=hash(this.seed,i,j,56)
  // Shared elevations vary only near uplands. All four corners around
  // a predominantly flat district are level for building foundations.
  let rough=0
  for(let a=i-1;a<=i;a++)for(let b=j-1;b<=j;b++){
   let m=this._district(a,b).id; rough+=m===7?4.5:m===17?-2.7:m===4?1.2:0
  }
  let x=B*i+(rv-.5)*(rough?24:9)
  if(i===0&&Math.abs(j)<=1) x=0
  let y=rough*(.58+hash(this.seed,i,j,37)*.49)
  let signal=(i===0&&j===0)||[2,9].includes(r.id)||urban(r)&&r.id!==22&&hash(this.seed,i,j,49)<.19
  n={i,j,id,x,y,z:B*j-H,signal}
  this._nodes.set(id,n); return n
 }
 _edge(i,j,vertical) {
  const id=key(i,j)+(vertical?'v':'h')
  if(this._edges.has(id))return this._edges.get(id)
  let a=this.node(i,j), b=this.node(i+!vertical,j+vertical), r=this._district(i,j)
  const ruralLane=!vertical&&rural(r)
  let cul=false
  const dice=hash(this.seed,i,j,219)
  if(!vertical&&!a.signal&&!b.signal && !(i===-1&&j===0)) {
   if(([1,13].includes(r.id)&&dice<.58)||(this.mode==='lost'&&dice<.29)){
    cul=true; b={i:i+.5,j,id:key(i+.5,j),x:a.x+B*.5,y:a.y,z:a.z,signal:false,terminal:true}
   } else if([4,7,8,10,15,17,24].includes(r.id) && (j%3!==0) ||
      [16,18,19].includes(r.id)&&dice<.36 && (j%2!==0)){
    this._edges.set(id,null); return null
   }
  }
  let width=ruralLane?(r.id===15?8.4:6):cul?7:r.width
  let surface=ruralLane&&[4,8,16,17,18,19,24].includes(r.id)?'gravel':'asphalt'
  let bend=vertical ? ((i===0&&j===0)?0:
    ([7,17,4,10].includes(r.id)?(dice>.5?1:-1)*(9+10*Math.abs(dice-.5)*2):
      r.id===15||r.id===8?0:(dice-.5)*(r.id===1?11:3))) : 0
  let bay=vertical&&r.id===10&&this._district(i-1,j).id===10
  let bridge=vertical&&(r.id===15||bay)
  const endWidth=vertical?this._district(i,j+1).width:width
  const widthAt=t=>mix(width,endWidth,smooth((t*B-B+31)/17))
  const dx=t=>mix(a.x,b.x,axis(t*B))+bend*sin(P*clamp((t*B-19)/(B-38)))**2
  const lift=t=>bridge?4.8*sin(P*clamp((t*B-12)/(B-24)))**2:0
  function point(t){
   t=clamp(t)
   const y=mix(a.y,b.y,axis(t*B))+lift(t)
   if(!vertical)return {x:mix(a.x,b.x,t),z:a.z,y,yaw:-P/2,width}
   const slope=(dx(t+.0005)-dx(t-.0005))/(.001*B)
   return {x:dx(t),z:a.z+B*t,y,yaw:Math.atan2(-slope,-1),width:widthAt(t)}
  }
  let length=b.x-a.x
  if(vertical){length=0;let p=a;for(let k=1;k<=16;k++){let q=point(k/16);length+=Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y);p=q}}
  let edge={a,b,id,width,widthAt,length,surface,point,dx,lift,vertical,bridge,bay,bend,cul,r,limit:cul?8:ruralLane?12:r.limit}
  this._edges.set(id,edge); return edge
 }
 edges(n) {
  let {i,j}=n
  if(n.terminal||i%1)return [this._edge(i-.5,j,false)].filter(Boolean)
  let west=this._edge(i-1,j,false)
  return [this._edge(i,j,true),this._edge(i,j-1,true),this._edge(i,j,false),west?.cul?null:west].filter(Boolean)
 }
 phase(node,edge) {
  if(!node?.signal)return 'green'
  let phase=((this.time||0)+hash(this.seed,node.i,node.j,11)*22+(edge.vertical?0:11))%22
  return phase<8.7?'green':phase<10.5?'yellow':'red'
 }
 red(node,edge){ return this.phase(node,edge)!=='green' }
 _col(x,z,j) {
  let i=Math.round(x/B)
  return x<this._edge(i,j,true).dx((z+H-j*B)/B)?i-1:i
 }
 nearestRoad(x,z) {
  const j=Math.floor((z+H)/B),i=this._col(x,z,j)
  let best=Infinity,result
  function candidate(e) {
   if(!e)return
   let t=e.vertical?clamp((z-e.a.z)/B):clamp((x-e.a.x)/(e.b.x-e.a.x))
   let p=e.point(t)
   if(e.vertical&&t>0&&t<1){
    // Project onto the tangent; two refinements suffice even on the pass.
    for(let k=0;k<2;k++){
     const slope=Math.tan(p.yaw)
     t=clamp(t+((x-p.x)*slope+z-p.z)/(B*(1+slope*slope))); p=e.point(t)
    }
   }
   let d=Math.hypot(p.x-x,p.z-z)
   if(d<best){best=d; result={...p,distance:d,t,edge:e}}
  }
  candidate(this._edge(i,j,true));candidate(this._edge(i+1,j,true))
  candidate(this._edge(i,j,false));candidate(this._edge(i,j+1,false))
  return result
 }
 _ground(l,r,t,x){
  const u=axis((x-l.dx(t))*B/(r.dx(t)-l.dx(t))), s=axis(t*B)
  const base=mix(mix(l.a.y,l.b.y,s),mix(r.a.y,r.b.y,s),u)
  if(l.r.id===10){
   // One estuary per coastal row. Its surface and riverbed continue
   // uninterrupted beneath interior bridges, then slope up at the shore.
   let edge=(l.bay?1:smooth((x-l.dx(t)-15)/28))*(r.bay?1:smooth((r.dx(t)-x-15)/28))
   return base-(1.1+2.1*s)*edge*4*s*(1-s)
  }
  const hill=l.r.id===7?14:l.r.id===17?3.8:l.r.id===4?2:0
  return base+hill*16*u*(1-u)*s*(1-s)
 }
 _sample(x,z,surface){
  const j=Math.floor((z+H)/B),i=this._col(x,z,j)
  let l=this._edge(i,j,true),r=this._edge(i+1,j,true)
  let t=(z-l.a.z)/B, dl=x-l.dx(t),dr=r.dx(t)-x
  let v=dl<dr?l:r, d=Math.min(dl,dr)
  let ground=this._ground(l,r,t,x)
  const width=v.widthAt(t)
  if(d<=width/2+.09)return surface?'asphalt':mix(v.a.y,v.b.y,axis(t*B))+v.lift(t)+.027
  let cross=this._edge(i,j+(t>.5?1:0),false)
  if(cross && (Math.min(t,1-t)*B<=cross.width/2&&x<=cross.b.x || cross.cul&&Math.hypot(x-cross.b.x,z-cross.b.z)<11))
   return surface?cross.surface:ground+.027
  if((urban(v.r)&&d<=width/2+2.45)||cross&&urban(cross.r)&&Math.min(t,1-t)*B<=cross.width/2+2.45&&x<cross.b.x)
   return surface?'concrete':ground+.14
  if(v.r.id===15&&Math.abs(d-(width/2+11*sin(P*clamp((t*B-12)/(B-24)))**2+1))<2.15)
   return surface?'asphalt':ground+.035
  if(l.r.id===10&&ground<-.65)return surface?'water':ground
  let plots=this.chunks.get(key(i,j))?.plots
  if(plots) for(let p of plots)if(x>=p[0]&&x<=p[2]&&z>=p[1]&&z<=p[3])return surface?p[4]:ground+.055
  return surface?l.r.ground:ground
 }
 height(x,z){return this._sample(x,z,false)}
 surface(x,z){return this._sample(x,z,true)}
 collide(x,z,r=.3){
  let hit=null
  for(let i=Math.floor((x-r)/16);i<=Math.floor((x+r)/16);i++)
  for(let j=Math.floor((z-r)/16);j<=Math.floor((z+r)/16);j++){
   const bin=this._bodies.get(key(i,j));if(!bin)continue
   for(let b of bin){
    if(Math.abs(x-b.x)>b.w+r||Math.abs(z-b.z)>b.d+r)continue
    let dx=x-b.x,dz=z-b.z
    let ux,uz,target=r
    if(b.line){
     const t=clamp((dx*b.ex+dz*b.ez)/(b.ex*b.ex+b.ez*b.ez),-1,1)
     ux=dx-t*b.ex;uz=dz-t*b.ez;target+=.15
    }else{
     ux=dx-clamp(dx,-b.w,b.w);uz=dz-clamp(dz,-b.d,b.d)
    }
    let n=Math.hypot(ux,uz)
    if(n>=target)continue
    if(n>1e-6){x+=ux*(target/n-1);z+=uz*(target/n-1)}
    else if(b.w-Math.abs(dx)<b.d-Math.abs(dz))x=b.x+(dx>=0?1:-1)*(b.w+r)
    else z=b.z+(dz>=0?1:-1)*(b.d+r)
    hit={x,z,object:b.obj}
   }
  }
  return hit
 }
 _index(chunk,add){
  for(let b of chunk.bodies){
   for(let i=Math.floor((b.x-b.w)/16);i<=Math.floor((b.x+b.w)/16);i++)
   for(let j=Math.floor((b.z-b.d)/16);j<=Math.floor((b.z+b.d)/16);j++){
    let k=key(i,j),bin=this._bodies.get(k)
    if(add){if(!bin)this._bodies.set(k,bin=new Set());bin.add(b)}
    else if(bin){bin.delete(b);if(!bin.size)this._bodies.delete(k)}
   }
  }
 }
 _unload(k,c){
  this._index(c,false);this.removeChunk(c)
  for(let g of c.geom)g.dispose()
  this.chunks.delete(k)
 }
 dispose(){
  for(let [k,c] of this.chunks)this._unload(k,c)
  this._nodes.clear();this._edges.clear();this._bodies.clear()
 }
 update(x,z,yaw=0,draw=220){
  const u=Math.floor(x/B),v=Math.floor((z+H)/B)
  const reach=Math.max(draw||220,105),n=Math.ceil((reach+95)/B)+1
  let todo=[], cold=!this.chunks.size
  for(let [k,c] of this.chunks)if(Math.hypot(c.cx-x,c.cz-z)>reach+188)this._unload(k,c)
  for(let i=u-n;i<=u+n;i++)for(let j=v-n;j<=v+n;j++){
   if(this.chunks.has(key(i,j)))continue
   let dx=i*B+H-x,dz=j*B-z
   let d=Math.hypot(dx,dz)
   if(d>reach+104)continue
   todo.push({i,j,d,score:d+Math.min(48,Math.max(0,(dx*sin(yaw)+dz*cos(yaw))*.28))})
  }
  todo.sort((a,b)=>a.score-b.score)
  let count=0
  for(let item of todo) {
   if(count>=(cold?6:1)&&item.d>135)break
   let chunk=build(this,item.i,item.j)
   this.chunks.set(chunk.id,chunk); this._index(chunk,true);this.addChunk(chunk);count++
  }
  if(this._edges.size>1400||this._nodes.size>1100){
   this._edges.clear();this._nodes.clear()
  }
 }
}

// Merge strips by shared material, keeping the draw count independent of
// how many road markings, lots and pieces of curb a block contains.
const tile={asphalt:5.6,concrete:3.5,gravel:4.5,grass:5.5,sand:6,dirt:4.5,
           rock:7,snow:6,water:16,white:1,yellow:1}
function build(w,i,j){
 const id=key(i,j),left=w._edge(i,j,true),right=w._edge(i+1,j,true),
       top=w._edge(i,j,false),bottom=w._edge(i,j+1,false),region=left.r,
       cx=i*B+H,cz=j*B,z0=cz-H,home=i===0&&j===0,
       group=new T.Group(), objects=[],roads=[],bodies=[],plots=[],geom=[]
 const chunk={id,i,j,cx,cz,group,objects,roads,bodies,plots,geom,region}
 const batch={}, stamp=w.edits[id]||0
 let counter=130
 function rand(){return hash(w.seed,i,j,counter++ +stamp*801)}
 function tri(data,a,b,c){data.push(...a,...b,...c)}
 // Input vertices wind around a patch. Deck surfaces always face up.
 function quad(mat,a,b,c,d){
  let data=batch[mat]??=[]
  const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
  if(up>=0){tri(data,a,b,c);tri(data,a,c,d)}
  if(up<=0){tri(data,c,b,a);tri(data,d,c,a)}
 }
 function rect(mat,x1,z1,x2,z2,y,walk=false){
  quad(mat,[x1,y,z1],[x2,y,z1],[x2,y,z2],[x1,y,z2])
  if(walk)plots.push([Math.min(x1,x2),Math.min(z1,z2),Math.max(x1,x2),Math.max(z1,z2),mat])
 }
 function obj(k,x,y,z,yaw=0,scale=1,extra={},width=0,depth=width){
  let o={id:id+'-'+objects.length,key:k,x,y,z,yaw,scale,...extra}
  objects.push(o)
  if(width>0)bodies.push({x,z,w:width*.5,d:depth*.5,obj:o})
  return o
 }
 function ground(x,z){
  return w._ground(left,right,(z-z0)/B,x)
 }
 const n=(left.a.y||left.b.y||right.a.y||right.b.y||region.id===10||Math.abs(left.bend)>3||Math.abs(right.bend)>3)?32:8
 function groundPoint(a,b){
  const t=b/n, x=mix(left.dx(t),right.dx(t),a/n),y=w._ground(left,right,t,x)
  return [x,y,z0+B*t]
 }
 for(let a=0;a<n;a++)for(let b=0;b<n;b++)quad(region.ground,
    groundPoint(a,b),groundPoint(a+1,b),groundPoint(a+1,b+1),groundPoint(a,b+1))
 if(region.id===10)for(let k=0;k<32;k++){
  const water=(e,t)=>[e.dx(t),-.65,z0+t*B]
  quad('water',water(left,k/32),water(right,k/32),water(right,(k+1)/32),water(left,(k+1)/32))
 }
 function route(e){
  const vertical=e.vertical, L=vertical?B:e.length
  const startW=w._district(e.a.i,e.a.j).width*.5,
        endW=e.cul?0:w._district(e.b.i,e.b.j).width*.5
  const roadHalf=s=>vertical?mix(startW,endW,smooth((s-B+31)/17)):e.width/2
  const crossWidth=(node)=>Math.max(0,...w.edges(node).map(side=>side.vertical===vertical?0:side.width/2))
  const c0=crossWidth(e.a), c1=e.cul?11:crossWidth(e.b)
  const first=vertical?0:startW,last=vertical?L:e.cul?L:L-endW
  const step=vertical?B/32:L/32
  // Half-width of main deck and lengthwise offset from the start of this link.
  const xyz=(s,d,y=0,lift=true)=>{
   const t=clamp(s/L)
   let h=mix(e.a.y,e.b.y,axis(t*B))+y+(lift?e.lift(t):0)
   return vertical?[e.dx(t)+d,h,e.a.z+s]:[e.a.x+s,h,e.a.z+d]
  }
  const strip=(mat,s,t,l,r,h=.027,H2=h,l2=l,r2=r,lift=true)=>quad(mat,
    xyz(s,l,h,lift),xyz(s,r,H2,lift),xyz(t,r2,H2,lift),xyz(t,l2,h,lift))
  let line=[]
  for(let a=0;a<=16;a++)line.push(e.point(a/16))
  roads.push(line)
  let stops=[first,last]
  for(let s=step;s<last;s+=step)if(s>first)stops.push(s)
  const from=c0?c0+4:0,to=c1?L-c1-4:L
  for(let s of [c0,L-c1,from,to,c0+2,L-c1-2,c0+2.49,L-c1-2.49])if(s>first&&s<last)stops.push(s)
  stops=[...new Set(stops)].sort((a,b)=>a-b)
  for(let k=0;k<stops.length-1;k++){
   let s=stops[k],t=stops[k+1],a=roadHalf(s),b=roadHalf(t)
   strip(e.surface,s,t,-a,a,.027,.027,-b,b)
   const marked=e.surface==='asphalt'&&e.width>=8&&!e.cul
   if(marked&&s>=from&&t<=to){
    if(e.r.id===1||e.r.id===13||e.r.id===20){
     if(Math.floor(s/step)%3===0)strip('white',s,t,-.056,.056,.043)
    }else{
     for(let sign of [-1,1])strip('yellow',s,t,.058*sign,.165*sign,.043)
    }
    for(let sign of [-1,1]){
     if((rural(e.r)||e.width>=12)&&e.r.id!==18)strip('white',s,t,
       sign*(a-.48),sign*(a-.35),.042,.042,sign*(b-.48),sign*(b-.35))
     if(e.width>=13&&Math.floor(s/step)%2===0)strip('white',s,t,
       sign*(a*.5-.07),sign*(a*.5+.07),.042,.042,sign*(b*.5-.07),sign*(b*.5+.07))
    }
   }
   for(let sign of [-1,1]){
    if(s>=c0&&t<=L-c1){
     if(urban(e.r)&& (vertical || s>=c0+2.49&&t<=L-c1-2.49)){
      // Gutter, sloping curb, then a set-back concrete walk.
      const curb=(x1,x2,h1,h2=h1,mat='concrete')=>strip(mat,s,t,
       sign*(a+x1),sign*(a+x2),h1,h2,sign*(b+x1),sign*(b+x2))
      curb(-.22,.015,.031,.05)
      curb(.015,.075,.05,.15)
      curb(.075,.25,.15)
      curb(.25,2.45,.136)
      curb(2.45,2.49,.136,0)
     }else if(!e.bridge&&!urban(e.r)){
      strip('gravel',s,t,sign*a,sign*(a+1.1),.024,.012,sign*b,sign*(b+1.1))
     }
    }
    if(e.bridge){
     // Concrete parapets. Open-ended access lanes split off the deck,
     // stay at ground level and merge onto the far approach.
     if(s>=12&&t<=L-12){
      strip('concrete',s,t,sign*(a-.20),sign*(a-.20),-.48,.52,sign*(b-.20),sign*(b-.20))
      strip('concrete',s,t,sign*(a-.20),sign*(a+.18),.52,.52,sign*(b-.20),sign*(b+.18))
      strip('concrete',s,t,sign*(a+.18),sign*(a+.18),.52,-.48,sign*(b+.18),sign*(b+.18))
      const v=xyz(s,sign*(a-.01)),u=xyz(t,sign*(b-.01))
      const ex=(u[0]-v[0])/2,ez=(u[2]-v[2])/2
      bodies.push({x:v[0]+ex,z:v[2]+ez,w:Math.abs(ex)+.15,d:ez+.15,ex,ez,line:true,obj:{key:'parapet'}})
      // Concrete underside and piers carry the deck above ground/water.
      if(sign>0){
       strip('concrete',s,t,-a,a,-.47,-.47,-b,b)
       if((s===B/4||s===B/2||s===3*B/4)&&t-s>1.5){
        const left=xyz(s,-a*.73),right=xyz(s,a*.73)
        const floorY=Math.min(left[1]-e.lift(s/B)-.12,-4)
        const x0=left[0],x1=right[0],z0=left[2]-.7,z1=left[2]+.7
        const box=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]
        for(let k=0;k<4;k++){
         let [xa,za]=box[k],[xb,zb]=box[(k+1)%4]
         quad('concrete',[xa,floorY,za],[xb,floorY,zb],[xb,left[1]-.35,zb],[xa,left[1]-.35,za])
        }
       }
      }
     }
     if(e.r.id===15&&s>=c0&&t<=L-c1){
      const offset=u=>roadHalf(u)+1+11*sin(P*clamp((u-12)/(B-24)))**2
      let x=offset(s),z=offset(t)
      strip('asphalt',s,t,sign*(x-2.15),sign*(x+2.15),.018,.018,sign*(z-2.15),sign*(z+2.15),false)
      strip('white',s,t,sign*(x+1.76),sign*(x+1.86),.031,.031,sign*(z+1.76),sign*(z+1.86),false)
     }
    }
   }
  }
  if(e.cul){
   for(let k=0;k<32;k++){
    let a=k*P/16,b=(k+1)*P/16
    const [x,y,z]=[e.b.x,e.b.y+.043,e.b.z]
    tri(batch.asphalt??=[],[x,y,z],[x+11*cos(b),y,z+11*sin(b)],[x+11*cos(a),y,z+11*sin(a)])
   }
  }
  for(let end of [0,1]){
   let node=end?e.b:e.a;if(!node.signal)continue
   let sign=(end?-1:1)*(vertical?1:-1), side=end?c1:c0
   let stop=(d)=>end?L-side-d:side+d
   const edge=roadHalf(stop(1)),q=xyz(stop(1.34),sign*(edge+1.35),urban(e.r)?.137:0)
   obj('signal',q[0],q[1],q[2],vertical?(end?0:P):(end?P/2:-P/2),1,{node,edge:e},.31)
   strip('white',stop(3.46),stop(3.78),sign*.16,sign*(edge-.34),.051)
   if(urban(e.r))for(let d=-edge+.5;d<edge-.65;d+=1.08)strip('white',stop(.53),stop(2.59),d,d+.51,.051)
  }
  if(e.r.lights){
   const m=e.r.lights*2
   for(let k=0;k<m;k++){
    const sign=k%2?1:-1,s=m===6?15+k*(L-30)/(m-1):13+(L-26)*k/(m-1)
    if(s<c0+4||s>L-c1-4)continue
    let q=xyz(s,sign*(roadHalf(s)+(e.bridge?.03:.66)),urban(e.r)?.136:.02)
    obj('lamp',q[0],q[1],q[2],vertical?sign*P/2:sign>0?0:P,1,{region:e.r.id},.24)
   }
  }
 }
 route(left)
 if(top)route(top)
 const reserve=[]
 function vacant(x,z,hx,hz=hx){
   return !reserve.some(p=>Math.abs(x-p.x)<hx+p.hx && Math.abs(z-p.z)<hz+p.hz)
 }
 function reserveSite(x,z,hx,hz=hx){reserve.push({x,z,hx,hz})}
 // Road-fronted parcels. Setbacks, curb cuts and parking pads are
 // measured from each street's actual centerline, never from the block grid.
 const kinds={
   house:[14,12,8],shop:[20,14,5],office:[22,20,5],factory:[27,22,3],
   barn:[14,18,1],motel:[30,14,1],gas:[25,18,1],room:[12,10,1]
 }
 let lastIndex=-1, totalRooms=0
 const blockSalt=hash(w.seed,i,j,51), district=region.kind
 const roomHere=home||blockSalt<.64||i===-1&&j===0||i===0&&j===-1
 function row(e,sign,side){
  if(!e||e.bridge||region.id===6||region.id===7||region.id===15)return
  const vertical=e.vertical,commercial=['office','factory','town','resort'].includes(district)
  const count=vertical?(commercial?(district==='office'?4:3):region.id===1?4:5):
     (e.cul||commercial?1:2)
  const front=vertical?(sign>0?P/2:-P/2):(sign>0?0:P)
  for(let k=0;k<count;k++){
   const starter=home&&side===0&&k===1
   const room=starter||(!home&&!totalRooms&&roomHere&&side===0&&k===Math.floor(count/2))
   const selection=hash(w.seed,i,j,2000+side*50+k)
   let type=district
   if(district==='office')type=region.id===2&&selection<.42?'shop':'office'
   if(district==='factory')type=selection<.2?'shop':'factory'
   if(district==='town')type=selection<.42?'house':selection<.46?'gas':selection<.57?'office':'shop'
   if(district==='farm')type=selection<.37?'barn':'house'
   if(district==='valley'||district==='woods'||district==='coast')type='house'
   if(district==='resort')type=selection<.29?'house':selection<.48?'shop':'motel'
   if(district==='desert'||district==='last')type=selection<.34?'motel':selection<.7?'gas':'shop'
   if(!room&&selection>region.occupancy&&!(home&&side===0))continue
   if(room&&region.occupancy<.15&&!(home||blockSalt<.07))continue
   const base=room?'room':type
   if(!kinds[base])continue
   let [width,depth,variants]=kinds[base]
   let variant=Math.floor(rand()*variants)
   if(variant===lastIndex)variant=(variant+1)%variants
   const key=base+(variants===1?'':variant)
   const scalar=room?1:.91+rand()*.14
   width*=scalar; depth*=scalar
   const spot=vertical?(15+(k+.5)*(B-30)/count):e.cul?e.length-14:(e.length/2+(k-(count-1)/2)*23)
   const q=e.point(spot/(vertical?B:e.length))
   let edge=e.width*.5,forecourt=(room?11.6:commercial&&type!=='house'?9+rand()*2:8+rand()*4.9)
   let distance=edge+forecourt+depth/2
   const site=(dist,offset=0)=>vertical?[q.x+dist*sign,q.z+offset]:[q.x+offset,q.z+dist*sign]
   const [x,z]=site(distance),hx=(vertical?depth:width)/2,hz=(vertical?width:depth)/2
   const y=ground(x,z)
   if(Math.abs(x-cx)+hx>H-7||Math.abs(z-cz)+hz>H-7||!vacant(x,z,hx+.7,hz+.7))continue
   if(Math.abs(q.y-y)>.12||Math.abs(ground(x-hx,z-hz)-ground(x+hx,z+hz))>.24)continue
   reserveSite(x,z,hx+.5,hz+.5)
   lastIndex=variant
   const extent=type==='house'?.925:.96
   let building=obj(key,x,y+.035,z,front,scalar,
    {type:['office','shop','factory'].includes(type)?type:'house',region:region.id},
    room?0:hx*2*extent,hz*2*extent)
   if(room){totalRooms++;building.id=id+'-entry-'+side+'-'+k}
   // A level concrete foundation is also the threshold height.
   rect('concrete',x-hx-.18,z-hz-.18,x+hx+.18,z+hz+.18,y+.035,true)
   function pad(begin,end,mid,width,mat='concrete',elevation=.055,walk=true){
    const [ax,az]=site(begin,mid-width/2),[bx,bz]=site(end,mid+width/2)
    rect(mat,ax,az,bx,bz,y+elevation,walk)
    if(walk)reserveSite((ax+bx)/2,(az+bz)/2,Math.abs(bx-ax)/2,Math.abs(bz-az)/2)
   }
   const full=type!=='house'&&!room
   // Offsets measured at the garage bay and porch of each GLB, as seen
   // from its street. Mirror on opposite sides of the same road.
   const hand=vertical?sign:-sign
   const garages=[-.19,.378,.315,0,.354,0,0,.356],doors=[.276,-.095,-.076,-.018,.04,.078,.042,-.148]
   const garage=base==='house'?garages[variant]:0
   const porch=base==='house'?doors[variant]*hand*width:0
   const preferred=starter?1:rand()<.5?-1:1
   const driveSide=garage?Math.sign(garage)*hand:preferred
   const offset=garage?garage*width*hand:driveSide*(room?4.5:Math.min(5.9,width*.41))
   const fore=edge+forecourt
   if(full){
    pad(edge+2.36,fore+.15,0,width-.4,'asphalt')
    pad(edge+.09,edge+2.41,0,4.8,'concrete',.068)
    for(let s=-2;s<=2;s++){
     pad(fore-6,fore-1.1,s*3.12,.095,'white',.069,false)
    }
   }else{
    pad(edge+.16,fore+.19,offset,3.8,type==='barn'?'gravel':'concrete')
    pad(edge+2.4,fore+.16,porch,1.23,'concrete',.048)
   }
   if(starter||rand()<(full?.57:.21)){
    const [px,pz]=site(fore-3.9,full?driveSide*4.68:offset)
    const pick=rand()
    let vehicle=type==='factory'?4:full?(pick<.17?6:pick<.27?5:pick<.35?7:Math.floor(rand()*5)):Math.floor(rand()*4)
    obj('car',px,y+.061,pz,front+(rand()<.46?0:P),1,{vehicle})
   }
   if(type==='house'){
    // Street tree on the opposite side from the vehicle apron; avoid
    // repeated double rows and keep the public walk free.
    if(rand()<.76||starter){
     const [tx,tz]=site(edge+4.96+rand(),-driveSide*6.88)
     const pine=region.id===12||region.id===19
     const scale=.78+rand()*.52
     const tree=pine?3:Math.floor(rand()*3),rotation=rand()*P*2
     if(pine&&vacant(tx,tz,vertical?1.32:5,vertical?5:1.32)){
      const d=4.1*scale
      const o=obj('tree3',tx,ground(tx,tz)-.055,tz,front,scale,{},.38*scale)
      for(let side of [-d,d])bodies.push({x:tx+(vertical?0:side),z:tz+(vertical?side:0),w:.18,d:.18,obj:o})
      reserveSite(tx,tz,vertical?1.4:5,vertical?5:1.4)
     }else{
      obj('tree'+(pine?0:tree),tx,ground(tx,tz)-.055,tz,rotation,scale,{},.38*scale)
      reserveSite(tx,tz,2.25)
     }
    }
    if(rand()<.69){
     const [bx,bz]=site(fore-1.26,-driveSide*(2.1+rand()*2.3))
     obj('bush'+Math.floor(rand()*2),bx,ground(bx,bz)-.03,bz,rand()*P,.73+rand()*.7)
    }
   }else if(rand()<.67){
    const [dx,dz]=site(fore-1.65,-driveSide*7.9)
    const dump=type==='factory'||type==='barn'||rand()<.26
    if(!room)obj(dump?'dumpster':'bench',dx,y+.055,dz,front,1,{},vertical?1:2.1,vertical?2.1:1)
   }
  }
 }
 row(left,1,0);row(right,-1,1);row(top,1,2);row(bottom,-1,3)
 if(region.id===6){
  // Parking fields alternate two-way aisles and nose-to-nose stalls.
  rect('asphalt',cx-50,z0+14,cx+50,z0+B-14,.051,true)
  for(let aisle=-2;aisle<=2;aisle++){
   const z=cz+aisle*19.5
   rect('white',cx-44,z,cx+44,z+.116,.067)
   for(let bay=-14;bay<=14;bay++){
    let x=cx+bay*3.1
    rect('white',x,z-5.55,x+.092,z+5.55,.065)
    if(bay<14&&rand()<.031)obj('car',x+1.56,.06,z+(rand()<.5?2.93:-2.93),rand()<.5?P:0,1,{vehicle:Math.floor(rand()*8)})
   }
   for(let sign of [-1,1])obj('lamp',cx+sign*45,.054,z,sign*P/2,1.23,{region:6},.35)
  }
 }
 if(urban(region)&&!left.bridge){
  let p=left.point(.19)
  obj('hydrant',p.x+left.width/2+1.94,p.y+.14,p.z,P/2,1,{},.38)
  if(region.id===9||region.id===2||region.id===23){
   let p=left.point(.5)
   const x=p.x+left.width/2+1.47
   obj('shelter',x,p.y+.139,p.z,P/2,1,{},1.23,3.2)
   const bx=p.x+left.width/2+4.35
   if(blockSalt<.35&&!objects.some(o=>o.key==='car'&&Math.abs(o.x-bx)<5&&Math.abs(o.z-p.z)<9)){
    rect('asphalt',bx-1.93,p.z-7.1,bx+1.93,p.z+7.1,p.y+.075,true)
    obj('car',bx,p.y+.08,p.z,0,1,{vehicle:8})
   }
  }
 }
 // A sparse inner grove, with different planting densities at roads and
 // lot backs. All solids are indexed before their chunk becomes drivable.
 const abundance=region.trees
 const stone=[7,8,10,17].includes(region.id)
 const forest=abundance>=28
 const amt=abundance+(stone?17:0)
 for(let n=0,placed=0;n<amt*6&&placed<amt;n++){
  const z=z0+11+rand()*(B-22),t=(z-z0)/B
  const x=mix(left.dx(t),right.dx(t),rand())
  const dist=Math.min(x-left.dx(t),right.dx(t)-x)
  if(dist<(region.id===15?29:forest||stone?7.9:11.1)|| !vacant(x,z,2.35))continue
  if((top?.cul&&Math.hypot(x-top.b.x,z-z0)<14)||(bottom?.cul&&Math.hypot(x-bottom.b.x,z-z0-B)<14))continue
  const y=ground(x,z)
  if(region.id===10&&y<-.72)continue
  const rock=stone&&placed<17, fir=forest?rand()<.7:[7,12].includes(region.id)
  const scale=rock?.62+rand()*1.31:forest?.9+rand()*.9:.73+rand()*.7
  const k=rock?'rock'+Math.floor(rand()*2):'tree'+(fir?3:Math.floor(rand()*3))
  const rotation=rand()*P*2
  const yaw=fir&&!rock&&dist<18?P/2:rotation
  if(fir&&!rock){
   const d=4.16*scale
   const dx=d*cos(yaw),dz=-d*sin(yaw)
   if(!vacant(x+dx,z+dz,1.45)||!vacant(x-dx,z-dz,1.45)||Math.abs(z-cz)+Math.abs(dz)>H-9)continue
   if(Math.abs(y-ground(x+dx,z+dz))>.48||Math.abs(y-ground(x-dx,z-dz))>.48)continue
  }
  const o=obj(k,x,y-(rock?.25:.09),z,yaw,scale,{},(rock?1.98:.385)*scale)
  if(fir&&!rock)for(let side of [-1,1]){
   const tx=x+side*4.16*scale*cos(yaw),tz=z-side*4.16*scale*sin(yaw)
   bodies.push({x:tx,z:tz,w:.18*scale,d:.18*scale,obj:o})
   reserveSite(tx,tz,1.55)
  }
  reserveSite(x,z,rock?1.65:2.4)
  placed++
 }
 for(let [k,pos] of Object.entries(batch)){
  const uv=new Float32Array(pos.length*2/3),period=tile[k]||4
  // Rebase UVs by whole periods to retain precision miles from the origin.
  const su=Math.floor(cx/period),sv=Math.floor(cz/period)
  for(let n=0,t=0;n<pos.length;n+=3){
   uv[t++]=pos[n]/period-su; uv[t++]=pos[n+2]/period-sv
   pos[n]-=cx;pos[n+2]-=cz
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  g.computeVertexNormals()
  let mesh=new T.Mesh(g,w.materials[k]||w.materials.concrete)
  mesh.position.set(cx,0,cz)
  mesh.receiveShadow=true;mesh.name=k
  group.add(mesh);geom.push(g)
 }
 return chunk
}
