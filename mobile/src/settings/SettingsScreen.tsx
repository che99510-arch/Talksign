import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Minus, Plus, Trash2 } from 'lucide-react-native';

import { API_BASE_URL } from '../api/config';
import { errorMessage } from '../api/client';
import type { CommMode, PreferredLanguage, Profile, ProfilePatch, SignSystem } from '../api/types';
import { Chip, ErrorText, Field, PrimaryButton, TextButton } from '../components/ui';
import { useNotice } from '../components/useNotice';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { shareDataExport } from './dataExport';
import { legalPageUrl } from './legal';
import { SignPracticeModal } from '../sign/SignPracticeModal';
import { ProfileSection } from './ProfileSection';
import { VoicePicker } from './VoicePicker';
import {
  accessibilityPatch,
  CAPTION_SIZE_STEP,
  clampCaptionSize,
  MAX_AAC_PHRASES,
  MAX_CAPTION_SIZE,
  MAX_PHRASE_LENGTH,
  MIN_CAPTION_SIZE,
  normalizePhrases,
  readAccessibility,
} from './accessibility';

const COMM_MODES: { value: CommMode; label: string }[] = [
  { value: 'deaf', label: 'Deaf / Sign' },
  { value: 'non_speaking', label: 'Non-speaking (AAC)' },
  { value: 'hearing', label: 'Hearing & speaking' },
];

const LANGUAGES: { value: PreferredLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'French' },
];

const SIGN_SYSTEMS: { value: SignSystem; label: string }[] = [
  { value: 'csl_asl', label: 'CSL / ASL' },
  { value: 'lsf', label: 'LSF' },
];

