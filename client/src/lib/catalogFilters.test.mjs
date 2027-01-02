import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGender, buildFilterSections, buildOptionSections, filterCatalog } from './catalogFilters.js';

const p = (over) => ({
  category: 'Sunglasses', gender: 'Unisex', brand: 'Ray Ban', price: 8000,
  images: ['a.png'], frameAttributes: [], ...over,
});
const attr = (name, value) => ({ name, value });

const products = [
  p({ _id: '1', gender: 'Man', price: 4000, frameAttributes: [attr('Exact Size', 'XL'), attr('Frame Color', 'Dark tortoise')] }),
  p({ _id: '2', gender: 'Woman', category: 'Eyeglasses', brand: 'Versace', price: 12000, frameAttributes: [attr('Exact Size', 'XXL, L'), attr('Shape', 'Round')] }),
  p({ _id: '3', price: 20000, frameAttributes: [attr('Frame Color', 'Shiny black & pale gold')] }),
];
const ids = (list) => list.map((x) => x._id);
const options = (id) => buildFilterSections(products).find((s) => s.id === id)?.options
  .map((o) => o.colorName ?? o);

test('stored Man/Woman values map to Men/Women', () => {
  assert.equal(normalizeGender('Man'), 'Men');
  assert.equal(normalizeGender('Woman'), 'Women');
  assert.equal(normalizeGender('Men'), 'Men');
  assert.equal(normalizeGender(undefined), '');
});

test('no selection returns every product from every category', () => {
  assert.deepEqual(ids(filterCatalog(products, {})), ['1', '2', '3']);
  assert.deepEqual(ids(filterCatalog(products, { Category: [], Price: [] })), ['1', '2', '3']);
});

test('Men and Women include Unisex', () => {
  assert.deepEqual(ids(filterCatalog(products, { Audience: ['Men'] })), ['1', '3']);
  assert.deepEqual(ids(filterCatalog(products, { Audience: ['Women'] })), ['2', '3']);
  assert.deepEqual(ids(filterCatalog(products, { Audience: ['Unisex'] })), ['3']);
});

test('category, brand and price combine', () => {
  assert.deepEqual(ids(filterCatalog(products, { Category: ['Eyeglasses'] })), ['2']);
  assert.deepEqual(ids(filterCatalog(products, { Brands: ['Ray Ban'], Price: ['Under ₹5,000'] })), ['1']);
  assert.deepEqual(ids(filterCatalog(products, { Price: ['₹10,000 – ₹15,000', 'Above ₹15,000'] })), ['2', '3']);
});

test('size matches whole tokens only', () => {
  assert.deepEqual(ids(filterCatalog(products, { Sizes: ['XL'] })), ['1']);
  assert.deepEqual(ids(filterCatalog(products, { Sizes: ['L'] })), ['2']);
});

test('colour families match descriptive colour names', () => {
  assert.deepEqual(ids(filterCatalog(products, { Colors: ['Havana'] })), ['1']);
  assert.deepEqual(ids(filterCatalog(products, { Colors: ['Gold'] })), ['3']);
});

test('only options present in the data are offered', () => {
  assert.deepEqual(options('Category'), ['Eyeglasses', 'Sunglasses']);
  assert.deepEqual(options('Audience'), ['Men', 'Women', 'Unisex']);
  assert.deepEqual(options('Sizes'), ['L', 'XL', 'XXL']);
  assert.deepEqual(options('Shapes'), ['Round']);
  assert.equal(options('Frame Material'), undefined);
});

const saved = {
  gender: ['Man', 'Woman'], brand: ['Versace', 'Ray Ban'], shape: ['Round'], frameType: [], material: [],
  color: ['Dark tortoise', 'Shiny black & pale gold'], size: ['XL', 'L'],
};
const saveOptions = (selected) => Object.fromEntries(buildOptionSections(saved, selected)
  .map((s) => [s.id, s.options.map((o) => o.colorName ?? o)]));

test('sections are built from the fetched options, hiding empty ones', () => {
  assert.deepEqual(saveOptions(), {
    Audience: ['Men', 'Women'], Brands: ['Ray Ban', 'Versace'], Shapes: ['Round'],
    Colors: ['Black', 'Havana', 'Gold'], Sizes: ['L', 'XL'],
  });
  assert.deepEqual(buildOptionSections(null), []);
});

test('a ticked value that is gone from the data stays listed', () => {
  assert.deepEqual(saveOptions({ 'Frame Type': ['Rimless'] })['Frame Type'], ['Rimless']);
});

test('matching ignores case and spacing, and covers frame type', () => {
  const messy = [p({ _id: '9', brand: ' ray  ban', frameAttributes: [attr('shape ', 'cat  EYE'), attr('Frame Type', 'Full Rim')] })];
  assert.deepEqual(ids(filterCatalog(messy, { Brands: ['Ray Ban'], Shapes: ['Cat eye'], 'Frame Type': ['Full Rim'] })), ['9']);
});
