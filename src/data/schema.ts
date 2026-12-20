/**
 * Schema migrations, applied in order and tracked with PRAGMA user_version.
 * Never edit a released migration; append a new one.
 *
 * Tag assignments live on the todo row (tag_ids as JSON) so that a todo is a single
 * record for last-write-wins sync.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE IF NOT EXISTS todo (
    id          TEXT PRIMARY KEY NOT NULL,
    title       TEXT NOT NULL,
    notes       TEXT NOT NULL DEFAULT '',
    date        TEXT,
    sort_key    TEXT NOT NULL,
    done        INTEGER NOT NULL DEFAULT 0,
    tag_ids     TEXT NOT NULL DEFAULT '[]',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_todo_date ON todo(date);
  CREATE TABLE IF NOT EXISTS tag (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    color       TEXT NOT NULL,
    sort_key    TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  `,
  // v2: lists (Arbeit / Privat / …); every todo belongs to one list.
  `
  CREATE TABLE IF NOT EXISTS list (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    color       TEXT NOT NULL,
    sort_key    TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  ALTER TABLE todo ADD COLUMN list_id TEXT NOT NULL DEFAULT '';
  CREATE INDEX IF NOT EXISTS idx_todo_list ON todo(list_id);
  `,
  // v3: checklist items, as JSON on the todo row (like tag_ids).
  `
  ALTER TABLE todo ADD COLUMN checklist TEXT NOT NULL DEFAULT '[]';
  `,
  // v4: checklist templates (packing list, own lists); items as JSON.
  `
  CREATE TABLE IF NOT EXISTS template (
    id          TEXT PRIMARY KEY NOT NULL,
    name        TEXT NOT NULL,
    items       TEXT NOT NULL DEFAULT '[]',
    sort_key    TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  `,
  // v5: shared lists (one row per shared Drive folder this account takes part in).
  `
  CREATE TABLE IF NOT EXISTS share (
    id          TEXT PRIMARY KEY NOT NULL,
    list_id     TEXT NOT NULL,
    role        TEXT NOT NULL,
    owner_name  TEXT,
    updated_at  TEXT NOT NULL,
    deleted_at  TEXT
  );
  `,
];
