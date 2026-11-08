import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

const C = {
  bg: '#F1EFFB', bgDeep: '#E8E5F8', white: '#FFFFFF', surfaceAlt: '#F7F6FE',
  ink: '#1D1936', muted: '#8B87A8', faint: '#B9B5D2', accent: '#8168F6',
  accentA: '#9D8DF8', accentB: '#7B5CFA', green: '#3FBF7F', amber: '#F3A63B',
  red: '#F0625D', line: '#ECEAF5', blue: '#55A7DB',
};
type Tab = 'chats' | 'learn' | 'calls' | 'me';
type Page = null | 'chat' | 'text' | 'video' | 'audio' | 'camera' | 'lesson' | 'settings';
type IconName = string;
type Person = { name: string; initials: string; face: string; color: string; mode: string; last: string; time: string; unread?: number };

const people: Person[] = [
  { name: 'Amara Okoye', initials: 'AO', face: '👩🏽', color: '#E5DFFE', mode: 'Signs BSL', last: 'Thank you for teaching me!', time: '9:42', unread: 2 },
  { name: 'Tunde Ekwe', initials: 'TE', face: '👨🏾', color: '#DFF1F6', mode: 'Speaks', last: 'Can we call later?', time: 'Yesterday' },
  { name: 'Grace Mbah', initials: 'GM', face: '👩🏿‍🦱', color: '#FCE9DF', mode: 'Types', last: 'See you tomorrow 👋', time: 'Mon' },
];
const phraseList = [
  { text: 'Good morning', signs: ['GOOD', 'MORNING'] },
  { text: 'My name is …', signs: ['MY', 'NAME'] },
  { text: 'How are you?', signs: ['HOW', 'YOU'] },
  { text: 'Thank you', signs: ['THANK', 'YOU'] },
  { text: 'I need help', signs: ['I', 'NEED', 'HELP'] },
  { text: 'Where is the toilet?', signs: ['TOILET', 'WHERE'] },
];
const glossary = ['HELLO', 'THANK', 'YOU', 'HOW', 'GOOD', 'MORNING', 'MY', 'NAME', 'HELP', 'YES', 'NO', 'PLEASE', 'GOODBYE', 'HAPPY', 'FRIEND'];

const iconGlyphs: Record<string, string> = {
  settings: '⚙', video: '▣', 'arrow-up-right': '↗', 'arrow-right': '→',
  'arrow-left': '←', 'message-circle': '◉', 'book-open': '▤', user: '○',
  film: '▷', 'phone-call': '⌕', eye: '◉', 'wifi-off': '⌁', search: '⌕',
  'chevron-right': '›', camera: '▣', lock: '▣', sliders: '☷', 'edit-2': '✎',
  shield: '⬡', plus: '+', mic: '●', 'mic-off': '◌', 'video-off': '◫',
  'message-square': '▤', 'phone-off': '×', 'more-horizontal': '···',
  'volume-2': '◖', info: 'i', play: '▶', pause: 'Ⅱ', 'chevron-left': '‹',
  repeat: '↻', wind: '≈', smartphone: '▯', check: '✓', sparkles: '✦',
};
function Feather({ name, size = 18, color = C.ink }: { name: IconName; size?: number; color?: string }) {
  return <Text allowFontScaling={false} style={{ color, fontSize: size, fontWeight: '700', lineHeight: size + 3 }}>{iconGlyphs[name] ?? '·'}</Text>;
}
function LinearGradient({ colors, style, children }: { colors: string[]; style?: React.ComponentProps<typeof View>['style']; start?: object; end?: object; children?: React.ReactNode }) {
  return <View style={[{ backgroundColor: colors[colors.length - 1] ?? C.accent }, style]}>{children}</View>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('chats');
  const [page, setPage] = useState<Page>(null);
  const [person, setPerson] = useState<Person>(people[0]);
  const [phrase, setPhrase] = useState('Hello, how are you?');
  const [playing, setPlaying] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const [messages, setMessages] = useState(['Hey! How are you?', 'I’m doing well, thank you 😊', 'Thank you for teaching me!']);
  const [draft, setDraft] = useState('');
  const [lessonStep, setLessonStep] = useState(0);
  const [callPanel, setCallPanel] = useState<'captions' | 'sign' | 'text'>('captions');
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [settings, setSettings] = useState({ captions: true, highContrast: false, reduceMotion: false, haptics: true, signConsent: false });
  const [search, setSearch] = useState('');

  const words = useMemo(() => {
    const normalized = phrase.toUpperCase().replace(/[^A-Z\s]/g, ' ').split(/\s+/).filter(Boolean);
    return normalized.map((w) => glossary.includes(w) ? w : (w === 'ARE' ? 'YOU' : w));
  }, [phrase]);

  const openPage = (next: Page) => { setPage(next); if (next === 'lesson') setLessonStep(0); };
  const openChat = (p: Person) => { setPerson(p); setMessages(['Hey! How are you?', 'I’m doing well, thank you 😊', 'Thank you for teaching me!']); setPage('chat'); };
  const sendMessage = () => { const clean = draft.trim(); if (!clean) return; setMessages((m) => [...m, clean]); setDraft(''); };
  const goBack = () => { setPage(null); setPlaying(false); };

  return (
    <View style={styles.app}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      {page === null ? (
        <>
          {tab === 'chats' && <ChatsHome onChat={openChat} onCall={() => openPage('video')} onSettings={() => openPage('settings')} search={search} setSearch={setSearch} />}
          {tab === 'learn' && <LearnHome onText={() => openPage('text')} onLesson={() => openPage('lesson')} onSettings={() => openPage('settings')} onPhrase={(p) => { setPhrase(p); openPage('text'); }} />}
          {tab === 'calls' && <CallsHome onVideo={() => openPage('video')} onAudio={() => openPage('audio')} onCamera={() => openPage('camera')} onSettings={() => openPage('settings')} />}
          {tab === 'me' && <MeHome onSettings={() => openPage('settings')} />}
          <BottomNav current={tab} onSelect={setTab} />
        </>
      ) : (
        <>
          {page === 'chat' && <ChatPage person={person} messages={messages} draft={draft} setDraft={setDraft} onSend={sendMessage} onBack={goBack} onCall={() => openPage('video')} />}
          {page === 'text' && <TextToSignPage phrase={phrase} setPhrase={setPhrase} words={words} wordIndex={wordIndex} setWordIndex={setWordIndex} playing={playing} setPlaying={setPlaying} onBack={goBack} />}
          {(page === 'video' || page === 'audio') && <CallPage audio={page === 'audio'} panel={callPanel} setPanel={setCallPanel} micOn={micOn} setMicOn={setMicOn} cameraOn={cameraOn} setCameraOn={setCameraOn} onBack={goBack} />}
          {page === 'camera' && <SignCameraPage onBack={goBack} />}
          {page === 'lesson' && <LessonPage step={lessonStep} setStep={setLessonStep} onBack={goBack} />}
          {page === 'settings' && <SettingsPage settings={settings} setSettings={setSettings} onBack={goBack} />}
        </>
      )}
    </View>
  );
}

