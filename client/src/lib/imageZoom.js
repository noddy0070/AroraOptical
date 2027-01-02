// Zoom/pan math for the product image viewer. Framework-free so it can be unit tested.
// A "view" is { scale, x, y }: x/y shift the image away from the centre of its stage, in px.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Keeps the scale in range and stops the image being dragged past its own edges.
export function clampView({ scale, x, y }, { stageW, stageH, imageW, imageH }) {
  const s = clamp(scale, MIN_ZOOM, MAX_ZOOM);
  const maxX = Math.max(0, (imageW * s - stageW) / 2);
  const maxY = Math.max(0, (imageH * s - stageH) / 2);
  // "|| 0" turns -0 into 0
  return { scale: s, x: clamp(x, -maxX, maxX) || 0, y: clamp(y, -maxY, maxY) || 0 };
}

// Zooms to `nextScale` while the spot under `point` (relative to the stage centre) stays put.
export function zoomAt(view, nextScale, point, size) {
  const scale = clamp(nextScale, MIN_ZOOM, MAX_ZOOM);
  const ratio = scale / view.scale;
  return clampView({
    scale,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  }, size);
}

export const wrapIndex = (index, length) => (length ? ((index % length) + length) % length : 0);

// index.css gives every img crisp-edges and will-change:transform, which make a magnified image jagged or soft.
export const sharpImage = { imageRendering: 'auto', willChange: 'auto' };
