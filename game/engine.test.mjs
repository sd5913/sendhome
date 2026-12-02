import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createState,step,loadInfo,overlaps,validateLevel,PHYSICS,fishAt,SPECS} from './engine.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../levels/'+name+'.json',import.meta.url)));
const tick=(s,n,input={})=>{for(let i=0;i<n;i++)step(s,input,1/120);};
const fresh=()=>createState(read('mechanics-test'));
test('all catalog levels validate and do not share mutable mechanism state',()=>{
 for(const {id} of read('index')){
  const level=read(id);validateLevel(level);
  const a=createState(level),b=createState(level);a.fish[0].x+=40;assert.notEqual(a.fish[0].x,b.fish[0].x);
  if(a.boxes.length){a.boxes[0].x+=40;assert.notEqual(a.boxes[0].x,b.boxes[0].x);}
 }
});
test('movement, jumping, carrier load and contacts are identical in every map',()=>{
 for(const {id} of read('index')){
  const s=createState(read(id)),[a,b,c]=s.fish;
  const floor=[...s.level.platforms].sort((p,q)=>q.width-p.width)[0];
  s.currents=[];s.boxes=[]; // isolate movement/carrying from other mechanisms
   s.level={...s.level,goal:{...s.level.goal,y:-s.level.goal.height}};
  b.x=floor.x+120;b.y=floor.y-b.height;a.x=b.x+10;a.y=b.y-a.height;c.x=floor.x;c.y=floor.y-c.height;
  s.selected=1;tick(s,1);const before=b.x;tick(s,30,{axis:1});
  assert.ok(Math.abs(b.x-before-45)<0.001);assert.equal(loadInfo(s,b).load,1);assert.equal(overlaps(a,b),false);
  s.selected=0;step(s,{jump:true},1/120);assert.equal(loadInfo(s,b).load,0);assert.ok(a.vy<0);
 }
});
test('LAN substeps keep full player movement speed and retain each fish velocity',()=>{
 const s=createState(read('level-1')),floor=s.level.platforms.find(p=>p.x===72&&p.y===576);
 for(const [i,f] of s.fish.entries())Object.assign(f,{x:[96,208,344][i],y:floor.y-f.height,vx:0,vy:0,grounded:true});
 const before=s.fish.map(f=>f.x);
 for(let role=0;role<3;role++){
  s.selected=role;
  step(s,{axis:1},1/360,{movementScale:3,preserveVelocity:true});
 }
 for(let i=0;i<3;i++){
  const expected=SPECS[i].speed*PHYSICS.speed/120;
  assert.ok(Math.abs(s.fish[i].x-before[i]-expected)<0.001,`fish ${i} moved ${s.fish[i].x-before[i]} instead of ${expected}`);
  assert.ok(Math.abs(s.fish[i].vx-SPECS[i].speed*PHYSICS.speed)<0.001);
 }
});
test('LAN substeps do not amplify water-current movement',()=>{
 const s=createState(read('level-4')),a=s.fish[0],current=s.currents[0];
 Object.assign(a,{x:600,y:464,vx:0,vy:0,grounded:true});
 const before=a.x;
 step(s,{axis:1},1/360,{movementScale:3,preserveVelocity:true});
 assert.ok(Math.abs(a.x-before-current.direction*current.push/360)<0.001);
});
test('weak fish cannot push boxes, strong fish can, closed doors stop boxes',()=>{
 for(const [id,canPush] of [[0,false],[1,true]]){
  const s=fresh(),f=s.fish[id],box=s.boxes[0];s.selected=id;
  f.x=box.x-f.width;const x=box.x;tick(s,12,{axis:1});
  assert.equal(box.x>x,canPush);assert.equal(overlaps(f,box),false);
 }
 const s=fresh(),b=s.boxes[0],d=s.doors[0],f=s.fish[1];s.selected=1;
 b.x=d.x-b.width;f.x=b.x-f.width;tick(s,30,{axis:1});assert.ok(b.x+b.width<=d.x);assert.equal(overlaps(f,b),false);
});
test('pressure plates count the full stack and close after weight leaves',()=>{
 const s=fresh(),[a,b,c]=s.fish,p=s.plates[0];
 b.x=p.x;b.y=p.surfaceY-b.height;a.x=p.x;a.y=b.y-a.height;
 c.x=120;c.y=p.surfaceY-c.height;tick(s,1);assert.equal(p.weight,3);assert.equal(p.on,false);
 c.x=p.x;c.y=a.y-c.height;tick(s,1);assert.equal(p.weight,7);assert.equal(s.doors[0].open,true);
 for(const f of s.fish)f.x-=300;tick(s,1);assert.equal(s.doors[0].open,false);
});
test('key collection opens linked door and only a fast dash breaks a break door',()=>{
 const s=fresh(),a=s.fish[0];a.x=s.keys[0].x;tick(s,1);assert.equal(s.keys[0].collected,true);assert.equal(s.doors[1].open,true);
 const d=s.doors[2];a.x=d.x-a.width;tick(s,1,{axis:1});assert.equal(d.broken,false);
 tick(s,1,{axis:1,dash:true});assert.equal(d.broken,true);assert.equal(d.open,true);
});
test('respawn uses arbitrary level data rather than LV1 coordinates',()=>{
 const l=read('level-1');l.width=1800;l.platforms=[{x:0,y:300,width:1800,height:36}];l.spawns=[{x:100,y:264},{x:200,y:264},{x:300,y:228}];
 const s=createState(l);s.fish[0].y=l.height+40;tick(s,1);assert.equal(s.fish[0].y,264);assert.equal(s.fish[0].x,100);
});
test('level 2 key opens the ground door and the room fish stays locked in',()=>{
 const s=createState(read('level-2'));
 const door2=s.doors.find(d=>d.id==='door2'),door1=s.doors.find(d=>d.id==='door1');
 assert.equal(door2.open,false);assert.equal(door1.open,false);
 s.fish[0].x=s.keys[0].x;tick(s,1);
 assert.equal(s.keys[0].collected,true);assert.equal(door2.open,true);
 s.selected=2;const roomFish=s.fish[2],start=roomFish.x;
 tick(s,120,{axis:1});
 assert.ok(roomFish.x<720,`room fish escaped a closed door at ${roomFish.x}`);
 assert.ok(roomFish.x>=start);
});
test('level 2 room fish cannot slip out over the left wall',()=>{
 const s=createState(read('level-2')),c=s.fish[2];s.selected=2;
 tick(s,180,{axis:-1});
 assert.ok(c.x>=576,`room fish left the room over the wall at ${c.x}`);
 assert.ok(Math.abs(c.y+c.height-324)<1,`room fish fell out of the room: ${c.y+c.height}`);
});
test('level 2 plate needs weight 3, so A alone cannot open the room door',()=>{
 const s=createState(read('level-2')),[a,b]=s.fish,plate=s.plates[0],door1=s.doors.find(d=>d.id==='door1');
 a.x=plate.x;a.y=540;tick(s,1);
 assert.equal(plate.weight,1);assert.equal(door1.open,false);
 b.x=plate.x;b.y=540;tick(s,1);
 assert.equal(plate.weight,3);assert.equal(plate.on,true);assert.equal(door1.open,true);
 a.x-=200;tick(s,1);
 assert.equal(door1.open,false);
});
test('level 2 room fish leaves once the plate opens its door',()=>{
 const s=createState(read('level-2')),[a,b,c]=s.fish,plate=s.plates[0];
 a.x=plate.x;a.y=540;b.x=plate.x;b.y=540;tick(s,1);
 s.selected=2;
 tick(s,240,{axis:1});
 assert.ok(c.x>790,`room fish stuck at ${c.x}`);
 assert.ok(Math.abs(c.y+c.height-576)<1,`room fish did not reach the ground: ${c.y+c.height}`);
});
test('level 2 pillar is a three-tile step a single fish can clear',()=>{
 const s=createState(read('level-2')),pillar=s.level.platforms.find(p=>p.label==='柱子');
 assert.equal(pillar.height,108);
 const f=s.fish[0];s.selected=0;f.x=300;f.y=540;
 for(let i=0;i<240;i++)step(s,{axis:1,jump:i===0},1/120);
 assert.ok(f.x>pillar.x+pillar.width,`stuck before the pillar at ${f.x}`);
 assert.ok(Math.abs(f.y+f.height-576)<1);
});
test('level 3 only a dash breaks the room door and frees A',()=>{
 const s=createState(read('level-3')),f=s.fish[0];s.selected=0;
 f.x=290;tick(s,20,{axis:1});
 assert.equal(s.doors[0].broken,false);
 f.x=290;tick(s,30,{axis:1,dash:true});
 assert.equal(s.doors[0].broken,true);
 for(let i=0;i<240;i++)step(s,{axis:1},1/120);
 assert.ok(f.x>700,`A did not get past the room wall: ${f.x}`);
 assert.ok(Math.abs(f.y+f.height-684)<1||Math.abs(f.y+f.height-720)<1,`A stuck at ${f.y+f.height}`);
});
test('level 3 box on the plate opens door1 so C can leave the platform',()=>{
 const s=createState(read('level-3')),[a,b,c]=s.fish,plate=s.plates[0],door1=s.doors.find(d=>d.id==='door1');
 const box=s.boxes[0];box.x=plate.x;tick(s,1);
 assert.equal(plate.weight,2);assert.equal(plate.on,true);assert.equal(door1.open,true);
 s.selected=2;c.x=630;c.y=612;
 tick(s,240,{axis:1});
 assert.ok(c.x>700,`C stuck behind door1 at ${c.x}`);
 assert.ok(Math.abs(c.y+c.height-720)<1,`C did not reach the lower floor: ${c.y+c.height}`);
});
test('level 3 tall wall blocks a plain jump from the floor',()=>{
 const s=createState(read('level-3')),b=s.fish[1];s.selected=1;
 b.x=1030;b.y=684;
 for(let i=0;i<300;i++)step(s,{axis:-1,jump:i===20},1/120);
 assert.ok(b.x>=1008,`B cleared the wall without the box: ${b.x}`);
 assert.ok(Math.abs(b.y+b.height-720)<1);
});
test('level 3 B crosses the tall wall only by standing on the box',()=>{
 const s=createState(read('level-3')),b=s.fish[1],box=s.boxes[0];s.selected=1;
 box.x=1008;box.y=648;b.x=1086;b.y=684;
 for(let i=0;i<300;i++)step(s,{axis:-1,jump:i===5},1/120);
 assert.ok(Math.abs(b.y+b.height-648)<1,`B did not land on the box: ${b.y+b.height}`);
 for(let i=0;i<300;i++)step(s,{axis:-1,jump:i===5},1/120);
 assert.ok(b.x<972,`B stuck above the wall: ${b.x}`);
 assert.ok(Math.abs(b.y+b.height-720)<1);
});
test('level 4 current sweeps a light fish off the bridge',()=>{
 const s=createState(read('level-4')),a=s.fish[0];s.selected=0;
 a.x=600;a.y=464;
 tick(s,420,{axis:1});
 assert.ok(a.x<900,`A crossed the current alone: ${a.x}`);
 assert.ok(s.falls>0||a.y>500,`A was not pushed off the bridge: ${a.x},${a.y}`);
});
test('level 4 heavy carrier with a rider walks through the current',()=>{
 const s=createState(read('level-4')),[a,,c]=s.fish;s.selected=2;
 c.x=340;c.y=428;a.x=340;a.y=392;tick(s,1);
 tick(s,700,{axis:1});
 assert.ok(c.x>900,`C stuck in the current at ${c.x}`);
 assert.ok(a.x>900,`the rider did not come along: ${a.x}`);
});
test('level 5 balloon key drifts along a figure-8',()=>{
 const s=createState(read('level-5')),k=s.keys[0],m=k.motion;
 const seen=new Set();
 for(let i=0;i<200;i++){
  step(s,{},1/120);
  assert.ok(Math.abs(k.x-(m.cx+Math.sin(m.phase+s.elapsed*m.omega)*m.ax))<1e-6);
  assert.ok(Math.abs(k.y-(m.cy+Math.sin(2*(m.phase+s.elapsed*m.omega))*m.ay))<1e-6);
  seen.add(`${Math.round(k.x)},${Math.round(k.y)}`);
 }
 assert.ok(seen.size>10,'the key should move');
});
test('level 5 key is out of reach from the floor but reachable from the tower',()=>{
 const s=createState(read('level-5')),k=s.keys[0],m=k.motion,[a,b,c]=s.fish;
 const floorTop=720,fishHeight=36,jumpApex=120;
 assert.ok(m.cy+m.ay+k.height<floorTop-fishHeight-jumpApex,`the balloon hangs too low: ${m.cy+m.ay+k.height}`);
 c.x=560;c.y=648;b.x=560;b.y=612;a.x=596;a.y=576;s.selected=0;
 // Aim the figure-8 so the key dips to its lowest point right at A's apex.
 m.phase=Math.PI/4-0.4*m.omega;
 tick(s,1);
 for(let i=0;i<90;i++)step(s,{jump:i===0},1/120);
 assert.ok(k.collected,'the top fish did not reach the balloon key');
});
test('level 5 the stone ledge lets B walk straight onto C',()=>{
 const s=createState(read('level-5')),[,b,c]=s.fish;s.selected=1;
 c.x=560;c.y=648;b.x=460;b.y=612;
 tick(s,40,{axis:1});
 assert.equal(b.support,'鱼 C');
 assert.ok(Math.abs(b.y+b.height-c.y)<0.1,`B did not settle on C: ${b.y}`);
});
test('every catalog level ships English copy and labels',()=>{
 for(const entry of read('index')){
  assert.ok(entry.title_en,`${entry.id} catalog title_en missing`);
  const level=read(entry.id);
  assert.ok(level.title_en&&level.subtitle_en&&level.help_en,`${entry.id} English copy missing`);
  for(const label of level.labels||[])assert.ok(label.text_en,`${entry.id} label ${label.text} text_en missing`);
  for(const platform of level.platforms||[])if(platform.label)assert.ok(platform.label_en,`${entry.id} platform ${platform.label} label_en missing`);
 }
});
test('invalid door links are rejected at level load',()=>{
 const l=read('mechanics-test');l.doors[0].plateId='missing';assert.throws(()=>createState(l),/Missing plate/);
});
test('clicking a fish returns its index and empty space returns none',()=>{
 const s=createState(read('mechanics-test'));
 s.fish[0].x=100;s.fish[0].y=200;
 s.fish[1].x=300;s.fish[1].y=200;
 assert.equal(fishAt(s.fish,110,210),0);
 assert.equal(fishAt(s.fish,300,200),1);
 assert.equal(fishAt(s.fish,299,200),-1);
 assert.equal(fishAt(s.fish,0,0),-1);
});
test('a heavier fish shoves a lighter one without overlapping it',()=>{
 const s=fresh(),[a,b]=s.fish,floor=s.level.platforms[0];
 s.boxes[0].x=2500;
 b.x=300;b.y=floor.y-b.height;
 a.x=300+b.width;a.y=floor.y-a.height;
 s.selected=1;
 const b0=b.x,a0=a.x;tick(s,30,{axis:1});
 // B pushes slower than its free 270 px/s: 270 * 2/(2+1) * 0.25s = 45 px.
 assert.ok(Math.abs(b.x-b0-45)<0.001,`B moved ${b.x-b0}`);
 assert.ok(Math.abs(a.x-a0-45)<0.001,`A moved ${a.x-a0}`);
 assert.equal(overlaps(a,b),false);
});
test('a fish cannot shove one at least as heavy as itself',()=>{
 const s=fresh(),[a,,c]=s.fish,floor=s.level.platforms[0];
 s.boxes[0].x=2500;
 a.x=300;a.y=floor.y-a.height;
 c.x=300+a.width;c.y=floor.y-c.height;
 s.selected=0;
 const c0=c.x;tick(s,60,{axis:1});
 assert.equal(c.x,c0);assert.ok(a.x+a.width<=c.x+0.001);
});
test('carried weight cuts shove speed and shove ability',()=>{
 const floor=fresh().level.platforms[0];
 // C alone shoves B: 180 * 2/3 * 0.25s = 30 px.
 const s=fresh(),[a,b,c]=s.fish;
 s.boxes[0].x=2500;
 c.x=300;c.y=floor.y-c.height;b.x=300+c.width;b.y=floor.y-b.height;a.x=100;a.y=floor.y-a.height;
 s.selected=2;const b0=b.x;tick(s,30,{axis:1});
 assert.ok(Math.abs(b.x-b0-30)<0.001,`C+0 moved ${b.x-b0}`);
 // C carrying A is slower and shoves less far.
 const t=fresh(),[ta,tb,tc]=t.fish;
 t.boxes[0].x=2500;
 tc.x=300;tc.y=floor.y-tc.height;ta.x=310;ta.y=tc.y-ta.height;tb.x=300+tc.width;tb.y=floor.y-tb.height;
 t.selected=2;tick(t,1);const tb0=tb.x;tick(t,30,{axis:1});
 assert.ok(tb.x-tb0>0 && tb.x-tb0<30,`loaded C moved ${tb.x-tb0}`);
 assert.equal(overlaps(ta,tb),false);
 // B carrying A cannot shove C.
 const u=fresh(),[ua,ub,uc]=u.fish;
 u.boxes[0].x=2500;
 ub.x=300;ub.y=floor.y-ub.height;ua.x=310;ua.y=ub.y-ua.height;uc.x=300+ub.width;uc.y=floor.y-uc.height;
 u.selected=1;tick(u,1);const uc0=uc.x;tick(u,60,{axis:1});
 assert.equal(uc.x,uc0);assert.equal(overlaps(ua,uc),false);
});
test('jump height drops sharply when carrying a heavier rider',()=>{
 const floor=fresh().level.platforms[0];
 const apexOf=setup=>{
  const s=fresh();s.boxes[0].x=2500;setup(s);tick(s,1);
  const f=s.fish[s.selected],start=f.y;
  step(s,{jump:true},1/120);let apex=f.y;
  for(let i=0;i<200;i++){step(s,{},1/120);apex=Math.min(apex,f.y);}
  return start-apex;
 };
 // Unloaded B: 600^2 / (2*1500) = 120 px.
 const free=apexOf(s=>{s.selected=1;const b=s.fish[1];b.x=300;b.y=floor.y-b.height;});
 assert.ok(free>115 && free<125,`free apex ${free}`);
 // B carrying A: 400^2 / 3000 = 53.3 px.
 const loaded=apexOf(s=>{s.selected=1;const [a,b]=s.fish;b.x=300;b.y=floor.y-b.height;a.x=310;a.y=b.y-a.height;});
 assert.ok(loaded>50 && loaded<57,`B+A apex ${loaded}`);
 // A carrying C (four times heavier): 120^2 / 3000 = 4.8 px, almost no lift.
 const crushed=apexOf(s=>{s.selected=0;const [a,,c]=s.fish;a.x=300;a.y=floor.y-a.height;c.x=a.x;c.y=a.y-c.height;});
 assert.ok(crushed>0 && crushed<10,`A+C apex ${crushed}`);
});
test('a swing carries a fish stack, blocks it at obstacles, and resets independently',()=>{
 const level=read('level-6');
 assert.throws(()=>validateLevel({...level,swings:[{...level.swings[0],length:0}]}),/Invalid swing/);
 const s=createState(level),[a,,c]=s.fish,[seat]=s.swings;
 const other=createState(level);
 c.x=seat.x+18;c.y=seat.y-c.height;
 a.x=c.x+6;a.y=c.y-a.height;
 tick(s,30);
 assert.ok(seat.angle>-seat.arc);
 assert.ok(Math.abs(c.y+c.height-seat.y)<1e-6);
 assert.ok(Math.abs(a.y+a.height-c.y)<1e-6);
 assert.ok(Math.abs(a.x-c.x-6)<1e-6);
 assert.equal(other.swings[0].angle,-seat.arc);
 const wall={x:c.x+c.width+12,y:c.y-60,width:14,height:180};
 s.level={...level,platforms:[...level.platforms,wall]};
 for(let i=0;i<120 && seat.omega>0;i++)tick(s,1);
 assert.equal(seat.omega,0);
 assert.ok(c.x+c.width>wall.x-6 && c.x+c.width<=wall.x);
 assert.equal(overlaps(c,wall),false);
 assert.ok(Math.abs(c.y+c.height-seat.y)<1e-6);
});