function BrandHeader({ action, onAction }: { action?: IconName; onAction?: () => void }) {
  return <View style={styles.brandHeader}>
    <View style={styles.brandLockup}><Logo size={42} /><Text style={styles.wordmark}><Text>tok</Text><Text style={{ color: C.accent }}>Sign</Text></Text></View>
    <View style={{ flex: 1 }} />
    {action && <IconButton name={action} onPress={onAction} />}
  </View>;
}
function Logo({ size = 42 }: { size?: number }) {
  return <LinearGradient colors={[C.accentA, C.accentB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.logo, { width: size, height: size, borderRadius: size * 0.3 }]}>
    <Text style={{ color: '#FFF', fontSize: size * 0.57, lineHeight: size * 0.72 }}>✋</Text>
  </LinearGradient>;
}
function IconButton({ name, onPress, active = false, size = 42 }: { name: IconName; onPress?: () => void; active?: boolean; size?: number }) {
  return <Pressable onPress={onPress} style={[styles.iconButton, { width: size, height: size, borderRadius: size / 2 }, active && styles.iconButtonActive]}>
    <Feather name={name} size={19} color={active ? '#FFF' : C.muted} />
  </Pressable>;
}
function PageHeader({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack: () => void; right?: React.ReactNode }) {
  return <View style={styles.pageHeader}><IconButton name="arrow-left" onPress={onBack} /><View style={{ flex: 1, marginLeft: 12 }}><Text style={styles.pageTitle}>{title}</Text>{subtitle && <Text style={styles.smallMuted}>{subtitle}</Text>}</View>{right}</View>;
}
function Avatar({ person, size = 54 }: { person: Person; size?: number }) {
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: person.color }]}><Text style={{ fontSize: size * .47 }}>{person.face}</Text><View style={styles.onlineDot} /></View>;
}
function SectionTitle({ children, right }: { children: React.ReactNode; right?: string }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionLabel}>{children}</Text>{right && <Text style={styles.sectionRight}>{right}</Text>}</View>;
}
function Card({ children, style, onPress }: { children: React.ReactNode; style?: React.ComponentProps<typeof View>['style']; onPress?: () => void }) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  return onPress ? <Pressable onPress={onPress} style={({ pressed }) => pressed ? { opacity: .9, transform: [{ scale: .99 }] } : undefined}>{content}</Pressable> : content;
}
function GradientButton({ title, icon, onPress }: { title: string; icon?: IconName; onPress: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: .88 }}><LinearGradient colors={[C.accentA, C.accentB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradientButton}>{icon && <Feather name={icon} color="#FFF" size={18} />}<Text style={styles.gradientButtonText}>{title}</Text></LinearGradient></Pressable>;
}
function PersonRow({ person, onPress }: { person: Person; onPress: () => void }) {
  return <Card onPress={onPress} style={styles.personRow}>
    <Avatar person={person} size={50} /><View style={styles.rowText}><View style={styles.nameLine}><Text style={styles.cardTitle}>{person.name}</Text><Text style={styles.smallMuted}>{person.time}</Text></View><View style={styles.nameLine}><Text style={styles.smallMuted} numberOfLines={1}>{person.last}</Text>{person.unread ? <View style={styles.unread}><Text style={styles.unreadText}>{person.unread}</Text></View> : <Text style={styles.tinyTag}>{person.mode}</Text>}</View></View>
  </Card>;
}

