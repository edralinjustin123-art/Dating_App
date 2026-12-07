import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeConversation,
  normalizeId,
  normalizeIncomingLike,
  normalizeMatch,
  normalizeMessage,
} from '../src/lib/chat-data.mjs';

const userId = '123e4567-e89b-12d3-a456-426614174000';
const otherUserId = '123e4567-e89b-12d3-a456-426614174001';
const matchId = '123e4567-e89b-12d3-a456-426614174002';
const conversationId = '123e4567-e89b-12d3-a456-426614174003';
const messageId = '123e4567-e89b-12d3-a456-426614174004';

test('normalizes valid UUIDs and rejects missing or null-like IDs', () => {
  assert.equal(normalizeId(` ${conversationId} `), conversationId);
  assert.equal(normalizeId(null), null);
  assert.equal(normalizeId('null'), null);
  assert.equal(normalizeId('undefined'), null);
  assert.equal(normalizeId(''), null);
});

test('drops likes without a resolvable matching profile ID', () => {
  const like = { sender_id: otherUserId, created_at: '2026-01-01T00:00:00Z' };
  assert.equal(normalizeIncomingLike({ sender_id: null }, { id: otherUserId }), null);
  assert.equal(normalizeIncomingLike(like, null), null);
  assert.equal(normalizeIncomingLike(like, { id: userId }), null);
  assert.deepEqual(normalizeIncomingLike(like, { id: otherUserId, name: 'Alex' }), {
    id: otherUserId,
    name: 'Alex',
    photoUrl: null,
    likedAt: like.created_at,
  });
  assert.equal(normalizeIncomingLike(like, { id: otherUserId }).name, 'Someone');
});

test('keeps match previews stable but leaves unresolved conversation IDs non-navigable', () => {
  const match = { id: matchId, user_one: userId, user_two: otherUserId, created_at: '2026-01-01T00:00:00Z' };
  const profile = { id: otherUserId, name: 'Alex' };
  assert.equal(normalizeMatch({ ...match, id: null }, profile, otherUserId, conversationId), null);
  assert.equal(normalizeMatch(match, { id: userId }, otherUserId, conversationId), null);
  assert.equal(normalizeMatch(match, profile, userId, conversationId), null);
  assert.equal(normalizeMatch(match, profile, otherUserId, null).conversationId, null);
  assert.equal(normalizeMatch(match, profile, otherUserId, conversationId).conversationId, conversationId);
  assert.equal(normalizeMatch(match, profile, otherUserId, conversationId).hasMessages, false);
  assert.equal(normalizeMatch(match, profile, otherUserId, conversationId, true).hasMessages, true);
});

test('filters malformed messages and preserves valid existing conversation messages', () => {
  const message = {
    id: messageId,
    conversation_id: conversationId,
    sender_id: otherUserId,
    content: 'Hello',
    created_at: '2026-01-01T00:00:00Z',
  };
  assert.equal(normalizeMessage({ ...message, id: null }, userId, conversationId), null);
  assert.equal(normalizeMessage(message, userId, otherUserId), null);
  assert.equal(normalizeMessage(message, userId, conversationId).text, 'Hello');
  assert.equal(normalizeMessage(message, userId, conversationId).sender, 'them');
});

test('drops conversations without valid member/profile IDs and normalizes valid rows', () => {
  const conversation = { id: conversationId, match_id: matchId, created_at: '2026-01-01T00:00:00Z' };
  const profile = { id: otherUserId, name: 'Alex' };
  assert.equal(normalizeConversation({ ...conversation, id: null }, otherUserId, profile, null, 0), null);
  assert.equal(normalizeConversation(conversation, null, profile, null, 0), null);
  assert.equal(normalizeConversation(conversation, otherUserId, { id: userId }, null, 2), null);
  const normalized = normalizeConversation(conversation, otherUserId, profile, null, -1);
  assert.equal(normalized.id, conversationId);
  assert.equal(normalized.conversationId, conversationId);
  assert.equal(normalized.matchId, matchId);
  assert.equal(normalized.unreadCount, 0);
});
