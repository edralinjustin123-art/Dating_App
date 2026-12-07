import { getProfile } from './profiles';
import { requireSupabase } from '../lib/supabase';
import { normalizeId, normalizeIncomingLike, normalizeMatch } from '../lib/chat-data.mjs';

async function currentUserId(client) {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to continue.');
  return data.user.id;
}

export async function recordDecision(profileId, action) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('record_profile_decision', {
    p_receiver_id: profileId,
    p_action: action,
  });
  if (error) throw error;
  const match = data?.match_id
    ? { id: data.match_id, conversationId: data.conversation_id }
    : null;
  return { match };
}

export async function undoLastDecision() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('undo_last_profile_decision');
  if (error) throw error;
  return { undone: Boolean(data?.undone), receiverId: data?.receiver_id || null };
}

export async function resetDiscoveryStack() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('reset_discovery_stack');
  if (error) throw error;
  return { resetCount: Number(data) || 0 };
}

export async function getIncomingLikes() {
  const client = requireSupabase();
  const userId = await currentUserId(client);
  const { data: likes, error } = await client.from('likes')
    .select('sender_id, created_at').eq('receiver_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  const validLikes = (likes || []).filter((like) => normalizeId(like.sender_id));
  if (!validLikes.length) return [];
  const { data: matchRows, error: matchesError } = await client.from('matches')
    .select('user_one, user_two')
    .or(`user_one.eq.${userId},user_two.eq.${userId}`);
  if (matchesError) throw matchesError;
  const matchedUserIds = new Set((matchRows || []).flatMap((match) => {
    if (match.user_one === userId) return [normalizeId(match.user_two)].filter(Boolean);
    if (match.user_two === userId) return [normalizeId(match.user_one)].filter(Boolean);
    return [];
  }));
  const unmatchedLikes = validLikes.filter((like) => !matchedUserIds.has(normalizeId(like.sender_id)));
  const senders = [...new Set(unmatchedLikes.map((like) => normalizeId(like.sender_id)))];
  if (!senders.length) return [];
  const { data: outgoingLikes, error: outgoingError } = await client.from('likes')
    .select('receiver_id').eq('sender_id', userId).in('receiver_id', senders);
  if (outgoingError) throw outgoingError;
  const likedBackIds = new Set((outgoingLikes || []).map((like) => normalizeId(like.receiver_id)).filter(Boolean));
  const pendingLikes = unmatchedLikes.filter((like) => !likedBackIds.has(normalizeId(like.sender_id)));
  const pendingSenderIds = [...new Set(pendingLikes.map((like) => normalizeId(like.sender_id)))];
  if (!pendingSenderIds.length) return [];
  const profiles = await Promise.all(pendingSenderIds.map((senderId) => getProfile(senderId)));
  const byId = new Map(profiles.filter((profile) => normalizeId(profile?.id))
    .map((profile) => [normalizeId(profile.id), profile]));
  return pendingLikes.flatMap((like) => {
    const senderId = normalizeId(like.sender_id);
    const normalized = normalizeIncomingLike(like, byId.get(senderId));
    return normalized ? [normalized] : [];
  });
}

export async function getIncomingLikesCount() {
  const client = requireSupabase();
  const { data: count, error } = await client.rpc('get_incoming_like_count');
  if (error) throw error;
  return count || 0;
}

export async function getMatches() {
  const client = requireSupabase();
  const userId = await currentUserId(client);
  const { data: rows, error } = await client.from('matches')
    .select('id, user_one, user_two, created_at, ended_at')
    .or(`user_one.eq.${userId},user_two.eq.${userId}`)
    .is('ended_at', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const matches = (rows || []).filter((match) =>
    normalizeId(match.id) && normalizeId(match.user_one) && normalizeId(match.user_two),
  );
  if (!matches.length) return [];
  const matchIds = matches.map((match) => normalizeId(match.id));
  const { data: conversations, error: conversationError } = await client.from('conversations')
    .select('id, match_id').in('match_id', matchIds);
  if (conversationError) throw conversationError;
  const conversationByMatchId = new Map((conversations || [])
    .filter((conversation) => normalizeId(conversation.id) && normalizeId(conversation.match_id))
    .map((conversation) => [normalizeId(conversation.match_id), normalizeId(conversation.id)]));
  const { data: existingMessages, error: messagesError } = await client.from('messages')
    .select('match_id').in('match_id', matchIds);
  if (messagesError) throw messagesError;
  const messagedMatchIds = new Set((existingMessages || []).map((message) => normalizeId(message.match_id)).filter(Boolean));
  const resolvedMatches = await Promise.all(matches.map(async (match) => {
    const profileId = match.user_one === userId ? match.user_two : match.user_one;
    if (!normalizeId(profileId)) return null;
    const profile = await getProfile(profileId);
    return normalizeMatch(
      match,
      profile,
      profileId,
      conversationByMatchId.get(normalizeId(match.id)),
      messagedMatchIds.has(normalizeId(match.id)),
    );
  }));
  return resolvedMatches.filter(Boolean);
}