function ChatsHome({ onChat, onCall, onSettings, search, setSearch }: { onChat: (p: Person) => void; onCall: () => void; onSettings: () => void; search: string; setSearch: (s: string) => void }) {
  const filtered = people.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  return <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
    <BrandHeader action="settings" onAction={onSettings} />
    <View style={styles.greeting}><Text style={styles.eyebrow}>WELCOME BACK</Text><Text style={styles.display}>Good morning, 👋</Text><Text style={styles.bodyMuted}>Let’s make every conversation count.</Text></View>
    <Card style={styles.callCard} onPress={onCall}><LinearGradient colors={[C.accentA, C.accentB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.callGradient}>
      <View style={styles.callIcon}><Feather name="video" color="#FFF" size={23} /></View><View style={{ flex: 1 }}><Text style={styles.callTitle}>Start a call</Text><Text style={styles.callSubtitle}>Live captions + sign support</Text></View><Feather name="arrow-up-right" color="#FFF" size={20} />
    </LinearGradient></Card>
    <SectionTitle right="See all">Conversations</SectionTitle>
    <View style={styles.searchBox}><Feather name="search" size={17} color={C.muted} /><TextInput value={search} onChangeText={setSearch} placeholder="Search conversations" placeholderTextColor={C.faint} style={styles.searchInput} /></View>
    {filtered.map((p) => <PersonRow key={p.name} person={p} onPress={() => onChat(p)} />)}
    <View style={styles.demoNote}><Feather name="wifi-off" size={16} color={C.accent} /><Text style={styles.demoNoteText}>Demo mode is on · messages stay on this device</Text></View>
  </ScrollView>;
}

function LearnHome({ onText, onLesson, onSettings, onPhrase }: { onText: () => void; onLesson: () => void; onSettings: () => void; onPhrase: (p: string) => void }) {
  return <ScrollView contentContainerStyle={styles.scrollContent}>
    <BrandHeader action="settings" onAction={onSettings} />
    <View style={styles.greeting}><Text style={styles.eyebrow}>YOUR BSL JOURNEY</Text><Text style={styles.display}>Learn at your pace</Text><Text style={styles.bodyMuted}>Small steps make meaningful conversations.</Text></View>
    <Card style={styles.featureCard} onPress={onText}><View style={styles.featureIcon}><Feather name="film" color={C.accent} size={22} /></View><Text style={styles.featureEyebrow}>SAY IT WITH SIGNS</Text><Text style={styles.featureTitle}>Text to sign</Text><Text style={styles.featureBody}>Type a phrase and explore its BSL signs, one word at a time.</Text><View style={styles.inlineLink}><Text style={styles.linkText}>Try it now</Text><Feather name="arrow-right" color={C.accent} size={16} /></View><View style={styles.decorHand}><Text style={{ fontSize: 68 }}>🤟</Text></View></Card>
    <SectionTitle right="8 units">Your learning path</SectionTitle>
    <Card onPress={onLesson} style={styles.unitCard}><View style={styles.unitIcon}><Feather name="book-open" color={C.accent} size={20} /></View><View style={styles.rowText}><Text style={styles.cardTitle}>Greetings & introductions</Text><Text style={styles.smallMuted}>5 lessons · about 10 min</Text><View style={styles.progressTrack}><View style={styles.progressFill} /></View><Text style={styles.progressLabel}>1 of 5 lessons started</Text></View><Feather name="chevron-right" size={20} color={C.faint} /></Card>
    <View style={styles.practiceCard}><View style={styles.practiceBadge}><Feather name="repeat" color={C.accent} size={19} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>Daily practice</Text><Text style={styles.smallMuted}>A few minutes keeps signs fresh.</Text></View><Text style={styles.streak}>🔥 3</Text></View>
    <SectionTitle>Phrasebook</SectionTitle><Text style={[styles.bodyMuted, { marginTop: -7, marginBottom: 12 }]}>Useful everyday phrases with sign-by-sign support.</Text>
    {phraseList.map((p) => <Card key={p.text} style={styles.phraseRow} onPress={() => onPhrase(p.text)}><View style={styles.phraseMark}><Feather name="message-circle" size={18} color={C.accent} /></View><View style={styles.rowText}><Text style={styles.cardTitle}>{p.text}</Text><Text style={styles.smallMuted}>{p.signs.join('  ·  ')}</Text></View><Feather name="chevron-right" size={18} color={C.faint} /></Card>)}
  </ScrollView>;
}

function CallsHome({ onVideo, onAudio, onCamera, onSettings }: { onVideo: () => void; onAudio: () => void; onCamera: () => void; onSettings: () => void }) {
  return <ScrollView contentContainerStyle={styles.scrollContent}>
    <BrandHeader action="settings" onAction={onSettings} />
    <View style={styles.greeting}><Text style={styles.eyebrow}>CONNECT YOUR WAY</Text><Text style={styles.display}>Calls & interpreting</Text><Text style={styles.bodyMuted}>Communication support stays close throughout every call.</Text></View>
    <Card style={styles.callCard} onPress={onVideo}><LinearGradient colors={[C.accentA, C.accentB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.callGradient}><View style={styles.callIcon}><Feather name="video" color="#FFF" size={23} /></View><View style={{ flex: 1 }}><Text style={styles.callTitle}>Video call</Text><Text style={styles.callSubtitle}>Captions · sign · text</Text></View><Feather name="arrow-up-right" color="#FFF" size={20} /></LinearGradient></Card>
    <SectionTitle>More ways to connect</SectionTitle>
    <FeatureRow icon="phone-call" title="Audio call" subtitle="Voice calls with live captions" color={C.blue} onPress={onAudio} />
    <FeatureRow icon="eye" title="Sign camera" subtitle="Try sign-to-text recognition" color={C.accentA} onPress={onCamera} />
    <Card style={styles.infoCard}><View style={styles.infoIcon}><Feather name="shield" size={18} color={C.accent} /></View><Text style={styles.smallMuted}>AI sign and speech support can make mistakes. For important conversations, include a qualified interpreter.</Text></Card>
  </ScrollView>;
}
function FeatureRow({ icon, title, subtitle, color, onPress }: { icon: IconName; title: string; subtitle: string; color: string; onPress: () => void }) {
  return <Card style={styles.featureRow} onPress={onPress}><View style={[styles.featureRowIcon, { backgroundColor: color }]}><Feather name={icon} color="#FFF" size={20} /></View><View style={styles.rowText}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.smallMuted}>{subtitle}</Text></View><Feather name="chevron-right" size={20} color={C.faint} /></Card>;
}

function MeHome({ onSettings }: { onSettings: () => void }) {
  const self: Person = { name: 'You', initials: 'TS', face: '🙂', color: '#E5DFFE', mode: 'BSL', last: '', time: '' };
  return <ScrollView contentContainerStyle={styles.scrollContent}>
    <BrandHeader action="settings" onAction={onSettings} />
    <View style={styles.greeting}><Text style={styles.eyebrow}>YOUR TOKSIGN</Text><Text style={styles.display}>Your space</Text><Text style={styles.bodyMuted}>Make the app feel right for you.</Text></View>
    <Card style={styles.profileCard}><Avatar person={self} size={64} /><View style={{ marginLeft: 14, flex: 1 }}><Text style={styles.pageTitle}>You</Text><Text style={styles.smallMuted}>Sign language: BSL</Text></View><View style={styles.profileEdit}><Feather name="edit-2" size={16} color={C.accent} /></View></Card>
    <View style={styles.statsRow}><View style={styles.statCard}><Text style={styles.statNumber}>3</Text><Text style={styles.smallMuted}>day streak</Text></View><View style={styles.statCard}><Text style={styles.statNumber}>12</Text><Text style={styles.smallMuted}>signs learned</Text></View><View style={styles.statCard}><Text style={styles.statNumber}>4</Text><Text style={styles.smallMuted}>conversations</Text></View></View>
    <SectionTitle>Preferences</SectionTitle>
    <FeatureRow icon="sliders" title="Accessibility & privacy" subtitle="Text, captions, consent and more" color={C.accent} onPress={onSettings} />
    <FeatureRow icon="lock" title="Privacy & consent" subtitle="Choose how demo features work" color={C.blue} onPress={onSettings} />
    <Card style={styles.versionCard}><Logo size={30} /><View style={{ marginLeft: 11 }}><Text style={styles.cardTitle}>TokSign Expo preview</Text><Text style={styles.smallMuted}>Local demo · changes reset when you reload</Text></View></Card>
  </ScrollView>;
}

function BottomNav({ current, onSelect }: { current: Tab; onSelect: (tab: Tab) => void }) {
  const items: { id: Tab; icon: IconName; label: string }[] = [{ id: 'chats', icon: 'message-circle', label: 'Chats' }, { id: 'learn', icon: 'book-open', label: 'Learn' }, { id: 'calls', icon: 'video', label: 'Calls' }, { id: 'me', icon: 'user', label: 'Me' }];
  return <View style={styles.navWrap}><View style={styles.bottomNav}>{items.map((item) => { const selected = item.id === current; return <Pressable key={item.id} onPress={() => onSelect(item.id)} style={styles.navItem}><View style={[styles.navPill, selected && styles.navPillSelected]}><Feather name={item.icon} size={19} color={selected ? '#FFF' : C.muted} /></View><Text style={[styles.navLabel, selected && styles.navLabelSelected]}>{item.label}</Text></Pressable>; })}</View></View>;
}

function ChatPage({ person, messages, draft, setDraft, onSend, onBack, onCall }: { person: Person; messages: string[]; draft: string; setDraft: (s: string) => void; onSend: () => void; onBack: () => void; onCall: () => void }) {
  return <KeyboardAvoidingView style={styles.fullPage} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={12}>
    <View style={styles.chatHeader}><IconButton name="arrow-left" onPress={onBack} /><Avatar person={person} size={44} /><View style={styles.rowText}><Text style={styles.cardTitle}>{person.name}</Text><Text style={styles.smallMuted}>●  {person.mode}</Text></View><IconButton name="video" active onPress={onCall} /></View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.messagesArea}><View style={styles.dayPill}><Text style={styles.tinyTag}>TODAY</Text></View>
      {messages.map((message, i) => <View key={`${i}-${message}`} style={[styles.bubbleLine, i % 2 === 1 && styles.bubbleLineRight]}><View style={[styles.messageBubble, i % 2 === 1 ? styles.myBubble : styles.theirBubble]}><Text style={[styles.messageText, i % 2 === 1 && { color: '#FFF' }]}>{message}</Text><Text style={[styles.messageTime, i % 2 === 1 && { color: '#EAE5FF' }]}>{i > 2 ? 'Now' : ['9:38', '9:40', '9:42'][i]}</Text></View></View>)}
      <View style={styles.quickReplies}><Text style={styles.tinyTag}>QUICK PHRASES</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 9 }}>{['Hello!', 'Thank you', 'I need help'].map((p) => <Pressable key={p} onPress={() => setDraft(p)} style={styles.quickChip}><Text style={styles.smallMuted}>{p}</Text></Pressable>)}</ScrollView></View>
    </ScrollView>
    <View style={styles.composer}><IconButton name="plus" /><TextInput value={draft} onChangeText={setDraft} placeholder="Write a message…" placeholderTextColor={C.faint} style={styles.composerInput} onSubmitEditing={onSend} returnKeyType="send" /><Pressable onPress={onSend} style={styles.sendButton}><Feather name="arrow-up" size={19} color="#FFF" /></Pressable></View>
  </KeyboardAvoidingView>;
}

