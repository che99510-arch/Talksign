import 'dart:async';

import 'package:flutter/foundation.dart';

import '../models/models.dart';
import 'api_client.dart';
import 'mock_data.dart';

enum AuthStatus { unknown, signedOut, signedIn }

class AuthState {
  const AuthState({
    this.status = AuthStatus.unknown,
    this.user,
    this.pendingPhone,
    this.otpSent = false,
  });
  final AuthStatus status;
  final Person? user;
  final String? pendingPhone;
  final bool otpSent;

  AuthState copyWith({
    AuthStatus? status,
    Person? user,
    bool clearUser = false,
    String? pendingPhone,
    bool clearPendingPhone = false,
    bool? otpSent,
  }) => AuthState(
    status: status ?? this.status,
    user: clearUser ? null : (user ?? this.user),
    pendingPhone: clearPendingPhone
        ? null
        : (pendingPhone ?? this.pendingPhone),
    otpSent: otpSent ?? this.otpSent,
  );
}

/// Sessions survive an app-restart in demo mode via the persisted flag in
/// settings; the real implementation keeps refresh tokens in secure storage
/// and rotates them (blueprint 11.1) — see `wireBackend` in the README.
abstract class AuthRepository {
  Future<AuthState> signInWithEmail(String email, String password);
  Future<AuthState> registerWithEmail(String email, String password);
  Future<void> requestOtp(String phoneE164);
  Future<AuthState> verifyOtp(String phoneE164, String code);
  Future<void> signOut();
}

class MockAuthRepository implements AuthRepository {
  Person? _user;

  @override
  Future<AuthState> signInWithEmail(String email, String password) async {
    await Future<void>.delayed(const Duration(milliseconds: 550));
    _user = Person(
      id: 'me',
      name: email.split('@').first,
      initials: email.substring(0, 2).toUpperCase(),
      communicationMode: CommunicationMode.sign,
      isMe: true,
    );
    return AuthState(status: AuthStatus.signedIn, user: _user);
  }

  @override
  Future<AuthState> registerWithEmail(String email, String password) =>
      signInWithEmail(email, password);

  @override
  Future<void> requestOtp(String phoneE164) async {
    await Future<void>.delayed(const Duration(milliseconds: 500));
    // Real backend: POST /v1/auth/otp/request — delivered under 30s.
  }

  @override
  Future<AuthState> verifyOtp(String phoneE164, String code) async {
    await Future<void>.delayed(const Duration(milliseconds: 500));
    if (code.length != 6) {
      throw ApiException(400, 'bad_code', 'Enter the 6-digit code');
    }
    _user = MockData.me;
    return AuthState(status: AuthStatus.signedIn, user: _user);
  }

  @override
  Future<void> signOut() async {
    _user = null;
  }
}

/// Live implementation against your Core API (Section 8.2).
/// Set `ApiConfig.I.baseUrl = 'https://api.yourhost.com'` first.
class LiveAuthRepository implements AuthRepository {
  AuthState _stateFromSession(
    dynamic response, {
    required String fallbackId,
    required String fallbackName,
  }) {
    if (response is! Map) {
      throw ApiException(
        502,
        'invalid_response',
        'The server returned an invalid response',
      );
    }
    final token = (response['accessToken'] ?? response['token']) as String?;
    if (token == null || token.isEmpty) {
      throw ApiException(
        502,
        'missing_token',
        'The server did not return a sign-in token',
      );
    }
    ApiConfig.I.accessToken = token;
    final id = response['userId'] as String? ?? fallbackId;
    final name = response['name'] as String? ?? fallbackName;
    final initials = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .take(2)
        .map((part) => part[0].toUpperCase())
        .join();
    return AuthState(
      status: AuthStatus.signedIn,
      user: Person(
        id: id,
        name: name,
        initials: initials.isEmpty ? '?' : initials,
        communicationMode: CommunicationMode.sign,
        isMe: true,
      ),
    );
  }

  @override
  Future<AuthState> signInWithEmail(String email, String password) async {
    final res = await ApiClient.I.post('/v1/auth/login', {
      'email': email,
      'password': password,
    });
    return _stateFromSession(
      res,
      fallbackId: email,
      fallbackName: email.split('@').first,
    );
  }

  @override
  Future<AuthState> registerWithEmail(String email, String password) async {
    final res = await ApiClient.I.post('/v1/auth/register', {
      'email': email,
      'password': password,
    });
    return _stateFromSession(
      res,
      fallbackId: email,
      fallbackName: email.split('@').first,
    );
  }

  @override
  Future<void> requestOtp(String phoneE164) async {
    await ApiClient.I.post('/v1/auth/otp/request', {'phone': phoneE164});
  }

  @override
  Future<AuthState> verifyOtp(String phoneE164, String code) async {
    final res = await ApiClient.I.post('/v1/auth/otp/verify', {
      'phone': phoneE164,
      'code': code,
    }, idempotencyKey: code);
    return _stateFromSession(
      res,
      fallbackId: phoneE164,
      fallbackName: phoneE164,
    );
  }

  @override
  Future<void> signOut() async {
    // JWTs are stateless in this prototype, so signing out clears the local token.
    ApiConfig.I.accessToken = null;
  }
}

/// Holds auth state for the UI.
class AuthController extends ChangeNotifier {
  AuthController(this._repo)
    : state = const AuthState(status: AuthStatus.unknown);
  final AuthRepository _repo;
  AuthState state;

  bool get signedIn => state.status == AuthStatus.signedIn;

  Future<String?> signInWithEmail(String email, String password) async {
    try {
      state = await _repo.signInWithEmail(email, password);
      notifyListeners();
      return null;
    } on ApiException catch (e) {
      return e.title;
    } on Exception {
      return 'Could not reach the server. Check the API URL and try again.';
    }
  }

  Future<String?> registerWithEmail(String email, String password) async {
    try {
      state = await _repo.registerWithEmail(email, password);
      notifyListeners();
      return null;
    } on ApiException catch (e) {
      return e.title;
    } on Exception {
      return 'Could not reach the server. Check the API URL and try again.';
    }
  }

  Future<void> bootstrap() async {
    state = const AuthState(status: AuthStatus.signedOut);
    notifyListeners();
  }

  Future<void> requestOtp(String phone) async {
    state = state.copyWith(pendingPhone: phone, otpSent: true);
    notifyListeners();
    await _repo.requestOtp(phone);
  }

  Future<String?> verifyOtp(String code) async {
    try {
      state = await _repo.verifyOtp(state.pendingPhone ?? '', code);
      notifyListeners();
      return null;
    } on ApiException catch (e) {
      return e.title;
    } on Exception {
      return 'Could not reach the server. Check the API URL and try again.';
    }
  }

  Future<void> signOut() async {
    await _repo.signOut();
    state = const AuthState(status: AuthStatus.signedOut);
    notifyListeners();
  }

  /// Timer to keep the OTP dialog's resend countdown honest.
  static const int resendSeconds = 30;

  Stream<int> resendCountdown() => Stream.periodic(
    const Duration(seconds: 1),
    (i) => resendSeconds - i,
  ).take(resendSeconds + 1);
}
