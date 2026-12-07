/* =========================================================
   The Digital Buffer Zone — shared config & helpers
   Used by both index.html (ticket) and theater.html (screen)
   ========================================================= */

// Auditorium types. Each one changes the screen ratio, the mood
// colour and a small extra effect in the theater.
const HALLS = {
  standard: {
    name: 'Standard',
    code: '2D',
    ratio: 16 / 9,
    ratioLabel: '1.78 : 1',
    accent: '#e8c27a',
    blurb: 'The classic hall. Familiar 16:9 screen, warm house lights.',
  },
  imax: {
    name: 'IMAX',
    code: 'IMAX',
    ratio: 1.43,
    ratioLabel: '1.43 : 1',
    accent: '#3fa9ff',
    blurb: 'A towering, nearly square screen that fills your whole view.',
  },
  screenx: {
    name: 'ScreenX',
    code: 'SX',
    ratio: 16 / 9,
    ratioLabel: '270° wings',
    accent: '#b67bff',
    blurb: 'The picture spills onto the side walls around you.',
  },
  '4dx': {
    name: '4DX',
    code: '4DX',
    ratio: 16 / 9,
    ratioLabel: '1.78 : 1 + motion',
    accent: '#ff7a3d',
    blurb: 'Seats rumble as the lights go down. Hold on to your popcorn.',
  },
  dolby: {
    name: 'Dolby Cinema',
    code: 'DOLBY',
    ratio: 2.39,
    ratioLabel: '2.39 : 1 scope',
    accent: '#d9e3ea',
    blurb: 'Ultra-wide scope screen in perfect black.',
  },
};

// Pull an 11-character YouTube video ID out of almost any link format:
// watch?v=, youtu.be/, /shorts/, /embed/, /live/, music.youtube, or a bare ID.
function extractYouTubeId(input) {
  if (!input) return null;
  const text = input.trim();

  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;

  let url;
  try {
    url = new URL(text.startsWith('http') ? text : 'https://' + text);
  } catch (e) {
    return null;
  }

  const host = url.hostname.replace(/^www\.|^m\.|^music\./, '');
  let id = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1];
  } else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    if (url.searchParams.get('v')) {
      id = url.searchParams.get('v');
    } else {
      const m = url.pathname.match(/\/(shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
      if (m) id = m[2];
    }
  }

  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function clamp(v, min = 0, max = 1) {
  return Math.min(max, Math.max(min, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Smooth S-curve, used to make every fade feel soft rather than linear.
function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
