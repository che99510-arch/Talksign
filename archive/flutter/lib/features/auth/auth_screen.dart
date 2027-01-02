import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/animations/motion.dart';
import '../../core/logo/toksign_logo.dart';
import '../../core/providers.dart';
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
  final _name = TextEditingController();

  bool _signUp = false;
  bool _busy = false;
  String? _error;
  int _shakeToken = 0;

  Future<void> _submitEmail() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final auth = ref.read(authProvider);
    final result = _signUp
        ? await auth.registerWithEmail(
            _email.text,
            _password.text,
            fullName: _name.text,
            phoneNumber: _phone.text,
          )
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
    if (mounted) context.go('/');
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _phone.dispose();
    _name.dispose();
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
                        child: _buildEmailForm(),
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildEmailForm() {
    return Column(
      key: ValueKey(_signUp ? 'signup' : 'signin'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(_signUp ? 'Create your account' : 'Welcome back', style: Neo.title),
        const SizedBox(height: 18),
        if (_signUp) ...[
          NeuTextField(
            controller: _name,
            hint: 'Full name',
            prefixIcon: Icons.person_outline_rounded,
          ),
          const SizedBox(height: 12),
          NeuTextField(
            controller: _phone,
            hint: 'Phone number (+44 …)',
            keyboardType: TextInputType.phone,
            prefixIcon: Icons.phone_outlined,
          ),
          const SizedBox(height: 12),
        ],
        NeuTextField(
          controller: _email,
          hint: 'Email address',
          keyboardType: TextInputType.emailAddress,
          prefixIcon: Icons.alternate_email_rounded,
        ),
        const SizedBox(height: 12),
        NeuTextField(
          controller: _password,
          hint: _signUp ? 'Password (at least 8 characters)' : 'Password',
          obscure: true,
          prefixIcon: Icons.lock_outline_rounded,
        ),
        const SizedBox(height: 20),
        GradientButton(
          label: _signUp ? 'Create account' : 'Sign in',
          icon: Icons.waving_hand_rounded,
          onPressed: _busy ? null : _submitEmail,
        ),
        const SizedBox(height: 12),
        TextButton(
          onPressed: () => setState(() {
            _signUp = !_signUp;
            _error = null;
          }),
          child: Text(
            _signUp ? 'Have an account? Sign in' : 'New here? Create account',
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
