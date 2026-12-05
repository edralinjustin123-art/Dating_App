import assert from 'node:assert/strict';
import test from 'node:test';
import { getBlurhashAverageLuminance, isBrightPhoto } from '../src/lib/photo-luminance.mjs';

function encodeBase83(value, length) {
  let encoded = '';
  for (let index = length - 1; index >= 0; index -= 1) {
    const digit = Math.floor(value / (83 ** index)) % 83;
    encoded += '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'[digit];
  }
  return encoded;
}

function blurhashForRgb(red, green, blue) {
  return `00${encodeBase83((red << 16) | (green << 8) | blue, 4)}`;
}

test('decodes average luminance and chooses a contrasting photo treatment', () => {
  const dark = getBlurhashAverageLuminance(blurhashForRgb(24, 24, 24));
  const light = getBlurhashAverageLuminance(blurhashForRgb(238, 238, 238));

  assert.ok(dark !== null && dark < 0.52);
  assert.ok(light !== null && light >= 0.52);
  assert.equal(isBrightPhoto(dark), false);
  assert.equal(isBrightPhoto(light), true);
});

test('rejects invalid Blurhash data and defaults to the dark-photo treatment', () => {
  assert.equal(getBlurhashAverageLuminance(null), null);
  assert.equal(getBlurhashAverageLuminance('not valid'), null);
  assert.equal(isBrightPhoto(null), false);
});
