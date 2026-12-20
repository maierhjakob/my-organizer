import { z } from 'zod';
import {
  type ChecklistTemplate,
  ChecklistTemplateSchema,
  type ListShare,
  ListShareSchema,
  type Tag,
  TagSchema,
  type Todo,
  type TodoList,
  TodoListSchema,
  TodoSchema,
} from '../domain/types';

/** Everything that is synced, including tombstones (records with `deletedAt`). */
export interface SyncState {
  todos: Todo[];
  tags: Tag[];
  lists: TodoList[];
  templates: ChecklistTemplate[];
  shares: ListShare[];
}

export const SYNC_FORMAT = 'myorganizer-sync';
export const SYNC_VERSION = 1;

/**
 * One file per device in the hidden Drive app folder. Only its own device writes it, so two
 * devices never overwrite each other; every device reads the others' files and merges them.
 */
const SyncFileSchema = z.object({
  format: z.literal(SYNC_FORMAT),
  version: z.number().int(),
  deviceId: z.string().min(1),
  deviceName: z.string(),
  writtenAt: z.string(),
  todos: z.array(z.unknown()),
  tags: z.array(z.unknown()),
  lists: z.array(z.unknown()),
  // Added later: files from older app versions have none.
  templates: z.array(z.unknown()).default([]),
  shares: z.array(z.unknown()).default([]),
});

export interface SyncFile extends SyncState {
  deviceId: string;
  deviceName: string;
  writtenAt: string;
}

export function deviceFileName(deviceId: string): string {
  return `device-${deviceId}.json`;
}

export function isDeviceFileName(name: string): boolean {
  return /^device-[\w-]+\.json$/.test(name);
}

export function serializeSyncFile(file: SyncFile): string {
  return JSON.stringify({ format: SYNC_FORMAT, version: SYNC_VERSION, ...file });
}

/**
 * Parses another device's file. Invalid records are skipped (not the whole file), so one
 * broken record cannot block syncing. Returns null for files that are not ours or too new.
 */
export function parseSyncFile(text: string): SyncFile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = SyncFileSchema.safeParse(raw);
  if (!parsed.success || parsed.data.version > SYNC_VERSION) return null;
  const valid = <T>(schema: z.ZodType<T>, items: unknown[]): T[] =>
    items.flatMap((item) => {
      const result = schema.safeParse(item);
      return result.success ? [result.data] : [];
    });
  return {
    deviceId: parsed.data.deviceId,
    deviceName: parsed.data.deviceName,
    writtenAt: parsed.data.writtenAt,
    todos: valid(TodoSchema, parsed.data.todos),
    tags: valid(TagSchema, parsed.data.tags),
    lists: valid(TodoListSchema, parsed.data.lists),
    templates: valid(ChecklistTemplateSchema, parsed.data.templates),
    shares: valid(ListShareSchema, parsed.data.shares),
  };
}
