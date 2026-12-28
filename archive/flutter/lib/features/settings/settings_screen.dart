import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/animations/motion.dart';

import '../../core/models/models.dart';
import '../../core/providers.dart';
import '../../core/services/mock_data.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

/// Bottom sheet with preferences; opened from Me and from any screen.
class SettingsSheet extends ConsumerWidget {
  const SettingsSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(settingsProvider);
    final s = settings.s;

    return SheetShell(
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.75,
        ),
        child: ListView(
          shrinkWrap: true,
          padding: EdgeInsets.zero,
          children: [
            Row(
              children: [
                const Expanded(child: Text('Settings', style: Neo.title)),
                NeuIconButton(
                  icon: Icons.close_rounded,
                  size: 40,
                  onTap: () => Navigator.of(context).pop(),
                ),
              ],
            ),
            const SizedBox(height: 18),
            const SectionLabel('Accessibility'),
            _SliderRow(
              icon: Icons.text_fields_rounded,
              label: 'Text size',
              value: s.textScale,
              min: 1,
              max: 2,
              display: '${(s.textScale * 100).round()}%',
              onChanged: (v) => settings.update((x) => x.copyWith(textScale: v)),
            ),
            const SizedBox(height: 10),
            _SliderRow(
              icon: Icons.closed_caption_rounded,
              label: 'Caption size',
              value: s.captionSize,
              min: 14,
              max: 30,
              display: '${s.captionSize.round()}pt',
              onChanged: (v) =>
                  settings.update((x) => x.copyWith(captionSize: v)),
            ),
            const SizedBox(height: 12),
            _SwitchRow(
              icon: Icons.contrast_rounded,
              label: 'High contrast',
              value: s.highContrast,
              onChanged: (v) =>
                  settings.update((x) => x.copyWith(highContrast: v)),
            ),
            _SwitchRow(
              icon: Icons.accessibility_new_rounded,
              label: 'Reduce motion',
              value: s.reducedMotion,
              onChanged: (v) =>
                  settings.update((x) => x.copyWith(reducedMotion: v)),
            ),
            _SwitchRow(
              icon: Icons.vibration_rounded,
              label: 'Haptic cues',
              value: s.haptics,
              onChanged: (v) => settings.update((x) => x.copyWith(haptics: v)),
            ),
            _SwitchRow(
              icon: Icons.flash_on_rounded,
              label: 'Flashing call alerts',
              value: s.flashingAlerts,
              onChanged: (v) =>
                  settings.update((x) => x.copyWith(flashingAlerts: v)),
            ),
            _SwitchRow(
              icon: Icons.record_voice_over_rounded,
              label: 'Read my signs aloud',
              value: s.readSignsAloud,
              onChanged: (v) =>
                  settings.update((x) => x.copyWith(readSignsAloud: v)),
            ),
            const SizedBox(height: 16),
            const SectionLabel('Sign language'),
            _LanguagePicker(
              value: s.signLanguage,
              onChanged: (v) => settings.update((x) => x.copyWith(signLanguage: v)),
            ),
            const SizedBox(height: 16),
            const SectionLabel('Privacy & consent'),
            _SwitchRow(
              icon: Icons.cloud_upload_rounded,
              label: 'Share landmark data (never video)',
              value: s.consents[ConsentKind.dataContribution]?.granted ?? false,
              onChanged: (v) => settings.setConsent(
                  ConsentKind.dataContribution, v),
            ),
            _SwitchRow(
              icon: Icons.radio_button_checked_rounded,
              label: 'Allow any recording',
              value: s.consents[ConsentKind.recording]?.granted ?? false,
              onChanged: (v) =>
                  settings.setConsent(ConsentKind.recording, v),
            ),
            const SizedBox(height: 12),
            NeuCard(
              color: Neo.surfaceAlt,
              shadows: Neo.raisedSoft,
              padding: const EdgeInsets.all(14),
              child: Row(
                children: const [
                  Icon(Icons.lock_outline_rounded, size: 18, color: Neo.inkMuted),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Policy ${MockData.policyVersion} — consent rows record '
                      'when and what you agreed to, and you can withdraw at '
                      'any time.',
                      style: Neo.bodyMuted,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const SectionLabel('Developer demo switches'),
            _SwitchRow(
              icon: Icons.wifi_off_rounded,
              label: 'Simulate offline mode',
              value: s.simulatedOffline,
              onChanged: (v) => settings.setSimulatedOffline(v),
            ),
            const SizedBox(height: 14),
            Wrap(
              children: [
                TextButton.icon(
                  onPressed: () async {
                    await ref.read(authProvider).signOut();
                    await ref.read(settingsProvider).persistDemoSignIn(false);
                    if (context.mounted) context.go('/auth');
                  },
                  icon: const Icon(Icons.logout_rounded, size: 18),
                  label: const Text('Sign out'),
                ),
                TextButton.icon(
                  onPressed: () => showDialog(
                    context: context,
                    builder: (_) => _DeleteDialog(),
                  ),
                  icon: const Icon(Icons.delete_forever_rounded,
                      size: 18, color: Neo.tierLow),
                  label: const Text(
                    'Delete my account',
                    style: TextStyle(color: Neo.tierLow),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    required this.icon,
    required this.label,
    required this.value,
    required this.onChanged,
  });
  final IconData icon;
  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          NeuIconButton(icon: icon, size: 40, onTap: null, active: value),
          const SizedBox(width: 12),
          Expanded(child: Text(label, style: Neo.body)),
          Switch(value: value, activeThumbColor: Neo.accent, onChanged: onChanged),
        ],
      ),
    );
  }
}

class _SliderRow extends StatelessWidget {
  const _SliderRow({
    required this.icon,
    required this.label,
    required this.value,
    required this.min,
    required this.max,
    required this.display,
    required this.onChanged,
  });
  final IconData icon;
  final String label;
  final double value;
  final double min;
  final double max;
  final String display;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        NeuIconButton(icon: icon, size: 40, onTap: null),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text(label, style: Neo.body),
                  const Spacer(),
                  Text(display,
                      style: Neo.bodyMuted.copyWith(fontWeight: FontWeight.w700)),
                ],
              ),
              SliderTheme(
                data: SliderThemeData(
                  overlayShape: SliderComponentShape.noOverlay,
                  trackHeight: 6,
                  inactiveTrackColor: Neo.bgDeep,
                  thumbColor: Colors.white,
                  activeTrackColor: Neo.accentA,
                ),
                child: Slider(
                  value: value,
                  min: min,
                  max: max,
                  onChanged: onChanged,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _LanguagePicker extends StatelessWidget {
  const _LanguagePicker({required this.value, required this.onChanged});
  final String value;
  final ValueChanged<String> onChanged;

  // Language list per blueprint 9.6: BSL first, then planned languages.
  static const _langs = [
    ('bsl', 'British Sign Language'),
    ('asl', 'American Sign Language (roadmap)'),
    ('fsl', 'French Sign Language (roadmap)'),
  ];

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final (id, name) in _langs)
          Pressable(
            onTap: id == value ? null : () {},
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              padding:
                  const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                gradient: id == value ? Neo.brand : null,
                color: id == value ? null : Neo.surface,
                borderRadius: BorderRadius.circular(Neo.radiusChip + 4),
                boxShadow: id == value
                    ? Neo.glow
                    : const [
                        BoxShadow(
                          color: Color(0xFFD6D2EF),
                          blurRadius: 14,
                          offset: Offset(5, 5),
                        ),
                        BoxShadow(
                          color: Colors.white,
                          blurRadius: 14,
                          offset: Offset(-5, -5),
                        ),
                      ],
              ),
              child: Text(
                name,
                style: TextStyle(
                  color: id == value ? Colors.white : Neo.inkMuted,
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _DeleteDialog extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AlertDialog(
      backgroundColor: Neo.bg,
      shape:
          RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
      title: const Text('Delete your account?', style: Neo.title),
      content: const Text(
        'Personal data is removed within 30 days, including derived '
        'training samples where feasible. This cannot be undone.',
        style: Neo.bodyMuted,
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: () async {
            // DELETE /v1/me — backend hook; demo just signs out.
            await ref.read(authProvider).signOut();
            if (context.mounted) {
              Navigator.pop(context);
              context.go('/auth');
            }
          },
          child: const Text(
            'Delete',
            style: TextStyle(color: Neo.tierLow, fontWeight: FontWeight.w700),
          ),
        ),
      ],
    );
  }
}