test('an automatic swing keeps cycling, slows gradually under total weight, and speeds up after release',()=>{
 const level=read('level-6');
 const empty=createState(level),[idle]=empty.swings;
 tick(empty,160);
 assert.ok(idle.angle>0 && idle.omega>0);
 tick(empty,160);
 assert.ok(idle.omega<0);
 tick(empty,160);
 assert.ok(idle.omega>0);
 const loaded=ids=>{
  const s=createState(level),[seat]=s.swings;
  const initialRate=seat.rate;
  for(const [i,id] of ids.entries()){
   const f=s.fish[id];f.x=seat.x+20;
   f.y=(i?s.fish[ids[i-1]].y:seat.y)-f.height;
  }
  tick(s,1,{axis:1});
  assert.ok(seat.rate<initialRate && seat.rate>initialRate-0.02);
  tick(s,100);
  return s;
 };
 const light=loaded([0]),heavy=loaded([2]),stack=loaded([2,0]);
 const lightWithInput=loaded([0]);
 tick(light,30,{axis:-1});
 tick(lightWithInput,30,{axis:1});
 assert.equal(light.swings[0].angle,lightWithInput.swings[0].angle);
 assert.ok(light.swings[0].rate>heavy.swings[0].rate);
 assert.ok(heavy.swings[0].rate>stack.swings[0].rate);
 const [seat]=heavy.swings, slow=seat.rate;
 heavy.selected=2;
 tick(heavy,1,{jump:true});
 tick(heavy,1);
 assert.ok(seat.rate>slow && seat.rate<slow+0.02);
});

