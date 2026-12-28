import 'package:flutter/foundation.dart';

import '../models/models.dart';
import 'api_client.dart';

enum AuthStatus { unknown, signedOut, signedIn }

class AuthState {
  const AuthState({
    this.status = AuthStatus.unknown,
    this.user,
  });
  final AuthStatus status;
  final Person? user;

  AuthState copyWith({
    AuthStatus? status,
    Person? user,
    bool clearUser = false,
  }) => AuthState(
    status: status ?? this.status,
    user: clearUser ? null : (user ?? this.user),
  );
}

abstract class AuthRepository {
  Future<AuthState> signInWithEmail(String email, String password);
  Future<AuthState> registerWithEmail(
    String email,
    String password, {
    required String fullName,
    required String phoneNumber,
  });
  Future<void> signOut();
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
  Future<AuthState> registerWithEmail(
    String email,
    String password, {
    required String fullName,
    required String phoneNumber,
  }) async {
    final res = await ApiClient.I.post('/v1/auth/register', {
      'email': email,
      'password': password,
      'fullName': fullName,
      'phoneNumber': phoneNumber,
    });
    return _stateFromSession(
      res,
      fallbackId: email,
      fallbackName: email.split('@').first,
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

  Future<String?> registerWithEmail(
    String email,
    String password, {
    required String fullName,
    required String phoneNumber,
  }) async {
    try {
      state = await _repo.registerWithEmail(
        email,
        password,
        fullName: fullName,
        phoneNumber: phoneNumber,
      );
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

  Future<void> signOut() async {
    await _repo.signOut();
    state = const AuthState(status: AuthStatus.signedOut);
    notifyListeners();
  }
}
