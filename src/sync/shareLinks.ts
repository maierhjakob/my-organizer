/**
 * Invite links for shared lists: the web app's address with ?join=<Drive folder id>.
 * Joining also accepts a Drive folder link or the bare id.
 */

const PUBLIC_URL = 'https://maierhjakob.github.io/my-organizer/';

export function inviteLink(folderId: string, appUrl: string = PUBLIC_URL): string {
  const url = new URL(appUrl);
  url.searchParams.set('join', folderId);
  return url.toString();
}

/** The folder id from an invite link, a Drive folder link or a bare id; null if none. */
export function parseJoinInput(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    const join = url.searchParams.get('join');
    if (join) return validId(join);
    const folder = /\/folders\/([\w-]+)/.exec(url.pathname);
    if (folder?.[1]) return validId(folder[1]);
    const id = url.searchParams.get('id');
    return id ? validId(id) : null;
  } catch {
    return validId(text);
  }
}

function validId(id: string): string | null {
  return /^[\w-]{10,}$/.test(id) ? id : null;
}
