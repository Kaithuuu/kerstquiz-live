export function resolveEmbedUrl(rawUrl: string): { url: string; kind: 'video' | 'spotify' | 'iframe' } | null {
  const trimmed = rawUrl.trim();

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // YouTube: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID
  if (host === 'youtube.com' || host === 'www.youtube.com') {
    const params = parsed.searchParams;
    const v = params.get('v');
    if (v) {
      return { url: `https://www.youtube-nocookie.com/embed/${v}?rel=0`, kind: 'video' };
    }

    // shorts/ID or embed/ID
    const match = path.match(/^\/(?:shorts|embed)\/([^/?]+)/);
    if (match) {
      return { url: `https://www.youtube-nocookie.com/embed/${match[1]}?rel=0`, kind: 'video' };
    }
  } else if (host === 'youtu.be') {
    const id = path.slice(1).split('?')[0];
    if (id) {
      return { url: `https://www.youtube-nocookie.com/embed/${id}?rel=0`, kind: 'video' };
    }
  }

  // Vimeo: vimeo.com/ID or player.vimeo.com/video/ID
  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    const match = path.match(/^\/(\d+)/);
    if (match) {
      return { url: `https://player.vimeo.com/video/${match[1]}`, kind: 'video' };
    }
  } else if (host === 'player.vimeo.com') {
    const match = path.match(/^\/video\/(\d+)/);
    if (match) {
      return { url: `https://player.vimeo.com/video/${match[1]}`, kind: 'video' };
    }
  }

  // Spotify: open.spotify.com/(track|album|playlist|episode)/ID
  if (host === 'open.spotify.com') {
    const match = path.match(/^\/(track|album|playlist|episode)\/([^/?]+)/);
    if (match) {
      return { url: `https://open.spotify.com/embed/${match[1]}/${match[2]}`, kind: 'spotify' };
    }
  }

  // Any other valid http/https URL
  return { url: trimmed, kind: 'iframe' };
}