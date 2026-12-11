// Sponsor Skip: pure logic (settings, private lookup URL, picking segments). No DOM, so it can be tested in Node.
//
// Privacy: the lookup only ever sends the first 4 characters of the SHA-256 hash of the video ID
// ("k-anonymity", part of SponsorBlock's documented API). The server answers with the segments of every
// video whose hash starts the same way (usually thousands) and this extension picks out the right one
// locally. No user ID, no submissions, no votes, no cookies, no referrer.

export const SETTINGS_KEY = 'sponsorSkipSettings';
export const DEFAULT_SERVER = 'https://sponsor.ajay.app';

export const CATEGORIES = {
  sponsor: { label: 'Sponsor', color: '#00d400', help: 'Paid promotions and ad reads.' },
  selfpromo: { label: 'Self-promotion', color: '#ffff00', help: 'Merch, Patreon, their other channels.' },
  interaction: { label: 'Interaction reminder', color: '#cc00ff', help: '"Like and subscribe" reminders.' },
  intro: { label: 'Intro', color: '#00ffff', help: 'Intro animations with no real content.' },
  outro: { label: 'Endcards / credits', color: '#0202ed', help: 'End screens and credits.' },
  preview: { label: 'Preview / recap', color: '#008fd6', help: 'Clips of what is coming up or a recap.' },
  filler: { label: 'Filler tangent', color: '#7300ff', help: 'Off-topic tangents and jokes. Strict: off by default.' },
  music_offtopic: { label: 'Non-music part (music videos)', color: '#ff9900', help: 'Talking parts in music videos.' },
  poi_highlight: { label: 'Highlight', color: '#ff1684', help: 'The moment most people came for: a pink mark (SponsorBlock colour) on the progress bar, and a way to jump straight to it.' },
};

/** What to do with each category: 'auto' = skip automatically, 'button' = show a Skip button, 'off' = ignore. */
export const DEFAULT_SETTINGS = {
  enabled: true,
  categories: {
    sponsor: 'auto',
    selfpromo: 'auto',
    interaction: 'auto',
    intro: 'button',
    outro: 'button',
    preview: 'off',
    filler: 'off',
    music_offtopic: 'off',
    poi_highlight: 'off',
  },
  showMarkers: true, // coloured segments on the progress bar
  showNotice: true, // "Skipped sponsor · Undo" message
  seekBack: true, // seeking back into a part that was skipped plays it instead of skipping it again
  server: DEFAULT_SERVER,
};

const ACTIONS = new Set(['auto', 'button', 'off']);

export function normalizeServer(value) {
  try {
    const u = new URL(String(value || '').trim());
    if (u.protocol !== 'https:' || u.username || u.password) return DEFAULT_SERVER;
    return u.origin + u.pathname.replace(/\/+$/, '');
  } catch {
    return DEFAULT_SERVER;
  }
}

export function sanitizeSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_SETTINGS;
  const bool = (v, def) => (typeof v === 'boolean' ? v : def);
  const categories = {};
  for (const id of Object.keys(CATEGORIES)) {
    const v = r.categories?.[id];
    categories[id] = ACTIONS.has(v) ? v : d.categories[id];
  }
  return {
    enabled: bool(r.enabled, d.enabled),
    categories,
    showMarkers: bool(r.showMarkers, d.showMarkers),
    showNotice: bool(r.showNotice, d.showNotice),
    seekBack: bool(r.seekBack, d.seekBack),
    server: normalizeServer(r.server ?? d.server),
  };
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The lookup URL. Contains only a 4-character hash prefix, never the video ID. */
export function lookupUrl(server, prefix, settings) {
  const cats = Object.keys(CATEGORIES).filter((c) => settings.categories[c] !== 'off');
  const qs = new URLSearchParams({
    categories: JSON.stringify(cats),
    actionTypes: JSON.stringify(['skip', 'mute', 'poi']),
    service: 'YouTube',
  });
  return `${normalizeServer(server)}/api/skipSegments/${prefix}?${qs}`;
}

/** From the server's answer (segments for many videos), keep this video's usable segments, sorted. */
export function pickSegments(data, videoId, settings) {
  if (!Array.isArray(data)) return [];
  const entry = data.find((e) => e && e.videoID === videoId);
  const out = [];
  for (const s of entry?.segments || []) {
    if (!s || !Array.isArray(s.segment) || s.segment.length !== 2) continue;
    const [start, end] = s.segment.map(Number);
    const poi = s.actionType === 'poi' && s.category === 'poi_highlight';
    if (!Number.isFinite(start) || !Number.isFinite(end) || (!poi && end - start < 0.5) || start < 0) continue;
    const action = settings.categories[s.category];
    if (!action || action === 'off') continue;
    if (s.actionType !== 'skip' && s.actionType !== 'mute' && !poi) continue;
    out.push({
      id: String(s.UUID || `${s.category}:${start}`),
      start,
      end,
      category: s.category,
      actionType: s.actionType,
      action,
      videoDuration: Number(s.videoDuration) || 0,
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Segments were timed against a particular upload; if YouTube's duration differs a lot, they're stale. */
export function segmentsFitVideo(segments, duration) {
  if (!duration || !Number.isFinite(duration)) return segments;
  return segments.filter((s) => !s.videoDuration || Math.abs(s.videoDuration - duration) < 5);
}

/** The segment (if any) playback is inside right now. Small end margin so we never loop at the boundary. */
export function segmentAt(segments, t) {
  for (const s of segments) if (t >= s.start && t < s.end - 0.2) return s;
  return null;
}
