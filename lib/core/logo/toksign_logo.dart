import 'package:flutter/material.dart';

import '../theme/neo_theme.dart';

/// Vector recreation of the TokSign mark from the brand document:
/// a speech bubble filled with the brand gradient, tail to the bottom-left,
/// holding a raised (palm-out) hand.
class TokSignMarkPainter extends CustomPainter {
  const TokSignMarkPainter({
    this.bubbleColor = const Color(0xFFFFFFFF),
    this.handColor = const Color(0xFFFFFFFF),
  });

  /// Barerss-style: when [bubbleColor] is given, the bubble is filled with it;
  /// pass null to fill with the brand gradient.
  final Color? bubbleColor;
  final Color handColor;
  static const LinearGradient gradient = Neo.brand;

  @override
  void paint(Canvas canvas, Size size) {
    // Normalised design space: 100 x 100.
    final m = Matrix4.identity();
    final s = size.width / 100;
    m.translateByDouble(0, 0, 0, 1);
    m.scaleByDouble(s, s, s, 1);
    canvas.save();
    canvas.transform(m.storage);
    _paintBubble(canvas);
    _paintHand(canvas);
    canvas.restore();
  }

  void _paintBubble(Canvas canvas) {
    final fill = Paint()..style = PaintingStyle.fill;
    if (bubbleColor != null) {
      fill.color = bubbleColor!;
    } else {
      fill.shader = gradient.createShader(const Rect.fromLTWH(8, 6, 84, 78));
    }
    // Bubble body (rounded superellipse-ish).
    final bubble = RRect.fromRectAndRadius(
      const Rect.fromLTRB(10, 6, 90, 74),
      const Radius.circular(22),
    );
    // Tail pointing to the bottom-left, merging into the bubble.
    final tail = Path()
      ..moveTo(24, 60)
      ..lineTo(20, 94)
      ..quadraticBezierTo(20, 94, 22, 88.4)
      ..lineTo(44, 66)
      ..close();

    final path = Path()
      ..addRRect(bubble)
      ..addPath(tail, Offset.zero);

    canvas.drawShadow(path, const Color(0x337B5CFA), 6, false);
    canvas.drawPath(tail, fill);
    canvas.drawRRect(bubble, fill);
  }

  void _paintHand(Canvas canvas) {
    final p = Paint()
      ..style = PaintingStyle.fill
      ..color = handColor;

    // Four fingers, width 6, staggered like a natural open hand.
    void finger(double x, double top, double bottom) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTRB(x, top, x + 6, bottom),
          const Radius.circular(3),
        ),
        p,
      );
    }

    finger(35, 34, 54); // index
    finger(43, 28, 54); // middle (tallest)
    finger(51, 30.5, 54); // ring
    finger(59, 35.5, 54); // little

    // Palm.
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTRB(33, 46, 67, 66),
        const Radius.circular(10),
      ),
      p,
    );

    // Thumb, angled out to the left.
    canvas.save();
    canvas.translate(32, 52);
    canvas.rotate(-0.5);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTRB(-6, -6, 0, 14),
        const Radius.circular(3),
      ),
      p,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(TokSignMarkPainter old) =>
      old.bubbleColor != bubbleColor || old.handColor != handColor;
}

/// The mark on a transparent background (matches the white-tile render in
/// the brand document).
class TokSignMark extends StatelessWidget {
  const TokSignMark({super.key, this.size = 96, this.onBackground});
  final double size;
  final Color? onBackground;

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: size,
        child: CustomPaint(
          painter: TokSignMarkPainter(bubbleColor: onBackground),
        ),
      );
}

/// The mark floating on the soft white "beyond-neumorphism" tile, exactly as
/// rendered in the brand document.
class TokSignTile extends StatelessWidget {
  const TokSignTile({super.key, this.size = 96});
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: Neo.surface,
          borderRadius: BorderRadius.circular(size * 0.3),
          boxShadow: const [...Neo.glow, ...Neo.raised],
        ),
        child: Center(
          child: SizedBox.square(
            dimension: size * 0.62,
            child: const CustomPaint(painter: TokSignMarkPainter()),
          ),
        ),
      );
}

/// Gradient app tile — the version used for icons and avatars.
class TokSignAppTile extends StatelessWidget {
  const TokSignAppTile({super.key, this.size = 96});
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          gradient: TokSignMarkPainter.gradient,
          borderRadius: BorderRadius.circular(size * 0.3),
          boxShadow: Neo.glow,
        ),
        child: Center(
          child: SizedBox.square(
            dimension: size * 0.62,
            child: CustomPaint(
              painter: TokSignMarkPainter(
                bubbleColor: Colors.white,
                handColor: const Color(0xFF8B6CF6),
              ),
            ),
          ),
        ),
      );
}

/// Wordmark: "tok" in ink, "Sign" in the brand gradient.
class TokSignWordmark extends StatelessWidget {
  const TokSignWordmark({super.key, this.size = 28, this.light = false});
  final double size;
  final bool light;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        children: [
          Text(
            'tok',
            style: TextStyle(
              fontSize: size,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.8,
              color: light ? Colors.white : Neo.ink,
            ),
          ),
          ShaderMask(
            shaderCallback: (b) => TokSignMarkPainter.gradient.createShader(b),
            child: Text(
              'Sign',
              style: TextStyle(
                fontSize: size,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.8,
                color: Colors.white,
              ),
            ),
          ),
        ],
      );
}
/// Full lockup used on the splash and auth headers.
class TokSignLogo extends StatelessWidget {
  const TokSignLogo({
    super.key,
    this.markSize = 120,
    this.wordSize = 34,
    this.light = false,
  });
  final double markSize;
  final double wordSize;
  final bool light;

  @override
  Widget build(BuildContext context) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TokSignTile(size: markSize),
          const SizedBox(height: 18),
          TokSignWordmark(size: wordSize, light: light),
        ],
      );
}
