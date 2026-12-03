import {readProgress,writeProgress,completeLevel,equip,unlocked,formatTime} from './progress.mjs?v=shared-1';
const mapPoints=[[13,64],[21,41],[30,60],[40,34],[50,61],[60,37],[72,55],[81,28],[90,52]];
const narrowMapPoints=[[22,28],[50,26],[78,28],[78,48],[50,47],[22,48],[22,68],[50,69],[78,68]];
const routePath=points=>points.map(([x,y],i)=>{
 if(i===0)return `M ${x} ${y}`;
 const [lastX,lastY]=points[i-1];
 const middleX=(lastX+x)/2;
 return `C ${middleX} ${lastY}, ${middleX} ${y}, ${x} ${y}`;
}).join(' ');
const names={none:['原本的我','Original'],sailor:['水手帽','Sailor cap'],coral:['珊瑚花','Coral bloom'],bubble:['气泡光环','Bubble halo']};
export function createShell({catalog,current,getLang,getState,isCoop,canChangeLevel,reset,go,audio,toggleLanguage,onScreen=()=>{},resume=()=>{getState().paused=false;}}){
 let storage;try{storage=localStorage;}catch{storage={getItem:()=>null,setItem:()=>{throw Error('storage unavailable');}};}
 const save=readProgress(storage),campaign=catalog.filter(x=>x.id!=='mechanics-test');
 const root=document.createElement('section');root.className='adventure-shell';root.setAttribute('aria-label','Adventure menu');root.tabIndex=-1;
 document.querySelector('.canvas-box').append(root);
 let screen='home',demo=false,fish=0,recorded=false,result=null,previous='home',awaitingRestart=false;
 const tr=(zh,en)=>getLang()==='en'?en:zh;
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const title=e=>escape(getLang()==='en'?(e.title_en||e.title):e.title);
 let storageOK=true;
 const persist=()=>{storageOK=writeProgress(save,storage);};
 const button=(action,label,cls='')=>`<button type="button" data-action="${action}" class="${cls}">${label}</button>`;
 const back=()=>button('home',tr('← 返回','← Back'),'shell-back');
 const fishes=()=>`<div class="shell-fishes" aria-hidden="true">${['C','B','A'].map(id=>`<div class="shell-fish fish-${id}"></div>`).join('')}</div>`;
 function show(next,{focus=true}={}){
  onScreen(next,screen);screen=next;root.hidden=next==='game';document.body.dataset.screen=next;
  if(next==='game'){root.innerHTML='';return;}
  const coins=`<span class="shell-coins">◌ ${save.shells} ${tr('贝壳','shells')}</span>`;
  let html='';
  if(next==='home'){
   const sign=(action,icon,label)=>button(action,`<span class="sign-icon" aria-hidden="true">${icon}</span><span>${label}</span>`,'cover-sign');
   html=`<div class="home-scene" lang="en">
    <h2 class="home-title">Send Fish<br>Home</h2>
    <nav class="cover-signpost" aria-label="Main menu">
      ${sign('continue','▶',save.lastLevel?'Continue Game':'Start Game')}
      ${sign('map','⌁','Select Level')}
      ${sign('lan','♧','Play with Friends')}
      ${sign('settings','⚙','Settings')}
      ${sign('wardrobe','✿','Shell Wardrobe')}
    </nav>
    ${fishes()}
    <div class="cover-credits">${button('credits','Credits')}</div>
   </div>`;
  }
  else if(next==='map'){
   const nodes=campaign.map((level,i)=>{
    const [x,y]=mapPoints[i];
    const [narrowX,narrowY]=narrowMapPoints[i];
    const cleared=save.rewards.includes(level.id);
    const open=canChangeLevel()&&(demo||unlocked(save,campaign,i));
    const best=save.records.solo[level.id]?.best;
    const status=best!=null?formatTime(best):cleared?'Cleared':open?'Ready':'Locked';
    const name=escape(level.title_en||level.title);
    return `<button type="button" class="route-node ${cleared?'cleared':''}" data-level="${escape(level.id)}"
      style="--x:${x}%;--y:${y}%;--nx:${narrowX}%;--ny:${narrowY}%"
      ${open?'':'disabled'} aria-label="${name}, ${status}" title="${name}">
      <span class="node-shell" aria-hidden="true">${i+1}</span>
      <span class="node-time" aria-hidden="true">${cleared?'★ ':''}${status}</span>
    </button>`;
   }).join('');
   html=`<div class="chart-scene" lang="en">
    ${button('home','← Back','shell-back chart-back')}
    <h2 class="sr-only">Select Level</h2>
    ${canChangeLevel()?'':'<p class="chart-host-note">The host chooses the level.</p>'}
    <span class="chart-progress" aria-label="${save.rewards.length} of ${campaign.length} levels cleared">✦ ${save.rewards.length}/${campaign.length}</span>
    <div class="ocean-route">
     <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path class="chart-wide-path" d="${routePath(mapPoints)}"/>
      <path class="chart-narrow-path" d="${routePath(narrowMapPoints)}"/>
     </svg>
     ${nodes}
    </div>
    <div class="map-bottom"><button type="button" data-action="demo" class="chart-demo" aria-pressed="${demo}" ${canChangeLevel()?'':'disabled'}>Showcase Mode</button></div>
   </div>`;
  }else if(next==='pause')html=`<div class="shell-dialog"><p class="shell-kicker">TAKE A BREATH</p><h2>${tr('歇一会，再出发','Take a breath')}</h2><p>${tr('暂停期间不计时','The clock is paused')}</p>${button('resume',tr('继续游玩 →','Resume →'),'primary')}${button('retry',tr('重新开始','Try again'))}${button('map',tr('返回海图','Ocean map'))}${button('settings',tr('设置与操作','Settings & controls'))}</div>`;
  else if(next==='result'){
   const s=getState(),preview=new URLSearchParams(location.search).get('done')==='1';
   html=`<div class="result-scene"><p class="shell-kicker">${tr('三位伙伴，一个也不少','ALL THREE, HOME TOGETHER')}</p><h2>${tr('这一程，完成！','A journey, complete!')}</h2><p>${title(current)} · ${isCoop()?tr('合作模式','Co-op'):tr('单人模式','Solo')}</p><div class="result-time">${formatTime(s.elapsed)}</div><p class="result-record">${preview?tr('预览结算 · 不计入存档','Preview · not saved'):result?.newBest?tr('✦ 刷新个人最佳','✦ A new personal best'):tr('每一次合作，都值得庆祝','Every little journey counts')}</p><div class="result-metrics"><span>${tr('最佳用时','Best time')}<strong>${formatTime(result?.best??s.elapsed)}</strong></span><span>${tr('跌落复位','Falls')}<strong>${s.falls||0}</strong></span><span>${tr('首次通关奖励','First-clear reward')}<strong>+${result?.reward||0} ◌</strong></span></div>${fishes()}<div class="result-actions">${campaign.findIndex(e=>e.id===current.id)<campaign.length-1&&current.id!=='mechanics-test'?(canChangeLevel()?button('next',tr('下一片海域 →','Next waters →'),'primary'):`<p>${tr('等待房主切换关卡','Waiting for the host to choose the next level')}</p>`):button('map',tr('冒险完成 · 查看海图','Adventure complete · Ocean map'),'primary')}${button('retry',tr('再挑战一次','Try again'))}${button('map',tr('返回海图','Ocean map'))}</div></div>`;
  }else if(next==='wardrobe')html=`${back()}${coins}<div class="wardrobe-scene"><p class="shell-kicker">LITTLE TREASURES</p><h2>${tr('贝壳衣橱','Shell wardrobe')}</h2><p>${tr('首次通过每关获得 1 枚贝壳。装饰只改变外观，仅在本机显示。','Earn one shell per first clear. Cosmetics never change abilities and display locally.')}</p><div class="wardrobe-tabs">${['A','B','C'].map((id,i)=>button('fish-'+i,`${tr('鱼','Fish')} ${id}`,fish===i?'selected':'')).join('')}</div><div class="wardrobe-preview"><div class="shell-fish fish-${'ABC'[fish]}"></div><span class="preview-accessory accessory-${save.equipped[fish]}"></span></div><div class="wardrobe-items">${Object.entries(names).map(([id,label])=>{const owned=save.owned.includes(id),cost=id==='none'?0:id==='sailor'?1:2;return `<button type="button" data-equip="${id}" ${!owned&&save.shells<cost?'disabled':''} class="${save.equipped[fish]===id?'selected':''}"><span class="item-icon icon-${id}">${{none:'○',sailor:'⚓',coral:'✿',bubble:'◌'}[id]}</span>${label[getLang()==='en'?1:0]}<small>${save.equipped[fish]===id?tr('已装备','Equipped'):owned?tr('已拥有 · 装备','Owned · Equip'):`${cost} ◌`}</small></button>`;}).join('')}</div></div>`;
  else if(next==='settings')html=`<div class="shell-dialog">${button('back',tr('← 返回','← Back'),'shell-back')}<p class="shell-kicker">MAKE YOURSELF AT HOME</p><h2>${tr('轻松一点玩','Play your way')}</h2>${button('sound',audio.muted?tr('音效：关闭','Sound: off'):tr('音效：开启','Sound: on'))}${button('language',getLang()==='en'?'中文':'English')}<div class="controls-sheet"><p>← → / A D　${tr('移动','Move')}</p><p>W / Space / ↑　${tr('跳跃','Jump')}</p><p>1 2 3 / Tab　${tr('切换伙伴，也可点击小鱼','Switch friends, or click a fish')}</p><p>Shift　${tr('冲刺','Dash')}　Esc　${tr('暂停','Pause')}</p></div><small>${tr('进度仅保存在本浏览器；换设备或清除浏览器数据不会同步。','Progress is stored in this browser only; it does not sync between devices.')}<br>${storageOK?'':tr('当前无法保存，请检查浏览器存储权限。','Storage is unavailable; progress cannot be saved.')}</small></div>`;
  else if(next==='credits')html=`<div class="shell-dialog">${back()}<p class="shell-kicker">MADE TOGETHER</p><h2>${tr('感谢每一位伙伴','Made with friends')}</h2><p>${tr('由 sendhome 项目小组共同制作。','Created by the sendhome project team.')}</p><p>${tr('玩法参考 Home Sheep Home；关卡与海底视觉见项目设计记录。代码、音效与文档有 AI 工具辅助。','Inspired by Home Sheep Home. See our repository for level and art records. AI tools assisted code, sound and documentation.')}</p><a href="https://github.com/sd5913/sendhome" target="_blank" rel="noopener">${tr('项目、素材与制作记录 ↗','Project, credits & development log ↗')}</a></div>`;
  if(next==='map'||next==='result')html+='<p class="shell-lan-status" role="status" hidden></p>';
  root.innerHTML=html;root.className='adventure-shell screen-'+next;root.setAttribute('aria-label',next==='home'?'Main menu':next==='map'?'Select Level':tr('冒险菜单','Adventure menu'));
  if(focus)root.focus({preventScroll:true});
 }
 function rememberLevel(id){save.lastLevel=id;persist();}
 function navigate(id){
  if(!canChangeLevel())return;
  if(!isCoop())rememberLevel(id);
  go(id);
 }
 root.addEventListener('click',e=>{
  const level=e.target.closest('[data-level]');if(level){navigate(level.dataset.level);return;}
  const item=e.target.closest('[data-equip]');if(item){if(equip(save,fish,item.dataset.equip)){persist();audio.play('key');show('wardrobe',{focus:false});}return;}
  const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;audio.play('switch');
  if(a.startsWith('fish-')){fish=Number(a.slice(-1));show('wardrobe',{focus:false});return;}
  if(a==='continue'){navigate(save.lastLevel||campaign[0].id);return;}
  if(a==='resume'){resume();if(!getState().paused)show('game');return;}
  if(a==='retry'){reset();show('game');return;}
  if(a==='next'){const i=campaign.findIndex(e=>e.id===current.id);if(campaign[i+1])navigate(campaign[i+1].id);return;}
  if(a==='demo'){
   demo=!demo;
   show('map',{focus:false});
   root.querySelector('.chart-demo').focus({preventScroll:true});
   return;
  }
  if(a==='sound'){document.getElementById('sound').click();show('settings',{focus:false});return;}
  if(a==='language'){toggleLanguage();show('settings',{focus:false});return;}
  if(a==='lan'){getState().paused=false;show('game');document.getElementById('lan-toggle').click();return;}
  if(a==='back'){show(previous);return;}
  if(a==='settings'){previous=screen;show('settings');return;}
  if(a==='map'||a==='home'||a==='wardrobe'||a==='credits'){show(a);return;}
 });
 const api={get screen(){return screen;},get cosmetics(){return save.equipped;},show,rememberLevel,
  report(message){
   const status=root.querySelector('.shell-lan-status');
   if(status){status.hidden=false;status.textContent=message;}
  },reset(){recorded=false;result=null;awaitingRestart=true;},sync(){
  const s=getState();if(awaitingRestart){if(s.completed)return;awaitingRestart=false;}if(s.completed&&!recorded){recorded=true;result=new URLSearchParams(location.search).get('done')==='1'?null:completeLevel(save,current.id,s.elapsed,isCoop()?'coop':'solo');persist();show('result');}
  else if(s.paused&&screen==='game')show('pause');
  else if(!s.paused&&screen==='pause')show('game');
 }};
 show(new URLSearchParams(location.search).get('play')==='1'?'game':'home',{focus:false});return api;
}
