# Changelog

## 1.9.5 - Bug fixes after a full review (same version number)

- Fixed: with a background or fullscreen quality set, the video could stay at that low quality after you came back. The normal quality now returns every time, also when no normal quality is chosen.
- Fixed: settings switched on while a video is open (autoplay, subtitles, quality) now apply to that video, and switching one off leaves your own choice alone. They also apply when the same video is opened again, when the player appears late, and on /live/ addresses.
- Fixed: "Hide annotations" and similar menu settings took the keyboard away while you typed in the search box or a comment. They now wait until you are done, and long ads no longer use up their tries.
- Fixed: channel names. "Simon & Garfunkel", "Rhett and Link" and "Tyler, The Creator" are one channel each; only videos YouTube marks as made by several channels are split.
- Fixed: a channel blocked from its /channel/UC... page is now also blocked on cards that link to its @name. (Channels blocked that way earlier have to be blocked again.)
- Fixed: "Channels open on" changed links to other pages of a channel and kept the previous channel's address on links YouTube reuses. Changing the setting now updates the open page.
- Fixed: day of the week could be that of the previous video, and stayed after switching the setting off.
- Fixed: the AI Filter judged a new video by the date of the first video opened in the tab.
- Fixed: segments that mute were not muted the second time, and their button came back right after you pressed it.
- Fixed: after a muted or paused start, auto volume took many seconds longer than usual to reach the right level.
- Fixed: switching the dark theme off left YouTube's own dark setting on.
- Fixed: a keyword typed just before the popup closed was lost, and so was one typed in one box just before typing in another.
- Fixed: importing a backup that does not fit deleted the lists you had and still said "Imported". Nothing is deleted now unless the new data is saved, and the message says what happened.
- Fixed: a 21st imported list was saved but never used. It is now refused with a message.
- Fixed: clicking a tab while searching showed an empty tab, and settings in the AI Filter and Sponsor tabs were hard to find.
- Tests: review-player, review-page and review-lists cover the above; the day-of-week test no longer depends on the computer's time zone.

## 1.9.5 - Card-style settings page, "Top news" shelf switch

- Fixed: the two description scans could add the wrong channel to the AI list, by reading the previous video's description under the new channel's name. The watch page now reads the player's data for the video that is open; channel pages wait until the header matches the address.
- AI-list entries now show how they were added.
- Fixed: short upload ages ("6y ago", "3mo ago") were not read, so the "before 2022" cut-off did not work on them.
- The "Possibly AI" badge has a Block choice (personal list) beside AI and OK, and the round block button no longer covers it.
- A channel now needs five softer signals (was two) to go on the review list, and the entry shows the matched words and titles.
- Auto-block by label (off by default) now needs the "altered or synthetic" wording.
- New look for the settings page and the toolbar popup (same as Leveler for Kick and Twitch): a search box that looks through every tab, a pill tab bar, one card per setting, and a dot on every setting that is switched on.
- New switch in Hide: "Top news" shelf on the home page. The shelf is found by its heading (Top news, Breaking news, Latest news, Top stories) like the Free movies shelf, so it needs the heading to say that.

## 1.9.4 - Channel names no longer include views, upload age or badges

- Fixed: a channel could be blocked under a wrong name such as "Fundraiser", "and Animated Subtitles" or "Name 1.6M 7h ago", because the name row's text was read as one run-together string.
- The name is now read piece by piece and ends at the play-triangle icon, any piece containing a digit (views or age, in any language), a separator, a badge (Fundraiser, Live, Premiere, ...) or a collaboration joiner ("and ...").

## 1.9.3 — Player-controls log: ad state, raw call stack, merged duplicates

