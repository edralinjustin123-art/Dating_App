import { ActivityIndicator, StyleSheet } from 'react-native';
import { DateMatePressable as Pressable } from './DateMatePressable';
import { DateMateText as Text } from './DateMateText';
import { LinearGradient } from 'expo-linear-gradient';

export default function PrimaryButton({ title, onPress, loading = false, disabled = false, style, textStyle }) {
  return <Pressable onPress={onPress} disabled={disabled || loading} style={[styles.pressable, style]}>
    <LinearGradient
      colors={['#FF2465', '#D91650']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.gradient}
    >
      {loading ? <ActivityIndicator color="#FFF" /> : <Text style={[styles.text, textStyle]}>{title}</Text>}
    </LinearGradient>
  </Pressable>;
}

const styles = StyleSheet.create({
  pressable: { borderRadius: 18, overflow: 'hidden' },
  gradient: { minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  text: { color: '#FFF', fontSize: 15, fontWeight: '800' },
});
