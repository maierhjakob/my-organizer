/** A file in the remote sync folder. */
export interface RemoteFile {
  id: string;
  name: string;
  /** Changes whenever the content changes; used to skip unchanged files. */
  modifiedTime: string;
}

/** Remote storage for the device files (Google Drive app folder, or a fake in tests). */
export interface SyncProvider {
  list(): Promise<RemoteFile[]>;
  download(fileId: string): Promise<string>;
  /** Creates the file, or replaces the content of `existingId`. */
  write(name: string, content: string, existingId?: string): Promise<RemoteFile>;
}

/** Google rejects the app itself: no matching OAuth client in the Google Cloud project. */
export class SetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SetupError';
  }
}

/** The shared folder does not exist (any more) or this account has no access to it. */
export class NoAccessError extends Error {
  constructor(message = 'No access to the shared folder') {
    super(message);
    this.name = 'NoAccessError';
  }
}

/** Thrown when the user has to sign in (again) before syncing. */
export class AuthRequiredError extends Error {
  constructor(message = 'Google sign-in required') {
    super(message);
    this.name = 'AuthRequiredError';
  }
}
