import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../components/ui/DateMateText';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { exchangeOAuthCode, updatePassword } from '../services/auth';
import PrimaryButton from '../components/ui/PrimaryButton';

export default function ResetPasswordScreen() {
  const { code } = useLocalSearchParams();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ready, setReady] = useState(!code);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code) return;
    let active = true;
    exchangeOAuthCode(String(code)).then(() => {
      if (active) setReady(true);
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'This reset link is invalid or has expired.');
    });
    return () => { active = false; };
  }, [code]);

  const save = async () => {
    if (password.length < 8 || password !== confirmPassword) {
      setError('Use at least 8 characters and make sure both passwords match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
      Alert.alert('Password updated', 'You can now sign in with your new password.');
      router.replace('/(tabs)/discover');
    } catch (requestError) {
      setError(requestError.message || 'Your password could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe}>
    <View style={styles.content}>
      <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={23} color="#37333A" /></Pressable>
      <View style={styles.icon}><Ionicons name="key-outline" size={25} color="#E83E67" /></View>
      <Text style={styles.title}>Choose a new password</Text>
      <Text style={styles.subtitle}>Your password must be at least 8 characters.</Text>
      {!ready && !error ? <Text style={styles.note}>Verifying your reset link…</Text> : null}
      {ready && <>
        <Text style={styles.label}>New password</Text>
        <TextInput value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" style={styles.input} placeholder="At least 8 characters" placeholderTextColor="#A8A1A9" />
        <Text style={styles.label}>Confirm password</Text>
        <TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" style={styles.input} placeholder="Repeat your password" placeholderTextColor="#A8A1A9" />
        <PrimaryButton title="Update password" onPress={save} loading={busy} style={styles.button} />
      </>}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { flex: 1, justifyContent: 'center', padding: 26 },
  back: { position: 'absolute', top: 20, left: 22, height: 42, width: 42, justifyContent: 'center' },
  icon: { width: 57, height: 57, borderRadius: 20, backgroundColor: '#FCE8EF', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title: { color: '#25212B', fontSize: 25, fontWeight: '900' },
  subtitle: { color: '#8A8490', fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 23 },
  label: { color: '#514A53', fontSize: 12, fontWeight: '800', marginBottom: 7 },
  input: { height: 50, borderRadius: 20, backgroundColor: '#FFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', paddingHorizontal: 14, marginBottom: 15, color: '#25212B' },
  button: { marginTop: 5 },
  note: { color: '#8A8490', fontSize: 12 },
  error: { color: '#C8445E', fontSize: 12, marginTop: 13 },
});
