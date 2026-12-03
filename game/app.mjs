import {drawMarinePlatform} from './marine-terrain.mjs?v=shared-1';
import {wornTopSource,wornAccessorySource} from './progress.mjs?v=shared-1';
import {createShell} from './shell.mjs?v=shared-1';
import {requestLan} from './lan.mjs?v=shared-1';
import {GameAudio,audioSnapshot,soundEvents,syncedSoundEvents} from './audio.mjs?v=shared-1';
import { TILE, SPECS, createState, step, fishAt } from './engine.mjs?v=shared-1';
import {getLang,setLang,t,applyStatic,levelText,catalogTitle,labelText,fishName,translateMessage} from './i18n.mjs?v=shared-1';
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
  const defaultBackground='art/background-underwater-24f80eec63d1.png';
  // Level appearance is data-driven; the renderer and physics remain shared.
  const background=LEVEL.background||defaultBackground;
  try{art.background=await loadImage(background);}catch(error){
    console.warn(error.message);
    if(background!==defaultBackground)try{art.background=await loadImage(defaultBackground);}catch(fallback){console.warn(fallback.message);}
  }
  let terrainArt=null, terrainLayer=null;
  const terrainMode=new URLSearchParams(location.search).get('terrain');
  const theme=['reef','sand','coral','deep','ice'].includes(LEVEL.terrainTheme)?LEVEL.terrainTheme:'reef';
  const livingTerrain=terrainMode!=='classic'&&terrainMode!=='stone';
  const marineSeats=new Map();
  if(terrainMode!=='classic'){
    const files={body:theme+'-body',top:theme+'-top',stone:theme+'-stone',wood:'wood-board',
      wave:'current-wave',coral:'coral-decal',star:'star-decal'};
    try{
      terrainArt=Object.fromEntries(await Promise.all(Object.entries(files).map(
        async ([key,file])=>[key,await loadImage('art/terrain-v1/'+file+'.png')]
      )));
    }catch(error){
      console.warn(error.message,'— stone texture unavailable');
    }
    terrainLayer=bakeTerrain(LEVEL.platforms,LEVEL.width,LEVEL.height,terrainArt,livingTerrain?theme:null);
  }
  document.title=levelText(LEVEL,'title')+' · 送小鱼回家';
  document.getElementById('title').textContent=levelText(LEVEL,'title');


  const picker=document.getElementById('level-picker');
  const rebuildPicker=()=>{picker.innerHTML='';for(const entry of catalog){const option=document.createElement('option');option.value=entry.id;option.textContent=catalogTitle(entry);option.selected=entry.id===id;picker.append(option);}};
  rebuildPicker();
  picker.onchange=()=>{location.search='?level='+encodeURIComponent(picker.value);};
const canvas=document.getElementById('game'), ctx=canvas.getContext('2d');
canvas.width=Math.min(1152,LEVEL.width);canvas.height=Math.min(792,LEVEL.height);
let shell=null;
let state=createState(LEVEL), last=0, accumulator=0, jump=false, resetStart=null;
// ?select=2 opens the level with fish C already active; ?cam=450 pans the view;
// both only exist to make screenshots of a level easy during reviews.
const params=new URLSearchParams(location.search);
const startWith=Number(params.get('select'));
if(Number.isInteger(startWith)&&startWith>=0&&startWith<3)state.selected=startWith;
const camOffset=Number(params.get('cam'))||0;
// ?done=1 shows the completion overlay without playing through the level.
if(params.get('done')==='1'){state.completed=true;state.completedLevels=1;}
const lanStorageKey='sendhome-lan-session-v1';
let lanSession=null;
let lanSwitching=false;
let lanNavigating=false;
let lanRole=0;
let lanHost=false;
let lanRemoteInputs=[null,null,null];
let lanLastInputPost=0;
let lanLastSnapshotPost=-Infinity;
let lanLastControlRequest=-Infinity;
let lanLastControlResponse=-Infinity;
let lanCombinedSync=false;
let lanLastInput=null;
let lanLastBroadcast=null;
let lanLastVisualPacket=null;
let lanVisualDuration=60;
let lanInputInFlight=false;
let lanSnapshotInFlight=false;
let lanVisualFrom=null;
let lanVisualTo=null;
let lanVisualStart=0;
let cameraX=0, cameraY=0, cameraReady=false;
const keys=new Set();
const touch={left:new Set(),right:new Set(),dash:new Set()};
function clearTouch(){for(const pointers of Object.values(touch))pointers.clear();}
const touchFish=[...document.querySelectorAll('[data-select-fish]')];
function updateTouchFish(){
  for(const [i,button] of touchFish.entries()){
    const selected=String(i===state.selected);
    if(button.getAttribute('aria-pressed')!==selected)button.setAttribute('aria-pressed',selected);
    const disabled=!!lanSession&&i!==lanRole;
    if(button.disabled!==disabled)button.disabled=disabled;
  }
}
for(const [i,button] of touchFish.entries())button.onclick=()=>select(i);
const mobileTools=document.getElementById('mobile-tools');
function showMobileTools(open){
  document.getElementById('game-tools').classList.toggle('show-extra',open);
  mobileTools.setAttribute('aria-expanded',String(open));
}
mobileTools.onclick=()=>showMobileTools(mobileTools.getAttribute('aria-expanded')!=='true');
function select(i){if(lanSession&&i!==lanRole)return;if(state.selected!==i)audio.play('switch');state.selected=i;jump=false;updateTouchFish();}
function reset(){shell?.reset();if(lanSession&&!lanHost){resetStart=null;postLan(`/api/rooms/action?roomId=${encodeURIComponent(lanSession.roomId)}`,{type:'reset'});return;}state=createState(LEVEL);keys.clear();clearTouch();jump=false;resetStart=null;accumulator=0;cameraReady=false;}

