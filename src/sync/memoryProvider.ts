import type { RemoteFile, SyncProvider } from './provider';

/** In-memory "Drive" shared by several simulated devices in tests. */
export class MemoryDrive {
  readonly files = new Map<string, RemoteFile & { content: string }>();
  private counter = 0;

  provider(): SyncProvider {
    return {
      list: async () => [...this.files.values()].map(({ content: _, ...f }) => f),
      download: async (id) => {
        const file = this.files.get(id);
        if (!file) throw new Error(`No file ${id}`);
        return file.content;
      },
      write: async (name, content, existingId) => {
        const id = existingId ?? `file-${++this.counter}`;
        const file = { id, name, content, modifiedTime: `v${++this.counter}` };
        this.files.set(id, file);
        const { content: _, ...meta } = file;
        return meta;
      },
    };
  }
}