- The player-controls log (Tools tab) now says on each line whether an ad was showing, when an ad last started or ended, and how many ad elements were in the player.
- A script-sent mouse move now records up to six calls of its call stack (function name and file name with line and column only; no addresses, titles or page text).
- One pop-up is now one line: YouTube changes the player's class several times in the same instant, which used to write 8-10 identical lines; they are merged into one with a count ("x8 within 0.6 s").
- Longer log lines (up to 1500 characters) so the end of a line is not cut off.
- Test: tests/mousetrace.mjs covers the ad state, the raw frames and the merging.
- Audit fixes (privacy): the page script (which shares the page with YouTube's own scripts) now receives only the 19 settings it uses, not all of them (tests/page-settings.mjs).
- Audit fix: a made-up click or key press sent by a page script no longer counts as you starting the video, so "Force autoplay off" can't be undone by one (tests/autoplay-trusted.mjs).
- Audit fix: players YouTube removed are no longer kept in memory when auto volume is off.

## 1.9.2 — Autoplay countdown, player-controls log shows who sent the mouse move

- The player-controls log (Tools tab) now also notes when a SCRIPT sends the page a mouse move, and whether it came from YouTube's own code or from an extension (file and function names only, no addresses). Log lines can be longer, so this is not cut off.
- With autoplay set to off, YouTube's "next video in 5..." countdown is hidden at the end of a video (Focus still presses its Cancel button as well).
- Focus no longer clicks the autoplay switch several times in a row at page load (it waits 1.5 s after each click before checking again).
- New test: tests/mousetrace.mjs. tests/autoplay-stop.mjs covers the countdown Cancel and the autoplay log.

## 1.9.1 — End-screen and autoplay fixes, Tools tab

- The "Backup" tab is now called "Tools" (it holds the diagnostics too), like the Levelers.
- Fixed: the video grid YouTube shows at the end of a video (inside the player) was never checked, so videos from channels on your Blocked list or caught by the AI filter still showed there. It is now filtered like every other page, including the older end-screen cards.
- Fixed: the autoplay setting is now enforced again on every new video and in the last 20 seconds of a video, not only for the first 10 seconds after the page loads.
- New: when the setting is "autoplay off" and the next-video countdown still appears at the end of a video, Focus presses its Cancel button.
- New diagnostic setting (Tools tab, off by default): "Record what happens with autoplay". It keeps a short log (no titles or addresses): what the autoplay switch showed and what Focus did when the setting was applied, after each page change, in the last 20 seconds and at the end of a video.

## 1.9.0 — Sponsor Skip: no more end-of-video loop, and seeking back into a skipped part

- New diagnostic setting (Backup tab, with the other diagnostics, off by default): "Record when the player controls pop up". Each time YouTube shows the player
  controls, one line is saved on the Backup tab: where in the video, how long since your last real mouse/key input, and what
  happened in the previous 2 seconds (resizes, seeks, buffering, things added to the player, Focus's own quality requests, chapter
  changes). No titles or addresses are kept. (tests/controls-trace.mjs)
- The two diagnostics switches (size log, controls log) moved from the Layout tab to the Backup tab, above the logs they fill.
- Fixed: the player controls popped up on their own about every 4.5 s during the first ~20 s of a video. Focus opens YouTube's settings
  menu out of sight to set Stable volume / Voice boost / Ambient mode / Annotations, and when the menu did not list one of them it
  retried four more times, each time making the controls show. An item the menu does not offer is now skipped, so the menu is opened
  once. (tests/enhance-missing.mjs: 9 openings before, 2 now.)
- Audio leveler: only real clicks and key presses count as the page being allowed to play audio.

- New Sponsor setting, on by default: "When I seek back into a part that was skipped, let it play". Dragging back (or
  clicking the bar) into a skipped segment now plays it instead of jumping over it again; with the setting off it is
  skipped again as before. (tests/sponsor-seekback.mjs)

- When a skip segment reached the end of the video (an outro, an end-card or a sponsor read last), the skip kept seeking
  to just before the end. That restarted the video for a moment, showed the end cards, and repeated forever. A segment
  that runs to the end now lets the video end by itself, and a video that is already at the end is never skipped again.
  (tests/sponsor-end.mjs reproduces the loop on the old code.)

## 1.8.9 — a view count is never read as a channel name

- The cover is never kept over a page that is not a video: if the page you started on was a video but you have left it
  (before the settings loaded, or while the cover was waiting), it is opened at once instead of staying blank.

- A blocked channel called "1M" was hiding every video with 1 million views. Cards that show no channel (channel-page
  grids, collaborations) have only the metadata row to read a name from, and its first text is the view count ("1M",
  "1.2M views", "2,345 views", "No views", "1,2 Mio. Aufrufe") or the age ("5d ago", "3 years ago"). Those fallbacks now
  skip text that looks like a view count or an age, so the card simply has no channel and the page's own channel is used
  where there is one. A name from the channel-name element is still always trusted (a real channel called "1M" is still
  matched), and names that merely start with a number ("2 Chainz", "7 Days to Die") are not mistaken for views.
  New check: tests/stat-name.mjs (it failed before the fix: the card's channel came out as "1M").

## 1.8.8 — the cover is checked on a timer too, and the size log says why it lifted

- The 1.8.7 size log: the layout was final at 3.6 s (theater, 1905x933) but the cover stayed up until 5.2 s, well past the
  0.3 s it should need. The check ran only once per animation frame, which can be late on a busy page; it now also runs every
  100 ms. The cover is also no longer put back on a page that is already final and uncovered when YouTube's "navigation
  finished" event arrives.
- The size log's state column now ends with open:still / open:timeout / open:unwanted, so the next log shows why the cover
  came off. New check in fit-slow-theater.

## 1.8.7 — the cover waits for a slow theater switch

- The 1.8.6 size log: on this load YouTube only switched to theater after about 4.8 s. The cover's time limit (2.5 s on a
  first load) ran out at 2.8 s, the page showed for a moment (early player, then a 300 px wide player), was covered again at
  3.0 s and lifted at 4.5 s, still before theater. Time limits are now 6 s on a first load and 2.5 s after (was 1.2 s).
  The cover still lifts as soon as the layout has been final for 0.3 s, so a fast load is not slower. New test fit-slow-theater.
- A page that never reaches theater (for example a window too narrow for the button) now stays blank up to 6 s on a first
  load before showing. Tell me if that happens.

## 1.8.6 — the small player on a first load is now covered too

- The 1.8.5 size log showed it: on a first load YouTube draws the player outside the watch page (ytd-watch-flexy) first, at
  1920x748 with its top 56 px down (the hidden header's space), and moves it into the watch page about 1.5 s later at full
  size. The cover only hid ytd-watch-flexy, so that early player showed. The cover now also hides the page area, the
  player and its thumbnail until the layout has settled (same time limit as before). New test fit-cover.
- Seen in the log but not changed: the cover stayed up about 1.4 s after the layout was already final (2.6 s to ~4 s).
  Not touched yet; tell me if the page feels slow to appear.

## 1.8.5 — size log for the player that starts short (setting, off by default)

- 1.8.4 did not fix the player that is full width but short (with a gap at the top where the hidden header's space still
  was) while a video loads. Instead of guessing again: new setting (Layout) "Record a size log of the first 15 s of each
  video". With it and Fit to window on, the sizes of the page boxes and the page's state (cover, theater, header hidden)
  are noted every time something changes. Shown on the Backup tab under Diagnostics with a Copy button. Only sizes and
  page states; no addresses. Nothing runs when the setting is off. New test fit-trace.

## 1.8.4 — Fit to window: player full height before the video starts

- Seen on live YouTube after 1.8.3: on a first load or reload the player was full width but only about 745 of 873 px tall
  while the video loaded (spinner, 0:00), then grew to the window height when the picture arrived. Before the first picture
  the player had only YouTube's own theater height; the height came from the video element. The player itself now gets
  the window height (minus the header if it is shown) in Fit to window, so it doesn't wait for the video.
- fit-ratio test has a "video not started" case; it fails without this change (650 px) and passes with it.
- Not yet confirmed on live YouTube.

## 1.8.3 — Fit to window: no more video with sound but a black screen

- Seen on live YouTube with Always use theater mode + Player fits the window + Hide the header: the video and the player were
  0 px wide and 933 px tall (sound played, no picture). The video's width was its height times a ratio YouTube writes to the
  page, and the player (a flex item sized from its content) became 0 wide with it. A ratio of 0 or a stale one also gave a
  player that was too small for a few seconds.
- The video is now as wide as the page and the picture is fitted inside it (object-fit: contain), and the player is always
  full width, so the size no longer depends on that ratio. Also applied to "Fit to window without theater mode".
- New test fit-ratio: ratio 0 / width ratio 0 / stale / missing / normal, theater and not, header shown and hidden.
- Not yet confirmed on live YouTube.

## 1.8.2 — Members-only / premiere switches work when turned off and on again

- Turning "Members-only videos" or "Premieres and upcoming videos" off and on again (without reloading the page) showed the
  videos again but did not hide them again, because cards already looked at were remembered as done. They are now checked
  again whenever the settings change. New test steps in hide-feeds.

## 1.8.1 — Members-only and premiere hiding on channel pages

- The "Members-only videos" and "Premieres and upcoming videos" switches now also work on channel pages (that is where
  members-only videos are mostly seen). Playlist pages are still left alone.

## 1.8.0 — undo, error log, bulk actions and more

- **Undo after blocking.** When you block, allow or unblock a channel by hand (hover button, "Possibly AI" badge buttons,
  blurred-video buttons, the page bar), a small box shows "Blocked “X” as AI. Undo" for about 8 seconds. Undo puts the
  channel back where it was (including the review list and its reason). It works in hide and blur mode. Things the filter
  does by itself (keywords, page checks) show no box.
- **Error log** (Backup tab, Diagnostics). The last 30 errors from this extension's own code (page features, page script,
  AI Filter, audio, Sponsor Skip, background), with time, part and kind of page; repeats are counted. Copy for a bug
  report, or Clear. Stays on this computer, no page addresses are kept, and it is not part of the settings backup.
- **Keyword hit counters** (AI Filter tab, "Which keywords caught videos"): how many videos each keyword hid or marked
  "Possibly AI". Reset counts clears them.
- **Bulk actions**: "Select several" on the AI channels, Blocked channels and review lists. Select all (everything the
  search shows), then Remove, or move to another list (review: Block as AI / Block / Always allow).
- **Export list (.txt)** for the AI channels and the Blocked channels (one per line; the same file imports back as a list).
  Channels already moved to the archive, and imported lists, are fingerprints and cannot be listed.
- **Hide switches** (Hide tab): recommended videos beside the video on video pages (live chat and playlists stay), Members-only
  videos and premieres / upcoming videos in feeds (home, subscriptions, search, recommended; channel pages are left alone).
  The Hide tab headings are now Feeds and home page, Video page, Player clutter.
- New tests: hide-feeds, errlog, undo, hits, bulk, export-list.

## 1.7.2 — "Possibly AI" badge no longer flashes on sidebar videos

- On watch pages the sidebar videos use YouTube's newer layout, where the first line under the title is the channel name.
  The badge is placed in that line, and the channel name was then read back with the badge's own text in it ("Sus Stories
  Possibly AI AI OK"). The card looked changed on every check, so the badge was removed and put back again and again,
  which showed as constant flashing. The badge and its buttons are now left out when the name is read.
- New test: badge-flicker (fails on 1.7.1, passes now).

## 1.7.1 — Imported lists fit a narrow menu

- Imported lists: the list name now has its own line, with the Block / Badge only menu and the Update and remove buttons
  below it. In a narrow menu the buttons used to be pushed out of view behind a horizontal scroll bar.

## 1.7.0 — Badge only lists, learned words in backups

- Each imported list now has a **Block / Badge only** menu (AI Lists tab, Imported lists). Block is the default and works
  as before. Badge only never hides anything: videos from those channels get the small "Possibly AI" badge, even with
  "Possibly AI" switched off. A strong keyword can still hide a video, Always allowed still wins, and these videos are
  not used for learning. Updating a list keeps its choice; the choice is saved in backups.
- **Include learned words in the export** (Backup tab), off by default. Importing a backup that has them replaces the
  current learned words; one without them leaves yours alone. A full list is about 2 MB.
- New tests: badge-lists, badge-page, badge-ui.

## 1.6.14 — AI Lists opens faster, bigger learned-word caps

- The AI Lists tab opened slowly each time the menu was opened: reading the learned words checked the cap on every entry
  in a way that got slower the more words there were. Fixed (now a plain counter), and the suggestion lists reuse one
  cleaned copy instead of cleaning twice per redraw.
- Learned words and phrases cap 20,000 -> 100,000; channel-name words 3,000 -> 5,000. Review list stays at 2,000. A full 100,000-word list is about 2 MB of the 10 MB.
- A full learned-word list is only trimmed back once it passes 105,000, so saving at the cap is not re-sorted every time.
- Exported Focus settings files no longer have "NEW-FORMAT" in the name (version number kept). Old files still import.
- AI Filter tab: Export/Import buttons hidden inside Focus (use the Backup tab); Reset to defaults stays.
  The stand-alone AI Filter page keeps all its buttons.

## 1.6.13 — tidier settings tabs

- Tabs are now Layout, Player, Hide, Channels, Audio, AI Filter, AI Lists, Sponsor, Backup (fit in two rows).
- Layout: theater/player sizing, header, side panels, theme, thumbnails. Player: quality, subtitles, autoplay, audio
  language, progress bar color, Auto Dark Mode, transparent background.
- Hide: all hide switches in one tab under three headings (Home page, Video page buttons, Player clutter).
- Channels holds channel/playlist options plus Blocked channels. "AI Lists & Learning" is now "AI Lists"; "Sponsor Skip" is "Sponsor".
- Display-only move: settings keys and backups are unchanged. New test: tabs-layout.

## 1.6.12 — buffered bar visible under Auto Dark Mode

- With "My browser uses Auto Dark Mode for websites" on, the progress bar's unplayed track, buffered part and hover
  preview are drawn in light grey that Auto Dark leaves alone. Before, Auto Dark made the buffered part darker than the
  track behind it (measured: track #484848, buffered #323232), so loaded video was hard to see. Now it is clearly lighter
  (measured under Auto Dark: track 119, buffered 182 on a 0-255 scale, the same as without Auto Dark).
- New test: buffered-dark.

## 1.6.11 — Blocked channels work on their own

- The **Blocked channels** list now works whether the AI filter is on, off or paused, and has its own on/off switch
  ("Blocked channels enabled"). Off keeps the list but shows everything again.
- With the AI filter off, everything AI-related is off: AI channel lists, keywords, Possibly AI, learning and page checks.
  Before, the AI channel lists still applied if the hover button setting was on.
- The "Block channel" hover checkbox now only controls the button, which offers just plain Block while the AI filter is off.
- The home strip says "AI filter paused · N from blocked channels hidden" while paused.
- New test: blocked-independent.

## 1.6.10 — full check

- Full test run and a read-through of everything changed since 1.6.7: no bugs found in blocking, counting, the tabs or backup.
- The check the extension runs each time its background script wakes no longer reads or cleans the channel lists when
  there is nothing to do (the Blocked list can hold 50,000 entries).
- Restoring a backup or resetting now also drops the learned channel-name counts of imported lists that no longer exist.
- The learning timer is cleared when the filter stops; one outdated code comment fixed.

## 1.6.9 — Blocked channels moved, separate counts

- **Blocked channels** (the plain Block button's list, its add box and search, and the "Block channel button when
  hovering" checkbox) moved to the bottom of the **Channels & playlists** tab. How channels are blocked and saved is
  unchanged, and so are backups.
- The AI Filter strip on the home page counts **AI videos** and **videos from blocked channels** separately
  ("3 AI videos hidden · 1 from blocked channel hidden"); the second part only shows when there are some.
- Both counts include only videos on the page being shown, so older feeds YouTube keeps out of view no longer inflate them.
- New test: counts.

## 1.6.8 — settings page no longer lags

- The AI Filter page is split into two tabs. **AI Filter** keeps the main settings, keywords, Blocked channels, AI channels
  (yours) and Always allowed. **AI Lists & Learning** (new) has the archive controls, Possibly AI and its review list,
  Learned words and the paste box, and Imported lists.
- Tabs load when you first open them instead of all at once when the settings page opens.
- Each tab draws only what it shows. A long list is no longer copied to draw its newest 400, the keyword matcher for the
  learning suggestions is built once per change, and your own save no longer redraws the page a second time.
- In a test with 50,000 blocked channels and 15,000 learned phrases the AI Filter tab was ready in 277 ms instead of 463 ms.
- New test: tabs.

## 1.6.7 — full check

- Full test run and a read-through of everything changed since 1.5.3: no bugs found in the lists, archive, backup, review
  list or learning code.
- A full extension storage (the browser allows about 10 MB) now says so when an import fails, and nothing is changed.
- Heading style for the new "Channel-name words" and "Paste titles" parts.

## 1.6.6 — learned words keep what matters

- The learned-word list holds 20,000 phrases instead of 4,000. When it is full, phrases never seen in an AI-channel title
  are dropped first, so phrases from AI channels are kept and can still reach the 5 sightings a suggestion needs.
- Counts are saved every 45 seconds instead of every 20.

## 1.6.5 — channel-name words

- With "Learned words" on, importing a list also counts the words in its channels' display names (names only; a bare
  @handle has no words). A Replace import replaces that list's counts, removing the list removes them, and Add adds to them.
- It also counts the names of channels you scroll past (AI-blocked side and everyone else), once per channel per session.
- **Channel-name words** suggestions: words far more common (3x as a share of channels) in AI channel names than in
  others, after at least 50 AI channels with names and 100 other channels seen. **Add** puts the word in "Name words you
  added", which marks channels with it in their name as Possibly AI. ✕ dismisses it. Clear learned data empties all of it.
- New tests in learn.

## 1.6.4 — learned words and a paste box

- **Learned words** (opt-in): counts which words and two-word phrases appear in titles from channels you blocked as AI
  compared with other videos you scroll past. Phrases seen in at least 5 AI-channel titles, and in at least 80% of
  the titles they appear in, are suggested on the AI page. Nothing is used until you press **Soft** (Possibly AI badge) or
  **Hide**, and ✕ dismisses a suggestion. Only counts are kept (no titles, channels or links), on this computer, not in
  backups. "Clear learned data" empties it.
- **Paste titles**: paste titles that slipped through; titles your keywords already catch are left out, and the phrases the
  rest share are listed with the same Soft / Hide buttons.
- Not done: seeding from the imported lists (they only keep fingerprints, not names or titles).
- New test: learn.

## 1.6.3 — more "who did the work" wording

- New AI keywords: voiced / narrated / written / directed / animated / scripted / composed / sung / drawn / illustrated
  "by AI", and "AI voiced", "AI narrator", "AI host", "AI presenter", "AI avatar".
- Deliberately not added: "powered by AI", "AI-powered", "AI-assisted", "using AI" (common in legitimate videos).

## 1.6.2 — "made entirely by AI" is caught

- The AI keywords now also match wording with a word in between: "made entirely by/with AI", "100% AI", "fully AI",
  "completely AI", "totally AI", and "made/created/produced … fully with AI".
- Search results can show two text snippets (the description and the part of the video that matched); both are read now.

## 1.6.1 — Possibly AI, page checks, Clear archive

- **Clear archive** button (AI page, under "AI channels (yours)"). It asks first and shows how many are archived.
- **Possibly AI** (opt-in): videos with softer signals (wording typical of mass-produced videos, or a channel name like
  "… Stories", "… TV", "… Daily") get a small badge with two choices, **AI** (block as AI) and **OK** (always allow).
  They are never hidden. A channel that shows two different signals in your feed goes to a **review list** on the AI page
  (with why, and AI / OK / ✕ per channel). The list holds up to 2,000 and is part of the backup.
- **Your own softer keywords** box, and "Never match these built-in keywords" also applies to the softer ones.
- **Read the video's description and hashtags** when you open it (opt-in). Strong keywords add the channel to
  "AI channels (yours)"; softer ones go to the review list.
- **Read a channel page's description** when you open it (opt-in), the same way.
- New tests: possible (badges, review list, page scan on/off), clear archive in sets.

## 1.6.0 — bigger AI lists, new save format

- **Imported lists** are stored as compact fingerprints (about 8 bytes per channel instead of ~100), up to 250,000 channels
  each, so the 42,000+ shared list takes under 1 MB. They can't be browsed, only counted; each import is its own list with
  its own name, link and date.
- **Replace or Add** when importing. Replace (the default) makes the list match the source, so channels removed upstream
  disappear. If a new download is empty or under half the size of the list it replaces, it asks before replacing.
- **"AI channels (yours)"** is the readable, searchable list for channels you block as AI. After 30 days (changeable, 0 =
  never) they move to a private archive that still blocks them and that imports never touch.
- **Unblock** now removes a channel from every list. If it was in an imported list it is also put on Allowed, so the
  next Replace import can't bring it back. Allowed still beats everything.
- **Existing AI list** (e.g. 42,318 channels) is converted automatically into an imported list called "Your earlier AI list
  (converted)" on the first start.
- **New backup format**: exports are marked (`_focusBackup`, file name contains `NEW-FORMAT`). Older backups still import
  (their AI list becomes an imported list). New exports are not usable by 1.5.3 or earlier, so keep a copy of an old export.
- New tests: sets, sets-engine, sets-extension.

## 1.5.3 — full code check

Every source file was read. Fixed:
- **Up next autoplay** kept forcing its old choice after the setting was switched back to "YouTube default" (a watcher
  stayed running until the page was reloaded). It now stops. (new test: tests/upnext.mjs)
- **Settings page** loaded everything in storage each time it opened, including the long channel lists; it now reads only
  Focus's own settings. Also: the exported backup's temporary address is released, and importing the same file twice in
  a row now works (the file picker was not reset).
- **Page cover**: if the settings could not be read (extension reloading), the video page could stay hidden; it now opens.
- **Sponsor Skip**: the playback handler (four times a second on every video) now stops first when the feature is off; the
  list of highlights already jumped to is cleared per video; a leftover comment removed.
- Live chat: skips the page search when the setting is off. A comment said "3 requests" where the code allows 6.
- Left as is (checked, harmless): the debug line for hover previews (only runs with a console switch), a day-of-week
  retry that can overlap after fast navigation (each stops after 10 s), audio debug readings (debug only).

## 1.5.2 — clearer setting names, tidy-up

- Renamed in Settings (Layout): "Fit to window without theater mode", "Correct a small player on first load",
  "Turn off the thumbnail zoom animation". The saved settings keep their old internal names, so nothing needs re-setting.
- Tidy-up after a check of the code: the stacked-layout video size now falls back to the player size (it fell back to a
  fixed 64vh/36vw copied from the theater rule); a redundant line removed from the animation rule; the player-box selector moved
  into the shared list of page details; a leftover debug line removed from a test; the stacked-layout test now checks
  its results (it only printed them before).
- Checked and found fine: no unused code in the files changed since 1.4.2; the check for a small player only runs while
  its setting is on and stops after 40 s; the new layout rules only apply while their setting is on.

## 1.5.1 — Voice boost / Stable volume: no repeated restarts

- Found by turning settings on one at a time: YouTube's Stable volume and Voice boost switches are pressed in the player menu,
  and a press can restart the stream. The switch reads wrong for a few seconds while it restarts, and Focus took that for a failed press
  and pressed again (Voice boost sent the video back to 0:00 several times). Each switch is now pressed once per video, and given
  10 s to show its new state before Focus leaves it. Stable volume still restarts the first video once, as it does when
  pressed by hand; YouTube remembers the choice, so later videos should already match.
- Tested on a mock menu with a 4 s delay: one press each, all four switches end right.

## 1.5.0 — same as 1.4.15

- Version number only.

## 1.4.15 — tidy-up after an audit of 1.4.14

- No behavior change. A comment sat above the wrong function in the page script, and one new setting was filed under General
  instead of Layout in the settings list. Audit notes: the new stacked layout and the stuck-player fix do nothing outside
  their own settings; the stuck-player check only applies in theater mode (not in the stacked non-theater layout).

## 1.4.14 — "fit when theater is off": black side bars

- The bars at the sides of the picture were the page's dark grey; they are black now (unless "Transparent player background" is on).

## 1.4.13 — "fit when theater is off": side list lower

- The side list started right at the player's bottom edge. It now starts 56px lower, about level with the channel name.

## 1.4.12 — "fit when theater is off": side list beside the comments

- In 1.4.11 the side list was wrapped under the whole page, i.e. after all the comments, so it was effectively gone. The
  two columns are now one grid: the player spans the window; below it the video info and comments are on the left and
  the side list is on the right. Written without YouTube's real layout; may need a tweak from a screenshot.

## 1.4.11 — "fit when theater is off": full window height

- The player was about 48px shorter than the window: with the header hidden, the normal (non-theater) layout subtracts 48px
  for it, but in this stacked layout nothing is reserved there. That 48px is no longer subtracted.

## 1.4.10 — "fit when theater is off": picture no longer stretched

- On live YouTube the 1.4.9 picture was stretched to the whole player (wide and short). It is now sized like in theater mode
  (window height, 16:9 width, centered, bars at the sides). Also stops the page from scrolling sideways.

## 1.4.9 — "fit when theater is off": the side list moves below

- The setting now stacks the page's two columns: the player takes the whole window width and the window height (minus the
  header), and the side list wraps underneath, so nothing is covered. The video info and comments keep a readable width.
  Written without a view of YouTube's real non-theater layout; may need a tweak from a screenshot. Off by default.

## 1.4.8 — "fit when theater is off" no longer covers the side list

- Seen on live YouTube: the 1.4.4 version made the player as wide as the window, which put it over the side list, cut the
  picture off and added a sideways scroll bar. It now stays inside its own column, gets the window height, and the
  picture is fitted inside (bars at the sides if the column is narrower than the picture). Still off by default.

## 1.4.7 — faster fix, ratio wait removed

- ImprovedTube (the original) does the same small-then-grow on first load, so the 1.4.3 wait for YouTube's ratio is
  removed: it did not help and could keep the page covered longer. The cover behaves as in 1.4.2 again.
- The stuck-player fix (1.4.6) now checks every 0.2 s and sends the resize signal at most every 0.6 s (was 0.5 s / 1.5 s).

## 1.4.6 — fix a player stuck smaller than the window

- Seen on live YouTube: with Fit to window + theater, the video sometimes stays at about 7/8 of the window size with black
  margins for 10-20 s, then settles at the right size (1659x933 in a 1905x933 container). New setting (Layout, off by
  default): while the video is shorter than its container, send YouTube the same "window resized" signal that fixes the
  size, at most once every 1.5 s, for 40 s after a video opens. Nothing else is changed. Not confirmed on live YouTube.

## 1.4.5 — setting renamed

- The 1.4.4 setting is now called "Disable page transition animation". Nothing else changed.

## 1.4.4 — two new settings for the first-video resize and fit without theater

- New (Layout): "No grow-from-thumbnail animation when opening a video". YouTube's watch page has `view-transition-enabled`,
  a browser animation that grows the clicked thumbnail into the player; a performance recording showed the player
  inset with margins at that moment. This hides the transition's layers. Off by default.
- New (Layout): "Player fits the window even when theater mode is off". Fit to window only ever applied in theater mode.
  With this on (and Fit to window on), the player is widened to the window and given the window height in the normal
  layout too. Off by default. Written without a view of live YouTube's non-theater layout, so it may need a tweak.
- 1.4.3's ratio wait is unchanged. Tested on mock pages; neither new setting is confirmed on live YouTube.

## 1.4.3 — first video loading small, then enlarging (a different approach)

- With Fit to window, the video is sized from the width/height ratio YouTube puts on the page a moment after it loads;
  until then the video gets a stand-in 16:9 size. A first video could therefore show at one size and jump to another
  when the ratio arrived. The page now stays covered until YouTube has set that ratio (only with Fit to window, in
  theater mode). The time limit is unchanged (2.5 s on a first load, 1.2 s after), so the worst case is the old one.
- Not the 1.3.33 approach (that waited for theater mode, which Force Theater Mode already did).
- Tested on a mock page; not confirmed on live YouTube. If the first load now feels slower, this is the change to undo.

## 1.4.2 — hover preview: stop more of the events that start it

- 1.4.1 only stopped hover events aimed at the thumbnail picture, and the preview still started on the home page. YouTube
  may listen on the whole card (its "enter" events go to the card, not the picture), and may use pointer movement. Now the
  "enter" events are stopped for the card and everything in it, and movement over a thumbnail is stopped too, while the
  setting is on. Tested on a mock page; not confirmed on live YouTube.
- To see what happens on the live page: in the page's console run  localStorage['it-hover-debug']=1  and reload; hovering
  then logs "[Focus hover] <event> <element> stopped/passed". Remove the key to turn it off.

## 1.4.1 — turn off hover previews (setting)

- New setting (Hide): "Video preview that plays when you hover a thumbnail (turn it off)". A performance recording of a
  laggy block showed 2.1 of 2.7 seconds spent in YouTube's own player loading a video, which is what its inline
  preview does after a moment of hovering. With this on, hover events that land on a thumbnail are stopped before
  YouTube sees them. Off by default. Tested on a mock page; not confirmed on live YouTube.
- The Block channel button appears once the pointer reaches the card's text or avatar (the thumbnail itself no
  longer starts it while this is on).

