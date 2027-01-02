export type Tokens = {
  access: string;
  refresh: string;
};

export type TokenStorage = {
  read: () => Promise<Tokens | null>;
  write: (tokens: Tokens) => Promise<void>;
  clear: () => Promise<void>;
};

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type RequestOptions = {
  method?: Method;
  body?: unknown;
  auth?: boolean;
};

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type ApiClientOptions = {
  baseUrl: string;
  storage: TokenStorage;
  onSessionEnded?: () => void;
  fetchImpl?: FetchLike;
};

export type ApiClient = {
  storage: TokenStorage;
  request: <T>(path: string, options?: RequestOptions) => Promise<T>;
  mediaHeaders: () => Promise<Record<string, string>>;
};

export function createApiClient(options: ApiClientOptions): ApiClient {
  const { storage, onSessionEnded } = options;
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchImpl: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init));
  let refreshing: Promise<Tokens | null> | null = null;

  async function send(path: string, method: Method, body: unknown, accessToken?: string): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const multipart = body instanceof FormData;
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    let payload: BodyInit | undefined;
    if (multipart) payload = body;
    else if (body !== undefined) payload = JSON.stringify(body);
    return fetchImpl(`${baseUrl}${path}`, { method, headers, body: payload });
  }

  async function parse(response: Response): Promise<unknown> {
    if (response.status === 204) return undefined;
    const text = await response.text();
    if (!text) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  async function rotateTokens(staleAccess: string): Promise<Tokens | null> {
    const current = await storage.read();
    if (!current) return null;
    if (current.access !== staleAccess) return current;

    const response = await send('/api/auth/token/refresh/', 'POST', { refresh: current.refresh });
    if (response.status === 400 || response.status === 401) {
      await storage.clear();
      onSessionEnded?.();
      return null;
    }
    const payload = await parse(response);
    if (!response.ok) throw new ApiError(response.status, payload);

    const data = payload as { access: string; refresh?: string };
    const tokens: Tokens = { access: data.access, refresh: data.refresh ?? current.refresh };
    await storage.write(tokens);
    return tokens;
  }

  function renewSession(staleAccess: string): Promise<Tokens | null> {
    if (!refreshing) {
      refreshing = rotateTokens(staleAccess).finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  async function request<T>(path: string, requestOptions: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, auth = true } = requestOptions;
    const tokens = auth ? await storage.read() : null;
    let response = await send(path, method, body, tokens?.access);

    if (auth && tokens && response.status === 401) {
      const renewed = await renewSession(tokens.access);
      if (!renewed) throw new ApiError(401, await parse(response));
      response = await send(path, method, body, renewed.access);
    }

    const payload = await parse(response);
    if (!response.ok) throw new ApiError(response.status, payload);
    return payload as T;
  }

  async function mediaHeaders(): Promise<Record<string, string>> {
    const tokens = await storage.read();
    return tokens ? { Authorization: `Bearer ${tokens.access}` } : {};
  }

  return { storage, request, mediaHeaders };
}

const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
const NETWORK_MESSAGE = "Can't reach BridgeSign. Check your connection.";

function firstMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  if ('detail' in body && typeof body.detail === 'string') return body.detail;
  for (const value of Object.values(body)) {
    if (typeof value === 'string') return value;
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  }
  return null;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return firstMessage(error.body) ?? GENERIC_MESSAGE;
  if (error instanceof TypeError) return NETWORK_MESSAGE;
  return GENERIC_MESSAGE;
}
