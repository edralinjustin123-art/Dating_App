import { CardSurface } from '../../constants/theme';
import { useEffect, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { api } from '../../lib/api';
import { isSupabaseConfigured } from '../../lib/supabase';
import PrimaryButton from '../../components/ui/PrimaryButton';
import { DateMateMark, DateMateWordmark } from '../../components/ui/DateMateBrand';
import { signIn } from '../../services/auth';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoTranslate] = useState(() => new Animated.Value(10));
  const [logoScale] = useState(() => new Animated.Value(0.82));
  const [wordmarkOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.stagger(130, [
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1, damping: 10, stiffness: 150, useNativeDriver: true }),
        Animated.timing(logoTranslate, { toValue: 0, duration: 420, useNativeDriver: true }),
      ]),
      Animated.timing(wordmarkOpacity, { toValue: 1, duration: 360, useNativeDriver: true }),
    ]).start();
  }, [logoOpacity, logoScale, logoTranslate, wordmarkOpacity]);

  useEffect(() => {
    if (!busy) return undefined;
    const heartbeat = Animated.loop(Animated.sequence([
      Animated.timing(logoScale, { toValue: 1.08, duration: 240, useNativeDriver: true }),
      Animated.timing(logoScale, { toValue: 1, duration: 240, useNativeDriver: true }),
    ]));
    heartbeat.start();
    return () => heartbeat.stop();
  }, [busy, logoScale]);

  const login = async () => {
    if (!email.includes('@') || !password) {
      setError('Enter your email address and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await signIn(email.trim(), password);
      if (!result.session) throw new Error('No active session was returned. Confirm your email, then sign in.');
    } catch (requestError) {
      setError(requestError.message || 'We could not sign you in.');
    } finally {
      setBusy(false);
    }
  };

  const forgotPassword = async () => {
    setForgotEmail(email);
    setForgotError('');
    setForgotSent(false);
    setForgotOpen(true);
  };

  const sendResetLink = async () => {
    if (!forgotEmail.includes('@')) {
      setForgotError('Enter a valid email address.');
      return;
    }
    setForgotBusy(true);
    setForgotError('');
    try {
      await api.forgotPassword(forgotEmail.trim(), Linking.createURL('reset-password'));
      setForgotSent(true);
    } catch (requestError) {
      setForgotError(requestError.message || 'We could not send a reset email.');
    } finally {
      setForgotBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Animated.View style={[styles.logoBadge, { opacity: logoOpacity, transform: [{ translateY: logoTranslate }, { scale: logoScale }] }]}>
            <DateMateMark size={54} />
          </Animated.View>
          <Animated.View style={{ opacity: wordmarkOpacity }}><DateMateWordmark size={23} /></Animated.View>
          <Animated.Text allowFontScaling={false} style={[styles.tagline, { opacity: wordmarkOpacity, includeFontPadding: false }]}>Find. Match. Connect.</Animated.Text>
        </View>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to keep the good conversations going.</Text>
        {!isSupabaseConfigured && <View style={styles.setupNotice}><Ionicons name="information-circle-outline" size={18} color="#B54765" /><Text style={styles.setupText}>Connect your Supabase project in .env to enable sign-in.</Text></View>}
        <Text style={styles.label}>Email address</Text>
        <TextInput style={styles.input} placeholder="you@example.com" placeholderTextColor="#A8A1A9" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" value={email} onChangeText={setEmail} />
        <Text style={styles.label}>Password</Text>
        <View style={styles.passwordWrap}><TextInput style={styles.passwordInput} placeholder="Your password" placeholderTextColor="#A8A1A9" secureTextEntry={!showPassword} autoComplete="password" textContentType="password" value={password} onChangeText={setPassword} /><Pressable onPress={() => setShowPassword((value) => !value)} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={16} color="#8A8490" /></Pressable></View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.options}><View /><Pressable disabled={busy} onPress={forgotPassword}><Text style={styles.link}>Forgot password?</Text></Pressable></View>
        <PrimaryButton title="Log in" loading={busy} onPress={login} style={styles.primary} textStyle={styles.primaryText} />
        <View style={styles.footer}><Text style={styles.muted}>New to DateMate? </Text><Pressable onPress={() => router.push('/(auth)/signup')}><Text style={styles.link}>Create an account</Text></Pressable></View>
      </ScrollView>
    </KeyboardAvoidingView>
    <Modal visible={forgotOpen} transparent animationType="slide" onRequestClose={() => setForgotOpen(false)}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setForgotOpen(false)} accessibilityLabel="Close password reset" />
        <View style={[styles.sheet, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
          <View style={styles.sheetHandle} />
          {forgotSent
            ? <>
              <Text style={styles.sheetTitle}>Check your inbox</Text>
              <Text style={styles.sheetSubtitle}>If an account exists for {forgotEmail.trim()}, a password reset link has been sent.</Text>
              <PrimaryButton title="Done" onPress={() => setForgotOpen(false)} style={styles.sheetButton} />
            </>
            : <>
              <Text style={styles.sheetTitle}>Reset password</Text>
              <Text style={styles.sheetSubtitle}>Enter your email address and we’ll send a secure reset link.</Text>
              <Text style={styles.label}>Email address</Text>
              <TextInput value={forgotEmail} onChangeText={setForgotEmail} placeholder="you@example.com" placeholderTextColor="#A8A1A9" keyboardType="email-address" autoCapitalize="none" style={styles.input} />
              {forgotError ? <Text style={styles.error}>{forgotError}</Text> : null}
              <View style={styles.sheetActions}>
                <Pressable onPress={() => setForgotOpen(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable>
                <PrimaryButton title="Send reset link" loading={forgotBusy} onPress={sendResetLink} style={styles.sheetButton} />
              </View>
            </>}
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 21, paddingTop: 12, paddingBottom: 22, justifyContent: 'flex-start' },
  brand: { alignItems: 'center', marginBottom: 17, gap: 5 },
  logoBadge: { ...CardSurface, width: 72, height: 72, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  tagline: { color: '#7A6269', fontSize: 12, marginTop: 1, fontFamily: 'PlusJakartaSans_500Medium' },
  title: { color: '#161B26', fontSize: 29, lineHeight: 36, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold' },
  subtitle: { color: '#7A6269', fontSize: 14, lineHeight: 20, marginTop: 3, marginBottom: 18 },
  setupNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 14, backgroundColor: '#FFE3EC', marginBottom: 15 },
  setupText: { color: '#B31242', fontSize: 13, flex: 1 },
  label: { color: '#1F1216', fontSize: 13, fontWeight: '700', marginBottom: 6, marginLeft: 1 },
  input: { height: 50, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31, 18, 22, 0.08)', backgroundColor: '#FFF', paddingHorizontal: 14, fontSize: 15, marginBottom: 14, color: '#1F1216' },
  passwordWrap: { height: 50, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31, 18, 22, 0.08)', backgroundColor: '#FFF', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 9 },
  passwordInput: { flex: 1, color: '#1F1216', fontSize: 15 },
  error: { color: '#B31242', fontSize: 13, lineHeight: 19, marginTop: 1, marginBottom: 6 },
  options: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  link: { color: '#FF2465', fontSize: 13, fontWeight: '800' },
  primary: { marginTop: 0, borderRadius: 999 },
  primaryText: { fontSize: 15, fontWeight: '800' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 18 },
  muted: { color: '#7A6269', fontSize: 13 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.48)' },
  sheet: { paddingHorizontal: 24, paddingTop: 13, paddingBottom: 28, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: '#FFFFFF' },
  sheetHandle: { width: 38, height: 4, borderRadius: 99, backgroundColor: '#E8DDE1', alignSelf: 'center', marginBottom: 18 },
  sheetTitle: { color: '#161B26', fontFamily: 'PlayfairDisplay_700Bold', fontSize: 24, fontWeight: '700' },
  sheetSubtitle: { color: '#7A6269', fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 18 },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  cancelButton: { height: 48, paddingHorizontal: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF6F6' },
  cancelText: { color: '#7A6269', fontSize: 13, fontWeight: '700' },
  sheetButton: { flex: 1, marginTop: 0 },
});
