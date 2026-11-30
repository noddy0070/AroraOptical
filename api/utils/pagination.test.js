import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePagination } from './pagination.js';

test('pagination defaults to the first page with ten results', () => {
  assert.deepEqual(parsePagination(undefined, undefined), { page: 1, limit: 10 });
});

test('pagination rejects non-positive and non-integer values', () => {
  assert.equal(parsePagination('0', '10'), null);
  assert.equal(parsePagination('1.5', '10'), null);
  assert.equal(parsePagination('1', '-1'), null);
});

test('pagination caps requests to the configured maximum', () => {
  assert.deepEqual(parsePagination('2', '500'), { page: 2, limit: 50 });
});
