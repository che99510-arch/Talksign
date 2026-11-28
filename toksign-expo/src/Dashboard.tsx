import React, { useState } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { C, SHADOW } from './theme';
import { Person, Tab } from './types';
import { useResponsive } from './utils';

const PEOPLE: Person[] = [
  { id: '1', name: 'Amara Okoye', face: '👩🏽', color: '#E3F2FD', mode: 'Signs BSL', last: 'Thank you for teaching me!', time: '9:42', unread: 2, online: true, about: 'Learning BSL every day 🤟', phone: '+44 7700 000001' },
  { id: '2', name: 'Tunde Ekwe', face: '👨🏾', color: '#E8F5E9', mode: 'Speaks', last: 'Can we call later?', time: 'Yesterday', online: false, about: 'Available', phone: '+44 7700 000002' },
  { id: '3', name: 'Grace Mbah', face: '👩🏿', color: '#FFF3E0', mode: 'Types', last: 'See you tomorrow 👋', time: 'Mon', online: true, about: 'Busy', phone: '+44 7700 000003' },
  { id: '4', name: 'BSL Support Group', face: '🤝', color: '#F3E5F5', mode: 'Group', last: 'James: Great session today!', time: 'Sun', unread: 5, online: false, about: 'BSL learners community', phone: '' },
  { id: '5', name: 'Dr. Aisha Patel', face: '👩🏽‍⚕️', color: '#E0F7FA', mode: 'Interpreter', last: 'Your next session is Friday', time: 'Sat', online: false, about: 'Certified BSL Interpreter', phone: '+44 7700 000005' },
];

const STATUS_LIST = [
  { id: 'me', name: 'My Status', face: '🙂', color: '#E3F2FD', time: 'Tap to add', isMe: true },
  { id: '1', name: 'Amara', face: '👩🏽', color: '#E3F2FD', time: '2 min ago', isMe: false },
  { id: '3', name: 'Grace', face: '👩🏿', color: '#FFF3E0', time: '1 hr ago', isMe: false },
];

type Props = {
  onChat: (p: Person) => void;
  onCall: (audio: boolean) => void;
  onCamera: () => void;
  onText: () => void;
  onLesson: () => void;
  onSettings: () => void;
};

export default function Dashboard(props: Props) {
  const [tab, setTab] = useState<Tab>('chats');
  const { horizontalPadding } = useResponsive();

  return (
    <View style={[s.root, { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: horizontalPadding > 18 ? horizontalPadding : 0 }]}>
      <StatusBar style="light" />
      <TopBar tab={tab} onSettings={props.onSettings} />
      <TabBar tab={tab} onSelect={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'chats' && <ChatsTab {...props} />}
        {tab === 'learn' && <LearnTab onText={props.onText} onLesson={props.onLesson} />}
        {tab === 'calls' && <CallsTab onCall={props.onCall} onCamera={props.onCamera} />}
        {tab === 'me' && <MeTab onSettings={props.onSettings} />}
      </View>
      <Pressable style={s.fab} onPress={() => props.onChat(PEOPLE[0])}>
        <Text style={s.fabIcon}>{tab === 'chats' ? '💬' : tab === 'calls' ? '📞' : '✏️'}</Text>
      </Pressable>
    </View>
  );
}

function TopBar({ tab, onSettings }: { tab: Tab; onSettings: () => void }) {
  return (
    <View style={s.topBar}>
      <Text style={s.topBarTitle}>
        tok<Text style={s.topBarAccent}>Sign</Text>
      </Text>
      <View style={s.topBarActions}>
        <Pressable style={s.topBarBtn}>
          <Text style={s.topBarBtnIcon}>🔍</Text>
        </Pressable>
        <Pressable style={s.topBarBtn} onPress={onSettings}>
          <Text style={s.topBarBtnIcon}>⋮</Text>
        </Pressable>
      </View>
    </View>
  );
}

