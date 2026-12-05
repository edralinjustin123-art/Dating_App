import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { DateMateText as Text } from '../../components/ui/DateMateText';
import { router, useLocalSearchParams } from 'expo-router';
import { exchangeOAuthCode } from '../../services/auth';

export default function AuthCallbackScreen() {
  const { code, error_description: errorDescription } = useLocalSearchParams();
  const [exchangeError, setExchangeError] = useState('');
  const error = errorDescription
    ? String(Array.isArray(errorDescription) ? errorDescription[0] : errorDescription)
    : !code ? 'The sign-in provider did not return an authorization code.' : exchangeError;

  useEffect(() => {
    let active = true;
    if (errorDescription || !code) return () => { active = false; };
    exchangeOAuthCode(String(code)).then(() => {
      if (active) router.replace('/');
    }).catch((requestError) => {
      if (active) setExchangeError(requestError.message || 'Social sign-in could not be completed.');
    });
    return () => { active = false; };
  }, [code, errorDescription]);

  return <View style={styles.page}>
    {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color="#E83E67" />}
    {error ? <Text onPress={() => router.replace('/(auth)/login')} style={styles.link}>Back to sign in</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: '#FFF9FB' },
  error: { color: '#C8445E', fontSize: 13, textAlign: 'center', lineHeight: 20 },
  link: { color: '#E83E67', fontSize: 13, fontWeight: '800', padding: 8 },
});
