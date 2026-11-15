import 'dart:convert';

import 'package:http/http.dart' as http;

/// Central HTTP client for the Core API (document Section 8).
///
/// ## HOW TO CONNECT YOUR BACKEND
/// 1. Point [ApiConfig.baseUrl] at your NestJS Core API, e.g.
///    `ApiConfig.I.baseUrl = 'https://api.toksign.app'` (set from main.dart,
///    a .env, or remote config).
/// 2. Implement `AuthRepository`/`ChatRepository`/`SignRepository` against
///    these methods (each repo has a `Live` implementation skeleton with the
///    exact endpoint paths already filled in).
/// 3. Until [ApiConfig.I.baseUrl] is non-null, every repository seamlessly
///    uses the in-app mock implementation, so the app is fully explorable.
class ApiConfig {
  ApiConfig._();
  static final ApiConfig I = ApiConfig._();

  /// Null = mock/offline mode. Set to your base URL to go live.
  String? baseUrl;

  /// Short-lived access JWT from /v1/auth/login (15 min per blueprint).
  String? accessToken;

  /// OpenTelemetry trace id, propagated on every call (blueprint 12.3).
  String traceId = 'unsupported';

  bool get live => baseUrl != null;
}

class ApiException implements Exception {
  ApiException(this.status, this.code, this.title, {this.detail});
  final int status;
  final String code;
  final String title;
  final String? detail;

  @override
  String toString() => 'ApiException $status $code: $title';
}

class ApiClient {
  ApiClient._();
  static final ApiClient I = ApiClient._();

  http.Client _http = http.Client();

  /// Swappable for tests.
  // ignore: avoid_setters_without_getters
  set httpClient(http.Client c) => _http = c;

  Uri _u(String path, [Map<String, String>? query]) {
    final base = ApiConfig.I.baseUrl!;
    return Uri.parse('$base$path').replace(queryParameters: query);
  }

  Map<String, String> get _headers => {
    'Authorization': 'Bearer ${ApiConfig.I.accessToken ?? ''}',
    'Content-Type': 'application/json',
    'X-Trace-Id': ApiConfig.I.traceId,
  };

  /// GET — decodes JSON, raises [ApiException] on problem-details errors.
  Future<dynamic> get(String path, [Map<String, String>? query]) async {
    final r = await _http.get(_u(path, query), headers: _headers);
    return _handle(r);
  }

  /// POST with an [idempotencyKey] for message/call creation (blueprint 8.1).
  Future<dynamic> post(
    String path,
    dynamic body, {
    String? idempotencyKey,
  }) async {
    final headers = {..._headers};
    if (idempotencyKey != null) headers['Idempotency-Key'] = idempotencyKey;
    final r = await _http.post(
      _u(path),
      headers: headers,
      body: jsonEncode(body),
    );
    return _handle(r);
  }

  Future<dynamic> patch(String path, dynamic body) async {
    final r = await _http.patch(
      _u(path),
      headers: _headers,
      body: jsonEncode(body),
    );
    return _handle(r);
  }

  Future<dynamic> delete(String path) async {
    final r = await _http.delete(_u(path), headers: _headers);
    return _handle(r);
  }

  dynamic _handle(http.Response r) {
    final dynamic body = r.body.isEmpty ? null : jsonDecode(r.body);
    if (r.statusCode >= 400) {
      final m = (body as Map?) ?? const {};
      throw ApiException(
        r.statusCode,
        (m['code'] ?? 'request_failed') as String,
        (m['title'] ?? m['error'] ?? 'Request failed') as String,
        detail: m['detail'] as String?,
      );
    }
    return body;
  }
}
