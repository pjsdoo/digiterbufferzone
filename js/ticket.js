/* =========================================================
   Page 1 — Box Office logic
   1. read the YouTube link and extract the video ID
   2. let the user pick an auditorium (changes ticket design)
   3. pick a seat on that hall's seat map (printed on the ticket)
   4. "Ticket Issue" → tear the ticket → fade → theater.html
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
  let selectedSeat = null; // e.g. { row: 'F', num: 7, id: 'F7' }
  let videoId = null;

  // From the mood check-in on the Today page: one hall gets a badge.
  // It's only a suggestion; any hall can still be picked.
  const mood = loadMood();
  const recommended = recommendedHall(mood);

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

    if (key === recommended) {
      btn.classList.add('is-rec');
      btn.insertAdjacentHTML('afterbegin', '<em class="hall__rec">Recommended for you</em>');
      btn.title = moodLine(mood);
    }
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
    // IMAX is taller (1.43), Dolby wider (2.39), the rest 16:9
    $('#t-poster').style.aspectRatio = String(hall.ratio);
    $('#t-poster').dataset.fit = hall.ratio < 16 / 9 ? 'fill' : 'fit';

    // Every hall has its own seat layout
    buildSeatMap(key);
  }

  /* ---------- Seat map ---------- */
  const rowsEl = $('#seat-rows');
  const seatBlurb = $('#seat-blurb');
  const seatSource = $('#seat-source');

  function buildSeatMap(key, wanted) {
    const { rows, blocks, wide, breakAfter, source } = HALLS[key].seats;
    const total = blocks.reduce((a, b) => a + b, 0);
    rowsEl.innerHTML = '';
    rowsEl.classList.toggle('wide', !!wide);
    rowsEl.style.setProperty('--cols', total);

    seatSource.textContent = source ? `Layout scaled down from ${source}.` : '';

    [...rows].forEach((row, ri) => {
      const line = document.createElement('div');
      line.className = 'seat-row';
      line.innerHTML = `<span class="seat-row__label">${row}</span>`;
      let num = 1;
      blocks.forEach((count, b) => {
        if (b > 0) line.appendChild(Object.assign(document.createElement('span'), { className: 'seat-aisle' }));
        for (let i = 0; i < count; i++, num++) {
          if (!seatExists(key, ri, num)) {
            line.appendChild(Object.assign(document.createElement('span'), { className: 'seat-gap' }));
            continue;
          }
          const seat = document.createElement('button');
          seat.type = 'button';
          seat.className = 'seat';
          seat.dataset.seat = row + num;
          seat.setAttribute('role', 'radio');
          seat.setAttribute('aria-checked', 'false');
          if (isSeatTaken(key, row, num)) {
            seat.dataset.taken = '';
            seat.disabled = true;
            seat.setAttribute('aria-label', `Row ${row}, seat ${num}, taken`);
            seat.title = `${row}${num} · taken`;
          } else {
            seat.setAttribute('aria-label', `Row ${row}, seat ${num}`);
            seat.title = `${row}${num}`;
            const id = row + num;
            seat.addEventListener('click', () => selectSeat(id));
          }
          line.appendChild(seat);
        }
      });
      line.insertAdjacentHTML('beforeend', `<span class="seat-row__label">${row}</span>`);
      rowsEl.appendChild(line);
      if (ri === breakAfter) rowsEl.appendChild(Object.assign(document.createElement('div'), { className: 'seat-cross' }));
    });

    // Keep the requested seat if it's free, otherwise suggest a good one:
    // about two-thirds of the way back, as close to the centre as possible.
    const want = wanted && parseSeat(key, wanted);
    if (want && !isSeatTaken(key, want.row, want.num)) return selectSeat(want.id);
    const best = Math.round((rows.length - 1) * 0.62);
    const order = [...rows].map((r, i) => i).sort((a, b) => Math.abs(a - best) - Math.abs(b - best));
    for (const ri of order) {
      const row = rows[ri];
      const nums = Array.from({ length: total }, (_, i) => i + 1)
        .sort((a, b) => Math.abs(a - (total + 1) / 2) - Math.abs(b - (total + 1) / 2));
      const free = nums.find((n) => seatExists(key, ri, n) && !isSeatTaken(key, row, n));
      if (free) return selectSeat(row + free);
    }
  }

  function selectSeat(id) {
    const seat = parseSeat(selectedHall, id);
    if (!seat) return;
    selectedSeat = seat;
    rowsEl.querySelectorAll('.seat').forEach((s) => {
      s.setAttribute('aria-checked', String(s.dataset.seat === seat.id));
    });
    $('#t-row').textContent = seat.row;
    $('#t-seat').textContent = seat.num;

    const c = seatCloseness(selectedHall, seat);
    seatBlurb.textContent = `Row ${seat.row}, seat ${seat.num}. ` + (
      c > 0.7 ? 'Up close: the screen will fill your view.' :
      c < 0.3 ? 'At the back: the whole screen at a calm distance.' :
                'The middle of the house: a balanced view.');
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
      setPosterImage(poster, videoId);
      poster.classList.add('has-img');
    } else {
      hint.textContent = raw.trim()
        ? "That doesn't look like a YouTube link yet."
        : 'Works with watch, youtu.be, shorts and embed links.';
      poster.style.backgroundImage = '';
      poster.classList.remove('has-img');
    }
  }

  // Use YouTube's 16:9 thumbnails (no black bars baked in): the sharp one
  // if the video has it, otherwise the medium one that always exists.
  function setPosterImage(poster, id) {
    const big = `https://img.youtube.com/vi/${id}/maxresdefault.jpg`;
    const small = `https://img.youtube.com/vi/${id}/mqdefault.jpg`;
    poster.style.backgroundImage = `url(${small})`;
    const probe = new Image();
    probe.onload = () => {
      // YouTube answers a missing maxres with a 120px grey placeholder
      if (probe.naturalWidth > 200 && videoId === id) poster.style.backgroundImage = `url(${big})`;
    };
    probe.src = big;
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
        [{ transform: 'rotate(-1deg) translateX(0)' }, { transform: 'rotate(-1deg) translateX(-8px)' },
         { transform: 'rotate(-1deg) translateX(8px)' }, { transform: 'rotate(-1deg) translateX(0)' }],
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
      if (selectedSeat) params.set('seat', selectedSeat.id);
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

  /* ---------- Arriving from the to-do list: lights come up slowly ---------- */
  if (new URLSearchParams(location.search).get('from') === 'today') {
    const veil = document.createElement('div');
    veil.className = 'arrive';
    document.body.appendChild(veil);
    requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('gone')));
    setTimeout(() => veil.remove(), 2000);
  }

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
  if (preset.get('seat')) buildSeatMap(selectedHall, preset.get('seat'));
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
