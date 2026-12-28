import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Non-web fallback: no iframe platform views on mobile/desktop, so the
/// player card opens the source playlist in the native browser instead.
class PlaylistPlayer extends StatelessWidget {
  const PlaylistPlayer({
    super.key,
    required this.sourceUrl,
    required this.sourceLabel,
  });
  final String sourceUrl;
  final String sourceLabel;

  Future<void> _open() async {
    final uri = Uri.parse(sourceUrl);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    return NeuCard(
      onTap: _open,
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          const Icon(Icons.play_circle_fill_rounded,
              color: Color(0xFFE4574F), size: 30),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              'Watch the full playlist — $sourceLabel',
              style: Neo.body.copyWith(fontSize: 14),
            ),
          ),
          const Icon(Icons.open_in_new_rounded, size: 17, color: Neo.inkMuted),
        ],
      ),
    );
  }
}
