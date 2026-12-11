# Moving from the ImprovedTube personal build to Focus for YouTube

Both can be installed at once without conflict (separate extensions), but running both on the same YouTube tab at
the same time will fight over the same settings (theater mode, hidden buttons, etc). Use a separate Brave profile
to compare them side by side; switch your main profile over once you're satisfied.

## Steps

1. **Back up your current settings.** In the ImprovedTube personal build's menu: Settings → Backup & Reset →
   Export settings. Keep the file.
2. **Install Focus for YouTube**, following `TESTING.md` / the extensions-page instructions for an unpacked
   extension (or the packaged `.xpi`/Chrome Web Store listing, if you've published one).
3. **Import that same backup** into Focus for YouTube's Backup tab. It reads ImprovedTube's backup file format
   directly — see `src/options/index.js`. Settings Focus for YouTube doesn't have (the ones in `FEATURES.md` that
   turned out to do nothing, plus everything outside your original 45) are skipped; it reports how many it kept.
4. **Check the two new settings** (Live chat scrolls with the video; My browser uses Auto Dark Mode for websites) —
   they aren't in an ImprovedTube backup, so set them directly on the Layout tab if you want them.
5. **Disable (don't yet remove) the ImprovedTube personal build.** Use Focus for YouTube for a while.
6. **Once satisfied**, remove the ImprovedTube personal build. Keep the backup file and the
   `focus-for-youtube-source` project zip somewhere safe.

If something in Focus for YouTube doesn't match the old build, re-enable ImprovedTube, compare the two, and report
it the same way as during testing (what page, what you expected, a screenshot) — see `UPDATING.md`.
