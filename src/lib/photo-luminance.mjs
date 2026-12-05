const BLURHASH_BASE83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';

function decodeBase83(value) {
  let decoded = 0;
  for (const character of value) {
    const digit = BLURHASH_BASE83.indexOf(character);
    if (digit < 0) return null;
    decoded = decoded * 83 + digit;
  }
  return decoded;
}

export function getBlurhashAverageLuminance(blurhash) {
  if (typeof blurhash !== 'string' || blurhash.length < 6) return null;
  const rgb = decodeBase83(blurhash.slice(2, 6));
  if (rgb === null) return null;

  const toLinear = (channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const red = toLinear((rgb >> 16) & 255);
  const green = toLinear((rgb >> 8) & 255);
  const blue = toLinear(rgb & 255);
  return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
}

export function isBrightPhoto(luminance) {
  return Number.isFinite(luminance) && luminance >= 0.52;
}
