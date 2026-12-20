import { Capacitor } from '@capacitor/core';
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from '@capacitor-community/sqlite';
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
import type { OrganizerRepository, StoredRecords } from './repository';
import { MIGRATIONS } from './schema';

const DB_NAME = 'myorganizer';

interface TodoRow {
  id: string;
  list_id: string;
  title: string;
  notes: string;
  date: string | null;
  sort_key: string;
  done: number;
  tag_ids: string;
  checklist: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Same columns for the tag and the list table. */
interface NamedRow {
  id: string;
  name: string;
  color: string;
  sort_key: string;
  updated_at: string;
  deleted_at: string | null;
}

function rowToTodo(row: TodoRow): Todo {
  return TodoSchema.parse({
    id: row.id,
    listId: row.list_id,
    title: row.title,
    notes: row.notes,
    date: row.date,
    sortKey: row.sort_key,
    done: row.done === 1,
    tagIds: JSON.parse(row.tag_ids),
    checklist: JSON.parse(row.checklist),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  });
}

interface TemplateRow {
  id: string;
  name: string;
  items: string;
  sort_key: string;
  updated_at: string;
  deleted_at: string | null;
}

function rowToTemplate(row: TemplateRow): ChecklistTemplate {
  return ChecklistTemplateSchema.parse({
    id: row.id,
    name: row.name,
    items: JSON.parse(row.items),
    sortKey: row.sort_key,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  });
}

interface ShareRow {
  id: string;
  list_id: string;
  role: string;
  owner_name: string | null;
  updated_at: string;
  deleted_at: string | null;
}

function rowToShare(row: ShareRow): ListShare {
  return ListShareSchema.parse({
    id: row.id,
    listId: row.list_id,
    role: row.role,
    ownerName: row.owner_name,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  });
}

function rowToNamed(row: NamedRow) {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    sortKey: row.sort_key,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

async function migrate(db: SQLiteDBConnection): Promise<void> {
  const res = await db.query('PRAGMA user_version;');
  const current = Number(res.values?.[0]?.user_version ?? 0);
  for (let version = current; version < MIGRATIONS.length; version++) {
    await db.execute(`${MIGRATIONS[version]}\nPRAGMA user_version = ${version + 1};`);
  }
}

/**
 * Opens the SQLite database. Native: a SQLite file. Web: jeep-sqlite (sql.js/WASM)
 * persisted to IndexedDB; on the web every write must be followed by saveToStore.
 */
export async function openSqliteRepository(): Promise<SqliteRepository> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  const isWeb = Capacitor.getPlatform() === 'web';

  if (isWeb) {
    const { defineCustomElements } = await import('jeep-sqlite/loader');
    await defineCustomElements(window);
    if (!document.querySelector('jeep-sqlite')) {
      const el = document.createElement('jeep-sqlite');
      // Where sql-wasm.wasm lives; jeep-sqlite defaults to /assets, which misses a base path.
      el.setAttribute('wasmpath', `${import.meta.env.BASE_URL}assets`);
      document.body.appendChild(el);
    }
    await customElements.whenDefined('jeep-sqlite');
    await sqlite.initWebStore();
  }

  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const exists = (await sqlite.isConnection(DB_NAME, false)).result;
  const db =
    consistent && exists
      ? await sqlite.retrieveConnection(DB_NAME, false)
      : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await db.open();
  await migrate(db);

  const persist = isWeb ? () => sqlite.saveToStore(DB_NAME) : async () => {};
  await persist();
  return new SqliteRepository(db, persist);
}

export class SqliteRepository implements OrganizerRepository {
  constructor(
    private readonly db: SQLiteDBConnection,
    private readonly persist: () => Promise<void>,
  ) {}

