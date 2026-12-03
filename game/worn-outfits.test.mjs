import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COSMETICS,wornTopSource,wornAccessorySource} from './progress.mjs';
const dimensions=name=>{
 const bytes=readFileSync(new URL(name,import.meta.url));
 assert.equal(bytes.toString('ascii',12,16),'IHDR');
 return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
};
test('all nine fitted tops have five-frame overlays for every matching fish pose',()=>{
 const tops=COSMETICS.filter(item=>item.slot==='top');
 assert.equal(tops.length,9);
 for(const item of tops)for(const pose of ['idle','run','jump']){
  assert.deepEqual(dimensions(wornTopSource(item,pose)),dimensions(`art/fish_${'ABC'[item.fish]}_${pose}.png`));
 }
 for(const item of COSMETICS.filter(item=>item.slot!=='top'))assert.equal(wornTopSource(item),null);
});

test('accessories and snorkel cover the extended five-frame canvas without changing the fish bounds',()=>{
 const pieces=COSMETICS.filter(item=>wornAccessorySource(item));
 assert.equal(pieces.length,10);
 for(const item of pieces)for(const pose of ['idle','run','jump']){
  const [stripWidth,h]=dimensions(`art/fish_${'ABC'[item.fish]}_${pose}.png`);
  const w=stripWidth/5;
  assert.deepEqual(dimensions(wornAccessorySource(item,pose)),[5*(w+2*Math.floor(w/2)),h+Math.floor(h/2)]);
 }
});
