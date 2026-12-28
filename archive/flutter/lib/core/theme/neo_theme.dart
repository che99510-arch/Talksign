import 'package:flutter/material.dart';

/// TokSign design tokens.
///
/// Visual language: "Beyond Neumorphism" — a light lavender canvas,
/// floating white cards with soft dual shadows, and purple gradient
/// accents pulled from the TokSign mark (speech bubble + hand).
abstract final class Neo {
  // ---- Canvas & surfaces -------------------------------------------------
  static const Color bg = Color(0xFFF1EFFB);
  static const Color bgDeep = Color(0xFFE8E5F8);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceAlt = Color(0xFFF7F6FE);

  // ---- Ink ---------------------------------------------------------------
  static const Color ink = Color(0xFF1D1936);
  static const Color inkMuted = Color(0xFF8B87A8);
  static const Color inkFaint = Color(0xFFB9B5D2);

  // ---- Brand gradient (the TokSign mark) ---------------------------------
  static const Color accentA = Color(0xFF9D8DF8);
  static const Color accentB = Color(0xFF7B5CFA);
  static const LinearGradient brand = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [accentA, accentB],
  );
  static const Color accent = Color(0xFF8168F6);

  // ---- Feedback ----------------------------------------------------------
  static const Color tierHigh = Color(0xFF3FBF7F);
  static const Color tierMedium = Color(0xFFF3A63B);
  static const Color tierLow = Color(0xFFF0625D);
  static const Color tierUnknown = Color(0xFF9E9BB8);

  // ---- Neumorphic shadow pairs -------------------------------------------
  static const List<BoxShadow> raised = [
    BoxShadow(color: Color(0xFFCCC8EA), blurRadius: 24, offset: Offset(10, 10)),
    BoxShadow(color: Colors.white, blurRadius: 24, offset: Offset(-10, -10)),
  ];
  static const List<BoxShadow> raisedSoft = [
    BoxShadow(color: Color(0xFFD6D2EF), blurRadius: 16, offset: Offset(6, 6)),
    BoxShadow(color: Colors.white, blurRadius: 16, offset: Offset(-6, -6)),
  ];
  /// Colored glow used under brand-gradient elements (like the logo).
  static const List<BoxShadow> glow = [
    BoxShadow(color: Color(0x407B5CFA), blurRadius: 32, offset: Offset(8, 14)),
  ];

  // ---- Shape -------------------------------------------------------------
  static const double radiusCard = 28;
  static const double radiusField = 18;
  static const double radiusChip = 14;

  // ---- Type --------------------------------------------------------------
  static const TextStyle display = TextStyle(
    color: ink,
    fontSize: 34,
    height: 1.15,
    fontWeight: FontWeight.w800,
    letterSpacing: -1.2,
  );
  static const TextStyle title = TextStyle(
    color: ink,
    fontSize: 21,
    height: 1.25,
    fontWeight: FontWeight.w700,
    letterSpacing: -0.5,
  );
  static const TextStyle body = TextStyle(
    color: ink,
    fontSize: 15.5,
    height: 1.45,
    fontWeight: FontWeight.w500,
  );
  static const TextStyle bodyMuted = TextStyle(
    color: inkMuted,
    fontSize: 14.5,
    height: 1.45,
    fontWeight: FontWeight.w500,
  );
  static const TextStyle label = TextStyle(
    color: inkMuted,
    fontSize: 12.5,
    fontWeight: FontWeight.w700,
    letterSpacing: 1.1,
  );
}

/// Feature gate object read from the accessibility settings so every
/// animation in the app can degrade to instant when the user asks for
/// reduced motion.
class MotionPrefs {
  const MotionPrefs({this.reducedMotion = false});
  final bool reducedMotion;

  Duration dur(Duration base) => reducedMotion ? Duration.zero : base;
}
