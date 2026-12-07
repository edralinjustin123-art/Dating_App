import assert from 'node:assert/strict';
import test from 'node:test';
import { toggleLimitedSelection } from '../src/lib/profile-selections.mjs';

test('allows selections up to the independent limit and supports removing a selection', () => {
  const first = toggleLimitedSelection(['Coffee'], 'Travel', 3);
  const full = toggleLimitedSelection(first.items, 'Music', 3);

  assert.deepEqual(full.items, ['Coffee', 'Travel', 'Music']);
  assert.equal(full.limitReached, false);
  assert.deepEqual(toggleLimitedSelection(full.items, 'Travel', 3).items, ['Coffee', 'Music']);
});

test('rejects adding beyond the limit without changing existing selections', () => {
  const selected = ['Running', 'Hiking', 'Cycling'];
  const result = toggleLimitedSelection(selected, 'Yoga', 3);

  assert.equal(result.limitReached, true);
  assert.deepEqual(result.items, selected);
});
