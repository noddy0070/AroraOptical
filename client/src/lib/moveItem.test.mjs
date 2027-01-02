import test from 'node:test';
import assert from 'node:assert/strict';
import { moveItem } from './moveItem.js';

test('moves an item forward and backward without changing the input', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(list, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(list, ['a', 'b', 'c', 'd']);
});

test('ignores moves that go nowhere or out of range', () => {
  const list = ['a', 'b'];
  for (const [from, to] of [[0, 0], [0, -1], [1, 2], [null, 0], [5, 0]]) {
    assert.equal(moveItem(list, from, to), list);
  }
});
