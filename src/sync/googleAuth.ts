import { Capacitor, registerPlugin } from '@capacitor/core';
import { DRIVE_APPDATA_SCOPE } from './driveProvider';
import { AuthRequiredError, SetupError } from './provider';

/**
 * Google sign-in for Drive sync, per platform:
 * - Android: Play services AuthorizationClient (native plugin GoogleAuth). Tokens refresh
 *   silently; the consent screen is shown only on connect.
 * - Web: Google Identity Services token client (needs VITE_GOOGLE_CLIENT_ID). Browser tokens
 *   last ~1 h and can only be renewed with a click, so after that the UI asks to sign in again.
 * - iOS: not yet.
 */
export interface GoogleAuth {
  /** Why sync cannot be used here, or null if it can. */
  unavailableReason: 'platform' | 'notConfigured' | null;
  /** Interactive sign-in (call from a click). */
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

// --- Web: Google Identity Services (https://accounts.google.com/gsi/client) ---

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}
interface TokenClient {
  callback: (response: TokenResponse) => void;
  requestAccessToken(overrides?: { prompt?: string }): void;
}
interface GoogleIdentity {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: TokenResponse) => void;
        error_callback?: (error: { type: string }) => void;
      }): TokenClient;
      revoke(token: string, done?: () => void): void;
    };
  };
}

const WEB_TOKEN_KEY = 'myorganizer.sync.webToken';

function webAuth(clientId: string): GoogleAuth {
  let client: TokenClient | null = null;
  let loading: Promise<TokenClient> | null = null;
  let onError: ((e: Error) => void) | null = null;

  function load(): Promise<TokenClient> {
    loading ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => {
        const google = (window as unknown as { google: GoogleIdentity }).google;
        client = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_APPDATA_SCOPE,
          callback: () => {},
          error_callback: (err) => onError?.(new AuthRequiredError(err.type)),
        });
        resolve(client);
      };
      script.onerror = () => {
        loading = null;
        reject(new Error('Google sign-in could not be loaded'));
      };
      document.head.appendChild(script);
    });
    return loading;
  }

  // Load early, so connect() can open the popup directly inside the click.
  void load().catch(() => {});

  const stored = (): { token: string; expiresAt: number } | null => {
    try {
      const value = JSON.parse(sessionStorage.getItem(WEB_TOKEN_KEY) ?? 'null');
      return value && value.expiresAt > Date.now() + 60_000 ? value : null;
    } catch {
      return null;
    }
  };

  return {
    unavailableReason: null,
    async connect() {
      const tokenClient = client ?? (await load());
      await new Promise<void>((resolve, reject) => {
        onError = reject;
        tokenClient.callback = (response) => {
          if (!response.access_token) {
            reject(new AuthRequiredError(response.error ?? 'access_denied'));
            return;
          }
          const expiresAt = Date.now() + (response.expires_in ?? 3600) * 1000;
          sessionStorage.setItem(
            WEB_TOKEN_KEY,
            JSON.stringify({ token: response.access_token, expiresAt }),
          );
          resolve();
        };
        tokenClient.requestAccessToken({ prompt: '' });
      });
    },
    async token(refresh) {
      const current = stored();
      if (current && !refresh) return current.token;
      sessionStorage.removeItem(WEB_TOKEN_KEY);
      throw new AuthRequiredError();
    },
    async disconnect() {
      const current = stored();
      sessionStorage.removeItem(WEB_TOKEN_KEY);
      if (current) {
        const google = (window as unknown as { google?: GoogleIdentity }).google;
        google?.accounts.oauth2.revoke(current.token);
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
