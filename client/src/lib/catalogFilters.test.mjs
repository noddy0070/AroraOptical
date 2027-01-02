import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGender, buildOptionSections } from './catalogFilters.js';

test('stored Man/Woman values map to Men/Women', () => {
  assert.equal(normalizeGender('Man'), 'Men');
  assert.equal(normalizeGender('Woman'), 'Women');
  assert.equal(normalizeGender('Men'), 'Men');
  assert.equal(normalizeGender(undefined), '');
});

const saved = {
  category: ['Eyeglasses', 'Sunglasses'], price: ['Above ₹15,000', 'Under ₹5,000'],
  gender: ['Man', 'Woman'], brand: ['Versace', 'Ray Ban'], shape: ['Round'], frameType: [], material: [],
  color: ['Dark tortoise', 'Shiny black & pale gold'], size: ['XL', 'L'],
};
const build = (selected, how) => Object.fromEntries(buildOptionSections(saved, selected, how)
  .map((s) => [s.id, s.options.map((o) => o.colorName ?? o)]));

test('sections are built from the fetched options, hiding empty ones', () => {
  assert.deepEqual(build(), {
    Audience: ['Men', 'Women'], Brands: ['Ray Ban', 'Versace'], Shapes: ['Round'],
    Colors: ['Black', 'Havana', 'Gold'], Sizes: ['L', 'XL'],
  });
  assert.deepEqual(buildOptionSections(null), []);
});

test('category and price are added only where asked, with prices cheapest first', () => {
  const { Category, Price } = build({}, { catalogSections: true });
  assert.deepEqual(Category, ['Eyeglasses', 'Sunglasses']);
  assert.deepEqual(Price, ['Under ₹5,000', 'Above ₹15,000']);
});

test('a ticked value that is gone from the data stays listed', () => {
  assert.deepEqual(build({ 'Frame Type': ['Rimless'] })['Frame Type'], ['Rimless']);
});
