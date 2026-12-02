# Contributing

Needs Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Run `npm run check` before opening a pull request. It runs the unit, component and browser tests and the production build. The browser test needs Chrome; set `CHROME_PATH` if it is somewhere unusual.

## Good to know

- **Data comes first.** A change must never make an existing library unreadable. Saved fields are listed one by one in `validateLibrary` in `src/model.mjs`, and anything not listed there is dropped. Add a new field to the types, the validator and a round-trip test together, and leave it out when empty so older backups keep matching.
- **Nothing is required.** Saving and watching must work without an account, API key or Google setup.
- **Providers.** Use official embeds only. Don't scrape pages or extract streams.
- **Styles.** Colors come from `src/styles/tokens.css`, and the contrast test checks them. Glass (`.glass`) is only for things that float above scrolling content.
- **Component tests** run in JSDOM. They can't prove that a provider plays, so try playback changes in a browser.
- Use public or made-up videos in tests, screenshots and issues.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the structure.

## Releasing

1. Update the version in `package.json` with `npm version <version> --no-git-tag-version`, and add the changes to `CHANGELOG.md`.
2. Run `npm run check`, then try saving, playing and restoring a backup in a browser.
3. Merge to `main` and wait for CI.
4. Tag it: `git tag v1.2.3` then `git push origin v1.2.3`. The release page is written from the changelog.

The site updates by itself when `main` changes.
