import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { DateMateText as Text } from './DateMateText';

export function DateMateMark({ size = 56 }) {
  return <Image source={require('../../../assets/images/datemate-mark.png')} contentFit="contain" style={{ width: size, height: size }} />;
}

export function DateMateLogo({ width = 118 }) {
  return <Image
    source={require('../../../assets/images/datemate-logo.png')}
    contentFit="contain"
    style={{ width, height: width * (720 / 975) }}
  />;
}

export function DateMateBrandHeader({ size = 30 }) {
  return <View style={styles.brandHeader}>
    <DateMateMark size={size} />
    <DateMateWordmark size={Math.round(size * 0.52)} />
  </View>;
}

export function DateMateWordmark({ size = 21 }) {
  return <View style={styles.wordmark}>
    <Text style={[styles.wordmarkText, { fontSize: size, letterSpacing: 0.7 }]}>
      <Text style={styles.wordmarkDark}>DATE</Text>
      <Text style={styles.wordmarkPink}>MATE</Text>
    </Text>
  </View>;
}

const styles = StyleSheet.create({
  brandHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  wordmark: { alignItems: 'center', justifyContent: 'center' },
  wordmarkText: { fontWeight: '900', lineHeight: 26 },
  wordmarkDark: { color: '#161B26', fontFamily: 'PlusJakartaSans_700Bold' },
  wordmarkPink: { color: '#FF2465', fontFamily: 'PlusJakartaSans_700Bold' },
});