function TabBar({ tab, onSelect }: { tab: Tab; onSelect: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: 'chats', label: 'Chats' },
    { id: 'learn', label: 'Learn' },
    { id: 'calls', label: 'Calls' },
    { id: 'me', label: 'Me' },
  ];
  return (
    <View style={s.tabBar}>
      {tabs.map((t) => (
        <Pressable key={t.id} onPress={() => onSelect(t.id)} style={s.tabItem}>
          <Text style={[s.tabLabel, tab === t.id && s.tabLabelActive]}>{t.label}</Text>
          {tab === t.id && <View style={s.tabUnderline} />}
        </Pressable>
      ))}
    </View>
  );
}

function ChatsTab({ onChat, onCall }: Props) {
  const [search, setSearch] = useState('');
  const filtered = PEOPLE.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
      {/* Search bar */}
      <View style={s.searchWrap}>
        <View style={s.searchBox}>
          <Text style={s.searchIcon}>🔍</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search or start new chat"
            placeholderTextColor={C.faint}
            style={s.searchInput}
          />
        </View>
      </View>

      {/* Status row */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.statusRow} contentContainerStyle={s.statusContent}>
        {STATUS_LIST.map((st) => (
          <Pressable key={st.id} style={s.statusItem}>
            <View style={[s.statusRing, st.isMe && s.statusRingMe]}>
              <View style={[s.statusAvatar, { backgroundColor: st.color }]}>
                <Text style={{ fontSize: 22 }}>{st.face}</Text>
                {st.isMe && <View style={s.statusAddBtn}><Text style={s.statusAddIcon}>+</Text></View>}
              </View>
            </View>
            <Text style={s.statusName} numberOfLines={1}>{st.name}</Text>
            <Text style={s.statusTime}>{st.time}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Chats list */}
      <View style={s.sectionHeader}>
        <Text style={s.sectionTitle}>Recent</Text>
      </View>
      {filtered.map((p, i) => (
        <ChatRow key={p.id} person={p} onPress={() => onChat(p)} showDivider={i < filtered.length - 1} />
      ))}
    </ScrollView>
  );
}

function ChatRow({ person, onPress, showDivider }: { person: Person; onPress: () => void; showDivider: boolean }) {
  return (
    <>
      <Pressable onPress={onPress} style={({ pressed }) => [s.chatRow, pressed && { backgroundColor: C.primaryLight }]}>
        <View style={s.chatRowAvatarWrap}>
          <View style={[s.chatRowAvatar, { backgroundColor: person.color }]}>
            <Text style={{ fontSize: 24 }}>{person.face}</Text>
          </View>
          {person.online && <View style={s.chatOnlineDot} />}
        </View>
        <View style={s.chatRowBody}>
          <View style={s.chatRowTop}>
            <Text style={s.chatRowName}>{person.name}</Text>
            <Text style={[s.chatRowTime, person.unread ? { color: C.primary } : {}]}>{person.time}</Text>
          </View>
          <View style={s.chatRowBottom}>
            <Text style={s.chatRowLast} numberOfLines={1}>{person.last}</Text>
            {person.unread ? (
              <View style={s.unreadBadge}>
                <Text style={s.unreadText}>{person.unread}</Text>
              </View>
            ) : (
              <Text style={s.chatRowMode}>{person.mode}</Text>
            )}
          </View>
        </View>
      </Pressable>
      {showDivider && <View style={s.chatDivider} />}
    </>
  );
}

function LearnTab({ onText, onLesson }: { onText: () => void; onLesson: () => void }) {
  const phraseList = [
    { text: 'Good morning', signs: ['GOOD', 'MORNING'] },
    { text: 'My name is …', signs: ['MY', 'NAME'] },
    { text: 'How are you?', signs: ['HOW', 'YOU'] },
    { text: 'Thank you', signs: ['THANK', 'YOU'] },
    { text: 'I need help', signs: ['I', 'NEED', 'HELP'] },
  ];
  return (
    <ScrollView contentContainerStyle={s.tabContent}>
      <Text style={s.tabHeading}>BSL Learning</Text>
      <Text style={s.tabSub}>Small steps make meaningful conversations.</Text>

      <Pressable onPress={onText} style={s.featureCard}>
        <View style={s.featureCardLeft}>
          <Text style={s.featureCardEmoji}>🤟</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.featureCardEyebrow}>SAY IT WITH SIGNS</Text>
          <Text style={s.featureCardTitle}>Text to Sign</Text>
          <Text style={s.featureCardSub}>Type a phrase and see BSL signs word by word.</Text>
        </View>
        <Text style={s.featureCardArrow}>›</Text>
      </Pressable>

      <Pressable onPress={onLesson} style={s.featureCard}>
        <View style={[s.featureCardLeft, { backgroundColor: '#E8F5E9' }]}>
          <Text style={s.featureCardEmoji}>📖</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.featureCardEyebrow}>STRUCTURED LESSONS</Text>
          <Text style={s.featureCardTitle}>Learn BSL</Text>
          <Text style={s.featureCardSub}>8 units from greetings to full conversations.</Text>
        </View>
        <Text style={s.featureCardArrow}>›</Text>
      </Pressable>

      <Text style={[s.sectionTitle, { marginTop: 20, marginBottom: 12 }]}>Phrasebook</Text>
      {phraseList.map((p) => (
        <Pressable key={p.text} onPress={onText} style={s.phraseRow}>
          <View style={s.phraseIcon}><Text style={{ fontSize: 18 }}>🖐️</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.phraseText}>{p.text}</Text>
            <Text style={s.phraseSigns}>{p.signs.join(' · ')}</Text>
          </View>
          <Text style={{ color: C.faint, fontSize: 18 }}>›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function CallsTab({ onCall, onCamera }: { onCall: (audio: boolean) => void; onCamera: () => void }) {
  const recentCalls = [
    { name: 'Amara Okoye', face: '👩🏽', color: '#E3F2FD', type: 'video', time: 'Today, 9:42', missed: false },
    { name: 'Tunde Ekwe', face: '👨🏾', color: '#E8F5E9', type: 'audio', time: 'Yesterday', missed: true },
    { name: 'Grace Mbah', face: '👩🏿', color: '#FFF3E0', type: 'video', time: 'Mon', missed: false },
  ];
  return (
    <ScrollView contentContainerStyle={s.tabContent}>
      <Text style={s.tabHeading}>Calls</Text>
      <View style={s.callBtnsRow}>
        <Pressable onPress={() => onCall(false)} style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: C.primaryLight }]}>
            <Text style={{ fontSize: 26 }}>📹</Text>
          </View>
          <Text style={s.callTypeBtnLabel}>Video Call</Text>
        </Pressable>
        <Pressable onPress={() => onCall(true)} style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: '#E8F5E9' }]}>
            <Text style={{ fontSize: 26 }}>📞</Text>
          </View>
          <Text style={s.callTypeBtnLabel}>Audio Call</Text>
        </Pressable>
        <Pressable onPress={onCamera} style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: '#FFF3E0' }]}>
            <Text style={{ fontSize: 26 }}>🤟</Text>
          </View>
          <Text style={s.callTypeBtnLabel}>Sign Camera</Text>
        </Pressable>
      </View>

      <Text style={[s.sectionTitle, { marginTop: 20, marginBottom: 12 }]}>Recent Calls</Text>
      {recentCalls.map((c, i) => (
        <View key={i} style={s.callRow}>
          <View style={[s.callRowAvatar, { backgroundColor: c.color }]}>
            <Text style={{ fontSize: 22 }}>{c.face}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.callRowName}>{c.name}</Text>
            <Text style={[s.callRowMeta, c.missed && { color: C.red }]}>
              {c.missed ? '↙ Missed · ' : c.type === 'video' ? '📹 ' : '📞 '}{c.time}
            </Text>
          </View>
          <Pressable onPress={() => onCall(c.type === 'audio')} style={s.callRowBtn}>
            <Text style={{ fontSize: 20 }}>{c.type === 'video' ? '📹' : '📞'}</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

function MeTab({ onSettings }: { onSettings: () => void }) {
  const self = { face: '🙂', color: '#E3F2FD' };
  return (
    <ScrollView contentContainerStyle={s.tabContent}>
      <View style={s.profileHero}>
        <View style={[s.profileAvatar, { backgroundColor: self.color }]}>
          <Text style={{ fontSize: 48 }}>{self.face}</Text>
        </View>
        <Text style={s.profileName}>You</Text>
        <Text style={s.profileAbout}>Sign language: BSL 🤟</Text>
        <Pressable style={s.profileEditBtn}>
          <Text style={s.profileEditText}>Edit Profile</Text>
        </Pressable>
      </View>

      <View style={s.statsRow}>
        {[{ n: '3', l: 'Day streak' }, { n: '12', l: 'Signs learned' }, { n: '4', l: 'Conversations' }].map((st) => (
          <View key={st.l} style={s.statCard}>
            <Text style={s.statNum}>{st.n}</Text>
            <Text style={s.statLabel}>{st.l}</Text>
          </View>
        ))}
      </View>

      {[
        { icon: '♿', label: 'Accessibility', sub: 'Captions, text size, motion' },
        { icon: '🔒', label: 'Privacy & Security', sub: 'Consent, data, permissions' },
        { icon: '🔔', label: 'Notifications', sub: 'Alerts, sounds, vibration' },
        { icon: '💬', label: 'Chats', sub: 'Backup, wallpaper, history' },
        { icon: '❓', label: 'Help', sub: 'FAQ, contact us, report' },
      ].map((item) => (
        <Pressable key={item.label} onPress={onSettings} style={s.meRow}>
          <View style={s.meRowIcon}><Text style={{ fontSize: 20 }}>{item.icon}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.meRowLabel}>{item.label}</Text>
            <Text style={s.meRowSub}>{item.sub}</Text>
          </View>
          <Text style={{ color: C.faint, fontSize: 18 }}>›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: C.primary,
    paddingBottom: 10, paddingHorizontal: 18,
  },
  topBarTitle: { fontSize: 24, fontWeight: '800', color: '#FFF', letterSpacing: -0.5 },
  topBarAccent: { color: '#A8D8FF' },
  topBarActions: { flexDirection: 'row', gap: 4 },
  topBarBtn: { padding: 8 },
  topBarBtnIcon: { fontSize: 20, color: '#FFF' },
  tabBar: {
    flexDirection: 'row', backgroundColor: C.primary,
    paddingHorizontal: 4, paddingBottom: 0,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  tabLabel: { fontSize: 13, fontWeight: '600', color: '#FFFFFFAA', letterSpacing: 0.3 },
  tabLabelActive: { color: '#FFF', fontWeight: '700' },
  tabUnderline: { height: 3, width: '60%', backgroundColor: '#FFF', borderRadius: 2, marginTop: 6 },
  searchWrap: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.bg },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.bgGrey, borderRadius: 24,
    paddingHorizontal: 14, height: 42,
  },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, fontSize: 14, color: C.ink },
  statusRow: { backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.line },
  statusContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 16 },
  statusItem: { alignItems: 'center', width: 68 },
  statusRing: {
    width: 58, height: 58, borderRadius: 29,
    borderWidth: 2.5, borderColor: C.primary,
    padding: 2, marginBottom: 5,
  },
  statusRingMe: { borderColor: C.line, borderStyle: 'dashed' },
  statusAvatar: {
    flex: 1, borderRadius: 26,
    alignItems: 'center', justifyContent: 'center', position: 'relative',
  },
  statusAddBtn: {
    position: 'absolute', right: -2, bottom: -2,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: C.white,
  },
  statusAddIcon: { color: '#FFF', fontSize: 12, fontWeight: '800', lineHeight: 14 },
  statusName: { fontSize: 11, color: C.inkMid, fontWeight: '600', textAlign: 'center' },
  statusTime: { fontSize: 10, color: C.faint, textAlign: 'center', marginTop: 1 },
  sectionHeader: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: C.bgGrey },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: C.muted, letterSpacing: 0.5, paddingHorizontal: 16 },
  chatRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: C.bg },
  chatRowAvatarWrap: { position: 'relative', marginRight: 14 },
  chatRowAvatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  chatOnlineDot: {
    position: 'absolute', right: 1, bottom: 1,
    width: 13, height: 13, borderRadius: 7,
    backgroundColor: C.online, borderWidth: 2, borderColor: C.white,
  },
  chatRowBody: { flex: 1 },
  chatRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  chatRowName: { fontSize: 16, fontWeight: '600', color: C.ink },
  chatRowTime: { fontSize: 12, color: C.muted },
  chatRowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chatRowLast: { flex: 1, fontSize: 13.5, color: C.muted, marginRight: 8 },
  chatRowMode: { fontSize: 11, color: C.faint },
  unreadBadge: {
    minWidth: 22, height: 22, borderRadius: 11,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  unreadText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  chatDivider: { height: 1, backgroundColor: C.line, marginLeft: 82 },
  fab: {
    position: 'absolute', right: 18,
    bottom: Platform.OS === 'ios' ? 30 : 20,
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    ...SHADOW.blue,
  },
  fabIcon: { fontSize: 26 },
  tabContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },
  tabHeading: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5, marginBottom: 4 },
  tabSub: { fontSize: 14, color: C.muted, marginBottom: 20, lineHeight: 20 },
  featureCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: C.white, borderRadius: 18, padding: 16, marginBottom: 12,
    ...SHADOW.sm,
  },
  featureCardLeft: {
    width: 52, height: 52, borderRadius: 16,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  featureCardEmoji: { fontSize: 26 },
  featureCardEyebrow: { fontSize: 9, fontWeight: '800', color: C.primary, letterSpacing: 1, marginBottom: 2 },
  featureCardTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  featureCardSub: { fontSize: 12.5, color: C.muted, marginTop: 2, lineHeight: 17 },
  featureCardArrow: { fontSize: 24, color: C.faint },
  phraseRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: C.white, borderRadius: 14, padding: 14, marginBottom: 8,
    ...SHADOW.sm,
  },
  phraseIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  phraseText: { fontSize: 14.5, fontWeight: '600', color: C.ink },
  phraseSigns: { fontSize: 11.5, color: C.muted, marginTop: 2 },
  callBtnsRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  callTypeBtn: { flex: 1, alignItems: 'center', gap: 8 },
  callTypeBtnIcon: {
    width: 64, height: 64, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', ...SHADOW.sm,
  },
  callTypeBtnLabel: { fontSize: 12, fontWeight: '600', color: C.inkMid },
  callRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  callRowAvatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  callRowName: { fontSize: 15, fontWeight: '600', color: C.ink },
  callRowMeta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  callRowBtn: { padding: 8 },
  profileHero: { alignItems: 'center', paddingVertical: 24 },
  profileAvatar: {
    width: 90, height: 90, borderRadius: 45,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12, ...SHADOW.sm,
  },
  profileName: { fontSize: 22, fontWeight: '800', color: C.ink },
  profileAbout: { fontSize: 14, color: C.muted, marginTop: 4 },
  profileEditBtn: {
    marginTop: 12, paddingHorizontal: 24, paddingVertical: 8,
    borderRadius: 999, borderWidth: 1.5, borderColor: C.primary,
  },
  profileEditText: { color: C.primary, fontWeight: '700', fontSize: 13 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  statCard: {
    flex: 1, backgroundColor: C.primaryLight, borderRadius: 16,
    alignItems: 'center', paddingVertical: 14, ...SHADOW.sm,
  },
  statNum: { fontSize: 22, fontWeight: '800', color: C.primary },
  statLabel: { fontSize: 11, color: C.muted, marginTop: 3, textAlign: 'center' },
  meRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  meRowIcon: {
    width: 42, height: 42, borderRadius: 13,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  meRowLabel: { fontSize: 15, fontWeight: '600', color: C.ink },
  meRowSub: { fontSize: 12, color: C.muted, marginTop: 2 },
});

export { PEOPLE };
