import React, { useState } from 'react';
import {
  Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from './AuthContext';
import { C, SHADOW } from './theme';
import { CommMode, Person, PreferredLanguage, Tab, UserPatch } from './types';
import { useResponsive } from './utils';

const PEOPLE: Person[] = [
  { id: '1', name: 'Amara Okoye', face: '👩🏽', color: '#E3F2FD', mode: 'Signs BSL', last: 'Thank you for teaching me!', time: '9:42', unread: 2, online: true, about: 'Learning BSL every day 🤟', phone: '+44 7700 000001' },
  { id: '2', name: 'Tunde Ekwe', face: '👨🏾', color: '#E8F5E9', mode: 'Speaks', last: 'Can we call later?', time: 'Yesterday', online: false, about: 'Available', phone: '+44 7700 000002' },
  { id: '3', name: 'Grace Mbah', face: '👩🏿', color: '#FFF3E0', mode: 'Types', last: 'See you tomorrow 👋', time: 'Mon', online: true, about: 'Busy', phone: '+44 7700 000003' },
  { id: '4', name: 'BSL Support Group', face: '🤝', color: '#F3E5F5', mode: 'Group', last: 'James: Great session today!', time: 'Sun', unread: 5, online: false, about: 'BSL learners community', phone: '' },
  { id: '5', name: 'Dr. Aisha Patel', face: '👩🏽‍⚕️', color: '#E0F7FA', mode: 'Interpreter', last: 'Your next session is Friday', time: 'Sat', online: false, about: 'Certified BSL Interpreter', phone: '+44 7700 000005' },
];

const COMM_OPTIONS: { id: CommMode; label: string }[] = [
  { id: 'deaf', label: 'Deaf / sign' },
  { id: 'non_speaking', label: 'Non-speaking' },
  { id: 'hearing', label: 'Hearing' },
];

const LANGUAGE_OPTIONS: { id: PreferredLanguage; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
];

const CAPTION_MIN = 12;
const CAPTION_MAX = 32;
const CAPTION_STEP = 2;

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
      <TopBar onSettings={props.onSettings} />
      <TabBar tab={tab} onSelect={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'chats' && <ChatsTab onChat={props.onChat} />}
        {tab === 'calls' && <CallsTab onCall={props.onCall} onCamera={props.onCamera} />}
        {tab === 'profile' && (
          <ProfileTab onText={props.onText} onLesson={props.onLesson} onSettings={props.onSettings} />
        )}
      </View>
      {tab !== 'profile' && (
        <Pressable
          style={s.fab}
          onPress={() => props.onChat(PEOPLE[0])}
          accessibilityRole="button"
          accessibilityLabel={tab === 'chats' ? 'New chat' : 'New call'}
        >
          <Text style={s.fabIcon}>{tab === 'chats' ? '💬' : '📞'}</Text>
        </Pressable>
      )}
    </View>
  );
}

function TopBar({ onSettings }: { onSettings: () => void }) {
  return (
    <View style={s.topBar}>
      <Text style={s.topBarTitle}>
        tok<Text style={s.topBarAccent}>Sign</Text>
      </Text>
      <View style={s.topBarActions}>
        <Pressable style={s.topBarBtn} accessibilityRole="button" accessibilityLabel="Search">
          <Text style={s.topBarBtnIcon}>🔍</Text>
        </Pressable>
        <Pressable style={s.topBarBtn} onPress={onSettings} accessibilityRole="button" accessibilityLabel="Settings">
          <Text style={s.topBarBtnIcon}>⋮</Text>
        </Pressable>
      </View>
    </View>
  );
}

function TabBar({ tab, onSelect }: { tab: Tab; onSelect: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: 'chats', label: 'Chats' },
    { id: 'calls', label: 'Calls' },
    { id: 'profile', label: 'Profile & Accessibility' },
  ];
  return (
    <View style={s.tabBar}>
      {tabs.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => onSelect(t.id)}
          accessibilityRole="tab"
          accessibilityLabel={t.label}
          accessibilityState={{ selected: tab === t.id }}
          style={s.tabItem}
        >
          <Text style={[s.tabLabel, tab === t.id && s.tabLabelActive]} numberOfLines={1}>{t.label}</Text>
          {tab === t.id && <View style={s.tabUnderline} />}
        </Pressable>
      ))}
    </View>
  );
}

