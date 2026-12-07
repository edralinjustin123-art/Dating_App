import { requireSupabase, uniqueRealtimeChannelName } from '../lib/supabase';
import { hydrateProfile } from './profiles';

export async function getDiscoverProfiles({ limit = 20, offset = 0, minAge, maxAge, location, intention } = {}) {
  const client = requireSupabase();
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to discover people.');

  const { data, error } = await client.rpc('get_discover_profiles', {
    p_min_age: Number.isFinite(minAge) ? minAge : null,
    p_max_age: Number.isFinite(maxAge) ? maxAge : null,
    p_location: location?.trim() || null,
    p_intention: intention?.trim() || null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return Promise.all((data || []).map(hydrateProfile));
}

export function subscribeToDiscoverProfiles(onChange) {
  return requireSupabase()
    .channel(uniqueRealtimeChannelName('discover-profiles'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, onChange)
    .subscribe();
}
