import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/animations/motion.dart';
import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/services/mock_data.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

class ChatScreen extends ConsumerWidget {
  const ChatScreen(this.conversationId, {super.key});
  final String conversationId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final chat = ref.watch(chatProvider);
    final convo = chat.conversations[conversationId];
    if (convo == null) return const SizedBox.shrink();

    ref.read(chatProvider).openConversation(conversationId);

    final messages = chat.messagesOf(conversationId);

    return Scaffold(
      backgroundColor: Neo.bg,
      appBar: _ChatAppBar(conversation: convo, queued: chat.outboxCount),
      body: Column(
        children: [
          Expanded(
            child: _MessageList(messages: messages, peer: convo.peer),
          ),
          _Composer(
            onSend: (text) {
              chat.send(conversationId, text);
              if (ref.read(settingsProvider).s.haptics) {
                HapticFeedback.selectionClick();
              }
            },
          ),
        ],
      ),
    );
  }
}

class _ChatAppBar extends StatelessWidget implements PreferredSizeWidget {
  const _ChatAppBar({required this.conversation, required this.queued});
  final Conversation conversation;
  final int queued;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight + 2);

  @override
  Widget build(BuildContext context) {
    final c = conversation;
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 34, 14, 6),
      child: NeuCard(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        shadows: Neo.raisedSoft,
        child: Row(
          children: [
            NeuIconButton(
              icon: Icons.arrow_back_rounded,
              size: 42,
              onTap: () => context.pop(),
            ),
            const SizedBox(width: 10),
            PersonAvatar(person: c.peer, size: 44),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(c.title, style: Neo.title.copyWith(fontSize: 17)),
                  Row(
                    children: [
                      Icon(
                        c.peer.communicationMode ==
                                CommunicationMode.sign
                            ? Icons.sign_language
                            : c.peer.communicationMode ==
                                    CommunicationMode.voice
                                ? Icons.mic_rounded
                                : Icons.record_voice_over_rounded,
                        size: 13,
                        color: Neo.inkMuted,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        'communicates: ${_ChatAppBar.communicatesIn(c.peer)}',
                        style: Neo.bodyMuted.copyWith(fontSize: 12),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            NeuIconButton(
              icon: Icons.videocam_rounded,
              active: true,
              onTap: () => context.push('/call'),
            ),
          ],
        ),
      ),
    );
  }

  static String communicatesIn(Person p) => switch (p.communicationMode) {
    CommunicationMode.sign => 'signs',
    CommunicationMode.voice => 'speaks',
    CommunicationMode.speakForMe => 'types',
  };
}

class _MessageList extends ConsumerWidget {
  const _MessageList({required this.messages, required this.peer});
  final List<Message> messages;
  final Person peer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (messages.isEmpty) {
      return Center(
        child: Text('Say hello 👋', style: Neo.bodyMuted),
      );
    }
    return ListView.builder(
      reverse: false,
      padding: const EdgeInsets.fromLTRB(18, 12, 18, 4),
      itemCount: messages.length,
      itemBuilder: (context, i) {
        final isLast = i == messages.length - 1;
        final m = messages[i];
        final shouldAnimate = isLast ||
            (i > 0 && messages[i].delivery == DeliveryState.queued);
        return _MessageBubble(
          message: m,
          peer: peer,
          animateEntry: shouldAnimate,
          index: i % 6,
        );
      },
    );
  }
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({
    required this.message,
    required this.peer,
    required this.animateEntry,
    required this.index,
  });
  final Message message;
  final Person peer;
  final bool animateEntry;
  final int index;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final mine = m.isMine;

    final bubble = Container(
      constraints: const BoxConstraints(maxWidth: 280),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
      decoration: BoxDecoration(
        gradient: mine ? Neo.brand : null,
        color: mine ? null : Neo.surface,
        borderRadius: BorderRadius.only(
          topLeft: const Radius.circular(24),
          topRight: const Radius.circular(24),
          bottomLeft: Radius.circular(mine ? 24 : 6),
          bottomRight: Radius.circular(mine ? 6 : 24),
        ),
        boxShadow: mine
            ? Neo.glow
            : const [
                BoxShadow(
                  color: Color(0xFFD6D2EF),
                  blurRadius: 12,
                  offset: Offset(5, 5),
                ),
                BoxShadow(
                  color: Colors.white,
                  blurRadius: 12,
                  offset: Offset(-5, -5),
                ),
              ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            m.text,
            style: mine
                ? Neo.body.copyWith(color: Colors.white)
                : Neo.body,
          ),
          const SizedBox(height: 3),
          Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              Text(
                _clock(m.at),
                style: TextStyle(
                  fontSize: 10.5,
                  color: mine
                      ? Colors.white.withValues(alpha: 0.8)
                      : Neo.inkMuted,
                ),
              ),
              if (mine) ...[
                const SizedBox(width: 6),
                _DeliveryTicks(delivery: m.delivery),
              ],
            ],
          ),
        ],
      ),
    );

    Widget result = Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: bubble,
    );

    if (animateEntry) {
      result = Entrance(
        index: index,
        distance: 18,
        duration: const Duration(milliseconds: 320),
        child: result,
      );
    }
    return result;
  }

  static String _clock(DateTime t) =>
      '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
}

