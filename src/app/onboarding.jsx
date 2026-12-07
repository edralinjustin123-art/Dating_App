import { CardSurface } from '../constants/theme';
import { useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../hooks/use-auth';
import { getAge } from '../lib/profile-utils';
import { saveMyProfile, uploadProfilePhoto } from '../services/profiles';
import { signOut } from '../services/auth';
import PrimaryButton from '../components/ui/PrimaryButton';
import { DateMateBrandHeader } from '../components/ui/DateMateBrand';
import { PROFILE_PROMPT_OPTIONS } from '../constants/profilePrompts';
import { toggleLimitedSelection } from '../lib/profile-selections.mjs';

const interestOptions = ['Coffee', 'Travel', 'Music', 'Food', 'Art', 'Hiking', 'Books', 'Movies', 'Fitness', 'Dogs', 'Cooking', 'Nature', 'Gaming', 'Photography'];
const hobbyOptions = ['Running', 'Board games', 'Baking', 'Live music', 'Gardening', 'Volunteering', 'Cycling', 'Painting', 'Yoga', 'Camping', 'Dancing', 'Learning languages'];
const intentionOptions = [
  { value: 'Long-term relationship', description: 'Looking for a serious partner', icon: 'heart' },
  { value: 'Life partner', description: 'Ready to build a future together', icon: 'sparkles' },
  { value: 'Something casual', description: 'Keeping things light and fun', icon: 'cafe' },
  { value: 'New friends', description: 'Meet cool people nearby', icon: 'people' },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { profile, refreshProfile } = useAuth();
  const [step, setStep] = useState(1);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [birthday, setBirthday] = useState(profile?.birthday || '');
  const [gender, setGender] = useState(profile?.gender || '');
  const [location, setLocation] = useState(profile?.location || '');
  const [intention, setIntention] = useState(profile?.intention || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [promptQuestion, setPromptQuestion] = useState(profile?.profile_prompt_question || '');
  const [promptAnswer, setPromptAnswer] = useState(profile?.profile_prompt_answer || '');
  const [showPromptOptions, setShowPromptOptions] = useState(false);
  const [birthdayPickerOpen, setBirthdayPickerOpen] = useState(false);
  const [genderPickerOpen, setGenderPickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [birthdayDraft, setBirthdayDraft] = useState(() => getBirthdayParts(profile?.birthday));
  const [interests, setInterests] = useState(Array.isArray(profile?.interests) ? profile.interests : []);
  const [hobbies, setHobbies] = useState(Array.isArray(profile?.hobbies) ? profile.hobbies : []);
  const [busy, setBusy] = useState(false);

  const toggleInterest = (interest) => {
    const result = toggleLimitedSelection(interests, interest, 3);
    if (result.limitReached) {
      Alert.alert('Interest limit reached', 'Choose up to three things you love.');
      return;
    }
    setInterests(result.items);
  };
  const toggleHobby = (hobby) => {
    const result = toggleLimitedSelection(hobbies, hobby, 3);
    if (result.limitReached) {
      Alert.alert('Hobby limit reached', 'Choose up to three hobbies.');
      return;
    }
    setHobbies(result.items);
  };

  const pickPhoto = async () => {
    const savedPhotoCount = profile?.photos?.length || (profile?.photoUrl ? 1 : 0);
    if (savedPhotoCount + selectedPhotos.length >= 3) {
      Alert.alert('Photo limit reached', 'You can add up to three profile photos.');
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo access needed', 'Allow access to your library to choose a profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.75,
      base64: true,
    });
    if (!result.canceled) setSelectedPhotos((current) => [...current, result.assets[0]]);
  };
  const finish = async () => {
    const age = getAge(birthday);
    if (!displayName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(birthday) || age < 18 || interests.length < 3) {
      Alert.alert('A little more about you', 'Add your name, enter a valid birthday showing you are 18 or older, and choose at least three interests.');
      return;
    }
    if (hobbies.length < 1) {
      Alert.alert('Choose a hobby', 'Pick at least one hobby so people can get to know you.');
      return;
    }
    if (interests.length > 3 || hobbies.length > 3) {
      Alert.alert('Reduce your selections', 'Choose up to three things you love and three hobbies.');
      return;
    }
    if (!selectedPhotos.length && !profile?.profile_photo && !profile?.photoUrl && !profile?.photos?.length) {
      Alert.alert('Add a profile photo', 'Choose a profile photo before continuing to Discover.');
      return;
    }
    if (Boolean(promptQuestion.trim()) !== Boolean(promptAnswer.trim())) {
      Alert.alert('Finish your prompt', 'Choose a prompt and add an answer, or leave both blank.');
      return;
    }
    if (promptAnswer.length > 250) {
      Alert.alert('Shorten your prompt', 'Keep your prompt answer to 250 characters or fewer.');
      return;
    }
    const username = profile?.username || '';
    if (username && !/^[a-z0-9._]{3,24}$/i.test(username.trim())) {
      Alert.alert('Check your username', 'Use 3–24 letters, numbers, dots, or underscores.');
      return;
    }
    setBusy(true);
    try {
      const uploadedPhotos = [];
      for (const selectedPhoto of selectedPhotos) {
        uploadedPhotos.push(await uploadProfilePhoto(selectedPhoto));
      }

      const uploadedPhotoPaths = uploadedPhotos.map((photo) => photo.path);
      const existingPhotoPaths = (profile?.photos || [])
        .map((photo) => (typeof photo === 'string' ? photo : photo?.path))
        .filter(Boolean);
      const primaryPhotoPath = uploadedPhotoPaths[0]
        || profile?.profilePhotoPath
        || profile?.profile_photo
        || existingPhotoPaths[0];
      const profilePhotoPaths = [...new Set([
        ...(primaryPhotoPath ? [primaryPhotoPath] : []),
        ...uploadedPhotoPaths,
        ...existingPhotoPaths,
      ])];
      const question = promptQuestion.trim();
      const answer = promptAnswer.trim();
      const promptFields = question && answer
        ? { profile_prompt_question: question, profile_prompt_answer: answer }
        : profile?.profile_prompt_question || profile?.profile_prompt_answer
          ? { profile_prompt_question: null, profile_prompt_answer: null }
          : {};

      await saveMyProfile({
        display_name: displayName.trim(),
        username: username.trim(),
        birthday,
        gender: gender.trim() || null,
        location: location.trim() || null,
        intention: intention || null,
        bio: bio.trim() || null,
        ...promptFields,
        interests,
        hobbies,
        ...(primaryPhotoPath ? { profile_photo: primaryPhotoPath, photos: profilePhotoPaths } : {}),
      });
      await refreshProfile();
      router.replace('/(tabs)/discover');
    } catch (saveError) {
      const missingPromptColumn = saveError.code === 'PGRST204'
        && ['profile_prompt_question', 'profile_prompt_answer'].some((column) => saveError.message?.includes(column));
      const message = missingPromptColumn
        ? 'The connected Supabase project is missing profile prompt columns. Apply the pending DateMate profile migrations, then try again.'
        : saveError.message || 'Please check your connection and try again.';
      Alert.alert('Could not save your profile', message);
    } finally {
      setBusy(false);
    }
  };

  const nextStep = () => {
    if (step === 1) {
      if (!displayName.trim() || !birthday || getAge(birthday) < 18) {
        Alert.alert('The essentials', 'Add your name and a valid birthday showing you are 18 or older.');
        return;
      }
    }
    if (step === 2 && !selectedPhotos.length && !profile?.profile_photo && !profile?.photoUrl && !profile?.photos?.length) {
      Alert.alert('Add a profile photo', 'Choose a clear primary photo before continuing.');
      return;
    }
    if (step === 3) {
      if (interests.length < 3) {
        Alert.alert('Choose a few interests', 'Select at least three interests.');
        return;
      }
      if (hobbies.length < 1) {
        Alert.alert('Choose a hobby', 'Pick at least one hobby.');
        return;
      }
      if (interests.length > 3 || hobbies.length > 3) {
        Alert.alert('Reduce your selections', 'Choose up to three things you love and three hobbies.');
        return;
      }
    }
    if (step < 4) setStep((value) => value + 1);
    else setPreviewOpen(true);
  };

  const goBack = async () => {
    if (busy) return;
    if (step > 1) {
      setStep((value) => value - 1);
      return;
    }

    setBusy(true);
    try {
      await signOut();
      router.replace('/(auth)/login');
    } catch (requestError) {
      Alert.alert('Could not return to Login', requestError.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const stepMeta = {
    1: ['The essentials', 'Let’s start with how you’ll appear to others.', 'Next: Add Photos'],
    2: ['Show your best self', 'Add portrait photos so members see the real you.', 'Next: Vibes & Interests'],
    3: ['Your vibes & interests', 'Help our algorithm find people on your wavelength.', 'Next: Personal Bio'],
    4: ['Add a personal spark', 'A thoughtful bio gets more meaningful matches.', 'Complete Profile'],
  }[step];

  const savedPhotos = (profile?.photos || []).map((item) => typeof item === 'string'
    ? { id: item, path: item, photoUrl: /^https?:\/\//i.test(item) ? item : null }
    : item).filter((item) => item.photoUrl);
  const primaryPhotoPath = profile?.profilePhotoPath || profile?.profile_photo;
  const primaryPhoto = profile?.photoUrl || savedPhotos.find((item) => item.path === primaryPhotoPath)?.photoUrl;
  const visiblePhotos = [
    ...(primaryPhoto ? [{ id: primaryPhotoPath || primaryPhoto, photoUrl: primaryPhoto, saved: true }] : []),
    ...savedPhotos.filter((item) => item.photoUrl !== primaryPhoto).map((item) => ({ ...item, saved: true })),
    ...selectedPhotos.map((item, index) => ({ id: item.uri, photoUrl: item.uri, stagedIndex: index })),
  ].slice(0, 3);
  const calculatedAge = getAge(birthday);
  const savedPrimaryPhotoUrl = profile?.photoUrl || visiblePhotos[0]?.photoUrl || null;
  const previewPhotoUri = selectedPhotos[0]?.uri || savedPrimaryPhotoUrl;

  const changeBirthdayPart = (key, delta) => {
    setBirthdayDraft((current) => {
      const bounds = key === 'month' ? [1, 12]
        : key === 'day' ? [1, 31]
          : [new Date().getFullYear() - 100, new Date().getFullYear() - 18];
      const value = Math.min(bounds[1], Math.max(bounds[0], current[key] + delta));
      return { ...current, [key]: value };
    });
  };

  const confirmBirthday = () => {
    const date = new Date(birthdayDraft.year, birthdayDraft.month - 1, birthdayDraft.day);
    if (date.getFullYear() !== birthdayDraft.year || date.getMonth() !== birthdayDraft.month - 1 || date.getDate() !== birthdayDraft.day) {
      Alert.alert('Check your birthday', 'Choose a valid calendar date.');
      return;
    }
    const formatted = `${birthdayDraft.year}-${String(birthdayDraft.month).padStart(2, '0')}-${String(birthdayDraft.day).padStart(2, '0')}`;
    if (getAge(formatted) < 18) {
      Alert.alert('DateMate is for adults', 'You must be at least 18 years old to continue.');
      return;
    }
    setBirthday(formatted);
    setBirthdayPickerOpen(false);
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Pressable onPress={goBack} disabled={busy} style={styles.backButton} accessibilityLabel="Go back">
            <Ionicons name="chevron-back" size={23} color="#1F1216" />
          </Pressable>
          <DateMateBrandHeader size={25} />
          <View style={styles.headerSpacer} />
        </View>
        <Text style={styles.stepText}>STEP {step} OF 4</Text>
        <View style={styles.progressRow}>
          {[1, 2, 3, 4].map((item) => <View key={item} style={[styles.progressTrack, item <= step && styles.progressActive]} />)}
        </View>
        <Text style={styles.title}>{stepMeta[0]}</Text>
        <Text style={styles.subtitle}>{stepMeta[1]}</Text>

        {step === 1 && <>
          <Field label="Display name" value={displayName} onChangeText={setDisplayName} placeholder="How should we call you?" />
          <View style={styles.field}>
            <View style={styles.fieldHeader}>
              <Text style={styles.label}>Birthday</Text>
              <Text style={styles.ageHint}>{calculatedAge ? `Age ${calculatedAge} · 18+` : 'Age 18+'}</Text>
            </View>
            <Pressable style={styles.dateInput} onPress={() => {
              setBirthdayDraft(getBirthdayParts(birthday));
              setBirthdayPickerOpen(true);
            }}>
              <Text style={styles.dateTextInput}>{birthday ? formatBirthday(birthday) : 'Choose your birthday'}</Text>
              <Ionicons name="calendar-outline" size={21} color="#FF2465" />
            </Pressable>
            <Text style={styles.privacy}>Your age appears on your profile; your full birthday stays private.</Text>
          </View>
          <Text style={styles.label}>Gender</Text>
          <View style={styles.genderRow}>{['Man', 'Woman', 'Non-binary', 'Custom'].map((item) => <Pressable key={item} onPress={() => item === 'Custom' ? setGenderPickerOpen(true) : setGender(item)} style={[styles.genderChip, (gender === item || (item === 'Custom' && gender && !['Man', 'Woman', 'Non-binary'].includes(gender))) && styles.chipActive]}>
            <Text numberOfLines={1} style={[styles.chipText, (gender === item || (item === 'Custom' && gender && !['Man', 'Woman', 'Non-binary'].includes(gender))) && styles.chipTextActive]}>{item === 'Custom' && gender && !['Man', 'Woman', 'Non-binary'].includes(gender) ? gender : item === 'Custom' ? '+ Custom' : item}</Text>
          </Pressable>)}</View>
          <Field label="City or neighborhood" value={location} onChangeText={setLocation} placeholder="Where are you based?" />
        </>}

        {step === 2 && <>
          <View style={styles.photoGrid}>
            {visiblePhotos.map((item, index) => <View key={item.id} style={styles.photoTile}>
              <Image source={{ uri: item.photoUrl }} style={styles.photo} />
              {index === 0 ? <View style={styles.primaryBadge}><Text style={styles.primaryBadgeText}>Primary</Text></View> : null}
              {item.stagedIndex !== undefined && <Pressable onPress={() => setSelectedPhotos((current) => current.filter((_, position) => position !== item.stagedIndex))} style={styles.removePhoto} accessibilityLabel="Remove selected photo">
                <Ionicons name="close" size={17} color="#FFF" />
              </Pressable>}
            </View>)}
            {visiblePhotos.length < 3 && <Pressable onPress={pickPhoto} style={styles.addPhoto} disabled={busy}>
              <Ionicons name="add" size={26} color="#FF2465" /><Text style={styles.addPhotoText}>Add photo</Text>
            </Pressable>}
          </View>
          <View style={styles.tipCard}>
            <Text style={styles.tipTitle}>✦ Quick photo tips</Text>
            <Text style={styles.tipText}>• Clear, solo portraits help people see the real you.</Text>
            <Text style={styles.tipText}>• Add up to three photos to your profile.</Text>
          </View>
        </>}

        {step === 3 && <>
          <Text style={styles.label}>What are you hoping to find?</Text>
          <View style={styles.intentionGrid}>{intentionOptions.map((item) => <Pressable key={item.value} onPress={() => setIntention(intention === item.value ? '' : item.value)} style={[styles.intentionChip, intention === item.value && styles.intentionChipActive]}>
            <View style={styles.intentionTitleRow}><Ionicons name={item.icon} size={16} color={intention === item.value ? '#FFF' : '#A62C4B'} /><Text style={[styles.intentionText, intention === item.value && styles.intentionTextActive]}>{item.value}</Text></View>
            <Text style={[styles.intentionDescription, intention === item.value && styles.intentionTextActive]}>{item.description}</Text>
          </Pressable>)}</View>
          <View style={styles.sectionLabelRow}><Text style={styles.label}>A few things you love</Text><Text style={styles.countBadge}>{interests.length} of 3 chosen</Text></View>
          <View style={styles.chips}>{interestOptions.map((item) => {
            const active = interests.includes(item);
            return <Pressable key={item} onPress={() => toggleInterest(item)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{active ? '✓ ' : ''}{item}</Text>
            </Pressable>;
          })}</View>
          <View style={styles.sectionLabelRow}><Text style={styles.label}>Hobbies</Text><Text style={styles.countBadge}>{hobbies.length} of 3 chosen</Text></View>
          <View style={styles.chips}>{hobbyOptions.map((item) => {
            const active = hobbies.includes(item);
            return <Pressable key={item} onPress={() => toggleHobby(item)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{active ? '✓ ' : ''}{item}</Text>
            </Pressable>;
          })}</View>
        </>}

        {step === 4 && <>
          <View style={styles.sectionLabelRow}><Text style={styles.label}>A little about you</Text><Text style={styles.charCount}>{bio.length}/500</Text></View>
          <TextInput value={bio} onChangeText={setBio} placeholder="Share what makes a great weekend, your favorite coffee order, or a fun fact…" placeholderTextColor="#A8A1A9" style={[styles.input, styles.multiline]} maxLength={500} multiline />
          <View style={styles.promptCard}>
            <View style={styles.promptHeader}>
              <Text style={styles.promptLabel}>Profile prompt (optional)</Text>
              <Pressable style={styles.promptSelect} onPress={() => setShowPromptOptions((visible) => !visible)}>
                <Text numberOfLines={1} style={styles.promptSelectText}>{promptQuestion || 'Choose a prompt'}</Text>
                <Ionicons name={showPromptOptions ? 'chevron-up' : 'chevron-down'} size={18} color="#1F1216" />
              </Pressable>
            </View>
            {showPromptOptions && <View style={styles.promptOptions}>{PROFILE_PROMPT_OPTIONS.map((item) => <Pressable key={item} onPress={() => {
              setPromptQuestion(item);
              setShowPromptOptions(false);
            }} style={styles.promptOption}><Text style={styles.promptOptionText}>{item}</Text></Pressable>)}<Pressable onPress={() => {
              setPromptQuestion('');
              setPromptAnswer('');
              setShowPromptOptions(false);
            }} style={styles.promptOption}><Text style={styles.promptOptionText}>Remove prompt</Text></Pressable></View>}
            <TextInput value={promptAnswer} onChangeText={setPromptAnswer} placeholder="Write a thoughtful answer…" placeholderTextColor="#A8A1A9" style={styles.promptAnswer} maxLength={250} />
          </View>
          <View style={styles.tipCard}>
            <Text style={styles.tipTitle}>Profile privacy</Text>
            <Text style={styles.tipText}>You can update your profile details and photos anytime from your Profile tab.</Text>
          </View>
        </>}
      </ScrollView>
      <View style={styles.footer}><PrimaryButton title={stepMeta[2]} loading={busy} onPress={nextStep} style={styles.finish} /></View>
      <Modal visible={birthdayPickerOpen} transparent animationType="slide" onRequestClose={() => setBirthdayPickerOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setBirthdayPickerOpen(false)} accessibilityLabel="Close birthday picker" />
          <View style={[styles.sheet, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Your birthday</Text>
            <Text style={styles.sheetSubtitle}>Only your age appears on your profile.</Text>
            <View style={styles.datePickerColumns}>
              <DatePickerColumn label="Month" value={monthNames[birthdayDraft.month - 1]} onPrevious={() => changeBirthdayPart('month', -1)} onNext={() => changeBirthdayPart('month', 1)} />
              <DatePickerColumn label="Day" value={birthdayDraft.day} onPrevious={() => changeBirthdayPart('day', -1)} onNext={() => changeBirthdayPart('day', 1)} />
              <DatePickerColumn label="Year" value={birthdayDraft.year} onPrevious={() => changeBirthdayPart('year', -1)} onNext={() => changeBirthdayPart('year', 1)} />
            </View>
            <Text style={styles.agePreview}>{getAge(`${birthdayDraft.year}-${String(birthdayDraft.month).padStart(2, '0')}-${String(birthdayDraft.day).padStart(2, '0')}`)} years old</Text>
            <PrimaryButton title="Confirm birthday" onPress={confirmBirthday} style={styles.sheetButton} />
          </View>
        </View>
      </Modal>
      <Modal visible={genderPickerOpen} transparent animationType="slide" onRequestClose={() => setGenderPickerOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setGenderPickerOpen(false)} accessibilityLabel="Close gender picker" />
          <View style={[styles.sheet, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select gender</Text>
            <Text style={styles.sheetSubtitle}>Choose how you’d like to be represented.</Text>
            <View style={styles.genderOptions}>{['Trans man', 'Trans woman', 'Genderfluid', 'Prefer not to say'].map((item) => <Pressable key={item} onPress={() => {
              setGender(item);
              setGenderPickerOpen(false);
            }} style={styles.genderOption}><Text style={styles.genderOptionText}>{item}</Text><Ionicons name="chevron-forward" size={17} color="#A3969C" /></Pressable>)}</View>
          </View>
        </View>
      </Modal>
      <Modal visible={previewOpen} transparent animationType="slide" onRequestClose={() => setPreviewOpen(false)}>
        <View style={styles.previewBackdrop}>
          <View style={[styles.previewCard, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
            <View style={styles.previewBrand}><DateMateBrandHeader size={24} /></View>
            <Text style={styles.previewTitle}>You’re ready!</Text>
            <Text style={styles.previewSubtitle}>Here’s how your profile will appear in Discover.</Text>
            <View style={styles.discoverPreview}>
              {previewPhotoUri ? <Image source={{ uri: previewPhotoUri }} style={styles.discoverPreviewImage} resizeMode="cover" accessibilityLabel="Profile photo preview" /> : <View style={styles.previewFallback}><Ionicons name="person" size={54} color="#FFFFFF" /></View>}
              <LinearGradient colors={['transparent', 'transparent', 'rgba(22,27,38,0.88)']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFillObject} />
              <View style={styles.previewInfo}>
                <Text style={styles.previewName}>{displayName || 'Your name'}{calculatedAge ? `, ${calculatedAge}` : ''}</Text>
                <Text numberOfLines={2} style={styles.previewBio}>{location || 'Nearby'} · {intention || 'Open to meeting someone'}</Text>
              </View>
            </View>
            <View style={styles.previewActions}>
              <Pressable onPress={() => setPreviewOpen(false)} style={styles.previewBack}><Text style={styles.previewBackText}>Keep editing</Text></Pressable>
              <PrimaryButton title="Launch Discover" loading={busy} onPress={finish} style={styles.launchButton} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  </SafeAreaView>;
}

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function getBirthdayParts(value) {
  const [year, month, day] = String(value || '').split('-').map(Number);
  const fallbackYear = new Date().getFullYear() - 25;
  return {
    year: year || fallbackYear,
    month: month || 1,
    day: day || 1,
  };
}

function formatBirthday(value) {
  const [year, month, day] = value.split('-').map(Number);
  return `${monthNames[month - 1]} ${day}, ${year}`;
}

function DatePickerColumn({ label, value, onPrevious, onNext }) {
  return <View style={styles.datePickerColumn}>
    <Text style={styles.datePickerLabel}>{label}</Text>
    <Pressable onPress={onPrevious} style={styles.datePickerArrow}><Ionicons name="chevron-up" size={20} color="#7A6269" /></Pressable>
    <Text numberOfLines={1} style={styles.datePickerValue}>{value}</Text>
    <Pressable onPress={onNext} style={styles.datePickerArrow}><Ionicons name="chevron-down" size={20} color="#7A6269" /></Pressable>
  </View>;
}

function Field({ label, ...props }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} style={styles.input} placeholderTextColor="#A8A1A9" />
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  screen: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 18 },
  headerRow: { height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 1 },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  headerSpacer: { width: 40 },
  stepText: { color: '#FF2465', fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  progressTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#FFE3EC' },
  progressActive: { backgroundColor: '#FF2465' },
  title: { color: '#1F1216', fontSize: 28, lineHeight: 34, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold' },
  subtitle: { color: '#7A6269', fontSize: 13, lineHeight: 19, marginTop: 2, marginBottom: 13 },
  field: { marginBottom: 12 },
  fieldHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ageHint: { color: '#A62C4B', fontSize: 11, fontWeight: '700', backgroundColor: '#FFE3EC', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, marginBottom: 6 },
  dateInput: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', backgroundColor: '#FFF' },
  dateTextInput: { flex: 1, color: '#302A32', fontSize: 15 },
  label: { color: '#514A53', fontSize: 13, fontWeight: '800', marginBottom: 7, marginTop: 7 },
  input: { height: 48, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.08)', backgroundColor: '#FFF', paddingHorizontal: 14, color: '#302A32', fontSize: 15 },
  multiline: { height: 110, textAlignVertical: 'top', paddingTop: 13 },
  privacy: { color: '#9B949D', fontSize: 11, lineHeight: 16, marginTop: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, backgroundColor: '#FFF' },
  chipActive: { backgroundColor: '#FF2465', borderColor: '#FF2465' },
  chipText: { color: '#746E77', fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: '#FFF' },
  genderRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 8 },
  genderChip: { flex: 1, minWidth: '22%', height: 46, borderRadius: 15, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  photoGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  photoTile: { position: 'relative', width: '31.5%', aspectRatio: 0.72, borderRadius: 14, overflow: 'hidden', backgroundColor: '#F7DCE2' },
  photo: { width: '100%', height: '100%', resizeMode: 'cover' },
  removePhoto: { position: 'absolute', top: 7, right: 7, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(31,18,22,0.7)', alignItems: 'center', justifyContent: 'center' },
  addPhoto: { width: '31.5%', aspectRatio: 0.72, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#FFC4D5', backgroundColor: '#FFF7F9', alignItems: 'center', justifyContent: 'center', gap: 4 },
  addPhotoText: { color: '#FF2465', fontSize: 11, fontWeight: '700' },
  primaryBadge: { position: 'absolute', bottom: 7, left: 7, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 99, backgroundColor: 'rgba(31,18,22,0.72)' },
  primaryBadgeText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  tipCard: { ...CardSurface, marginTop: 13, borderRadius: 22, padding: 14 },
  tipTitle: { color: '#161B26', fontSize: 13, fontWeight: '800', marginBottom: 6 },
  tipText: { color: '#7A6269', fontSize: 12, lineHeight: 18 },
  sectionLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  countBadge: { color: '#16845D', fontSize: 11, fontWeight: '800', backgroundColor: '#D5F6E8', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  intentionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  intentionChip: { ...CardSurface, width: '48.5%', minHeight: 78, borderRadius: 22, padding: 11 },
  intentionChipActive: { backgroundColor: '#FF2465', borderColor: '#FF2465' },
  intentionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  intentionText: { flex: 1, color: '#514047', fontSize: 12, fontWeight: '800' },
  intentionDescription: { color: '#9B949D', fontSize: 11, lineHeight: 15, marginTop: 5 },
  intentionTextActive: { color: '#FFF' },
  charCount: { color: '#7A6269', fontSize: 11 },
  promptCard: { ...CardSurface, marginTop: 13, borderRadius: 22, padding: 13 },
  promptHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  promptLabel: { flex: 1, color: '#FF2465', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  promptSelect: { maxWidth: '63%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 12, backgroundColor: '#FAF6F6' },
  promptSelectText: { color: '#514047', fontSize: 12, fontWeight: '700' },
  promptOptions: { marginBottom: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: '#FAF6F6' },
  promptOption: { paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#F0E5E9' },
  promptOptionText: { color: '#514047', fontSize: 12 },
  promptAnswer: { minHeight: 48, borderRadius: 20, backgroundColor: '#FAF6F6', paddingHorizontal: 12, paddingVertical: 10, color: '#514047', fontSize: 13 },
  footer: { paddingHorizontal: 18, paddingTop: 7, paddingBottom: 10, backgroundColor: '#FAF6F6' },
  finish: { marginTop: 0 },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.46)' },
  sheet: { paddingHorizontal: 23, paddingTop: 12, paddingBottom: 28, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: '#FFFFFF' },
  sheetHandle: { width: 38, height: 4, borderRadius: 99, backgroundColor: '#E8DDE1', alignSelf: 'center', marginBottom: 18 },
  sheetTitle: { color: '#161B26', fontSize: 23, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold' },
  sheetSubtitle: { color: '#7A6269', fontSize: 13, lineHeight: 19, marginTop: 4 },
  datePickerColumns: { flexDirection: 'row', gap: 9, marginTop: 20 },
  datePickerColumn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 16, backgroundColor: '#FAF6F6' },
  datePickerLabel: { color: '#7A6269', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  datePickerArrow: { width: 42, height: 36, alignItems: 'center', justifyContent: 'center' },
  datePickerValue: { maxWidth: '100%', color: '#161B26', fontSize: 15, fontWeight: '800', paddingHorizontal: 4 },
  agePreview: { color: '#A62C4B', textAlign: 'center', fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 12 },
  sheetButton: { marginTop: 4 },
  genderOptions: { marginTop: 14, borderRadius: 16, backgroundColor: '#FAF6F6', overflow: 'hidden' },
  genderOption: { minHeight: 50, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F2E7E9' },
  genderOptionText: { color: '#161B26', fontSize: 14, fontWeight: '600' },
  previewBackdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(22,27,38,0.48)' },
  previewCard: { width: '100%', maxWidth: 420, padding: 20, paddingBottom: 28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FFFFFF' },
  previewBrand: { alignItems: 'center', marginBottom: 10 },
  previewTitle: { color: '#161B26', fontSize: 26, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold', textAlign: 'center' },
  previewSubtitle: { color: '#7A6269', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 3, marginBottom: 14 },
  discoverPreview: { height: 265, borderRadius: 20, overflow: 'hidden', position: 'relative', backgroundColor: '#FF2465' },
  discoverPreviewImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  previewFallback: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FF2465' },
  previewInfo: { position: 'absolute', left: 14, right: 14, bottom: 13 },
  previewName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  previewBio: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 4 },
  previewActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  previewBack: { height: 48, paddingHorizontal: 15, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF6F6' },
  previewBackText: { color: '#7A6269', fontSize: 12, fontWeight: '700' },
  launchButton: { flex: 1, marginTop: 0 },
});