test('level 6: all three fish can ride, release with momentum and land with no falls',()=>{
 const s=createState(read('level-6')),[seat]=s.swings;
 for(const id of [2,1,0]){
  s.selected=id;
  const fish=s.fish[id];
  for(let i=0;i<90 && fish.x+fish.width<244;i++)tick(s,1,{axis:1});
  for(let i=0;i<700 && !(seat.angle < -0.35 && seat.omega<0);i++)tick(s,1);
  assert.ok(seat.angle < -0.35 && seat.omega<0);
  tick(s,1,{axis:1,jump:true});
  for(let i=0;i<100 && fish.support!=='秋千';i++){
   const offset=seat.x+seat.width/2-fish.x-fish.width/2;
   tick(s,1,{axis:Math.abs(offset)>4?Math.sign(offset):0});
  }
  assert.equal(fish.support,'秋千');
  for(let i=0;i<600 && !(seat.angle>=0.69 && seat.omega>0);i++)tick(s,1);
  assert.ok(seat.omega>0 && seat.angle>=0.69);
  tick(s,1,{axis:1,jump:true});
  assert.ok(fish.swingVX>0 && fish.vy < -PHYSICS.jump);
  for(let i=0;i<180 && !fish.arrived;i++)tick(s,1,{axis:1});
  assert.ok(fish.arrived,`fish ${id} reached the right bank`);
  assert.equal(fish.swingVX,0);
 }
 assert.ok(s.completed);
 assert.equal(s.falls,0);
});

