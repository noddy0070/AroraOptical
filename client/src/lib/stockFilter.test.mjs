import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStock, stockEmptyMessage } from './stockFilter.js';
import { buildFilterSections } from './catalogFilters.js';

test('only the two real values filter; anything else means all products', () => {
  assert.equal(parseStock('in-stock'), 'in-stock');
  assert.equal(parseStock('out-of-stock'), 'out-of-stock');
  for (const value of [null, undefined, '', 'all', 'IN-STOCK', 'yes']) assert.equal(parseStock(value), 'all');
});

test('the empty state names the chosen availability', () => {
  assert.match(stockEmptyMessage('in-stock'), /in stock/);
  assert.match(stockEmptyMessage('out-of-stock'), /out of stock/);
  assert.equal(stockEmptyMessage('all'), undefined);
});

test('a ticked option stays listed when no loaded product has it', () => {
  const sections = buildFilterSections([{ brand: 'Oakley', price: 100 }], { Brands: ['Prada'], Colors: ['Black'] });
  assert.deepEqual(sections.find((s) => s.id === 'Brands').options, ['Oakley', 'Prada']);
  assert.deepEqual(sections.find((s) => s.id === 'Colors').options, [{ colorName: 'Black' }]);
});
