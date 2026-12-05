import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { isSupabaseConfigured } from '../../lib/supabase';
import PrimaryButton from '../../components/ui/PrimaryButton';

export default function SignupScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const signup = async () => {
    if (!name.trim() || !email.includes('@') || password.length < 8 || password !== confirmPassword || !accepted) {
      setError('Enter your name and a valid email, use a password with at least 8 characters, confirm it, and accept the terms.');
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Add your Supabase URL and anon key to .env before creating an account.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api.register({ name: name.trim(), email: email.trim(), password });
      if (result.session) {
        router.replace('/onboarding');
      } else {
        setPassword('');
        setConfirmPassword('');
        setError('Email confirmation is still enabled in Supabase, so signup cannot continue to profile setup yet. To use direct signup, turn off Confirm email in Supabase Dashboard > Authentication > Providers > Email. If you keep confirmation enabled, configure SMTP and confirm the email first.');
      }
    } catch (requestError) {
      if (requestError?.code === 'over_email_send_rate_limit' || /email.*rate.?limit/i.test(requestError?.message || '')) {
        setError('Signup is still trying to send a confirmation email and Supabase has rate-limited delivery. To continue directly to profile setup, turn off Confirm email in Supabase Dashboard > Authentication > Providers > Email. Otherwise, check the SMTP provider and wait for the limit to reset.');
      } else if (/error sending confirmation email/i.test(requestError?.message || '')) {
        setError('Supabase could not send the signup confirmation email (HTTP 500). To skip confirmation and continue directly to hobbies and profile setup, turn off Confirm email in Supabase Dashboard > Authentication > Providers > Email. If you keep it on, fix SMTP delivery and check Authentication > Users before retrying.');
      } else if (requestError?.status === 504 || /\b504\b|gateway timeout/i.test(requestError?.message || '')) {
        setError('Supabase Auth timed out while sending the signup email (HTTP 504). To skip confirmation and continue directly to profile setup, turn off Confirm email in Supabase Dashboard > Authentication > Providers > Email. If you keep it on, check SMTP delivery and Authentication > Users before retrying.');
      } else {
        setError(requestError.message || 'We could not create your account.');
      }
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.authToggle}>
          <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.toggleButton}>
            <Text style={styles.toggleText}>Sign In</Text>
          </Pressable>
          <View style={[styles.toggleButton, styles.toggleActive]} accessibilityRole="tab" accessibilityState={{ selected: true }}>
            <Text style={[styles.toggleText, styles.toggleActiveText]}>Create Account</Text>
          </View>
        </View>
        {!isSupabaseConfigured && <View style={styles.notice}><Ionicons name="information-circle-outline" size={18} color="#B54765" /><Text style={styles.noticeText}>Connect Supabase in .env to create an account.</Text></View>}
        <Field label="First Name" value={name} onChangeText={setName} placeholder="Your first name" autoComplete="given-name" />
        <Field label="Email Address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput value={password} onChangeText={setPassword} placeholder="Create a password" secureTextEntry autoComplete="new-password" style={styles.input} placeholderTextColor="#A8A1A9" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Confirm Password</Text>
          <TextInput value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Enter your password again" secureTextEntry autoComplete="new-password" style={styles.input} placeholderTextColor="#A8A1A9" />
          {confirmPassword ? <Text style={[styles.passwordMatch, confirmPassword === password ? styles.available : styles.unavailable]}>{confirmPassword === password ? '✓ Passwords match' : 'Passwords do not match'}</Text> : null}
        </View>
        <Pressable style={styles.termsRow} onPress={() => setAccepted((value) => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: accepted }}>
          <Ionicons name={accepted ? 'checkbox' : 'square-outline'} size={21} color={accepted ? '#E83E67' : '#A8A1A9'} />
          <Text style={styles.termsText}>I agree to the <Text style={styles.link} onPress={() => router.push('/legal/terms')}>Terms of Service</Text> and <Text style={styles.link} onPress={() => router.push('/legal/privacy')}>Privacy Policy</Text>.</Text>
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Start Profile Setup" loading={busy} onPress={signup} style={styles.primary} />
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function Field({ label, ...props }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} style={styles.input} placeholderTextColor="#A8A1A9" />
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, justifyContent: 'flex-start' },
  authToggle: { height: 46, flexDirection: 'row', padding: 4, borderRadius: 24, backgroundColor: '#FFF', marginBottom: 26 },
  toggleButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  toggleActive: { backgroundColor: '#161B26' },
  toggleText: { color: '#7A6269', fontSize: 13, fontWeight: '700', fontFamily: 'PlusJakartaSans_700Bold' },
  toggleActiveText: { color: '#FFF' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 14, backgroundColor: '#FCE8EF', marginBottom: 14 },
  noticeText: { color: '#8F4860', fontSize: 13, flex: 1 },
  field: { marginBottom: 15 },
  label: { color: '#1F1216', fontSize: 12, fontWeight: '700', marginBottom: 7, marginLeft: 1 },
  input: { height: 56, borderRadius: 21, backgroundColor: '#FFF', paddingHorizontal: 18, fontSize: 15, color: '#1F1216' },
  available: { color: '#16845D', fontSize: 11, fontWeight: '800' },
  unavailable: { color: '#B31242', fontSize: 11, fontWeight: '800' },
  passwordMatch: { marginTop: 5, marginLeft: 2 },
  termsRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 3, marginBottom: 10 },
  termsText: { flex: 1, color: '#766F78', fontSize: 11, lineHeight: 16 },
  link: { color: '#D93560', fontWeight: '800' },
  error: { color: '#C8445E', fontSize: 12, lineHeight: 17, marginBottom: 8 },
  primary: { marginTop: 5, paddingVertical: 3, borderRadius: 999 },
});