test('level 7: the same weight steadies or tips a plank depending on position',()=>{
 const level=read('level-7');
 const config=level.planks[0];
 assert.throws(()=>validateLevel({...level,planks:[{...config,weight:0}]}),/Invalid plank weight/);
 const steady=createState(level);
 tick(steady,240);
 assert.equal(steady.planks[0].angle,0);
 const s=createState(level),c=s.fish[2],[plank]=s.planks;
 c.x=720;
 tick(s,10);
 assert.ok(plank.angle>0 && plank.angle<0.05);
 c.x=128;c.y=plank.y+(164-plank.x)*Math.tan(plank.angle)-c.height;c.vy=0;
 tick(s,180);
 assert.equal(plank.angle,0,'shoreward load brings the tilted plank back to level');
});

test('a crate bottom touches but never intersects a tilting plank under its footprint',()=>{
 const s=createState(read('level-7')),[plank]=s.planks,[box]=s.boxes;
 s.fish[2].x=720;
 for(let i=0;i<60;i++){
  tick(s,1);
  const left=Math.max(plank.x,box.x);
  const right=Math.min(plank.x+plank.width*Math.cos(plank.angle),box.x+box.width);
  assert.ok(left<right);
  const highest=plank.y+(left-plank.x)*Math.tan(plank.angle);
  assert.ok(Math.abs(box.y+box.height-highest)<1e-6);
 }
 assert.ok(plank.angle>0.02);
});

