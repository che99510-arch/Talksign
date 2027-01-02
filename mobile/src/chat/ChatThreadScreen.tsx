import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart3, Camera, Check, CheckCheck, ChevronLeft, MessageSquare, Mic, Phone, Pin, Plus, Search, Send, Timer, Users, Video, Volume2, X } from 'lucide-react-native';

import { ApiError, errorMessage } from '../api/client';
import { useCalls } from '../calls/CallsProvider';
import { liveGroupCallFor } from '../calls/groupCalls';
import type { ChatMessage, Conversation, Poll, ReplyPreview } from '../api/types';
import { Avatar } from '../components/Avatar';
import { SignClipPlayer } from '../media/SignClipPlayer';
import { ErrorText, TextButton } from '../components/ui';
import { useNotice } from '../components/useNotice';
import { readAccessibility } from '../settings/accessibility';
import { DEFAULT_VOICE_NOTICE } from '../speech/language';
import { speakText } from '../speech/speak';
import { useInboxEvents } from '../realtime/InboxProvider';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useTheme, useThemedStyles } from '../ThemeProvider';
import {
  conversationTitle,
  formatClock,
  formatDuration,
  mergeMessages,
  modeLabel,
  peerOf,
  receiptFor,
  threadRows,
  type ThreadRow,
} from './format';
import { useRealtime, type RealtimeEvent } from './useRealtime';
import { GroupInfoScreen } from './GroupInfoScreen';
import { canSendMessages } from './groupMembers';
import { MessageSearch } from './MessageSearch';
import { PhrasePicker } from './PhrasePicker';
import { PollBubble } from './PollBubble';
import { DisappearingSheet } from './DisappearingSheet';
import { canChangeDisappearingIn, disappearingLabel } from './disappearing';
import { PollComposer } from './PollComposer';
import { canClosePoll, myVoteIds, toggleVote, type PollDraft } from './polls';
import { myReaction, summarizeReactions } from './reactions';
import { ReactionPicker } from './ReactionPicker';
import { replyPreviewText, replySenderName } from './replies';
import { canPinIn, clampPinIndex, nextPinIndex } from './pins';
import { SignVideoRecorder } from './SignVideoRecorder';
import type { SignVideoDraft } from './signVideo';
import { useVoiceRecorder } from './useVoiceRecorder';
import { VOICE_NOTE_MAX_MS } from './voiceNote';
import { VoiceNotePlayer } from './VoiceNotePlayer';

type Indicators = { typing: boolean; signing: boolean };

const INDICATOR_TTL_MS = 5000;
const TYPING_REFRESH_MS = 3000;
const TYPING_IDLE_MS = 4000;

