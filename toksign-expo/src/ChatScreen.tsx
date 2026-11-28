import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { C, SHADOW } from './theme';
import { Message, Person } from './types';

type Props = {
  person: Person;
  onBack: () => void;
  onCall: () => void;
  onVideoCall: () => void;
};

const INIT_MESSAGES: Message[] = [
  { id: '1', text: 'Hey! How are you doing? 😊', mine: false, time: '9:38', status: 'read', type: 'text' },
  { id: '2', text: 'I\'m doing really well, thank you! Just practising some BSL signs.', mine: true, time: '9:40', status: 'read', type: 'text' },
  { id: '3', text: 'That\'s amazing! Which signs are you learning?', mine: false, time: '9:41', status: 'read', type: 'text' },
  { id: '4', text: 'Greetings mostly — HELLO, GOOD MORNING, THANK YOU 🤟', mine: true, time: '9:42', status: 'read', type: 'text' },
  { id: '5', text: 'Thank you for teaching me!', mine: false, time: '9:43', status: 'read', type: 'text' },
];

export default function ChatScreen({ person, onBack, onCall, onVideoCall }: Props) {
  const [messages, setMessages] = useState<Message[]>(INIT_MESSAGES);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showAttach, setShowAttach] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [recording, setRecording] = useState(false);
  const [selectedMsg, setSelectedMsg] = useState<string | null>(null);
  const scrollRef = useRef<any>(null);

  const send = () => {
    const clean = draft.trim();
    if (!clean) return;
    const msg: Message = {
      id: Date.now().toString(),
      text: clean,
      mine: true,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'sent',
      type: 'text',
      replyTo: replyTo?.id,
    };
    setMessages((m) => [...m, msg]);
    setDraft('');
    setReplyTo(null);
    setShowAttach(false);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const deleteMsg = (id: string) => {
    setMessages((m) => m.filter((msg) => msg.id !== id));
    setSelectedMsg(null);
  };

  const quickPhrases = ['Hello! 👋', 'Thank you 🙏', 'I need help', 'Good morning ☀️', 'See you soon!'];

  return (
    <View style={s.root}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={onBack} style={s.backBtn}>
          <Text style={s.backArrow}>←</Text>
        </Pressable>
        <View style={s.avatarWrap}>
          <View style={[s.avatar, { backgroundColor: person.color }]}>
            <Text style={s.avatarEmoji}>{person.face}</Text>
          </View>
          {person.online && <View style={s.onlineDot} />}
        </View>
        <View style={s.headerInfo}>
          <Text style={s.headerName}>{person.name}</Text>
          <Text style={s.headerStatus}>
            {person.online ? '🟢 online' : `last seen ${person.time}`}
          </Text>
        </View>
        <View style={s.headerActions}>
          <Pressable onPress={onVideoCall} style={s.headerBtn}>
            <Text style={s.headerBtnIcon}>📹</Text>
          </Pressable>
          <Pressable onPress={onCall} style={s.headerBtn}>
            <Text style={s.headerBtnIcon}>📞</Text>
          </Pressable>
          <Pressable style={s.headerBtn}>
            <Text style={s.headerBtnIcon}>⋮</Text>
          </Pressable>
        </View>
      </View>

      {/* Context menu overlay */}
      {selectedMsg && (
        <Pressable style={s.overlay} onPress={() => setSelectedMsg(null)}>
          <View style={s.contextMenu}>
            {['Reply', 'Copy', 'Forward', 'Star', 'Delete'].map((action) => (
              <Pressable
                key={action}
                style={s.contextItem}
                onPress={() => {
                  if (action === 'Reply') {
                    const msg = messages.find((m) => m.id === selectedMsg);
                    if (msg) setReplyTo(msg);
                  }
                  if (action === 'Delete') deleteMsg(selectedMsg);
                  setSelectedMsg(null);
                }}
              >
                <Text style={[s.contextText, action === 'Delete' && { color: C.red }]}>
                  {action === 'Reply' ? '↩ ' : action === 'Copy' ? '📋 ' : action === 'Forward' ? '↪ ' : action === 'Star' ? '⭐ ' : '🗑 '}
                  {action}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {/* Messages */}
        <ScrollView
          ref={scrollRef}
          style={s.msgList}
          contentContainerStyle={s.msgContent}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          {/* Date pill */}
          <View style={s.datePill}>
            <Text style={s.datePillText}>TODAY</Text>
          </View>

          {/* Encryption notice */}
          <View style={s.encryptNote}>
            <Text style={s.encryptText}>
              🔒 Messages are end-to-end encrypted. No one outside this chat can read them.
            </Text>
          </View>

          {messages.map((msg) => {
            const replyMsg = msg.replyTo ? messages.find((m) => m.id === msg.replyTo) : null;
            return (
              <Pressable
                key={msg.id}
                onLongPress={() => setSelectedMsg(msg.id)}
                style={[s.bubbleRow, msg.mine && s.bubbleRowMine]}
              >
                {!msg.mine && (
                  <View style={[s.bubbleAvatar, { backgroundColor: person.color }]}>
                    <Text style={{ fontSize: 13 }}>{person.face}</Text>
                  </View>
                )}
                <View style={[s.bubble, msg.mine ? s.bubbleMine : s.bubbleTheirs]}>
                  {replyMsg && (
                    <View style={[s.replyPreview, msg.mine && s.replyPreviewMine]}>
                      <View style={s.replyBar} />
                      <Text style={s.replyText} numberOfLines={1}>{replyMsg.text}</Text>
                    </View>
                  )}
                  {msg.type === 'voice' ? (
                    <View style={s.voiceMsg}>
                      <Text style={s.voiceIcon}>🎤</Text>
                      <View style={s.voiceWave}>
                        {[4, 8, 12, 6, 10, 14, 8, 5, 11, 7, 9, 13].map((h, i) => (
                          <View key={i} style={[s.voiceBar, { height: h, backgroundColor: msg.mine ? '#FFFFFF99' : C.primary + '99' }]} />
                        ))}
                      </View>
                      <Text style={[s.voiceDur, { color: msg.mine ? '#FFFFFFBB' : C.muted }]}>0:08</Text>
                    </View>
                  ) : (
                    <Text style={[s.bubbleText, msg.mine && s.bubbleTextMine]}>{msg.text}</Text>
                  )}
                  <View style={s.bubbleMeta}>
                    <Text style={[s.bubbleTime, msg.mine && s.bubbleTimeMine]}>{msg.time}</Text>
                    {msg.mine && (
                      <Text style={s.readTick}>
                        {msg.status === 'read' ? '✓✓' : msg.status === 'delivered' ? '✓✓' : '✓'}
                      </Text>
                    )}
                  </View>
                </View>
              </Pressable>
            );
          })}

          {/* Typing indicator */}
          <View style={s.bubbleRow}>
            <View style={[s.bubbleAvatar, { backgroundColor: person.color }]}>
              <Text style={{ fontSize: 13 }}>{person.face}</Text>
            </View>
            <View style={[s.bubble, s.bubbleTheirs, s.typingBubble]}>
              <Text style={s.typingDots}>● ● ●</Text>
            </View>
          </View>
        </ScrollView>

        {/* Quick phrases */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.quickBar}
          contentContainerStyle={s.quickBarContent}
        >
          {quickPhrases.map((p) => (
            <Pressable key={p} onPress={() => setDraft(p)} style={s.quickChip}>
              <Text style={s.quickChipText}>{p}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Reply preview */}
        {replyTo && (
          <View style={s.replyBar2}>
            <View style={s.replyBarAccent} />
            <View style={{ flex: 1 }}>
              <Text style={s.replyBarLabel}>Replying to</Text>
              <Text style={s.replyBarText} numberOfLines={1}>{replyTo.text}</Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} style={s.replyClose}>
              <Text style={s.replyCloseText}>✕</Text>
            </Pressable>
          </View>
        )}

        {/* Attachment panel */}
        {showAttach && (
          <View style={s.attachPanel}>
            {[
              { icon: '📷', label: 'Camera' },
              { icon: '🖼️', label: 'Gallery' },
              { icon: '📄', label: 'Document' },
              { icon: '📍', label: 'Location' },
              { icon: '👤', label: 'Contact' },
              { icon: '🤟', label: 'Sign clip' },
            ].map((item) => (
              <Pressable key={item.label} style={s.attachItem} onPress={() => setShowAttach(false)}>
                <View style={s.attachIcon}>
                  <Text style={{ fontSize: 24 }}>{item.icon}</Text>
                </View>
                <Text style={s.attachLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Composer */}
        <View style={s.composer}>
          <Pressable onPress={() => { setShowAttach(!showAttach); setShowEmoji(false); }} style={s.composerBtn}>
            <Text style={s.composerBtnIcon}>{showAttach ? '✕' : '📎'}</Text>
          </Pressable>
          <View style={s.inputWrap}>
            <Pressable onPress={() => setShowEmoji(!showEmoji)} style={s.emojiBtn}>
              <Text style={{ fontSize: 20 }}>😊</Text>
            </Pressable>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message"
              placeholderTextColor={C.faint}
              style={s.input}
              multiline
              maxLength={1000}
              onSubmitEditing={send}
            />
          </View>
          {draft.trim() ? (
            <Pressable onPress={send} style={s.sendBtn}>
              <Text style={s.sendIcon}>➤</Text>
            </Pressable>
          ) : (
            <Pressable
              onPressIn={() => setRecording(true)}
              onPressOut={() => setRecording(false)}
              style={[s.sendBtn, recording && { backgroundColor: C.red }]}
            >
              <Text style={s.sendIcon}>{recording ? '⏹' : '🎤'}</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#E8F0FE' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.primary,
    paddingBottom: 12, paddingHorizontal: 10, gap: 8,
  },
  backBtn: { padding: 6 },
  backArrow: { color: '#FFF', fontSize: 22, fontWeight: '700' },
  avatarWrap: { position: 'relative' },
  avatar: {
    width: 42, height: 42, borderRadius: 21,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 22 },
  onlineDot: {
    position: 'absolute', right: 0, bottom: 0,
    width: 11, height: 11, borderRadius: 6,
    backgroundColor: C.online, borderWidth: 2, borderColor: C.primary,
  },
  headerInfo: { flex: 1 },
  headerName: { color: '#FFF', fontWeight: '700', fontSize: 16 },
  headerStatus: { color: '#FFFFFFBB', fontSize: 11.5, marginTop: 1 },
  headerActions: { flexDirection: 'row', gap: 4 },
  headerBtn: { padding: 8 },
  headerBtnIcon: { fontSize: 20 },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: '#00000044', zIndex: 100, justifyContent: 'center', alignItems: 'center',
  },
  contextMenu: {
    backgroundColor: C.white, borderRadius: 16, overflow: 'hidden',
    width: 200, ...SHADOW.md,
  },
  contextItem: { paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: C.line },
  contextText: { fontSize: 15, color: C.ink, fontWeight: '500' },
  msgList: { flex: 1 },
  msgContent: { paddingHorizontal: 10, paddingTop: 10, paddingBottom: 10 },
  datePill: {
    alignSelf: 'center', backgroundColor: '#FFFFFFCC',
    paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, marginBottom: 10,
    ...SHADOW.sm,
  },
  datePillText: { color: C.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  encryptNote: {
    backgroundColor: '#FFF9C4', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14, marginHorizontal: 20,
  },
  encryptText: { color: '#795548', fontSize: 11.5, textAlign: 'center', lineHeight: 17 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 4, gap: 6 },
  bubbleRowMine: { flexDirection: 'row-reverse' },
  bubbleAvatar: {
    width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', marginBottom: 2,
  },
  bubble: {
    maxWidth: '78%', borderRadius: 18, paddingHorizontal: 12,
    paddingTop: 8, paddingBottom: 6, ...SHADOW.sm,
  },
  bubbleMine: {
    backgroundColor: C.myBubbleBlue,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: C.white,
    borderBottomLeftRadius: 4,
  },
  bubbleText: { fontSize: 14.5, color: C.ink, lineHeight: 20 },
  bubbleTextMine: { color: '#FFF' },
  bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 3 },
  bubbleTime: { fontSize: 10, color: C.muted },
  bubbleTimeMine: { color: '#FFFFFFBB' },
  readTick: { fontSize: 11, color: '#A8D8FF' },
  replyPreview: {
    flexDirection: 'row', backgroundColor: '#FFFFFF33',
    borderRadius: 8, padding: 6, marginBottom: 6, gap: 6,
  },
  replyPreviewMine: { backgroundColor: '#FFFFFF22' },
  replyBar: { width: 3, backgroundColor: '#A8D8FF', borderRadius: 2 },
  replyText: { flex: 1, fontSize: 12, color: '#FFFFFFCC' },
  voiceMsg: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  voiceIcon: { fontSize: 18 },
  voiceWave: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  voiceBar: { width: 3, borderRadius: 2 },
  voiceDur: { fontSize: 11 },
  typingBubble: { paddingVertical: 10, paddingHorizontal: 14 },
  typingDots: { color: C.muted, fontSize: 16, letterSpacing: 3 },
  quickBar: { backgroundColor: C.white, maxHeight: 46 },
  quickBarContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, flexDirection: 'row' },
  quickChip: {
    backgroundColor: C.primaryLight, borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 6,
    borderWidth: 1, borderColor: C.primary + '33',
  },
  quickChipText: { color: C.primary, fontSize: 12.5, fontWeight: '600' },
  replyBar2: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.white, paddingHorizontal: 14, paddingVertical: 10,
    borderTopWidth: 1, borderTopColor: C.line, gap: 10,
  },
  replyBarAccent: { width: 3, height: 36, backgroundColor: C.primary, borderRadius: 2 },
  replyBarLabel: { fontSize: 11, color: C.primary, fontWeight: '700' },
  replyBarText: { fontSize: 13, color: C.inkMid, marginTop: 2 },
  replyClose: { padding: 6 },
  replyCloseText: { color: C.muted, fontSize: 16 },
  attachPanel: {
    flexDirection: 'row', flexWrap: 'wrap',
    backgroundColor: C.white, padding: 16, gap: 12,
    borderTopWidth: 1, borderTopColor: C.line,
    justifyContent: 'space-around',
  },
  attachItem: { alignItems: 'center', gap: 6, width: 72 },
  attachIcon: {
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  attachLabel: { fontSize: 11, color: C.muted, fontWeight: '600' },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: C.white, paddingHorizontal: 8,
    paddingVertical: 8, gap: 8,
    borderTopWidth: 1, borderTopColor: C.line,
  },
  composerBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: C.bgGrey, alignItems: 'center', justifyContent: 'center',
  },
  composerBtnIcon: { fontSize: 20 },
  inputWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.bgGrey, borderRadius: 24,
    paddingHorizontal: 12, minHeight: 42, maxHeight: 100,
  },
  emojiBtn: { marginRight: 6 },
  input: { flex: 1, fontSize: 15, color: C.ink, paddingVertical: 8 },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    ...SHADOW.blue,
  },
  sendIcon: { color: '#FFF', fontSize: 18 },
});
