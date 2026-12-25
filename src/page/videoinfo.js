// The AI filter asks "which video is this?" before it reads a description. The player's own data holds the video
// id, channel and description together, so they can't come from two different videos (the page text can, for a
// moment, while YouTube swaps one video for the next). The answer is left on <html> for the filter to read.
export function videoInfo() {
  document.addEventListener('aif-video-ask', () => {
    const root = document.documentElement;
    let out = '';
    try {
      const d = document.querySelector('#movie_player')?.getPlayerResponse?.()?.videoDetails;
      if (d?.videoId) out = JSON.stringify({ videoId: d.videoId, channelId: d.channelId || '', author: d.author || '', title: String(d.title || '').slice(0, 200), description: String(d.shortDescription || '').slice(0, 5000) });
    } catch {}
    if (out) root.setAttribute('data-aif-video', out);
    else root.removeAttribute('data-aif-video');
  });
}
