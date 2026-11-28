export type AuthSession = {
  accessToken: string;
  userId: string;
  name: string;
  phoneNumber: string;
  photoUrl: string;
  isNewUser: boolean;
};

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://192.168.68.55:8000'
).replace(/\/+$/, '');

const REQUEST_TIMEOUT_MS = 20_000;

async function fetchWithTimeout<T>(
  url: string,
  options: RequestInit,
  handleResponse: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let responseReceived = false;
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    responseReceived = true;
    return await handleResponse(response);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(
        `TokSign did not respond within ${REQUEST_TIMEOUT_MS / 1000} seconds. ` +
        `Make sure your phone and computer are on the same Wi-Fi.`,
      );
    }
    if (responseReceived) throw error;
    throw new Error(
      `Could not reach TokSign at ${API_BASE_URL}. ` +
      `Check that the backend is running and your phone is on the same Wi-Fi.`,
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function post(
  path: string,
  body: Record<string, unknown>,
  token?: string,
): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  return fetchWithTimeout(
    `${API_BASE_URL}${path}`,
    { method: 'POST', headers, body: JSON.stringify(body) },
    async (response) => {
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        if (response.ok) throw new Error('The server returned an invalid response.');
        payload = {};
      }
      const data =
        payload !== null && typeof payload === 'object' && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : {};
      if (!response.ok) {
        const detail = Array.isArray(data.detail)
          ? (data.detail as unknown[])
              .filter((x): x is string => typeof x === 'string')
              .join(' ')
          : typeof data.detail === 'string'
          ? data.detail
          : '';
        const message =
          detail ||
          (typeof data.error === 'string' && data.error) ||
          `Request failed (${response.status}).`;
        throw new ApiRequestError(message, response.status);
      }
      return data;
    },
  );
}

// ---------------------------------------------------------------------------
// OTP auth
// ---------------------------------------------------------------------------

export async function requestOTP(phoneNumber: string): Promise<void> {
  await post('/v1/auth/otp/request', { phoneNumber });
}

export async function verifyOTP(
  phoneNumber: string,
  code: string,
): Promise<AuthSession> {
  const data = await post('/v1/auth/otp/verify', { phoneNumber, code });
  return parseSession(data);
}

export async function setupProfile(
  token: string,
  fullName: string,
  photoUrl: string,
): Promise<{ name: string; photoUrl: string }> {
  const data = await post('/v1/auth/profile/setup', { fullName, photoUrl }, token);
  return {
    name: typeof data.name === 'string' ? data.name : fullName,
    photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : photoUrl,
  };
}

function parseSession(data: Record<string, unknown>): AuthSession {
  if (typeof data.accessToken !== 'string') {
    throw new Error('The server returned an incomplete response.');
  }
  return {
    accessToken: data.accessToken,
    userId: typeof data.userId === 'string' ? data.userId : '',
    name: typeof data.name === 'string' ? data.name : '',
    phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
    photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
    isNewUser: data.isNewUser === true,
  };
}

// ---------------------------------------------------------------------------
// Session verification
// ---------------------------------------------------------------------------

export async function verifySession(token: string): Promise<void> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/v1/auth/me`,
    { headers: { Authorization: `Bearer ${token}` } },
    async (r) => r,
  );
  if (response.status === 401) {
    throw new ApiRequestError('Your session has expired. Please sign in again.', 401);
  }
  if (!response.ok) {
    throw new ApiRequestError(`Session check failed (${response.status}).`, response.status);
  }
}