## 1.4.0 — same as 1.3.35

Version number only; no code changes since 1.3.35. Since 1.3.23: AI channels list with "Block as AI", list import from a
file or link, lists up to 50,000, quicker blocking with long lists, hide settings for Explore more topics, Free movies and
Sign in, the Join button on channel pages, and the audit fixes.

## 1.3.35 — audit fixes

- A block that fails to save no longer stays on screen as if it had worked: the page goes back to what is stored.
- Sponsor Skip's in-tab cache keeps the 40 most recent lookups (it grew with every video in a long session).
- Importing a backup: a file that is not a settings object (for example `null` or a list) is refused with a message
  instead of an error, and the Sponsor Skip part is cleaned like the other settings before it is stored.

## 1.3.34 — undo the layout-gate change, add Sign in hide

- Undone: the 1.3.33 change that made the page wait for theater before full window with Fit to window. The video that
  looked broken was a YouTube-side problem with that one video, not this, so the gate is back to how it was in 1.3.32.
- New setting (Hide): "Sign in button (top bar) and the Sign in to like videos box (left menu)". Off by default.
- Kept: the Explore more topics and Free movies hide settings.

## 1.3.33 — hide two home-page sections; fewer flashes before full window

- New settings (Hide): "Explore more topics" section, and the "Free movies" shelf (Free Primetime movies and similar,
  found by its heading) on the home page. Both off by default.
