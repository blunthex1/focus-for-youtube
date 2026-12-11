# Focus for YouTube: roadmap

Current version: 1.8.8. Items 1-7 below were built in 1.8.0.

## From the 1.6.15 / 1.7.0 list (done)
- Block / Badge only per imported list (1.7.0)
- Optional learned words in the backup (1.7.0)

## Built in 1.8.0
1. **Error log**, covering the AI Filter and the whole extension.
   - Keeps the last ~20 errors (time, page type, message) and shows them in a Diagnostics box on the Backup tab.
   - Meant to catch the rare blank YouTube page without needing the F12 console. Only the extension's own errors show.
2. **Undo after blocking**, for AI blocking and normal (Blocked channels) blocking.
   - Small box in a page corner for ~8 s: "Blocked X. Undo". Works in hide and blur mode.
   - Restores the channel to the list it was on before (review, allowed, or none). Imported-list-only channels offer "Always allow" instead.
3. **Keyword hit counters**: how many videos each keyword has hidden, to find dead keywords.
4. **Bulk actions** for the Possibly AI review list and for the Blocked / AI channel lists (select several, or all: block as AI, dismiss, remove).
5. **Export AI channels as a plain text list** (same format the import reads). Either a separate button or an opt-in item in the exported save; decide when building.
6. **Hide the side video bar on video pages** (the recommended / up next list beside the video).
7. **Hide Members-only and premiere videos** in the feeds.

## Ideas not chosen yet
- Default playback speed; hide Comments; hide watched videos; per-channel volume; keyboard shortcuts.
- Split run-together `@handles` into words for imports.
- Firefox builds (after Brave testing is done), including Leveler for Twitch and Kick.
- Limit the import link to GitHub.
- Hashed learned-word storage (only if the learned-word count becomes a storage problem; cap is now 100,000, about 2 MB).
- Count each video once ever for learned words (small effect, not planned).

## Open
- Blank YouTube page that appears rarely and goes away on refresh: waiting for the F12 console errors.
