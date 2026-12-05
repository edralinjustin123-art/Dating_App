import { requireSupabase } from '../lib/supabase';
import { normalizeConversation, normalizeId, normalizeMessage } from '../lib/chat-data.mjs';

async function getUserId(client) {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in to continue.');
  return data.user.id;
}

export async function isActiveConversation(conversationId, matchId) {
  const id = normalizeId(conversationId);
  const activeMatchId = normalizeId(matchId);
  if (!id || !activeMatchId) return false;
  const client = requireSupabase();
  await getUserId(client);
  const { data: conversation, error: conversationError } = await client.from('conversations')
    .select('id, match_id').eq('id', id).maybeSingle();
  if (conversationError) throw conversationError;
  if (normalizeId(conversation?.match_id) !== activeMatchId) return false;
  const { data: match, error: matchError } = await client.from('matches')
    .select('id').eq('id', activeMatchId).is('ended_at', null).maybeSingle();
  if (matchError) throw matchError;
  return normalizeId(match?.id) === activeMatchId;
}

export async function getConversations() {
  const client = requireSupabase();
  const userId = await getUserId(client);
  const { data: rows, error } = await client.rpc('get_conversation_previews');
  if (error) throw error;
  const previews = rows || [];
  const photoPaths = [...new Set(previews
    .map((preview) => preview.profile_photo)
    .filter((path) => typeof path === 'string' && path && !/^https?:\/\//i.test(path)))];
  const photoUrls = new Map(previews
    .filter((preview) => typeof preview.profile_photo === 'string' && /^https?:\/\//i.test(preview.profile_photo))
    .map((preview) => [preview.profile_photo, preview.profile_photo]));

  if (photoPaths.length) {
    const { data: signedPhotos, error: photoError } = await client.storage
      .from('profile-photos').createSignedUrls(photoPaths, 60 * 60);
    if (photoError) throw photoError;
    for (const [index, photo] of (signedPhotos || []).entries()) {
      if (photo.error || !photo.signedUrl) {
        throw new Error(photo.error || `Could not load conversation photo ${photoPaths[index]}.`);
      }
      photoUrls.set(photo.path || photoPaths[index], photo.signedUrl);
    }
  }

  const items = previews.map((preview) => {
    const conversationId = normalizeId(preview.conversation_id);
    const matchedUserId = normalizeId(preview.matched_user_id);
    const conversation = {
      id: conversationId,
      match_id: preview.match_id,
      created_at: preview.conversation_created_at,
    };
    const profile = {
      id: matchedUserId,
      display_name: preview.display_name,
      username: preview.username,
      photoUrl: photoUrls.get(preview.profile_photo) || null,
    };
    const lastMessage = preview.last_message_id
      ? normalizeMessage({
        id: preview.last_message_id,
        conversation_id: conversationId,
        sender_id: preview.last_message_sender_id,
        content: preview.last_message_content,
        read_at: preview.last_message_read_at,
        created_at: preview.last_message_created_at,
      }, userId, conversationId)
      : null;
    return normalizeConversation(conversation, matchedUserId, profile, lastMessage, preview.unread_count);
  });
  return items.filter(Boolean).sort((a, b) => {
    const aTime = Date.parse(a.lastMessage?.createdAt || a.created_at || '') || 0;
    const bTime = Date.parse(b.lastMessage?.createdAt || b.created_at || '') || 0;
    return bTime - aTime;
  });
}

export async function getMessages(conversationId) {
  const id = normalizeId(conversationId);
  if (!id) throw new Error('A valid conversation is required.');
  const client = requireSupabase();
  const userId = await getUserId(client);
  const { data, error } = await client.from('messages')
    .select('id, conversation_id, match_id, sender_id, content, image_url, read_at, created_at')
    .eq('conversation_id', id).order('created_at', { ascending: true }).limit(100);
  if (error) throw error;
  return (data || []).flatMap((row) => {
    const message = normalizeMessage(row, userId, id);
    return message ? [message] : [];
  });
}

export async function sendMessage(conversationId, content, imageUrl = null) {
  const id = normalizeId(conversationId);
  if (!id) throw new Error('A valid conversation is required.');
  const client = requireSupabase();
  const userId = await getUserId(client);
  if (!content?.trim() && !imageUrl) throw new Error('Write a message or attach a photo first.');
  const { data, error } = await client.from('messages').insert({
    conversation_id: id,
    sender_id: userId,
    content: content?.trim() || null,
    image_url: imageUrl,
  }).select('id, conversation_id, match_id, sender_id, content, image_url, read_at, created_at').single();
  if (error) throw error;
  const message = normalizeMessage(data, userId, id);
  if (!message) throw new Error('The saved message could not be resolved.');
  return { message };
}

export async function markConversationRead(conversationId) {
  const id = normalizeId(conversationId);
  if (!id) throw new Error('A valid conversation is required.');
  const client = requireSupabase();
  const { error } = await client.rpc('mark_conversation_read', { p_conversation_id: id });
  if (error) throw error;
}

export async function uploadChatImage(matchId, asset) {
  const id = normalizeId(matchId);
  if (!id) throw new Error('An active match is required.');
  const client = requireSupabase();
  const userId = await getUserId(client);
  const contentType = asset.mimeType || 'image/jpeg';
  const extension = contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const path = `${id}/${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const response = await fetch(asset.uri);
  if (!response.ok) throw new Error('Could not read the selected image.');
  const imageBytes = await response.arrayBuffer();
  const { data, error } = await client.storage.from('chat-photos').upload(path, imageBytes, {
    contentType,
    upsert: false,
  });
  if (error) throw error;
  return data.path;
}

export async function getChatImageUrl(path) {
  const client = requireSupabase();
  const { data, error } = await client.storage.from('chat-photos').createSignedUrl(path, 60 * 60);
  if (!error) return data.signedUrl;
  const legacyResult = await client.storage.from('chat-images').createSignedUrl(path, 60 * 60);
  if (legacyResult.error) throw legacyResult.error;
  return legacyResult.data.signedUrl;
}