test('a plank can be pushed, slip past the bank and fall under gravity',()=>{
 const s=createState(read('level-7')),[a,b,c]=s.fish,[plank]=s.planks;
 a.x=4;b.x=500;b.y=0;c.x=53;c.y=408;
 s.selected=2;
 tick(s,12,{axis:1});
 assert.ok(plank.x>plank.spawn.x);
 // Isolate the unladen overhang after shifting it nearly off the shore.
 s.level={...s.level,platforms:[s.level.platforms[0]]};
 plank.x=340;plank.vx=0;s.boxes[0].x=20;c.x=128;
 let bottom=0;
 for(let i=0;i<480;i++){
  tick(s,1);
  bottom=Math.max(bottom,plank.y+Math.sin(plank.angle)*plank.width);
 }
 assert.ok(bottom>s.level.height,'the board slips and falls into the gap');
});

test('level 7: C sets the counterweight, both light fish cross and C follows before collapse',()=>{
 const s=createState(read('level-7')),[plank]=s.planks,[box]=s.boxes;
 const [, , c]=s.fish;
 const go=(f,x,dash=false)=>{
  for(let i=0;i<400 && f.x<x;i++)tick(s,1,{axis:1,dash});
  assert.ok(f.x>=x,`fish ${f.id} reaches x=${x}`);
 };
 const jump=(f,x,dash=false)=>{
  tick(s,1,{axis:1,dash,jump:true});
  go(f,x,dash);
 };
 tick(s,10);
 for(const id of [1,0]){
  s.selected=id;
  const fish=s.fish[id];
  if(id===0)go(fish,85);
  jump(fish,295,true);tick(s,100);
  go(fish,810);
  assert.equal(fish.support,'配重木板');
  jump(fish,id===1?1078:1000,true);tick(s,115);
  assert.ok(fish.arrived);
  assert.equal(plank.angle,0);
 }
 s.selected=2;
 jump(c,box.x-18);tick(s,100);
 assert.equal(c.support,'箱子');
 go(c,826,true);
 assert.ok(plank.angle>0 && plank.angle<0.3);
 assert.equal(c.support,'配重木板');
 jump(c,1000,true);tick(s,100);
 assert.ok(s.completed);
 assert.equal(s.falls,0);
});

