/* =========================================================
   Ticket archive — flip through past visits, open one up close
   ========================================================= */
(function () {
  const $ = (s) => document.querySelector(s);
  const list = loadArchive();
  const rail = $('#rail');

  const thumb = (v) => `url(https://img.youtube.com/vi/${encodeURIComponent(v)}/mqdefault.jpg)`;
  const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const hallOf = (k) => HALLS[k] || HALLS.standard;

  // summary line
  if (list.length) {
    const rest = list.reduce((a, t) => a + (t.restMs || 0), 0);
    const set = list.reduce((a, t) => a + (t.closed ? t.closed.length : 0), 0);
    $('#sum').textContent =
      `${list.length} ${list.length === 1 ? 'break' : 'breaks'} · ${formatRest(rest)} rested · ` +
      `${set} ${set === 1 ? 'to-do' : 'to-dos'} set aside`;
  } else {
    $('#empty').hidden = false;
    document.querySelectorAll('.nav').forEach((b) => (b.hidden = true));
  }

  list.forEach((t, i) => {
    const hall = hallOf(t.hall);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'stub';
    b.style.setProperty('--c', hall.accent);
    b.style.setProperty('--r', (i % 2 ? 1.5 : -1.5) + 'deg');
    b.innerHTML = `
      <div class="stub__main">
        <div class="stub__top"><span>No. ${String(list.length - i).padStart(3, '0')}</span><span class="stub__code">${escapeHtml(hall.code)}</span></div>
        <div class="stub__thumb" style="background-image:${thumb(t.v)}"></div>
        <div class="stub__title">${escapeHtml(t.title || 'Your feature presentation')}</div>
        ${moodWords(t.mood) ? `<div class="stub__mood">${escapeHtml(moodWords(t.mood).energy)} · ${escapeHtml(moodWords(t.mood).need)}</div>` : ''}
        <div class="stub__meta"><span>${day(t.at)}</span><span>${t.seat ? 'SEAT ' + escapeHtml(t.seat) : ''}</span></div>
      </div>
      <div class="stub__side">${formatRest(t.restMs || 0).toUpperCase()} RESTED</div>`;
    b.addEventListener('click', () => open(t));
    rail.appendChild(b);
  });

  /* ---------- flipping through ---------- */
  const stubs = Array.from(rail.children);
  function markNear() {
    const mid = rail.scrollLeft + rail.clientWidth / 2;
    let best = null, bestD = Infinity;
    stubs.forEach((s) => {
      const d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid);
      if (d < bestD) { bestD = d; best = s; }
    });
    stubs.forEach((s) => s.classList.toggle('near', s === best));
    const i = stubs.indexOf(best);
    $('#prev').disabled = i <= 0;
    $('#next').disabled = i >= stubs.length - 1;
    return i;
  }
  function go(step) {
    const i = markNear();
    const s = stubs[Math.max(0, Math.min(stubs.length - 1, i + step))];
    if (s) rail.scrollTo({ left: s.offsetLeft + s.offsetWidth / 2 - rail.clientWidth / 2 });
  }
  rail.addEventListener('scroll', markNear, { passive: true });
  rail.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); rail.scrollLeft += e.deltaY; }
  }, { passive: false });
  $('#prev').addEventListener('click', () => go(-1));
  $('#next').addEventListener('click', () => go(1));
  addEventListener('keydown', (e) => {
    if (!$('#detail').hidden) { if (e.key === 'Escape') close(); return; }
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  });
  addEventListener('resize', markNear);
  markNear();

  /* ---------- up close ---------- */
  const detail = $('#detail');
  function open(t) {
    const hall = hallOf(t.hall);
    $('.detail__card').style.setProperty('--c', hall.accent);
    $('#d-poster').style.backgroundImage = thumb(t.v);
    $('#d-code').textContent = hall.code;
    $('#d-title').textContent = t.title || 'Your feature presentation';
    $('#d-channel').textContent = t.channel && t.channel !== 'Channel' ? t.channel : '';
    $('#d-date').textContent = day(t.at);
    $('#d-time').textContent = time(t.at);
    $('#d-hall').textContent = hall.name;
    $('#d-seat').textContent = t.seat || '—';
    $('#d-rest').textContent = formatRest(t.restMs || 0);
    const w = moodWords(t.mood);
    $('#d-mood-row').hidden = !w;
    if (w) $('#d-mood').textContent = `${w.energy} · ${w.head} · Needed ${w.need.toLowerCase()}`;
    const ul = $('#d-tasks');
    ul.innerHTML = '';
    (t.closed && t.closed.length ? t.closed : [null]).forEach((x) => {
      const li = document.createElement('li');
      if (x === null) { li.className = 'none'; li.textContent = 'Nothing. You walked in light.'; }
      else li.textContent = x;
      ul.appendChild(li);
    });
    const q = new URLSearchParams({ v: t.v, hall: t.hall });
    if (t.seat) q.set('seat', t.seat);
    $('#d-again').href = 'ticket.html?' + q;
    detail.hidden = false;
    $('#d-close').focus();
  }
  function close() { detail.hidden = true; }
  $('#d-close').addEventListener('click', close);
  detail.addEventListener('click', (e) => { if (e.target === detail) close(); });
})();
