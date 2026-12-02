export const SAVE_KEY='sendhome-progress-v1';
export const COSMETICS=[{id:'none',cost:0},{id:'sailor',cost:1},{id:'coral',cost:2},{id:'bubble',cost:2}];
export function freshProgress(){return {version:1,records:{solo:{},coop:{}},rewards:[],shells:0,owned:['none'],equipped:['none','none','none'],lastLevel:null};}
export function readProgress(storage){
 const p=freshProgress();try{
  const raw=JSON.parse(storage.getItem(SAVE_KEY));if(raw?.version!==1)return p;
  for(const mode of ['solo','coop'])for(const [id,r] of Object.entries(raw.records?.[mode]||{}))if(/^level-[1-9]$/.test(id)&&Number.isFinite(r.best)&&r.best>=0&&Number.isFinite(r.last)&&r.last>=0)p.records[mode][id]={best:r.best,last:r.last,clears:Math.max(1,Math.floor(Number(r.clears)||1))};
  p.rewards=[...new Set((Array.isArray(raw.rewards)?raw.rewards:[]).filter(id=>/^level-[1-9]$/.test(id)))];
  p.shells=Math.max(0,Math.min(9,Math.floor(Number(raw.shells)||0)));
  p.owned=[...new Set(['none',...(Array.isArray(raw.owned)?raw.owned:[]).filter(id=>COSMETICS.some(c=>c.id===id))])];
  p.equipped=[0,1,2].map(i=>p.owned.includes(raw.equipped?.[i])?raw.equipped[i]:'none');
  p.lastLevel=/^level-[1-9]$/.test(raw.lastLevel)?raw.lastLevel:null;
 }catch{}return p;
}
export function writeProgress(p,storage){try{storage.setItem(SAVE_KEY,JSON.stringify(p));return true;}catch{return false;}}
export function completeLevel(p,id,seconds,mode='solo'){
 if(!/^level-[1-9]$/.test(id)||!Number.isFinite(seconds)||seconds<0||!['solo','coop'].includes(mode))return null;
 const previous=p.records[mode][id];const first=!p.rewards.includes(id);const best=!previous||seconds<previous.best;
 p.records[mode][id]={best:Math.min(seconds,previous?.best??Infinity),last:seconds,clears:(previous?.clears||0)+1};
 if(first){p.rewards.push(id);p.shells++;}p.lastLevel=id;
 return {newBest:best,reward:first?1:0,best:p.records[mode][id].best};
}
export function equip(p,fish,id){
 const item=COSMETICS.find(c=>c.id===id);if(!item||![0,1,2].includes(fish))return false;
 if(!p.owned.includes(id)){if(p.shells<item.cost)return false;p.shells-=item.cost;p.owned.push(id);}
 p.equipped[fish]=id;return true;
}
export function unlocked(p,campaign,index){return index===0||p.rewards.includes(campaign[index-1]?.id);}
export function formatTime(seconds){const t=Math.max(0,Math.floor(seconds*100));return `${String(Math.floor(t/6000)).padStart(2,'0')}:${String(Math.floor(t/100)%60).padStart(2,'0')}.${String(t%100).padStart(2,'0')}`;}