  async loadAll() {
    const todoRes = await this.db.query('SELECT * FROM todo;');
    const tagRes = await this.db.query('SELECT * FROM tag;');
    const listRes = await this.db.query('SELECT * FROM list;');
    const templateRes = await this.db.query('SELECT * FROM template;');
    const shareRes = await this.db.query('SELECT * FROM share;');
    return {
      todos: ((todoRes.values ?? []) as TodoRow[]).map(rowToTodo),
      tags: ((tagRes.values ?? []) as NamedRow[]).map((r): Tag => TagSchema.parse(rowToNamed(r))),
      lists: ((listRes.values ?? []) as NamedRow[]).map(
        (r): TodoList => TodoListSchema.parse(rowToNamed(r)),
      ),
      templates: ((templateRes.values ?? []) as TemplateRow[]).map(rowToTemplate),
      shares: ((shareRes.values ?? []) as ShareRow[]).map(rowToShare),
    };
  }

  async upsertTodo(todo: Todo) {
    await this.writeTodo(todo);
    await this.persist();
  }

  async upsertTemplate(template: ChecklistTemplate) {
    await this.writeTemplate(template);
    await this.persist();
  }

  async upsertShare(share: ListShare) {
    await this.writeShare(share);
    await this.persist();
  }

  async purgeList(listId: string) {
    await this.db.beginTransaction();
    try {
      await this.db.run('DELETE FROM todo WHERE list_id = ?;', [listId], false);
      await this.db.run('DELETE FROM list WHERE id = ?;', [listId], false);
      await this.db.commitTransaction();
    } catch (e) {
      await this.db.rollbackTransaction();
      throw e;
    }
    await this.persist();
  }

  async upsertMany(records: StoredRecords) {
    await this.db.beginTransaction();
    try {
      for (const todo of records.todos) await this.writeTodo(todo, false);
      for (const tag of records.tags) await this.writeNamed('tag', tag, false);
      for (const list of records.lists) await this.writeNamed('list', list, false);
      for (const template of records.templates) await this.writeTemplate(template, false);
      for (const share of records.shares) await this.writeShare(share, false);
      await this.db.commitTransaction();
    } catch (e) {
      await this.db.rollbackTransaction();
      throw e;
    }
    await this.persist();
  }

  private async writeTodo(todo: Todo, transaction = true) {
    await this.db.run(
      `INSERT INTO todo (id, list_id, title, notes, date, sort_key, done, tag_ids, checklist, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         list_id = excluded.list_id, title = excluded.title, notes = excluded.notes, date = excluded.date,
         sort_key = excluded.sort_key, done = excluded.done, tag_ids = excluded.tag_ids,
         checklist = excluded.checklist,
         created_at = excluded.created_at, updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at;`,
      [
        todo.id,
        todo.listId,
        todo.title,
        todo.notes,
        todo.date,
        todo.sortKey,
        todo.done ? 1 : 0,
        JSON.stringify(todo.tagIds),
        JSON.stringify(todo.checklist),
        todo.createdAt,
        todo.updatedAt,
        todo.deletedAt,
      ],
      transaction,
    );
  }

  upsertTag(tag: Tag) {
    return this.upsertNamed('tag', tag);
  }

  upsertList(list: TodoList) {
    return this.upsertNamed('list', list);
  }

  private async upsertNamed(table: 'tag' | 'list', item: Tag | TodoList) {
    await this.writeNamed(table, item);
    await this.persist();
  }

  private async writeNamed(table: 'tag' | 'list', item: Tag | TodoList, transaction = true) {
    await this.db.run(
      `INSERT INTO ${table} (id, name, color, sort_key, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, color = excluded.color, sort_key = excluded.sort_key,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at;`,
      [item.id, item.name, item.color, item.sortKey, item.updatedAt, item.deletedAt],
      transaction,
    );
  }

  private async writeTemplate(template: ChecklistTemplate, transaction = true) {
    await this.db.run(
      `INSERT INTO template (id, name, items, sort_key, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, items = excluded.items, sort_key = excluded.sort_key,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at;`,
      [
        template.id,
        template.name,
        JSON.stringify(template.items),
        template.sortKey,
        template.updatedAt,
        template.deletedAt,
      ],
      transaction,
    );
  }

  private async writeShare(share: ListShare, transaction = true) {
    await this.db.run(
      `INSERT INTO share (id, list_id, role, owner_name, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         list_id = excluded.list_id, role = excluded.role, owner_name = excluded.owner_name,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at;`,
      [share.id, share.listId, share.role, share.ownerName, share.updatedAt, share.deletedAt],
      transaction,
    );
  }
}