- The brief normal-size player before full window on some videos: with Fit to window, the page was uncovered as soon
  as the size held still for 0.3 s, even if YouTube had not switched to theater yet (fit only works in theater). It now
  also waits for theater when YouTube is set to start in theater. This is a likely cause, not confirmed on a live page;
  the old time limit (1.2 s) still opens it if theater never arrives.

## 1.3.32 — bug and optimization check

- Blocking with long lists did a lot of repeated work on the page: every change cleaned and compared the whole lists
  (~0.1 s each, several times per block, on every open YouTube tab). Lists already cleaned are now recognised, repeats of
  the same settings are recognised by a quick comparison (~6 ms for 50,000 + 50,000 channels), and the saved copy sent
  back is trusted instead of cleaned again. Measured on the page with 49,000 + 49,000 channels: a block now costs
  about 7 ms of settings work (before: roughly 0.3 to 0.5 s).
- Options page: a list at its limit (50,000) says so; a full list does not take new channels.
- Tests: two checks that still expected the old position of the progress-bar marks were updated (the colours were
  already verified on screen); fixture media for the other tests regenerated.

## 1.3.31 — Join button on channel pages

- The Join setting only knew the old Join button (#sponsor-button), so the Join button in YouTube's newer channel header
  was never hidden by it. It is now also found by its label ("Join…"), on channel pages and under videos. Based on how
  the button is usually built, not a look at the live page: if it still shows, send a screenshot of the button's
  element in DevTools (right-click it, Inspect).

## 1.3.30 — lighter start on every YouTube tab

- Each YouTube tab read ALL stored data at start, which now includes both channel lists (about 4 MB at full size).
  Focus's page settings (hiding things like the Join button) waited for that, and every tab held the extra data.
  It now reads only its own settings, and the audio part only its audio keys. The AI filter still loads its lists.

## 1.3.29 — lists up to 50,000

- Blocked channels and AI channels each hold up to 50,000 (allowed channels stay at 5,000). About 4 MB saved at full size,
  inside the browser's 10 MB limit, so no extra permission is needed. Import tells you when the AI list is full.
- Blocking with long lists is quick: adding a channel no longer scans the list, and the lookup table is carried over
  instead of rebuilt (measured with 50,000 + 50,000: adding a block on the page takes about 1 ms; the first one after a
  page load or a change from another tab builds the table, about 0.15 s).

## 1.3.28 — import from link works

- The settings page's own security rule (default-src 'self') blocked the download, so "Import from link" always failed.
  It now allows https downloads (reproduced in a test with the real rule: failed before, works now).

## 1.3.27 — import a list into AI channels

- AI channels (options page): "Import from file…" and "Import from link". One channel per line (@handle, channel
  URL, UC… id or name); lines starting with # are comments; a JSON array of such strings also works.
- Imports add once. Nothing updates by itself, and the link is fetched only when you press the button (https only, no
  cookies, no referrer). Channels you allowed or blocked yourself are left alone.
- The AI list holds up to 30,000 channels (other lists 5,000); long lists show the newest 400 with search for the rest.

## 1.3.26 — blocked cards hide at once, one re-check per block

- Found from a performance capture: the second click waited for the save to finish (a round trip to the extension's
  background, ~0.4 s or more on a busy page) before the card hid. The change is now applied at once on the page's own
  copy and confirmed by the saved result afterwards.
- Each block used to re-check every card on the page two or three times (once for each copy of the same settings).
  Identical repeats are now skipped, so it is once.

## 1.3.25 — counter and button order

- "N AI videos hidden" no longer counts channels blocked with the plain Block button; it counts AI keyword catches and
  channels in the AI list.
- The two choices are now "Block as AI" first, then "Block".

## 1.3.24 — "Block as AI"

- New list "AI channels" (options page, with search, add and remove). Your existing blocked channels stay in "Blocked
  channels" (things you just don't want to see); nothing is moved or lost.
- The hover button: first click arms it as before, then shows two choices, "Block" and "Block as AI". A channel is in one
  list only, so choosing the other one moves it.
- The page bar's block button and the automatic "labeled as synthetic" block now go to the AI list. Unblock on the bar
  removes the channel from either list.
- Hidden cards show "AI channel" or "Blocked channel" in blur mode.

## 1.3.23 — Jump to highlight button follows the player controls

- The button now fades out when YouTube hides the player controls and returns with them. The skip-sponsor prompts are unchanged.

## 1.3.22 — blocked channels that slipped through (sidebar, collabs)

- A card that shows only a channel name (no handle or ID: watch-page lists, collaborations) is now matched against the
  display name saved with every blocked entry, not just entries saved by name. Names compare ignoring spaces, punctuation
  and case ("Whistlin Diesel" = "WhistlinDiesel"). A card that does show a handle or ID still matches by that only, so two
  different channels with the same name aren't mixed up.
- The blocked/allowed lists are indexed once, so each card is a few lookups instead of a pass over every entry
  (2000 cards against 5000 entries: about 10 ms).

## 1.3.21 — small optimization

- Moving over a card whose channel can't be found no longer re-reads the card on every mouse move (once per 2 s).

## 1.3.20 — Block channel button vanished on the first click

- The button sat inside the channel line, so its own label ("⛔", then "Click again to block") counted as part of the channel
  name. The first click changed the label, the card looked changed, and the button was removed. The label is now ignored
  when reading names. This also kept a stray "⛔" out of names used for blocking.
- The corner placement is now anchored to the card itself.

## 1.3.19 — Block channel on the watch page (related / recommended / up next)

- The button now reads the card's channel when you hover it, instead of relying on an earlier scan, so cards that were
  added or redrawn on the watch page always get it.
- The button's mouse events no longer reach the video card around it (watch-page cards are links that open the video).

## 1.3.18 — menu switches (Stable volume, Voice boost, Annotations, Ambient) and repeated reloads

- Likely cause of both: after pressing a switch Focus read it back 0.3 s later. YouTube updates the switch a moment later
  (and some switches, like Voice boost, restart the stream), so the read-back saw the old state and pressed again,
  turning it back off and restarting the stream again. Now: one switch at a time, each pressed at most twice per video,
  Focus waits up to 2 s for YouTube to show the change before judging it, and only one pass can run at a time.
- Switch results are written to the console (F12, level Verbose) as "[Focus for YouTube] switches: ..." for diagnosis.

## 1.3.17 — thumbnails no longer resize when the Block channel button shows

- The button is now always out of the layout (absolutely placed, shown with visibility), in every placement, so hovering a
  card can't change its size or move its text.

## 1.3.16 — player controls missing

- 1.3.15's "hide the controls" call made YouTube keep the controls hidden. Removed; Focus now only drops focus from the gear
  and signals the pointer left, and leaves hiding and showing the controls to YouTube.

## 1.3.15 — controls stuck on screen after the menu switches

- After pressing YouTube's menu switches, Focus now drops focus from the gear, signals the pointer left, and hides the
  controls and the "Settings" tooltip, so they no longer stay on the video.

## 1.3.14 — captions and menu switches that didn't apply (Brave/Chrome)

- "Subtitles off" now watches for 12 s (was 5 s) and no longer depends on the captions API being ready at the first check.
- Annotations / Ambient / Stable volume / Voice boost: waits until the video has data before opening the menu, only counts
  a pass as done when every switch shows the wanted state, and retries up to 6 times.

## 1.3.12 — black screen with Fit to window (Brave/Chrome; Firefox to follow)

- Fit to window sized the video from two numbers YouTube sets a moment after the page loads; until then the video got a
  wrong size (measured: 461x800 instead of 1200x800). Both now have fallbacks, and a stray `0` in the header-size
  fallback (invalid inside a calculation) is `0px`.
- New rescue: for about 14 seconds after a video opens, if the player has a size but the video inside it has none
  (sound but no picture), Focus forces the video to fill the player and nudges YouTube to re-layout.
- The time reading 0:00/0:00, then the full length, over and over (video not showing for ~30 s): most likely a loop in the
  Quality setting. Every quality request restarts the stream, and the restart triggered the next request whenever YouTube
  didn't report the wanted quality back. The same request is now never repeated within 10 s, and a video gets at most 6.
  (Reproduced in a mock: 30 repeated requests now cause 1 restart.) Untested on live YouTube.

## 1.3.11 — check

- Bug and optimization check: no bugs found; removed leftover code from the old marker placement. Nothing changes in use.

## 1.3.10 — collaboration cards, bigger block button (Brave/Chrome; Firefox to follow)

- Collaboration cards ("A and B") keep the channel names, views and age in one row with no channel link, so no channel was
  found and the Block channel button never appeared. The first name in that row is now used (found from your Inspect screenshot).
- The Block channel badge is bigger (24 px high, larger icon and text).

## 1.3.9 — collaborations, tidier block list, markers behind the play head (Brave/Chrome; Firefox to follow)

- The hover Block channel button now also shows on collaboration videos ("Channel A and Channel B", no single channel link);
  it blocks the first channel named.
- AI Filter settings: the blocked / always-allowed channel lists are now one channel per row in a box of fixed height that
  scrolls, with a search box once there are 8 or more, instead of stretching the page.
- Sponsor Skip: the coloured marks sit inside the progress bar, under the play head (the round dot), no longer on top of it.

## 1.3.8 — nicer wrapping, button on the channel picture (Brave/Chrome; Firefox to follow)

- "Show the full channel, views and upload time": the items now flow like words in a sentence (channel, tick, views, age)
  instead of each being squeezed into its own narrow column.
- The hover Block channel button now sits as a small badge on the channel's round picture when the card has one (it took
  room in the text lines and stopped working once those lines were rearranged); otherwise it uses the channel-name line.

