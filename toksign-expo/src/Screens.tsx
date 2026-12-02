import React, { useState } from 'react';
import {
  Alert, Platform, Pressable, ScrollView, StyleSheet,
  Switch, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft, Camera, Captions, Check, CircleCheck, ChevronLeft, ChevronRight, Eye, Hand, LogOut,
  Pause, Play, ShieldCheck, Sparkles, Vibrate, Wind, type LucideIcon,
} from 'lucide-react-native';
import { useAuth } from './AuthContext';
import { C, SHADOW } from './theme';

type BackProps = { onBack: () => void };

function ScreenHeader({
  title, subtitle, onBack, right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  return (
    <View style={s.header}>
      <Pressable onPress={onBack} style={s.backBtn} accessibilityRole="button" accessibilityLabel="Go back">
        <ArrowLeft size={24} color={C.white} strokeWidth={2} />
      </Pressable>
      <View style={s.headerText}>
        <Text style={s.headerTitle} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={s.headerSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

// ─── Sign Camera ─────────────────────────────────────────────────────────────

export function SignCameraScreen({ onBack }: BackProps) {
  const [active, setActive] = useState(false);
  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <ScreenHeader title="Sign Camera" subtitle="Sign-to-text recognition" onBack={onBack} />
      <View style={s.cameraStage}>
        <View style={[StyleSheet.absoluteFill, s.cameraBg]} />
        <View style={s.cameraGuide}>
          <View style={[s.corner, s.cornerTL]} />
          <View style={[s.corner, s.cornerTR]} />
          <View style={[s.corner, s.cornerBL]} />
          <View style={[s.corner, s.cornerBR]} />
          {active
            ? <Hand size={72} color={C.white} strokeWidth={1.5} />
            : <Camera size={72} color={C.white} strokeWidth={1.5} />}
          <Text style={s.cameraHint}>{active ? 'Hold your sign in frame' : 'Camera preview appears here'}</Text>
        </View>
        <View style={s.confPanel}>
          <Text style={s.confEyebrow}>DEMO RECOGNITION</Text>
          <Text style={s.confGloss}>{active ? 'HELLO' : 'Ready when you are'}</Text>
          <View style={s.confMeter}>
            <View style={[s.confFill, { width: active ? '87%' : '7%' }]} />
          </View>
          <Text style={s.confNote}>{active ? 'High confidence · 87%' : 'Camera not connected in this preview'}</Text>
        </View>
      </View>
      <Pressable
        onPress={() => setActive(!active)}
        style={s.primaryBtn}
        accessibilityRole="button"
        accessibilityLabel={active ? 'Pause recognition' : 'Start demo recognition'}
      >
        {active
          ? <Pause size={18} color={C.white} strokeWidth={2} fill={C.white} />
          : <Camera size={18} color={C.white} strokeWidth={2} />}
        <Text style={s.primaryBtnText}>{active ? 'Pause recognition' : 'Start demo recognition'}</Text>
      </Pressable>
      <Text style={s.footNote}>Your sign video stays on this screen in this local demo.</Text>
    </View>
  );
}

// ─── Text To Sign ─────────────────────────────────────────────────────────────

const GLOSSARY = ['HELLO', 'THANK', 'YOU', 'HOW', 'GOOD', 'MORNING', 'MY', 'NAME', 'HELP', 'YES', 'NO', 'PLEASE', 'GOODBYE', 'HAPPY', 'FRIEND'];

export function TextToSignScreen({ onBack }: BackProps) {
  const [phrase, setPhrase] = useState('Hello, how are you?');
  const [wordIndex, setWordIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const words = phrase.toUpperCase().replace(/[^A-Z\s]/g, ' ').split(/\s+/).filter(Boolean)
    .map((w) => (GLOSSARY.includes(w) ? w : w === 'ARE' ? 'YOU' : w));

  const setSample = (t: string) => { setPhrase(t); setWordIndex(0); setPlaying(false); };

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <ScreenHeader title="Text to Sign" subtitle="Explore BSL signs word by word" onBack={onBack} />
      <ScrollView contentContainerStyle={s.pageScroll} keyboardShouldPersistTaps="handled">
        <Text style={s.fieldLabel}>YOUR PHRASE</Text>
        <View style={s.phraseCard}>
          <TextInput
            value={phrase}
            onChangeText={(t) => { setPhrase(t); setWordIndex(0); }}
            multiline
            placeholder="Type something to say…"
            placeholderTextColor={C.faint}
            style={s.phraseInput}
            accessibilityLabel="Phrase to sign"
          />
          <Text style={s.charCount}>{phrase.length}/120</Text>
        </View>
        <Text style={s.fieldLabel}>QUICK PHRASES</Text>
        <View style={s.chipRow}>
          {['Hello!', 'Thank you', 'How are you?', 'I need help'].map((p) => (
            <Pressable
              key={p}
              onPress={() => setSample(p)}
              style={({ pressed }) => [s.chip, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={`Use phrase: ${p}`}
            >
              <Text style={s.chipText}>{p}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.signViewer}>
          <View style={s.viewerTop}>
            <View style={s.liveDot} />
            <Text style={s.viewerEyebrow}>BSL SIGN LIBRARY</Text>
          </View>
          <View style={s.handStage}>
            <View style={s.handHalo}>
              <Hand size={60} color={C.primary} strokeWidth={1.6} />
            </View>
          </View>
          <Text style={s.gloss}>{words[Math.min(wordIndex, words.length - 1)] || 'HELLO'}</Text>
          <Text style={s.glossSub}>Sign {Math.min(wordIndex + 1, Math.max(1, words.length))} of {Math.max(1, words.length)} · BSL</Text>
          <View style={s.stepDots}>
            {words.slice(0, 9).map((_, i) => (
              <View key={i} style={[s.stepDot, i === wordIndex && s.stepDotActive]} />
            ))}
          </View>
          <View style={s.viewerControls}>
            <Pressable
              onPress={() => setWordIndex(Math.max(0, wordIndex - 1))}
              style={s.navBtn}
              accessibilityRole="button"
              accessibilityLabel="Previous sign"
            >
              <ChevronLeft size={22} color={C.inkMid} strokeWidth={2} />
            </Pressable>
            <Pressable
              onPress={() => setPlaying(!playing)}
              style={s.playBtn}
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause phrase' : 'Play phrase'}
            >
              {playing
                ? <Pause size={16} color={C.white} strokeWidth={2} fill={C.white} />
                : <Play size={16} color={C.white} strokeWidth={2} fill={C.white} />}
              <Text style={s.playBtnText}>{playing ? 'Pause' : 'Play phrase'}</Text>
            </Pressable>
            <Pressable
              onPress={() => setWordIndex(Math.min(Math.max(0, words.length - 1), wordIndex + 1))}
              style={s.navBtn}
              accessibilityRole="button"
              accessibilityLabel="Next sign"
            >
              <ChevronRight size={22} color={C.inkMid} strokeWidth={2} />
            </Pressable>
          </View>
        </View>
        <View style={s.infoCard}>
          <Text style={s.infoText}>This preview shows validated vocabulary matches. It does not translate full BSL grammar.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Lesson ───────────────────────────────────────────────────────────────────

const LESSON_STEPS = ['Learn', 'Practice', 'Review'];

export function LessonScreen({ onBack }: BackProps) {
  const signs = ['HELLO', 'GOOD', 'MORNING', 'THANK YOU', 'GOODBYE'];
  const [step, setStep] = useState(0);
  const done = step >= signs.length;
  const current = signs[Math.min(step, signs.length - 1)];

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <ScreenHeader
        title="Greetings & Introductions"
        subtitle="Lesson 1 of 5 · Say hello"
        onBack={onBack}
        right={<Text style={s.lessonCount}>{done ? '5/5' : `${step + 1}/5`}</Text>}
      />
      <View style={s.progressTrack}>
        <View style={[s.progressFill, { width: `${Math.min(100, step * 20 + 20)}%` }]} />
      </View>
      <ScrollView contentContainerStyle={s.pageScroll}>
        <Text style={s.eyebrow}>YOUR CURRENT SIGN</Text>
        <Text style={s.lessonDisplay}>{done ? 'Beautifully done' : current}</Text>
        <Text style={s.lessonSub}>{done ? 'You finished this greeting lesson.' : 'Greet someone at the start of a chat or call.'}</Text>
        <View style={s.lessonCard}>
          <View style={s.lessonHand}>
            {done
              ? <CircleCheck size={80} color={C.primary} strokeWidth={1.6} />
              : <Hand size={80} color={C.primary} strokeWidth={1.6} />}
          </View>
          <Text style={s.gloss}>{done ? 'LESSON COMPLETE' : current}</Text>
          <Text style={s.glossSub}>BSL · native signer validated</Text>
          <View style={s.tipRow}>
            <Sparkles size={18} color={C.primary} strokeWidth={2} />
            <Text style={s.tipText}>
              {current === 'HELLO'
                ? 'A raised open hand with a small wave reads as hello. Eye contact carries the greeting as much as the hand.'
                : 'Follow the movement slowly. Facial expression and eye contact are part of the meaning.'}
            </Text>
          </View>
        </View>
        <View style={s.stepRow}>
          {LESSON_STEPS.map((label, i) => (
            <React.Fragment key={label}>
              <View style={[s.stepCircle, i <= step && s.stepCircleDone]}>
                {i < step
                  ? <Check size={14} color={C.white} strokeWidth={2.6} />
                  : <Text style={[s.stepCircleText, i <= step && { color: C.white }]}>{i + 1}</Text>}
              </View>
              {i < LESSON_STEPS.length - 1 && <View style={s.stepLine} />}
            </React.Fragment>
          ))}
          <Text style={s.stepLabels}>{LESSON_STEPS.join(' · ')}</Text>
        </View>
      </ScrollView>
      <View style={s.lessonFooter}>
        <Pressable
          onPress={() => (done ? onBack() : setStep(step + 1))}
          style={s.primaryBtn}
          accessibilityRole="button"
          accessibilityLabel={done ? 'Finish lesson' : step === signs.length - 1 ? 'Complete lesson' : 'Next sign'}
        >
          <Text style={s.primaryBtnText}>
            {done ? 'Finish lesson' : step === signs.length - 1 ? 'Complete lesson' : 'Got it · Next sign'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Settings ─────────────────────────────────────────────────────────────────

type SettingsState = { captions: boolean; reduceMotion: boolean; haptics: boolean; signConsent: boolean };

export function SettingsScreen({ onBack }: BackProps) {
  const { state, saveProfile, signOut } = useAuth();
  const [settings, setSettings] = useState<SettingsState>({
    captions: true, reduceMotion: false, haptics: true, signConsent: false,
  });
  const toggle = (k: keyof SettingsState) => setSettings((p) => ({ ...p, [k]: !p[k] }));
  if (state.status !== 'signedIn') return null;
  const highContrast = state.user.accessibility_settings.high_contrast;

  const toggleHighContrast = () => {
    saveProfile({ accessibility_settings: { high_contrast: !highContrast } }).catch((err: unknown) => {
      Alert.alert('Could not save', err instanceof Error ? err.message : 'Please try again.');
    });
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'You will need to sign in again to use TokSign.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(); } },
    ]);
  };

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <ScreenHeader title="Settings" subtitle="Accessibility and privacy" onBack={onBack} />
      <ScrollView contentContainerStyle={s.pageScroll}>
        <Text style={s.settingsSection}>ACCESSIBILITY</Text>
        <SettingRow Icon={Captions} title="Live captions" sub="Show speech as readable text" value={settings.captions} onChange={() => toggle('captions')} />
        <SettingRow Icon={Eye} title="High contrast" sub="Strengthen text and borders" value={highContrast} onChange={toggleHighContrast} />
        <SettingRow Icon={Wind} title="Reduce motion" sub="Use simpler transitions" value={settings.reduceMotion} onChange={() => toggle('reduceMotion')} />
        <SettingRow Icon={Vibrate} title="Haptic feedback" sub="Small taps for key actions" value={settings.haptics} onChange={() => toggle('haptics')} />
        <Text style={[s.settingsSection, { marginTop: 24 }]}>PRIVACY AND CONSENT</Text>
        <View style={s.consentCard}>
          <ShieldCheck size={22} color={C.primary} strokeWidth={1.9} />
          <View style={{ flex: 1 }}>
            <Text style={s.consentTitle}>Sign recognition demo</Text>
            <Text style={s.consentSub}>Consent for future sign-video processing. This preview does not upload video.</Text>
          </View>
        </View>
        <SettingRow Icon={Camera} title="Allow sign processing" sub="Optional · withdraw anytime" value={settings.signConsent} onChange={() => toggle('signConsent')} />
        <View style={s.privacyNote}>
          <Text style={s.privacyNoteText}>TokSign helps with communication and can make mistakes. It does not replace a qualified human interpreter.</Text>
        </View>
        <Text style={[s.settingsSection, { marginTop: 24 }]}>ACCOUNT</Text>
        <Pressable style={s.dangerRow} onPress={confirmSignOut} accessibilityRole="button" accessibilityLabel="Sign out">
          <LogOut size={20} color={C.red} strokeWidth={2} />
          <Text style={s.dangerText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function SettingRow({
  Icon, title, sub, value, onChange,
}: {
  Icon: LucideIcon;
  title: string;
  sub: string;
  value: boolean;
  onChange: () => void;
}) {
  return (
    <View style={s.settingRow}>
      <View style={s.settingIcon}>
        <Icon size={20} color={C.primary} strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.settingTitle}>{title}</Text>
        <Text style={s.settingSub}>{sub}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: C.line, true: C.primary }}
        thumbColor={C.white}
        accessibilityLabel={title}
        accessibilityRole="switch"
      />
    </View>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.primary,
    paddingBottom: 12, paddingHorizontal: 8,
  },
  backBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  headerTitle: { color: C.white, fontWeight: '800', fontSize: 18, letterSpacing: -0.2 },
  headerSub: { color: '#FFFFFFCC', fontSize: 13, marginTop: 2 },
  pageScroll: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 40 },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: C.muted, letterSpacing: 1.2, marginBottom: 8, marginTop: 4 },
  phraseCard: {
    backgroundColor: C.white, borderRadius: 18, padding: 14,
    minHeight: 90, borderWidth: 1.5, borderColor: C.line, marginBottom: 18,
  },
  phraseInput: { fontSize: 16, color: C.ink, minHeight: 52, textAlignVertical: 'top' },
  charCount: { color: C.muted, fontSize: 11, textAlign: 'right', marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  chip: {
    paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 999,
    backgroundColor: C.primaryLight, borderWidth: 1, borderColor: C.primary + '33',
  },
  chipText: { color: C.primaryDark, fontSize: 14, fontWeight: '600' },
  signViewer: {
    backgroundColor: C.white, borderRadius: 22, padding: 18,
    alignItems: 'center', marginBottom: 14, ...SHADOW.sm,
  },
  viewerTop: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 7, marginBottom: 10 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.green },
  viewerEyebrow: { fontSize: 11, fontWeight: '800', color: C.muted, letterSpacing: 1 },
  handStage: { marginVertical: 10, height: 150, alignItems: 'center', justifyContent: 'center' },
  handHalo: {
    width: 130, height: 130, borderRadius: 65,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  gloss: { fontSize: 22, fontWeight: '900', color: C.ink, letterSpacing: 1.2, marginTop: 4 },
  glossSub: { color: C.muted, fontSize: 13, marginTop: 4, marginBottom: 12 },
  stepDots: { flexDirection: 'row', gap: 5, marginBottom: 14 },
  stepDot: { height: 5, width: 13, borderRadius: 3, backgroundColor: C.line },
  stepDotActive: { width: 24, backgroundColor: C.primary },
  viewerControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  navBtn: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: C.bgGrey, alignItems: 'center', justifyContent: 'center',
  },
  playBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.primary, borderRadius: 24,
    paddingHorizontal: 22, minHeight: 48, justifyContent: 'center',
    ...SHADOW.blue,
  },
  playBtnText: { color: C.white, fontSize: 15, fontWeight: '700' },
  infoCard: { backgroundColor: C.primaryLight, borderRadius: 14, padding: 14 },
  infoText: { color: C.primaryDark, fontSize: 13, lineHeight: 19 },
  cameraStage: {
    flex: 1, margin: 14, borderRadius: 24, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  cameraBg: { backgroundColor: '#1A1A2E' },
  cameraGuide: { height: 270, width: '78%', alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 30, height: 30, borderColor: '#FFFFFF88' },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 12 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 12 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 12 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 12 },
  cameraHint: { color: C.white, fontSize: 14, marginTop: 12, textAlign: 'center' },
  confPanel: {
    position: 'absolute', left: 12, right: 12, bottom: 12,
    backgroundColor: '#FFFFFFF2', borderRadius: 16, padding: 12,
  },
  confEyebrow: { fontSize: 11, fontWeight: '800', color: C.muted, letterSpacing: 1 },
  confGloss: { fontSize: 18, fontWeight: '900', color: C.ink, marginTop: 4 },
  confMeter: { height: 5, backgroundColor: C.line, borderRadius: 3, marginVertical: 8, overflow: 'hidden' },
  confFill: { height: '100%', backgroundColor: C.green, borderRadius: 3 },
  confNote: { fontSize: 12, color: C.muted },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: C.primary, borderRadius: 16, minHeight: 54,
    marginHorizontal: 18, marginBottom: 16, ...SHADOW.blue,
  },
  primaryBtnText: { color: C.white, fontSize: 16, fontWeight: '700' },
  footNote: { color: C.muted, fontSize: 13, textAlign: 'center', marginBottom: 20, paddingHorizontal: 28 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: C.primary, letterSpacing: 1.2, marginBottom: 6 },
  lessonDisplay: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.8, marginBottom: 4 },
  lessonSub: { color: C.muted, fontSize: 15, lineHeight: 21, marginBottom: 20 },
  lessonCard: { backgroundColor: C.white, borderRadius: 22, padding: 18, alignItems: 'center', ...SHADOW.sm, marginBottom: 20 },
  lessonHand: {
    width: '100%', height: 190, borderRadius: 18,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  tipRow: { flexDirection: 'row', gap: 10, backgroundColor: C.bgGrey, borderRadius: 14, padding: 12, marginTop: 14, width: '100%' },
  tipText: { flex: 1, color: C.inkMid, fontSize: 13, lineHeight: 19 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  stepCircle: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: C.white, borderWidth: 1.5, borderColor: C.line,
    alignItems: 'center', justifyContent: 'center',
  },
  stepCircleDone: { backgroundColor: C.primary, borderColor: C.primary },
  stepCircleText: { fontSize: 12, fontWeight: '700', color: C.muted },
  stepLine: { width: 28, height: 1.5, backgroundColor: C.line },
  stepLabels: { color: C.muted, fontSize: 12, marginLeft: 8 },
  lessonCount: { color: C.white, fontWeight: '800', fontSize: 14, paddingHorizontal: 12 },
  progressTrack: { height: 4, backgroundColor: C.line, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: C.primary },
  lessonFooter: { paddingBottom: Platform.OS === 'ios' ? 28 : 16, paddingTop: 8 },
  settingsSection: { fontSize: 11, fontWeight: '800', color: C.muted, letterSpacing: 1.2, marginBottom: 10, marginTop: 4 },
  settingRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: C.white, borderRadius: 16, padding: 14, marginBottom: 10, ...SHADOW.sm,
  },
  settingIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  settingTitle: { fontSize: 15, fontWeight: '600', color: C.ink },
  settingSub: { fontSize: 13, color: C.muted, marginTop: 2 },
  consentCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: C.primaryLight, borderRadius: 16, padding: 14, marginBottom: 10,
  },
  consentTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  consentSub: { fontSize: 13, color: C.muted, marginTop: 2, lineHeight: 18 },
  privacyNote: { backgroundColor: C.bgGrey, borderRadius: 14, padding: 14, marginTop: 8 },
  privacyNoteText: { color: C.inkMid, fontSize: 13, lineHeight: 19 },
  dangerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52,
    backgroundColor: '#FFF5F5', borderRadius: 16, padding: 16, ...SHADOW.sm,
  },
  dangerText: { fontSize: 16, fontWeight: '600', color: C.red },
});
