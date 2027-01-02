import test from 'node:test';
import assert from 'node:assert/strict';
import { buildListingFilter, buildListingSort, parseListingFilters } from './listingQuery.js';

// The regexes are what MongoDB will run, so they are exercised directly.
const conditions = (filters) => buildListingFilter(filters).$and ?? [];
const only = (filters) => conditions(filters)[0];

test('filters are read from JSON, keeping only known sections with text values', () => {
  const raw = JSON.stringify({ Brands: ['Ray Ban', 5, ''], Nope: ['x'], Sizes: 'M', $where: ['1'] });
  assert.deepEqual(parseListingFilters(raw), { Brands: ['Ray Ban'] });
  assert.deepEqual(parseListingFilters('{oops'), {});
  assert.deepEqual(parseListingFilters(undefined), {});
  assert.deepEqual(parseListingFilters(['a', 'b']), {});
  assert.deepEqual(parseListingFilters('null'), {});
});

test('no filters add no condition', () => {
  assert.deepEqual(buildListingFilter({}), {});
});

test('text values ignore case and extra spaces, and are not treated as patterns', () => {
  const [brand] = only({ Brands: ['Ray Ban'] }).brand.$in;
  assert.ok(brand.test('  ray   ban '));
  assert.ok(!brand.test('Ray Bans'));
  const [special] = only({ Brands: ['A+ (B)'] }).brand.$in;
  assert.ok(special.test('a+ (b)'));
});

test('Men and Women include Unisex, and stored Man/Woman values match', () => {
  const matches = (selected, value) => only({ Audience: selected }).gender.$in.some((re) => re.test(value));
  assert.ok(matches(['Men'], 'Man'));
  assert.ok(matches(['Men'], 'Unisex'));
  assert.ok(!matches(['Men'], 'Woman'));
  assert.ok(matches(['Women'], 'woman'));
  assert.ok(!matches(['Unisex'], 'Man'));
});

test('price bands are half open and combine', () => {
  assert.deepEqual(only({ Price: ['Under ₹5,000', 'Above ₹15,000', 'bogus'] }), {
    $or: [{ price: { $gte: 0, $lt: 5000 } }, { price: { $gte: 15000 } }],
  });
});

test('attribute filters match the named attribute', () => {
  const { $elemMatch } = only({ Shapes: ['Cat eye'] }).frameAttributes;
  assert.ok($elemMatch.name.test('shape '));
  assert.ok($elemMatch.value.$in[0].test('cat  EYE'));
});

test('size matches whole tokens only', () => {
  const [re] = only({ Sizes: ['L'] }).frameAttributes.$elemMatch.value.$in;
  assert.ok(re.test('XXL, L'));
  assert.ok(re.test('l'));
  assert.ok(!re.test('XL'));
});

test('colour families match descriptive colour names', () => {
  const values = only({ Colors: ['Havana'] }).frameAttributes.$elemMatch.value.$in;
  assert.ok(values.some((re) => re.test('Dark tortoise')));
});

test('a section with nothing usable matches nothing rather than everything', () => {
  assert.deepEqual(only({ Colors: ['Chartreuse'] }), { _id: { $in: [] } });
});

test('different sections must all match', () => {
  assert.equal(conditions({ Brands: ['Versace'], Category: ['Eyeglasses'] }).length, 2);
});

test('the last chosen sort leads, and _id always breaks ties', () => {
  assert.deepEqual(Object.entries(buildListingSort('')), [['_id', 1]]);
  assert.deepEqual(Object.entries(buildListingSort('best,price_asc')), [['price', 1], ['orders', -1], ['_id', 1]]);
  assert.deepEqual(Object.entries(buildListingSort('price_asc,price_desc')), [['price', -1], ['_id', 1]]);
  assert.deepEqual(Object.entries(buildListingSort('newest')), [['_id', -1]]);
  assert.deepEqual(Object.entries(buildListingSort('junk', { orders: -1, createdAt: -1 })), [['orders', -1], ['createdAt', -1], ['_id', 1]]);
});
