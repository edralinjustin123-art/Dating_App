import { StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from './DateMatePressable';
import { DateMateText as Text } from './DateMateText';
import { Ionicons } from '@expo/vector-icons';

export default function EmptyState({ icon = 'heart-outline', title, message, actionLabel, onAction, busy = false }) {
  return <View style={styles.wrap}>
    <View style={styles.icon}><Ionicons name={icon} size={25} color="#E83E67" /></View>
    <Text style={styles.title}>{title}</Text>
    {message ? <Text style={styles.message}>{message}</Text> : null}
    {actionLabel && onAction && <Pressable disabled={busy} onPress={onAction} style={styles.button}>
      <Text style={styles.buttonText}>{busy ? 'Please wait…' : actionLabel}</Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', padding: 24, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F0DDE3' },
  icon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FBE3EA', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { color: '#2A1A20', fontWeight: '700', fontSize: 17, textAlign: 'center' },
  message: { color: '#5E4A52', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6 },
  button: { marginTop: 16, backgroundColor: '#B83A64', paddingHorizontal: 19, paddingVertical: 12, borderRadius: 999 },
  buttonText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
});
