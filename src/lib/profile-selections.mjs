export function toggleLimitedSelection(items, value, limit) {
  if (items.includes(value)) {
    return { items: items.filter((item) => item !== value), limitReached: false };
  }
  if (items.length >= limit) {
    return { items, limitReached: true };
  }
  return { items: [...items, value], limitReached: false };
}