## 1.3.7 — show the full video info (Brave/Chrome; Firefox to follow)

- New Settings > Layout switch: **Show the full channel, views and upload time under videos**. With 4 or more thumbnails per
  row YouTube cuts "channel - views - upload time" off with "..."; this lets those lines wrap (and titles use up to 3 lines).
  Styling only; written against YouTube's current card markup, untested on the live site.

## 1.3.6 — Block channel button no longer takes room (Brave/Chrome; Firefox to follow)

- With 4 or more thumbnails per row the cards are narrow, and the hover button's invisible icon still took space in the
  channel / upload-time line, cutting it off. The button now takes no room at all until you hover the video.

## 1.3.5 — fixes from testing (Brave/Chrome; Firefox to follow)

- The player's settings menu could stay open after Focus set Stable volume / Voice boost / Ambient mode / Annotations:
  it now checks whether the menu is really open (not just YouTube's expanded flag), closes it, and falls back to an
  Escape key press.
- The menu switches are read back after pressing; one that didn't take (Annotations showed on) is pressed once more.
- The hover Block channel button moved into the channel-name line as a small icon (it overlapped the upload time and
  channel text, and the corner spot was awkward). It only appears while hovering the video, and takes two clicks.

## 1.3.4 — optimization check (Brave/Chrome; Firefox to follow)

- The hover Block channel button is now created only for the card the pointer reaches, instead of one per video on the
  page (a busy home page had hundreds of them in the page and styling on every card). Nothing else changed; measured
  engine cost was already tiny (400 cards: a few milliseconds), and bundle sizes are small (largest 40 KB).

## 1.3.3 — bug check (Brave/Chrome; Firefox to follow)

- Fixed: the "Jump to highlight" button could stay on screen after moving to another video.
- Fixed: changing Stable volume / Voice boost / Ambient mode / Annotations in Settings only applied from the next video;
  it now applies to the open video straight away.

## 1.3.2 — block any channel from watch and channel pages (Brave/Chrome; Firefox to follow)

- The AI Filter button on watch and channel pages ("Block <channel> as AI") now also shows when the AI filter itself is off,
  as long as the "Block channel" hover button setting is on, and it works for any channel whether or not the filter
  flagged it. The home page uses the hover Block channel button on each video card.

## 1.3.1 — fixes (Brave/Chrome; Firefox to follow)

- Highlight mark now uses SponsorBlock's own pink (#ff1684).
- The hover Block channel button moved to the bottom-right of the video card: on the home page YouTube plays a preview
  over the thumbnail, which covered the button (top-left) and made it vanish. Flagged (blurred) AI-filter cards also get
  a Block channel button. Switch is in Settings > AI Filter tab.

## 1.3.0 — Highlight mark and a Block channel button (Brave/Chrome; Firefox to follow)

- **Sponsor Skip: Highlight** (Settings > Sponsor Skip, off by default). Shows SponsorBlock's "highlight" (the moment most
  people came for) as a thin red mark on the progress bar. Set it to "Show a Jump button" (a "Jump to highlight" button
  until you're near it) or "Jump there automatically" (once, at the start, with Undo).
- **Block channel button** (Settings > AI Filter > "Show a Block channel button when hovering a video", off by default).
  Hover any video in the feeds, search or the sidebar and press it (twice, to confirm) to hide every video from that
  channel, without opening the video or the channel. It uses the AI Filter's block list, so channels blocked this way
  show up there, and they stay hidden even when the AI filter itself is switched off. The same button is used for
  blocking channels the AI filter flags. Untested on live YouTube.

## 1.2.5 — menu switches follow the hide settings (Brave/Chrome; Firefox to follow)

- With "Hide YouTube's glow" on, YouTube's own **Ambient mode** switch in the player menu is now turned off too, and with
  "Hide annotations" on, its **Annotations** switch is turned off (before, the CSS hid them but the menu still showed on).

## 1.2.4 — YouTube's Stable volume and Voice boost switches (Brave/Chrome; Firefox to follow)

- New in Settings > Audio: **YouTube's Stable volume** and **YouTube's Voice boost**, each "Always on" or "Always off"
  (unset = Focus leaves YouTube's own choice alone). Focus opens the player's settings menu invisibly, presses the item
  only if it isn't already in the wanted state, and closes the menu. Items YouTube doesn't offer for a video are skipped
  (it retries a few times in case they load late). Matches the English menu labels; untested on live YouTube.
- Ambient mode already has its switch (Player tab, "Hide YouTube's glow around the video").

## 1.2.3 — auto volume turns loud streams down properly (Brave/Chrome; Firefox to follow)

- Fixed: auto volume barely turned loud streams down. It averaged the level including pauses, so a loud talker with
  normal gaps between sentences was judged "medium": speech peaking at -5 dB was judged -15 to -20 dB and only turned
  down 2-4 dB. It now judges a stream by its louder moments (the level the loudest 20% of the last ~8 s reach), so
  pauses and quiet background don't count; the same loud talker is now turned down the full default -12 dB within
  2 seconds.
- Auto volume now turns DOWN faster than it turns up (4 dB/s down, 1.5 dB/s up): too loud is the worse mistake.
- Found while testing: the test streams were much quieter than real ones (ffmpeg's tone generator runs at about 1/8
  of full volume), so the earlier "loud" test stream sat below the target and a genuinely loud stream was never
  tested. `tests/loud-talker.mjs` now uses a realistically loud, speech-like stream.

## 1.2.2 — auto volume fixes (Brave/Chrome; Firefox to follow)

- Fixed: auto volume boosted streams that didn't need it and missed ones that did.
  - The player's volume slider lowers the sound before the extension hears it, so auto volume was judging the stream
    after your volume setting: with the player turned down, a loud stream looked quiet and got boosted (measured
    +13.5 dB on a loud stream at 25% player volume), and a quiet one could drop under the silence cut-off and never
    be boosted. It now takes the player volume back out and judges the stream's real loudness: the same stream gets
    the same correction at any player volume (loud +1.9 dB, quiet +18 dB, at both 25% and 100%).
  - It carried over between streams: the player is reused on a channel change, so a loud stream after a quiet one
    started boosted (+15.8 dB). It now starts fresh on every new stream.
  - A new stream settles within about a second, instead of creeping at 1.5 dB/s for 10+ s; then it stays slow and
    steady.
- Test: `tests/auto-volume.mjs` (loud/quiet at 25% and 100% player volume, and switching streams).

## 1.2.1 — audio controls work independently (Brave/Chrome; Firefox to follow)

- Fixed: every audio control only worked while "Even out the volume" was on. Now each works on its own:
  **Even out the volume** = the compressor and its strength only; **Auto volume** = its own switch, with its two limit
  sliders; **Boost / reduce** = no switch, always applies when not 0 dB. The limiter and soft ceiling stay at the end
  whenever anything is changing the sound, so boost alone still can't clip. With all three off/0, a video isn't
  touched at all.
- Test: `tests/independent.mjs` (boost, reduce and auto volume each with even-out OFF; +24 dB boost alone doesn't clip;
  everything off = untouched).

## 1.2.0 — auto volume limits (Brave/Chrome; Firefox to follow)

- **Auto volume limits**, as two sliders on the Audio tab: the most it may turn a video up (0 to +24 dB, default +18)
  and down (0 to -24 dB, default -12). Lowering a limit while auto volume is already past it snaps to the new limit
  at once, instead of drifting there at 1.5 dB per second.
- **Boost / reduce volume** is now a slider too (-24 to +24 dB in 1 dB steps, was a drop-down in 6 dB steps).
- Fixed: Leveling strength showed "Off (YouTube default)" when none was chosen, while the audio engine actually used
  Medium. It now shows Medium, and has no "Off" (the switch above it turns leveling off).
- Test: `tests/auto-limits.mjs` (limit holds; raising it lets auto volume go further; lowering it snaps at once).

## 1.1.1 — bug and performance check (Brave/Chrome; Firefox to follow)

- **Fixed: the audio engine took over every video even with the Audio tab switched off.** On your first click, each
  YouTube video's sound was routed through the audio engine in pass-through mode. That broke the "nothing runs
  unless switched on" rule, and couldn't be undone for that video (a browser only lets audio be taken over once).
  Now a video is only taken over once you switch audio on.
- **Faster:** the audio engine no longer searches the page for videos on every page change (each new video already
  announces itself when it starts playing), and its 4-times-a-second loop only runs while auto volume needs it, not
  forever on every tab.
- **Faster:** the Reverse playlist button no longer re-checks the page on every change of every page; only on pages
  with a playlist, at most once per frame.
- Checked with a CPU profile on a busy page (a video plus ~30 chat-like additions a second): Focus's own code was
  already light (~3.6 ms per 10 s with your settings) and stays so; audio.js no longer shows up when audio is off.

## 1.1.0 — Audio tab

New **Audio** tab, using the browser's own audio processing (nothing is sent anywhere):
- **Even out the volume** — quiets loud moments, lifts quiet ones.
- **Leveling strength** — Light / Medium / Strong. Deliberately gentle: after listening tests the earlier scales
  sounded over-processed, so the whole scale moved down twice and what was once the gentlest setting is now Strong.
  At this gentleness the three steps differ mainly in overall level; for sheer loudness use Boost, not a higher
  strength.
- **Auto volume** — slowly turns quiet videos up and loud ones down (up to +18/-12 dB, max 1.5 dB per second,
  ignoring silence).
- **Boost / reduce volume** — -24 dB (6%) to +24 dB (1585%).

A limiter and soft ceiling keep the output at or below -1 dB however far Boost is pushed, so it can't clip, and
YouTube's own volume control keeps working on top. Audio is only taken over once the browser allows the page to
play sound, so a video is never left silent. Same engine as Leveler for Twitch.

## 1.1.0 — audio leveling

New **Audio** tab, the same engine as the Leveler for Twitch extension, applied to YouTube:
- **Even out the volume** — quiets loud moments, lifts quiet ones (Light / Medium / Strong).
- **Auto volume** — slowly turns quiet videos up and loud ones down (up to +18/−12 dB, max 1.5 dB per second,
  ignoring silence).
- **Boost / reduce volume** — −24 dB (6%) to +24 dB (1585%).

All of it is off unless switched on. A limiter and soft ceiling keep the output at or below −1 dB however far boost
is pushed, and YouTube's own volume control still works on top. Audio is only taken over once the browser allows
sound (normally your first click), so a video is never left silent. Nothing is sent anywhere — this is the
browser's own audio processing. Files: `src/audio/`; tests: `tests/audio.mjs`.

Note: ImprovedTube's `player_loudness_normalization` setting is still ignored (it only ever acted when switched
*off*); this replaces it with something that actually works.

## 1.0.0 — first release (Brave/Chrome and Firefox)

Rewrite of the ImprovedTube personal build: same settings, carried over as `FEATURES.md` lists, rebuilt from
scratch around the lessons from that build (see `DESIGN.md`). AI Filter and Sponsor Skip are the same code,
unchanged. 45 ImprovedTube settings, 2 new ones, plus AI Filter and Sponsor Skip.

### New, not in ImprovedTube
- **Live chat scrolls with the video** (Layout tab). On live streams in theater mode, chat stays beside the video
  and scrolls away with it instead of being pinned to the screen.
- **My browser uses Auto Dark Mode for websites** (Layout tab). Switches the progress bar's Yellow/White and the
  volume slider to shades that stay visible under Brave/Chrome's automatic dark mode for websites; off by default,
  for browsers without it.
- **Don't autoplay videos when opened** (Player tab; ImprovedTube's "Force autoplay off", not in the original
  backup). Not in playlists.

