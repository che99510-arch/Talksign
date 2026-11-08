import 'dart:ui_web' as ui_web;

import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

import '../../core/animations/motion.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Extracts the `list=` playlist id from a YouTube playlist URL.
String playlistIdOf(String sourceUrl) {
  final match = RegExp(r'list=([\w-]+)').firstMatch(sourceUrl);
  return match?.group(1) ?? '';
}

/// In-app playlist player (web only): privacy-enhanced youtube-nocookie
/// iframe registered as a platform view. Collapsed by default so lesson
/// pages stay light — tap to start watching without leaving the app.
class PlaylistPlayer extends StatefulWidget {
  const PlaylistPlayer({
    super.key,
    required this.sourceUrl,
    required this.sourceLabel,
  });
  final String sourceUrl;
  final String sourceLabel;

  @override
  State<PlaylistPlayer> createState() => _PlaylistPlayerState();
}

class _PlaylistPlayerState extends State<PlaylistPlayer> {
  static final Set<String> _registered = {};
  bool _open = false;

  void _ensureRegistered(String viewType, String playlistId) {
    if (_registered.contains(viewType)) return;
    ui_web.platformViewRegistry.registerViewFactory(viewType, (int viewId) {
      final iframe = web.HTMLIFrameElement()
        ..src =
            'https://www.youtube-nocookie.com/embed/videoseries?list=$playlistId&rel=0'
        ..allow = 'autoplay; encrypted-media; picture-in-picture'
        ..setAttribute('allowfullscreen', '');
      iframe.style
        ..setProperty('border', 'none')
        ..setProperty('width', '100%')
        ..setProperty('height', '100%');
      return iframe;
    });
    _registered.add(viewType);
  }

  @override
  Widget build(BuildContext context) {
    final playlistId = playlistIdOf(widget.sourceUrl);
    if (playlistId.isEmpty) {
      return const SizedBox.shrink();
    }

    if (!_open) {
      return NeuCard(
        onTap: () {
          final viewType = 'yt-playlist-$playlistId';
          _ensureRegistered(viewType, playlistId);
          setState(() => _open = true);
        },
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            const Icon(Icons.play_circle_fill_rounded,
                color: Color(0xFFE4574F), size: 30),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Watch in this app',
                      style: Neo.title.copyWith(fontSize: 15)),
                  const SizedBox(height: 2),
                  Text(widget.sourceLabel,
                      style: Neo.bodyMuted.copyWith(fontSize: 12.5)),
                ],
              ),
            ),
            const Icon(Icons.expand_more_rounded,
                size: 22, color: Neo.inkMuted),
          ],
        ),
      );
    }

    return NeuCard(
      padding: const EdgeInsets.all(10),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: Text(widget.sourceLabel,
                    style: Neo.bodyMuted.copyWith(fontSize: 12.5)),
              ),
              Pressable(
                onTap: () => setState(() => _open = false),
                child: const Icon(Icons.close_rounded,
                    size: 18, color: Neo.inkMuted),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: SizedBox(
              height: 210,
              child: HtmlElementView(viewType: 'yt-playlist-$playlistId'),
            ),
          ),
        ],
      ),
    );
  }
}
