// Settings this extension understands. Names match ImprovedTube's, so ImprovedTube settings backups import as-is
// and ImprovedTube fixes map 1:1 (upstream-map.json). Every setting starts OFF (null/false) and only does something
// once it has an explicit value: no "on unless switched off" (see DESIGN.md).
// Generated from FEATURES.md; labels are ImprovedTube's menu names.

export const SETTINGS = {
  "audio_leveler": { "type": "bool", "off": null, "label": "Even out the volume (not an ImprovedTube setting)", "group": "Audio" },
  "audio_strength": { "type": "choice", "off": null, "label": "Leveling strength", "group": "Audio" },
  "audio_auto_volume": { "type": "bool", "off": null, "label": "Auto volume", "group": "Audio" },
  "stable_volume": { "type": "choice", "off": null, "label": "YouTube Stable volume (on/off)", "group": "Audio" },
  "voice_boost": { "type": "choice", "off": null, "label": "YouTube Voice boost (on/off)", "group": "Audio" },
  "audio_boost": { "type": "choice", "off": null, "label": "Boost (dB)", "group": "Audio" },
  "audio_auto_min": { "type": "choice", "off": null, "label": "Auto volume: most it may turn down (dB)", "group": "Audio" },
  "audio_auto_max": { "type": "choice", "off": null, "label": "Auto volume: most it may turn up (dB)", "group": "Audio" },

  "auto_dark_colors": { "type": "bool", "off": null, "label": "Browser uses Auto Dark Mode for websites (not an ImprovedTube setting)", "group": "Layout" },
  "live_chat_scroll": { "type": "bool", "off": null, "label": "Live chat scrolls with the video (not an ImprovedTube setting)", "group": "Layout" },
  "player_autoplay_disable": { "type": "bool", "off": null, "label": "Force autoplay off", "group": "Player" },
  "playlist_reversed_active": { "type": "bool", "off": false, "label": "Reverse button state (remembered)", "group": "Playlist", "hidden": true },
  "ambient_lighting": {
    "type": "bool",
    "off": false,
    "label": "Ambient lighting",
    "group": "Player"
  },
  "change_thumbnails_per_row": {
    "type": "choice",
    "off": null,
    "label": "Thumbnails per Row",
    "group": "General > Thumbnails"
  },
  "channel_default_tab": {
    "type": "choice",
    "off": null,
    "label": "Default channel tab",
    "group": "Channel"
  },
  "channel_trailer_autoplay": {
    "type": "bool",
    "off": false,
    "label": "Trailer autoplay",
    "group": "Channel"
  },
  "day_of_week": {
    "type": "bool",
    "off": false,
    "label": "Display day of the week",
    "group": "Appearance > Details"
  },
  "disable_auto_dubbing": {
    "type": "bool",
    "off": false,
    "label": "Disable auto-dubbing",
    "group": "Player"
  },
  "forced_theater_mode": {
    "type": "bool",
    "off": false,
    "label": "Force Theater Mode",
    "group": "Appearance > Player"
  },
  "full_screen_quality": {
    "type": "choice",
    "off": null,
    "label": "Fullscreen quality",
    "group": "Player"
  },
  "header_position": {
    "type": "choice",
    "off": null,
    "label": "Position",
    "group": "Appearance > Header"
  },
  "hide_ai_summary": {
    "type": "bool",
    "off": false,
    "label": "Hide AI Summaries",
    "group": "General"
  },
  "hide_ask_button": {
    "type": "choice",
    "off": null,
    "label": "Ask",
    "group": "Appearance > Buttons"
  },
  "hide_clip_button": {
    "type": "choice",
    "off": null,
    "label": "Clip",
    "group": "Appearance > Buttons"
  },
  "hide_download_button": {
    "type": "choice",
    "off": null,
    "label": "Download",
    "group": "Appearance > Buttons"
  },
  "hide_includes_paid_promotion": {
    "type": "bool",
    "off": false,
    "label": "Hide \"Includes Paid Promotion\"",
    "group": "Appearance > Player"
  },
  "hide_more_button": {
    "type": "bool",
    "off": false,
    "label": "Hide '...'",
    "group": "Appearance > Buttons"
  },
  "hide_report_button": {
    "type": "choice",
    "off": null,
    "label": "Report",
    "group": "Appearance > Buttons"
  },
  "hide_save_button": {
    "type": "choice",
    "off": null,
    "label": "Save",
    "group": "Appearance > Buttons"
  },
  "hide_share_button": {
    "type": "choice",
    "off": null,
    "label": "Share",
    "group": "Appearance > Buttons"
  },
  "hide_thanks_button": {
    "type": "choice",
    "off": null,
    "label": "Thanks",
    "group": "Appearance > Buttons"
  },
  "hide_voice_search_button": {
    "type": "bool",
    "off": false,
    "label": "Hide voice search button",
    "group": "Appearance > Header"
  },
  "join": {
    "type": "choice",
    "off": null,
    "label": "Join",
    "group": "Appearance > Buttons"
  },
  "player_color": {
    "type": "choice",
    "off": null,
    "label": "Progress bar color",
    "group": "Appearance > Player"
  },
  "player_hide_annotations": {
    "type": "bool",
    "off": false,
    "label": "Hide annotations",
    "group": "Appearance > Player"
  },
  "player_hide_cards": {
    "type": "bool",
    "off": false,
    "label": "Hide cards",
    "group": "Appearance > Player"
  },
  "player_loudness_normalization": {
    "type": "bool",
    "off": false,
    "label": "Loudness normalization",
    "group": "Player"
  },
  "player_quality": {
    "type": "choice",
    "off": null,
    "label": "Quality",
    "group": "Player"
  },
  "player_quality_playlist": {
    "type": "choice",
    "off": null,
    "label": "Playlist quality",
    "group": "Player"
  },
  "player_quality_without_focus": {
    "type": "choice",
    "off": null,
    "label": "Quality without focus",
    "group": "Player"
  },
  "player_size": {
    "type": "choice",
    "off": null,
    "label": "Player size",
    "group": "Appearance > Player"
  },
  "player_subtitles": {
    "type": "choice",
    "off": null,
    "label": "Subtitles",
    "group": "Player > Subtitles"
  },
  "player_transparent_background": {
    "type": "bool",
    "off": false,
    "label": "Transparent background",
    "group": "Appearance > Player"
  },
  "playlist_reverse": {
    "type": "bool",
    "off": false,
    "label": "Reverse",
    "group": "Playlist"
  },
  "popup_ad": {
    "type": "bool",
    "off": false,
    "label": "Pop-up ad: Hide",
    "group": "Appearance"
  },
  "purchase": {
    "type": "choice",
    "off": null,
    "label": "Purchase",
    "group": "Appearance > Buttons"
  },
  "hide_explore_topics": { "type": "bool", "off": null, "label": "Hide the \"Explore more topics\" section on the home page", "group": "General" },
  "disable_hover_preview": { "type": "bool", "off": null, "label": "Turn off the video preview that plays when you hover a thumbnail", "group": "General" },
  "disable_page_transition": { "type": "bool", "off": null, "label": "Turn off the thumbnail zoom animation", "group": "Layout" },
  "fit_recheck": { "type": "bool", "off": null, "label": "Correct a small player on first load", "group": "Layout" },
  "fit_trace": { "type": "bool", "off": null, "label": "Record a size log of the first 15 s of each video (for bug reports)", "group": "Layout" },
  "autoplay_trace": { "type": "bool", "off": null, "label": "Record what happens with autoplay (for bug reports)", "group": "Layout" },
  "controls_trace": { "type": "bool", "off": null, "label": "Record when the player controls pop up (for bug reports)", "group": "Layout" },
  "fit_without_theater": { "type": "bool", "off": null, "label": "Fit to window without theater mode", "group": "Layout" },
  "hide_related_sidebar": { "type": "bool", "off": null, "label": "Hide the recommended videos beside the video", "group": "General" },
  "hide_members_only": { "type": "bool", "off": null, "label": "Hide Members-only videos in feeds", "group": "General" },
  "hide_premieres": { "type": "bool", "off": null, "label": "Hide premieres and upcoming videos in feeds", "group": "General" },
  "hide_sign_in": { "type": "bool", "off": null, "label": "Hide the Sign in buttons (top bar and left menu)", "group": "General" },
  "hide_free_movies": { "type": "bool", "off": null, "label": "Hide the \"Free movies\" shelf on the home page", "group": "General" },
  "hide_top_news": { "type": "bool", "off": null, "label": "Hide the \"Top news\" shelf on the home page", "group": "General" },
  "remove_home_page_shorts": {
    "type": "bool",
    "off": false,
    "label": "Hide Shorts on the home page",
    "group": "General"
  },
  "remove_subscriptions_live_streams": {
    "type": "bool",
    "off": false,
    "label": "Hide live streams at 'Subscriptions'",
    "group": "General"
  },
  "remove_subscriptions_shorts": {
    "type": "bool",
    "off": false,
    "label": "at 'Subscriptions'",
    "group": "General"
  },
  "remove_trending_shorts": {
    "type": "bool",
    "off": false,
    "label": "at 'Trending'",
    "group": "General"
  },
  "side_panels": {
    "type": "choice",
    "off": null,
    "label": "Side panels (Watch later, In this video, ...)",
    "group": "Appearance > Sidebar"
  },
  "wrap_video_info": { "type": "bool", "off": null, "label": "Show the full channel / views / upload time (wrap instead of cutting off)", "group": "Layout" },
  "squared_thumbnails": {
    "type": "bool",
    "off": false,
    "label": "Squared thumbnails",
    "group": "General > Thumbnails"
  },
  "subscribe": {
    "type": "choice",
    "off": null,
    "label": "Subscribe",
    "group": "Appearance > Buttons"
  },
  "theme": {
    "type": "choice",
    "off": null,
    "label": "theme",
    "group": ""
  },
  "theme_primary_color": {
    "type": "color",
    "off": null,
    "label": "Primary color",
    "group": "Themes"
  },
  "theme_secondary_color": {
    "type": "color",
    "off": null,
    "label": "Secondary color",
    "group": "Themes"
  },
  "up_next_autoplay": {
    "type": "bool",
    "off": false,
    "label": "Up next autoplay",
    "group": "Player"
  }
};

export const KNOWN = new Set(Object.keys(SETTINGS));

/** Keep only known settings with sensible values; unknown keys (e.g. from an ImprovedTube backup) are dropped. */
export function sanitize(raw) {
  const out = {};
  for (const [key, def] of Object.entries(SETTINGS)) {
    const v = raw ? raw[key] : undefined;
    // true / false only when explicitly saved; missing stays null (does nothing). Matters for settings where
    // "false" itself does something, e.g. ambient_lighting=false hides YouTube's glow.
    if (def.type === 'bool') out[key] = v === true ? true : v === false ? false : null;
    else if (def.type === 'color') out[key] = Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? v : null;
    else out[key] = typeof v === 'string' || typeof v === 'number' ? String(v) : null;
  }
  return out;
}

/** The <html> attribute a setting is exposed as, e.g. player_size -> it-player-size (same as ImprovedTube, so the
 *  ported CSS works unchanged). Colors aren't exposed as attributes. */
export function attributeName(key) {
  return 'it-' + key.replace(/_/g, '-');
}
