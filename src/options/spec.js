// What the settings page shows. Only choices that actually work are offered: settings done with ported styling
// only have the styles for the value in FEATURES.md, so they appear as a single on/off switch for that value.
// "value" = what's saved when the switch is on (off saves nothing: the setting is removed, so it does nothing).
const Q = [['tiny', '144p'], ['small', '240p'], ['medium', '360p'], ['large', '480p'], ['hd720', '720p'], ['hd1080', '1080p'],
  ['hd1440', '1440p'], ['hd2160', '2160p (4K)'], ['hd2880', '2880p'], ['highres', '4320p (8K)']];

// Tabs: Layout (the page and the player's place on it), Player (playback and the progress bar), Hide (things taken off
// the page, in three groups), Channels, Audio. A `group` on an item starts a heading in the list.
export const SECTIONS = [
  { title: 'Layout', items: [
    { key: 'forced_theater_mode', label: 'Always use theater mode', value: true },
    { key: 'player_size', label: 'Player fits the window', value: 'fit_to_window' },
    { key: 'fit_without_theater', label: 'Fit to window without theater mode (needs "Player fits the window")', value: true },
    { key: 'fit_recheck', label: 'Correct a small player on first load (needs "Player fits the window")', value: true },
    { key: 'header_position', label: 'Hide the header on video pages', value: 'hidden_on_video_page' },
    { key: 'side_panels', label: 'Side panels collapse instead of closing', value: 'collapsed' },
    { key: 'live_chat_scroll', label: 'Live chat scrolls with the video (not pinned to the screen)', value: true },
    { key: 'theme', label: 'Dark theme', value: 'dark' },
    { key: 'change_thumbnails_per_row', label: 'Thumbnails per row', choices: [2, 3, 4, 5, 6, 7, 8].map((n) => [String(n), String(n)]) },
    { key: 'wrap_video_info', label: 'Show the full channel, views and upload time under videos (wrap instead of cutting off)', value: true },
    { key: 'squared_thumbnails', label: 'Square thumbnail corners', value: true },
    { key: 'day_of_week', label: 'Show the day of the week by the upload date', value: true },
    { key: 'disable_page_transition', label: 'Turn off the thumbnail zoom animation', value: true },
  ] },
  { title: 'Player', items: [
    { key: 'player_quality', label: 'Quality', choices: Q },
    { key: 'player_quality_playlist', label: 'Quality in playlists', choices: Q },
    { key: 'full_screen_quality', label: 'Quality in fullscreen', choices: Q },
    { key: 'player_quality_without_focus', label: 'Quality while the tab is in the background', choices: Q },
    { key: 'player_subtitles', label: 'Turn subtitles off', value: 'disabled' },
    { key: 'player_autoplay_disable', label: "Don't autoplay videos when opened", value: true },
    { key: 'disable_auto_dubbing', label: 'Keep the original audio (no auto-dubbing)', value: true },
    { key: 'up_next_autoplay', label: 'Turn off up-next autoplay', value: false },
    { key: 'player_color', label: 'Progress bar color', choices: [['red', 'Red'], ['pink', 'Pink'], ['purple', 'Purple'], ['deep_purple', 'Deep purple'],
      ['indigo', 'Indigo'], ['blue', 'Blue'], ['light_blue', 'Light blue'], ['cyan', 'Cyan'], ['teal', 'Teal'], ['green', 'Green'], ['light_green', 'Light green'],
      ['lime', 'Lime'], ['yellow', 'Yellow'], ['amber', 'Amber'], ['orange', 'Orange'], ['deep_orange', 'Deep orange'], ['brown', 'Brown'],
      ['blue_gray', 'Blue gray'], ['white', 'White']] },
    { key: 'auto_dark_colors', label: 'My browser uses Auto Dark Mode for websites (keeps Yellow and White visible)', value: true },
    { key: 'player_transparent_background', label: 'Transparent player background', value: true },
  ] },
  { title: 'Hide', items: [
    { key: 'hide_ai_summary', group: 'Feeds and home page', label: 'AI summaries', value: true },
    { key: 'hide_explore_topics', group: 'Feeds and home page', label: '"Explore more topics" section on the home page', value: true },
    { key: 'hide_free_movies', group: 'Feeds and home page', label: '"Free movies" shelf on the home page (Free Primetime movies and similar)', value: true },
    { key: 'hide_top_news', group: 'Feeds and home page', label: '"Top news" shelf on the home page (also Breaking / Latest news and Top stories)', value: true },
    { key: 'remove_home_page_shorts', group: 'Feeds and home page', label: 'Shorts on the home page', value: true },
    { key: 'remove_subscriptions_shorts', group: 'Feeds and home page', label: 'Shorts in subscriptions', value: true },
    { key: 'remove_trending_shorts', group: 'Feeds and home page', label: 'Shorts in trending', value: true },
    { key: 'remove_subscriptions_live_streams', group: 'Feeds and home page', label: 'Live streams in subscriptions', value: true },
    { key: 'hide_voice_search_button', group: 'Feeds and home page', label: 'Voice search button', value: true },
    { key: 'hide_sign_in', group: 'Feeds and home page', label: 'Sign in button (top bar) and the "Sign in to like videos" box (left menu)', value: true },
    { key: 'hide_members_only', group: 'Feeds and home page', label: 'Members-only videos (everywhere, including channel pages)', value: true },
    { key: 'hide_premieres', group: 'Feeds and home page', label: 'Premieres and upcoming videos (everywhere, including channel pages)', value: true },
    { key: 'disable_hover_preview', group: 'Feeds and home page', label: 'Video preview that plays when you hover a thumbnail (turn it off)', value: true },
    { key: 'hide_related_sidebar', group: 'Video page', label: 'Recommended videos beside the video (live chat and playlists stay)', value: true },
    { key: 'subscribe', group: 'Video page', label: 'Subscribe button', value: 'hidden' },
    { key: 'join', group: 'Video page', label: 'Join button', value: 'hidden' },
    { key: 'purchase', group: 'Video page', label: 'Purchase button', value: 'hidden' },
    { key: 'hide_share_button', group: 'Video page', label: 'Share button', value: 'hidden' },
    { key: 'hide_ask_button', group: 'Video page', label: 'Ask button', value: 'hidden' },
    { key: 'hide_download_button', group: 'Video page', label: 'Download button', value: 'hidden' },
    { key: 'hide_thanks_button', group: 'Video page', label: 'Thanks button', value: 'hidden' },
    { key: 'hide_clip_button', group: 'Video page', label: 'Clip button', value: 'hidden' },
    { key: 'hide_save_button', group: 'Video page', label: 'Save button', value: 'hidden' },
    { key: 'hide_report_button', group: 'Video page', label: 'Report button', value: 'hidden' },
    { key: 'hide_more_button', group: 'Video page', label: '"…" (more) button', value: true },
    { key: 'ambient_lighting', group: 'Player clutter', label: "Hide YouTube's glow around the video (black bars)", value: false },
    { key: 'player_hide_annotations', group: 'Player clutter', label: 'Hide annotations', value: true },
    { key: 'player_hide_cards', group: 'Player clutter', label: 'Hide cards', value: true },
    { key: 'hide_includes_paid_promotion', group: 'Player clutter', label: 'Hide "Includes paid promotion"', value: true },
    { key: 'popup_ad', group: 'Player clutter', label: 'Hide pop-up ads', value: true },
  ] },
  { title: 'Channels', items: [
    { key: 'channel_default_tab', label: 'Channels open on', choices: [['/videos', 'Videos'], ['/shorts', 'Shorts'], ['/streams', 'Live'], ['/playlists', 'Playlists'], ['/community', 'Community'], ['/about', 'About']] },
    { key: 'channel_trailer_autoplay', label: "Don't autoplay channel trailers", value: false },
    { key: 'playlist_reverse', label: 'Reverse button in playlists', value: true },
  ] },
  // Not ImprovedTube settings: the browser's own audio processing, so quiet videos aren't a reach for the volume.
  { title: 'Audio', items: [
    { key: 'audio_leveler', label: 'Even out the volume (quiets loud moments, lifts quiet ones)', value: true },
    { key: 'audio_strength', label: 'Leveling strength', choices: [['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']], def: 'medium', noOff: true },
    { key: 'audio_auto_volume', label: 'Auto volume (slowly evens out quiet and loud videos)', value: true },
    { key: 'audio_auto_max', label: 'Auto volume: most it may turn up', slider: { min: 0, max: 24, def: 18 } },
    { key: 'audio_auto_min', label: 'Auto volume: most it may turn down', slider: { min: -24, max: 0, def: -12 } },
    { key: 'stable_volume', label: "YouTube's Stable volume", choices: [['on', 'Always on'], ['off', 'Always off']] },
    { key: 'voice_boost', label: "YouTube's Voice boost", choices: [['on', 'Always on'], ['off', 'Always off']] },
    { key: 'audio_boost', label: 'Boost / reduce volume', slider: { min: -24, max: 24, def: 0 } },
  ] },
];

// Diagnostics switches: shown on the Tools tab, above the logs they fill (both off by default).
export const DIAGNOSTICS = [
  { key: 'fit_trace', label: 'Record a size log of the first 15 s of each video (needs "Player fits the window")', value: true },
  { key: 'autoplay_trace', label: 'Record what happens with autoplay (switch state, last seconds, end of video)', value: true },
  { key: 'controls_trace', label: 'Record when the player controls pop up, with what happened just before', value: true },
];
