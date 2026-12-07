import { useEffect } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { normalizeId } from '../../lib/chat-data.mjs';

export default function MessageByMatchRoute() {
  const { matchId: rawMatchId, conversationId: rawConversationId, userId: rawUserId, name, photo } = useLocalSearchParams();
  const matchId = normalizeId(Array.isArray(rawMatchId) ? rawMatchId[0] : rawMatchId);
  const conversationId = normalizeId(Array.isArray(rawConversationId) ? rawConversationId[0] : rawConversationId);
  const userId = normalizeId(Array.isArray(rawUserId) ? rawUserId[0] : rawUserId);
  const displayName = Array.isArray(name) ? name[0] : name;
  const photoUrl = Array.isArray(photo) ? photo[0] : photo;

  useEffect(() => {
    if (!matchId || !conversationId || !userId) {
      router.replace('/(tabs)/messages');
      return;
    }
    router.replace({
      pathname: '/chat/[id]',
      params: {
        id: conversationId,
        matchId,
        userId,
        name: displayName || '',
        photo: photoUrl || '',
        focusComposer: 'true',
      },
    });
  }, [conversationId, displayName, matchId, photoUrl, userId]);

  return <SafeAreaView style={styles.safe}>
    <View style={styles.center}><ActivityIndicator color="#E83E67" /></View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
