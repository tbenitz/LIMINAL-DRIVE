import {button,pretty} from './interface.js'
import {distance} from './scenery.js'
const endings={
 light:['The night crew','The lights come on in the next house, then the one after it. Across the district, porch lights blink in answer to your call. For once, nobody asks you to keep driving.'],
 leave:['Outside line','The receiver clicks. Somewhere beyond the rain a dog starts barking. A man gives you directions home. You write them down before you realize they are the directions you just followed.'],
 back:['Return to sender','The operator reads out the plates of every car you left behind. The line goes quiet. The street where you woke up is waiting for you.'],
 stay:['Night operator','A second headset clicks into place. Your task is simple. Leave a light on for the next driver.']
}
function pattern(s){
 return [[2,1,3],[3,2,1],[1,3,2],[2,3,1]][s.mode==='mystery'?s.seed%4:0]
}
const notes={
 book:'Every local directory ends on the same page. Someone has drawn a line from an address on this street to another copy of it, several blocks north.',
 shelf:'The cartons are stamped RETURN TO ORIGIN. They are addressed to houses you can see from the window.',
 sofa:'A warm hollow in the seat. Two keys are tucked under a cushion. Both keys fit the same car.',
 desk:'On the pad under the telephone, three dots are pressed through every sheet.',
 chair:'The castors have worn a narrow path between the telephone and the door.',
 cabinet:'Two cups, still damp. A folded electricity bill lists a separate meter for every window.',
 bed:'The alarm is set for yesterday. A steady dial tone comes from the next room.',
 vending:'The lights are on. The display says to collect your change at the next available address.',
 bench:'Someone carved a tiny road map into the armrest. All the streets meet at a single dot.',
 dumpster:'Under the lid, a bundle of identical newspapers. The weather forecast gets darker with every copy.',
 shelter:'There is one departure left on the timetable. The destination is the name of this stop.'
}
export function nearby(s,a){
 if(!s.foot)return null
 let near,range=2.15
 function add(o,label,type,r=2.15){
  let d=distance(s,o);if(d<r&&d<range){near={o,label,type};range=d}
 }
 const room=a.rooms.find(o=>o.room.contains(s.x,s.z))
 if(room){
  if(distance(room.room.phone,s)<2.2)return {o:room,type:'phone',label:'Lift receiver'}
  for(let o of room.room.fixtures)if(notes[o.key])add(o,'Inspect '+({book:'bookshelf',vending:'machine'}[o.key]||o.key),'inspect',1.65)
 }
 for(let o of a.rooms)if(distance(o.room.door,s)<1.7)return {o,type:'power',label:s.outages[o.id]?'Restore power':'Switch off lights'}
 for(let o of a.records)if(notes[o.key])add(o,'Inspect '+o.key,'inspect')
 return near
}
export function hint(s){
 if(s.mode==='calm'||s.mode==='night'||s.mode==='storm')return ''
 if(s.mode==='shift')return s.work>=3?'Night shift complete':'Inspect workplace phones · '+s.work+' / 3'
 if(s.ending)return ''
 if(s.origin&&s.code)return 'Find another telephone'
 if(s.origin)return 'Repeat the three light pulses'
 return s.mode==='lost'?'Find an open door':''
}
export function journal(g){
 const s=g.s,m=g.menu
 g.open('Journal');m.base('Field notes','Journal')
 m.txt(s.zone+'   /   '+(s.distance/1609.344).toFixed(1)+' mi   /   '+Object.keys(s.inspected).length+' phones','label')
 if(!s.log.length)m.txt('The houses have power. I keep thinking I hear a telephone.','story')
 for(let note of [...s.log].reverse())m.txt(note)
 let actions=m.actions()
 button(actions,'Show hint',()=>{
  m.txt(!s.origin?'The first open doorway is on the right near the start. Look for lit entrances on the map. Walk to a desk phone and use '+pretty(s.settings.keys.use)+'.':!s.code?'Tap the numbers in this order — '+pattern(s).join(' · '):!s.ending?'Visit a different open building, at least 80 m from the first phone. Lift its receiver.':'The line is open. Another telephone lets you choose a different ending.','accent')
 })
 if(s.settings.map)button(actions,'Explored roads',()=>g.open('Map'))
 if(s.origin&&!s.ending&&s.settings.map)button(actions,'Locate first phone',()=>{s.dest={x:s.origin.x,z:s.origin.z};s.settings.autoMode='destination';g.cancelPilot();g.open('Map')})
}
export function interact(g){
 const s=g.s,what=nearby(s,g.scenery)
 if(!what)return g.notify('Move closer to a door or an object')
 const {o,type}=what,m=g.menu
 if(type==='power'){
  if(s.outages[o.id]&&!s.restored?.[o.id])return relay(g,o)
  s.outages[o.id]=!s.outages[o.id];o.room.power(!s.outages[o.id]);g.sound.play('power',s.x,s.z)
  g.notify(s.outages[o.id]?'Power disconnected':'Lights restored');return
 }
 if(type==='inspect'){
  g.open('Detail');m.base('Left behind','Detail');m.txt(notes[o.key],'story')
  if(!s.log.includes(notes[o.key]))s.log.push(notes[o.key])
  return
 }
 if(s.outages[o.id])return g.notify('No dial tone. Restore power at the doorway.')
 if(!s.inspected[o.id]){
  s.inspected[o.id]=true
  if(o.type!=='house')s.work++
  if(s.work===3&&s.mode==='shift')s.log.push('All three workplaces have been inspected. Every time card has the same signature. Mine.')
 }
 const order=pattern(s),word=['','once','twice','three times']
 if(!s.origin){
  s.origin={id:o.id,x:o.x,z:o.z}
  s.log.push('A note under the phone at '+s.zone+'. The porch light flashed '+order.map(n=>word[n]).join(', then ')+'.')
 }
 g.open('Line');m.base('The exchange','Line')
 if(!s.code){
  m.txt('An operator left a note under the telephone.','label')
  m.txt('“When the street went quiet, the light over my door flashed '+order.map(n=>word[n]).join(', then ')+'. Dial it back to open the circuit.”','story')
  let display=m.txt('–    –    –','accent'),digits=[]
  let row=m.actions()
  for(let i=1;i<4;i++)button(row,String(i),()=>{
   digits.push(i);display.textContent=digits.join('   ')
   if(digits.length<3)return
   if(digits.join('')!==order.join('')){display.textContent='Busy signal. Try again.';digits=[];return}
   s.code=true;row.remove();display.textContent='Connected'
   s.log.push('The operator heard my voice before I spoke. Try another telephone, over 80 m from the first.')
   m.txt('“Now walk away. I’ll be on a different line. Leave at least eighty metres between us.”','story')
   g.save()
  })
  button(row,'Clear',()=>{digits=[];display.textContent='–    –    –'})
 }else if(distance(o,s.origin)<80){
  m.txt('“I can still see your porch from here. Find another telephone farther down the road.”','story')
  button(m.actions(),'Read notes',()=>journal(g))
 }else{
  m.txt('There is a recording of your engine on the line. The recording stops.','label')
  m.txt('“These places are still here because somebody remembers them. I can put you through, if you tell me which way to go.”','story')
  const row=m.actions()
  const choices={leave:'Call the outside',back:'Go back to the first street',stay:'Stay on the line'}
  if(s.restored?.[o.id])choices.light='Connect every house'
  for(let [k,label] of Object.entries(choices))button(row,label,()=>{
   const [title,text]=endings[k];s.ending=k;s.log.push(title+' — '+text)
   if(k==='leave'){s.hour=6.35;s.settings.weather='clear';s.silent=true}
   if(k==='light'){s.hour=21;s.gridOn=true;s.silent=true}
   if(k==='back'||k==='stay')s.silent=false
   if(k==='stay'){s.hour=22;g.scenery.rooms.forEach(r=>{s.outages[r.id]=false;r.room.power(true)})}
   if(k==='back')g.returnHome()
   m.base(title,'Line');m.txt(text,'story');m.txt('The roads are still open.','label');button(m.actions(),'Keep exploring',()=>g.close(),'selected')
   g.save()
  })
 }
}

