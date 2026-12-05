import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { DateMateMark } from '../../components/ui/DateMateBrand';
import PrimaryButton from '../../components/ui/PrimaryButton';
import { isAdminUser } from '../../services/admin';
import { signIn, signOut } from '../../services/auth';

export default function AdminLoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const login = async () => {
    if (!email.includes('@') || !password) {
      setError('Enter your administrator email and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await signIn(email, password);
      if (!result.session) throw new Error('No active session was returned. Confirm your email, then try again.');
      let allowed;
      try {
        allowed = await isAdminUser();
      } catch (accessError) {
        await signOut();
        throw accessError;
      }
      if (!allowed) {
        await signOut();
        setError('This account does not have administrator access.');
        return;
      }
      router.replace('/admin');
    } catch (requestError) {
      setError(requestError.message || 'We could not sign you in.');
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <View style={styles.markWrap}><DateMateMark size={42} /></View>
          <Text style={styles.brandName}>DATEMATE <Text style={styles.brandAdmin}>ADMIN</Text></Text>
          <Text style={styles.eyebrow}>SECURE ADMINISTRATOR PORTAL</Text>
        </View>
        <View style={styles.card}>
          <View style={styles.iconWrap}><Ionicons name="lock-closed-outline" size={20} color="#C54E70" /></View>
          <Text style={styles.title}>Administrator sign in</Text>
          <Text style={styles.subtitle}>Sign in with an account that has an assigned admin or moderator role.</Text>
          <Text style={styles.label}>Email address</Text>
          <TextInput
            style={styles.input}
            placeholder="admin@example.com"
            placeholderTextColor="#A8A1A9"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            value={email}
            onChangeText={setEmail}
          />
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Your password"
            placeholderTextColor="#A8A1A9"
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={login}
            returnKeyType="go"
          />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <PrimaryButton title="Sign in to admin" loading={busy} onPress={login} style={styles.button} />
        </View>
        <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.backLink}>
          <Ionicons name="arrow-back" size={15} color="#766B75" />
          <Text style={styles.backText}>Back to DateMate</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8F5F6' },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 36 },
  brand: { alignItems: 'center', marginBottom: 24 },
  markWrap: { width: 66, height: 66, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(255,227,236,0.8)', borderWidth: 1, borderColor: '#FFF' },
  brandName: { color: '#202634', fontSize: 17, fontWeight: '900', letterSpacing: 1.15, marginTop: 12 },
  brandAdmin: { color: '#C54E70', fontSize: 11, letterSpacing: 1 },
  eyebrow: { color: '#9A8B94', fontSize: 9, fontWeight: '800', letterSpacing: 1.4, marginTop: 5 },
  card: { width: '100%', maxWidth: 420, alignSelf: 'center', padding: 22, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.82)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 3 },
  iconWrap: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: 'rgba(255,227,236,0.76)', marginBottom: 13 },
  title: { color: '#202634', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#81757D', fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 20 },
  label: { color: '#514A53', fontSize: 11, fontWeight: '700', marginBottom: 6 },
  input: { height: 47, borderRadius: 20, backgroundColor: '#FBF9FA', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', paddingHorizontal: 13, color: '#302A32', fontSize: 13, marginBottom: 14 },
  error: { color: '#B54765', fontSize: 11, lineHeight: 16, marginTop: 1, marginBottom: 10 },
  button: { minHeight: 48, borderRadius: 15, marginTop: 3 },
  backLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 20, padding: 10 },
  backText: { color: '#766B75', fontSize: 11, fontWeight: '700' },
});

