/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { StyleSheet } from 'react-native';

export const Colors = {
  primary: '#FF2465',
  secondary: '#D8154F',
  background: '#FAF6F6',
  surface: '#FFFFFF',
  text: '#1F1216',
  textSecondary: '#7A6269',
  border: '#F2E7E9',
  white: '#FFFFFF',
  gray: '#E7E1E5',
  error: '#C8445E',
  success: '#35B887',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 20,
  xl: 30,
  pill: 999,
};

export const CardSurface = {
  borderRadius: 24,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: 'rgba(31, 18, 22, 0.08)',
  backgroundColor: Colors.surface,
  shadowColor: '#1F1216',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

