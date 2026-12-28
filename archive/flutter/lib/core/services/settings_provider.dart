import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';
import 'mock_data.dart';

/// Accessibility + language settings. Everything is a product promise from
/// blueprint F10/F12, so the switches drive real behaviour everywhere.
class AppSettings {
  const AppSettings({
    this.textScale = 1.0,
    this.highContrast = false,
    this.captionStyle = CaptionStyle.normal,
    this.reducedMotion = false,
    this.haptics = true,
    this.flashingAlerts = true,
    this.captionSize = 17.0,
    this.readSignsAloud = false,
    this.reviewMode = false,
    this.signLanguage = 'bsl',
    this.consents = const {},
    this.simulatedOffline = false,
    this.feedback = const [],
    this.seenOnboarding = false,
    this.signedInDemo = false,
  });

  final double textScale;
  final bool highContrast;
  final CaptionStyle captionStyle;
  final bool reducedMotion;
  final bool haptics;
  final bool flashingAlerts;
  final double captionSize;
  final bool readSignsAloud;
  final bool reviewMode;
  final String signLanguage;
  final Map<ConsentKind, ConsentRecord> consents;
  // Demo-only: lets the offline-first experience (J2) be explored anywhere.
  final bool simulatedOffline;
  final List<FeedbackReport> feedback;
  final bool seenOnboarding;
  final bool signedInDemo;

  AppSettings copyWith({
    double? textScale,
    bool? highContrast,
    CaptionStyle? captionStyle,
    bool? reducedMotion,
    bool? haptics,
    bool? flashingAlerts,
    double? captionSize,
    bool? readSignsAloud,
    bool? reviewMode,
    String? signLanguage,
    Map<ConsentKind, ConsentRecord>? consents,
    bool? simulatedOffline,
    List<FeedbackReport>? feedback,
    bool? seenOnboarding,
    bool? signedInDemo,
  }) =>
      AppSettings(
        textScale: textScale ?? this.textScale,
        highContrast: highContrast ?? this.highContrast,
        captionStyle: captionStyle ?? this.captionStyle,
        reducedMotion: reducedMotion ?? this.reducedMotion,
        haptics: haptics ?? this.haptics,
        flashingAlerts: flashingAlerts ?? this.flashingAlerts,
        captionSize: captionSize ?? this.captionSize,
        readSignsAloud: readSignsAloud ?? this.readSignsAloud,
        reviewMode: reviewMode ?? this.reviewMode,
        signLanguage: signLanguage ?? this.signLanguage,
        consents: consents ?? this.consents,
        simulatedOffline: simulatedOffline ?? this.simulatedOffline,
        feedback: feedback ?? this.feedback,
        seenOnboarding: seenOnboarding ?? this.seenOnboarding,
        signedInDemo: signedInDemo ?? this.signedInDemo,
      );

  Map<String, dynamic> toJson() => {
        'textScale': textScale,
        'highContrast': highContrast,
        'captionStyle': captionStyle.name,
        'reducedMotion': reducedMotion,
        'haptics': haptics,
        'flashingAlerts': flashingAlerts,
        'captionSize': captionSize,
        'readSignsAloud': readSignsAloud,
        'reviewMode': reviewMode,
        'signLanguage': signLanguage,
        'simulatedOffline': simulatedOffline,
        'seenOnboarding': seenOnboarding,
        'signedInDemo': signedInDemo,
        'consents': consents.map(
          (k, v) => MapEntry(
            k.name,
            {
              'granted': v.granted,
              'at': v.at.toIso8601String(),
              'policyVersion': v.policyVersion,
            },
          ),
        ),
        'feedback': feedback
            .map((f) => {
                  'id': f.id,
                  'referenceText': f.referenceText,
                  'predictedText': f.predictedText,
                  'kind': f.kind.name,
                  'at': f.at.toIso8601String(),
                  'modelVersion': f.modelVersion,
                  'includeLandmarks': f.includeLandmarks,
                })
            .toList(),
      };

