import {GameAudio,audioSnapshot,soundEvents} from './audio.mjs?v=shared-1';
import { TILE, SPECS, createState, step, loadInfo, fishAt } from './engine.mjs?v=shared-1';
import {getLang,setLang,t,applyStatic,levelText,catalogTitle,labelText,fishName,fishMeta,supportText,translateMessage} from './i18n.mjs?v=shared-1';
// One colour per mechanism family: its trigger (key or plate) and its door share it.
const MECH={key:'#d9a13b',plate:'#4f9e74',break:'#c05a4a'};
async function start() {
  const audio=new GameAudio();
  const soundButton=document.getElementById('sound');
  const updateSound=()=>{soundButton.textContent=t(audio.muted?'sound.off':'sound.on');soundButton.setAttribute('aria-pressed',String(!audio.muted));};
  updateSound();soundButton.onclick=()=>{audio.toggle();updateSound();};
  window.addEventListener('pointerdown',()=>audio.unlock(),{capture:true});
  window.addEventListener('keydown',()=>audio.unlock(),{capture:true});
  window.addEventListener('blur',()=>audio.silence());
  // Fullscreen toggle for the game stage; the rest of the page stays as is.
  const stage=document.querySelector('.stage');
  const fullscreenButton=document.getElementById('fullscreen');
  const fullscreenElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
  const syncFullscreen=()=>{const on=!!fullscreenElement();fullscreenButton.textContent=t(on?'fullscreen.exit':'fullscreen.enter');fullscreenButton.setAttribute('aria-pressed',String(on));};
  const toggleFullscreen=()=>{
    if(fullscreenElement()){
      const exit=document.exitFullscreen||document.webkitExitFullscreen;
      if(exit)exit.call(document);
      return;
    }
    const request=stage.requestFullscreen||stage.webkitRequestFullscreen;
    if(request)Promise.resolve(request.call(stage)).catch(()=>{});
  };
  if(stage.requestFullscreen||stage.webkitRequestFullscreen){
    fullscreenButton.onclick=toggleFullscreen;
    document.getElementById('exit-fullscreen').onclick=()=>{const exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)exit.call(document);};
    document.addEventListener('fullscreenchange',syncFullscreen);
    document.addEventListener('webkitfullscreenchange',syncFullscreen);
    syncFullscreen();
  }else{fullscreenButton.hidden=true;}
  const catalogResponse=await fetch('../levels/index.json',{cache:'no-cache'});
  if(!catalogResponse.ok)throw Error('无法读取关卡目录');
  const catalog=await catalogResponse.json();
  const id=new URLSearchParams(location.search).get('level')||catalog[0].id;
  const index=catalog.findIndex(entry=>entry.id===id);
  if(index<0)throw Error('找不到这个关卡');
  // The mechanics sandbox is not part of the campaign chain.
  const campaign=catalog.filter(entry=>entry.id!=='mechanics-test');
  const campaignIndex=campaign.findIndex(entry=>entry.id===id);
  const nextLevel=campaign[campaignIndex+1]||null;
  const doneBox=document.getElementById('level-done'),nextButton=document.getElementById('next-level'),doneNote=document.getElementById('done-note');
  const updateNextText=()=>{
    if(nextLevel){nextButton.textContent=t('level.next',{title:catalogTitle(nextLevel)});}
    else{nextButton.hidden=true;doneNote.textContent=t(campaignIndex>=0?'level.last':'level.sandbox');}
  };
  updateNextText();
  nextButton.onclick=()=>{if(nextLevel)location.search='?level='+encodeURIComponent(nextLevel.id);};
  const response=await fetch(`../levels/${encodeURIComponent(id)}.json`,{cache:'no-cache'});
  if(!response.ok)throw Error('无法读取关卡数据');
  const LEVEL=await response.json();
  createState(LEVEL); // Validate before mounting the shared UI.
  // Art is optional: if a sprite cannot load the game keeps the whitebox look.
  const art={fish:{},background:null,door:null};
  const loadImage=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('无法读取美术资源 '+src));img.src=src;});
  try{
    art.door=await loadImage('art/door_open.png');
    for(const id of ['A','B','C'])for(const action of ['idle','run','jump'])art.fish[`${id}/${action}`]=await loadImage(`art/fish_${id}_${action}.png`);
  }catch(error){console.warn(error.message,'— 使用白模绘制');}
  try{art.background=await loadImage('art/background-underwater-24f80eec63d1.png');}catch(error){console.warn(error.message);}
  document.title=levelText(LEVEL,'title')+' · 送小鱼回家';
  document.getElementById('title').textContent=levelText(LEVEL,'title');
  document.getElementById('subtitle').textContent=levelText(LEVEL,'subtitle');
  document.getElementById('level-help').textContent=levelText(LEVEL,'help');
  const picker=document.getElementById('level-picker');
  const rebuildPicker=()=>{picker.innerHTML='';for(const entry of catalog){const option=document.createElement('option');option.value=entry.id;option.textContent=catalogTitle(entry);option.selected=entry.id===id;picker.append(option);}};
  rebuildPicker();
  picker.onchange=()=>{location.search='?level='+encodeURIComponent(picker.value);};
