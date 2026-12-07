import { requireSupabase } from '../lib/supabase';
import { normalizeProfile } from '../lib/profile-utils';
import { deleteProfilePhotoFile, getProfilePhotoUrl, uploadProfilePhotoFile, withTimeout } from './storage';

export async function hydrateProfile(row) {
  if (!row) return null;
  const profile = normalizeProfile(row, await getProfilePhotoUrl(row.profile_photo));
  profile.profilePhotoPath = row.profile_photo;
  profile.photos = await Promise.all((row.photos || []).map(async (path) => ({
    id: path,
    path,
    photoUrl: await getProfilePhotoUrl(path),
  })));
  return profile;
}

export async function getMyProfile() {
  const client = requireSupabase();
  const { data: userResult, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!userResult.user) return null;
  const { data, error } = await client.rpc('get_my_profile');
  if (error) throw error;
  return hydrateProfile(data?.[0] || null);
}

export async function saveMyProfile(profile) {
  const client = requireSupabase();
  const { data: userResult, error: userError } = await withTimeout(client.auth.getUser(), 'Authentication check');
  if (userError) throw userError;
  if (!userResult.user) throw new Error('Sign in to save your profile.');

  const row = {
    ...(profile.username !== undefined ? { username: profile.username.trim().toLowerCase() || null } : {}),
    ...(profile.name !== undefined || profile.display_name !== undefined
      ? { display_name: (profile.display_name ?? profile.name)?.trim() || null }
      : {}),
    ...(profile.birthday !== undefined ? { birthday: profile.birthday || null } : {}),
    ...(profile.gender !== undefined ? { gender: profile.gender || null } : {}),
    ...(profile.bio !== undefined || profile.description !== undefined
      ? { bio: profile.bio ?? profile.description ?? null }
      : {}),
    ...(profile.intention !== undefined ? { intention: profile.intention || null } : {}),
    ...(profile.profile_prompt_question !== undefined ? { profile_prompt_question: profile.profile_prompt_question || null } : {}),
    ...(profile.profile_prompt_answer !== undefined ? { profile_prompt_answer: profile.profile_prompt_answer || null } : {}),
    ...(profile.interests !== undefined ? { interests: profile.interests } : {}),
    ...(profile.hobbies !== undefined ? { hobbies: profile.hobbies } : {}),
    ...(profile.location !== undefined ? { location: profile.location || null } : {}),
    ...(profile.profile_photo !== undefined ? { profile_photo: profile.profile_photo } : {}),
    ...(profile.profilePhotoPath !== undefined ? { profile_photo: profile.profilePhotoPath } : {}),
    ...(profile.photos !== undefined
      ? { photos: profile.photos.map((item) => (typeof item === 'string' ? item : item.path)) }
      : {}),
    ...(profile.discoverable !== undefined ? { discoverable: profile.discoverable } : {}),
  };
  const { data: updatedProfile, error } = await withTimeout(
    client.from('profiles').update(row).eq('id', userResult.user.id).select('id').maybeSingle(),
    'Profile save',
  );
  if (error) throw error;
  if (!updatedProfile) {
    throw new Error('No editable profile was found for this account. Sign out and back in, then try again.');
  }
  return withTimeout(getMyProfile(), 'Profile refresh');
}

export async function getProfile(profileId) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_public_profile', { p_profile_id: profileId });
  if (error) throw error;
  if (!data?.length) return null;
  return hydrateProfile(data[0]);
}