function ChatsTab({ onChat }: { onChat: (p: Person) => void }) {
  const [search, setSearch] = useState('');
  const filtered = PEOPLE.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
      <View style={s.searchWrap}>
        <View style={s.searchBox}>
          <Text style={s.searchIcon}>🔍</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search or start new chat"
            placeholderTextColor={C.faint}
            style={s.searchInput}
            accessibilityLabel="Search chats"
          />
        </View>
      </View>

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
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${person.name}${person.unread ? `, ${person.unread} unread` : ''}`}
        style={({ pressed }) => [s.chatRow, pressed && { backgroundColor: C.primaryLight }]}
      >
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
        <Pressable onPress={() => onCall(false)} accessibilityRole="button" accessibilityLabel="Start video call" style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: C.primaryLight }]}>
            <Text style={{ fontSize: 26 }}>📹</Text>
          </View>
          <Text style={s.callTypeBtnLabel}>Video Call</Text>
        </Pressable>
        <Pressable onPress={() => onCall(true)} accessibilityRole="button" accessibilityLabel="Start audio call" style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: '#E8F5E9' }]}>
            <Text style={{ fontSize: 26 }}>📞</Text>
          </View>
          <Text style={s.callTypeBtnLabel}>Audio Call</Text>
        </Pressable>
        <Pressable onPress={onCamera} accessibilityRole="button" accessibilityLabel="Open sign camera" style={s.callTypeBtn}>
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
          <Pressable
            onPress={() => onCall(c.type === 'audio')}
            accessibilityRole="button"
            accessibilityLabel={`Call ${c.name}`}
            style={s.callRowBtn}
          >
            <Text style={{ fontSize: 20 }}>{c.type === 'video' ? '📹' : '📞'}</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

function ProfileTab({ onText, onLesson, onSettings }: { onText: () => void; onLesson: () => void; onSettings: () => void }) {
  const { state, saveProfile, signOut } = useAuth();
  if (state.status !== 'signedIn') return null;
  const { user } = state;
  const a11y = user.accessibility_settings;

  const update = async (patch: UserPatch) => {
    try {
      await saveProfile(patch);
    } catch (err) {
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'You will need to sign in again to use TokSign.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(); } },
    ]);
  };

  const commLabel = COMM_OPTIONS.find((o) => o.id === user.comm_mode)?.label ?? 'Not set';

  return (
    <ScrollView contentContainerStyle={s.tabContent}>
      <View style={s.profileHero}>
        <View style={s.profileAvatar}>
          <Text style={{ fontSize: 44 }}>🙂</Text>
        </View>
        <Text style={s.profileName}>{user.full_name || user.email}</Text>
        <Text style={s.profileAbout}>{user.phone_number || user.email}</Text>
        <Text style={s.profileAbout}>Communicates via: {commLabel}</Text>
      </View>

      <Text style={s.groupTitle}>Communication</Text>
      <Text style={s.fieldLabel}>I communicate as</Text>
      <View style={s.chipRow}>
        {COMM_OPTIONS.map((o) => {
          const selected = user.comm_mode === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => update({ comm_mode: o.id })}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: selected }}
              style={[s.chip, selected && s.chipSelected]}
            >
              <Text style={[s.chipText, selected && s.chipTextSelected]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.fieldLabel}>App language</Text>
      <View style={s.chipRow}>
        {LANGUAGE_OPTIONS.map((o) => {
          const selected = user.preferred_language === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => update({ preferred_language: o.id })}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: selected }}
              style={[s.chip, selected && s.chipSelected]}
            >
              <Text style={[s.chipText, selected && s.chipTextSelected]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={s.groupTitle}>Accessibility</Text>
      <View style={s.settingRow}>
        <View style={s.settingText}>
          <Text style={s.settingLabel}>Caption text size</Text>
          <Text style={s.settingSub}>{a11y.caption_font_size} pt</Text>
        </View>
        <View style={s.stepper}>
          <Pressable
            onPress={() => update({ accessibility_settings: { caption_font_size: Math.max(CAPTION_MIN, a11y.caption_font_size - CAPTION_STEP) } })}
            disabled={a11y.caption_font_size <= CAPTION_MIN}
            accessibilityRole="button"
            accessibilityLabel="Decrease caption size"
            accessibilityState={{ disabled: a11y.caption_font_size <= CAPTION_MIN }}
            style={s.stepBtn}
          >
            <Text style={s.stepText}>A−</Text>
          </Pressable>
          <Pressable
            onPress={() => update({ accessibility_settings: { caption_font_size: Math.min(CAPTION_MAX, a11y.caption_font_size + CAPTION_STEP) } })}
            disabled={a11y.caption_font_size >= CAPTION_MAX}
            accessibilityRole="button"
            accessibilityLabel="Increase caption size"
            accessibilityState={{ disabled: a11y.caption_font_size >= CAPTION_MAX }}
            style={s.stepBtn}
          >
            <Text style={s.stepText}>A+</Text>
          </Pressable>
        </View>
      </View>
      <View style={s.settingRow}>
        <View style={s.settingText}>
          <Text style={s.settingLabel}>High contrast</Text>
          <Text style={s.settingSub}>Stronger colours for text and buttons</Text>
        </View>
        <Switch
          value={a11y.high_contrast}
          onValueChange={(v) => update({ accessibility_settings: { high_contrast: v } })}
          accessibilityLabel="High contrast"
        />
      </View>
      <View style={s.settingRow}>
        <View style={s.settingText}>
          <Text style={s.settingLabel}>Auto-play sign clips</Text>
          <Text style={s.settingSub}>Play sign videos as soon as they load</Text>
        </View>
        <Switch
          value={a11y.auto_play_sign_clips}
          onValueChange={(v) => update({ accessibility_settings: { auto_play_sign_clips: v } })}
          accessibilityLabel="Auto-play sign clips"
        />
      </View>

      <Text style={s.groupTitle}>Learn</Text>
      <Pressable onPress={onText} accessibilityRole="button" accessibilityLabel="Text to Sign" style={s.meRow}>
        <View style={s.meRowIcon}><Text style={{ fontSize: 20 }}>🤟</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.meRowLabel}>Text to Sign</Text>
          <Text style={s.meRowSub}>Type a phrase and see signs word by word</Text>
        </View>
        <Text style={{ color: C.faint, fontSize: 18 }}>›</Text>
      </Pressable>
      <Pressable onPress={onLesson} accessibilityRole="button" accessibilityLabel="Learn BSL lessons" style={s.meRow}>
        <View style={s.meRowIcon}><Text style={{ fontSize: 20 }}>📖</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.meRowLabel}>Learn BSL</Text>
          <Text style={s.meRowSub}>8 units from greetings to full conversations</Text>
        </View>
        <Text style={{ color: C.faint, fontSize: 18 }}>›</Text>
      </Pressable>

      <Text style={s.groupTitle}>Account</Text>
      {[
        { icon: '🔒', label: 'Privacy & Security', sub: 'Consent, data, permissions' },
        { icon: '🔔', label: 'Notifications', sub: 'Alerts, sounds, vibration' },
        { icon: '❓', label: 'Help', sub: 'FAQ, contact us, report' },
      ].map((item) => (
        <Pressable key={item.label} onPress={onSettings} accessibilityRole="button" accessibilityLabel={item.label} style={s.meRow}>
          <View style={s.meRowIcon}><Text style={{ fontSize: 20 }}>{item.icon}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.meRowLabel}>{item.label}</Text>
            <Text style={s.meRowSub}>{item.sub}</Text>
          </View>
          <Text style={{ color: C.faint, fontSize: 18 }}>›</Text>
        </Pressable>
      ))}
      <Pressable
        onPress={confirmSignOut}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        style={({ pressed }) => [s.signOutBtn, pressed && { opacity: 0.8 }]}
      >
        <Text style={s.signOutText}>Sign out</Text>
      </Pressable>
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
  topBarBtn: { padding: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  topBarBtnIcon: { fontSize: 20, color: '#FFF' },
  tabBar: {
    flexDirection: 'row', backgroundColor: C.primary,
    paddingHorizontal: 4, paddingBottom: 0,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingVertical: 10 },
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
  callRowBtn: { padding: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  profileHero: { alignItems: 'center', paddingVertical: 20 },
  profileAvatar: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: C.primaryLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12, ...SHADOW.sm,
  },
  profileName: { fontSize: 22, fontWeight: '800', color: C.ink, textAlign: 'center' },
  profileAbout: { fontSize: 14, color: C.muted, marginTop: 4, textAlign: 'center' },
  groupTitle: {
    fontSize: 13, fontWeight: '800', color: C.primary, letterSpacing: 0.6,
    textTransform: 'uppercase', marginTop: 22, marginBottom: 8,
  },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: C.inkMid, marginTop: 8, marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: C.line,
    backgroundColor: C.white, alignItems: 'center', justifyContent: 'center',
  },
  chipSelected: { borderColor: C.primary, backgroundColor: C.primaryLight },
  chipText: { fontSize: 14, fontWeight: '600', color: C.inkMid },
  chipTextSelected: { color: C.primaryDark, fontWeight: '700' },
  settingRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  settingText: { flex: 1 },
  settingLabel: { fontSize: 15, fontWeight: '600', color: C.ink },
  settingSub: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  stepper: { flexDirection: 'row', gap: 8 },
  stepBtn: {
    minWidth: 48, minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: C.primary,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10,
  },
  stepText: { fontSize: 16, fontWeight: '800', color: C.primary },
  meRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56,
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  meRowIcon: {
    width: 42, height: 42, borderRadius: 13,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  meRowLabel: { fontSize: 15, fontWeight: '600', color: C.ink },
  meRowSub: { fontSize: 12, color: C.muted, marginTop: 2 },
  signOutBtn: {
    marginTop: 28, minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: C.red,
    alignItems: 'center', justifyContent: 'center',
  },
  signOutText: { fontSize: 16, fontWeight: '700', color: C.red },
});

export { PEOPLE };
