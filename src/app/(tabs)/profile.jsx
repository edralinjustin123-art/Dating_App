import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateMateAvatar from '../../components/ui/DateMateAvatar';
import EmptyState from '../../components/ui/EmptyState';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { useAuth } from '../../hooks/use-auth';
import { getMyProfile } from '../../services/profiles';
import { requireSupabase } from '../../lib/supabase';

export default function ProfileScreen() {
  const { profile: authProfile } = useAuth();
  const [profile, setProfile] = useState(authProfile);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const interests = Array.from(new Set([...(profile?.interests || []), ...(profile?.hobbies || [])]));
  const savedPhotos = (profile?.photos || []).map((photo) => typeof photo === 'string'
    ? { id: photo, path: photo, photoUrl: /^https?:\/\//i.test(photo) ? photo : null }
    : photo);
  const primaryPhotoPath = profile?.profile_photo || profile?.profilePhotoPath;
  const primaryPhotoUrl = profile?.photoUrl
    || savedPhotos.find((photo) => photo.path === primaryPhotoPath)?.photoUrl
    || savedPhotos[0]?.photoUrl
    || null;
  const profilePhotos = [
    ...(primaryPhotoUrl ? [{
      id: primaryPhotoPath || primaryPhotoUrl,
      path: primaryPhotoPath,
      photoUrl: primaryPhotoUrl,
      primary: true,
    }] : []),
    ...savedPhotos
      .filter((photo) => photo.photoUrl && photo.path !== primaryPhotoPath && photo.photoUrl !== primaryPhotoUrl)
      .map((photo) => ({ ...photo, primary: false })),
  ];
  const profilePrompts = [
    { label: 'A LITTLE ABOUT ME', value: profile?.bio },
    { label: "WHAT I'M LOOKING FOR", value: profile?.intention },
    { label: profile?.profile_prompt_question, value: profile?.profile_prompt_answer },
  ].filter((prompt) => prompt.value?.trim());

  function completionForProfile(nextProfile) {
    const fields = [
      Boolean(nextProfile?.display_name),
      Boolean(nextProfile?.birthday),
      Boolean(nextProfile?.bio),
      Boolean(nextProfile?.photoUrl || nextProfile?.profile_photo || nextProfile?.photos?.length),
      Boolean(nextProfile?.intention),
      (nextProfile?.interests || []).length >= 3,
      (nextProfile?.hobbies || []).length > 0,
    ];
    return Math.round(fields.filter(Boolean).length / fields.length * 100);
  }
  const completion = completionForProfile(profile);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setProfile(await getMyProfile());
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Your profile could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useEffect(() => {
    if (authProfile) Promise.resolve().then(() => setProfile(authProfile));
  }, [authProfile]);

  const confirmSignOut = () => Alert.alert('Log out?', 'You can sign back in anytime.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: async () => {
      try {
        await requireSupabase().auth.signOut();
      } catch (requestError) {
        Alert.alert('Could not log out', requestError.message);
      }
    } },
  ]);

  if (loading) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color="#E83E67" /></View></SafeAreaView>;
  if (error) return <SafeAreaView style={styles.safe}><View style={styles.content}><EmptyState icon="cloud-offline-outline" title="Profile unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} /></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Profile" rightIcon="settings-outline" rightLabel="Settings" onRightPress={() => router.push('/settings')} showBrand={false} variant="tab" />
      <View style={styles.profileHero}>
        {completion >= 100
          ? <View style={styles.avatarComplete}><DateMateAvatar uri={primaryPhotoUrl} size={84} /></View>
          : <View style={styles.avatarRing}>
            <View style={styles.avatarInner}><DateMateAvatar uri={primaryPhotoUrl} size={72} /></View>
            <View style={styles.completionBadge}><Text style={styles.completionText}>{completion}% Complete</Text></View>
          </View>}
        <Text style={styles.profileName}>{profile?.display_name || 'Your profile'}{profile?.age ? `, ${profile.age}` : ''}</Text>
        {profile?.username ? <Text style={styles.profileUsername}>@{profile.username}</Text> : null}
        {profile?.location ? <Text style={styles.profileLocation}>{profile.location}</Text> : null}
        <Pressable onPress={() => router.push('/profile/edit')} style={styles.editButton}>
          <Ionicons name="create-outline" size={18} color="#FFF" /><Text style={styles.editText}>Edit Profile</Text>
        </Pressable>
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>My Photos</Text>
          <Pressable onPress={() => router.push('/profile/edit')}><Text style={styles.manage}>Manage</Text></Pressable>
        </View>
        <View style={styles.photoGrid}>
          {profilePhotos.slice(0, 2).map((photo) => <View key={photo.id} style={styles.photoTile}>
            <Image source={{ uri: photo.photoUrl }} style={styles.galleryPhoto} />
            {photo.primary ? <View style={styles.primaryBadge}><Text style={styles.primaryText}>Primary</Text></View> : null}
          </View>)}
          <Pressable onPress={() => router.push('/profile/edit')} style={styles.addPhoto} accessibilityLabel="Add a photo">
            <Ionicons name="add" size={24} color="#A62C4B" /><Text style={styles.addPhotoText}>Add</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>My Prompts</Text><Pressable onPress={() => router.push('/profile/edit')}><Text style={styles.manage}>Edit</Text></Pressable></View>
        {profilePrompts.length > 0
          ? <View style={styles.promptList}>{profilePrompts.map((prompt) => <View key={prompt.label} style={styles.promptCard}>
            <Text style={styles.promptLabel}>{prompt.label}</Text>
            <Text style={styles.promptAnswer}>{prompt.value}</Text>
          </View>)}</View>
          : <Pressable onPress={() => router.push('/profile/edit')} style={styles.promptEmpty}>
            <Text style={styles.emptyPromptText}>Add a bio, share what you’re looking for, or answer a profile prompt.</Text>
          </Pressable>}
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Interests</Text><Pressable onPress={() => router.push('/profile/edit')}><Text style={styles.manage}>+ Edit</Text></Pressable></View>
        {interests.length > 0
          ? <View style={styles.chips}>{interests.map((item) => <Text style={styles.chip} key={item}>{item}</Text>)}</View>
          : <Pressable onPress={() => router.push('/profile/edit')}><Text style={styles.emptyPromptText}>Add a few interests to your profile.</Text></Pressable>}
      </View>
      <View style={styles.menu}>
        <MenuItem icon="shield-checkmark-outline" label="Safety & privacy" onPress={() => router.push('/settings')} />
        <MenuItem icon="log-out-outline" label="Log out" destructive onPress={confirmSignOut} />
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function MenuItem({ icon, label, onPress, destructive = false }) {
  return <Pressable style={styles.menuItem} onPress={onPress}>
    <View style={[styles.menuIcon, destructive && styles.destructiveIcon]}><Ionicons name={icon} size={18} color={destructive ? '#C8445E' : '#E83E67'} /></View>
    <Text style={[styles.menuLabel, destructive && styles.destructiveText]}>{label}</Text>
    <Ionicons name="chevron-forward" size={17} color="#B5A7AE" />
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  content: { padding: 20, paddingTop: 0, paddingBottom: 30, gap: 11 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  profileHero: { ...CardSurface, alignItems: 'center', paddingHorizontal: 15, paddingTop: 17, paddingBottom: 16, borderRadius: 24 },
  avatarRing: { width: 88, height: 88, borderRadius: 44, borderWidth: 3, borderTopColor: '#FF2465', borderRightColor: '#FF2465', borderBottomColor: '#FF2465', borderLeftColor: '#FFE3EC', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' },
  avatarInner: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden' },
  avatarComplete: { width: 84, height: 84, borderRadius: 42, overflow: 'hidden' },
  completionBadge: { position: 'absolute', bottom: -6, left: 5, right: 5, height: 20, borderRadius: 10, backgroundColor: '#FF2465', alignItems: 'center', justifyContent: 'center' },
  completionText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  profileName: { color: '#1F1216', fontSize: 17, fontWeight: '800', marginTop: 10 },
  profileUsername: { color: '#FF2465', fontSize: 12, fontWeight: '700', marginTop: 3 },
  profileLocation: { color: '#7A6269', fontSize: 12, marginTop: 3 },
  editButton: { width: '100%', height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#FF2465', elevation: 3, shadowColor: '#1F1216', shadowOpacity: 0.08, shadowRadius: 16, marginTop: 13 },
  editText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  section: { ...CardSurface, padding: 12, borderRadius: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  sectionTitle: { color: '#A62C4B', fontSize: 13, fontWeight: '800', letterSpacing: 0.45, textTransform: 'uppercase' },
  manage: { color: '#7A6269', fontSize: 12, fontWeight: '700' },
  photoGrid: { flexDirection: 'row', gap: 8 },
  photoTile: { width: '31.5%', aspectRatio: 0.72, borderRadius: 13, overflow: 'hidden', backgroundColor: '#F7DCE2' },
  galleryPhoto: { width: '100%', height: '100%' },
  primaryBadge: { position: 'absolute', left: 5, bottom: 5, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 99, backgroundColor: 'rgba(31,18,22,0.72)' },
  primaryText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  addPhoto: { width: '31.5%', aspectRatio: 0.72, borderRadius: 13, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(166,44,75,0.35)', backgroundColor: 'rgba(247,220,226,0.2)', alignItems: 'center', justifyContent: 'center', gap: 2 },
  addPhotoText: { color: '#A62C4B', fontSize: 11, fontWeight: '700' },
  promptList: { gap: 7 },
  promptCard: { paddingHorizontal: 10, paddingVertical: 9, borderRadius: 20, backgroundColor: '#FAF6F6' },
  promptLabel: { color: '#A62C4B', fontSize: 11, fontWeight: '800', letterSpacing: 0.5, marginBottom: 5 },
  promptAnswer: { color: '#514047', fontSize: 14, lineHeight: 20 },
  promptEmpty: { padding: 10, borderRadius: 14, backgroundColor: '#FAF6F6' },
  emptyPromptText: { color: '#7A6269', fontSize: 13, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { color: '#8A1F3B', backgroundColor: '#F7DCE2', borderRadius: 18, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: '700' },
  menu: { backgroundColor: '#FFF', borderRadius: 20, paddingHorizontal: 12, marginTop: 0, borderWidth: 1, borderColor: '#F2E7E9' },
  menuItem: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: '#F2E7E9' },
  menuIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F7DCE2', alignItems: 'center', justifyContent: 'center' },
  destructiveIcon: { backgroundColor: '#FCEDEF' },
  menuLabel: { flex: 1, color: '#1F1216', fontSize: 15, fontWeight: '600' },
  destructiveText: { color: '#C8445E' },
});
