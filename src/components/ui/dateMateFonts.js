export const DATEMATE_FONTS = {
  PlusJakartaSans_400Regular: require('@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf'),
  PlusJakartaSans_500Medium: require('@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf'),
  PlusJakartaSans_600SemiBold: require('@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf'),
  PlusJakartaSans_700Bold: require('@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf'),
  PlayfairDisplay_700Bold: require('@expo-google-fonts/playfair-display/700Bold/PlayfairDisplay_700Bold.ttf'),
};

const uiFamilies = {
  '400': 'PlusJakartaSans_400Regular',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
  '800': 'PlusJakartaSans_700Bold',
  '900': 'PlusJakartaSans_700Bold',
  normal: 'PlusJakartaSans_400Regular',
  bold: 'PlusJakartaSans_700Bold',
};

const loadedFamilies = new Set([
  'PlusJakartaSans_400Regular',
  'PlusJakartaSans_500Medium',
  'PlusJakartaSans_600SemiBold',
  'PlusJakartaSans_700Bold',
  'PlayfairDisplay_700Bold',
]);

export function getDateMateFontFamily(style) {
  const resolvedStyle = style || {};
  const explicitFamily = resolvedStyle.fontFamily;
  if (typeof explicitFamily === 'string') {
    if (loadedFamilies.has(explicitFamily)) return explicitFamily;
  }
  const weight = String(resolvedStyle.fontWeight || '400');
  const isDisplay = explicitFamily === 'serif'
    || explicitFamily === 'Playfair Display'
    || explicitFamily === 'PlayfairDisplay'
    || explicitFamily?.startsWith('PlayfairDisplay_');
  if (isDisplay) return 'PlayfairDisplay_700Bold';
  return uiFamilies[weight] || uiFamilies['400'];
}
