import 'package:flutter/material.dart';

import '../animations/motion.dart';
import '../logo/toksign_logo.dart';
import '../models/models.dart';
import '../theme/neo_theme.dart';

/// Soft-raised white card. The heart of the Beyond-Neumorphism surface.
class NeuCard extends StatelessWidget {
  const NeuCard({
    super.key,
    required this.child,
    this.onTap,
    this.padding = const EdgeInsets.all(18),
    this.radius = Neo.radiusCard,
    this.shadows = Neo.raised,
    this.color = Neo.surface,
  });
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  final double radius;
  final List<BoxShadow> shadows;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final card = DecoratedBox(
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(radius),
        boxShadow: shadows,
      ),
      child: Padding(padding: padding, child: child),
    );
    if (onTap == null) return card;
    return Pressable(onTap: onTap, child: card);
  }
}

/// Primary call-to-action: brand gradient with a colored glow.
class GradientButton extends StatelessWidget {
  const GradientButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.expanded = true,
    this.enabled = true,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool expanded;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final on = onPressed != null && enabled;
    return Pressable(
      onTap: on ? onPressed : null,
      child: Opacity(
        opacity: on ? 1 : 0.55,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          height: 56,
          padding: const EdgeInsets.symmetric(horizontal: 26),
          decoration: BoxDecoration(
            gradient: Neo.brand,
            borderRadius: BorderRadius.circular(Neo.radiusField + 6),
            boxShadow: on ? Neo.glow : const [],
          ),
          child: Row(
            mainAxisSize: expanded ? MainAxisSize.max : MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (icon != null) ...[
                Icon(icon, color: Colors.white, size: 22),
                const SizedBox(width: 10),
              ],
              Text(
                label,
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                  letterSpacing: 0.2,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Circular icon button on a raised tile.
class NeuIconButton extends StatelessWidget {
  const NeuIconButton({
    super.key,
    required this.icon,
    this.onTap,
    this.size = 52,
    this.iconColor = Neo.ink,
    this.background = Neo.surface,
    this.active = false,
  });
  final IconData icon;
  final VoidCallback? onTap;
  final double size;
  final Color iconColor;
  final Color background;
  final bool active;

  @override
  Widget build(BuildContext context) {
    final Widget core = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: active ? Neo.accentA.withValues(alpha: .18) : background,
        shape: BoxShape.circle,
        boxShadow: active
            ? [const BoxShadow(color: Color(0x397B5CFA), blurRadius: 18)]
            : Neo.raisedSoft,
      ),
      child: Icon(icon, color: iconColor, size: size * .44),
    );
    return Pressable(onTap: onTap, child: core);
  }
}

/// Recessed (pressed-in) input field.
class NeuTextField extends StatelessWidget {
  const NeuTextField({
    super.key,
    required this.hint,
    this.controller,
    this.obscure = false,
    this.keyboardType,
    this.prefixIcon,
    this.validator,
    this.onChanged,
    this.onSubmitted,
    this.maxLines = 1,
  });
  final String hint;
  final TextEditingController? controller;
  final bool obscure;
  final TextInputType? keyboardType;
  final IconData? prefixIcon;
  final String? Function(String?)? validator;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final int maxLines;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: controller,
      obscureText: obscure,
      keyboardType: keyboardType,
      validator: validator,
      onChanged: onChanged,
      onFieldSubmitted: onSubmitted,
      maxLines: maxLines,
      style: Neo.body,
      cursorColor: Neo.accent,
      decoration: InputDecoration(
        hintText: hint,
        hintStyle: Neo.bodyMuted,
        filled: true,
        fillColor: Neo.bgDeep,
        prefixIcon: prefixIcon == null
            ? null
            : Icon(prefixIcon, color: Neo.inkMuted, size: 21),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 18, vertical: 17),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(Neo.radiusField),
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(Neo.radiusField),
          borderSide: const BorderSide(color: Neo.accent, width: 1.6),
        ),
      ),
    );
  }
}

/// Confidence tier chip — the honesty layer of every AI result.
class TierChip extends StatelessWidget {
  const TierChip({super.key, required this.tier, this.compact = false});
  final ConfidenceTier tier;
  final bool compact;

  static const _data = {
    ConfidenceTier.high: ('High confidence', Neo.tierHigh),
    ConfidenceTier.medium: ('Medium', Neo.tierMedium),
    ConfidenceTier.low: ('Not sure', Neo.tierLow),
    ConfidenceTier.unknown: ('Not sure', Neo.tierUnknown),
  };

  @override
  Widget build(BuildContext context) {
    final (label, color) = _data[tier]!;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 260),
      curve: Curves.easeOut,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(Neo.radiusChip),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            compact ? label.split(' ').first : label,
            style: TextStyle(
              color: color,
              fontSize: 12,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.3,
            ),
          ),
        ],
      ),
    );
  }
}

/// Person avatar: neumorphic circle with initials or the brand mark.
class PersonAvatar extends StatelessWidget {
  const PersonAvatar({
    super.key,
    required this.person,
    this.size = 52,
    this.isMe,
  });
  final Person person;
  final double size;
  final bool? isMe;

  @override
  Widget build(BuildContext context) {
    final me = isMe ?? person.isMe;
    if (me) {
      return Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          gradient: Neo.brand,
          shape: BoxShape.circle,
          boxShadow: Neo.glow,
        ),
        child: Center(
          child: SizedBox.square(
            dimension: size * 0.56,
            child: const CustomPaint(painter: TokSignMarkPainter()),
          ),
        ),
      );
    }
    final hue = (person.id.hashCode.abs() % 360) / 360;
    final c1 = HSLColor.fromAHSL(1, (hue * 40 + 240) % 360, 0.72, 0.86).toColor();
    final c2 = HSLColor.fromAHSL(1, (hue * 40 + 252) % 360, 0.62, 0.78).toColor();
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [c1, c2],
        ),
        shape: BoxShape.circle,
        boxShadow: Neo.raisedSoft,
      ),
      child: Center(
        child: Text(
          person.initials,
          style: TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.w800,
            fontSize: size * 0.36,
            letterSpacing: 0.5,
          ),
        ),
      ),
    );
  }
}

/// Small uppercase section label.
class SectionLabel extends StatelessWidget {
  const SectionLabel(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) =>
      Padding(
        padding: const EdgeInsets.only(left: 4, bottom: 10, top: 4),
        child: Text(text.toUpperCase(), style: Neo.label),
      );
}

/// Standard sheet/popup container matching the design system.
class SheetShell extends StatelessWidget {
  const SheetShell({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Container(
          margin: const EdgeInsets.all(10),
          padding: const EdgeInsets.fromLTRB(22, 16, 22, 22),
          decoration: BoxDecoration(
            color: Neo.bg,
            borderRadius: BorderRadius.circular(34),
            boxShadow: Neo.raised,
          ),
          child: child,
        ),
      );
}