function TextToSignPage({ phrase, setPhrase, words, wordIndex, setWordIndex, playing, setPlaying, onBack }: { phrase: string; setPhrase: (s: string) => void; words: string[]; wordIndex: number; setWordIndex: (n: number) => void; playing: boolean; setPlaying: (b: boolean) => void; onBack: () => void }) {
  const setSample = (sample: string) => { setPhrase(sample); setWordIndex(0); setPlaying(false); };
  return <View style={styles.fullPage}><PageHeader title="Text to sign" subtitle="Explore phrase signs, word by word" onBack={onBack} />
    <ScrollView contentContainerStyle={styles.pageScroll} keyboardShouldPersistTaps="handled">
      <Text style={styles.fieldLabel}>YOUR PHRASE</Text><View style={styles.phraseInputCard}><TextInput value={phrase} onChangeText={(s) => { setPhrase(s); setWordIndex(0); }} multiline placeholder="Type something to say…" placeholderTextColor={C.faint} style={styles.phraseInput} /><Text style={styles.charCount}>{phrase.length}/120</Text></View>
      <Text style={[styles.fieldLabel, { marginTop: 21 }]}>TRY A QUICK PHRASE</Text><View style={styles.chipWrap}>{['Hello!', 'Thank you', 'How are you?', 'I need help'].map((p) => <Pressable key={p} onPress={() => setSample(p)} style={styles.quickChip}><Text style={styles.smallMuted}>{p}</Text></Pressable>)}</View>
      <Card style={styles.signViewer}><View style={styles.viewerTop}><View style={styles.liveDot} /><Text style={styles.tinyTag}>BSL SIGN LIBRARY</Text><View style={{ flex: 1 }} /><Feather name="volume-2" size={17} color={C.muted} /></View>
        <View style={styles.handStage}><LinearGradient colors={['#F2EFFF', '#E9E5FC']} style={styles.handHalo}><Text style={styles.handEmoji}>🖐🏽</Text></LinearGradient></View>
        <Text style={styles.gloss}>{words[Math.min(wordIndex, words.length - 1)] || 'HELLO'}</Text><Text style={styles.smallMuted}>Sign {Math.min(wordIndex + 1, Math.max(1, words.length))} of {Math.max(1, words.length)} · BSL</Text>
        <View style={styles.stepDots}>{words.slice(0, 9).map((w, i) => <View key={`${w}-${i}`} style={[styles.stepDot, i === wordIndex && styles.stepDotActive]} />)}</View>
        <View style={styles.viewerControls}><IconButton name="chevron-left" onPress={() => setWordIndex(Math.max(0, wordIndex - 1))} /><Pressable onPress={() => setPlaying(!playing)} style={styles.playButton}><Feather name={playing ? 'pause' : 'play'} size={18} color="#FFF" /><Text style={styles.playButtonText}>{playing ? 'Pause signs' : 'Play phrase'}</Text></Pressable><IconButton name="chevron-right" onPress={() => setWordIndex(Math.min(Math.max(0, words.length - 1), wordIndex + 1))} /></View>
      </Card>
      <Card style={styles.noteCard}><Feather name="info" color={C.accent} size={17} /><Text style={styles.smallMuted}>This preview displays validated vocabulary matches. It doesn’t translate full BSL grammar.</Text></Card>
    </ScrollView>
  </View>;
}