export function SettingsScreen({ profile }: { profile: Profile }) {
  const { colors, type, styles } = useThemedStyles(createStyles);
  const { api, ai, updateProfile, signOut } = useSession();
  const [practiceAvailable, setPracticeAvailable] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const current = readAccessibility(profile.accessibility_settings);
  const savedPhrases = current.aacPhrases;
  const [draft, setDraft] = useState<string[]>(savedPhrases);
  const [newPhrase, setNewPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useNotice();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [password, setPassword] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportPassword, setExportPassword] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let active = true;
    ai.capabilities()
      .then((list) => {
        if (active) setPracticeAvailable(list.some((c) => c.id === 'sign_practice' && c.available));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ai]);

  const normalizedDraft = normalizePhrases(draft);
  const phrasesDirty = JSON.stringify(normalizedDraft) !== JSON.stringify(normalizePhrases(savedPhrases));

  async function save(patch: ProfilePatch, message = 'Saved.') {
    setBusy(true);
    setError(null);
    try {
      await updateProfile(patch);
      setNotice(message);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function adjustCaptionSize(delta: number) {
    const next = clampCaptionSize(current.captionFontSize + delta);
    if (next === current.captionFontSize) return;
    save(accessibilityPatch(profile.accessibility_settings, { caption_font_size: next }));
  }

  function addPhrase() {
    const phrase = newPhrase.trim();
    if (!phrase || draft.length >= MAX_AAC_PHRASES) return;
    setDraft([...draft, phrase]);
    setNewPhrase('');
  }

  async function openPrivacyPolicy() {
    try {
      await Linking.openURL(legalPageUrl(API_BASE_URL, 'privacy'));
    } catch {
      setNotice('Could not open the privacy policy.');
    }
  }

  async function exportData() {
    setBusy(true);
    setError(null);
    try {
      const data = await api.exportData(exportPassword);
      setExportPassword('');
      setExporting(false);
      await shareDataExport(data);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount(password);
      await signOut();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={type.display}>{profile.full_name || profile.email}</Text>
        <ErrorText message={error} />
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {notice}
          </Text>
        ) : null}

        <Section title="Profile">
          <ProfileSection profile={profile} onNotice={setNotice} onError={setError} />
        </Section>

        <Section title="Communication">
          <OptionGroup label="Mode" options={COMM_MODES} value={profile.comm_mode} disabled={busy} onSelect={(value) => save({ comm_mode: value })} />
          <OptionGroup label="Language" options={LANGUAGES} value={profile.preferred_language} disabled={busy} onSelect={(value) => save({ preferred_language: value })} />
          <OptionGroup label="Sign system" options={SIGN_SYSTEMS} value={profile.sign_system} disabled={busy} onSelect={(value) => save({ sign_system: value })} />
        </Section>

        <Section title="Privacy">
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Discoverable</Text>
              <Text style={styles.hint}>
                Let people find you by exact email, @username, or phone number. When off, search cannot find you.
              </Text>
            </View>
            <Switch
              value={profile.discoverable}
              disabled={busy}
              onValueChange={(value) => save({ discoverable: value })}
              accessibilityLabel="Discoverable"
              trackColor={{ true: colors.primary, false: colors.track }}
            />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Share sign feedback</Text>
              <Text style={styles.hint}>
                Let your answers about whether a sign matched its phrase help improve sign translations. Only the phrase,
                the signs shown, and your answer are shared. Off by default.
              </Text>
            </View>
            <Switch
              value={profile.sign_contribution_consent === true}
              disabled={busy}
              onValueChange={(value) => save({ sign_contribution_consent: value })}
              accessibilityLabel="Share sign feedback"
              trackColor={{ true: colors.primary, false: colors.track }}
            />
          </View>
          <Text style={styles.hint}>
            Camera sign recognition is not in this version. Your camera is used for video calls and to record sign
            clips you send. No camera landmarks are collected.
          </Text>
          <TextButton label="Privacy policy" onPress={openPrivacyPolicy} />
        </Section>

        <Section title="Accessibility">
          <VoicePicker
            language={profile.preferred_language}
            selected={current.speechVoice}
            disabled={busy}
            onSelect={(voiceId) =>
              save(accessibilityPatch(profile.accessibility_settings, { speech_voice: voiceId }), 'Voice saved.')
            }
          />
          <View style={styles.stepper}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Caption size</Text>
              <Text style={styles.hint}>
                {current.captionFontSize} pt, from {MIN_CAPTION_SIZE} to {MAX_CAPTION_SIZE}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Smaller captions"
              accessibilityState={{ disabled: busy || current.captionFontSize <= MIN_CAPTION_SIZE }}
              disabled={busy || current.captionFontSize <= MIN_CAPTION_SIZE}
              onPress={() => adjustCaptionSize(-CAPTION_SIZE_STEP)}
              style={styles.stepButton}
            >
              <Minus size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Larger captions"
              accessibilityState={{ disabled: busy || current.captionFontSize >= MAX_CAPTION_SIZE }}
              disabled={busy || current.captionFontSize >= MAX_CAPTION_SIZE}
              onPress={() => adjustCaptionSize(CAPTION_SIZE_STEP)}
              style={styles.stepButton}
            >
              <Plus size={18} color={colors.ink} />
            </Pressable>
          </View>
          <Text style={[styles.preview, { fontSize: current.captionFontSize, lineHeight: Math.round(current.captionFontSize * 1.35) }]}>
            Caption preview
          </Text>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Auto-speak typed messages</Text>
              <Text style={styles.hint}>
                Read each message you type aloud in your language when you send it.
              </Text>
            </View>
            <Switch
              value={current.autoSpeakTypedMessages}
              disabled={busy}
              onValueChange={(value) =>
                save(accessibilityPatch(profile.accessibility_settings, { auto_speak_typed_messages: value }))
              }
              accessibilityLabel="Auto-speak typed messages"
              trackColor={{ true: colors.primary, false: colors.track }}
            />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Auto-play incoming sign clips</Text>
              <Text style={styles.hint}>Play each sign clip you receive when it arrives.</Text>
            </View>
            <Switch
              value={current.autoPlaySignClips}
              disabled={busy}
              onValueChange={(value) =>
                save(accessibilityPatch(profile.accessibility_settings, { auto_play_sign_clips: value }))
              }
              accessibilityLabel="Auto-play incoming sign clips"
              trackColor={{ true: colors.primary, false: colors.track }}
            />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>High-contrast colors</Text>
              <Text style={styles.hint}>Darker text, borders, and buttons for easier reading.</Text>
            </View>
            <Switch
              value={current.highContrast}
              disabled={busy}
              onValueChange={(value) =>
                save(accessibilityPatch(profile.accessibility_settings, { high_contrast: value }))
              }
              accessibilityLabel="High-contrast colors"
              trackColor={{ true: colors.primary, false: colors.track }}
            />
          </View>
        </Section>

        {practiceAvailable ? (
          <Section title="Sign practice">
            <Text style={styles.hint}>Practise fingerspelling letters with your camera. Video stays on this device.</Text>
            <PrimaryButton label="Start practice" onPress={() => setPracticing(true)} />
          </Section>
        ) : null}

        <Section title="AAC quick phrases">
          <Text style={styles.hint}>
            These phrases appear on the call soundboard. Each one is sent as a chat message. {draft.length} of {MAX_AAC_PHRASES} used.
          </Text>
          {draft.map((phrase, index) => (
            <View key={`${index}-${phrase}`} style={styles.phraseRow}>
              <Text style={styles.phraseText} numberOfLines={2}>
                {phrase}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove phrase ${phrase}`}
                onPress={() => setDraft(draft.filter((_, position) => position !== index))}
                hitSlop={8}
              >
                <Trash2 size={18} color={colors.danger} />
              </Pressable>
            </View>
          ))}
          <View style={styles.addRow}>
            <TextInput
              value={newPhrase}
              onChangeText={setNewPhrase}
              onSubmitEditing={addPhrase}
              maxLength={MAX_PHRASE_LENGTH}
              placeholder="New phrase"
              placeholderTextColor={colors.subtle}
              accessibilityLabel="New quick phrase"
              style={styles.addInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add phrase"
              accessibilityState={{ disabled: !newPhrase.trim() || draft.length >= MAX_AAC_PHRASES }}
              disabled={!newPhrase.trim() || draft.length >= MAX_AAC_PHRASES}
              onPress={addPhrase}
              style={[styles.addButton, (!newPhrase.trim() || draft.length >= MAX_AAC_PHRASES) && styles.addButtonIdle]}
            >
              <Text style={styles.addLabel}>Add</Text>
            </Pressable>
          </View>
          <PrimaryButton
            label="Save phrases"
            onPress={() => save(accessibilityPatch(profile.accessibility_settings, { aac_quick_phrases: normalizedDraft }), 'Phrases saved.')}
            disabled={!phrasesDirty || busy}
          />
        </Section>

        <Section title="Account">
          <TextButton label="Sign out" onPress={() => signOut().catch((caught) => setError(errorMessage(caught)))} />
          {exporting ? (
            <View style={styles.panel}>
              <Text style={styles.label}>Download your data</Text>
              <Text style={styles.hint}>
                This makes a text file of your account, profile, conversations, your own messages, and call records. It
                leaves out other people's messages, push tokens, and media files.
              </Text>
              <Field
                label="Password"
                value={exportPassword}
                onChangeText={setExportPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
              />
              <PrimaryButton label="Get my data" onPress={exportData} disabled={!exportPassword} loading={busy} />
              <TextButton label="Cancel" onPress={() => setExporting(false)} />
            </View>
          ) : (
            <TextButton label="Download my data" onPress={() => setExporting(true)} />
          )}
          {confirmingDelete ? (
            <View style={styles.danger}>
              <Text style={styles.label}>Delete your account?</Text>
              <Text style={styles.hint}>This permanently deletes your BridgeSign account. It cannot be undone.</Text>
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
              />
              <PrimaryButton
                label="Delete my account"
                onPress={deleteAccount}
                disabled={!password}
                loading={busy}
              />
              <TextButton label="Keep my account" onPress={() => setConfirmingDelete(false)} />
            </View>
          ) : (
            <TextButton label="Delete account" onPress={() => setConfirmingDelete(true)} />
          )}
        </Section>
      </ScrollView>
      {practicing ? <SignPracticeModal onClose={() => setPracticing(false)} /> : null}
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function OptionGroup<T extends string>({
  label,
  options,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  disabled: boolean;
  onSelect: (value: T) => void;
}) {
  const { styles } = useThemedStyles(createStyles);
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={value === option.value}
            onPress={() => {
              if (!disabled && value !== option.value) onSelect(option.value);
            }}
          />
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.xl, gap: spacing.lg, paddingBottom: 96 },
  notice: { ...type.caption, color: colors.online, fontWeight: '600' },
  section: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.muted },
  group: { gap: spacing.sm },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  hint: { ...type.caption, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchText: { flex: 1, gap: spacing.xs },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { color: colors.ink, fontWeight: '600' },
  phraseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
  },
  phraseText: { flex: 1, fontSize: 15, color: colors.ink },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  addInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    fontSize: 16,
    color: colors.ink,
  },
  addButton: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  addButtonIdle: { backgroundColor: colors.primaryDisabled },
  addLabel: { fontSize: 15, fontWeight: '700', color: colors.onPrimary },
  danger: { gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.danger },
  panel: { gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.track },
});
