import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateMateAvatar from '../../components/ui/DateMateAvatar';
import EmptyState from '../../components/ui/EmptyState';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { getAdminUsers, setAccountStatus } from '../../services/admin';

export default function AdminUsersScreen() {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setUsers(await getAdminUsers(search));
    } catch (requestError) {
      setError(requestError.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, [search]);
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const toggleStatus = (user) => {
    const next = user.account_status === 'suspended' ? 'active' : 'suspended';
    Alert.alert(next === 'suspended' ? 'Suspend this account?' : 'Restore this account?', 'Access changes immediately.', [
      { text: 'Cancel', style: 'cancel' },
      { text: next === 'suspended' ? 'Suspend' : 'Restore', style: next === 'suspended' ? 'destructive' : 'default', onPress: async () => {
        setPendingId(user.id);
        try {
          await setAccountStatus(user.id, next);
          setUsers((current) => current.map((item) => item.id === user.id ? { ...item, account_status: next } : item));
        } catch (requestError) {
          Alert.alert('Account status not changed', requestError.message);
        } finally {
          setPendingId('');
        }
      } },
    ]);
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Users" showBack />
      <TextInput value={search} onChangeText={setSearch} style={styles.search} placeholder="Search name or username" placeholderTextColor="#A8A1A9" />
      {loading ? <ActivityIndicator color="#E83E67" style={styles.loader} />
        : error ? <EmptyState icon="lock-closed-outline" title="Users unavailable" message={error} actionLabel="Retry" onAction={load} busy={loading} />
          : users.length ? users.map((user) => <View key={user.id} style={styles.user}>
            <DateMateAvatar size={44} borderRadius={16} />
            <View style={styles.userCopy}><Text style={styles.name}>{user.display_name || user.username || 'DateMate member'}</Text><Text style={styles.userId}>{user.id.slice(0, 8)}… · {user.account_status}</Text></View>
            <Pressable disabled={pendingId === user.id} onPress={() => toggleStatus(user)} style={[styles.statusButton, user.account_status === 'suspended' && styles.restore]}>
              <Text style={[styles.statusText, user.account_status === 'suspended' && styles.restoreText]}>{pendingId === user.id ? 'Saving…' : user.account_status === 'suspended' ? 'Restore' : 'Suspend'}</Text>
            </Pressable>
          </View>) : <EmptyState icon="people-outline" title="No users found" message={search ? 'Try another search.' : 'There are no registered members yet.'} />}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 20, paddingTop: 12, paddingBottom: 34 },
  search: { height: 46, borderRadius: 20, backgroundColor: '#FFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', paddingHorizontal: 13, color: '#302A32', fontSize: 12, marginBottom: 13 },
  loader: { marginVertical: 28 },
  user: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 11, backgroundColor: '#FFF', borderRadius: 17, borderWidth: 1, borderColor: '#F2E9ED', marginBottom: 8 },
  userCopy: { flex: 1 },
  name: { color: '#39333B', fontSize: 12, fontWeight: '800' },
  userId: { color: '#9B949D', fontSize: 9, marginTop: 4 },
  statusButton: { backgroundColor: '#FCE8EF', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 13 },
  restore: { backgroundColor: '#E8F7F1' },
  statusText: { color: '#B54765', fontSize: 10, fontWeight: '800' },
  restoreText: { color: '#237A5B' },
});

