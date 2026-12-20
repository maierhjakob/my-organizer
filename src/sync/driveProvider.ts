import { AuthRequiredError, NoAccessError, type RemoteFile, type SyncProvider } from './provider';

/** Private sync: a hidden folder in the user's Drive that only this app can see. */
export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
/**
 * Shared lists: normal Drive folders, limited to files this app created (in any user's Drive,
 * once shared with the user). Non-sensitive like drive.appdata.
 */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_SCOPES = [DRIVE_APPDATA_SCOPE, DRIVE_FILE_SCOPE] as const;

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** Returns an access token; `refresh` forces a new one after a 401. */
export type TokenSource = (refresh: boolean) => Promise<string>;

type FetchFn = typeof fetch;
const defaultFetch: FetchFn = (...args) => fetch(...args);

/**
 * Authorised Drive request: refreshes the token once on 401. A missing scope (403) asks for
 * a new sign-in, a missing file or folder (404) means no access.
 */
function driveCall(getToken: TokenSource, fetchFn: FetchFn) {
  return async function call(url: string, init: RequestInit = {}): Promise<Response> {
    for (const refresh of [false, true]) {
      const token = await getToken(refresh);
      const res = await fetchFn(url, {
        ...init,
        headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 && !refresh) continue;
      if (res.status === 401) throw new AuthRequiredError();
      if (!res.ok) {
        const text = (await res.text()).slice(0, 300);
        if (res.status === 403 && /insufficient|SCOPE/i.test(text)) throw new AuthRequiredError();
        if (res.status === 404) throw new NoAccessError(text);
        throw new Error(`Google Drive ${res.status}: ${text.slice(0, 200)}`);
      }
      return res;
    }
    throw new AuthRequiredError();
  };
}

/**
 * Google Drive REST (v3) with plain fetch: the device files in the hidden app data folder
 * (private sync), or in a normal Drive folder (`folderId`, a shared list).
 */
export function createDriveProvider(
  getToken: TokenSource,
  fetchFn: FetchFn = defaultFetch,
  folderId?: string,
): SyncProvider {
  const call = driveCall(getToken, fetchFn);
  const parent = folderId ?? 'appDataFolder';

  return {
    async list() {
      const files: RemoteFile[] = [];
      let pageToken: string | undefined;
      do {
        const params = new URLSearchParams({
          fields: 'nextPageToken,files(id,name,modifiedTime)',
          pageSize: '100',
        });
        if (folderId) {
          params.set('q', `'${folderId}' in parents and trashed = false`);
          params.set('spaces', 'drive');
        } else {
          params.set('spaces', 'appDataFolder');
        }
        if (pageToken) params.set('pageToken', pageToken);
        const body = (await (await call(`${API}?${params}`)).json()) as {
          files?: RemoteFile[];
          nextPageToken?: string;
        };
        files.push(...(body.files ?? []));
        pageToken = body.nextPageToken;
      } while (pageToken);
      return files;
    },

    async download(fileId) {
      return (await call(`${API}/${encodeURIComponent(fileId)}?alt=media`)).text();
    },

    async write(name, content, existingId) {
      const fields = 'id,name,modifiedTime';
      if (existingId) {
        const res = await call(
          `${UPLOAD}/${encodeURIComponent(existingId)}?uploadType=media&fields=${fields}`,
          { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: content },
        );
        return (await res.json()) as RemoteFile;
      }
      const boundary = `myorganizer-${Math.random().toString(36).slice(2)}`;
      const metadata = { name, parents: [parent], mimeType: 'application/json' };
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        JSON.stringify(metadata),
        `--${boundary}`,
        'Content-Type: application/json',
        '',
        content,
        `--${boundary}--`,
        '',
      ].join('\r\n');
      const res = await call(`${UPLOAD}?uploadType=multipart&fields=${fields}`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      });
      return (await res.json()) as RemoteFile;
    },
  };
}

/** What the app keeps on a shared list's Drive folder. */
export interface SharedFolder {
  id: string;
  name: string;
  /** The shared list's id (stored on the folder by the owner's app). */
  listId: string | null;
  ownerName: string | null;
}

/** Folder operations for shared lists (create, invite, read). */
export function createDriveFolders(getToken: TokenSource, fetchFn: FetchFn = defaultFetch) {
  const call = driveCall(getToken, fetchFn);
  return {
    /** A normal Drive folder for a shared list, tagged with the list id. */
    async create(name: string, listId: string): Promise<string> {
      const res = await call(`${API}?fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          mimeType: 'application/vnd.google-apps.folder',
          appProperties: { myorganizerListId: listId },
        }),
      });
      return ((await res.json()) as { id: string }).id;
    },

    /** Gives `email` write access; Google sends them an email with `message`. */
    async invite(folderId: string, email: string, message: string): Promise<void> {
      const params = new URLSearchParams({ sendNotificationEmail: 'true', emailMessage: message });
      await call(`${API}/${encodeURIComponent(folderId)}/permissions?${params}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
      });
    },

    /** Reads a shared folder; throws NoAccessError if it is not shared with this account. */
    async get(folderId: string): Promise<SharedFolder> {
      const fields = 'id,name,appProperties,owners(displayName)';
      const res = await call(`${API}/${encodeURIComponent(folderId)}?fields=${fields}`);
      const body = (await res.json()) as {
        id: string;
        name: string;
        appProperties?: { myorganizerListId?: string };
        owners?: { displayName?: string }[];
      };
      return {
        id: body.id,
        name: body.name,
        listId: body.appProperties?.myorganizerListId ?? null,
        ownerName: body.owners?.[0]?.displayName ?? null,
      };
    },
  };
}

export type DriveFolders = ReturnType<typeof createDriveFolders>;
