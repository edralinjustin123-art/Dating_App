import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenHeader from '../../components/ui/ScreenHeader';
import EmptyState from '../../components/ui/EmptyState';
import { api } from '../../lib/api';
import { getNotificationPreferences, getBlockedProfiles, getMyProfile, saveNotificationPreferences, saveMyProfile } from '../../services/profiles';
import { signIn, signOut, updatePassword } from '../../services/auth';
import { requireSupabase } from '../../lib/supabase';

export default function SettingsScreen() {
  const [preferences, setPreferences] = useState({ likes_enabled: true, matches_enabled: true, messages_enabled: true });
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState('');
  const [blocks, setBlocks] = useState([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [nextProfile, nextPrefs, nextBlocks, userResult] = await Promise.all([
        getMyProfile(),
        getNotificationPreferences(),
        getBlockedProfiles(),
        requireSupabase().auth.getUser(),
      ]);
      if (userResult.error) throw userResult.error;
      setProfile(nextProfile);
      setEmail(userResult.data.user.email || '');
      setPreferences(nextPrefs);
      setBlocks(nextBlocks);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Settings are unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const toggleDiscoverable = async (value) => {
    setProfile((current) => ({ ...current, discoverable: value }));
    try {
      await saveMyProfile({ discoverable: value });
    } catch (requestError) {
      setProfile((current) => ({ ...current, discoverable: !value }));
      Alert.alert('Privacy setting not saved', requestError.message);
    }
  };

  const toggleNotification = async (field, value) => {
    const next = { ...preferences, [field]: value };
    setPreferences(next);
    try {
      await saveNotificationPreferences(next);
    } catch (requestError) {
      setPreferences(preferences);
      Alert.alert('Notification setting not saved', requestError.message);
    }
  };

  const unblock = async (profileId) => {
    setBusy(true);
    try {
      await api.unblock(profileId);
      setBlocks((current) => current.filter((item) => item.id !== profileId));
    } catch (requestError) {
      Alert.alert('Could not unblock profile', requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (newPassword.length < 8 || !currentPassword) {
      Alert.alert('Check your password', 'Enter your current password and choose a new password with at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await signIn(email, currentPassword);
      await updatePassword(newPassword);
      setCurrentPassword('');
      setNewPassword('');
      Alert.alert('Password changed', 'Your password has been updated.');
    } catch (requestError) {
      Alert.alert('Password not changed', requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch (requestError) {
      Alert.alert('Could not log out', requestError.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color="#E83E67" /></View></SafeAreaView>;
  if (error) return <SafeAreaView style={styles.safe}><View style={styles.content}><EmptyState icon="cloud-offline-outline" title="Settings unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Settings" subtitle="Your account, privacy, and preferences" showBack showBrand={false} />
      <Text style={styles.sectionTitle}>Privacy</Text>
      <SettingRow icon="eye-outline" title="Show me in Discover" description="People can find your profile while this is on." right={<Switch value={Boolean(profile?.discoverable)} onValueChange={toggleDiscoverable} trackColor={{ true: '#E83E67', false: '#DDD4D9' }} />} />
      <Text style={styles.sectionTitle}>Notifications</Text>
      <SettingRow icon="heart-outline" title="Likes" right={<Switch value={preferences.likes_enabled} onValueChange={(value) => toggleNotification('likes_enabled', value)} trackColor={{ true: '#E83E67', false: '#DDD4D9' }} />} />
      <SettingRow icon="sparkles-outline" title="New matches" right={<Switch value={preferences.matches_enabled} onValueChange={(value) => toggleNotification('matches_enabled', value)} trackColor={{ true: '#E83E67', false: '#DDD4D9' }} />} />
      <SettingRow icon="chatbubble-outline" title="Messages" right={<Switch value={preferences.messages_enabled} onValueChange={(value) => toggleNotification('messages_enabled', value)} trackColor={{ true: '#E83E67', false: '#DDD4D9' }} />} />
      <Text style={styles.sectionTitle}>Blocked profiles</Text>
      <View style={styles.group}>
        {blocks.length ? blocks.map((item) => <View key={item.id} style={styles.blockedRow}>
          <View style={{ flex: 1 }}><Text style={styles.blockedName}>DateMate member</Text><Text style={styles.blockedId}>{item.id.slice(0, 8)}…</Text></View>
          <Pressable disabled={busy} onPress={() => unblock(item.id)}><Text style={styles.action}>Unblock</Text></Pressable>
        </View>) : <Text style={styles.emptyText}>Profiles you block will appear here.</Text>}
      </View>
      <Text style={styles.sectionTitle}>Change password</Text>
      <View style={styles.group}>
        <TextInput value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="current-password" style={styles.input} placeholder="Current password" placeholderTextColor="#A8A1A9" />
        <TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" style={styles.input} placeholder="New password (8+ characters)" placeholderTextColor="#A8A1A9" />
        <Pressable disabled={busy} onPress={savePassword} style={styles.changeButton}><Text style={styles.changeText}>{busy ? 'Updating…' : 'Update password'}</Text></Pressable>
      </View>
      <Text style={styles.sectionTitle}>About</Text>
      <View style={styles.group}>
        <ActionRow title="Terms of Service" onPress={() => router.push('/legal/terms')} />
        <ActionRow title="Privacy Policy" onPress={() => router.push('/legal/privacy')} />
        <ActionRow title="About DateMate" onPress={() => Alert.alert('DateMate', 'Find. Match. Connect.')} />
      </View>
      <Pressable disabled={busy} onPress={logout} style={styles.logout}><Ionicons name="log-out-outline" size={18} color="#C8445E" /><Text style={styles.logoutText}>{busy ? 'Please wait…' : 'Log out'}</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

function SettingRow({ icon, title, description, right }) {
  return <View style={styles.settingRow}>
    <View style={styles.settingIcon}><Ionicons name={icon} size={21} color="#E83E67" /></View>
    <View style={styles.settingCopy}><Text style={styles.settingTitle}>{title}</Text>{description ? <Text style={styles.settingDescription}>{description}</Text> : null}</View>
    {right}
  </View>;
}

function ActionRow({ title, onPress }) {
  return <Pressable onPress={onPress} style={styles.actionRow}><Text style={styles.settingTitle}>{title}</Text><Ionicons name="chevron-forward" size={17} color="#B5A7AE" /></Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 20, paddingTop: 12, paddingBottom: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { color: '#302A32', fontSize: 15, fontWeight: '800', marginTop: 19, marginBottom: 9 },
  settingRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#F4ECEF' },
  settingIcon: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#FCE8EF', alignItems: 'center', justifyContent: 'center' },
  settingCopy: { flex: 1 },
  settingTitle: { color: '#4C454E', fontSize: 14, fontWeight: '700' },
  settingDescription: { color: '#9B949D', fontSize: 12, lineHeight: 18, marginTop: 4 },
  group: { ...CardSurface, borderRadius: 24, paddingHorizontal: 13, paddingVertical: 6 },
  blockedRow: { minHeight: 55, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F4ECEF' },
  blockedName: { color: '#4C454E', fontSize: 14, fontWeight: '800' },
  blockedId: { color: '#9B949D', fontSize: 11, marginTop: 4 },
  emptyText: { color: '#9B949D', fontSize: 13, paddingVertical: 14 },
  action: { color: '#E83E67', fontSize: 13, fontWeight: '800', padding: 11 },
  input: { height: 50, borderRadius: 20, backgroundColor: '#FFF9FB', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', paddingHorizontal: 14, color: '#302A32', fontSize: 14, marginTop: 8 },
  changeButton: { height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FCE8EF', marginTop: 10, marginBottom: 8 },
  changeText: { color: '#B54765', fontWeight: '800', fontSize: 14 },
  actionRow: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F4ECEF' },
  logout: { height: 49, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  logoutText: { color: '#C8445E', fontWeight: '800', fontSize: 15 },
});

