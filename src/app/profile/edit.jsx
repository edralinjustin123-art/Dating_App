import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../hooks/use-auth';
import { getAge } from '../../lib/profile-utils';
import { deleteProfilePhoto, getMyProfile, saveMyProfile, uploadProfilePhoto } from '../../services/profiles';
import { PROFILE_PROMPT_OPTIONS } from '../../constants/profilePrompts';
import { CardSurface } from '../../constants/theme';
import EmptyState from '../../components/ui/EmptyState';
import PrimaryButton from '../../components/ui/PrimaryButton';

const interestOptions = ['Coffee', 'Travel', 'Music', 'Food', 'Art', 'Hiking', 'Books', 'Movies', 'Fitness', 'Dogs', 'Cooking', 'Nature', 'Gaming', 'Photography', 'Design', 'Matcha'];
const interestCategories = [
  { title: 'Food & Drink', items: ['Coffee', 'Matcha', 'Food', 'Cooking', 'Baking'] },
  { title: 'Outdoors & Active', items: ['Travel', 'Running', 'Hiking', 'Fitness', 'Cycling', 'Camping', 'Yoga', 'Pickleball', 'Gardening'] },
  { title: 'Arts & Culture', items: ['Music', 'Art', 'Books', 'Movies', 'Photography', 'Design', 'Live music', 'Painting'] },
  { title: 'Social & Hobbies', items: ['Board games', 'Dogs', 'Gaming', 'Volunteering', 'Dancing', 'Learning languages', 'Nature'] },
];
const intentionOptions = ['Long-term relationship', 'Life partner', 'Something casual', 'New friends'];
const MAX_PHOTOS = 3;
const MAX_INTERESTS = 8;
const emptyProfile = { display_name: '', username: '', birthday: '', gender: '', location: '', bio: '', intention: '', profile_prompt_question: '', profile_prompt_answer: '', interests: [], hobbies: [], photos: [] };