const lanPanel=document.getElementById('lan-panel');
const lanToggle=document.getElementById('lan-toggle');
const lanStatus=document.getElementById('lan-status');
const setLanStatus=message=>{if(lanStatus.textContent!==message)lanStatus.textContent=message;};
lanToggle.onclick=async()=>{
  lanPanel.hidden=!lanPanel.hidden;
  if(lanPanel.hidden||lanSession)return;
  try{const result=await requestLan('/api/health',{lang:getLang()});if(result.service!=='sendhome-lan')throw Error(getLang()==='en'?'Not a sendhome LAN server':'当前地址不是 sendhome 联机服务器');setLanStatus(getLang()==='en'?'LAN server ready. Create or join a room.':'联机服务器可用，可以创建或加入房间。');}
  catch(error){setLanStatus(error.message);}
};
async function lanRequest(path,{method='POST',data,session=lanSession}={}){
  return requestLan(path,{method,data,session,lang:getLang()});
}
function rememberLanSession(session){
  // Only the current tab needs the token. Shared links never contain it.
  try{
    sessionStorage.setItem(lanStorageKey,JSON.stringify({roomId:session.roomId,token:session.token}));
  }catch{
    return false;
  }
  return true;
}
function roomPath(action,session=lanSession){
  const query=new URLSearchParams({roomId:session.roomId});
  if(session.round!==undefined)query.set('round',session.round);
  return '/api/rooms/'+action+'?'+query;
}
function goToLevel(level){
  const next=new URLSearchParams({level,play:'1',lang:getLang()});
  if(terrainMode)next.set('terrain',terrainMode);
  if(location.search==='?'+next.toString())location.reload();
  else location.search=next.toString();
}
function followRoom(data,session=lanSession){
  if(!catalog.some(level=>level.id===data.levelId)||!Number.isInteger(data.round))return false;
  if(data.levelId===id&&data.round===session.round)return false;
  if(lanNavigating)return true;
  lanNavigating=true;
  shell.rememberLevel(data.levelId);
  goToLevel(data.levelId);
  return true;
}
async function changeLevel(level){
  if(!lanSession){goToLevel(level);return;}
  if(!lanHost||lanSwitching||lanNavigating)return;
  if(level===id){shell.show('game');return;}
  if(!Number.isInteger(lanSession.round)){shell.report(t('lan.updateRequired'));return;}
  if(!rememberLanSession(lanSession)){
    shell.report(t('lan.storageRequired'));
    return;
  }
  lanSwitching=true;
  shell.report(t('lan.changingLevel'));
  try{
    const room=await lanRequest(roomPath('level'),{data:{levelId:level}});
    followRoom(room);
  }catch(error){
    shell.report(t('lan.disconnected',{error:error.message}));
  }finally{
    lanSwitching=false;
  }
}
function enterLanRoom(session){
  rememberLanSession(session);
  lanSession=session;lanRole=session.role;lanHost=lanRole===0;state.selected=lanRole;
  document.getElementById('lan-toggle').textContent=t('lan.inRoom',{fish:fishName(lanRole)});
  document.getElementById('lan-create').disabled=true;
  document.getElementById('lan-join').disabled=true;
  picker.disabled=true;

  setLanStatus(lanHost?t('lan.hostCreated'):t('lan.joined'));
  if(!lanHost)receiveLanEvents();
}
document.getElementById('lan-create').onclick=async()=>{
  const button=document.getElementById('lan-create');
  button.disabled=true;
  try{
    const result=await lanRequest('/api/rooms/create',{data:{password:document.getElementById('lan-create-password').value,levelId:id},session:null});
    enterLanRoom(result);
  }catch(error){setLanStatus(error.message);button.disabled=false;}
};
document.getElementById('lan-join').onclick=async()=>{
  const button=document.getElementById('lan-join');
  button.disabled=true;
  try{
    const result=await lanRequest('/api/rooms/join',{data:{password:document.getElementById('lan-join-password').value,levelId:id},session:null});
    enterLanRoom(result);
  }catch(error){setLanStatus(error.message);button.disabled=false;}
};
function postLan(path,data){
  if(!lanSession)return;
  const request=new URL(path,location.origin);
  request.searchParams.set('round',lanSession.round??0);
  return lanRequest(request.href,{data}).catch(error=>setLanStatus(t('lan.disconnected',{error:error.message})));
}
function captureLanPositions(source){
  const result={};
  for(const key of ['fish','boxes','planks','seesaws','swings','platePlatforms','crateTowers','keys']){
    if(!Array.isArray(source[key]))continue;
    result[key]=source[key].map(item=>{
      const position={};
      for(const field of ['x','y','angle'])if(Number.isFinite(item[field]))position[field]=item[field];
      return position;
    });
  }
  return result;
}
function createLanSnapshot(){
  const {level,...snapshot}=state;
  snapshot.fish=state.fish.map(fish=>{
    const {drawn,...body}=fish;
    return body;
  });
  return snapshot;
}
function applyLanInterpolation(now){
  if(!lanSession||lanHost||!lanVisualFrom||!lanVisualTo)return;
  const progress=Math.max(0,Math.min(1,(now-lanVisualStart)/lanVisualDuration));
  for(const [key,targets] of Object.entries(lanVisualTo)){
    const objects=state[key]||[];
    const sources=lanVisualFrom[key]||[];
    for(let i=0;i<Math.min(objects.length,targets.length,sources.length);i++){
      for(const [field,target] of Object.entries(targets[i])){
        const from=sources[i][field];
        objects[i][field]=Number.isFinite(from)?from+(target-from)*progress:target;
      }
    }
  }
}
function updateLanState(data){
  if(followRoom(data))return true;
  if(data.snapshot&&data.updated!==lanLastVisualPacket?.updated){
    const now=performance.now();
    applyLanInterpolation(now);
    lanVisualFrom=captureLanPositions(state);
    const snapshot=data.snapshot;
    const stateBeforeElapsed=state.elapsed;
    if(lanVisualTo&&shell?.screen==='game')for(const event of syncedSoundEvents(audioSnapshot(state),snapshot))audio.play(event);
    snapshot.level=LEVEL;
    snapshot.selected=lanRole;
    state=snapshot;
    lanVisualTo=captureLanPositions(state);
    if(lanLastVisualPacket&&snapshot.elapsed>stateBeforeElapsed){
      // Smooth at the arrival cadence, with a bounded delay on jittery Wi-Fi.
      const gap=Math.max(45,Math.min(100,now-lanLastVisualPacket.at));
      lanVisualDuration=lanVisualDuration*.75+gap*.25;
    }
    lanLastVisualPacket={at:now,updated:data.updated};
    lanVisualStart=now;
  }
  setLanStatus(t('lan.roomStatus',{n:data.players.filter(Boolean).length}));
}
async function receiveLanEvents(){
  const session=lanSession;
  while(lanSession===session&&!lanHost){
    try{
      const response=await fetch(`/api/rooms/events?roomId=${encodeURIComponent(session.roomId)}`,{headers:{Authorization:'Bearer '+session.token},cache:'no-store'});
      if(!response.ok){
        let body={};try{body=await response.json();}catch{}
        throw Error(body.error||`服务器错误 (${response.status})`);
      }
      if(!response.body)throw Error('浏览器不支持实时同步');
      const reader=response.body.getReader(),decoder=new TextDecoder();
      let buffer='';
      while(lanSession===session){
        const {value,done}=await reader.read();
        if(done)break;
        buffer+=decoder.decode(value,{stream:true});
        let boundary;
        while((boundary=buffer.indexOf('\n\n'))>=0){
          const block=buffer.slice(0,boundary);
          buffer=buffer.slice(boundary+2);
          const payload=block.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trim()).join('\n');
          if(payload&&updateLanState(JSON.parse(payload))){
            await reader.cancel();
            return;
          }
        }
      }
      if(lanSession===session)throw Error('实时连接已断开');
    }catch(error){
      if(lanSession!==session)return;
      setLanStatus(t('lan.disconnected',{error:error.message}));
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
  }
}
function readHostControls(data){
  if(!data||lanSwitching||lanNavigating)return;
  if(data.levelId&&followRoom(data))return;
  if(data.inputs){
    lanLastControlResponse=performance.now();
    // Retain a jump if the next response arrived before the browser stepped.
    lanRemoteInputs=data.inputs.map((input,role)=>{
      const pending=lanRemoteInputs[role]?.jump;
      if(input&&pending)input.jump=true;
      return input;
    });
  }
  if(data.action?.type==='reset')reset();
  if(data.action?.type==='pause'){state.paused=!state.paused;jump=false;}
  if(data.players)setLanStatus(t('lan.roomStatus',{n:data.players.filter(Boolean).length}));
}
async function syncHost(now,{publish=false}={}){
  if(lanSnapshotInFlight)return;
  lanSnapshotInFlight=true;
  lanLastControlRequest=now;
  try{
    if(publish){
      lanLastSnapshotPost=now;
      lanLastBroadcast={state,paused:state.paused,completed:state.completed};
      const data=await lanRequest(roomPath('snapshot')+'&controls=1',{data:createLanSnapshot()});
      lanCombinedSync=Array.isArray(data.inputs);
      readHostControls(data);
    }else{
      readHostControls(await lanRequest(roomPath('state'),{method:'GET'}));
    }
  }catch(error){
    setLanStatus(t('lan.disconnected',{error:error.message}));
  }finally{lanSnapshotInFlight=false;}
}
// Keep polling quiet rooms for retry/resume. Active rooms piggyback controls.
setInterval(()=>{
  if(!lanSession||!lanHost||lanSwitching||lanNavigating)return;
  const now=performance.now();
  if(now-lanLastControlRequest>=(lanCombinedSync?125:50))syncHost(now);
},50);

