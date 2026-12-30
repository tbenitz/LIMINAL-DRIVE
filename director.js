// Each cue score is authored. A score token is a time in tenths of a second,
// a sound source, and an optional pitch ratio. "_" keeps the emitter silent.
// Light curves are equally spaced brightness samples, 0 (off) to 9 (lit).
export const EVENTS=[];
function collection(site,sequences){
  for(const [id,risk,duration,light,score='',when=''] of sequences){
    const cues=score.trim()?score.trim().split(/ +/).map(entry=>{
      const [tick,voice,tune]=entry.split(':');
      return {at:+tick/10,voice,pitch:+tune||1}
    }):[];
    const type=['lamp','house','car','figure','crossing','change','radio'].includes(site)?site:'sound';
    EVENTS.push({id,site,type,risk,duration,light,cues,when});
  }
}
collection('lamp',[
  ['Single dropout',1,3,'9999099999'],
  ['Cold starter',1,3.8,'90103015799','2:relay 10:wire:.68'],
  ['Quarter voltage',1,4,'9854222222289','5:drone:.65'],
  ['Shivering ballast',1,2.8,'96939596959396979','3:hiss'],
  ['One long blink',1,6,'9980000000089'],
  ['With the gust',1,4.1,'947901938599','0:wire','wind'],
  ['Lamp code',2,6,'090909000099990000909090','2:tap 7:tap 12:tap 25:tap:.6 45:tap 50:tap 55:tap'],
  ['Broken relay',2,3.1,'099998209029','1:relay 19:relay 27:arc:.5'],
  ['Blue flash',2,3.4,'00810091003409','8:arc 17:wire:1.7','rain'],
  ['Approach blackout',2,7,'99900000000000007','11:power','moving'],
  ['Third pulse missing',2,4.5,'909090000000990009','0:tap 5:tap 10:tap 30:relay 42:tap'],
  ['Sudden short',3,3.9,'000000000137899','0:arc 2:glass:.7 19:relay'],
  ['Pop then footsteps',3,5,'90000000000009','3:arc 16:step 21:step 27:step 34:scuff','walking']
]);
collection('house',[
  ['Someone went to bed',1,8,'9998000000000000'],
  ['Late return',1,9,'000589999999999','14:switch'],
  ['Receiver glow',1,6.8,'243214534145264521235432167542354','3:hiss 32:drone:1.5'],
  ['Low battery',1,3,'97313465679','1:beep 19:beep:.82'],
  ['Veranda bulb',1,6.2,'0079029000009','9:relay 25:relay 57:relay'],
  ['Curtain caught',1,5.7,'899753454345789','14:rustle 27:rustle','wind'],
  ['Quiet breaker',2,7,'991000000009','8:relay 23:pump:.7 63:power'],
  ['Phone call',2,6.2,'0047700047700009','8:ring 12:ring 32:ring 36:ring 55:knock'],
  ['Tap for light',2,5.2,'0009000909000099','8:knock 21:knock 28:knock 44:relay'],
  ['Please come in',2,7.8,'00000000007999999','8:hinge 25:step 32:step 39:step 48:switch','walking'],
  ['Unoccupied',2,6.7,'999400000000009','13:slam 26:chime 39:chime:.83'],
  ['Storm circuit',2,6.1,'9929120000000609','6:wire 17:arc 44:relay','rain'],
  ['At the glass',3,4.8,'999900000000','15:glass 19:knock 23:knock 28:knock 30:scuff'],
  ['Bolted',3,4.1,'110000000000','0:slam 5:rattle 23:step 31:step']
]);
collection('car',[
  ['Courtesy beam',1,4.9,'000899999730','11:switch'],
  ['Key fob',1,2.4,'09009000000','1:beep 8:beep'],
  ['Park lights',1,7,'03689999999998630'],
  ['Hazards',1,4.8,'909090909090','0:switch 8:switch 16:switch 24:switch 32:switch 40:switch'],
  ['Battery flat',1,5,'399673200000000','0:motor 14:relay'],
  ['No ignition',2,5.2,'09324000193240000','2:engine 12:relay 26:engine:.79 39:relay'],
  ['Occupant gone',2,7,'00099999900000','2:door 15:switch 41:switch 51:step 58:step'],
  ['Fog beacon',2,7.6,'9900000990009090000','1:truck 28:truck 49:beep 56:beep','mist'],
  ['Left running',2,8.5,'9099999999990000','3:engine 21:engine:.84 43:engine:.72 61:brakeHiss'],
  ['Taxi waiting',2,6,'0900090009000','3:horn 22:horn 40:door','still'],
  ['Alarm cut',3,4.1,'909090900000','0:alarm 7:alarm 14:alarm 21:alarm 26:relay'],
  ['Trunk lid',3,4.8,'00000099990','1:rattle 9:knock 14:knock 24:slam 28:alarm']
]);
collection('figure',[
  ['The watcher',2,7.1,'9'],
  ['Lost footsteps',2,6.3,'9','1:step 7:step 13:step 19:scuff'],
  ['Waiting for a bus',2,9.2,'9','8:brakeHiss 44:door 58:engine','still'],
  ['Under the eaves',2,6.6,'9','5:drip 12:drip 24:tap 39:drip','rain'],
  ['Whiteout witness',2,8,'9','19:wire:.47 41:chime','snow'],
  ['Holding a key',2,5,'9','12:rattle 17:chime:1.4 34:door','walking'],
  ['Last crossing',3,5.6,'9','0:truck 8:brakeHiss 22:scuff','moving'],
  ['The bell keeper',3,7.2,'9','0:bell 15:bell:.93 30:bell:.84 40:bell:.71']
]);
collection('crossing',[
  ['Passing lights',1,5.5,'9','0:engine 17:engine:1.32 31:engine:.86'],
  ['Rolling on idle',1,7.3,'9','0:motor:.58 20:motor:.61 45:motor:.54'],
  ['Late delivery',2,5,'9','0:truck 9:brakeHiss 26:engine:.81'],
  ['Hail on the roof',2,6.8,'9','0:engine 16:hiss 23:glass 26:glass 38:engine:.8','rain'],
  ['Missed the turn',2,4.6,'9','0:engine:1.5 10:brake 17:horn 21:horn 29:engine'],
  ['Runaway alarm',3,4,'9','1:alarm:1.14 7:alarm:1.09 14:alarm 22:alarm:.93 31:alarm:.84']
]);
collection('change',[
  ['A room that was gone',2,1,'9'],
  ['Power transfer',2,3.5,'9','0:pump 14:relay 21:power'],
  ['A key turns behind you',2,3.2,'9','0:rattle 11:switch 15:hinge 26:step','walking'],
  ['The empty street resets',3,4.2,'9','0:wire:.57 13:drone:.73 29:slam','mist']
]);
collection('indoor',[
  ['Under the boards',1,4,'','0:creak 9:creak:.83 21:tap:.9'],
  ['Leaking pipe',1,5.7,'','0:drip 3:drip 23:drip 41:drip:.9 50:drip:1.3'],
  ['Break room',1,6.5,'','0:pump 17:pump 33:relay 43:beep 46:beep 49:beep'],
  ['Drawer left open',1,3.1,'','0:rattle:.71 9:scuff 13:knock:.82'],
  ['The lift',1,6,'','0:motor 18:motor 32:chime 35:chime:.77 40:hinge'],
  ['Behind the wall',2,5.5,'','0:step 6:step 12:step 18:step 25:step 46:tap','still'],
  ['Heavier on the stairs',2,6.7,'','1:step:1.24 9:step:1.19 17:step 25:step:.91 33:step:.76 41:step:.68 49:creak'],
  ['Private line',2,6.6,'','0:ring 4:ring 25:ring 29:ring 50:ring 54:ring'],
  ['Fuse box',2,4.2,'','1:relay 8:relay 11:arc 19:pump 34:knock:.63'],
  ['Jam in the fan',2,5.4,'','0:motor 5:tap 10:tap 15:tap 21:tap 28:tap 36:tap 44:rattle'],
  ['Cold air',2,4.7,'','0:hiss 13:creak 25:breath 35:breath:.67','snow'],
  ['Glass on tile',3,3.1,'','0:glass 3:glass:1.31 5:glass:.84 9:tap 19:step'],
  ['Keep it closed',3,4.2,'','0:hinge 11:slam 18:knock 24:knock 30:knock'],
  ['At your pace',3,4.8,'','0:step 4:step 8:step 12:step 16:step 20:step 24:step 28:step 32:scuff','walking']
]);
collection('foot',[
  ['Other shoes',1,4.2,'','5:scuff 12:step 19:step 26:scuff'],
  ['A dropped coin',1,2.9,'','0:chime:2 5:tap:1.8 8:tap:1.8 10:tap:1.7'],
  ['Stiff gate',1,5.7,'','0:hinge 21:hinge:.88 40:rattle'],
  ['Presence at the fence',2,4.9,'','1:rustle 10:step 15:step 21:scuff 32:rustle'],
  ['Running past',2,3.5,'','0:step 3:step 6:step 9:step 12:step 15:step 18:step 21:step','still'],
  ['Rope on a pole',2,5.9,'','0:wire 8:tap 18:tap 27:wire 37:tap 46:tap','wind'],
  ['At your shoulder',3,4,'','0:scuff 7:breath 18:breath:.76 26:step','still'],
  ['Dropped keys',3,3.1,'','0:rattle 4:glass:.51 8:chime 15:step 20:step']
]);
collection('industry',[
  ['Compressor',1,5.2,'','0:pump 14:pump 27:pump:.66 36:hiss'],
  ['Factory bell',1,5.6,'','0:bell 14:bell 28:bell 42:bell'],
  ['Failed turnstile',1,4.2,'','0:beep:1.5 5:rattle 19:beep:1.5 24:rattle 31:relay'],
  ['Intercom',2,5.7,'','0:tone 4:tone:1.2 9:static 22:static 32:static 39:tone:.84'],
  ['Out of service',2,6.8,'','0:rail 12:motor 29:motor 38:rail:.65 51:slam'],
  ['Late train',2,6.7,'','0:truck:.71 9:truck:.89 19:rail 25:rail 31:rail 37:rail 43:rail 49:brakeHiss'],
  ['Reversing',2,6.2,'','0:engine:.71 3:beep 13:beep 23:beep 33:beep 43:beep 50:brakeHiss'],
  ['Loading dock fall',3,4.6,'','0:rail 6:rattle 16:slam 17:glass 20:glass 22:glass 27:rattle']
]);
collection('wild',[
  ['Branch under load',1,4.8,'','0:creak:.69 11:rustle 24:creak:.59 31:rustle'],
  ['Valley answer',1,7.4,'','0:bell:.65 27:bell:.64 53:bell:.63'],
  ['Coy wire',1,5.3,'','0:wire:.65 16:wire:.82 34:wire:.66','wind'],
  ['Well in the woods',2,5,'','0:pump 14:pump 27:drip 31:drip 34:drip 37:drip'],
  ['Across the valley',2,6.2,'','0:truck:.63 14:truck:.61 27:truck:.57 41:truck:.59'],
  ['Trail ahead',2,4.2,'','0:rustle 8:step 14:step 19:step 23:step 29:rustle'],
  ['Gate at the trailhead',2,4.9,'','0:wire 11:rattle 16:hinge:.74 29:knock 32:knock'],
  ['Snapped trunk',3,4.3,'','0:creak 6:knock:.5 11:rustle 17:slam 21:rustle']
]);
collection('weather',[
  ['Ripple against glass',1,4.6,'','0:drip 5:drip 11:drip 20:tap 33:drip','rain'],
  ['Cable in a squall',1,6.1,'','0:wire 17:wire:.77 23:rattle 36:wire:.61 47:wire:.79','wind'],
  ['Frozen gutters',1,4.6,'','0:creak 14:glass 18:tap 25:drip 29:drip 38:drip','snow'],
  ['Searching the fog',2,6.8,'','0:truck:.62 18:truck:.62 42:horn 48:horn','mist'],
  ['Small stones',2,4,'','0:tap 2:tap 12:glass 16:tap 18:tap 19:tap 26:glass','rain'],
  ['Crunching',2,4.8,'','0:step 1:rustle 10:step 11:rustle 20:step 21:rustle 35:step 36:rustle','snow'],
  ['Relay submerged',2,5.8,'','0:motor 13:drip 19:arc 23:drip 34:arc 41:hiss','rain'],
  ['A call in the white',3,3.9,'','0:horn 5:horn 9:horn 15:brakeHiss 22:rattle','mist']
]);
collection('road',[
  ['Distant worker',1,5.1,'','0:knock 8:knock 16:knock 29:wire:.72 40:knock'],
  ['Loose wheel',1,4.3,'','0:engine 3:rattle 12:rattle 22:rattle 33:rattle'],
  ['The bell at the bend',1,5.1,'','0:chime 11:chime:1.25 22:chime:1.5 33:chime:1.25'],
  ['Traffic behind you',2,6,'','0:engine:.65 14:engine 29:engine:1.23 41:brakeHiss','moving'],
  ['Impatient driver',2,5.4,'','0:horn 7:horn 26:truck:.89 35:door','still'],
  ['Hollow mile',2,5,'','0:drone 17:drone:.88 30:drone:.77'],
  ['The tow',2,6.2,'','0:truck 7:brakeHiss 18:motor 31:rattle 44:motor:.76'],
  ['Someone in the ditch',3,5.1,'','0:scuff 5:rustle 18:knock 21:knock 24:knock 33:breath'],
  ['False start',3,4.4,'','0:truck 8:engine:1.4 18:engine:1.22 24:slam']
]);
collection('radio',[
  ['Dead carrier',1,2.1,'','0:static 6:tone:.57 10:static'],
  ['Time check',1,4.1,'','0:tone 10:tone 20:tone 30:tone:1.55'],
  ['Station lock',2,3.3,'','0:static 4:static:.7 8:static:.52 14:beep 20:beep'],
  ['Emergency test',2,5.2,'','0:tone 0:tone:1.38 12:static 21:tone 21:tone:1.38 32:static 39:beep'],
  ['Repeater',2,3.9,'','0:static 5:click 7:tone 11:tone 21:click 23:tone 27:tone 31:static'],
  ['The line opens',3,3.7,'','0:static 4:breath 14:breath 23:knock 26:knock 29:click']
]);

