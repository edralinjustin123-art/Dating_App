import { CardSurface } from '../../constants/theme';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text } from '../../components/ui/DateMateText';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import PrimaryButton from '../../components/ui/PrimaryButton';
import { api } from '../../lib/api';
import { useAuth } from '../../hooks/use-auth';

export default function ProfileDetailsScreen() {
  const { profile: ownProfile } = useAuth();
  const { id } = useLocalSearchParams();
  const [profile, setProfile] = useState(null);
  const [loadedId, setLoadedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photoIndex, setPhotoIndex] = useState(0);

  useEffect(() => {
    let active = true;
    api.getProfileById(String(id)).then((result) => {
      if (active) {
        setProfile(result.profile);
        setError('');
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'This profile is unavailable.');
    }).finally(() => {
      if (active) {
        setLoadedId(String(id));
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [id]);

  const choose = async (direction) => {
    setBusy(true);
    try {
      const result = await api.swipe(String(id), direction);
      if (result.match) {
        router.replace({ pathname: '/match', params: {
          id: result.match.id,
          conversationId: result.match.conversationId,
          name: profile.name,
          photo: profile.photoUrl || '',
          userId: String(id),
          myName: ownProfile?.display_name || '',
          myPhoto: ownProfile?.photoUrl || '',
        } });
      } else {
        router.back();
      }
    } catch (requestError) {
      Alert.alert('Could not save your choice', requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const openSafetyOptions = () => Alert.alert('Profile safety', 'Choose what you would like to do.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Report profile', onPress: () => router.push({ pathname: '/report', params: { profileId: String(id) } }) },
    { text: 'Block profile', style: 'destructive', onPress: () => Alert.alert('Block this person?', 'Blocking prevents further contact and ends any active match.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        try {
          await api.block(String(id));
          router.back();
        } catch (requestError) {
          Alert.alert('Could not block profile', requestError.message);
        }
      } },
    ]) },
  ]);

  const ownInterests = new Set([...(ownProfile?.interests || []), ...(ownProfile?.hobbies || [])]
    .map((item) => item.trim().toLocaleLowerCase()));
  const profileInterests = [...new Set([...(profile?.interests || []), ...(profile?.hobbies || [])])];
  const sharedInterests = profileInterests.filter((item) => ownInterests.has(item.trim().toLocaleLowerCase()));
  const photoUrls = profile
    ? [...new Set([profile.photoUrl, ...(profile.photos || []).map((photo) => photo.photoUrl)].filter(Boolean))]
    : [];
  const selectedPhoto = photoUrls[photoIndex] || photoUrls[0];

  if (loading || loadedId !== String(id)) return <View style={styles.center}><ActivityIndicator color="#E83E67" /><Text style={styles.loadingText}>Loading profile…</Text></View>;
  if (error || !profile) return <SafeAreaView style={styles.safe}><View style={styles.center}><Text style={styles.errorTitle}>Profile unavailable</Text><Text style={styles.errorText}>{error || 'This profile is no longer available.'}</Text><Pressable onPress={() => router.back()}><Text style={styles.backText}>Go back</Text></Pressable></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
    <View style={styles.topBar}>
      <Text style={styles.topName}>{profile.name}{profile.age ? `, ${profile.age}` : ''}</Text>
      <Pressable style={styles.topAction} onPress={router.back} accessibilityLabel="Close profile"><Ionicons name="chevron-down" size={25} color="#332D35" /></Pressable>
      <Pressable style={styles.safetyAction} onPress={openSafetyOptions} accessibilityLabel="Profile safety"><Ionicons name="ellipsis-horizontal" size={24} color="#7A6269" /></Pressable>
    </View>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.photoCard}>
        {selectedPhoto
          ? <Image source={{ uri: selectedPhoto }} style={styles.photo} resizeMode="cover" />
          : <View style={[styles.photo, styles.photoPlaceholder]}><Ionicons name="person" size={70} color="#D79AA8" /></View>}
        <LinearGradient colors={['transparent', 'rgba(25,19,32,0.82)']} style={styles.photoShade} />
        {(profile.location || profile.intention || profile.bio) ? <View style={styles.photoInfo}>
          {profile.location ? <Text style={styles.photoLocation} numberOfLines={1}>{profile.location}</Text> : null}
          {profile.intention ? <Text style={styles.photoIntention} numberOfLines={1}>{profile.intention}</Text> : null}
          {profile.bio ? <Text style={styles.photoBio} numberOfLines={2}>{profile.bio}</Text> : null}
        </View> : null}
      </View>
      {photoUrls.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gallery}>
        {photoUrls.map((photoUrl, photoPosition) => <Pressable key={photoUrl} onPress={() => setPhotoIndex(photoPosition)} style={[styles.galleryItem, photoPosition === photoIndex && styles.galleryItemActive]}>
          <Image source={{ uri: photoUrl }} style={styles.galleryPhoto} />
        </Pressable>)}
      </ScrollView>}
      <View style={styles.detailCard}>
        <View style={styles.sectionHeading}>
          <View style={styles.sectionIcon}><Ionicons name="sparkles" size={19} color="#FF2465" /></View>
          <View style={styles.sectionHeadingText}>
            <Text style={styles.sectionTitle}>Shared interests</Text>
            <Text style={styles.sectionSubtitle}>{sharedInterests.length ? `${sharedInterests.length} in common` : 'Get to know what you both enjoy'}</Text>
          </View>
        </View>
        {sharedInterests.length > 0
          ? <View style={styles.tags}>{sharedInterests.map((item) => <Text key={item} style={[styles.tag, styles.sharedTag]}>{item}</Text>)}</View>
          : <Text style={styles.sectionBody}>Your profiles have different interests so far—there’s still plenty to discover.</Text>}
      </View>
      {profile.bio ? <View style={styles.detailCard}>
        <Text style={styles.eyebrow}>ABOUT {profile.name.toLocaleUpperCase()}</Text>
        <Text style={styles.bio}>{profile.bio}</Text>
      </View> : null}
      {profile.intention ? <View style={styles.detailCard}>
        <Text style={styles.eyebrow}>LOOKING FOR</Text>
        <Text style={styles.intentionText}>{profile.intention}</Text>
      </View> : null}
      {profile.profile_prompt_question && profile.profile_prompt_answer ? <View style={styles.detailCard}>
        <Text style={styles.eyebrow}>{profile.profile_prompt_question}</Text>
        <Text style={styles.bio}>{profile.profile_prompt_answer}</Text>
      </View> : null}
      {profileInterests.length > 0 && <View style={styles.detailCard}>
        <Text style={styles.eyebrow}>INTERESTS & HOBBIES</Text>
        <View style={styles.tags}>{profileInterests.map((item) => <Text key={item} style={styles.tag}>{item}</Text>)}</View>
      </View>}
    </ScrollView>
    <View style={styles.actions}>
      <Pressable disabled={busy} onPress={() => choose('pass')} style={styles.pass} accessibilityLabel="Pass"><Ionicons name="close" size={29} color="#8A8490" /></Pressable>
      <PrimaryButton title="Like" loading={busy} onPress={() => choose('like')} style={styles.like} textStyle={styles.likeText} />
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  content: { paddingHorizontal: 15, paddingBottom: 12, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 26, gap: 12, backgroundColor: '#FAF6F6' },
  loadingText: { color: '#8A8490', fontSize: 12 },
  errorTitle: { color: '#25212B', fontWeight: '800', fontSize: 19 },
  errorText: { color: '#8A8490', fontSize: 12, textAlign: 'center' },
  backText: { color: '#FF2465', fontSize: 13, fontWeight: '800' },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: '#F3E9EC' },
  topName: { flex: 1, color: '#1F1216', fontSize: 15, fontWeight: '800' },
  topAction: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF6F6' },
  safetyAction: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  photoCard: { width: '100%', aspectRatio: 0.8, borderRadius: 20, overflow: 'hidden', backgroundColor: '#F7DCE2' },
  photo: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  photoPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  photoShade: { ...StyleSheet.absoluteFillObject, top: '48%' },
  photoInfo: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 13, paddingBottom: 12, paddingTop: 24 },
  photoLocation: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  photoIntention: { color: '#FFF', fontSize: 12, fontWeight: '600', marginTop: 3 },
  photoBio: { color: 'rgba(255,255,255,0.9)', fontSize: 12, lineHeight: 17, marginTop: 4 },
  gallery: { gap: 9, paddingVertical: 3 },
  galleryItem: { width: 64, height: 78, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: 'transparent' },
  galleryItemActive: { borderWidth: 2, borderColor: '#FF2465' },
  galleryPhoto: { width: '100%', height: '100%' },
  detailCard: { ...CardSurface, padding: 15, borderRadius: 22 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  sectionIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFE3EC', alignItems: 'center', justifyContent: 'center' },
  sectionHeadingText: { flex: 1 },
  sectionTitle: { color: '#1F1216', fontSize: 14, fontWeight: '800' },
  sectionSubtitle: { color: '#7A6269', fontSize: 12, marginTop: 3 },
  sectionBody: { color: '#7A6269', fontSize: 13, lineHeight: 19 },
  eyebrow: { color: '#FF2465', fontSize: 11, fontWeight: '800', letterSpacing: 0.5, marginBottom: 7 },
  name: { color: '#25212B', fontSize: 28, fontWeight: '900', marginTop: 10 },
  bio: { color: '#514047', fontSize: 14, lineHeight: 21 },
  intentionText: { color: '#514047', fontSize: 14, fontFamily: 'PlayfairDisplay_700Bold', fontWeight: '700' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { color: '#7A6269', backgroundColor: '#F8F3F4', borderRadius: 17, overflow: 'hidden', paddingHorizontal: 11, paddingVertical: 7, fontSize: 12, fontWeight: '700' },
  sharedTag: { color: '#A62C4B', backgroundColor: '#FFE3EC' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 9, paddingBottom: 7, backgroundColor: '#FAF6F6' },
  pass: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#F0E5E9', alignItems: 'center', justifyContent: 'center' },
  like: { flex: 1, maxWidth: 260 },
  likeText: { fontSize: 15 },
});
