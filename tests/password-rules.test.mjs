import assert from 'node:assert/strict';
import test from 'node:test';
import { getPasswordRequirements, isValidEmail } from '../src/lib/password-rules.mjs';

test('requires a valid email address', () => {
  assert.equal(isValidEmail('person@example.com'), true);
  assert.equal(isValidEmail(' person@example.com '), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('person@localhost'), false);
});

test('tracks the three independent password strength requirements', () => {
  assert.deepEqual(getPasswordRequirements('short'), [
    { key: 'length', label: '8+ characters', met: false },
    { key: 'uppercase', label: '1 uppercase letter', met: false },
    { key: 'number', label: '1 number', met: false },
  ]);
  assert.deepEqual(getPasswordRequirements('Goodpass1').map(({ met }) => met), [true, true, true]);
});