function CallPage({ audio, panel, setPanel, micOn, setMicOn, cameraOn, setCameraOn, onBack }: { audio: boolean; panel: 'captions' | 'sign' | 'text'; setPanel: (p: 'captions' | 'sign' | 'text') => void; micOn: boolean; setMicOn: (v: boolean) => void; cameraOn: boolean; setCameraOn: (v: boolean) => void; onBack: () => void }) {
  const [callText, setCallText] = useState('');
  const [captions, setCaptions] = useState(['Hey, good morning — did the call start okay?', 'I can see you perfectly now.']);
  const send = () => { if (callText.trim()) { setCaptions((c) => [...c, callText.trim()]); setCallText(''); setPanel('captions'); } };
  return <View style={styles.fullPage}>
    <View style={styles.callScreenHeader}><IconButton name="arrow-left" onPress={onBack} /><View style={styles.callStatus}><View style={styles.liveDot} /><Text style={styles.tinyTag}>{audio ? 'AUDIO CALL' : 'VIDEO CALL'} · 04:28</Text></View><IconButton name="more-horizontal" onPress={() => {}} /></View>
    <View style={[styles.videoStage, audio && { height: 212 }]}><LinearGradient colors={['#DCD6F6', '#A79AE7', '#7564C7']} style={StyleSheet.absoluteFill} />
      <View style={styles.videoGlowOne} /><View style={styles.videoGlowTwo} /><View style={styles.remotePerson}><Text style={{ fontSize: 84 }}>👩🏽</Text><Text style={styles.remoteName}>Amara</Text></View>
      {!audio && <View style={styles.selfPreview}><Text style={{ fontSize: 34 }}>{cameraOn ? '🙂' : '◉'}</Text><Text style={styles.selfPreviewLabel}>{cameraOn ? 'You' : 'Camera off'}</Text></View>}
      <View style={styles.callCaption}><Text style={styles.callCaptionLabel}>LIVE CAPTION</Text><Text style={styles.callCaptionText}>“{captions[captions.length - 1]}”</Text></View>
    </View>
    <View style={styles.callControls}><CallControl icon={micOn ? 'mic' : 'mic-off'} label={micOn ? 'Mute' : 'Unmute'} onPress={() => setMicOn(!micOn)} /><CallControl icon={cameraOn ? 'video' : 'video-off'} label={cameraOn ? 'Camera' : 'Video on'} onPress={() => setCameraOn(!cameraOn)} /><CallControl icon="message-square" label="Captions" onPress={() => setPanel('captions')} selected={panel === 'captions'} /><Pressable style={styles.endCall} onPress={onBack}><Feather name="phone-off" color="#FFF" size={20} /></Pressable></View>
    <View style={styles.interpreterPanel}><Text style={styles.panelHeading}>Interpreter panel</Text><View style={styles.panelTabs}>{(['captions', 'sign', 'text'] as const).map((t) => <Pressable key={t} onPress={() => setPanel(t)} style={[styles.panelTab, panel === t && styles.panelTabSelected]}><Text style={[styles.panelTabLabel, panel === t && styles.panelTabLabelSelected]}>{t === 'captions' ? 'Captions' : t === 'sign' ? 'Sign to text' : 'Text to sign'}</Text></Pressable>)}</View>
      {panel === 'captions' && <View style={styles.captionList}>{captions.slice(-2).map((line, i) => <Text key={`${i}-${line}`} style={[styles.captionLine, i === captions.slice(-2).length - 1 && styles.captionCurrent]}>{i === captions.slice(-2).length - 1 ? 'Amara  ·  ' : 'You  ·  '}{line}</Text>)}</View>}
      {panel === 'sign' && <View style={styles.inlinePanel}><View style={styles.confidenceDot} /><Text style={styles.glossMini}>HELLO! <Text style={styles.confidenceText}> · high confidence</Text></Text><Feather name="volume-2" size={17} color={C.accent} /></View>}
      {panel === 'text' && <View style={styles.callComposer}><TextInput value={callText} onChangeText={setCallText} onSubmitEditing={send} placeholder="Type to show your signs…" placeholderTextColor={C.faint} style={styles.callTextInput} /><Pressable onPress={send} style={styles.smallSend}><Feather name="arrow-up" color="#FFF" size={16} /></Pressable></View>}
    </View>
  </View>;
}
function CallControl({ icon, label, onPress, selected }: { icon: IconName; label: string; onPress: () => void; selected?: boolean }) {
  return <Pressable onPress={onPress} style={styles.callControl}><View style={[styles.callControlCircle, selected && { backgroundColor: C.accent }]}><Feather name={icon} size={19} color={selected ? '#FFF' : C.ink} /></View><Text style={styles.callControlLabel}>{label}</Text></Pressable>;
}

function SignCameraPage({ onBack }: { onBack: () => void }) {
  const [active, setActive] = useState(false);
  return <View style={styles.fullPage}><PageHeader title="Sign camera" subtitle="Sign-to-text demo" onBack={onBack} />
    <View style={styles.cameraStage}><LinearGradient colors={['#28253C', '#17152B']} style={StyleSheet.absoluteFill} /><View style={styles.cameraGuide}><View style={styles.cameraCornerTL} /><View style={styles.cameraCornerTR} /><View style={styles.cameraCornerBL} /><View style={styles.cameraCornerBR} /><Text style={{ fontSize: 78 }}>{active ? '🖐🏽' : '🤲🏽'}</Text><Text style={styles.cameraHint}>{active ? 'Hold your sign in frame' : 'Your camera preview appears here'}</Text></View><View style={styles.confidencePanel}><Text style={styles.tinyTag}>DEMO RECOGNITION</Text><Text style={styles.confidenceGloss}>{active ? 'HELLO' : 'Ready when you are'}</Text><View style={styles.confidenceMeter}><View style={[styles.confidenceFill, { width: active ? '87%' : '7%' }]} /></View><Text style={styles.smallMuted}>{active ? 'High confidence · 87%' : 'Camera access is not connected in this preview'}</Text></View></View>
    <GradientButton title={active ? 'Pause recognition' : 'Start demo recognition'} icon={active ? 'pause' : 'camera'} onPress={() => setActive(!active)} /><Text style={[styles.bodyMuted, { textAlign: 'center', marginHorizontal: 28, marginTop: 15 }]}>Your sign video stays on this screen in this local demo.</Text>
  </View>;
}

function LessonPage({ step, setStep, onBack }: { step: number; setStep: (n: number) => void; onBack: () => void }) {
  const signs = ['HELLO', 'GOOD', 'MORNING', 'THANK YOU', 'GOODBYE'];
  const done = step >= signs.length;
  const current = signs[Math.min(step, signs.length - 1)];
  return <View style={styles.fullPage}><PageHeader title="Greetings & introductions" subtitle="Lesson 1 of 5 · Say hello" onBack={onBack} right={<Text style={styles.lessonCount}>{done ? '5 / 5' : `${step + 1} / 5`}</Text>} />
    <View style={styles.lessonProgress}><View style={[styles.progressFill, { width: `${Math.min(100, step * 20 + 20)}%` }]} /></View>
    <ScrollView contentContainerStyle={styles.lessonBody}>
      <Text style={styles.eyebrow}>YOUR FIRST SIGN</Text><Text style={styles.display}>{done ? 'Beautifully done!' : current}</Text><Text style={styles.bodyMuted}>{done ? 'You finished this greeting lesson.' : 'Greet someone at the start of a chat or call.'}</Text>
      <Card style={styles.lessonSignCard}><View style={styles.lessonHand}><Text style={{ fontSize: 88 }}>{done ? '🎉' : '🖐🏽'}</Text></View><Text style={styles.gloss}>{done ? 'LESSON COMPLETE' : current}</Text><Text style={styles.smallMuted}>BSL · native signer validated</Text><View style={styles.lessonTip}><Feather name="sparkles" size={16} color={C.accent} /><Text style={styles.smallMuted}>{current === 'HELLO' ? 'A raised open hand with a small wave reads as hello. Eye contact carries the greeting as much as the hand.' : 'Follow the movement slowly. Facial expression and eye contact are part of the meaning.'}</Text></View></Card>
      <View style={styles.lessonStepRow}><View style={[styles.lessonStepDot, styles.lessonStepDone]}><Feather name="check" size={13} color="#FFF" /></View><View style={styles.lessonConnector} /><View style={[styles.lessonStepDot, step > 0 && styles.lessonStepDone]}>{step > 0 ? <Feather name="check" size={13} color="#FFF" /> : <Text style={styles.lessonStepNumber}>2</Text>}</View><View style={styles.lessonConnector} /><View style={styles.lessonStepDot}><Text style={styles.lessonStepNumber}>3</Text></View><Text style={styles.smallMuted}>Learn · Practice · Review</Text></View>
    </ScrollView>
    <View style={styles.lessonFooter}><GradientButton title={done ? 'Finish lesson' : step === signs.length - 1 ? 'Complete lesson' : 'I’ve got it · Next sign'} icon={done ? 'check' : 'arrow-right'} onPress={() => done ? onBack() : setStep(step + 1)} /></View>
  </View>;
}