### Design choices carried over from testing (see `DESIGN.md` for the problem each one fixes)
- Layout (theater mode, player size, header, colours, dark theme) is CSS-first and applied before the page draws:
  no flashing through YouTube's normal layout on the way to the final one, including the first video after
  starting the browser.
- No shared files, no script tags, runs in the main frame only: no "Unsafe attempt to load URL" errors, and the
  extension's files and ID aren't exposed to YouTube's page.
- Every setting is opt-in; nothing runs just because its value is missing.
- The AI Filter only re-checks changed video cards, not the whole page on every change.
- Settings are saved one change at a time through the background script, so two tabs saving at once can't
  overwrite each other.
- Sponsor Skip's lookup sends only a 4-character hash prefix, from the background script (required in Brave).

### Fixed during testing (0.1.0 → 0.2.3)
- A blocked Reverse-playlist button (YouTube's Trusted Types rule) was stopping theater mode, quality, subtitles,
  auto-dubbing and autoplay from running at all; each feature now runs independently.
- Theater mode could fail to engage on a slow first load; it now waits for and confirms the real state.
- The video didn't resize to fill the player after a layout change (YouTube's player needs a "resize" signal).
- Switching to another program (not just losing focus) no longer changes playback quality and flashes the video.
- The Reverse playlist button now sits in the playlist header's button row, not on its own half-hidden line.
- The settings popup is a fixed size; tabs no longer resize or rewrap it.
- Sponsor Skip's marks are solid and drawn above every layer YouTube puts on the progress bar.
- "Don't autoplay" videos no longer show a black player; it pauses through YouTube's own player and keeps the
  thumbnail visible.
- All 19 progress-bar colours ported (not just the one in the original backup).
- Colours and the volume slider checked against Brave's Auto Dark Mode for Web Contents, which silently darkens
  light page-styled colours (verified by reading pixels off the rendered page, not just computed styles).

### Name and icon
Focus for YouTube — "Just the video, nothing else." Original artwork (a lens ring and play triangle); no YouTube
name or logo.

---
Full session-by-session detail, including every test result, is in `PROGRESS.md`.
