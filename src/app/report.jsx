import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../components/ui/DateMateText';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { reportProfile } from '../services/profiles';
import PrimaryButton from '../components/ui/PrimaryButton';
import ScreenHeader from '../components/ui/ScreenHeader';

const reasons = [
  ['fake_profile', 'Fake or misleading profile'],
  ['harassment', 'Harassment or abusive behavior'],
  ['spam', 'Spam or scam'],
  ['underage', 'Appears to be under 18'],
  ['inappropriate_content', 'Inappropriate content'],
  ['other', 'Something else'],
];

export default function ReportScreen() {
  const { profileId, messageId } = useLocalSearchParams();
  const isMessageReport = Boolean(messageId);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!profileId || !reason) {
      Alert.alert('Choose a reason', 'Select the reason that best describes your report.');
      return;
    }
    setBusy(true);
    try {
      await reportProfile({ reportedUserId: String(profileId), messageId: messageId ? String(messageId) : null, reason, details });
      Alert.alert('Report sent', 'Thank you. Our team will review this report.', [{ text: 'Done', onPress: () => router.back() }]);
    } catch (error) {
      Alert.alert('Report not sent', error.message);
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title={isMessageReport ? 'Report message' : 'Report profile'} subtitle="Your report is private and reviewed by DateMate moderators." showBack showBrand={false} />
      <View style={styles.notice}><Ionicons name="shield-checkmark-outline" size={21} color="#E83E67" /><Text style={styles.noticeText}>{isMessageReport ? 'The selected message will be attached to your private report.' : 'If you feel unsafe, block this person too. Reporting alone does not stop future messages.'}</Text></View>
      <Text style={styles.label}>{isMessageReport ? 'Why are you reporting this message?' : 'Why are you reporting this profile?'}</Text>
      {reasons.map(([value, label]) => <Pressable key={value} onPress={() => setReason(value)} style={[styles.reason, reason === value && styles.reasonSelected]}>
        <View style={[styles.radio, reason === value && styles.radioSelected]}>{reason === value ? <View style={styles.radioDot} /> : null}</View>
        <Text style={styles.reasonText}>{label}</Text>
      </Pressable>)}
      <Text style={styles.label}>Additional details (optional)</Text>
      <TextInput value={details} onChangeText={setDetails} multiline maxLength={2000} placeholder="Tell us what happened…" placeholderTextColor="#A8A1A9" style={styles.details} />
      <PrimaryButton title="Send report" loading={busy} onPress={submit} style={styles.submit} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 21, paddingTop: 12, paddingBottom: 32 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 18, backgroundColor: '#FCE8EF', marginBottom: 20 },
  noticeText: { color: '#746A75', fontSize: 11, lineHeight: 17, flex: 1 },
  label: { color: '#302A32', fontSize: 13, fontWeight: '800', marginBottom: 10, marginTop: 7 },
  reason: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, borderRadius: 15, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#F0E5E9', marginBottom: 8 },
  reasonSelected: { borderColor: '#E83E67', backgroundColor: '#FFF2F6' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#C9BFC6', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: '#E83E67' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#E83E67' },
  reasonText: { color: '#514A53', fontSize: 12 },
  details: { minHeight: 103, borderRadius: 15, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#F0E5E9', padding: 13, textAlignVertical: 'top', color: '#302A32', fontSize: 12 },
  submit: { marginTop: 21 },
});
