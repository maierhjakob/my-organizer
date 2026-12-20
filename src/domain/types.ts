import { z } from 'zod';

/** Calendar day without time, e.g. "2026-12-21". */
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export type IsoDate = z.infer<typeof IsoDateSchema>;

/** ISO-8601 timestamp, e.g. "2026-12-18T09:30:00.000Z". */
const TimestampSchema = z.string().min(1);

/** Shared shape of tags and lists: a named, coloured, sortable record. */
const NamedItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
  sortKey: z.string().min(1),
  updatedAt: TimestampSchema,
  /** Soft delete marker, kept so that deletions can be synced. */
  deletedAt: TimestampSchema.nullable(),
});

/** Optional label inside a list (e.g. "dringend"); a todo can have several. */
export const TagSchema = NamedItemSchema;
export type Tag = z.infer<typeof TagSchema>;

/** Strictly separated area (e.g. "Arbeit", "Privat"); every todo belongs to exactly one. */
export const TodoListSchema = NamedItemSchema;
export type TodoList = z.infer<typeof TodoListSchema>;

/** One line of a todo's checklist. */
export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  done: z.boolean(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

/** A reusable checklist (e.g. the packing list), inserted into a todo's checklist. */
export const ChecklistTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  items: z.array(z.string()),
  sortKey: z.string().min(1),
  updatedAt: TimestampSchema,
  /** Soft delete marker, kept so that deletions can be synced. */
  deletedAt: TimestampSchema.nullable(),
});
export type ChecklistTemplate = z.infer<typeof ChecklistTemplateSchema>;

/**
 * This account takes part in a shared list: the list's records are synced through a normal
 * Drive folder (id = the folder id) instead of the private app folder. Synced privately, so
 * all of the user's devices join.
 */
export const ListShareSchema = z.object({
  id: z.string().min(1),
  listId: z.string().min(1),
  /** owner: created the folder and invites people; member: joined via an invite. */
  role: z.enum(['owner', 'member']),
  /** Who shared it (members only), for display. */
  ownerName: z.string().nullable(),
  updatedAt: TimestampSchema,
  deletedAt: TimestampSchema.nullable(),
});
export type ListShare = z.infer<typeof ListShareSchema>;

export const TodoSchema = z.object({
  id: z.string().min(1),
  /** The list the todo belongs to. Empty only for data from before lists existed. */
  listId: z.string(),
  title: z.string().min(1),
  notes: z.string(),
  /** Planned day, or null for the backlog. */
  date: IsoDateSchema.nullable(),
  /** Fractional index; order within a day column (compare as plain strings). */
  sortKey: z.string().min(1),
  done: z.boolean(),
  tagIds: z.array(z.string()),
  /** Sub-steps, in display order. Missing in data from before checklists existed. */
  checklist: z.array(ChecklistItemSchema).default([]),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  /** Soft delete marker, kept so that deletions can be synced. */
  deletedAt: TimestampSchema.nullable(),
});
export type Todo = z.infer<typeof TodoSchema>;
