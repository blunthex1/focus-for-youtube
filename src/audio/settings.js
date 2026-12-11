export const PRESETS = {
  // DynamicsCompressor values: threshold/knee in dB, ratio, attack/release in seconds, makeup gain in dB.
  // Deliberately subtle after listening tests: each earlier scale was too aggressive, so the whole thing moved down
  // again and what used to be the gentlest setting is now Strong. For sheer loudness use Boost, not a higher
  // strength — strength is only about evening out the difference between loud and quiet.
  light: { threshold: -29, knee: 30, ratio: 1.8, attack: 0.012, release: 0.35, makeup: 1.5 },
  medium: { threshold: -32, knee: 30, ratio: 2.1, attack: 0.01, release: 0.3, makeup: 2.2 },
  strong: { threshold: -35, knee: 30, ratio: 2.5, attack: 0.01, release: 0.3, makeup: 3 },
};

/** The audio settings, read out of Focus's own storage (keys: audio_leveler, audio_strength, audio_auto_volume,
 *  audio_boost). Off unless switched on, like every other setting here. */
export function audioSettings(all) {
  const a = all && typeof all === 'object' ? all : {};
  const strength = PRESETS[a.audio_strength] ? a.audio_strength : 'medium';
  const boost = Math.max(-24, Math.min(24, Math.round(Number(a.audio_boost) || 0)));
  // how far auto volume may turn the video down / up (dB); defaults -12 / +18
  const autoMin = a.audio_auto_min == null ? -12 : Math.max(-24, Math.min(0, Math.round(Number(a.audio_auto_min) || 0)));
  const autoMax = a.audio_auto_max == null ? 18 : Math.max(0, Math.min(24, Math.round(Number(a.audio_auto_max) || 0)));
  return { enabled: a.audio_leveler === true, strength, boost, autoVolume: a.audio_auto_volume === true, autoMin, autoMax };
}
