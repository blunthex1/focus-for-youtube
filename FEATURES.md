# Feature list for the rewrite

Built from a list of ImprovedTube settings. Setting names are kept
identical to ImprovedTube's, so backups keep working and ImprovedTube fixes map 1:1 (see `upstream-map.json`).

| Setting (ImprovedTube name) | Value | Where in menu | ImprovedTube does it with | Plan |
| --- | --- | --- | --- | --- |
| `popup_ad` | `true` | Appearance › Pop-up ad: Hide | CSS | CSS only |
| `hide_ask_button` | `"hidden"` | Appearance > Buttons › Ask | CSS | CSS only |
| `hide_clip_button` | `"hidden"` | Appearance > Buttons › Clip | CSS | CSS only |
| `hide_download_button` | `"hidden"` | Appearance > Buttons › Download | CSS | CSS only |
| `hide_more_button` | `true` | Appearance > Buttons › Hide '...' | CSS | CSS only |
| `join` | `"hidden"` | Appearance > Buttons › Join | CSS+JS | CSS + content script |
| `purchase` | `"hidden"` | Appearance > Buttons › Purchase | CSS | CSS only |
| `hide_report_button` | `"hidden"` | Appearance > Buttons › Report | CSS | CSS only |
| `hide_save_button` | `"hidden"` | Appearance > Buttons › Save | CSS | CSS only |
| `hide_share_button` | `"hidden"` | Appearance > Buttons › Share | CSS | CSS only |
| `subscribe` | `"hidden"` | Appearance > Buttons › Subscribe | CSS+JS | CSS + content script |
| `hide_thanks_button` | `"hidden"` | Appearance > Buttons › Thanks | CSS | CSS only |
| `columns` | `false` | Appearance > Comments › Extra sidebar column (without moving the related videos, if the window is wide enough) | CSS+JS | nothing to build — false: nothing to build |
| `day_of_week` | `true` | Appearance > Details › Display day of the week | JS | content/page script |
| `hide_voice_search_button` | `true` | Appearance > Header › Hide voice search button | CSS | CSS only |
| `header_position` | `"hidden_on_video_page"` | Appearance > Header › Position | CSS+JS | CSS + content script |
| `forced_theater_mode` | `true` | Appearance > Player › Force Theater Mode | JS | content/page script — + wide=1 cookie (lesson from item 40) |
| `hide_includes_paid_promotion` | `true` | Appearance > Player › Hide "Includes Paid Promotion" | CSS | CSS only |
| `player_hide_annotations` | `true` | Appearance > Player › Hide annotations | CSS | CSS only |
| `player_hide_cards` | `true` | Appearance > Player › Hide cards | CSS | CSS only |
| `player_size` | `"fit_to_window"` | Appearance > Player › Player size | CSS+JS | CSS + content script — fit_to_window, CSS-first |
| `player_color` | `"light_blue"` | Appearance > Player › Progress bar color | CSS | CSS only |
| `player_transparent_background` | `true` | Appearance > Player › Transparent background | CSS | CSS only |
| `side_panels` | `"collapsed"` | Appearance > Sidebar › Side panels (Watch later, In this video, ...) | CSS+JS | CSS + content script |
| `channel_default_tab` | `"/videos"` | Channel › Default channel tab | JS | content/page script |
| `channel_trailer_autoplay` | `false` | Channel › Trailer autoplay | JS | content/page script — false = stop channel trailer autoplay |
| `hide_ai_summary` | `true` | General › Hide AI Summaries | CSS | CSS only |
| `remove_home_page_shorts` | `true` | General › Hide Shorts on the home page | CSS | CSS only |
| `remove_subscriptions_live_streams` | `true` | General › Hide live streams at 'Subscriptions' | CSS | CSS only |
| `improvedtube_youtube_icon` | `"disabled"` | General › ImprovedTube icon on YouTube | JS | nothing to build — disabled: nothing to build |
| `ads` | `"all_videos"` | General › Video Ads | CSS+JS | nothing to build — 'all_videos' = YouTube ads untouched (Brave Shields blocks) |
| `remove_subscriptions_shorts` | `true` | General › at 'Subscriptions' | CSS | CSS only |
| `remove_trending_shorts` | `true` | General › at 'Trending' | CSS | CSS only |
| `show_last_watched_overlay` | `false` | General > Thumbnails › Show 'Last watched' overlay on thumbnails | JS | nothing to build — off: nothing to build |
| `squared_thumbnails` | `true` | General > Thumbnails › Squared thumbnails | CSS | CSS only |
| `change_thumbnails_per_row` | `"5"` | General > Thumbnails › Thumbnails per Row | CSS+JS | CSS + content script |
| `last_watched_format` | `"exact"` | General > Thumbnails › Time format | JS | nothing to build — only used by the overlay |
| `ambient_lighting` | `false` | Player › Ambient lighting | CSS | CSS only — false = hide YouTube glow (#cinematics) |
| `disable_auto_dubbing` | `true` | Player › Disable auto-dubbing | JS | content/page script |
| `full_screen_quality` | `"hd720"` | Player › Fullscreen quality | JS | content/page script |
| `player_loudness_normalization` | `true` | Player › Loudness normalization | JS | content/page script |
| `player_quality_playlist` | `"hd720"` | Player › Playlist quality | JS | content/page script |
| `player_quality` | `"hd720"` | Player › Quality | JS | content/page script |
| `player_quality_without_focus` | `"large"` | Player › Quality without focus | JS | content/page script |
| `up_next_autoplay` | `false` | Player › Up next autoplay | JS | content/page script — false = keep autoplay switch off |
| `player_subtitles` | `"disabled"` | Player > Subtitles › Subtitles | CSS+JS | CSS + content script |
| `playlist_reverse` | `true` | Playlist › Reverse | JS | content/page script |
| `theme_primary_color` | `[2, 2, 2]` | Themes › Primary color | JS | content/page script — with theme=dark |
| `theme_secondary_color` | `[1, 1, 1]` | Themes › Secondary color | JS | content/page script — with theme=dark |
| `theme` | `"dark"` | Themes | JS | content script — with the two theme colors |

Plus the two personal-build features, carried over as they are: **AI Filter** and **Sponsor Skip**.

| `player_autoplay_disable` | `true` | Player › Force autoplay off | JS | content script — added on request after the first test (not in the original list) |
| `live_chat_scroll` | `true` | (not in ImprovedTube) | — | content script — requested: live chat stays beside the video and scrolls away with it instead of being pinned to the screen (YouTube's [fixed-panels] layout) |
| `auto_dark_colors` | `true` | (not in ImprovedTube) | — | CSS — requested: with the browser's Auto Dark Mode for websites on, use progress bar shades it leaves visible (Yellow #f9e000, White #cccccc) |
| `stable_volume`, `voice_boost` | — | (not in ImprovedTube) | — | page script `enhance.js` — switches YouTube's own Stable volume / Voice boost via the player's settings menu (1.2.4) |
| `audio_leveler`, `audio_strength`, `audio_auto_volume`, `audio_boost` | — | (not in ImprovedTube) | — | content script — evens out volume, auto volume and boost, using the browser's own audio processing (1.1.0) |

**To build: {len(build)+1} ImprovedTube settings + AI Filter + Sponsor Skip.**
