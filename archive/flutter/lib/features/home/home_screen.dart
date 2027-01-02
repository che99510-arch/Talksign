import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/animations/motion.dart';
import '../../core/logo/toksign_logo.dart';
import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/services/curriculum.dart';
import '../../core/services/mock_data.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  int _tab = 0;

  static const _destinations = [
    (Icons.chat_bubble_rounded, 'Chats'),
    (Icons.sign_language, 'Learn'),
    (Icons.videocam_rounded, 'Call'),
    (Icons.settings_rounded, 'Me'),
  ];

  void _select(int i) {
    if (i == _tab) return;
    setState(() => _tab = i);
    if (ref.read(settingsProvider).s.haptics) {
      HapticFeedback.selectionClick();
    }
  }

  @override
  Widget build(BuildContext context) {
    final chat = ref.watch(chatProvider);

    return Scaffold(
      backgroundColor: Neo.bg,
      body: Stack(
        children: [
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 260),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            transitionBuilder: (child, anim) => FadeTransition(
              opacity: anim,
              child: SlideTransition(
                position: Tween(
                  begin: const Offset(0, 0.015),
                  end: Offset.zero,
                ).animate(anim),
                child: child,
              ),
            ),
            child: KeyedSubtree(
              key: ValueKey(_tab),
              child: switch (_tab) {
                0 => const _ChatsTab(),
                1 => const _LearnTab(),
                2 => const _CallTab(),
                _ => const _MeTab(),
              },
            ),
          ),
          if (chat.outboxCount > 0)
            Positioned(
              left: 0,
              right: 0,
              bottom: 106,
              child: Center(
                child: Entrance(
                  popped: true,
                  child: _OfflineBanner(
                    label: '${chat.outboxCount} message(s) queued for network',
                  ),
                ),
              ),
            ),
        ],
      ),
      bottomNavigationBar: _NavRail(
        destinations: _destinations,
        current: _tab,
        onSelect: _select,
      ),
    );
  }
}

class _NavRail extends StatelessWidget {
  const _NavRail({
    required this.destinations,
    required this.current,
    required this.onSelect,
  });

  final List<(IconData, String)> destinations;
  final int current;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
      child: Container(
        height: 72,
        decoration: BoxDecoration(
          color: Neo.surface,
          borderRadius: BorderRadius.circular(30),
          boxShadow: Neo.raised,
        ),
        child: Row(
          children: List.generate(destinations.length, (i) {
            final (icon, label) = destinations[i];
            final active = i == current;
            return Expanded(
              child: Semantics(
                button: true,
                label: label,
                selected: active,
                child: Pressable(
                  onTap: () => onSelect(i),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 300),
                    curve: Curves.easeOutCubic,
                    margin:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 9),
                    decoration: BoxDecoration(
                      gradient: active ? Neo.brand : null,
                      color: active ? null : Colors.transparent,
                      borderRadius: BorderRadius.circular(22),
                      boxShadow: active
                          ? const [
                              BoxShadow(
                                color: Color(0x397B5CFA),
                                blurRadius: 16,
                              ),
                            ]
                          : const [],
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          icon,
                          size: 22,
                          color: active ? Colors.white : Neo.inkMuted,
                        ),
                        AnimatedSize(
                          duration: const Duration(milliseconds: 260),
                          curve: Curves.easeOutCubic,
                          child: active
                              ? Padding(
                                  padding: const EdgeInsets.only(left: 7),
                                  child: Text(
                                    label,
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 13.5,
                                    ),
                                  ),
                                )
                              : const SizedBox.shrink(),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}

class _HomeHeader extends StatelessWidget {
  const _HomeHeader();

  @override
  Widget build(BuildContext context) => Row(
        children: [
          const TokSignMark(size: 42),
          const SizedBox(width: 4),
          const TokSignWordmark(size: 23),
          const Spacer(),
          NeuIconButton(
            icon: Icons.settings_rounded,
            onTap: () => showRiseSheet(
              context: context,
              builder: (_) => const SettingsSheet(),
            ),
          ),
        ],
      );
}

/// ---- Chats ---------------------------------------------------------------
class _ChatsTab extends ConsumerWidget {
  const _ChatsTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chat = ref.watch(chatProvider);
    final convos = chat.conversations.values.toList()
      ..sort((a, b) => b.lastAt.compareTo(a.lastAt));

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 110),
        children: [
          const _HomeHeader(),
          const SizedBox(height: 20),
          Entrance(
            child: _StartCallCard(onTap: () => context.push('/call')),
          ),
          const SizedBox(height: 24),
          const SectionLabel('Conversations'),
          for (final (i, c) in convos.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 13),
              child: Entrance(
                index: i + 1,
                child: _ConversationCard(
                  conversation: c,
                  onTap: () => context.push('/chat/${c.id}'),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ConversationCard extends StatelessWidget {
  const _ConversationCard({required this.conversation, required this.onTap});
  final Conversation conversation;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = conversation;
    return NeuCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          PersonAvatar(person: c.peer, size: 50),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        c.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: Neo.title.copyWith(fontSize: 17),
                      ),
                    ),
                    Text(
                      _HumanTime.at(c.lastAt),
                      style: Neo.bodyMuted.copyWith(fontSize: 12),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        c.lastPreview,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: Neo.bodyMuted,
                      ),
                    ),
                    if (c.unread > 0)
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          gradient: Neo.brand,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          '${c.unread}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _StartCallCard extends StatelessWidget {
  const _StartCallCard({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => NeuCard(
        onTap: onTap,
        padding: EdgeInsets.zero,
        child: Container(
          decoration: BoxDecoration(
            gradient: Neo.brand,
            borderRadius: BorderRadius.circular(Neo.radiusCard),
            boxShadow: Neo.glow,
          ),
          padding: const EdgeInsets.all(20),
          child: Row(
            children: [
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.18),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.videocam_rounded,
                    color: Colors.white, size: 27),
              ),
              const SizedBox(width: 16),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Start a call',
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 18,
                      ),
                    ),
                    SizedBox(height: 3),
                    Text(
                      'Live captions + sign output in the interpreter panel',
                      style: TextStyle(
                        color: Color(0xE6FFFFFF),
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(Icons.arrow_forward_rounded, color: Colors.white),
            ],
          ),
        ),
      );
}

/// ---- Learn ---------------------------------------------------------------
/// Due-count practice entry shown on the Learn tab.
class _PracticeDueCard extends ConsumerWidget {
  const _PracticeDueCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final due =
        ref.watch(practiceStoreProvider).dueCount(Curriculum.cardIds());
    final next = ref.read(practiceStoreProvider).nextDue(Curriculum.cardIds());
    return NeuCard(
      onTap: () => context.push('/practice'),
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          Stack(
            clipBehavior: Clip.none,
            children: [
              NeuIconButton(
                icon: Icons.psychology_alt_rounded,
                size: 46,
                active: due > 0,
                onTap: null,
              ),
              if (due > 0)
                Positioned(
                  right: -4,
                  top: -4,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 7, vertical: 2),
                    decoration: BoxDecoration(
                      color: Neo.accent,
                      borderRadius: BorderRadius.circular(10),
                      boxShadow: Neo.glow,
                    ),
                    child: Text(
                      '$due',
                      style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  due > 0
                      ? 'Practice — $due card${due == 1 ? '' : 's'} due'
                      : 'Practice — all caught up',
                  style: Neo.title.copyWith(fontSize: 16),
                ),
                const SizedBox(height: 3),
                Text(
                  due > 0
                      ? 'A few minutes keeps signs from fading.'
                      : (next == null
                          ? 'Start a lesson, then review it here.'
                          : 'Next review ${_HumanTime.at(next)}.'),
                  style: Neo.bodyMuted.copyWith(fontSize: 13),
                ),
              ],
            ),
          ),
          const Icon(Icons.chevron_right_rounded,
              color: Neo.inkMuted, size: 26),
        ],
      ),
    );
  }
}

