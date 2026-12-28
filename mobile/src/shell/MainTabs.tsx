import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MessageSquare, Phone, User, type LucideIcon } from 'lucide-react-native';

import type { Conversation } from '../api/types';
import { CallOverlay } from '../calls/CallOverlay';
import { CallsProvider } from '../calls/CallsProvider';
import { CallsScreen } from '../calls/CallsScreen';
import { ChatsScreen } from '../chat/ChatsScreen';
import { ChatThreadScreen } from '../chat/ChatThreadScreen';
import { subscribeToNotificationTargets } from '../notifications/push';
import { InboxProvider } from '../realtime/InboxProvider';
import { useSession } from '../session/SessionProvider';
import { SettingsScreen } from '../settings/SettingsScreen';
import { type Palette, type Typography } from '../theme';
import { useThemedStyles } from '../ThemeProvider';

type TabKey = 'chats' | 'calls' | 'profile';

const TABS: { key: TabKey; label: string; Icon: LucideIcon }[] = [
  { key: 'chats', label: 'Chats', Icon: MessageSquare },
  { key: 'calls', label: 'Calls', Icon: Phone },
  { key: 'profile', label: 'Profile', Icon: User },
];

export function MainTabs() {
  const { colors, styles } = useThemedStyles(createStyles);
  const { profile, chat } = useSession();
  const [tab, setTab] = useState<TabKey>('chats');
  const [openConversation, setOpenConversation] = useState<Conversation | null>(null);

  useEffect(
    () =>
      subscribeToNotificationTargets((target) => {
        if (target.kind === 'call') {
          setTab('calls');
          return;
        }
        setTab('chats');
        chat
          .listConversations()
          .then((conversations) => {
            const match = conversations.find((conversation) => conversation.id === target.conversationId);
            if (match) setOpenConversation(match);
          })
          .catch(() => undefined);
      }),
    [chat],
  );

  if (!profile) return null;

  return (
    <InboxProvider>
      <CallsProvider>
        <View style={styles.flex}>
          <SafeAreaView style={[styles.safe, openConversation !== null && styles.hidden]} edges={['top']}>
            <View style={styles.body}>
              <View style={[styles.layer, tab !== 'chats' && styles.hidden]}>
                <ChatsScreen onOpenConversation={setOpenConversation} onOpenProfile={() => setTab('profile')} />
              </View>
              <View style={[styles.layer, tab !== 'profile' && styles.hidden]}>
                <SettingsScreen profile={profile} />
              </View>
              <View style={[styles.layer, tab !== 'calls' && styles.hidden]}>
                <CallsScreen />
              </View>
            </View>
            <SafeAreaView edges={['bottom']} style={styles.tabBar}>
              <View style={styles.tabRow} accessibilityRole="tablist">
                {TABS.map(({ key, label, Icon }) => {
                  const active = tab === key;
                  const tint = active ? colors.primary : colors.subtle;
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="tab"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: active }}
                      onPress={() => setTab(key)}
                      style={styles.tab}
                    >
                      <Icon size={24} color={tint} />
                      <Text style={[styles.tabLabel, { color: tint }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </SafeAreaView>
          </SafeAreaView>
          {openConversation ? (
            <View style={StyleSheet.absoluteFill}>
              <ChatThreadScreen
                conversation={openConversation}
                currentUserId={profile.id}
                onBack={() => setOpenConversation(null)}
                onChanged={setOpenConversation}
              />
            </View>
          ) : null}
          <CallOverlay />
        </View>
      </CallsProvider>
    </InboxProvider>
  );
}

const createStyles = (colors: Palette, type: Typography) => StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.canvas },
  body: { flex: 1 },
  layer: { flex: 1 },
  hidden: { display: 'none' },
  tabBar: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  tabRow: { flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, gap: 4 },
  tabLabel: { fontSize: 12, fontWeight: '600' },
});
