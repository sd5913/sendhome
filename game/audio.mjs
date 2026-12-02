// Original, short underwater cues. No recordings or network audio.
// Each voice: [start Hz, end Hz, duration, shape, delay, relative peak].
const effects={
  jump:[[300,660,.095,'sine',0,.32],[790,1030,.062,'sine',.026,.09]],
  land:[[155,74,.105,'sine',0,.33],[430,265,.042,'triangle',0,.06]],
  switch:[[500,720,.08,'sine',0,.24]],
  key:[[587,622,.14,'sine',0,.32],[880,932,.18,'sine',.065,.27],[1175,1210,.17,'sine',.125,.17]],
  plate:[[250,137,.095,'triangle',0,.29],[510,470,.055,'sine',.023,.09]],
  door:[[118,91,.16,'triangle',0,.25],[247,370,.21,'sine',.045,.22]],
  close:[[179,85,.17,'triangle',0,.24],[420,295,.065,'sine',.105,.11]],
  extend:[[196,247,.10,'triangle',0,.22],[330,495,.13,'sine',.085,.23]],
  break:[[155,49,.19,'triangle',0,.36],[97,53,.12,'sawtooth',.025,.09]],
  crumble:[[180,93,.11,'triangle',0,.33],[130,59,.15,'triangle',.074,.30],[96,48,.18,'triangle',.15,.25]],
  fall:[[390,175,.19,'sine',0,.24],[160,69,.21,'sine',.07,.31]],
  complete:[[523,523,.23,'sine',0,.28],[659,659,.23,'sine',.12,.27],[784,784,.24,'sine',.24,.25],
    [1047,1047,.34,'sine',.36,.28],[523,523,.30,'triangle',.36,.12]]
};
const cooldown={jump:.075,land:.11,plate:.13,door:.16,close:.24,extend:.20,crumble:.28};
export function soundEvents(before,after){
  if(!before||before===after||before.paused||before.completed)return [];
  if(after.completed)return ['complete'];
  const events=[];
  if(after.falls>before.falls)events.push('fall');
  for(let i=0;i<after.fish.length;i++){
    const a=after.fish[i],b=before.fish[i];
    if(!b)continue;
    if(b.grounded&&!a.grounded&&a.vy<0)events.push('jump');
    if(!b.grounded&&a.grounded&&b.vy>80&&after.falls===before.falls)events.push('land');
  }
  if(after.keys.some((k,i)=>k.collected&&!before.keys[i]?.collected))events.push('key');
  const extended=after.platePlatforms?.some((p,i)=>p.active&&!before.platePlatforms?.[i]?.active);
  if(extended)events.push('extend');
  else if(after.plates.some((p,i)=>p.on&&!before.plates[i]?.on))events.push('plate');
  if(after.doors.some((d,i)=>d.broken&&!before.doors[i]?.broken))events.push('break');
  else if(after.doors.some((d,i)=>d.open&&!before.doors[i]?.open))events.push('door');
  else if(after.doors.some((d,i)=>!d.open&&before.doors[i]?.open))events.push('close');
  if(after.crateTowers?.some((t,i)=>t.collapsed&&!before.crateTowers?.[i]?.collapsed))events.push('crumble');
  return [...new Set(events)];
}
export function audioSnapshot(s){
  return {fish:s.fish.map(f=>({grounded:f.grounded,vy:f.vy})),keys:s.keys.map(k=>({collected:k.collected})),
    plates:s.plates.map(p=>({on:p.on})),doors:s.doors.map(d=>({open:d.open,broken:d.broken})),
    platePlatforms:s.platePlatforms?.map(p=>({active:p.active})),crateTowers:s.crateTowers?.map(t=>({collapsed:t.collapsed})),
    elapsed:s.elapsed,falls:s.falls,paused:s.paused,completed:s.completed};
}
export function syncedSoundEvents(before,after){
  // The first snapshot, duplicate broadcasts and restarting a room are not game events.
  return before&&after.elapsed>before.elapsed?soundEvents(before,after):[];
}
export class GameAudio{
  constructor(){this.context=null;this.master=null;this.voices=0;this.lastPlayed=new Map();this.muted=false;try{this.muted=localStorage.getItem('sendhome-muted')==='true';}catch{}}
  unlock(){
    try{
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)return;
      if(!this.context){this.context=new Audio();this.master=this.context.createGain();this.master.connect(this.context.destination);}
      this.master.gain.value=this.muted?0:.16;
      if(this.context.state==='suspended')this.context.resume().catch(()=>{});
    }catch{/* Unsupported or blocked audio must never stop gameplay. */}
  }
  toggle(){this.muted=!this.muted;this.unlock();try{localStorage.setItem('sendhome-muted',String(this.muted));}catch{}return this.muted;}
  silence(){if(this.master)this.master.gain.value=0;}
  play(name){
    if(this.muted||!this.context||this.context.state!=='running'||!Object.hasOwn(effects,name)||this.voices>=24)return;
    const ctx=this.context,now=ctx.currentTime;
    if(now-(this.lastPlayed.get(name)??-Infinity)<(cooldown[name]??.065))return;
    this.lastPlayed.set(name,now);
    for(const [start,end,duration,type,delay,peak] of effects[name]){
      if(this.voices>=24)break;
      const t=now+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type=type;osc.frequency.setValueAtTime(start,t);osc.frequency.exponentialRampToValueAtTime(end,t+duration);
      gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(peak,t+.008);gain.gain.exponentialRampToValueAtTime(.001,t+duration);
      osc.connect(gain);gain.connect(this.master);this.voices++;
      osc.onended=()=>{osc.disconnect();gain.disconnect();this.voices--;};osc.start(t);osc.stop(t+duration+.015);
    }
  }
}
