import { AuthRequiredError, type RemoteFile, type SyncProvider } from './provider';

/** The only scope: a hidden folder in the user's Drive that only this app can see. */
export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** Returns an access token; `refresh` forces a new one after a 401. */
export type TokenSource = (refresh: boolean) => Promise<string>;

/** Google Drive REST (v3) on the app data folder, with plain fetch. */
export function createDriveProvider(
  getToken: TokenSource,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): SyncProvider {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    for (const refresh of [false, true]) {
      const token = await getToken(refresh);
      const res = await fetchFn(url, {
        ...init,
        headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 && !refresh) continue;
      if (res.status === 401) throw new AuthRequiredError();
      if (!res.ok) {
        throw new Error(`Google Drive ${res.status}: ${(await res.text()).slice(0, 200)}`);
      }
      return res;
    }
    throw new AuthRequiredError();
  }

  return {
    async list() {
      const files: RemoteFile[] = [];
      let pageToken: string | undefined;
      do {
        const params = new URLSearchParams({
          spaces: 'appDataFolder',
          fields: 'nextPageToken,files(id,name,modifiedTime)',
          pageSize: '100',
        });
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
      const metadata = { name, parents: ['appDataFolder'], mimeType: 'application/json' };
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
