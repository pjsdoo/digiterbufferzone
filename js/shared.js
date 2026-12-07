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
    // Seat map: rows from the screen backwards, seats per block (aisles between)
    seats: { rows: 'ABCDEFGH', blocks: [3, 8, 3] },
  },
  imax: {
    name: 'IMAX',
    code: 'IMAX',
    ratio: 1.43,
    ratioLabel: '1.43 : 1',
    accent: '#3fa9ff',
    blurb: 'A towering, nearly square screen that fills your whole view.',
    seats: { rows: 'ABCDEFGHIJ', blocks: [4, 10, 4] },
  },
  screenx: {
    name: 'ScreenX',
    code: 'SX',
    ratio: 16 / 9,
    ratioLabel: '270° wings',
    accent: '#b67bff',
    blurb: 'The picture spills onto the side walls around you.',
    seats: { rows: 'ABCDEFG', blocks: [2, 8, 2] },
  },
  '4dx': {
    name: '4DX',
    code: '4DX',
    ratio: 16 / 9,
    ratioLabel: '1.78 : 1 + motion',
    accent: '#ff7a3d',
    blurb: 'Seats rumble as the lights go down. Hold on to your popcorn.',
    // motion seats come in rigs of four
    seats: { rows: 'ABCDEF', blocks: [4, 4, 4] },
  },
  dolby: {
    name: 'Dolby Cinema',
    code: 'DOLBY',
    ratio: 2.39,
    ratioLabel: '2.39 : 1 scope',
    accent: '#d9e3ea',
    blurb: 'Ultra-wide scope screen in perfect black.',
    // fewer, wider recliners
    seats: { rows: 'ABCDEF', blocks: [2, 6, 2], wide: true },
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

/* ---------- Seats ----------
   A seat is written like "F12": row letter + seat number (counted
   from the left). The ticket page picks it, then passes it to the
   theater as ?seat=F12 alongside ?v= and ?hall=. */

function parseSeat(hallKey, text) {
  const hall = HALLS[hallKey];
  const m = /^([A-Z])(\d{1,2})$/.exec(String(text || '').toUpperCase());
  if (!hall || !m) return null;
  const rowIndex = hall.seats.rows.indexOf(m[1]);
  const total = hall.seats.blocks.reduce((a, b) => a + b, 0);
  const num = Number(m[2]);
  if (rowIndex < 0 || num < 1 || num > total) return null;
  return { row: m[1], num, rowIndex, id: m[1] + num };
}

// How close a row is to the screen: 1 = front row, 0 = back row.
function seatCloseness(hallKey, seat) {
  const rows = HALLS[hallKey].seats.rows.length;
  return rows > 1 ? 1 - seat.rowIndex / (rows - 1) : 0.5;
}

// Which seats are already sold. Fixed for each hall and day,
// so the map looks the same if you come back later.
function isSeatTaken(hallKey, row, num) {
  const day = new Date().toDateString();
  let h = 2166136261;
  for (const ch of hallKey + row + num + day) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100) < 24;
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
