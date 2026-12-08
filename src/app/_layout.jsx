import { Stack, usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateAlertHost } from '../components/ui/DateMateAlert';
import { AuthProvider, useAuth } from '../hooks/use-auth';
import { isProfileComplete } from '../lib/profile-utils';
import { signOut } from '../services/auth';
import { isAdminUser } from '../services/admin';
import { DateMateText as Text } from '../components/ui/DateMateText';
import { DATEMATE_FONTS } from '../components/ui/dateMateFonts';

function getProfileErrorMessage(error) {
  if (error?.code === 'PGRST202' || error?.code === 'PGRST205') {
    return 'The DateMate database migration is missing from this Supabase project. Apply it with `supabase db push`, then retry.';
  }
  return error?.message || 'Your profile could not be loaded.';
}

function RouteGate() {
  const { session, profile, loading, profileError, refreshProfile } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [signOutError, setSignOutError] = useState('');
  const [adminAccess, setAdminAccess] = useState(null);
  const isAdminRoute = pathname?.startsWith('/admin');
  const isAdminLogin = pathname === '/admin/login';
  const isResetRoute = pathname?.endsWith('/reset-password');
  const userId = session?.user?.id;
  const sessionToken = session?.access_token;

  useEffect(() => {
    if (!userId || !sessionToken || isResetRoute) return undefined;
    let active = true;
    isAdminUser().then((allowed) => {
      if (active) setAdminAccess({ userId, sessionToken, allowed });
    }).catch((error) => {
      if (active) setAdminAccess({ userId, sessionToken, allowed: false, error: error.message });
    });
    return () => { active = false; };
  }, [isResetRoute, sessionToken, userId]);

  useEffect(() => {
    if (loading || !pathname || isResetRoute) return;
    if (session && (
      !adminAccess ||
      adminAccess.userId !== userId ||
      adminAccess.sessionToken !== sessionToken
    )) return;
    if (isAdminRoute) {
      if (!session) {
        if (!isAdminLogin) router.replace('/admin/login');
        return;
      }
      if (adminAccess.allowed) {
        if (isAdminLogin) router.replace('/admin');
        return;
      }
      if (!isAdminLogin) router.replace('/admin/login');
      return;
    }
    if (session && adminAccess.allowed) {
      router.replace('/admin');
      return;
    }
    if (session && profile?.account_status === 'suspended') return;
    const isAuthRoute = pathname.endsWith('/login') || pathname.endsWith('/signup');
    const isOnboardingRoute = pathname === '/onboarding';
    const isOAuthCallbackRoute = pathname.endsWith('/auth/callback');
    const isLegalRoute = pathname.startsWith('/legal/');

    if (!session && !isAuthRoute && !isResetRoute && !isOAuthCallbackRoute && !isLegalRoute) {
      router.replace('/(auth)/login');
    } else if (session && isAuthRoute) {
      router.replace(isProfileComplete(profile) ? '/(tabs)/discover' : '/onboarding');
    } else if (session && pathname === '/') {
      router.replace(isProfileComplete(profile) ? '/(tabs)/discover' : '/onboarding');
    } else if (session && !isProfileComplete(profile) && !isOnboardingRoute && !isResetRoute && !isLegalRoute) {
      router.replace('/onboarding');
    } else if (session && isOnboardingRoute && isProfileComplete(profile)) {
      router.replace('/(tabs)/discover');
    }
  }, [adminAccess, isAdminLogin, isAdminRoute, isResetRoute, loading, pathname, profile, router, session, sessionToken, userId]);

  const adminRolePending = Boolean(!isResetRoute && session && (
    !adminAccess ||
    adminAccess.userId !== userId ||
    adminAccess.sessionToken !== sessionToken
  ));
  if ((loading || adminRolePending) && !isResetRoute) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF9FB' }}>
      <ActivityIndicator color="#E83E67" />
    </View>;
  }
  if (isAdminRoute && session && (
    (adminAccess.allowed && isAdminLogin) ||
    (!adminAccess.allowed && !isAdminLogin)
  )) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF9FB' }}>
      <ActivityIndicator color="#E83E67" />
    </View>;
  }
  if (session && profileError && !isAdminRoute && !isResetRoute && !adminAccess?.allowed) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#FFF9FB' }}>
      <Text style={{ color: '#25212B', fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Could not load your profile</Text>
      <Text style={{ color: '#8A8490', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 }}>{getProfileErrorMessage(profileError)}</Text>
      <Pressable onPress={() => refreshProfile().catch(() => {})} style={{ marginTop: 18, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 16, backgroundColor: '#E83E67' }}>
        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>Try again</Text>
      </Pressable>
    </View>;
  }
  if (session && profile?.account_status === 'suspended' && !isResetRoute) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#FFF9FB' }}>
      <Text style={{ color: '#25212B', fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Account suspended</Text>
      <Text style={{ color: '#8A8490', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 }}>Your DateMate account is currently unavailable. Contact support if you believe this is a mistake.</Text>
      {signOutError ? <Text style={{ color: '#C8445E', fontSize: 12, marginTop: 10, textAlign: 'center' }}>{signOutError}</Text> : null}
      <Pressable onPress={() => signOut().catch((error) => setSignOutError(error.message))} style={{ marginTop: 18, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 16, backgroundColor: '#E83E67' }}>
        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>Log out</Text>
      </Pressable>
    </View>;
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FFF9FB' } }}>
    <Stack.Screen name="reset-password" options={{ gestureEnabled: false }} />
    <Stack.Screen name="profile/edit" options={{
      presentation: 'transparentModal',
      animation: 'slide_from_bottom',
      contentStyle: { backgroundColor: 'transparent' },
    }} />
  </Stack>;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(DATEMATE_FONTS);
  if (fontError) throw fontError;
  if (!fontsLoaded) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF9FB' }}>
    <ActivityIndicator color="#E83E67" />
  </View>;

  return <AuthProvider>
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <RouteGate />
      <DateMateAlertHost />
    </SafeAreaProvider>
  </AuthProvider>;
}