function localInput(){
  return {
    axis:Number(keys.has('KeyD')||keys.has('ArrowRight')||touch.right.size>0)
      -Number(keys.has('KeyA')||keys.has('ArrowLeft')||touch.left.size>0),
    jump,
    dash:keys.has('ShiftLeft')||keys.has('ShiftRight')||touch.dash.size>0
  };
}
function sendGuestInput(now){
  if(lanInputInFlight)return;
  const input=localInput();
  if(!input.jump&&input.axis===lanLastInput?.axis&&input.dash===lanLastInput?.dash
    &&now-lanLastInputPost<300)return;
  lanInputInFlight=true;
  lanLastInputPost=now;
  lanLastInput=input;
  jump=false;
  postLan(roomPath('input'),{input}).then(result=>{
    if(!result)lanLastInput=null;
  }).finally(()=>{lanInputInFlight=false;});
}
document.getElementById('reset').onclick=reset;
document.getElementById('pause').onclick=()=>{if(lanSession&&!lanHost){postLan(`/api/rooms/action?roomId=${encodeURIComponent(lanSession.roomId)}`,{type:'pause'});return;}state.paused=!state.paused;jump=false;};
const controls=['KeyA','KeyD','KeyW','ArrowLeft','ArrowRight','ArrowUp','Space','Tab','Escape','KeyR','Digit1','Digit2','Digit3','ShiftLeft','ShiftRight'];
window.addEventListener('keydown',e=>{
  if(!controls.includes(e.code))return;
  // Keep native activation and focus navigation when an HTML button has focus.
  if(shell&&shell.screen!=='game'){if(e.code==='Escape'&&shell.screen==='pause'){document.getElementById('pause').click();}return;}
  if(e.target.closest?.('button') && ['Space','Tab'].includes(e.code))return;
  e.preventDefault();const fresh=!keys.has(e.code);keys.add(e.code);
  if(!fresh)return;
  if(['KeyW','ArrowUp','Space'].includes(e.code) && !state.paused)jump=true;
  if(e.code.startsWith('Digit'))select(Number(e.code.slice(-1))-1);
  if(e.code==='Tab')select((state.selected+1)%3);
  if(e.code==='Escape'){
    if(lanSession&&!lanHost)postLan(`/api/rooms/action?roomId=${encodeURIComponent(lanSession.roomId)}`,{type:'pause'});
    else{state.paused=!state.paused;jump=false;}
  }
  if(e.code==='KeyR')resetStart=performance.now();
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyR')resetStart=null;});
window.addEventListener('blur',()=>{keys.clear();clearTouch();jump=false;resetStart=null;if(!lanSession)state.paused=true;});
for(const button of document.querySelectorAll('[data-hold]')){
  const pointers=touch[button.dataset.hold];
  button.onpointerdown=event=>{
    if(event.button!==0)return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointers.add(event.pointerId);
  };
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    button.addEventListener(name,event=>pointers.delete(event.pointerId));
  }
}
const jumpButton=document.getElementById('jump');
jumpButton.onpointerdown=event=>{
  if(event.button!==0)return;
  event.preventDefault();
  if(!state.paused)jump=true;
};
jumpButton.onclick=event=>{if(event.detail===0&&!state.paused)jump=true;};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){keys.clear();clearTouch();jump=false;}
});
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
// Warm ink on a little torn-edge paper tag. Keep high contrast over bright art.
function chip(s,x,y,size=13,color='#23414d',align='left'){
  if(mobileViewport.matches&&(x<cameraX-32||x>cameraX+canvas.width+32))return;
  ctx.save();
  ctx.font=`${size}px system-ui`;ctx.textAlign=align;
  const w=ctx.measureText(s).width,pad=8,left=align==='center'?x-w/2-pad:align==='right'?x-w-pad:x-pad;
  const clamped=Math.max(cameraX+4,Math.min(cameraX+canvas.width-4-w-pad*2,left));
  const top=y-size-3,right=clamped+w+pad*2,bottom=y+7;
  ctx.fillStyle='#fff2d8';ctx.strokeStyle='#876e56bf';ctx.lineWidth=1;ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(clamped+3,top);ctx.lineTo(right-4,top+1);ctx.lineTo(right,top+5);
  ctx.lineTo(right-1,bottom-4);ctx.lineTo(right-5,bottom-1);ctx.lineTo(clamped+4,bottom);
  ctx.lineTo(clamped,bottom-4);ctx.lineTo(clamped+1,top+4);ctx.closePath();
  ctx.fill();ctx.stroke();
  text(s,clamped+pad,y,size,color,'left');
  ctx.restore();
}
// Original tide-bloom shapes in the far water, static and lower contrast than props.
const tideBlooms=[[.13,.23,23,.3,6,'#b2ebe0'],[.37,.12,15,.7,5,'#ffe3b2'],[.63,.24,34,.13,5,'#8de1db'],[.88,.14,26,.55,6,'#b1ecde']];
function drawTideBlooms(ctx){
  ctx.save();ctx.globalAlpha=.27;ctx.lineCap='round';
  for(const [x,y,r,rotation,petals,ink] of tideBlooms){
    ctx.save();ctx.translate(canvas.width*x,canvas.height*y);ctx.rotate(rotation);
    const scale=Math.min(canvas.width,canvas.height)/800;
    ctx.scale(scale,scale);
    ctx.lineWidth=2.8;ctx.strokeStyle=ink;
    ctx.beginPath();
    for(let i=0;i<petals;i++){
      ctx.moveTo(0,-r*.2);
      ctx.bezierCurveTo(-r*.58,-r*.6,-r*.25,-r*1.13,0,-r);
      ctx.bezierCurveTo(r*.48,-r*1.02,r*.48,-r*.47,0,-r*.2);
      ctx.rotate(2*Math.PI/petals);
    }
    ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,r*.13,0,Math.PI*2);ctx.stroke();ctx.restore();
  }
  ctx.restore();
}
// Build exposed edges from the union of the collision rectangles. This joins
// touching stages even when their dimensions are not multiples of TILE.
function terrainEdges(platforms){
  const axis=key=>[...new Set(platforms.flatMap(p=>key==='x'?[p.x,p.x+p.width]:[p.y,p.y+p.height]))].sort((a,b)=>a-b);
  const xs=axis('x'),ys=axis('y');
  const filled=ys.slice(0,-1).map(y=>xs.slice(0,-1).map(x=>platforms.some(
    p=>x>=p.x&&x<p.x+p.width&&y>=p.y&&y<p.y+p.height
  )));
  const edges=[];
  function trace(coords, fixed, exposed, side){
    let start=null;
    for(let i=0;i<coords.length;i++){
      if(i<coords.length-1&&exposed(i)){if(start===null)start=coords[i];}
      else if(start!==null){edges.push({side,fixed,start,end:coords[i]});start=null;}
    }
  }
  for(let i=0;i<ys.length;i++){
    trace(xs,ys[i],j=>filled[i]?.[j]&&!filled[i-1]?.[j],'top');
    trace(xs,ys[i],j=>filled[i-1]?.[j]&&!filled[i]?.[j],'bottom');
  }
  for(let j=0;j<xs.length;j++){
    trace(ys,xs[j],i=>filled[i][j]&&!filled[i][j-1],'left');
    trace(ys,xs[j],i=>filled[i][j-1]&&!filled[i][j],'right');
  }
  return edges;
}