/// Reusable entry card for a call/translation mode.
class _ModeCallCard extends StatelessWidget {
  const _ModeCallCard({
    required this.icon,
    required this.accent,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
  final IconData icon;
  final Color accent;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => NeuCard(
        onTap: onTap,
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [accent, accent.withValues(alpha: 0.75)],
                ),
                borderRadius: BorderRadius.circular(15),
                boxShadow: Neo.glow,
              ),
              child: Icon(icon, color: Colors.white, size: 22),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      style: Neo.title.copyWith(fontSize: 16)),
                  const SizedBox(height: 3),
                  Text(subtitle, style: Neo.bodyMuted.copyWith(fontSize: 13)),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded,
                color: Neo.inkMuted, size: 26),
          ],
        ),
      );
}

class _LearnTab extends StatelessWidget {
  const _LearnTab();

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 110),
        children: [
          const _HomeHeader(),
          const SizedBox(height: 20),
          Entrance(
            child: _ModeCallCard(
              icon: Icons.movie_filter_outlined,
              accent: Neo.accent,
              title: 'Text to sign',
              subtitle:
                  'Type any phrase and watch it play back as validated BSL '
                  'clips in word order.',
              onTap: () => context.push('/text-to-sign'),
            ),
          ),
          const SizedBox(height: 24),
          Entrance(
            index: 1,
            child: _ModeCallCard(
              icon: Icons.school_rounded,
              accent: Neo.accentA,
              title: 'Learn BSL — 8 units, step by step',
              subtitle:
                  'Alphabet, greetings, numbers, people, feelings, questions '
                  'and repair phrases — from the team\'s source courses.',
              onTap: () => context.push('/learn'),
            ),
          ),
          const SizedBox(height: 12),
          Entrance(
            index: 2,
            child: _PracticeDueCard(),
          ),
          const SizedBox(height: 24),
          const Text('Phrasebook', style: Neo.display),
          const SizedBox(height: 6),
          const Text(
            'Trusted sign vocabulary support, not translation. Every clip in '
            'the library carries native-signer sign-off.',
            style: Neo.bodyMuted,
          ),
          const SizedBox(height: 20),
          for (final (i, p) in MockData.phrasebook.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Entrance(
                index: i,
                child: NeuCard(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      const Icon(Icons.sign_language,
                          color: Neo.accent, size: 26),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Text(p.text, style: Neo.title.copyWith(fontSize: 16)),
                      ),
                      Text(p.glossSeq.join(' · '),
                          style: Neo.bodyMuted.copyWith(fontSize: 12)),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// ---- Call tab ------------------------------------------------------------
class _CallTab extends StatelessWidget {
  const _CallTab();

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 110),
        children: [
          const _HomeHeader(),
          const SizedBox(height: 20),
          const Text('Calls', style: Neo.display),
          const SizedBox(height: 6),
          const Text(
            'Calls always carry the interpreter panel — captions for speech, '
            'sign-to-text with confidence tiers, and text-to-sign support.',
            style: Neo.bodyMuted,
          ),
          const SizedBox(height: 20),
          Entrance(child: _StartCallCard(onTap: () => context.push('/call'))),
          const SizedBox(height: 12),
          Entrance(
            index: 1,
            child: _ModeCallCard(
              icon: Icons.phone_in_talk_rounded,
              accent: Neo.accentA,
              title: 'Audio call',
              subtitle:
                  'Voice-only with live AI captions for deaf participants.',
              onTap: () => context.push('/audio-call'),
            ),
          ),
          const SizedBox(height: 12),
          Entrance(
            index: 2,
            child: _ModeCallCard(
              icon: Icons.photo_camera_rounded,
              accent: Neo.accent,
              title: 'Sign camera',
              subtitle:
                  'Sign to text: point the camera and read the recognised '
                  'gloss with its confidence tier.',
              onTap: () => context.push('/sign-camera'),
            ),
          ),
          const SizedBox(height: 16),
          Entrance(
            index: 3,
            child: const NeuCard(
              child: Row(
                children: [
                  Icon(Icons.record_voice_over_rounded, color: Neo.accent),
                  SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Read-aloud uses on-device TTS, so recognitions can be '
                      'spoken even offline.',
                      style: Neo.bodyMuted,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Entrance(
            index: 2,
            child: const NeuCard(
              child: Row(
                children: [
                  Icon(Icons.flash_on_rounded, color: Neo.accentA),
                  SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Incoming calls raise a flashing light alert by default; '
                      'turn it off in Accessibility.',
                      style: Neo.bodyMuted,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// ---- Me ------------------------------------------------------------------
class _MeTab extends ConsumerWidget {
  const _MeTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 110),
        children: [
          const _HomeHeader(),
          const SizedBox(height: 20),
          Entrance(
            child: NeuCard(
              child: Row(
                children: [
                  PersonAvatar(person: MockData.me, size: 56),
                  const SizedBox(width: 14),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('You', style: Neo.title),
                        Text('Sign language: BSL', style: Neo.bodyMuted),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 18),
          const SectionLabel('Preferences'),
          Entrance(
            index: 1,
            child: _MeRow(
              icon: Icons.accessibility_new_rounded,
              title: 'Accessibility',
              subtitle: 'Text size, captions, motion, haptics',
              onTap: () => showRiseSheet(
                context: context,
                builder: (_) => const SettingsSheet(),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Entrance(
            index: 2,
            child: _MeRow(
              icon: Icons.privacy_tip_rounded,
              title: 'Privacy & consent',
              subtitle: 'Granular, withdrawable anytime',
              onTap: () => showRiseSheet(
                context: context,
                builder: (_) => const SettingsSheet(),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Entrance(
            index: 3,
            child: _MeRow(
              icon: Icons.logout_rounded,
              title: 'Sign out',
              subtitle: 'Ends this session',
              onTap: () async {
                await ref.read(authProvider).signOut();
                await ref
                    .read(settingsProvider)
                    .persistDemoSignIn(false);
                if (context.mounted) context.go('/auth');
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _MeRow extends StatelessWidget {
  const _MeRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => NeuCard(
        onTap: onTap,
        child: Row(
          children: [
            NeuIconButton(icon: icon, onTap: null, active: true),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: Neo.title),
                  Text(subtitle, style: Neo.bodyMuted),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, color: Neo.inkFaint),
          ],
        ),
      );
}


class _OfflineBanner extends StatelessWidget {
  const _OfflineBanner({required this.label});
  final String label;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        decoration: BoxDecoration(
          color: const Color(0xFFFFF3E0),
          borderRadius: BorderRadius.circular(16),
          boxShadow: Neo.raisedSoft,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.wifi_off_rounded, size: 17, color: Neo.tierMedium),
            const SizedBox(width: 8),
            Flexible(
              child: Text(label, style: Neo.bodyMuted.copyWith(fontSize: 12.5)),
            ),
          ],
        ),
      );
}

class _HumanTime {
  static String at(DateTime t) {
    final d = DateTime.now().difference(t);
    if (d.inMinutes < 1) return 'now';
    if (d.inHours < 1) return '${d.inMinutes}m';
    if (d.inDays < 1) return '${d.inHours}h';
    return '${d.inDays}d';
  }
}
