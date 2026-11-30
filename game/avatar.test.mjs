import test from 'node:test';
import assert from 'node:assert/strict';
import { dominantHue, rgbToHsl, shiftSpriteHue, squareCropRect } from './avatar.mjs';

test('rgbToHsl recognizes primary colors', () => {
  assert.ok(Math.abs(rgbToHsl(255, 0, 0)[0] - 0) < 1e-8);
  assert.ok(Math.abs(rgbToHsl(0, 255, 0)[0] - 1 / 3) < 1e-8);
  assert.ok(Math.abs(rgbToHsl(0, 0, 255)[0] - 2 / 3) < 1e-8);
});

test('dominantHue ignores transparent and near-gray pixels', () => {
  assert.equal(dominantHue(new Uint8ClampedArray([120, 120, 120, 255, 0, 0, 255, 0])), 0.08);
  const hue = dominantHue(new Uint8ClampedArray([255, 0, 0, 255, 220, 30, 20, 255]));
  assert.ok(hue < 0.04 || hue > 0.96);
});

test('shiftSpriteHue keeps transparent pixels and changes saturated pixels', () => {
  const pixels = new Uint8ClampedArray([255, 0, 0, 255, 30, 30, 30, 255, 12, 34, 56, 0]);
  const result = shiftSpriteHue(pixels, 2 / 3, 0);
  assert.ok(result[2] > result[0]);
  assert.deepEqual([...result.slice(4, 8)], [30, 30, 30, 255]);
  assert.deepEqual([...result.slice(8, 12)], [12, 34, 56, 0]);
});

test('square crop is centered, bounded and zoom-adjustable', () => {
  assert.deepEqual(squareCropRect(1600, 900), { x: 350, y: 0, side: 900 });
  assert.deepEqual(squareCropRect(1600, 900, 2), { x: 575, y: 225, side: 450 });
  assert.deepEqual(squareCropRect(1600, 900, 2, 1, -1), { x: 1150, y: 0, side: 450 });
  assert.deepEqual(squareCropRect(900, 1600, 2, -1, 1), { x: 0, y: 1150, side: 450 });
});
