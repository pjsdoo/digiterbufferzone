/* =========================================================
   Page 1 — Box Office logic
   1. read the YouTube link and extract the video ID
   2. let the user pick an auditorium (changes ticket design)
   3. "Ticket Issue" → tear the ticket → fade → theater.html
   ========================================================= */

(function () {
  const $ = (sel) => document.querySelector(sel);

  const form = $('#gate');
  const linkInput = $('#link');
  const hint = $('#link-hint');
  const hallsEl = $('#halls');
  const blurb = $('#hall-blurb');
  const ticket = $('#ticket');
  const issueBtn = $('#issue');
  const fade = $('#fade-out');

  // Blender's open movie "Big Buck Bunny" — free to embed, good for a demo.
  const SAMPLE_LINK = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

  let selectedHall = 'standard';
  let videoId = null;

  /* ---------- Build the auditorium buttons ---------- */
  Object.entries(HALLS).forEach(([key, hall]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hall';
    btn.setAttribute('role', 'radio');
    btn.dataset.hall = key;
    btn.style.setProperty('--c', hall.accent);

    // Tiny screen-shape icon so you can see the ratio at a glance
    const h = 26;
    const w = Math.min(h * hall.ratio, 70);
    const wings = key === 'screenx'
      ? `<b style="left:-12px"></b><b style="left:${w + 4}px"></b>`
      : '';
    btn.innerHTML = `
      <span class="hall__screen" style="margin-left:${key === 'screenx' ? 12 : 0}px">
        ${wings}<i style="width:${w}px"></i>
      </span>
      <span class="hall__name">${hall.name}</span>
      <span class="hall__ratio">${hall.ratioLabel}</span>`;

    btn.addEventListener('click', () => selectHall(key));
    hallsEl.appendChild(btn);
  });

  function selectHall(key) {
    selectedHall = key;
    const hall = HALLS[key];

    hallsEl.querySelectorAll('.hall').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.hall === key));
    });

    document.documentElement.style.setProperty('--accent', hall.accent);
    ticket.dataset.hall = key;
    $('#t-code').textContent = hall.code;
    $('#t-hall').textContent = hall.name;
    $('#t-ratio').textContent = hall.ratioLabel;
    blurb.textContent = hall.blurb;

    // The poster on the ticket takes the screen's shape (capped for scope)
    $('#t-poster').style.aspectRatio = String(Math.max(hall.ratio, 1.6));
  }

  /* ---------- Read the link as the user types ---------- */
  function readLink() {
    const raw = linkInput.value;
    videoId = extractYouTubeId(raw);

    linkInput.classList.remove('invalid');
    hint.classList.remove('error', 'ok');

    const poster = $('#t-poster');
    if (videoId) {
      hint.textContent = 'Feature found. Your seat is ready.';
      hint.classList.add('ok');
      $('#t-id').textContent = videoId;
      poster.style.backgroundImage = `url(https://img.youtube.com/vi/${videoId}/hqdefault.jpg)`;
      poster.classList.add('has-img');
    } else {
      hint.textContent = raw.trim()
        ? "That doesn't look like a YouTube link yet."
        : 'Works with watch, youtu.be, shorts and embed links.';
      $('#t-id').textContent = '— — —';
      poster.style.backgroundImage = '';
      poster.classList.remove('has-img');
    }
  }

  linkInput.addEventListener('input', readLink);
  $('#demo').addEventListener('click', () => {
    linkInput.value = SAMPLE_LINK;
    readLink();
    linkInput.focus();
  });

  /* ---------- Fill in the ticket details ---------- */
  function fillTicketDetails() {
    const now = new Date();
    const show = new Date(now.getTime() + 5 * 60 * 1000); // "starts in 5 minutes"
    $('#t-date').textContent = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
    $('#t-time').textContent = show.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    // Centre seats only — this is the best seat in the house
    const rows = 'EFGH';
    $('#t-row').textContent = rows[Math.floor(Math.random() * rows.length)];
    $('#t-seat').textContent = 10 + Math.floor(Math.random() * 6);
    $('#t-no').textContent = 'No. ' + String(Math.floor(Math.random() * 1e6)).padStart(6, '0');

    // Random barcode
    const bc = $('#t-barcode');
    bc.innerHTML = '';
    for (let i = 0; i < 18; i++) {
      const bar = document.createElement('i');
      bar.style.width = (1 + Math.floor(Math.random() * 3)) + 'px';
      bc.appendChild(bar);
    }
  }

  /* ---------- Ticket Issue ---------- */
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    readLink();

    if (!videoId) {
      linkInput.classList.add('invalid');
      hint.textContent = 'Please paste a YouTube link first (or try the sample).';
      hint.classList.add('error');
      linkInput.focus();
      // little shake on the ticket to say "not yet"
      ticket.animate(
        [{ transform: 'rotate(-2deg) translateX(0)' }, { transform: 'rotate(-2deg) translateX(-8px)' },
         { transform: 'rotate(-2deg) translateX(8px)' }, { transform: 'rotate(-2deg) translateX(0)' }],
        { duration: 300 }
      );
      return;
    }

    issueBtn.disabled = true;
    ticket.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // 1) tear the stub off
    ticket.classList.add('tearing');
    // 2) ticket floats away
    setTimeout(() => ticket.classList.add('torn'), 700);
    // 3) house lights go down
    setTimeout(() => fade.classList.add('on'), 1300);
    // 4) walk into the corridor
    setTimeout(() => {
      const params = new URLSearchParams({ v: videoId, hall: selectedHall });
      window.location.href = 'theater.html?' + params.toString();
    }, 2700);
  });

  // If someone comes back with the browser's back button, reset the page.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      ticket.classList.remove('tearing', 'torn');
      fade.classList.remove('on');
      issueBtn.disabled = false;
    }
  });

  /* ---------- Start ---------- */
  fillTicketDetails();
  selectHall('standard');

  // Allow ?v=... to pre-fill (handy when returning from the theater)
  const preset = new URLSearchParams(location.search);
  if (preset.get('v')) {
    linkInput.value = 'https://youtu.be/' + preset.get('v');
    readLink();
  }
  if (preset.get('hall') && HALLS[preset.get('hall')]) selectHall(preset.get('hall'));
})();

/* Opened by double-clicking the file? YouTube will refuse to play (Error 153). */
if (location.protocol === 'file:') {
  const warn = document.createElement('div');
  warn.className = 'file-warning';
  warn.innerHTML =
    '<b>Heads up:</b> this page is opened as a file, so YouTube will show <b>Error 153</b>. ' +
    'Open it through a local server instead: VS Code → right-click <code>index.html</code> → <i>Open with Live Server</i>, ' +
    'or run <code>python3 -m http.server</code> in this folder and visit <code>http://localhost:8000</code>.';
  document.body.prepend(warn);
}
