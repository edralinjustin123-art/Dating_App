import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../../components/ui/EmptyState';
import PrimaryButton from '../../components/ui/PrimaryButton';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { getApplicationSettings, updateApplicationSetting } from '../../services/admin';

export default function AdminSettingsScreen() {
  const [announcement, setAnnouncement] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const settings = await getApplicationSettings();
      const values = Object.fromEntries(settings.map((item) => [item.key, item.value]));
      setAnnouncement(typeof values.announcement_text === 'string' ? values.announcement_text : '');
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Application settings are unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      await updateApplicationSetting('announcement_text', announcement.trim());
      Alert.alert('Settings saved', 'The DateMate home screen has been updated.');
    } catch (requestError) {
      Alert.alert('Settings not saved', requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Announcements" showBack />
      {loading ? <ActivityIndicator color="#E83E67" style={styles.loader} />
        : error ? <EmptyState icon="lock-closed-outline" title="Settings unavailable" message={error} actionLabel="Retry" onAction={load} busy={loading} />
          : <View style={styles.card}>
            <Text style={styles.label}>Announcement</Text>
            <TextInput value={announcement} onChangeText={setAnnouncement} maxLength={240} multiline style={[styles.input, styles.multiline]} placeholder="Add an announcement" placeholderTextColor="#A8A1A9" />
            <PrimaryButton title="Save" loading={busy} onPress={save} style={styles.button} />
          </View>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 20, paddingTop: 12, paddingBottom: 34 },
  loader: { marginVertical: 28 },
  card: { ...CardSurface, padding: 16, borderRadius: 24 },
  label: { color: '#514A53', fontSize: 12, fontWeight: '800', marginTop: 12, marginBottom: 7 },
  input: { height: 47, borderRadius: 20, backgroundColor: '#FFF9FB', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', paddingHorizontal: 12, color: '#302A32', fontSize: 12 },
  multiline: { height: 95, textAlignVertical: 'top', paddingTop: 12 },
  button: { marginTop: 20 },
});


