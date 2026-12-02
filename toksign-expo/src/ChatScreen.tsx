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
import {
  ArrowLeft, Camera, Check, CheckCheck, CornerUpLeft, CornerUpRight, Copy, EllipsisVertical,
  FileText, Hand, Image, Lock, MapPin, Mic, Paperclip, Phone, Send, Square, Star, Trash2,
  UserRound, Video, X, type LucideIcon,
} from 'lucide-react-native';
import Avatar from './Avatar';
import { C, SHADOW } from './theme';
import { Message, Person } from './types';

type Props = {
  person: Person;
  onBack: () => void;
  onCall: () => void;
  onVideoCall: () => void;
};

const INIT_MESSAGES: Message[] = [
  { id: '1', text: 'Hey! How are you doing?', mine: false, time: '9:38', status: 'read', type: 'text' },
  { id: '2', text: 'I\'m doing really well, thank you! Just practising some BSL signs.', mine: true, time: '9:40', status: 'read', type: 'text' },
  { id: '3', text: 'That\'s amazing! Which signs are you learning?', mine: false, time: '9:41', status: 'read', type: 'text' },
  { id: '4', text: 'Greetings mostly — HELLO, GOOD MORNING, THANK YOU', mine: true, time: '9:42', status: 'read', type: 'text' },
  { id: '5', text: 'Thank you for teaching me!', mine: false, time: '9:43', status: 'read', type: 'text' },
];

const QUICK_PHRASES = ['Hello!', 'Thank you', 'I need help', 'Good morning', 'See you soon!'];

const ATTACHMENTS: { label: string; Icon: LucideIcon }[] = [
  { label: 'Camera', Icon: Camera },
  { label: 'Gallery', Icon: Image },
  { label: 'Document', Icon: FileText },
  { label: 'Location', Icon: MapPin },
  { label: 'Contact', Icon: UserRound },
  { label: 'Sign clip', Icon: Hand },
];

const MESSAGE_ACTIONS: { label: string; Icon: LucideIcon; destructive?: boolean }[] = [
  { label: 'Reply', Icon: CornerUpLeft },
  { label: 'Copy', Icon: Copy },
  { label: 'Forward', Icon: CornerUpRight },
  { label: 'Star', Icon: Star },
  { label: 'Delete', Icon: Trash2, destructive: true },
];

