import { StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from './DateMatePressable';
import { DateMateText as Text } from './DateMateText';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { DateMateBrandHeader } from './DateMateBrand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ScreenHeader({
  title,
  rightIcon,
  rightLabel,
  onRightPress,
  onBack,
  showBack = false,
  showBrand = true,
  variant = 'default',
}) {
  const isTabHeader = variant === 'tab';
  const insets = useSafeAreaInsets();
  return <View style={[styles.row, isTabHeader && [styles.tabRow, { paddingTop: Math.max(12, insets.top) }]]}>
    {showBack && <Pressable onPress={onBack || router.back} style={styles.back} accessibilityLabel="Go back">
      <Ionicons name="chevron-back" size={26} color="#25212B" />
    </Pressable>}
    {showBrand && <DateMateBrandHeader size={30} />}
    <View style={[styles.text, isTabHeader && styles.tabText]}>
      <Text style={[styles.title, isTabHeader && styles.tabTitle]}>{title}</Text>
    </View>
    {rightIcon && <Pressable
      onPress={onRightPress}
      style={[styles.right, isTabHeader && styles.tabRight]}
      accessibilityLabel={rightLabel || rightIcon}
    >
      <Ionicons name={rightIcon} size={isTabHeader ? 20 : 24} color={isTabHeader ? '#1F1216' : '#3A343B'} />
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 16 },
  tabRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 0, marginHorizontal: -20, marginBottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 },
  back: { width: 36, height: 46, justifyContent: 'center' },
  text: { flex: 1 },
  tabText: { flex: 1 },
  title: { color: '#2A1A20', fontSize: 25, fontWeight: '600', fontFamily: 'PlayfairDisplay_700Bold' },
  tabTitle: { color: '#1F1216', fontSize: 28, lineHeight: 34, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold', includeFontPadding: false },
  right: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F0DDE3', alignItems: 'center', justifyContent: 'center' },
  tabRight: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(31, 18, 22, 0.08)', alignItems: 'center', justifyContent: 'center' },
});
