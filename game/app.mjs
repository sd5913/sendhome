import {GameAudio,audioSnapshot,soundEvents} from './audio.mjs?v=shared-2';
import {cropSquare,snapshotSource,squareCropRect,createPhotoSkin} from './avatar.mjs?v=avatar-4';
import { TILE, SPECS, createState, step, loadInfo, fishAt } from './engine.mjs?v=shared-1';
// One colour per mechanism family: its trigger (key or plate) and its door share it.
const MECH={key:'#d9a13b',plate:'#4f9e74',break:'#c05a4a'};
async function start() {
  const audio=new GameAudio();
  const soundButton=document.getElementById('sound');
  const updateSound=()=>{soundButton.textContent=audio.muted?'音效：关':'音效：开';soundButton.setAttribute('aria-pressed',String(!audio.muted));};
  updateSound();soundButton.onclick=()=>{audio.toggle();updateSound();};
  window.addEventListener('pointerdown',()=>audio.unlock(),{capture:true});
  window.addEventListener('keydown',()=>audio.unlock(),{capture:true});
  window.addEventListener('blur',()=>audio.silence());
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
  if(nextLevel){nextButton.textContent=`下一关：${nextLevel.title}`;}
  else{nextButton.hidden=true;doneNote.textContent=campaignIndex>=0?'已是最后一关':'机关测试场没有下一关';}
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
  const defaultFish={...art.fish};
  let savedSkin=null;
  try{savedSkin=JSON.parse(sessionStorage.getItem('sendhome-avatar-skin')||'null');}catch{}
  if(savedSkin&&Number.isInteger(savedSkin.role)&&savedSkin.role>=0&&savedSkin.role<3&&savedSkin.images){
    try{for(const action of ['idle','run','jump'])art.fish[`${'ABC'[savedSkin.role]}/${action}`]=await loadImage(savedSkin.images[action]);}
    catch(error){console.warn('无法载入本次会话的自定义外观',error);savedSkin=null;try{sessionStorage.removeItem('sendhome-avatar-skin');}catch{}}
  }
  try{art.background=await loadImage('art/background-underwater-24f80eec63d1.png');}catch(error){console.warn(error.message);}
  document.title='送小鱼回家 · '+LEVEL.title;
  document.getElementById('title').textContent=LEVEL.title;
  document.getElementById('subtitle').textContent=LEVEL.subtitle;
  document.getElementById('level-help').textContent=LEVEL.help;
  const picker=document.getElementById('level-picker');
  for(const entry of catalog){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.title;option.selected=entry.id===id;picker.append(option);}
  picker.onchange=()=>{location.search='?level='+encodeURIComponent(picker.value);};
const canvas=document.getElementById('game'), ctx=canvas.getContext('2d');
canvas.width=Math.min(1152,LEVEL.width);canvas.height=Math.min(792,LEVEL.height);
let state=createState(LEVEL), last=0, accumulator=0, jump=false, resetStart=null;
state.paused=true; // The opening avatar prompt is the game's start screen.
if(savedSkin)state.selected=savedSkin.role;
const avatarDialog=document.getElementById('avatar-setup');
const avatarVideo=document.getElementById('avatar-video');
const avatarPhoto=document.getElementById('avatar-photo');
const avatarPlaceholder=document.getElementById('avatar-placeholder');
const avatarStatus=document.getElementById('avatar-status');
const avatarRole=document.getElementById('avatar-role');
const avatarApply=document.getElementById('avatar-apply');
const avatarClear=document.getElementById('avatar-clear');
let avatarStream=null, photoSource=null, portraitCanvas=null, cropZoom=1, cropX=0, cropY=0, cropDrag=null;
const stopAvatarCamera=()=>{avatarStream?.getTracks().forEach(track=>track.stop());avatarStream=null;avatarVideo.srcObject=null;avatarVideo.hidden=true;};
const showPortrait=source=>{photoSource=snapshotSource(source);avatarPhoto.src=photoSource.toDataURL('image/jpeg',0.9);cropZoom=1;cropX=0;cropY=0;updatePortraitCrop();avatarPhoto.hidden=false;avatarVideo.hidden=true;avatarPlaceholder.hidden=true;avatarApply.disabled=false;avatarStatus.textContent='拖动照片调整取景，滚轮或滑杆缩放；圆框外部分会裁掉。';requestAnimationFrame(updatePortraitCrop);};
const updatePortraitCrop=()=>{
  if(!photoSource)return;
  portraitCanvas=cropSquare(photoSource,256,document,cropZoom,cropX,cropY);
  const {x,y,side}=squareCropRect(photoSource.width,photoSource.height,cropZoom,cropX,cropY);
  const frame=document.getElementById('avatar-crop-frame');
  const guide=document.getElementById('avatar-crop-guide');
  guide.hidden=false;
  const frameRect=frame.getBoundingClientRect(), guideRect=guide.getBoundingClientRect();
  const scale=guideRect.width/side;
  avatarPhoto.style.width=`${photoSource.width*scale}px`;
  avatarPhoto.style.height=`${photoSource.height*scale}px`;
  avatarPhoto.style.left=`${guideRect.left-frameRect.left-x*scale}px`;
  avatarPhoto.style.top=`${guideRect.top-frameRect.top-y*scale}px`;
  document.getElementById('avatar-zoom').value=String(cropZoom);
};
const adjustCropByPixels=(dx,dy)=>{
  if(!photoSource)return;
  const {side}=squareCropRect(photoSource.width,photoSource.height,cropZoom,cropX,cropY);
  const guide=document.getElementById('avatar-crop-guide').getBoundingClientRect();
  const scale=guide.width/side;
  const maxX=(photoSource.width-side)/2, maxY=(photoSource.height-side)/2;
  if(maxX>0)cropX=Math.max(-1,Math.min(1,cropX-dx/scale/maxX));
  if(maxY>0)cropY=Math.max(-1,Math.min(1,cropY-dy/scale/maxY));
  updatePortraitCrop();
};
const closeAvatarDialog=()=>{stopAvatarCamera();if(avatarDialog.open)avatarDialog.close();};
const openAvatarDialog=()=>{state.paused=true;const role=savedSkin?.role??state.selected;avatarRole.value=String(role);avatarClear.hidden=!savedSkin;avatarApply.disabled=!portraitCanvas;if(savedSkin?.role===role){avatarStatus.textContent='本次会话的自定义皮肤仍在使用；重新拍照可替换。';}else{avatarStatus.textContent='照片只在本机浏览器处理，不会上传。';}avatarDialog.showModal();if(photoSource)requestAnimationFrame(updatePortraitCrop);};
if(savedSkin){avatarClear.hidden=false;avatarStatus.textContent='已恢复本次会话里的自定义外观。';}
document.getElementById('avatar-camera').onclick=async()=>{
  if(!navigator.mediaDevices?.getUserMedia){avatarStatus.textContent='当前环境无法打开摄像头。请使用 HTTPS/localhost，或选择照片。';return;}
  try{stopAvatarCamera();avatarStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});avatarVideo.srcObject=avatarStream;avatarVideo.hidden=false;avatarPhoto.hidden=true;avatarPlaceholder.hidden=true;await avatarVideo.play();document.getElementById('avatar-capture').disabled=false;avatarStatus.textContent='镜头已开启。调整好位置后拍照；照片不会上传。';}
  catch(error){avatarStatus.textContent=error.name==='NotAllowedError'?'没有获得摄像头权限。你可以选择照片或跳过。':'摄像头不可用，请检查权限，或改为选择照片。';}
};
document.getElementById('avatar-capture').onclick=()=>{try{showPortrait(avatarVideo);stopAvatarCamera();document.getElementById('avatar-capture').disabled=true;}catch(error){avatarStatus.textContent=error.message;}};
document.getElementById('avatar-upload').onclick=()=>document.getElementById('avatar-file').click();
const cropFrame=document.getElementById('avatar-crop-frame');
cropFrame.addEventListener('pointerdown',event=>{if(!photoSource||event.target===document.getElementById('avatar-crop-guide'))return;event.preventDefault();cropDrag={x:event.clientX,y:event.clientY};cropFrame.setPointerCapture(event.pointerId);});
cropFrame.addEventListener('pointermove',event=>{if(!cropDrag||!photoSource)return;const dx=event.clientX-cropDrag.x,dy=event.clientY-cropDrag.y;cropDrag={x:event.clientX,y:event.clientY};adjustCropByPixels(dx,dy);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])cropFrame.addEventListener(type,()=>{cropDrag=null;});
cropFrame.addEventListener('wheel',event=>{if(!photoSource)return;event.preventDefault();cropZoom=Math.max(1,Math.min(3,cropZoom*(event.deltaY<0?1.1:0.9)));updatePortraitCrop();},{passive:false});
document.getElementById('avatar-zoom').oninput=event=>{cropZoom=Number(event.target.value);cropX=0;cropY=0;updatePortraitCrop();};
document.getElementById('avatar-file').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{const image=await createImageBitmap(file);showPortrait(image);image.close?.();}catch(error){avatarStatus.textContent='这张图片无法读取，请换一张照片。';}finally{event.target.value='';}};
document.getElementById('avatar-apply').onclick=()=>{
  if(!portraitCanvas)return;
  try{
    const role=Number(avatarRole.value), fishId='ABC'[role], images={};
    for(const action of ['idle','run','jump']){
      const base=defaultFish[`${fishId}/${action}`];
      if(!base)throw new Error('角色素材尚未加载完成');
      const skin=createPhotoSkin(base,portraitCanvas);
      images[action]=skin.toDataURL('image/png');
      art.fish[`${fishId}/${action}`]=skin;
    }
    savedSkin={role,images};sessionStorage.setItem('sendhome-avatar-skin',JSON.stringify(savedSkin));
    avatarClear.hidden=false;avatarStatus.textContent='外观已应用：照片只生成了本机的皮肤，没有上传到 AI 服务。';
    closeAvatarDialog();state.paused=false;state.selected=role;
  }catch(error){avatarStatus.textContent='生成失败：'+error.message;}
};
document.getElementById('avatar-skip').onclick=()=>{closeAvatarDialog();state.paused=false;};
document.getElementById('avatar-open').onclick=openAvatarDialog;
document.getElementById('avatar-clear').onclick=()=>{try{sessionStorage.removeItem('sendhome-avatar-skin');}catch{}savedSkin=null;photoSource=null;portraitCanvas=null;avatarPhoto.src='';avatarClear.hidden=true;avatarPhoto.hidden=true;avatarPlaceholder.hidden=false;avatarApply.disabled=true;document.getElementById('avatar-crop-guide').hidden=true;for(const id of ['A','B','C'])for(const action of ['idle','run','jump'])art.fish[`${id}/${action}`]=defaultFish[`${id}/${action}`];avatarStatus.textContent='已删除本次会话中的自定义外观；游戏会使用原版角色。';};
avatarDialog.addEventListener('cancel',event=>{event.preventDefault();closeAvatarDialog();state.paused=false;});
openAvatarDialog();
// ?select=2 opens the level with fish C already active; ?cam=450 pans the view;
// both only exist to make screenshots of a level easy during reviews.
const params=new URLSearchParams(location.search);
const startWith=Number(params.get('select'));
if(Number.isInteger(startWith)&&startWith>=0&&startWith<3)state.selected=startWith;
const camOffset=Number(params.get('cam'))||0;
// ?done=1 shows the completion overlay without playing through the level.
if(params.get('done')==='1'){state.completed=true;state.completedLevels=1;}
let cameraX=0, cameraY=0;
const keys=new Set(), touch={left:false,right:false,dash:false};
const list=document.getElementById('fish-list');
list.innerHTML=SPECS.map((s,i)=>`<button class="fish" data-fish="${i}" aria-pressed="${i===0}"><span class="swatch" style="background:${s.color}"></span><span>${i+1} · ${s.name}<br><span class="meta">${s.width/TILE}×${s.height/TILE} 格 · 重 ${s.weight} · 速 ${s.speed}</span></span></button>`).join('');
function select(i){if(state.selected!==i)audio.play('switch');state.selected=i;jump=false;}
function reset(){state=createState(LEVEL);keys.clear();touch.left=touch.right=touch.dash=false;jump=false;resetStart=null;accumulator=0;}
list.querySelectorAll('button').forEach(b=>b.onclick=()=>select(Number(b.dataset.fish)));
document.getElementById('reset').onclick=reset;
document.getElementById('pause').onclick=()=>{state.paused=!state.paused;jump=false;};
const controls=['KeyA','KeyD','KeyW','ArrowLeft','ArrowRight','ArrowUp','Space','Tab','Escape','KeyR','Digit1','Digit2','Digit3','ShiftLeft','ShiftRight'];
window.addEventListener('keydown',e=>{
  if(avatarDialog.open)return;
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
function render(){
  const active=state.fish[state.selected];
  cameraX=Math.max(0,Math.min(LEVEL.width-canvas.width,camOffset+active.x+active.width/2-canvas.width*0.42));
  cameraY=Math.max(0,Math.min(LEVEL.height-canvas.height,active.y+active.height/2-canvas.height*0.5));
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
    chip(`${c.direction<0?'←':'→'} 水流 · 总重 ≥ ${c.minWeight}`,c.x+10,c.y+18,13,'#1d5f78');
  }
  for(const label of LEVEL.labels||[])chip(label.text,label.x,label.y,16,'#23414d');
  for(const p of LEVEL.platforms){
    ctx.fillStyle='#4d6f9f';
    if(p.height>60){const rock=ctx.createLinearGradient(0,p.y,0,p.y+p.height);rock.addColorStop(0,'#4d6f9f');rock.addColorStop(1,'#2b4468');ctx.fillStyle=rock;}
    ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,p.height,6);ctx.fill();
    ctx.fillStyle='#7cc04a';ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,Math.min(9,p.height),5);ctx.fill();
    ctx.strokeStyle='#2f4a6f';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,p.height,6);ctx.stroke();
  }
  for(const p of state.plates){
    ctx.fillStyle=p.on?'#8fe3b4':MECH.plate;
    ctx.fillRect(p.x,p.y,p.width,p.height);
    ctx.strokeStyle='#123a4a';ctx.lineWidth=2;ctx.strokeRect(p.x+1,p.y+1,p.width-2,p.height-2);
    chip(`${p.weight} / ${p.threshold}`,p.x,p.y-8,13,p.on?'#2f6b4d':'#2d5a6b');
  }
  for(const b of state.boxes){ctx.fillStyle='#bd9b71';ctx.fillRect(b.x,b.y,b.width,b.height);ctx.strokeStyle='#765c3a';ctx.strokeRect(b.x,b.y,b.width,b.height);chip('箱子',b.x,b.y-8,13,'#2d5a6b');}
  for(const d of state.doors){
    if(d.open)continue;
    ctx.fillStyle=MECH[d.type]||MECH.break;
    ctx.fillRect(d.x,d.y,d.width,d.height);
    ctx.fillStyle='#00000026';ctx.fillRect(d.x+5,d.y+10,d.width-10,d.height-20);
    chip(d.type==='plate'?'压板门':d.type==='key'?'钥匙门':'撞击门',d.x,d.y-12,13,'#2d5a6b');
  }
  for(const k of state.keys){if(k.collected)continue;ctx.fillStyle=MECH.key;ctx.fillRect(k.x,k.y,k.width,k.height);chip('钥匙',k.x,k.y-8,13,'#2d5a6b');}
  const g=LEVEL.goal;
  ctx.save();ctx.globalAlpha=0.4;ctx.strokeStyle='#cd6853';ctx.setLineDash([6,5]);ctx.strokeRect(g.x,g.y,g.width,g.height);ctx.restore();
  if(art.door){const dh=g.height*1.1,dw=dh*art.door.width/art.door.height;ctx.drawImage(art.door,g.x+(g.width-dw)/2,g.y+g.height-dh,dw,dh);}
  else{ctx.fillStyle='#db8363';ctx.fillRect(g.x,g.y+g.height-8,g.width,8);}
  chip(`集合点 ${state.fish.filter(f=>f.arrived).length}/3`,g.x+g.width/2,g.y-12,14,'#1f4c5c','center');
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
    text(state.completed?'全员集合，关卡完成':'已暂停',px,py-22,30,'#233c42','center');
    text(state.completed?`三位伙伴已集合 · 用时 ${state.elapsed.toFixed(1)} 秒`:'按 Esc 或点击继续',px,py+26,17,'#4f6158','center');
  }
  if(doneBox.hidden===state.completed){doneBox.hidden=!state.completed;if(state.completed&&!nextButton.hidden)nextButton.focus({preventScroll:true});}
  document.getElementById('count').textContent=`${state.fish.filter(f=>f.arrived).length} / 3`;
  document.getElementById('time').textContent=`${state.elapsed.toFixed(1)} s`;
  document.getElementById('support').textContent=state.fish[state.selected].support;
  const carried=loadInfo(state,state.fish[state.selected]);
  document.getElementById('load').textContent=`${carried.load}`;
  document.getElementById('speed').textContent=`${Math.round(carried.multiplier*100)}%`;
  document.getElementById('levels').textContent=`${state.completedLevels}`;
  const message=document.getElementById('message');if(message.textContent!==state.message)message.textContent=state.message;
  document.getElementById('pause').textContent=state.paused?'继续':'暂停';
  list.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.selected)));
}
function frame(t){
  const dt=last?Math.min((t-last)/1000,0.1):0;last=t;
  if(resetStart!==null && t-resetStart>=700)reset();
  accumulator+=dt;
  while(accumulator>=1/120){const before=audioSnapshot(state);step(state,{axis:Number(keys.has('KeyD')||keys.has('ArrowRight')||touch.right)-Number(keys.has('KeyA')||keys.has('ArrowLeft')||touch.left),jump,dash:keys.has('ShiftLeft')||keys.has('ShiftRight')||touch.dash},1/120);for(const event of soundEvents(before,state))audio.play(event);jump=false;accumulator-=1/120;}
  render();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

}
start().catch(error=>{document.getElementById('message').textContent='加载失败：'+error.message;});