test('level 8: a normal hop rocks the seesaw without launching its passenger',()=>{
 const s=createState(read('level-8')),[a,,c]=s.fish,[board]=s.seesaws;
 c.x=525;c.y=board.pivotY+(561-board.pivotX)*Math.tan(board.angle)-c.height;
 s.selected=2;tick(s,20);tick(s,1,{jump:true});
 for(let i=0;i<150;i++){
  tick(s,1);
  assert.ok(a.vy>=0,'A stays aboard during a normal hop');
 }
 assert.equal(a.support,'跷跷板');
 assert.equal(s.platePlatforms[0].active,false);
});

test('level 8: C launches A, then A holds the step open for both companions',()=>{
 const s=createState(read('level-8')),[a,b,c]=s.fish,[bridge]=s.platePlatforms;
 assert.throws(()=>validateLevel({...s.level,plates:[]}),/Missing platform plate reference/);
 const go=(f,x,dash=false)=>{
  for(let i=0;i<500 && f.x<x && !s.completed;i++)tick(s,1,{axis:1,dash});
  assert.ok(f.x>=x || s.completed,`fish ${f.id} at ${f.x},${f.y}; expected x=${x}; falls=${s.falls}`);
 };
 const jump=(f,x,dash=false)=>{tick(s,1,{axis:1,dash,jump:true});go(f,x,dash);};
 const climb=f=>{for(const x of [260,310,360,414]){jump(f,x);tick(s,105);}};
 tick(s,20);s.selected=2;climb(c);
 assert.equal(c.support,'石阶');
 jump(c,522);
 for(let i=0;i<250 && a.vy>=-500;i++)tick(s,1);
 assert.ok(a.vy < -PHYSICS.jump && a.swingVX>0 && !a.grounded);
 assert.equal(bridge.active,false);
 s.selected=0;go(a,1100);tick(s,140);
 assert.ok(a.arrived && bridge.active);
 tick(s,22,{axis:-1});
 assert.equal(bridge.active,false,'releasing the button retracts the step');
 go(a,1116);tick(s,1);
 assert.equal(bridge.active,true);
 for(const [id,f] of [[2,c],[1,b]]){
  s.selected=id;
  if(id===1){go(f,150);climb(f);jump(f,550);tick(s,125);}
  go(f,688);
  jump(f,id===2?803:819,id===2);tick(s,112);
  assert.equal(f.support,'伸出踏板');
  go(f,918);jump(f,id===2?1022:1067);tick(s,115);
  assert.ok(f.arrived && bridge.active);
 }
 assert.ok(s.completed);
 assert.equal(s.falls,0);
});