function SettingsPage({ settings, setSettings, onBack }: { settings: { captions: boolean; highContrast: boolean; reduceMotion: boolean; haptics: boolean; signConsent: boolean }; setSettings: (s: any) => void; onBack: () => void }) {
  const toggle = (key: keyof typeof settings) => setSettings({ ...settings, [key]: !settings[key] });
  return <View style={styles.fullPage}><PageHeader title="Accessibility & privacy" subtitle="Your settings, your choice" onBack={onBack} /><ScrollView contentContainerStyle={styles.pageScroll}>
    <Text style={styles.fieldLabel}>ACCESSIBILITY</Text>
    <SettingRow icon="message-square" title="Live captions" subtitle="Show speech as readable text" value={settings.captions} onChange={() => toggle('captions')} />
    <SettingRow icon="eye" title="High contrast" subtitle="Strengthen text and borders" value={settings.highContrast} onChange={() => toggle('highContrast')} />
    <SettingRow icon="wind" title="Reduce motion" subtitle="Use simpler transitions" value={settings.reduceMotion} onChange={() => toggle('reduceMotion')} />
    <SettingRow icon="smartphone" title="Haptic feedback" subtitle="Small taps for key actions" value={settings.haptics} onChange={() => toggle('haptics')} />
    <Text style={[styles.fieldLabel, { marginTop: 24 }]}>PRIVACY & CONSENT</Text>
    <Card style={styles.consentCard}><View style={styles.consentIcon}><Feather name="shield" size={19} color={C.accent} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>Sign recognition demo</Text><Text style={styles.smallMuted}>Consent for future sign-video processing. This preview does not upload video.</Text></View></Card>
    <SettingRow icon="camera" title="Allow sign processing" subtitle="Optional · withdraw anytime" value={settings.signConsent} onChange={() => toggle('signConsent')} />
    <View style={styles.privacyNote}><Feather name="info" size={16} color={C.accent} /><Text style={styles.smallMuted}>TokSign helps with communication and can make mistakes. It does not replace a qualified human interpreter.</Text></View>
  </ScrollView></View>;
}
function SettingRow({ icon, title, subtitle, value, onChange }: { icon: IconName; title: string; subtitle: string; value: boolean; onChange: () => void }) {
  return <Card style={styles.settingRow}><View style={styles.settingIcon}><Feather name={icon} color={C.accent} size={18} /></View><View style={styles.rowText}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.smallMuted}>{subtitle}</Text></View><Switch value={value} onValueChange={onChange} trackColor={{ false: '#DAD7E8', true: C.accentA }} thumbColor="#FFF" /></Card>;
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: C.bg }, fullPage: { flex: 1, backgroundColor: C.bg }, scrollContent: { paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 54 : 28, paddingBottom: 112 }, pageScroll: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 30 },
  brandHeader: { height: 50, flexDirection: 'row', alignItems: 'center', marginBottom: 22 }, brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 8 }, logo: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }, wordmark: { fontSize: 23, color: C.ink, fontWeight: '800', letterSpacing: -1.1 },
  iconButton: { backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#9F99CC', shadowOpacity: .13, shadowRadius: 10, shadowOffset: { width: 3, height: 4 }, elevation: 2 }, iconButtonActive: { backgroundColor: C.accent }, card: { backgroundColor: C.white, borderRadius: 24, padding: 15, marginBottom: 12, shadowColor: '#A8A2CF', shadowOpacity: .12, shadowRadius: 17, shadowOffset: { width: 5, height: 7 }, elevation: 3 },
  greeting: { marginBottom: 20 }, eyebrow: { color: C.accent, fontWeight: '800', letterSpacing: 1.5, fontSize: 10, marginBottom: 7 }, display: { color: C.ink, fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -.9 }, bodyMuted: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 5 }, sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 12 }, sectionLabel: { color: C.ink, fontWeight: '800', fontSize: 17, letterSpacing: -.2 }, sectionRight: { color: C.accent, fontSize: 12, fontWeight: '700' },
  callCard: { overflow: 'hidden', padding: 0, borderRadius: 26, marginBottom: 3 }, callGradient: { minHeight: 90, paddingHorizontal: 17, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 13 }, callIcon: { height: 50, width: 50, borderRadius: 25, backgroundColor: '#FFFFFF33', alignItems: 'center', justifyContent: 'center' }, callTitle: { color: '#FFF', fontSize: 17, fontWeight: '800' }, callSubtitle: { color: '#F2EEFF', marginTop: 3, fontSize: 12 },
  searchBox: { height: 46, borderRadius: 16, backgroundColor: '#FFFFFFB8', paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 }, searchInput: { flex: 1, color: C.ink, fontSize: 13 }, personRow: { flexDirection: 'row', alignItems: 'center', padding: 13, marginBottom: 10, borderRadius: 22 }, avatar: { alignItems: 'center', justifyContent: 'center', position: 'relative' }, onlineDot: { height: 10, width: 10, borderRadius: 5, borderColor: '#FFF', borderWidth: 2, backgroundColor: C.green, position: 'absolute', right: 1, bottom: 1 }, rowText: { flex: 1, marginLeft: 12 }, nameLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }, cardTitle: { color: C.ink, fontSize: 14, fontWeight: '700' }, smallMuted: { color: C.muted, fontSize: 11.5, lineHeight: 16 }, tinyTag: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: .7 }, unread: { backgroundColor: C.accent, minWidth: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center' }, unreadText: { color: '#FFF', fontWeight: '800', fontSize: 10 }, demoNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 7 }, demoNoteText: { color: C.muted, fontSize: 10.5 },
  featureCard: { padding: 19, minHeight: 185, overflow: 'hidden', marginBottom: 0 }, featureIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#F0EDFF', justifyContent: 'center', alignItems: 'center', marginBottom: 14 }, featureEyebrow: { color: C.accent, fontSize: 9, fontWeight: '800', letterSpacing: 1.4 }, featureTitle: { color: C.ink, fontSize: 21, fontWeight: '800', marginTop: 3 }, featureBody: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 5, maxWidth: '72%' }, inlineLink: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13 }, linkText: { color: C.accent, fontWeight: '800', fontSize: 12 }, decorHand: { position: 'absolute', right: 11, bottom: 25, transform: [{ rotate: '-12deg' }] }, unitCard: { flexDirection: 'row', alignItems: 'center', padding: 14 }, unitIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#F0EDFF', alignItems: 'center', justifyContent: 'center' }, progressTrack: { height: 5, backgroundColor: '#EFEDFA', borderRadius: 4, marginTop: 9, overflow: 'hidden' }, progressFill: { width: '20%', height: '100%', backgroundColor: C.accent, borderRadius: 4 }, progressLabel: { color: C.muted, fontSize: 9.5, marginTop: 5 }, practiceCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E8E4F8', borderRadius: 20, padding: 13, marginBottom: 4 }, practiceBadge: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#FFF', justifyContent: 'center', alignItems: 'center' }, streak: { color: C.ink, fontSize: 14, fontWeight: '800' }, phraseRow: { flexDirection: 'row', alignItems: 'center', padding: 13, marginBottom: 9 }, phraseMark: { height: 36, width: 36, borderRadius: 12, backgroundColor: '#F0EDFF', justifyContent: 'center', alignItems: 'center' },
  featureRow: { flexDirection: 'row', alignItems: 'center', padding: 13, marginBottom: 10 }, featureRowIcon: { height: 43, width: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, infoCard: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 12, backgroundColor: '#F8F7FE' }, infoIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#EEEAFE', alignItems: 'center', justifyContent: 'center' },
  profileCard: { flexDirection: 'row', alignItems: 'center', padding: 17 }, profileEdit: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#F0EDFF', alignItems: 'center', justifyContent: 'center' }, statsRow: { flexDirection: 'row', gap: 9, marginBottom: 3 }, statCard: { backgroundColor: '#FFFFFFB8', borderRadius: 17, flex: 1, alignItems: 'center', paddingVertical: 13 }, statNumber: { color: C.accent, fontSize: 19, fontWeight: '800', marginBottom: 3 }, versionCard: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: '#F8F7FE' },
  navWrap: { position: 'absolute', left: 12, right: 12, bottom: Platform.OS === 'ios' ? 24 : 13 }, bottomNav: { height: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: '#FFFFFFF2', borderRadius: 26, paddingHorizontal: 7, shadowColor: '#8D86B6', shadowOpacity: .18, shadowRadius: 18, shadowOffset: { width: 0, height: 7 }, elevation: 10 }, navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }, navPill: { width: 44, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }, navPillSelected: { backgroundColor: C.accent }, navLabel: { color: C.muted, fontSize: 9.5, fontWeight: '600' }, navLabelSelected: { color: C.accent, fontWeight: '800' },
  pageHeader: { height: 74, paddingTop: Platform.OS === 'ios' ? 8 : 5, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center' }, pageTitle: { color: C.ink, fontWeight: '800', fontSize: 17 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: Platform.OS === 'ios' ? 52 : 23, paddingBottom: 12, gap: 10 }, messagesArea: { paddingHorizontal: 17, paddingBottom: 20, flexGrow: 1 }, dayPill: { alignSelf: 'center', backgroundColor: '#E6E3F4', paddingHorizontal: 13, paddingVertical: 6, borderRadius: 14, marginVertical: 12 }, bubbleLine: { flexDirection: 'row', justifyContent: 'flex-start', marginVertical: 5 }, bubbleLineRight: { justifyContent: 'flex-end' }, messageBubble: { maxWidth: '80%', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, borderRadius: 19 }, theirBubble: { backgroundColor: '#FFF', borderBottomLeftRadius: 6 }, myBubble: { backgroundColor: C.accent, borderBottomRightRadius: 6 }, messageText: { color: C.ink, fontSize: 14, lineHeight: 19 }, messageTime: { color: C.muted, fontSize: 9, alignSelf: 'flex-end', marginTop: 3 }, quickReplies: { marginTop: 18 }, quickChip: { paddingHorizontal: 13, paddingVertical: 9, backgroundColor: '#FFF', borderRadius: 16, marginRight: 8, borderWidth: 1, borderColor: C.line }, composer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9, gap: 8, backgroundColor: '#F8F7FE' }, composerInput: { flex: 1, minHeight: 43, maxHeight: 90, backgroundColor: '#FFF', borderRadius: 18, paddingHorizontal: 14, color: C.ink, fontSize: 13 }, sendButton: { height: 42, width: 42, borderRadius: 21, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { color: C.muted, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.3, marginBottom: 8 }, phraseInputCard: { backgroundColor: '#FFF', borderRadius: 20, padding: 14, minHeight: 94, shadowColor: '#A8A2CF', shadowOpacity: .1, shadowRadius: 10, elevation: 2 }, phraseInput: { color: C.ink, fontSize: 15, minHeight: 52, textAlignVertical: 'top' }, charCount: { color: C.faint, fontSize: 10, textAlign: 'right' }, chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginBottom: 19 }, signViewer: { alignItems: 'center', padding: 15, marginTop: 4, marginBottom: 12 }, viewerTop: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 7 }, liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.green }, handStage: { marginTop: 13, marginBottom: 8, height: 153, alignItems: 'center', justifyContent: 'center' }, handHalo: { width: 134, height: 134, borderRadius: 67, alignItems: 'center', justifyContent: 'center' }, handEmoji: { fontSize: 76 }, gloss: { color: C.ink, fontWeight: '900', fontSize: 21, letterSpacing: 1.2, marginTop: 2 }, stepDots: { flexDirection: 'row', gap: 5, marginTop: 12, marginBottom: 13 }, stepDot: { height: 5, width: 13, borderRadius: 3, backgroundColor: '#E5E2F2' }, stepDotActive: { width: 23, backgroundColor: C.accent }, viewerControls: { flexDirection: 'row', alignItems: 'center', gap: 12 }, playButton: { backgroundColor: C.accent, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 42, paddingHorizontal: 20 }, playButtonText: { color: '#FFF', fontSize: 12, fontWeight: '800' }, noteCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8F7FE' },
  callScreenHeader: { height: 62, paddingHorizontal: 17, paddingTop: Platform.OS === 'ios' ? 5 : 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, callStatus: { flexDirection: 'row', alignItems: 'center', gap: 7 }, videoStage: { height: '38%', minHeight: 245, maxHeight: 330, marginHorizontal: 14, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, videoGlowOne: { position: 'absolute', height: 240, width: 240, borderRadius: 120, backgroundColor: '#FFFFFF1C', top: -80, right: -40 }, videoGlowTwo: { position: 'absolute', height: 170, width: 170, borderRadius: 100, backgroundColor: '#FFFFFF16', left: -50, bottom: -50 }, remotePerson: { alignItems: 'center', marginTop: -12 }, remoteName: { color: '#FFF', fontWeight: '700', fontSize: 13, marginTop: 4 }, selfPreview: { position: 'absolute', right: 12, top: 12, width: 76, height: 95, borderRadius: 17, backgroundColor: '#FFFFFF44', alignItems: 'center', justifyContent: 'center' }, selfPreviewLabel: { color: '#FFF', fontSize: 9, marginTop: 3 }, callCaption: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: '#18162BCC', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 }, callCaptionLabel: { color: '#C5B9FF', fontSize: 8, letterSpacing: 1, fontWeight: '800', marginBottom: 4 }, callCaptionText: { color: '#FFF', fontSize: 11.5, lineHeight: 16 }, callControls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, paddingVertical: 14 }, callControl: { alignItems: 'center', gap: 4 }, callControlCircle: { width: 43, height: 43, borderRadius: 22, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, callControlLabel: { color: C.muted, fontSize: 9 }, endCall: { backgroundColor: C.red, width: 49, height: 43, borderRadius: 22, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '135deg' }] }, interpreterPanel: { flex: 1, marginHorizontal: 14, marginBottom: 12, padding: 14, backgroundColor: '#FFF', borderRadius: 23, shadowColor: '#A8A2CF', shadowOpacity: .12, shadowRadius: 12, elevation: 3 }, panelHeading: { color: C.ink, fontWeight: '800', fontSize: 13, marginBottom: 11 }, panelTabs: { flexDirection: 'row', gap: 5, backgroundColor: '#F4F2FA', padding: 4, borderRadius: 13 }, panelTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 }, panelTabSelected: { backgroundColor: '#FFF', shadowColor: '#A8A2CF', shadowOpacity: .12, shadowRadius: 5, elevation: 1 }, panelTabLabel: { fontSize: 9, fontWeight: '700', color: C.muted }, panelTabLabelSelected: { color: C.accent }, captionList: { paddingTop: 12 }, captionLine: { color: C.muted, fontSize: 11.5, lineHeight: 17, marginBottom: 6 }, captionCurrent: { color: C.ink, fontWeight: '600' }, inlinePanel: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 17 }, confidenceDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green }, glossMini: { flex: 1, color: C.ink, fontSize: 16, fontWeight: '900' }, confidenceText: { color: C.green, fontSize: 10, fontWeight: '600' }, callComposer: { flexDirection: 'row', gap: 8, marginTop: 12 }, callTextInput: { flex: 1, backgroundColor: '#F5F3FB', borderRadius: 13, height: 40, paddingHorizontal: 12, fontSize: 11, color: C.ink }, smallSend: { width: 40, height: 40, backgroundColor: C.accent, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  cameraStage: { flex: 1, margin: 15, borderRadius: 25, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }, cameraGuide: { height: 270, width: '78%', alignItems: 'center', justifyContent: 'center' }, cameraCornerTL: { position: 'absolute', top: 0, left: 0, width: 31, height: 31, borderTopWidth: 3, borderLeftWidth: 3, borderColor: '#FFFFFF9C', borderTopLeftRadius: 13 }, cameraCornerTR: { position: 'absolute', top: 0, right: 0, width: 31, height: 31, borderTopWidth: 3, borderRightWidth: 3, borderColor: '#FFFFFF9C', borderTopRightRadius: 13 }, cameraCornerBL: { position: 'absolute', bottom: 0, left: 0, width: 31, height: 31, borderBottomWidth: 3, borderLeftWidth: 3, borderColor: '#FFFFFF9C', borderBottomLeftRadius: 13 }, cameraCornerBR: { position: 'absolute', bottom: 0, right: 0, width: 31, height: 31, borderBottomWidth: 3, borderRightWidth: 3, borderColor: '#FFFFFF9C', borderBottomRightRadius: 13 }, cameraHint: { color: '#FFF', fontSize: 12, marginTop: 10 }, confidencePanel: { position: 'absolute', left: 13, right: 13, bottom: 13, backgroundColor: '#FFFFFFF2', padding: 13, borderRadius: 17 }, confidenceGloss: { color: C.ink, fontWeight: '900', fontSize: 17, marginTop: 7 }, confidenceMeter: { height: 5, borderRadius: 3, backgroundColor: '#EFEDFA', marginVertical: 7, overflow: 'hidden' }, confidenceFill: { backgroundColor: C.green, height: '100%' }, gradientButton: { minHeight: 51, borderRadius: 17, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginHorizontal: 18, paddingHorizontal: 16 }, gradientButtonText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  lessonCount: { color: C.accent, fontWeight: '800', fontSize: 12 }, lessonProgress: { height: 4, backgroundColor: '#E6E3F4', marginHorizontal: 20, borderRadius: 3, overflow: 'hidden' }, lessonBody: { paddingHorizontal: 22, paddingTop: 25, paddingBottom: 20 }, lessonSignCard: { marginTop: 24, alignItems: 'center', padding: 17 }, lessonHand: { height: 190, width: '100%', borderRadius: 18, backgroundColor: '#F2EFFF', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, lessonTip: { width: '100%', flexDirection: 'row', gap: 9, backgroundColor: '#F8F7FE', padding: 11, borderRadius: 14, marginTop: 17 }, lessonStepRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22, gap: 5 }, lessonStepDot: { width: 25, height: 25, borderRadius: 13, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line }, lessonStepDone: { backgroundColor: C.accent, borderColor: C.accent }, lessonStepNumber: { color: C.muted, fontSize: 10, fontWeight: '700' }, lessonConnector: { width: 28, height: 1, backgroundColor: '#D9D5EB' }, lessonFooter: { paddingBottom: Platform.OS === 'ios' ? 28 : 18 },
  consentCard: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#F8F7FE', marginBottom: 10 }, consentIcon: { height: 39, width: 39, borderRadius: 13, backgroundColor: '#EEEAFE', alignItems: 'center', justifyContent: 'center' }, settingRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 12, marginBottom: 9, borderRadius: 19 }, settingIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#F0EDFF', alignItems: 'center', justifyContent: 'center' }, privacyNote: { flexDirection: 'row', gap: 9, backgroundColor: '#E8E5F8', borderRadius: 16, padding: 13, marginTop: 17 },
});