const rand=(a,b)=>a+Math.random()*(b-a),clamp=x=>Math.max(0,Math.min(1,x));
const choose=a=>a[Math.floor(rand(0,a.length))];
const schedules=[
  [0,0], [100,229], [48,122], [29,83]
];
const targetDistances={lamp:[9,58],house:[12,70],car:[12,75],crossing:[50,125],figure:[35,105],change:[48,180]};
function chooseWeighted(pairs){
  let value=Math.random()*pairs.reduce((total,[,w])=>total+w,0);
  for(const [entry,w] of pairs)if((value-=w)<0)return entry;
  return pairs.at(-1)?.[0];
}
function siteFor(site,state,tier){
  const {x,z,foot,indoor,night=1,targets}=state, yaw=state.viewYaw??state.yaw??0;
  const zone=String(state.zone?.name||state.zone||'');
  if(site==='radio')return !foot&&{x:null,z:null};
  if(site==='indoor'?!indoor:indoor)return;
  if(site==='foot'&&!foot)return;
  if(site==='industry'&&!/park|office|industrial|downtown|service|parking|interchange/i.test(zone))return;
  if(site==='wild'&&!/forest|valley|rural|mountain|coast|desert|resort/i.test(zone))return;
  if(site==='lamp'&&night<.12)return;
  if(site==='crossing'&&foot&&Math.random()>.4)return;
  if(site in targetDistances){
    const [near,far]=targetDistances[site];
    const candidates=(targets?.(site)||[]).filter(pt=>{
      if(!pt)return false;
      const dx=pt.x-x,dz=pt.z-z,d=Math.hypot(dx,dz),alignment=(-Math.sin(yaw)*dx-Math.cos(yaw)*dz)/d;
      if(d<(tier===3&&site==='figure'?27:near)||d>far)return false;
      if(site==='change')return alignment<-.17;
      if(site==='crossing')return alignment>.66;
      if(site==='figure')return alignment>.47&&alignment<.997;
      return alignment>(foot?-.12:.05);
    });
    return choose(candidates);
  }
  const d=indoor?rand(3.4,7.6):foot?rand(6,21):rand(15,39);
  const theta=yaw+choose([-1,1])*rand(.61,2.78);
  return {x:x-Math.sin(theta)*d,z:z-Math.cos(theta)*d};
}
export class Director {
  constructor(sound,saved={}){
    this.sound=sound;
    const data=saved||{};
    this.elapsed=data.elapsed||0;
    this.distance=data.distance||0;
    this.history=data.history||[];
    this.encountered=data.encountered||{};
    this.since=data.since||0;
    this.wait=data.wait;
    this.lastSite=data.lastSite;
    this.total=data.total||0;
    this.quiet=data.quiet||0;
  }
  save(){
    const {elapsed,distance,history,encountered,since,wait,lastSite,total,quiet}=this;
    return {elapsed,distance,history:[...history],encountered:{...encountered},since,wait,lastSite,total,quiet};
  }
  pick(s,tier,cfg){
    const zone=String(s.zone?.name||s.zone||''),speed=Math.abs(s.foot?s.walkSpeed||0:s.speed||0);
    const flags={
      moving:speed>2.6,still:speed<.66,walking:s.foot&&speed>.54,
      wind:s.wind>.39,rain:s.rain>.22,snow:s.snow>.2,
      mist:s.fog>.32||/fog|mist/i.test(zone)
    };
    const pressure=clamp(this.elapsed/230+this.distance/2900);
    const tension=clamp(.24+.31*pressure+.19*(s.night??1)+.08*(flags.rain||flags.mist)+
      .06*(s.foot?1:0)+.1*clamp(this.since/100)+.14*Math.sin(this.elapsed/92));
    // Choose a site, then a piece for that site. This prevents very common
    // locations from winning just because they have more scripted scores.
    const groups=new Map();
    const weights={lamp:1.4,house:1.5,car:1.1,indoor:1.9,foot:1.34,weather:.84,
      wild:1.42,industry:1.5,road:.83,figure:(cfg.figures??1)*.73,crossing:.85,radio:.59,change:.58};
    for(const e of EVENTS){
      if(this.history.includes(e.id)||e.when&&!flags[e.when])continue;
      if(!weights[e.site]||e.site==='radio'&&!cfg.interference||e.site==='change'&&cfg.rearrange===false)continue;
      if(e.risk===2&&(tier<2||this.total===0||tension<.44))continue;
      if(e.risk===3&&(tier<2||this.total<3||tension<.68||!cfg.jumps&&cfg.jumps!==undefined))continue;
      const riskWeight=e.risk===1?1:e.risk===2?tension*(tier===3?1.95:1.26):tension*(tier===3?.45:.21)*(cfg.jumps??1);
      if(!groups.has(e.site))groups.set(e.site,[]);
      groups.get(e.site).push([e,riskWeight/(1+(this.encountered[e.id]||0))]);
    }
    const candidates=[];
    for(const [site,events] of groups){
      const target=siteFor(site,s,tier);
      if(!target)continue;
      let weight=weights[site]*(this.lastSite===site?.16:1);
      if(site==='figure'||site==='change')weight*=pressure;
      if(site==='weather'&&flags.mist)weight*=1.3;
      candidates.push([{target,events},weight]);
    }
    if(!candidates.length)return;
    const {target,events}=chooseWeighted(candidates);
    return {...chooseWeighted(events),target,age:0,first:true};
  }
  begin(e,tier,cfg){
    const {sound}=this;
    this.active=e;this.since=0;this.total++;
    this.encountered[e.id]=(this.encountered[e.id]||0)+1;
    this.history.push(e.id);
    if(this.history.length>26)this.history.shift();
    this.lastSite=e.site;
    const gain=(e.risk===3?.85*(cfg.jumpVolume??.65):e.risk===2?.51:.36)*(tier===1?.69:1);
    if(e.site==='radio'&&sound?.radio){
      sound.duck=e.duration;
      sound.radio.duck(true);
    }
    for(const {voice,at,pitch} of e.cues){
      const {x,z}=e.target;
      sound?.play(voice,x,z,gain*rand(.81,1),{pitch,delay:at,group:'horrorVolume'});
    }
    const recovery=e.risk===3||Math.random()<.16;
    this.quiet=e.duration+(recovery?rand(37,91):rand(10,19));
    this.wait=rand(...schedules[tier])*(recovery?1.61:1);
  }
  update(s,dt){
    const cfg=s.settings||{};
    const tier=(s.mode==='calm'||s.silent)?0:Math.max(0,Math.min(3,Math.round(cfg.horror??2)));
    const frequency=cfg.anomalies??1;
    this.elapsed+=dt;
    if(this.last)this.distance+=Math.min(85*dt,Math.hypot(s.x-this.last.x,s.z-this.last.z));
    this.last={x:s.x,z:s.z};
    if(!tier||frequency<=0){
      if(!this.peace)this.sound?.hush();
      this.active=null;this.peace=true;this.wait=null;
      return null;
    }
    if(!this.wait||this.tier!==tier)this.wait=rand(...schedules[tier])*(this.total?1:.7);
    this.tier=tier;this.peace=false;
    this.since+=dt;
    this.quiet=Math.max(this.quiet-dt,0);
    const e=this.active;
    if(e){
      e.age+=dt;e.first=false;
      const disabled=e.type==='figure'&&(tier<2||cfg.figures===0)||
        e.type==='radio'&&!cfg.interference||e.risk===3&&(tier<2||cfg.jumps===0);
      if(disabled||e.age>=e.duration){
        if(disabled)this.sound?.hush();
        this.active=null;
      }
    }
    if(!this.active){
      const speed=s.foot?s.walkSpeed||0:Math.abs(s.speed||0);
      this.wait-=dt*frequency*(.93+.24*clamp(speed/13));
      if(this.wait<=0&&!this.quiet){
        const selected=this.pick(s,tier,cfg);
        if(!selected){this.wait=8;return null}
        this.begin(selected,tier,cfg);
      }
    }
    const current=this.active;
    if(!current)return null;
    const pattern=current.light||'9';
    current.level=Number(pattern[Math.floor(pattern.length*current.age/current.duration)])/9;
    return current;
  }
}
