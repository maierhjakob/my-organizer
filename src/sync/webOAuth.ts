/**
 * Google sign-in for the web build as a full-page redirect (OAuth 2.0 implicit flow for
 * client-side apps): the app navigates to Google, Google navigates back with the access token
 * in the URL fragment. Unlike a popup this also works in an iPhone home screen app.
 * The pure helpers here are unit-tested; googleAuth.ts wires them to window/localStorage.
 */

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';

export interface StoredToken {
  token: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

export function buildAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  scope: string;
  state: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'token',
    scope: params.scope,
    state: params.state,
    include_granted_scopes: 'true',
  });
  return `${AUTH_ENDPOINT}?${query}`;
}

export type RedirectResult =
  { kind: 'none' } | { kind: 'token'; token: StoredToken } | { kind: 'error'; error: string };

/**
 * Reads Google's answer from the URL fragment ("#access_token=…&state=…" or "#error=…").
 * A fragment without our state (or with a different one) is not ours and is ignored.
 */
export function parseAuthRedirect(
  hash: string,
  expectedState: string | null,
  now: number,
): RedirectResult {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (!params.has('access_token') && !params.has('error')) return { kind: 'none' };
  if (!expectedState || params.get('state') !== expectedState) {
    return { kind: 'error', error: 'state_mismatch' };
  }
  const error = params.get('error');
  if (error) return { kind: 'error', error };
  const token = params.get('access_token') as string;
  const expiresIn = Number(params.get('expires_in') ?? '3600') || 3600;
  return { kind: 'token', token: { token, expiresAt: now + expiresIn * 1000 } };
}

/** A stored token that is still valid for at least another minute, else null. */
export function validToken(raw: string | null, now: number): StoredToken | null {
  try {
    const value = JSON.parse(raw ?? 'null') as StoredToken | null;
    return value && typeof value.token === 'string' && value.expiresAt > now + 60_000
      ? value
      : null;
  } catch {
    return null;
  }
}
