import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../models/models.dart';
import 'mock_data.dart';
import 'api_client.dart';

/// Sign dictionary + text-to-sign + feedback. Mock mode implements the
/// honest-AI contract; the live skeleton has the exact /v1 endpoints.
abstract class SignRepository {
  List<SignEntry> dictionary();

  /// Gloss mapping per blueprint 9.3: multi-word phrases first, then words,
  /// then (live) pgvector nearest-neighbour as 'similar sign', otherwise
  /// the word is flagged unsupported — never silently dropped.
  TextToSignResult textToSign(String text);

  Future<void> submitFeedback(FeedbackReport report);

  Future<void> submit(FeedbackReport report);
}

/// Text → ordered clip IDs + unsupported-word list (endpoint
/// POST /v1/translate/text-to-sign).
class TextToSignResult {
  const TextToSignResult({required this.glossSequence, required this.unknown});
  final List<GlossClip> glossSequence;
  final List<String> unknown;
}

class GlossClip {
  const GlossClip({required this.gloss, required this.entryId});
  final String gloss;
  final String entryId;
}

class MockSignRepository implements SignRepository {
  final Map<String, SignEntry> _vocab = {
    for (final e in MockData.vocabulary) e.word: e,
  };

  @override
  List<SignEntry> dictionary() => List.unmodifiable(MockData.vocabulary);

  @override
  TextToSignResult textToSign(String text) {
    final words =
        text.toLowerCase().replaceAll(RegExp(r'[^\w\s]'), '').split(RegExp(r'\s+'))
          ..removeWhere((w) => w.isEmpty);

    final glosses = <GlossClip>[];
    final unknown = <String>[];

    // Multi-word phrases first.
    final phrases = <String, List<String>>{
      for (final p in MockData.phrasebook) p.text: p.glossSeq,
    };

    var i = 0;
    while (i < words.length) {
      String? matchedPhrase;
      List<String>? matchedSeq;
      var matchedLen = 1;
      for (final entry in phrases.entries) {
        final pw = entry.key
            .toLowerCase()
            .replaceAll(RegExp(r'[^\w\s]'), '')
            .split(RegExp(r'\s+'));
        if (words.length - i >= pw.length) {
          final slice = words.sublist(i, i + pw.length);
          if (_equalTrim(slice, pw)) {
            matchedPhrase = entry.key;
            matchedSeq = entry.value;
            matchedLen = pw.length;
            break;
          }
        }
      }
      if (matchedPhrase != null) {
        for (final g in matchedSeq!) {
          glosses.add(GlossClip(gloss: g, entryId: _entryIdForGloss(g)));
        }
        i += matchedLen;
        continue;
      }

      final entry = _vocab[words[i]];
      if (entry != null) {
        glosses.add(GlossClip(gloss: entry.gloss, entryId: entry.id));
      } else {
        unknown.add(words[i]);
      }
      i++;
    }

    return TextToSignResult(glossSequence: glosses, unknown: unknown);
  }

  static bool _equalTrim(List<String> a, List<String> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i].trim() != b[i].trim()) return false;
    }
    return true;
  }

  String _entryIdForGloss(String gloss) {
    final e = MockData.vocabulary.where(
      (v) => v.gloss.toLowerCase() == gloss.toLowerCase(),
    );
    return e.isEmpty ? 'unknown' : e.first.id;
  }

  @override
  Future<void> submitFeedback(FeedbackReport report) async {
    // Real backend: POST /v1/feedback (flag includes model version and,
    // with consent, the landmark sequence).
    await Future<void>.delayed(const Duration(milliseconds: 300));
  }

  @override
  Future<void> submit(FeedbackReport report) => submitFeedback(report);
}

class LiveSignRepository implements SignRepository {
  @override
  List<SignEntry> dictionary() {
    // GET /v1/signs?lang=bsl — backend returns the signed-vocabulary list
    throw UnimplementedError('Point ApiConfig at your Core API first.');
  }

  @override
  TextToSignResult textToSign(String text) {
    // POST /v1/translate/text-to-sign — when the backend is live, this would
    // call: await ApiClient.I.post('/v1/translate/text-to-sign', text)
    throw UnimplementedError('Point ApiConfig at your Core API first.');
  }

