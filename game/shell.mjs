import {readProgress,writeProgress,completeLevel,equip,unequip,unlocked,formatTime,COSMETICS,SLOTS,skinSource,outfitLayers,wornTopSource,wornAccessorySource} from './progress.mjs?v=shared-1';
const mapPoints=[[13,64],[21,41],[30,60],[40,34],[50,61],[60,37],[72,55],[81,28],[90,52]];
const narrowMapPoints=[[22,28],[50,26],[78,28],[78,48],[50,47],[22,48],[22,68],[50,69],[78,68]];
const routePath=points=>points.map(([x,y],i)=>{
 if(i===0)return `M ${x} ${y}`;
 const [lastX,lastY]=points[i-1];
 const middleX=(lastX+x)/2;
 return `C ${middleX} ${lastY}, ${middleX} ${y}, ${x} ${y}`;
}).join(' ');
const slotLabels={hat:['帽子','Hats'],top:['上衣','Tops'],accessory:['配饰','Accessories']};

const wardrobeShell=`<svg class="wardrobe-shell-icon" aria-hidden="true" viewBox="0 0 42 34"><path d="M19 32C11 31 2 24 2 17c0-4 3-7 6-7 0-5 6-7 10-4 3-6 10-5 13 0 5-1 8 2 8 6 6 8-7 17-16 20Z" fill="#ef9e9d" stroke="#5c4746" stroke-width="2.3" stroke-linejoin="round"/><path d="M9 13q4 12 10 16M17 8l4 20m8-20-6 20m13-14q-4 11-10 15" fill="none" stroke="#faebd9" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const fittingFrame=`<svg class="fitting-frame" viewBox="0 0 480 420" preserveAspectRatio="none" aria-hidden="true"><path d="M106 370c-47-46-71-94-48-130-38-35-26-94 18-114-14-45 18-80 62-80 20-45 70-47 102-24 31-24 82-20 104 23 43 0 73 35 61 79 43 22 55 78 17 114 23 40 0 88-47 132Z" fill="#bcded1" stroke="#5c5144" stroke-width="15" stroke-linejoin="round"/><path d="M106 370c-47-46-71-94-48-130-38-35-26-94 18-114-14-45 18-80 62-80 20-45 70-47 102-24 31-24 82-20 104 23 43 0 73 35 61 79 43 22 55 78 17 114 23 40 0 88-47 132Z" fill="none" stroke="#e8b981" stroke-width="10" stroke-linejoin="round"/><path d="m114 123 8-15m235 180 10-22" stroke="#e7f1da" stroke-width="4" stroke-linecap="round"/></svg>`;

export function createShell({catalog,current,getLang,getState,isCoop,canChangeLevel,reset,go,audio,toggleLanguage,onScreen=()=>{},resume=()=>{getState().paused=false;}}){
 let storage;try{storage=localStorage;}catch{storage={getItem:()=>null,setItem:()=>{throw Error('storage unavailable');}};}
 const save=readProgress(storage),campaign=catalog.filter(x=>x.id!=='mechanics-test');
 const outfits=save.equipped.map(outfitLayers);
 const root=document.createElement('section');root.className='adventure-shell';root.setAttribute('aria-label','Adventure menu');root.tabIndex=-1;
 document.querySelector('.canvas-box').append(root);
 let wardrobeSlot='top',tryOn=null;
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
  let html='';
  if(next==='home'){
   const sign=(action,icon,label)=>button(action,`<span class="sign-icon" aria-hidden="true">${icon}</span><span>${label}</span>`,'cover-sign');
   html=`<div class="home-scene" lang="en">
    <h2 class="sr-only">Little Fish Go Home</h2>
    <img class="home-cover-art" src="art/cover-handpainted-v3.webp" width="1672" height="941" alt="" fetchpriority="high">
    <nav class="cover-signpost" aria-label="Main menu">
      ${sign('continue','▶','Continue Game')}
      ${sign('map','⌁','Select Level')}
      ${sign('lan','♧','Play with Friends')}
      ${sign('settings','⚙','Settings')}
      ${sign('wardrobe','✿','Shell Wardrobe')}
    </nav>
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
  }else if(next==='wardrobe'){
   const equipped=save.equipped[fish];
   const items=COSMETICS.filter(item=>item.fish===fish&&item.slot===wardrobeSlot);
   const preview=items.find(item=>item.id===tryOn);
   const outfit=preview?{...equipped,[wardrobeSlot]:preview.id}:equipped;
   const owned=preview&&save.owned.includes(preview.id);
   const canEquip=preview&&(owned||save.shells>=preview.cost);
   const isWearing=preview&&equipped[wardrobeSlot]===preview.id;
   const status=preview
    ?(isWearing?tr('已装备：','Equipped: '):tr('试穿中：','Trying on: '))+tr(preview.zh,preview.en)
    :tr('当前搭配','Current outfit');
   const pick=(action,label,active)=>`<button type="button" data-action="${action}" aria-pressed="${active}" class="${active?'selected':''}">${label}</button>`;
   html=`<div class="wardrobe-scene wardrobe-shop" lang="${tr('zh-CN','en')}">
    <div class="tailor-header">
     ${button('home',`<span aria-hidden="true">‹</span> ${tr('返回','Back')}`,'tailor-wood tailor-back')}
     <h2 class="tailor-wood">${wardrobeShell}${tr('贝壳衣橱','Shell Wardrobe')}</h2>
     <div class="tailor-utilities">
      <span class="tailor-wood tailor-balance" aria-label="${save.shells} ${tr('枚贝壳','shells')}">${wardrobeShell}<strong>${save.shells}</strong></span>
      ${button('wardrobe-language',tr('English','中文'),'tailor-wood tailor-language')}
     </div>
    </div>
    <div class="wardrobe-shop-layout">
     <div class="shop-mirror">
      ${fittingFrame}
      <div class="wardrobe-tabs tailor-fish-nav" role="group" aria-label="${tr('选择小鱼','Choose a fish')}">${['A','B','C'].map((id,i)=>pick('fish-'+i,`<span class="sr-only">${tr('鱼','Fish')} </span>${id}`,fish===i)).join('')}</div>
      <div class="tailor-stage" aria-hidden="true"></div>
      <div class="shop-fish shop-fish-${'ABC'[fish]}">
       ${outfitLayers(outfit).map(item=>{const attached=wornAccessorySource(item);const worn=attached||wornTopSource(item);if(worn)return `<span aria-hidden="true" class="shop-worn-top${attached?' shop-worn-accessory':''}" style="background-image:url('${worn}')"></span>`;const [x,y,w]=item.fit;return `<img alt="" class="shop-layer" src="${skinSource(item.id)}" style="left:${x*100}%;top:${y*100}%;width:${w*100}%">`;}).join('')}
      </div>
      <p class="tailor-wood tailor-fit-label" role="status">${status}</p>
     </div>
     <div class="shop-catalog">
      <div class="wardrobe-tabs shop-slots" role="group" aria-label="${tr('商品分类','Item categories')}">${SLOTS.map(slot=>pick('slot-'+slot,tr(...slotLabels[slot]),slot===wardrobeSlot)).join('')}</div>
      <div class="wardrobe-items">${items.map(item=>{
       const label=tr(item.zh,item.en);
       const itemStatus=equipped[item.slot]===item.id?tr('已装备','Equipped'):save.owned.includes(item.id)?tr('已拥有','Owned'):null;
       return `<button type="button" data-preview="${item.id}" aria-pressed="${item.id===tryOn}" class="${item.id===tryOn?'selected':''}">
        <span class="tailor-item-art"><img src="${skinSource(item.id)}" alt=""></span><span class="tailor-item-name">${label}</span><small>${itemStatus||`${wardrobeShell}${item.cost}<span class="sr-only"> ${tr('贝壳','shell')}</span>`}</small></button>`;
      }).join('')}</div>
      <div class="shop-actions">
       ${preview&&!isWearing?`<button type="button" class="tailor-buy" data-action="equip-skin" ${canEquip?'':'disabled'}>${owned?tr('装备','Equip'):canEquip?tr('购买并装备','Buy & equip'):tr('贝壳不足','Not enough shells')}</button>`:''}
       ${equipped[wardrobeSlot]?button('remove-skin',tr('卸下','Remove'),'tailor-remove'):''}
      </div>
      <p class="tailor-hint">${tr('点单品免费试穿。贝壳在首次通关时获得。','Tap an item to try it on for free. Earn shells on first clears.')}</p>
     </div>
    </div>
   </div>`;
  }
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
 function refreshWardrobe(selector){
  show('wardrobe',{focus:false});
  root.querySelector(selector)?.focus({preventScroll:true});
 }
 root.addEventListener('click',e=>{
  const level=e.target.closest('[data-level]');if(level){navigate(level.dataset.level);return;}
  const item=e.target.closest('[data-preview]');
  if(item){
   tryOn=item.dataset.preview;
   refreshWardrobe(`[data-preview="${tryOn}"]`);
   return;
  }
  const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;audio.play('switch');
  if(a.startsWith('fish-')){fish=Number(a.slice(-1));tryOn=null;refreshWardrobe(`[data-action="${a}"]`);return;}
  if(a.startsWith('slot-')){wardrobeSlot=a.slice(5);tryOn=null;refreshWardrobe(`[data-action="${a}"]`);return;}
  if(a==='wardrobe-language'){toggleLanguage();root.querySelector('[data-action=wardrobe-language]')?.focus({preventScroll:true});return;}
  if(a==='equip-skin'){
   if(equip(save,fish,tryOn)){outfits[fish]=outfitLayers(save.equipped[fish]);persist();audio.play('key');refreshWardrobe(`[data-preview="${tryOn}"]`);}
   return;
  }
  if(a==='remove-skin'){
   unequip(save,fish,wardrobeSlot);outfits[fish]=outfitLayers(save.equipped[fish]);tryOn=null;persist();refreshWardrobe(`[data-action="slot-${wardrobeSlot}"]`);return;
  }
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
  if(a==='map'||a==='home'||a==='wardrobe'||a==='credits'){tryOn=null;show(a);return;}
 });
 const api={get screen(){return screen;},outfit(fish){return outfits[fish];},show,rememberLevel,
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