test('an off-center drop rocks a crate tower and heavy impact scatters it',()=>{
 const level=read('level-9');
 assert.throws(()=>validateLevel({...level,crateTowers:[{...level.crateTowers[0],count:1}]}),/Invalid crate tower/);
 const drop=(id,offset)=>{
  const s=createState(level),[t]=s.crateTowers,f=s.fish[id];
  s.selected=id;
  Object.assign(f,{x:t.baseX+offset-f.width/2,y:t.y-f.height-270,vy:0,grounded:false});
  let max=0;
  for(let i=0;i<100 && !t.collapsed;i++){tick(s,1);max=Math.max(max,Math.abs(t.angle));}
  return {s,t,max};
 };
 const light=drop(0,32);
 assert.ok(!light.t.collapsed && light.max>0.03);
 const centered=drop(2,0);
 assert.ok(!centered.t.collapsed && centered.max>0.03);
 const {s,t}=drop(2,42);
 assert.ok(t.collapsed);
 assert.equal(s.boxes.length,t.count);
 assert.ok(s.boxes.every(b=>b.label==='箱子' && b.spawn));
 const positions=s.boxes.map(b=>b.y);
 tick(s,12);
 assert.ok(s.boxes.some((b,i)=>b.y>positions[i]));
 assert.equal(createState(level).crateTowers[0].collapsed,false);
});

test('level 9: all three fish can cross both towers without knocking them over',()=>{
 const s=createState(read('level-9'));
 for(const [id,f] of s.fish.entries()){
  s.selected=id;
  const go=(x,input)=>{
   for(let i=0;i<210 && f.x<x&&!s.completed;i++)tick(s,1,input);
   assert.ok(f.x>=x||s.completed,`fish ${id}: reached ${f.x} instead of ${x}`);
  };
  go(178,{axis:1});
  const advance={axis:1,dash:id!==0};
  for(const tower of s.crateTowers){
   tick(s,1,{...advance,jump:true});
   go(tower.baseX-f.width/2-1,advance);
   tick(s,200);
   assert.equal(f.support,'箱塔');
   assert.ok(!tower.collapsed);
  }
  tick(s,1,{axis:1,dash:true,jump:true});
  go(965,{axis:1,dash:true});
  tick(s,105);
  assert.ok(f.arrived);
 }
 assert.ok(s.completed);
 assert.equal(s.falls,0);
});

