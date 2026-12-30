import * as T from 'three'

// Detail is batched by surface. Every location uses the same four materials,
// including the two intensity states for fittings, with independent power.
const palettes=new WeakMap(), PI=Math.PI, Q=PI/2
function palette(m){
  if(palettes.has(m))return palettes.get(m)
  function pbr(source,weight){
    let mat=source.clone()
    mat.vertexColors=true;mat.side=T.DoubleSide;mat.normalScale.setScalar(weight)
    mat.color.setRGB(2.15,2.35,2.65);mat.roughness=.85
    return mat
  }
  const p={
    shell:pbr(m.concrete,.31),stone:pbr(m.rock||m.concrete,.72),
    glass:new T.MeshStandardMaterial({color:0xaac5d5,metalness:.52,roughness:.14,transparent:true,opacity:.23,
      depthWrite:false,envMapIntensity:1.2,side:T.DoubleSide}),
    lit:new T.MeshBasicMaterial({color:new T.Color(3.7,3.4,3),vertexColors:true,side:T.DoubleSide}),
    off:new T.MeshStandardMaterial({color:0xaaa596,vertexColors:true,side:T.DoubleSide})
  }
  // Sealed wall finish keeps the source concrete grain. The same tile
  // material at full contrast is restricted to the actual floor slab.
  p.shell.customProgramCacheKey=()=> 'painted-architecture'
  p.shell.onBeforeCompile=shader=>{
    shader.vertexShader='varying float coat;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoat=max(step(.025,position.y),1.-step(.8,normal.y));')
    shader.fragmentShader='varying float coat;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 paint=diffuseColor.rgb;
      #include <map_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,paint*vec3(.286,.264,.242),coat*.77);
    `)
  }
  p.glass.forceSinglePass=true;palettes.set(m,p);return p
}
const fixtureSizes={
  sofa:[2.30,1.03],cabinet:[1,.75],desk:[1.62,.81],phone:[.24,.20],
  chair:[.63,.56],vending:[1.03,.99],book:[.88,.38],shelf:[1.85,.64],bed:[1.8,2.18],bench:[1.8,.96]
}
export function buildRoom(o,materials){
  const mats=palette(materials),group=new T.Group(),fixtures=[],bulbs=[],solids=[],data={}
  group.name=o.id;group.position.set(o.x,o.y,o.z);group.rotation.y=o.yaw
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw)
  const global=(x,y,z)=>({x:o.x+x*c+z*s,y:o.y+y,z:o.z+z*c-x*s})
  const local=(x,z)=>[(x-o.x)*c-(z-o.z)*s,(x-o.x)*s+(z-o.z)*c]
  const house=o.type==='house',office=o.type==='office',shop=o.type==='shop',mill=o.type==='factory'
  const H=house?2.88:mill?4.62:office?3.26:3.46
  const hash=[...o.id].reduce((a,b)=>Math.imul(a^b.charCodeAt(0),16777619),131)>>>0
  const flip=hash&1?-1:1
  const wall=house?[0xe2d5bc,0xbacbcc,0xdad8ca,0xc3c1ab][hash%4]:mill?0xabb5b8:0xe1e4e2
  const accent=house?[0x384c44,0x355467,0x82493c,0x465765][hash%4]:office?0x204158:mill?0xb27338:0x973932
  const frame=house?0xfff6e0:0x45525c,metal=0x4b4c50,plaster=house?0xebe3d6:0xebecee
  const lampTint=house?0xffcb88:shop?0xffe4c3:mill?0xffdcaa:0xd7efff
  const shadeTint=0x333337
  const col=new T.Color()
  function face(m,color,a,b,d,e){
    const buf=data[m]??={p:[],uv:[],rgb:[]}
    col.setHex(color)
    const u=Math.hypot(...a.map((v,k)=>v-b[k]))*.36
    const v=Math.hypot(...a.map((v,k)=>v-e[k]))*.36
    const phase=(a[0]+a[2])*.17
    for(let p of [a,b,d,a,d,e]){
      buf.p.push(...p);buf.uv.push(phase+(p===a||p===e?0:u),p===a||p===b?0:v)
      let ao=m!=='lit'&&p[1]<.17?.73:1
      buf.rgb.push(col.r*ao,col.g*ao,col.b*ao)
    }
  }
  // Closed joinery sections with continuous UVs and physical reveal depth.
  function section(x,y,z,w,h,d,color,m='shell'){
    let a=x-w/2,b=x+w/2,f=z-d/2,r=z+d/2,g=y+h
    const af=[a,y,f],ar=[a,y,r],bf=[b,y,f],br=[b,y,r]
    const A=[a,g,f],B=[b,g,f],C=[a,g,r],D=[b,g,r]
    face(m,color,bf,af,A,B);face(m,color,ar,br,D,C)
    face(m,color,af,ar,C,A);face(m,color,br,bf,B,D)
    face(m,color,C,D,B,A);face(m,color,af,bf,br,ar)
  }
  function hit(x,z,w,d){solids.push([x,z,w*.5,d*.5])}
  const FLOOR=.022
  function prop(key,x,z,yaw=0,scale=1,y=FLOOR){
    x*=flip;yaw*=flip
    const [w,d]=fixtureSizes[key]
    if(key!=='phone'){
      const rotated=Math.abs(Math.sin(yaw))>.5
      hit(x,z,(rotated?d:w)*scale*.96,(rotated?w:d)*scale*.96)
    }
    let p={key,id:o.id+'/f'+fixtures.length,...global(x,y,z),yaw:o.yaw+yaw,scale}
    fixtures.push(p);return p
  }
  function partition(x,z,w,d){
    x*=flip
    hit(x,z,w,d);section(x,FLOOR,z,w,H-FLOOR,d,plaster)
    section(x,FLOOR,z,w+.04,.112,d+.04,frame)
    section(x,H-.092,z,w+.032,.092,d+.032,frame)
  }
  function light(x,z,l=1.04,bulb=true){
    x*=flip
    section(x,H-.113,z,l+.08,.101,.42,metal)
    section(x,H-.127,z,l,.03,.34,lampTint,'lit')
    if(bulb)bulbs.push(global(x,H-.43,z))
  }
  const door=global(0,.03,-5)
  const span=mill?1.23:office?1.04:.94
  // Axis-aligned facade frame with a glazed reveal, sub-sill and transom.
  function elevation(side,sign,slots){
    const pos=sign*(side?5.90:4.9)
    function cut(a,b,bottom,top,tint=wall,depth=.2,bias=0,m='shell'){
      if(b-a<.001||top-bottom<.001)return
      let u=(a+b)/2,v=pos+bias*sign
      if(side)section(v,bottom,u,depth,top-bottom,b-a,tint,m)
      else section(u,bottom,v,b-a,top-bottom,depth,tint,m)
    }
    const half=side?4.8:6
    let start=-half
    for(const [u,w,b,h,panes] of slots){
      let a=u-w*.5,k=u+w*.5
      cut(start,a,0,H);cut(a,k,0,b);cut(a,k,h,H)
      const gauge=house?.067:.058
      for(const q of [a,k])cut(q-gauge,q+gauge,b,h+.07,frame,.27)
      cut(a-.14,k+.14,h,h+.084,frame,.292)
      if(b>0){
        cut(a-.14,k+.14,b-.073,b+.026,frame,.36,.018)
        cut(a+.01,k-.01,b,h,0xffffff,.01,0,'glass')
        for(let n=1;n<panes;n++){
          let t=a+w*n/panes
          cut(t-.027,t+.027,b,h,frame,.107)
        }
        cut(a,k,h-(h-b)*.29-.02,h-(h-b)*.29+.02,frame,.095)
        if(house&&!side&&sign<0){
          for(const q of [a-.255,k+.255]){
            cut(q-.142,q+.142,b-.015,h+.074,accent,.06,.155)
            for(let y=b+.045;y<h;y+=.119)cut(q-.127,q+.127,y,y+.025,shadeTint,.05,.176)
          }
        }
      }
      start=k
    }
    cut(start,half,0,H)
    cut(-half,half,H-.18,H-.073,frame,.242)
    if(side||sign===1)cut(-half,half,.03,.163,accent,.24)
    else for(const q of [-1,1])cut(q<0?-half:span,q<0?-span:half,.03,.163,accent,.24)
  }
  const frontShape=house?[2.06,.91,2.18,2]:office?[3.83,.38,2.88,3]:shop?[4.15,.52,2.82,3]:[2.99,2.24,3.84,4]
  elevation(false,-1,[[-3.42,...frontShape],[0,span*2,0,mill?3.43:2.42,0],[3.42,...frontShape]])
  for(let a of [-1,1]){
    const shape=house?[1.57,1.01,2.19,2]:office?[3.35,.47,2.89,3]:shop?[1.92,1.91,2.79,2]:[3.15,2.68,3.94,4]
    elevation(true,a,[[-2.44,...shape],[2.54,...shape]])
    hit(a*5.9,0,.2,10)
    hit(a*(3+span*.5),-4.9,6-span,.2)
  }
  const high=mill?[4,2.72,3.88,4]:[1.8,1.13,2.24,2]
  elevation(false,1,[[-3.69,...high],[3.69,...high]])
  hit(0,4.9,12,.2)
  section(0,-.11,0,11.94,.112,9.94,shadeTint)
  section(0,H,0,12.17,.17,10.17,plaster)
  section(0,-.06,-5.42,span*2+.45,.088,.98,0xc2bebb)
  // Open leaf resting against the inside of the entry, with clear passage.
  if(!mill){
    section(span-.074,.036,-4.34,.077,2.33,.891,accent)
    for(let y of [.19,1.13])section(span-.074,y,-4.34,.10,y<1?.8:1.09,.74,house?frame:metal)
    section(span-.17,.993,-4.069,.134,.048,.218,metal)
    hit(span-.074,-4.34,.08,.891)
  }
  // A hipped residential roof, a stepped retail parapet or a twin industrial
  // roof monitor. No exterior shell blocks the front aperture.
  if(house){
    const h=H+.17,top=h+2.01,roof=0x665b53
    const A=[-6.48,h,-5.5],B=[6.48,h,-5.5],C=[6.48,h,5.5],D=[-6.48,h,5.5],E=[-1.71,top,0],F=[1.71,top,0]
    face('stone',roof,B,A,E,F);face('stone',roof,D,C,F,E)
    face('stone',roof,A,D,E,E);face('stone',roof,C,B,F,F)
    section(0,H+.073,0,12.98,.124,11.02,accent)
    section(0,H+.026,0,12.86,.061,10.94,frame)
    section(0,top-.02,0,3.48,.074,.14,accent)
    section(-3.07,H,4.53,1.02,4.49-H,.79,0x9e7e65,'stone')
    section(-3.07,4.48,4.53,1.138,.147,.9,shadeTint,'stone')
    section(0,2.525,-5.8,3.57,.16,1.79,frame)
    section(0,2.678,-5.8,3.71,.1,1.86,accent)
    for(let x of [-1.47,1.47]){
      hit(x,-6.34,.31,.31)
      section(x,0,-6.34,.35,.59,.35,0x96745a,'stone')
      section(x,.585,-6.34,.37,.083,.37,frame)
      section(x,.65,-6.34,.193,1.77,.193,frame)
      section(x,2.412,-6.34,.28,.116,.28,frame)
    }
  }else{
    section(0,H+.08,0,12.42,.18,10.43,metal)
    for(let side of [-1,1]){
      section(0,H+.22,side*4.96,12.12,.316,.17,wall)
      section(side*5.977,H+.22,0,.17,.316,9.8,wall)
      section(0,H+.53,side*4.96,12.21,.052,.28,metal)
      section(side*5.977,H+.53,0,.28,.052,9.8,metal)
    }
    if(mill){
      for(let x of [-3,3]){
        const t=H+1.48
        face('stone',0x637585,[x-2.34,H+.25,-4.5],[x-2.34,H+.25,4.5],[x+1,t,4.5],[x+1,t,-4.5])
        section(x+1,H+.25,0,.12,1.23,9,accent)
        for(let z of [-4.5,4.5])face('shell',wall,[x-2.34,H+.25,z],[x+1,H+.25,z],[x+1,t,z],[x-2.34,H+.25,z])
      }
      for(let x=-5.83;x<6;x+=.37){
        if(Math.abs(x)>1.36)section(x,.16,-5.003,.069,1.99,.08,0x818883)
      }
      for(let z of [-3,0,3])section(0,H-.27,z,11.85,.235,.263,metal)
    }else{
      section(0,2.953,-5.56,12.3,.196,1.51,accent)
      section(0,3.138,-6.271,12.32,shop?.529:.157,.129,accent)
      if(shop){
        for(let x=-5.87;x<5.76;x+=.595){
          face('shell',0xffedc4,[x,3.151,-6.344],[x+.236,3.151,-6.344],[x+.351,3.652,-6.344],[x+.115,3.652,-6.344])
        }
      }
      section(0,2.899,-6.21,11.97,.047,.073,shop?0xffe8bb:0xd1e1ed,'lit')
      for(let x of [-5.79,-1.28,1.28,5.79])section(x,.01,-5.051,.235,2.96,.148,frame)
      if(office){
        for(let x=-5;x<=5;x++)section(x,H-.039,0,.026,.04,9.6,0x737981)
        for(let z=-4;z<=4;z++)section(0,H-.037,z,11.62,.038,.023,0x737981)
      }
    }
  }
  section(0,2.436,-5.21,.45,.053,.26,metal)
  section(0,2.41,-5.21,.39,.034,.21,lampTint,'lit')
  let phone
  function telephoneDesk(x,z,yaw){
    prop('desk',x,z,yaw)
    phone=prop('phone',x+.42*Math.cos(yaw)-.13*Math.sin(yaw),z-.42*Math.sin(yaw)-.13*Math.cos(yaw),yaw,1,FLOOR+.759)
    prop('chair',x-.11*Math.cos(yaw)-.914*Math.sin(yaw),z+.11*Math.sin(yaw)-.914*Math.cos(yaw),yaw+PI)
  }
  if(house){
    // Living room, galley and bedroom meet along a short hall.
    partition(-3.39,.72,4.82,.148);partition(1.118,.72,1.25,.148)
    partition(1.689,2.71,.14,4.1)
    prop('bed',-3.74,3.53)
    prop('cabinet',-5.28,4.33,0,.8)
    prop('book',-1.61,4.49)
    prop('book',-.695,4.49)
    prop('sofa',-5.087,-2.595,-Q)
    prop('book',-5.12,.399)
    telephoneDesk(-2.418,.143,0)
    for(let i=0;i<4;i++)prop('cabinet',2.168+i*.982,4.376,0,.98)
    prop('cabinet',5.343,3.332,Q);prop('cabinet',5.343,2.325,Q)
    prop('shelf',5.391,-2.73,Q)
    prop('sofa',3.53,-4.012,PI,.81)
    light(-1.92,-1.4,.52);light(3.243,2.22,.82);light(-2.494,2.883,.52,false)
  }else if(office){
    partition(-4.096,-.28,3.4,.154);partition(3.65,-.28,4.3,.154)
    partition(-1.09,2.248,.145,4.96)
    prop('sofa',-4.877,-2.43,-Q)
    prop('vending',-3.53,-.917)
    telephoneDesk(2.954,-1.94,PI)
    prop('cabinet',5.225,-1.159,Q)
    prop('book',-4.05,4.52);prop('book',-3.11,4.52)
    prop('desk',-2.78,2.757)
    prop('chair',-2.78,1.84,PI)
    for(let x of [.61,3.65]){
      prop('desk',x,2.74)
      prop('chair',x,1.8,PI)
      prop('cabinet',x+.53,4.334)
    }
    light(.68,-2.023);light(2.1,2.29);light(-3.64,2.25,1.17,false)
  }else if(shop){
    partition(3.96,2.16,3.68,.17);partition(-2.9,2.16,5.8,.17)
    for(let x of [-4.97,-2.294])for(let z of [-1.903,.01])prop('shelf',x,z,-Q)
    prop('vending',4.98,-3.821,PI)
    telephoneDesk(2.621,-.86,Q)
    prop('cabinet',5.31,1,Q)
    prop('shelf',-3.84,4.395);prop('shelf',-1.72,4.395)
    prop('shelf',3.47,4.395)
    light(2.55,-.73,1.57);light(-2.6,-1.49,1.65);light(0,3.52,1.72,false)
  }else{
    partition(1.74,2.383,.15,4.82);partition(4.786,.02,2.03,.15)
    for(let z of [-3.48,-1.45,.58,2.66])prop('shelf',-5.32,z,-Q,1.04)
    prop('bench',-2.67,4)
    prop('shelf',-.35,4.28,0,1.1)
    prop('vending',5.18,-1.311,Q)
    telephoneDesk(4.077,3.283,0)
    prop('cabinet',5.20,2.842,Q,.8)
    prop('cabinet',5.20,1.954,Q,.8)
    light(-1.3,-1.684,2.07);light(3.638,2.554,1.23)
  }
  // Vertex-bake contact occlusion into the floor under furniture and
  // along the baseboards. No extra transparent shadow draw calls.
  const slab=data.shell, tint=house?0xb9a082:mill?0x8e9095:0xb1b5ba
  function vertex(x,z){
    let visibility=1
    for(let [a,b,w,d] of solids){
      let r=Math.max(Math.abs(x-a)-w,Math.abs(z-b)-d)
      visibility=Math.min(visibility,.39+.61*Math.max(0,r)*1.84)
    }
    col.setHex(tint).multiplyScalar(visibility)
    slab.p.push(x,FLOOR,z);slab.rgb.push(col.r,col.g,col.b)
    slab.uv.push(.39*x,.39*z)
  }
  for(let i=0;i<30;i++)for(let j=0;j<25;j++){
    const x1=i*.4-6,x2=x1+.4,z1=j*.4-5,z2=z1+.4
    vertex(x1,z2);vertex(x2,z2);vertex(x2,z1)
    vertex(x1,z2);vertex(x2,z1);vertex(x1,z1)
  }
  let switching
  for(const [key,d] of Object.entries(data)){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(d.p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(d.uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(d.rgb,3))
    g.computeVertexNormals()
    const mesh=new T.Mesh(g,mats[key])
    mesh.name='architecture/'+key
    mesh.castShadow=mesh.receiveShadow=key==='shell'||key==='stone'
    group.add(mesh)
    if(key==='lit')switching=mesh
  }
  return {
    group,fixtures,bulbs,door,phone,
    power(on){switching.material=on?mats.lit:mats.off},
    contains(x,z){let [a,b]=local(x,z);return Math.abs(a)<5.94&&Math.abs(b)<4.99},
    collide(x,z,r=.33){
      if(Math.abs(o.x-x)>8+r||Math.abs(o.z-z)>8+r)return null
      let [a,b]=local(x,z),changed=false
      for(const [cx,cz,w,d] of solids){
        let ax=a-cx,az=b-cz
        if(Math.abs(ax)>=w+r||Math.abs(az)>=d+r)continue
        let dx=ax-Math.max(-w,Math.min(w,ax)),dz=az-Math.max(-d,Math.min(d,az))
        const l=Math.hypot(dx,dz)
        if(l>=r)continue
        if(l>1e-6){a+=dx*(r/l-1);b+=dz*(r/l-1)}
        else if(w-Math.abs(ax)<d-Math.abs(az))a=cx+(w+r)*(ax<0?-1:1)
        else b=cz+(d+r)*(az<0?-1:1)
        changed=true
      }
      if(!changed)return null
      const pos=global(a,0,b)
      return {x:pos.x,z:pos.z}
    }
  }
}
