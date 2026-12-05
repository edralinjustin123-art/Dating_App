import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Modal, PanResponder, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { Image as ExpoImage } from 'expo-image';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardSurface } from '../../constants/theme';
import { getBlurhashAverageLuminance, isBrightPhoto } from '../../lib/photo-luminance.mjs';
import { api, hasApiConfiguration } from '../../lib/api';
import { requireSupabase } from '../../lib/supabase';
import EmptyState from '../../components/ui/EmptyState';
import { DateMateBrandHeader } from '../../components/ui/DateMateBrand';
import { useAuth } from '../../hooks/use-auth';
import { subscribeToDiscoverProfiles } from '../../services/discovery';
import { getProfilePhotoUrl } from '../../services/storage';

const intentionOptions = ['Long-term relationship', 'Life partner', 'Something casual', 'New friends'];
const PAGE_SIZE = 20;
const waveformHeights = [38, 72, 54, 92, 65, 84, 42, 95, 70, 50, 88, 60, 76, 45, 85, 62, 40, 78, 55, 35];
const photoLuminanceCache = new Map();

function getInitials(name) {
  const initials = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return initials || 'D';
}

async function getWebImageLuminance(uri) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not inspect the profile photo.');
  if (typeof globalThis.createImageBitmap !== 'function' || !globalThis.document) {
    throw new Error('Could not inspect the profile photo.');
  }
  const bitmap = await globalThis.createImageBitmap(await response.blob());
  try {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not inspect the profile photo.');
    context.drawImage(bitmap, 0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    const toLinear = (channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return (0.2126 * toLinear(red)) + (0.7152 * toLinear(green)) + (0.0722 * toLinear(blue));
  } finally {
    bitmap.close();
  }
}

async function getPhotoLuminance(photoKey, photoUrl) {
  if (!photoKey || !photoUrl) return null;
  if (photoLuminanceCache.has(photoKey)) return photoLuminanceCache.get(photoKey);
  const request = Platform.OS === 'web'
    ? getWebImageLuminance(photoUrl)
    : ExpoImage.generateBlurhashAsync(photoUrl, [1, 1]).then(getBlurhashAverageLuminance);
  photoLuminanceCache.set(photoKey, request);
  if (photoLuminanceCache.size > 100) {
    photoLuminanceCache.delete(photoLuminanceCache.keys().next().value);
  }
  try {
    return await request;
  } catch (error) {
    photoLuminanceCache.delete(photoKey);
    throw error;
  }
}

function getProfilePhotoSources(profile) {
  const primaryPath = profile?.profile_photo || profile?.profilePhotoPath;
  const candidates = [
    { uri: profile?.photoUrl || profile?.avatar_url, path: primaryPath },
    ...(profile?.photos || []).map((photo) => typeof photo === 'string'
      ? { uri: photo, path: /^https?:\/\//i.test(photo) ? null : photo }
      : { uri: photo?.photoUrl || photo?.url, path: photo?.path }),
  ].filter((source) => source.uri);
  const seen = new Set();
  return candidates.filter((source) => {
    const key = source.path || source.uri;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((source) => ({ ...source, key: source.path || source.uri }));
}

function getProfilePhotoUrls(profile) {
  return getProfilePhotoSources(profile).map((source) => source.uri);
}

function SwipeCard({ profile, onSwipe, onOpen, height }) {
  const [position] = useState(() => new Animated.ValueXY());
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photoTone, setPhotoTone] = useState({ key: null, isBright: false });
  const [failedPhotoKeys, setFailedPhotoKeys] = useState([]);
  const [photoUrlOverrides, setPhotoUrlOverrides] = useState({});
  const refreshAttempts = useRef(new Set());
  const blurTargetRef = useRef(null);
  const tags = [...new Set([...(profile.hobbies || []), ...(profile.interests || [])])].slice(0, 3);
  const photoSources = getProfilePhotoSources(profile);
  const availablePhotoSources = photoSources.filter((source) => !failedPhotoKeys.includes(source.key));
  const photoIndexSafe = Math.min(photoIndex, Math.max(availablePhotoSources.length - 1, 0));
  const photoSource = availablePhotoSources[photoIndexSafe];
  const photoUrl = photoSource ? photoUrlOverrides[photoSource.key] || photoSource.uri : null;
  const brightPhoto = photoTone.key === photoSource?.key && photoTone.isBright;
  useEffect(() => {
    let active = true;
    if (!photoUrl || !photoSource?.key) return () => { active = false; };
    getPhotoLuminance(photoSource.key, photoUrl)
      .then((luminance) => {
        if (active) setPhotoTone({ key: photoSource.key, isBright: isBrightPhoto(luminance) });
      })
      .catch((error) => {
        if (active) {
          setPhotoTone({ key: photoSource.key, isBright: false });
          console.warn('Could not determine profile photo luminance:', error.message);
        }
      });
    return () => { active = false; };
  }, [photoSource?.key, photoUrl]);
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderMove: Animated.event([null, { dx: position.x, dy: position.y }], { useNativeDriver: false }),
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dx) < 105) {
        Animated.spring(position, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
        return;
      }
      const direction = gesture.dx > 0 ? 'like' : 'pass';
      Animated.timing(position, { toValue: { x: gesture.dx > 0 ? 520 : -520, y: gesture.dy }, duration: 180, useNativeDriver: false })
        .start(async ({ finished }) => {
          if (!finished) return;
          if (!await onSwipe(direction, profile)) Animated.spring(position, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
        });
    },
  }), [onSwipe, position, profile]);

  const cardTransform = {
    transform: [
      { translateX: position.x },
      { translateY: position.y },
      { rotate: position.x.interpolate({ inputRange: [-240, 0, 240], outputRange: ['-12deg', '0deg', '12deg'] }) },
    ],
  };
  const likeOpacity = position.x.interpolate({ inputRange: [0, 100], outputRange: [0, 1], extrapolate: 'clamp' });
  const passOpacity = position.x.interpolate({ inputRange: [-100, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const blurProps = Platform.OS === 'android'
    ? { blurTarget: blurTargetRef, blurMethod: 'dimezisBlurViewSdk31Plus' }
    : {};
  const handlePhotoError = async () => {
    if (!photoSource) return;
    if (photoSource.path && !/^https?:\/\//i.test(photoSource.path) && !refreshAttempts.current.has(photoSource.key)) {
      refreshAttempts.current.add(photoSource.key);
      try {
        const freshUrl = await getProfilePhotoUrl(photoSource.path);
        if (freshUrl) {
          setPhotoUrlOverrides((current) => ({ ...current, [photoSource.key]: freshUrl }));
          return;
        }
      } catch {
        console.warn('Could not refresh a Discover profile photo URL.');
      }
    }
    setFailedPhotoKeys((current) => current.includes(photoSource.key) ? current : [...current, photoSource.key]);
    setPhotoIndex((current) => (current >= availablePhotoSources.length - 1 ? 0 : current));
  };

  return <Animated.View {...panResponder.panHandlers} style={[styles.card, { height }, cardTransform]}>
    <Pressable
      onPress={() => onOpen(photoUrl)}
      style={styles.cardTap}
      accessibilityRole="button"
      accessibilityLabel={`View ${profile.name}'s full profile`}
    >
      <BlurTargetView ref={blurTargetRef} style={styles.photoTarget} pointerEvents="none">
        {photoUrl
          ? Platform.OS === 'android'
            ? <Image source={{ uri: photoUrl }} style={styles.photo} resizeMode="cover" onError={handlePhotoError} />
            : <ExpoImage source={{ uri: photoUrl }} style={styles.photo} contentFit="cover" cachePolicy="disk" transition={160} onError={handlePhotoError} />
          : <View style={styles.photoPlaceholder}>
            <Ionicons name="person" size={76} color="#FFFFFF" />
            <Text style={styles.photoPlaceholderText}>{photoSources.length ? 'Photo unavailable' : 'No photo uploaded'}</Text>
          </View>}
        <LinearGradient
          colors={brightPhoto
            ? ['transparent', 'rgba(250, 246, 246, 0.42)', 'rgba(250, 246, 246, 0.94)']
            : ['transparent', 'rgba(22, 27, 38, 0.48)', 'rgba(22, 27, 38, 0.90)']}
          locations={[0, 0.45, 1]}
          style={styles.photoShade}
        />
      </BlurTargetView>
      <LinearGradient
        colors={brightPhoto
          ? ['rgba(250, 246, 246, 0.38)', 'transparent']
          : ['rgba(22, 27, 38, 0.45)', 'transparent']}
        style={styles.photoVignette}
        pointerEvents="none"
      />
      {profile.location ? <View style={[styles.locationBadge, brightPhoto && styles.locationBadgeBright]}>
        <Ionicons name="location-outline" size={11} color={brightPhoto ? '#1F1216' : '#FFF'} />
        <Text numberOfLines={1} style={[styles.locationBadgeText, brightPhoto && styles.locationBadgeTextBright]}>{profile.location}</Text>
      </View> : null}
      {availablePhotoSources.length > 1 && <View style={styles.photoProgress} pointerEvents="none">
      {availablePhotoSources.map((source, photoPosition) => <View key={source.key} style={[styles.photoProgressTrack, brightPhoto && styles.photoProgressTrackBright]}>
          <View style={[styles.photoProgressFill, brightPhoto && styles.photoProgressFillBright, photoPosition <= photoIndexSafe && styles.photoProgressActive]} />
        </View>)}
      </View>}
      {availablePhotoSources.length > 1 && <View style={styles.photoControls}>
        <Pressable onPress={() => setPhotoIndex((current) => (current - 1 + availablePhotoSources.length) % availablePhotoSources.length)} style={[styles.photoControl, brightPhoto && styles.photoControlBright]} accessibilityLabel="Previous photo"><Ionicons name="chevron-back" size={17} color={brightPhoto ? '#1F1216' : '#FFF'} /></Pressable>
        <Pressable onPress={() => setPhotoIndex((current) => (current + 1) % availablePhotoSources.length)} style={[styles.photoControl, brightPhoto && styles.photoControlBright]} accessibilityLabel="Next photo"><Ionicons name="chevron-forward" size={17} color={brightPhoto ? '#1F1216' : '#FFF'} /></Pressable>
      </View>}
      <View style={styles.cardInfo}>
        <Text style={[styles.name, brightPhoto && styles.nameBright]}>{profile.name}{profile.age ? `, ${profile.age}` : ''}</Text>
        {profile.bio || profile.description ? <Text style={[styles.bio, brightPhoto && styles.bioBright]} numberOfLines={2}>{profile.bio || profile.description}</Text> : null}
        {tags.length > 0 ? <View style={styles.tags}>{tags.map((tag) => <View style={styles.tag} key={tag}>
          <BlurView {...blurProps} intensity={34} tint={brightPhoto ? 'light' : 'dark'} style={StyleSheet.absoluteFillObject} pointerEvents="none" />
          <View style={[styles.tagContent, brightPhoto && styles.tagContentBright]}><View style={[styles.tagDot, brightPhoto && styles.tagDotBright]} /><Text style={[styles.tagText, brightPhoto && styles.tagTextBright]}>{tag}</Text></View>
        </View>)}</View> : null}
        {profile.intention ? <View style={[styles.intentionCard, brightPhoto && styles.intentionCardBright]}>
          <Text style={[styles.intentionLabel, brightPhoto && styles.intentionLabelBright]}>LOOKING FOR</Text>
          <Text style={[styles.intentionText, brightPhoto && styles.intentionTextBright]} numberOfLines={2}>{profile.intention}</Text>
        </View> : null}
      </View>
      <View style={styles.detailsButton} pointerEvents="none">
        <Ionicons name="chevron-up" size={15} color={brightPhoto ? '#1F1216' : '#FFF'} />
      </View>
    </Pressable>
    <Animated.View pointerEvents="none" style={[styles.stamp, styles.likeStamp, { opacity: likeOpacity }]}><Text style={styles.likeStampText}>LIKE</Text></Animated.View>
    <Animated.View pointerEvents="none" style={[styles.stamp, styles.passStamp, { opacity: passOpacity }]}><Text style={styles.passStampText}>PASS</Text></Animated.View>
  </Animated.View>;
}

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const { profile: ownProfile } = useAuth();
  const { width, height } = useWindowDimensions();
  const [profiles, setProfiles] = useState([]);
  const profilesRef = useRef(profiles);
  useEffect(() => { profilesRef.current = profiles; }, [profiles]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');
  const loadingMore = useRef(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [expandedProfile, setExpandedProfile] = useState(null);
  const [expandedPhotoIndex, setExpandedPhotoIndex] = useState(0);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(15);
  const [filters, setFilters] = useState({ minAge: '18', maxAge: '99', location: '', intention: '' });
  const [draft, setDraft] = useState(filters);
  const showFilters = () => {
    setDraft(filters);
    setFilterOpen(true);
  };
  const closeExpandedProfile = () => {
    setExpandedProfile(null);
    setExpandedPhotoIndex(0);
    setVoicePlaying(false);
    setVoiceSeconds(15);
  };
  const openExpandedProfile = (person, selectedPhoto = null) => {
    const photos = getProfilePhotoUrls(person).slice(0, 4);
    const selectedIndex = selectedPhoto ? photos.indexOf(selectedPhoto) : 0;
    setExpandedPhotoIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setExpandedProfile(person);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getDiscover({ ...filters, limit: PAGE_SIZE, offset: 0 });
      setProfiles(result.profiles);
      setIndex(0);
      setHasMore(result.profiles.length === PAGE_SIZE);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Profiles are unavailable right now.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const loadMore = useCallback(async () => {
    if (loadingMore.current || loading || !hasMore) return;
    loadingMore.current = true;
    try {
      const result = await api.getDiscover({ ...filters, limit: PAGE_SIZE, offset: profilesRef.current.length });
      setProfiles((current) => {
        const knownIds = new Set(current.map((profile) => profile.id));
        return [...current, ...result.profiles.filter((profile) => !knownIds.has(profile.id))];
      });
      setHasMore(result.profiles.length === PAGE_SIZE);
    } catch (requestError) {
      setError(requestError.message || 'More profiles are unavailable.');
    } finally {
      loadingMore.current = false;
    }
  }, [filters, hasMore, loading]);

  const refreshProfileFromRealtime = useCallback(async (payload) => {
    const changedId = payload.new?.id || payload.old?.id;
    if (!changedId) return;
    if (payload.eventType === 'DELETE') {
      setProfiles((current) => current.filter((profile) => profile.id !== changedId));
      return;
    }
    if (payload.eventType === 'UPDATE') {
      const previouslyLoaded = profilesRef.current.some((profile) => profile.id === changedId);
      if (!payload.new.discoverable || payload.new.account_status !== 'active' || !payload.new.birthday) {
        setProfiles((current) => current.filter((profile) => profile.id !== changedId));
        return;
      }
      if (previouslyLoaded) {
        try {
          const result = await api.getProfileById(changedId);
          if (result.profile) {
            setProfiles((current) => current.map((profile) => profile.id === changedId ? result.profile : profile));
          } else {
            setProfiles((current) => current.filter((profile) => profile.id !== changedId));
          }
        } catch (requestError) {
          setError(requestError.message || 'A profile update could not be loaded.');
        }
        return;
      }
    }

    try {
      const result = await api.getDiscover({ ...filters, limit: PAGE_SIZE, offset: 0 });
      setProfiles((current) => {
        const latestById = new Map(result.profiles.map((profile) => [profile.id, profile]));
        const currentIds = new Set(current.map((profile) => profile.id));
        return [
          ...current.map((profile) => latestById.get(profile.id) || profile),
          ...result.profiles.filter((profile) => !currentIds.has(profile.id)),
        ];
      });
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'New profiles could not be loaded.');
    }
  }, [filters]);

  useEffect(() => {
    const channel = subscribeToDiscoverProfiles((payload) => {
      refreshProfileFromRealtime(payload);
    });
    return () => { requireSupabase().removeChannel(channel); };
  }, [refreshProfileFromRealtime]);
  useEffect(() => {
    let active = true;
    api.getPreferences().then(({ preferences }) => {
      if (!active || !preferences) return;
      const saved = {
        minAge: String(preferences.minAge ?? 18),
        maxAge: String(preferences.maxAge ?? 99),
        location: preferences.location || '',
        intention: preferences.intentions?.[0] || '',
      };
      setFilters(saved);
      setDraft(saved);
    }).catch((requestError) => {
      if (active && hasApiConfiguration()) Alert.alert('Preferences unavailable', requestError.message);
    });
    return () => { active = false; };
  }, []);

  const swipe = async (direction, target = profiles[index]) => {
    if (!target || busy) return false;
    const targetIndex = profiles.findIndex((profile) => profile.id === target.id);
    const isCurrentProfile = profiles[index]?.id === target.id;
    setBusy(true);
    try {
      const result = await api.swipe(target.id, direction);
      if (isCurrentProfile) {
        setIndex((value) => value + 1);
      } else {
        setProfiles((currentProfiles) => currentProfiles.filter((profile) => profile.id !== target.id));
        if (targetIndex >= 0 && targetIndex < index) setIndex((value) => Math.max(0, value - 1));
      }
      if (result.match) router.push({ pathname: '/match', params: {
        id: result.match.id,
        conversationId: result.match.conversationId,
        name: target.name,
        photo: target.photoUrl || '',
        userId: target.id,
        myName: ownProfile?.display_name || '',
        myPhoto: ownProfile?.photoUrl || '',
      } });
      if (hasMore && Math.max(index, targetIndex) + 1 >= profiles.length - 5) loadMore();
      return true;
    } catch (requestError) {
      Alert.alert('Could not save your choice', requestError.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    try {
      const result = await api.undoSwipe();
      if (result.undone) await load();
      else Alert.alert('Nothing to undo', 'Your last choice could not be undone. Matches are kept safe once created.');
    } catch (requestError) {
      Alert.alert('Undo unavailable', requestError.message);
    }
  };

  const applyFilters = async () => {
    const minAge = Number(draft.minAge);
    const maxAge = Number(draft.maxAge);
    if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 18 || maxAge < minAge || maxAge > 99) {
      Alert.alert('Check your preferences', 'Choose an age range between 18 and 99.');
      return;
    }
    const saved = { minAge: String(minAge), maxAge: String(maxAge), location: draft.location.trim(), intention: draft.intention };
    try {
      await api.savePreferences({
        minAge,
        maxAge,
        location: saved.location || null,
        intentions: saved.intention ? [saved.intention] : [],
      });
      setFilters(saved);
      setFilterOpen(false);
    } catch (requestError) {
      Alert.alert('Preferences not saved', requestError.message);
    }
  };

  const current = profiles[index];
  const topPicks = profiles.slice(0, 3);
  const cardHeight = Math.min(500, width * 1.15, height * 0.48);
  const expandedPhotos = getProfilePhotoUrls(expandedProfile).slice(0, 4);
  const activeExpandedPhoto = expandedPhotos[expandedPhotoIndex] || expandedPhotos[0];
  const sharedInterests = expandedProfile
    ? [...new Set([...(expandedProfile.interests || []), ...(expandedProfile.hobbies || [])])]
      .filter((interest) => [...(ownProfile?.interests || []), ...(ownProfile?.hobbies || [])].includes(interest))
    : [];
  const profilePrompts = expandedProfile ? [
    { question: expandedProfile.profile_prompt_question, answer: expandedProfile.profile_prompt_answer },
  ].filter((prompt) => prompt.question && prompt.answer) : [];

  useEffect(() => {
    if (!voicePlaying) return undefined;
    const timer = setInterval(() => {
      setVoiceSeconds((seconds) => {
        if (seconds <= 1) {
          setVoicePlaying(false);
          return 15;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [voicePlaying]);

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.page}>
    <View style={styles.discoverHeader}>
      <DateMateBrandHeader size={30} />
      <Pressable style={styles.headerFilter} onPress={showFilters} accessibilityLabel="Open discovery filters"><Ionicons name="options-outline" size={21} color="#161B26" /></Pressable>
    </View>
    {topPicks.length > 0 && <View style={styles.topPicksSection}>
      <View style={styles.topPicksHeading}><Text style={styles.topPicksTitle}>Daily Top Picks</Text><Text style={styles.topPicksSubtitle}>A few profiles to start with</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topPicksRow}>
        {topPicks.map((person, pickIndex) => {
          const photo = getProfilePhotoUrls(person)[0];
          return <Pressable key={person.id} style={styles.topPick} onPress={() => {
            openExpandedProfile(person, photo);
          }}>
            {photo ? <Image source={{ uri: photo }} style={styles.topPickPhoto} /> : <LinearGradient colors={['#FF5486', '#B31242']} style={styles.topPickFallback}><Text style={styles.topPickInitial}>{getInitials(person.name)}</Text></LinearGradient>}
            <View style={styles.topPickCopy}><Text numberOfLines={1} style={styles.topPickName}>{person.name}{person.age ? `, ${person.age}` : ''}</Text><Text style={styles.topPickHint}>{pickIndex === 0 ? 'Top pick' : 'For you'}</Text></View>
          </Pressable>;
        })}
      </ScrollView>
    </View>}
      <ScrollView style={styles.filterScroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
        <Pressable style={styles.filterChip} onPress={showFilters}><Ionicons name="location-outline" size={18} color="#A62C4B" /><Text numberOfLines={1} style={styles.filterChipText}>{filters.location || 'Location'}</Text></Pressable>
        <Pressable style={styles.filterChip} onPress={showFilters}><Ionicons name="options-outline" size={18} color="#A62C4B" /><Text numberOfLines={1} style={styles.filterChipText}>{filters.minAge}–{filters.maxAge}</Text></Pressable>
        <Pressable style={styles.filterChip} onPress={showFilters}><Ionicons name="heart-outline" size={18} color="#A62C4B" /><Text numberOfLines={1} style={styles.filterChipText}>{filters.intention || 'Intentions'}</Text></Pressable>
      </ScrollView>
      <View style={styles.cardWrap}>
        {loading ? <View style={styles.empty}><ActivityIndicator color="#E83E67" /></View>
          : error ? <EmptyState icon="cloud-offline-outline" title="Discover unavailable" message={error} actionLabel="Try again" onAction={load} busy={loading} />
            : current ? <SwipeCard key={current.id} profile={current} onSwipe={swipe} onOpen={(photo) => openExpandedProfile(current, photo)} height={cardHeight} />
              : hasApiConfiguration()
                ? <View style={styles.emptyState}>
                  <View style={styles.emptyHeart}><Ionicons name="heart" size={20} color="#FF2465" /></View>
                  <Text style={styles.emptyTitle}>{index > 0 ? 'You’ve seen everyone nearby' : 'No profiles to show'}</Text>
                  <Text style={styles.emptyMessage}>Adjust your filters or reset passed profiles to keep exploring.</Text>
                  <Pressable style={styles.resetButton} onPress={async () => {
                    setBusy(true);
                    try {
                      await api.resetDiscoveryStack();
                      await load();
                    } catch (requestError) {
                      Alert.alert('Could not reset your stack', requestError.message);
                    } finally {
                      setBusy(false);
                    }
                  }} disabled={busy}>
                    <Text style={styles.resetButtonText}>{busy ? 'Resetting…' : 'Reset Stack'}</Text>
                  </Pressable>
                </View>
                : <EmptyState icon="cloud-offline-outline" title="Connect Supabase" message="Add Supabase keys to .env." />}
      </View>
      <View style={styles.actions}>
        <Pressable style={styles.undo} onPress={undo} accessibilityLabel="Undo last pass"><Ionicons name="arrow-undo" size={23} color="#C49439" /></Pressable>
        <Pressable style={styles.pass} disabled={!current || busy} onPress={() => swipe('pass')} accessibilityLabel="Pass"><Ionicons name="close" size={34} color="#817B83" /></Pressable>
        <Pressable style={styles.like} disabled={!current || busy} onPress={() => swipe('like')} accessibilityLabel="Like"><Ionicons name="heart" size={33} color="#FFF" /></Pressable>
      </View>
    </View>
    <Modal visible={Boolean(expandedProfile)} transparent animationType="slide" onRequestClose={closeExpandedProfile}>
    <View style={styles.sheetBackdrop}>
      <Pressable style={StyleSheet.absoluteFillObject} onPress={closeExpandedProfile} accessibilityLabel="Close profile details" />
      {expandedProfile && <View style={[styles.profileSheet, { paddingBottom: Math.max(24, insets.bottom + 14) }]}>
        <View style={styles.profileSheetHeader}>
          <View><Text style={styles.sheetName}>{expandedProfile.name}{expandedProfile.age ? `, ${expandedProfile.age}` : ''}</Text><Text style={styles.sheetLocation}>{expandedProfile.location || 'Nearby'}</Text></View>
          <Pressable onPress={closeExpandedProfile} style={styles.sheetClose} accessibilityLabel="Close profile"><Ionicons name="close" size={21} color="#161B26" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.profileSheetContent} showsVerticalScrollIndicator={false}>
          <View style={styles.expandedPhoto}>
            {activeExpandedPhoto
              ? <Image source={{ uri: activeExpandedPhoto }} style={styles.expandedHeroImage} resizeMode="cover" />
              : <LinearGradient colors={['#FF5486', '#B31242']} style={StyleSheet.absoluteFillObject}><View style={styles.expandedFallback}><Text style={styles.expandedInitial}>{expandedProfile.name?.[0]?.toUpperCase() || 'D'}</Text></View></LinearGradient>}
            <LinearGradient colors={['transparent', 'rgba(22,27,38,0.82)']} style={StyleSheet.absoluteFillObject} />
            <View style={styles.expandedPhotoInfo}><Text style={styles.expandedIntention}>{expandedProfile.intention || 'Open to meeting someone'}</Text>{expandedProfile.bio ? <Text style={styles.expandedBio} numberOfLines={3}>{expandedProfile.bio}</Text> : null}</View>
          </View>
          {expandedPhotos.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.expandedGallery}>
            {expandedPhotos.map((url, photoPosition) => <Pressable key={`${url}-${photoPosition}`} onPress={() => setExpandedPhotoIndex(photoPosition)} style={[styles.expandedThumb, photoPosition === expandedPhotoIndex && styles.expandedThumbSelected]} accessibilityLabel={`Show profile photo ${photoPosition + 1}`}>
              <Image source={{ uri: url }} style={styles.expandedThumbImage} resizeMode="cover" />
            </Pressable>)}
          </ScrollView>}
          {sharedInterests.length > 0 && <View style={styles.detailCard}>
            <Text style={styles.detailEyebrow}>IN COMMON</Text><View style={styles.detailTags}>{sharedInterests.map((item) => <Text key={item} style={styles.sharedTag}>{item}</Text>)}</View>
          </View>}
          {expandedProfile.bio ? <View style={styles.detailCard}><Text style={styles.detailEyebrow}>ABOUT {expandedProfile.name?.toUpperCase()}</Text><Text style={styles.detailBody}>{expandedProfile.bio}</Text></View> : null}
          {profilePrompts.map((prompt) => <View key={prompt.question} style={styles.detailCard}>
            <Text style={styles.detailEyebrow}>{prompt.question}</Text><Text style={styles.promptAnswer}>“{prompt.answer}”</Text>
            <Pressable onPress={async () => {
              const person = expandedProfile;
              closeExpandedProfile();
              if (await swipe('like', person)) Alert.alert('Prompt reply', 'Like sent. You can reply in chat once you match.');
            }} style={styles.replyButton}><Ionicons name="chatbubble-ellipses-outline" size={16} color="#FF2465" /><Text style={styles.replyButtonText}>Reply to prompt</Text></Pressable>
          </View>)}
          {expandedProfile.profile_prompt_answer && <View style={styles.voiceCard}>
            <View style={styles.voiceHeading}><Text style={styles.detailEyebrow}>VOICE PROMPT PREVIEW · 0:{String(voiceSeconds).padStart(2, '0')}</Text><Text style={styles.voiceNote}>Visual preview</Text></View>
            <View style={styles.waveformRow}>
              <Pressable onPress={() => setVoicePlaying((playing) => !playing)} style={styles.voicePlay} accessibilityLabel={voicePlaying ? 'Pause voice prompt preview' : 'Play voice prompt preview'}>
                <Ionicons name={voicePlaying ? 'pause' : 'play'} size={18} color="#FFFFFF" />
              </Pressable>
              <View style={styles.waveform}>{waveformHeights.map((bar, barIndex) => <View key={barIndex} style={[styles.waveBar, { height: `${bar}%` }, voicePlaying && styles.waveBarActive]} />)}</View>
            </View>
            <Text style={styles.voiceTranscript}>“{expandedProfile.profile_prompt_answer}”</Text>
          </View>}
        </ScrollView>
        <View style={styles.sheetActions}>
          <Pressable onPress={() => { const person = expandedProfile; closeExpandedProfile(); swipe('pass', person); }} style={styles.sheetPass} accessibilityLabel="Pass"><Ionicons name="close" size={24} color="#7A6269" /></Pressable>
          <Pressable onPress={() => { const person = expandedProfile; closeExpandedProfile(); swipe('like', person); }} style={styles.sheetLike} disabled={busy}><Ionicons name="heart" size={20} color="#FFFFFF" /><Text style={styles.sheetLikeText}>Like {expandedProfile.name}</Text></Pressable>
        </View>
      </View>}
    </View>
    </Modal>
    <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
      <View style={styles.backdrop}><View style={[styles.modal, { paddingBottom: Math.max(24, insets.bottom + 14) }]}>
        <View style={styles.modalHeader}><Text style={styles.modalTitle}>Preferences</Text><Pressable onPress={() => setFilterOpen(false)}><Ionicons name="close" size={27} color="#6D666E" /></Pressable></View>
        <Text style={styles.filterLabel}>Age</Text>
        <View style={styles.ageRange}>
          <TextInput style={styles.ageInput} value={draft.minAge} keyboardType="number-pad" onChangeText={(value) => setDraft({ ...draft, minAge: value.replace(/\D/g, '') })} />
          <Text style={styles.to}>to</Text>
          <TextInput style={styles.ageInput} value={draft.maxAge} keyboardType="number-pad" onChangeText={(value) => setDraft({ ...draft, maxAge: value.replace(/\D/g, '') })} />
          <Text style={styles.years}>years</Text>
        </View>
        <Text style={styles.filterLabel}>Location</Text>
        <TextInput style={styles.locationInput} value={draft.location} onChangeText={(location) => setDraft({ ...draft, location })} placeholder="Any location" placeholderTextColor="#A8A1A9" />
        <Text style={styles.filterLabel}>Intentions</Text>
        <View style={styles.intentionList}>{intentionOptions.map((item) => <Pressable key={item} onPress={() => setDraft({ ...draft, intention: draft.intention === item ? '' : item })} style={[styles.intentChip, draft.intention === item && styles.intentOn]}>
          <Text style={[styles.intentText, draft.intention === item && styles.intentTextOn]}>{item}</Text>
        </Pressable>)}</View>
        <Pressable style={styles.apply} onPress={applyFilters}><Text style={styles.applyText}>Apply</Text></Pressable>
      </View></View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF6F6' },
  page: { flex: 1, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 7 },
  discoverHeader: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  headerFilter: { ...CardSurface, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  topPicksSection: { marginBottom: 4 },
  topPicksHeading: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 7 },
  topPicksTitle: { color: '#161B26', fontSize: 14, fontWeight: '800' },
  topPicksSubtitle: { color: '#7A6269', fontSize: 10 },
  topPicksRow: { gap: 8, paddingBottom: 2 },
  topPick: { ...CardSurface, minWidth: 148, maxWidth: 178, height: 53, padding: 6, paddingRight: 10, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  topPickPhoto: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#FFE3EC' },
  topPickFallback: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  topPickInitial: { color: '#FFFFFF', fontFamily: 'PlayfairDisplay_700Bold', fontSize: 17, fontWeight: '700' },
  topPickCopy: { flex: 1 },
  topPickName: { color: '#161B26', fontSize: 11, fontWeight: '800' },
  topPickHint: { color: '#FF2465', fontSize: 10, fontWeight: '700', marginTop: 2 },
  filterScroll: { height: 48, flexGrow: 0 },
  filterChips: { alignItems: 'center', gap: 8 },
  filterChip: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#F7DCE2' },
  filterChipText: { maxWidth: 125, color: '#8A1F3B', fontSize: 13, fontWeight: '700' },
  cardWrap: { flex: 1, minHeight: 300, justifyContent: 'center' },
  card: { ...CardSurface, width: '100%', borderRadius: 25, overflow: 'hidden', backgroundColor: '#F7DCE2' },
  cardTap: { flex: 1, position: 'relative' },
  photoTarget: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  photo: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  photoPlaceholder: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#161B26' },
  photoPlaceholderText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  photoShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '58%' },
  photoVignette: { position: 'absolute', left: 0, right: 0, top: 0, height: '24%' },
  photoProgress: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', gap: 4 },
  photoProgressTrack: { flex: 1, height: 3, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.38)', overflow: 'hidden' },
  photoProgressTrackBright: { backgroundColor: 'rgba(31,18,22,0.22)' },
  photoProgressFill: { width: 0, height: '100%', backgroundColor: '#FFFFFF' },
  photoProgressFillBright: { backgroundColor: '#1F1216' },
  photoProgressActive: { width: '100%' },
  photoControls: { position: 'absolute', left: 0, right: 0, top: '44%', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 9 },
  photoControl: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(22,27,38,0.42)', alignItems: 'center', justifyContent: 'center' },
  photoControlBright: { backgroundColor: 'rgba(255,255,255,0.82)' },
  locationBadge: { position: 'absolute', top: 15, left: 14, maxWidth: '80%', minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 99, backgroundColor: 'rgba(40,22,32,0.55)' },
  locationBadgeBright: { backgroundColor: 'rgba(255,255,255,0.84)' },
  locationBadgeText: { color: '#FFF', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  locationBadgeTextBright: { color: '#1F1216' },
  cardInfo: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 48, paddingBottom: 40 },
  name: { color: '#FFF', fontSize: 25, lineHeight: 30, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  nameBright: { color: '#1F1216', textShadowColor: 'rgba(255,255,255,0.55)' },
  bio: { color: 'rgba(255,255,255,0.96)', fontSize: 15, lineHeight: 21, marginTop: 8, textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  bioBright: { color: 'rgba(31,18,22,0.9)', textShadowColor: 'rgba(255,255,255,0.55)' },
  tags: { flexDirection: 'row', gap: 7, marginTop: 8, flexWrap: 'wrap' },
  tag: { position: 'relative', overflow: 'hidden', borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(22,27,38,0.48)' },
  tagContent: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  tagContentBright: { backgroundColor: 'rgba(255,255,255,0.72)' },
  tagDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.95)' },
  tagDotBright: { backgroundColor: '#FF2465' },
  tagText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  tagTextBright: { color: '#1F1216' },
  intentionCard: { marginTop: 9, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, overflow: 'hidden', backgroundColor: 'rgba(22,27,38,0.48)', borderWidth: 0, shadowColor: '#1F1216', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 3 },
  intentionCardBright: { backgroundColor: 'rgba(255,255,255,0.82)' },
  intentionLabel: { color: '#FFE0E9', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  intentionLabelBright: { color: '#A62C4B' },
  intentionText: { color: '#FFF', fontSize: 14, lineHeight: 19, marginTop: 3, fontWeight: '600' },
  intentionTextBright: { color: '#1F1216' },
  detailsButton: { position: 'absolute', right: 12, bottom: 12, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  stamp: { position: 'absolute', top: 28, borderWidth: 3, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4 },
  likeStamp: { left: 18, borderColor: '#8EE0B1', transform: [{ rotate: '-12deg' }] },
  passStamp: { right: 18, borderColor: '#FFA0AB', transform: [{ rotate: '12deg' }] },
  likeStampText: { color: '#8EE0B1', fontSize: 21, fontWeight: '900' },
  passStampText: { color: '#FFA0AB', fontSize: 21, fontWeight: '900' },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 25, backgroundColor: '#F7DCE2', borderRadius: 24 },
  emptyState: { ...CardSurface, alignItems: 'center', justifyContent: 'center', minHeight: 260, paddingHorizontal: 32, paddingVertical: 28, borderRadius: 22 },
  emptyHeart: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFE3EC', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { color: '#1F1216', fontFamily: 'PlayfairDisplay_700Bold', fontSize: 23, lineHeight: 30, fontWeight: '700', textAlign: 'center' },
  emptyMessage: { color: '#7A6269', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7 },
  resetButton: { ...CardSurface, marginTop: 17, minWidth: 128, height: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: '#FF2465', borderColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' },
  resetButtonText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  actions: { height: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  undo: { ...CardSurface, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pass: { ...CardSurface, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  like: { ...CardSurface, width: 64, height: 64, borderRadius: 32, backgroundColor: '#FF2465', borderColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(33,24,30,0.35)' },
  modal: { backgroundColor: '#FAF6F6', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 22, paddingBottom: 33 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  modalTitle: { color: '#302A32', fontSize: 20, fontWeight: '900' },
  filterLabel: { color: '#514A53', fontSize: 12, fontWeight: '800', marginTop: 15, marginBottom: 8 },
  ageRange: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  ageInput: { width: 76, height: 44, borderRadius: 13, backgroundColor: '#FFF4F7', borderWidth: 1, borderColor: '#F0E5E9', textAlign: 'center', color: '#302A32', fontWeight: '700' },
  to: { color: '#9B949D', fontSize: 12 },
  years: { color: '#8A8490', fontSize: 12 },
  locationInput: { height: 45, borderRadius: 13, backgroundColor: '#FFF4F7', borderWidth: 1, borderColor: '#F0E5E9', paddingHorizontal: 13, color: '#302A32', fontSize: 12 },
  intentionList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  intentChip: { borderRadius: 15, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FFF4F7', borderWidth: 1, borderColor: '#F0E5E9' },
  intentOn: { backgroundColor: '#E83E67', borderColor: '#E83E67' },
  intentText: { color: '#635D64', fontSize: 12, fontWeight: '700' },
  intentTextOn: { color: '#FFF' },
  apply: { height: 50, borderRadius: 999, backgroundColor: '#FF2465', alignItems: 'center', justifyContent: 'center', marginTop: 23 },
  applyText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.55)' },
  profileSheet: { height: '91%', backgroundColor: '#FAF6F6', borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' },
  profileSheetHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 19, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F2E7E9' },
  sheetName: { color: '#161B26', fontSize: 17, fontWeight: '800' },
  sheetLocation: { color: '#7A6269', fontSize: 11, marginTop: 3 },
  sheetClose: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FAF6F6', alignItems: 'center', justifyContent: 'center' },
  profileSheetContent: { padding: 15, paddingBottom: 18, gap: 11 },
  expandedPhoto: { height: 310, borderRadius: 22, overflow: 'hidden', position: 'relative', backgroundColor: '#FF2465' },
  expandedHeroImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  expandedFallback: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  expandedInitial: { color: '#FFFFFF', fontFamily: 'PlayfairDisplay_700Bold', fontSize: 76, fontStyle: 'italic' },
  expandedPhotoInfo: { position: 'absolute', left: 15, right: 15, bottom: 14 },
  expandedIntention: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  expandedBio: { color: 'rgba(255,255,255,0.92)', fontSize: 12, lineHeight: 18, marginTop: 4 },
  expandedGallery: { gap: 8 },
  expandedThumb: { width: 62, height: 78, borderRadius: 12, backgroundColor: '#FFE3EC', overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  expandedThumbSelected: { borderColor: '#FF2465' },
  expandedThumbImage: { width: '100%', height: '100%' },
  detailCard: { ...CardSurface, padding: 14, borderRadius: 22, gap: 8 },
  detailEyebrow: { color: '#FF2465', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  detailTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  sharedTag: { color: '#B31242', backgroundColor: '#FFE3EC', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, overflow: 'hidden', fontSize: 11, fontWeight: '700' },
  detailBody: { color: '#514047', fontSize: 14, lineHeight: 21 },
  promptAnswer: { color: '#161B26', fontFamily: 'PlayfairDisplay_700Bold', fontSize: 18, lineHeight: 25, fontWeight: '600' },
  replyButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: '#FFE3EC' },
  replyButtonText: { color: '#B31242', fontSize: 11, fontWeight: '800' },
  voiceCard: { ...CardSurface, padding: 14, borderRadius: 22, gap: 10 },
  voiceHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  voiceNote: { color: '#7A6269', fontSize: 9, fontWeight: '700' },
  waveformRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderRadius: 15, backgroundColor: '#FAF6F6' },
  voicePlay: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FF2465', alignItems: 'center', justifyContent: 'center' },
  waveform: { flex: 1, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3 },
  waveBar: { flex: 1, maxWidth: 5, borderRadius: 4, backgroundColor: '#FF2465', opacity: 0.58 },
  waveBarActive: { opacity: 1, transform: [{ scaleY: 1.18 }] },
  voiceTranscript: { color: '#7A6269', fontSize: 12, lineHeight: 18, fontStyle: 'italic' },
  sheetActions: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 18, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F2E7E9' },
  sheetPass: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FAF6F6', alignItems: 'center', justifyContent: 'center' },
  sheetLike: { flex: 1, height: 48, borderRadius: 999, backgroundColor: '#FF2465', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sheetLikeText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});


