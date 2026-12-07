import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../hooks/use-auth';
import { getAge } from '../../lib/profile-utils';
import { deleteProfilePhoto, getMyProfile, saveMyProfile, uploadProfilePhoto } from '../../services/profiles';
import { withTimeout } from '../../services/storage';
import { PROFILE_PROMPT_OPTIONS } from '../../constants/profilePrompts';
import { CardSurface } from '../../constants/theme';
import EmptyState from '../../components/ui/EmptyState';
import PrimaryButton from '../../components/ui/PrimaryButton';
import { toggleLimitedSelection } from '../../lib/profile-selections.mjs';

const interestOptions = ['Coffee', 'Travel', 'Music', 'Food', 'Art', 'Hiking', 'Books', 'Movies', 'Fitness', 'Dogs', 'Cooking', 'Nature', 'Gaming', 'Photography', 'Design', 'Matcha'];
const interestCategories = [
  { title: 'Food & Drink', items: ['Coffee', 'Matcha', 'Food', 'Cooking'] },
  { title: 'Outdoors & Active', items: ['Travel', 'Hiking', 'Fitness', 'Nature'] },
  { title: 'Arts & Culture', items: ['Music', 'Art', 'Books', 'Movies', 'Photography', 'Design'] },
  { title: 'Social', items: ['Dogs', 'Gaming'] },
];
const hobbyOptions = ['Running', 'Board games', 'Baking', 'Live music', 'Gardening', 'Volunteering', 'Cycling', 'Painting', 'Yoga', 'Camping', 'Pickleball', 'Dancing', 'Learning languages'];
const intentionOptions = ['Long-term relationship', 'Life partner', 'Something casual', 'New friends'];
const MAX_PHOTOS = 3;
const MAX_INTERESTS = 3;
const MAX_HOBBIES = 3;
const emptyProfile = { display_name: '', username: '', birthday: '', gender: '', location: '', bio: '', intention: '', profile_prompt_question: '', profile_prompt_answer: '', interests: [], hobbies: [], photos: [] };

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const { refreshProfile } = useAuth();
  const [profile, setProfile] = useState(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState(null);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [activeSheet, setActiveSheet] = useState(null);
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
    ...(pendingPhoto ? [pendingPhoto] : []),
  ].slice(0, MAX_PHOTOS);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await withTimeout(getMyProfile(), 'Profile load');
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

  const isTagSelected = (tag) => profile.interests.includes(tag) || profile.hobbies.includes(tag);
  const toggleTag = (tag) => {
    const field = interestOptions.includes(tag) ? 'interests' : 'hobbies';
    const limit = field === 'interests' ? MAX_INTERESTS : MAX_HOBBIES;
    const result = toggleLimitedSelection(profile[field], tag, limit);
    if (result.limitReached) {
      Alert.alert(field === 'interests' ? 'Interest limit reached' : 'Hobby limit reached', `Choose up to ${limit} ${field === 'interests' ? 'things you love' : 'hobbies'}.`);
      return;
    }
    setField(field, result.items);
  };

  const pickPhoto = async () => {
    if (photoUploadInProgress.current || isSaving || isRemoving) return;
    if (photoItems.length >= MAX_PHOTOS) {
      Alert.alert('Photo limit reached', `You can add up to ${MAX_PHOTOS} profile photos.`);
      return;
    }
    photoUploadInProgress.current = true;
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
      const asset = result.assets[0];
      setPendingPhoto({ id: `uploading-${Date.now()}`, path: null, photoUrl: asset.uri, isUploading: true });
      setIsUploading(true);
      const uploaded = await withTimeout(uploadProfilePhoto(asset, photoItems.length), 'Photo upload');
      setProfile((current) => {
        const photos = (current.photos || []).map((photo) => typeof photo === 'string'
          ? { id: photo, path: photo, photoUrl: /^https?:\/\//i.test(photo) ? photo : null }
          : photo);
        const primaryPath = current.profile_photo || current.profilePhotoPath || photos[0]?.path || uploaded.path;
        const nextPhotos = photos.some((photo) => photo.path === uploaded.path)
          ? photos
          : [...photos, { id: uploaded.path, path: uploaded.path, photoUrl: uploaded.photoUrl }];
        const nextPrimaryUrl = nextPhotos.find((photo) => photo.path === primaryPath)?.photoUrl
          || (primaryPath === uploaded.path ? uploaded.photoUrl : current.photoUrl);
        return {
          ...current,
          profile_photo: primaryPath,
          profilePhotoPath: primaryPath,
          photoUrl: nextPrimaryUrl,
          photos: nextPhotos,
        };
      });
    } catch (requestError) {
      Alert.alert('Photo not uploaded', requestError.message || 'Check your connection and try again.');
    } finally {
      photoUploadInProgress.current = false;
      setPendingPhoto(null);
      setIsUploading(false);
    }
  };

  const removePhoto = async (path) => {
    if (isUploading || isSaving || isRemoving) return;
    const previousProfile = profile;
    const remainingPhotos = savedPhotos.filter((photo) => photo.path !== path);
    const nextPrimaryPath = path === primaryPhotoPath
      ? remainingPhotos[0]?.path || null
      : primaryPhotoPath;
    const nextPrimaryUrl = remainingPhotos.find((photo) => photo.path === nextPrimaryPath)?.photoUrl || null;
    setProfile((current) => ({
      ...current,
      profile_photo: nextPrimaryPath,
      profilePhotoPath: nextPrimaryPath,
      photoUrl: nextPrimaryUrl,
      photos: remainingPhotos,
    }));
    setIsRemoving(true);
    try {
      await deleteProfilePhoto(path);
    } catch (requestError) {
      setProfile((current) => ({
        ...current,
        profile_photo: previousProfile.profile_photo,
        profilePhotoPath: previousProfile.profilePhotoPath,
        photoUrl: previousProfile.photoUrl,
        photos: previousProfile.photos,
      }));
      Alert.alert('Photo not removed', requestError.message);
    } finally {
      setIsRemoving(false);
    }
  };

  const save = async () => {
    if (isSaving) return;
    if (isUploading || isRemoving) {
      Alert.alert('Please wait', 'Finish the photo update before saving your profile.');
      return;
    }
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
    if (profile.interests.length > MAX_INTERESTS || profile.hobbies.length > MAX_HOBBIES) {
      Alert.alert('Reduce your selections', 'Choose up to three things you love and three hobbies before saving.');
      return;
    }
    if (Boolean(profile.profile_prompt_question.trim()) !== Boolean(profile.profile_prompt_answer.trim())) {
      setActiveSheet('prompt');
      return;
    }
    if (profile.profile_prompt_answer.length > 250) {
      Alert.alert('Shorten your prompt', 'Keep your prompt answer to 250 characters or fewer.');
      return;
    }
    const cleanPhotosArray = [...new Set([
      profile.profile_photo || profile.profilePhotoPath,
      ...(profile.photos || []).map((photo) => typeof photo === 'string' ? photo : photo?.path),
    ].filter((path) => typeof path === 'string' && path.trim()))].slice(0, MAX_PHOTOS);
    let saved = false;
    setIsSaving(true);
    try {
      await withTimeout((async () => {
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
          photos: cleanPhotosArray,
          profile_photo: cleanPhotosArray[0] ?? null,
        });
        await refreshProfile();
      })(), 'Profile save');
      saved = true;
    } catch (requestError) {
      const message = getProfileSaveErrorMessage(requestError);
      setSaveError(message);
      Alert.alert('Could not save profile', message);
    } finally {
      setActiveSheet(null);
      setIsSaving(false);
    }
    if (saved) requestAnimationFrame(() => router.back());
  };

  const closeEditor = () => {
    if (isSaving || isUploading || isRemoving) return;
    setActiveSheet(null);
    requestAnimationFrame(() => router.back());
  };

  if (loading) return <ProfileEditSheet onClose={closeEditor}><View style={styles.center}><ActivityIndicator color="#E83E67" /></View></ProfileEditSheet>;
  if (error) return <ProfileEditSheet onClose={closeEditor}><View style={styles.content}><EmptyState icon="cloud-offline-outline" title="Profile unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} /></View></ProfileEditSheet>;

  const togglePreference = (key) => setEditingPreference((current) => current === key ? null : key);

  return <ProfileEditSheet onClose={closeEditor}>
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable onPress={closeEditor} style={styles.topAction} disabled={isSaving || isUploading || isRemoving}><Text style={styles.cancelText}>Cancel</Text></Pressable>
        <Text style={styles.screenTitle}>Edit Profile</Text>
        <View style={styles.topAction} />
      </View>
      {saveError ? <View accessibilityRole="alert" style={styles.saveErrorBanner}><Text style={styles.saveErrorText}>{saveError}</Text></View> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.photoHeading}>
          <Text style={styles.sectionLabel}>PROFILE PHOTOS</Text>
          <Text style={styles.photoHint}>Portrait 3:4 · Primary photo first</Text>
        </View>
        <View style={styles.photoGrid}>
          {Array.from({ length: MAX_PHOTOS }, (_, slotIndex) => {
            const photo = photoItems[slotIndex];
            return photo
              ? <View key={photo.id} style={styles.photoTile}>
                <Image source={{ uri: photo.photoUrl }} style={styles.galleryPhoto} />
                {slotIndex === 0 && !photo.isUploading
                  ? <View style={styles.mainBadge}><Text style={styles.mainBadgeText}>Primary</Text></View>
                  : null}
                {photo.isUploading
                  ? <View style={styles.uploadingScrim}><ActivityIndicator size="small" color="#FFF" /></View>
                  : null}
                {photo.path && !/^https?:\/\//i.test(photo.path)
                  ? <Pressable onPress={() => removePhoto(photo.path)} style={styles.removePhoto} disabled={isUploading || isSaving || isRemoving} accessibilityLabel="Remove photo">
                    <Ionicons name="close" size={16} color="#FFF" />
                  </Pressable>
                  : null}
              </View>
              : <Pressable key={`empty-photo-${slotIndex}`} onPress={pickPhoto} style={styles.addPhoto} disabled={isUploading || isSaving || isRemoving || photoItems.length >= MAX_PHOTOS} accessibilityLabel={`Add profile photo ${slotIndex + 1}`}>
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
          <Pressable style={styles.promptHeading} onPress={() => setActiveSheet('prompt')}>
            <Text numberOfLines={1} style={styles.sectionLabel}>
              {profile.profile_prompt_question ? `PROMPT 1 · ${profile.profile_prompt_question}` : 'PROFILE PROMPT'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#8C7A82" />
          </Pressable>
          <TextInput value={profile.profile_prompt_answer || ''} onChangeText={(value) => setField('profile_prompt_answer', value)} placeholder="Write your answer" placeholderTextColor="#9B8D93" style={[styles.input, styles.answerInput]} maxLength={250} />
        </View>

        <View style={styles.formSection}>
          <View style={styles.interestsHeading}>
            <Text style={styles.sectionLabel}>A FEW THINGS YOU LOVE</Text>
            <Text style={styles.photoHint}>{profile.interests.length} / {MAX_INTERESTS} selected</Text>
          </View>
          <View style={styles.chips}>
            {profile.interests.map((tag) => <Pressable key={tag} onPress={() => toggleTag(tag)} style={styles.selectedInterest}>
              <Ionicons name="checkmark" size={14} color="#FFF" />
              <Text style={styles.selectedInterestText}>{tag}</Text>
            </Pressable>)}
          </View>
          <Pressable onPress={() => setActiveSheet('interests')} style={styles.manageInterests}>
            <Ionicons name="add" size={14} color="#302A32" />
            <Text style={styles.manageInterestsText}>Manage things you love</Text>
          </Pressable>
        </View>

        <View style={styles.formSection}>
          <View style={styles.interestsHeading}>
            <Text style={styles.sectionLabel}>HOBBIES</Text>
            <Text style={styles.photoHint}>{profile.hobbies.length} / {MAX_HOBBIES} selected</Text>
          </View>
          <View style={styles.chips}>
            {profile.hobbies.map((tag) => <Pressable key={tag} onPress={() => toggleTag(tag)} style={styles.selectedInterest}>
              <Ionicons name="checkmark" size={14} color="#FFF" />
              <Text style={styles.selectedInterestText}>{tag}</Text>
            </Pressable>)}
          </View>
          <Pressable onPress={() => setActiveSheet('interests')} style={styles.manageInterests}>
            <Ionicons name="add" size={14} color="#302A32" />
            <Text style={styles.manageInterestsText}>Manage hobbies</Text>
          </Pressable>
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
      <View pointerEvents="auto" style={[styles.footer, { paddingBottom: Math.max(10, insets.bottom) }]}>
        <PrimaryButton title="Save Changes" loading={isSaving} onPress={save} style={styles.save} />
      </View>
      {activeSheet !== null && <View style={styles.sheetOverlay}>
        <Pressable style={styles.sheetScrim} onPress={() => setActiveSheet(null)} accessibilityLabel="Close prompt picker" />
        {activeSheet === 'prompt' && <View style={styles.promptSheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeading}>
            <View>
              <Text style={styles.sheetTitle}>Choose a Prompt</Text>
              <Text style={styles.sheetSubtitle}>
                {profile.profile_prompt_question
                  ? 'Add an answer, or remove this prompt before saving.'
                  : 'Choose a prompt for the answer you entered.'}
              </Text>
            </View>
            <Pressable onPress={() => setActiveSheet(null)} style={styles.sheetDone}>
              <Text style={styles.sheetDoneText}>Close</Text>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {PROFILE_PROMPT_OPTIONS.map((item) => <Pressable key={item} onPress={() => {
              setField('profile_prompt_question', item);
              setActiveSheet(null);
            }} style={styles.sheetOption}>
              <Text style={[styles.sheetOptionText, item === profile.profile_prompt_question && styles.sheetOptionSelected]}>{item}</Text>
              {item === profile.profile_prompt_question ? <Ionicons name="checkmark" size={18} color="#FF2465" /> : null}
            </Pressable>)}
            <Pressable onPress={() => {
              setField('profile_prompt_question', '');
              setField('profile_prompt_answer', '');
              setActiveSheet(null);
            }} style={styles.sheetOption}>
              <Text style={styles.sheetOptionText}>Remove prompt</Text>
              <Ionicons name="trash-outline" size={16} color="#8C747B" />
            </Pressable>
          </ScrollView>
        </View>}
        {activeSheet === 'interests' && <View style={[styles.promptSheet, styles.interestSheet]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeading}>
            <View>
              <Text style={styles.sheetTitle}>Manage Interests</Text>
              <Text style={styles.sheetSubtitle}>Choose up to 3 things you love and 3 hobbies</Text>
            </View>
            <Pressable onPress={() => setActiveSheet(null)} style={styles.sheetDone}>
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
            <View style={styles.interestCategory}>
              <Text style={styles.categoryTitle}>Hobbies</Text>
              <View style={styles.categoryTags}>
                {hobbyOptions.map((tag) => {
                  const selected = isTagSelected(tag);
                  return <Pressable key={tag} onPress={() => toggleTag(tag)} style={[styles.categoryTag, selected && styles.categoryTagActive]}>
                    <Ionicons name={selected ? 'checkmark' : 'add'} size={14} color={selected ? '#FFF' : '#5C464D'} />
                    <Text style={[styles.categoryTagText, selected && styles.categoryTagTextActive]}>{tag}</Text>
                  </Pressable>;
                })}
              </View>
            </View>
          </ScrollView>
        </View>}
      </View>}
    </View>
  </ProfileEditSheet>;
}

function ProfileEditSheet({ children, onClose }) {
  return <View style={styles.modalRoot} pointerEvents="box-none">
    <Pressable style={StyleSheet.absoluteFillObject} onPress={onClose} accessibilityLabel="Close profile editor" />
    <SafeAreaView style={styles.sheetScreen} edges={['top']} pointerEvents="box-none">{children}</SafeAreaView>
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
  content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 110, gap: 3 },
  photoHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionLabel: { color: '#3A262C', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  photoHint: { color: '#8C747B', fontSize: 10, fontWeight: '500' },
  photoGrid: { flexDirection: 'row', flexWrap: 'nowrap', gap: 10, marginBottom: 14 },
  photoTile: { ...CardSurface, flex: 1, minWidth: 0, aspectRatio: 0.75, borderRadius: 20, overflow: 'hidden', backgroundColor: '#FFE3EC' },
  galleryPhoto: { width: '100%', height: '100%', resizeMode: 'cover' },
  mainBadge: { position: 'absolute', left: 7, bottom: 7, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, backgroundColor: 'rgba(22,27,38,0.82)' },
  mainBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  uploadingScrim: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(22,27,38,0.3)' },
  removePhoto: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(22,27,38,0.68)', alignItems: 'center', justifyContent: 'center' },
  addPhoto: { flex: 1, minWidth: 0, aspectRatio: 0.75, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,36,101,0.35)', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(255,227,236,0.38)' },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 10 },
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
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 50, elevation: 10, paddingHorizontal: 18, paddingTop: 10, backgroundColor: '#FAF6F6' },
  save: { borderRadius: 999 },
  sheetOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 60, elevation: 60 },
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
