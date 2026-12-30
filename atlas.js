// This chart remembers only the portions of each road seen on the ground.
// A 16-bit mask records the observed segments of each sampled world edge.
// Geometry lives independently of streamed chunks and is packed in decimetres.
const ink='#0a1320',accent='#ff773d',frost='#c2d8e9',blue='#83d6f4',paper='#f3f3e9';
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)), d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const quant=x=>Math.round(x*10),key=(x,z)=>x+','+z;
const limits=[1536,768,768,180];
function remember(map,id,item){
  if(map.has(id))map.delete(id);
  map.set(id,item);
}
function compact(map,n){
  while(map.size>n)map.delete(map.keys().next().value);
}
function project(x,z,a,b,c,d){
  let dx=c-a,dz=d-b;
  const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
  return {x:a+t*dx,z:b+t*dz};
}
function segments(edge,cb){
  const vals=edge[2],mask=edge[1];
  for(let j=0;j<vals.length-2;j+=2){
    if(mask&(1<<(j/2)))cb(vals[j]/10,vals[j+1]/10,vals[j+2]/10,vals[j+3]/10)
  }
}
function nearest(edges,x,z,limit=Infinity){
  let match;
  for(const edge of edges)segments(edge,(ax,az,bx,bz)=>{
    const p=project(x,z,ax,az,bx,bz),dist=Math.hypot(x-p.x,z-p.z);
    if(dist<limit){limit=dist;match=p}
  });
  return match;
}
// Follow connected, actually surveyed roads only. A destination beyond an
// unseen gap gets a bearing marker, never a line through unexplored terrain.
function preview(edges,from,to){
  const graph=new Map();
  function vertex(x,z){
    const id=key(x,z);
    if(!graph.has(id))graph.set(id,{x,z,links:[],cost:Infinity});
    return graph.get(id)
  }
  let start,end,sd=Infinity,ed=Infinity;
  for(const r of edges)segments(r,(ax,az,bx,bz)=>{
    const a=vertex(ax,az),b=vertex(bx,bz);
    a.links.push(b);b.links.push(a);
    for(const n of [a,b]){
      const ds=d(n,from),de=d(n,to);
      if(ds<sd){start=n;sd=ds}
      if(de<ed){end=n;ed=de}
    }
  });
  if(sd>58||ed>13)return [];
  start.cost=0;start.priority=0;
  const queue=[start];
  while(queue.length){
    const n=queue.pop();
    if(n===end){
      const path=[{x:to.x,z:to.z}];
      for(let v=n;v;v=v.prev)path.push({x:v.x,z:v.z});
      return path.reverse();
    }
    n.closed=true;
    for(const next of n.links){
      if(next.closed)continue;
      const cost=n.cost+d(n,next);
      if(cost>=next.cost)continue;
      if(next.cost<Infinity)queue.splice(queue.indexOf(next),1);
      next.prev=n;next.cost=cost;next.priority=cost+d(next,end);
      let i=queue.length;
      while(i&&queue[i-1].priority<next.priority)i--;
      queue.splice(i,0,next);
    }
  }
  return [];
}
function measure(canvas,zoom,mini){
  const w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height;
  const ui=clamp(Math.min(w,h)/(mini?122:340),.84,1.14);
  const scale=Math.min(w,h)*(mini?1/165:clamp(zoom||1,.035,8)/400);
  return {w,h,ui,scale};
}
export class Atlas {
  constructor(data={}){
    [this.edges,this.rooms,this.cars,this.areas]=['roads','rooms','cars','areas'].map((k,i)=>new Map(data?.[k]?.slice(-limits[i])));
    this.route=[];
  }
  save(){
    return {roads:[...this.edges],rooms:[...this.rooms],cars:[...this.cars],areas:[...this.areas]}
  }
  update(s,scenery){
    let revised=false;
    const reach=s.foot?47:87;
    for(const c of scenery.world.chunks.values()){
      if(Math.abs(c.cx-s.x)>reach+120||Math.abs(c.cz-s.z)>reach+120)continue;
      for(const line of c.roads){
        let mask=0;
        for(let i=1;i<line.length;i++){
          const a=line[i-1],b=line[i];
          if(d(s,project(s.x,s.z,a.x,a.z,b.x,b.z))<=reach)mask|=1<<(i-1);
        }
        if(!mask)continue;
        const a=line[0],b=line.at(-1),id=key(quant(a.x),quant(a.z))+'/'+key(quant(b.x),quant(b.z));
        const r=this.edges.get(id)||[a.width||8,0,line.flatMap(p=>[quant(p.x),quant(p.z)])];
        if((mask|r[1])!==r[1])revised=true;
        r[1]|=mask;
        remember(this.edges,id,r);
      }
    }
    for(const r of scenery.rooms)if(d(r,s)<59)remember(this.rooms,r.id,[quant(r.x),quant(r.z)]);
    for(const car of [...scenery.cars,...s.abandoned||[]]){
      if(d(car,s)<49&&!s.taken?.[car.id])remember(this.cars,car.id,[quant(car.x),quant(car.z)]);
    }
    for(const id of this.cars.keys())if(s.taken?.[id])this.cars.delete(id);
    const region=(s.zone?.name||s.zone||'').toString();
    if(region){
      const last=[...this.areas.values()].find(a=>a[0]===region&&Math.hypot(a[1]-s.x,a[2]-s.z)<450);
      if(!last)this.areas.set(key(Math.round(s.x),Math.round(s.z)),[region,Math.round(s.x),Math.round(s.z)]);
    }
    [this.edges,this.rooms,this.cars,this.areas].forEach((m,i)=>compact(m,limits[i]));
    if(!s.dest){this.route=[];this.from=this.to=null;return}
    // Advance along the known path without rebuilding the whole graph at
    // every update. Only a deviation or new destination needs a fresh route.
    const same=this.to&&d(this.to,s.dest)<1;
    if(same&&this.route.length){
      let best=Infinity,index=0;
      for(let i=0;i<Math.min(10,this.route.length);i++){
        const dist=d(this.route[i],s);
        if(dist<best){best=dist;index=i}
      }
      if(best<12){
        if(index)this.route.splice(0,index);
        this.from={x:s.x,z:s.z};
        return
      }
    }
    if(!same||revised||!this.from||d(this.from,s)>15){
      this.from={x:s.x,z:s.z};this.to={x:s.dest.x,z:s.dest.z};
      this.route=preview(this.edges.values(),this.from,this.to);
    }
  }
  select(canvas,mouseEvent,s,zoom=1){
    const {scale,w,h,ui}=measure(canvas,zoom,false),rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height||!scale)return null;
    const x=s.x+((mouseEvent.clientX-rect.left)*w/rect.width-w/2)/scale;
    const z=s.z+((mouseEvent.clientY-rect.top)*h/rect.height-h/2)/scale;
    return nearest(this.edges.values(),x,z,Math.min(40,Math.max(17,16*ui/scale)));
  }
  draw(canvas,s,scenery,zoom=1,mini=false){
    if(!canvas.width||!canvas.height)return;
    const ctx=canvas.getContext('2d'),{w,h,scale,ui}=measure(canvas,zoom,mini);
    const X=x=>w/2+(x-s.x)*scale,Y=z=>h/2+(z-s.z)*scale;
    const near=(x,y,b=0)=>x>=-b&&x<w+b&&y>=-b&&y<h+b;
    const M=ui*(mini?.72:1);
    const rect=(x,y,a,b,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,a,b)};
    const circle=(x,y,r,fill,outline,width=1.5*ui)=>{
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      if(outline){ctx.lineWidth=width;ctx.strokeStyle=outline;ctx.stroke()}
    };
    const text=(msg,x,y,color=paper,size=11,align='left',halo=false)=>{
      ctx.font='600 '+size*ui+'px system-ui, sans-serif';
      ctx.textAlign=align;ctx.textBaseline='middle';
      if(halo){ctx.lineWidth=4*ui;ctx.strokeStyle=ink;ctx.strokeText(msg,x,y)}
      ctx.fillStyle=color;ctx.fillText(msg,x,y)
    };
    ctx.save();ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.globalAlpha=1;
    rect(0,0,w,h,ink);
    if(!mini){
      const glow=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.max(w,h)*.53);
      glow.addColorStop(0,'#142840');glow.addColorStop(.57,'#0d1c2b');glow.addColorStop(1,ink);
      rect(0,0,w,h,glow)
    }
    const meters=[5,10,20,50,100,200,500,1000,2000].find(v=>v*scale>43*ui)||2000;
    const cell=scale*meters;
    if(cell>4){
      for(let x=(X(0)%cell+cell)%cell;x<w;x+=cell)rect(Math.round(x),0,1,h,'#293d5369');
      for(let y=(Y(0)%cell+cell)%cell;y<h;y+=cell)rect(0,Math.round(y),w,1,'#293d5369');
    }
    ctx.lineJoin='round';ctx.lineCap='round';
    const visible=[];
    for(const r of this.edges.values()){
      const p=r[2];
      if(near(X(p[0]/10),Y(p[1]/10),165*scale))visible.push(r);
    }
    for(const gutter of [true,false])for(const r of visible){
      ctx.beginPath();
      segments(r,(a,b,c,d)=>{ctx.moveTo(X(a),Y(b));ctx.lineTo(X(c),Y(d))});
      ctx.lineWidth=Math.max(M*2.1,r[0]*scale*.77)+(gutter?M*2.4:0);
      ctx.strokeStyle=gutter?'#233b51':r[0]>=12?'#aec6db':'#7690a9';ctx.stroke();
    }
    if(s.dest&&this.route.length&&d(s.dest,this.to)<1){
      ctx.beginPath();
      this.route.forEach(({x,z},i)=>i?ctx.lineTo(X(x),Y(z)):ctx.moveTo(X(x),Y(z)));
      ctx.lineWidth=M*3.2;ctx.strokeStyle=accent;ctx.stroke();
    }
    if(!mini&&zoom<.83){
      const labels=[];
      for(const [name,x,z] of this.areas.values()){
        const u=X(x),v=Y(z)-20*ui;
        if(Math.hypot(u-w/2,v-h/2)<47*ui||u<90*ui||u>w-90*ui||v<44*ui||v>h-45*ui)continue;
        if(labels.some(([a,b])=>Math.abs(a-u)<180*ui&&Math.abs(b-v)<19*ui))continue;
        labels.push([u,v]);
        text(name.toUpperCase(),u,v,'#99b7ce',10,'center',true)
      }
    }
    function home(x,y,visited=false){
      ctx.save();ctx.translate(x,y);ctx.scale(M,M);
      ctx.beginPath();ctx.moveTo(-6,5);ctx.lineTo(-6,-1);ctx.lineTo(0,-6);
      ctx.lineTo(6,-1);ctx.lineTo(6,5);ctx.closePath();
      ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle=visited?'#9de2c7':paper;ctx.fill();
      if(visited){
        ctx.beginPath();ctx.moveTo(-3,0);ctx.lineTo(-.5,2);ctx.lineTo(3,-2);
        ctx.lineWidth=1.6;ctx.stroke()
      }else rect(-1.5,1,3,4,ink);
      ctx.restore()
    }
    function vehicle(x,y,own=false){
      const col=own?accent:blue;
      ctx.save();ctx.translate(x,y);ctx.scale(M,M);
      rect(-8,-6,16,12,ink);rect(-6,-2,12,5,col);rect(-4,-4,8,4,col);
      rect(-2.7,-3.1,5.4,1.6,ink);rect(-5,3,2.5,1.5,col);rect(2.5,3,2.5,1.5,col);
      ctx.restore()
    }
    if(mini||zoom>.38){
      for(const [id,a] of this.rooms){const x=X(a[0]/10),y=Y(a[1]/10);if(near(x,y))home(x,y,!!s.inspected?.[id])}
      for(const [id,a] of this.cars){
        const x=X(a[0]/10),y=Y(a[1]/10);
        if(!s.taken?.[id]&&near(x,y))vehicle(x,y);
      }
    }
    if(s.foot&&s.park)vehicle(X(s.park.x),Y(s.park.z),true);
    if(s.dest){
      const dx=X(s.dest.x)-w/2,dy=Y(s.dest.z)-h/2;
      const t=mini?clamp((Math.min(w,h)/2-22*M)/(Math.hypot(dx,dy)||1),0,1):
        Math.max(0,Math.min(1,(w/2-17*M)/(Math.abs(dx)||1),(h/2-55*M)/(Math.abs(dy)||1)));
      const x=w/2+dx*t,y=h/2+dy*t;
      circle(x,y,7*M,ink,accent,2*M);
      if(t<1){
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));ctx.beginPath();
        ctx.moveTo(13*M,0);ctx.lineTo(8*M,-5*M);ctx.lineTo(8*M,5*M);
        ctx.fillStyle=accent;ctx.fill();ctx.restore()
      }
      circle(x,y,2.8*M,accent);
      if(!mini&&Math.hypot(dx,dy)>22*ui)text(Math.round(d(s.dest,s))+' m',clamp(x,39*ui,w-39*ui),y+(y<h/2?18:-18)*ui,paper,11,'center',true);
    }
    // Heading is zero toward -Z in world coordinates. The map stays north-up.
    ctx.save();ctx.translate(w/2,h/2);ctx.rotate(-s.yaw);
    circle(0,0,15*M,'#ff773d28');
    ctx.beginPath();ctx.moveTo(0,-11*M);ctx.lineTo(8*M,8*M);ctx.lineTo(0,4.4*M);ctx.lineTo(-8*M,8*M);ctx.closePath();
    ctx.strokeStyle=ink;ctx.lineWidth=3.4*M;ctx.stroke();ctx.fillStyle=accent;ctx.fill();
    ctx.restore();
    if(mini){
      const north=s.dest&&s.dest.z<s.z&&Math.abs(s.dest.x-s.x)<.47*(s.z-s.dest.z);
      text('N',north?w*.32:w/2,(north?16:11)*ui,frost,9,'center',true);
    }else{
      const name=String(s.zone?.name||s.zone||'').toUpperCase();
      text(name,17*ui,20*ui,paper,12,'left',true);
      text('N',w-20*ui,22*ui,frost,11,'center',true);
      ctx.beginPath();ctx.moveTo(w-24*ui,14*ui);ctx.lineTo(w-20*ui,6*ui);ctx.lineTo(w-16*ui,14*ui);
      ctx.fillStyle=frost;ctx.fill();
      if(h>110*ui&&w>278*ui){
        const y=h-20*ui;
        const fade=ctx.createLinearGradient(0,h-44*ui,0,h);
        fade.addColorStop(0,'#0a132000');fade.addColorStop(.45,'#0a1320ef');fade.addColorStop(1,ink);
        rect(0,h-44*ui,w,44*ui,fade);
        home(23*ui,y);text('Open building',36*ui,y,frost,10,'left',true);
        vehicle(134*ui,y);text('Vehicle',147*ui,y,blue,10,'left',true);
        if(w>=459*ui){
          home(208*ui,y,true);text('Inspected',221*ui,y,'#9de2c7',10,'left',true);
        }
        if(cell<w-(w>=459*ui?319:232)*ui){
          const x=w-18*ui-cell;
          rect(x,y,cell,ui,frost);rect(x,y-3*ui,ui,4*ui,frost);rect(x+cell,y-3*ui,ui,4*ui,frost);
          text(meters>=1000?meters/1000+' km':meters+' m',x+cell/2,y-10*ui,frost,10,'center',true);
        }
      }
    }
    ctx.restore();
  }
}
