import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSupabaseConfigured, requireSupabase, uniqueRealtimeChannelName } from '../../lib/supabase';
import { DateMateText as Text } from '../../components/ui/DateMateText';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const [unreadCount, setUnreadCount] = useState(0);
  const refreshUnread = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const client = requireSupabase();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError) return;
    if (!authData.user) return setUnreadCount(0);
    const { count, error } = await client.from('messages').select('id', { count: 'exact', head: true })
      .neq('sender_id', authData.user.id).is('read_at', null);
    if (!error) setUnreadCount(count || 0);
  }, []);

  useEffect(() => {
    Promise.resolve()
      .then(refreshUnread)
      .catch((error) => console.warn('Unread message count unavailable:', error.message));
    if (!isSupabaseConfigured) return undefined;
    const channel = requireSupabase().channel(uniqueRealtimeChannelName('unread-messages'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        refreshUnread().catch((error) => console.warn('Unread message count unavailable:', error.message));
      })
      .subscribe();
    return () => { requireSupabase().removeChannel(channel); };
  }, [refreshUnread]);

  return <Tabs initialRouteName="discover" screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: '#FF2465',
    tabBarInactiveTintColor: '#7A6269',
    tabBarItemStyle: { flex: 1, paddingHorizontal: 0 },
    tabBarIconStyle: { width: 56, height: 34, alignItems: 'center', justifyContent: 'center' },
    tabBarStyle: {
      position: 'absolute',
      left: 20,
      right: 20,
      bottom: Math.max(insets.bottom, 8) + 10,
      height: 64,
      paddingTop: 6,
      paddingBottom: 6,
      backgroundColor: 'rgba(255,255,255,0.97)',
      borderRadius: 26,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(31,18,22,0.08)',
      borderTopWidth: 0,
      elevation: 10,
      shadowColor: '#1F1216',
      shadowOpacity: 0.14,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 6 },
    },
    tabBarBadgeStyle: { fontFamily: 'PlusJakartaSans_700Bold' },
  }}>
    <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarLabel: tabLabel('Discover'), tabBarIcon: ({ color, size, focused }) =>
      <TabIcon name={focused ? 'navigate' : 'navigate-outline'} color={color} size={size} focused={focused} /> }} />
    <Tabs.Screen name="likes" options={{ title: 'Likes', tabBarLabel: tabLabel('Likes'), tabBarIcon: ({ color, size, focused }) =>
      <TabIcon name={focused ? 'heart' : 'heart-outline'} color={color} size={size} focused={focused} /> }} />
    <Tabs.Screen name="messages" options={{
      title: 'Messages',
      tabBarLabel: tabLabel('Messages'),
      tabBarBadge: unreadCount ? unreadCount : undefined,
      tabBarIcon: ({ color, size, focused }) =>
        <TabIcon name={focused ? 'chatbubble' : 'chatbubble-outline'} color={color} size={size} focused={focused} />,
    }} />
    <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarLabel: tabLabel('Profile'), tabBarIcon: ({ color, size, focused }) =>
      <TabIcon name={focused ? 'person' : 'person-outline'} color={color} size={size} focused={focused} /> }} />
    <Tabs.Screen name="msg_req" options={{ href: null }} />
  </Tabs>;
}

function TabIcon({ name, color, size, focused }) {
  return <View style={[styles.tabIcon, focused && styles.tabIconActive]}>
    <Ionicons name={name} size={size + 3} color={color} />
  </View>;
}

function tabLabel(label) {
  return function TabLabelRenderer({ color }) {
    return <Text numberOfLines={1} style={[styles.tabLabel, { color }]}>{label}</Text>;
  };
}

const styles = StyleSheet.create({
  tabIcon: { width: 56, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  tabIconActive: { backgroundColor: '#FBE3EA', borderRadius: 17 },
  tabLabel: { fontSize: 10.5, lineHeight: 13, fontWeight: '700', fontFamily: 'PlusJakartaSans_700Bold' },
});
