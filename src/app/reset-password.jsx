import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../components/ui/DateMateText';
import PrimaryButton from '../components/ui/PrimaryButton';
import { DateMateMark } from '../components/ui/DateMateBrand';
import PasswordUpdateForm from '../components/auth/PasswordUpdateForm';
import { api } from '../lib/api';
import { isSupabaseConfigured, requireSupabase } from '../lib/supabase';
import { isValidEmail } from '../lib/password-rules.mjs';
import { signOut } from '../services/auth';

export default function ResetPasswordScreen() {
  const { email: emailParam } = useLocalSearchParams();
  const initialEmail = Array.isArray(emailParam) ? emailParam[0] : emailParam || '';
  const [email, setEmail] = useState(initialEmail);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [leavingToLogin, setLeavingToLogin] = useState(false);
  const [error, setError] = useState('');
  const processedUrl = useRef('');

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let active = true;
    const client = requireSupabase();
    const { data: { subscription: authSubscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event !== 'PASSWORD_RECOVERY' || !session?.user || !active) return;
      setVerifiedEmail(session.user.email || '');
      setRecoveryReady(true);
      setError('');
    });

    const handleRecoveryUrl = async (url) => {
      if (!url || processedUrl.current === url) return;
      const parsedUrl = new URL(url);
      const query = parsedUrl.searchParams;
      const fragment = new URLSearchParams(parsedUrl.hash.slice(1));
      const code = query.get('code');
      const tokenHash = query.get('token_hash') || fragment.get('token_hash');
      const type = query.get('type') || fragment.get('type');
      if (!code && type !== 'recovery') return;
      processedUrl.current = url;
      let sessionError;

      if (code) {
        ({ error: sessionError } = await client.auth.exchangeCodeForSession(code));
      } else if (tokenHash && type === 'recovery') {
        ({ error: sessionError } = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }));
      } else if (type === 'recovery') {
        const accessToken = fragment.get('access_token') || query.get('access_token');
        const refreshToken = fragment.get('refresh_token') || query.get('refresh_token');
        if (!accessToken || !refreshToken) {
          throw new Error('This password reset link is incomplete. Request a new one and try again.');
        }
        ({ error: sessionError } = await client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        }));
      } else {
        return;
      }

      if (sessionError) throw sessionError;
      if (!active) return;
      const { data, error: getSessionError } = await client.auth.getSession();
      if (getSessionError) throw getSessionError;
      if (!data.session?.user) {
        throw new Error('This password reset link did not create a valid recovery session. Request a new link and try again.');
      }
      setVerifiedEmail(data.session.user.email || '');
      setError('');
      setRecoveryReady(true);
    };

    const onUrl = (url) => {
      handleRecoveryUrl(url).catch((requestError) => {
        if (active) setError(requestError.message || 'This password reset link is invalid or expired.');
      });
    };

    const subscription = Linking.addEventListener('url', ({ url }) => onUrl(url));
    Linking.getInitialURL().then(onUrl).catch((requestError) => {
      if (active) setError(requestError.message || 'The password reset link could not be opened.');
    });

    return () => {
      active = false;
      authSubscription.unsubscribe();
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!resetRequested || resendSeconds <= 0) return undefined;
    const timer = setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resetRequested, resendSeconds]);

  const sendResetLink = async () => {
    if (busy) return;
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      let redirectTo = Linking.createURL('reset-password');
      if (Platform.OS === 'web' && __DEV__) {
        const response = await fetch('/manifest', {
          headers: {
            Accept: 'application/expo+json',
            'expo-platform': 'android',
            'expo-protocol-version': '0',
          },
        });
        if (!response.ok) throw new Error('The Expo Go development server could not be reached.');
        const manifest = await response.json();
        const hostUri = manifest?.extra?.expoClient?.hostUri;
        if (typeof hostUri !== 'string' || !hostUri) {
          throw new Error('The active Expo Go project could not be identified.');
        }
        redirectTo = `exp://${hostUri}/--/reset-password`;
      }
      await api.forgotPassword(email.trim(), redirectTo);
      setEmail(email.trim());
      setResetRequested(true);
      setResendSeconds(45);
    } catch (requestError) {
      const message = requestError.message || '';
      setError(
        requestError.code === 'email_address_invalid' || /email address is invalid/i.test(message)
          ? 'Enter a valid email address—the same one you used to create your DateMate account.'
          : message || 'The password reset email could not be sent.',
      );
    } finally {
      setBusy(false);
    }
  };

  const returnToEmailEntry = () => {
    setResetRequested(false);
    setResendSeconds(0);
    setError('');
  };

  const returnToSignIn = useCallback(async () => {
    if (leavingToLogin) return;
    setLeavingToLogin(true);
    setError('');
    try {
      await signOut();
      router.replace('/(auth)/login');
    } catch (requestError) {
      setError(requestError.message || 'Could not return to sign in. Try again.');
      setLeavingToLogin(false);
    }
  }, [leavingToLogin]);

  useEffect(() => {
    if (!recoveryReady) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToSignIn();
      return true;
    });
    return () => subscription.remove();
  }, [recoveryReady, returnToSignIn]);

  const finishReset = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={() => {
            if (resetRequested) returnToEmailEntry();
            else returnToSignIn();
          }}
          disabled={leavingToLogin}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel={resetRequested ? 'Use a different email' : 'Back to sign in'}
        >
          <Ionicons name="chevron-back" size={23} color="#3A262C" />
        </Pressable>
        {recoveryReady
          ? <View style={styles.form}>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <PasswordUpdateForm
              recoveryMode
              recoveryEmail={verifiedEmail}
              title="Create new password"
              description="Choose a strong password for your account."
              onPasswordUpdated={finishReset}
            />
          </View>
          : resetRequested
            ? <View style={styles.flow}>
              <View style={styles.confirmationCard}>
                <View style={styles.confirmationIcon}>
                  <Ionicons name="mail-unread-outline" size={31} color="#FF2465" />
                </View>
                <Text style={styles.confirmationTitle}>Check your inbox</Text>
                <Text style={styles.confirmationCopy}>We sent a password reset link to</Text>
                <Text style={styles.confirmationEmail}>{email}</Text>
                <Text style={styles.confirmationCopy}>Tap the link in your email to create a new password.</Text>
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy || resendSeconds > 0, busy }}
                  disabled={busy || resendSeconds > 0}
                  onPress={sendResetLink}
                  style={[styles.resendButton, (busy || resendSeconds > 0) && styles.resendDisabled]}
                >
                  {busy
                    ? <Text style={styles.resendDisabledText}>Sending…</Text>
                    : <Text style={resendSeconds > 0 ? styles.resendDisabledText : styles.resendText}>
                      {resendSeconds > 0
                        ? `Resend link (0:${String(resendSeconds).padStart(2, '0')})`
                        : 'Resend link'}
                    </Text>}
                </Pressable>
              </View>
              <Pressable accessibilityRole="button" onPress={returnToEmailEntry} style={styles.secondaryAction}>
                <Text style={styles.secondaryActionText}>Use a different email</Text>
              </Pressable>
            </View>
            : <View style={styles.flow}>
              <View style={styles.hero}>
                <View style={styles.brandBadge}><DateMateMark size={39} /></View>
                <Text style={styles.title}>Forgot password?</Text>
                <Text style={styles.description}>Enter your account email and we’ll send you a link to reset your password.</Text>
              </View>
              <View style={styles.inputCard}>
                <Text style={styles.label}>Email address</Text>
                <View style={[styles.inputWrap, error && styles.inputInvalid]}>
                  <Ionicons name="mail-outline" size={18} color="#7A6269" />
                  <TextInput
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      setError('');
                    }}
                    style={styles.input}
                    placeholder="Your email"
                    placeholderTextColor="#A899A0"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="send"
                    onSubmitEditing={sendResetLink}
                  />
                </View>
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              </View>
              <View style={styles.actions}>
                <PrimaryButton
                  title="Send Reset Link"
                  loading={busy}
                  disabled={busy}
                  onPress={sendResetLink}
                  style={styles.submit}
                />
                <Pressable accessibilityRole="button" onPress={() => router.replace('/(auth)/login')} style={styles.secondaryAction}>
                  <Text style={styles.secondaryActionText}>Back to Sign In</Text>
                </Pressable>
              </View>
            </View>}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderRadius: 21, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.07)' },
  flow: { flex: 1, width: '100%', maxWidth: 440, alignSelf: 'center', justifyContent: 'flex-start', paddingBottom: 10 },
  form: { width: '100%', maxWidth: 440, alignSelf: 'center', paddingBottom: 10 },
  hero: { alignItems: 'center', marginTop: 12, marginBottom: 20 },
  brandBadge: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', marginBottom: 17, borderRadius: 23, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.06)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.045, shadowRadius: 12, elevation: 2 },
  title: { color: '#1F1216', fontSize: 28, lineHeight: 36, textAlign: 'center', fontFamily: 'PlayfairDisplay_700Bold', marginBottom: 8 },
  description: { color: '#7A6269', fontSize: 14, lineHeight: 21, textAlign: 'center', fontFamily: 'PlusJakartaSans_400Regular' },
  inputCard: { padding: 19, borderRadius: 24, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.06)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.045, shadowRadius: 14, elevation: 2 },
  label: { color: '#1F1216', fontSize: 12, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 8 },
  inputWrap: { minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 15, borderRadius: 16, backgroundColor: '#FAF6F6', borderWidth: 1, borderColor: 'rgba(31,18,22,0.06)' },
  inputInvalid: { borderColor: '#D94C68' },
  input: { flex: 1, minWidth: 0, minHeight: 50, paddingVertical: 0, color: '#1F1216', fontSize: 14, fontFamily: 'PlusJakartaSans_500Medium' },
  error: { color: '#B31242', fontSize: 12, lineHeight: 18, fontFamily: 'PlusJakartaSans_600SemiBold', marginTop: 9 },
  actions: { paddingTop: 18 },
  submit: { borderRadius: 999 },
  secondaryAction: { alignItems: 'center', justifyContent: 'center', minHeight: 42, marginTop: 10 },
  secondaryActionText: { color: '#FF2465', fontSize: 13, fontFamily: 'PlusJakartaSans_700Bold' },
  confirmationCard: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 30, borderRadius: 28, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.06)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.045, shadowRadius: 14, elevation: 2 },
  confirmationIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 17, borderRadius: 32, backgroundColor: '#FFE3EC' },
  confirmationTitle: { color: '#1F1216', fontSize: 28, lineHeight: 36, textAlign: 'center', fontFamily: 'PlayfairDisplay_700Bold', marginBottom: 14 },
  confirmationCopy: { color: '#7A6269', fontSize: 13, lineHeight: 20, textAlign: 'center', fontFamily: 'PlusJakartaSans_400Regular' },
  confirmationEmail: { color: '#1F1216', fontSize: 14, lineHeight: 21, textAlign: 'center', fontFamily: 'PlusJakartaSans_700Bold', marginVertical: 4 },
  resendButton: { minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, marginTop: 20, borderRadius: 99, backgroundColor: '#FAF6F6' },
  resendDisabled: { opacity: 0.8 },
  resendDisabledText: { color: '#7A6269', fontSize: 12, fontFamily: 'PlusJakartaSans_600SemiBold' },
  resendText: { color: '#FF2465', fontSize: 12, fontFamily: 'PlusJakartaSans_700Bold' },
});
