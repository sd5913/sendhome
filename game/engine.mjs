export const TILE = 36;
export const SPECS = [
  { name: '鱼 A', width: TILE, height: TILE, weight: 1, speed: 2, color: '#edc446' },
  { name: '鱼 B', width: 2*TILE, height: TILE, weight: 2, speed: 1.5, color: '#e88b56' },
  { name: '鱼 C', width: 2*TILE, height: 2*TILE, weight: 4, speed: 1, color: '#92b86b' }
];
export const PHYSICS = { gravity: 1500, jump: 600, speed: 180 };
const SWING_LIMIT = 1; // maximum arc on either side, in radians
const SWING_RATE = 1.65; // unloaded cycle rate in radians per second
const SWING_MASS = 5; // effective inertia of the empty seat, in fish weight units
const PLANK_TILT = 0.9; // angle of an unsupported board over the gap
function placeSwing(swing) {
  swing.x=swing.pivotX+Math.sin(swing.angle)*swing.length-swing.width/2;
  swing.y=swing.pivotY+Math.cos(swing.angle)*swing.length;
}
// Topmost painted fish under a world-space point; -1 when none is hit.
// Fish are drawn in array order, so the last matching one is what the player sees.
export function fishAt(fish,x,y){for(let i=fish.length-1;i>=0;i--){const f=fish[i];if(x>=f.x&&x<=f.x+f.width&&y>=f.y&&y<=f.y+f.height)return i;}return -1;}
export const overlaps = (a,b) => a.x < b.x+b.width-1e-7 && a.x+a.width > b.x+1e-7 && a.y < b.y+b.height-1e-7 && a.y+a.height > b.y+1e-7;
const across = (a,b) => a.x < b.x+b.width && a.x+a.width > b.x;
export function validateLevel(level) {
  if(!level || !Number.isFinite(level.width) || !Number.isFinite(level.height) || level.width<=0 || level.height<=0) throw Error('Invalid level dimensions');
  if(!Array.isArray(level.spawns) || level.spawns.length!==SPECS.length) throw Error('Three spawn points required');
  const rects=[...(level.platforms||[]),level.goal,...(level.boxes||[]),...(level.plates||[]),...(level.keys||[]),...(level.doors||[]),...(level.currents||[]),...(level.planks||[])];
  if(rects.some(p=>!p || !['x','y','width','height'].every(k=>Number.isFinite(p[k])) || p.width<=0 || p.height<=0)) throw Error('Invalid level rectangle');
  for(const c of level.currents||[]) if(!Number.isFinite(c.push)||!Number.isFinite(c.minWeight)) throw Error('Invalid current');
  for(const s of level.swings||[]) {
    if(!s || !['pivotX','pivotY','length','width','height'].every(k=>Number.isFinite(s[k])) ||
       s.length<=0 || s.width<=0 || s.height<=0 ||
       !Number.isFinite(s.arc) || s.arc<=0 || s.arc>SWING_LIMIT) throw Error('Invalid swing');
  }
  for(const p of level.planks||[]) {
    if(!Number.isFinite(p.pivotX) || p.pivotX<=p.x || p.pivotX>=p.x+p.width ||
       !Number.isFinite(p.minWeight) || p.minWeight<=0 ||
       !Number.isFinite(p.holdTime) || p.holdTime<=0) throw Error('Invalid counterweight plank');
  }
  for(const k of level.keys||[]) if(k.motion && !['figure8'].includes(k.motion.type)) throw Error('Unknown key motion');
  for(const k of level.keys||[]) if(k.motion && !['cx','cy','ax','ay','period'].every(f=>Number.isFinite(k.motion[f]))) throw Error('Invalid key motion');
  if(level.spawns.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))) throw Error('Invalid spawn');
  for(const d of level.doors||[]) {
    if(!['plate','key','break'].includes(d.type)) throw Error('Unknown door type');
    if(d.type==='plate' && !(level.plates||[]).some(p=>p.id===d.plateId)) throw Error('Missing plate reference');
    if(d.type==='key' && !(level.keys||[]).some(k=>k.id===d.keyId)) throw Error('Missing key reference');
  }
}
// Keys can hang from a balloon and drift along a figure-8 path.
function placeKey(key,elapsed){const m=key.motion;if(!m)return;const th=m.phase+elapsed*m.omega;key.x=m.cx+Math.sin(th)*m.ax;key.y=m.cy+Math.sin(2*th)*m.ay;}
export function createState(level) {
  validateLevel(level);
  const copy=value=>JSON.parse(JSON.stringify(value||[]));
  const keys=copy(level.keys).map(k=>{
    if(!k.motion)return {...k,collected:false};
    const m={...k.motion};
    m.phase=Number.isFinite(k.motion.phase)?k.motion.phase:Math.random()*Math.PI*2;
    m.dir=Number.isFinite(k.motion.dir)?k.motion.dir:Math.random()<0.5?-1:1;
    m.period=Number.isFinite(k.motion.period)&&k.motion.period>0?k.motion.period:6;
    m.omega=2*Math.PI/m.period*m.dir;
    const key={...k,collected:false,motion:m};
    placeKey(key,0);
    return key;
  });
  const swings=copy(level.swings).map(s=>{
    const swing={...s,phase:0,rate:SWING_RATE,angle:-s.arc,omega:0,vx:0,vy:0,label:'秋千'};
    placeSwing(swing);
    return swing;
  });
  const planks=copy(level.planks).map(p=>({...p,angle:PLANK_TILT,timeLeft:0,balanced:false,solid:false,label:'配重木板'}));
  return {level,swings,planks,fish:SPECS.map((s,id)=>({...s,id,...level.spawns[id],spawnX:level.spawns[id].x,spawnY:level.spawns[id].y,vx:0,vy:0,grounded:true,support:'平台',arrived:false})),
    boxes:copy(level.boxes).map(b=>({...b,vy:0,label:'箱子'})),plates:copy(level.plates).map(p=>({...p,weight:0,on:false})),keys:keys,doors:copy(level.doors).map(d=>({...d,open:false,broken:false})),
    currents:copy(level.currents).map(c=>({...c,direction:c.direction||-1,minWeight:c.minWeight||4})),
    selected:0,elapsed:0,paused:false,completed:false,completedLevels:0,falls:0,message:level.help};
}
function solids(state) {return [...state.level.platforms,...state.swings,...state.planks.filter(p=>p.solid),...state.doors.filter(d=>!d.open).map(d=>({...d,label:'门'}))];}
const onSurface = (body, surface) => body.vy>=0 && across(body,surface) && Math.abs(body.y+body.height-surface.y)<0.1;
function mechanisms(state) {
  const parents=contacts(state.fish);
  for(const p of state.plates) {
    const bases=state.fish.filter(f=>Math.abs(f.y+f.height-p.surfaceY)<0.1 && across(f,p));
    const weighed=new Set(bases.flatMap(f=>passengers(f,parents)));
    p.weight=[...weighed].reduce((n,f)=>n+f.weight,0)+state.boxes.filter(b=>Math.abs(b.y+b.height-p.surfaceY)<0.1&&across(b,p)).reduce((n,b)=>n+b.weight,0);
    p.on=p.weight>=p.threshold;
  }
  for(const k of state.keys) if(!k.collected && state.fish.some(f=>overlaps(f,k)))k.collected=true;
  for(const d of state.doors) {
    const unlocked=d.type==='plate'?state.plates.find(p=>p.id===d.plateId)?.on:d.type==='key'?state.keys.find(k=>k.id===d.keyId)?.collected:d.broken;
    d.open=!!unlocked || (d.open && [...state.fish,...state.boxes].some(f=>overlaps(f,d)));
  }
}
// Contact graph is rebuilt from geometry, so walking off or jumping detaches immediately.
function contacts(fish, detached = null) {
  const parents = new Map();
  for (const rider of fish) {
    if (rider === detached || rider.vy < 0) continue;
    const below = fish.filter(base => base !== rider && across(rider, base) &&
      Math.abs(rider.y + rider.height - base.y) < 0.1);
    below.sort((a,b) => Math.min(rider.x+rider.width,b.x+b.width)-Math.max(rider.x,b.x) -
      (Math.min(rider.x+rider.width,a.x+a.width)-Math.max(rider.x,a.x)));
    if (below[0]) parents.set(rider, below[0]);
  }
  return parents;
}
function passengers(base, parents) {
  const group = [base];
  for (let i=0; i<group.length; i++) {
    for (const [rider, support] of parents) if (support === group[i] && !group.includes(rider)) group.push(rider);
  }
  return group;
}
export function loadInfo(state, fish) {
  const load = passengers(fish, contacts(state.fish)).slice(1).reduce((sum,f)=>sum+f.weight,0);
  return { load, multiplier: fish.weight/(fish.weight+load) };
}
// Sweep the whole carried group by a common displacement. A rider hitting a wall
// or ceiling stops the carrier too, rather than being pushed into solid geometry.
function sweep(group, obstacles, axis, delta, level) {
  let allowed=delta;
  const size=axis==='x'?'width':'height';
  for(const body of group) {
    if(axis==='x') allowed=delta>0 ? Math.min(allowed,level.width-body.x-body.width) : Math.max(allowed,-body.x);
    for(const p of obstacles) {
      const cross=axis==='x' ? body.y<p.y+p.height-0.001 && body.y+body.height>p.y+0.001 : across(body,p);
      if(!cross) continue;
      if(delta>0 && body[axis]+body[size]<=p[axis]+0.001)
        allowed=Math.min(allowed,Math.max(0,p[axis]-body[axis]-body[size]));
      if(delta<0 && body[axis]>=p[axis]+p[size]-0.001)
        allowed=Math.max(allowed,Math.min(0,p[axis]+p[size]-body[axis]));
    }
  }
  for(const body of group) body[axis]+=allowed;
  return allowed;
}
// The pendulum moves a horizontal, solid seat. Carry contact trees as one
// group, so a stacked rider cannot be squeezed into a cliff or another fish.
function advanceSwings(state, parents, active, dt) {
  let activeSeat=null;
  for(const seat of state.swings) {
    const fish=state.fish.filter(f=>!parents.has(f)&&onSurface(f,seat)).flatMap(f=>passengers(f,parents));
    const boxes=state.boxes.filter(b=>onSurface(b,seat));
    const boxRiders=state.fish.filter(f=>!parents.has(f)&&boxes.some(b=>onSurface(f,b))).flatMap(f=>passengers(f,parents));
    const riders=[...new Set([...fish,...boxRiders,...boxes])];
    if(riders.includes(active))activeSeat=seat;
    // A driven pendulum keeps its full arc. Load increases effective inertia:
    // the same drive takes longer to complete a cycle, without a speed snap.
    const mass=SWING_MASS+riders.reduce((sum,rider)=>sum+rider.weight,0);
    const targetRate=SWING_RATE*Math.sqrt(SWING_MASS/mass);
    seat.rate+=(targetRate-seat.rate)*-Math.expm1(-dt*14/mass);
    const phase=(seat.phase+seat.rate*dt)%(2*Math.PI);
    const angle=-seat.arc*Math.cos(phase);
    const next={...seat,angle};
    placeSwing(next);
    const group=[seat,...riders];
    const obstacles=[...solids(state),...state.boxes,...state.fish].filter(p=>!group.includes(p));
    const dx=next.x-seat.x, dy=next.y-seat.y;
    const sx=sweep(group,obstacles,'x',dx,state.level);
    const sy=sweep(group,obstacles,'y',dy,state.level);
    if(Math.abs(dx-sx)>1e-5 || Math.abs(dy-sy)>1e-5) {
      for(const body of group){body.x-=sx;body.y-=sy;}
      // Reverse at the current angle rather than advancing through the obstacle.
      seat.phase=(2*Math.PI-seat.phase)%(2*Math.PI);
      seat.omega=seat.vx=seat.vy=0;
    }else{
      seat.phase=phase;
      seat.omega=(angle-seat.angle)/dt;
      seat.angle=angle;
      seat.vx=sx/dt;seat.vy=sy/dt;
    }
  }
  return activeSeat;
}
// The shore supports the marked side even while the free end hangs down.
// Count each grounded stack once, by the position of its base on that side.
function updatePlanks(state, dt) {
  if(!state.planks.length)return;
  const parents=contacts(state.fish);
  for(const plank of state.planks) {
    const isCounterweight=body=>{
      const center=body.x+body.width/2;
      return center>=plank.x && center<plank.pivotX && onSurface(body,plank);
    };
    const boxes=state.boxes.filter(isCounterweight);
    const bases=state.fish.filter(f=>!parents.has(f) && (isCounterweight(f)||boxes.some(b=>onSurface(f,b))));
    const weight=[...boxes,...bases.flatMap(f=>passengers(f,parents))].reduce((sum,body)=>sum+body.weight,0);
    plank.balanced=weight>=plank.minWeight;
    plank.timeLeft=plank.balanced?plank.holdTime:Math.max(0,plank.timeLeft-dt);
    plank.solid=plank.timeLeft>1e-7;
    plank.angle=plank.solid?0:PLANK_TILT;
  }
}
export function step(state, input, dt) {
  if (state.paused || state.completed) return;
  const LEVEL=state.level;
  state.elapsed += dt;
  for(const k of state.keys) if(k.motion&&!k.collected)placeKey(k,state.elapsed);
  mechanisms(state);
  updatePlanks(state,dt);
  const active=state.fish[state.selected];
  const jumping=!!input.jump && active.grounded;
  const dash=input.dash?2:1;
  let parents=contacts(state.fish);
  const seat=advanceSwings(state,parents,active,dt);
  if(jumping)parents.delete(active);
  const moving=passengers(active,parents);
  const load=moving.slice(1).reduce((sum,f)=>sum+f.weight,0);
  for(const f of state.fish) f.vx=0;
  // A current sweeps any group lighter than its minWeight: control is lost and
  // the water carries the fish toward the cliff. A heavy enough carrier (with
  // the small fish on its back) keeps its footing and can walk through.
  const current=state.currents.find(c=>moving.some(f=>overlaps(f,c)));
  const groupWeight=active.weight+load;
  if(current && groupWeight<current.minWeight){
    active.vx=(current.direction||-1)*current.push;
    state.message=`水流太强：当前总重 ${groupWeight}，至少需要 ${current.minWeight} 才能站稳。让重鱼驮着轻鱼一起过。`;
  } else {
    active.vx=(input.axis||0)*active.speed*PHYSICS.speed*dash*active.weight/(active.weight+load);
    if(current) state.message='重量足够，稳住了水流。';
    else if(state.message && (state.message.startsWith('水流太强')||state.message.startsWith('重量足够'))) state.message=state.level.help;
  }
  // Riders stay planted until they jump; steering never drives the seat.
  // A jump keeps the seat's tangential velocity until the fish lands.
  if(seat) {
    active.vx=jumping?active.vx:0;
    if(jumping)active.swingVX=seat.vx;
  }
  const desiredX=(active.vx+(seat&&!jumping?0:active.swingVX||0))*dt;
  for(const door of state.doors) if(door.type==='break' && !door.broken && input.dash && Math.abs(active.vx)>=(door.breakSpeed||500) && moving.some(f=>overlaps({...f,x:f.x+desiredX},door))) {door.broken=true;door.open=true;}
  for(const box of state.boxes) {
    if(active.weight<=box.force || !moving.some(f=>overlaps({...f,x:f.x+desiredX},box)))continue;
    const riders=state.fish.filter(f=>!moving.includes(f) && Math.abs(f.y+f.height-box.y)<0.1 && across(f,box));
    const group=[box,...new Set(riders.flatMap(f=>passengers(f,parents)))];
    sweep(group,[...solids(state),...state.boxes.filter(b=>b!==box),...state.fish.filter(f=>!group.includes(f)&&!moving.includes(f))],'x',desiredX,LEVEL);
  }
  // A heavier, unburdened fish can shove a lighter one. Shove power is squared
  // by the pusher's weight and divided by what it carries, so a loaded carrier
  // pushes slower and eventually cannot push at all.
  const shovePower=active.weight*active.weight/(active.weight+load);
  const ahead=state.fish.filter(f=>!moving.includes(f) && f.grounded && moving.some(m=>overlaps({...m,x:m.x+desiredX},f)));
  ahead.sort((a,b)=>desiredX>0 ? a.x-b.x : (b.x+b.width)-(a.x+a.width));
  const target=ahead[0];
  if(active.grounded && target) {
    const targetGroup=passengers(target,parents);
    const resistance=targetGroup.reduce((sum,f)=>sum+f.weight,0);
    if(shovePower>resistance) {
      const factor=shovePower/(shovePower+resistance);
      sweep(targetGroup,[...solids(state),...state.boxes,...state.fish.filter(f=>!targetGroup.includes(f)&&!moving.includes(f))],'x',desiredX*factor,LEVEL);
    }
  }
  const dx=sweep(moving,[...solids(state),...state.boxes,...state.fish.filter(f=>!moving.includes(f))],'x',desiredX,LEVEL);
  for(const f of moving) f.vx=dx/dt;
  // Jump carries the same momentum: v = jump * ownWeight / totalWeight, so a
  // rider heavier than the carrier leaves almost no lift at all.
  if(jumping) {active.vy=-PHYSICS.jump*active.weight/(active.weight+load)+(seat?.vy||0);active.grounded=false;}
  parents=contacts(state.fish,jumping?active:null);
  const roots=state.fish.filter(f=>!parents.has(f)).sort((a,b)=>b.y+b.height-a.y-a.height);
  for(const root of roots) {
    const group=passengers(root,parents);
    const obstacles=[...solids(state),...state.boxes,...state.fish.filter(f=>!group.includes(f)).map(f=>({...f,label:f.name}))];
    if(root!==active && root.swingVX && !group.includes(active)) {
      const drift=sweep(group,obstacles,'x',root.swingVX*dt,LEVEL);
      for(const f of group)f.vx=drift/dt;
    }
    root.vy=Math.min(950,root.vy+PHYSICS.gravity*dt);
    const desired=root.vy*dt;
    const moved=sweep(group,obstacles,'y',desired,LEVEL);
    root.grounded=false;root.support='空中';
    if(Math.abs(moved-desired)>0.00001) {
      if(desired>0) {
        root.grounded=true;root.swingVX=0;
        const land=obstacles.find(p=>across(root,p) && Math.abs(root.y+root.height-p.y)<0.1);
        root.support=land?.label || '平台';
      }
      root.vy=0;
    }
    for(const rider of group.slice(1)) {
      rider.vy=0;rider.grounded=true;rider.support=parents.get(rider).name;
    }
  }
  for(const box of state.boxes) {
    box.vy=Math.min(950,box.vy+PHYSICS.gravity*dt);
    const dy=sweep([box],[...solids(state),...state.fish,...state.boxes.filter(b=>b!==box)],'y',box.vy*dt,LEVEL);
    if(Math.abs(dy-box.vy*dt)>0.00001)box.vy=0;
  }
  for(const fish of state.fish) {
    if(fish.y>LEVEL.height+TILE) {
      const spawn={...fish,x:fish.spawnX,y:fish.spawnY};
      while([...solids(state),...state.boxes,...state.fish.filter(f=>f!==fish)].some(p=>overlaps(spawn,p)) && spawn.y>-fish.height)spawn.y-=TILE;
      Object.assign(fish,{x:spawn.x,y:spawn.y,vx:0,vy:0,swingVX:0,grounded:false,support:'出生点'});
      state.falls++;
    }
  }
  mechanisms(state);
  for(const fish of state.fish) {
    fish.arrived=overlaps(fish,LEVEL.goal) && fish.grounded;
  }
  if(state.fish.every(f=>f.arrived)) {
    state.completed=true; state.completedLevels=1;
    state.message=LEVEL.title+'完成！三条鱼已在检查点集合。';
  }
}
