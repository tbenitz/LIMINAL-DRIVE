import * as T from 'three'
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js'
import {VEHICLES} from './vehicle.js'
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), mix=(a,b,w)=>a+(b-a)*w
const V=T.Vector3, C=T.Color, uni=value=>({value}), PI=Math.PI
const noise=`
float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`
const weathers={
 clear:[0,0,0,0,.08],overcast:[0,0,.13,1,.32],rain:[.46,0,.23,.63,.33],downpour:[1,0,.45,.95,.66],
 thunder:[1,0,.42,1,1],fog:[0,0,.96,.72,.12],mist:[0,0,.42,.28,.08],snow:[0,.65,.34,.9,.27],
 blizzard:[0,1,.83,1,1],wind:[0,0,.08,.34,1],moon:[0,0,.02,.05,.06]
}
export class View {
 constructor(canvas){
  const r=this.r=new T.WebGLRenderer({canvas,powerPreference:'high-performance',alpha:false,antialias:false})
  r.shadowMap.type=T.PCFSoftShadowMap
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(63,1,.055,700)
  this.scene.fog=new T.FogExp2(0x6e788e,.012)
  const add=o=>{this.scene.add(o);return o}
  this.hemi=add(new T.HemisphereLight(0xa4c4ff,0x9c8178,1))
  this.sun=add(new T.DirectionalLight(0xffd6a5,1))
  add(this.sun.target);this.sun.shadow.bias=-.0003;this.sun.shadow.normalBias=.065
  Object.assign(this.sun.shadow.camera,{left:-35,right:35,bottom:-35,top:35,near:1,far:125});this.sun.shadow.camera.updateProjectionMatrix()
  this.head=[-1,1].map(()=>{const l=add(new T.SpotLight(0xfff1d9,0,70,.36,.66,1.7));add(l.target);l.shadow.bias=-.0006;l.shadow.normalBias=.038;l.shadow.mapSize.set(512,512);return l})
  this.local=Array.from({length:5},()=>add(new T.PointLight(0xffbb88,0,18,1.7)))
  this.lamps=Array.from({length:12},()=>new T.Vector4())
  this.fx={clock:uni(0),damp:uni(.7),frost:uni(0),dark:uni(.68),pools:uni(this.lamps),shine:uni(1),blackout:uni(1),tails:uni([new T.Vector4(),new T.Vector4()]),fogTint:uni(this.scene.fog.color)}
  this.materials={}
  const loader=new T.TextureLoader()
  this.maps=[]
  for(let key of ['asphalt','grass','concrete','dirt','gravel','sand','rock']){
   let [map,normalMap,arm]=['color','normal','arm'].map(k=>{
    let tex=loader.load('maps/'+key+'-'+k+'.webp')
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;this.maps.push(tex);return tex})
   map.colorSpace=T.SRGBColorSpace
   const mat=this.materials[key]=new T.MeshStandardMaterial({map,normalMap,roughnessMap:arm,metalnessMap:arm,metalness:1,aoMap:arm,aoMapIntensity:.72})
   mat.normalScale.setScalar(key==='asphalt'?.54:.84)
   this.patch(mat,key)
  }
  for(let [key,color] of Object.entries({white:0xcacac0,yellow:0xe9ac34,water:0x203b52,snow:0xcbd8e0})){
   let m=this.materials[key]=new T.MeshStandardMaterial({color,roughness:key==='water'?.11:.75,metalness:key==='water'?.6:0})
   if(key==='water'||key==='snow'){m.normalMap=this.materials.grass.normalMap;m.normalScale.setScalar(.18)}
   this.patch(m,key)
  }
  this.skies=[]
  this.sky=add(new T.Mesh(new T.SphereGeometry(560,40,20),new T.ShaderMaterial({
   depthWrite:false,side:T.BackSide,uniforms:{...this.fx,dusk:uni(null),night:uni(null),grey:uni(null),cloud:uni(.3),fog:uni(0),flash:uni(0)},
   vertexShader:'varying vec3 ray;void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec3 ray;uniform sampler2D dusk,night,grey;uniform float dark,cloud,fog,flash,clock;uniform vec3 fogTint;
   void main(){
    vec3 d=normalize(ray);vec2 uv=vec2(atan(d.z,d.x)*.159155+.5,asin(max(.001,d.y))*.31831+.5);
    vec3 sun=texture2D(dusk,fract(uv+vec2(.11,0))).rgb;
    vec3 moon=texture2D(night,uv).rgb;
    vec3 over=texture2D(grey,fract(uv+vec2(clock*.00065,0))).rgb;
    sun=vec3(.78,.42,.36)*sun/(.67+sun)*1.47;
    moon=moon/(.16+moon)*vec3(.025,.043,.095);
    over=over/(.66+over);
    vec3 color=mix(sun,moon+vec3(.001,.003,.008),dark);
    color=mix(color,over*mix(.77,.076,dark)*vec3(.22,.46,1.),cloud*.7);
    float h=smoothstep(-.04,.14+fog*.65,d.y);
    gl_FragColor=vec4(mix(fogTint,color,h*(1.-fog*.44))+flash,1.);
   }`
  })))
  this.sky.renderOrder=-100
  this.ready=Promise.all(['qwantani_sunset','qwantani_night','kloofendal_overcast'].map(async(n,i)=>{
   const tex=await new RGBELoader().loadAsync('maps/'+n+'_puresky.hdr')
   // Background and lighting have different sampling projections.
   const env=tex.clone();env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
   this.skies[i]=env;this.sky.material.uniforms[['dusk','night','grey'][i]].value=tex
  }))
  this.flash=0;this.strike=20;this.visualTime=0;this.scale=1;this.weatherFX()
  this.post=new T.Scene();this.flat=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const pm=this.screen=new T.ShaderMaterial({uniforms:{...this.fx,frame:uni(null),depth:uni(null),pixel:uni(new T.Vector2()),exposure:uni(1),raindrops:uni(0),focus:uni(12),dof:uni(0),blur:uni(0),aa:uni(1),tileBounds:uni(new T.Vector4(0,0,1,1)),flare:uni(.3),rayMatrix:uni(new T.Matrix4()),eyeToBeam:uni(new V()),beamDir:uni(new V()),volume:uni(0),cone:uni(.93),mist:uni(0)},
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 st;uniform sampler2D frame,depth;uniform vec2 pixel;uniform float clock,exposure,raindrops,focus,dof,blur,aa,flare,volume,cone,mist;
    uniform vec4 tileBounds;uniform mat4 rayMatrix; uniform vec3 eyeToBeam,beamDir,fogTint;
   ${noise}
   vec3 tone(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
   void main(){
    vec2 uv=st,screen=st*tileBounds.zw+tileBounds.xy;
    if(raindrops>.001){
     vec2 cell=screen*vec2(61.,32.);float h=hash(vec2(floor(cell.x),1.));
     cell.y+=clock*(.15+h*h*4.)+12.*h;vec2 id=floor(cell);float q=hash(id);
     vec2 p=fract(cell)-.5;p.x+=(h-.5)*.5;p.y*=.74;
     float drop=(1.-smoothstep(.04,.22,length(p)))*smoothstep(1.-raindrops*.46,1.,q);
     uv+=drop*p*.16/tileBounds.zw;
    }
    vec3 col=texture2D(frame,uv).rgb;
    if(aa>.5){
     vec3 a=texture2D(frame,uv+pixel*vec2(.6,.6)).rgb,b=texture2D(frame,uv-pixel*vec2(.6,.6)).rgb;
     vec3 c=texture2D(frame,uv+pixel*vec2(-.6,.6)).rgb,d=texture2D(frame,uv-pixel*vec2(-.6,.6)).rgb;
     col=mix(col,(a+b+c+d)*.25, .27+.37*smoothstep(.06,.48,length(a-b)+length(c-d)));
    }
    float z=texture2D(depth,uv).x;float dist=.055/(1.-z*.99992143);
    if(volume>.001||mist>.001){
      vec3 ray=(rayMatrix*vec4(uv*2.-1.,.2,1.)).xyz;
      float extent=min(55.,dist)*length(ray);
      ray=normalize(ray);
      float haze=0.;
      if(volume>.001){
       float stepLength=extent*.125;
       for(int i=0;i<8;i++){
        vec3 d=eyeToBeam+ray*(float(i)+.5)*stepLength;
        float ll=dot(d,d);
        float alignment=dot(d,beamDir)*inversesqrt(.03+ll);
        haze+=smoothstep(cone-.032,cone+.03,alignment)*stepLength/(8.+ll);
       }
       col+=haze*vec3(1.,.86,.66)*volume;
      }
      if(mist>.001)col=mix(col,fogTint,mist*smoothstep(3.,43.,extent)*(1.-smoothstep(.005,.15,abs(ray.y))));
    }
    float radius=dof*min(1.,abs(dist-focus)/max(1.,dist))*9.;
    vec2 motion=blur*(uv-.5)*smoothstep(.11,.58,length(uv-.5))*.06;
    vec3 bloom=vec3(0.);vec3 extra=vec3(0.);
    if(flare>.0||radius>.2||blur>.0){
     for(int i=0;i<10;i++){
      float t=float(i)*2.4;vec2 v=vec2(cos(t),sin(t))*sqrt((float(i)+1.)*.1);
      if(flare>0.)bloom+=max(vec3(0.),texture2D(frame,uv+pixel*v*8.).rgb-.73);
      if(radius>.2||blur>.0)extra+=texture2D(frame,uv+pixel*v*radius+motion*float(i)*.1).rgb;
     }
     if(radius>.2||blur>.0)col=mix(col,extra*.1,.87);
     col+=bloom*.1*flare;
    }
    float vignette=1.-.62*dot(screen-.5,screen-.5);
    col=tone(col*exposure*vignette);
    col=pow(col,vec3(.454545))+(hash(gl_FragCoord.xy+floor(clock*17.))-.5)*.017;
    gl_FragColor=vec4(col,1.);
   }`})
  this.post.add(new T.Mesh(new T.PlaneGeometry(2,2),pm))
 }
 patch(m,key){
  const road=key==='asphalt'||key==='water',win=/^house|^shop|^office|^factory|^motel/.test(key)
  m.customProgramCacheKey=()=>road?'wet':win?'glass':'surface'
  m.onBeforeCompile=sh=>{
   Object.assign(sh.uniforms,this.fx)
   sh.vertexShader='varying vec3 wp; varying vec3 lp;\n'+sh.vertexShader.replace('#include <worldpos_vertex>',`
     #include <worldpos_vertex>
     vec4 pv=vec4(transformed,1.);
     #ifdef USE_INSTANCING
      pv=instanceMatrix*pv;
     #endif
     wp=(modelMatrix*pv).xyz; lp=position*.000061039;
   `)
   sh.fragmentShader='varying vec3 wp; varying vec3 lp; uniform float damp,frost,dark,clock,shine,blackout;uniform vec4 pools[12],tails[2];\n'+noise+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     float waterFilm=damp;
     ${road?`waterFilm=clamp(waterFilm*(.38+1.24*n2(wp.xz*.64)+.42*n2(wp.xz*2.2)),0.,1.);
       roughnessFactor=mix(roughnessFactor,.085,waterFilm);
       diffuseColor.rgb*=1.-waterFilm*.48;`:'roughnessFactor*=1.-.27*damp;'}
     float dust=frost*smoothstep(.45,.97,inverseTransformDirection(normalize(vNormal),viewMatrix).y);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.78,.86),dust*${road?'.61':'.93'});
   `).replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    ${win?`
     float l=dot(diffuseColor.rgb,vec3(.299,.587,.114));
     vec3 worldN=abs(inverseTransformDirection(normal,viewMatrix));
     float front=smoothstep(.84,.98,max(worldN.z,worldN.x));
     float glassBlue=smoothstep(.016,.067,diffuseColor.b-diffuseColor.r);
     float windowMask=max((1.-smoothstep(.085,.175,l))*smoothstep(.001,.013,l),glassBlue*.62)*smoothstep(.035,.09,lp.y)*(1.-smoothstep(.59,.71,lp.y))*front;
     windowMask*=1.-smoothstep(.045,.11,abs(diffuseColor.r-diffuseColor.b));
     vec2 pane=floor(vec2((lp.x+.015)*4.,lp.y*4.));
     float occupancy=hash(pane+floor(vColor.r*100.));
     float lights=step(.39,occupancy)*smoothstep(.2,.5,vColor.r);
     totalEmissiveRadiance+=vec3(1.,.51,.19)*windowMask*lights*(.39+occupancy*.67)*(.24+.76*dark)*blackout;
    `:''}
   `).replace('#include <opaque_fragment>',`
    ${road?`
     vec2 eye=cameraPosition.xz-wp.xz;float eyelen=length(eye);vec2 u=eye/max(.001,eyelen);
     float ripple=(n2(wp.xz*vec2(10.,28.))-.5);
     for(int i=0;i<2;i++){
       vec4 tail=tails[i];
       vec2 v=tail.xz-wp.xz;
       float side=abs(dot(v,vec2(-u.y,u.x))+.21*ripple);
       float ahead=dot(-u,v);
       float streak=exp(-side*6.)*smoothstep(-.2,.2,ahead)*(1.-smoothstep(.3,4.9,ahead));
       outgoingLight+=vec3(1.,.016,.004)*tail.w*waterFilm*shine*max(0.,.29+ripple)*streak;
     }
     for(int i=0;i<12;i++){
       vec4 L=pools[i];vec2 v=L.xz-wp.xz;float ds=dot(v,v);
       float side=abs(dot(v,vec2(-u.y,u.x))+.45*ripple);
       float along=max(0.,dot(-u,v));
       float streak=exp(-side*1.95)*smoothstep(.3,2.4,along)*exp(-abs(along-eyelen*max(1.,L.y-wp.y)/max(.1,cameraPosition.y-wp.y))*.031);
       vec3 lampColor=L.w<0.?vec3(.46,.75,1.):vec3(1.,.49,.17);
       outgoingLight+=lampColor*abs(L.w)*(max(0.,1.-ds/95.)*.051+waterFilm*shine*streak*(.16+.41*ripple)*max(0.,1.-ds/2300.));
     }
    `:''}
    #include <opaque_fragment>
   `)
  }
 }
 weatherFX(){
  const geo=new T.BufferGeometry(),points=[]
  for(let i=0;i<7000;i++)points.push(Math.random(),Math.random(),Math.random())
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const sh=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...this.fx,snow:uni(0),wind:uni(0),rain:uni(0),beam:uni(0),dir:uni(new V())},
   vertexShader:`uniform float snow,wind,rain,beam,clock; uniform vec3 dir;varying float a;
    void main(){vec3 p=position; p.y=fract(p.y-clock*mix(.84,.115,snow));p.x=fract(p.x+clock*wind*.09);
    vec3 offset=(p-.5)*vec3(38.,19.,38.);
    vec4 mv=viewMatrix*vec4(cameraPosition+offset,1.);
    a=clamp(.78+beam*smoothstep(.78,.98,dot(normalize(offset),dir)),0.,2.)*smoothstep(0.,3.,-mv.z)*smoothstep(-10.,-2.,offset.y);
    gl_Position=projectionMatrix*mv;gl_PointSize=clamp((73.-23.*snow)/-mv.z,2.,25.);}`,
   fragmentShader:`varying float a;uniform float snow,wind;
    void main(){vec2 p=gl_PointCoord-.5;p.x+=wind*.34*p.y;
     float s=mix((1.-smoothstep(.01,.09,abs(p.x)))*.20,(1.-smoothstep(.1,.48,length(p)))*.95,snow);
     gl_FragColor=vec4(.75,.86,1.,a*s);}`})
  this.drops=new T.Points(geo,sh);this.drops.frustumCulled=false;this.scene.add(this.drops)
 }
 climate(s,dt,sound){
  let p=s.settings
  let phase=(s.hour+24)%24
  let night=s.mode==='night'||p.weather==='moon'?1:s.region===21?.32:clamp((Math.abs(phase-12)-5.5)/2.45,0,1)
  let sequence=s.mode==='storm'?['rain','thunder','fog','snow','blizzard','downpour']:['rain','overcast','clear','mist','thunder','wind','clear','downpour','snow','fog']
  let w=p.weather==='auto'?({11:'rain',12:'snow',17:'fog',10:'mist'}[s.region]||sequence[Math.floor(s.time/(s.mode==='storm'?70:210))%sequence.length]):p.weather
  let [rain,snow,fog,cloud,wind]=weathers[w]||weathers.clear
  let target={rain,snow,cloud,wind,night,fog:clamp(fog*p.haze),wet:clamp(rain*1.68+snow*.3),frost:snow}
  s.weather=w
  for(let k in target)s[k]=s[k]==null?target[k]:mix(s[k],target[k],1-Math.exp(-dt*(k==='wet'||k==='frost'?.1:.49)))
  this.flash*=Math.exp(-dt*9)
  if(w==='thunder'&&(this.strike-=dt)<0){this.flash=.68;this.strike=16+Math.random()*38;sound?.play('thunder',s.x+35,s.z-58)}
 }
 update(s,dt,car,cabin){
  const cam=this.camera,p=s.settings,post=this.screen.uniforms
  this.visualTime+=dt
  let f=this.fx,t=this.visualTime
  f.clock.value=t;f.damp.value=s.wet;f.frost.value=s.frost;f.dark.value=s.night;f.shine.value=p.reflections;f.blackout.value=s.region===22&&!s.gridOn?.05:1
  this.sky.position.copy(cam.position)
  let su=this.sky.material.uniforms
  su.cloud.value=s.cloud;su.flash.value=this.flash;su.fog.value=s.fog
  const night=s.night,light=1-night
  this.scene.environment=this.skies[night>.85?1:s.cloud>.84?2:0]
  this.scene.environmentIntensity=p.reflections*(.035+.27*light)
  this.hemi.intensity=(.36+light*.86)*(s.indoor?.56:1)+this.flash*3
  this.hemi.color.set(0x819acd).lerp(new C(0xb8caff),light)
  this.sun.position.set(s.x-46,s.y+24+night*13,s.z-32);this.sun.target.position.set(s.x,s.y,s.z)
  this.sun.color.set(0xffba82).lerp(new C(0x95acff),night)
  this.sun.intensity=(.31+light*1.65)*(1-s.cloud*.67)+this.flash
  this.scene.fog.color.set(0x243253).lerp(new C(0xd89984),light*.87).lerp(new C(night>.8?0x455575:0xabacb0),s.fog*.82)
  this.scene.fog.density=(1.45/(p.draw||150))+.024*s.fog+(s.indoor?.004:0)
  const quality=+p.shadows
  this.r.shadowMap.enabled=quality>0;this.sun.castShadow=quality>0
  let size=[256,512,1024,1536,2048][quality]
  if(this.sun.shadow.mapSize.x!==size){let sh=this.sun.shadow;sh.map?.dispose();sh.map=null;sh.mapSize.set(size,size)}
  const spec=VEHICLES[car.vehicle],forward=cam.getWorldDirection(new V())
  this.head.forEach((l,i)=>{
   let sign=i*2-1,high=car.lights===2
   let [tx,ty,tz]=spec.tail,tail=new V(tx*sign,ty,tz).applyAxisAngle(new V(0,1,0),car.yaw)
   f.tails.value[i].set(tail.x+car.x,tail.y+car.y,tail.z+car.z,car.braking?2.4:car.lights?.95:0)
   l.castShadow=!i&&quality>1
   if(s.foot){
    l.position.copy(cam.position).addScaledVector(forward,.2);l.position.y-=.12;l.target.position.copy(cam.position).addScaledVector(forward,22)
    l.intensity=i||!s.torch?0:95*p.flashlight;l.angle=.39;l.distance=38;l.penumbra=.72
   }else{
    let [hx,hy,hz]=spec.head
    const offset=(x,y,z)=>new V(x,y,z).applyEuler(new T.Euler(car.pitch||0,car.yaw,car.roll||0,'YXZ')).add(new V(car.x,car.y,car.z))
    l.position.copy(offset(sign*hx,hy,hz-.32));l.target.position.copy(offset(sign*(hx+2),high?hy-.85:hy-2.5,hz-33))
    l.intensity=car.lights?(high?1690:620):0;l.angle=high?.286:.41;l.distance=high?112:64;l.penumbra=.62
   }
  })
  const beam=this.head[0]
  post.rayMatrix.value.makeRotationFromQuaternion(cam.quaternion).multiply(cam.projectionMatrixInverse)
  post.eyeToBeam.value.copy(cam.position).sub(beam.position).addScaledVector(new V(Math.cos(car.yaw),0,-Math.sin(car.yaw)),s.foot?0:spec.head[0]*-1)
  post.beamDir.value.copy(beam.target.position).sub(beam.position).normalize()
  post.volume.value=beam.intensity>0?p.halos*(s.indoor?.024:.034+.29*s.fog+.035*s.rain)*(car.lights===2?1.52:1):0
  post.cone.value=Math.cos(beam.angle*.94)
  post.mist.value=!s.indoor&&(s.weather==='mist'||s.region===17)?clamp(s.fog*.95):0
  this.drops.visible=!s.indoor&&(s.rain+s.snow)>.03;this.drops.geometry.setDrawRange(0,Math.floor((s.rain+s.snow)*6900*p.particles))
  let wu=this.drops.material.uniforms;wu.snow.value=clamp(s.snow*2);wu.wind.value=s.wind;wu.beam.value=s.foot?+s.torch:+!!s.lights;wu.dir.value.copy(forward)
  post.raindrops.value=cabin?s.rain:0;post.aa.value=+p.aa;post.blur.value=p.blur*clamp(Math.abs(s.speed)/30);post.flare.value=p.glow
  const exposure=(.91+.39*night+(s.indoor?.31:0))*p.exposure/(1+(p.darkness-1)*night)
  post.exposure.value=mix(post.exposure.value,exposure,1-Math.exp(-dt*2.1))
 }
 resize(p,cinema=false){
  let factor=p.scale*this.scale
  let w=cinema?Math.min(1920,Math.round(innerWidth*1.35)):Math.min(3840,Math.round(innerWidth*factor)),h=cinema?Math.round(w*9/16):Math.min(2160,Math.round(innerHeight*factor))
  const cam=this.camera
  if(this.tile){
   w=this.tile.w;h=this.tile.h
   cam.setViewOffset(3840,2160,this.tile.x,this.tile.y,w,h)
   this.screen.uniforms.tileBounds.value.set(this.tile.x/3840,this.tile.y/2160,w/3840,h/2160)
  }else{
   if(cam.view?.enabled)cam.clearViewOffset()
   this.screen.uniforms.tileBounds.value.set(0,0,1,1)
  }
  if(this.rt?.width===w&&this.rt?.height===h)return
  this.rt?.dispose();cam.aspect=this.tile?16/9:w/h;cam.updateProjectionMatrix()
  this.r.setSize(w,h,false)
  this.rt=new T.WebGLRenderTarget(w,h,{type:this.r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(w,h)})
  const u=this.screen.uniforms;u.pixel.value.set(1/w,1/h);u.frame.value=this.rt.texture;u.depth.value=this.rt.depthTexture
 }
 render(){
  this.r.setRenderTarget(this.rt);this.r.render(this.scene,this.camera)
  this.calls=this.r.info.render.calls;this.tris=this.r.info.render.triangles
  this.r.setRenderTarget(null);this.r.render(this.post,this.flat)
 }
}
