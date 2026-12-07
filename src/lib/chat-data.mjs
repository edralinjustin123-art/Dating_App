const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeProfile(profile) {
  const name = typeof profile.name === 'string' && profile.name.trim()
    ? profile.name
    : typeof profile.display_name === 'string' && profile.display_name.trim()
      ? profile.display_name
      : 'Someone';
  return {
    ...profile,
    name,
    photoUrl: typeof profile.photoUrl === 'string' ? profile.photoUrl : null,
  };
}

export function normalizeId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return UUID_PATTERN.test(id) ? id : null;
}

export function normalizeIncomingLike(like, profile) {
  const senderId = normalizeId(like?.sender_id);
  if (!senderId || normalizeId(profile?.id) !== senderId) return null;
  return { ...normalizeProfile(profile), id: senderId, likedAt: like.created_at || null };
}

export function normalizeMatch(match, profile, matchedUserId, conversationId, hasMessages = false) {
  const matchId = normalizeId(match?.id);
  const normalizedMatchedUserId = normalizeId(matchedUserId);
  const userOne = normalizeId(match?.user_one);
  const userTwo = normalizeId(match?.user_two);
  if (
    !matchId ||
    !normalizedMatchedUserId ||
    ![userOne, userTwo].includes(normalizedMatchedUserId) ||
    normalizeId(profile?.id) !== normalizedMatchedUserId
  ) return null;
  return {
    ...normalizeProfile(profile),
    id: matchId,
    matchId,
    matchedUserId: normalizedMatchedUserId,
    conversationId: normalizeId(conversationId),
    hasMessages: Boolean(hasMessages),
    createdAt: match.created_at || null,
  };
}

export function normalizeMessage(row, userId, conversationId) {
  const id = normalizeId(row?.id);
  const normalizedConversationId = normalizeId(row?.conversation_id);
  const normalizedUserId = normalizeId(userId);
  const senderId = normalizeId(row?.sender_id);
  if (
    !id ||
    !normalizedConversationId ||
    normalizedConversationId !== normalizeId(conversationId) ||
    !normalizedUserId ||
    !senderId
  ) return null;
  return {
    ...row,
    id,
    conversation_id: normalizedConversationId,
    sender_id: senderId,
    text: row.content || '',
    createdAt: row.created_at || null,
    sender: senderId === normalizedUserId ? 'me' : 'them',
    status: row.read_at ? 'read' : 'sent',
  };
}

export function normalizeConversation(conversation, matchedUserId, profile, lastMessage, unreadCount) {
  const conversationId = normalizeId(conversation?.id);
  const normalizedMatchedUserId = normalizeId(matchedUserId);
  if (!conversationId || !normalizedMatchedUserId || normalizeId(profile?.id) !== normalizedMatchedUserId) return null;
  const parsedUnreadCount = Number(unreadCount);
  return {
    ...normalizeProfile(profile),
    id: conversationId,
    conversationId,
    matchedUserId: normalizedMatchedUserId,
    matchId: normalizeId(conversation.match_id),
    lastMessage,
    unreadCount: Number.isFinite(parsedUnreadCount) ? Math.max(0, parsedUnreadCount) : 0,
    created_at: conversation.created_at || null,
  };
}
