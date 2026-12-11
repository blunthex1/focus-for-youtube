# Design: Focus for YouTube (rewrite of the ImprovedTube personal build)

Status: **in progress, not released.** The ImprovedTube personal build stays in use until this covers everything
in `FEATURES.md` and has been tested side by side in a separate Brave profile.

## Goals

- Only what's actually used: the 45 settings in `FEATURES.md`, plus AI Filter and Sponsor Skip.
- Same setting names as ImprovedTube, so settings backups keep working and ImprovedTube's community fixes can be
  ported 1:1 (`upstream-map.json` says where each setting lives in ImprovedTube).
- Brave/Chrome first. Firefox is synced afterwards, only once a change is fully tested.

## Decisions, and the problem each one avoids

| Decision | Problem it avoids (from the ImprovedTube personal build) |
| --- | --- |
| **Layout is CSS-first.** Every visual setting is a CSS rule keyed on an attribute on `<html>`, set at `document_start` from the saved settings. | ImprovedTube switched layout on *after* the page drew (clicking the theater button, then resizing), causing the flashing fixed in items 38-40. |
| **Theater mode from YouTube's own `wide=1` cookie**, kept set while Force Theater Mode is on; clicking the button is only a fallback. | The theater switch happening in view, worst on the first video (item 40). |
| **Page-world code is loaded with the manifest's `"world": "MAIN"`**, not `<script>` tags pointing at extension files. No web-accessible resources at all. | Brave's "Unsafe attempt to load URL chrome-extension://…" errors (items 34) and pages reading the extension ID from script tags. |
| **Content scripts run in the main frame only** (plus `/embed/` where a feature needs it). | ImprovedTube ran in every frame, including YouTube's hidden helper frames (item 34). |
| **Every feature is opt-in with an explicit value.** No "on unless switched off". | Removed features switching themselves back on when their setting went missing (item 30). |
| **One shared page watcher (MutationObserver) that hands each feature only the elements that changed.** | The AI Filter re-reading every card on every page change (item 33: 780 ms to 90 ms per 10 s). |
| **All YouTube-specific details (element names, YouTube's internal functions) in one file: `src/youtube/dom.js`.** | Hunting through many files when YouTube renames something; this is where ImprovedTube fixes get ported. |
| **Settings are written by the background script only, one change at a time.** | Two pages saving at once overwriting each other (item 21). |
| **Network: none, except Sponsor Skip's private 4-character lookup from the background script.** | Brave blocking cross-site requests from page context (item 32); no developer pings or hidden frames (items 1, 2). |
| **Every feature ships with a test** in `tests/`, run against mock YouTube pages. | Bugs only found in real use (e.g. item 29: a call into deleted code on every video page). |

Exception: **AI Filter** (`src/aifilter/`) and **Sponsor Skip** (`src/sponsor/`) were brought over as tested,
self-contained units from the personal build, so the AI Filter keeps its own YouTube details file
(`src/aifilter/core/youtube.js`) rather than using `src/youtube/dom.js`.

## How the parts talk

```
background.js            settings writes (serialized), Sponsor Skip lookup
content/early.js         document_start, isolated world: reads settings, sets <html> attributes, theater cookie,
                         layout gate (hide until final layout), forwards settings to the page script
content/features/*.js    isolated world: DOM features that need code (AI Filter, channel tab, …)
page/main.js             MAIN world: features that need YouTube's player API (quality, autoplay switch, …)
styles/*.css             all visual settings, keyed on <html it-…> attributes
youtube/dom.js           the only place that knows YouTube's element names and internal functions
```

Settings reach the page script as a JSON string in a `CustomEvent` (`it-settings`) dispatched by `early.js`; the page
script never touches extension APIs.

## Porting ImprovedTube fixes later

1. Download ImprovedTube from GitHub; compare with the previous download.
2. For each changed file, look up which of our settings use it in `upstream-map.json`; ignore the rest.
3. Port the fix (usually a selector in `youtube/dom.js` or a CSS rule) and run the tests.
ImprovedTube's license allows personal, non-commercial modification; `LICENSE-ImprovedTube` is kept with any code
derived from it, and ported pieces are credited in comments.
