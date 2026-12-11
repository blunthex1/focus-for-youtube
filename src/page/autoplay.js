// Autoplay off: videos when opened ("Don't autoplay videos when opened", player_autoplay_disable) and channel
// trailers (channel_trailer_autoplay = false). MAIN world, so it can pause through YouTube's own player
// (pauseVideo(), as ImprovedTube functions.js "AUTOPLAY DISABLE" does): pausing the <video> element directly from
// outside left a black player, because YouTube had already removed the thumbnail and no frame had been drawn yet.
// While a video is held this way, YouTube's thumbnail cover is kept visible until you press play.
// A video counts as started by you only after a click or key press ON ITS OWN PAGE (the thumbnail you clicked to
// open it doesn't count), like ImprovedTube's check of the page address.
import { CHANNEL_ANY, CHANNEL_TAB, YT } from '../youtube/dom.js';

let s = {};
export function autoplaySettings(next) { s = next; }

const HELD = 'it-autoplay-held';
let interactedOn = null;
// real input only: YouTube's own scripts can send made-up clicks and key presses, which must not count as you starting the video
addEventListener('pointerdown', (e) => { if (e.isTrusted) interactedOn = location.href; }, true);
addEventListener('keydown', (e) => { if (e.isTrusted) interactedOn = location.href; }, true);
const youStartedIt = () => interactedOn === location.href;

document.addEventListener('play', (e) => {
  const v = e.target;
  if (!(v instanceof HTMLVideoElement)) return;
  const player = v.closest('.html5-video-player');
  if (!player || player.classList.contains('ad-showing')) return;
  if (youStartedIt()) { player.removeAttribute(HELD); return; }
  const onVideo = location.pathname === '/watch' && !/[?&]list=/.test(location.search); // not in playlists (as ImprovedTube)
  const onChannelHome = CHANNEL_ANY.test(location.pathname) && !CHANNEL_TAB.test(location.pathname);
  if (!((s.player_autoplay_disable === true && onVideo) || (s.channel_trailer_autoplay === false && onChannelHome))) return;
  player.setAttribute(HELD, '');
  try { player.pauseVideo(); } catch { v.pause(); }
  if (!v.paused) v.pause(); // in case the player API isn't ready yet
}, true);

// leaving the page: nothing is held any more
document.addEventListener(YT.navigateStart, () => document.querySelectorAll('[' + HELD + ']').forEach((p) => p.removeAttribute(HELD)));