function bakeTerrain(platforms,width,height,sprites,marineTheme){
  const layer=document.createElement('canvas');
  layer.width=width;layer.height=height;
  const paint=layer.getContext('2d');
  const marine=marineTheme?platforms.filter(p=>p.art&&p.art!=='stone'):[];
  const structural=marineTheme?platforms.filter(p=>!p.art||p.art==='stone'):platforms;
  function paintMarine(){
    for(const p of marine)drawMarinePlatform(paint,p,p.art,{depth:marineTheme});
  }
  if(!sprites){
    for(const p of structural){
      paint.fillStyle='#3c6474';paint.fillRect(p.x,p.y,p.width,p.height);
      paint.fillStyle='#b6dbcd';paint.fillRect(p.x,p.y,p.width,Math.min(4,p.height));
    }
    paintMarine();return layer;
  }
  const {body,top,stone,coral,star}=sprites;
  const worldScale=4*TILE/body.width;
  const pattern=(image,repeat)=>{
    const result=paint.createPattern(image,repeat);
    result.setTransform(new DOMMatrix().scale(worldScale));
    return result;
  };
  const faces=[],stones=[];
  for(const p of structural){
    const isolated=!structural.some(other=>other!==p&&
      other.x<=p.x+p.width&&other.x+other.width>=p.x&&
      other.y<=p.y+p.height&&other.y+other.height>=p.y);
    (isolated&&p.width<=2*TILE&&p.height<=TILE?stones:faces).push(p);
  }
  const silhouette=new Path2D();
  for(const p of faces)silhouette.rect(p.x,p.y,p.width,p.height);
  paint.save();paint.clip(silhouette);
  paint.fillStyle=pattern(body,'repeat');paint.fillRect(0,0,width,height);
  const edges=terrainEdges(faces);
  const cap=pattern(top,'repeat-x');
  for(const {side,fixed,start,end} of edges){
    if(side==='top')continue;
    const horizontal=side==='bottom';
    paint.fillStyle='#132c45a8';
    if(horizontal)paint.fillRect(start,fixed-2,end-start,2);
    else paint.fillRect(fixed-(side==='right'?2:0),start,2,end-start);
  }
  for(const {side,fixed,start,end} of edges){
    if(side!=='top')continue;
    paint.save();
    paint.translate(0,fixed);
    paint.fillStyle=cap;
    // Limit the cap to the face immediately below, even for thin platforms.
    paint.fillRect(start,0,end-start,top.height*worldScale);
    paint.restore();
  }
  // A few small details sit on the rock face, well below the landing edge.
  let detail=0;
  for(const p of faces){
    if(p.width<5*TILE||p.height<2*TILE)continue;
    const image=detail++%2===0?coral:star;
    const size=TILE*.72;
    paint.globalAlpha=.82;
    paint.drawImage(image,p.x+p.width*.77,p.y+TILE*.8,size,size);
  }
  paint.restore();
  for(const p of stones)paint.drawImage(stone,p.x,p.y,p.width,p.height);
  paintMarine();
  return layer;
}

function drawTimber(x,y,width,height){
  if(!terrainArt?.wood)return false;
  const boards=Math.max(1,Math.round(width/(TILE*.68)));
  ctx.fillStyle='#775344';
  ctx.fillRect(x,y,width,height);
  for(let i=0;i<boards;i++){
    const left=x+i*width/boards,right=x+(i+1)*width/boards;
    ctx.drawImage(terrainArt.wood,left,y,right-left+.1,height);
  }
  return true;
}

function drawCurrent(c){
  const {x,y,width,height}=c;
  const direction=c.direction<0?-1:1;
  if(!terrainArt?.wave){
    ctx.save();
    ctx.fillStyle='#9fe7ff2e';ctx.fillRect(x,y,width,height);
    ctx.strokeStyle='#eafcffb8';ctx.lineWidth=3;ctx.setLineDash([18,16]);
    ctx.lineDashOffset=(state.elapsed*90*direction)%34;
    for(let py=y+26;py<y+height;py+=30){
      ctx.beginPath();ctx.moveTo(x+10,py);ctx.lineTo(x+width-10,py);ctx.stroke();
    }
    ctx.restore();
    chip(t('current.chip',{dir:direction<0?'←':'→',min:c.minWeight}),x+10,y+18,13,'#1d5f78');
    return;
  }
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
  const water=ctx.createLinearGradient(0,y,0,y+height);
  water.addColorStop(0,'#91e7e22b');water.addColorStop(.55,'#5ec7d665');water.addColorStop(1,'#44acc355');
  ctx.fillStyle=water;ctx.fillRect(x,y,width,height);
  const spacing=2*TILE;
  const shift=(state.elapsed*48*direction)%spacing;
  for(let row=0,py=y+TILE*.32;py<y+height;row++,py+=TILE*.85){
    for(let px=x-spacing*2+shift+(row%2)*TILE;px<x+width;px+=spacing){
      ctx.drawImage(terrainArt.wave,px,py,spacing,TILE*.63);
    }
  }
  ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#f0ffeedc';
  for(let px=x+TILE;px<x+width-TILE*.5;px+=TILE*2.3){
    const py=y+height*.58;
    ctx.beginPath();
    ctx.moveTo(px-direction*8,py);ctx.lineTo(px+direction*8,py);
    ctx.lineTo(px+direction*3,py-5);ctx.moveTo(px+direction*8,py);ctx.lineTo(px+direction*3,py+5);
    ctx.stroke();
  }
  ctx.restore();
  chip(t('current.chip',{dir:direction<0?'←':'→',min:c.minWeight}),x+10,y+18,13,'#1d5f78');
}

