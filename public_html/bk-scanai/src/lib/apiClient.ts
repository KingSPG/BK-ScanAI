type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider | null = null;

export function registerTokenProvider(fn: TokenProvider | null): void {
  tokenProvider = fn;
}

export async function getAuthToken(): Promise<string | null> {
  if (!tokenProvider) return null;
  try {
    return await tokenProvider();
  } catch {
    return null;
  }
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}
