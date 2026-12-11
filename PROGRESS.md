# Progress

## Session 1 (2026-10-05): foundation — done
- `FEATURES.md`: 45 settings to build (from the original settings list) + AI Filter + Sponsor Skip.
- `upstream-map.json`: where ImprovedTube implements each of them (for porting community fixes).
- `DESIGN.md`: architecture and the reasons behind it.
- Skeleton: `manifest.json` (MV3, page script via `"world": "MAIN"`, no web-accessible files, main frame only),
  `src/shared/settings.js` (ImprovedTube names, every setting opt-in; on/off settings are three-way so "not set"
  does nothing), `src/youtube/dom.js` (all YouTube details), `src/content/early.js` (attributes before first paint,
  page type, theater cookie, layout gate from items 38-40), `src/page/main.js` (theater-button fallback),
  `src/styles/ported.css` (54 ImprovedTube rules for exactly your values, credited), `tools/build.mjs`, `tests/run.mjs`.
- Tests: 18/18 pass.

## Working now (CSS, via ported.css + attributes)
Header hidden on video pages, hidden buttons (Ask, Clip, Download, Report, Save, Share, Thanks, Join, Purchase,
Subscribe, "…"), voice search button, AI summaries, Shorts on home/subscriptions/trending, live streams on
subscriptions, annotations, cards, "Includes paid promotion", pop-up ad, squared thumbnails, progress bar color,
transparent player background, side panels collapsed, Ambient lighting off, Force Theater + Fit to window.
(CSS rules are ported but only the layout ones have dedicated tests so far.)

## Session 2 (2026-10-05): CSS verified — done
- `tools/port-css.py`: permanent tool to (re)port ImprovedTube's CSS for our values. Fixed: selector lists were split
  on commas inside icon paths (path[d^="M7.5,12…"]), which broke the stylesheet so 42 rules were silently ignored.
  It now also drops fallbacks for browsers without :has(), and rules that need a setting we don't use.
- `tests/css-rules.mjs`: generated test for every ported rule (builds a matching element, compares style with the
  setting on/off; baseline styles so rules that "remove" something are detectable). Also checks the stylesheet parses
  completely. Result: 51 rules, 49 verified, 2 hover/focus-only; all 28 CSS settings verified.
- `early.js` now sets `it-pathname` (the Shorts rules need it).
- Found for the code list: side panels need `[it-panel-collapsed]` set on panels; the hidden header needs
  `it-search-focus` while the search box is focused.

