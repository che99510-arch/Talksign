import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, Animated, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  Accessibility, Bell, BookOpen, Camera, ChevronRight, CircleHelp, Hand, MessageSquare,
  Phone, PhoneIncoming, PhoneMissed, PlayCircle, Search, Settings, ShieldCheck, Video,
  type LucideIcon,
} from 'lucide-react-native';
import { useAuth } from './AuthContext';
import Avatar from './Avatar';
import { ProfileIdentityForm, ProfilePhotoEditor } from './ProfileEditor';
import { TourLayer, type TourResult, type TourTarget } from './TourOverlay';
import { C, SHADOW } from './theme';
import { CommMode, Person, PreferredLanguage, Tab, User, UserPatch } from './types';
import { useResponsive } from './utils';

type ViewHandle = React.ComponentRef<typeof View>;

const PEOPLE: Person[] = [
  { id: '1', name: 'Amara Okoye', color: '#E3F2FD', mode: 'Signs BSL', last: 'Thank you for teaching me!', time: '9:42', unread: 2, online: true, about: 'Learning BSL every day 🤟', phone: '+44 7700 000001' },
  { id: '2', name: 'Tunde Ekwe', color: '#E8F5E9', mode: 'Speaks', last: 'Can we call later?', time: 'Yesterday', online: false, about: 'Available', phone: '+44 7700 000002' },
  { id: '3', name: 'Grace Mbah', color: '#FFF3E0', mode: 'Types', last: 'See you tomorrow 👋', time: 'Mon', online: true, about: 'Busy', phone: '+44 7700 000003' },
  { id: '4', name: 'BSL Support Group', color: '#F3E5F5', mode: 'Group', last: 'James: Great session today!', time: 'Sun', unread: 5, online: false, about: 'BSL learners community', phone: '' },
  { id: '5', name: 'Dr. Aisha Patel', color: '#E0F7FA', mode: 'Interpreter', last: 'Your next session is Friday', time: 'Sat', online: false, about: 'Certified BSL Interpreter', phone: '+44 7700 000005' },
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

const TABS: { id: Tab; label: string; Icon: LucideIcon }[] = [
  { id: 'chats', label: 'Chats', Icon: MessageSquare },
  { id: 'calls', label: 'Calls', Icon: Phone },
  { id: 'profile', label: 'Accessibility & Profile', Icon: Accessibility },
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
  const { state, saveProfile } = useAuth();
  const [tab, setTab] = useState<Tab>('chats');
  const [tourOpen, setTourOpen] = useState(false);
  const [spot, setSpot] = useState<TourTarget | null>(null);
  const rootRef = useRef<ViewHandle>(null);
  const tabRefs = useRef<Partial<Record<Tab, ViewHandle | null>>>({});
  const insets = useSafeAreaInsets();
  const { maxContentWidth } = useResponsive();
  const user = state.status === 'signedIn' ? state.user : null;
  const tourStatus = user?.tour_status;

  useEffect(() => {
    if (tourStatus === 'pending') setTourOpen(true);
  }, [tourStatus]);

  useEffect(() => {
    if (!tourOpen) return;
    const node = tabRefs.current[tab];
    const root = rootRef.current;
    if (!node || !root) return;
    node.measureLayout(
      root,
      (x, y, width, height) => setSpot({ x, y, width, height }),
      () => setSpot(null),
    );
  }, [tourOpen, tab]);

  if (!user) return null;

  const finishTour = (result: TourResult) => {
    setTourOpen(false);
    saveProfile({ tour_status: result }).catch(() => {
      Alert.alert('Could not save', 'Your tour progress was not saved. You can replay the tour from Accessibility & Profile.');
    });
  };

  return (
    <View ref={rootRef} style={s.root}>
      <StatusBar style="light" />
      <TopBar topInset={insets.top} user={user} onProfile={() => setTab('profile')} onSettings={props.onSettings} />
      <View style={[s.body, { maxWidth: maxContentWidth }]}>
        <View style={s.content}>
          <FadeIn key={tab}>
            {tab === 'chats' && <ChatsTab onChat={props.onChat} />}
            {tab === 'calls' && <CallsTab onCall={props.onCall} onCamera={props.onCamera} />}
            {tab === 'profile' && (
              <ProfileTab
                onText={props.onText}
                onLesson={props.onLesson}
                onSettings={props.onSettings}
                onReplayTour={() => setTourOpen(true)}
              />
            )}
          </FadeIn>
          {tab !== 'profile' && (
            <Pressable
              style={({ pressed }) => [s.fab, pressed && { opacity: 0.85 }]}
              onPress={() => props.onChat(PEOPLE[0])}
              accessibilityRole="button"
              accessibilityLabel={tab === 'chats' ? 'New chat' : 'New call'}
            >
              {tab === 'chats'
                ? <MessageSquare size={24} color={C.white} strokeWidth={2} />
                : <Phone size={24} color={C.white} strokeWidth={2} />}
            </Pressable>
          )}
        </View>
      </View>
      <BottomTabs tab={tab} onSelect={setTab} bottomInset={insets.bottom} tabRefs={tabRefs} />
      {tourOpen && (
        <TourLayer
          appName="TokSign"
          target={spot}
          onClose={finishTour}
          onStepChange={setTab}
        />
      )}
    </View>
  );
}

function FadeIn({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [opacity]);
  return <Animated.View style={[s.content, { opacity }]}>{children}</Animated.View>;
}

function TopBar({
  topInset, user, onProfile, onSettings,
}: {
  topInset: number;
  user: User;
  onProfile: () => void;
  onSettings: () => void;
}) {
  const displayName = user.display_name || user.full_name || user.email;
  return (
    <View style={[s.topBar, { paddingTop: topInset + 8 }]}>
      <Text style={s.topBarTitle} accessibilityRole="header">
        tok<Text style={s.topBarAccent}>Sign</Text>
      </Text>
      <View style={s.topBarActions}>
        <Pressable
          style={s.topBarBtn}
          onPress={onProfile}
          accessibilityRole="button"
          accessibilityLabel={`Open your profile, ${displayName}`}
        >
          <Avatar name={displayName} uri={user.profile_picture_url} size={32} />
        </Pressable>
        <Pressable style={s.topBarBtn} accessibilityRole="button" accessibilityLabel="Search">
          <Search size={22} color={C.white} strokeWidth={2} />
        </Pressable>
        <Pressable style={s.topBarBtn} onPress={onSettings} accessibilityRole="button" accessibilityLabel="Settings">
          <Settings size={22} color={C.white} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );
}

function BottomTabs({
  tab, onSelect, bottomInset, tabRefs,
}: {
  tab: Tab;
  onSelect: (t: Tab) => void;
  bottomInset: number;
  tabRefs: React.RefObject<Partial<Record<Tab, ViewHandle | null>>>;
}) {
  return (
    <View style={[s.bottomBar, { paddingBottom: Math.max(bottomInset, 8) }]}>
      {TABS.map(({ id, label, Icon }) => {
        const active = tab === id;
        const color = active ? C.primary : C.muted;
        return (
          <Pressable
            key={id}
            ref={(node) => { tabRefs.current[id] = node; }}
            onPress={() => onSelect(id)}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [s.bottomItem, pressed && { opacity: 0.8 }]}
          >
            <View style={[s.bottomIconPill, active && s.bottomIconPillActive]}>
              <Icon size={22} color={color} strokeWidth={active ? 2.2 : 1.9} />
            </View>
            <Text style={[s.bottomLabel, { color }, active && s.bottomLabelActive]} numberOfLines={2}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChatsTab({ onChat }: { onChat: (p: Person) => void }) {
  const [search, setSearch] = useState('');
  const filtered = PEOPLE.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={s.listPadding}>
      <View style={s.searchWrap}>
        <View style={s.searchBox}>
          <Search size={18} color={C.muted} />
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
          <Avatar name={person.name} size={52} color={person.color} />
          {person.online && <View style={s.chatOnlineDot} />}
        </View>
        <View style={s.chatRowBody}>
          <View style={s.chatRowTop}>
            <Text style={s.chatRowName} numberOfLines={1}>{person.name}</Text>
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
    { name: 'Amara Okoye', color: '#E3F2FD', type: 'video', time: 'Today, 9:42', missed: false },
    { name: 'Tunde Ekwe', color: '#E8F5E9', type: 'audio', time: 'Yesterday', missed: true },
    { name: 'Grace Mbah', color: '#FFF3E0', type: 'video', time: 'Mon', missed: false },
  ];
  return (
    <ScrollView contentContainerStyle={[s.tabContent, s.listPadding]}>
      <Text style={s.tabHeading} accessibilityRole="header">Calls</Text>
      <View style={s.callBtnsRow}>
        <Pressable onPress={() => onCall(false)} accessibilityRole="button" accessibilityLabel="Start video call" style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: C.primaryLight }]}>
            <Video size={26} color={C.primary} strokeWidth={1.9} />
          </View>
          <Text style={s.callTypeBtnLabel}>Video call</Text>
        </Pressable>
        <Pressable onPress={() => onCall(true)} accessibilityRole="button" accessibilityLabel="Start audio call" style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: C.primaryLight }]}>
            <Phone size={26} color={C.primary} strokeWidth={1.9} />
          </View>
          <Text style={s.callTypeBtnLabel}>Audio call</Text>
        </Pressable>
        <Pressable onPress={onCamera} accessibilityRole="button" accessibilityLabel="Open sign camera" style={s.callTypeBtn}>
          <View style={[s.callTypeBtnIcon, { backgroundColor: C.primaryLight }]}>
            <Camera size={26} color={C.primary} strokeWidth={1.9} />
          </View>
          <Text style={s.callTypeBtnLabel}>Sign camera</Text>
        </Pressable>
      </View>

      <Text style={[s.sectionTitle, { marginTop: 20, marginBottom: 12, paddingHorizontal: 0 }]}>Recent calls</Text>
      {recentCalls.map((c) => (
        <View key={c.name + c.time} style={s.callRow}>
          <Avatar name={c.name} size={48} color={c.color} />
          <View style={{ flex: 1 }}>
            <Text style={s.callRowName}>{c.name}</Text>
            <View style={s.callRowMetaRow}>
              {c.missed
                ? <PhoneMissed size={14} color={C.red} />
                : <PhoneIncoming size={14} color={C.muted} />}
              <Text style={[s.callRowMeta, c.missed && { color: C.red }]}>
                {c.missed ? 'Missed' : c.type === 'video' ? 'Video' : 'Audio'} · {c.time}
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => onCall(c.type === 'audio')}
            accessibilityRole="button"
            accessibilityLabel={`Call ${c.name}`}
            style={s.callRowBtn}
          >
            {c.type === 'video'
              ? <Video size={22} color={C.primary} strokeWidth={1.9} />
              : <Phone size={22} color={C.primary} strokeWidth={1.9} />}
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

function ProfileTab({
  onText, onLesson, onSettings, onReplayTour,
}: {
  onText: () => void;
  onLesson: () => void;
  onSettings: () => void;
  onReplayTour: () => void;
}) {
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
  const displayName = user.display_name || user.full_name || user.email;

  return (
    <ScrollView
      contentContainerStyle={[s.tabContent, s.listPadding]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={s.profileHero}>
        <ProfilePhotoEditor user={user} />
        <Text style={s.profileName} accessibilityRole="header">{displayName}</Text>
        {user.username ? <Text style={s.profileHandle}>@{user.username}</Text> : null}
        <Text style={s.profileAbout}>{user.phone_number || user.email}</Text>
        <Text style={s.profileAbout}>Communicates via: {commLabel}</Text>
      </View>

      <Text style={s.groupTitle}>Edit profile</Text>
      <ProfileIdentityForm user={user} />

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
      <MeRow icon={Hand} label="Text to Sign" sub="Type a phrase and see signs word by word" onPress={onText} />
      <MeRow icon={BookOpen} label="Learn BSL" sub="8 units from greetings to full conversations" onPress={onLesson} />

      <Text style={s.groupTitle}>Help and account</Text>
      <MeRow icon={PlayCircle} label="Replay app tour" sub="Walk through the six main features" onPress={onReplayTour} />
      <MeRow icon={ShieldCheck} label="Privacy & Security" sub="Consent, data, permissions" onPress={onSettings} />
      <MeRow icon={Bell} label="Notifications" sub="Alerts, sounds, vibration" onPress={onSettings} />
      <MeRow icon={CircleHelp} label="Help" sub="FAQ, contact us, report" onPress={onSettings} />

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

function MeRow({
  icon: Icon, label, sub, onPress,
}: { icon: LucideIcon; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.meRow, pressed && { backgroundColor: C.bgGrey }]}>
      <View style={s.meRowIcon}>
        <Icon size={20} color={C.primary} strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.meRowLabel}>{label}</Text>
        <Text style={s.meRowSub}>{sub}</Text>
      </View>
      <ChevronRight size={20} color={C.faint} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: C.primary, paddingBottom: 10, paddingHorizontal: 18,
  },
  topBarTitle: { fontSize: 24, fontWeight: '800', color: '#FFF', letterSpacing: -0.5 },
  topBarAccent: { color: '#A8D8FF' },
  topBarActions: { flexDirection: 'row', gap: 4 },
  topBarBtn: { padding: 10, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, width: '100%', alignSelf: 'center' },
  content: { flex: 1 },
  bottomBar: {
    flexDirection: 'row', backgroundColor: C.white,
    borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, paddingHorizontal: 8,
  },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: 4, minHeight: 56 },
  bottomIconPill: { paddingHorizontal: 18, paddingVertical: 4, borderRadius: 999 },
  bottomIconPillActive: { backgroundColor: C.primaryLight },
  bottomLabel: { fontSize: 12, fontWeight: '600', textAlign: 'center', letterSpacing: 0.2 },
  bottomLabelActive: { fontWeight: '700' },
  searchWrap: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.bg },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.bgGrey, borderRadius: 24,
    paddingHorizontal: 14, minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 15, color: C.ink, paddingVertical: 8 },
  sectionHeader: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: C.bgGrey },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: C.muted, letterSpacing: 0.5, paddingHorizontal: 16 },
  listPadding: { paddingBottom: 96 },
  chatRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: C.bg },
  chatRowAvatarWrap: { position: 'relative', marginRight: 14 },
  chatOnlineDot: {
    position: 'absolute', right: 1, bottom: 1,
    width: 13, height: 13, borderRadius: 7,
    backgroundColor: C.online, borderWidth: 2, borderColor: C.white,
  },
  chatRowBody: { flex: 1 },
  chatRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, gap: 8 },
  chatRowName: { flex: 1, fontSize: 16, fontWeight: '600', color: C.ink },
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
    position: 'absolute', right: 16, bottom: 16,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
    ...SHADOW.blue,
  },
  tabContent: { paddingHorizontal: 16, paddingTop: 20 },
  tabHeading: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5, marginBottom: 16 },
  callBtnsRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  callTypeBtn: { flex: 1, alignItems: 'center', gap: 8 },
  callTypeBtnIcon: {
    width: 64, height: 64, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', ...SHADOW.sm,
  },
  callTypeBtnLabel: { fontSize: 12, fontWeight: '600', color: C.inkMid, textAlign: 'center' },
  callRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  callRowName: { fontSize: 15, fontWeight: '600', color: C.ink },
  callRowMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  callRowMeta: { fontSize: 12.5, color: C.muted },
  callRowBtn: { padding: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  profileHero: { alignItems: 'center', paddingVertical: 12 },
  profileName: { fontSize: 22, fontWeight: '800', color: C.ink, textAlign: 'center', marginTop: 8 },
  profileHandle: { fontSize: 15, fontWeight: '600', color: C.primary, marginTop: 2 },
  profileAbout: { fontSize: 14, color: C.muted, marginTop: 4, textAlign: 'center' },
  groupTitle: {
    fontSize: 13, fontWeight: '800', color: C.primary, letterSpacing: 0.6,
    textTransform: 'uppercase', marginTop: 24, marginBottom: 8,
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
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line,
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