// A fictional three-circuit switch puzzle. Every scramble is reversible.
function relay(g,o){
 const s=g.s,m=g.menu
 g.open('Line');m.base('Porch relay','Line')
 m.txt('Someone penciled a diagram beside the light switch. Each button changes its own lamp and its immediate neighbors. Turn on all three to restore the line.')
 const initial=1+Math.abs(Math.trunc(o.x*29+o.z*11+s.seed))%6
 const masks=[3,7,6]
 let current=initial
 let row=m.actions(),buttons=[]
 let status=m.txt('','label'),hint=m.actions()
 function paint(){
  for(let i=0;i<3;i++){
   const lit=current&(1<<i)
   buttons[i].textContent=['Left','Center','Right'][i]+(lit?'   ●':'   ○')
   buttons[i].classList.toggle('selected',!!lit)
  }
  if(current===7){
   s.restored??={};s.restored[o.id]=true;s.outages[o.id]=false;o.room.power(true)
   if(!s.log.includes('The relay feeds the whole exchange. Try the telephone while the lights are on.'))s.log.push('The relay feeds the whole exchange. Try the telephone while the lights are on.')
   g.close();g.sound.play('power',s.x,s.z);g.notify('Circuit restored');g.save()
  }
 }
 for(let i=0;i<3;i++)buttons.push(button(row,'',()=>{current^=masks[i];status.textContent='';paint()}))
 button(hint,'Reset',()=>{current=initial;status.textContent='';paint()})
 button(hint,'Show hint',()=>{
  for(let i=1;i<8;i++){
   let result=current,solution=[]
   for(let j=0;j<3;j++)if(i&(1<<j)){result^=masks[j];solution.push(['Left','Center','Right'][j])}
   if(result===7){status.textContent=solution.join('  →  ');break}
  }
 })
 paint()
}
const landmarks={
 6:'Counting rows in the empty lot, I passed the same license plate twice. I had left that vehicle more than a mile back.',
 7:'Up on the pass the dial picked up an old weather report. They keep calling the valley below a reservoir.',
 8:'Someone on the emergency channel is describing the outline of a town. All I see out here is sand.',
 10:'All the noise on the line stopped when I reached the water. The number on the receiver was my own.',
 12:'The roads were white. The voice reading out the road closures pronounced my name like it was a street.',
 15:'At the top of the flyover I heard the operator again. “If a phone is dead, check the switch beside the door.”',
 17:'In the valley I heard a telephone exchange running through every number I have ever had.',
 22:'The dark town is on a different circuit. The operator left a diagram at the entrance of each open building.',
 24:'On the Last Road I got one last message. “Switch off the house. Restore the porch relay. Only then can you connect everyone.”'
}
export function discovery(g){
 const s=g.s
 if(!['empty','shift','mystery','lost'].includes(s.mode)||!s.settings.horror||s.silent)return
 const text=landmarks[s.region]
 s.finds??={}
 if(!text||s.finds[s.region]||s.distance<350)return
 if(s.visiting!==s.region){s.visiting=s.region;s.since=s.time;return}
 if(s.time-s.since<6)return
 s.finds[s.region]=true;s.log.push(text)
 if(s.settings.objective)g.notify('Field note added  ·  '+pretty(s.settings.keys.journal),4)
}
