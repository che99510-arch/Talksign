import 'package:flutter/material.dart';

import '../theme/neo_theme.dart';

/// ---- Motion vocabulary --------------------------------------------------
///
/// A single, documented motion system so the app feels choreographed instead
/// of decorated:
///
/// * **Entrance** — elements arrive once, from 16–24px below, fading in,
///   with 45ms stagger between siblings. Used by lists, cards, headers.
/// * **Press** — neumorphic controls "sink": scale to .96 and shrink their
///   shadow in 110ms, return with a light spring on release.
/// * **Presence** — live states (listening, sign window open) breathe with a
///   slow pulse; results arrive with a soft pop.
/// * **Navigation** — fade-through: outgoing view fades/slides slightly,
///   incoming rises in. Bottom sheets rise with an emphasized curve.
/// * **Reduced motion** — every helper reads [MotionPrefs] and collapses to
///   instant when the user turns motion off.

/// Arrives by fading + rising once, optionally delayed (stagger index).
class Entrance extends StatefulWidget {
  const Entrance({
    super.key,
    required this.child,
    this.index = 0,
    this.distance = 22,
    this.duration = const Duration(milliseconds: 420),
    this.popped = false,
  });

  final Widget child;
  final int index;
  final double distance;
  final Duration duration;

  /// `true` gives a small overshoot "pop" (for results, chips, FABs).
  final bool popped;

  @override
  State<Entrance> createState() => _EntranceState();
}

class _EntranceState extends State<Entrance>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: widget.duration,
  );
  late final CurvedAnimation _curve = CurvedAnimation(
    parent: _c,
    curve: widget.popped ? Curves.easeOutBack : Curves.easeOutCubic,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _run();
  }

  void _run() {
    final pop = InheritedMotion.maybeOf(context);
    final delay = pop?.reducedMotion == true
        ? Duration.zero
        : Duration(milliseconds: 70 * widget.index);
    final base = pop?.reducedMotion == true
        ? Duration.zero
        : widget.duration;
    _c.duration = base;
    Future.delayed(delay, () {
      if (mounted) _c.forward();
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _curve,
        builder: (context, child) => Opacity(
          opacity: _curve.value.clamp(0, 1),
          child: Transform.translate(
            offset: Offset(0, widget.distance * (1 - _curve.value)),
            child: child,
          ),
        ),
        child: widget.child,
      );
}

/// ---- Pressable -----------------------------------------------------------------
///
/// Neumorphic sink: scales down and softens its own shadow while pressed.
class Pressable extends StatefulWidget {
  const Pressable({
    super.key,
    required this.child,
    this.onTap,
    this.scaleDown = 0.955,
    this.haptics = true,
  });
  final Widget child;
  final VoidCallback? onTap;
  final double scaleDown;
  final bool haptics;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    final motion = InheritedMotion.maybeOf(context);
    final instant = motion?.reducedMotion ?? false;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) {
        if (widget.onTap == null) return;
        setState(() => _down = true);
      },
      onTapUp: (_) => setState(() => _down = false),
      onTapCancel: () => setState(() => _down = false),
      onTap: widget.onTap,
      child: AnimatedScale(
        scale: _down ? widget.scaleDown : 1,
        duration: instant ? Duration.zero : const Duration(milliseconds: 110),
        curve: Curves.easeOut,
        child: widget.child,
      ),
    );
  }
}

/// ---- Pulsing presence ----------------------------------------------------
class PulsingHalo extends StatefulWidget {
  const PulsingHalo({
    super.key,
    required this.child,
    this.color = Neo.accent,
    this.radius = 34,
    this.active = true,
  });
  final Widget child;
  final Color color;
  final double radius;
  final bool active;

  @override
  State<PulsingHalo> createState() => _PulsingHaloState();
}

class _PulsingHaloState extends State<PulsingHalo>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1600),
  );

  @override
  void initState() {
    super.initState();
    if (widget.active) _c.repeat();
  }

  @override
  void didUpdateWidget(PulsingHalo old) {
    super.didUpdateWidget(old);
    if (widget.active && !_c.isAnimating) {
      _c.repeat();
    } else if (!widget.active) {
      _c.stop();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = InheritedMotion.maybeOf(context)?.reducedMotion ?? false;
    if (reduced || !widget.active) return widget.child;
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (context, child) {
        final t = Curves.easeInOut.transform(_c.value);
        return Stack(
          alignment: Alignment.center,
          children: [
            Container(
              width: widget.radius * 2 * (1 + 0.28 * t),
              height: widget.radius * 2 * (1 + 0.28 * t),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: widget.color.withValues(alpha: (1 - t) * 0.22),
              ),
            ),
            child!,
          ],
        );
      },
    );
  }
}

/// ---- Navigation transitions ----------------------------------------------
class FadeThroughRoute<T> extends PageRouteBuilder<T> {
  FadeThroughRoute({required Widget page, this.from = const Offset(0, 0.03)})
      : super(
          transitionDuration: const Duration(milliseconds: 380),
          reverseTransitionDuration: const Duration(milliseconds: 260),
          pageBuilder: (_, _, _) => page,
          transitionsBuilder: (context, anim, anim2, child) {
            final tIn = CurvedAnimation(
              parent: anim,
              curve: Curves.easeOutCubic,
            );
            final tOut = CurvedAnimation(
              parent: anim2,
              curve: Curves.easeInCubic,
            );
            return FadeTransition(
              opacity: tIn,
              child: SlideTransition(
                position: Tween(
                  begin: from,
                  end: Offset.zero,
                ).animate(tIn),
                child: FadeTransition(
                  opacity: ReverseAnimation(tOut),
                  child: SlideTransition(
                    position: Tween(
                      begin: const Offset(0, -0.02),
                      end: const Offset(0, 0.05),
                    ).animate(tOut),
                    child: child,
                  ),
                ),
              ),
            );
          },
        );
  final Offset from;
}

/// Neumorphic bottom sheet with emphasized rise.
Future<T?> showRiseSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool isScrollControlled = true,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: isScrollControlled,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    barrierColor: const Color(0x661D1936),
    transitionAnimationController: null,
    builder: builder,
  );
}

/// ---- Helpers -------------------------------------------------------------
/// Number roll used by confidence chips and counters.
class AnimatedNumberText extends StatelessWidget {
  const AnimatedNumberText({
    super.key,
    required this.value,
    required this.builder,
    this.duration = const Duration(milliseconds: 350),
  });
  final double value;
  final Widget Function(double) builder;
  final Duration duration;

  @override
  Widget build(BuildContext context) {
    final reduced = InheritedMotion.maybeOf(context)?.reducedMotion ?? false;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: value, end: value),
      duration: reduced ? Duration.zero : duration,
      curve: Curves.easeOutCubic,
      builder: (context, v, _) => builder(v),
    );
  }
}

/// Inherited flag so widgets know the global motion preference.
class InheritedMotion extends InheritedWidget {
  const InheritedMotion({
    super.key,
    required super.child,
    required this.reducedMotion,
  });
  final bool reducedMotion;

  static InheritedMotion? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<InheritedMotion>();

  @override
  bool updateShouldNotify(InheritedMotion old) =>
      old.reducedMotion != reducedMotion;
}
