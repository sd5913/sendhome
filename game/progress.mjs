export const SAVE_KEY='sendhome-progress-v1';
export const SLOTS=['hat','top','accessory'];
const collections=[
 [
  [['snorkel','Snorkel Mask','潜水镜',.63,.16,.61],['baseball','Baseball Cap','棒球帽',.55,-.24,.70],['flower','Flower Hat','花草帽',.52,-.22,.73]],
  [['sailor','Sailor Shirt','水手服'],['star','Star Tee','星星 T 恤'],['cape','Little Cape','小披风']],
  [['bow','Bow Tie','领结',.55,.55,.39],['bag','Shell Bag','贝壳小包',.27,.60,.36],['balloon','Balloon','气球',.08,.15,.46]]
 ],
 [
  [['aviator','Aviator Cap','飞行员帽',.62,-.17,.59],['beanie','Knit Beanie','针织帽',.62,-.24,.54],['pirate','Pirate Hat','海盗帽',.62,-.17,.68]],
  [['explorer','Explorer Vest','探险背心'],['stripes','Striped Shirt','条纹衫'],['hoodie','Hoodie','连帽卫衣']],
  [['monocle','Monocle','单片眼镜',.76,.32,.25],['scarf','Scarf','围巾',.67,.58,.56],['necklace','Shell Necklace','贝壳项链',.67,.58,.50]]
 ],
 [
  [['captain','Captain’s Hat','船长帽',.42,-.20,.64],['cowboy','Cowboy Hat','牛仔帽',.42,-.22,.65],['chef-hat','Chef’s Hat','厨师帽',.42,-.28,.57]],
  [['sailor','Sailor Shirt','水手服'],['explorer','Explorer Vest','探险马甲'],['chef-coat','Chef’s Coat','厨师服']],
  [['goggles','Diving Goggles','潜水镜',.62,.23,.49],['camera','Camera','相机',.57,.57,.39],['ring','Life Ring','救生圈',.56,.59,.80]]
 ]
];
const topFit=[[.54,.56,.86],[.58,.60,.83],[.52,.43,1.01]];
export const COSMETICS=collections.flatMap((groups,fish)=>groups.flatMap((items,group)=>items.map(
 ([id,en,zh,x,y,width])=>({
  id:'abc'[fish]+'-'+id,src:skinSource('abc'[fish]+'-'+id),en,zh,fish,slot:SLOTS[group],cost:1,
  fit:x==null?topFit[fish]:[x,y,width],
 })
)));
const byId=new Map(COSMETICS.map(item=>[item.id,item]));
export function skinSource(id){return 'art/wardrobe-v1/'+id+'.png';}
export function wornTopSource(item,action='idle'){
 return item?.slot==='top'&&['idle','run','jump'].includes(action)?`art/worn-tops-v2/${item.id}-${action}.png`:null;
}
export function outfitLayers(equipped){
 return ['top','hat','accessory'].map(slot=>byId.get(equipped?.[slot])).filter(Boolean);
}
export function wornAccessorySource(item,action='idle'){
 return (item?.slot==='accessory'||item?.id==='a-snorkel')&&['idle','run','jump'].includes(action)
  ?`art/worn-accessories-v3/${item.id}-${action}.png`:null;
}
function emptyOutfit(){return {hat:null,top:null,accessory:null};}
const legacyPrices={sailor:1,coral:2,bubble:2};
export function freshProgress(){
 return {version:2,records:{solo:{},coop:{}},rewards:[],shells:0,owned:[],equipped:Array.from({length:3},emptyOutfit),lastLevel:null};
}
export function readProgress(storage){
 const p=freshProgress();try{
  const raw=JSON.parse(storage.getItem(SAVE_KEY));if(raw?.version!==1&&raw?.version!==2)return p;
  for(const mode of ['solo','coop'])for(const [id,r] of Object.entries(raw.records?.[mode]||{}))if(/^level-[1-9]$/.test(id)&&Number.isFinite(r.best)&&r.best>=0&&Number.isFinite(r.last)&&r.last>=0)p.records[mode][id]={best:r.best,last:r.last,clears:Math.max(1,Math.floor(Number(r.clears)||1))};
  p.rewards=[...new Set((Array.isArray(raw.rewards)?raw.rewards:[]).filter(id=>/^level-[1-9]$/.test(id)))];
  p.shells=Math.max(0,Math.min(9,Math.floor(Number(raw.shells)||0)));
  const owned=[...new Set(Array.isArray(raw.owned)?raw.owned:[])];
  if(raw.version===1){
   // Retired outfits become shell credit once the new save is written.
   for(const id of owned)if(Object.hasOwn(legacyPrices,id))p.shells+=legacyPrices[id];
  }else{
   p.owned=owned.filter(id=>byId.has(id));
   p.equipped.forEach((outfit,fish)=>{
    for(const slot of SLOTS){
     const id=raw.equipped?.[fish]?.[slot];
     const item=byId.get(id);
     if(item?.fish===fish&&item.slot===slot&&p.owned.includes(id))outfit[slot]=id;
    }
   });
  }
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
 const item=byId.get(id);if(!item||item.fish!==fish)return false;
 if(!p.owned.includes(id)){if(p.shells<item.cost)return false;p.shells-=item.cost;p.owned.push(id);}
 p.equipped[fish][item.slot]=id;return true;
}
export function unequip(p,fish,slot){
 if(!p.equipped[fish]||!SLOTS.includes(slot))return false;
 p.equipped[fish][slot]=null;
 return true;
}
export function unlocked(p,campaign,index){return index===0||p.rewards.includes(campaign[index-1]?.id);}
export function formatTime(seconds){const t=Math.max(0,Math.floor(seconds*100));return `${String(Math.floor(t/6000)).padStart(2,'0')}:${String(Math.floor(t/100)%60).padStart(2,'0')}.${String(t%100).padStart(2,'0')}`;}
