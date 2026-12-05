import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../../components/ui/DateMateText';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import DateMateAvatar from '../../components/ui/DateMateAvatar';
import { api } from '../../lib/api';
import { requireSupabase } from '../../lib/supabase';
import { getChatImageUrl, isActiveConversation, uploadChatImage } from '../../services/messaging';
import { DATE_IDEAS, parseDateMessage, serializeDateMessage } from '../../lib/date-invites';
import { normalizeId } from '../../lib/chat-data.mjs';

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { id, name, photo, userId, matchId } = useLocalSearchParams();
  const conversationId = normalizeId(Array.isArray(id) ? id[0] : id) || '';
  const profileId = normalizeId(Array.isArray(userId) ? userId[0] : userId) || '';
  const currentMatchId = normalizeId(Array.isArray(matchId) ? matchId[0] : matchId) || '';
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [activeConversation, setActiveConversation] = useState(false);
  const [error, setError] = useState('');
  const [typing, setTyping] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [replyingToInvite, setReplyingToInvite] = useState(null);
  const listRef = useRef(null);
  const channelRef = useRef(null);
  const typingTimer = useRef(null);
  const userRef = useRef(null);

  const load = useCallback(async () => {
    if (!conversationId || !currentMatchId) return false;
    try {
      const active = await isActiveConversation(conversationId, currentMatchId);
      if (!active) {
        setActiveConversation(false);
        setMessages([]);
        setImage(null);
        setError('This conversation is no longer active.');
        return false;
      }
      setActiveConversation(true);
      const { messages: results } = await api.getMessages(conversationId);
      const hydrated = await Promise.all(results.map(async (message) => ({
        ...message,
        imageUrl: message.image_url ? await getChatImageUrl(message.image_url) : null,
      })));
      setMessages(hydrated);
      setError('');
      await api.markRead(conversationId);
      return true;
    } catch (requestError) {
      setActiveConversation(false);
      setError(requestError.message || 'This conversation could not be loaded.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [conversationId, currentMatchId]);

  useEffect(() => {
    if (!conversationId || !currentMatchId) return undefined;
    let active = true;
    const client = requireSupabase();
    const setup = async () => {
      try {
        const { data, error: userError } = await client.auth.getUser();
        if (userError) throw userError;
        if (!active) return;
        userRef.current = data.user?.id;
        const canOpenConversation = await load();
        if (!active || !canOpenConversation) return;
        const channel = client.channel(`conversation:${conversationId}`, { config: { broadcast: { self: false } } })
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `match_id=eq.${currentMatchId}`,
          }, () => { load(); })
          .on('postgres_changes', {
            event: 'UPDATE',
            schema: 'public',
            table: 'matches',
            filter: `id=eq.${currentMatchId}`,
          }, () => { load(); })
          .on('broadcast', { event: 'typing' }, ({ payload }) => {
            if (payload?.userId === userRef.current) return;
            setTyping(Boolean(payload?.isTyping));
          })
          .subscribe();
        channelRef.current = channel;
      } catch (requestError) {
        if (active) {
          setError(requestError.message || 'This conversation could not be opened.');
          setLoading(false);
        }
      }
    };
    setup();
    return () => {
      active = false;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (channelRef.current) client.removeChannel(channelRef.current);
    };
  }, [conversationId, currentMatchId, load]);

  const sendTyping = (value) => {
    if (!activeConversation) return;
    setText(value);
    if (!channelRef.current) return;
    channelRef.current.send({ type: 'broadcast', event: 'typing', payload: { userId: userRef.current, isTyping: Boolean(value.trim()) } });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (value.trim()) typingTimer.current = setTimeout(() => {
      channelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { userId: userRef.current, isTyping: false } });
    }, 1400);
  };

  const pickImage = async () => {
    if (!activeConversation) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo access needed', 'Allow access to your library to share an image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled) setImage(result.assets[0]);
  };

  const send = async () => {
    const value = text.trim();
    if (!activeConversation || !conversationId || ((!value && !image) || sending)) return;
    setSending(true);
    try {
      let imagePath = null;
      let imageUrl = null;
      if (image) {
        imagePath = await uploadChatImage(currentMatchId, image);
        imageUrl = await getChatImageUrl(imagePath);
      }
      const { message } = await api.sendMessage(conversationId, value, imagePath);
      setMessages((items) => items.some((item) => item.id === message.id)
        ? items
        : [...items, { ...message, imageUrl }]);
      setText('');
      setImage(null);
      await channelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { userId: userRef.current, isTyping: false } });
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    } catch (requestError) {
      Alert.alert('Message not sent', requestError.message);
    } finally {
      setSending(false);
    }
  };

  const sendStructuredMessage = async (payload) => {
    if (!activeConversation || !conversationId) return false;
    setSending(true);
    try {
      const { message } = await api.sendMessage(conversationId, serializeDateMessage(payload));
      setMessages((items) => items.some((item) => item.id === message.id) ? items : [...items, message]);
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
      return true;
    } catch (requestError) {
      Alert.alert('Message not sent', requestError.message);
      return false;
    } finally {
      setSending(false);
    }
  };

  const sendDateInvite = async (idea) => {
    if (replyingToInvite) {
      const replied = await sendStructuredMessage({
        type: 'date_invite_response',
        replyTo: replyingToInvite,
        status: 'reschedule',
      });
      if (!replied) return;
    }
    const sent = await sendStructuredMessage({
      type: 'date_invite',
      title: idea.title,
      description: idea.description,
      suggestedTime: idea.suggestedTime,
    });
    if (sent) {
      setDatePickerOpen(false);
      setReplyingToInvite(null);
    }
  };

  const respondToDateInvite = (inviteId, status) => sendStructuredMessage({
    type: 'date_invite_response',
    replyTo: inviteId,
    status,
  });

  const safetyActions = () => {
    if (!profileId) {
      router.push('/(tabs)/messages');
      return;
    }
    setSafetyOpen(true);
  };

  const blockProfile = () => {
    setSafetyOpen(false);
    Alert.alert('Block this person?', 'Blocking ends your match and prevents further contact.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: async () => {
          try {
            await api.block(profileId);
            router.replace('/(tabs)/messages');
          } catch (requestError) {
            Alert.alert('Could not block profile', requestError.message);
          }
        } },
      ]);
  };

  const unmatch = () => {
    setSafetyOpen(false);
    if (!currentMatchId) {
      Alert.alert('Could not end match', 'This conversation is missing its match reference.');
      return;
    }
    Alert.alert('End this match?', 'This removes the match and its conversation from your inbox.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End match', style: 'destructive', onPress: async () => {
        try {
          await api.unmatch(currentMatchId);
          router.replace('/(tabs)/messages');
        } catch (requestError) {
          Alert.alert('Could not end match', requestError.message);
        }
      } },
    ]);
  };

  const reportProfile = () => {
    setSafetyOpen(false);
    router.push({ pathname: '/report', params: { profileId } });
  };

  const reportMessage = (message) => Alert.alert('Report this message?', 'The message will be included in a private report to DateMate moderators.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Report message', style: 'destructive', onPress: () => router.push({
      pathname: '/report',
      params: { profileId: String(profileId), messageId: message.id },
    }) },
  ]);

  const missingMatch = !conversationId || !currentMatchId;
  const displayedError = error || (missingMatch ? 'An active match is required to message or share photos.' : '');

  return <SafeAreaView style={styles.safe}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={3}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel="Go back"><Ionicons name="chevron-back" size={24} color="#37333A" /></Pressable>
        <DateMateAvatar uri={String(photo || '')} size={43} borderRadius={16} online />
        <View style={styles.headerInfo}><Text style={styles.name}>{name || 'Your match'}</Text><Text style={styles.status}>Your private conversation</Text></View>
        <Pressable disabled={!activeConversation} onPress={() => { setReplyingToInvite(null); setDatePickerOpen(true); }} style={[styles.headerAction, !activeConversation && styles.disabled]} accessibilityLabel="Suggest a date">
          <Ionicons name="calendar-outline" size={21} color="#FF2465" />
        </Pressable>
        <Pressable onPress={safetyActions} style={styles.more} accessibilityLabel="Conversation safety options"><Ionicons name="ellipsis-horizontal" size={21} color="#37333A" /></Pressable>
      </View>
      {displayedError ? <View style={styles.errorBanner}><Text style={styles.errorText}>{displayedError}</Text>{conversationId && currentMatchId ? <Pressable onPress={load}><Text style={styles.retry}>Retry</Text></Pressable> : null}</View> : null}
      <ScrollView ref={listRef} contentContainerStyle={styles.messageList} showsVerticalScrollIndicator={false} onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}>
        {loading && !missingMatch ? <ActivityIndicator color="#E83E67" style={styles.loader} /> : messages.length === 0
          ? <View style={styles.empty}>
            <View style={styles.spark}><Ionicons name="sparkles" size={22} color="#E83E67" /></View>
            <Text style={styles.emptyTitle}>A lovely hello goes a long way</Text>
            <Text style={styles.emptyText}>Start with something you noticed in their profile.</Text>
            <View style={styles.suggestions}>{['What’s a little thing that made you smile today?', 'I noticed we both love coffee.', 'What does your perfect weekend look like?'].map((suggestion) =>
              <Pressable key={suggestion} disabled={!activeConversation} style={[styles.suggestion, !activeConversation && styles.disabled]} onPress={() => sendTyping(suggestion)}><Text style={styles.suggestionText}>{suggestion}</Text></Pressable>)}</View>
          </View>
          : messages.map((message) => {
            const structured = parseDateMessage(message.text);
            const dateResponse = structured?.type === 'date_invite'
              ? messages.find((candidate) => {
                const candidateData = parseDateMessage(candidate.text);
                return candidateData?.type === 'date_invite_response' && candidateData.replyTo === message.id;
              })
              : null;
            const responseData = dateResponse ? parseDateMessage(dateResponse.text) : null;
            const messageTime = message.createdAt
              ? new Date(message.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
              : '';

            if (structured?.type === 'date_invite') {
              return <View key={message.id} style={[styles.row, message.sender === 'me' ? styles.mine : styles.theirs]}>
                <View style={styles.inviteCard}>
                  <View style={styles.inviteHeading}>
                    <View style={styles.inviteIcon}><Ionicons name="calendar" size={18} color="#FF2465" /></View>
                    <View style={styles.inviteHeadingText}>
                      <Text style={styles.inviteEyebrow}>FIRST DATE IDEA</Text>
                      <Text style={styles.inviteTitle}>{structured.title}</Text>
                    </View>
                  </View>
                  {structured.description ? <Text style={styles.inviteDescription}>{structured.description}</Text> : null}
                  {structured.suggestedTime ? <Text style={styles.inviteTime}>{structured.suggestedTime}</Text> : null}
                  {responseData
                    ? <View style={styles.inviteStatus}>
                      <Ionicons name={responseData.status === 'accepted' ? 'checkmark-circle' : 'chatbubble-ellipses'} size={16} color={responseData.status === 'accepted' ? '#16845D' : '#9A5A6B'} />
                      <Text style={styles.inviteStatusText}>{responseData.status === 'accepted' ? 'Date idea accepted' : 'They suggested another time'}</Text>
                    </View>
                    : message.sender === 'me'
                      ? <Text style={styles.invitePending}>Waiting for a reply</Text>
                      : <View style={styles.inviteActions}>
                        <Pressable style={styles.inviteAccept} disabled={sending} onPress={() => respondToDateInvite(message.id, 'accepted')}>
                          <Text style={styles.inviteAcceptText}>Accept</Text>
                        </Pressable>
                        <Pressable style={styles.inviteSuggest} disabled={sending} onPress={() => {
                          setReplyingToInvite(message.id);
                          setDatePickerOpen(true);
                        }}>
                          <Text style={styles.inviteSuggestText}>Suggest another time</Text>
                        </Pressable>
                      </View>}
                  <Text style={styles.inviteTimestamp}>{messageTime}</Text>
                </View>
              </View>;
            }

            const displayText = structured?.type === 'date_invite_response'
              ? structured.status === 'accepted' ? 'Accepted the date idea' : 'Suggested a different time'
              : message.text;
            return <View key={message.id} style={[styles.row, message.sender === 'me' ? styles.mine : styles.theirs]}>
              <Pressable
                disabled={message.sender === 'me'}
                onLongPress={() => reportMessage(message)}
                accessibilityHint={message.sender === 'me' ? undefined : 'Long press to report this message'}
                style={[styles.bubble, message.sender === 'me' ? styles.mineBubble : styles.theirBubble]}
              >
                {message.imageUrl ? <Image source={{ uri: message.imageUrl }} style={styles.messageImage} /> : null}
                {displayText ? <Text style={[styles.body, message.sender === 'me' && styles.mineText]}>{displayText}</Text> : null}
                <Text style={[styles.time, message.sender === 'me' && styles.mineTime]}>
                  {messageTime}{message.sender === 'me' && message.read_at ? ' · Read' : ''}
                </Text>
              </Pressable>
            </View>;
          })}
        {typing && <Text style={styles.typing}>Typing…</Text>}
      </ScrollView>
      <View style={styles.icebreakerBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.icebreakerList}>
          {['A little thing that made you smile?', 'Perfect weekend?', 'Coffee or a walk?'].map((suggestion) =>
            <Pressable key={suggestion} disabled={!activeConversation} style={[styles.icebreaker, !activeConversation && styles.disabled]} onPress={() => sendTyping(suggestion)}>
              <Text numberOfLines={1} style={styles.icebreakerText}>{suggestion}</Text>
            </Pressable>)}
        </ScrollView>
      </View>
      {image && <View style={styles.previewRow}><Image source={{ uri: image.uri }} style={styles.imagePreview} /><Pressable onPress={() => setImage(null)} style={styles.removePreview}><Ionicons name="close" size={15} color="#FFF" /></Pressable></View>}
      <View style={styles.composer}>
        <Pressable disabled={!activeConversation} onPress={pickImage} style={[styles.attach, !activeConversation && styles.disabled]} accessibilityLabel="Attach an image"><Ionicons name="image-outline" size={21} color="#E83E67" /></Pressable>
        <TextInput editable={activeConversation} style={styles.input} placeholder="Write a message…" placeholderTextColor="#A8A1A9" value={text} onChangeText={sendTyping} multiline maxLength={2000} />
        <Pressable disabled={!activeConversation || (!text.trim() && !image) || sending} onPress={send} style={[styles.sendButton, (!activeConversation || !text.trim() && !image || sending) && styles.disabled]}>
          {sending ? <ActivityIndicator color="#FFF" size="small" /> : <Ionicons name="arrow-up" size={22} color="#FFF" />}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
    <Modal visible={datePickerOpen} transparent animationType="slide" onRequestClose={() => setDatePickerOpen(false)}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setDatePickerOpen(false)} accessibilityLabel="Close date ideas" />
        <View style={[styles.sheet, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>{replyingToInvite ? 'Suggest a different date' : 'Pick a first-date idea'}</Text>
          <Text style={styles.sheetSubtitle}>Choose an easy, public place where you can both feel comfortable.</Text>
          {DATE_IDEAS.map((idea) => <Pressable key={idea.title} style={styles.dateIdea} disabled={!activeConversation || sending} onPress={() => sendDateInvite(idea)}>
            <View style={styles.dateIdeaIcon}><Ionicons name={idea.icon} size={20} color="#FF2465" /></View>
            <View style={styles.dateIdeaCopy}>
              <Text style={styles.dateIdeaTitle}>{idea.title}</Text>
              <Text style={styles.dateIdeaDescription}>{idea.description} · {idea.suggestedTime}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9B8D93" />
          </Pressable>)}
          <Pressable style={styles.sheetCancel} onPress={() => { setDatePickerOpen(false); setReplyingToInvite(null); }}>
            <Text style={styles.sheetCancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    <Modal visible={safetyOpen} transparent animationType="slide" onRequestClose={() => setSafetyOpen(false)}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setSafetyOpen(false)} accessibilityLabel="Close safety options" />
        <View style={[styles.sheet, { paddingBottom: Math.max(28, insets.bottom + 16) }]}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>Your safety matters</Text>
          <Text style={styles.sheetSubtitle}>Choose how you want to manage this connection.</Text>
          <Pressable style={styles.safetyAction} onPress={reportProfile}>
            <View style={styles.safetyIcon}><Ionicons name="flag-outline" size={19} color="#A95D32" /></View>
            <View style={styles.safetyCopy}><Text style={styles.safetyTitle}>Report profile</Text><Text style={styles.safetyDescription}>Tell our team about a concern.</Text></View>
            <Ionicons name="chevron-forward" size={18} color="#9B8D93" />
          </Pressable>
          <Pressable style={styles.safetyAction} onPress={unmatch}>
            <View style={styles.safetyIcon}><Ionicons name="heart-dislike-outline" size={19} color="#8D6270" /></View>
            <View style={styles.safetyCopy}><Text style={styles.safetyTitle}>Unmatch</Text><Text style={styles.safetyDescription}>Remove this connection from your inbox.</Text></View>
            <Ionicons name="chevron-forward" size={18} color="#9B8D93" />
          </Pressable>
          <Pressable style={styles.safetyAction} onPress={blockProfile}>
            <View style={[styles.safetyIcon, styles.safetyIconDanger]}><Ionicons name="ban-outline" size={19} color="#B31242" /></View>
            <View style={styles.safetyCopy}><Text style={[styles.safetyTitle, styles.safetyDanger]}>Block profile</Text><Text style={styles.safetyDescription}>Stop contact and end the match.</Text></View>
            <Ionicons name="chevron-forward" size={18} color="#9B8D93" />
          </Pressable>
          <Pressable style={styles.sheetCancel} onPress={() => setSafetyOpen(false)}>
            <Text style={styles.sheetCancelText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  flex: { flex: 1 },
  header: { height: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 15, borderBottomWidth: 1, borderColor: '#F1E3E8', backgroundColor: '#FFF' },
  back: { height: 44, width: 38, justifyContent: 'center' },
  headerInfo: { flex: 1 },
  name: { color: '#302A32', fontSize: 16, fontWeight: '800' },
  status: { color: '#9B949D', fontSize: 12, marginTop: 4 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerAction: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  errorBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, backgroundColor: '#FCEDEF' },
  errorText: { color: '#A73D53', fontSize: 11, flex: 1 },
  retry: { color: '#A73D53', fontSize: 11, fontWeight: '800', paddingLeft: 10 },
  messageList: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 17 },
  loader: { marginVertical: 30 },
  row: { flexDirection: 'row', marginBottom: 10 },
  mine: { justifyContent: 'flex-end' },
  theirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '83%', borderRadius: 19, paddingHorizontal: 13, paddingVertical: 9 },
  mineBubble: { backgroundColor: '#E83E67', borderBottomRightRadius: 5 },
  theirBubble: { backgroundColor: '#FCE8EF', borderBottomLeftRadius: 5 },
  body: { color: '#39333B', fontSize: 13, lineHeight: 19 },
  mineText: { color: '#FFF' },
  time: { color: '#9B949D', fontSize: 11, textAlign: 'right', marginTop: 5 },
  mineTime: { color: 'rgba(255,255,255,0.78)' },
  messageImage: { width: 190, height: 220, borderRadius: 13, marginBottom: 5 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, marginTop: 32 },
  spark: { width: 48, height: 48, borderRadius: 18, backgroundColor: '#FCE8EF', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { color: '#302A32', fontSize: 15, fontWeight: '800' },
  emptyText: { color: '#8A8490', fontSize: 12, textAlign: 'center', marginTop: 6 },
  suggestions: { gap: 8, marginTop: 18, width: '100%' },
  suggestion: { borderWidth: 1, borderColor: '#F0E5E9', borderRadius: 15, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#FFF' },
  suggestionText: { color: '#746E77', fontSize: 13 },
  inviteCard: { ...CardSurface, width: '85%', padding: 14, borderRadius: 22 },
  inviteHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  inviteIcon: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#FFE7EE', alignItems: 'center', justifyContent: 'center' },
  inviteHeadingText: { flex: 1 },
  inviteEyebrow: { color: '#9B6574', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  inviteTitle: { color: '#161B26', fontSize: 15, fontWeight: '800', marginTop: 2 },
  inviteDescription: { color: '#766F78', fontSize: 12, lineHeight: 18, marginTop: 9 },
  inviteTime: { color: '#A62C4B', fontSize: 11, fontWeight: '700', marginTop: 5 },
  inviteActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  inviteAccept: { minHeight: 38, paddingHorizontal: 15, borderRadius: 999, backgroundColor: '#FF2465', alignItems: 'center', justifyContent: 'center' },
  inviteAcceptText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  inviteSuggest: { minHeight: 38, flex: 1, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#FFF2F6', alignItems: 'center', justifyContent: 'center' },
  inviteSuggestText: { color: '#A62C4B', fontSize: 11, fontWeight: '700' },
  inviteStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 11 },
  inviteStatusText: { color: '#7A6269', fontSize: 11, fontWeight: '700' },
  invitePending: { color: '#9B8D93', fontSize: 11, marginTop: 10 },
  inviteTimestamp: { color: '#9B949D', fontSize: 10, textAlign: 'right', marginTop: 9 },
  icebreakerBar: { backgroundColor: '#FFF', borderTopWidth: 1, borderColor: '#F1E3E8' },
  icebreakerList: { gap: 7, paddingHorizontal: 11, paddingVertical: 8 },
  icebreaker: { maxWidth: 220, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFF2F6' },
  icebreakerText: { color: '#A62C4B', fontSize: 11, fontWeight: '700' },
  typing: { color: '#9B949D', fontSize: 12, fontStyle: 'italic', marginBottom: 9 },
  previewRow: { marginLeft: 16, marginBottom: 5, alignSelf: 'flex-start', position: 'relative' },
  imagePreview: { width: 60, height: 68, borderRadius: 12, backgroundColor: '#FCE8EF' },
  removePreview: { position: 'absolute', right: -6, top: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#C8445E', alignItems: 'center', justifyContent: 'center' },
  composer: { minHeight: 65, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderTopWidth: 1, borderColor: '#F1E3E8', backgroundColor: '#FFF' },
  attach: { height: 48, width: 44, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, maxHeight: 110, borderRadius: 22, backgroundColor: '#FFF4F7', paddingHorizontal: 15, paddingTop: 13, paddingBottom: 11, fontSize: 15, color: '#302A32' },
  sendButton: { height: 48, width: 48, borderRadius: 18, backgroundColor: '#E83E67', alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.48)' },
  sheet: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FFF' },
  sheetHandle: { width: 38, height: 4, borderRadius: 99, backgroundColor: '#E8DDE1', alignSelf: 'center', marginBottom: 17 },
  sheetTitle: { color: '#161B26', fontSize: 23, fontWeight: '800', fontFamily: 'PlayfairDisplay_700Bold' },
  sheetSubtitle: { color: '#7A6269', fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 13 },
  dateIdea: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10, marginBottom: 8, borderRadius: 16, backgroundColor: '#FAF6F6' },
  dateIdeaIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#FFE7EE', alignItems: 'center', justifyContent: 'center' },
  dateIdeaCopy: { flex: 1 },
  dateIdeaTitle: { color: '#161B26', fontSize: 13, fontWeight: '800' },
  dateIdeaDescription: { color: '#7A6269', fontSize: 11, marginTop: 4 },
  sheetCancel: { height: 45, alignItems: 'center', justifyContent: 'center', marginTop: 6, borderRadius: 999, backgroundColor: '#FAF6F6' },
  sheetCancelText: { color: '#7A6269', fontSize: 13, fontWeight: '700' },
  safetyAction: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 6, borderBottomWidth: 1, borderColor: '#F2E7E9' },
  safetyIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#FFF1E7', alignItems: 'center', justifyContent: 'center' },
  safetyIconDanger: { backgroundColor: '#FCEDEF' },
  safetyCopy: { flex: 1 },
  safetyTitle: { color: '#302A32', fontSize: 13, fontWeight: '800' },
  safetyDescription: { color: '#8A8490', fontSize: 11, marginTop: 3 },
  safetyDanger: { color: '#B31242' },
});
