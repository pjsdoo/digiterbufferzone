/* =========================================================
   Page 0 — Today
   1. the user writes today's tasks (a fresh, empty list every visit)
   2. once they stop typing: "That's a lot. Step away…"
   3. "Take a break" → a short mood check-in
   4. "Step away" → the list folds into a ticket → box office
   ========================================================= */

(function () {
  const $ = (s) => document.querySelector(s);

  const paper = $('#paper');
  const listEl = $('#tasks');
  const input = $('#task-input');
  const pause = $('#pause');
  const pauseText = $('#pause-text');
  const checkin = $('#checkin');
  const count = $('#count');
  const goBtn = $('#go');

  // Coming back from the theater ("Back to today"): the same list is
  // still here, waiting calmly. Any other visit starts with an empty list.
  const back = new URLSearchParams(location.search).has('back');
  let tasks = back ? loadTasks() : [];
  saveTasks(tasks);
  saveMood(null); // a new break, a new check-in
  let mood = null;
  let pauseTimer = null;
  let stage = 'list'; // list → checkin → leaving

  $('#date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  if (back) $('#sub').textContent = 'Welcome back. Ready when you are.';

  /* ---------- the list ----------
     Rows are updated in place (no full re-render), so a click
     answers at once and nothing flickers or re-animates. */
  function makeRow(t, animate) {
    const li = document.createElement('li');
    li.className = 'task' + (t.done ? ' done' : '') + (animate ? ' new' : '');
    li.innerHTML = `
      <span class="task__check" aria-hidden="true"></span>
      <span class="task__text">${escapeHtml(t.text)}</span>
      <button type="button" class="task__del" aria-label="Delete">✕</button>`;
    li.setAttribute('role', 'checkbox');
    li.setAttribute('aria-checked', String(!!t.done));
    li.tabIndex = 0;
    const toggle = () => {
      t.done = !t.done;
      li.classList.toggle('done', t.done);
      li.setAttribute('aria-checked', String(t.done));
      save();
      updateCount();
    };
    // the whole row is the hit area, and it reacts on press, not release
    li.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.task__del')) return;
      e.preventDefault(); // no text selection, no focus jump
      toggle();
    });
    li.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
    li.querySelector('.task__del').addEventListener('click', () => {
      tasks.splice(tasks.indexOf(t), 1);
      li.remove();
      save();
      updateCount();
      schedulePause();
    });
    return li;
  }

  function renderAll() {
    listEl.innerHTML = '';
    tasks.forEach((t) => listEl.appendChild(makeRow(t, false)));
    updateCount();
  }

  function updateCount() {
    $('#skip').hidden = tasks.length > 0; // "Nothing today?" only makes sense with an empty list
    const left = tasks.filter((t) => !t.done).length;
    count.textContent = tasks.length ? `${left} of ${tasks.length} left` : '';
  }

  function save() { saveTasks(tasks); }

  // The quiet suggestion appears once the user stops adding things.
  function schedulePause() {
    clearTimeout(pauseTimer);
    if (stage !== 'list') return;
    if (!tasks.length) { pause.classList.remove('show'); return; }
    pauseTimer = setTimeout(showPause, back ? 500 : 1100);
  }

  function showPause() {
    if (!tasks.length || stage !== 'list') return;
    const n = tasks.length;
    const [first, second] = back ? ['Need another break?', 'The door is always open.'] :
      n >= 3 ? ["That's a lot.", 'Step away from it for a while.'] :
      n === 2 ? ["That's plenty to carry.", 'Step away from it for a while.'] :
                ['Even one thing can fill your head.', 'Step away from it for a while.'];
    const l1 = pauseText.querySelector('.pl--1');
    if (pause.classList.contains('show') && l1.textContent !== first) {
      // already showing: let the first line dissolve into the new one
      l1.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(3px)' }], { duration: 400, easing: 'ease' })
        .onfinish = () => {
          l1.textContent = first;
          l1.animate([{ opacity: 0, filter: 'blur(3px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 900, easing: 'ease' });
        };
    } else {
      l1.textContent = first;
    }
    pauseText.querySelector('.pl--2').textContent = second;
    // the words come in one at a time, slowly, like an exhale
    pause.classList.add('show');
  }

  $('#add').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || stage !== 'list') return;
    const t = { text, done: false };
    tasks.push(t);
    listEl.appendChild(makeRow(t, true));
    input.value = '';
    save();
    updateCount();
    schedulePause();
  });
  // Typing more doesn't make the suggestion vanish from under the mouse.
  input.addEventListener('input', () => { clearTimeout(pauseTimer); if (!input.value.trim()) schedulePause(); });

  /* ---------- "Take a break" → mood check-in ---------- */
  $('#break').addEventListener('click', () => {
    if (stage !== 'list') return;
    stage = 'checkin';
    clearTimeout(pauseTimer);
    pause.hidden = true;
    document.body.classList.add('checking');
    checkin.hidden = false;
    checkin.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  function readMood() {
    const picked = checkin.querySelector('[aria-checked="true"]');
    if (!picked) return null;
    return {
      energy: 1 - $('#energy').value / 100, // the slider runs Wired (left) → Drained (right)
      head: $('#head').value / 100,
      need: picked.dataset.need,
      at: Date.now(),
    };
  }
  function updateMood() {
    mood = readMood();
    if (!mood) return;
    saveMood(mood);
    $('#mood-line').textContent = moodLine(mood);
    $('#mood-line').classList.add('on');
    goBtn.disabled = false;
  }
  function pickNeed(b) {
    checkin.querySelectorAll('[data-need]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    updateMood();
  }
  checkin.querySelectorAll('[data-need]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { if (e.button === 0) pickNeed(b); });
    b.addEventListener('click', () => pickNeed(b)); // keyboard
  });
  ['#energy', '#head'].forEach((sel) => $(sel).addEventListener('input', () => { if (mood) updateMood(); }));
  goBtn.addEventListener('click', () => { if (mood) fold(); });

  /* ---------- the fold ---------- */
  function fold(e) {
    if (stage === 'leaving') return;
    stage = 'leaving';
    if (e && e.preventDefault) e.preventDefault();
    const n = tasks.filter((t) => !t.done).length;
    $('#pt-line').textContent = n === 0 ? 'Nothing to carry in. Good.' :
      n === 1 ? '1 thing is waiting outside. It can wait.' :
                `${n} things are waiting outside. They can wait.`;

    document.body.classList.add('folding');
    paper.classList.add('folding');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    setTimeout(() => {
      // fix the current size so it can animate to the ticket size
      const r = paper.getBoundingClientRect();
      paper.style.width = r.width + 'px';
      paper.style.height = r.height + 'px';
      void paper.offsetWidth;
      paper.classList.add('ticket');
      paper.style.width = Math.min(500, innerWidth - 40) + 'px';
      paper.style.height = '170px';
      document.body.classList.add('night');
      // fold it flat in half, then open it out as a ticket
      paper.animate([
        { transform: 'perspective(900px) rotateX(0deg) scale(1)' },
        { transform: 'perspective(900px) rotateX(82deg) scale(0.9)', offset: 0.45 },
        { transform: 'perspective(900px) rotateX(-10deg) scale(1.02)', offset: 0.75 },
        { transform: 'perspective(900px) rotateX(0deg) rotate(-1deg) scale(1)' },
      ], { duration: 1100, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
    }, 500);

    setTimeout(() => $('#curtain').classList.add('on'), 2900);
    setTimeout(() => { location.href = 'ticket.html?from=today'; }, 4400);
  }
  $('#skip').addEventListener('click', fold);

  // Back button after leaving: start fresh
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

  renderAll();
  if (back && tasks.length) schedulePause();
  input.focus();
})();
