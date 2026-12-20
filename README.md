# MyOrganizer

Personal organizer: todos as cards, tags (Arbeit / Privat / custom), drag & drop,
week view (this week + 2), backlog for undated todos, open todos roll over to today.

**Web app:** https://maierhjakob.github.io/my-organizer/ (on an iPhone: Safari → Share → "Add to
Home Screen", see [Web (GitHub Pages)](#web-github-pages)).

Stack: Capacitor · React · Ionic React · Vite · zustand · SQLite (`@capacitor-community/sqlite`,
web via `jeep-sqlite`) · date-fns · zod · i18next · Vitest · Biome.

## Commands

|                             |                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`               | dev server                                                                                  |
| `npm test`                  | unit tests                                                                                  |
| `npm run lint` / `lint:fix` | Biome                                                                                       |
| `npm run typecheck`         | TypeScript                                                                                  |
| `npm run build`             | production web build                                                                        |
| `npm run cap:sync`          | build + sync to native projects (add them first: `npx cap add ios` / `npx cap add android`) |

## Architecture

```
src/
  domain/   pure logic: types (zod), weeks, rollover, ordering (fractional index), board grouping
  data/     OrganizerRepository interface, SQLite implementation + migrations, in-memory (tests)
  store/    zustand store (optimistic updates → repository), React context
  features/
    board/  BoardPage (wide: 3 week columns + backlog side by side; narrow: stacked), Column, drag & drop
            (dragModel.ts = pure, tested column logic; useBoardDnd.ts = dnd-kit wiring)
    todo/   TodoCard, SortableTodoCard, TodoEditModal, QuickAdd
    lists/  ListSwitcher (pill tabs), useSortedLists
    tags/   TagChip, TagFilter
    settings/ SettingsModal (lists + tags), NamedItemEditor
  components/ Sheet (bottom sheet on phones, centred card on desktop)
  hooks/    useToday (updates at midnight / on resume), useDateFormat
  i18n/     de / en
```

- **Local first**: SQLite is the source of truth; the app works fully offline.
- **Sync-ready**: client-generated UUID v7 ids, `updatedAt` on every record, soft deletes
  (`deletedAt` tombstones), tags stored on the todo row. Planned: Google Drive `appDataFolder`
  sync with one file per device and last-write-wins merge.
- **Rollover** is computed at render time (`domain/rollover.ts`), never written back.
- **Ordering** uses fractional-indexing keys; compare them as plain strings, never `localeCompare`.

## Design

Calm and warm: cream
background, navy text, serif headings (Source Serif 4) with DM Sans, white cards with large radii
and soft shadows, pill controls, bottom sheets and a floating bottom bar on phones. Tokens live at
the top of `src/theme/app.css` (incl. dark mode); fonts are bundled via `@fontsource-variable`
(no Google Fonts requests). The active list's colour is the accent (`--accent` on `:root`).
Ionic runs in `ios` mode everywhere; most controls are plain elements styled by the app.

## Usage notes

- Lists (Arbeit / Privat / own) are strictly separate: each todo belongs to exactly one list,
  switched via the pill tabs (header on desktop, floating bottom bar on phones). Tags are optional
  labels within lists. Both are managed under ⚙ "Listen & Tags".

- One column per week (this week + 2) plus the backlog. Every card shows its date.
- Default order is by date: new todos and edited dates are inserted by date (`keyForDate`).
  Dragging only changes the position, not the date. Open overdue todos are pinned to the top of
  the current week.
- Dropping into another week keeps the weekday; from the backlog: today (current week) or Monday.
- Quick add creates a todo for today; it gets the tags of the active filter.
- `+` on a week opens the dialog for a new todo (today in the current week, otherwise Monday).
- Drag: mouse drag on desktop, long-press (~0.2 s) on touch devices.
- The tag filter is remembered in `localStorage` (UI state only, not synced).

## Web (GitHub Pages)

Every push to `main` builds and deploys the web app to
https://maierhjakob.github.io/my-organizer/ (`.github/workflows/pages.yml`: lint, tests, build
with `BASE_PATH=/my-organizer/`). On an iPhone: open it in Safari → Share → "Add to Home Screen";
it then starts full-screen and works offline (`public/sw.js`). Data lives in the browser
(IndexedDB) of that device. Drive sync needs the repository variable `VITE_GOOGLE_CLIENT_ID` (Settings → Secrets and
variables → Actions → Variables) and, in that OAuth web client, the authorized redirect URI
`https://maierhjakob.github.io/my-organizer/` (see the setup below).

