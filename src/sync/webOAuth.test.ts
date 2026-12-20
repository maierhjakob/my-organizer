import { describe, expect, it } from 'vitest';
import { buildAuthUrl, parseAuthRedirect, validToken } from './webOAuth';

const NOW = 1_000_000;

describe('web OAuth redirect', () => {
  it('builds the Google authorization URL', () => {
    const url = new URL(
      buildAuthUrl({
        clientId: 'cid',
        redirectUri: 'https://example.github.io/app/',
        scope: 'https://www.googleapis.com/auth/drive.appdata',
        state: 's1',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'cid',
      redirect_uri: 'https://example.github.io/app/',
      response_type: 'token',
      scope: 'https://www.googleapis.com/auth/drive.appdata',
      state: 's1',
      include_granted_scopes: 'true',
    });
  });

  it('reads the token from the fragment', () => {
    expect(
      parseAuthRedirect('#state=s1&access_token=abc&token_type=Bearer&expires_in=3599', 's1', NOW),
    ).toEqual({ kind: 'token', token: { token: 'abc', expiresAt: NOW + 3_599_000 } });
  });

  it('reports errors and foreign or missing state', () => {
    expect(parseAuthRedirect('#error=access_denied&state=s1', 's1', NOW)).toEqual({
      kind: 'error',
      error: 'access_denied',
    });
    expect(parseAuthRedirect('#access_token=abc&state=other', 's1', NOW)).toEqual({
      kind: 'error',
      error: 'state_mismatch',
    });
    expect(parseAuthRedirect('#access_token=abc&state=s1', null, NOW).kind).toBe('error');
  });

  it('ignores fragments that are not a sign-in answer', () => {
    expect(parseAuthRedirect('', 's1', NOW)).toEqual({ kind: 'none' });
    expect(parseAuthRedirect('#section', 's1', NOW)).toEqual({ kind: 'none' });
  });

  it('accepts stored tokens only while they are valid for another minute', () => {
    const stored = (expiresAt: number) => JSON.stringify({ token: 't', expiresAt });
    expect(validToken(stored(NOW + 120_000), NOW)).toEqual({
      token: 't',
      expiresAt: NOW + 120_000,
    });
    expect(validToken(stored(NOW + 30_000), NOW)).toBeNull();
    expect(validToken(null, NOW)).toBeNull();
    expect(validToken('garbage', NOW)).toBeNull();
  });
});
