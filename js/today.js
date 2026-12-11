/* =========================================================
   Page 0 — Today
   1. the user writes today's tasks (kept in localStorage)
   2. once they stop typing: "That's a lot. Step away…"
   3. "Take a break" → the list folds into a ticket → box office
   ========================================================= */

(function () {
  const $ = (s) => document.querySelector(s);

  const paper = $('#paper');
  const listEl = $('#tasks');
  const input = $('#task-input');
  const pause = $('#pause');
  const pauseText = $('#pause-text');
  const count = $('#count');

  let tasks = loadTasks();
  let pauseTimer = null;

  $('#date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  // Coming back from the theater: the list is still here, waiting calmly.
  const back = new URLSearchParams(location.search).has('back');
  if (back) $('#sub').textContent = 'Welcome back. Ready when you are.';

  function render() {
    listEl.innerHTML = '';
    tasks.forEach((t, i) => {
      const li = document.createElement('li');
      li.className = 'task' + (t.done ? ' done' : '');
      li.innerHTML = `
        <button type="button" class="task__check" aria-label="Mark done">${t.done ? '✓' : ''}</button>
        <span class="task__text">${escapeHtml(t.text)}</span>
        <button type="button" class="task__del" aria-label="Delete">✕</button>`;
      li.querySelector('.task__check').addEventListener('click', () => { t.done = !t.done; save(); render(); });
      li.querySelector('.task__del').addEventListener('click', () => { tasks.splice(i, 1); save(); render(); schedulePause(); });
      listEl.appendChild(li);
    });
    const left = tasks.filter((t) => !t.done).length;
    count.textContent = tasks.length ? `${left} of ${tasks.length} left` : '';
  }

  function save() { saveTasks(tasks); }

  // The quiet suggestion appears once the user stops adding things.
  function schedulePause() {
    clearTimeout(pauseTimer);
    if (!tasks.length) { pause.hidden = true; return; }
    pauseTimer = setTimeout(showPause, back ? 600 : 1600);
  }

  function showPause() {
    if (!tasks.length) return;
    const n = tasks.length;
    pauseText.innerHTML = back ? "Need another break?<br>The door is always open." :
      n >= 3 ? "That's a lot.<br>Step away from it for a while." :
      n === 2 ? "That's plenty to carry.<br>Step away from it for a while." :
                'Even one thing can fill your head.<br>Step away from it for a while.';
    pause.hidden = false;
  }

  $('#add').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    tasks.push({ text, done: false });
    input.value = '';
    save();
    render();
    pause.hidden = true; // still writing: wait for them to finish
    schedulePause();
  });
  input.addEventListener('input', () => {
    clearTimeout(pauseTimer);
    if (input.value.trim()) pause.hidden = true; else schedulePause();
  });

  /* ---------- the fold ---------- */
  let leaving = false;
  function takeBreak(e) {
    if (leaving) return;
    leaving = true;
    if (e && e.preventDefault) e.preventDefault();
    const n = tasks.filter((t) => !t.done).length;
    $('#pt-line').textContent = n === 0 ? 'Nothing to carry in. Good.' :
      n === 1 ? '1 thing is waiting outside. It can wait.' :
                `${n} things are waiting outside. They can wait.`;

    document.body.classList.add('folding');
    paper.classList.add('folding');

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
    }, 550);

    setTimeout(() => $('#curtain').classList.add('on'), 3000);
    setTimeout(() => { location.href = 'ticket.html?from=today'; }, 4600);
  }
  $('#break').addEventListener('click', takeBreak);
  $('#skip').addEventListener('click', takeBreak);

  // Back button after leaving: start fresh
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

  render();
  if (back && tasks.length) schedulePause();
  input.focus();
})();
