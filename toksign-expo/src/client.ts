import { API_BASE_URL, errorFromPayload, fetchWithTimeout } from './api';
import { clearSession, loadAccessToken, loadRefreshToken, saveTokens } from './session';
import type { TokenPair } from './types';

export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has ended. Please sign in again.');
    this.name = 'SessionExpiredError';
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

type RequestOptions = {
  method?: Method;
  body?: unknown;
  auth?: boolean;
};

let inFlightRefresh: Promise<string> | null = null;

async function send(path: string, method: Method, body: unknown, token: string | null) {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  return fetchWithTimeout(
    `${API_BASE_URL}${path}`,
    { method, headers, body: payload },
    async (response) => response,
  );
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  let payload: unknown = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : {};
}

async function refreshAccessToken(): Promise<string> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      const refresh = await loadRefreshToken();
      if (!refresh) throw new SessionExpiredError();

      const response = await send('/api/auth/token/refresh/', 'POST', { refresh }, null);
      if (response.status === 401) {
        await clearSession();
        throw new SessionExpiredError();
      }
      const data = await readJson(response);
      if (!response.ok || typeof data.access !== 'string' || typeof data.refresh !== 'string') {
        throw errorFromPayload(data, response.status);
      }
      const tokens: TokenPair = { access: data.access, refresh: data.refresh };
      await saveTokens(tokens);
      return tokens.access;
    })().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = options;

  const token = auth ? await loadAccessToken() : null;
  let response = await send(path, method, body, token);

  if (auth && response.status === 401) {
    const fresh = await refreshAccessToken();
    response = await send(path, method, body, fresh);
    if (response.status === 401) {
      await clearSession();
      throw new SessionExpiredError();
    }
  }

  const data = await readJson(response);
  if (!response.ok) throw errorFromPayload(data, response.status);
  return data as T;
}
