import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, X } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import { ErrorText, PrimaryButton, TextButton } from '../components/ui';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { POLL_OPTION_MAX, POLL_OPTIONS_MAX, POLL_OPTIONS_MIN, POLL_QUESTION_MAX, checkPollDraft, type PollDraft } from './polls';

type Props = {
  visible: boolean;
  onSubmit: (draft: PollDraft) => Promise<void>;
  onClose: () => void;
};

export function PollComposer({ visible, onSubmit, onClose }: Props) {
  const { colors, styles } = useThemedStyles(createStyles);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(Array(POLL_OPTIONS_MIN).fill(''));
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  function reset() {
    setQuestion('');
    setOptions(Array(POLL_OPTIONS_MIN).fill(''));
    setAllowMultiple(false);
    setAnonymous(false);
    setError(null);
  }

  function close() {
    if (sending) return;
    reset();
    onClose();
  }

  function setOption(index: number, value: string) {
    setOptions((current) => current.map((option, position) => (position === index ? value : option)));
  }

  function removeOption(index: number) {
    setOptions((current) => current.filter((_, position) => position !== index));
  }

  async function submit() {
    const check = checkPollDraft(question, options);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onSubmit({ question: check.question, options: check.options, allowMultiple, anonymous });
      reset();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>New poll</Text>
            <TextInput
              accessibilityLabel="Poll question"
              placeholder="Ask a question"
              placeholderTextColor={colors.subtle}
              value={question}
              onChangeText={setQuestion}
              maxLength={POLL_QUESTION_MAX}
              editable={!sending}
              style={styles.input}
            />
            {options.map((option, index) => (
              <View key={index} style={styles.optionRow}>
                <TextInput
                  accessibilityLabel={`Option ${index + 1}`}
                  placeholder={`Option ${index + 1}`}
                  placeholderTextColor={colors.subtle}
                  value={option}
                  onChangeText={(value) => setOption(index, value)}
                  maxLength={POLL_OPTION_MAX}
                  editable={!sending}
                  style={[styles.input, styles.optionInput]}
                />
                {index >= POLL_OPTIONS_MIN ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove option ${index + 1}`}
                    onPress={() => removeOption(index)}
                    disabled={sending}
                    hitSlop={8}
                  >
                    <X size={20} color={colors.subtle} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            {options.length < POLL_OPTIONS_MAX ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setOptions((current) => [...current, ''])}
                disabled={sending}
                style={styles.addOption}
              >
                <Plus size={18} color={colors.primary} />
                <Text style={styles.addOptionLabel}>Add option</Text>
              </Pressable>
            ) : null}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Allow more than one answer</Text>
              <Switch
                accessibilityLabel="Allow more than one answer"
                value={allowMultiple}
                onValueChange={setAllowMultiple}
                disabled={sending}
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Anonymous poll</Text>
              <Switch
                accessibilityLabel="Anonymous poll"
                value={anonymous}
                onValueChange={setAnonymous}
                disabled={sending}
                trackColor={{ true: colors.primary, false: colors.border }}
              />
            </View>
            <ErrorText message={error} />
            <PrimaryButton label="Send poll" onPress={submit} disabled={sending} loading={sending} />
            <TextButton label="Cancel" onPress={close} disabled={sending} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  content: { padding: spacing.lg, gap: spacing.md },
  title: { ...type.label, textAlign: 'center' },
  input: {
    ...type.body,
    color: colors.ink,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.canvas,
  },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  optionInput: { flex: 1 },
  addOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  addOptionLabel: { ...type.button, color: colors.primary },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  switchLabel: { ...type.body, color: colors.ink, flex: 1 },
});