## Session 3 (2026-10-05): all code features — done
- Player (MAIN world, `src/page/player.js`, `dubbing.js`): quality incl. playlist / fullscreen / background-tab,
  Super Resolution guard and closest-quality fallback; subtitles off (with fix #4's re-checks); auto-dubbing off
  (ImprovedTube's track logic ported unchanged); up next autoplay off (item 10).
- Page (isolated, `src/content/features.js`, one shared page watcher): dark theme (PREF cookie early, so no white
  flash), channel default tab, channel trailer autoplay off, day of week (kept current per video, unlike
  ImprovedTube), side panels collapse instead of close.
- Thumbnails per row as styling only (`src/styles/features.css`): no page watching, unlike ImprovedTube.
- Reverse playlist (`src/page/playlist.js`, items 11-13); the page can save only the Reverse button's state.
- Nothing to build (found while porting): loudness normalization (ImprovedTube only acts when it's OFF), the two
  theme colors (only used by the "Custom" theme), the header's it-search-focus (no ImprovedTube code sets it).
- Tests at this point: foundation 18/18, CSS 49/51 (2 hover-only), player 12/12, page features 18/18, playlist 8/8.

## Testing from here
At your request: only a build-and-load check after each step until the product is complete; then all test suites
run once on the finished product before anything is handed over.

## Session 4 (2026-10-05): AI Filter and Sponsor Skip — done
- Copied in as self-contained units: `src/aifilter/` (from the personal build's aif-src, with item 33's faster
  scanning and item 21's save queue) and `src/sponsor/` (with item 32's background lookup).
- `src/background.js` loads both background parts; manifest runs both content scripts in the main frame only;
  their styles are merged into styles.css; their settings pages build to `dist/options/`.
- Build-and-load check: AI Filter blurs an AI video and shows the home strip, Sponsor Skip's lookup and the AI
  Filter's save queue answer through the new background, both settings pages load, no errors.

## Session 5 (2026-10-05): settings page — done
- `src/options/` (toolbar popup + options page): tabs Layout, Player, Hide, Channels & playlists, AI Filter,
  Sponsor Skip, Backup. `spec.js` lists what's shown: settings done with ported styling are a single switch for the
  value that has styles (no choices that would silently do nothing); code features get their full choices;
  settings that work by switching something off are worded as what they do ("Hide YouTube's glow…").
- Backup: export/import in ImprovedTube's file format. Import only changes the settings in the file (like
  ImprovedTube), skips ImprovedTube settings this extension doesn't have, and sends the AI Filter's settings through
  its save queue. Checked with an ImprovedTube export: 47 imported, 55 skipped.
- AI Filter and Sponsor Skip pages shown in frames, matched to the page's colors and light/dark mode.

## Session 6 (2026-10-05): full test run on the finished product — all passing
- Foundation 18/18; CSS: stylesheet parses completely (103/103 rules), 49/51 ported rules verified (2 hover-only),
  all 28 styling settings verified; player 12/12; page features 18/18; reverse playlist 8/8.
- AI Filter, using the personal build's tests pointed at this extension: all 7 changing-page checks (item 33).
- Sponsor Skip: private lookup via the background (prefix only, no cookies/referrer), marks, Skip button,
  auto-skip, Undo, other videos' segments ignored.
- Settings page: an ImprovedTube export imports (47 settings, 55 ImprovedTube-only skipped); no errors.
- One test fixed (not the extension): the "stylesheet parses completely" check assumed which files are merged in;
  it now counts the rules actually in the built stylesheet.

## Session 7 (2026-10-06): fixes from the first real test (0.1.1)
Reported in Brave: not in theater mode, video not fitting its box, Errors page "This document requires
'TrustedHTML' assignment", progress bar not light blue.
- Cause: YouTube enforces Trusted Types in its page, which blocks innerHTML; the Reverse button's icon used it.
  It failed first when settings arrived, so theater fallback, quality, subtitles, dubbing and autoplay never ran.
  Fixed: icon built with createElementNS; every page-script feature wrapped in guard() so one failure can't stop
  the others.
- Theater fallback now waits for the player (up to 30 s) instead of 3 s.
- Missing port: ImprovedTube sends a window "resize" after changing the player size, so YouTube's player resizes
  the video. Now sent after theater switches on and when the player is ready.
- New test `tests/youtube-rules.mjs`: page enforcing Trusted Types + player arriving after 4 s. 0.1.0: 4 errors,
  no button, no theater; 0.1.1: none of those.
- Progress bar colour: not light blue in the ImprovedTube personal build either (YouTube's newer player design);
  left for later.

## Session 7 (2026-10-06): fixes from the first real test (0.1.0 -> 0.1.1)
- YouTube enforces Trusted Types in its page: the Reverse button's icon was set with innerHTML, which was blocked,
  and the error stopped theater mode, quality, subtitles, auto-dubbing and autoplay from running at all. Icon now
  built element by element; every page-script feature runs in its own guard so one failure can't stop the others.
- Theater fallback waits for the player (up to 30 s) instead of giving up after 3 s.
- The "window resized" signal ImprovedTube sends after changing the player size was missing (video didn't fit the
  player); now sent after theater switches on and when the player is ready.
- Quality "while in the background" now means the tab is actually hidden, not just unfocused: switching programs
  with the video on screen made it flash (quality reload).
- New test `tests/youtube-rules.mjs`: page enforces Trusted Types and the player arrives after 4 s. Old build:
  4 errors, no button, no theater; fixed: 0 errors, button, theater on.

## 0.1.2 (2026-10-06)
- First video after starting Brave stayed in the normal layout: on a cold load YouTube's theater button is on the
  page before it works, and the fallback clicked once, too early, then stopped. It now checks theater really switched
  on and clicks again (0.7 s apart) until it does, up to 30 s. Test: button ignores clicks for 1.5 s (0.1.1: 1 click,
  no theater; 0.1.2: 3 clicks, theater on).

## Session 8 (2026-10-06): 0.1.1 -> 0.1.2
- First video after starting Brave stayed in the normal layout: the theater button appears before YouTube wires it
  up, so the first click did nothing and wasn't retried. The fallback now checks theater really switched on and
  clicks again (every 0.7 s, up to 30 s). Test reproduces it: 0.1.1 one early click, theater off; fixed: on.
- Light-blue progress bar missing: tools/port-css.py dropped every selector with ":not([it-player-color…])", but
  ":not([it-player-color='default'])" is true for light_blue, and those were the rules that paint the bar. Now only
  dropped when the :not excludes our own value. Re-port: 57 rules (6 for the progress bar, +5 for other settings
  with the same pattern); 54 verified, 3 hover/::after-only.

## Session 9 (2026-10-06): fix list from testing 0.1.2 -> 0.1.3 (all done)
1. Reverse playlist button: now placed right after the last button in the playlist header's Repeat/Shuffle row
   (`playlistButtonRow` in dom.js); the old first spot (#playlist-action-menu) put it on its own line, half hidden.
2. Settings popup: fixed 390x580 when opened from the toolbar (`?popup`); header and tabs stay put, only the tab's
   content scrolls, tabs can't rewrap. The full-page options view is unchanged.
3. Sponsor Skip marks fully solid (were 0.85 opacity and looked muddy over the light-blue progress bar).
4. New: "Don't autoplay videos when opened" (`player_autoplay_disable`, ImprovedTube's "Force autoplay off"); not
   in playlists. While doing it: a click on ANOTHER page (e.g. the thumbnail you clicked) no longer counts as you
   starting the video, for this and for "Don't autoplay channel trailers" (only clicks/keys on the current page do).
- New check `tests/fixes-013.mjs` (8/8); main suites pass.

## Session 10 (2026-10-06): fix list from testing 0.1.3 -> 0.1.4 (all done)
1. Self-promotion mark near-black (#2d2400): reproduced exactly in a mock (rgb 46,46,0) with a dark z-index 999 layer
   inside the progress bar. The marks are now their own layer beside the bar, laid over it at the very top of the
   stack (z-index max), colours locked with !important, no filters/blending. On-screen pixel now rgb(255,255,0).
2. Autoplay off left a black player: pausing moved to the page script (`src/page/autoplay.js`) and goes through
   YouTube's player (`pauseVideo()`, as ImprovedTube); while held, YouTube's thumbnail cover stays visible until you
   press play. Channel-trailer autoplay moved there too (same mechanism).
- New check `tests/fixes-014.mjs` (6/6, reads the mark's colour from the screen); main suites pass.

## Session 11 (2026-10-06): 0.1.4 -> 0.1.5
- The near-black self-promotion mark was Chrome/Brave's "Auto Dark Mode for Web Contents" (brave://flags/#enable-
  force-dark, which the user keeps on): it darkens light BACKGROUND colours at paint time (DevTools still showed
  rgb(255,255,0)). Reproduced with --blink-settings=forceDarkModeEnabled=true: rgb(45,36,0), matching the user's
  #2d2400. color-scheme: only light on the element doesn't opt out (Chromium only honours it page-wide). Probe of
  drawing methods under auto dark: background/border/box-shadow/outline/gradient darkened; SVG, canvas, SVG images
  untouched. Marks are now drawn as one SVG (rects): rgb(255,255,0) with auto dark on and off.
- New check `tests/force-dark.mjs` (fixes-014 with auto dark mode on).
- Lesson for the future: anything light-coloured we draw on YouTube pages will be darkened for this user unless it's
  SVG/canvas.

## Session 12 (2026-10-06): 0.1.5 -> 0.1.6
- All 19 progress-bar colours (ImprovedTube's list): `ALL_VALUES` in tools/port-css.py ports every value's definition
  for player_color (the painting rules are shared); settings page has a colour picker. Checked: 19 distinct colours.
  Note: with auto dark mode, very light colours (white, yellow, lime) will be darkened (page styling, not a graphic).
- Live chat on live streams: pinned to the screen in YouTube's theater-mode "fixed panels" layout. The ImprovedTube
  build kept it beside the video, scrolling away (likely because it switches theater on by clicking after load, while
  this extension mostly has YouTube start in theater via the cookie). See 0.1.7.

## Session 13 (2026-10-06): 0.1.6 -> 0.1.7
- New switch "Live chat scrolls with the video" (`live_chat_scroll`, Layout tab; not an ImprovedTube setting). In the
  fixed-panels layout it measures what YouTube pinned (position: fixed) and places it at the same spot on the PAGE
  (position: absolute), so it stays beside the video and scrolls up with it. Measured, not hard-coded; re-measured on
  resize/navigation; the element's own inline values are saved and restored exactly (removing ours wiped YouTube's).
- New check `tests/live-chat.mjs` (6/6): on = beside the video, scrolls with it, survives a resize while scrolled;
  off = pinned as YouTube does.

## Session 14 (2026-10-06): 0.1.7 -> 0.1.8
- Live chat scrolls with the video: the area below the player (description, comments, related) now uses the full width
  (YouTube reserves the pinned chat's column with padding-right on #columns in [fixed-panels]; same rule as
  ImprovedTube's "hide live chat"), and the chat ends where the player ends so it doesn't overlap them. Height is
  computed in page positions so it's right when re-measured while scrolled. tests/live-chat.mjs 8/8.
- Progress bar colours measured on screen with auto dark mode on (`tests/colors-dark.mjs`): 17/19 unaffected; Yellow
  (#ffeb3b -> #382c00) and White (#ffffff -> #121212) were darkened. Auto dark's cut-off is lightness: replaced with
  the closest shades that pass, yellow #f9e000 and white -> light grey #cccccc (features.css). All 19 unaffected now.

## Session 15 (2026-10-06): 0.1.8 -> 0.1.9
- New switch "My browser uses Auto Dark Mode for websites" (`auto_dark_colors`, Layout tab, next to the progress bar
  colour; not an ImprovedTube setting). The adjusted Yellow/White only apply with it on; off = ImprovedTube's original
  colours. A switch because an extension can't detect auto dark mode (it's applied while drawing; DevTools and page
  code still see the original colours). tests/colors-dark.mjs now checks off/normal vs on/auto-dark.

## Session 16 (2026-10-06): 0.1.9 -> 0.2.0, name and icon
- Name: **Focus for YouTube**; tagline "Just the video, nothing else" (manifest description). "for YouTube" says what
  it's for without suggesting YouTube made it; no YouTube logo or name in the icon.
- Icon: lens ring around a play triangle, light blue #03a9f4 on a dark tile (original artwork). `src/icons/icon.svg`
  (48/128 px) and `icon-small.svg` (16/32 px: thicker ring, smaller triangle so they don't merge at toolbar size).
- Renamed in the settings page, backup file names (focus-for-youtube-settings-…json), console messages, docs.
  Storage keys unchanged, so settings carry over.

## Session 17 (2026-10-06): 0.2.0 -> 0.2.1
- Toolbar icon looked small: the dark tile blended into Brave's dark toolbar. New `icon-toolbar.svg` (no tile, ring
  fills the icon, thick) for the toolbar (action.default_icon 16/32); the tiled icon stays for the extensions page.
- Volume slider dark with auto dark mode: YouTube draws the knob/filled bar white with page styling (#121212 under
  auto dark, measured; the unfilled bar #040404). With the auto-dark switch on: #cccccc knob/filled bar, #333333
  unfilled (features.css). `tests/volume-dark.mjs`.

## Session 18 (2026-10-06): 0.2.1 -> 0.2.2
- Volume slider: a dark line across the knob's right half. YouTube's unfilled bar (::after) starts at the knob's centre
  and is drawn over it (invisible with YouTube's faint white; visible once dark grey). Both bars now z-index -1, behind
  the knob. tests/volume-dark.mjs reproduces the real layout (bar from the knob centre) and checks the knob's right
  half and that the unfilled bar is still visible.

## Session 19 (2026-10-06): 0.2.2 -> 0.2.3
- Volume knob line still there on YouTube: z-index -1 doesn't put the bar behind the knob when the knob forms its own
  stacking context (as on YouTube; e.g. a transform). Reproduced by giving the mock knob transform: translateX(0).
  Fix that doesn't depend on layering: the unfilled bar (::after) starts at the knob's right edge (left: 100%).

- Packaging slip found: the 0.2.3 test zip was built before the version bump, so it said 0.2.2 (contents were right).
  Repackaged. Rule: bump the version FIRST, then build, then package; check the version inside the zip.

## Next
1. Side-by-side test in a separate Brave profile (needs an installable build), then Firefox.

Notes: `hide_banner_ads` does nothing in ImprovedTube either (no code). `ads = all_videos` leaves YouTube's ads
alone (Brave Shields handles them), so ad code isn't needed.
