import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ZOOM, clampView, wrapIndex, zoomAt } from './imageZoom.js';

const size = { stageW: 800, stageH: 600, imageW: 600, imageH: 600 };

test('at 1x the image stays centred', () => {
  assert.deepEqual(clampView({ scale: 1, x: 200, y: -90 }, size), { scale: 1, x: 0, y: 0 });
});

test('panning stops at the image edges', () => {
  // 600px image at 2x = 1200px: 200px overflow each side across, 300px down
  assert.deepEqual(clampView({ scale: 2, x: 999, y: -999 }, size), { scale: 2, x: 200, y: -300 });
});

test('an axis that still fits the stage cannot be panned', () => {
  const narrow = { stageW: 800, stageH: 600, imageW: 300, imageH: 600 };
  assert.equal(clampView({ scale: 2, x: 50, y: 0 }, narrow).x, 0);
});

test('scale is limited to 1..MAX_ZOOM', () => {
  assert.equal(clampView({ scale: 99, x: 0, y: 0 }, size).scale, MAX_ZOOM);
  assert.equal(clampView({ scale: 0.2, x: 0, y: 0 }, size).scale, 1);
});

test('zooming keeps the point under the cursor in place', () => {
  const view = zoomAt({ scale: 1, x: 0, y: 0 }, 2, { x: 100, y: -50 }, size);
  assert.deepEqual(view, { scale: 2, x: -100, y: 50 });
});

test('zooming back to 1x recentres', () => {
  assert.deepEqual(zoomAt({ scale: 3, x: 120, y: 80 }, 1, { x: 10, y: 10 }, size), { scale: 1, x: 0, y: 0 });
});

test('previous/next wrap around', () => {
  assert.equal(wrapIndex(-1, 4), 3);
  assert.equal(wrapIndex(4, 4), 0);
  assert.equal(wrapIndex(0, 0), 0);
});
