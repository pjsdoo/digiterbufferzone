/* =========================================================
   Page 2 — The Video Zone
   Scrolling down = walking down the dark corridor.
     progress 0    : a loud, cluttered video page (the lobby)
     progress ~0.5 : most noise has drifted away, lights dimming
     progress 1    : only the screen remains → it locks
   The speed you scroll is the speed you walk in.
   ========================================================= */

(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  /* ---------- 1. Read the ticket (URL params) ---------- */
  const params = new URLSearchParams(location.search);
  const videoId = extractYouTubeId(params.get('v') || '');
  const hallKey = HALLS[params.get('hall')] ? params.get('hall') : 'standard';
  const hall = HALLS[hallKey];

  // Your seat: front rows get a bigger screen that sits a little higher
  // (you look up at it), back rows a smaller one at a calm distance.
  const seat = parseSeat(hallKey, params.get('seat'));
  const closeness = seat ? seatCloseness(hallKey, seat) : 0.5;
  const seatScale = seat ? lerp(0.8, 1.14, closeness) : 1;

  // The mood check-in from the Today page (null if it was skipped)
  const mood = loadMood();
  if (mood) {
    // a noisier head = a longer corridor (more to leave behind)
    document.body.style.height = Math.round(lerp(600, 1100, mood.head)) + 'vh';
    // drained = warm amber light, wired = cool blue
    const light = moodLight(mood);
    if (light) {
      document.documentElement.style.setProperty('--light', light);
      document.documentElement.classList.add('mood-light');
    }
  }

  document.body.dataset.hall = hallKey;
  document.documentElement.style.setProperty('--accent', hall.accent);
  $('#hall-badge').textContent = hall.name + ' · ' + hall.ratioLabel + (seat ? ' · Seat ' + seat.id : '');
  const back = { v: videoId || '', hall: hallKey };
  if (seat) back.seat = seat.id;
  $('#again').href = 'ticket.html?' + new URLSearchParams(back);

  const notice = $('#notice');
  if (!videoId) {
    notice.hidden = false;
    notice.innerHTML = 'No ticket found for this screening.<br><a href="ticket.html">Go to the box office</a> to get one.';
  } else if (location.protocol === 'file:') {
    notice.hidden = false;
    notice.innerHTML =
      'YouTube videos can\'t play when this page is opened as a file.<br>' +
      'Open the folder with a local server (e.g. VS Code “Live Server”, or <code>python3 -m http.server</code>) and visit it through <code>http://localhost</code>.<br><br>' +
      '<a href="#" onclick="this.parentNode.hidden=true;return false">Continue anyway</a>';
  }

  /* ---------- 2. Fill the noisy page with fake content ---------- */
  const thumbBg = (seed) => {
    const h = (seed * 67) % 360;
    return `linear-gradient(135deg, hsl(${h} 85% 55%), hsl(${(h + 60) % 360} 90% 45%))`;
  };

  const REC_TITLES = [
    ['I tried this for 30 days…', 'SHOCKING'],
    ['You are doing it WRONG (watch till the end)', 'STOP!'],
    ['Top 10 moments nobody noticed', 'TOP 10'],
    ['LIVE: lofi beats to doomscroll to', ''],
    ['Reacting to my own reaction video', 'NO WAY'],
    ['Why everyone is talking about this', '😱'],
    ['24 hours in the world\'s loudest room', '24H'],
    ['This changed everything (not clickbait)', 'WAIT'],
    ['Day 412 of checking notifications', 'DAY 412'],
    ['The algorithm sent me here', '???'],
  ];
  const CHANNELS = ['TrendHunter', 'ClickFactory', 'DailyBuzz', 'lofi radio', 'ReactMax', 'ViralLab', 'NoSleepTV', 'HotTakes'];

  const recsEl = $('#recs');
  REC_TITLES.forEach(([title, label], i) => {
    const live = label === '';
    const card = document.createElement('div');
    card.className = 'rec noise';
    card.dataset.start = (0.2 + i * 0.028).toFixed(3);
    card.dataset.fly = `${140 + Math.random() * 120},${(Math.random() - 0.5) * 120},${(Math.random() - 0.5) * 16}`;
    card.innerHTML = `
      <div class="rec__thumb" style="background:${thumbBg(i + 3)}">
        <span>${label}</span><em class="${live ? 'live' : ''}">${live ? 'LIVE' : (3 + i) + ':' + String(10 + i * 4).slice(-2)}</em>
      </div>
      <div class="rec__txt">
        <b>${title}</b>
        ${CHANNELS[i % CHANNELS.length]}<br>${(Math.random() * 9 + 1).toFixed(1)}M views · ${1 + i} days ago
      </div>`;
    recsEl.appendChild(card);
  });

  const COMMENTS = [
    ['@moviebuff', 'who else is watching this in 2026?? 👇'],
    ['@first', 'first'],
    ['@timestamps_guy', '2:14 3:40 5:02 7:55 the best parts, you\'re welcome'],
    ['@sleepyhead', 'the algorithm really said "you need this right now"'],
    ['@notabot', 'Check my channel for FREE giveaway!!! 🎁🎁'],
    ['@quietfan', 'I came here to relax but I\'ve been reading comments for 20 min'],
    ['@hottake', 'Unpopular opinion: the old version was better'],
    ['@reply_bot', 'This comment has 3 replies → tap to see more'],
    ['@nightowl', 'Watching at 3am instead of sleeping, as one does'],
    ['@grandma', 'how do I turn this off'],
  ];
  const commentsEl = $('#comments');
  COMMENTS.forEach(([name, text], i) => {
    const c = document.createElement('div');
    c.className = 'comment noise';
    c.dataset.start = (0.12 + i * 0.03).toFixed(3);
    const dir = i % 2 ? 1 : -1;
    c.dataset.fly = `${dir * (60 + Math.random() * 100)},${80 + Math.random() * 80},${dir * Math.random() * 10}`;
    c.innerHTML = `
      <span class="comment__av" style="background:${thumbBg(i * 5 + 1)}"></span>
      <div>
        <b>${name}</b><small>${i + 1} hours ago</small>
        <p>${text}</p>
        <div class="comment__acts">👍 ${Math.floor(Math.random() * 900) + 12} &nbsp; 👎 &nbsp; Reply</div>
      </div>`;
    commentsEl.appendChild(c);
  });

  // Video title from YouTube's public oEmbed (falls back quietly if blocked)
  async function loadTitle() {
    if (!videoId) return;
    const watch = encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
    const sources = [
      'https://www.youtube.com/oembed?format=json&url=' + watch,
      'https://noembed.com/embed?url=' + watch,
    ];
    for (const src of sources) {
      try {
        const res = await fetch(src);
        if (!res.ok) continue;
        const data = await res.json();
        if (data.title) {
          $('#meta-title').textContent = data.title;
          $('#meta-channel').textContent = data.author_name || 'Channel';
          document.title = data.title + ' — The Digital Buffer Zone';
          return;
        }
      } catch (e) { /* try the next one */ }
    }
    $('#meta-title').textContent = 'Your feature presentation';
  }
  loadTitle();

  // The screen's light spills onto the room (and onto ScreenX side walls)
  if (videoId) {
    const thumb = `url(https://img.youtube.com/vi/${videoId}/hqdefault.jpg)`;
    $('#spill').style.backgroundImage = thumb;
    $('#wing-l').style.backgroundImage = thumb;
    $('#wing-r').style.backgroundImage = thumb;
  }

  /* ---------- 3. Live noise: notifications & a ticking ad ---------- */
  const TOASTS = [
    ['🔔', '#ffe9ec', 'DailyBuzz uploaded: "You won\'t believe…"', 'just now'],
    ['💬', '#e6f2ff', 'Someone replied to your comment', '1 min ago'],
    ['❤️', '#ffeef3', '42 people liked your post', '2 min ago'],
    ['📺', '#efe9ff', 'ReactMax is LIVE now', 'now'],
    ['📩', '#e8fbef', 'You have 3 unread messages', 'now'],
    ['🔥', '#fff2e0', 'Trending: 12 videos you missed', 'now'],
  ];
  const toastsEl = $('#toasts');
  toastsEl.classList.add('noise');
  toastsEl.dataset.start = '0.08';
  toastsEl.dataset.fly = '160,-60,6';
  let toastIndex = 0;
  let bell = 9;

  function pushToast() {
    if (progress < 0.1) {
      const [icon, bg, text, when] = TOASTS[toastIndex++ % TOASTS.length];
      const t = document.createElement('div');
      t.className = 'toast';
      t.innerHTML = `<i style="background:${bg}">${icon}</i><div>${text}<small>${when}</small></div>`;
      toastsEl.prepend(t);
      const items = toastsEl.querySelectorAll('.toast:not(.leaving)');
      if (items.length > 3) {
        const old = items[items.length - 1];
        old.classList.add('leaving');
        setTimeout(() => old.remove(), 500);
      }
      bell++;
      $('#bell-count').textContent = bell > 9 ? '9+' : bell;
    }
    setTimeout(pushToast, 1600 + Math.random() * 2000);
  }
  setTimeout(pushToast, 1200);

  /* ---------- 3b. Your to-do list follows you in ----------
     The tasks written on the first page pop up as notifications and
     ads. The rest of the noise drifts away on its own as you walk,
     but these you have to close yourself, by hand. Until you do,
     they hold you at the start of the corridor. */
  const GATE = 0.3; // where the reminders stop you
  const EXTRA = [
    { app: 'Mail', icon: '✉', color: '#0a84ff', text: '37 unread emails', sub: '3 marked urgent' },
    { app: 'Messages', icon: '💬', color: '#34c759', text: 'Group chat: 58 new messages', sub: '"did anyone finish the…"' },
    { app: 'Screen Time', icon: '⏳', color: '#5e5ce6', text: 'Your screen time is up 23% this week', sub: 'Daily average 7h 12m' },
    { app: 'Calendar', icon: '📅', color: '#ff3b30', text: 'Tomorrow: 9:00 meeting', sub: 'Prepare slides?' },
  ];
  const tasksIn = loadTasks().filter((t) => !t.done && t.text.trim()).slice(0, 10);
  // a noisy head brings extra pings along (up to 4), mixed in with your tasks
  const extras = mood ? EXTRA.slice(0, Math.round(mood.head * 4)) : [];
  const myTasks = [];
  for (let i = 0; i < Math.max(tasksIn.length, extras.length); i++) {
    if (tasksIn[i]) myTasks.push(tasksIn[i]);
    if (extras[i]) myTasks.push({ text: extras[i].text, extra: extras[i] });
  }
  const remindersEl = $('#reminders');
  const gateHint = $('#gate-hint');
  let remindersLeft = myTasks.length; // not closed yet (including not shown yet)
  let reminderQueue = myTasks.slice();
  const closedTasks = []; // the to-dos you flicked away yourself
  let reminderTimer = null;
  let gateHintTimer = null;

  // spread across the page, away from the middle where the video is
  const SPOTS = [
    { x: 0.06, y: 0.14 }, { x: 0.68, y: 0.52 }, { x: 0.36, y: 0.66 }, { x: 0.72, y: 0.16 },
    { x: 0.04, y: 0.58 }, { x: 0.46, y: 0.22 }, { x: 0.22, y: 0.36 }, { x: 0.58, y: 0.74 },
    { x: 0.14, y: 0.78 }, { x: 0.78, y: 0.34 },
  ];
  const KINDS = ['notif', 'ad', 'msg', 'alert'];

  function reminderHtml(kind, text) {
    const t = escapeHtml(text);
    if (kind === 'notif') return `
      <div class="rm__app"><i>✓</i>Reminders<small>now</small></div>
      <b class="rm__text">${t}</b><span class="rm__sub">Due today</span>`;
    if (kind === 'ad') return `
      <span class="ad-tag">Sponsored · Your list</span>
      <b class="rm__big">Still haven't done “${t}”?</b>
      <span class="rm__cta">Do it now ▸</span>`;
    if (kind === 'msg') return `
      <div class="rm__app"><i class="rm__me"></i>Note to self<small>this morning</small></div>
      <span class="rm__bubble">don't forget: ${t}</span>`;
    return `
      <div class="rm__alert"><i>!</i><div><b>${t}</b><span>is due today. You still have time… right?</span></div></div>
      <span class="rm__btns"><em>Snooze</em><em>Open</em></span>`;
  }

  function spawnReminder() {
    const text = reminderQueue.shift();
    if (text === undefined) return;
    const i = myTasks.length - reminderQueue.length - 1;
    const kind = KINDS[i % KINDS.length];
    const spot = SPOTS[i % SPOTS.length];
    const box = document.createElement('div');
    box.className = 'rm rm--' + kind;
    box.style.left = `min(${(spot.x * 100 + (Math.random() * 4 - 2)).toFixed(1)}vw, calc(100vw - 320px))`;
    box.style.top = `min(${(spot.y * 100 + (Math.random() * 4 - 2)).toFixed(1)}vh, calc(100vh - 170px))`;
    const tilt = (Math.random() * 4 - 2).toFixed(1);
    box.dataset.tilt = tilt;
    box.style.setProperty('--tilt', tilt + 'deg');
    const x = text.extra;
    if (x) box.className = 'rm rm--notif';
    box.innerHTML = (x
      ? `<div class="rm__app"><i style="background:${x.color}">${x.icon}</i>${x.app}<small>now</small></div>
         <b class="rm__text">${escapeHtml(x.text)}</b><span class="rm__sub">${escapeHtml(x.sub)}</span>`
      : reminderHtml(kind, text.text)) +
      `<button type="button" class="rm__x" aria-label="Close reminder: ${escapeHtml(text.text)}">✕</button>`;
    box.querySelector('.rm__x').addEventListener('click', (e) => closeReminder(box, x ? null : text.text, e));
    remindersEl.appendChild(box);
    bell++;
    $('#bell-count').textContent = bell > 9 ? '9+' : bell;
  }

  function startReminders() {
    if (!myTasks.length) return;
    const next = () => {
      spawnReminder();
      if (reminderQueue.length) reminderTimer = setTimeout(next, 1300 + Math.random() * 900);
    };
    reminderTimer = setTimeout(next, 1400);
  }

  // You flick it away yourself: it flies off the way you'd swipe it.
  function closeReminder(box, text, e) {
    if (box.classList.contains('gone')) return;
    box.classList.add('gone');
    const r = box.getBoundingClientRect();
    const dir = r.left + r.width / 2 < innerWidth / 2 ? -1 : 1;
    box.animate([
      { transform: `rotate(${box.dataset.tilt}deg) translate(0, 0) scale(1)`, opacity: 1 },
      { transform: `rotate(${dir * 14}deg) translate(${dir * 60}px, -30px) scale(0.96)`, opacity: 1, offset: 0.25 },
      { transform: `rotate(${dir * 28}deg) translate(${dir * (innerWidth * 0.6)}px, -${innerHeight * 0.25}px) scale(0.7)`, opacity: 0 },
    ], { duration: 650, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
    setTimeout(() => box.remove(), 700);

    // a small note where it was
    const note = document.createElement('span');
    note.className = 'rm-wait';
    note.textContent = text ? 'It can wait.' : 'Not now.';
    note.style.left = r.left + r.width / 2 + 'px';
    note.style.top = r.top + r.height / 2 + 'px';
    document.body.appendChild(note);
    setTimeout(() => note.remove(), 2200);

    if (text) closedTasks.push(text);
    remindersLeft--;
    if (remindersLeft <= 0) {
      showGateHint('All of it can wait. Keep walking.', 2600);
      readScroll();
    }
  }

  function gateClosed() { return remindersLeft > 0; }

  // Tried to walk on with reminders still open
  function bumpGate() {
    if (reminderQueue.length) { clearTimeout(reminderTimer); while (reminderQueue.length) spawnReminder(); }
    showGateHint(remindersLeft === 1
      ? 'One reminder is still following you. Close it to keep walking.'
      : `${remindersLeft} reminders are still following you. Close them to keep walking.`, 2600);
    remindersEl.querySelectorAll('.rm:not(.gone)').forEach((b) => {
      b.animate([{ translate: '0 0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 380 });
    });
  }

  function showGateHint(msg, ms) {
    gateHint.textContent = msg;
    gateHint.classList.add('show');
    clearTimeout(gateHintTimer);
    gateHintTimer = setTimeout(() => gateHint.classList.remove('show'), ms);
  }

  let cd = 299;
  setInterval(() => {
    cd = cd <= 0 ? 299 : cd - 1;
    $('#countdown').textContent = String(Math.floor(cd / 60)).padStart(2, '0') + ':' + String(cd % 60).padStart(2, '0');
  }, 1000);

  /* ---------- 4. The YouTube player ----------
     YouTube refuses to play (Error 153) when it can't tell which website
     is embedding it. So we build the iframe ourselves with:
       - referrerpolicy="strict-origin-when-cross-origin" (sends our site's address)
       - origin= and widget_referrer= set to this page's address
     and only then hand that iframe to the YouTube API for play/pause control.
     Note: this still can't work from file:// because a file has no web address. */
  let player = null;

  function makeIframe(id, extra = {}) {
    const isWeb = location.protocol === 'http:' || location.protocol === 'https:';
    const q = new URLSearchParams({ rel: '0', playsinline: '1', enablejsapi: '1', ...extra });
    if (isWeb) {
      q.set('origin', location.origin);
      q.set('widget_referrer', location.origin + location.pathname);
    }
    const iframe = document.createElement('iframe');
    iframe.id = id;
    iframe.src = `https://www.youtube.com/embed/${videoId}?${q}`;
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
    return iframe;
  }

  function buildIframe() {
    const iframe = makeIframe('player');
    iframe.allowFullscreen = true;
    iframe.title = 'Feature presentation';
    $('#player').replaceWith(iframe);
  }

  /* ScreenX: the side walls play the film itself (muted copies, blurred by
     the .wing CSS) and follow the main player: play, pause and position. */
  const wingPlayers = [];
  function buildWings() {
    ['wing-l', 'wing-r'].forEach((wid) => {
      const f = makeIframe(wid + '-video', { mute: '1', controls: '0', disablekb: '1', iv_load_policy: '3', fs: '0' });
      f.className = 'wing__video';
      f.tabIndex = -1;
      f.setAttribute('aria-hidden', 'true');
      $('#' + wid).appendChild(f);
    });
  }
  function syncWings() {
    if (!player || !player.getPlayerState) return;
    const state = player.getPlayerState();
    const t = player.getCurrentTime ? player.getCurrentTime() : 0;
    for (const w of wingPlayers) {
      if (!w.ready) continue;
      try {
        if (state === 1) {
          if (Math.abs(w.p.getCurrentTime() - t) > 0.6) w.p.seekTo(t + 0.15, true);
          if (w.p.getPlayerState() !== 1) w.p.playVideo();
        } else if (w.p.getPlayerState() === 1) {
          w.p.pauseVideo();
          w.p.seekTo(t, true);
        }
      } catch (e) { /* a wing that fails just keeps the thumbnail */ }
    }
  }

  if (videoId) {
    buildIframe();
    if (hallKey === 'screenx') buildWings();
    // The API adds play/pause control (Space key, auto-play on lock)
    // and keeps the ScreenX side walls in step with the film.
    window.onYouTubeIframeAPIReady = function () {
      player = new YT.Player('player', {
        events: {
          onStateChange: (e) => {
            syncWings();
            // the film is over: the lights come up
            if (e.data === 0 && locked) setTimeout(showReturn, 1800);
          },
        },
      });
      if (hallKey === 'screenx') {
        ['wing-l-video', 'wing-r-video'].forEach((id) => {
          const w = { ready: false, p: null };
          w.p = new YT.Player(id, { events: { onReady: () => { w.ready = true; w.p.mute(); syncWings(); } } });
          wingPlayers.push(w);
        });
        setInterval(syncWings, 1500);
      }
    };
    const api = document.createElement('script');
    api.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(api);
  }

  /* ---------- 5. Collect everything that should fade ---------- */
  const DUR = 0.16; // how much scroll each element takes to disappear
  const noiseItems = $$('.noise').map((el) => {
    const [x, y, r] = (el.dataset.fly || '0,80,0').split(',').map(Number);
    return { el, start: parseFloat(el.dataset.start || '0.1'), x, y, r, last: -1 };
  });

  // Floor lights
  const LIGHTS = 14;
  ['#aisle-l', '#aisle-r'].forEach((sel) => {
    const a = $(sel);
    for (let i = 0; i < LIGHTS; i++) a.appendChild(document.createElement('i'));
  });
  const lights = { l: $$('#aisle-l i'), r: $$('#aisle-r i') };

  const WHISPERS = [
    [0.07, 'Notifications silenced'],
    [0.18, 'Ads left in the lobby'],
    [0.3, 'Comments fade behind you'],
    [0.44, 'Recommendations dismissed'],
    [0.58, 'The doors close softly'],
    [0.75, 'House lights down'],
    [0.9, seat ? `Find your seat: ${seat.row}${seat.num}` : 'Find your seat'],
  ];

  /* ---------- 6. The render loop ---------- */
  const screen = $('#screen');
  const slot = $('#slot');
  const dark = $('#dark');
  const spill = $('#spill');
  const whisper = $('#whisper');
  const journey = $('#journey');
  const journeyFill = $('#journey-fill');
  const journeySteps = $$('#journey li');
  const lockUi = $('#lock-ui');

  let progress = 0;     // smoothed — what you see
  let target = 0;       // raw — where the scrollbar is
  let locked = false;
  let lastWhisper = '';
  let lastWhisperAt = 0;
  let lastRendered = -1;
  let lampsOff = false;
  let ending = []; // timers for the seat → "Enjoy." → lights-out ending

  function say(msg) {
    if (msg === lastWhisper) return;
    whisper.classList.remove('show');
    lastWhisper = msg;
    lastWhisperAt = performance.now();
    if (msg) setTimeout(() => { if (lastWhisper === msg) { whisper.textContent = msg; whisper.classList.add('show'); } }, 250);
  }

  let lastBump = 0;
  function readScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    target = max > 0 ? clamp(scrollY / max) : 0;
    // your to-dos hold you at the start of the corridor until you close them
    if (gateClosed() && target > GATE) {
      target = GATE;
      const now = performance.now();
      if (now - lastBump > 1800) { lastBump = now; bumpGate(); }
    }
  }

  function screenTargetRect() {
    const vw = innerWidth, vh = innerHeight;
    let maxW = vw * 0.9, maxH = vh * 0.78;
    if (hallKey === 'imax') { maxW = vw * 0.94; maxH = vh * 0.82; }
    if (hallKey === 'screenx') { maxW = vw * 0.6; maxH = vh * 0.72; }
    if (hallKey === 'dolby') { maxW = vw * 0.94; }
    // nearer rows → bigger screen (never wider or taller than the window)
    maxW = Math.min(vw * 0.99, maxW * seatScale);
    maxH = Math.min(vh * 0.94, maxH * seatScale);
    const w = Math.min(maxW, maxH * hall.ratio);
    const h = w / hall.ratio;
    const lift = (closeness - 0.5) * 0.06 * vh; // front rows look up a little
    const top = clamp((vh - h) / 2 - lift, 0, vh - h);
    return { left: (vw - w) / 2, top, width: w, height: h };
  }

  function render(p) {
    // a) noise drifts away, one piece at a time
    for (const n of noiseItems) {
      const t = ease((p - n.start) / DUR);
      if (Math.abs(t - n.last) < 0.002) continue;
      n.last = t;
      n.el.style.opacity = (1 - t).toFixed(3);
      n.el.style.transform = t === 0 ? '' :
        `translate(${n.x * t}px, ${n.y * t}px) rotate(${n.r * t}deg) scale(${1 - 0.12 * t})`;
      n.el.style.filter = t > 0 ? `blur(${(t * 6).toFixed(1)}px)` : '';
      n.el.style.visibility = t >= 0.999 ? 'hidden' : '';
    }

    corridorSound(p);

    // b) the room gets darker
    dark.style.opacity = ease((p - 0.04) / 0.72).toFixed(3);

    // c) the video grows from its little box into the hall's screen
    const from = slot.getBoundingClientRect();
    const to = screenTargetRect();
    const k = ease((p - 0.4) / 0.52);
    screen.style.left = lerp(from.left, to.left, k) + 'px';
    screen.style.top = lerp(from.top, to.top, k) + 'px';
    screen.style.width = lerp(from.width, to.width, k) + 'px';
    screen.style.height = lerp(from.height, to.height, k) + 'px';
    screen.style.borderRadius = lerp(12, hallKey === 'imax' ? 4 : 2, k) + 'px';

    spill.style.opacity = (ease((p - 0.6) / 0.35) * 0.32).toFixed(3);
    spill.style.width = to.width * 1.1 + 'px';
    spill.style.height = to.height * 1.1 + 'px';

    // d) floor lights: they switch on one by one as you walk
    const glow = lampsOff ? 0 : ease((p - 0.08) / 0.25);
    const lit = Math.floor(clamp(p / 0.92) * LIGHTS);
    for (let i = 0; i < LIGHTS; i++) {
      const o = i < lit ? glow * (0.35 + 0.65 * (i / LIGHTS)) : 0;
      lights.l[i].style.opacity = o;
      lights.r[i].style.opacity = o;
    }

    // e) little cues: where you are, what just went quiet
    journey.classList.toggle('show', p > 0.3 && !locked);
    journeyFill.style.height = (p * 100).toFixed(1) + '%';
    let current = 0;
    journeySteps.forEach((li, i) => { if (p >= parseFloat(li.dataset.at)) current = i; });
    journeySteps.forEach((li, i) => li.classList.toggle('on', i === current));

    // (while the seat → "Enjoy." ending plays, the captions are timed instead)
    if (!locked) {
      let msg = '';
      for (const [at, text] of WHISPERS) if (p >= at) msg = text;
      if (p < 0.06) msg = '';
      say(msg);
    }

  }

  function tick() {
    // Smoothly follow the scrollbar. Scroll slowly → a slow, gentle walk in.
    progress += (target - progress) * 0.075;
    if (Math.abs(target - progress) < 0.0004) progress = target;

    if (Math.abs(progress - lastRendered) > 0.0002 || resized) {
      render(progress);
      lastRendered = progress;
      resized = false;
    }

    if (!locked && target >= 0.985 && progress >= 0.98) lock();
    requestAnimationFrame(tick);
  }

  let resized = true;
  addEventListener('resize', () => { resized = true; readScroll(); });
  addEventListener('scroll', readScroll, { passive: true });

  /* ---------- 7. Lock: you're in your seat ---------- */
  let idleTimer = null;
  let rumbleTimer = null;

  function showControls() {
    if (!locked) return;
    lockUi.classList.add('show');
    document.documentElement.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      lockUi.classList.remove('show');
      document.documentElement.classList.add('idle');
    }, 3000);
  }

  /* 4DX motion: a few different kinds of movement, picked at random.
     Each one is a list of keyframes (x, y in px, tilt in deg) over a duration. */
  const SHAKE_TARGETS = ['#screen', '#spill', '#aisle-l', '#aisle-r'];

  function jitter(steps, amp, envelope) {
    const frames = [];
    for (let i = 0; i <= steps; i++) {
      const k = envelope(i / steps) * amp;
      const last = i === 0 || i === steps;
      frames.push({
        translate: last ? '0px 0px' : `${((Math.random() * 2 - 1) * k).toFixed(1)}px ${((Math.random() * 2 - 1) * k).toFixed(1)}px`,
      });
    }
    return frames;
  }

  const MOTIONS = {
    // a sudden jolt that dies away
    jolt: () => ({ frames: jitter(12, 6, (t) => 1 - t), duration: 900, sound: { attack: 0.05, length: 1 } }),
    // slowly builds up, peaks, then settles: like the engine of a car warming up
    swell: () => ({ frames: jitter(60, 7, (t) => Math.sin(Math.PI * Math.pow(t, 0.8))), duration: 4800, sound: { attack: 2.6, length: 4.6, strength: 0.7 } }),
    // a slow sway left and right, like turning a corner
    sway: () => ({
      frames: [0, 0.25, 0.5, 0.75, 1].map((t, i) => ({
        translate: `${[0, -10, 8, -5, 0][i]}px 0px`,
        rotate: `${[0, -0.6, 0.5, -0.3, 0][i]}deg`,
      })),
      duration: 3400, easing: 'ease-in-out', sound: { attack: 1.2, length: 3, strength: 0.5 },
    }),
    // a dip: the seat drops and comes back up
    drop: () => ({
      frames: [{ translate: '0px 0px' }, { translate: '0px 12px', offset: 0.25 }, { translate: '0px -3px', offset: 0.6 }, { translate: '0px 0px' }],
      duration: 1300, easing: 'ease-out', sound: { attack: 0.08, length: 1.2 },
    }),
    // two or three quick bumps in a row, like a bumpy road
    bumps: () => {
      const n = 2 + Math.floor(Math.random() * 2);
      const frames = [{ translate: '0px 0px' }];
      for (let i = 0; i < n; i++) {
        frames.push({ translate: `${(Math.random() * 4 - 2).toFixed(1)}px -6px`, offset: (i + 0.3) / n });
        frames.push({ translate: '0px 2px', offset: (i + 0.6) / n });
      }
      frames.push({ translate: '0px 0px' });
      return { frames, duration: 650 * n, sound: { attack: 0.05, length: 0.6 * n, strength: 0.7 } };
    },
  };

  function fourDxRumble(kind) {
    const names = Object.keys(MOTIONS);
    const m = MOTIONS[kind || names[Math.floor(Math.random() * names.length)]]();
    SHAKE_TARGETS.forEach((sel) => {
      $(sel).animate(m.frames, { duration: m.duration, easing: m.easing || 'linear' });
    });
    Ambience.rumble(m.sound);
  }

  function lock() {
    locked = true;
    progress = target = 1;
    scrollTo(0, document.documentElement.scrollHeight);
    document.documentElement.classList.add('locked');
    document.body.classList.add('in-seat');
    screen.classList.add('final');
    Ambience.preload(); // get the crowd & popcorn recordings ready
    render(1);

    // Sound: the lobby crowd fades away, hall hum and popcorn fade in
    // Silence: just the hum. Company: a little of the crowd stays with you.
    const need = mood && mood.need;
    if (need === 'company') Ambience.setLevel('crowd', 0.3); else Ambience.stop('crowd');
    (need === 'silence' ? ['hum'] : ['hum', 'popcorn']).forEach((n) => {
      Ambience.start(n);
      const btn = document.querySelector(`.amb[data-sound="${n}"]`);
      if (btn) btn.setAttribute('aria-pressed', 'true');
    });
    showControls();

    // Ending: let "Find your seat" stay a moment, then "Enjoy.",
    // then the aisle lamps go out and the captions fade.
    const seatMsg = WHISPERS[WHISPERS.length - 1][1];
    const shownFor = lastWhisper === seatMsg ? performance.now() - lastWhisperAt : 0;
    const hold = Math.max(0, 2600 - shownFor);
    ending = [
      setTimeout(() => say(seatMsg), 0),
      setTimeout(() => {
        say('Enjoy.');
        lampsOff = true;
        document.documentElement.classList.add('lamps-off');
        render(1);
      }, hold),
      setTimeout(() => say(''), hold + 3200),
    ];

    if (hallKey === '4dx') {
      fourDxRumble('swell');
      const again = () => {
        rumbleTimer = setTimeout(() => { if (locked) { fourDxRumble(); again(); } }, 14000 + Math.random() * 16000);
      };
      again();
    }

    // try to start the film (browsers may still ask for a click)
    try { if (player && player.playVideo) player.playVideo(); } catch (e) {}
  }

  function unlock() {
    locked = false;
    backToCorridorSound();
    ending.forEach(clearTimeout);
    ending = [];
    lampsOff = false;
    document.documentElement.classList.remove('lamps-off');
    say('');
    clearTimeout(rumbleTimer);
    clearTimeout(idleTimer);
    document.documentElement.classList.remove('locked', 'idle');
    document.body.classList.remove('in-seat');
    screen.classList.remove('final');
    lockUi.classList.remove('show');
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo(0, max * 0.9);
    readScroll();
  }

  /* ---------- 7b. Fidgeting in your seat ----------
     Move the mouse around a lot while the film plays and the
     person next to you notices. */
  const nudgeEl = $('#nudge');
  const NUDGES = [
    'The person next to you is giving you a look.',
    'Someone behind you clears their throat.',
    'The person next to you shifts in their seat. Again.',
    'Psst. The film is up there.',
  ];
  let fidget = 0, lastMove = 0, lastX = null, lastY = null, lastNudge = -1e9, nudgeCount = 0, nudgeTimer = null;
  function trackFidget(e) {
    if (!locked || returning) { lastX = null; return; }
    const now = performance.now();
    if (lastX !== null) {
      fidget *= Math.exp(-(now - lastMove) / 700); // calms down quickly when you stop
      fidget += Math.hypot(e.clientX - lastX, e.clientY - lastY);
    }
    lastX = e.clientX; lastY = e.clientY; lastMove = now;
    if (fidget > 2600 && now - lastNudge > 9000) {
      lastNudge = now;
      fidget = 0;
      nudgeEl.textContent = NUDGES[nudgeCount++ % NUDGES.length];
      nudgeEl.classList.add('show');
      clearTimeout(nudgeTimer);
      nudgeTimer = setTimeout(() => nudgeEl.classList.remove('show'), 3600);
    }
  }
  addEventListener('mousemove', trackFidget);

  addEventListener('mousemove', showControls);
  addEventListener('touchstart', showControls, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && locked && !returning) unlock();
    if (e.key === ' ' && locked && player && player.getPlayerState) {
      e.preventDefault();
      player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo();
    }
  });

  /* ---------- 8. Ambience ----------
     Corridor: the lobby crowd murmurs, getting quieter the further you walk.
     Seat: crowd fades out; hall hum + popcorn fade in (adjustable in the dock).
     Back to the corridor or leaving: hum + popcorn fade out, crowd returns. */
  let lastCrowdLevel = -1;
  function corridorSound(p) {
    if (locked) return;
    const level = Math.round((1 - 0.75 * ease(p / 0.95)) * 20) / 20;
    if (level !== lastCrowdLevel) { lastCrowdLevel = level; Ambience.setLevel('crowd', level); }
  }
  function backToCorridorSound() {
    ['hum', 'popcorn'].forEach((n) => {
      Ambience.stop(n);
      const btn = document.querySelector(`.amb[data-sound="${n}"]`);
      if (btn) btn.setAttribute('aria-pressed', 'false');
    });
    lastCrowdLevel = -1;
    Ambience.start('crowd');
  }
  /* ---------- 8b. Stepping out to another tab ----------
     Leave the tab while in your seat and the film pauses. Come back
     and the seat has kept warm for you. */
  const warm = $('#warm');
  let pausedByTab = false;
  function resumeFromWarm() {
    if (!warm.classList.contains('show')) return;
    warm.classList.remove('show');
    if (pausedByTab) { try { player && player.playVideo && player.playVideo(); } catch (e) {} }
    pausedByTab = false;
  }
  document.addEventListener('visibilitychange', () => {
    if (!locked || returning) return;
    if (document.hidden) {
      try {
        pausedByTab = !!(player && player.getPlayerState && player.getPlayerState() === 1);
        if (pausedByTab) player.pauseVideo();
      } catch (e) { pausedByTab = false; }
      Ambience.stopAll();
    } else {
      warm.classList.add('show');
      ['hum', 'popcorn'].forEach((n) => {
        const btn = document.querySelector(`.amb[data-sound="${n}"]`);
        if (btn && btn.getAttribute('aria-pressed') === 'true') Ambience.start(n);
      });
      if (mood && mood.need === 'company') { Ambience.start('crowd'); Ambience.setLevel('crowd', 0.3); }
    }
  });
  warm.addEventListener('click', resumeFromWarm);
  document.addEventListener('keydown', (e) => {
    if (warm.classList.contains('show') && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.stopPropagation(); resumeFromWarm(); }
  }, true);

  // How long you actually sat and rested (in the seat, tab in front)
  let restMs = 0;
  setInterval(() => { if (locked && !returning && !document.hidden) restMs += 1000; }, 1000);

  function archiveVisit() {
    if (!videoId) return;
    const titleEl = $('#meta-title').textContent.trim();
    const now = new Date();
    addToArchive({
      id: now.getTime().toString(36),
      at: now.toISOString(),
      v: videoId,
      title: /^Loading/.test(titleEl) ? 'Your feature presentation' : titleEl,
      channel: $('#meta-channel').textContent.trim(),
      hall: hallKey,
      seat: seat ? seat.id : '',
      closed: closedTasks.slice(),
      restMs,
      mood: mood ? { energy: mood.energy, head: mood.head, need: mood.need } : null,
    });
  }

  /* ---------- 9. Leaving: the lights come up ----------
     Leave theater, or the film ends: the sound fades, the room gets a
     little lighter, and your list comes back one task at a time,
     calmly this time. */
  let returning = false;
  function showReturn() {
    if (returning) return;
    returning = true;
    warm.classList.remove('show');
    archiveVisit();
    Ambience.stopAll();
    try { if (player && player.pauseVideo) player.pauseVideo(); } catch (e) {}
    clearTimeout(rumbleTimer);
    say('');
    lockUi.classList.remove('show');
    document.documentElement.classList.remove('idle');
    document.documentElement.classList.add('returning');

    const box = $('#return');
    const ul = $('#return-tasks');
    const list = loadTasks();
    ul.innerHTML = '';
    list.forEach((t) => {
      const li = document.createElement('li');
      li.className = t.done ? 'done' : '';
      li.innerHTML = `<i></i><span>${escapeHtml(t.text)}</span>`;
      ul.appendChild(li);
    });
    box.hidden = false;
    requestAnimationFrame(() => box.classList.add('on'));

    const STEP = 750;
    const items = Array.from(ul.children);
    setTimeout(() => $('#return-lead').classList.add('show'), 900);
    items.forEach((li, i) => setTimeout(() => li.classList.add('show'), 2400 + i * STEP));
    const after = 2400 + items.length * STEP + (items.length ? 600 : 0);
    $('#return-kept').textContent = videoId
      ? `Your ticket is kept in your archive. You rested ${formatRest(restMs)}.` : '';
    setTimeout(() => $('#return-ready').classList.add('show'), after);
    setTimeout(() => $('#return-kept').classList.add('show'), after + 500);
    setTimeout(() => $('#return-btns').classList.add('show'), after + 1000);
  }
  $('#leave').addEventListener('click', (e) => {
    e.preventDefault();
    showReturn();
  });

  $$('.amb').forEach((btn) => {
    btn.addEventListener('click', () => {
      const on = Ambience.toggle(btn.dataset.sound);
      btn.setAttribute('aria-pressed', String(on));
    });
  });
  $$('.amb-vol').forEach((r) => {
    r.addEventListener('input', () => Ambience.setVolume(r.dataset.sound, r.value / 100));
  });

  /* ---------- Go ---------- */
  /* ---------- Intro: the "scroll slowly" message comes first ---------- */
  const intro = $('#intro');
  if (mood) $('#intro-mood').textContent = moodLine(mood);
  document.documentElement.classList.add('intro-on');
  function enterLobby() {
    if (!intro || intro.classList.contains('gone')) return;
    intro.classList.add('gone');
    Ambience.start('crowd'); // the click lets the browser play sound
    Ambience.setLevel('crowd', 1);
    document.documentElement.classList.remove('intro-on');
    startReminders();
    setTimeout(() => intro.remove(), 900);
  }
  $('#intro-go').addEventListener('click', enterLobby);
  addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') enterLobby(); });
  setTimeout(() => $('#intro-go').focus(), 400);

  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  readScroll();
  requestAnimationFrame(tick);
})();
