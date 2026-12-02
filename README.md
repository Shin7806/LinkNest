<p align="center"><img src="media/logo/linknest-icon-1024.webp" width="112" alt=""></p>

<h1 align="center">LinkNest</h1>

<p align="center">A private library for video links, and the moments in them worth returning to.<br>Runs in your browser. No account, no server, no tracking.</p>

<p align="center"><a href="https://the-linknest.vercel.app"><b>Open LinkNest</b></a></p>

<p align="center">
  <a href="https://github.com/Shin7806/LinkNest/actions/workflows/ci.yml"><img src="https://github.com/Shin7806/LinkNest/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-d78b45" alt="MIT license"></a>
</p>

![The LinkNest library with videos to resume, folders, tags and covers](media/images/library-dark.webp)

## Mark the part that matters

Press one button while you watch and say what happens there. The moment stays on the timeline, next to your note and tags.

![Marking a moment in a video and naming it](media/motion/mark.webp)

## Search what you wrote

One search covers titles, makers, notes, tags and moments, and opens the video at the second that matched.

![Searching for "dusk" and opening the video at that moment](media/motion/search.webp)

## Save it and carry on

Paste a link anywhere on the page, drop it on a folder, use the bookmark button from any site, or share from an Android phone once installed. Titles and covers fill themselves in, and a start time in the link is kept.

![Pasting a link, adding a tag and saving it](media/motion/save.webp)

## And the rest

| | |
| --- | --- |
| ![Filtering by watch status, source and tag](media/images/filters.webp) | ![The up next list beside the player](media/images/player-queue.webp) |
| **Filters you can keep.** Combine watch status, source and tag, then save it as a view. | **A queue that remembers.** Reorder it, and let the next video start by itself. |
| ![Backup and import settings](media/images/backup.webp) | ![Home, player and menu on a phone](media/images/phone.webp) |
| **Yours to take.** Download a backup, merge one in, import bookmarks or CSV, or save a copy to your own Google Drive. | **Works on a phone.** Install it from the browser and browse your library offline. |

Also: nested folders, favorites, custom covers, bulk actions, light and dark themes, keyboard shortcuts, and a trash that keeps removed videos for 30 days.

## What plays where

Videos always play from their original source. LinkNest never downloads or rehosts them.

| Source | Plays in LinkNest | Remembers progress | Moments | Plays next automatically |
| --- | --- | --- | --- | --- |
| YouTube | Yes | Yes | Mark and jump | Yes |
| Direct video files and HLS streams | Yes, if the browser supports the format and the server allows it | Yes | Mark and jump | Yes |
| Vimeo | Yes | No | Type a time, jump | No |
| Google Drive | Yes, with access to the file | No | Type a time | No |
| Instagram, TikTok, X | Public posts, through the provider's own embed | No | Type a time | No |
| Dailymotion, Facebook, other pages | Opens the original | No | Type a time | No |

Private, removed, region-blocked or embed-disabled videos show a fallback with a link to the original. Your saved details stay.

## Where your data lives

Your library is stored in this browser's IndexedDB, for this web address only.

- Another browser, another device or a different address starts empty. **Download a backup before changing the address you host it at**, then import it at the new one.
- Anyone who uses the same browser profile can open the library. Clearing site data deletes it.
- The app shell works offline, so you can browse and search your library without a connection. Videos themselves need one.
- Backups contain your links, notes and images. They never contain Google access.

Local-first does not mean no network requests. LinkNest asks YouTube, Vimeo and TikTok for a video's title and thumbnail when you add it, loads thumbnails from the provider, and loads the provider's player when you press play. Those services see a normal request from your browser. The X embed runs X's script in the page, and only after you open an X post.

A content security policy limits which sites can run scripts: YouTube, Google sign-in and X.

### Limits

10,000 videos, 1,000 folders and 28 MB of library data including custom images. The trash holds 500 videos.

## Run it

Needs Node.js 22 or newer.

```sh
npm ci
npm run dev        # http://127.0.0.1:5173
npm test           # unit and component tests
npm run test:browser   # the built site in real Chrome
npm run build      # static files in dist/
npm run preview    # serve the build at http://127.0.0.1:4173
```

`localhost` and `127.0.0.1` count as different addresses, so each has its own library.

## Host it

`dist/` is a static site and works on any static host. Direct links such as `/library/settings` are generated as real files.

**At the root of a domain:** run `npm run build` and upload `dist/`.

**On Vercel:** import the repository and deploy. [vercel.json](vercel.json) has the settings.

**Under a path, such as GitHub Pages for a repository:** set the base path when building.

```sh
BASE_PATH=/your-repository/ npm run build
```

Set `SITE_URL` to the full address as well if you want pictures in link previews.

[the-linknest.vercel.app](https://the-linknest.vercel.app) is deployed from `main` on every push.

## Google Drive (optional)

Only needed for Drive backup or importing Drive folders.

1. Create a Google Cloud project and enable the Google Drive API.
2. Configure the consent screen. While it is in testing, add your account as a test user.
3. Create an OAuth client of type **Web application** and add your exact site address to its authorized JavaScript origins.
4. In LinkNest, open **Settings → Google Drive → Manage** and paste the client ID.

Backups use `drive.appdata`, a private folder only this app can see. Folder browsing uses `drive.readonly`, which Google treats as a restricted scope: offering a shared client ID to the public requires Google's verification. A client secret is never needed and must not be added to this project.

Backups are manual. Connecting does not upload anything, and replacing an existing backup or your library always asks first. Google access lasts about an hour. The short-lived token is kept in this browser's storage until it expires or you disconnect, and is checked for expiry before use. No refresh token is stored.

YouTube playlist import needs your own YouTube Data API key, which is stored only in this browser.

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the code fits together, and [SECURITY.md](SECURITY.md) says how to report a security problem. Pictures and clips for reuse are in [media](media/README.md).

## License

[MIT](LICENSE). The films in the pictures are by the Blender Foundation, under Creative Commons Attribution: see [NOTICE.md](NOTICE.md).

LinkNest is an independent project, not connected to other apps or extensions with the same name.
