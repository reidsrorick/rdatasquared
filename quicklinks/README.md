# Quick Links Hub

A private, installable (PWA) hub for all your links. Plain HTML, CSS and JavaScript. There is no build step, no server and no account. **It works by simply double-clicking `index.html`** (no localhost needed), and the same files work when hosted.

- **Private by design.** Your links are stored in your browser's `localStorage` and are never uploaded. Anyone who opens the hosted page sees only the starter links in `data/default-links.js`, then builds their own.
- **Bring your own file.** Import a JSON file (or a browser bookmarks export) and the browser remembers it from then on.
- **Back up any time.** Export downloads everything as JSON.
- **Works offline** and installs like an app on desktop, Android and iOS.
- Styled to match [rdatasquared.com](https://www.rdatasquared.com) (black and amber, light and dark).

## Features

| | |
|---|---|
| Add / edit / delete | Single link form, or **Paste many** (one per line: `https://…`, `Title \| https://…`, or Markdown `[Title](https://…)`). Duplicate URLs are flagged. Delete has Undo. |
| Import | JSON (this app's format, the older Quick Links Hub export, or a bare array) and **browser bookmarks HTML** (folders become categories). Choose **Merge** (dedupes by URL) or **Replace**, with Undo. You can also drag a file anywhere on the page. |
| Export | One click downloads `quick-links-YYYY-MM-DD.json`. A dot and a banner remind you after several unsaved changes. |
| Manage groups | **Groups** button in the header (or the dashed *Manage groups* chip): add, rename, recolour, reorder, remove a group (keep its links) or delete it with its links. **Start from scratch** empties the page; **Reset to starter links** restores the defaults. Everything has Undo. |
| Organise | Groups (as above, with sort A→Z, Z→A, most or fewest links, and drag handles), tags, favorites (drag the favorite tiles to order them), drag-and-drop reordering of cards (also drag a card onto another category), sort (manual, A→Z, newest, most opened). |
| Find | Instant search across title, URL, description, tags and notes. Press `/` or `Ctrl/Cmd+K` to focus it and `Enter` to open the first match. Filters for Favorites, Recent and Most used. |
| Views | Card grid or compact list, grouped or flat, collapsible sections, light/dark/system theme. |
| Save from anywhere | *(hosted copy only)* Settings → **Save from any page** gives you a bookmarklet. When the app is installed on Android, the system **Share** sheet can send pages to it. |
| Privacy | Site icons are **off** by default, because fetching them tells a third party which sites you save. You can turn them on in Settings. |

Keyboard: `/` search · `N` new link · `Esc` clear search · `Esc` closes dialogs.

## Open it locally

Just double-click `index.html`. The app uses plain `<script>` tags and makes no network requests of its own, so it runs straight from disk. Keep the whole folder together (`css/`, `js/`, `data/`, `icons/` next to `index.html`).

Local-file notes:
- Your links are saved in that browser's `localStorage`. Chrome and Edge share it across all local files; Firefox keeps it per file path. Either way, **export a backup** now and then.
- Installing as a PWA, offline caching and the share target need the hosted (https) copy. Everything else works the same.

## Publish (GitHub Pages)

Every path in the app is relative, so it works in any folder or sub-path. For the `rdatasquared` site, copy the contents of this project into the repo's `quicklinks/` folder (replacing `place.txt`), commit and push. It will be served at `https://www.rdatasquared.com/quicklinks/`. For a standalone repo instead: push to GitHub, then **Settings → Pages → Deploy from a branch**, pick the branch and `/ (root)`.

Once hosted, use your browser's **Install app** button (icon in the header, or the address bar) to install it. After you push a change, the cached copy updates on the next reload or two.

## Your links vs. the default links

- `data/default-links.js` is the **default** list that every new visitor sees. It is JSON assigned to `window.QLH_DEFAULT_LINKS` (a `.js` file rather than `.json`, because a page opened from disk can't read a separate `.json` file). Edit the JSON inside and push to change the starter set.
- When someone adds, edits or imports a link, their personal copy is saved in **their** browser (`localStorage` key `qlh:data:v1`) and the default file stops mattering to them. Settings → **Reset to starter links** brings it back.
- To use your own links on a new device or browser: **Import** your exported JSON once.

> Because the data lives in the browser, clearing site data wipes it. Export a backup now and then. The app asks the browser to treat its storage as persistent and nudges you after a few unsaved changes.

### JSON format

```json
{
  "app": "quick-links-hub",
  "version": 1,
  "categories": [{ "name": "Work", "color": "#3e63dd" }],
  "links": [
    {
      "title": "GitHub",
      "url": "https://github.com",
      "description": "Code repositories",
      "notes": "",
      "category": "Work",
      "tags": ["code", "git"],
      "favorite": true
    }
  ]
}
```

Only `url` is required. `created`, `lastOpened` and `opens` (usage stats) are optional.

## Files

```
index.html            app shell, icon sprite, dialogs
css/styles.css        theme (tokens copied from rdatasquared.com)
js/app.js             rendering, filters, drag and drop, import/export, PWA hooks
js/dialogs.js         add/edit, import, categories, settings, toasts
js/store.js           localStorage data layer, parsers, merge/replace logic
js/util.js            helpers (URL normalising, DOM, etc.)
data/default-links.js default links (JSON inside a one-line wrapper)
sw.js                 offline cache (hosted only)
manifest.webmanifest  PWA manifest (install, share target)
icons/                app icons
```

## Notes

- Only `http(s)`, `mailto` and `tel` links are accepted. `javascript:` and `data:` URLs are rejected on add and import.
- iPhone/iPad: Safari → Share → **Add to Home Screen**. iOS may clear storage for sites you haven't opened in a while (the home-screen app is safer), so keep an export handy.
