# LinkNest media

Pictures and motion of the real app, ready for a case study, post or presentation. The person shown is invented. The films are real and openly licensed, so keep the credit in [NOTICE.md](../NOTICE.md) when you use them.

## `motion/`

Silent, 1920 × 1080, 60 frames a second.

| File | Shows |
| --- | --- |
| `overview.mp4` | The whole story with titles, about 35 seconds |
| `save.mp4` | Pasting a link, adding a tag and saving |
| `mark.mp4` | Marking a moment, naming it and jumping to another |
| `search.mp4` | Finding a video by a word in a moment |
| `logo.mp4` | The logo landing and the name opening |

`save`, `mark` and `search` loop. Every clip has a `-poster.webp` still for the moment before it loads. All but the overview also have a `.webp` that moves anywhere an image works, such as a README.

```html
<video src="mark.mp4" poster="mark-poster.webp" autoplay muted loop playsinline></video>
```

## `images/`

2400 × 1500 WebP.

- **Whole screen:** `library-dark`, `library-light`, `player`, `phone`
- **Close up:** `library-close`, `folder-and-tags`, `video-cards`, `player-notes`, `player-timeline`, `player-queue`, `search`, `search-moment`, `save`, `filters`, `backup`, `quick-save`
- **Link preview:** `social.png`, 1280 × 640

## `logo/`

The app icon with transparent rounded corners, as WebP and PNG at 1024 × 1024. It was enlarged from artwork about 350 pixels wide, so replace it if a larger original turns up.

Amber `#d78b45`, cream `#f7ecdb`, ink `#100f0e`. The name is set in Instrument Sans: **Link** regular, **Nest** bold.

## `source/`

How it was made. It opens the built app in Chrome and films it one frame at a time with real clicks and typing.

```sh
npm ci && npm run build          # in the repository root
cd media/source && npm ci
npm run images                   # or: node images.mjs player search
npm run motion                   # or: node motion.mjs mark --draft
```

Needs Chrome, ffmpeg and a connection, because thumbnails and the trailer load from their real sources. Change what is shown in `images.mjs` and `motion.mjs`.
