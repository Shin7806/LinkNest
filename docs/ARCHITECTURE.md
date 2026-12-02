# How LinkNest is built

A static React and TypeScript app built with Vite. There is no backend. Modules ending in `.mjs` hold logic without any interface and are tested directly with Node.

## Data

One library is one record in IndexedDB (`linknest-library-v1`, store `library`, key `current`).

| Key | Holds |
| --- | --- |
| `current` | The library |
| `recovery` | The library as it was before the last import, restore or "go back" |
| `damaged-<time>` | A record that could not be opened and was set aside |

- `src/types.ts` describes the shape. `validateLibrary` in `src/model.mjs` is the gate: every read, write, import and restore passes through it.
- The format is version 1. New fields are optional and omitted when empty, so old backups open unchanged and keep the same content hash for Drive comparison. An older release opens a newer backup but drops fields it doesn't know.
- A library stored under the earlier name, Framekeep, is copied over the first time the app opens. The original is left in place.
- `updateLibrary` in `src/storage.mjs` reads the newest record and applies a change function in a single transaction. Pass functions to `commit`, never a finished library, so edits from other tabs are kept.
- After a save, `libraryChannel` tells other tabs to re-read. Hidden tabs wait until they are shown.
- Three times are kept apart on a video: `startAt` (from the pasted link), `progress` (last position) and `moments` (marked by the user).
- The queue, YouTube key, theme hint and Google grant are in `localStorage` and are not part of the library.

## Modules

| File | Responsibility |
| --- | --- |
| `model.mjs` | Recognizing links, adding, folders, validation |
| `annotations.mjs` | Tags, moments, watch status, trash |
| `library-search.mjs` | The one definition of matching, filtering and sorting |
| `transfer.mjs` | Merge, bookmark and CSV import, bookmark export, backup health |
| `storage.mjs` | IndexedDB and tab updates |
| `providers.mjs` | Official embed addresses and public metadata |
| `drive.mjs`, `sync.mjs` | Google sign-in, Drive folders, manual backup |
| `insights.mjs` | What to continue watching |
| `brand.mjs` | The product name and description |
| `paths.ts` | Base path, routes and quick save |
| `App.tsx` | State, navigation and the main page |
| `Player.tsx`, `VideoNotes.tsx` | Playback and the notes panel |

The player, settings, dialogs, search and HLS support load separately from the main page.

## Routes

`/` is the landing page and `/library` the app, with `?view=` for a folder, tag or saved view. `/library/settings?tab=` opens settings. `scripts/build-route-pages.mjs` writes an HTML file for each so a static host can serve them directly. Build every address with `appPath()` so subpath hosting keeps working.

Quick save opens `/library#add=<link>`. The part after `#` is not sent to the server, and it is removed from the address as soon as it is read. Nothing is saved until the user confirms.

## Offline

`public/sw.js` stores the app's own files on the first visit. The build fills in the list and a release name, and an older release is removed when a new one takes over. Pages are fetched from the network first, so releases arrive immediately. It never stores library data, thumbnails or video.
