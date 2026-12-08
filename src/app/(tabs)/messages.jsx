import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateMateAvatar from '../../components/ui/DateMateAvatar';
import EmptyState from '../../components/ui/EmptyState';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { api } from '../../lib/api';
import { requireSupabase, uniqueRealtimeChannelName } from '../../lib/supabase';
import { dateMessagePreview } from '../../lib/date-invites';
import { normalizeId } from '../../lib/chat-data.mjs';

export default function MessagesScreen() {
  const [conversations, setConversations] = useState([]);
  const [matches, setMatches] = useState([]);
  const [likesCount, setLikesCount] = useState(0);
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [likesError, setLikesError] = useState('');

  const load = useCallback(async () => {
    try {
      const conversationResult = await api.getConversations();
      const validConversations = (Array.isArray(conversationResult?.conversations) ? conversationResult.conversations : [])
        .filter((item) => normalizeId(item?.conversationId) && normalizeId(item?.matchId) && normalizeId(item?.matchedUserId));
      setConversations(validConversations);
      setMatches(validConversations);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Conversations are unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMatchPreviews = useCallback(async () => {
    try {
      const { count } = await api.getLikesCount();
      setLikesCount(Number(count) || 0);
      setLikesError('');
    } catch (requestError) {
      setLikesError(requestError.message || 'Likes are unavailable.');
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(load);
    Promise.resolve().then(loadMatchPreviews);
    const channel = requireSupabase().channel(uniqueRealtimeChannelName('conversation-list'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        load();
      })
      .subscribe();
    return () => { requireSupabase().removeChannel(channel); };
  }, [load, loadMatchPreviews]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return conversations.filter((item) =>
      (!unreadOnly || item.unreadCount > 0) &&
      (!term || (item.name || '').toLocaleLowerCase().includes(term) || dateMessagePreview(item.lastMessage?.text || '').toLocaleLowerCase().includes(term)),
    );
  }, [conversations, search, unreadOnly]);

  const openChat = (item) => {
    const conversationId = normalizeId(item?.conversationId);
    if (!conversationId) return;
    router.push({
      pathname: '/chat/[id]',
      params: {
        id: conversationId,
        matchId: normalizeId(item.matchId || item.match_id) || '',
        userId: normalizeId(item.matchedUserId) || '',
        name: item.name || '',
        photo: item.photoUrl || '',
      },
    });
  };

  return <SafeAreaView style={styles.safe} edges={[]}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Messages" showBrand={false} variant="tab" rightIcon="notifications-outline" rightLabel="Notifications" onRightPress={() => router.push('/notifications')} />
      <View style={styles.search}>
        <Ionicons name="search" size={22} color="#9B949D" />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search messages" placeholderTextColor="#8D7C82" style={styles.searchInput} returnKeyType="search" />
        {search ? <Pressable onPress={() => setSearch('')}><Ionicons name="close-circle" size={22} color="#B0A8B0" /></Pressable> : null}
      </View>
      <View style={styles.filters}>
        <Pressable onPress={() => setUnreadOnly(false)} style={[styles.filterButton, !unreadOnly && styles.filterButtonActive]}><Text style={[styles.filterText, !unreadOnly && styles.filterTextActive]}>All</Text></Pressable>
        <Pressable onPress={() => setUnreadOnly(true)} style={[styles.filterButton, unreadOnly && styles.filterButtonActive]}><Text style={[styles.filterText, unreadOnly && styles.filterTextActive]}>Unread</Text></Pressable>
      </View>
      {likesError ? <Pressable onPress={loadMatchPreviews} style={styles.matchesError}><Text numberOfLines={2} style={styles.matchesErrorText}>Likes unavailable: {likesError} · Tap to retry</Text></Pressable> : null}
      {(matches.length > 0 || likesCount > 0) && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.matchesRow}>
        {matches.map((item) => <Pressable key={item.id} disabled={!normalizeId(item.conversationId)} style={styles.matchItem} onPress={() => openChat(item)} accessibilityLabel={`Open chat with ${item.name}`}>
          <View style={styles.matchAvatar}><DateMateAvatar uri={item.photoUrl} size={58} /></View>
          <Text numberOfLines={1} style={styles.matchName}>{item.name}</Text>
        </Pressable>)}
        {likesCount > 0 && <Pressable style={styles.matchItem} onPress={() => router.push('/(tabs)/likes')} accessibilityLabel={`${likesCount} people liked you`}>
          <View style={styles.likesCircle}><Text style={styles.likesCount}>+{likesCount}</Text><Text style={styles.likesLabel}>LIKES</Text></View>
          <Text numberOfLines={1} style={styles.likesCaption}>See likes</Text>
        </Pressable>}
      </ScrollView>}
      {loading
        ? <ActivityIndicator color="#E83E67" style={styles.loader} />
        : error
          ? <EmptyState icon="cloud-offline-outline" title="Messages unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} />
          : filtered.length
            ? filtered.map((item) => <Pressable key={item.conversationId} style={styles.conversation} onPress={() => openChat(item)}>
              <DateMateAvatar uri={item.photoUrl} size={56} />
              <View style={styles.conversationBody}>
                <View style={styles.nameRow}><Text style={styles.name}>{item.name}</Text><Text style={styles.time}>{item.lastMessage?.createdAt ? new Date(item.lastMessage.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</Text></View>
                <View style={styles.previewRow}><Text numberOfLines={1} style={styles.preview}>{item.lastMessage?.text ? dateMessagePreview(item.lastMessage.text) : 'Start a conversation'}</Text>{item.unreadCount > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{item.unreadCount}</Text></View>}</View>
              </View>
            </Pressable>)
            : <EmptyState icon="chatbubble-ellipses-outline" title={search || unreadOnly ? 'No messages found' : 'Your next hello is waiting'} message={search ? 'Try another search.' : unreadOnly ? undefined : 'Match with someone you like.'} actionLabel={!search && !unreadOnly ? 'Discover people' : undefined} onAction={!search && !unreadOnly ? () => router.push('/(tabs)/discover') : undefined} />}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  content: { padding: 8, paddingTop: 0, paddingBottom: 110 },
  search: { ...CardSurface, height: 52, borderRadius: 26, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 15 },
  searchInput: { flex: 1, color: '#1F1216', fontSize: 15, paddingVertical: 0 },
  filters: { flexDirection: 'row', gap: 9, marginBottom: 13 },
  filterButton: { ...CardSurface, height: 40, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  filterButtonActive: { backgroundColor: '#A62C4B' },
  filterText: { color: '#7A6269', fontSize: 13, fontWeight: '700' },
  filterTextActive: { color: '#FFF' },
  matchesRow: { gap: 15, paddingBottom: 14 },
  matchItem: { width: 76, alignItems: 'center', gap: 6 },
  matchAvatar: { padding: 2, borderRadius: 38, borderWidth: 1.5, borderColor: '#A62C4B', backgroundColor: '#FFF' },
  matchName: { width: 76, textAlign: 'center', color: '#1F1216', fontSize: 12, fontWeight: '600' },
  likesCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#F7DCE2', borderWidth: 1, borderColor: '#E8BFC9', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  likesCount: { color: '#A62C4B', fontSize: 18, fontWeight: '800' },
  likesLabel: { color: '#8A1F3B', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  likesCaption: { color: '#7A6269', fontSize: 12, fontWeight: '600' },
  matchesError: { marginBottom: 12, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FCEDEF' },
  matchesErrorText: { color: '#8A1F3B', fontSize: 12, fontWeight: '600' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 },
  sectionTitle: { color: '#2A1A20', fontSize: 19, fontWeight: '700' },
  seeAll: { color: '#8A2447', fontSize: 14, fontWeight: '700' },
  loader: { marginVertical: 22 },
  conversation: { ...CardSurface, flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14, marginBottom: 10, borderRadius: 22 },
  conversationBody: { flex: 1 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: '#1F1216', fontWeight: '700', fontSize: 15 },
  time: { color: '#7A6269', fontSize: 12 },
  previewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9, marginTop: 6 },
  preview: { color: '#7A6269', fontSize: 13, flex: 1 },
  badge: { minWidth: 23, height: 23, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B83A64' },
  badgeText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
});