  @override
  Future<void> submitFeedback(FeedbackReport report) async {
    // POST /v1/feedback — includes model version and, with consent, the landmark sequence
    await ApiClient.I.post('/v1/feedback', report.toJson());
  }

  @override
  Future<void> submit(FeedbackReport report) => submitFeedback(report);
}

// ---- Speech-to-text demos ---------------------------------------------------

/// Streaming captions. Live backend is a WebSocket posting PCM 16 kHz to
/// /internal/stt/stream through the AI service (blueprint 8.4).
abstract class SpeechToTextService {
  bool get listening;
  void start({required ValueChanged<CaptionSegment> onPartial,
      required ValueChanged<CaptionSegment> onFinal});
  void stop();

  /// Demo hook only.
  void injectDemoScript();
}

/// Replays the captionScript with partials (300–500ms per blueprint 9.4)
/// so the UI behaves exactly as with a live stream.
class SimulatedSpeechService implements SpeechToTextService {
  final List<CaptionSegment> _finals = [];
  Timer? _ticker;
  var _total = 0;
  bool _listening = false;

  @override
  bool get listening => _listening;

  ValueChanged<CaptionSegment>? _onPartial;
  ValueChanged<CaptionSegment>? _onFinal;
  int _line = 0;
  int _char = 0;
  List<String> words = const [];

  @override
  void start({
    required ValueChanged<CaptionSegment> onPartial,
    required ValueChanged<CaptionSegment> onFinal,
  }) {
    _onPartial = onPartial;
    _onFinal = onFinal;
    _listening = true;
    _advance();
  }

  void _advance() {
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(milliseconds: 320), (t) {
      if (!_listening) {
        t.cancel();
        return;
      }
      final script = MockData.captionScript[_line % MockData.captionScript.length];
      final parts = script.$1.split(' ');
      if (_char < parts.length) {
        words = [...words, parts[_char]];
        _char++;
        final line = words.join(' ');
        // Partials surface progressively.
        _onPartial!(
          CaptionSegment(
            id: 'p$_total',
            text: line,
            isFinal: false,
            speaker: script.$2,
            at: DateTime.now(),
          ),
        );
      } else {
        _total++;
        final finalSeg = CaptionSegment(
          id: 'f$_total',
          text: words.join(' '),
          isFinal: true,
          speaker: script.$2,
          at: DateTime.now(),
        );
        _finals.add(finalSeg);
        _onFinal!(finalSeg);
        _line++;
        _char = 0;
        words = const [];
      }
    });
  }

  @override
  void stop() {
    _listening = false;
    _ticker?.cancel();
  }

  @override
  void injectDemoScript() {
    _line = 0;
  }
}

/// ---- Sign recognition (sign-to-text) --------------------------------------

/// On-device pipeline for the real app (MediaPipe landmarks → ONNX model,
/// native plugin emits SignWindowResult). The demo version produces
/// window results using the shared confidence policy so the tier UI can be
/// exercised without an ML model.
abstract class SignRecognitionService {
  void start({required ValueChanged<SignResult> onResult});
  void stop();
  void emitDemo(SignResult r);
}

class DemoSignRecognitionService implements SignRecognitionService {
  ValueChanged<SignResult>? _on;
  final Random _rnd = Random(3);

  @override
  void start({required ValueChanged<SignResult> onResult}) {
    _on = onResult;
    // Roll one plausible recognition straight away so the panel is alive.
    onResult(_roll());
  }

  SignResult _roll() {
    final vocab = MockData.vocabulary;
    final choice = vocab[_rnd.nextInt(vocab.length - 2)].word;
    final alt = vocab[_rnd.nextInt(vocab.length - 2)].word;
    final p = 0.35 + _rnd.nextDouble() * 0.64;
    return SignResult(
      topChoice: SignCandidate(word: choice, probability: p),
      alternatives: [
        SignCandidate(word: alt, probability: (0.9 - p).clamp(0, 1) * 0.6),
      ],
      tier: SignResult.tierFor(p),
      landmarkQuality: 0.72 + _rnd.nextDouble() * 0.27,
      modelVersion: 'demo-2026.10.1',
      at: DateTime.now(),
    );
  }

  @override
  void stop() => _on = null;

  @override
  void emitDemo(SignResult r) => _on?.call(r);
}