export default function ChatScreen({ person, onBack, onCall, onVideoCall }: Props) {
  const [messages, setMessages] = useState<Message[]>(INIT_MESSAGES);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showAttach, setShowAttach] = useState(false);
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

  const runAction = (label: string) => {
    if (!selectedMsg) return;
    if (label === 'Reply') {
      const msg = messages.find((m) => m.id === selectedMsg);
      if (msg) setReplyTo(msg);
    }
    if (label === 'Delete') {
      deleteMsg(selectedMsg);
      return;
    }
    setSelectedMsg(null);
  };

  return (
    <View style={s.root}>
      <StatusBar style="light" />

      <View style={s.header}>
        <Pressable onPress={onBack} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Back to chats">
          <ArrowLeft size={24} color={C.white} strokeWidth={2} />
        </Pressable>
        <View style={s.avatarWrap}>
          <Avatar name={person.name} size={40} color={person.color} />
          {person.online && <View style={s.onlineDot} />}
        </View>
        <View style={s.headerInfo}>
          <Text style={s.headerName} numberOfLines={1}>{person.name}</Text>
          <Text style={s.headerStatus}>
            {person.online ? 'Online' : `Last seen ${person.time}`}
          </Text>
        </View>
        <View style={s.headerActions}>
          <Pressable onPress={onVideoCall} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Start video call">
            <Video size={22} color={C.white} strokeWidth={2} />
          </Pressable>
          <Pressable onPress={onCall} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Start audio call">
            <Phone size={22} color={C.white} strokeWidth={2} />
          </Pressable>
          <Pressable style={s.iconBtn} accessibilityRole="button" accessibilityLabel="More options">
            <EllipsisVertical size={22} color={C.white} strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      {selectedMsg && (
        <Pressable style={s.overlay} onPress={() => setSelectedMsg(null)} accessibilityLabel="Close message options">
          <View style={s.contextMenu} accessibilityViewIsModal>
            {MESSAGE_ACTIONS.map(({ label, Icon, destructive }) => (
              <Pressable
                key={label}
                style={({ pressed }) => [s.contextItem, pressed && { backgroundColor: C.bgGrey }]}
                onPress={() => runAction(label)}
                accessibilityRole="button"
                accessibilityLabel={label}
              >
                <Icon size={18} color={destructive ? C.red : C.inkMid} strokeWidth={2} />
                <Text style={[s.contextText, destructive && { color: C.red }]}>{label}</Text>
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
        <ScrollView
          ref={scrollRef}
          style={s.msgList}
          contentContainerStyle={s.msgContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          <View style={s.datePill}>
            <Text style={s.datePillText}>TODAY</Text>
          </View>

          <View style={s.encryptNote}>
            <Lock size={13} color="#795548" strokeWidth={2} />
            <Text style={s.encryptText}>
              Messages are end-to-end encrypted. No one outside this chat can read them.
            </Text>
          </View>

          {messages.map((msg) => {
            const replyMsg = msg.replyTo ? messages.find((m) => m.id === msg.replyTo) : null;
            return (
              <Pressable
                key={msg.id}
                onLongPress={() => setSelectedMsg(msg.id)}
                style={[s.bubbleRow, msg.mine && s.bubbleRowMine]}
                accessibilityLabel={`${msg.mine ? 'You' : person.name} at ${msg.time}: ${msg.type === 'voice' ? 'voice message' : msg.text}`}
                accessibilityHint="Long press for message options"
              >
                {!msg.mine && <Avatar name={person.name} size={28} color={person.color} />}
                <View style={[s.bubble, msg.mine ? s.bubbleMine : s.bubbleTheirs]}>
                  {replyMsg && (
                    <View style={[s.replyPreview, msg.mine && s.replyPreviewMine]}>
                      <View style={s.replyBar} />
                      <Text style={s.replyText} numberOfLines={1}>{replyMsg.text}</Text>
                    </View>
                  )}
                  {msg.type === 'voice' ? (
                    <View style={s.voiceMsg}>
                      <Mic size={18} color={msg.mine ? C.white : C.primary} strokeWidth={2} />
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
                    {msg.mine && <ReadStatus status={msg.status} />}
                  </View>
                </View>
              </Pressable>
            );
          })}

          <View style={s.bubbleRow} accessibilityLabel={`${person.name} is typing`}>
            <Avatar name={person.name} size={28} color={person.color} />
            <View style={[s.bubble, s.bubbleTheirs, s.typingBubble]}>
              <View style={s.typingDot} />
              <View style={s.typingDot} />
              <View style={s.typingDot} />
            </View>
          </View>
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.quickBar}
          contentContainerStyle={s.quickBarContent}
        >
          {QUICK_PHRASES.map((p) => (
            <Pressable
              key={p}
              onPress={() => setDraft(p)}
              style={({ pressed }) => [s.quickChip, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={`Insert phrase: ${p}`}
            >
              <Text style={s.quickChipText}>{p}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {replyTo && (
          <View style={s.replyBar2}>
            <View style={s.replyBarAccent} />
            <View style={{ flex: 1 }}>
              <Text style={s.replyBarLabel}>Replying to</Text>
              <Text style={s.replyBarText} numberOfLines={1}>{replyTo.text}</Text>
            </View>
            <Pressable
              onPress={() => setReplyTo(null)}
              style={s.iconBtn}
              accessibilityRole="button"
              accessibilityLabel="Cancel reply"
            >
              <X size={20} color={C.muted} strokeWidth={2} />
            </Pressable>
          </View>
        )}

        {showAttach && (
          <View style={s.attachPanel}>
            {ATTACHMENTS.map(({ label, Icon }) => (
              <Pressable
                key={label}
                style={({ pressed }) => [s.attachItem, pressed && { opacity: 0.8 }]}
                onPress={() => setShowAttach(false)}
                accessibilityRole="button"
                accessibilityLabel={label}
              >
                <View style={s.attachIcon}>
                  <Icon size={24} color={C.primary} strokeWidth={1.9} />
                </View>
                <Text style={s.attachLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={s.composer}>
          <Pressable
            onPress={() => setShowAttach(!showAttach)}
            style={s.composerBtn}
            accessibilityRole="button"
            accessibilityLabel={showAttach ? 'Close attachments' : 'Open attachments'}
          >
            {showAttach
              ? <X size={22} color={C.inkMid} strokeWidth={2} />
              : <Paperclip size={22} color={C.inkMid} strokeWidth={2} />}
          </Pressable>
          <View style={s.inputWrap}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message"
              placeholderTextColor={C.faint}
              style={s.input}
              multiline
              maxLength={1000}
              onSubmitEditing={send}
              accessibilityLabel="Message"
            />
          </View>
          {draft.trim() ? (
            <Pressable onPress={send} style={s.sendBtn} accessibilityRole="button" accessibilityLabel="Send message">
              <Send size={20} color={C.white} strokeWidth={2} />
            </Pressable>
          ) : (
            <Pressable
              onPressIn={() => setRecording(true)}
              onPressOut={() => setRecording(false)}
              style={[s.sendBtn, recording && { backgroundColor: C.red }]}
              accessibilityRole="button"
              accessibilityLabel={recording ? 'Stop recording' : 'Hold to record a voice message'}
            >
              {recording
                ? <Square size={18} color={C.white} strokeWidth={2} fill={C.white} />
                : <Mic size={20} color={C.white} strokeWidth={2} />}
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function ReadStatus({ status }: { status: Message['status'] }) {
  if (status === 'sent') return <Check size={13} color="#FFFFFFBB" strokeWidth={2.2} />;
  return <CheckCheck size={14} color={status === 'read' ? '#A8D8FF' : '#FFFFFFBB'} strokeWidth={2.2} />;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#E8F0FE' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.primary,
    paddingBottom: 10, paddingHorizontal: 8, gap: 6,
  },
  iconBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  avatarWrap: { position: 'relative' },
  onlineDot: {
    position: 'absolute', right: 0, bottom: 0,
    width: 12, height: 12, borderRadius: 6,
    backgroundColor: C.online, borderWidth: 2, borderColor: C.primary,
  },
  headerInfo: { flex: 1 },
  headerName: { color: C.white, fontWeight: '700', fontSize: 16 },
  headerStatus: { color: '#FFFFFFCC', fontSize: 12, marginTop: 1 },
  headerActions: { flexDirection: 'row' },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: '#0B1A2E66', zIndex: 100, justifyContent: 'center', alignItems: 'center',
  },
  contextMenu: {
    backgroundColor: C.white, borderRadius: 16, overflow: 'hidden',
    width: 220, ...SHADOW.md,
  },
  contextItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    minHeight: 52, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  contextText: { fontSize: 15, color: C.ink, fontWeight: '500' },
  msgList: { flex: 1 },
  msgContent: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12 },
  datePill: {
    alignSelf: 'center', backgroundColor: C.white,
    paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, marginBottom: 12,
    ...SHADOW.sm,
  },
  datePillText: { color: C.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  encryptNote: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#FFF8D6', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14, marginHorizontal: 16,
  },
  encryptText: { flexShrink: 1, color: '#6D4C41', fontSize: 12, textAlign: 'center', lineHeight: 17 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 6, gap: 6 },
  bubbleRowMine: { flexDirection: 'row-reverse' },
  bubble: {
    maxWidth: '78%', borderRadius: 18, paddingHorizontal: 12,
    paddingTop: 8, paddingBottom: 6, ...SHADOW.sm,
  },
  bubbleMine: { backgroundColor: C.myBubbleBlue, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: C.white, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, color: C.ink, lineHeight: 21 },
  bubbleTextMine: { color: C.white },
  bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 3 },
  bubbleTime: { fontSize: 11, color: C.muted },
  bubbleTimeMine: { color: '#FFFFFFCC' },
  replyPreview: {
    flexDirection: 'row', backgroundColor: '#FFFFFF33',
    borderRadius: 8, padding: 6, marginBottom: 6, gap: 6,
  },
  replyPreviewMine: { backgroundColor: '#FFFFFF22' },
  replyBar: { width: 3, backgroundColor: '#A8D8FF', borderRadius: 2 },
  replyText: { flex: 1, fontSize: 12, color: '#FFFFFFDD' },
  voiceMsg: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  voiceWave: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  voiceBar: { width: 3, borderRadius: 2 },
  voiceDur: { fontSize: 11 },
  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 14 },
  typingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.faint },
  quickBar: { backgroundColor: C.white, maxHeight: 52, flexGrow: 0 },
  quickBarContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, flexDirection: 'row' },
  quickChip: {
    backgroundColor: C.primaryLight, borderRadius: 999,
    paddingHorizontal: 14, minHeight: 36, justifyContent: 'center',
    borderWidth: 1, borderColor: C.primary + '33',
  },
  quickChipText: { color: C.primaryDark, fontSize: 13, fontWeight: '600' },
  replyBar2: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.white, paddingLeft: 14, paddingRight: 4, paddingVertical: 6,
    borderTopWidth: 1, borderTopColor: C.line, gap: 10,
  },
  replyBarAccent: { width: 3, height: 36, backgroundColor: C.primary, borderRadius: 2 },
  replyBarLabel: { fontSize: 11, color: C.primary, fontWeight: '700' },
  replyBarText: { fontSize: 13, color: C.inkMid, marginTop: 2 },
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
  attachLabel: { fontSize: 12, color: C.inkMid, fontWeight: '600' },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end',
    backgroundColor: C.white, paddingHorizontal: 8,
    paddingVertical: 8, gap: 8,
    borderTopWidth: 1, borderTopColor: C.line,
  },
  composerBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: C.bgGrey, alignItems: 'center', justifyContent: 'center',
  },
  inputWrap: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.bgGrey, borderRadius: 22,
    paddingHorizontal: 14, minHeight: 44, maxHeight: 120,
  },
  input: { flex: 1, fontSize: 15, color: C.ink, paddingVertical: 10 },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    ...SHADOW.blue,
  },
});
