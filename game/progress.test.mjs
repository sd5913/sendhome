import test from 'node:test';
import assert from 'node:assert/strict';
import {freshProgress,readProgress,writeProgress,completeLevel,equip,unequip,unlocked,formatTime,outfitLayers,COSMETICS} from './progress.mjs';
test('first clear rewards once and records solo and coop independently',()=>{const p=freshProgress();assert.deepEqual(completeLevel(p,'level-1',31),{newBest:true,reward:1,best:31});assert.equal(completeLevel(p,'level-1',40).reward,0);assert.equal(completeLevel(p,'level-1',20,'coop').reward,0);assert.equal(p.records.solo['level-1'].best,31);assert.equal(p.records.coop['level-1'].best,20);assert.equal(p.shells,1);assert.equal(completeLevel(p,'mechanics-test',1),null);assert.equal(completeLevel(p,'level-2',-1),null);});
test('wardrobe purchases are character-specific and slots can be combined or removed',()=>{
 const p=freshProgress();
 assert.equal(COSMETICS.length,27);
 assert.equal(equip(p,0,'a-baseball'),false);
 completeLevel(p,'level-1',1);
 assert.equal(equip(p,1,'a-baseball'),false);
 assert.equal(equip(p,0,'a-baseball'),true);
 assert.equal(p.shells,0);
 completeLevel(p,'level-2',1);
 assert.equal(equip(p,0,'a-star'),true);
 assert.equal(equip(p,0,'a-baseball'),true);
 assert.deepEqual(outfitLayers(p.equipped[0]).map(item=>item.id),['a-star','a-baseball']);
 assert.equal(unequip(p,0,'hat'),true);
 assert.equal(p.equipped[0].top,'a-star');
 assert.equal(equip(p,0,'a-baseball'),true);
 assert.equal(p.shells,0);
});
test('legacy purchases refund shells once and preserve records',()=>{
 let value=JSON.stringify({version:1,shells:1,owned:['none','sailor','coral','coral'],equipped:['sailor','none','none'],
  records:{solo:{'level-1':{best:12,last:12,clears:1}}},rewards:['level-1'],lastLevel:'level-2'});
 const storage={getItem:()=>value,setItem:(_,data)=>value=data};
 const p=readProgress(storage);
 assert.equal(p.shells,4);
 assert.equal(p.records.solo['level-1'].best,12);
 assert.equal(p.lastLevel,'level-2');
 assert.deepEqual(p.rewards,['level-1']);
 assert.equal(p.equipped[0].hat,null);
 equip(p,0,'a-flower');
 writeProgress(p,storage);
 assert.deepEqual(readProgress(storage),p);
});
test('progress survives round trip, corrupt storage recovers, and locked levels unlock in sequence',()=>{let value='bad';const storage={getItem:()=>value,setItem:(_,s)=>value=s};assert.deepEqual(readProgress(storage),freshProgress());const p=freshProgress();const catalog=[{id:'level-1'},{id:'level-2'}];assert.equal(unlocked(p,catalog,1),false);completeLevel(p,'level-1',15);assert.equal(unlocked(p,catalog,1),true);assert.equal(writeProgress(p,storage),true);assert.deepEqual(readProgress(storage),p);assert.equal(writeProgress(p,{setItem:()=>{throw Error();}}),false);assert.equal(formatTime(78.5),'01:18.50');});