## Android

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug   # → app/build/outputs/apk/debug/app-debug.apk
```

### Home screen widget "Diese Woche"

Native code in `android/app/src/main/java/at/jakob/myorganizer/widget/`:

- `TodoWidgetProvider` draws the widget (`res/layout/widget_todos.xml`, `widget_row.xml`): open todos
  of the current week of one list, overdue first. Tap the list name → next list; circle → done;
  todo → opens it in the app (`myorganizer://todo/<id>`); "+" → new todo (`myorganizer://new?list=…`).
- `WidgetBridgePlugin` (registered in `MainActivity`) is the bridge to `src/platform/widgetSync.ts`:
  the app pushes a JSON snapshot (`widgetSnapshot.ts`) after every change and on resume; ticks made
  in the widget are queued in SharedPreferences and applied by the app on its next start/resume.
- The widget filters to "this week" with the device date itself, so it stays correct across
  midnight; it refreshes at least every 30 minutes.

## Google Drive sync

No own backend: every device writes **one file** (`device-<id>.json`, all records incl. deletions)
into the hidden **app data folder** of the user's Google Drive and reads the other devices' files.
Per record the newer `updatedAt` wins (`src/sync/merge.ts`). Only the scope `drive.appdata` is
requested – the app cannot see any other Drive files, and Google classifies it as non-sensitive.

- `src/sync/syncEngine.ts` – one run: merge changed device files, upload own file if changed.
- `src/sync/driveProvider.ts` – Drive REST v3 via `fetch`; `googleAuth.ts` – sign-in per platform.
- `src/sync/syncController.ts` – when: 3 s after a local edit, on resume/visibility, every 5 min.
- Android: `android/.../sync/GoogleAuthPlugin.java` (Play services `AuthorizationClient`).
- Web: full-page redirect to Google and back (`src/sync/webOAuth.ts`, no popup, so it also works
  as an iPhone home screen app). Tokens last ~1 h (kept in `localStorage`); then a bar on the
  board offers "Sign in again".
- iOS: not implemented yet. Deletions older than 60 days are no longer uploaded.

### Shared lists

A list can be shared with other Google accounts (⚙ → Shared lists). Its records (the list and
its todos, incl. tombstones) are then synced through a normal Drive folder in the owner's Drive
instead of the private app folder; each device writes its own file there, like in the app
folder. Tags, templates and all other lists stay private.

- Sharing creates the folder (`MyOrganizer – <list>`, tagged with the list id in
  `appProperties`) and invites by email (Drive permission + Google's notification email with
  the invite link `…/my-organizer/?join=<folderId>`). Default lists move to a fresh id first,
  since `list-privat` etc. exist in every account.
- Joining (invite link, or pasting it under Shared lists) records a `share` row, which syncs
  privately, so all of the user's devices join. Leaving removes the list locally without
  tombstones; it stays for the others. Moving a todo out of a shared list deletes it there.
- Scope `drive.file` (non-sensitive): the app only sees files it created, in any account,
  once they are shared with the user. Code: `src/sync/syncAccount.ts`, `shareScope.ts`,
  `shareLinks.ts`, `driveProvider.ts` (`createDriveFolders`).
- While the OAuth consent screen is in "Testing", every person needs to be a test user.

### One-time setup (Google Cloud Console)

1. Create a project, enable the **Google Drive API**.
2. **OAuth consent screen**: External, add the scope `.../auth/drive.appdata`, add yourself
   as test user (in "Testing" mode tokens of test users expire after 7 days – publish the app
   to avoid that; `drive.appdata` needs no Google review).
3. **Credentials → OAuth client ID**:
   - _Android_: package `at.jakob.myorganizer` + SHA-1 of the signing key
     (debug: `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`;
     the release key needs its own client).
   - _Web application_: **authorized redirect URIs** exactly as the app's address, with the
     trailing slash: `http://localhost:5173/` and `https://maierhjakob.github.io/my-organizer/`.
     Put the client ID into `.env.local` as `VITE_GOOGLE_CLIENT_ID` (local) and into the
     repository variable of the same name (GitHub Pages).

## Gotchas

- `sql.js` is pinned to **1.11.0** (also via `overrides`): `jeep-sqlite` 2.8.0 bundles the
  sql.js 1.11.0 JS glue, and the WASM copied to `public/assets` (postinstall) must match it,
  otherwise the web build fails with a WebAssembly `LinkError`.
