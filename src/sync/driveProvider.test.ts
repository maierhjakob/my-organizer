import { describe, expect, it, vi } from 'vitest';
import { createDriveProvider } from './driveProvider';
import { AuthRequiredError } from './provider';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createDriveProvider', () => {
  it('lists the app folder across pages', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        json({ files: [{ id: '1', name: 'a', modifiedTime: 'x' }], nextPageToken: 'p2' }),
      )
      .mockResolvedValueOnce(json({ files: [{ id: '2', name: 'b', modifiedTime: 'y' }] }));
    const drive = createDriveProvider(async () => 'tok', fetchFn);
    expect((await drive.list()).map((f) => f.id)).toEqual(['1', '2']);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('spaces=appDataFolder');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(fetchFn.mock.calls[1]?.[0]).toContain('pageToken=p2');
  });

  it('creates in appDataFolder and updates existing files', async () => {
    const fetchFn = vi
      .fn()
      .mockImplementation(async () => json({ id: 'f', name: 'n', modifiedTime: 't' }));
    const drive = createDriveProvider(async () => 'tok', fetchFn);
    await drive.write('device-a.json', '{"x":1}');
    const [createUrl, create] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(createUrl).toContain('uploadType=multipart');
    expect(create.method).toBe('POST');
    expect(String(create.body)).toContain('"parents":["appDataFolder"]');
    expect(String(create.body)).toContain('{"x":1}');

    await drive.write('device-a.json', '{"x":2}', 'f');
    const [updateUrl, update] = fetchFn.mock.calls[1] as [string, RequestInit];
    expect(updateUrl).toContain('/upload/drive/v3/files/f?uploadType=media');
    expect(update).toMatchObject({ method: 'PATCH', body: '{"x":2}' });
  });

  it('refreshes the token once on 401, then asks for sign-in', async () => {
    const getToken = vi.fn(async (refresh: boolean) => (refresh ? 'new' : 'old'));
    const ok = vi
      .fn()
      .mockResolvedValueOnce(json({}, 401))
      .mockResolvedValueOnce(new Response('data'));
    expect(await createDriveProvider(getToken, ok).download('f')).toBe('data');
    expect(getToken.mock.calls.map((c) => c[0])).toEqual([false, true]);

    const denied = vi.fn().mockImplementation(async () => json({}, 401));
    await expect(createDriveProvider(getToken, denied).download('f')).rejects.toBeInstanceOf(
      AuthRequiredError,
    );
  });
});