const canvas=document.getElementById('game'), ctx=canvas.getContext('2d');
canvas.width=Math.min(1152,LEVEL.width);canvas.height=Math.min(792,LEVEL.height);
let state=createState(LEVEL), last=0, accumulator=0, jump=false, resetStart=null;
// ?select=2 opens the level with fish C already active; ?cam=450 pans the view;
// both only exist to make screenshots of a level easy during reviews.
const params=new URLSearchParams(location.search);
const startWith=Number(params.get('select'));
if(Number.isInteger(startWith)&&startWith>=0&&startWith<3)state.selected=startWith;
const camOffset=Number(params.get('cam'))||0;
// ?done=1 shows the completion overlay without playing through the level.
if(params.get('done')==='1'){state.completed=true;state.completedLevels=1;}
let cameraX=0, cameraY=0, cameraReady=false;
const keys=new Set(), touch={left:false,right:false,dash:false};
const list=document.getElementById('fish-list');
function rebuildFishList(){
  list.innerHTML=SPECS.map((s,i)=>`<button class="fish" data-fish="${i}" aria-pressed="${i===state.selected}"><span class="swatch" style="background:${s.color}"></span><span>${i+1} · ${fishName(i)}<br><span class="meta">${fishMeta(s)}</span></span></button>`).join('');
  list.querySelectorAll('button').forEach(b=>b.onclick=()=>select(Number(b.dataset.fish)));
}
function select(i){if(state.selected!==i)audio.play('switch');state.selected=i;jump=false;}
function reset(){state=createState(LEVEL);keys.clear();touch.left=touch.right=touch.dash=false;jump=false;resetStart=null;accumulator=0;cameraReady=false;}
rebuildFishList();
document.getElementById('reset').onclick=reset;
document.getElementById('pause').onclick=()=>{state.paused=!state.paused;jump=false;};
const controls=['KeyA','KeyD','KeyW','ArrowLeft','ArrowRight','ArrowUp','Space','Tab','Escape','KeyR','Digit1','Digit2','Digit3','ShiftLeft','ShiftRight'];
window.addEventListener('keydown',e=>{
  if(!controls.includes(e.code))return;
  // Keep native activation and focus navigation when an HTML button has focus.
  if(e.target.closest?.('button') && ['Space','Tab'].includes(e.code))return;
  e.preventDefault();const fresh=!keys.has(e.code);keys.add(e.code);
  if(!fresh)return;
  if(['KeyW','ArrowUp','Space'].includes(e.code) && !state.paused)jump=true;
  if(e.code.startsWith('Digit'))select(Number(e.code.slice(-1))-1);
  if(e.code==='Tab')select((state.selected+1)%3);
  if(e.code==='Escape'){state.paused=!state.paused;jump=false;}
  if(e.code==='KeyR')resetStart=performance.now();
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyR')resetStart=null;});
window.addEventListener('blur',()=>{keys.clear();touch.left=touch.right=touch.dash=false;jump=false;resetStart=null;state.paused=true;});
for(const b of document.querySelectorAll('[data-hold]')){
  b.onpointerdown=e=>{e.preventDefault();touch[b.dataset.hold]=true;b.setPointerCapture(e.pointerId);};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,()=>touch[b.dataset.hold]=false);
}
document.getElementById('jump').onpointerdown=e=>{e.preventDefault();if(!state.paused)jump=true;};
// Click a fish on the canvas to take control of it (1/2/3 and Tab still work).
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==undefined && e.button!==0)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const x=(e.clientX-rect.left)*canvas.width/rect.width+cameraX;
  const y=(e.clientY-rect.top)*canvas.height/rect.height+cameraY;
  // Prefer the visible sprite bounds (heads and tails stick out of the collision box).
  let id=-1;
  for(let i=state.fish.length-1;i>=0;i--){
    const d=state.fish[i].drawn;
    if(d && x>=d.left && x<=d.left+d.width && y>=d.top && y<=d.top+d.height){id=i;break;}
  }
  if(id<0)id=fishAt(state.fish,x,y);
  if(id<0)return;
  e.preventDefault();select(id);canvas.focus({preventScroll:true});
});
function text(s,x,y,size=16,color='#536b70',align='left'){ctx.fillStyle=color;ctx.font=`${size}px system-ui`;ctx.textAlign=align;ctx.fillText(s,x,y);}
// Text prompt with a soft dialog-like plate behind it, so labels stay readable on the art.
function chip(s,x,y,size=13,color='#23414d',align='left'){
  ctx.font=`${size}px system-ui`;ctx.textAlign=align;
  const w=ctx.measureText(s).width,pad=7,left=align==='center'?x-w/2-pad:align==='right'?x-w-pad:x-pad;
  // Keep a chip inside the visible camera window.
  const clamped=Math.max(cameraX+4,Math.min(cameraX+canvas.width-4-w-pad*2,left));
  ctx.fillStyle='#fdfbf3e8';ctx.strokeStyle='#2f4a6f33';ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(clamped,y-size-3,w+pad*2,size+10,7);ctx.fill();ctx.stroke();
  text(s,clamped+pad,y,size,color,'left');
}
function drawSwing(s){
  const {pivotX,pivotY,x,y,width,height}=s;
  const center=x+width/2, ropeGap=width*0.4;
  ctx.save();
  ctx.lineCap='round';
  // Both ropes share the same offset at the beam and seat. The seat stays
  // level at its collision rectangle rather than rotating with the pendulum.
  ctx.beginPath();
  for(const side of [-1,1]){
    ctx.moveTo(pivotX+side*ropeGap,pivotY);
    ctx.lineTo(center+side*ropeGap,y+height*0.4);
  }
  ctx.strokeStyle='#315c61';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle='#d9c5a2';ctx.lineWidth=2.5;ctx.stroke();

  // A salt-worn crossbeam, held by bronze pivot collars.
  ctx.fillStyle='#397574';ctx.strokeStyle='#243f52';ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(pivotX-ropeGap-11,pivotY-8,ropeGap*2+22,16,6);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#78b6a6';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(pivotX-ropeGap-6,pivotY-5);ctx.lineTo(pivotX+ropeGap+6,pivotY-5);ctx.stroke();
  for(const side of [-1,1]){
    const anchor=pivotX+side*ropeGap;
    ctx.fillStyle='#c8a872';ctx.strokeStyle='#463f42';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(anchor,pivotY,6,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#425f64';ctx.beginPath();ctx.arc(anchor,pivotY,2.5,0,Math.PI*2);ctx.fill();
  }

  const wood=ctx.createLinearGradient(0,y,0,y+height);
  wood.addColorStop(0,'#daa778');wood.addColorStop(1,'#805239');
  ctx.fillStyle=wood;ctx.strokeStyle='#4d3937';ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(x,y,width,height,4);ctx.fill();ctx.stroke();
  // Thin wood grain and a sea-green underside make the landing edge easy to read.
  ctx.lineWidth=1;
  ctx.strokeStyle='#6a432f';ctx.beginPath();
  ctx.moveTo(x+width*0.17,y+height*0.43);ctx.lineTo(x+width*0.49,y+height*0.51);ctx.lineTo(x+width*0.78,y+height*0.40);
  ctx.moveTo(x+width*0.27,y+height*0.67);ctx.lineTo(x+width*0.68,y+height*0.72);ctx.stroke();
  ctx.strokeStyle='#63a698';ctx.lineWidth=1.5;ctx.beginPath();
  ctx.moveTo(x+5,y+height*0.86);ctx.lineTo(x+width-5,y+height*0.86);ctx.stroke();
  for(const side of [-1,1]){
    const tie=center+side*ropeGap;
    ctx.fillStyle='#315c61';ctx.fillRect(tie-3,y+1,6,Math.max(0,height-2));
    ctx.fillStyle='#e5cf91';ctx.beginPath();ctx.arc(tie,y+height*0.4,2,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
function drawPlank(p){
  const {x,y,width,height,pivotX,solid,balanced,timeLeft}=p;
  const angle=solid?0:p.angle;
  const edge=!solid?'#d5a274':balanced?'#8fce83':'#f5bf60';
  const left=x-pivotX;
  ctx.save();ctx.translate(pivotX,y);ctx.rotate(angle);
  const wood=ctx.createLinearGradient(0,0,0,height);
  wood.addColorStop(0,'#b98557');wood.addColorStop(1,'#765037');
  ctx.fillStyle=wood;ctx.strokeStyle='#51382e';ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(left,0,width,height,Math.min(3,height/2));ctx.fill();ctx.stroke();
  // The top edge changes colour as the board becomes safe, then starts to give way.
  ctx.strokeStyle=edge;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(left+width*0.02,1);ctx.lineTo(left+width*0.98,1);ctx.stroke();
  ctx.strokeStyle='#6d4935';ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(left+width*0.09,height*0.44);ctx.lineTo(left+width*0.35,height*0.52);ctx.lineTo(left+width*0.64,height*0.42);
  ctx.moveTo(left+width*0.42,height*0.77);ctx.lineTo(left+width*0.86,height*0.68);ctx.stroke();
  // Diagonal brass marks identify the counterweight side of the hinge.
  const weightWidth=pivotX-x;
  if(weightWidth>0){
    const n=Math.max(1,Math.round(weightWidth/15)),stride=weightWidth/n;
    ctx.strokeStyle='#f2cc86';ctx.lineWidth=1.5;ctx.beginPath();
    for(let i=0;i<n;i++){
      const mark=left+(i+0.5)*stride;
      ctx.moveTo(mark-stride*0.18,height*0.76);ctx.lineTo(mark+stride*0.18,height*0.28);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Fixed brass pin marks the hinge; the board rotates around its top surface.
  ctx.fillStyle='#d8b478';ctx.strokeStyle='#5b4537';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(pivotX,y,5,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#5b4537';ctx.beginPath();ctx.arc(pivotX,y,1.5,0,Math.PI*2);ctx.fill();

  // Put the chip under the projecting end, away from the crate and the jump path.
  const drop=Math.sin(angle),gap=height+29;
  const arm=(x+width-pivotX)*0.58;
  // When the plank drops toward the bottom of the camera, follow it only as far as the chip fits.
  const anchor=drop>0?Math.min(arm,Math.max(0,(cameraY+canvas.height-12-y-gap)/drop)):arm;
  const labelX=pivotX+anchor*Math.cos(angle),labelY=y+anchor*drop+gap;
  if(labelX<cameraX-40||labelX>cameraX+canvas.width+40||labelY<cameraY+16||labelY>cameraY+canvas.height-8)return;
  const label=!solid?t('chip.plankNeedsWeight'):balanced?t('chip.plankBalanced'):
    t('chip.plankTipping',{time:(Math.ceil(Math.max(0,timeLeft)*10)/10).toFixed(1)});
  chip(label,labelX,labelY,13,!solid?'#694a35':balanced?'#2f6b4d':'#8c4d16','center');
}
function render(dt=0){
  const active=state.fish[state.selected];
  const targetX=Math.max(0,Math.min(LEVEL.width-canvas.width,camOffset+active.x+active.width/2-canvas.width*0.42));
  const targetY=Math.max(0,Math.min(LEVEL.height-canvas.height,active.y+active.height/2-canvas.height*0.5));
  // Ease towards the new focus instead of teleporting when the player switches fish.
  if(!cameraReady||dt<=0){cameraX=targetX;cameraY=targetY;cameraReady=true;}
  else{
    const k=1-Math.exp(-dt/0.12);
    cameraX+=(targetX-cameraX)*k;
    cameraY+=(targetY-cameraY)*k;
  }
  const sky=ctx.createLinearGradient(0,0,0,canvas.height);
  sky.addColorStop(0,'#d9f4fb');sky.addColorStop(0.55,'#a3def1');sky.addColorStop(1,'#74c3e2');
  ctx.fillStyle=sky;ctx.fillRect(0,0,canvas.width,canvas.height);
  // Shared cover background: preserve aspect ratio, center-crop without stretching.
  // Background artwork is decorative; collision geometry still comes from level data.
  if(art.background){
    const img=art.background,scale=Math.max(canvas.width/img.width,canvas.height/img.height);
    const width=img.width*scale,height=img.height*scale;
    ctx.drawImage(img,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
  }
  ctx.save();ctx.translate(-cameraX,-cameraY);
  for(const c of state.currents||[]){
    ctx.save();
    ctx.fillStyle='#9fe7ff2e';ctx.fillRect(c.x,c.y,c.width,c.height);
    ctx.strokeStyle='#eafcffb8';ctx.lineWidth=3;ctx.setLineDash([18,16]);
    ctx.lineDashOffset=(state.elapsed*90*(c.direction||-1))%34;
    for(let y=c.y+26;y<c.y+c.height;y+=30){ctx.beginPath();ctx.moveTo(c.x+10,y);ctx.lineTo(c.x+c.width-10,y);ctx.stroke();}
    ctx.restore();
    chip(t('current.chip',{dir:c.direction<0?'←':'→',min:c.minWeight}),c.x+10,c.y+18,13,'#1d5f78');
  }
  for(const label of LEVEL.labels||[])chip(labelText(label),label.x,label.y,16,'#23414d');
  for(const p of LEVEL.platforms){
    ctx.fillStyle='#4d6f9f';
    if(p.height>60){const rock=ctx.createLinearGradient(0,p.y,0,p.y+p.height);rock.addColorStop(0,'#4d6f9f');rock.addColorStop(1,'#2b4468');ctx.fillStyle=rock;}
    ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,p.height,6);ctx.fill();
    ctx.fillStyle='#7cc04a';ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,Math.min(9,p.height),5);ctx.fill();
    ctx.strokeStyle='#2f4a6f';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,p.height,6);ctx.stroke();
  }
  for(const plank of state.planks||[])drawPlank(plank);
  for(const p of state.plates){
    ctx.fillStyle=p.on?'#8fe3b4':MECH.plate;
    ctx.fillRect(p.x,p.y,p.width,p.height);
    ctx.strokeStyle='#123a4a';ctx.lineWidth=2;ctx.strokeRect(p.x+1,p.y+1,p.width-2,p.height-2);
    chip(`${p.weight} / ${p.threshold}`,p.x,p.y-8,13,p.on?'#2f6b4d':'#2d5a6b');
  }
  for(const b of state.boxes){ctx.fillStyle='#bd9b71';ctx.fillRect(b.x,b.y,b.width,b.height);ctx.strokeStyle='#765c3a';ctx.strokeRect(b.x,b.y,b.width,b.height);chip(t('chip.box'),b.x,b.y-8,13,'#2d5a6b');}
  for(const d of state.doors){
    if(d.open)continue;
    ctx.fillStyle=MECH[d.type]||MECH.break;
    ctx.fillRect(d.x,d.y,d.width,d.height);
    ctx.fillStyle='#00000026';ctx.fillRect(d.x+5,d.y+10,d.width-10,d.height-20);
    chip(d.type==='plate'?t('chip.plateDoor'):d.type==='key'?t('chip.keyDoor'):t('chip.breakDoor'),d.x,d.y-12,13,'#2d5a6b');
  }
  for(const k of state.keys){
    if(k.collected)continue;
    ctx.fillStyle=MECH.key;ctx.fillRect(k.x,k.y,k.width,k.height);
    if(k.motion){
      // Balloon above the floating key, with a string down to it.
      const cx=k.x+k.width/2, balloonY=k.y-52;
      ctx.save();
      ctx.strokeStyle='#f2ecd9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cx,k.y+2);ctx.lineTo(cx,balloonY+22);ctx.stroke();
      ctx.fillStyle='#e2606b';ctx.beginPath();ctx.ellipse(cx,balloonY,20,24,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#b8414e';ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle='#f7c1c7';ctx.beginPath();ctx.ellipse(cx-7,balloonY-9,6,9,-0.45,0,Math.PI*2);ctx.fill();
      ctx.restore();
      chip(t('chip.balloonKey'),cx,balloonY-32,13,'#2d5a6b','center');
    }else{
      chip(t('chip.key'),k.x,k.y-8,13,'#2d5a6b');
    }
  }
  const g=LEVEL.goal;
  ctx.save();ctx.globalAlpha=0.4;ctx.strokeStyle='#cd6853';ctx.setLineDash([6,5]);ctx.strokeRect(g.x,g.y,g.width,g.height);ctx.restore();
  if(art.door){const dh=g.height*1.1,dw=dh*art.door.width/art.door.height;ctx.drawImage(art.door,g.x+(g.width-dw)/2,g.y+g.height-dh,dw,dh);}
  else{ctx.fillStyle='#db8363';ctx.fillRect(g.x,g.y+g.height-8,g.width,8);}
  chip(t('goal.count',{n:state.fish.filter(f=>f.arrived).length}),g.x+g.width/2,g.y-12,14,'#1f4c5c','center');
  // Keep the swing behind fish sprites and the active selection outline.
  for(const swing of state.swings||[])drawSwing(swing);
  for(const f of state.fish){
    if(Math.abs(f.vx)>1)f.facing=f.vx<0?-1:1;
    const action=f.grounded?(Math.abs(f.vx)>1?'run':'idle'):'jump';
    const strip=art.fish[`${'ABC'[f.id]}/${action}`];
    const cx=f.x+f.width/2;
    ctx.save();ctx.globalAlpha=0.16;ctx.fillStyle='#123a4a';ctx.beginPath();ctx.ellipse(cx,f.y+f.height-2,f.width*0.46,5,0,0,Math.PI*2);ctx.fill();ctx.restore();
    let spriteTop=f.y,drawn={left:f.x,top:f.y,width:f.width,height:f.height};
    if(strip){
      const fw=strip.width/5,fh=strip.height;
      const frame=action==='jump'?(f.vy<-250?0:f.vy<0?1:f.vy<250?2:3):Math.floor(state.elapsed*(action==='run'?12:5)+f.id*1.7)%5;
      let dh=f.height*1.2,dw=dh*fw/fh;
      if(f.id===1){dw=f.width*1.02;dh=dw*fh/fw;} // B's art is wide and squat
      else if(dw>f.width*1.3){dw=f.width*1.3;dh=dw*fh/fw;}
      spriteTop=f.y+f.height-dh;
      drawn={left:cx-dw/2,top:spriteTop,width:dw,height:dh};
      ctx.save();ctx.translate(cx,0);if(f.facing<0)ctx.scale(-1,1);
      ctx.drawImage(strip,frame*fw,0,fw,fh,-dw/2,spriteTop,dw,dh);
      ctx.restore();
    }else{
      ctx.fillStyle=f.color;ctx.fillRect(f.x,f.y,f.width,f.height);ctx.strokeStyle='#6c8070';ctx.lineWidth=1.5;ctx.strokeRect(f.x,f.y,f.width,f.height);
    }
    f.drawn=drawn;
    if(f.id===state.selected){ctx.strokeStyle='#ffd75e';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(drawn.left-4,drawn.top-4,drawn.width+8,drawn.height+8,7);ctx.stroke();text('▼',cx,drawn.top-10,14,'#8a6100','center');}
    if(f.arrived)text('✓',cx,drawn.top-14,15,'#2f6b4d','center');
  }
  ctx.restore();
  if(state.paused||state.completed){
    ctx.fillStyle='#183c43cc';ctx.fillRect(0,0,canvas.width,canvas.height);
    const panelWidth=Math.min(560,canvas.width-80),panelHeight=170,px=canvas.width/2,py=canvas.height/2;
    ctx.fillStyle='#fdfbf3';ctx.strokeStyle='#d9c9a3';ctx.lineWidth=3;
    ctx.beginPath();ctx.roundRect(px-panelWidth/2,py-panelHeight/2,panelWidth,panelHeight,18);ctx.fill();ctx.stroke();
    ctx.fillStyle='#4f9e74';ctx.beginPath();ctx.roundRect(px-panelWidth/2,py-panelHeight/2,panelWidth,34,[18,18,0,0]);ctx.fill();
    text(state.completed?t('game.complete'):t('game.paused'),px,py-22,30,'#233c42','center');
    text(state.completed?t('game.completeSub',{time:state.elapsed.toFixed(1)}):t('game.pausedSub'),px,py+26,17,'#4f6158','center');
  }
  if(doneBox.hidden===state.completed){doneBox.hidden=!state.completed;if(state.completed&&!nextButton.hidden)nextButton.focus({preventScroll:true});}
  document.getElementById('count').textContent=`${state.fish.filter(f=>f.arrived).length} / 3`;
  document.getElementById('time').textContent=`${state.elapsed.toFixed(1)} s`;
  document.getElementById('support').textContent=supportText(state.fish[state.selected].support,LEVEL);
  const carried=loadInfo(state,state.fish[state.selected]);
  document.getElementById('load').textContent=`${carried.load}`;
  document.getElementById('speed').textContent=`${Math.round(carried.multiplier*100)}%`;
  document.getElementById('levels').textContent=`${state.completedLevels}`;
  const message=document.getElementById('message');const shown=translateMessage(state.message,LEVEL);if(message.textContent!==shown)message.textContent=shown;
  document.getElementById('pause').textContent=t(state.paused?'action.resume':'action.pause');
  list.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.selected)));
}
function applyLanguage(){
  applyStatic(document);
  document.documentElement.lang=getLang()==='en'?'en':'zh-CN';
  document.getElementById('title').textContent=levelText(LEVEL,'title');
  document.getElementById('subtitle').textContent=levelText(LEVEL,'subtitle');
  document.getElementById('level-help').textContent=levelText(LEVEL,'help');
  document.title=levelText(LEVEL,'title')+' · 送小鱼回家';
  const langLabel=getLang()==='en'?'中文':'EN';
  for(const button of [document.getElementById('lang'),document.getElementById('lang-fullscreen')]){
    button.textContent=langLabel;button.setAttribute('aria-pressed',String(getLang()==='en'));
  }
  rebuildPicker();rebuildFishList();updateNextText();updateSound();syncFullscreen();
  document.getElementById('pause').textContent=t(state.paused?'action.resume':'action.pause');
}
const toggleLanguage=()=>{setLang(getLang()==='en'?'zh':'en');applyLanguage();};
document.getElementById('lang').onclick=toggleLanguage;
document.getElementById('lang-fullscreen').onclick=toggleLanguage;
applyLanguage();
function frame(t){
  const dt=last?Math.min((t-last)/1000,0.1):0;last=t;
  if(resetStart!==null && t-resetStart>=700)reset();
  accumulator+=dt;
  while(accumulator>=1/120){const before=audioSnapshot(state);step(state,{axis:Number(keys.has('KeyD')||keys.has('ArrowRight')||touch.right)-Number(keys.has('KeyA')||keys.has('ArrowLeft')||touch.left),jump,dash:keys.has('ShiftLeft')||keys.has('ShiftRight')||touch.dash},1/120);for(const event of soundEvents(before,state))audio.play(event);jump=false;accumulator-=1/120;}
  render(dt);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

}
start().catch(error=>{document.getElementById('message').textContent='加载失败：'+error.message;});
