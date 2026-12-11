// Stream remote (/dashboard/remote/): one page for everything done mid-stream, on the laptop or phone. Death counter,
// Phasmophobia ghost guessing and round logging, the Your Choice vote, running late or cancelling tonight, and rolling
// the credits. For ghost guessing it reads Dismeigh's public chat anonymously (read-only) and keeps the open round's
// guesses in this browser until the round is saved.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { GHOSTS, match } = window.GhostMatch;
  const api = async body => {
    const r = await fetch('/api/admin/ghosts', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 401) { $('gl-app').hidden = true; $('gl-gate').hidden = false; throw new Error('signed out'); }
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const flash = (el, t) => { el.textContent = t; clearTimeout(el.t); el.t = setTimeout(() => { el.textContent = ''; }, 8000); };
  let board = null, win = { state: 'closed' }, real = '', mine = '', crewPicked = new Set();
  // Guesses for the open window: { opened, guesses: { login: { name, ghost } } }, kept in this browser in case of a reload
  let G = (() => { try { return JSON.parse(localStorage.getItem('dm-ghost-guesses') || 'null'); } catch { return null; } })() || { opened: 0, guesses: {} };
  const keep = () => { try { localStorage.setItem('dm-ghost-guesses', JSON.stringify(G)); } catch {} };
  const pick = (() => { try { return JSON.parse(localStorage.getItem('dm-ghost-pick') || '{}'); } catch { return {}; } })();
  const keepPick = () => { try { localStorage.setItem('dm-ghost-pick', JSON.stringify({ map: $('gl-map').value, other: $('gl-map-other').value, level: $('gl-level').value, crew: [...crewPicked] })); } catch {} };

  // ----- the window -----
  const accepting = () => win.state === 'open' && Date.now() < win.lockAt;
  function syncWindow(w) {
    win = w || { state: 'closed' };
    if (win.state !== 'closed' && win.opened !== G.opened) { G = { opened: win.opened, guesses: {} }; keep(); }
    drawWindow();
  }
  function drawWindow() {
    const left = win.lockAt - Date.now(), open = accepting();
    $('gl-pill').textContent = open ? `Open · locks in ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` : win.state === 'closed' ? 'Closed' : 'Locked';
    $('gl-pill').dataset.state = open ? 'open' : win.state === 'closed' ? 'closed' : 'locked';
    $('gl-open').hidden = win.state !== 'closed'; $('gl-lock').hidden = !open; $('gl-stop').hidden = win.state === 'closed';
    const t = new Map(); for (const g of Object.values(G.guesses)) t.set(g.ghost, (t.get(g.ghost) || 0) + 1);
    const n = Object.keys(G.guesses).length;
    $('gl-tally').innerHTML = win.state === 'closed' ? '' : n ? [...t].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([g, c]) => `<li><b>${esc(g)}</b> ${c}</li>`).join('') + `<li class="gl-total">${n} ${n === 1 ? 'guess' : 'guesses'}</li>` : '<li class="gl-total">No guesses yet. Chat types a ghost name to guess.</li>';
  }
  setInterval(drawWindow, 1000);
  async function act(body, msgEl, done) {
    const { status, data } = await api(body);
    if (status !== 200) { flash(msgEl || $('gl-msg'), data.error || 'Couldn’t save.'); return null; }
    take(data); if (done) flash(msgEl || $('gl-msg'), typeof done === 'function' ? done(data) : done); return data;
  }
  $('gl-open').addEventListener('click', () => act({ action: 'open' }, null, 'Guessing is open.'));
  $('gl-lock').addEventListener('click', () => act({ action: 'lock' }, null, 'Guesses locked.'));
  $('gl-stop').addEventListener('click', () => act({ action: 'stop' }, null, 'Guessing is off until you start it again.'));
  $('gl-lockmins').addEventListener('change', e => act({ action: 'lockmins', minutes: Number(e.target.value) }, null, `Guesses lock after ${e.target.value} minutes from the next round on.`));

  // ----- chat (read-only, anonymous) -----
  const tag = (tags, k) => { const m = new RegExp(`(?:^|;)${k}=([^;]*)`).exec(tags || ''); return m ? m[1] : ''; };
  let wait = 5000;
  function connect() {
    let ws; try { ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443'); } catch { $('gl-chat').textContent = 'Can’t reach chat'; return; }
    ws.onopen = () => { wait = 5000; ws.send('CAP REQ :twitch.tv/tags'); ws.send('PASS SCHMOOPIIE'); ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 89999)}`); ws.send('JOIN #dismeigh'); $('gl-chat').textContent = 'Reading chat ✓'; $('gl-chat').dataset.ok = '1'; };
    ws.onmessage = e => { for (const line of String(e.data).split('\r\n')) {
      if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
      const m = /^@(\S+) :(\w+)!\S+ PRIVMSG #dismeigh :(.*)$/.exec(line); if (!m || !accepting()) continue;
      const ghost = match(m[3], tag(m[1], 'emotes')); if (!ghost) continue;
      const login = m[2].toLowerCase(); if (login === 'dismeigh') continue;
      const name = (tag(m[1], 'display-name').replace(/\\s/g, ' ') || login).slice(0, 25);
      G.guesses[login] = { name, ghost }; keep(); drawWindow();
    } };
    ws.onclose = () => { $('gl-chat').textContent = 'Reconnecting to chat…'; delete $('gl-chat').dataset.ok; setTimeout(connect, wait); wait = Math.min(wait * 2, 60000); };
  }

  // ----- the round form -----
  const grid = (el, on) => { el.innerHTML = GHOSTS.map(g => `<button type="button" role="radio" aria-checked="${g === on}" class="gl-g${g === on ? ' is-on' : ''}" data-g="${esc(g)}">${esc(g.replace(/^The /, ''))}</button>`).join(''); };
  $('gl-real').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; real = b.dataset.g; grid($('gl-real'), real); });
  $('gl-guess').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; mine = mine === b.dataset.g ? '' : b.dataset.g; grid($('gl-guess'), mine); });
  $('gl-map').addEventListener('change', () => { $('gl-map-other').hidden = $('gl-map').value !== '__other'; keepPick(); });
  $('gl-level').addEventListener('change', keepPick); $('gl-map-other').addEventListener('change', keepPick);
  $('gl-crew').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; const n = b.dataset.c; if (crewPicked.has(n)) crewPicked.delete(n); else crewPicked.add(n); b.setAttribute('aria-pressed', crewPicked.has(n)); keepPick(); });
  $('gl-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!real) return flash($('gl-msg'), 'Tap the ghost it really was first.');
    const btn = e.target.querySelector('.gl-save'); btn.disabled = true;
    const crew = [...crewPicked, ...$('gl-crew-other').value.split(',').map(s => s.trim()).filter(Boolean)];
    const d = await act({ action: 'log', ghost: real, guess: mine, map: $('gl-map').value === '__other' ? $('gl-map-other').value : $('gl-map').value, level: $('gl-level').value,
      died: $('gl-died').checked, money: Number($('gl-money').value) || 0, crew, guesses: G.guesses, next: $('gl-next').checked },
    null, x => `Saved: ${real}${mine ? (mine === real ? ' — you got it!' : ` (you guessed ${mine})`) : ''}. Chat: ${x.chatRight} of ${x.chatN} right.${$('gl-next').checked ? ' Guessing is open for the next round.' : ''}`);
    btn.disabled = false;
    if (d) { real = ''; mine = ''; grid($('gl-real'), ''); grid($('gl-guess'), ''); $('gl-died').checked = false; $('gl-money').value = ''; $('gl-crew-other').value = ''; G = { opened: d.window?.opened || 0, guesses: {} }; keep(); drawWindow(); }
  });

  // ----- recent rounds and names -----
  const day = t => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  function take(d) {
    board = d; syncWindow(d.window);
    const s = d.stats;
    $('gl-sum').textContent = s.total ? `${s.total} rounds · you’re right ${s.accuracy}% of the time · best streak ${s.best} · vs chat ${s.vs.dismeigh}–${s.vs.chat}` : 'No rounds yet.';
    $('gl-recent').innerHTML = s.recent.map(r => `<li class="st-up-row"><span><b>${esc(r.ghost)}</b> ${r.guess ? (r.guess === r.ghost ? '✓' : `<s>${esc(r.guess)}</s>`) : ''} <span class="dash-meta">${esc([day(r.at), r.map, r.level, r.died ? 'died' : '', r.money ? `$${r.money}` : ''].filter(Boolean).join(' · '))}</span></span><button type="button" class="dash-btn dash-small" data-del="${r.id}">Delete</button></li>`).join('');
    $('gl-names').innerHTML = d.guessers.length ? d.guessers.map(g => `<li class="st-up-row"><span>${esc(g.name)} <span class="dash-meta">${g.total} guess${g.total === 1 ? '' : 'es'}${g.hidden ? ' · hidden' : ''}</span></span><button type="button" class="dash-btn dash-small" data-${g.hidden ? 'unhide' : 'hide'}="${esc(g.login)}">${g.hidden ? 'Show' : 'Hide'}</button></li>`).join('') : '<li>No guesses yet.</li>';
    $('gl-lockmins').value = String(d.lockMins);
  }
  $('gl-recent').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b && confirm('Delete this round? Its chat guesses go too.')) act({ action: 'delete', id: Number(b.dataset.del) }, $('gl-recmsg'), 'Round deleted.'); });
  $('gl-names').addEventListener('click', e => { const b = e.target.closest('[data-hide],[data-unhide]'); if (b) act(b.dataset.hide ? { action: 'hide', login: b.dataset.hide } : { action: 'unhide', login: b.dataset.unhide }); });

  // ----- the rest of the remote -----
  const call = async (path, body) => {
    const r = await fetch(`/api/admin/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const et = t => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(':00', '');
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

  // Live status
  async function liveBar() {
    try {
      const l = await (await fetch('/api/live', { cache: 'no-store' })).json();
      $('rm-dot').dataset.live = l.live ? '1' : '';
      const mins = l.live && l.startedAt ? Math.floor((Date.now() - Date.parse(l.startedAt)) / 60000) : 0;
      $('rm-live').textContent = l.live ? `Live${l.game ? `: ${l.game}` : ''}${mins ? ` · ${Math.floor(mins / 60)}h ${mins % 60}m` : ''}` : 'Offline';
    } catch { $('rm-live').textContent = 'Can’t check Twitch'; }
  }

  // Death counter: taps add up and save after a short pause, so fast tapping doesn't flood the site
  let deaths = null, pending = 0, dTimer = 0;
  function drawDeaths() {
    const on = !!deaths?.game;
    $('rm-d-game').textContent = on ? deaths.game : 'No run going';
    $('rm-d-live').hidden = !on; $('rm-d-end').hidden = !on;
    $('rm-d-num').textContent = String((deaths?.count || 0) + pending);
    $('rm-d-new').placeholder = on ? 'Different game? Start a new run' : 'Game for a new run';
  }
  async function loadDeaths() { const { status, data } = await call('deaths'); if (status === 200) { deaths = data.deaths; drawDeaths(); } }
  const bump = n => { if (!deaths?.game) return; pending += n; if ((deaths.count || 0) + pending < 0) pending = -(deaths.count || 0); drawDeaths(); clearTimeout(dTimer); dTimer = setTimeout(saveDeaths, 700); };
  async function saveDeaths() {
    if (!pending) return; const n = pending; pending = 0;
    const { status, data } = await call('deaths', { action: 'add', n });
    if (status === 200) deaths = data.deaths || deaths; else { pending += n; flash($('rm-d-msg'), data.error || 'Couldn’t save. Tap again to retry.'); }
    drawDeaths();
  }
  $('rm-d-plus').addEventListener('click', () => bump(1));
  $('rm-d-minus').addEventListener('click', () => bump(-1));
  $('rm-d-start').addEventListener('submit', async e => {
    e.preventDefault(); const game = $('rm-d-new').value.trim(); if (!game) return $('rm-d-new').focus();
    if (deaths?.game && !confirm(`Start a new run for ${game}? The ${deaths.game} run is saved to past runs.`)) return;
    await saveDeaths(); const { status, data } = await call('deaths', { action: 'start', game });
    if (status === 200) { deaths = data.deaths; $('rm-d-new').value = ''; drawDeaths(); flash($('rm-d-msg'), `Counting deaths in ${game}.`); } else flash($('rm-d-msg'), data.error || 'Couldn’t start it.');
  });
  $('rm-d-end').addEventListener('click', async () => {
    if (!confirm('End this run? It goes into past runs and the counter hides.')) return;
    await saveDeaths(); const { status, data } = await call('deaths', { action: 'end' }); if (status === 200) { deaths = data.deaths; drawDeaths(); flash($('rm-d-msg'), 'Run ended.'); }
  });

  // Your Choice vote
  let tot = null;
  function drawVote() {
    const box = $('rm-v-body'), polls = tot?.polls || [];
    const open = polls.find(p => p.state === 'open'), sched = polls.find(p => p.state === 'scheduled'), recent = polls.find(p => p.state === 'done' || p.state === 'tie');
    const bars = p => { const top = Math.max(1, ...p.counts); return `<ul class="dash-bars">${p.options.map((o, i) => `<li><span>${esc(o)}</span><span class="dash-bar"><i style="width:${Math.round((p.counts[i] || 0) / top * 100)}%"></i></span><b>${p.counts[i] || 0}</b></li>`).join('')}</ul>`; };
    if (open) box.innerHTML = `<p><b>${esc(open.prompt)}</b> <span class="dash-meta">closes ${esc(et(open.closes))}</span></p>${bars(open)}<div class="dash-actions"><button type="button" class="dash-btn dash-primary" data-v="close" data-id="${open.id}">End vote now</button></div>`;
    else if (recent && recent.state === 'tie') box.innerHTML = `<p><b>${esc(recent.prompt)}</b> ended in a tie. Pick the winner:</p><div class="dash-actions">${recent.options.map((o, i) => `<button type="button" class="dash-btn dash-primary" data-v="pick" data-id="${recent.id}" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`;
    else box.innerHTML = `${recent?.winner ? `<p>Last vote: chat picked <b>${esc(recent.winner)}</b>.</p>` : ''}<p class="dash-note">${sched ? `Next vote opens ${esc(et(sched.opens))}.` : 'No vote running.'} Set them up in the dashboard&rsquo;s Content tab.</p>`;
  }
  async function loadVote() { const { status, data } = await call('thisorthat'); if (status === 200) { tot = data; drawVote(); } }
  $('rm-v-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    if (b.dataset.v === 'close' && !confirm('End the vote now and count it?')) return;
    const { status, data } = await call('thisorthat', { action: b.dataset.v, id: Number(b.dataset.id), option: Number(b.dataset.opt) });
    if (status === 200) { tot = data; drawVote(); flash($('rm-v-msg'), b.dataset.v === 'pick' ? 'Winner set. The stream is renamed on the schedule.' : 'Vote ended and counted.'); } else flash($('rm-v-msg'), data.error || 'Couldn’t do that.');
  });

  // Tonight's stream: running late or cancel (today's or tomorrow's next stream)
  let sb = null;
  function drawNight() {
    const box = $('rm-n-body'), soon = [today(), new Date(Date.parse(`${today()}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)];
    const e = (sb?.upcoming || []).find(x => x.sid && soon.includes(x.date));
    $('rm-tonight').textContent = e ? `· next: ${et(e.start)} ${e.title}` : '';
    if (!e) { box.innerHTML = `<p class="dash-note">No stream today or tomorrow.${(sb?.cancelled || []).length ? ' (Some nights are cancelled; put them back in the Streams tab.)' : ''}</p>`; return; }
    box.innerHTML = `<p><b>${esc(e.title)}</b> <span class="dash-meta">${esc(et(e.start))}${e.late ? ` · running ${e.late} min late` : ''}</span></p>
      <p class="dash-hint">Running late? Push it back:</p>
      <div class="dash-actions">${[10, 15, 30, 60].map(m => `<button type="button" class="dash-btn" data-n="late" data-m="${m}">${m < 60 ? `${m} min` : '1 hour'}</button>`).join('')}${e.late ? '<button type="button" class="dash-btn" data-n="ontime">Back on time</button>' : ''}</div>
      <div class="dash-actions"><button type="button" class="dash-btn rm-danger" data-n="cancel">Cancel this stream</button></div>`;
    box.dataset.key = `${e.sid}|${e.date}`;
  }
  async function loadNight() { const { status, data } = await call('streams'); if (status === 200) { sb = data; drawNight(); } }
  $('rm-n-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const [id, date] = $('rm-n-body').dataset.key.split('|'), act = b.dataset.n;
    let body = { action: act, id: Number(id), date };
    if (act === 'late') body = { ...body, minutes: Number(b.dataset.m) };
    if (act === 'cancel') { const note = prompt('Cancel tonight. Note for viewers (optional, shows on the home page):', ''); if (note === null) return; body.note = note; }
    const { status, data } = await call('streams', body);
    if (status === 200) { sb = data; drawNight(); flash($('rm-n-msg'), act === 'late' ? `Pushed back ${body.minutes} minutes.` : act === 'ontime' ? 'Back on the normal time.' : 'Cancelled. The home page says so now.'); }
    else flash($('rm-n-msg'), data.error || 'Couldn’t do that.');
  });

  // End of stream
  $('rm-roll').addEventListener('click', async () => { const { status } = await call('credits', {}); flash($('rm-e-msg'), status === 200 ? 'Rolling! The credits start within a few seconds.' : 'Couldn’t reach the site. Try again?'); });
  $('rm-stopg').addEventListener('click', () => act({ action: 'stop' }, $('rm-e-msg'), 'Ghost guessing is off until you start it again.'));

  function remoteStart() {
    liveBar(); loadDeaths(); loadVote(); loadNight();
    setInterval(liveBar, 60000); setInterval(() => { if (!pending) loadDeaths(); loadVote(); }, 30000); setInterval(loadNight, 120000);
  }

  // ----- start -----
  (async () => {
    let d; try { d = (await api()).data; } catch { return; }
    $('gl-app').hidden = false;
    grid($('gl-real'), ''); grid($('gl-guess'), '');
    $('gl-map').innerHTML = '<option value="">(not set)</option>' + d.maps.map(m => `<option>${esc(m)}</option>`).join('') + '<option value="__other">Other&hellip;</option>';
    $('gl-level').innerHTML = '<option value="">(not set)</option>' + d.levels.map(m => `<option>${esc(m)}</option>`).join('');
    if (pick.map) { $('gl-map').value = pick.map; $('gl-map-other').value = pick.other || ''; $('gl-map-other').hidden = pick.map !== '__other'; }
    if (pick.level) $('gl-level').value = pick.level;
    crewPicked = new Set(pick.crew || []);
    const crew = await fetch('/api/content/crew').then(r => r.json()).then(x => (x.crew || []).map(c => String(c.name || '').slice(0, 30)).filter(Boolean)).catch(() => []);
    $('gl-crew').innerHTML = crew.map(n => `<button type="button" class="gl-c" data-c="${esc(n)}" aria-pressed="${crewPicked.has(n)}">${esc(n)}</button>`).join('') || '<p class="dash-note">Add friends on the Crew list (Content tab) to pick them here.</p>';
    take(d); connect(); remoteStart();
    setInterval(async () => { try { const r = await fetch('/api/ghosts', { cache: 'no-store' }); if (r.ok) syncWindow((await r.json()).window); } catch {} }, 10000);
  })();
})();
