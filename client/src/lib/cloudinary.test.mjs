import test from 'node:test';
import assert from 'node:assert/strict';
import { resizedImage, imageSrcSet } from './cloudinary.js';

const url = 'https://res.cloudinary.com/demo/image/upload/v17/ao-products/A_1/A_1.png';

test('asks Cloudinary for a smaller copy in a modern format', () => {
  assert.equal(resizedImage(url, 480),
    'https://res.cloudinary.com/demo/image/upload/c_limit,w_480,f_auto,q_auto/v17/ao-products/A_1/A_1.png');
  assert.match(imageSrcSet(url, [240, 480]), /w_240,\S+ 240w, \S+w_480,\S+ 480w$/);
});

test('leaves other addresses alone', () => {
  for (const other of ['/assets/placeholder.png', 'https://example.com/image/upload/v1/a.png',
    'https://res.cloudinary.com/demo/image/upload/w_100/v17/a.png', undefined]) {
    assert.equal(resizedImage(other, 480), other);
    assert.equal(imageSrcSet(other, [240]), undefined);
  }
});