test('collapsed crates never materialize inside a fish standing on the footing',()=>{
 const s=createState(read('level-9')),[t]=s.crateTowers,[,,fish]=s.fish;
 Object.assign(fish,{x:t.rubbleStartX+2*t.width+2,y:t.baseY-fish.height});
 s.selected=2;t.omega=65;
 for(let i=0;i<155;i++){
  tick(s,1);
  assert.ok(s.boxes.every(box=>!overlaps(box,fish)));
 }
 assert.ok(t.collapsed && s.boxes.at(-1).y+s.boxes.at(-1).height<=fish.y+0.01);
 const stack=s.boxes.filter(box=>box.x===t.rubbleStartX+2*t.width);
 const before=stack.map(box=>box.y);
 const start={x:fish.x,y:fish.y};
 tick(s,1,{jump:true});
 assert.ok(fish.y<start.y);
 for(const [i,box] of stack.entries())assert.ok(box.y<before[i]);
 tick(s,18,{axis:-1});
 assert.ok(fish.x<start.x);
 assert.ok(s.boxes.every(box=>!overlaps(box,fish)));
});

test('level 9: either or both fallen towers leave a permanent route for all three fish',()=>{
 for(const mask of [1,2,3]){
  const s=createState(read('level-9'));
  for(const [i,t] of s.crateTowers.entries())if(mask&(1<<i))t.omega=65;
  tick(s,180);
  assert.equal(s.boxes.length,mask===3?12:6);
  assert.ok(s.boxes.every(b=>b.vx===0 && b.vy===0 && b.y<646));
  const crates=[...s.boxes];
  for(const [id,f] of s.fish.entries()){
   s.selected=id;
   const go=(center,input)=>{
    for(let i=0;i<220 && f.x+f.width/2<center && !s.completed;i++)tick(s,1,input);
    assert.ok(f.x+f.width/2>=center||s.completed,`mask ${mask}, fish ${id}: x=${f.x}, y=${f.y}, target=${center}`);
   };
   const jump=(center,dash=false)=>{
    tick(s,1,{axis:1,dash,jump:true});
    go(center,{axis:1,dash});tick(s,190);
    assert.ok(f.grounded,`mask ${mask}, fish ${id}: landing near ${center}`);
   };
   go(200,{axis:1});
   for(const [i,t] of s.crateTowers.entries()){
    if(mask&(1<<i)){
     jump(t.rubbleStartX+43);
     jump(t.rubbleStartX+129);
     jump(t.rubbleStartX+235);
    }else jump(t.baseX,id!==0);
   }
   jump(948,true);
   assert.ok(f.arrived,`mask ${mask}, fish ${id} reached right shore`);
  }
  assert.ok(s.completed);
  assert.equal(s.falls,0);
  assert.deepEqual(s.boxes,crates);
  assert.ok(crates.every(b=>b.y+b.height<=646));
 }
});

test('deployment packages exactly one engine and app for every level',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sendhome-shared-'));
 const output=join(dir,'site');const result=spawnSync('python3',['scripts/build_site.py',output],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);
 for(const id of ['level-6','level-7','level-8','level-9'])assert.deepEqual(JSON.parse(readFileSync(join(output,'levels',id+'.json'))),read(id));
 const files=readdirSync(join(output,'game'));assert.equal(files.filter(f=>/^engine\..*\.mjs$/.test(f)).length,1);assert.equal(files.filter(f=>/^app\..*\.mjs$/.test(f)).length,1);
 assert.deepEqual(readdirSync(join(output,'level-1')),['index.html']);assert.deepEqual(readdirSync(join(output,'game-whitebox')),['index.html']);
 const html=readFileSync(join(output,'game/index.html'),'utf8');assert.match(html,/app\.[0-9a-f]+\.mjs/);
 const app=readFileSync(join(output,'game',files.find(f=>f.startsWith('app.'))),'utf8');assert.match(app,/engine\.[0-9a-f]+\.mjs/);assert.match(app,/i18n\.[0-9a-f]+\.mjs/);assert.equal(files.filter(f=>/^i18n\..*\.mjs$/.test(f)).length,1);
 assert.match(app,/shell\.[0-9a-f]+\.mjs/);
 const shell=readFileSync(join(output,'game',files.find(f=>/^shell\./.test(f))),'utf8');
 assert.match(shell,/progress\.[0-9a-f]+\.mjs/);
 assert.equal(files.filter(f=>/^progress\..*\.mjs$/.test(f)).length,1);
 const art=readdirSync(join(output,'game','art'));
 assert.equal(art.filter(f=>/^fish_[ABC]_(idle|run|jump)\.png$/.test(f)).length,9);
 assert.deepEqual(art.filter(f=>/^bg_/.test(f)).sort(),['bg_far.png','bg_mid.png','bg_near.png']);
 assert.match(app,/art\/fish_/);
});
