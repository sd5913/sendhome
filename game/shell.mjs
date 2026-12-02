import {readProgress,writeProgress,completeLevel,equip,unlocked,formatTime} from './progress.mjs?v=shared-1';
const points=[[12,72],[23,49],[35,68],[45,39],[56,58],[66,28],[76,49],[85,24],[92,44]];
const names={none:['原本的我','Original'],sailor:['水手帽','Sailor cap'],coral:['珊瑚花','Coral bloom'],bubble:['气泡光环','Bubble halo']};
export function createShell({catalog,current,getLang,getState,isCoop,reset,go,audio,toggleLanguage,onScreen=()=>{},resume=()=>{getState().paused=false;}}){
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
  if(next==='home')html=`<div class="home-scene"><div class="shell-brand">SEND FISH HOME</div><p class="shell-kicker">${tr('一起出发，一起回家','A little different. Better together.')}</p><h2 class="home-title">${tr('送小鱼<br>回家','Find our<br>way home')}</h2><p class="home-copy">${tr('三位伙伴，一片大海。<br>每一次相遇，都是回家的方向。','Three friends. One ocean.<br>Find a way, together.')}</p><div class="home-actions">${button('continue',save.lastLevel?tr('继续冒险 →','Continue →'):tr('开始冒险 →','Start adventure →'),'primary')}${button('map',tr('海域地图','Ocean map'))}${button('lan',tr('和朋友一起玩','Play with friends'))}</div><div class="home-links">${button('wardrobe',tr('贝壳衣橱','Shell wardrobe'))}${button('settings',tr('设置与操作','Settings & controls'))}${button('credits',tr('制作名单','Credits'))}</div>${fishes()}<span class="home-coordinate">REEF 01 — DEEP OCEAN 09</span></div>`;
  else if(next==='map'){
   const path=points.map(([x,y],i)=>`${i?'L':'M'} ${x} ${y}`).join(' ');
   html=`${back()}${coins}<div class="map-heading"><p class="shell-kicker">THE WAY HOME</p><h2>${tr('沿着洋流，去冒险','Follow the current')}</h2><p>${tr('浅海 · 暗流 · 沉船 · 冰洞','Reef · Currents · Wreck · Ice cavern')}</p></div><div class="ocean-route"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/></svg>${campaign.map((e,i)=>{const [x,y]=points[i]||[50,50],open=demo||unlocked(save,campaign,i),record=save.records.solo[e.id];return `<button type="button" class="route-node ${save.rewards.includes(e.id)?'cleared':''}" data-level="${escape(e.id)}" style="--x:${x}%;--y:${y}%" ${open?'':'disabled'} aria-label="${title(e)}${open?'':tr('，未解锁',', locked')}"><span class="node-shell">${open?i+1:'⌑'}</span><span class="node-name">${title(e).split('·').pop()}</span><span class="node-time">${record?formatTime(record.best):save.rewards.includes(e.id)?tr('合作已完成','Co-op cleared'):open?tr('启程','Explore'):tr('待探索','Uncharted')}</span></button>`;}).join('')}<span class="map-region region-one">SUNLIT REEF</span><span class="map-region region-two">THE BLUE PASSAGE</span><span class="map-region region-three">HOMEWARD</span></div><div class="map-bottom">${button('demo',demo?tr('展示模式：开（全部可选）','Showcase: on (all levels)'):tr('展示模式：关','Showcase: off'))}<span>${save.rewards.length} / ${campaign.length} ${tr('海域已探索','waters explored')}</span></div>`;
  }else if(next==='pause')html=`<div class="shell-dialog"><p class="shell-kicker">TAKE A BREATH</p><h2>${tr('歇一会，再出发','Take a breath')}</h2><p>${tr('暂停期间不计时','The clock is paused')}</p>${button('resume',tr('继续游玩 →','Resume →'),'primary')}${button('retry',tr('重新开始','Try again'))}${button('map',tr('返回海图','Ocean map'))}${button('settings',tr('设置与操作','Settings & controls'))}</div>`;
  else if(next==='result'){
   const s=getState(),preview=new URLSearchParams(location.search).get('done')==='1';
   html=`<div class="result-scene"><p class="shell-kicker">${tr('三位伙伴，一个也不少','ALL THREE, HOME TOGETHER')}</p><h2>${tr('这一程，完成！','A journey, complete!')}</h2><p>${title(current)} · ${isCoop()?tr('合作模式','Co-op'):tr('单人模式','Solo')}</p><div class="result-time">${formatTime(s.elapsed)}</div><p class="result-record">${preview?tr('预览结算 · 不计入存档','Preview · not saved'):result?.newBest?tr('✦ 刷新个人最佳','✦ A new personal best'):tr('每一次合作，都值得庆祝','Every little journey counts')}</p><div class="result-metrics"><span>${tr('最佳用时','Best time')}<strong>${formatTime(result?.best??s.elapsed)}</strong></span><span>${tr('跌落复位','Falls')}<strong>${s.falls||0}</strong></span><span>${tr('首次通关奖励','First-clear reward')}<strong>+${result?.reward||0} ◌</strong></span></div>${fishes()}<div class="result-actions">${campaign.findIndex(e=>e.id===current.id)<campaign.length-1&&current.id!=='mechanics-test'?button('next',tr('下一片海域 →','Next waters →'),'primary'):button('map',tr('冒险完成 · 查看海图','Adventure complete · Ocean map'),'primary')}${button('retry',tr('再挑战一次','Try again'))}${button('map',tr('返回海图','Ocean map'))}</div></div>`;
  }else if(next==='wardrobe')html=`${back()}${coins}<div class="wardrobe-scene"><p class="shell-kicker">LITTLE TREASURES</p><h2>${tr('贝壳衣橱','Shell wardrobe')}</h2><p>${tr('首次通过每关获得 1 枚贝壳。装饰只改变外观，仅在本机显示。','Earn one shell per first clear. Cosmetics never change abilities and display locally.')}</p><div class="wardrobe-tabs">${['A','B','C'].map((id,i)=>button('fish-'+i,`${tr('鱼','Fish')} ${id}`,fish===i?'selected':'')).join('')}</div><div class="wardrobe-preview"><div class="shell-fish fish-${'ABC'[fish]}"></div><span class="preview-accessory accessory-${save.equipped[fish]}"></span></div><div class="wardrobe-items">${Object.entries(names).map(([id,label])=>{const owned=save.owned.includes(id),cost=id==='none'?0:id==='sailor'?1:2;return `<button type="button" data-equip="${id}" ${!owned&&save.shells<cost?'disabled':''} class="${save.equipped[fish]===id?'selected':''}"><span class="item-icon icon-${id}">${{none:'○',sailor:'⚓',coral:'✿',bubble:'◌'}[id]}</span>${label[getLang()==='en'?1:0]}<small>${save.equipped[fish]===id?tr('已装备','Equipped'):owned?tr('已拥有 · 装备','Owned · Equip'):`${cost} ◌`}</small></button>`;}).join('')}</div></div>`;
  else if(next==='settings')html=`<div class="shell-dialog">${button('back',tr('← 返回','← Back'),'shell-back')}<p class="shell-kicker">MAKE YOURSELF AT HOME</p><h2>${tr('轻松一点玩','Play your way')}</h2>${button('sound',audio.muted?tr('音效：关闭','Sound: off'):tr('音效：开启','Sound: on'))}${button('language',getLang()==='en'?'中文':'English')}<div class="controls-sheet"><p>← → / A D　${tr('移动','Move')}</p><p>W / Space / ↑　${tr('跳跃','Jump')}</p><p>1 2 3 / Tab　${tr('切换伙伴，也可点击小鱼','Switch friends, or click a fish')}</p><p>Shift　${tr('冲刺','Dash')}　Esc　${tr('暂停','Pause')}</p></div><small>${tr('进度仅保存在本浏览器；换设备或清除浏览器数据不会同步。','Progress is stored in this browser only; it does not sync between devices.')}<br>${storageOK?'':tr('当前无法保存，请检查浏览器存储权限。','Storage is unavailable; progress cannot be saved.')}</small></div>`;
  else if(next==='credits')html=`<div class="shell-dialog">${back()}<p class="shell-kicker">MADE TOGETHER</p><h2>${tr('感谢每一位伙伴','Made with friends')}</h2><p>${tr('由 sendhome 项目小组共同制作。','Created by the sendhome project team.')}</p><p>${tr('玩法参考 Home Sheep Home；关卡与海底视觉见项目设计记录。代码、音效与文档有 AI 工具辅助。','Inspired by Home Sheep Home. See our repository for level and art records. AI tools assisted code, sound and documentation.')}</p><a href="https://github.com/sd5913/sendhome" target="_blank" rel="noopener">${tr('项目、素材与制作记录 ↗','Project, credits & development log ↗')}</a></div>`;
  root.innerHTML=html;root.className='adventure-shell screen-'+next;
  if(focus)root.focus({preventScroll:true});
 }
 function navigate(id){
  if(isCoop()&&!confirm(tr('切换海域会离开当前房间，所有玩家需要在新关卡重新加入。继续吗？','Changing waters leaves this room. Everyone must rejoin on the next level. Continue?')))return;
  save.lastLevel=id;persist();go(id);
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
  if(a==='demo'){demo=!demo;show('map',{focus:false});return;}
  if(a==='sound'){document.getElementById('sound').click();show('settings',{focus:false});return;}
  if(a==='language'){toggleLanguage();show('settings',{focus:false});return;}
  if(a==='lan'){getState().paused=false;show('game');document.getElementById('lan-toggle').click();return;}
  if(a==='back'){show(previous);return;}
  if(a==='settings'){previous=screen;show('settings');return;}
  if(a==='map'||a==='home'||a==='wardrobe'||a==='credits'){show(a);return;}
 });
 const api={get screen(){return screen;},get cosmetics(){return save.equipped;},show,reset(){recorded=false;result=null;awaitingRestart=true;},sync(){
  const s=getState();if(awaitingRestart){if(s.completed)return;awaitingRestart=false;}if(s.completed&&!recorded){recorded=true;result=new URLSearchParams(location.search).get('done')==='1'?null:completeLevel(save,current.id,s.elapsed,isCoop()?'coop':'solo');persist();show('result');}
  else if(s.paused&&screen==='game')show('pause');
  else if(!s.paused&&screen==='pause')show('game');
 }};
 show(new URLSearchParams(location.search).get('play')==='1'?'game':'home',{focus:false});return api;
}