/// Queued → sending → sent ✓ → delivered ✓✓ → read (colored ticks).
class _DeliveryTicks extends StatelessWidget {
  const _DeliveryTicks({required this.delivery});
  final DeliveryState delivery;

  @override
  Widget build(BuildContext context) {
  Color tickColor(DeliveryState d) => switch (d) {
          DeliveryState.read => const Color(0xFFBFE9FF),
          _ => Colors.white.withValues(alpha: 0.75),
        };
    final icon = switch (delivery) {
      DeliveryState.queued => Icons.access_time_rounded,
      DeliveryState.sending => Icons.arrow_upward_rounded,
      DeliveryState.sent => Icons.done_rounded,
      DeliveryState.delivered ||
      DeliveryState.read ||
      DeliveryState.failed => Icons.done_all_rounded,
    };
    final size = delivery == DeliveryState.queued ? 12.0 : 13.0;
    final spin = delivery == DeliveryState.sending;
    final w = Icon(icon, size: size, color: tickColor(delivery));
    return spin ? RotatingIcon(child: w) : w;
  }
}

class RotatingIcon extends StatefulWidget {
  const RotatingIcon({super.key, required this.child});
  final Widget child;

  @override
  State<RotatingIcon> createState() => _RotatingIconState();
}

class _RotatingIconState extends State<RotatingIcon>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  )..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = InheritedMotion.maybeOf(context)?.reducedMotion ?? false;
    if (reduced) return widget.child;
    return RotationTransition(
      turns: _c,
      child: widget.child,
    );
  }
}

/// ---- Composer ------------------------------------------------------------
class _Composer extends StatefulWidget {
  const _Composer({required this.onSend});
  final ValueChanged<String> onSend;

  @override
  State<_Composer> createState() => _ComposerState();
}

class _ComposerState extends State<_Composer> {
  final _controller = TextEditingController();
  bool _hasText = false;

  void _send() {
    final t = _controller.text.trim();
    if (t.isEmpty) return;
    widget.onSend(t);
    _controller.clear();
    setState(() => _hasText = false);
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 8, 14, 12),
        child: Row(
          children: [
            NeuIconButton(
              icon: Icons.bolt_rounded,
              active: true,
              onTap: () async {
                final phrase = await showRiseSheet<String>(
                  context: context,
                  builder: (_) => const _QuickPhrasesSheet(),
                );
                if (phrase != null) {
                  widget.onSend(phrase);
                }
              },
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 18),
                decoration: BoxDecoration(
                  color: Neo.surface,
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: Neo.raisedSoft,
                ),
                child: TextField(
                  controller: _controller,
                  focusNode: FocusNode(skipTraversal: false),
                  style: Neo.body,
                  cursorColor: Neo.accent,
                  decoration: InputDecoration(
                    hintText: 'Type a message…',
                    hintStyle: Neo.bodyMuted,
                    border: InputBorder.none,
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  onChanged: (v) => setState(() => _hasText = v.trim().isNotEmpty),
                  onSubmitted: (_) => _send(),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Pressable(
              onTap: _hasText ? _send : null,
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeOutCubic,
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  gradient: _hasText ? Neo.brand : null,
                  color: _hasText ? null : Neo.bgDeep,
                  shape: BoxShape.circle,
                  boxShadow:
                      _hasText ? Neo.glow : const [],
                ),
                child: Icon(
                  _hasText ? Icons.send_rounded : Icons.mic_none_rounded,
                  color: _hasText ? Colors.white : Neo.inkMuted,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuickPhrasesSheet extends ConsumerWidget {
  const _QuickPhrasesSheet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return SheetShell(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Expanded(child: Text('Quick phrases', style: Neo.title)),
              NeuIconButton(
                icon: Icons.close_rounded,
                size: 38,
                onTap: () => Navigator.pop(context),
              ),
            ],
          ),
          const SizedBox(height: 14),
          for (final (i, p) in MockData.quickPhrases.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Entrance(
                index: i,
                child: NeuCard(
                  color: Neo.surfaceAlt,
                  shadows: Neo.raisedSoft,
                  onTap: () => Navigator.pop(context, p.text),
                  child: Text(p.text, style: Neo.body),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

