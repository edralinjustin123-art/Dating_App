import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateText as Text } from '../components/ui/DateMateText';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../components/ui/EmptyState';
import DateMateAvatar from '../components/ui/DateMateAvatar';
import ScreenHeader from '../components/ui/ScreenHeader';
import { api } from '../lib/api';
import { requireSupabase, uniqueRealtimeChannelName } from '../lib/supabase';
import { normalizeId } from '../lib/chat-data.mjs';
import { getNotifications, markNotificationRead } from '../services/notifications';
import { getProfile } from '../services/profiles';

const notificationCopy = {
  like: 'liked your profile',
  match: 'is a new match',
  message: 'sent you a message',
  profile: 'updated their profile',
};

export default function NotificationsScreen() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const notifications = await getNotifications();
      const hydrated = await Promise.all(notifications.map(async (item) => {
        if (!item.sender_id) return { ...item, sender: null };
        return { ...item, sender: await getProfile(item.sender_id) };
      }));
      setItems(hydrated);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Notifications are unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(load);
    const channel = requireSupabase().channel(uniqueRealtimeChannelName('notification-feed'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => { load(); })
      .subscribe();
    return () => { requireSupabase().removeChannel(channel); };
  }, [load]);

  const markAll = async () => {
    setBusy(true);
    try {
      await markNotificationRead();
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
    } catch (requestError) {
      setError(requestError.message || 'Notifications could not be marked as read.');
    } finally {
      setBusy(false);
    }
  };

  const openNotification = async (item) => {
    try {
      if (!item.is_read) await markNotificationRead(item.id);
      setItems((current) => current.map((notification) => notification.id === item.id ? { ...notification, is_read: true } : notification));
      if (item.type === 'like' && normalizeId(item.sender_id)) {
        router.push({ pathname: '/profile/[id]', params: { id: normalizeId(item.sender_id) } });
      } else if (item.type === 'match') {
        const { matches } = await api.getMatches();
        const match = matches.find((entry) => entry.id === item.reference_id);
        const conversationId = normalizeId(match?.conversationId);
        if (conversationId) router.push({ pathname: '/chat/[id]', params: { id: conversationId, matchId: normalizeId(match.matchId || match.id) || '', userId: normalizeId(match.matchedUserId) || '', name: match.name || '', photo: match.photoUrl || '' } });
      } else if (item.type === 'message') {
        const { conversations } = await api.getConversations();
        const conversation = conversations.find((entry) => entry.conversationId === item.reference_id);
        const conversationId = normalizeId(conversation?.conversationId);
        if (conversationId) router.push({ pathname: '/chat/[id]', params: { id: conversationId, matchId: normalizeId(conversation.matchId) || '', userId: normalizeId(conversation.matchedUserId) || '', name: conversation.name || '', photo: conversation.photoUrl || '' } });
      }
    } catch (requestError) {
      setError(requestError.message || 'This notification could not be opened.');
    }
  };

  const unreadCount = items.filter((item) => !item.is_read).length;
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Notifications" subtitle={unreadCount ? `${unreadCount} unread` : 'You’re all caught up'} showBack showBrand={false} />
      {unreadCount > 0 && <Pressable disabled={busy} onPress={markAll} style={styles.markAll}><Text style={styles.markAllText}>{busy ? 'Updating…' : 'Mark all as read'}</Text></Pressable>}
      {loading ? <ActivityIndicator color="#E83E67" style={styles.loader} />
        : error ? <EmptyState icon="cloud-offline-outline" title="Notifications unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} />
          : items.length ? items.map((item) => <Pressable key={item.id} onPress={() => openNotification(item)} style={[styles.item, !item.is_read && styles.unread]}>
            <DateMateAvatar uri={item.sender?.photoUrl} size={46} borderRadius={16} />
            <View style={styles.copy}>
              <Text style={styles.message}><Text style={styles.sender}>{item.sender?.name || 'Someone'}</Text> {notificationCopy[item.type] || 'has an update for you'}</Text>
              <Text style={styles.time}>{new Date(item.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
            </View>
            {!item.is_read && <View style={styles.dot} />}
          </Pressable>)
            : <EmptyState icon="notifications-outline" title="No notifications yet" message="Likes, matches, and new messages will show up here." />}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 20, paddingTop: 12, paddingBottom: 34 },
  markAll: { alignSelf: 'flex-end', paddingVertical: 7, marginBottom: 8 },
  markAllText: { color: '#E83E67', fontSize: 13, fontWeight: '800' },
  loader: { marginVertical: 28 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14, borderRadius: 19, backgroundColor: '#FFF', marginBottom: 10, borderWidth: 1, borderColor: '#F2E9ED' },
  unread: { backgroundColor: '#FFF2F6', borderColor: '#F7D6E0' },
  copy: { flex: 1 },
  message: { color: '#746E77', fontSize: 14, lineHeight: 21 },
  sender: { color: '#302A32', fontWeight: '800' },
  time: { color: '#A49DA5', fontSize: 12, marginTop: 5 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E83E67' },
});