export async function uploadProfilePhoto(asset, slotIndex) {
  const client = requireSupabase();
  const { data: authData, error: authError } = await withTimeout(client.auth.getUser(), 'Authentication check');
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to upload a photo.');
  const { path } = await uploadProfilePhotoFile(client, authData.user.id, asset, slotIndex);

  let profile;
  try {
    profile = await withTimeout(getMyProfile(), 'Profile load');
  } catch (error) {
    let cleanupError;
    try {
      cleanupError = await withTimeout(deleteProfilePhotoFile(client, path), 'Photo cleanup');
    } catch (cleanupRequestError) {
      cleanupError = cleanupRequestError;
    }
    if (cleanupError) {
      throw new Error(`${error.message} The uploaded photo could not be removed: ${cleanupError.message}`);
    }
    throw error;
  }
  if (!profile) {
    let cleanupError;
    try {
      cleanupError = await withTimeout(deleteProfilePhotoFile(client, path), 'Photo cleanup');
    } catch (cleanupRequestError) {
      cleanupError = cleanupRequestError;
    }
    if (cleanupError) {
      throw new Error(`Your profile could not be loaded. The uploaded photo could not be removed: ${cleanupError.message}`);
    }
    throw new Error('Your profile could not be loaded.');
  }
  const previousPhotos = (profile?.photos || []).map((item) => (typeof item === 'string' ? item : item.path));
  const primaryPhotoPath = profile.profile_photo || profile.profilePhotoPath || previousPhotos[0] || path;
  const nextPhotos = [...new Set([primaryPhotoPath, ...previousPhotos, path])];
  let profileError;
  try {
    const result = await withTimeout(client.from('profiles').update({
      profile_photo: primaryPhotoPath,
      photos: nextPhotos,
    }).eq('id', authData.user.id), 'Photo profile save');
    profileError = result.error;
  } catch (requestError) {
    let cleanupError;
    try {
      cleanupError = await withTimeout(deleteProfilePhotoFile(client, path), 'Photo cleanup');
    } catch (cleanupRequestError) {
      cleanupError = cleanupRequestError;
    }
    if (cleanupError) {
      throw new Error(`${requestError.message} The uploaded photo could not be removed: ${cleanupError.message}`);
    }
    throw requestError;
  }
  if (profileError) {
    let cleanupError;
    try {
      cleanupError = await withTimeout(deleteProfilePhotoFile(client, path), 'Photo cleanup');
    } catch (cleanupRequestError) {
      cleanupError = cleanupRequestError;
    }
    if (cleanupError) {
      throw new Error(`${profileError.message} The uploaded photo could not be removed: ${cleanupError.message}`);
    }
    throw profileError;
  }
  return { path, photoUrl: await getProfilePhotoUrl(path) };
}

export async function deleteProfilePhoto(path) {
  const client = requireSupabase();
  const { data: authData, error: authError } = await withTimeout(client.auth.getUser(), 'Authentication check');
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to remove a photo.');
  if (!path.startsWith(`${authData.user.id}/`)) throw new Error('You can only remove your own photos.');
  const profile = await withTimeout(getMyProfile(), 'Profile load');
  if (!profile) throw new Error('Your profile could not be loaded.');
  const remainingPhotos = profile.photos
    .map((item) => (typeof item === 'string' ? item : item.path))
    .filter((item) => item !== path);
  const nextProfilePhoto = profile.profile_photo === path ? remainingPhotos[0] || null : profile.profile_photo;
  const nextPhotos = [...new Set([nextProfilePhoto, ...remainingPhotos].filter(Boolean))];
  const { error: updateError } = await withTimeout(client.from('profiles').update({
    profile_photo: nextProfilePhoto,
    photos: nextPhotos,
  }).eq('id', profile.id), 'Photo removal save');
  if (updateError) throw updateError;
  const deleteError = await withTimeout(deleteProfilePhotoFile(client, path), 'Photo removal');
  if (deleteError) throw deleteError;
}

export async function blockProfile(profileId) {
  const client = requireSupabase();
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to block a profile.');
  const { error } = await client.from('blocks').insert({ blocker_id: authData.user.id, blocked_id: profileId });
  if (error) throw error;
}

export async function getBlockedProfiles() {
  const client = requireSupabase();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const { data, error } = await client.from('blocks').select('blocked_id, created_at')
    .eq('blocker_id', userData.user.id).order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((item) => ({ id: item.blocked_id, blockedAt: item.created_at }));
}

export async function unblockProfile(profileId) {
  const client = requireSupabase();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const { error } = await client.from('blocks').delete()
    .eq('blocker_id', userData.user.id).eq('blocked_id', profileId);
  if (error) throw error;
}

export async function getNotificationPreferences() {
  const client = requireSupabase();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const { data, error } = await client.from('notification_preferences').select('*')
    .eq('user_id', userData.user.id).maybeSingle();
  if (error) throw error;
  return data || { likes_enabled: true, matches_enabled: true, messages_enabled: true };
}

export async function saveNotificationPreferences(preferences) {
  const client = requireSupabase();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const { error } = await client.from('notification_preferences').upsert({
    user_id: userData.user.id,
    likes_enabled: Boolean(preferences.likes_enabled),
    matches_enabled: Boolean(preferences.matches_enabled),
    messages_enabled: Boolean(preferences.messages_enabled),
  });
  if (error) throw error;
}

export async function reportProfile({ reportedUserId, messageId = null, reason, details = '' }) {
  const client = requireSupabase();
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to send a report.');
  const { error } = await client.from('reports').insert({
    reporter_id: authData.user.id,
    reported_user_id: reportedUserId,
    message_id: messageId,
    reason,
    details: details.trim() || null,
  });
  if (error) throw error;
}
