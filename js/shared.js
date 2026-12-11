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
    seats: { rows: 'ABCDEFG', blocks: [2, 9, 2] },
  },
  imax: {
    name: 'IMAX',
    code: 'IMAX',
    ratio: 1.43,
    ratioLabel: '1.43 : 1',
    accent: '#3fa9ff',
    blurb: 'A towering, nearly square screen that fills your whole view.',
    // Scaled down from CGV Yongsan IMAX (16 rows, ~45 wide). The far
    // outer seats only start halfway back, like the real hall.
    seats: {
      rows: 'ABCDEFGHIJK',
      blocks: [1, 8, 10, 8, 1],
      missing: (r, b) => (b === 0 || b === 4) && r < 6,
      source: 'CGV Yongsan I\'Park Mall IMAX',
    },
  },
  screenx: {
    name: 'ScreenX',
    code: 'SX',
    ratio: 16 / 9,
    ratioLabel: '270° wings',
    accent: '#b67bff',
    blurb: 'The picture spills onto the side walls around you.',
    // Scaled down from CGV Wangsimni ScreenX (10 rows, 4 | 12 | 4)
    seats: { rows: 'ABCDEFGH', blocks: [3, 10, 3], source: 'CGV Wangsimni ScreenX' },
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
    // Scaled down from Megabox COEX Dolby Cinema (18 rows, 8 | 8 | 8):
    // tapered front corners, a cross aisle, and a short back section
    // where the middle block has only a couple of rows.
    seats: {
      rows: 'ABCDEFGHIJKLM',
      blocks: [5, 5, 5],
      breakAfter: 8,
      missing: (r, b, i, count) =>
        (b === 0 && ((r === 0 && i < 2) || (r === 1 && i < 1) || (r === 12 && i === 0))) ||
        (b === 2 && ((r === 0 && i >= count - 2) || (r === 1 && i >= count - 1) || (r === 12 && i === count - 1))) ||
        (b === 1 && r >= 11),
      source: 'Megabox COEX Dolby Cinema',
    },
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
  if (!seatExists(hallKey, rowIndex, num)) return null;
  return { row: m[1], num, rowIndex, id: m[1] + num };
}

// Some halls have gaps (no seat at that spot), set by seats.missing().
function seatExists(hallKey, rowIndex, num) {
  const { blocks, missing } = HALLS[hallKey].seats;
  if (!missing) return true;
  let n = num;
  for (let b = 0; b < blocks.length; b++) {
    if (n <= blocks[b]) return !missing(rowIndex, b, n - 1, blocks[b]);
    n -= blocks[b];
  }
  return false;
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

/* ---------- Today's to-do list ----------
   Written on the first page (index.html), kept in localStorage so the
   theater can bring the tasks back as reminders and on the way out. */
const TASKS_KEY = 'dbz.tasks';

function loadTasks() {
  try {
    const list = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((t) => t && typeof t.text === 'string') : [];
  } catch (e) {
    return [];
  }
}

function saveTasks(list) {
  try { localStorage.setItem(TASKS_KEY, JSON.stringify(list)); } catch (e) { /* private mode: fine */ }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- Ticket archive ----------
   Every finished visit keeps its ticket: date, film, hall, seat,
   the to-dos you closed on the way in, and how long you rested. */
const ARCHIVE_KEY = 'dbz.archive';

function loadArchive() {
  try {
    const list = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function addToArchive(entry) {
  const list = loadArchive();
  list.unshift(entry);
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) {}
}

function formatRest(ms) {
  const min = Math.round(ms / 60000);
  if (ms < 60000) return Math.max(1, Math.round(ms / 1000)) + ' sec';
  if (min < 60) return min + ' min';
  return Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') + ' min';
}

/* ---------- Mood check-in ----------
   Asked on the Today page, after the list. Three answers:
     energy 0 (Drained) … 1 (Wired)
     head   0 (Quiet)   … 1 (Noisy)
     need   'silence' | 'company' | 'escape'
   They pick a recommended hall, the corridor length, the light colour,
   the seat sounds, and one line written for you. */
const MOOD_KEY = 'dbz.mood';

function loadMood() {
  try {
    const m = JSON.parse(localStorage.getItem(MOOD_KEY) || 'null');
    return m && typeof m.energy === 'number' ? m : null;
  } catch (e) {
    return null;
  }
}

function saveMood(m) {
  try {
    if (m) localStorage.setItem(MOOD_KEY, JSON.stringify(m));
    else localStorage.removeItem(MOOD_KEY);
  } catch (e) {}
}

const NEEDS = { silence: 'Silence', company: 'Company', escape: 'Escape' };

function moodWords(m) {
  if (!m) return null;
  const energy = m.energy < 0.35 ? 'Drained' : m.energy > 0.65 ? 'Wired' : 'Steady';
  const head = m.head < 0.35 ? 'Quiet head' : m.head > 0.65 ? 'Noisy head' : 'Busy head';
  return { energy, head, need: NEEDS[m.need] || '' };
}

function recommendedHall(m) {
  if (!m) return null;
  if (m.energy < 0.4 && m.need === 'silence') return 'dolby';
  if (m.energy < 0.4 && m.need === 'escape') return 'imax';
  if (m.energy > 0.6 && m.need === 'escape') return '4dx';
  if (m.need === 'company') return 'screenx';
  return 'standard';
}

// The light in the hall: warm amber when you're drained, cool blue when wired
function moodLight(m) {
  if (!m) return null;
  if (m.energy < 0.4) return '#ffb35c';
  if (m.energy > 0.6) return '#6fb7ff';
  return null; // in between: the hall's own colour
}

function moodLine(m) {
  if (!m) return '';
  if (m.energy < 0.35) return "You've been running all day. Sit down.";
  if (m.energy > 0.65 && m.head > 0.65) return "Everything's switched on. Let's switch some of it off.";
  if (m.energy > 0.65) return "You're still buzzing. Let it settle somewhere dark.";
  if (m.head > 0.65) return 'Your head is loud. Leave the noise at the door.';
  if (m.need === 'silence') return 'No one needs anything from you for a while.';
  if (m.need === 'company') return "You don't have to be alone with it. Others are watching too.";
  if (m.need === 'escape') return 'Somewhere else, for a little while.';
  return 'Nothing to do here but watch.';
}

/* ---------- Lights off / on between pages ----------
   Each page starts dark (the #veil in its HTML) and the lights come up
   once fonts are in, so the loading is never seen. Ordinary links fade
   the lights down before leaving. Links with their own transition call
   preventDefault() and are left alone. */
(function () {
  const veil = document.getElementById('veil');
  if (!veil) return;
  let lit = false;
  const lightsOn = () => {
    if (lit) return;
    lit = true;
    requestAnimationFrame(() => { veil.style.opacity = '0'; });
  };
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(() => setTimeout(lightsOn, 120));
  setTimeout(lightsOn, 1800); // never keep the room dark for long

  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.href === location.href || a.getAttribute('href').startsWith('#')) return;
    e.preventDefault();
    veil.style.pointerEvents = 'auto';
    veil.style.opacity = '1';
    setTimeout(() => { location.href = url.href; }, 650);
  });

  // back/forward from the browser's cache: lights straight back on
  addEventListener('pageshow', (e) => {
    if (e.persisted) { veil.style.pointerEvents = 'none'; veil.style.opacity = '0'; }
  });
})();
