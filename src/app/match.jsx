import { CardSurface } from '../constants/theme';
import { Image, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateText as Text } from '../components/ui/DateMateText';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { normalizeId } from '../lib/chat-data.mjs';

function MatchPhoto({ uri, name, rotation }) {
  return <View accessibilityLabel={name} style={[styles.photoCard, { transform: [{ rotate: rotation }] }]}>
    {uri
      ? <Image source={{ uri: String(uri) }} style={styles.photo} />
      : <View style={styles.photoFallback}><Ionicons name="person" size={54} color="#D79AA8" /></View>}
    <View style={styles.photoShade} />
    <Text numberOfLines={1} style={styles.photoName}>{name}</Text>
  </View>;
}

export default function MatchScreen() {
  const { id, conversationId, name, photo, userId, myName, myPhoto } = useLocalSearchParams();
  const displayName = Array.isArray(name) ? name[0] : name;
  const matchPhoto = Array.isArray(photo) ? photo[0] : photo;
  const chatId = normalizeId(Array.isArray(conversationId) ? conversationId[0] : conversationId);
  const matchId = normalizeId(Array.isArray(id) ? id[0] : id);
  const matchedUserId = normalizeId(Array.isArray(userId) ? userId[0] : userId);
  const ownName = Array.isArray(myName) ? myName[0] : myName;
  const ownPhoto = Array.isArray(myPhoto) ? myPhoto[0] : myPhoto;

  const openChat = () => {
    if (!chatId) {
      router.replace('/(tabs)/messages');
      return;
    }
    router.replace({
      pathname: '/chat/[id]',
      params: {
        id: chatId,
        matchId: matchId || '',
        userId: matchedUserId || '',
        name: String(displayName || ''),
        photo: String(matchPhoto || ''),
      },
    });
  };

  return <SafeAreaView style={styles.safe}>
    <View style={styles.content}>
      <Pressable accessibilityLabel="Close match" style={styles.close} onPress={() => router.replace('/(tabs)/likes')}>
        <Ionicons name="close" size={23} color="#6F6971" />
      </Pressable>
      <View style={styles.confetti}><Ionicons name="sparkles" size={29} color="#F0B84D" /></View>
      <Text style={styles.title}>It&apos;s a match!</Text>
      <View style={styles.photos}>
        <MatchPhoto uri={ownPhoto} name={ownName || 'You'} rotation="-5deg" />
        <MatchPhoto uri={matchPhoto} name={displayName || 'Your match'} rotation="5deg" />
        <View style={styles.heart}><Ionicons name="heart" size={23} color="#FFF" /></View>
      </View>
      <Pressable style={styles.primary} onPress={openChat}>
        <Text style={styles.primaryText}>Message</Text>
        <Ionicons name="arrow-forward" size={18} color="#FFF" />
      </Pressable>
      <Pressable style={styles.secondary} onPress={() => router.dismissTo('/(tabs)/discover')}>
        <Text style={styles.secondaryText}>Keep exploring</Text>
      </Pressable>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#161B26' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22 },
  close: { position: 'absolute', top: 9, right: 19, height: 42, width: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  confetti: { height: 54, width: 54, borderRadius: 20, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  title: { fontSize: 39, fontWeight: '900', fontFamily: 'PlayfairDisplay_700Bold', fontStyle: 'italic', color: '#FFF', marginTop: 4 },
  photos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: 330, marginTop: 29, marginBottom: 16 },
  photoCard: { ...CardSurface, width: '48%', height: 160, borderRadius: 80, padding: 5, overflow: 'hidden' },
  photo: { width: '100%', height: '100%', borderRadius: 75, resizeMode: 'cover' },
  photoFallback: { flex: 1, borderRadius: 75, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FCE8EF' },
  photoShade: { position: 'absolute', left: 5, right: 5, bottom: 5, height: 37, borderBottomLeftRadius: 75, borderBottomRightRadius: 75, backgroundColor: 'rgba(34, 24, 30, 0.42)' },
  photoName: { position: 'absolute', left: 8, right: 8, bottom: 18, color: '#FFF', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  heart: { position: 'absolute', height: 48, width: 48, borderRadius: 24, backgroundColor: '#F16D7A', borderWidth: 4, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  primary: { height: 54, width: '100%', maxWidth: 340, borderRadius: 999, backgroundColor: '#FF2465', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  primaryText: { fontSize: 15, fontWeight: '800', color: '#FFF' },
  secondary: { padding: 15 },
  secondaryText: { fontSize: 13, fontWeight: '700', color: '#FFE3EC' },
});
