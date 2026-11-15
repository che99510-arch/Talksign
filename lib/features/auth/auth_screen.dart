import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/animations/motion.dart';
import '../../core/logo/toksign_logo.dart';
import '../../core/providers.dart';
import '../../core/services/api_client.dart';
import '../../core/services/mock_data.dart';
import '../../core/theme/neo_theme.dart';
import '../../core/ui/neu_kit.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _phone = TextEditingController();
  final _code = TextEditingController();

  bool _modeEmail = true;
  bool _signUp = false;
  bool _busy = false;
  bool _otpStage = false;
  String? _error;
  int _shakeToken = 0;
  int _resendLeft = 0;
  Timer? _resendTimer;

  Future<void> _submitEmail() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final auth = ref.read(authProvider);
    final result = _signUp
        ? await auth.registerWithEmail(_email.text, _password.text)
        : await auth.signInWithEmail(_email.text, _password.text);
    if (!mounted) return;
    setState(() => _busy = false);
    if (result != null) {
      setState(() {
        _error = result;
        _shakeToken++;
      });
      return;
    }
    if (!ApiConfig.I.live) {
      await ref.read(settingsProvider).persistDemoSignIn(true);
    }
    if (mounted) context.go('/');
  }

  Future<void> _requestOtp() async {
    setState(() => _busy = true);
    await ref.read(authProvider).requestOtp(_phone.text);
    if (!mounted) return;
    setState(() {
      _otpStage = true;
      _busy = false;
      _resendLeft = 30;
    });
    _resendTimer?.cancel();
    _resendTimer = Timer.periodic(const Duration(seconds: 1), (t) {
      _resendLeft = 30 - t.tick;
      if (_resendLeft <= 0) t.cancel();
      if (mounted) setState(() {});
    });
  }

  Future<void> _verifyOtp() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final err = await ref.read(authProvider).verifyOtp(_code.text);
    if (!mounted) return;
    if (err != null) {
      setState(() {
        _busy = false;
        _error = err;
        _shakeToken++;
      });
      return;
    }
    if (!ApiConfig.I.live) {
      await ref.read(settingsProvider).persistDemoSignIn(true);
    }
    if (mounted) context.go('/');
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _phone.dispose();
    _code.dispose();
    _resendTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Neo.bg,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TokSignLogo(markSize: 84, wordSize: 28),
                  const SizedBox(height: 30),
                  _ShakeIt(
                    token: _shakeToken,
                    child: NeuCard(
                      padding: const EdgeInsets.all(22),
                      child: AnimatedSwitcher(
                        duration: const Duration(milliseconds: 380),
                        switchInCurve: Curves.easeOutCubic,
                        switchOutCurve: Curves.easeInCubic,
                        child: _otpStage ? _buildOtp() : _buildEmailOrPhone(),
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (!_otpStage)
                    Entrance(
                      index: 2,
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: 'Demo mode: ',
                              style: TextStyle(fontWeight: FontWeight.w700),
                            ),
                            TextSpan(text: MockData.responsibleAi),
                          ],
                        ),
                        style: Neo.bodyMuted.copyWith(fontSize: 12.5),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildEmailOrPhone() {
    return Column(
      key: const ValueKey('main'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('Welcome back', style: Neo.title),
        const SizedBox(height: 18),
        _ModeSwitch(
          emailMode: _modeEmail,
          onChange: (v) => setState(() {
            _modeEmail = v;
            _error = null;
          }),
        ),
        const SizedBox(height: 16),
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 260),
          child: _modeEmail
              ? Column(
                  key: ValueKey(_signUp ? 'signup' : 'signin'),
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    NeuTextField(
                      controller: _email,
                      hint: 'Email address',
                      prefixIcon: Icons.alternate_email_rounded,
                    ),
                    const SizedBox(height: 12),
                    NeuTextField(
                      controller: _password,
                      hint: 'Password',
                      obscure: true,
                      prefixIcon: Icons.lock_outline_rounded,
                    ),
                  ],
                )
              : Column(
                  key: const ValueKey('phone'),
                  children: [
                    NeuTextField(
                      controller: _phone,
                      hint: 'Phone number (+44 …)',
                      keyboardType: TextInputType.phone,
                      prefixIcon: Icons.phone_outlined,
                    ),
                  ],
                ),
        ),
        const SizedBox(height: 20),
        GradientButton(
          label: _modeEmail
              ? (_signUp ? 'Create account' : 'Sign in')
              : 'Send code',
          icon: Icons.waving_hand_rounded,
          onPressed: _busy
              ? null
              : () => _modeEmail ? _submitEmail() : _requestOtp(),
        ),
        const SizedBox(height: 12),
        if (_modeEmail)
          TextButton(
            onPressed: () => setState(() {
              _signUp = !_signUp;
              _error = null;
            }),
            child: Text(
              _signUp ? 'Have an account? Sign in' : 'New here? Create account',
              style: Neo.bodyMuted,
            ),
          )
        else
          TextButton(
            onPressed: () => setState(() => _modeEmail = true),
            child: const Text('Use email instead', style: Neo.bodyMuted),
          ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              _error!,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Neo.tierLow,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildOtp() {
    return Column(
      key: const ValueKey('otp'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            NeuIconButton(
              icon: Icons.arrow_back_rounded,
              size: 42,
              onTap: () {
                _resendTimer?.cancel();
                setState(() => _otpStage = false);
              },
            ),
            const SizedBox(width: 10),
            const Expanded(child: Text('Enter your code', style: Neo.title)),
          ],
        ),
        const SizedBox(height: 8),
        Text(
          'Sent to ${_phone.text}. The demo accepts any 6 digits.',
          style: Neo.bodyMuted,
        ),
        const SizedBox(height: 16),
        NeuTextField(
          controller: _code,
          hint: '6-digit code',
          keyboardType: TextInputType.number,
        ),
        const SizedBox(height: 18),
        GradientButton(
          label: 'Verify & continue',
          icon: Icons.check_rounded,
          onPressed: _busy ? null : _verifyOtp,
        ),
        TextButton(
          onPressed: _resendLeft > 0
              ? null
              : () {
                  ref.read(authProvider).requestOtp(_phone.text);
                  setState(() => _resendLeft = 30);
                },
          child: Text(
            _resendLeft > 0 ? 'Resend in ${_resendLeft}s' : 'Resend code',
            style: Neo.bodyMuted,
          ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              _error!,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Neo.tierLow,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
      ],
    );
  }
}

/// Segmented pill that morphs between Email / Phone.
class _ModeSwitch extends StatelessWidget {
  const _ModeSwitch({required this.emailMode, required this.onChange});
  final bool emailMode;
  final ValueChanged<bool> onChange;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 44,
      decoration: BoxDecoration(
        color: Neo.bgDeep,
        borderRadius: BorderRadius.circular(Neo.radiusField),
      ),
      child: Stack(
        children: [
          AnimatedAlign(
            duration: const Duration(milliseconds: 280),
            curve: Curves.easeOutCubic,
            alignment: emailMode ? Alignment.centerLeft : Alignment.centerRight,
            child: Container(
              margin: const EdgeInsets.all(4),
              width: (MediaQuery.widthOf(context) - 96) / 2,
              decoration: BoxDecoration(
                color: Neo.surface,
                borderRadius: BorderRadius.circular(14),
                boxShadow: Neo.raisedSoft,
              ),
            ),
          ),
          Row(
            children: [
              Expanded(
                child: Pressable(
                  onTap: () => onChange(true),
                  child: Center(
                    child: Text(
                      'Email',
                      style: Neo.body.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              ),
              Expanded(
                child: Pressable(
                  onTap: () => onChange(false),
                  child: Center(
                    child: Text(
                      'Phone OTP',
                      style: Neo.body.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Horizontal shake used only for real errors (never for decoration).
class _ShakeIt extends StatefulWidget {
  const _ShakeIt({required this.token, required this.child});
  final int token;
  final Widget child;

  @override
  State<_ShakeIt> createState() => _ShakeItState();
}

class _ShakeItState extends State<_ShakeIt>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 360),
  );

  @override
  void didUpdateWidget(_ShakeIt old) {
    super.didUpdateWidget(old);
    if (widget.token != old.token) _c.forward(from: 0);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = InheritedMotion.maybeOf(context)?.reducedMotion ?? false;
    if (reduced) return widget.child;
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (context, child) {
        final t = _c.value;
        final dx =
            10 * (1 - t) * (t < .5 ? 1 : -1) * Curves.easeOut.transform(t);
        return Transform.translate(offset: Offset(dx, 0), child: child);
      },
    );
  }
}
