import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStock, stockEmptyMessage } from './stockFilter.js';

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
