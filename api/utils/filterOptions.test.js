import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFilterOptions } from './filterOptions.js';

const row = (_id, n = 1) => ({ _id, n });
const attr = (name, value, n = 1) => ({ _id: { name, value }, n });

test('merges case and spacing variants, keeping the commonest spelling', () => {
  const { brand } = buildFilterOptions({ brand: [row('  ray  ban '), row('Ray Ban', 5), row('Oakley'), row('titan')] });
  assert.deepEqual(brand, ['Oakley', 'Ray Ban', 'Titan']);
});

test('drops empty and placeholder values', () => {
  const { brand } = buildFilterOptions({ brand: [row(''), row('   '), row(null), row(undefined), row('null'), row('undefined'), row('N/A'), row(7)] });
  assert.deepEqual(brand, []);
});

test('sorts frame attributes into their lists and splits sizes', () => {
  const options = buildFilterOptions({
    attributes: [
      attr('Shape', 'Cat eye'), attr('shape ', 'cat  EYE'), attr('Frame Type', 'Full Rim'),
      attr('Frame Material', 'Metal'), attr('Frame Color', 'Matte black'), attr('Exact Size', 'M, L'), attr('Exact Size', 'l,XL'),
    ],
    gender: [row('Man'), row('Unisex')],
  });
  assert.deepEqual(options.shape, ['Cat eye']);
  assert.deepEqual(options.frameType, ['Full Rim']);
  assert.deepEqual(options.material, ['Metal']);
  assert.deepEqual(options.color, ['Matte black']);
  assert.deepEqual(options.size, ['L', 'M', 'XL']);
  assert.deepEqual(options.gender, ['Man', 'Unisex']);
});

test('an empty catalogue gives empty lists', () => {
  assert.deepEqual(buildFilterOptions(), { gender: [], brand: [], shape: [], frameType: [], material: [], color: [], size: [] });
});