// Bake moving platform art once at local coordinates, then follow the physics rectangle.
function drawMarineSeat(p){
  if(!livingTerrain||!p.art)return false;
  const key=p.art+':'+p.width+':'+p.height;
  let seat=marineSeats.get(key);
  if(!seat){
    seat=document.createElement('canvas');seat.width=Math.ceil(p.width);seat.height=Math.ceil(p.height+72);
    drawMarinePlatform(seat.getContext('2d'),{x:0,y:0,width:p.width,height:p.height},p.art,{depth:theme});
    marineSeats.set(key,seat);
  }
  ctx.drawImage(seat,p.x,p.y);return true;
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

  if(!drawMarineSeat(s)&&!drawTimber(x,y,width,height)){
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
  }
  for(const side of [-1,1]){
    const tie=center+side*ropeGap;
    ctx.fillStyle='#315c61';ctx.fillRect(tie-3,y+1,6,Math.max(0,height-2));
    ctx.fillStyle='#e5cf91';ctx.beginPath();ctx.arc(tie,y+height*0.4,2,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
function drawPlank({x,y,width,height,angle},bridge=false){
  // The engine supplies the world position of the top-left corner of the board.
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  if(drawTimber(0,0,width,height)){
    if(bridge){
      // Keep rope lashings below the walking surface of the rotating board.
      const lashings=Math.max(2,Math.round(width/(TILE*2.4)));
      ctx.lineWidth=2;ctx.strokeStyle='#714f40';ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(2,height*.76);ctx.lineTo(width-2,height*.76);ctx.stroke();
      ctx.strokeStyle='#ebcc91';
      ctx.beginPath();
      for(let i=0;i<=lashings;i++){
        const knot=3+(width-6)*i/lashings;
        ctx.moveTo(knot-1.4,height*.18);ctx.lineTo(knot+1.4,height*.87);
      }
      ctx.stroke();
    }
    ctx.restore();return;
  }
  const wood=ctx.createLinearGradient(0,0,0,height);
  wood.addColorStop(0,'#d8aa78');wood.addColorStop(1,'#765037');
  ctx.fillStyle=wood;ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#51382e';ctx.lineWidth=1.5;ctx.strokeRect(0,0,width,height);

  ctx.lineWidth=1;
  ctx.strokeStyle='#6d4935';ctx.beginPath();
  ctx.moveTo(width*0.04,height*0.43);
  ctx.bezierCurveTo(width*0.17,height*0.73,width*0.26,height*0.27,width*0.42,height*0.45);
  ctx.bezierCurveTo(width*0.61,height*0.66,width*0.77,height*0.28,width*0.96,height*0.46);
  ctx.moveTo(width*0.12,height*0.75);
  ctx.bezierCurveTo(width*0.31,height*0.61,width*0.57,height*0.86,width*0.88,height*0.68);
  ctx.stroke();
  ctx.restore();
}
function drawSeesaw({x,y,width,height,angle,pivotX,pivotY}){
  ctx.save();
  // The yellow fulcrum stays in world space, independent of the board transform.
  ctx.fillStyle='#e6b543';ctx.strokeStyle='#72531f';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(pivotX,pivotY);ctx.lineTo(pivotX-17,pivotY+35);
  ctx.lineTo(pivotX+17,pivotY+35);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.roundRect(pivotX-21,pivotY+33,42,6,3);ctx.fill();ctx.stroke();
  ctx.restore();

  drawPlank({x,y,width,height,angle});
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  // Colour the impact end and launch end differently, without changing the board outline.
  const end=width*0.2, stripe=Math.min(4,height*0.4);
  ctx.fillStyle='#e38b65';ctx.fillRect(2,1,end,stripe);
  ctx.fillStyle='#87d7bd';ctx.fillRect(width-end-2,1,end,stripe);
  ctx.restore();

  ctx.save();ctx.fillStyle='#ffdb68';ctx.strokeStyle='#72531f';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(pivotX,pivotY,5,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.restore();
}
function drawCrateTower({baseX,baseY,width,height,count,crateHeight,angle,collapsed}){
  if(collapsed)return; // The engine adds the loose crates to state.boxes.
  ctx.save();ctx.translate(baseX,baseY);ctx.rotate(angle);
  const x=-width/2;
  const inset=Math.min(width,crateHeight)*0.16;
  for(let i=0;i<count;i++){
    const y=-height+i*crateHeight;
    ctx.fillStyle='#bd9b71';ctx.fillRect(x,y,width,crateHeight);
    ctx.strokeStyle='#765c3a';ctx.lineWidth=1.5;ctx.strokeRect(x,y,width,crateHeight);
    ctx.strokeStyle='#94714d';ctx.lineWidth=1;
    ctx.strokeRect(x+inset,y+inset,width-2*inset,crateHeight-2*inset);
    ctx.strokeStyle='#a47f56';ctx.lineWidth=inset*0.65;
    ctx.beginPath();ctx.moveTo(x+inset,y+crateHeight-inset);
    ctx.lineTo(x+width-inset,y+inset);ctx.stroke();
  }
  ctx.restore();
}
// The same sea-glass fan seal appears on the trigger, its lock, and the
// receiving platform. Open states leave the route itself visually empty.
const seaGlass={ink:'#173d52',deep:'#21677c',blue:'#4eb0ba',mint:'#8be0d4',pearl:'#efffe8'};
function pressureCrest(x,y,size,lit=false){
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=.062;
  ctx.beginPath();ctx.moveTo(0,.34);
  ctx.bezierCurveTo(-.11,.34,-.35,.13,-.39,-.06);
  ctx.bezierCurveTo(-.43,-.21,-.33,-.32,-.24,-.30);
  ctx.quadraticCurveTo(-.16,-.44,-.07,-.35);
  ctx.quadraticCurveTo(0,-.47,.08,-.35);
  ctx.quadraticCurveTo(.18,-.42,.24,-.30);
  ctx.bezierCurveTo(.34,-.33,.43,-.21,.39,-.06);
  ctx.bezierCurveTo(.35,.13,.13,.34,0,.34);ctx.closePath();
  ctx.fillStyle=lit?seaGlass.mint:seaGlass.deep;
  ctx.strokeStyle=seaGlass.pearl;ctx.fill();ctx.stroke();
  ctx.strokeStyle=lit?seaGlass.ink:seaGlass.mint;ctx.lineWidth=.045;
  ctx.beginPath();
  for(const [lx,ly,mx,my] of [[-.29,-.20,-.14,.11],[-.15,-.31,-.065,.06],[0,-.35,0,.06],[.15,-.31,.065,.06],[.29,-.20,.14,.11]]){
    ctx.moveTo(lx,ly);ctx.quadraticCurveTo(mx,my,0,.27);
  }
  ctx.stroke();ctx.restore();
}
function drawPlatePlatform(p){
  const {x,y,width,height,active}=p, housing=Math.min(28,width);
  const surfaced=active&&drawMarineSeat(p);
  ctx.save();ctx.lineWidth=2;ctx.strokeStyle=seaGlass.ink;
  if(active&&!surfaced){
    ctx.fillStyle=seaGlass.deep;
    ctx.beginPath();ctx.roundRect(x,y,width,height,4);ctx.fill();ctx.stroke();
    ctx.fillStyle=seaGlass.mint;ctx.fillRect(x+2,y+1,Math.max(0,width-4),Math.min(4,height*.4));
  }
  if(!active){
    // Draw the receiving socket only. An empty span cannot be mistaken for a ledge.
    ctx.fillStyle=seaGlass.deep;
    ctx.beginPath();ctx.roundRect(x+width-housing,y,housing,height,3);ctx.fill();ctx.stroke();
  }
  pressureCrest(x+width-housing/2,y+height/2,Math.min(15,height*.9),active);
  ctx.restore();
  if(!active)chip(t('chip.platformRetracted'),x+width,y+height+18,13,'#2d5a6b','right');
}
// Silhouettes supplement colour so the link is readable at a glance.
function mechanismMark(type,x,y,size){
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);ctx.lineWidth=.11;
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();
  if(type==='key'){
    ctx.arc(-.21,0,.21,0,Math.PI*2);
    ctx.moveTo(0,0);ctx.lineTo(.42,0);ctx.lineTo(.42,.17);
    ctx.moveTo(.23,0);ctx.lineTo(.23,.14);
  }else{
    ctx.moveTo(-.11,-.39);ctx.lineTo(-.25,-.05);ctx.lineTo(.14,-.09);
    ctx.lineTo(-.05,.38);ctx.lineTo(.26,.05);
  }
  ctx.stroke();ctx.restore();
}
function drawCrate(b){
  const {x,y,width:w,height:h}=b;
  const inset=Math.min(w,h)*.15;
  if(!drawTimber(x,y,w,h)){
    const wood=ctx.createLinearGradient(x,y,x,y+h);
    wood.addColorStop(0,'#c89d70');wood.addColorStop(1,'#816047');
    ctx.fillStyle=wood;ctx.beginPath();ctx.roundRect(x,y,w,h,3);ctx.fill();
  }
  ctx.save();
  ctx.strokeStyle='#513b3b';ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(x+1,y+1,w-2,h-2,3);ctx.stroke();
  ctx.strokeStyle='#eed1a0a0';ctx.lineWidth=1.5;ctx.strokeRect(x+inset,y+inset,w-2*inset,h-2*inset);
  ctx.strokeStyle='#593c30c9';ctx.lineWidth=Math.max(2,inset*.4);
  ctx.beginPath();ctx.moveTo(x+inset,y+h-inset);ctx.lineTo(x+w-inset,y+inset);ctx.stroke();
  ctx.fillStyle='#f5d7a0';
  for(const px of [x+inset,x+w-inset])for(const py of [y+inset,y+h-inset]){
    ctx.beginPath();ctx.arc(px,py,1.5,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  if(!b.hideLabel)chip(t('chip.box'),x,y-8,13,'#2d5a6b');
}
function drawPressureGate(d){
  const {x,y,width:w,height:h,open}=d, cx=x+w/2, accent=seaGlass;
  const rim=Math.min(8,w*.23,h*.22);
  ctx.save();ctx.translate(x,y);ctx.lineJoin='round';
  if(open){
    // No panel remains across the walkable opening, just two lit side sockets.
    for(const xx of [1,w-rim-1]){
      ctx.fillStyle=accent.deep;
      ctx.beginPath();ctx.roundRect(xx,2,rim,Math.min(h*.24,20),2);ctx.fill();
      ctx.fillStyle=accent.mint;ctx.fillRect(xx+1,3,rim-2,2);
    }
  }else{
    const glass=ctx.createLinearGradient(0,0,w,h);
    glass.addColorStop(0,accent.mint);glass.addColorStop(.39,accent.blue);glass.addColorStop(1,accent.deep);
    // A heavy outline and tinted full panel are clearly solid while closed.
    ctx.fillStyle=glass;ctx.strokeStyle=accent.ink;ctx.lineWidth=2;
    ctx.beginPath();ctx.roundRect(1,1,w-2,h-2,[Math.min(11,rim+2),Math.min(11,rim+2),3,3]);ctx.fill();ctx.stroke();
    ctx.fillStyle=accent.ink;ctx.globalAlpha=.26;
    ctx.fillRect(2,h-rim-2,w-4,rim);ctx.globalAlpha=1;
    ctx.strokeStyle=accent.pearl;ctx.lineWidth=1.15;
    for(const percent of [.22,.37,.63,.78]){
      ctx.beginPath();ctx.moveTo(w*percent,rim);
      ctx.quadraticCurveTo(w*percent,h*.55,w*(.5+(percent-.5)*.55),h-rim);
      ctx.globalAlpha=.41;ctx.stroke();
    }
    ctx.globalAlpha=1;
    ctx.fillStyle=accent.ink;ctx.strokeStyle=accent.mint;ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(w/2,h*.53,w*.35,0,Math.PI*2);ctx.fill();ctx.stroke();
    pressureCrest(w/2,h*.53,w*.66);
  }
  ctx.restore();
  if(!open)chip(t('chip.plateDoor'),cx,y-12,13,'#244d60','center');
}
function drawDoor(d){
  const {x,y,width:w,height:h,type,open,broken}=d;
  if(broken)return;
  if(type==='plate'){drawPressureGate(d);return;}
  ctx.save();
  const ink='#253c47',accent=MECH[type]||MECH.break;
  const inset=Math.min(w*.17,h*.15,8);
  if(open){
    // Hinges stay at the sides. No faint slab to mistake for a wall.
    ctx.fillStyle='#c3efd5';ctx.globalAlpha=.73;
    for(const px of [x+2,x+w-5])for(const py of [y+3,y+h-8])
      ctx.fillRect(px,py,3,5);
    ctx.restore();return;
  }
  const finish=ctx.createLinearGradient(x,y,x+w,y+h);
  finish.addColorStop(0,accent);finish.addColorStop(1,ink);
  ctx.fillStyle=finish;ctx.strokeStyle=ink;ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(x+1,y+1,w-2,h-2,4);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#fff5c56b';ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(x+inset,y+inset,w-2*inset,h-2*inset,3);ctx.stroke();
  const mx=x+w/2,my=y+h/2,disc=Math.min(w,h)*.31;
  ctx.fillStyle='#243744';ctx.strokeStyle=accent;ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(mx,my,disc,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#ffefcf';mechanismMark(type,mx,my,disc*1.75);
  ctx.restore();
  chip(type==='key'?t('chip.keyDoor'):t('chip.breakDoor'),x,y-12,13,'#2d5a6b');
}
function drawPlate(p, stepButton=false){
  const {x,y,width:w,height:h,on}=p, bottom=y+h, mx=x+w/2;
  const capHeight=h*(on?.43:.7), capY=on?y+h*.27:y+.5;
  ctx.save();ctx.lineJoin='round';
  ctx.fillStyle=seaGlass.ink;
  ctx.beginPath();ctx.roundRect(x,bottom-h*.43,w,h*.43,3);ctx.fill();
  const glass=ctx.createLinearGradient(0,capY,0,bottom);
  glass.addColorStop(0,on?seaGlass.pearl:seaGlass.mint);
  glass.addColorStop(.45,on?seaGlass.mint:seaGlass.blue);
  glass.addColorStop(1,seaGlass.deep);
  ctx.fillStyle=glass;ctx.strokeStyle=seaGlass.ink;ctx.lineWidth=1.1;
  ctx.beginPath();ctx.moveTo(x+2,capY+capHeight);
  ctx.lineTo(x+w*.12,capY);ctx.lineTo(x+w*.88,capY);
  ctx.lineTo(x+w-2,capY+capHeight);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle=on?seaGlass.pearl:'#247689';
  for(const px of [x+w*.19,x+w*.81]){
    ctx.beginPath();ctx.arc(px,capY+capHeight*.54,Math.min(2.3,h*.135),0,2*Math.PI);ctx.fill();
  }
  pressureCrest(mx,capY+capHeight*.58,Math.min(on?13:16,capHeight*1.42),on);
  ctx.restore();
  if(!stepButton)chip(`${p.weight} / ${p.threshold}`,mx,p.y-8,13,on?'#1e625f':'#2d5a6b','center');
}
function drawGoal(g){
  const mx=g.x+g.width/2, floor=g.y+g.height;
  ctx.save();
  ctx.translate(mx,g.y+g.height*.57);
  ctx.scale(g.width*.58,g.height*.64);
  const aura=ctx.createRadialGradient(0,0,.13,0,0,1);
  aura.addColorStop(0,'#fff1b066');aura.addColorStop(.58,'#ffdf9650');aura.addColorStop(1,'#ffe2a400');
  ctx.fillStyle=aura;ctx.fillRect(-1,-1,2,2);
  ctx.restore();
  ctx.save();
  // A soft floor accent marks the real gathering width, even when the door is narrower.
  ctx.strokeStyle='#fff1b6b0';ctx.lineCap='round';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.moveTo(g.x+3,floor-2);ctx.lineTo(g.x+g.width-3,floor-2);ctx.stroke();
  if(art.door){
    const dh=g.height*1.1,dw=dh*art.door.width/art.door.height;
    ctx.drawImage(art.door,mx-dw/2,floor-dh,dw,dh);
  }else{
    ctx.fillStyle='#c98c5c';ctx.strokeStyle='#fff3bb';ctx.lineWidth=3;
    ctx.beginPath();ctx.roundRect(mx-g.width*.23,g.y+8,g.width*.46,g.height-10,[g.width*.23,g.width*.23,4,4]);ctx.fill();ctx.stroke();
  }
  ctx.restore();
  chip(t('goal.count',{n:state.fish.filter(f=>f.arrived).length}),mx,g.y-12,14,'#26554e','center');
}
function bakeBackdrop(){
  const layer=document.createElement('canvas');
  layer.width=canvas.width;layer.height=canvas.height;
  const ctx=layer.getContext('2d');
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
  drawTideBlooms(ctx);
  return layer;
}
let backdrop=bakeBackdrop();
const mobileViewport=matchMedia('(pointer: coarse), (max-width: 700px), (max-height: 500px) and (max-width: 1050px)');
function fitGameCamera(){
  const width=window.innerWidth;
  const height=window.innerHeight;
  const landscape=width>height;
  const compact=mobileViewport.matches;
  const availableHeight=Math.max(180,height-(landscape?112:206));
  const availableWidth=Math.min(1500,width)-(landscape?20:12);
  const viewWidth=compact?Math.min(LEVEL.width,landscape?920:600):Math.min(1152,LEVEL.width);
  const viewHeight=compact
    ?Math.min(LEVEL.height,Math.round(viewWidth*availableHeight/Math.max(availableWidth,1)))
    :Math.min(792,LEVEL.height);
  if(canvas.width===viewWidth&&canvas.height===viewHeight)return;
  canvas.width=viewWidth;
  canvas.height=viewHeight;
  backdrop=bakeBackdrop();
  cameraReady=false;
}
fitGameCamera();
window.addEventListener('resize',fitGameCamera);
mobileViewport.addEventListener('change',fitGameCamera);
const outfitImages=new Map();
function drawFishOutfit(f,bounds,action,frame){
  const pieces=shell?.outfit(f.id);
  if(!pieces?.length)return;
  ctx.save();
  ctx.translate(bounds.left+bounds.width/2,bounds.top);
  if(f.facing<0)ctx.scale(-1,1);
  for(const item of pieces){
    const {src,fit:[center,top,width]}=item;
    const attached=wornAccessorySource(item,action);
    const worn=attached||wornTopSource(item,action);
    const imagePath=worn||src;
    let art=outfitImages.get(imagePath);
    if(!art){
      art=new Image();
      art.src=imagePath;
      outfitImages.set(imagePath,art);
    }
    if(!art.naturalWidth)continue;
    if(worn){
      const fw=art.naturalWidth/5;
      const ww=bounds.width*(attached?2:1);
      const hh=bounds.height*(attached?1.5:1);
      ctx.drawImage(art,frame*fw,0,fw,art.naturalHeight,-ww/2,bounds.height-hh,ww,hh);
      continue;
    }
    const w=width*bounds.width;
    ctx.drawImage(art,(center-.5)*bounds.width-w/2,top*bounds.height,w,w*art.naturalHeight/art.naturalWidth);
  }
  ctx.restore();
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
  ctx.drawImage(backdrop,0,0);
  ctx.save();ctx.translate(-cameraX,-cameraY);
  if(terrainLayer)ctx.drawImage(terrainLayer,0,0);
  else for(const p of LEVEL.platforms){
    ctx.fillStyle='#4d6f9f';
    if(p.height>60){const rock=ctx.createLinearGradient(0,p.y,0,p.y+p.height);rock.addColorStop(0,'#4d6f9f');rock.addColorStop(1,'#2b4468');ctx.fillStyle=rock;}
    ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,p.height,6);ctx.fill();
    ctx.fillStyle='#7cc04a';ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,Math.min(9,p.height),5);ctx.fill();
    ctx.strokeStyle='#2f4a6f';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(p.x,p.y,p.width,p.height,6);ctx.stroke();
  }
  for(const c of state.currents||[])drawCurrent(c);
  for(const label of LEVEL.labels||[])chip(labelText(label),label.x,label.y,16,'#23414d');
  for(const plank of state.planks||[])drawPlank(plank,true);
  for(const seesaw of state.seesaws||[])drawSeesaw(seesaw);
  for(const platform of state.platePlatforms||[])drawPlatePlatform(platform);
  for(const tower of state.crateTowers||[])drawCrateTower(tower);
  for(const b of state.boxes)drawCrate(b);
  for(const d of state.doors)drawDoor(d);
  for(const k of state.keys){
    if(k.collected)continue;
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
    const mx=k.x+k.width/2,my=k.y+k.height*.52,size=Math.min(k.width,k.height);
    ctx.save();ctx.translate(mx,my);ctx.rotate(-Math.PI*.28);
    ctx.strokeStyle='#513d2d';mechanismMark('key',1,1,size*1.05);
    ctx.strokeStyle='#ffdf83';mechanismMark('key',0,0,size);
    ctx.strokeStyle='#fff9ce';mechanismMark('key',-.5,-.5,size*.84);
    ctx.restore();
  }
  drawGoal(LEVEL.goal);
  const stepButtons=new Set(state.platePlatforms.map(p=>p.plateId));
  for(const p of state.plates)if(!stepButtons.has(p.id))drawPlate(p);
  // Keep the swing behind fish sprites and the active selection outline.
  for(const swing of state.swings||[])drawSwing(swing);
  for(const f of state.fish){
    if(Math.abs(f.vx)>1)f.facing=f.vx<0?-1:1;
    const action=f.grounded?(Math.abs(f.vx)>1?'run':'idle'):'jump';
    const strip=art.fish[`${'ABC'[f.id]}/${action}`];
    const cx=f.x+f.width/2;
    ctx.save();ctx.globalAlpha=0.16;ctx.fillStyle='#123a4a';ctx.beginPath();ctx.ellipse(cx,f.y+f.height-2,f.width*0.46,5,0,0,Math.PI*2);ctx.fill();ctx.restore();
    let frame=0,spriteTop=f.y,drawn={left:f.x,top:f.y,width:f.width,height:f.height};
    if(strip){
      const fw=strip.width/5,fh=strip.height;
      frame=action==='jump'?(f.vy<-250?0:f.vy<0?1:f.vy<250?2:3):Math.floor(state.elapsed*(action==='run'?12:5)+f.id*1.7)%5;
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
    if(strip)drawFishOutfit(f,drawn,action,frame);
    f.drawn=drawn;
    if(f.id===state.selected){ctx.strokeStyle='#ffd75e';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(drawn.left-4,drawn.top-4,drawn.width+8,drawn.height+8,7);ctx.stroke();text('▼',cx,drawn.top-10,14,'#8a6100','center');}
    if(f.arrived)text('✓',cx,drawn.top-14,15,'#2f6b4d','center');
  }
  // Step buttons stay visible in the foreground, even under a fish's sprite.
  for(const p of state.plates)if(stepButtons.has(p.id))drawPlate(p,true);
  ctx.restore();
  shell?.sync();
  updateTouchFish();
  const message=document.getElementById('message');const shown=translateMessage(state.message,LEVEL);if(message.textContent!==shown)message.textContent=shown;
  document.getElementById('pause').textContent=t(state.paused?'action.resume':'action.pause');
  const clock=document.getElementById('shell-clock');if(clock)clock.textContent=String(Math.floor(state.elapsed/60)).padStart(2,'0')+':'+String(Math.floor(state.elapsed)%60).padStart(2,'0');
}
function applyLanguage(){
  applyStatic(document);
  document.getElementById('lan-create-password').placeholder=t('lan.createPlaceholder');
  document.getElementById('lan-join-password').placeholder=t('lan.joinPlaceholder');
  document.getElementById('lan-toggle').textContent=lanSession?t('lan.inRoom',{fish:fishName(lanRole)}):t('lan.toggle');
  if(!lanSession)document.getElementById('lan-status').textContent=t('lan.notConnected');
  for(const [i,button] of touchFish.entries())button.setAttribute('aria-label',fishName(i));
  document.documentElement.lang=getLang()==='en'?'en':'zh-CN';
  document.getElementById('title').textContent=levelText(LEVEL,'title');


  document.title=levelText(LEVEL,'title')+' · 送小鱼回家';
  const langLabel=getLang()==='en'?'中文':'EN';
  for(const button of [document.getElementById('lang'),document.getElementById('lang-fullscreen')]){
    button.textContent=langLabel;button.setAttribute('aria-pressed',String(getLang()==='en'));
  }
  rebuildPicker();updateNextText();updateSound();syncFullscreen();
  if(shell&&shell.screen!=='game')shell.show(shell.screen,{focus:false});
  document.getElementById('pause').textContent=t(state.paused?'action.resume':'action.pause');
}
const toggleLanguage=()=>{setLang(getLang()==='en'?'zh':'en');applyLanguage();};
document.getElementById('lang').onclick=toggleLanguage;
document.getElementById('lang-fullscreen').onclick=toggleLanguage;
applyLanguage();
function frame(t){
  const dt=last?Math.min((t-last)/1000,0.1):0;last=t;
  if(lanSwitching||lanNavigating){requestAnimationFrame(frame);return;}
  if(resetStart!==null && t-resetStart>=700)reset();
  const playing=shell.screen==='game';
  if(!playing||(lanSession&&!lanHost)){
    accumulator=0;
    if(lanSession&&!lanHost)sendGuestInput(t);
  }else{
    accumulator=Math.min(accumulator+dt,0.05);
    while(accumulator>=1/120){
      const before=audioSnapshot(state);
      if(lanSession&&lanHost){
        const inputsFresh=t-lanLastControlResponse<1000;
        for(let role=0;role<3;role++){
          const remote=inputsFresh?lanRemoteInputs[role]:null;
          const input=role===lanRole?localInput():remote||{axis:0,jump:false,dash:false};
          state.selected=role;
          step(state,input,1/360,{movementScale:3,preserveVelocity:true});
          if(remote)remote.jump=false;
        }
        state.selected=lanRole;
      }else{
        step(state,localInput(),1/120);
      }
      for(const event of soundEvents(before,state))audio.play(event);
      jump=false;
      accumulator-=1/120;
    }
  }
  if(lanSession&&lanHost){
    const changed=lanLastBroadcast?.state!==state||lanLastBroadcast.paused!==state.paused
      ||lanLastBroadcast.completed!==state.completed;
    const interval=playing&&!state.paused&&!state.completed?50:750;
    if(changed||t-lanLastSnapshotPost>=interval)syncHost(t,{publish:true});
  }
  applyLanInterpolation(t);
  if(!playing){
    shell.sync();
    requestAnimationFrame(frame);
    return;
  }
  render(dt);requestAnimationFrame(frame);
}
shell=createShell({catalog,current:LEVEL,getLang,getState:()=>state,isCoop:()=>!!lanSession,canChangeLevel:()=>!lanSession||lanHost,reset,
  resume:()=>document.getElementById('pause').click(),
  onScreen:(next,previous)=>{if(next==='game')return;showMobileTools(false);keys.clear();clearTouch();jump=false;resetStart=null;if(previous==='game'&&next!=='result'&&!state.paused){if(lanSession&&!lanHost)postLan(`/api/rooms/action?roomId=${encodeURIComponent(lanSession.roomId)}`,{type:'pause'});else state.paused=true;}},
  go:changeLevel,audio,toggleLanguage});
document.getElementById('ocean-map').onclick=()=>{keys.clear();clearTouch();shell.show('map');};
let savedRoom;
try{savedRoom=JSON.parse(sessionStorage.getItem(lanStorageKey));}catch{}
if(savedRoom?.roomId&&savedRoom?.token){
  try{
    const room=await lanRequest(roomPath('session',savedRoom),{method:'GET',session:savedRoom});
    const session={...savedRoom,levelId:room.levelId,round:room.round,role:room.role};
    if(room.levelId!==id&&followRoom(room,session))return;
    shell.show('game');
    if(room.snapshot){
      state=room.snapshot;
      state.level=LEVEL;
    }
    enterLanRoom(session);
    setLanStatus(t('lan.roomStatus',{n:room.players.filter(Boolean).length}));
  }catch(error){
    if([401,404].includes(error.status)){
      try{sessionStorage.removeItem(lanStorageKey);}catch{}
    }
    if(shell.screen==='game')lanPanel.hidden=false;
    setLanStatus(t('lan.disconnected',{error:error.message}));
  }
}
requestAnimationFrame(frame);

}
start().catch(error=>{document.getElementById('message').textContent='加载失败：'+error.message;});
