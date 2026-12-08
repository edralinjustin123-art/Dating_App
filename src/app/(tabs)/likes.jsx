import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../../components/ui/EmptyState';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { api } from '../../lib/api';
import { useAuth } from '../../hooks/use-auth';
import { normalizeId } from '../../lib/chat-data.mjs';

export default function LikesScreen() {
  const { profile: ownProfile } = useAuth();
  const [likes, setLikes] = useState([]);
  const [matches, setMatches] = useState([]);
  const [activeTab, setActiveTab] = useState('received');
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState(null);
  const [openedChatIds, setOpenedChatIds] = useState(() => new Set());
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [likeResult, matchResult] = await Promise.all([api.getLikes(), api.getMatches()]);
      const nextLikes = (Array.isArray(likeResult?.likes) ? likeResult.likes : [])
        .filter((person) => normalizeId(person?.id));
      setLikes(nextLikes);
      setMatches((Array.isArray(matchResult?.matches) ? matchResult.matches : [])
        .filter((item) => normalizeId(item?.id) && normalizeId(item?.matchedUserId)));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'We could not load your likes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const likeBack = async (person) => {
    if (!normalizeId(person?.id)) return;
    setActingId(person.id);
    try {
      const result = await api.swipe(person.id, 'like');
      setLikes((current) => current.filter((item) => item.id !== person.id));
      if (result.match) {
        const matchId = normalizeId(result.match.id);
        const conversationId = normalizeId(result.match.conversationId);
        if (!matchId) {
          await load();
          return;
        }
        router.push({ pathname: '/match', params: {
          id: matchId,
          conversationId: conversationId || '',
          name: person.name,
          photo: person.photoUrl || '',
          userId: person.id,
          myName: ownProfile?.display_name || '',
          myPhoto: ownProfile?.photoUrl || '',
        } });
      }
    } catch (requestError) {
      Alert.alert('Could not save your like', requestError.message);
    } finally {
      setActingId(null);
    }
  };

  const openChat = (item) => {
    const conversationId = normalizeId(item?.conversationId);
    const matchId = normalizeId(item?.matchId || item?.id);
    const matchedUserId = normalizeId(item?.matchedUserId);
    if (!conversationId || !matchId || !matchedUserId) return;
    setOpenedChatIds((items) => new Set(items).add(item.id));
    router.push({
      pathname: '/messages/[matchId]',
      params: {
        matchId,
        conversationId,
        userId: matchedUserId,
        name: item.name || '',
        photo: item.photoUrl || '',
      },
    });
  };

  return <SafeAreaView style={styles.safe} edges={[]}>
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Likes" rightIcon="notifications-outline" rightLabel="Notifications" onRightPress={() => router.push('/notifications')} showBrand={false} variant="tab" />
      {loading
        ? <ActivityIndicator color="#E83E67" style={styles.loader} />
        : error
          ? <EmptyState icon="cloud-offline-outline" title="Likes unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} />
          : <>
            <View style={styles.tabs}>
              <Pressable onPress={() => setActiveTab('received')} style={[styles.tab, activeTab === 'received' && styles.activeTab]}><Text style={[styles.tabText, activeTab === 'received' && styles.activeTabText]}>Received · {likes.length}</Text></Pressable>
              <Pressable onPress={() => setActiveTab('matches')} style={[styles.tab, activeTab === 'matches' && styles.activeTab]}><Text style={[styles.tabText, activeTab === 'matches' && styles.activeTabText]}>Matches · {matches.length}</Text></Pressable>
            </View>
            {activeTab === 'received' && (likes.length
              ? <View style={styles.grid}>
                {likes.map((person) => <View key={person.id} style={styles.personCard}>
                  <Pressable style={styles.photoCard} onPress={() => router.push({ pathname: '/profile/[id]', params: { id: person.id } })} accessibilityLabel={`View ${person.name}'s profile`}>
                    {person.photoUrl ? <Image source={{ uri: person.photoUrl }} style={styles.personPhoto} /> : <View style={styles.photoPlaceholder}><Ionicons name="person" size={42} color="#C88B9A" /></View>}
                    <LinearGradient colors={['transparent', 'rgba(31,18,22,0.86)']} style={styles.photoShade} />
                    <View style={styles.personInfo}>
                      <Text numberOfLines={1} style={styles.personName}>{person.name}{person.age ? `, ${person.age}` : ''}</Text>
                      {person.location ? <Text numberOfLines={1} style={styles.personLocation}>{person.location}</Text> : null}
                    </View>
                  </Pressable>
                  <Pressable disabled={actingId === person.id} onPress={() => likeBack(person)} style={styles.likeBack} accessibilityLabel={`Like ${person.name} back`}>
                    {actingId === person.id ? <ActivityIndicator size="small" color="#FFF" /> : <><Ionicons name="heart" size={15} color="#FFF" /><Text style={styles.likeBackText}>Like back</Text></>}
                  </Pressable>
                </View>)}
              </View>
              : <View style={styles.infoCard}><Ionicons name="heart-outline" size={21} color="#B83A64" /><Text style={styles.infoText}>A little love is on its way.</Text></View>)}
            {activeTab === 'matches' && (matches.length
              ? <View style={styles.grid}>{matches.map((item) => <View key={item.id} style={styles.personCard}>
                <Pressable style={styles.photoCard} onPress={() => openChat(item)} accessibilityLabel={`Open chat with ${item.name}`}>
                  {item.photoUrl ? <Image source={{ uri: item.photoUrl }} style={styles.personPhoto} /> : <View style={styles.photoPlaceholder}><Ionicons name="person" size={42} color="#C88B9A" /></View>}
                  <LinearGradient colors={['transparent', 'rgba(31,18,22,0.86)']} style={styles.photoShade} />
                  <View style={styles.personInfo}><Text numberOfLines={1} style={styles.personName}>{item.name}{item.age ? `, ${item.age}` : ''}</Text><Text numberOfLines={1} style={styles.personLocation}>Matched</Text></View>
                </Pressable>
                {!item.hasMessages && !openedChatIds.has(item.id) && normalizeId(item.conversationId)
                  ? <Pressable onPress={() => openChat(item)} style={styles.likeBack} accessibilityLabel={`Start a chat with ${item.name}`}>
                    <Ionicons name="chatbubble-ellipses" size={15} color="#FFF" /><Text style={styles.likeBackText}>Say hi</Text>
                  </Pressable>
                  : null}
              </View>)}</View>
              : <EmptyState icon="sparkles-outline" title="Your next hello is waiting" message="Match with someone you like." actionLabel="Discover people" onAction={() => router.push('/(tabs)/discover')} />)}
          </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  content: { padding: 8, paddingTop: 0, paddingBottom: 110 },
  tabs: { flexDirection: 'row', padding: 4, backgroundColor: 'rgba(247,220,226,0.72)', borderRadius: 999, marginBottom: 18 },
  tab: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  activeTab: { backgroundColor: '#FFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 3 },
  tabText: { color: '#7A6269', fontSize: 14, fontWeight: '700' },
  activeTabText: { color: '#A62C4B' },
  loader: { marginVertical: 28 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  personCard: { width: '48.5%' },
  photoCard: { width: '100%', aspectRatio: 0.75, borderRadius: 20, overflow: 'hidden', backgroundColor: '#F7DCE2' },
  personPhoto: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7DCE2' },
  photoShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  personInfo: { position: 'absolute', left: 11, right: 11, bottom: 11 },
  personName: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  personLocation: { color: '#F7DCE2', fontSize: 12, fontWeight: '600', marginTop: 4 },
  likeBack: { minHeight: 44, borderRadius: 999, marginTop: 9, backgroundColor: '#A62C4B', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 },
  likeBackText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  infoCard: { ...CardSurface, flexDirection: 'row', alignItems: 'center', gap: 13, padding: 22, borderRadius: 24 },
  infoText: { color: '#7A6269', fontSize: 16, flex: 1 },
});

