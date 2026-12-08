import { getMyProfile, getProfile, saveMyProfile, deleteProfilePhoto, blockProfile } from '../services/profiles';
import { getDiscoverProfiles } from '../services/discovery';
import { getIncomingLikes, getIncomingLikesCount, getMatches, recordDecision, resetDiscoveryStack, undoLastDecision } from '../services/matching';
import { getConversations, getMessages, markConversationRead, sendMessage } from '../services/messaging';
import { signIn, signOut, signUp, requestPasswordReset } from '../services/auth';
import { isSupabaseConfigured, requireSupabase } from './supabase';
import { isProfileComplete } from './profile-utils';

function parseOptionalNumber(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function hasApiConfiguration() {
  return isSupabaseConfigured;
}

export async function restoreSession() {
  if (!isSupabaseConfigured) return false;
  const { data, error } = await requireSupabase().auth.getSession();
  if (error) throw error;
  return Boolean(data.session);
}

export async function clearSession() {
  if (isSupabaseConfigured) await signOut();
}

export async function refreshCurrentSession() {
  const { data, error } = await requireSupabase().auth.refreshSession();
  if (error) throw error;
  return data.session;
}

export const api = {
  login: async ({ email, password }) => {
    const result = await signIn(email, password);
    const profile = await getMyProfile();
    return {
      user: result.user,
      session: result.session,
      accessToken: result.session?.access_token,
      profileComplete: isProfileComplete(profile),
    };
  },
  register: async ({ name, username, email, password }) => {
    const result = await signUp({ name, username, email, password });
    const profile = result.session ? await getMyProfile() : null;
    return {
      user: result.user,
      session: result.session,
      accessToken: result.session?.access_token,
      profileComplete: isProfileComplete(profile),
    };
  },
  logout: signOut,
  forgotPassword: async (email, redirectTo) => {
    await requestPasswordReset(email, redirectTo);
    return { message: 'If that account exists, a password reset email has been sent.' };
  },
  saveProfile: async (profile) => ({ profile: await saveMyProfile(profile) }),
  getProfile: async () => ({ profile: await getMyProfile() }),
  getProfileById: async (profileId) => ({ profile: await getProfile(profileId) }),
  getPhotos: async () => ({ photos: (await getMyProfile())?.photos || [] }),
  deletePhoto: async (path) => deleteProfilePhoto(path),
  getDiscover: async (filters = {}) => ({
    profiles: await getDiscoverProfiles({
      minAge: parseOptionalNumber(filters.minAge),
      maxAge: parseOptionalNumber(filters.maxAge),
      limit: Number(filters.limit) || 20,
      offset: Number(filters.offset) || 0,
      location: filters.location,
      intention: filters.intention,
    }),
  }),
  swipe: async (profileId, direction) => recordDecision(profileId, direction === 'like' ? 'like' : 'pass'),
  undoSwipe: undoLastDecision,
  resetDiscoveryStack,
  getLikes: async () => ({ likes: await getIncomingLikes() }),
  getLikesCount: async () => ({ count: await getIncomingLikesCount() }),
  getMatches: async () => ({ matches: await getMatches() }),
  unmatch: async (matchId) => {
    const { error } = await requireSupabase().rpc('end_match', { p_match_id: matchId });
    if (error) throw error;
  },
  getConversations: async () => ({ conversations: await getConversations() }),
  getMessages: async (conversationId) => ({ messages: await getMessages(conversationId) }),
  markRead: markConversationRead,
  sendMessage: sendMessage,
  getPreferences: async () => {
    const client = requireSupabase();
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    const { data, error } = await client.from('discovery_preferences').select('*')
      .eq('user_id', userData.user.id).maybeSingle();
    if (error) throw error;
    return {
      preferences: data ? {
        minAge: data.min_age,
        maxAge: data.max_age,
        maxDistance: data.max_distance,
        location: data.location,
        intentions: data.intentions,
      } : null,
    };
  },
  savePreferences: async ({ minAge = 18, maxAge = 99, maxDistance = 100, location = null, intentions = [] }) => {
    const client = requireSupabase();
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    const { error } = await client.from('discovery_preferences').upsert({
      user_id: userData.user.id,
      min_age: minAge,
      max_age: maxAge,
      max_distance: maxDistance,
      location,
      intentions,
    });
    if (error) throw error;
  },
  block: (profileId) => blockProfile(profileId),
  unblock: async (profileId) => {
    const client = requireSupabase();
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    const { error } = await client.from('blocks').delete()
      .eq('blocker_id', userData.user.id).eq('blocked_id', profileId);
    if (error) throw error;
  },
};