  static AppSettings fromJson(Map<String, dynamic> j) => AppSettings(
        textScale: (j['textScale'] as num?)?.toDouble() ?? 1.0,
        highContrast: j['highContrast'] as bool? ?? false,
        captionStyle: CaptionStyle.values
            .firstWhere((c) => c.name == j['captionStyle'],
                orElse: () => CaptionStyle.normal),
        reducedMotion: j['reducedMotion'] as bool? ?? false,
        haptics: j['haptics'] as bool? ?? true,
        flashingAlerts: j['flashingAlerts'] as bool? ?? true,
        captionSize: (j['captionSize'] as num?)?.toDouble() ?? 17.0,
        readSignsAloud: j['readSignsAloud'] as bool? ?? false,
        reviewMode: j['reviewMode'] as bool? ?? false,
        signLanguage: j['signLanguage'] as String? ?? 'bsl',
        simulatedOffline: j['simulatedOffline'] as bool? ?? false,
        seenOnboarding: j['seenOnboarding'] as bool? ?? false,
        signedInDemo: j['signedInDemo'] as bool? ?? false,
        consents: _decConsents(j['consents']),
        feedback: _decFeedback(j['feedback']),
      );

  static Map<ConsentKind, ConsentRecord> _decConsents(Object? raw) {
    if (raw is! Map) return const {};
    return raw.map(
      (k, v) {
        final kind = ConsentKind.values.byName(k as String);
        return MapEntry(
          kind,
          ConsentRecord(
            kind: kind,
            granted: v['granted'] as bool,
            at: DateTime.parse(v['at'] as String),
            policyVersion: v['policyVersion'] as String,
          ),
        );
      },
    );
  }

  static List<FeedbackReport> _decFeedback(Object? raw) {
    if (raw is! List) return const [];
    return raw.map<FeedbackReport>((m) {
      final j = m as Map;
      return FeedbackReport(
        id: j['id'] as String,
        referenceText: j['referenceText'] as String,
        predictedText: j['predictedText'] as String,
        kind: FeedbackKind.values.byName(j['kind'] as String),
        at: DateTime.parse(j['at'] as String),
        modelVersion: j['modelVersion'] as String,
        includeLandmarks: j['includeLandmarks'] as bool,
      );
    }).toList();
  }
}

enum CaptionStyle { normal, large, highContrastBars }

/// Persisted, reactive settings with fully wired consents + feedback store.
class SettingsProvider extends ChangeNotifier {
  SettingsProvider(this._prefs) {
    final raw = _prefs.getString('toksign.settings');
    if (raw != null) {
      try {
        _s = AppSettings.fromJson(jsonDecode(raw) as Map<String, dynamic>);
      } catch (_) {/* corrupted store → defaults */}
    }
    _allConsentGiven = _prefs.getBool('toksign.allConsentGiven') ?? false;
  }

  final SharedPreferences _prefs;
  AppSettings _s = const AppSettings();
  bool _allConsentGiven = false;

  AppSettings get s => _s;
  bool get allConsentGiven => _allConsentGiven;

  Future<void> _commit() async {
    await _prefs.setString('toksign.settings', jsonEncode(_s.toJson()));
    notifyListeners();
  }

  // ---- Toggles ------------------------------------------------------------
  void update(AppSettings Function(AppSettings) change) {
    _s = change(_s);
    _commit();
  }

  Future<void> completeOnboarding() async {
    _s = _s.copyWith(seenOnboarding: true);
    await _commit();
  }

  Future<void> persistDemoSignIn(bool signedIn) async {
    _s = _s.copyWith(signedInDemo: signedIn);
    await _commit();
  }

  /// Records consent with the policy version (blueprint 11.2) and — because
  /// no landmark or clip may ever be uploaded without a recorded row —
  /// every consent change is persisted immediately.
  Future<void> setConsent(ConsentKind kind, bool granted) async {
    final consents = {..._s.consents};
    consents[kind] = ConsentRecord(
      kind: kind,
      granted: granted,
      at: DateTime.now().toUtc(),
      policyVersion: MockData.policyVersion,
    );
    _s = _s.copyWith(consents: consents);
    await _commit();
  }

  /// Onboarding aggregates; granular toggles remain editable in settings.
  Future<void> acceptAllConsents(bool granted) async {
    for (final k in ConsentKind.values) {
      await setConsent(k, granted);
    }
    _allConsentGiven = granted;
    await _prefs.setBool('toksign.allConsentGiven', granted);
    notifyListeners();
  }

  Future<void> setSimulatedOffline(bool value) async {
    _s = _s.copyWith(simulatedOffline: value);
    await _commit();
  }

  Future<void> addFeedback(FeedbackReport f) async {
    _s = _s.copyWith(feedback: [..._s.feedback, f]);
    await _commit();
  }
}