export default function EditProfileScreen() {
  const { refreshProfile } = useAuth();
  const [profile, setProfile] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [showPromptOptions, setShowPromptOptions] = useState(false);
  const [showInterestOptions, setShowInterestOptions] = useState(false);
  const [editingPreference, setEditingPreference] = useState(null);
  const photoUploadInProgress = useRef(false);
  const primaryPhotoPath = profile.profile_photo || profile.profilePhotoPath;
  const savedPhotos = profile.photos.map((photo) => typeof photo === 'string'
    ? { id: photo, path: photo, photoUrl: /^https?:\/\//i.test(photo) ? photo : null }
    : photo);
  const primaryPhotoUrl = savedPhotos.find((photo) => photo.path === primaryPhotoPath)?.photoUrl || profile.photoUrl;
  const photoItems = [
    ...(primaryPhotoUrl ? [{ id: primaryPhotoPath || primaryPhotoUrl, path: primaryPhotoPath, photoUrl: primaryPhotoUrl, isMain: true }] : []),
    ...savedPhotos
      .filter((photo) => photo.photoUrl && photo.path !== primaryPhotoPath && photo.photoUrl !== primaryPhotoUrl)
      .map((photo) => ({ ...photo, isMain: false })),
  ].slice(0, MAX_PHOTOS);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await getMyProfile();
      setProfile({
        ...emptyProfile,
        ...current,
        display_name: current?.display_name ?? '',
        username: current?.username ?? '',
        birthday: current?.birthday ?? '',
        gender: current?.gender ?? '',
        location: current?.location ?? '',
        bio: current?.bio ?? '',
        intention: current?.intention ?? '',
        profile_prompt_question: current?.profile_prompt_question ?? '',
        profile_prompt_answer: current?.profile_prompt_answer ?? '',
        interests: current?.interests || [],
        hobbies: current?.hobbies || [],
        photos: current?.photos || [],
      });
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Your profile could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const setField = (key, value) => setProfile((current) => ({ ...current, [key]: value }));

  const selectedTags = [...new Set([...profile.interests, ...profile.hobbies])];
  const isTagSelected = (tag) => profile.interests.includes(tag) || profile.hobbies.includes(tag);
  const toggleTag = (tag) => {
    const field = interestOptions.includes(tag) ? 'interests' : 'hobbies';
    const selected = profile[field].includes(tag);
    if (!selected && selectedTags.length >= MAX_INTERESTS) {
      Alert.alert('Interest limit reached', `Choose up to ${MAX_INTERESTS} interests and hobbies.`);
      return;
    }
    setField(field, selected
      ? profile[field].filter((item) => item !== tag)
      : [...profile[field], tag]);
  };

  const pickPhoto = async () => {
    if (photoUploadInProgress.current) return;
    if (photoItems.length >= MAX_PHOTOS) {
      Alert.alert('Photo limit reached', `You can add up to ${MAX_PHOTOS} profile photos.`);
      return;
    }
    photoUploadInProgress.current = true;
    setBusy(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Photo access needed', 'Allow access to your photo library to add a profile photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.75,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      await uploadProfilePhoto(result.assets[0]);
      await load();
      await refreshProfile();
    } catch (requestError) {
      Alert.alert('Photo not uploaded', requestError.message);
    } finally {
      photoUploadInProgress.current = false;
      setBusy(false);
    }
  };

  const removePhoto = async (path) => {
    setBusy(true);
    try {
      await deleteProfilePhoto(path);
      await load();
      await refreshProfile();
    } catch (requestError) {
      Alert.alert('Photo not removed', requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setSaveError('');
    const age = getAge(profile.birthday);
    if (!profile.display_name.trim()) {
      Alert.alert('Add your name', 'Your profile needs a display name.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(profile.birthday) || age < 18) {
      Alert.alert('Check your birthday', 'Enter a valid birthday in YYYY-MM-DD format. DateMate is for adults 18 and over.');
      return;
    }
    if (profile.username && !/^[a-z0-9._]{3,24}$/i.test(profile.username.trim())) {
      Alert.alert('Check your username', 'Use 3–24 letters, numbers, dots, or underscores.');
      return;
    }
    if (profile.interests.length < 3) {
      Alert.alert('Choose a few interests', 'Select at least three interests so people can get to know you.');
      return;
    }
    if (selectedTags.length > MAX_INTERESTS) {
      Alert.alert('Reduce your selections', `Choose up to ${MAX_INTERESTS} interests and hobbies before saving.`);
      return;
    }
    if (Boolean(profile.profile_prompt_question.trim()) !== Boolean(profile.profile_prompt_answer.trim())) {
      Alert.alert('Finish your prompt', 'Choose a prompt and add an answer, or leave both blank.');
      return;
    }
    if (profile.profile_prompt_answer.length > 250) {
      Alert.alert('Shorten your prompt', 'Keep your prompt answer to 250 characters or fewer.');
      return;
    }
    setBusy(true);
    try {
      await saveMyProfile({
        display_name: profile.display_name.trim(),
        username: profile.username.trim(),
        birthday: profile.birthday,
        gender: profile.gender.trim() || null,
        location: profile.location.trim() || null,
        bio: profile.bio.trim() || null,
        intention: profile.intention || null,
        profile_prompt_question: profile.profile_prompt_question.trim() || null,
        profile_prompt_answer: profile.profile_prompt_answer.trim() || null,
        interests: profile.interests,
        hobbies: profile.hobbies,
      });
      await refreshProfile();
      Alert.alert('Profile saved', 'Your changes are now on your profile.');
      router.back();
    } catch (requestError) {
      setSaveError(getProfileSaveErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <ProfileEditSheet><View style={styles.center}><ActivityIndicator color="#E83E67" /></View></ProfileEditSheet>;
  if (error) return <ProfileEditSheet><View style={styles.content}><EmptyState icon="cloud-offline-outline" title="Profile unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} /></View></ProfileEditSheet>;

  const togglePreference = (key) => setEditingPreference((current) => current === key ? null : key);

  return <ProfileEditSheet>
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.topAction}><Text style={styles.cancelText}>Cancel</Text></Pressable>
        <Text style={styles.screenTitle}>Edit Profile</Text>
        <View style={styles.topAction} />
      </View>
      {saveError ? <View accessibilityRole="alert" style={styles.saveErrorBanner}><Text style={styles.saveErrorText}>{saveError}</Text></View> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.photoHeading}>
          <Text style={styles.sectionLabel}>PROFILE PHOTOS</Text>
          <Text style={styles.photoHint}>Portrait 3:4 · Main photo first</Text>
        </View>
        <View style={styles.photoGrid}>
          {Array.from({ length: MAX_PHOTOS }, (_, slotIndex) => {
            const photo = photoItems[slotIndex];
            return photo
              ? <View key={photo.id} style={styles.photoTile}>
                <Image source={{ uri: photo.photoUrl }} style={styles.galleryPhoto} />
                {photo.isMain
                  ? <View style={styles.mainBadge}><Text style={styles.mainBadgeText}>Main</Text></View>
                  : null}
                {photo.path && !/^https?:\/\//i.test(photo.path)
                  ? <Pressable onPress={() => removePhoto(photo.path)} style={styles.removePhoto} accessibilityLabel="Remove photo">
                    <Ionicons name="close" size={16} color="#FFF" />
                  </Pressable>
                  : null}
              </View>
              : <Pressable key={`empty-photo-${slotIndex}`} onPress={pickPhoto} style={styles.addPhoto} disabled={busy || photoItems.length >= MAX_PHOTOS} accessibilityLabel={`Add profile photo ${slotIndex + 1}`}>
                <View style={styles.addPhotoIcon}><Ionicons name="add" size={21} color="#FFF" /></View>
                <Text style={styles.addPhotoText}>Add Photo</Text>
              </Pressable>;
          })}
        </View>

        <View style={styles.nameFields}>
          <Field label="Display Name" value={profile.display_name} onChangeText={(value) => setField('display_name', value)} placeholder="Your name" containerStyle={styles.inlineField} />
          <Field label="Username" value={profile.username} onChangeText={(value) => setField('username', value.toLowerCase().replace(/[^a-z0-9._]/g, ''))} placeholder="yourname" autoCapitalize="none" containerStyle={styles.inlineField} />
        </View>

        <View style={styles.formSection}>
          <Text style={styles.sectionLabel}>BIO</Text>
          <View style={styles.bioField}>
            <TextInput value={profile.bio || ''} onChangeText={(value) => setField('bio', value)} placeholder="Write a little about yourself..." placeholderTextColor="#9B8D93" style={[styles.input, styles.bioInput]} multiline maxLength={150} />
            <Text style={styles.bioCounter}>{(profile.bio || '').length} / 150</Text>
          </View>
        </View>

        <View style={styles.formSection}>
          <Pressable style={styles.promptHeading} onPress={() => setShowPromptOptions(true)}>
            <Text numberOfLines={1} style={styles.sectionLabel}>
              {profile.profile_prompt_question ? `PROMPT 1 · ${profile.profile_prompt_question}` : 'PROFILE PROMPT'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#8C7A82" />
          </Pressable>
          <TextInput value={profile.profile_prompt_answer || ''} onChangeText={(value) => setField('profile_prompt_answer', value)} placeholder="Write your answer" placeholderTextColor="#9B8D93" style={[styles.input, styles.answerInput]} maxLength={250} />
        </View>

        <View style={styles.formSection}>
          <View style={styles.interestsHeading}>
            <Text style={styles.sectionLabel}>INTERESTS</Text>
            <Text style={styles.photoHint}>{selectedTags.length} / {MAX_INTERESTS} selected</Text>
          </View>
          <View style={styles.chips}>
            {selectedTags.map((tag) => <Pressable key={tag} onPress={() => toggleTag(tag)} style={styles.selectedInterest}>
              <Ionicons name="checkmark" size={14} color="#FFF" />
              <Text style={styles.selectedInterestText}>{tag}</Text>
            </Pressable>)}
            <Pressable onPress={() => setShowInterestOptions(true)} style={styles.manageInterests}>
              <Ionicons name="add" size={14} color="#302A32" />
              <Text style={styles.manageInterestsText}>Manage Interests ({selectedTags.length}/{MAX_INTERESTS})</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.preferences}>
          <PreferenceRow title="Birthday" subtitle="Only your age is visible" value={formatBirthday(profile.birthday)} onPress={() => togglePreference('birthday')} />
          {editingPreference === 'birthday' && <TextInput value={profile.birthday} onChangeText={(value) => setField('birthday', value)} placeholder="YYYY-MM-DD" placeholderTextColor="#9B8D93" keyboardType="numbers-and-punctuation" style={styles.preferenceInput} />}
          <View style={styles.divider} />
          <PreferenceRow title="Gender" value={profile.gender || 'Add'} onPress={() => togglePreference('gender')} />
          {editingPreference === 'gender' && <TextInput value={profile.gender || ''} onChangeText={(value) => setField('gender', value)} placeholder="Add if you’d like" placeholderTextColor="#9B8D93" style={styles.preferenceInput} />}
          <View style={styles.divider} />
          <PreferenceRow title="Looking For" value={profile.intention || 'Choose'} onPress={() => togglePreference('intention')} />
          {editingPreference === 'intention' && <View style={styles.preferenceChips}>{intentionOptions.map((item) => <Pressable key={item} onPress={() => setField('intention', profile.intention === item ? '' : item)} style={[styles.intentChip, profile.intention === item && styles.intentChipActive]}>
            <Text style={[styles.intentText, profile.intention === item && styles.intentTextActive]}>{item}</Text>
          </Pressable>)}</View>}
          <View style={styles.divider} />
          <PreferenceRow title="Location" value={profile.location || 'Add'} onPress={() => togglePreference('location')} />
          {editingPreference === 'location' && <TextInput value={profile.location || ''} onChangeText={(value) => setField('location', value)} placeholder="City or neighborhood" placeholderTextColor="#9B8D93" style={styles.preferenceInput} />}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <PrimaryButton title="Save Changes" loading={busy} onPress={save} style={styles.save} />
      </View>
      {showPromptOptions && <View style={styles.sheetOverlay}>
        <Pressable style={styles.sheetScrim} onPress={() => setShowPromptOptions(false)} accessibilityLabel="Close prompt picker" />
        <View style={styles.promptSheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeading}>
            <Text style={styles.sheetTitle}>Choose a Prompt</Text>
            <Pressable onPress={() => setShowPromptOptions(false)} style={styles.sheetDone}>
              <Text style={styles.sheetDoneText}>Close</Text>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {PROFILE_PROMPT_OPTIONS.map((item) => <Pressable key={item} onPress={() => {
              setField('profile_prompt_question', item);
              setShowPromptOptions(false);
            }} style={styles.sheetOption}>
              <Text style={[styles.sheetOptionText, item === profile.profile_prompt_question && styles.sheetOptionSelected]}>{item}</Text>
              {item === profile.profile_prompt_question ? <Ionicons name="checkmark" size={18} color="#FF2465" /> : null}
            </Pressable>)}
            <Pressable onPress={() => {
              setField('profile_prompt_question', '');
              setField('profile_prompt_answer', '');
              setShowPromptOptions(false);
            }} style={styles.sheetOption}>
              <Text style={styles.sheetOptionText}>Remove prompt</Text>
              <Ionicons name="trash-outline" size={16} color="#8C747B" />
            </Pressable>
          </ScrollView>
        </View>
      </View>}
      {showInterestOptions && <View style={styles.sheetOverlay}>
        <Pressable style={styles.sheetScrim} onPress={() => setShowInterestOptions(false)} accessibilityLabel="Close interests picker" />
        <View style={[styles.promptSheet, styles.interestSheet]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeading}>
            <View>
              <Text style={styles.sheetTitle}>Manage Interests</Text>
              <Text style={styles.sheetSubtitle}>Selected {selectedTags.length} of {MAX_INTERESTS}</Text>
            </View>
            <Pressable onPress={() => setShowInterestOptions(false)} style={styles.sheetDone}>
              <Text style={styles.sheetDoneText}>Done</Text>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {interestCategories.map((category) => <View key={category.title} style={styles.interestCategory}>
              <Text style={styles.categoryTitle}>{category.title}</Text>
              <View style={styles.categoryTags}>
                {category.items.map((tag) => {
                  const selected = isTagSelected(tag);
                  return <Pressable key={tag} onPress={() => toggleTag(tag)} style={[styles.categoryTag, selected && styles.categoryTagActive]}>
                    <Ionicons name={selected ? 'checkmark' : 'add'} size={14} color={selected ? '#FFF' : '#5C464D'} />
                    <Text style={[styles.categoryTagText, selected && styles.categoryTagTextActive]}>{tag}</Text>
                  </Pressable>;
                })}
              </View>
            </View>)}
          </ScrollView>
        </View>
      </View>}
    </View>
  </ProfileEditSheet>;
}

function ProfileEditSheet({ children }) {
  return <View style={styles.modalRoot}>
    <Pressable style={StyleSheet.absoluteFillObject} onPress={() => router.back()} accessibilityLabel="Close profile editor" />
    <SafeAreaView style={styles.sheetScreen} edges={['top', 'bottom']}>{children}</SafeAreaView>
  </View>;
}

function Field({ label, value, containerStyle, ...props }) {
  return <View style={[styles.field, containerStyle]}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} value={value ?? ''} style={styles.input} placeholderTextColor="#A8A1A9" />
  </View>;
}

function PreferenceRow({ title, subtitle, value, onPress }) {
  return <Pressable onPress={onPress} style={styles.preferenceRow}>
    <View style={styles.preferenceTitle}>
      <Text style={styles.preferenceName}>{title}</Text>
      {subtitle ? <Text style={styles.preferenceSubtitle}>{subtitle}</Text> : null}
    </View>
    <Text numberOfLines={1} style={styles.preferenceValue}>{value}</Text>
    <Ionicons name="chevron-forward" size={17} color="#8C7A82" />
  </Pressable>;
}

function formatBirthday(birthday) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthday || ''));
  if (!match) return 'Add';
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  const formatted = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const age = getAge(birthday);
  return age === null ? formatted : `${formatted} · ${age}`;
}

function getProfileSaveErrorMessage(error) {
  const message = error?.message || '';
  if (error?.code === 'PGRST204' && ['profile_prompt_question', 'profile_prompt_answer'].some((column) => message.includes(column))) {
    return 'Profile prompts are missing from the connected Supabase database. Apply supabase/migrations/20261130220500_profile_prompts.sql to the existing project, then retry.';
  }
  if (error?.code === '42501' || /permission denied for table profiles/i.test(message)) {
    return 'Supabase denied profile access. No new database is needed; apply the pending profile-access migrations to the same Supabase project this app uses, then retry.';
  }
  if (error?.code === '23505' && /username/i.test(message)) {
    return 'That username is already in use. Choose another username and try again.';
  }
  return message || 'Your changes could not be saved. Check your connection and try again.';
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.42)' },
  sheetScreen: { height: '94%', overflow: 'hidden', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FAF6F6' },
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: '#FFF' },
  topAction: { width: 58, height: 44, justifyContent: 'center' },
  cancelText: { color: '#1F1216', fontSize: 13, fontWeight: '600' },
  screenTitle: { position: 'absolute', left: 74, right: 74, textAlign: 'center', color: '#1F1216', fontSize: 18, fontWeight: '800', fontFamily: 'PlayfairDisplay_700Bold' },
  saveErrorBanner: { marginHorizontal: 14, marginTop: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: '#FFF0F2', borderWidth: 1, borderColor: '#F6D2DA' },
  saveErrorText: { color: '#9F2946', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 20, gap: 3 },
  photoHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionLabel: { color: '#3A262C', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  photoHint: { color: '#8C747B', fontSize: 10, fontWeight: '500' },
  photoGrid: { flexDirection: 'row', flexWrap: 'nowrap', gap: 8, marginBottom: 14 },
  photoTile: { ...CardSurface, width: '31.5%', flexShrink: 0, aspectRatio: 0.75, borderRadius: 20, overflow: 'hidden', backgroundColor: '#FFE3EC' },
  galleryPhoto: { width: '100%', height: '100%', resizeMode: 'cover' },
  mainBadge: { position: 'absolute', left: 7, bottom: 7, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, backgroundColor: 'rgba(22,27,38,0.82)' },
  mainBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  removePhoto: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(22,27,38,0.68)', alignItems: 'center', justifyContent: 'center' },
  addPhoto: { width: '31.5%', flexShrink: 0, aspectRatio: 0.75, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,36,101,0.35)', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(255,227,236,0.38)' },
  addPhotoIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FF2465', alignItems: 'center', justifyContent: 'center' },
  addPhotoText: { color: '#3A262C', fontSize: 11, fontWeight: '700' },
  nameFields: { flexDirection: 'row', gap: 12 },
  field: { marginBottom: 10 },
  inlineField: { flex: 1, minWidth: 0 },
  label: { color: '#1F1216', fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { ...CardSurface, height: 44, borderRadius: 20, paddingHorizontal: 14, color: '#1F1216', fontSize: 13 },
  formSection: { marginBottom: 12 },
  bioField: { ...CardSurface, paddingHorizontal: 14, paddingTop: 5, paddingBottom: 8, borderRadius: 20 },
  bioInput: { height: 56, paddingHorizontal: 0, paddingTop: 8, textAlignVertical: 'top', backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0 },
  bioCounter: { alignSelf: 'flex-end', color: '#8C747B', fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] },
  promptHeading: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  answerInput: { height: 44 },
  interestsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  selectedInterest: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 99, backgroundColor: '#F26B5B' },
  selectedInterestText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  manageInterests: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, borderRadius: 99, backgroundColor: '#FFF', borderWidth: 1, borderColor: 'rgba(31,18,22,0.25)' },
  manageInterestsText: { color: '#1F1216', fontSize: 11, fontWeight: '600' },
  preferences: { ...CardSurface, paddingHorizontal: 14, paddingTop: 5, marginTop: 2, marginBottom: 4, borderRadius: 24, overflow: 'hidden' },
  preferenceRow: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 8 },
  preferenceTitle: { flex: 1 },
  preferenceName: { color: '#1F1216', fontSize: 13, fontWeight: '700' },
  preferenceSubtitle: { color: '#8C747B', fontSize: 10, marginTop: 2 },
  preferenceValue: { maxWidth: '51%', color: '#E5484D', fontSize: 12, fontWeight: '700', textAlign: 'right' },
  divider: { height: 1, backgroundColor: '#F3E9EC' },
  preferenceInput: { height: 40, marginBottom: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FAF6F6', color: '#1F1216', fontSize: 13 },
  preferenceChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingBottom: 9 },
  intentChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 99, backgroundColor: '#FAF6F6' },
  intentChipActive: { backgroundColor: '#FFE6ED' },
  intentText: { color: '#746E77', fontSize: 11, fontWeight: '600' },
  intentTextActive: { color: '#A62C4B' },
  footer: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10, backgroundColor: '#FAF6F6' },
  save: { borderRadius: 999 },
  sheetOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 20, elevation: 3 },
  sheetScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(22,27,38,0.45)' },
  promptSheet: { maxHeight: '75%', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 22, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FFF' },
  interestSheet: { maxHeight: '82%' },
  sheetHandle: { width: 36, height: 4, alignSelf: 'center', marginBottom: 14, borderRadius: 2, backgroundColor: 'rgba(22,27,38,0.15)' },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTitle: { color: '#1F1216', fontSize: 20, fontWeight: '800', fontFamily: 'PlayfairDisplay_700Bold' },
  sheetSubtitle: { color: '#8C747B', fontSize: 11, marginTop: 2 },
  sheetDone: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 99, backgroundColor: '#FF2465' },
  sheetDoneText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  sheetOption: { minHeight: 49, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F0E5E9' },
  sheetOptionText: { color: '#1F1216', fontSize: 14, fontWeight: '500' },
  sheetOptionSelected: { color: '#FF2465', fontWeight: '700' },
  interestCategory: { marginTop: 12 },
  categoryTitle: { marginBottom: 8, color: '#FF2465', fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  categoryTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryTag: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 99, backgroundColor: '#FAF6F6' },
  categoryTagActive: { backgroundColor: '#F26B5B' },
  categoryTagText: { color: '#5C464D', fontSize: 12, fontWeight: '600' },
  categoryTagTextActive: { color: '#FFF' },
});
