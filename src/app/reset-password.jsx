import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import PasswordUpdateForm from '../components/auth/PasswordUpdateForm';

export default function ResetPasswordScreen() {
  const { email } = useLocalSearchParams();
  const initialEmail = Array.isArray(email) ? email[0] : email || '';

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel="Back to sign in">
          <Ionicons name="chevron-back" size={23} color="#3A262C" />
        </Pressable>
        <View style={styles.form}>
          <PasswordUpdateForm
            initialEmail={initialEmail}
            title="Forgot Password"
            onPasswordUpdated={() => router.replace('/(tabs)/discover')}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 28 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', marginBottom: 14, borderRadius: 21, backgroundColor: '#FFFFFF' },
  form: { width: '100%', maxWidth: 480, alignSelf: 'center' },
});
