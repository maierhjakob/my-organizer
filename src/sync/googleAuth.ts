import { Capacitor, registerPlugin } from '@capacitor/core';
import { v7 as uuidv7 } from 'uuid';
import { DRIVE_SCOPES } from './driveProvider';
import { AuthRequiredError, SetupError } from './provider';
import { buildAuthUrl, parseAuthRedirect, validToken } from './webOAuth';

/**
 * Google sign-in for Drive sync, per platform:
 * - Android: Play services AuthorizationClient (native plugin GoogleAuth). Tokens refresh
 *   silently; the consent screen is shown only on connect.
 * - Web: redirect to Google and back (webOAuth.ts; needs VITE_GOOGLE_CLIENT_ID). Browser
 *   tokens last ~1 h and can only be renewed by signing in again, which the board offers.
 * - iOS: not yet.
 */
export interface GoogleAuth {
  /** Why sync cannot be used here, or null if it can. */
  unavailableReason: 'platform' | 'notConfigured' | null;
  /** Web: this page load is the return from a successful sign-in at Google. */
  signedInByRedirect?: boolean;
  /** Interactive sign-in (call from a click). On the web it leaves the page. */
  connect(): Promise<void>;
  /** Access token without UI; throws AuthRequiredError if the user must sign in. */
  token(refresh: boolean): Promise<string>;
  disconnect(): Promise<void>;
}

interface GoogleAuthPlugin {
  authorize(options: {
    interactive: boolean;
    invalidToken?: string;
  }): Promise<{ accessToken: string }>;
  signOut(options: { token?: string }): Promise<void>;
}

function androidAuth(): GoogleAuth {
  const plugin = registerPlugin<GoogleAuthPlugin>('GoogleAuth');
  let cached: string | null = null;
  const authorize = async (interactive: boolean, invalidToken?: string) => {
    try {
      cached = (await plugin.authorize({ interactive, invalidToken })).accessToken;
      return cached;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'AUTH_REQUIRED' || code === 'AUTH_CANCELLED') throw new AuthRequiredError();
      if (code === 'AUTH_NOT_CONFIGURED') throw new SetupError((e as Error).message);
      throw e;
    }
  };
  return {
    unavailableReason: null,
    async connect() {
      await authorize(true);
    },
    async token(refresh) {
      if (cached && !refresh) return cached;
      return authorize(false, refresh ? (cached ?? undefined) : undefined);
    },
    async disconnect() {
      await plugin.signOut({ token: cached ?? undefined });
      cached = null;
    },
  };
}

// --- Web: full-page redirect to Google (see webOAuth.ts) ---

const WEB_TOKEN_KEY = 'myorganizer.sync.webToken';
const WEB_STATE_KEY = 'myorganizer.sync.webState';

function webAuth(clientId: string): GoogleAuth {
  // Coming back from Google: take the token out of the URL and remove it from there.
  const result = parseAuthRedirect(
    window.location.hash,
    localStorage.getItem(WEB_STATE_KEY),
    Date.now(),
  );
  let signedInByRedirect = false;
  if (result.kind !== 'none') {
    localStorage.removeItem(WEB_STATE_KEY);
    history.replaceState(null, '', window.location.pathname + window.location.search);
    if (result.kind === 'token') {
      localStorage.setItem(WEB_TOKEN_KEY, JSON.stringify(result.token));
      signedInByRedirect = true;
    } else {
      console.warn('Google sign-in failed', result.error);
    }
  }
  const stored = () => validToken(localStorage.getItem(WEB_TOKEN_KEY), Date.now(), DRIVE_SCOPES);

  return {
    unavailableReason: null,
    signedInByRedirect,
    async connect() {
      const state = uuidv7();
      localStorage.setItem(WEB_STATE_KEY, state);
      window.location.assign(
        buildAuthUrl({
          clientId,
          redirectUri: `${window.location.origin}${import.meta.env.BASE_URL}`,
          scope: DRIVE_SCOPES.join(' '),
          state,
        }),
      );
      // The page navigates away; the sign-in completes when Google sends us back.
      await new Promise<never>(() => {});
    },
    async token(refresh) {
      const current = stored();
      if (current && !refresh) return current.token;
      localStorage.removeItem(WEB_TOKEN_KEY);
      throw new AuthRequiredError();
    },
    async disconnect() {
      const current = stored();
      localStorage.removeItem(WEB_TOKEN_KEY);
      if (current) {
        // Fire and forget; the response is not readable cross-origin and not needed.
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: current.token }),
        }).catch(() => {});
      }
    },
  };
}

function unavailable(reason: 'platform' | 'notConfigured'): GoogleAuth {
  const fail = async (): Promise<never> => {
    throw new Error(`Google Drive sync unavailable: ${reason}`);
  };
  return { unavailableReason: reason, connect: fail, token: fail, disconnect: async () => {} };
}

export function createGoogleAuth(): GoogleAuth {
  const platform = Capacitor.getPlatform();
  if (platform === 'android') return androidAuth();
  if (platform === 'web') {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
    return clientId ? webAuth(clientId) : unavailable('notConfigured');
  }
  return unavailable('platform');
}
