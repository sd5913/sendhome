// A privacy-first camera prototype: derive a palette and add a small photo badge
// to the existing character animation strips. The photo never leaves this page.
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, s, l];
}

export function dominantHue(rgba) {
  let x = 0, y = 0, count = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 32) continue;
    const [h, s, l] = rgbToHsl(rgba[i], rgba[i + 1], rgba[i + 2]);
    if (s < 0.12 || l < 0.12 || l > 0.92) continue;
    x += Math.cos(h * Math.PI * 2); y += Math.sin(h * Math.PI * 2); count++;
  }
  if (!count || (Math.abs(x) + Math.abs(y) < 1e-8)) return 0.08;
  const hue = Math.atan2(y, x) / (Math.PI * 2);
  return (hue + 1) % 1;
}

export function shiftSpriteHue(rgba, targetHue, sourceHue = dominantHue(rgba)) {
  const delta = ((targetHue - sourceHue + 1.5) % 1) - 0.5;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 8) continue;
    const [h, s, l] = rgbToHsl(rgba[i], rgba[i + 1], rgba[i + 2]);
    // Keep ink, highlights and near-neutral clothing mostly intact.
    if (s < 0.16 || l < 0.1 || l > 0.94) continue;
    const nh = (h + delta + 1) % 1;
    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const section = nh * 6;
    const secondary = chroma * (1 - Math.abs(section % 2 - 1));
    let rr = 0, gg = 0, bb = 0;
    if (section < 1) [rr, gg, bb] = [chroma, secondary, 0];
    else if (section < 2) [rr, gg, bb] = [secondary, chroma, 0];
    else if (section < 3) [rr, gg, bb] = [0, chroma, secondary];
    else if (section < 4) [rr, gg, bb] = [0, secondary, chroma];
    else if (section < 5) [rr, gg, bb] = [secondary, 0, chroma];
    else [rr, gg, bb] = [chroma, 0, secondary];
    const m = l - chroma / 2;
    rgba[i] = Math.round((rr + m) * 255);
    rgba[i + 1] = Math.round((gg + m) * 255);
    rgba[i + 2] = Math.round((bb + m) * 255);
  }
  return rgba;
}

export function snapshotSource(source, maxEdge = 1024, doc = document) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  if (!sw || !sh) throw new Error('照片还没有准备好');
  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const canvas = doc.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function squareCropRect(width, height, zoom = 1, offsetX = 0, offsetY = 0) {
  if (!(width > 0 && height > 0)) throw new Error('照片还没有准备好');
  const factor = Math.max(1, Math.min(3, Number.isFinite(zoom) ? zoom : 1));
  const side = Math.min(width, height) / factor;
  const maxX = Math.max(0, (width - side) / 2), maxY = Math.max(0, (height - side) / 2);
  const x = (width - side) / 2 + maxX * Math.max(-1, Math.min(1, offsetX));
  const y = (height - side) / 2 + maxY * Math.max(-1, Math.min(1, offsetY));
  return { x, y, side };
}

export function cropSquare(source, size = 256, doc = document, zoom = 1, offsetX = 0, offsetY = 0) {
  const canvas = doc.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  const { x, y, side } = squareCropRect(sw, sh, zoom, offsetX, offsetY);
  ctx.drawImage(source, x, y, side, side, 0, 0, size, size);
  return canvas;
}

export function createPhotoSkin(strip, portrait, doc = document) {
  const canvas = doc.createElement('canvas');
  canvas.width = strip.width;
  canvas.height = strip.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const frameWidth = strip.width / 5;
  const targetHue = dominantHue(portrait.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, portrait.width, portrait.height).data);
  ctx.drawImage(strip, 0, 0, frameWidth, strip.height, 0, 0, frameWidth, strip.height);
  const firstFrame = ctx.getImageData(0, 0, frameWidth, strip.height);
  const sourceHue = dominantHue(firstFrame.data);
  shiftSpriteHue(firstFrame.data, targetHue, sourceHue);
  for (let frame = 0; frame < 5; frame++) {
    ctx.drawImage(strip, frame * frameWidth, 0, frameWidth, strip.height,
      frame * frameWidth, 0, frameWidth, strip.height);
    const pixels = frame === 0 ? firstFrame : ctx.getImageData(frame * frameWidth, 0, frameWidth, strip.height);
    if (frame !== 0) shiftSpriteHue(pixels.data, targetHue, sourceHue);
    ctx.putImageData(pixels, frame * frameWidth, 0);

    // The larger circular portrait badge stays inside the sprite frame and is
    // clearly visible even when the in-game character is small.
    const diameter = Math.min(frameWidth, strip.height) * 0.58;
    const cx = frame * frameWidth + frameWidth * 0.69;
    const cy = strip.height * 0.43;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, diameter * 0.56, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#fff8df'; ctx.fillRect(cx - diameter / 2, cy - diameter / 2, diameter, diameter);
    ctx.drawImage(portrait, cx - diameter / 2, cy - diameter / 2, diameter, diameter);
    ctx.restore();
    ctx.save();
    ctx.lineWidth = Math.max(2, diameter * 0.1);
    ctx.strokeStyle = '#f9d66d';
    ctx.beginPath(); ctx.arc(cx, cy, diameter * 0.55, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  return canvas;
}
