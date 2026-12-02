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
const PLANK_GRIP = 0.42; // static friction at the shore contact
const SEESAW_REST = 0.15, SEESAW_LIMIT = 0.22;
function placeSeesaw(s) {
  s.x=s.pivotX-s.width/2*Math.cos(s.angle);
  s.y=s.pivotY-s.width/2*Math.sin(s.angle);
}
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
  const rects=[...(level.platforms||[]),level.goal,...(level.boxes||[]),...(level.plates||[]),...(level.keys||[]),...(level.doors||[]),...(level.currents||[]),...(level.planks||[]),...(level.platePlatforms||[])];
  if(rects.some(p=>!p || !['x','y','width','height'].every(k=>Number.isFinite(p[k])) || p.width<=0 || p.height<=0)) throw Error('Invalid level rectangle');
  for(const c of level.currents||[]) if(!Number.isFinite(c.push)||!Number.isFinite(c.minWeight)) throw Error('Invalid current');
  for(const s of level.swings||[]) {
    if(!s || !['pivotX','pivotY','length','width','height'].every(k=>Number.isFinite(s[k])) ||
       s.length<=0 || s.width<=0 || s.height<=0 ||
       !Number.isFinite(s.arc) || s.arc<=0 || s.arc>SWING_LIMIT) throw Error('Invalid swing');
  }
  for(const t of level.crateTowers||[]) {
    if(!t || !['baseX','baseY','width','crateHeight','weight'].every(k=>Number.isFinite(t[k])) ||
       t.width<=0 || t.crateHeight<=0 || t.weight<=0 || !Number.isInteger(t.count) || t.count<2 || t.count>20)
      throw Error('Invalid crate tower');
    if(t.rubbleStartX!==undefined && (!Number.isFinite(t.rubbleStartX) || t.count!==6 ||
       !(level.platforms||[]).some(p=>p.y===t.baseY && p.x<=t.rubbleStartX && p.x+p.width>=t.rubbleStartX+t.width*3)))
      throw Error('Crate rubble stairs require six crates and a wide footing');
  }
  for(const s of level.seesaws||[]) {
    if(!s || !['pivotX','pivotY','width','height','weight'].every(k=>Number.isFinite(s[k])) ||
       s.width<=0 || s.height<=0 || s.weight<=0) throw Error('Invalid seesaw');
  }
  for(const p of level.platePlatforms||[]) {
    if(!(level.plates||[]).some(plate=>plate.id===p.plateId)) throw Error('Missing platform plate reference');
  }
  for(const p of level.planks||[]) {
    if(!Number.isFinite(p.weight) || p.weight<=0) throw Error('Invalid plank weight');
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
  const planks=copy(level.planks).map(p=>({...p,spawn:{x:p.x,y:p.y},angle:0,omega:0,vx:0,vy:0,label:'配重木板'}));
  const seesaws=copy(level.seesaws).map(s=>{
    const board={...s,angle:SEESAW_REST,omega:0,label:'跷跷板'};
    placeSeesaw(board);
    return board;
  });
  const platePlatforms=copy(level.platePlatforms).map(p=>({...p,active:false,label:'伸出踏板'}));
  const crateTowers=copy(level.crateTowers).map(t=>({...t,height:t.count*t.crateHeight,angle:0,omega:0,collapsed:false,label:'箱塔'}));
  for(const t of crateTowers)placeTower(t);
  return {level,swings,planks,seesaws,platePlatforms,crateTowers,fish:SPECS.map((s,id)=>({...s,id,...level.spawns[id],spawnX:level.spawns[id].x,spawnY:level.spawns[id].y,vx:0,vy:0,grounded:true,support:'平台',arrived:false})),
    boxes:copy(level.boxes).map(b=>createBox(b)),plates:copy(level.plates).map(p=>({...p,weight:0,on:false})),keys:keys,doors:copy(level.doors).map(d=>({...d,open:false,broken:false})),
    currents:copy(level.currents).map(c=>({...c,direction:c.direction||-1,minWeight:c.minWeight||4})),
    selected:0,elapsed:0,paused:false,completed:false,completedLevels:0,falls:0,message:level.help};
}
function createBox(b, velocity={}) {
  return {...b,spawn:{x:b.x,y:b.y},vx:0,vy:0,label:'箱子',...velocity};
}
function solids(state) {return [...state.level.platforms,...state.swings,...state.crateTowers.flatMap(t=>t.collapsed?[]:t.layers),...state.platePlatforms.filter(p=>p.active),...state.doors.filter(d=>!d.open).map(d=>({...d,label:'门'}))];}
const onSurface = (body, surface) => body.vy>=0 && across(body,surface) && Math.abs(body.y+body.height-surface.y)<0.1;
function mechanisms(state) {
  const parents=contacts(state.fish);
  for(const p of state.plates) {
    const bases=state.fish.filter(f=>Math.abs(f.y+f.height-p.surfaceY)<0.1 && across(f,p));
    const weighed=new Set(bases.flatMap(f=>passengers(f,parents)));
    p.weight=[...weighed].reduce((n,f)=>n+f.weight,0)+state.boxes.filter(b=>Math.abs(b.y+b.height-p.surfaceY)<0.1&&across(b,p)).reduce((n,b)=>n+b.weight,0);
    p.on=p.weight>=p.threshold;
  }
  for(const p of state.platePlatforms) {
    const pressed=state.plates.find(plate=>plate.id===p.plateId)?.on;
    // Don't extend through a body that is already in the platform's path.
    p.active=!!pressed && (p.active || ![...state.fish,...state.boxes].some(b=>overlaps(b,p)));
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
// Fish balance at their feet; rigid boxes contact the highest point beneath
// their whole footprint so their underside cannot cut through a tilted plank.
function plankSurface(p, body, rigid=false) {
  const cos=Math.cos(p.angle);
  const end=p.x+p.width*cos;
  const left=Math.max(p.x,body.x), right=Math.min(end,body.x+body.width);
  if(cos<0.08 || left>=right)return null;
  const x=rigid?(p.angle<0?right:left):Math.max(left,Math.min(right,body.x+body.width/2));
  return {x:body.x,width:body.width,y:p.y+(x-p.x)*Math.tan(p.angle),height:0,label:p.label};
}
function plankFloors(state, body, rigid=false) {
  return [...state.planks,...state.seesaws].map(p=>{
    const floor=plankSurface(p,body,rigid);
    if(floor && state.seesaws.includes(p))floor.seesaw=p;
    return floor;
  }).filter(Boolean);
}
function plankBase(p,body,rigid=false) {
  const floor=plankSurface(p,body,rigid);
  return floor && body.vy>=0 && Math.abs(body.y+body.height-floor.y)<0.1;
}
// Use the bank's actual top-right corner as a unilateral contact, not a hinge.
// The board slides through that contact once gravity overcomes friction.
function updatePlanks(state, parents, dt) {
  const riding=new Map();
  for(const p of state.planks) {
    const boxes=state.boxes.filter(b=>plankBase(p,b,true));
    const roots=state.fish.filter(f=>!parents.has(f));
    const groups=boxes.map(b=>[b,...roots.filter(f=>onSurface(f,b)).flatMap(f=>passengers(f,parents))]);
    groups.push(...roots.filter(f=>plankBase(p,f)).map(f=>passengers(f,parents)));
    const cos=Math.cos(p.angle),sin=Math.sin(p.angle);
    const bottomX=p.x-p.height*sin,bottomY=p.y+p.height*cos;
    const end=bottomX+p.width*cos;
    const bank=state.level.platforms.filter(b=>end>b.x && bottomX<b.x+b.width && cos>0.08)
      .map(b=>({x:Math.min(end,b.x+b.width),y:b.y}))
      .filter(b=>Math.abs(bottomY+(b.x-bottomX)*Math.tan(p.angle)-b.y)<0.15)
      .sort((a,b)=>b.x-a.x)[0];
    const next={...p};
    if(bank){
      const arm=(bank.x-bottomX)/cos;
      const boardLever=p.width/2-arm;
      let moment=p.weight*boardLever*cos;
      let inertia=p.weight*(p.width*p.width/12+boardLever*boardLever);
      for(const [base,...passengers] of groups){
        const w=[base,...passengers].reduce((n,b)=>n+b.weight,0);
        const lever=base.x+base.width/2-bank.x;
        moment+=w*lever;
        inertia+=w*lever*lever;
      }
      // Water drag resists rotation of the broad submerged board.
      next.omega=(p.omega+PHYSICS.gravity*moment/inertia*dt)*Math.exp(-12*dt);
      next.angle=Math.max(0,p.angle+next.omega*dt);
      if(next.angle===0 && next.omega<0)next.omega=0;
      const a=next.angle, slide=Math.max(0,Math.sin(a)-PLANK_GRIP*Math.cos(a));
      next.vx=p.vx+PHYSICS.gravity*slide*dt;
      if(slide===0)next.vx*=Math.exp(-12*dt);
      const contact=arm-next.vx*dt;
      next.x=bank.x-contact*Math.cos(a)+p.height*Math.sin(a);
      next.y=bank.y-contact*Math.sin(a)-p.height*Math.cos(a);
      next.vy=(next.y-p.y)/dt;
    }else{
      next.vy=Math.min(950,p.vy+PHYSICS.gravity*dt);
      next.x=p.x+(p.vx*Math.cos(p.angle))*dt;
      next.y=p.y+next.vy*dt;
      next.angle=p.angle+p.omega*dt;
      if(Math.abs(next.angle)<0.01){
        const body={...p};
        // Reuse crate collision for a flat plank that lands on solid ground.
        const fall=sweep([body],solids(state),'y',next.vy*dt,state.level);
        next.y=body.y;
        if(Math.abs(fall-next.vy*dt)>1e-6)next.vy=0;
      }
    }
    for(const group of groups){
      const base=group[0];
      const rigid=state.boxes.includes(base);
      const before=plankSurface(p,base,rigid),after=plankSurface(next,base,rigid);
      if(!before||!after || Math.abs(next.angle)>1.25)continue;
      const projected=(Math.max(p.x,Math.min(p.x+p.width*cos,base.x+base.width/2))-p.x)/cos;
      const dx=next.x+projected*Math.cos(next.angle)-(p.x+projected*cos);
      const blocks=[...solids(state),...state.boxes,...state.fish].filter(b=>!group.includes(b));
      sweep(group,blocks,'x',dx,state.level);
      const floor=plankSurface(next,base,rigid);
      if(!floor)continue;
      sweep(group,blocks,'y',floor.y-(base.y+base.height),state.level);
      if(Math.abs(base.y+base.height-floor.y)<0.1){
        for(const body of group)riding.set(body,(next.y-p.y)/dt+(Math.sin(next.angle)-sin)*projected/dt);
      }
    }
    Object.assign(p,next);
    if(p.y>state.level.height+TILE+p.width)Object.assign(p,p.spawn,{angle:0,omega:0,vx:0,vy:0});
  }
  return riding;
}
// A sprung board rebounds around its pivot. Grounded riders follow its surface;
// it only launches a rider when an actual landing transfers angular momentum.
function advanceSeesaws(state, parents, dt) {
  for(const board of state.seesaws) {
    const riders=state.fish.filter(f=>!parents.has(f)&&plankBase(board,f));
    const previous={...board};
    board.omega+=(70*(SEESAW_REST-board.angle)-10*board.omega)*dt;
    board.angle=Math.max(-SEESAW_LIMIT,Math.min(SEESAW_LIMIT,board.angle+board.omega*dt));
    if(Math.abs(board.angle)===SEESAW_LIMIT)board.omega=0;
    placeSeesaw(board);
    for(const rider of riders){
      const floor=plankSurface(board,rider);
      if(!floor)continue;
      const group=passengers(rider,parents);
      const old=plankSurface(previous,rider);
      sweep(group,[...solids(state),...state.boxes,...state.fish.filter(f=>!group.includes(f))],'y',floor.y-old.y,state.level);
    }
  }
}
function impactSeesaw(board, lander, group, state, parents, fallSpeed) {
  const arm=lander.x+lander.width/2-board.pivotX;
  const mass=group.reduce((sum,f)=>sum+f.weight,0);
  const inertia=board.weight*board.width**2/12+mass*arm**2;
  const impulse=mass*fallSpeed*arm;
  const targets=state.fish.filter(f=>!group.includes(f)&&!parents.has(f)&&plankBase(board,f));
  const loads=targets.map(f=>({f,arm:f.x+f.width/2-board.pivotX,mass:passengers(f,parents).reduce((sum,r)=>sum+r.weight,0)}));
  board.omega+=impulse/inertia;
  const loadedInertia=inertia+loads.reduce((sum,l)=>sum+l.mass*l.arm**2,0);
  const angularSpeed=impulse/loadedInertia;
  // Normal hops rock the board, but a drop from above is needed for a launch.
  if(fallSpeed<PHYSICS.jump*1.1)return;
  for(const load of loads){
    const kick=-angularSpeed*load.arm*1.85;
    if(kick<PHYSICS.jump*0.55)continue;
    const f=load.f;
    f.vy=-Math.min(1100,kick);
    f.swingVX=Math.sign(load.arm)*Math.min(390,kick*0.43);
    f.grounded=false;f.support='空中';
    // Leave the contact immediately even if this fish's gravity step already ran.
    f.y-=0.2;
  }
}
// A stack rocks about its footing. Each layer has a horizontal collision
// rectangle that follows its rendered center; the top carries standing fish.
function placeTower(t) {
  const sin=Math.sin(t.angle),cos=Math.cos(t.angle);
  t.layers=Array.from({length:t.count},(_,i)=>{
    const h=(i+0.5)*t.crateHeight;
    return {x:t.baseX+h*sin-t.width/2,y:t.baseY-h*cos-t.crateHeight/2,
      width:t.width,height:t.crateHeight,label:t.label,tower:t};
  });
  Object.assign(t,{x:t.layers.at(-1).x,y:t.layers.at(-1).y});
}
// The broad rubble footing catches all six crates. Guide the falling pieces
// into 1/2/3 layers so a bad landing changes the route instead of ending it.
function rubbleSlots(t) {
  return [1,2,3].flatMap((rows,col)=>Array.from({length:rows},(_,row)=>({
    x:t.rubbleStartX+col*t.width,y:t.baseY-(row+1)*t.crateHeight
  })));
}
function advanceTowers(state,parents,dt) {
  for(const t of state.crateTowers) {
    if(t.collapsed)continue;
    const top=t.layers.at(-1);
    const riders=state.fish.filter(f=>!parents.has(f)&&onSurface(f,top));
    const mass=t.weight*t.count;
    const moment=riders.reduce((sum,f)=>sum+passengers(f,parents).reduce((n,r)=>n+r.weight,0)*(f.x+f.width/2-top.x-top.width/2),0);
    const accel=PHYSICS.gravity*moment/(mass*t.height**2/3)-34*t.angle-3.8*t.omega;
    t.omega+=accel*dt;
    t.angle+=t.omega*dt;
    // Once the centre of mass passes the edge of the base, release each box.
    if(Math.abs(t.angle)>Math.atan(t.width/t.height)){
      t.collapsed=true;
      const slots=t.rubbleStartX===undefined?null:rubbleSlots(t);
      for(const [i,layer] of t.layers.entries()){
        const arm=(i+0.5)*t.crateHeight;
        const {width,height}=layer;
        // Release actual crates above the footing, not through an occupied slot.
        // From here on, gravity and the standard crate sweeps do the landing.
        const x=slots?.[i].x??layer.x;
        let y=slots?Math.min(top.y,slots[i].y)-height*(i+1):layer.y;
        const body={x,y,width,height};
        for(const other of [...solids(state),...state.fish,...state.boxes].sort((a,b)=>b.y-a.y)){
          if(overlaps(body,other))body.y=other.y-height;
        }
        state.boxes.push(createBox({...body,weight:t.weight,force:t.weight,hideLabel:true},
          {vx:slots?0:t.omega*arm,vy:slots?0:t.omega*arm*Math.sin(t.angle)}));
      }
      continue;
    }
    placeTower(t);
    const next=t.layers.at(-1);
    for(const rider of riders){
      const group=passengers(rider,parents);
      const blocks=[...solids(state).filter(p=>p.tower!==t),...state.boxes,...state.fish.filter(f=>!group.includes(f))];
      sweep(group,blocks,'x',next.x-top.x,state.level);
      sweep(group,blocks,'y',next.y-top.y,state.level);
    }
  }
}
function impactTower(t,root,group,fallSpeed) {
  const top=t.layers.at(-1);
  const offset=root.x+root.width/2-top.x-top.width/2;
  const mass=group.reduce((sum,f)=>sum+f.weight,0);
  // Off-centre hits have more leverage. A strong centered hit can still rock
  // the pile; the direction then follows existing lean or the approach.
  const direction=Math.sign(offset)||Math.sign(t.angle)||Math.sign(root.vx)||1;
  const lever=Math.abs(offset)+t.width*0.18;
  const inertia=t.count*t.weight*t.height**2/3;
  t.omega+=direction*mass*fallSpeed*lever/inertia*5;
}
// Lift crates in the upward sweep, including crates stacked on top and any
// fish standing on them. A ceiling still stops the entire lifted group.
function liftBoxes(state, group, parents, rise) {
  const lifted=new Set(group);
  for(const body of lifted){
    for(const box of state.boxes){
      const gap=body.y-(box.y+box.height);
      if(across(body,box) && gap>=-0.001 && gap<=rise)lifted.add(box);
    }
    if(!state.boxes.includes(body))continue;
    for(const fish of state.fish){
      if(onSurface(fish,body))for(const rider of passengers(fish,parents))lifted.add(rider);
    }
  }
  return lifted;
}
export function step(state, input, dt, {movementScale=1,preserveVelocity=false}={}) {
  if (state.paused || state.completed) return;
  if(!Number.isFinite(movementScale)||movementScale<=0)throw Error('Invalid movement scale');
  const LEVEL=state.level;
  state.elapsed += dt;
  for(const k of state.keys) if(k.motion&&!k.collected)placeKey(k,state.elapsed);
  mechanisms(state);
  const active=state.fish[state.selected];
  const jumping=!!input.jump && active.grounded;
  const dash=input.dash?2:1;
  let parents=contacts(state.fish);
  advanceTowers(state,parents,dt);
  const plankRiders=updatePlanks(state,parents,dt);
  advanceSeesaws(state,parents,dt);
  const seat=advanceSwings(state,parents,active,dt);
  if(jumping)parents.delete(active);
  const moving=passengers(active,parents);
  const load=moving.slice(1).reduce((sum,f)=>sum+f.weight,0);
  if(!preserveVelocity)for(const f of state.fish) f.vx=0;
  // A current sweeps any group lighter than its minWeight: control is lost and
  // the water carries the fish toward the cliff. A heavy enough carrier (with
  // the small fish on its back) keeps its footing and can walk through.
  const current=state.currents.find(c=>moving.some(f=>overlaps(f,c)));
  const groupWeight=active.weight+load;
  const horizontalScale=current && groupWeight<current.minWeight?1:movementScale;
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
  const desiredX=(active.vx*horizontalScale+(seat&&!jumping?0:active.swingVX||0))*dt;
  for(const door of state.doors) if(door.type==='break' && !door.broken && input.dash && Math.abs(active.vx)>=(door.breakSpeed||500) && moving.some(f=>overlaps({...f,x:f.x+desiredX},door))) {door.broken=true;door.open=true;}
  for(const box of state.boxes) {
    if(active.weight<=box.force || !moving.some(f=>overlaps({...f,x:f.x+desiredX},box)))continue;
    const riders=state.fish.filter(f=>!moving.includes(f) && Math.abs(f.y+f.height-box.y)<0.1 && across(f,box));
    const group=[box,...new Set(riders.flatMap(f=>passengers(f,parents)))];
    const floor=plankRiders.has(box)&&plankFloors(state,box,true)[0];
    const blocks=[...solids(state),...state.boxes.filter(b=>b!==box),...state.fish.filter(f=>!group.includes(f)&&!moving.includes(f))];
    sweep(group,blocks,'x',desiredX,LEVEL);
    const nextFloor=floor&&plankFloors(state,box,true)[0];
    if(nextFloor)sweep(group,blocks,'y',nextFloor.y-floor.y,LEVEL);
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
  const baseFloor=!jumping && (plankRiders.has(active)||state.seesaws.some(p=>plankBase(p,active)))
    ? plankFloors(state,active).find(p=>Math.abs(active.y+active.height-p.y)<0.1):null;
  const plankSides=[];
  for(const p of state.planks){
    if(Math.abs(p.angle)>0.08)continue;
    const side={x:p.x,y:p.y,width:p.width,height:p.height};
    plankSides.push(side);
    const gap=desiredX>0?p.x-(active.x+active.width):active.x-(p.x+p.width);
    if(!baseFloor && active.weight>=p.weight && desiredX && gap>=-0.001 && gap<Math.abs(desiredX) &&
       active.y+active.height>p.y+0.001 && active.y<p.y+p.height-0.001){
      // A push supplies a bounded horizontal velocity; the shore friction then
      // slows the plank when contact with the pusher is lost.
      const push=desiredX/(dt*horizontalScale)*active.weight/(active.weight+p.weight);
      if(Math.abs(push)>Math.abs(p.vx) || Math.sign(push)!==Math.sign(p.vx))p.vx=push;
    }
  }
  const dx=sweep(moving,[...solids(state),...plankSides,...state.boxes,...state.fish.filter(f=>!moving.includes(f))],'x',desiredX,LEVEL);
  const newFloor=baseFloor&&plankFloors(state,active)[0];
  if(newFloor)sweep(moving,[...solids(state),...state.boxes,...state.fish.filter(f=>!moving.includes(f))],'y',newFloor.y-baseFloor.y,LEVEL);
  for(const f of moving) f.vx=dx/(dt*horizontalScale);
  // Jump carries the same momentum: v = jump * ownWeight / totalWeight, so a
  // rider heavier than the carrier leaves almost no lift at all.
  if(jumping) {active.vy=-PHYSICS.jump*active.weight/(active.weight+load)+(seat?.vy??plankRiders.get(active)??0);active.grounded=false;}
  parents=contacts(state.fish,jumping?active:null);
  const roots=state.fish.filter(f=>!parents.has(f)).sort((a,b)=>b.y+b.height-a.y-a.height);
  for(const root of roots) {
    const group=passengers(root,parents);
    const obstacles=[...solids(state),...state.boxes,...state.fish.filter(f=>!group.includes(f))];
    if(root!==active && root.swingVX && !group.includes(active)) {
      const drift=sweep(group,obstacles,'x',root.swingVX*dt,LEVEL);
      for(const f of group)f.vx=drift/dt;
    }
    root.vy=Math.min(950,root.vy+PHYSICS.gravity*dt);
    const desired=root.vy*dt;
    if(desired>0)obstacles.push(...plankFloors(state,root));
    else for(const body of group)for(const plank of state.planks){
      const sin=Math.sin(plank.angle),cos=Math.cos(plank.angle);
      const bottom=plankSurface({...plank,x:plank.x-plank.height*sin,y:plank.y+plank.height*cos},body);
      if(bottom)obstacles.push(bottom);
    }
    const lifting=desired<0?liftBoxes(state,group,parents,-desired):null;
    const moved=lifting?sweep([...lifting],obstacles.filter(p=>!lifting.has(p)),'y',desired,LEVEL)
      :sweep(group,obstacles,'y',desired,LEVEL);
    root.grounded=false;root.support='空中';
    if(Math.abs(moved-desired)>0.00001) {
      if(desired>0) {
        root.grounded=true;root.swingVX=0;
        const land=obstacles.find(p=>across(root,p) && Math.abs(root.y+root.height-p.y)<0.1);
        root.support=land?.label || land?.name || '平台';
        if(land?.seesaw)impactSeesaw(land.seesaw,root,group,state,parents,root.vy);
        if(land?.tower && root.vy>PHYSICS.gravity*dt+1)impactTower(land.tower,root,group,root.vy);
      }
      root.vy=0;
    }
    for(const rider of group.slice(1)) {
      rider.vy=0;rider.grounded=true;rider.support=parents.get(rider).name;
    }
  }
  for(const box of [...state.boxes].sort((a,b)=>b.y+b.height-a.y-a.height)) {
    if(box.vx){
      const moved=sweep([box],[...solids(state),...state.fish,...state.boxes.filter(b=>b!==box)],'x',box.vx*dt,LEVEL);
      box.vx=moved/dt*Math.exp(-1.8*dt);
    }
    box.vy=Math.min(950,box.vy+PHYSICS.gravity*dt);
    const dy=sweep([box],[...solids(state),...state.fish,...state.boxes.filter(b=>b!==box),...plankFloors(state,box,true)],'y',box.vy*dt,LEVEL);
    if(Math.abs(dy-box.vy*dt)>0.00001)box.vy=0;
    if(box.spawn && box.y>LEVEL.height+TILE){
      const spawn={...box,...box.spawn};
      if(![...solids(state),...state.fish,...state.boxes.filter(b=>b!==box)].some(b=>overlaps(spawn,b)))
        Object.assign(box,box.spawn,{vy:0});
    }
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
