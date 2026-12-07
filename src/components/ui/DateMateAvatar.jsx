import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function DateMateAvatar({ uri, size = 52, online = null }) {
  const radius = size / 2;
  return <View style={[styles.wrap, { width: size, height: size, borderRadius: radius }]}>
    {uri
      ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: radius, resizeMode: 'cover' }} />
      : <Ionicons name="person" size={size * 0.43} color="#D28B9A" />}
    {online !== null && <View style={[styles.presence, online ? styles.online : styles.offline]} />}
  </View>;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    backgroundColor: '#FCE8EF',
  },
  presence: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#FFF',
  },
  online: { backgroundColor: '#35B887' },
  offline: { backgroundColor: '#D94A5C' },
});