export function ChatThreadScreen({
  conversation,
  currentUserId,
  onBack,
  onChanged,
}: {
  conversation: Conversation;
  currentUserId: number;
  onBack: () => void;
  onChanged: (conversation: Conversation | null) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat, api, profile } = useSession();
  const { placeCall, groupCalls, joinedGroup, startGroupCall, joinGroupCall } = useCalls();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [nextBefore, setNextBefore] = useState<number | null | undefined>(undefined);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [peerLastRead, setPeerLastRead] = useState(0);
  const [indicators, setIndicators] = useState<Indicators>({ typing: false, signing: false });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reactingId, setReactingId] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [pinned, setPinned] = useState<ChatMessage[]>([]);
  const [pinIndex, setPinIndex] = useState(0);
  const [notice, setNotice] = useNotice();
  const [peerOnline, setPeerOnline] = useState(() => peerOf(conversation)?.online === true);
  const voice = useVoiceRecorder();
  const voiceSending = useRef(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [signRecorderOpen, setSignRecorderOpen] = useState(false);
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [disappearingOpen, setDisappearingOpen] = useState(false);
  const [phraseSending, setPhraseSending] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [pendingJump, setPendingJump] = useState<number | null>(null);
  const listRef = useRef<FlatList<ThreadRow>>(null);
  const aacPhrases = readAccessibility(profile?.accessibility_settings).aacPhrases;
  const typingActive = useRef(false);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const conversationId = conversation.id;
  const peer = peerOf(conversation);
  const isGroup = conversation.kind === 'group';
  const title = conversationTitle(conversation);
  const composerLocked = isGroup && !canSendMessages(conversation, currentUserId);
  const reactingMessage = messages.find((message) => message.id === reactingId) ?? null;
  const shownPin = clampPinIndex(pinIndex, pinned.length);
  const pinnedNow = pinned[shownPin] ?? null;
  const pinLabel = pinned.length > 1 ? `Pinned message ${shownPin + 1} of ${pinned.length}` : 'Pinned message';

  const loadLatest = useCallback(async () => {
    try {
      const page = await chat.listMessages(conversationId);
      setMessages((current) => mergeMessages(current, page.results.slice().reverse()));
      setNextBefore((current) => (current === undefined ? page.next_before : current));
      await chat.markRead(conversationId);
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoaded(true);
    }
  }, [chat, conversationId]);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  const refreshPins = useCallback(
    () => chat.listPinned(conversationId).then(setPinned).catch((caught: unknown) => setError(errorMessage(caught))),
    [chat, conversationId],
  );

  useEffect(() => {
    void refreshPins();
  }, [refreshPins]);

  useEffect(() => {
    if (!indicators.typing) return;
    const timer = setTimeout(() => setIndicators((previous) => ({ ...previous, typing: false })), INDICATOR_TTL_MS);
    return () => clearTimeout(timer);
  }, [indicators.typing]);

  useEffect(() => {
    if (!indicators.signing) return;
    const timer = setTimeout(() => setIndicators((previous) => ({ ...previous, signing: false })), INDICATOR_TTL_MS);
    return () => clearTimeout(timer);
  }, [indicators.signing]);

  useInboxEvents({
    onEvent: (event) => {
      if (event.type !== 'conversation.updated') return;
      if ((event.data as { conversation_id?: number }).conversation_id !== conversationId) return;
      chat.getConversation(conversationId).then(onChanged).catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 404) onChanged(null);
      });
    },
  });
  const { send: sendRealtime } = useRealtime(`/ws/chat/${conversationId}/`, {
    onEvent: (event: RealtimeEvent) => {
      if (event.type === 'message.created') {
        const message = event.data as ChatMessage;
        setMessages((current) => mergeMessages(current, [message]));
        if (!message.mine) chat.markRead(conversationId).catch(() => undefined);
      } else if (event.type === 'message.deleted') {
        const { id } = event.data as { id: number };
        setMessages((current) => current.filter((message) => message.id !== id));
      } else if (event.type === 'message.pins') {
        void refreshPins();
      } else if (event.type === 'message.reactions') {
        const { id, reactions } = event.data as { id: number; reactions: ChatMessage['reactions'] };
        setMessages((current) => current.map((message) => (message.id === id ? { ...message, reactions } : message)));
      } else if (event.type === 'poll.updated') {
        const { id, poll } = event.data as { id: number; poll: Poll };
        setMessages((current) => current.map((message) => (message.id === id ? { ...message, poll } : message)));
      } else if (event.type === 'read.updated') {
        const { user_id, last_read_id } = event.data as { user_id: number; last_read_id: number };
        if (user_id !== currentUserId) setPeerLastRead((previous) => Math.max(previous, last_read_id));
      } else if (event.type === 'presence.updated') {
        const { user_id, online } = event.data as { user_id: number; online: boolean };
        if (user_id === peer?.id) setPeerOnline(online);
      } else if (event.type === 'typing') {
        const { user_id, active } = event.data as { user_id: number; active: boolean };
        if (user_id !== currentUserId) setIndicators((previous) => ({ ...previous, typing: active }));
      } else if (event.type === 'signing') {
        const { user_id, active } = event.data as { user_id: number; active: boolean };
        if (user_id !== currentUserId) setIndicators((previous) => ({ ...previous, signing: active }));
      }
    },
    onOpen: loadLatest,
    refreshSession: () => api.fetchMe(),
  });

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  function stopTyping() {
    clearTimeout(typingTimer.current);
    if (!typingActive.current) return;
    typingActive.current = false;
    sendRealtime({ type: 'typing', active: false });
  }

  function onChangeText(value: string) {
    setText(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    if (!typingActive.current || Date.now() - lastTypingSent.current > TYPING_REFRESH_MS) {
      typingActive.current = true;
      lastTypingSent.current = Date.now();
      sendRealtime({ type: 'typing', active: true });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  }

  async function loadOlder() {
    if (!nextBefore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await chat.listMessages(conversationId, nextBefore);
      setMessages((current) => mergeMessages(current, page.results.slice().reverse()));
      setNextBefore(page.next_before);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function jumpToMessage(messageId: number) {
    if (!messages.some((message) => message.id === messageId)) {
      const older: ChatMessage[] = [];
      let cursor = nextBefore;
      setLoadingOlder(true);
      try {
        while (cursor && !older.some((message) => message.id === messageId)) {
          const page = await chat.listMessages(conversationId, cursor);
          older.push(...page.results);
          cursor = page.next_before;
        }
      } catch (caught) {
        setError(errorMessage(caught));
        setLoadingOlder(false);
        return;
      }
      setMessages((current) => mergeMessages(current, older.slice().reverse()));
      setNextBefore(cursor);
      setLoadingOlder(false);
      if (!older.some((message) => message.id === messageId)) {
        setNotice('That message is no longer in this chat.');
        return;
      }
    }
    setPendingJump(messageId);
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const message = await chat.sendText(conversationId, body, replyingTo?.id);
      setMessages((current) => mergeMessages(current, [message]));
      setReplyingTo(null);
      stopTyping();
      setText('');
      if (profile && readAccessibility(profile.accessibility_settings).autoSpeakTypedMessages) {
        speakText(body, profile.preferred_language, readAccessibility(profile.accessibility_settings).speechVoice)
          .then(({ defaultVoice }) => {
            if (defaultVoice) setNotice(DEFAULT_VOICE_NOTICE);
          })
          .catch((caught: unknown) => setError(errorMessage(caught)));
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  }

  async function startVoiceNote() {
    setError(null);
    try {
      const granted = await voice.start();
      if (!granted) setError('Allow microphone access to record voice notes.');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function sendVoiceNote() {
    if (voiceSending.current) return;
    voiceSending.current = true;
    setVoiceBusy(true);
    setError(null);
    try {
      const draft = await voice.finish();
      if (!draft) {
        setError('That voice note was empty. Try again.');
        return;
      }
      const message = await chat.sendVoiceNote(conversationId, draft, replyingTo?.id);
      setMessages((current) => mergeMessages(current, [message]));
      setReplyingTo(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      voiceSending.current = false;
      setVoiceBusy(false);
    }
  }

  async function deleteMessage(messageId: number) {
    setError(null);
    try {
      await chat.deleteMessage(messageId);
      setMessages((current) => current.filter((message) => message.id !== messageId));
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  function toggleReaction(message: ChatMessage, emoji: string) {
    const request = myReaction(message.reactions, currentUserId) === emoji
      ? chat.removeReaction(message.id)
      : chat.setReaction(message.id, emoji);
    request
      .then(({ reactions }) => {
        setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, reactions } : item)));
      })
      .catch((caught: unknown) => setError(errorMessage(caught)));
  }

  function togglePin(message: ChatMessage) {
    const request = pinned.some((item) => item.id === message.id)
      ? chat.unpinMessage(message.id)
      : chat.pinMessage(message.id);
    request.then(setPinned).catch((caught: unknown) => setError(errorMessage(caught)));
  }

  function confirmDeleteMessage(message: ChatMessage) {
    Alert.alert('Delete message?', 'It will be removed for everyone in this conversation.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteMessage(message.id) },
    ]);
  }

  async function sendPoll(draft: PollDraft) {
    const message = await chat.sendPoll(
      conversationId,
      draft.question,
      draft.options,
      draft.allowMultiple,
      draft.anonymous,
      replyingTo?.id,
    );
    setMessages((current) => mergeMessages(current, [message]));
    setReplyingTo(null);
    setPollOpen(false);
  }

  function closePoll(message: ChatMessage) {
    Alert.alert('Close poll?', 'People will no longer be able to vote. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Close poll',
        style: 'destructive',
        onPress: () => {
          chat.closePoll(message.id)
            .then(({ poll }) => {
              setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, poll } : item)));
            })
            .catch((caught: unknown) => setError(errorMessage(caught)));
        },
      },
    ]);
  }

  function votePoll(message: ChatMessage, optionId: number) {
    if (!message.poll) return;
    const next = toggleVote(myVoteIds(message.poll, currentUserId), optionId, message.poll.allow_multiple);
    chat.votePoll(message.id, next)
      .then(({ poll }) => {
        setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, poll } : item)));
      })
      .catch((caught: unknown) => setError(errorMessage(caught)));
  }

  async function sendSignClip(clip: SignVideoDraft) {
    const message = await chat.sendSignVideo(conversationId, clip, replyingTo?.id);
    setMessages((current) => mergeMessages(current, [message]));
    setReplyingTo(null);
    setSignRecorderOpen(false);
  }

  async function sendPhrase(phrase: string) {
    setPhraseSending(true);
    try {
      const message = await chat.sendAacSpeech(conversationId, phrase, replyingTo?.id);
      setMessages((current) => mergeMessages(current, [message]));
      setReplyingTo(null);
      setPhrasesOpen(false);
    } catch (caught) {
      setNotice(errorMessage(caught));
    } finally {
      setPhraseSending(false);
    }
  }

  function cancelVoiceNote() {
    voice.finish().catch(() => undefined);
  }

  useEffect(() => {
    if (voice.recording && voice.elapsedMs >= VOICE_NOTE_MAX_MS) void sendVoiceNote();
  }, [voice.recording, voice.elapsedMs]);

  const comingSoon = (feature: string) => setNotice(`Coming in a later update: ${feature}.`);

  async function startCall(media: 'audio' | 'video') {
    try {
      if (isGroup) {
        await startGroupCall(conversationId, media);
        return;
      }
      if (!peer) return;
      await placeCall(peer.id, media);
    } catch (caught) {
      setNotice(errorMessage(caught));
    }
  }

  const liveGroup = isGroup ? liveGroupCallFor(conversationId, groupCalls ?? []) : null;

  const now = new Date();
  const rows = threadRows(messages, now);

  useEffect(() => {
    if (pendingJump === null) return;
    const index = rows.findIndex((row) => row.kind === 'message' && row.message.id === pendingJump);
    if (index < 0) return;
    listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    setPendingJump(null);
  }, [pendingJump, rows]);
  const status = indicators.signing
    ? 'Signing...'
    : indicators.typing
      ? 'Typing...'
      : isGroup
        ? `Group • ${conversation.participants.length + 1} members`
        : peerOnline
          ? 'Online'
          : modeLabel(peer?.comm_mode ?? null);

  if (infoOpen && isGroup) {
    return (
      <GroupInfoScreen
        conversation={conversation}
        currentUserId={currentUserId}
        onBack={() => setInfoOpen(false)}
        onChanged={onChanged}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={12}>
          <ChevronLeft size={26} color={colors.primary} />
        </Pressable>
        <Pressable
          accessibilityRole={isGroup ? 'button' : undefined}
          accessibilityLabel={isGroup ? 'Group info' : undefined}
          disabled={!isGroup}
          onPress={() => setInfoOpen(true)}
          style={styles.headerIdentity}
        >
          {isGroup ? (
            <Avatar name={title} size={40} icon={<Users size={20} color={colors.muted} />} />
          ) : (
            <Avatar name={title} uri={peer?.profile_picture_url} size={40} online={peerOnline} />
          )}
          <View style={styles.headerText}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.status, (indicators.signing || indicators.typing) && styles.statusLive]} numberOfLines={1}>
              {status}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Disappearing messages"
          accessibilityValue={{ text: disappearingLabel(conversation.disappearing_seconds) }}
          onPress={() => setDisappearingOpen(true)}
          hitSlop={8}
        >
          <Timer size={22} color={conversation.disappearing_seconds ? colors.primary : colors.muted} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Search messages" onPress={() => setSearchOpen(true)} hitSlop={8}>
          <Search size={22} color={colors.primary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Voice call" onPress={() => startCall('audio')} hitSlop={8}>
          <Phone size={22} color={colors.primary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Video call" onPress={() => startCall('video')} hitSlop={8}>
          <Video size={24} color={colors.primary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {liveGroup && joinedGroup?.id !== liveGroup.id ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Group ${liveGroup.media === 'video' ? 'video' : 'voice'} call in progress, ${liveGroup.participants.length} on call. Join`}
            onPress={() => joinGroupCall(liveGroup).catch((caught: unknown) => setNotice(errorMessage(caught)))}
            style={styles.pinBanner}
          >
            <Phone size={18} color={colors.primary} />
            <View style={styles.pinText}>
              <Text style={styles.pinLabel}>Group call in progress</Text>
              <Text numberOfLines={1} style={styles.pinPreview}>
                {liveGroup.participants.length} on call · Tap to join
              </Text>
            </View>
          </Pressable>
        ) : null}
        {pinnedNow ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${pinLabel}: ${replyPreviewText(pinnedNow)}. Tap to go to it`}
            onPress={() => {
              setPinIndex(nextPinIndex(shownPin, pinned.length));
              void jumpToMessage(pinnedNow.id);
            }}
            style={styles.pinBanner}
          >
            <Pin size={18} color={colors.primary} />
            <View style={styles.pinText}>
              <Text style={styles.pinLabel}>{pinLabel}</Text>
              <Text numberOfLines={1} style={styles.pinPreview}>
                {replyPreviewText(pinnedNow)}
              </Text>
            </View>
          </Pressable>
        ) : null}
        <FlatList
          ref={listRef}
          inverted
          data={rows}
          onScrollToIndexFailed={(info) =>
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })
          }
          keyExtractor={(row) => row.key}
          renderItem={({ item }) => (
            <ThreadItem
              row={item}
              peerLastRead={peerLastRead}
              currentUserId={currentUserId}
              onComingSoon={comingSoon}
              onOpenActions={setReactingId}
              onToggleReaction={toggleReaction}
              onVote={votePoll}
              canClosePoll={(message) => canClosePoll(conversation, message, currentUserId)}
              onClosePoll={closePoll}
              senderName={(senderId) => replySenderName(conversation, senderId, currentUserId)}
            />
          )}
          onEndReached={loadOlder}
          onEndReachedThreshold={0.3}
          contentContainerStyle={styles.thread}
          ListEmptyComponent={loaded ? <Text style={styles.empty}>Say hello to start the conversation.</Text> : <ActivityIndicator color={colors.primary} />}
          ListFooterComponent={loadingOlder ? <ActivityIndicator color={colors.primary} /> : undefined}
        />

        <ErrorText message={error} />
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        ) : null}

        {composerLocked ? (
          <Text style={styles.systemNotice}>Only admins can send messages in this group.</Text>
        ) : (
          <>
            <View style={styles.chips}>
              <ChatChip icon={<Camera size={18} color={colors.subtle} />} label="Sign clip" onPress={() => setSignRecorderOpen(true)} />
              <ChatChip icon={<MessageSquare size={18} color={colors.subtle} />} label="AAC" onPress={() => setPhrasesOpen(true)} />
              <ChatChip icon={<BarChart3 size={18} color={colors.subtle} />} label="Poll" onPress={() => setPollOpen(true)} />
            </View>

            {replyingTo ? (
              <View style={styles.replyBar}>
                <View style={styles.replyBarText}>
                  <Text style={styles.replyBarLabel}>
                    {`Replying to ${replySenderName(conversation, replyingTo.sender_id, currentUserId)}`}
                  </Text>
                  <Text numberOfLines={1} style={styles.replyBarPreview}>
                    {replyPreviewText(replyingTo)}
                  </Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setReplyingTo(null)} hitSlop={8}>
                  <X size={20} color={colors.subtle} />
                </Pressable>
              </View>
            ) : null}

            <View style={styles.composer}>
              {voice.recording || voiceBusy ? (
                <>
                  <View style={styles.recordingBar} accessibilityLiveRegion="polite">
                    <View style={styles.recordingDot} />
                    <Text style={styles.recordingLabel}>
                      {voiceBusy ? 'Sending voice note...' : `Recording ${formatDuration(voice.elapsedMs)}`}
                    </Text>
                  </View>
                  <TextButton label="Cancel" onPress={cancelVoiceNote} disabled={voiceBusy} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Send voice note"
                    accessibilityState={{ disabled: voiceBusy }}
                    disabled={voiceBusy}
                    onPress={sendVoiceNote}
                    style={styles.send}
                  >
                    {voiceBusy ? <ActivityIndicator color={colors.onPrimary} /> : <Send size={20} color={colors.onPrimary} />}
                  </Pressable>
                </>
              ) : (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel="Attach" onPress={() => comingSoon('Attachments')} style={styles.roundControl}>
                    <Plus size={22} color={colors.subtle} />
                  </Pressable>
                  <View style={styles.inputShell}>
                    <TextInput
                      value={text}
                      onChangeText={onChangeText}
                      placeholder="Type a message..."
                      placeholderTextColor={colors.subtle}
                      multiline
                      accessibilityLabel="Message"
                      style={styles.input}
                    />
                    <Pressable accessibilityRole="button" accessibilityLabel="Record voice note" onPress={startVoiceNote} hitSlop={8}>
                      <Mic size={20} color={colors.subtle} />
                    </Pressable>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Send"
                    accessibilityState={{ disabled: !text.trim() || sending }}
                    disabled={!text.trim() || sending}
                    onPress={send}
                    style={[styles.send, (!text.trim() || sending) && styles.sendIdle]}
                  >
                    {sending ? <ActivityIndicator color={colors.onPrimary} /> : <Send size={20} color={colors.onPrimary} />}
                  </Pressable>
                </>
              )}
            </View>
          </>
        )}
      </KeyboardAvoidingView>
      {signRecorderOpen ? <SignVideoRecorder onClose={() => setSignRecorderOpen(false)} onSend={sendSignClip} /> : null}
      <PollComposer visible={pollOpen} onSubmit={sendPoll} onClose={() => setPollOpen(false)} />
      <DisappearingSheet
        visible={disappearingOpen}
        current={conversation.disappearing_seconds}
        canChange={canChangeDisappearingIn(conversation, currentUserId)}
        onPick={async (seconds) => {
          const updated = await chat.setDisappearing(conversation.id, seconds);
          onChanged(updated);
          setDisappearingOpen(false);
        }}
        onClose={() => setDisappearingOpen(false)}
      />
      <ReactionPicker
        visible={reactingId !== null}
        mineEmoji={reactingMessage ? myReaction(reactingMessage.reactions, currentUserId) : null}
        canDelete={reactingMessage?.mine ?? false}
        onPick={(emoji) => {
          setReactingId(null);
          if (reactingMessage) toggleReaction(reactingMessage, emoji);
        }}
        onReply={() => {
          setReactingId(null);
          if (reactingMessage) setReplyingTo(reactingMessage);
        }}
        canPin={reactingMessage ? canPinIn(conversation, currentUserId) : false}
        pinned={reactingMessage ? pinned.some((item) => item.id === reactingMessage.id) : false}
        onTogglePin={() => {
          setReactingId(null);
          if (reactingMessage) togglePin(reactingMessage);
        }}
        onDelete={() => {
          setReactingId(null);
          if (reactingMessage) confirmDeleteMessage(reactingMessage);
        }}
        onClose={() => setReactingId(null)}
      />
      <PhrasePicker
        visible={phrasesOpen}
        phrases={aacPhrases}
        sending={phraseSending}
        onPick={sendPhrase}
        onClose={() => setPhrasesOpen(false)}
      />
      {searchOpen ? (
        <MessageSearch
          conversationId={conversationId}
          onClose={() => setSearchOpen(false)}
          onJump={(messageId) => {
            setSearchOpen(false);
            void jumpToMessage(messageId);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function ThreadItem({
  row,
  peerLastRead,
  currentUserId,
  onComingSoon,
  onOpenActions,
  onToggleReaction,
  onVote,
  canClosePoll,
  onClosePoll,
  senderName,
}: {
  row: ThreadRow;
  peerLastRead: number;
  currentUserId: number;
  onComingSoon: (feature: string) => void;
  onOpenActions: (messageId: number) => void;
  onToggleReaction: (message: ChatMessage, emoji: string) => void;
  onVote: (message: ChatMessage, optionId: number) => void;
  canClosePoll: (message: ChatMessage) => boolean;
  onClosePoll: (message: ChatMessage) => void;
  senderName: (senderId: number) => string;
}) {
  const { styles } = useThemedStyles(createStyles);
  if (row.kind === 'day') {
    return (
      <View style={styles.dayWrap}>
        <Text style={styles.dayLabel}>{row.label}</Text>
      </View>
    );
  }
  const { message } = row;
  if (message.kind === 'system') {
    return (
      <View style={styles.dayWrap}>
        <Text style={styles.systemNotice}>{message.body}</Text>
      </View>
    );
  }
  const mine = message.mine;
  const chips = summarizeReactions(message.reactions, currentUserId);
  return (
    <View style={[styles.bubbleWrap, mine ? styles.alignEnd : styles.alignStart]}>
      <Pressable
        style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}
        onLongPress={() => onOpenActions(message.id)}
        accessibilityHint="Long press for reactions and options"
        accessibilityActions={[{ name: 'openActions', label: 'Reactions and options' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'openActions') onOpenActions(message.id);
        }}
      >
        {message.reply_to ? (
          <ReplyQuote reply={message.reply_to} senderName={senderName(message.reply_to.sender_id)} mine={mine} />
        ) : null}
        <MessageContent
          message={message}
          mine={mine}
          currentUserId={currentUserId}
          onComingSoon={onComingSoon}
          onVote={(optionId) => onVote(message, optionId)}
          canClosePoll={canClosePoll(message)}
          onClosePoll={() => onClosePoll(message)}
        />
      </Pressable>
      {chips.length > 0 ? (
        <View style={[styles.reactionRow, mine ? styles.alignEnd : styles.alignStart]}>
          {chips.map((chip) => (
            <Pressable
              key={chip.emoji}
              accessibilityRole="button"
              accessibilityLabel={`${chip.count} ${chip.label}${chip.mine ? ', includes you. Tap to remove yours' : '. Tap to add yours'}`}
              onPress={() => onToggleReaction(message, chip.emoji)}
              style={[styles.reactionChip, chip.mine && styles.reactionChipMine]}
            >
              <Text style={styles.reactionText}>{`${chip.emoji} ${chip.count}`}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={styles.meta}>
        <Text style={styles.time}>{formatClock(message.created_at)}</Text>
        {mine ? <Receipt state={receiptFor(message, peerLastRead)} /> : null}
      </View>
    </View>
  );
}

function ReplyQuote({ reply, senderName, mine }: { reply: ReplyPreview; senderName: string; mine: boolean }) {
  const { styles } = useThemedStyles(createStyles);
  const preview = replyPreviewText(reply);
  return (
    <View
      accessible
      accessibilityLabel={`Replying to ${senderName}: ${preview}`}
      style={[styles.quote, mine ? styles.quoteMine : styles.quoteTheirs]}
    >
      <Text style={[styles.quoteName, mine ? styles.quoteNameMine : styles.quoteNameTheirs]}>{senderName}</Text>
      <Text numberOfLines={2} style={[styles.quoteText, mine ? styles.quoteTextMine : styles.quoteTextTheirs]}>
        {preview}
      </Text>
    </View>
  );
}

function MessageContent({
  message,
  mine,
  currentUserId,
  onComingSoon,
  onVote,
  canClosePoll,
  onClosePoll,
}: {
  message: ChatMessage;
  mine: boolean;
  currentUserId: number;
  onComingSoon: (feature: string) => void;
  onVote: (optionId: number) => void;
  canClosePoll: boolean;
  onClosePoll: () => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const textColor = mine ? colors.onPrimary : colors.ink;
  if (message.kind === 'poll' && message.poll) {
    return (
      <PollBubble
        poll={message.poll}
        currentUserId={currentUserId}
        mine={mine}
        textColor={textColor}
        canClose={canClosePoll}
        onVote={onVote}
        onClose={onClosePoll}
      />
    );
  }
  if (message.kind === 'sign_video') {
    const label = message.body || 'Sign clip';
    return (
      <View style={styles.mediaCard}>
        {message.media_url ? (
          <SignClipPlayer url={message.media_url} label={label} autoPlay={!mine} />
        ) : (
          <Text style={[styles.mediaCaption, { color: textColor }]}>This sign clip is unavailable.</Text>
        )}
        <Text style={[styles.mediaCaption, { color: textColor }]}>{label}</Text>
      </View>
    );
  }
  if (message.kind === 'voice_note') {
    if (!message.media_url) return <Text style={[styles.mediaCaption, { color: textColor }]}>This voice note is unavailable.</Text>;
    return <VoiceNotePlayer url={message.media_url} durationMs={message.duration_ms} color={textColor} />;
  }
  if (message.kind === 'aac_speech') {
    return (
      <View style={styles.inline}>
        <Volume2 size={18} color={textColor} />
        <Text style={[styles.bodyText, { color: textColor }]}>“{message.body}”</Text>
      </View>
    );
  }
  return <Text style={[styles.bodyText, { color: textColor }]}>{message.body}</Text>;
}

function Receipt({ state }: { state: 'sent' | 'read' }) {
  const { colors } = useTheme();
  if (state === 'read') {
    return <CheckCheck size={16} color={colors.secondary} accessibilityLabel="Read" />;
  }
  return <Check size={16} color={colors.subtle} accessibilityLabel="Sent" />;
}

function ChatChip({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.chip}>
      {icon}
      <Text style={styles.chipLabel}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  status: { fontSize: 13, color: colors.muted },
  statusLive: { color: colors.primary, fontStyle: 'italic' },
  thread: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  empty: { ...type.caption, textAlign: 'center', padding: spacing.xl, transform: [{ scaleY: -1 }] },
  notice: { ...type.caption, textAlign: 'center', paddingTop: spacing.sm },
  dayWrap: { alignItems: 'center', paddingVertical: spacing.sm },
  systemNotice: { fontSize: 13, color: colors.muted, textAlign: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  dayLabel: {
    fontSize: 13,
    color: colors.muted,
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  bubbleWrap: { maxWidth: '80%', gap: spacing.xs, marginVertical: 2 },
  alignEnd: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  alignStart: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.md },
  bubbleMine: { backgroundColor: colors.secondary, borderBottomRightRadius: spacing.xs },
  bubbleTheirs: { backgroundColor: colors.selectedSurface, borderBottomLeftRadius: spacing.xs },
  bodyText: { fontSize: 16, lineHeight: 22 },
  quote: {
    borderLeftWidth: 3,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  quoteMine: { backgroundColor: 'rgba(255,255,255,0.2)', borderLeftColor: colors.onPrimary },
  quoteTheirs: { backgroundColor: colors.surface, borderLeftColor: colors.primary },
  quoteName: { ...type.caption, fontWeight: '700' },
  quoteNameMine: { color: colors.onPrimary },
  quoteNameTheirs: { color: colors.ink },
  quoteText: { ...type.caption },
  quoteTextMine: { color: colors.onPrimary },
  quoteTextTheirs: { color: colors.body },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    backgroundColor: colors.surface,
  },
  replyBarText: { flex: 1 },
  replyBarLabel: { ...type.caption, fontWeight: '700', color: colors.ink },
  replyBarPreview: { ...type.caption, color: colors.body },
  pinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pinText: { flex: 1 },
  pinLabel: { ...type.caption, fontWeight: '700', color: colors.ink },
  pinPreview: { ...type.caption, color: colors.body },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  mediaCard: { width: 220, gap: spacing.sm },
  mediaCaption: { fontSize: 15, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  reactionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: spacing.xs },
  reactionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 28,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reactionChipMine: { borderColor: colors.primary, borderWidth: 2 },
  reactionText: { fontSize: 14, color: colors.ink },
  time: { fontSize: 12, color: colors.muted },
  chips: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipLabel: { fontSize: 15, fontWeight: '600', color: colors.subtle },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  roundControl: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: spacing.sm, maxHeight: 120 },
  recordingBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  recordingLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  sendIdle: { backgroundColor: colors.primaryDisabled },
});
