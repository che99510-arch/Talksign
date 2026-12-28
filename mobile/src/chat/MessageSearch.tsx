import { useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, X } from 'lucide-react-native';

import { errorMessage } from '../api/client';
import type { ChatMessage } from '../api/types';
import { ErrorText } from '../components/ui';
import { useSession } from '../session/SessionProvider';
import { type Palette, type Typography, radius, spacing } from '../theme';
import { useThemedStyles } from '../ThemeProvider';
import { formatClock, messagePreview } from './format';

export function MessageSearch({
  conversationId,
  onClose,
  onJump,
}: {
  conversationId: number;
  onClose: () => void;
  onJump: (messageId: number) => void;
}) {
  const { colors, styles } = useThemedStyles(createStyles);
  const { chat } = useSession();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ChatMessage[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    const term = query.trim();
    if (!term) return;
    setSearching(true);
    setError(null);
    try {
      setResults(await chat.searchMessages(conversationId, term));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSearching(false);
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.searchBox}>
            <Search size={20} color={colors.subtle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={search}
              returnKeyType="search"
              autoFocus
              placeholder="Search this chat"
              placeholderTextColor={colors.subtle}
              accessibilityLabel="Search this chat"
              style={styles.input}
            />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close search" onPress={onClose} hitSlop={12}>
            <X size={24} color={colors.primary} />
          </Pressable>
        </View>

        <ErrorText message={error} />
        {searching ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}
        {results && results.length === 0 && !searching ? (
          <Text style={styles.empty}>No messages match “{query.trim()}”.</Text>
        ) : null}

        <FlatList
          data={results ?? []}
          keyExtractor={(message) => String(message.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Shows this message in the chat"
              onPress={() => onJump(item.id)}
              style={({ pressed }) => [styles.result, pressed && styles.resultPressed]}
            >
              <Text style={styles.resultBody}>{messagePreview(item)}</Text>
              <Text style={styles.resultMeta}>
                {item.mine ? 'You' : 'Them'} • {formatClock(item.created_at)}
              </Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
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
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.canvas,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: spacing.md },
  spinner: { paddingTop: spacing.lg },
  empty: { ...type.caption, textAlign: 'center', padding: spacing.xl },
  list: { padding: spacing.lg, gap: spacing.md },
  result: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  resultPressed: { backgroundColor: colors.selectedSurface },
  resultBody: { ...type.body, color: colors.ink },
  resultMeta: type.caption,
});
