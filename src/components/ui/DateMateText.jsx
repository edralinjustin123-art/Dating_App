import { StyleSheet, Text as NativeText, TextInput as NativeTextInput } from 'react-native';
import { getDateMateFontFamily } from './dateMateFonts';

export function DateMateText({ style, ...props }) {
  const resolvedStyle = StyleSheet.flatten(style) || {};
  return <NativeText
    {...props}
    allowFontScaling={false}
    style={[style, { fontFamily: getDateMateFontFamily(resolvedStyle), includeFontPadding: false }]}
  />;
}

export function DateMateTextInput({ style, ...props }) {
  const resolvedStyle = StyleSheet.flatten(style) || {};
  return <NativeTextInput
    {...props}
    allowFontScaling={false}
    style={[style, { fontFamily: getDateMateFontFamily(resolvedStyle), includeFontPadding: false }]}
  />;
}
