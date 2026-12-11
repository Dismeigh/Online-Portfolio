// Private dashboard (/dashboard/). Talks to /api/admin/* (see lib/admin.js and lib/kofi.js).
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = n => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })}`;
  const api = async (path, body) => {
    const r = await fetch(`/api/admin/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, data };
  };
  // Passkey helpers: WebAuthn sends bytes; the server speaks base64url
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0)); };
  const pkSupported = !!(window.PublicKeyCredential && navigator.credentials);
  // A random ID for this browser, so the dashboard can tell a new device from one it has seen before
  const deviceId = () => { try { let v = localStorage.getItem('dm-dash-device'); if (!v) { v = [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('dm-dash-device', v); } return v; } catch { return ''; } };
  const show = which => { for (const id of ['login', 'setup', 'panel']) $(id).hidden = which !== id; $('hero-bar').hidden = which !== 'panel'; };
  const money = v => Math.max(0, Number(String(v ?? '').replace(/[$,\s]/g, '')) || 0);

  // Preview follows what's typed, before saving
  function preview() {
    if (!state) return;
    const g = state.goal, p = state.progress;
    const title = $('g-title').value.trim(), blurb = $('g-blurb').value.trim();
    const target = money($('g-target').value), start = money($('g-start').value);
    const raised = Math.max(0, p.raised - (g.start || 0)) + start;
    const pct = target ? Math.min(100, Math.floor((raised / target) * 100)) : 0;
    $('pv-title').textContent = title || 'No goal yet';
    $('pv-blurb').textContent = blurb; $('pv-blurb').hidden = !blurb;
    $('pv-fill').style.width = `${pct}%`;
    $('pv-raised').textContent = usd(raised);
    $('pv-target').textContent = usd(target);
    $('pv-pct').textContent = pct;
    const dirty = title !== (g.title || '') || blurb !== (g.blurb || '') || target !== (g.target || 0) || start !== (g.start || 0)
      || $('g-memberships').checked !== (g.memberships !== false) || $('g-garage').checked !== !!g.garage;
    $('pv-dirty').hidden = !dirty;
  }
  let state = null;

  function render(s) {
    state = s;
    const g = s.goal, p = s.progress;
    const on = !!g.on;
    $('toggle').setAttribute('aria-checked', String(on));
    $('toggle').classList.toggle('is-on', on);
    $('toggle-label').textContent = on ? 'On' : 'Off';
    $('st-goal').textContent = on ? 'On' : 'Off';
    $('st-goal').closest('.dash-stat').classList.toggle('is-good', on);
    $('st-raised').textContent = g.target ? `${usd(p.raised)} of ${usd(g.target)}` : 'No goal yet';
    $('st-kofi').textContent = s.connected ? 'Connected' : 'Not connected';
    $('st-kofi').closest('.dash-stat').classList.toggle('is-good', s.connected);
    $('st-kofi').closest('.dash-stat').classList.toggle('is-warn', !s.connected);
    $('kofi-chip').className = `dash-chip ${s.connected ? 'dash-chip-ok' : 'dash-chip-warn'}`;
    $('kofi-chip-text').textContent = s.connected ? 'Connected' : 'Not connected';
    $('kofi-steps').open = !s.connected;
    $('state-note').textContent = on
      ? `Showing now in Support & Shop on the home page${g.garage ? ' and in the Garage' : ''}.`
      : 'Hidden. Turn it on to show the bar in Support & Shop on the home page.';
    $('pv-title').textContent = g.title || 'No goal yet';
    $('pv-fill').style.width = `${p.pct}%`;
    $('pv-raised').textContent = usd(p.raised);
    $('pv-target').textContent = usd(g.target);
    $('pv-pct').textContent = p.pct;
    $('pv-count').textContent = g.since ? `${p.payments} Ko-fi payment${p.payments === 1 ? '' : 's'} counted` : '';
    if (document.activeElement?.closest('#goal-form') == null) {
      $('g-title').value = g.title || '';
      $('g-blurb').value = g.blurb || '';
      $('g-target').value = g.target || '';
      $('g-start').value = g.start || '';
      $('g-memberships').checked = g.memberships !== false;
      $('g-garage').checked = !!g.garage;
    }
    preview();
    $('g-endplace').value = g.garage ? 'garage' : 'home';
    $('g-end').disabled = !g.title;
    const past = s.past || [];
    $('past-body').innerHTML = past.length ? `<ul class="dash-list">${past.map(p => `<li class="dash-row${p.funded ? ' is-pinned' : ''}">
      <div class="dash-row-main"><b>${esc(p.title)}</b> <span class="dash-meta">${esc(usd(p.raised))} of ${esc(usd(p.target))}${p.funded ? ' · Funded' : ''} · ended ${esc(new Date(p.ended).toLocaleDateString())}</span></div>
      <div class="dash-row-actions"><label class="sr-only" for="pp-${p.id}">Where it shows</label><select id="pp-${p.id}" data-past="${p.id}">
        ${[['garage', 'Garage'], ['home', 'Home page'], ['none', 'Hidden']].map(([v, l]) => `<option value="${v}"${p.place === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <button type="button" class="dash-btn dash-small dash-danger" data-pastdel="${p.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">None yet. When you finish a goal, use "End goal & save it".</p>';
    $('hook-url').textContent = s.webhookUrl;
    $('kofi-status').textContent = s.connected
      ? `Connected. Last payment received: ${s.lastPayment ? new Date(s.lastPayment).toLocaleString() : 'none yet'}.`
      : 'Not connected yet. Ko-fi payments won’t count until the steps below are done (the "already raised" amount still works).';
  }

  async function load() {
    const { status, data } = await api('goal');
    if (status === 401) return show('login');
    if (status !== 200) { show('login'); $('login-msg').textContent = data.error || 'The dashboard is offline.'; return; }
    const first = $('panel').hidden;
    show('panel'); render(data);
    if (first) document.dispatchEvent(new Event('dash:in'));
  }

  // ---------- Passkeys (lib/passkey.js) ----------
  // Show the passkey button on the login screen when this browser can use passkeys
  if (pkSupported) $('pk-login-wrap').hidden = false;
  $('pk-login').addEventListener('click', async () => {
    $('login-msg').textContent = '';
    const o = await api('passkey', { action: 'loginOptions' });
    if (o.status !== 200) { $('login-msg').textContent = o.data.error || 'Passkeys aren\u2019t available right now.'; if (o.status === 404) $('pk-login-wrap').hidden = true; return; }
    let cred;
    try {
      cred = await navigator.credentials.get({ publicKey: { challenge: unb64u(o.data.challenge), rpId: o.data.rpId, timeout: o.data.timeout, userVerification: 'required', allowCredentials: o.data.allowCredentials.map(c => ({ type: 'public-key', id: unb64u(c.id) })) } });
    } catch (err) { $('login-msg').textContent = err?.name === 'NotAllowedError' ? 'Passkey sign-in was cancelled.' : 'This device couldn\u2019t use a passkey. Use your password.'; return; }
    const r = cred.response;
    const { status, data } = await api('passkey', { action: 'login', id: cred.id, clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature), device: deviceId() });
    if (status === 200) return load();
    $('login-msg').textContent = data.error || 'Couldn\u2019t sign in with that passkey.';
  });
  $('use-backup').addEventListener('click', () => {
    const c = $('code'); c.value = ''; c.setAttribute('inputmode', 'text'); c.setAttribute('autocomplete', 'off');
    $('code-label').textContent = 'Backup code (like ABCD-EF23)'; $('use-backup').hidden = true; c.focus();
  });
  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    $('login-msg').textContent = '';
    const { status, data } = await api('login', { password: $('pw').value, code: $('code').value, device: deviceId() });
    if (data.setup) {
      $('pw').value = '';
      $('setup-key').textContent = data.secret.replace(/(.{4})/g, '$1 ').trim();
      $('qr').innerHTML = window.dismeighQrSvg ? window.dismeighQrSvg(data.uri) : '';
      show('setup'); $('setup-code').focus();
      return;
    }
    if (data.need === 'code') {
      $('code-wrap').hidden = false;
      if (status !== 200) { $('login-msg').textContent = data.error; $('code').value = ''; }
      $('code').focus();
      return;
    }
    if (status === 200) { $('pw').value = ''; $('code').value = ''; $('code-wrap').hidden = true; return load(); }
    $('login-msg').textContent = data.error || 'Couldn\u2019t log in.';
  });
  $('setup-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { status, data } = await api('twostep', { code: $('setup-code').value, device: deviceId() });
    if (status === 200) { $('setup-code').value = ''; $('qr').innerHTML = ''; $('setup-key').textContent = ''; return load(); }
    $('setup-msg').textContent = data.error || 'Couldn\u2019t turn it on.';
    if (status === 401 && /timed out/i.test(data.error || '')) setTimeout(() => show('login'), 2500);
  });
  $('logout').addEventListener('click', async () => { await api('logout', {}); $('code-wrap').hidden = true; show('login'); $('pw').focus(); });

  const save = async restart => {
    const msg = $('goal-msg'); msg.textContent = 'Saving…';
    const { status, data } = await api('goal', {
      action: 'save', restart, title: $('g-title').value, blurb: $('g-blurb').value, target: $('g-target').value, start: $('g-start').value,
      memberships: $('g-memberships').checked, garage: $('g-garage').checked,
    });
    if (status === 401) return show('login');
    msg.textContent = data.error || (restart ? 'Saved as a new goal. Counting Ko-fi payments from now.' : 'Saved.');
    if (!data.error) load();
  };
  $('goal-form').addEventListener('submit', e => { e.preventDefault(); save(false); });
  $('goal-form').addEventListener('input', preview);
  $('goal-form').addEventListener('change', preview);
  $('restart').addEventListener('click', () => {
    if (state?.goal?.since && !confirm('Start a new goal? Ko-fi payments will be counted from now, and the old count is set aside.')) return;
    save(true);
  });
  $('g-end').addEventListener('click', async () => {
    if (!confirm('End this goal? Its final total is saved to Past goals and the goal bar turns off.')) return;
    const { status, data } = await api('goal', { action: 'end', place: $('g-endplace').value });
    if (status === 401) return show('login');
    $('goal-msg').textContent = data.error || 'Goal ended and saved to Past goals.'; load();
  });
  $('past-body').addEventListener('change', async e => {
    const sel = e.target.closest('[data-past]'); if (!sel) return;
    await api('goal', { action: 'pastPlace', id: Number(sel.dataset.past), place: sel.value }); load();
  });
  $('past-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-pastdel]'); if (!b || !confirm('Delete this past goal?')) return;
    await api('goal', { action: 'pastDelete', id: Number(b.dataset.pastdel) }); load();
  });
  $('toggle').addEventListener('click', async () => {
    const want = !state?.goal?.on;
    $('toggle').classList.toggle('is-on', want); $('toggle').setAttribute('aria-checked', String(want)); $('toggle-label').textContent = want ? 'On' : 'Off';
    $('toggle').disabled = true;
    const { status, data } = await api('goal', { action: 'toggle', on: want });
    $('toggle').disabled = false;
    if (status === 401) return show('login');
    $('goal-msg').textContent = data.error || (want ? 'Goal bar is on.' : 'Goal bar is off.');
    load();
  });
  $('copy-hook').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('hook-url').textContent); $('copy-hook').textContent = 'Copied'; } catch { $('copy-hook').textContent = 'Select and copy'; }
    setTimeout(() => { $('copy-hook').textContent = 'Copy'; }, 1600);
  });
  load();
})();

// Dashboard sections: tabs, stats, content editors, Ship's Log, leaderboards, banner and looks, login history, install
(() => {
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0)); };
  const pkSupported = !!(window.PublicKeyCredential && navigator.credentials);
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = async (path, body) => {
    const r = await fetch(`/api/admin/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 401) { location.reload(); throw new Error('signed out'); }
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const when = iso => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const flash = (el, msg) => { el.textContent = msg; clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ''; }, 4000); };

  // ---------- Tabs ----------
  const loaders = {};
  let current = 'overview';
  function openTab(name, push = true) {
    current = name;
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
    document.querySelectorAll('.dash-tabs [data-tab]').forEach(b => { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (push) history.replaceState(null, '', `#${name}`);
    if (Object.hasOwn(loaders, name)) loaders[name]();
  }
  document.querySelectorAll('.dash-tabs [data-tab]').forEach(b => b.addEventListener('click', () => { openTab(b.dataset.tab); $('panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); }));
  document.querySelectorAll('[data-refresh]').forEach(b => b.addEventListener('click', () => loaders[b.dataset.refresh]?.()));
  // A tapped phone alert opens #tab:item (like #guestbook:ask-12): open the tab, then scroll to and outline that item
  function fromHash() {
    const [raw, item] = location.hash.slice(1).split(':'), want = /^[a-z]+$/.test(raw || '') ? raw : 'overview';
    openTab(document.querySelector(`[data-panel="${want}"]`) ? want : 'overview', false);
    if (!/^[a-z]+-\d+$/.test(item || '')) return;
    let tries = 0;
    const find = () => {
      const el = document.querySelector(`[data-focus="${item}"]`);
      if (el) { el.classList.add('dash-focus'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.querySelector('textarea, button')?.focus({ preventScroll: true }); setTimeout(() => el.classList.remove('dash-focus'), 4000); history.replaceState(null, '', `#${want}`); }
      else if (++tries < 20) setTimeout(find, 200);
    };
    find();
  }
  document.addEventListener('dash:in', fromHash);
  addEventListener('hashchange', () => { if (location.hash.includes(':')) fromHash(); });

  // ---------- Overview: site stats ----------
  // Site health lights
  const HL = { ok: 'Working', warn: 'Heads up', down: 'Down' };
  async function loadHealth() {
    $('hl-body').innerHTML = '<li class="dash-note">Checking&hellip;</li>';
    const { data } = await api('health');
    $('hl-body').innerHTML = (data.checks || []).map(c => `<li class="hl-${esc(c.state)}"><span class="hl-dot" aria-hidden="true"></span><div><b>${esc(c.name)}</b> <span class="hl-state">${HL[c.state] || ''}</span><p>${esc(c.detail)}</p></div></li>`).join('');
    const bad = (data.checks || []).filter(c => c.state === 'down').length;
    $('hl-note').textContent = `${bad ? `${bad} thing${bad === 1 ? ' is' : 's are'} down. ` : ''}The site also checks itself every 30 minutes and can alert your phone (Alerts tab).`;
  }
  $('hl-refresh').addEventListener('click', loadHealth);

  // Monthly report
  async function loadReport(month) {
    const { data } = await api(`report${month ? `?month=${encodeURIComponent(month)}` : ''}`);
    const n = data.now, b = data.before, mname = k => new Date(`${k}-15T12:00:00`).toLocaleDateString([], { month: 'long', year: 'numeric' });
    if (!$('rp-month').options.length || month === undefined) $('rp-month').innerHTML = data.months.map(k => `<option value="${k}"${k === data.month ? ' selected' : ''}>${mname(k)}</option>`).join('');
    const cash = c => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    const diff = (a, z, isMoney) => { if (!z && !a) return ''; if (!z) return '<span class="rp-up">new</span>'; const p = Math.round((a - z) / z * 100); return p === 0 ? '<span class="rp-flat">same as last month</span>' : `<span class="${p > 0 ? 'rp-up' : 'rp-down'}">${p > 0 ? '&#9650;' : '&#9660;'} ${Math.abs(p)}% vs ${isMoney ? cash(z) : z.toLocaleString()}</span>`; };
    const tile = (label, val, cmp) => `<div class="rp-tile"><span>${label}</span><b>${val}</b>${cmp || ''}</div>`;
    const list = (rows, fmt) => rows.length ? `<ol>${rows.map(r => `<li>${fmt(r)}</li>`).join('')}</ol>` : '<p class="dash-hint">Nothing this month.</p>';
    $('report').innerHTML = `
      <h3 class="rp-title">${esc(mname(data.month))}</h3>
      <div class="rp-tiles">
        ${tile('Page views', n.views.toLocaleString(), diff(n.views, b.views))}
        ${tile('New visitors', n.visitors.toLocaleString(), diff(n.visitors, b.visitors))}
        ${tile('Money in', cash(n.money.total), diff(n.money.total, b.money.total, true))}
        ${tile('Profit', `<span class="${n.money.profit < 0 ? 'is-neg' : ''}">${cash(n.money.profit)}</span>`, diff(n.money.profit, b.money.profit, true))}
      </div>
      <div class="rp-cols">
        <div><h4>Site</h4><ul class="rp-facts">
          ${n.busiestDay ? `<li>Busiest day: <b>${esc(new Date(n.busiestDay.day + 'T12:00:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }))}</b> (${n.busiestDay.n} views)</li>` : ''}
          <li>Ship&rsquo;s Log entries: <b>${n.logEntries}</b></li><li>Arcade scores posted: <b>${n.scores}</b>${n.topScore ? ` (top Bounty Run: ${esc(n.topScore.name)}, ${Number(n.topScore.score).toLocaleString()})` : ''}</li><li>Secrets found: <b>${n.secrets}</b></li></ul>
          <h4>Top pages</h4>${list(n.topPages, r => `${esc(r.path === '/' ? 'Home' : r.path)} <b>${r.n}</b>`)}
          <h4>Where visitors came from</h4>${list(n.sources, r => `${esc(r.source)} <b>${r.n}</b>`)}
          <h4>Top searches</h4>${list(n.searches, r => `${esc(r.term)} <b>${r.n}</b>`)}
          ${n.missed.length ? `<h4>Searched but not found</h4>${list(n.missed, r => `${esc(r.term)} <b>${r.n}</b>`)}` : ''}</div>
        <div><h4>Money</h4><ul class="rp-facts">
          <li>Ko-fi tips: <b>${cash(n.money.tips)}</b></li><li>Memberships: <b>${cash(n.money.memberships)}</b></li><li>Ko-fi sales &amp; commissions: <b>${cash(n.money.kofiSales)}</b></li>
          <li>Client payments: <b>${cash(n.money.clients)}</b></li><li>Expenses: <b>${cash(n.money.expenses)}</b></li><li>Ko-fi payments: <b>${n.kofiCount}</b></li></ul>
          <h4>Business</h4><ul class="rp-facts"><li>Quote requests: <b>${n.quotes}</b></li><li>New jobs: <b>${n.jobsNew}</b></li><li>Jobs finished: <b>${n.jobsDone.length}</b></li></ul>
          ${n.jobsDone.length ? list(n.jobsDone, r => `${esc(r.client)}${r.service ? ` &middot; ${esc(r.service)}` : ''}`) : ''}
          <h4>Voice</h4><ul class="rp-facts"><li>Auditions sent: <b>${n.auditionsSent}</b></li><li>Booked: <b>${n.auditionsBooked.length}</b></li></ul>
          ${n.auditionsBooked.length ? list(n.auditionsBooked, r => `${esc(r.project)}${r.role ? ` (${esc(r.role)})` : ''}`) : ''}</div>
      </div>
      <p class="dash-hint rp-note">Ship&rsquo;s Log entries and secrets are only kept about 60 days and quote requests 90, so older months may show fewer of those.</p>`;
  }
  $('rp-month').addEventListener('change', () => loadReport($('rp-month').value));
  $('rp-print').addEventListener('click', () => { document.body.classList.add('print-report'); print(); });
  addEventListener('afterprint', () => document.body.classList.remove('print-report'));

  // Activity feed
  let acts = [], actK = 'all';
  const ICON = { log: '\u270e', kofi: '$', arcade: '\u2605', secret: '?' };
  function drawActs() {
    const list = acts.filter(a => actK === 'all' || a.kind === actK).slice(0, 30);
    $('act-body').innerHTML = list.length ? `<ul class="dash-feed">${list.map(a => `<li class="feed-${esc(a.kind)}"><span class="feed-ic" aria-hidden="true">${ICON[a.kind] || '\u2022'}</span><div><b>${esc(a.text)}</b>${a.hidden ? ' <small class="dash-hint">(hidden)</small>' : ''}${a.detail ? `<p>${esc(a.detail)}</p>` : ''}<span class="dash-meta">${esc(when(a.at))}</span></div></li>`).join('')}</ul>` : '<p class="dash-note">Nothing yet.</p>';
  }
  const loadActs = async () => { const { data } = await api('activity'); acts = data.items || []; drawActs(); };
  $('act-refresh').addEventListener('click', loadActs);
  document.querySelectorAll('#act-filter [data-act-k]').forEach(b => b.addEventListener('click', () => {
    actK = b.dataset.actK; document.querySelectorAll('#act-filter [data-act-k]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawActs();
  }));
  // Searches that found nothing: tap Handled once you've added it to the site (or decided not to)
  function drawMisses(rows) {
    return rows.length ? `<ul class="dash-rank dash-misses">${rows.map(r => `<li><span>${esc(r.term)} <em class="dash-miss">${r.misses}\u00d7</em></span><button type="button" class="dash-btn dash-small" data-miss="${esc(r.term)}">Handled</button></li>`).join('')}</ul><p class="dash-hint">Things visitors searched for that the site had no answer to. Add a page, lore entry or FAQ for the common ones, then tap Handled.</p>` : '<p class="dash-note">Nothing yet. Every search found something.</p>';
  }
  $('stats-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-miss]'); if (!b) return;
    b.disabled = true;
    const { status, data } = await api('stats', { action: 'handled', term: b.dataset.miss });
    if (status === 200) $('miss-body').innerHTML = drawMisses(data.misses || []); else b.disabled = false;
  });
  loaders.overview = async () => {
    loadToday(); loadInbox(); loadClicks(); loadCard(); loadCheckups(); loadFb();
    loadActs(); loadHealth(); loadReport(); api('clients').then(r => { if (r.status === 200) drawBoard(r.data); }).catch(() => {});
    const { data: s } = await api('stats');
    const max = Math.max(1, ...s.daily.map(d => d.n));
    const pageName = p => ({ '/': 'Home', other: 'Other' }[p] || p.replace(/\//g, ' ').trim().replace(/^\w/, c => c.toUpperCase()));
    $('stats-body').innerHTML = `
      <div class="dash-numbers">
        <div><b>${s.views.today}</b><span>views today</span></div>
        <div><b>${s.views.week}</b><span>views, 7 days</span></div>
        <div><b>${s.views.month}</b><span>views, 30 days</span></div>
        <div><b>${s.visitors.month}</b><span>new visitors, 30 days</span></div>
        <div><b>${s.arcade.bounty.month + s.arcade.drag.month}</b><span>arcade plays, 30 days</span></div>
        <div><b>${s.guestbook.month}</b><span>log signs, 30 days</span></div>
      </div>
      <h3 class="dash-h3">Last 14 days</h3>
      <div class="dash-chart" role="img" aria-label="Page views per day for the last 14 days: ${s.daily.map(d => d.n).join(', ')}">
        ${s.daily.map(d => `<span style="--h:${Math.round((d.n / max) * 100)}%" title="${esc(d.day)}: ${d.n}"><i></i><em>${new Date(`${d.day}T12:00:00Z`).getUTCDate()}</em></span>`).join('')}
      </div>
      <div class="dash-two-col">
        <div><h3 class="dash-h3">Top pages, 30 days</h3>${s.topPages.length ? `<ol class="dash-rank">${s.topPages.map(r => `<li><span>${esc(pageName(r.path))}</span><b>${r.n}</b></li>`).join('')}</ol>` : '<p class="dash-note">No views counted yet.</p>'}</div>
        <div><h3 class="dash-h3">Where visitors come from, 30 days</h3>${(s.sources || []).length ? `<ol class="dash-rank">${s.sources.map(r => `<li><span>${esc(r.source)}</span><b>${r.n}</b></li>`).join('')}</ol>` : '<p class="dash-note">Nothing counted yet. This started on Nov 23, 2026.</p>'}</div>
        <div><h3 class="dash-h3">What people search for, 30 days</h3>${(s.searches || []).length ? `<ol class="dash-rank">${s.searches.map(r => `<li><span>${esc(r.term)}${r.misses >= r.n ? ' <em class="dash-miss">no results</em>' : r.misses ? ` <em class="dash-miss">${r.misses} with no results</em>` : ''}</span><b>${r.n}</b></li>`).join('')}</ol><p class="dash-hint">&ldquo;No results&rdquo; means people looked for it and the site had nothing. Good hint for what to add.</p>` : '<p class="dash-note">Nothing counted yet. This started on Nov 24, 2026.</p>'}</div>
        <div><h3 class="dash-h3">Looked for, found nothing</h3><div id="miss-body">${drawMisses(s.misses || [])}</div></div>
        <div><h3 class="dash-h3">Everything else</h3><ul class="dash-rank">
          <li><span>Visitors, all time</span><b>${s.visitors.total}</b></li>
          <li><span>Bounty Run plays (7 / 30 days)</span><b>${s.arcade.bounty.week} / ${s.arcade.bounty.month}</b></li>
          <li><span>Launch Control plays (7 / 30 days)</span><b>${s.arcade.drag.week} / ${s.arcade.drag.month}</b></li>
          <li><span>Ko-fi payments, 30 days</span><b>${s.kofi.month}</b></li>
        </ul></div>
      </div>
      <h3 class="dash-h3">Secrets found</h3>
      ${(s.secrets || []).length ? `<ul class="dash-rank dash-secrets">${s.secrets.map(x => `<li class="${x.id === 'license' ? 'is-license' : ''}"><span>${esc(x.name)}</span><b>${x.n}</b></li>`).join('')}</ul>` : ''}
      <p class="dash-hint">How many times each secret has been found (once per browser). Counting starts from this update.</p>
      ${s.since ? `<p class="dash-hint">Counting page views since ${esc(s.since)}.</p>` : '<p class="dash-hint">Page views start counting from now.</p>'}`;
  };

  // ---------- Content editors ----------
  const F = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra });
  const SCHEMA = {
    quotes: { note: 'The Quote Board on the Lore page, newest first. A random one shows in every page footer.', fields: [
      F('text', 'Quote', 'textarea', { max: 200, required: true }), F('game', 'Game', 'text', { max: 60 }), F('context', 'What was happening (optional)', 'text', { max: 160 }),
    ] },
    lore: { note: 'Channel Lore entries. Links: one per line as Label | https://link', fields: [
      F('term', 'Name of the bit', 'text', { max: 60, required: true }), F('game', 'Game (or "Off the clock")', 'text', { max: 40 }),
      F('what', 'What it is', 'textarea', { max: 400, required: true }), F('links', 'Links (Label | https://...)', 'links'),
    ] },
    verdicts: { note: 'Dismeigh’s Verdicts on the Shelf page.', fields: [
      F('game', 'Game', 'text', { max: 60, required: true }), F('score', 'Score', 'select', { options: [[5, '5 · Masterpiece'], [4, '4 · Solid'], [3, '3 · Decent'], [2, '2 · Rough ride'], [1, '1 · Uninstalled']] }),
      F('take', 'Hot take', 'text', { max: 160 }), F('pluto', 'Pluto approved?', 'select', { options: [['', 'No'], ['true', 'Yes: paw stamp on it']] }),
    ] },
    crew: { note: 'The Crew. Live status, game and profile picture come from Twitch automatically.', fields: [
      F('name', 'Name (as shown)', 'text', { max: 30, required: true }), F('twitch', 'Twitch username', 'text', { max: 25, required: true }), F('note', 'About them', 'textarea', { max: 200 }),
    ] },
    dyno: { single: true, note: 'The dyno sheet on the Garage page. Leave a box empty if you don\u2019t know it yet. Stock numbers for the 2014 Focus ST are about 252 hp and 270 lb-ft.', fields: [
      F('stockHp', 'Stock horsepower', 'text', { max: 6 }), F('nowHp', 'Horsepower now', 'text', { max: 6 }), F('stockTq', 'Stock torque (lb-ft)', 'text', { max: 6 }), F('nowTq', 'Torque now (lb-ft)', 'text', { max: 6 }),
      F('boost', 'Peak boost (psi, optional)', 'text', { max: 5 }), F('zeroSixty', '0\u201360 in seconds (optional)', 'text', { max: 5 }),
      F('source', 'Where the numbers come from', 'select', { options: [['estimate', 'Estimate'], ['dyno', 'Dyno run'], ['factory', 'Factory numbers']] }), F('note', 'Note (optional, like the tune)', 'text', { max: 160 }),
    ] },
    spotlight: { single: true, note: 'The \u201cOn the ship\u2019s speakers\u201d card on the home page. Paste a YouTube, Spotify or SoundCloud link to the track. The player only loads when a visitor taps play.', fields: [
      F('title', 'Track title', 'text', { max: 80, required: true }), F('artist', 'Artist', 'text', { max: 40 }), F('url', 'Link to the track (https://...)', 'text', { max: 300, required: true }),
      F('note', 'Why you picked it (optional)', 'text', { max: 160 }),
    ] },
    meets: { note: 'Car meets on the Garage page. Past ones hide themselves the day after. Use the meet\u2019s public spot or city, never your home.', fields: [
      F('name', 'Meet', 'text', { max: 80, required: true }), F('date', 'Date', 'date', { required: true }), F('time', 'Time (like 18:30, optional)', 'text', { max: 5 }),
      F('place', 'Where (venue or city)', 'text', { max: 80 }), F('link', 'Event link (https://..., optional)', 'text', { max: 300 }), F('note', 'Note (optional)', 'text', { max: 160 }),
    ] },
    approved: { note: 'Pluto\u2019s paw stamp on clips in the home page carousel. Pick a clip and, if you like, what Pluto thinks of it. It shows next to \u201cNow playing\u201d while that clip is up. Games get theirs in Verdicts.', fields: [
      F('clip', 'Clip', 'select', { options: [['1', 'Clip 1'], ['2', 'Clip 2'], ['3', 'Clip 3'], ['4', 'Clip 4'], ['5', 'Clip 5'], ['6', 'Clip 6'], ['7', 'Clip 7'], ['8', 'Clip 8']] }),
      F('note', 'What Pluto thinks (optional)', 'text', { max: 100 }),
    ] },
    newyear: { note: 'Your goals for the channel next year, shown on the New Year\u2019s Eve countdown page (/newyear/). Up to 12, in the order you want them.', fields: [
      F('goal', 'Goal', 'text', { max: 120, required: true }),
    ] },
    advent: { note: 'A note from you on any door of the December countdown (/advent/), shown at the top when someone opens it. Good for holiday stream times, giveaways or a thank-you. One note per door.', fields: [
      F('day', 'Door', 'select', { options: Array.from({ length: 25 }, (_, i) => [String(i + 1), `December ${i + 1}`]) }), F('text', 'Your note', 'textarea', { max: 240, required: true }),
      F('link', 'Link (like /arcade/ or https://..., optional)', 'text', { max: 300 }),
    ] },
    updates: { note: 'The notice board at the top of the Ship map page. Visitors see a small \u201cNew\u201d dot in the menu until they open it, and it goes away on its own 2 weeks after your newest post.', fields: [
      F('date', 'Date', 'date', { required: true }), F('title', 'Title', 'text', { max: 80, required: true }), F('text', 'What changed', 'textarea', { max: 400 }),
      F('link', 'Link (like /garage/, optional)', 'text', { max: 120 }),
    ] },
    collabs: { note: 'Past collabs on the press kit page: who you worked with and what you made together. Newest first looks best.', fields: [
      F('name', 'Who (name or channel)', 'text', { max: 60, required: true }), F('link', 'Their link (https://...)', 'text', { max: 300 }),
      F('what', 'What you did', 'text', { max: 120 }), F('when', 'When (like Oct 2026)', 'text', { max: 30 }),
    ] },
    captions: { note: 'Subtitles for the clips on the home page. One line per caption: which clip, when it starts and ends (like 0:03 and 0:06), and what\u2019s said. Order doesn\u2019t matter.', fields: [
      F('clip', 'Clip', 'select', { options: [['1', 'Clip 1'], ['2', 'Clip 2'], ['3', 'Clip 3'], ['4', 'Clip 4'], ['5', 'Clip 5'], ['6', 'Clip 6'], ['7', 'Clip 7'], ['8', 'Clip 8']] }),
      F('start', 'Starts (m:ss)', 'text', { max: 9 }), F('end', 'Ends (m:ss)', 'text', { max: 9 }), F('text', 'What\u2019s said', 'text', { max: 160, required: true }),
    ] },
    garage: { note: 'The Sojourn ST build sheet on the Garage page. Move a mod to Done when it\u2019s on the car; the progress bar updates on its own.', fields: [
      F('status', 'Status', 'select', { options: [['planned', 'Planned'], ['done', 'Done']] }), F('name', 'Mod', 'text', { max: 80, required: true }),
    ] },
    builder: { note: 'The "Build your project" price builder on the Work page. Base = pick one; add-on = optional extras; monthly = care plan. Prices in whole dollars.', fields: [
      F('group', 'Section', 'select', { options: [['web', 'Websites'], ['discord', 'Discord']] }), F('kind', 'Type', 'select', { options: [['base', 'Base (pick one)'], ['addon', 'Add-on'], ['monthly', 'Monthly']] }),
      F('name', 'Name', 'text', { max: 60, required: true }), F('price', 'Price in dollars', 'text', { max: 7 }),
      F('per', 'Charged', 'select', { options: [['once', 'Once'], ['each', 'Each (they pick how many)']] }), F('note', 'Small note (optional)', 'text', { max: 80 }),
    ] },
    faq: { note: 'Questions and answers on the Work page, in this order.', fields: [
      F('q', 'Question', 'text', { max: 140, required: true }), F('a', 'Answer', 'textarea', { max: 600, required: true }),
    ] },
    casting: { single: true, note: 'Your voice casting sheet (/casting/): a one-page voice r\u00e9sum\u00e9 casting directors can save as a PDF. Lists are one per line. Credits: Role | Project | Type (like \u201cSir Ian | Alvion | Animated series\u201d). Anything left empty is left off the sheet.', fields: [
      F('headline', 'Headline (like \u201cVoice actor for animation and games\u201d)', 'text', { max: 80 }), F('about', 'Short intro (2 or 3 sentences)', 'textarea', { max: 500 }),
      F('range', 'Your voice and range (like \u201cWarm baritone; gruff to youthful\u201d)', 'text', { max: 240 }), F('types', 'Character types (one per line, up to 10)', 'textarea', { max: 900 }),
      F('accents', 'Accents and dialects (one per line, optional)', 'textarea', { max: 500 }), F('credits', 'Credits (Role | Project | Type, one per line)', 'textarea', { max: 1700 }),
      F('setup', 'Home studio (mic, interface, booth, software; one per line)', 'textarea', { max: 800 }), F('turnaround', 'Turnaround (like \u201cAuditions within 24 hours\u201d)', 'text', { max: 120 }),
      F('availability', 'Availability (like \u201cWeeknights and weekends\u201d)', 'text', { max: 120 }), F('demo', 'Demo reel link (https://..., when you have one)', 'text', { max: 300 }),
    ] },
    sponsors: { note: 'Sponsorship packages on the press kit page (up to 4). Leave the price empty to show \u201cAsk for rates\u201d. Brands tap a package to send you a request, which lands with your collab requests in the Clients tab.', fields: [
      F('name', 'Package name', 'text', { max: 60, required: true }), F('price', 'Price (e.g. $75, from $200, $300/month)', 'text', { max: 30 }),
      F('summary', 'One-line description', 'text', { max: 160 }), F('points', 'What\u2019s included (one per line)', 'textarea', { max: 960 }),
    ] },
    pricing: { note: 'Rates on the Work page. What\u2019s included: one point per line.', fields: [
      F('group', 'Section', 'select', { options: [['discord', 'Discord'], ['web', 'Websites']] }), F('name', 'Service', 'text', { max: 60, required: true }),
      F('price', 'Price (e.g. from $50, $25/month)', 'text', { max: 30 }), F('summary', 'One-line description', 'text', { max: 160 }),
      F('points', 'What\u2019s included (one per line)', 'textarea', { max: 960 }),
    ] },
    backlog: { note: 'The game backlog on the Shelf page: what you\u2019re playing, what\u2019s next, what you beat and what you dropped. Order inside each group follows this list. Hidden until you add one.', fields: [
      F('status', 'Where it\u2019s at', 'select', { options: [['playing', 'Playing now'], ['next', 'Up next'], ['beaten', 'Beaten'], ['dropped', 'Dropped']] }),
      F('game', 'Game', 'text', { max: 60, required: true }), F('note', 'Note (optional, like \u201cchat picked this\u201d)', 'text', { max: 140 }),
    ] },
    watching: { note: 'The \u201cCurrently watching\u201d row on the Shelf page: anime (or shows) you\u2019re watching, with the episode you\u2019re on. Bump the episode number as you go; the progress bar updates on its own. Hidden until you add one.', fields: [
      F('status', 'Status', 'select', { options: [['watching', 'Watching'], ['next', 'Up next'], ['paused', 'On hold'], ['done', 'Finished']] }),
      F('title', 'Show', 'text', { max: 80, required: true }), F('ep', 'Episode you\u2019re on', 'text', { max: 4 }), F('total', 'Total episodes (optional)', 'text', { max: 4 }),
      F('note', 'Note (optional, like \u201cno spoilers please\u201d)', 'text', { max: 120 }),
    ] },
    gear: { note: 'The Gear page: what you stream with. Pick a section for each item. Links are optional (a store or product page). Nothing shows until you switch the page on below.', fields: [
      F('group', 'Section', 'select', { options: [['stream', 'Streaming (camera, capture, lights)'], ['audio', 'Audio (mic, headphones)'], ['pc', 'PC'], ['vtuber', 'VTuber setup'], ['desk', 'Desk & extras'], ['car', 'In the car']] }),
      F('name', 'What it is', 'text', { max: 80, required: true }), F('note', 'Note (optional, like why you like it)', 'text', { max: 200 }), F('link', 'Link (https://..., optional)', 'text', { max: 300 }),
    ] },
    pinned: { single: true, note: 'Pins a clip at the top of Clips on the home page. Twitch, YouTube or TikTok links.', fields: [
      F('url', 'Clip link (https://...)', 'text', { max: 300 }), F('title', 'Title (optional)', 'text', { max: 100 }), F('by', 'Clipped by', 'text', { max: 40 }),
      F('reason', 'Why it’s pinned (optional, e.g. Clip of the Month)', 'text', { max: 120 }), F('until', 'Unpin after', 'date'),
    ] },
  };
  const WRAP = { watching: 'watching', approved: 'approved', newyear: 'goals', advent: 'notes', backlog: 'backlog', gear: 'gear', quotes: 'quotes', lore: 'entries', verdicts: 'verdicts', crew: 'crew', pinned: 'pinned', pricing: 'pricing', sponsors: 'sponsors', casting: 'casting', faq: 'faq', builder: 'builder', garage: 'garage', captions: 'captions', collabs: 'collabs', meets: 'meets', updates: 'updates', dyno: 'dyno', spotlight: 'spotlight' };
  let kind = 'pinned', items = [], dirty = false;
  const fieldHtml = (f, v, i) => {
    const id = `c-${i}-${f.key}`, val = f.type === 'links' ? (v || []).map(l => `${l.label} | ${l.url}`).join('\n') : (v ?? '');
    const attrs = `id="${id}" data-i="${i}" data-k="${f.key}"${f.max ? ` maxlength="${f.max}"` : ''}`;
    let input;
    if (f.type === 'textarea' || f.type === 'links') input = `<textarea ${attrs} rows="${f.type === 'links' ? 2 : 2}">${esc(val)}</textarea>`;
    else if (f.type === 'select') input = `<select ${attrs}>${f.options.map(([o, l]) => `<option value="${esc(o)}"${String(o) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else input = `<input ${attrs} type="${f.type === 'date' ? 'date' : 'text'}" value="${esc(val)}">`;
    return `<div class="dash-field"><label for="${id}">${esc(f.label)}</label>${input}</div>`;
  };
  function drawContent() {
    const s = SCHEMA[kind];
    $('content-note').textContent = s.note;
    $('gear-switch').hidden = kind !== 'gear';
    if (s.single) {
      $('content-body').innerHTML = `<div class="dash-item">${s.fields.map(f => fieldHtml(f, items[0]?.[f.key], 0)).join('')}
        <div class="dash-item-actions"><button type="button" class="dash-btn dash-small" data-act="clearpin">${kind === 'pinned' ? 'Clear the pin' : 'Clear all of it'}</button></div></div>`;
      return;
    }
    $('content-body').innerHTML = `<button type="button" class="dash-btn dash-add" data-act="add">+ Add new (goes to the top)</button>
      ${items.length ? '' : '<p class="dash-note">Nothing here yet.</p>'}
      ${items.map((it, i) => `<div class="dash-item" data-focus="ct-${i}"><div class="dash-item-num">#${i + 1}</div>${s.fields.map(f => fieldHtml(f, it[f.key], i)).join('')}
        <div class="dash-item-actions">
          <button type="button" class="dash-btn dash-small" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move #${i + 1} up">Up</button>
          <button type="button" class="dash-btn dash-small" data-act="down" data-i="${i}" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Move #${i + 1} down">Down</button>
          <button type="button" class="dash-btn dash-small dash-danger" data-act="remove" data-i="${i}" aria-label="Remove #${i + 1}">Remove</button>
        </div></div>`).join('')}`;
  }
  const blank = () => Object.fromEntries(SCHEMA[kind].fields.map(f => [f.key, f.type === 'links' ? [] : f.type === 'select' ? f.options[0][0] : '']));
  const onEdit = e => {
    const el = e.target.closest('[data-k]'); if (!el) return;
    const i = Number(el.dataset.i), k = el.dataset.k, f = SCHEMA[kind].fields.find(x => x.key === k);
    if (!items[i]) items[i] = blank();
    items[i][k] = f.type === 'links'
      ? el.value.split('\n').map(line => { const [label, ...rest] = line.split('|'); const url = rest.join('|').trim() || (/^https?:/.test(label.trim()) ? label.trim() : ''); return url ? { label: /^https?:/.test(label.trim()) ? 'Watch' : label.trim(), url } : null; }).filter(Boolean)
      : f.key === 'score' ? Number(el.value) : el.value;
    dirty = true; $('content-msg').textContent = 'Unsaved changes';
  };
  $('content-body').addEventListener('input', onEdit);
  $('content-body').addEventListener('change', onEdit);
  $('content-body').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.act;
    if (act === 'add') items.unshift(blank());
    if (act === 'remove' && confirm('Remove this one? It’s off the site once you save, and kept in the trash (Site tab) for 30 days.')) items.splice(i, 1);
    if (act === 'up' && i > 0) [items[i - 1], items[i]] = [items[i], items[i - 1]];
    if (act === 'down' && i < items.length - 1) [items[i + 1], items[i]] = [items[i], items[i + 1]];
    if (act === 'clearpin') items = [];
    if (['add', 'remove', 'up', 'down', 'clearpin'].includes(act)) { dirty = true; $('content-msg').textContent = 'Unsaved changes'; drawContent(); }
    if (act === 'add') $('content-body').querySelector('[data-i="0"]')?.focus();
  });
  async function loadContent(k) {
    if (dirty && !confirm('You have unsaved changes. Leave them?')) return false;
    kind = k; dirty = false; $('content-msg').textContent = '';
    document.querySelectorAll('#content-pick [data-content]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.content === k)));
    $('content-body').innerHTML = '<p class="dash-note">Loading&hellip;</p>';
    const { data } = await api(`content?key=${k}`);
    const v = data[WRAP[k]];
    items = SCHEMA[k].single ? (v ? [v] : []) : (Array.isArray(v) ? v.map(x => ({ ...x })) : []);
    if (k === 'gear') api('site').then(r => { $('gear-on').checked = !!r.data.gear; }).catch(() => {});
    drawContent();
    return true;
  }
  document.querySelectorAll('#content-pick [data-content]').forEach(b => b.addEventListener('click', () => loadContent(b.dataset.content)));
  $('content-save').addEventListener('click', async () => {
    // Read the pinned form directly (single item)
    if (SCHEMA[kind].single) {
      const it = {}; SCHEMA[kind].fields.forEach(f => { const el = $(`c-0-${f.key}`); if (el) it[f.key] = el.value.trim(); });
      // Keep it if anything was typed (the pinned clip and the track still need their link; the server checks)
      items = SCHEMA[kind].fields.some(f => f.type !== 'select' && it[f.key]) ? [it] : [];
    }
    const missing = SCHEMA[kind].single ? [] : items.map((it, i) => SCHEMA[kind].fields.filter(f => f.required && !String(it[f.key] ?? '').trim()).length ? i + 1 : 0).filter(Boolean);
    if (missing.length) { $('content-msg').textContent = `Fill in the required boxes on #${missing.join(', #')}, or remove ${missing.length > 1 ? 'them' : 'it'}.`; return; }
    $('content-msg').textContent = 'Saving…';
    const { status, data } = await api('content', { key: kind, data: SCHEMA[kind].single ? (items[0] || null) : items });
    if (status !== 200) { $('content-msg').textContent = data.error || 'Couldn’t save.'; return; }
    const v = data[WRAP[kind]], sent = SCHEMA[kind].single ? (items[0] ? 1 : 0) : items.length, kept = SCHEMA[kind].single ? (v ? 1 : 0) : (v || []).length;
    items = SCHEMA[kind].single ? (v ? [v] : []) : v.map(x => ({ ...x })); dirty = false; drawContent();
    flash($('content-msg'), kept < sent ? `Saved. ${sent - kept} entr${sent - kept === 1 ? 'y was' : 'ies were'} skipped (something was missing or not valid${kind === 'captions' ? ', like an end time before the start time' : ''}).` : kind === 'gear' && !$('gear-on').checked ? 'Saved. The page is still hidden: tick the box above when you\u2019re ready.' : 'Saved. It’s live on the site now.');
  });
  $('gear-on').addEventListener('change', async e => {
    const on = e.target.checked;
    if (on && !items.length && !confirm('The gear list is empty. Turn the page on anyway?')) { e.target.checked = false; return; }
    const { status, data } = await api('site', { what: 'gear', on });
    if (status !== 200) { e.target.checked = !on; return flash($('gear-msg'), data.error || 'Couldn\u2019t save.'); }
    flash($('gear-msg'), on ? 'On. The page and footer link show for visitors within a minute.' : 'Off. Visitors get \u201cpage not found\u201d now.');
  });
  loaders.content = () => { if (!$('content-body').children.length) loadContent(kind); loadEvent(); loadClips(); loadVotes(); loadTot(); loadDp().then(() => { loadLetters(); loadDpp(); loadDpComic(); }); loadRecs(); loadWords(); loadGames(); loadCx(); loadSug(); };

  // ---------- YouTube row ----------
  let clips = { count: 3, pinned: [], hidden: [] }, feed = [];
  const ytDate = iso => (iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  function drawClips() {
    $('cl-count').value = String(clips.count);
    $('cl-pinned').innerHTML = clips.pinned.length ? `<ol class="dash-list">${clips.pinned.map((v, i) => `
      <li class="dash-row is-pinned"><div class="dash-row-main"><b>${esc(v.title)}</b> <span class="dash-meta">${v.short ? 'Short' : 'Video'} · ${esc(ytDate(v.published))}</span></div>
        <div class="dash-row-actions">
          <button type="button" class="dash-btn dash-small" data-cl="up" data-i="${i}" ${i ? '' : 'disabled'}>Up</button>
          <button type="button" class="dash-btn dash-small" data-cl="down" data-i="${i}" ${i < clips.pinned.length - 1 ? '' : 'disabled'}>Down</button>
          <button type="button" class="dash-btn dash-small" data-cl="unpin" data-i="${i}">Unfeature</button>
        </div></li>`).join('')}</ol>` : '<p class="dash-note">Nothing featured. The newest uploads show.</p>';
    const pinnedIds = new Set(clips.pinned.map(p => p.id)), hidden = new Set(clips.hidden);
    $('cl-feed').innerHTML = feed.length ? `<ul class="dash-list">${feed.map((v, i) => `
      <li class="dash-row${hidden.has(v.id) ? ' is-hidden' : ''}"><div class="dash-row-main"><b>${esc(v.title)}</b> <span class="dash-meta">${v.short ? 'Short' : 'Video'} · ${esc(ytDate(v.published))}${hidden.has(v.id) ? ' · hidden' : ''}${pinnedIds.has(v.id) ? ' · featured' : ''}</span></div>
        <div class="dash-row-actions">
          <a class="dash-btn dash-small" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Watch</a>
          ${pinnedIds.has(v.id) ? '' : `<button type="button" class="dash-btn dash-small" data-cl="pin" data-i="${i}" ${clips.pinned.length >= 6 ? 'disabled' : ''}>Feature</button>`}
          ${pinnedIds.has(v.id) ? '' : `<button type="button" class="dash-btn dash-small${hidden.has(v.id) ? '' : ' dash-danger'}" data-cl="${hidden.has(v.id) ? 'unhide' : 'hide'}" data-i="${i}">${hidden.has(v.id) ? 'Show' : 'Hide'}</button>`}
        </div></li>`).join('')}</ul>` : '<p class="dash-note">Couldn\u2019t reach YouTube right now. Try Refresh in a bit.</p>';
  }
  // Viewer suggestions (quotes and clips)
  let sugRows = [];
  function drawSug() {
    $('sug-body').innerHTML = sugRows.length ? `<ul class="dash-list">${sugRows.map(r => r.kind === 'quote' ? `
      <li class="dash-row" data-focus="sg-${r.id}"><div class="dash-row-main"><b>Quote</b> <span class="dash-meta">${esc(r.name || 'Anonymous')} · ${esc(when(r.at))}</span>
        <label class="sr-only" for="sgt-${r.id}">Quote</label><textarea id="sgt-${r.id}" rows="2" maxlength="200">${esc(r.text)}</textarea>
        <div class="dash-two"><div><label for="sgg-${r.id}">Game</label><input id="sgg-${r.id}" maxlength="60" value="${esc(r.game)}"></div><div><label for="sgc-${r.id}">What was happening</label><input id="sgc-${r.id}" maxlength="160" value="${esc(r.context)}"></div></div></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-primary" data-sug="approve" data-id="${r.id}">Add to Quote Board</button><button type="button" class="dash-btn dash-small dash-danger" data-sug="delete" data-id="${r.id}">Delete</button></div></li>` : `
      <li class="dash-row" data-focus="sg-${r.id}"><div class="dash-row-main"><b>Clip</b> <span class="dash-meta">${esc(r.name || 'Anonymous')} · ${esc(when(r.at))}</span>
        <p class="dash-req-links"><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer nofollow">${esc(r.link.replace(/^https:\/\/(www\.)?/, ''))}</a></p>${r.text ? `<p class="dash-note-text">${esc(r.text)}</p>` : ''}</div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-sug="approve" data-id="${r.id}">Mark done</button><button type="button" class="dash-btn dash-small dash-danger" data-sug="delete" data-id="${r.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No suggestions waiting.</p>';
  }
  const loadSug = async () => { sugRows = (await api('suggest')).data.suggestions || []; drawSug(); };
  $('sug-refresh').addEventListener('click', loadSug);
  $('sug-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-sug]'); if (!b) return;
    const id = Number(b.dataset.id), body = { action: b.dataset.sug, id };
    if (body.action === 'delete' && !confirm('Delete this suggestion?')) return;
    if (body.action === 'approve' && $(`sgt-${id}`)) Object.assign(body, { text: $(`sgt-${id}`).value, game: $(`sgg-${id}`).value, context: $(`sgc-${id}`).value });
    const { status, data } = await api('suggest', body);
    flash($('sug-msg'), status === 200 ? data.msg : (data.error || 'Couldn’t save.'));
    if (status === 200) { sugRows = data.suggestions || []; drawSug(); if (body.action === 'approve' && kind === 'quotes' && !dirty) loadContent(kind); }
  });
  // Clip of the Month counts
  const monthName = k => new Date(k + '-15T12:00:00').toLocaleDateString([], { month: 'long', year: 'numeric' });
  async function loadVotes() {
    const d = (await api('clipvote')).data; if (!d.tally) return;
    const top = Math.max(1, ...d.tally.map(t => t.n));
    $('cv-body').innerHTML = `<h3 class="dash-h3">${esc(monthName(d.month))} so far <span class="dash-meta">(${d.total} vote${d.total === 1 ? '' : 's'})</span></h3>
      <ul class="dash-bars">${d.tally.map(t => `<li><span>Clip ${t.clip}</span><span class="dash-bar"><i style="width:${Math.round(t.n / top * 100)}%"></i></span><b>${t.n}</b></li>`).join('')}</ul>
      ${d.winners.length ? `<h3 class="dash-h3">Past winners</h3><ul class="dash-pays">${d.winners.map(w => `<li>${esc(monthName(w.month))}: <b>Clip ${w.clip}</b> (${w.votes} of ${w.total} votes)</li>`).join('')}</ul>` : ''}`;
  }
  $('cv-reload').addEventListener('click', loadVotes);
  // The Dismeigh Dispatch: editor's notes and a ready-to-paste Discord post
  let dp = null;
  const dpName = m => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  async function loadDp() {
    const { status, data } = await api('dispatch'); if (status !== 200) return; dp = data;
    const cur = $('dp-month').value;
    $('dp-month').innerHTML = dp.months.map((m, i) => `<option value="${m}">${esc(dpName(m))}${i === 0 ? ' (this month)' : ''}</option>`).join('');
    if (cur && dp.months.includes(cur)) $('dp-month').value = cur;
    $('dp-note').value = dp.notes[$('dp-month').value] || '';
  }
  $('dp-month').addEventListener('change', () => { $('dp-note').value = dp?.notes[$('dp-month').value] || ''; drawDpp(); loadDpComic(); });
  // Comic of the month: Pluto's pick, or one you choose from that month's strips
  async function loadDpComic() {
    const m = $('dp-month').value; if (!m) return;
    const { status, data } = await api(`dispatch?comics=${encodeURIComponent(m)}`); if (status !== 200) return;
    const nice = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    $('dp-comic').innerHTML = `<option value="">Pluto’s pick${data.pick && !data.chosen ? ` (now: ${esc(nice(data.pick))})` : ''}</option>${data.strips.map(c => `<option value="${esc(c.day)}">${esc(nice(c.day))}: ${esc(c.caption.slice(0, 50))}</option>`).join('')}`;
    $('dp-comic').value = data.chosen || '';
    $('dp-comic').disabled = !data.strips.length;
    $('dp-comic-msg').textContent = data.strips.length ? '' : 'No strips this month yet. They come after each stream.';
  }
  $('dp-comic').addEventListener('change', async () => {
    const { status, data } = await api('dispatch', { action: 'comic', month: $('dp-month').value, day: $('dp-comic').value });
    flash($('dp-comic-msg'), status === 200 ? ($('dp-comic').value ? 'Picked. It runs in that issue.' : 'Back to Pluto’s pick.') : (data.error || 'Couldn’t save.'));
  });
  // Front-page photo for the picked issue (shrunk and re-saved in the browser first, like Pluto's photos)
  let dpp = null;
  function drawDpp() {
    if (!dpp) return;
    const p = dpp.photos?.[$('dp-month').value];
    $('dpp-now').hidden = !p; $('dpp-file-l').textContent = p ? 'Replace it with' : 'Add a photo';
    if (p) { $('dpp-img').src = p.src; $('dpp-cap-now').value = p.caption || ''; }
    if (!dpp.uploads) { $('dpp-form').hidden = true; $('dpp-msg').textContent = 'Photo storage isn’t switched on for the site, so photos can’t be added yet.'; }
  }
  const loadDpp = async () => { const { status, data } = await api('dispatchphoto'); if (status === 200) { dpp = data; drawDpp(); } };
  $('dpp-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = $('dpp-file').files[0]; if (!f) { flash($('dpp-msg'), 'Pick a photo first.'); return; }
    $('dpp-msg').textContent = 'Cleaning and uploading…';
    try {
      const { b, w, h } = await cleanPhoto(f), m = $('dp-month').value;
      const r = await fetch(`/api/admin/dispatchphoto?m=${encodeURIComponent(m)}&w=${w}&h=${h}&caption=${encodeURIComponent($('dpp-cap').value.trim())}`, { method: 'POST', headers: { 'Content-Type': b.type }, body: b, credentials: 'same-origin' });
      if (r.status === 401) { location.reload(); return; }
      const d = await r.json().catch(() => ({}));
      if (d.error) { $('dpp-msg').textContent = d.error; return; }
      dpp = d; $('dpp-form').reset(); drawDpp(); flash($('dpp-msg'), `Added to the ${dpName(m)} issue.`);
    } catch { $('dpp-msg').textContent = 'Couldn’t read that photo. Try a JPG or PNG.'; }
  });
  $('dpp-cap-save').addEventListener('click', async () => {
    const { status, data } = await api('dispatchphoto', { month: $('dp-month').value, action: 'caption', caption: $('dpp-cap-now').value });
    if (status !== 200) return flash($('dpp-msg'), data.error || 'Couldn’t save.'); dpp = data; drawDpp(); flash($('dpp-msg'), 'Caption saved.');
  });
  $('dpp-remove').addEventListener('click', async () => {
    if (!confirm('Remove the front-page photo from this issue?')) return;
    const { status, data } = await api('dispatchphoto', { month: $('dp-month').value, action: 'remove' });
    if (status !== 200) return flash($('dpp-msg'), data.error || 'Couldn’t remove it.'); dpp = data; drawDpp(); flash($('dpp-msg'), 'Photo removed.');
  });
  $('dp-save').addEventListener('click', async () => {
    const { status, data } = await api('dispatch', { month: $('dp-month').value, note: $('dp-note').value });
    if (status !== 200) return flash($('dp-msg'), data.error || 'Couldn’t save.');
    dp = { ...dp, ...data }; flash($('dp-msg'), $('dp-note').value.trim() ? 'Saved. It’s at the top of that issue.' : 'Note removed.');
  });
  $('dp-copy').addEventListener('click', async () => {
    const m = $('dp-month').value;
    const d = await fetch(`/api/dispatch?m=${m}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null);
    if (!d) return flash($('dp-msg'), 'Couldn’t load the issue.');
    const txt = `📰 **The Dismeigh Dispatch: ${d.name}${d.early ? ' (early edition)' : ''}**\n**${d.headline}**\n${d.deck}\nRead it: https://denizen-dismeigh.com/dispatch/?m=${m}`;
    try { await navigator.clipboard.writeText(txt); flash($('dp-msg'), 'Copied. Paste it in the Discord.'); } catch { flash($('dp-msg'), txt); }
  });

  // Letters to the editor (mailbag)
  let letters = [];
  function drawLetters() {
    const fresh = letters.filter(l => l.status === 'new'), printed = letters.filter(l => l.status === 'approved');
    $('lt-count-new').textContent = fresh.length ? `(${fresh.length} new)` : '';
    const issues = dp?.months || [];
    const opts = sel => issues.map(m => `<option value="${m}"${m === sel ? ' selected' : ''}>${esc(dpName(m))}</option>`).join('');
    $('lt-list').innerHTML = (fresh.length ? fresh.map(l => `<li class="tot-row tot-open" data-lt="${l.id}"><p class="tot-row-h"><b>${esc(l.name || 'Anonymous')}</b> <span class="dash-meta">${l.to_pluto ? '<b>For Dear Pluto</b> · ' : ''}${esc(new Date(l.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</span></p>
        <p>${esc(l.body)}</p>
        <label>${l.to_pluto ? 'Pluto’s answer <span class="dash-meta">(needed to print it)</span>' : 'Reply <span class="dash-meta">(optional)</span>'}<textarea rows="2" maxlength="600" data-lt-reply placeholder="${l.to_pluto ? 'Have you tried knocking it off the table?' : 'Pluto would like to file a complaint about this letter.'}"></textarea></label>
        <div class="dash-2col"><label>Reply from<select data-lt-by${l.to_pluto ? ' disabled' : ''}>${l.to_pluto ? '<option>Pluto</option>' : '<option>Dismeigh</option><option>Pluto</option>'}</select></label><label>Print in<select data-lt-issue>${opts(issues[0])}</select></label></div>
        <div class="dash-actions"><button type="button" class="dash-btn dash-primary" data-lt-act="approve">Print it</button><button type="button" class="dash-btn" data-lt-act="decline">Not this one</button><button type="button" class="dash-btn" data-lt-act="delete">Delete</button></div></li>`).join('') : '<li class="dash-note">No new letters.</li>')
      + (printed.length ? `<li><h4 class="dash-h3">Printed</h4></li>${printed.slice(0, 20).map(l => `<li class="tot-row" data-lt="${l.id}"><p><b>${esc(l.name || 'Anonymous')}</b> <span class="dash-meta">${l.to_pluto ? 'Dear Pluto · ' : ''}in ${esc(dpName(l.issue))}</span></p><p class="dash-meta">${esc(l.body.slice(0, 160))}</p><div class="dash-actions"><button type="button" class="dash-btn dash-small" data-lt-act="unprint">Unprint</button><button type="button" class="dash-btn dash-small" data-lt-act="delete">Delete</button></div></li>`).join('')}` : '');
  }
  // Pluto's comic strip: preview, reword, hide
  let cx = null;
  function drawCx(c) {
    cx = c;
    if (!c?.day) { $('cx-panels').innerHTML = '<p class="dash-note">No streams yet. The first strip shows up after your first stream.</p>'; $('cx-cv').hidden = true; return; }
    const nice = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    $('cx-day').innerHTML = (c.days || [c.day]).map(d => `<option value="${esc(d)}"${d === c.day ? ' selected' : ''}>${esc(nice(d))}</option>`).join('');
    $('cx-cv').hidden = false; window.PlutoComic?.draw($('cx-cv'), c);
    $('cx-panels').innerHTML = c.panels.map((p, i) => `<fieldset class="cx-panel"><legend>Panel ${i + 1}</legend><label>Caption<input maxlength="120" data-cx-cap="${i}" value="${esc(p.caption)}"></label><label>Pluto says<input maxlength="120" data-cx-bub="${i}" value="${esc(p.bubble)}"></label></fieldset>`).join('');
    $('cx-hide').textContent = c.hidden ? 'Show this strip' : 'Hide this strip';
  }
  const loadCx = day => api(`comic${day ? `?day=${encodeURIComponent(day)}` : ''}`).then(r => { if (r.status === 200) drawCx(r.data); });
  $('cx-day').addEventListener('change', () => loadCx($('cx-day').value));
  $('cx-panels').addEventListener('input', () => { if (!cx) return; const c = { ...cx, panels: cx.panels.map((p, i) => ({ ...p, caption: $('cx-panels').querySelector(`[data-cx-cap="${i}"]`).value, bubble: $('cx-panels').querySelector(`[data-cx-bub="${i}"]`).value })) }; window.PlutoComic?.draw($('cx-cv'), c); });
  const cxSend = async (body, done) => { if (!cx?.day) return; const { status, data } = await api('comic', { day: cx.day, ...body }); if (status !== 200) return flash($('cx-msg'), data.error || 'Couldn’t save.'); drawCx(data); flash($('cx-msg'), done); };
  $('cx-save').addEventListener('click', () => cxSend({ action: 'edit', captions: [0, 1, 2].map(i => $('cx-panels').querySelector(`[data-cx-cap="${i}"]`)?.value ?? ''), bubbles: [0, 1, 2].map(i => $('cx-panels').querySelector(`[data-cx-bub="${i}"]`)?.value ?? '') }, 'Saved. The strip shows your wording now.'));
  $('cx-reset').addEventListener('click', () => cxSend({ action: 'reset' }, 'Back to Pluto’s own words.'));
  $('cx-hide').addEventListener('click', () => cxSend({ action: cx?.hidden ? 'show' : 'hide' }, cx?.hidden ? 'The strip is back on the page.' : 'Hidden. It won’t show on the page.'));

  // Game library: off-stream hours, hide, merge names, "why I play it"
  let gm = null;
  function drawGames() {
    const d = gm; if (!d) return;
    $('gm-count').textContent = `(${d.games.filter(g => g.page).length} with a page)`;
    const others = g => d.games.filter(x => x.key !== g.key && x.streams).map(x => `<option value="${esc(x.key)}">${esc(x.name)}</option>`).join('');
    $('gm-list').innerHTML = d.games.length ? d.games.map(g => {
      const need = Math.max(0, d.min - g.hours);
      const state = g.hidden ? '<span class="gm-badge is-off">Hidden</span>' : g.page ? `<a class="gm-badge is-on" href="/games/${esc(g.slug)}/" target="_blank" rel="noopener">Has a page</a>` : !g.streams ? '<span class="gm-badge">Not streamed yet</span>' : `<span class="gm-badge">${need.toFixed(1).replace('.0', '')} more hours to a page</span>`;
      return `<li class="gm-row" data-key="${esc(g.key)}" data-name="${esc(g.name)}"><details><summary><b>${esc(g.name)}</b> <span class="dash-meta">${g.hours} h${g.offHours ? ` (${g.streamHours} on stream + ${g.offHours} off)` : ''} · ${g.streams} stream${g.streams === 1 ? '' : 's'}</span> ${state}</summary>
        <div class="gm-body">
          <div class="gm-line"><label>Add off-stream hours<input type="number" min="0.5" max="200" step="0.5" inputmode="decimal" data-gm-hours placeholder="5"></label><button type="button" class="dash-btn dash-small dash-primary" data-gm="addHours">Add</button>${g.offHours ? `<button type="button" class="dash-btn dash-small" data-gm="clearHours">Clear off-stream hours</button>` : ''}</div>
          <div class="gm-line"><label>Why I play it <span class="dash-meta">(optional, top of its page)</span><input maxlength="200" data-gm-note value="${esc(g.note)}" placeholder="The Mojave never gets old."></label><button type="button" class="dash-btn dash-small" data-gm="note">Save</button></div>
          <div class="gm-stats"><p class="gm-stats-h">Game stats on its page <span class="dash-meta">(your own, like &ldquo;Courier level: 42&rdquo; or &ldquo;Ending: NCR&rdquo;; up to 8)</span></p>
            <div data-gm-statlist>${(g.stats.length ? g.stats : [{ label: '', value: '' }]).map(gmStatRow).join('')}</div>
            <div class="dash-actions"><button type="button" class="dash-btn dash-small" data-gm="addStat">Add a stat</button><button type="button" class="dash-btn dash-small dash-primary" data-gm="stats">Save stats</button></div></div>
          ${g.streams ? `<div class="gm-line"><label>Same game as<select data-gm-into><option value="">Pick one…</option>${others(g)}</select></label><button type="button" class="dash-btn dash-small" data-gm="merge">Merge</button></div>` : ''}
          ${d.merged[g.key] ? `<p class="dash-note">Merged into another game. <button type="button" class="dash-btn dash-small" data-gm="unmerge">Undo</button></p>` : ''}
          <div class="dash-actions"><button type="button" class="dash-btn dash-small" data-gm="${g.hidden ? 'show' : 'hide'}">${g.hidden ? 'Show its page again' : 'Hide its page'}</button></div>
        </div></details></li>`;
    }).join('') : '<li class="dash-note">No streamed games yet. They show up here after your first stream.</li>';
  }
  function gmStatRow(x) { return `<div class="gm-stat"><input maxlength="40" data-st-label placeholder="Courier level" value="${esc(x.label)}" aria-label="Stat name"><input maxlength="60" data-st-value placeholder="42" value="${esc(x.value)}" aria-label="Value"><button type="button" class="wp-x" data-gm="rmStat" aria-label="Remove this stat">&times;</button></div>`; }
  async function loadGames() { const { status, data } = await api('games'); if (status === 200) { gm = data; drawGames(); } }
  const gmSend = async (body, done) => {
    const { status, data } = await api('games', body);
    if (status !== 200) return flash($('gm-msg'), data.error || 'Couldn’t save.');
    const open = [...document.querySelectorAll('#gm-list details[open]')].map(x => x.closest('[data-key]').dataset.key);
    gm = data; drawGames(); open.forEach(k => { const r = document.querySelector(`#gm-list [data-key="${CSS.escape(k)}"] details`); if (r) r.open = true; });
    flash($('gm-msg'), done);
  };
  $('gm-list').addEventListener('click', e => {
    const b = e.target.closest('[data-gm]'); if (!b) return;
    const row = b.closest('[data-key]'), key = row.dataset.key, name = row.dataset.name, act = b.dataset.gm;
    if (act === 'addHours') { const h = Number(row.querySelector('[data-gm-hours]').value); if (!(h > 0)) return flash($('gm-msg'), 'Type how many hours, like 2 or 1.5.'); return gmSend({ action: 'addHours', key, name, hours: h }, `Added ${h} off-stream hour${h === 1 ? '' : 's'} to ${name}.`); }
    if (act === 'addStat') { const l = row.querySelector('[data-gm-statlist]'); if (l.children.length >= 8) return flash($('gm-msg'), 'Up to 8 stats per game.'); l.insertAdjacentHTML('beforeend', gmStatRow({ label: '', value: '' })); l.lastElementChild.querySelector('input').focus(); return; }
    if (act === 'rmStat') { b.closest('.gm-stat').remove(); return; }
    if (act === 'stats') { const stats = [...row.querySelectorAll('.gm-stat')].map(x => ({ label: x.querySelector('[data-st-label]').value, value: x.querySelector('[data-st-value]').value })); return gmSend({ action: 'stats', key, stats }, `Saved ${name}’s stats.`); }
    if (act === 'clearHours') return gmSend({ action: 'setHours', key, name, hours: 0 }, `Cleared off-stream hours for ${name}.`);
    if (act === 'note') return gmSend({ action: 'note', key, note: row.querySelector('[data-gm-note]').value }, 'Saved.');
    if (act === 'merge') { const into = row.querySelector('[data-gm-into]').value; if (!into) return flash($('gm-msg'), 'Pick the game it should join.'); return gmSend({ action: 'merge', key, into }, `Merged ${name}.`); }
    return gmSend({ action: act, key }, { hide: `${name}’s page is hidden.`, show: `${name}’s page is back.`, unmerge: 'Unmerged.' }[act]);
  });
  $('gm-add').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('gm-add-name').value.trim(), h = Number($('gm-add-hours').value);
    if (!name || !(h > 0)) return flash($('gm-msg'), 'Type the game and the hours.');
    gmSend({ action: 'addHours', name, hours: h }, `Added ${h} off-stream hour${h === 1 ? '' : 's'} for ${name}.`).then(() => $('gm-add').reset());
  });

  // Word search words (the Dispatch puzzle pool)
  function drawWords(d) {
    $('wp-count').textContent = `(${d.base + d.learned.length} in the pool: ${d.base} starter, ${d.learned.length} learned)`;
    $('wp-list').innerHTML = d.learned.length ? d.learned.map(l => `<li><span class="wp-word">${esc(l.word)}</span> <span class="dash-meta">${esc(l.from)}</span> <button type="button" class="wp-x" data-wp="remove" data-word="${esc(l.word)}" aria-label="Remove ${esc(l.word)}">&times;</button></li>`).join('') : '<li class="dash-note">Nothing learned yet. Words show up here as you stream and add quotes.</li>';
    $('wp-removed-box').hidden = !d.removed.length;
    $('wp-removed').innerHTML = d.removed.map(w => `<li><span class="wp-word">${esc(w)}</span> <button type="button" class="dash-btn dash-small" data-wp="restore" data-word="${esc(w)}">Put back</button></li>`).join('');
  }
  async function loadWords() { const { status, data } = await api('wordpool'); if (status === 200) drawWords(data); }
  document.querySelector('[aria-labelledby="wp-h"]').addEventListener('click', async e => {
    const b = e.target.closest('[data-wp]'); if (!b) return;
    b.disabled = true;
    const { status, data } = await api('wordpool', { action: b.dataset.wp, word: b.dataset.word });
    if (status !== 200) { b.disabled = false; return flash($('wp-msg'), data.error || 'Couldn’t save.'); }
    drawWords(data); flash($('wp-msg'), b.dataset.wp === 'remove' ? `Removed ${b.dataset.word}. It won’t be used in puzzles.` : `${b.dataset.word} is back in the pool.`);
  });

  // Game recommendations (Shelf page)
  let recs = [];
  const RC_ANS = { added: 'Added to the backlog', played: 'Played it', nope: 'Not for me' }, RC_ANIME = { added: 'Added to my watch list', played: 'Watched it', nope: 'Not for me' };
  const rcAns = r => (r.kind === 'anime' ? RC_ANIME : RC_ANS);
  function drawRecs() {
    const fresh = recs.filter(r => r.status === 'new'), done = recs.filter(r => r.status !== 'new');
    $('rc-count').textContent = fresh.length ? `(${fresh.length} new)` : '';
    const more = r => (r.also ? ` <span class="dash-meta">+${r.also} more asked</span>` : '');
    $('rc-list').innerHTML = (fresh.length ? fresh.map(r => `<li class="tot-row tot-open" data-rc="${r.id}"><p class="tot-row-h"><span class="dash-meta">${r.kind === 'anime' ? 'Anime' : 'Game'} ·</span> <b>${esc(r.game)}</b>${more(r)} <span class="dash-meta">${esc(r.name || 'Anonymous')} · ${esc(new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</span></p>
        ${r.why ? `<p>${esc(r.why)}</p>` : ''}
        <label>Reply <span class="dash-meta">(optional, shows on the Shelf)</span><textarea rows="2" maxlength="200" data-rc-reply placeholder="Heard great things. Adding it!"></textarea></label>
        <div class="dash-actions">${Object.entries(rcAns(r)).map(([k, v]) => `<button type="button" class="dash-btn${k === 'added' ? ' dash-primary' : ''}" data-rc-act="answer" data-rc-status="${k}">${esc(v)}</button>`).join('')}<button type="button" class="dash-btn" data-rc-act="decline">Hide it</button></div></li>`).join('') : '<li class="dash-note">No new recommendations.</li>')
      + (done.length ? `<li><h4 class="dash-h3">Answered</h4></li>${done.slice(0, 30).map(r => `<li class="tot-row" data-rc="${r.id}"><p><b>${esc(r.game)}</b>${more(r)} <span class="dash-meta">${r.kind === 'anime' ? 'Anime · ' : ''}${esc(rcAns(r)[r.status] || '')}</span></p>${r.reply ? `<p class="dash-meta">${esc(r.reply)}</p>` : ''}<div class="dash-actions"><button type="button" class="dash-btn dash-small" data-rc-act="reopen">Take it down</button><button type="button" class="dash-btn dash-small" data-rc-act="delete">Delete</button></div></li>`).join('')}` : '');
  }
  async function loadRecs() { const { status, data } = await api('recs'); if (status === 200) { recs = data.recs || []; drawRecs(); } }
  $('rc-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-rc-act]'); if (!b) return;
    const li = b.closest('[data-rc]'), act = b.dataset.rcAct;
    if (act === 'delete' && !confirm('Delete this recommendation for good?')) return;
    const body = { action: act, id: Number(li.dataset.rc) };
    if (act === 'answer') Object.assign(body, { status: b.dataset.rcStatus, reply: li.querySelector('[data-rc-reply]')?.value || '' });
    b.disabled = true;
    const { status, data } = await api('recs', body);
    b.disabled = false;
    if (status !== 200) return flash($('rc-msg'), data.error || 'Couldn’t save.');
    recs = data.recs || []; drawRecs();
    flash($('rc-msg'), act === 'answer' ? (data.backlog ? (recs.find(x => x.id === body.id)?.kind === 'anime' ? 'Answered, and added to Currently watching as Up next.' : 'Answered, and added to your Game backlog.') : 'Answered. It shows on the Shelf now.') : { decline: 'Hidden. It stays private.', reopen: 'Taken down. It’s back in the new pile.', delete: 'Deleted.' }[act]);
  });
  async function loadLetters() { const { status, data } = await api('letters'); if (status === 200) { letters = data.letters; drawLetters(); } }
  $('lt-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-lt-act]'); if (!b) return;
    const li = b.closest('[data-lt]'), act = b.dataset.ltAct;
    if (act === 'delete' && !confirm('Delete this letter for good?')) return;
    const body = { action: act, id: Number(li.dataset.lt) };
    if (act === 'approve') Object.assign(body, { reply: li.querySelector('[data-lt-reply]').value, replyBy: li.querySelector('[data-lt-by]').value, issue: li.querySelector('[data-lt-issue]').value });
    const { status, data } = await api('letters', body);
    if (status !== 200) return flash($('lt-msg'), data.error || 'Couldn’t save.');
    letters = data.letters; drawLetters();
    flash($('lt-msg'), { approve: `Printed in ${dpName(body.issue || '')}.`, decline: 'Declined. It stays private.', unprint: 'Taken out of the issue. It’s back in the mailbag.', delete: 'Deleted.' }[act]);
  });

  // Your Choice votes: schedule a vote for a stream night, watch it live, copy Discord posts, settle ties
  let tot = null, totEdit = 0;
  const totLink = id => `https://denizen-dismeigh.com/vote/${id ? `?q=${id}` : ''}`;
  const etFmt = t => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(':00', '');
  const nightName = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
  const toLocalInput = t => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const totPct = c => { const t = c.reduce((a, b) => a + b, 0); return { t, p: c.map(n => (t ? Math.round(n / t * 100) : 0)) }; };
  function totPost(p, kind) {
    const night = p.streamDate ? nightName(p.streamDate) : '';
    if (kind === 'open') return `**Your Choice vote!** ${p.prompt}\n${p.options.map((o, i) => `${['1️⃣', '2️⃣', '3️⃣', '4️⃣'][i]} ${o}`).join('\n')}\nVote here: ${totLink(p.id)}\nVoting closes ${etFmt(p.closes)} ET.`;
    const { t, p: pc } = totPct(p.counts);
    return `**Your Choice results are in!** 🎮\nChat picked **${p.winner}**${night ? ` for ${night}’s stream` : ''}.\n${p.options.map((o, i) => `${o} ${pc[i]}%`).join(' · ')} (${t} vote${t === 1 ? '' : 's'})\nSee you there! ${totLink()}`;
  }
  function drawTot() {
    const d = tot; if (!d) return;
    const row = p => {
      const { t, p: pc } = totPct(p.counts), top = Math.max(1, ...p.counts);
      const badge = { scheduled: `Opens ${etFmt(p.opens)}`, open: `Open · closes ${etFmt(p.closes)}`, done: `Ended · winner: ${p.winner}`, tie: 'Ended in a tie — you pick' }[p.state];
      const bars = `<ul class="dash-bars">${p.options.map((o, i) => `<li><span>${esc(o)}</span><span class="dash-bar"><i style="width:${Math.round(p.counts[i] / top * 100) || 0}%"></i></span><b>${p.counts[i] || 0}</b></li>`).join('')}</ul>`;
      const btn = (a, label, primary) => `<button type="button" class="dash-btn dash-small${primary ? ' dash-primary' : ''}" data-tot="${a}" data-id="${p.id}">${label}</button>`;
      return `<li class="tot-row tot-${p.state}"><p class="tot-row-h"><b>${esc(p.prompt)}</b> <span class="dash-chip tot-chip">${esc(badge)}</span></p>
        <p class="dash-meta">${p.streamDate ? `For ${esc(nightName(p.streamDate))}${p.streamTitle ? ` (${esc(p.streamTitle)})` : ''}` : 'Not tied to a stream'} · ${esc(etFmt(p.opens))} to ${esc(etFmt(p.closes))}${p.state !== 'scheduled' ? ` · ${t} vote${t === 1 ? '' : 's'}` : ''}</p>
        ${p.state === 'scheduled' ? `<p class="dash-meta">Games: ${p.options.map(esc).join(', ')}</p>` : bars}
        ${p.state === 'tie' ? `<p class="dash-hint">Pick the winner (the stream gets renamed to it):</p><div class="dash-actions">${p.options.filter((_, i) => p.counts[i] === Math.max(...p.counts) && p.counts[i] > 0 || Math.max(...p.counts) === 0).map(o => `<button type="button" class="dash-btn dash-small dash-primary" data-tot="pick" data-id="${p.id}" data-opt="${p.options.indexOf(o)}">${esc(o)}</button>`).join('')}</div>` : ''}
        <div class="dash-actions">${p.state === 'open' ? `${btn('copy-link', 'Copy link', true)}${btn('copy-open', 'Copy Discord post')}${btn('edit', 'Edit')}${btn('close', 'End now')}`
          : p.state === 'scheduled' ? `${btn('edit', 'Edit')}${btn('open', 'Open now')}${btn('copy-link', 'Copy link')}`
          : p.state === 'done' ? `${btn('copy-done', 'Copy results post', true)}${t ? btn('change', 'Change winner') : ''}` : ''}${btn('delete', 'Delete')}</div></li>`;
    };
    $('tot-body').innerHTML = d.polls.length ? `<ul class="tot-list">${d.polls.map(row).join('')}</ul>` : '<p class="dash-note">No votes yet. Schedule one below.</p>';
    const cur = $('tot-night').value;
    $('tot-night').innerHTML = '<option value="">(not tied to a stream)</option>' + (d.nights || []).map(n => `<option value="${n.id}|${esc(n.date)}" data-start="${esc(n.start)}" data-title="${esc(n.title)}">${esc(etFmt(Date.parse(n.start)))} · ${esc(n.title)}</option>`).join('');
    if (cur) $('tot-night').value = cur;
  }
  async function loadTot() { const { status, data } = await api('thisorthat'); if (status === 200) { tot = data; drawTot(); } }
  async function totAct(body, done) {
    const { status, data } = await api('thisorthat', body);
    if (status !== 200) { flash($('tot-msg'), data.error || 'Couldn’t save.'); return false; }
    tot = data; drawTot(); if (done) flash($('tot-msg'), done); return true;
  }
  function totFormReset() {
    totEdit = 0; $('tot-form').reset(); $('tot-form-h').textContent = 'New vote'; $('tot-save').textContent = 'Schedule vote'; $('tot-cancel-edit').hidden = true;
    $('tot-opens').value = toLocalInput(Date.now()); $('tot-closes').value = toLocalInput(Date.now() + 3 * 86400000);
  }
  totFormReset();
  $('tot-cancel-edit').addEventListener('click', totFormReset);
  // Picking a stream fills in the question and sets voting to close an hour before it starts
  $('tot-night').addEventListener('change', () => {
    const o = $('tot-night').selectedOptions[0]; if (!o?.dataset.start) return;
    const start = Date.parse(o.dataset.start);
    $('tot-closes').value = toLocalInput(start - 3600000);
    if (!$('tot-prompt').value) $('tot-prompt').value = `What should I stream on ${new Date(start).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' })}?`;
  });
  $('tot-reload').addEventListener('click', loadTot);
  $('tot-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-tot]'); if (!b) return;
    const act = b.dataset.tot, id = Number(b.dataset.id), p = tot.polls.find(x => x.id === id); if (!p) return;
    const copy = async txt => { try { await navigator.clipboard.writeText(txt); flash($('tot-msg'), 'Copied. Paste it in the Discord.'); } catch { flash($('tot-msg'), 'Couldn’t copy on this device.'); } };
    if (act === 'copy-link') return copy(totLink(id));
    if (act === 'copy-open') return copy(totPost(p, 'open'));
    if (act === 'copy-done') return copy(totPost(p, 'done'));
    if (act === 'edit') {
      totEdit = id; $('tot-form-h').textContent = 'Edit vote'; $('tot-save').textContent = 'Save changes'; $('tot-cancel-edit').hidden = false;
      $('tot-prompt').value = p.prompt; for (let i = 0; i < 4; i++) $(`tot-o${i}`).value = p.options[i] || '';
      $('tot-night').value = p.streamId ? `${p.streamId}|${p.streamDate}` : ''; $('tot-opens').value = toLocalInput(p.opens); $('tot-closes').value = toLocalInput(p.closes);
      return $('tot-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (act === 'change') { b.closest('.tot-row').insertAdjacentHTML('beforeend', `<div class="dash-actions">${p.options.map((o, i) => `<button type="button" class="dash-btn dash-small" data-tot="pick" data-id="${id}" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`); b.remove(); return; }
    if (act === 'pick') return totAct({ action: 'pick', id, option: Number(b.dataset.opt) }, `Winner set to ${p.options[Number(b.dataset.opt)]}.${p.streamDate ? ' The stream is renamed on the schedule.' : ''}`);
    if (act === 'close' && !confirm('End this vote now and count the votes?')) return;
    if (act === 'delete' && !confirm(`Delete this vote?${p.winner && p.streamDate ? ' The stream goes back to its normal name.' : ''} This can’t be undone.`)) return;
    await totAct({ action: act, id }, { open: 'It’s open now. Copy the Discord post to share it.', close: 'Vote ended and counted.', delete: 'Deleted.' }[act]);
  });
  $('tot-form').addEventListener('submit', async e => {
    e.preventDefault();
    const [sid, sdate] = ($('tot-night').value || '|').split('|'), o = $('tot-night').selectedOptions[0];
    const body = { action: 'save', id: totEdit || undefined, prompt: $('tot-prompt').value, options: [0, 1, 2, 3].map(i => $(`tot-o${i}`).value),
      opens: new Date($('tot-opens').value).getTime(), closes: new Date($('tot-closes').value).getTime(), streamId: Number(sid) || null, streamDate: sdate || '', streamTitle: o?.dataset.title || '' };
    if (o?.dataset.start && body.closes > Date.parse(o.dataset.start)) { if (!confirm('Voting closes after that stream starts. Save anyway?')) return; }
    if (await totAct(body, totEdit ? 'Saved.' : body.opens <= Date.now() ? 'It’s open now. Copy the Discord post to share it.' : `Scheduled. Voting opens ${etFmt(body.opens)}.`)) totFormReset();
  });
  async function loadClips() {
    const { data } = await api('clips'); clips = data.settings; feed = data.feed || []; drawClips();
  }
  const clipsDirty = () => { $('cl-msg').textContent = 'Unsaved changes'; };
  $('cl-reload').addEventListener('click', loadClips);
  $('cl-count').addEventListener('change', () => { clips.count = Number($('cl-count').value); clipsDirty(); });
  document.querySelector('.dash-card-clips').addEventListener('click', e => {
    const b = e.target.closest('[data-cl]'); if (!b) return;
    const i = Number(b.dataset.i), act = b.dataset.cl, P = clips.pinned;
    if (act === 'up') [P[i - 1], P[i]] = [P[i], P[i - 1]];
    if (act === 'down') [P[i + 1], P[i]] = [P[i], P[i + 1]];
    if (act === 'unpin') P.splice(i, 1);
    if (act === 'pin') { const v = feed[i]; P.push({ id: v.id, title: v.title, published: v.published, short: v.short }); clips.hidden = clips.hidden.filter(x => x !== v.id); }
    if (act === 'hide') clips.hidden.push(feed[i].id);
    if (act === 'unhide') clips.hidden = clips.hidden.filter(x => x !== feed[i].id);
    clipsDirty(); drawClips();
  });
  $('cl-save').addEventListener('click', async () => {
    const { data } = await api('clips', clips); clips = data.settings; drawClips();
    flash($('cl-msg'), 'Saved. The home page updates within a couple of minutes.');
  });

  // ---------- Special event ----------
  const evLocal = iso => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const evIso = v => (v ? new Date(v).toISOString() : '');
  const schedRow = (x = {}) => `<div class="dash-ev-row"><label class="sr-only">Segment time</label><input type="datetime-local" data-ev="time" value="${esc(evLocal(x.time))}">
    <label class="sr-only">Segment</label><input data-ev="title" maxlength="80" placeholder="Opening ceremony" value="${esc(x.title || '')}">
    <button type="button" class="dash-btn dash-small dash-danger" data-ev-del>Remove</button></div>`;
  async function loadEvent() {
    const { data } = await api('content?key=events');
    const ev = data.event;
    $('ev-title-in').value = ev?.title || ''; $('ev-type-in').value = ev?.type || 'subathon';
    $('ev-start-in').value = evLocal(ev?.start); $('ev-end-in').value = evLocal(ev?.end);
    $('ev-desc-in').value = ev?.description || ''; $('ev-link-in').value = ev?.link || '';
    $('evg-label').value = ev?.goal?.label || ''; $('evg-unit').value = ev?.goal?.unit || ''; $('evg-cur').value = ev?.goal?.current ?? ''; $('evg-target').value = ev?.goal?.target ?? ''; $('evg-url').value = ev?.goal?.url || '';
    $('ev-sched').innerHTML = (ev?.schedule || []).map(schedRow).join('');
    const now = Date.now(), live = ev && now >= Date.parse(ev.start) && now < Date.parse(ev.end), over = ev && now >= Date.parse(ev.end);
    $('ev-chip').className = `dash-chip ${ev && !over ? 'dash-chip-ok' : ''}`; $('ev-chip-text').textContent = !ev ? 'None' : live ? 'Live now' : over ? 'Ended' : 'Coming up';
  }
  $('ev-sched-add').addEventListener('click', () => { $('ev-sched').insertAdjacentHTML('beforeend', schedRow()); $('ev-sched').lastElementChild.querySelector('input').focus(); });
  $('ev-sched').addEventListener('click', e => { if (e.target.closest('[data-ev-del]')) e.target.closest('.dash-ev-row').remove(); });
  $('ev-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!$('ev-title-in').value.trim() || !$('ev-start-in').value || !$('ev-end-in').value) return flash($('ev-msg'), 'Give it a name, a start and an end.');
    if (new Date($('ev-end-in').value) <= new Date($('ev-start-in').value)) return flash($('ev-msg'), 'The end has to be after the start.');
    const target = Number($('evg-target').value);
    const ev = {
      title: $('ev-title-in').value, type: $('ev-type-in').value, start: evIso($('ev-start-in').value), end: evIso($('ev-end-in').value),
      description: $('ev-desc-in').value, link: $('ev-link-in').value,
      goal: target > 0 ? { label: $('evg-label').value, unit: $('evg-unit').value, current: Number($('evg-cur').value) || 0, target, url: $('evg-url').value } : null,
      schedule: [...$('ev-sched').querySelectorAll('.dash-ev-row')].map(r => ({ time: evIso(r.querySelector('[data-ev="time"]').value), title: r.querySelector('[data-ev="title"]').value })).filter(x => x.time && x.title.trim()),
    };
    const { status, data } = await api('content', { key: 'events', data: ev });
    if (status !== 200) return flash($('ev-msg'), data.error || 'Couldn\u2019t save.');
    flash($('ev-msg'), data.event ? 'Saved. The event page and home page countdown are updated.' : 'That didn\u2019t save. Check the dates (events can be up to 31 days long).'); loadEvent();
  });
  $('ev-clear').addEventListener('click', async () => {
    if (!confirm('Remove the event? The event page goes back to "nothing planned".')) return;
    await api('content', { key: 'events', data: null }); flash($('ev-msg'), 'Event removed.'); loadEvent();
  });
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- Ask the captain ----------
  let askRows = [], askView = 'new';
  function drawAsk() {
    const list = askRows.filter(q => (askView === 'new') === !q.answered_at);
    const waiting = askRows.filter(q => !q.answered_at).length;
    document.querySelector('#ask-filter [data-ask="new"]').textContent = `Waiting${waiting ? ` (${waiting})` : ''}`;
    $('ask-body').innerHTML = list.length ? `<ul class="dash-list">${list.map(q => `
      <li class="dash-row${q.hidden ? ' is-hidden' : ''}" data-focus="ask-${q.id}"><div class="dash-row-main"><b>${esc(q.name)}</b> <span class="dash-meta">${esc(when(q.at))}${q.hidden ? ' · hidden' : ''}${q.voting ? ' · up for votes' : ''}</span>${q.votes ? ` <span class="dash-badge">&#128075; ${q.votes} me too</span>` : ''}<p>${esc(q.q)}</p>
        <form class="dash-ask-form" data-ask-form="${q.id}"><label for="aa-${q.id}">${q.answered_at ? 'Your answer' : 'Answer'}</label><textarea id="aa-${q.id}" rows="3" maxlength="1200" placeholder="Your answer shows under the question on the Ask page">${esc(q.answer)}</textarea>
        <div class="dash-actions"><button type="submit" class="dash-btn dash-small dash-primary">${q.answered_at ? 'Update answer' : 'Answer and post'}</button></div></form></div>
        <div class="dash-row-actions">${q.answered_at ? `<button type="button" class="dash-btn dash-small" data-ask-act="${q.hidden ? 'unhide' : 'hide'}" data-id="${q.id}">${q.hidden ? 'Show' : 'Hide'}</button>` : `<button type="button" class="dash-btn dash-small" data-ask-act="${q.voting ? 'unvote' : 'vote'}" data-id="${q.id}" title="${q.voting ? 'Takes it off the Ask page and clears its votes' : 'Shows the question (not the answer) on the Ask page so viewers can tap Me too'}">${q.voting ? 'Take down from votes' : 'Put up for votes'}</button>`}
          <button type="button" class="dash-btn dash-small dash-danger" data-ask-act="delete" data-id="${q.id}">Delete</button></div></li>`).join('')}</ul>`
      : `<p class="dash-note">${askView === 'new' ? 'No questions waiting.' : 'Nothing answered yet.'}</p>`;
  }
  const loadAsk = async () => { askRows = (await api('ask')).data.questions || []; drawAsk(); };
  const askAct = async body => { const { status, data } = await api('ask', body); if (status !== 200) { flash($('ask-msg'), data.error || 'Couldn’t save.'); return null; } askRows = data.questions || []; drawAsk(); return data; };
  $('ask-refresh').addEventListener('click', loadAsk);
  document.querySelectorAll('#ask-filter [data-ask]').forEach(b => b.addEventListener('click', () => { askView = b.dataset.ask; document.querySelectorAll('#ask-filter [data-ask]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawAsk(); }));
  $('ask-body').addEventListener('submit', async e => {
    const f = e.target.closest('[data-ask-form]'); if (!f) return; e.preventDefault();
    if (await askAct({ action: 'answer', id: Number(f.dataset.askForm), answer: $(`aa-${f.dataset.askForm}`).value })) flash($('ask-msg'), 'Posted on the Ask page.');
  });
  $('ask-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-ask-act]'); if (!b) return;
    if (b.dataset.askAct === 'delete' && !confirm('Delete this question for good?')) return;
    await askAct({ action: b.dataset.askAct, id: Number(b.dataset.id) });
  });

  // ---------- Ship's Log ----------
  loaders.guestbook = async () => {
    loadAsk();
    const { data } = await api('log');
    const rows = (data.entries || []).sort((a, b) => (b.held - a.held) || ((b.reports && b.hidden) - (a.reports && a.hidden)));
    const heldN = rows.filter(r => r.held).length, shieldOn = data.shield > Date.now();
    const shieldBar = shieldOn || heldN ? `<div class="dash-shield"><p><b>&#128737;&#65039; ${shieldOn ? `Shield is up until ${esc(new Date(data.shield).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}.` : 'Shield is down.'}</b> ${heldN ? `${heldN} entr${heldN === 1 ? 'y is' : 'ies are'} waiting for your OK.` : 'Nothing waiting.'}</p>
      <div class="dash-actions">${heldN ? '<button type="button" class="dash-btn dash-small dash-primary" data-shield="approveAll">Approve all</button><button type="button" class="dash-btn dash-small dash-danger" data-shield="deleteHeld">Delete all waiting</button>' : ''}${shieldOn ? '<button type="button" class="dash-btn dash-small" data-shield="shieldOff">Lower the shield now</button>' : ''}</div></div>`
      : '<p class="dash-hint">Troll-wave shield: if lots of different people post within 10 minutes, new entries wait for your OK for an hour. <button type="button" class="dash-btn dash-small" data-shield="shieldOn">Raise it now</button></p>';
    $('log-body').innerHTML = shieldBar + (rows.length ? `<ul class="dash-list">${rows.map(r => `
      <li class="dash-row${r.hidden ? ' is-hidden' : ''}${r.pinned ? ' is-pinned' : ''}">
        <div class="dash-row-main"><b>${esc(r.name)}</b> <span class="dash-meta">${esc(when(r.at))}${r.pinned ? ' · 📌 pinned' : ''}${r.held ? ' · waiting for your OK (shield)' : r.hidden ? ' · hidden' : ''}</span>${r.reports ? ` <span class="dash-badge dash-badge-warn">&#9873; ${r.reports} report${r.reports === 1 ? '' : 's'}${r.hidden ? ', hidden until you check it' : ''}</span>` : ''}<p>${esc(r.message)}</p></div>
        <div class="dash-row-actions">
          <button type="button" class="dash-btn dash-small" data-log="${r.pinned ? 'unpin' : 'pin'}" data-id="${r.id}">${r.pinned ? 'Unpin' : 'Pin'}</button>
          ${r.held ? `<button type="button" class="dash-btn dash-small dash-primary" data-log="approve" data-id="${r.id}">Approve</button>` : r.reports && r.hidden ? `<button type="button" class="dash-btn dash-small dash-primary" data-log="restore" data-id="${r.id}" title="Shows it again; reports can't hide it again">It&rsquo;s fine, restore</button>` : `<button type="button" class="dash-btn dash-small" data-log="${r.hidden ? 'unhide' : 'hide'}" data-id="${r.id}">${r.hidden ? 'Show' : 'Hide'}</button>`}${r.reports && !r.hidden ? `<button type="button" class="dash-btn dash-small" data-log="restore" data-id="${r.id}">Clear reports</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-danger" data-log="delete" data-id="${r.id}">Delete</button>
        </div></li>`).join('')}</ul>` : '<p class="dash-note">No entries yet.</p>');
  };
  $('log-body').addEventListener('click', async e => {
    const sh = e.target.closest('[data-shield]');
    if (sh) { if (sh.dataset.shield === 'deleteHeld' && !confirm('Delete every entry waiting for your OK?')) return; sh.disabled = true; await api('log', { action: sh.dataset.shield }); loaders.guestbook(); return; }
    const b = e.target.closest('[data-log]'); if (!b) return;
    if (b.dataset.log === 'delete' && !confirm('Delete this entry for good?')) return;
    b.disabled = true; await api('log', { id: Number(b.dataset.id), action: b.dataset.log }); loaders.guestbook();
  });

  // ---------- Leaderboards ----------
  let game = 'bounty';
  loaders.arcade = async () => {
    document.querySelectorAll('#arcade-pick [data-game]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.game === game)));
    const { data } = await api(`scores?game=${game}`);
    const fmt = v => (game === 'drag' ? `${v} ms` : Number(v).toLocaleString());
    const table = (title, rows) => `<h3 class="dash-h3">${title}</h3>${rows.length ? `<ol class="dash-list dash-scores">${rows.map((r, i) => `
      <li class="dash-row"><div class="dash-row-main"><b>${i + 1}. ${esc(r.name)}</b> <span class="dash-meta">${esc(fmt(r.score))} · ${esc(when(r.at))}</span></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-danger" data-score="${r.id}">Remove score</button>
      <button type="button" class="dash-btn dash-small dash-danger" data-name="${esc(r.name)}">Remove all by name</button></div></li>`).join('')}</ol>` : '<p class="dash-note">No scores yet.</p>'}`;
    $('arcade-body').innerHTML = table('This week', data.week || []) + table('All time', data.all || []);
    const drag = game === 'drag', [lo, hi] = data.limits || [0, 0];
    $('tu-label').textContent = `Arcade master target (${drag ? 'Launch Control' : 'Bounty Run'})`;
    Object.assign($('tu-target'), { value: data.master, min: lo, max: hi });
    $('tu-help').textContent = drag ? `Launch at or under this many ms to unlock Arcade master. Default ${data.masterDefault} ms.` : `Score at least this much to unlock Arcade master. Default ${data.masterDefault.toLocaleString()}.`;
    $('tu-week').textContent = data.early ? `Started early on ${when(data.weekStart)}. Resets again Monday at midnight (Eastern).` : 'Resets every Monday at midnight (Eastern). Reset early to clear it now; all-time scores stay.';
  };
  $('tune-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('scores', { action: 'target', game, value: Number($('tu-target').value) });
    flash($('tune-msg'), data.error || 'Target saved. It applies on the next run.'); if (!data.error) loaders.arcade();
  });
  $('tu-reset').addEventListener('click', async () => {
    if (!confirm(`Start this week's ${game === 'drag' ? 'Launch Control' : 'Bounty Run'} board over? All-time scores stay.`)) return;
    const { data } = await api('scores', { action: 'resetWeek', game });
    flash($('tune-msg'), data.error || 'This week\u2019s board is fresh.'); loaders.arcade();
  });
  document.querySelectorAll('#arcade-pick [data-game]').forEach(b => b.addEventListener('click', () => { game = b.dataset.game; loaders.arcade(); }));
  $('arcade-body').addEventListener('click', async e => {
    const s = e.target.closest('[data-score]'), n = e.target.closest('[data-name]');
    if (s && confirm('Remove this score?')) { await api('scores', { action: 'delete', id: Number(s.dataset.score) }); loaders.arcade(); }
    if (n && confirm(`Remove every ${game === 'drag' ? 'Launch Control' : 'Bounty Run'} score by "${n.dataset.name}"?`)) { await api('scores', { action: 'deleteName', game, name: n.dataset.name }); loaders.arcade(); }
  });

  // ---------- Banner and looks ----------
  const toLocal = ms => { if (!ms) return ''; const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const fromLocal = v => (v ? new Date(v).getTime() : null);
  const NAMES = { newyear: 'New Year', mlk: 'MLK Day', valentines: 'Valentine’s', presidents: 'Presidents’ Day', stpatricks: 'St. Patrick’s', easter: 'Easter', mothers: 'Mother’s Day', memorial: 'Memorial Day', fathers: 'Father’s Day', juneteenth: 'Juneteenth', july4: 'Fourth of July', labor: 'Labor Day', spooky: 'Spooky (October)', veterans: 'Veterans Day', thanksgiving: 'Thanksgiving', holiday: 'Holidays (December)', birthday: 'Your birthday', anniversary: 'Twitch anniversary' };
  // Collab nights: weekdays you're open, plus nights marked taken (same rules as the press kit page)
  const CO_DAYS = [['MO', 'Mon'], ['TU', 'Tue'], ['WE', 'Wed'], ['TH', 'Thu'], ['FR', 'Fri'], ['SA', 'Sat'], ['SU', 'Sun']];
  const CO_KEYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  let coTaken = new Set();
  const coNights = () => [...document.querySelectorAll('#co-nights input:checked')].map(x => x.value);
  function drawCoTaken() {
    const nights = coNights(), start = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()), days = [];
    for (let i = 1; i <= 21; i++) { const d = new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10); if (nights.includes(CO_KEYS[new Date(`${d}T12:00:00Z`).getUTCDay()])) days.push(d); }
    $('co-taken-wrap').hidden = !days.length;
    $('co-taken').innerHTML = days.map(d => `<button type="button" class="dash-taken-day" data-d="${d}" aria-pressed="${coTaken.has(d)}">${esc(new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }))}<small>${coTaken.has(d) ? 'Taken' : 'Open'}</small></button>`).join('');
  }
  $('co-nights').addEventListener('change', drawCoTaken);
  $('co-taken').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = b.dataset.d; coTaken.has(d) ? coTaken.delete(d) : coTaken.add(d); drawCoTaken(); flash($('co-msg'), 'Tap Save to update the press kit page.'); });
  // Error reports from visitors' browsers
  let errs = [];
  function drawErrs() {
    const open = errs.filter(e => e.open), done = errs.filter(e => !e.open);
    const row = e => `<li class="dash-row${e.open ? '' : ' is-hidden'}"><div class="dash-row-main"><b class="dash-err-msg">${esc(e.msg)}</b>
        <span class="dash-meta">${esc(e.src)}:${e.line} \u00b7 on ${esc(e.page)} \u00b7 ${esc(e.browser)} \u00b7 ${e.n}\u00d7 \u00b7 last ${esc(when(e.last))}${e.open ? '' : ' \u00b7 fixed'}</span></div>
        <div class="dash-row-actions">${e.open ? `<button type="button" class="dash-btn dash-small dash-primary" data-er="fixed" data-sig="${esc(e.sig)}">Mark fixed</button>` : ''}<button type="button" class="dash-btn dash-small" data-er="delete" data-sig="${esc(e.sig)}">Delete</button></div></li>`;
    $('er-body').innerHTML = (open.length ? `<ul class="dash-list">${open.map(row).join('')}</ul>` : '<p class="dash-note">No open errors. Everything&rsquo;s running smooth.</p>')
      + (done.length ? `<details class="dc-past"><summary>Fixed (${done.length})</summary><ul class="dash-list">${done.map(row).join('')}</ul><button type="button" class="dash-btn dash-small" data-er="clearFixed">Clear fixed</button></details>` : '');
  }
  // ---------- Trash: deleted jobs, deals, case studies and content items, for 30 days ----------
  let trashRows = [];
  function drawTrash() {
    $('tr-body').innerHTML = trashRows.length ? `<ul class="dash-list">${trashRows.map(t => `<li class="dash-row"><div class="dash-row-main"><b>${esc(t.label)}</b> <span class="dash-meta">${esc(t.what)}</span>
      <div class="dash-meta">Deleted ${esc(when(t.at))} \u00b7 ${t.daysLeft} day${t.daysLeft === 1 ? '' : 's'} left</div></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-primary" data-tr="restore" data-id="${t.id}">Restore</button><button type="button" class="dash-btn dash-small dash-danger" data-tr="delete" data-id="${t.id}">Delete for good</button></div></li>`).join('')}</ul>`
      : '<p class="dash-note">The trash is empty.</p>';
  }
  const loadTrash = async () => { const { status, data } = await api('trash'); if (status === 200) { trashRows = data.items || []; drawTrash(); } };
  $('tr-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-tr]'); if (!b) return;
    if (b.dataset.tr === 'delete' && !confirm('Delete this for good? It can\u2019t be brought back.')) return;
    const { status, data } = await api('trash', { action: b.dataset.tr, id: Number(b.dataset.id) });
    if (status !== 200) return flash($('tr-msg'), data.error || 'Couldn\u2019t do that.');
    trashRows = data.items || []; drawTrash(); flash($('tr-msg'), b.dataset.tr === 'restore' ? `Restored ${data.restored || 'it'}. It\u2019s back where it was.` : 'Deleted for good.');
  });
  // Blocked by the security rules (CSP reports)
  let cspRows = [];
  function drawCsp() {
    $('csp-body').innerHTML = cspRows.length ? `<ul class="dash-list">${cspRows.map(r => `<li class="dash-row"><div class="dash-row-main"><b>${esc(r.page)}</b> <span class="dash-meta">blocked ${esc(r.blocked === 'inline' ? 'an inline script' : r.blocked)} (${esc(r.directive)})</span>
      <div class="dash-meta">${r.n}\u00d7 \u00b7 first ${esc(when(r.first))} \u00b7 last ${esc(when(r.last))}${r.sample ? ` \u00b7 starts: <code>${esc(r.sample)}</code>` : ''}</div></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-csp="delete" data-sig="${esc(r.sig)}">Dismiss</button></div></li>`).join('')}</ul><button type="button" class="dash-btn dash-small" data-csp="clear">Clear all</button>`
      : '<p class="dash-note">Nothing blocked. Every page is running what it should.</p>';
  }
  const loadCsp = async () => { const { status, data } = await api('csp'); if (status === 200) { cspRows = data.reports || []; drawCsp(); } };
  $('csp-refresh').addEventListener('click', loadCsp);
  $('csp-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-csp]'); if (!b) return;
    if (b.dataset.csp === 'clear' && !confirm('Clear all of these?')) return;
    const { status, data } = await api('csp', { action: b.dataset.csp, sig: b.dataset.sig || '' });
    if (status === 200) { cspRows = data.reports || []; drawCsp(); }
  });
  // ---------- One inbox ----------
  const IB_ICON = { 'Quote request': '\ud83d\udcbc', 'Collab request': '\ud83e\udd1d', 'Sponsorship request': '\ud83e\udd1d', 'Change request': '\u270f\ufe0f', 'File upload': '\ud83d\udcce', 'Intake answers': '\ud83d\udcdd',
    'Review to approve': '\u2b50', 'Ask the Captain': '\u2753', 'Clip suggestion': '\ud83c\udfac', 'Quote suggestion': '\ud83d\udcac', 'Site feedback': '\ud83d\udee0\ufe0f' };
  let ib = { items: [], snoozed: [] };
  const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
  function drawInbox() {
    const row = (it, snoozed) => `<li class="dash-row dash-ib-row"><div class="dash-row-main"><span class="dash-ib-kind"><span aria-hidden="true">${IB_ICON[it.kind] || '\u2709\ufe0f'}</span> ${esc(it.kind)}</span> <span class="dash-meta">${esc(ago(it.at))}${snoozed ? ` \u00b7 snoozed until ${esc(when(it.until))}` : ''}</span>
      <b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}</div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-primary" data-ib="open" data-key="${esc(it.key)}">Open</button>
      ${snoozed ? `<button type="button" class="dash-btn dash-small" data-ib="undo" data-key="${esc(it.key)}">Unsnooze</button>` : `<button type="button" class="dash-btn dash-small" data-ib="done" data-key="${esc(it.key)}">Done</button>
      <button type="button" class="dash-btn dash-small" data-ib="snooze" data-hours="20" data-key="${esc(it.key)}">Tomorrow</button><button type="button" class="dash-btn dash-small" data-ib="snooze" data-hours="168" data-key="${esc(it.key)}">Next week</button>`}</div></li>`;
    $('ib-count').textContent = ib.items.length; $('ib-count').hidden = !ib.items.length;
    $('ib-body').innerHTML = (ib.items.length ? `<ul class="dash-list">${ib.items.slice(0, 40).map(it => row(it, false)).join('')}</ul>` : '<p class="dash-note">Inbox zero. Nothing waiting on you.</p>')
      + (ib.snoozed.length ? `<details class="dc-past"><summary>Snoozed (${ib.snoozed.length})</summary><ul class="dash-list">${ib.snoozed.map(it => row(it, true)).join('')}</ul></details>` : '');
  }
  const loadInbox = async () => { const { status, data } = await api('inbox'); if (status === 200) { ib = data; drawInbox(); } };
  $('ib-refresh').addEventListener('click', loadInbox);
  $('ib-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-ib]'); if (!b) return;
    const it = [...ib.items, ...ib.snoozed].find(x => x.key === b.dataset.key); if (!it) return;
    if (b.dataset.ib === 'open') { location.hash = it.focus ? `${it.tab}:${it.focus}` : it.tab; if (!it.focus) { openTab(it.tab); $('panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    const { status, data } = await api('inbox', { key: it.key, action: b.dataset.ib, hours: Number(b.dataset.hours) || 0 });
    if (status !== 200) return flash($('ib-msg'), data.error || 'Couldn\u2019t do that.');
    ib = data; drawInbox(); flash($('ib-msg'), { done: 'Done.', snooze: 'Snoozed.', undo: 'Back in the inbox.' }[b.dataset.ib]);
  });
  const loadErrs = async () => { const { status, data } = await api('errors'); if (status === 200) { errs = data.errors || []; drawErrs(); } };
  $('er-refresh').addEventListener('click', loadErrs);
  $('er-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-er]'); if (!b) return;
    const { status, data } = await api('errors', { action: b.dataset.er, sig: b.dataset.sig || '' });
    if (status !== 200) return flash($('er-msg'), data.error || 'Couldn\u2019t save.');
    errs = data.errors || []; drawErrs();
  });
  // ---------- Outside link checker ----------
  // The links on the site's own pages are collected here in the browser (from the sitemap), the ones in Content come
  // from the server, and the server checks them a batch at a time.
  const lkAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  const lkRow = x => `<li class="dash-row is-bad"><div class="dash-row-main"><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url.replace(/^https?:\/\//, '').slice(0, 90))}</a> <span class="dash-meta">${x.status ? esc(String(x.status)) : esc(x.note || '')}</span><p class="dash-meta">On: ${esc((x.where || []).join(', ') || 'the site')}</p></div></li>`;
  function drawLinks(last) {
    if (!last) { $('lk-body').innerHTML = '<p class="dash-note">Not checked yet.</p>'; return; }
    $('lk-body').innerHTML = `<p class="dash-note">Checked ${last.checked} links ${esc(lkAgo(last.at))}. ${last.broken.length ? `<b>${last.broken.length} broken.</b>` : 'Nothing broken.'}</p>`
      + (last.broken.length ? `<ul class="dash-list">${last.broken.map(lkRow).join('')}</ul>` : '')
      + (last.unsure.length ? `<details class="lk-unsure"><summary>Couldn&rsquo;t check ${last.unsure.length} (the site blocks checkers or was slow)</summary><ul class="dash-list">${last.unsure.map(lkRow).join('').replace(/ is-bad/g, '')}</ul></details>` : '');
  }
  const loadLinks = async () => { const { status, data } = await api('linkcheck'); if (status === 200) drawLinks(data.last); return data; };
  $('lk-run').addEventListener('click', async () => {
    const btn = $('lk-run'); btn.disabled = true; $('lk-msg').textContent = 'Collecting links…';
    try {
      const { data } = await api('linkcheck');
      const found = new Map(), add = (url, where) => { const w = found.get(url) || new Set(); w.add(where); found.set(url, w); };
      for (const c of data.content || []) for (const w of c.where) add(c.url, w);
      const sm = await (await fetch('/sitemap.xml', { cache: 'no-store' })).text();
      const pages = [...new Set(['/', ...[...sm.matchAll(/<loc>https?:\/\/[^<\/]+(\/[^<]*)<\/loc>/g)].map(m => m[1])])].slice(0, 80);
      for (const p of pages) {
        try {
          const doc = new DOMParser().parseFromString(await (await fetch(p, { cache: 'no-store' })).text(), 'text/html');
          doc.querySelectorAll('a[href], iframe[src]').forEach(el => { const u = el.getAttribute('href') || el.getAttribute('src') || ''; if (/^https?:\/\//i.test(u) && !/^https?:\/\/([\w-]+\.)*denizen-dismeigh\.com(\/|$)/i.test(u)) add(u, p === '/' ? 'Home' : p); });
        } catch {}
      }
      const urls = [...found.keys()], results = [];
      for (let i = 0; i < urls.length; i += data.batch || 15) {
        $('lk-msg').textContent = `Checking… ${i} of ${urls.length}`;
        const r = await api('linkcheck', { action: 'check', urls: urls.slice(i, i + (data.batch || 15)) });
        if (r.status === 200) results.push(...r.data.results);
      }
      const tag = x => ({ ...x, where: [...(found.get(x.url) || [])].slice(0, 3) });
      const { data: saved } = await api('linkcheck', { action: 'save', checked: results.length, broken: results.filter(x => x.result === 'broken').map(tag), unsure: results.filter(x => x.result === 'unsure').map(tag) });
      drawLinks(saved.last); flash($('lk-msg'), 'Done.');
    } catch { flash($('lk-msg'), 'The check stopped partway. Try again.'); }
    btn.disabled = false;
  });

  // ---------- VTuber debut page ----------
  const dbLocal = ms => ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  const dbRow = (c = {}) => `<div class="dash-three dash-db-credit"><div><label>Role</label><input data-k="role" maxlength="40" value="${esc(c.role || '')}" placeholder="Model art"></div><div><label>Name</label><input data-k="name" maxlength="60" value="${esc(c.name || '')}"></div><div><label>Link</label><input data-k="url" maxlength="300" value="${esc(c.url || '')}" placeholder="https://"></div><button type="button" class="dash-btn dash-small" data-db-del aria-label="Remove this credit">Remove</button></div>`;
  function drawDebut(d, p) {
    $('db-on').checked = d.on; $('db-at').value = dbLocal(d.at); $('db-title').value = d.title === 'The debut' ? '' : d.title; $('db-tagline').value = d.tagline;
    $('db-image').value = d.image; $('db-alt').value = d.imageAlt; $('db-vod').value = d.vod; $('db-now').checked = d.revealNow;
    $('db-credits').innerHTML = d.credits.map(dbRow).join('');
    $('db-chip').className = `dash-chip ${d.on ? 'dash-chip-ok' : ''}`;
    $('db-chip-text').textContent = !d.on ? 'Hidden' : p?.revealed ? 'Revealed' : d.at ? 'Counting down' : 'On, no date yet';
  }
  const loadDebut = async () => { const r = await api('debut'); if (r.status === 200) drawDebut(r.data.debut, r.data.preview); };
  $('db-add').addEventListener('click', () => { if ($('db-credits').children.length < 8) $('db-credits').insertAdjacentHTML('beforeend', dbRow()); });
  $('db-credits').addEventListener('click', e => { if (e.target.closest('[data-db-del]')) e.target.closest('.dash-db-credit').remove(); });
  $('db-save').addEventListener('click', async () => {
    const at = $('db-at').value ? new Date($('db-at').value).getTime() : 0;
    const credits = [...document.querySelectorAll('.dash-db-credit')].map(r => Object.fromEntries([...r.querySelectorAll('input')].map(i => [i.dataset.k, i.value.trim()])));
    const bad = credits.find(c => c.url && !/^https:\/\//i.test(c.url)) || ($('db-vod').value.trim() && !/^https:\/\//i.test($('db-vod').value.trim()));
    const r = await api('debut', { on: $('db-on').checked, at, title: $('db-title').value, tagline: $('db-tagline').value, image: $('db-image').value, imageAlt: $('db-alt').value, vod: $('db-vod').value, credits, revealNow: $('db-now').checked });
    if (r.status !== 200) return flash($('db-msg'), 'Couldn\u2019t save.');
    drawDebut(r.data.debut, r.data.preview);
    flash($('db-msg'), bad ? 'Saved, but a link that didn\u2019t start with https:// was left out.' : r.data.debut.on ? 'Saved. The page is live at /debut/.' : 'Saved. The page is still hidden: tick the box when you\u2019re ready.');
  });
  // ---------- Real-world speed ----------
  const rvFmt = (k, x) => x == null ? '\u2013' : k === 'cls' ? String(x) : x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${x} ms`;
  const rvCell = (k, m) => `<td class="rv-${m?.grade || 'none'}">${rvFmt(k, m?.p75)}</td>`;
  async function loadVitals() {
    const r = await api(`vitals?days=${$('rv-days').value}&dev=${$('rv-dev').value}`); if (r.status !== 200) return;
    const d = r.data, pname = p => p === '/' ? 'Home' : p.replace(/^\/|\/$/g, '').replace(/^./, c => c.toUpperCase());
    if (!d.pages.length) { $('rs-body').innerHTML = '<p class="dash-note">No numbers yet. They start coming in as people visit (counted from today).</p>'; return; }
    const worst = d.pages.filter(p => p.visits >= 10 && p.lcp.grade === 'poor')[0];
    $('rs-body').innerHTML = `<div class="dash-rv-all">${['lcp', 'cls', 'inp', 'ttfb'].map(k => `<div class="rv-${d.all[k].grade || 'none'}"><span>${esc(d.metrics[k].label)}</span><b>${rvFmt(k, d.all[k].p75)}</b></div>`).join('')}</div>
      ${worst ? `<p class="dash-note">Slowest busy page: <b>${esc(pname(worst.page))}</b>. Its main content takes about ${rvFmt('lcp', worst.lcp.p75)} for 1 in 4 visits.</p>` : ''}
      <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">Page</th><th scope="col">Visits</th><th scope="col">Main content</th><th scope="col">Jumps</th><th scope="col">Tap response</th><th scope="col">Server</th></tr></thead>
      <tbody>${d.pages.map(p => `<tr><th scope="row">${esc(pname(p.page))}</th><td>${p.visits}</td>${rvCell('lcp', p.lcp)}${rvCell('cls', p.cls)}${rvCell('inp', p.inp)}${rvCell('ttfb', p.ttfb)}</tr>`).join('')}</tbody></table></div>`;
  }
  $('rv-days').addEventListener('change', loadVitals); $('rv-dev').addEventListener('change', loadVitals);
  // ---------- Clip manager: swap the home page clips ----------
  const cmDraw = d => {
    const by = Object.fromEntries((d.slots || []).map(x => [x.slot, x]));
    $('cm-list').innerHTML = Array.from({ length: 8 }, (_, i) => {
      const n = i + 1, up = by[n], poster = up ? (up.poster || '') : `/assets/clips/clip-0${n}-poster.webp?v=2`;
      return `<li class="dash-cm">
        <div class="dash-cm-thumb">${poster ? `<img src="${esc(poster)}" alt="" width="72" height="128" loading="lazy">` : '<span>No poster</span>'}</div>
        <div class="dash-cm-main"><p class="dash-cm-name">Clip ${n} <span class="dash-meta">${up ? `Uploaded ${esc(new Date(up.at).toLocaleDateString())}` : 'Original'}</span></p>
          ${up ? `<label class="dash-sr" for="cm-l-${n}">Note for clip ${n}</label><input id="cm-l-${n}" data-cmlabel="${n}" maxlength="80" value="${esc(up.label || '')}" placeholder="Note (only you see it)">` : ''}
          <label class="dash-cm-game">Game <span class="dash-meta">(shows it on that game&rsquo;s library page)</span><input data-cmgame="${n}" list="cm-games" maxlength="60" value="${esc((d.games || {})[String(n)] || '')}" placeholder="None"></label>
          <div class="dash-row-actions">
            <button type="button" class="dash-btn dash-small" data-cmpick="${n}" ${d.uploads ? '' : 'disabled'}>Replace clip ${n}</button><input type="file" accept="video/mp4,video/webm" data-cmfile="${n}" hidden>
            ${up ? `<button type="button" class="dash-btn dash-small" data-cmreset="${n}">Put back the original</button>` : ''}
          </div>
          <div class="dash-cm-bar" id="cm-bar-${n}" hidden><span></span></div>
        </div></li>`;
    }).join('');
    if (!d.uploads) $('cm-msg').textContent = 'Clip uploads need the file storage (R2) switched on.';
    // Suggest streamed game names for the Game boxes
    api('games').then(r => { const dl = $('cm-games'); if (dl && r.status === 200) dl.innerHTML = (r.data.games || []).filter(g => g.streams).map(g => `<option value="${esc(g.name)}">`).join(''); }).catch(() => {});
  };
  const loadClipSlots = () => api('clipslots').then(r => cmDraw(r.data)).catch(() => {});
  // A poster picture from the clip itself (1 second in), made in the browser
  const cmPoster = file => new Promise(ok => {
    const url = URL.createObjectURL(file), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const done = b => { URL.revokeObjectURL(url); ok(b); };
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 3); };
    v.onseeked = () => {
      const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(b => done(b), 'image/webp', 0.8); } catch { done(null); }
    };
    v.onerror = () => done(null);
    setTimeout(() => done(null), 15000);
  });
  $('cm-list').addEventListener('change', async e => {
    const f = e.target.closest('[data-cmfile]');
    if (f) {
      const n = f.dataset.cmfile, file = f.files[0]; if (!file) return;
      if (file.size > 95 * 1024 * 1024) { flash($('cm-msg'), 'That video is over 95 MB. Export it a little smaller.'); return; }
      if (!confirm(`Replace clip ${n} on the home page with “${file.name}”? Its reactions start over.`)) { f.value = ''; return; }
      const bar = $(`cm-bar-${n}`); bar.hidden = false; $('cm-msg').textContent = `Uploading clip ${n}…`;
      const poster = await cmPoster(file);
      const fd = new FormData(); fd.append('slot', n); fd.append('video', file); if (poster) fd.append('poster', poster, 'poster.webp');
      const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/admin/clipslots'); xhr.withCredentials = true;
      xhr.upload.onprogress = ev => { if (ev.lengthComputable) bar.firstElementChild.style.width = `${Math.round(ev.loaded / ev.total * 100)}%`; };
      xhr.onload = () => {
        if (xhr.status === 401) { location.reload(); return; }
        let d = {}; try { d = JSON.parse(xhr.responseText); } catch {}
        if (d.error) { bar.hidden = true; $('cm-msg').textContent = d.error; return; }
        cmDraw(d); flash($('cm-msg'), `Clip ${n} is live on the home page.`);
      };
      xhr.onerror = () => { bar.hidden = true; $('cm-msg').textContent = 'Upload failed. Check your connection and try again.'; };
      xhr.send(fd);
      return;
    }
    const l = e.target.closest('[data-cmlabel]');
    if (l) { const { data } = await api('clipslots', { slot: Number(l.dataset.cmlabel), action: 'label', label: l.value }); flash($('cm-msg'), data.error || 'Note saved.'); }
    const gm = e.target.closest('[data-cmgame]');
    if (gm) { const { data } = await api('clipslots', { slot: Number(gm.dataset.cmgame), action: 'game', game: gm.value }); flash($('cm-msg'), data.error || (gm.value.trim() ? `Clip ${gm.dataset.cmgame} is tagged ${gm.value.trim()}. It shows on that game’s page once the game has one.` : `Clip ${gm.dataset.cmgame} isn’t tied to a game now.`)); }
  });
  $('cm-list').addEventListener('click', async e => {
    const pick = e.target.closest('[data-cmpick]'); if (pick) { $('cm-list').querySelector(`[data-cmfile="${pick.dataset.cmpick}"]`)?.click(); return; }
    const b = e.target.closest('[data-cmreset]'); if (!b) return;
    if (!confirm(`Put the original clip ${b.dataset.cmreset} back on the home page? The uploaded one is deleted and reactions start over.`)) return;
    const { data } = await api('clipslots', { slot: Number(b.dataset.cmreset), action: 'reset' });
    if (data.error) flash($('cm-msg'), data.error); else { cmDraw(data); flash($('cm-msg'), 'Original clip is back.'); }
  });

  // ---------- Pluto's photo corner ----------
  const drawPluto = d => {
    const list = d.photos || [];
    $('pp-form').querySelector('button').disabled = !d.uploads;
    if (!d.uploads) $('pp-msg').textContent = 'Photo uploads need the file storage (R2) switched on. The starter photos still show.';
    $('pp-list').innerHTML = list.map((p, i) => `<li class="dash-pp${p.hidden ? ' is-hidden' : ''}"><img src="${esc(p.src)}" alt="" width="96" height="${Math.round(96 * (p.h || 1) / (p.w || 1))}" loading="lazy">
      <div class="dash-pp-main">${p.starter ? `<p class="dash-meta">Starter photo${p.hidden ? ' · hidden' : ''}</p><p>${esc(p.caption)}</p>` : `<label class="dash-sr" for="pp-c-${esc(p.id)}">Caption</label><input id="pp-c-${esc(p.id)}" data-ppcap="${esc(p.id)}" maxlength="80" value="${esc(p.caption)}" placeholder="Caption (optional)">`}
      <div class="dash-row-actions">${p.starter ? `<button type="button" class="dash-btn dash-small" data-pp="${esc(p.id)}" data-ppa="${p.hidden ? 'show' : 'hide'}">${p.hidden ? 'Show' : 'Hide'}</button>`
        : `<button type="button" class="dash-btn dash-small" data-pp="${esc(p.id)}" data-ppa="up" ${i === 0 ? 'disabled' : ''}>Up</button><button type="button" class="dash-btn dash-small" data-pp="${esc(p.id)}" data-ppa="down" ${list[i + 1]?.starter || i === list.length - 1 ? 'disabled' : ''}>Down</button><button type="button" class="dash-btn dash-small dash-danger" data-pp="${esc(p.id)}" data-ppa="remove">Remove</button>`}</div></div></li>`).join('');
  };
  const loadPluto = () => api('plutophotos').then(r => drawPluto(r.data)).catch(() => {});
  // Shrink to at most 1600px and re-save in the browser: the new file has no hidden photo data (EXIF, location)
  const cleanPhoto = file => new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      cv.toBlob(b => (b && b.type === 'image/webp' ? ok({ b, w, h }) : cv.toBlob(j => (j ? ok({ b: j, w, h }) : no()), 'image/jpeg', 0.85)), 'image/webp', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(); }; img.src = url;
  });
  $('pp-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = $('pp-file').files[0]; if (!f) { flash($('pp-msg'), 'Pick a photo first.'); return; }
    $('pp-msg').textContent = 'Cleaning and uploading…';
    try {
      const { b, w, h } = await cleanPhoto(f);
      const r = await fetch(`/api/admin/plutophotos?w=${w}&h=${h}&caption=${encodeURIComponent($('pp-cap').value.trim())}`, { method: 'POST', headers: { 'Content-Type': b.type }, body: b, credentials: 'same-origin' });
      if (r.status === 401) { location.reload(); return; }
      const d = await r.json().catch(() => ({}));
      if (d.error) { $('pp-msg').textContent = d.error; return; }
      $('pp-form').reset(); flash($('pp-msg'), 'Added. It’s on the diary page now.'); drawPluto(d);
    } catch { $('pp-msg').textContent = 'Couldn’t read that photo. Try a JPG or PNG.'; }
  });
  $('pp-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-ppa]'); if (!b) return;
    if (b.dataset.ppa === 'remove' && !confirm('Remove this photo from the site? This can’t be undone.')) return;
    const { data } = await api('plutophotos', { id: b.dataset.pp, action: b.dataset.ppa });
    if (data.error) flash($('pp-msg'), data.error); else drawPluto(data);
  });
  $('pp-list').addEventListener('change', async e => {
    const i = e.target.closest('[data-ppcap]'); if (!i) return;
    const { data } = await api('plutophotos', { id: i.dataset.ppcap, action: 'caption', caption: i.value });
    flash($('pp-msg'), data.error || 'Caption saved.');
  });
  loaders.site = async () => {
    loadDebut(); loadVitals(); loadPluto(); loadClipSlots();
    loadErrs(); loadCsp(); loadTrash(); loadLinks();
    const { data } = await api('site');
    const b = data.banner;
    $('b-text').value = b?.text || ''; $('b-link').value = b?.link || ''; $('b-until').value = toLocal(b?.until);
    $('banner-chip').className = `dash-chip ${b ? 'dash-chip-ok' : ''}`; $('banner-chip-text').textContent = b ? 'Showing' : 'Off';
    presets = data.presets || []; drawPresets(b);
    $('b-live').checked = data.liveBar !== false;
    const q = data.queue || [];
    $('b-queue').innerHTML = q.length ? `<h3 class="dash-h3">Coming up</h3><ul class="dash-list">${q.map(x => `
      <li class="dash-row"><div class="dash-row-main"><b>${esc(x.text)}</b> <span class="dash-meta">starts ${esc(when(new Date(x.from).toISOString()))}${x.until ? ` · ends ${esc(when(new Date(x.until).toISOString()))}` : ''}</span></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-danger" data-unq="${x.id}">Cancel</button></div></li>`).join('')}</ul>` : '';
    $('l-mode').innerHTML = `<option value="auto">Automatic (by date)</option><option value="off">No holiday looks</option>${data.seasons.map(k => `<option value="${k}">${esc(NAMES[k] || k)}</option>`).join('')}`;
    $('n-text').value = data.now?.text || ''; $('n-until').value = toLocal(data.now?.until);
    $('now-chip').className = `dash-chip ${data.now ? 'dash-chip-ok' : ''}`; $('now-chip-text').textContent = data.now ? 'Showing' : 'Off';
    const cmSet = data.commissionsSet || data.commissions;
    for (const k of ['voice', 'web', 'discord']) { $(`cm-${k}`).value = cmSet?.[k] || 'off'; $(`cm-${k}-note`).value = cmSet?.notes?.[k] || ''; }
    $('cap-web').value = data.capacitySet?.web || ''; $('cap-discord').value = data.capacitySet?.discord || '';
    $('cap-status').textContent = ['web', 'discord'].filter(k => data.capacity?.[k]).map(k => `${k === 'web' ? 'Websites' : 'Discord'}: ${data.capacity[k].used} of ${data.capacity[k].max} spots taken${data.capacity[k].full ? ' (showing as full)' : ''}`).join(' · ');
    const co = data.collabSet || { on: false, kinds: [], note: '' };
    $('co-on').checked = !!co.on; $('co-note').value = co.note || '';
    $('co-kinds').innerHTML = (data.collabKinds || []).map((k, i) => `<label><input type="checkbox" value="${esc(k)}" id="co-k${i}"${co.kinds.includes(k) ? ' checked' : ''}> ${esc(k)}</label>`).join('');
    $('co-chip').className = `dash-chip ${co.on ? 'dash-chip-ok' : ''}`; $('co-chip-text').textContent = co.on ? 'Showing' : 'Off';
    coTaken = new Set(co.taken || []);
    $('co-nights').innerHTML = CO_DAYS.map(([k, l]) => `<label><input type="checkbox" value="${k}"${(co.nights || []).includes(k) ? ' checked' : ''}> ${l}</label>`).join('');
    $('co-time').value = co.time || ''; drawCoTaken();
    $('l-mode').value = data.look?.mode || 'auto'; $('l-until').value = toLocal(data.look?.until);
    updatePreview();
    const m = (await api('maintenance')).data.maintenance || {};
    shopOn = !!m.on; $('s-note').value = m.note || ''; $('s-until').value = toLocal(m.until);
    $('shop-chip').className = `dash-chip ${shopOn ? 'dash-chip-warn' : ''}`; $('shop-chip-text').textContent = shopOn ? 'Site is closed' : 'Off';
    $('s-go').textContent = shopOn ? 'Turn off (reopen site)' : 'Turn on';
  };
  let shopOn = false;
  $('shop-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!shopOn && !confirm('Close the public site? Visitors will see the "back soon" page until you turn this off.')) return;
    const { data } = await api('maintenance', { on: !shopOn, note: $('s-note').value, until: fromLocal($('s-until').value) });
    flash($('shop-msg'), data.error || (data.maintenance?.on ? 'Site is closed for maintenance.' : 'Site is open again.')); loaders.site();
  });
  // One-tap banners
  let presets = [], editPresets = false;
  function drawPresets(current) {
    $('b-presets').innerHTML = presets.map((p, i) => `<div class="dash-preset${current && current.text === p.text ? ' is-on' : ''}">
      <button type="button" class="dash-btn" data-preset="${i}">${esc(p.text)}<small>${p.hours ? `clears after ${p.hours < 48 ? `${p.hours}h` : `${Math.round(p.hours / 24)} days`}` : 'stays until you turn it off'}</small></button>
      ${editPresets ? `<button type="button" class="dash-btn dash-small dash-danger" data-preset-del="${i}" aria-label="Delete this one-tap banner">Delete</button>` : ''}</div>`).join('')
      + `<button type="button" class="dash-btn dash-small" id="b-edit-presets">${editPresets ? 'Done' : 'Edit one-taps'}</button>`;
  }
  $('b-presets').addEventListener('click', async e => {
    if (e.target.closest('#b-edit-presets')) { editPresets = !editPresets; return drawPresets(null); }
    const del = e.target.closest('[data-preset-del]');
    if (del && !confirm('Delete this one-tap banner?')) return;
    if (del) { presets.splice(Number(del.dataset.presetDel), 1); await api('site', { what: 'presets', presets }); return loaders.site(); }
    const b = e.target.closest('[data-preset]'); if (!b) return;
    const p = presets[Number(b.dataset.preset)];
    const { data } = await api('site', { what: 'banner', text: p.text, link: p.link, until: p.hours ? Date.now() + p.hours * 3600000 : null });
    flash($('banner-msg'), data.error || 'Banner is up on every page.'); loaders.site();
  });
  $('b-save-preset').addEventListener('click', async () => {
    const t = $('b-text').value.trim(); if (!t) return flash($('banner-msg'), 'Type a message first.');
    const until = fromLocal($('b-until').value), hours = until && until > Date.now() ? Math.round((until - Date.now()) / 3600000) : 0;
    const { data } = await api('site', { what: 'presets', presets: [...presets, { text: t, link: $('b-link').value, hours }] });
    flash($('banner-msg'), data.error || 'Saved as a one-tap banner.'); loaders.site();
  });
  const updatePreview = () => { const m = $('l-mode').value; $('l-preview').href = m === 'auto' ? '/' : `/?season=${encodeURIComponent(m)}`; };
  $('l-mode').addEventListener('change', updatePreview);
  $('banner-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!$('b-text').value.trim()) return flash($('banner-msg'), 'Type a message first.');
    const from = fromLocal($('b-from').value);
    if (from && from > Date.now() + 60000) {
      const { data } = await api('site', { what: 'schedule', text: $('b-text').value, link: $('b-link').value, from, until: fromLocal($('b-until').value) });
      flash($('banner-msg'), data.error || `Scheduled. It switches on ${when(new Date(from).toISOString())}.`);
      if (!data.error) { $('b-from').value = ''; } return loaders.site();
    }
    const { data } = await api('site', { what: 'banner', text: $('b-text').value, link: $('b-link').value, until: fromLocal($('b-until').value) });
    flash($('banner-msg'), data.error || 'Banner is showing on every page.'); $('b-from').value = ''; loaders.site();
  });
  $('b-live').addEventListener('change', async () => {
    await api('site', { what: 'livebar', on: $('b-live').checked });
    flash($('banner-msg'), $('b-live').checked ? 'The Live now strip is on.' : 'The Live now strip is off.');
  });
  $('b-queue').addEventListener('click', async e => {
    const b = e.target.closest('[data-unq]'); if (!b || !confirm('Cancel this scheduled banner?')) return;
    await api('site', { what: 'unschedule', id: Number(b.dataset.unq) }); loaders.site();
  });
  $('b-clear').addEventListener('click', async () => { await api('site', { what: 'banner', text: '' }); flash($('banner-msg'), 'Banner is off.'); loaders.site(); });
  $('now-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (!$('n-text').value.trim()) return flash($('now-msg'), 'Type something first, or use Clear.');
    const { data } = await api('site', { what: 'now', text: $('n-text').value, until: fromLocal($('n-until').value) });
    flash($('now-msg'), data.error || 'Saved. It shows on the home page now.'); loaders.site();
  });
  $('n-clear').addEventListener('click', async () => { await api('site', { what: 'now', text: '' }); flash($('now-msg'), 'Cleared.'); loaders.site(); });
  $('comm-form').addEventListener('submit', async e => {
    e.preventDefault();
    await api('site', { what: 'capacity', web: $('cap-web').value, discord: $('cap-discord').value });
    const { data } = await api('site', { what: 'commissions', voice: $('cm-voice').value, web: $('cm-web').value, discord: $('cm-discord').value,
      notes: { voice: $('cm-voice-note').value, web: $('cm-web-note').value, discord: $('cm-discord-note').value } });
    flash($('comm-msg'), data.error || 'Saved. It shows on the Voice and Work pages now.'); loaders.site();
  });
  $('co-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('site', { what: 'collab', on: $('co-on').checked, note: $('co-note').value, kinds: [...document.querySelectorAll('#co-kinds input:checked')].map(x => x.value), nights: coNights(), time: $('co-time').value, taken: [...coTaken] });
    flash($('co-msg'), data.error || (data.collab?.on ? 'Saved. It shows on the press kit page now.' : 'Saved. The collab card is hidden.')); loaders.site();
  });
  $('look-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('site', { what: 'look', mode: $('l-mode').value, until: fromLocal($('l-until').value) });
    flash($('look-msg'), data.error || ($('l-mode').value === 'auto' ? 'Back to automatic.' : 'Saved. Visitors see it on their next page load.')); loaders.site();
  });


  // ---------- Stream overlays ----------
  const OVERLAYS = [['deaths', 'Death counter', '420 \u00d7 200', 'Shows the game and count from the Streams tab. Hidden when no run is going.'], ['cat', 'The ship\u2019s cat', '1920 \u00d7 340', 'Walks along the bottom, naps, and reads today\u2019s diary page when it starts and every 40 minutes. Hops when a Ko-fi tip lands. Put it at the bottom of your scene.'], ['goal', 'Ko-fi goal bar', '700 \u00d7 220', 'Hidden while no goal is on. Pops when a tip lands.'], ['log', 'Ship\u2019s Log messages', '700 \u00d7 150', 'Cycles through the newest five entries.'], ['arcade', 'Arcade top 5 this week', '420 \u00d7 330', 'Switches between Bounty Run and Launch Control.'], ['tips', 'Ko-fi tip alerts', '800 \u00d7 260', 'See-through until a tip or membership lands, then pops for 8 seconds. Amount only, never names. Preview shows a test $5 tip.'], ['ghost', 'Ghost guessing (Phasmophobia)', '440 \u00d7 130', 'Put it in the top-left corner of your game scene. It\u2019s hidden until you start guessing on the ghost logger, shows chat\u2019s top guesses with a countdown, shrinks to one line when guesses lock, and shows the answer for 10 seconds after you save the round. Preview shows a sample.'], ['previously', '\u201cPreviously on\u201d slideshow', '1920 \u00d7 1080', 'For your starting-soon scene. Recaps your last stream with only the slides that fit it (what you played, Pluto\u2019s diary, time on air and new crew, the Your Choice winner, ghost hunts if there were any) and what\u2019s up next. Add &secs=12 for slower slides. Preview shows a sample.'], ['credits', 'End-of-stream credits', '1920 \u00d7 1080', 'Add it as a browser layer in your ending scene. It quietly collects tonight\u2019s chatters, raiders, subs and cheers while your streaming app is open. Switch to the ending scene and tap Roll credits (here, from your phone or laptop). Preview shows sample names (click to replay).']];
  $('ovl-list').innerHTML = OVERLAYS.map(([k, name, size, note]) => `<li class="dash-row"><div class="dash-row-main"><b>${name}</b> <span class="dash-meta">${size}</span><p>${note}</p><code class="dash-code">${location.origin}/overlay/?w=${k}</code></div>
    <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-ovl="${k}">Copy link</button><a class="dash-btn dash-small" href="/overlay/?w=${k}&bg=1${['tips', 'credits', 'ghost', 'previously'].includes(k) ? '&test=1' : ''}" target="_blank" rel="noopener">Preview</a>${k === 'credits' ? '<button type="button" class="dash-btn dash-small dash-primary" data-ovl-roll>Roll credits</button>' : ''}</div></li>`).join('');
  // Streaming streak
  function drawStreak(d) {
    $('sk-cur').textContent = d.current; $('sk-best').textContent = d.best; $('sk-public').checked = d.public;
    $('sk-week').textContent = d.streamedThisWeek ? 'You’ve streamed this week. The streak is safe until next Monday.'
      : d.current ? `No stream yet this week. Stream by Sunday night to make it ${d.current + 1} weeks.` : 'Stream once this week to start a streak. A week runs Monday to Sunday.';
  }
  async function loadStreak() { const { status, data } = await api('streak'); if (status === 200) drawStreak(data); }
  $('sk-public').addEventListener('change', async e => { const { status, data } = await api('streak', { public: e.target.checked }); if (status === 200) { drawStreak(data); flash($('sk-msg'), data.public ? (data.current >= 2 ? 'It’s on the home page now.' : 'It shows on the home page once you reach 2 weeks.') : 'Hidden from the site.'); } });

  // Collab planner. Friends' links are only shown when made; this browser keeps a copy so they can be copied again later.
  let cp = null;
  const cpLinks = (() => { try { return JSON.parse(localStorage.getItem('dm-collab-links') || '{}') || {}; } catch { return {}; } })();
  const cpKeep = () => { try { localStorage.setItem('dm-collab-links', JSON.stringify(cpLinks)); } catch {} };
  const cpUrl = t => `https://denizen-dismeigh.com/plan/?k=${t}`;
  const cpWhen = n => new Date(`${n.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) + ' ' + new Date(`2000-01-01T${n.time}:00Z`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).replace(':00', '');
  const cpNightRow = (d = '', t = '20:00') => `<div class="cp-night"><input type="date" value="${esc(d)}" aria-label="Date"><input type="time" value="${esc(t)}" step="900" aria-label="Start time"><button type="button" class="dash-btn dash-small" data-cp-rm aria-label="Remove this night">&times;</button></div>`;
  function drawPlans() {
    const plans = cp?.plans || [];
    $('cp-body').innerHTML = plans.length ? plans.map(p => {
      const score = n => p.people.reduce((s, x) => s + ({ yes: 2, maybe: 1 }[x.answers[`${n.date} ${n.time}`]] || 0), 0);
      const best = Math.max(0, ...p.nights.map(score)), answered = p.people.filter(x => x.updated).length;
      const cell = a => ({ yes: '<span class="cp-y" title="Yes">&#10003;</span>', maybe: '<span class="cp-m" title="Maybe">~</span>', no: '<span class="cp-n" title="No">&#10007;</span>' }[a] || '<span class="cp-q" title="No answer yet">&middot;</span>');
      const links = cpLinks[p.id] || {};
      return `<article class="cp-plan"><p class="tot-row-h"><b>${esc(p.title)}</b> <span class="dash-chip tot-chip">${p.decided ? `Locked in: ${esc(cpWhen(p.decided))}` : `${answered} of ${p.people.length} answered`}</span></p>
        <div class="cp-wrap"><table class="cp-grid"><thead><tr><th scope="col">Night (ET)</th>${p.people.map(x => `<th scope="col">${esc(x.name)}</th>`).join('')}<th scope="col"><span class="rm-sr">Pick</span></th></tr></thead><tbody>
        ${p.nights.map(n => { const sc = score(n), pick = p.decided && p.decided.date === n.date && p.decided.time === n.time; return `<tr class="${pick ? 'is-picked' : sc && sc === best ? 'is-best' : ''}"><th scope="row">${esc(cpWhen(n))}${sc && sc === best && !p.decided ? ' <span class="cp-best">best</span>' : ''}</th>${p.people.map(x => `<td>${cell(x.answers[`${n.date} ${n.time}`])}</td>`).join('')}<td>${pick ? '' : `<button type="button" class="dash-btn dash-small" data-cp="decide" data-id="${p.id}" data-date="${esc(n.date)}" data-time="${esc(n.time)}">Pick</button>`}</td></tr>`; }).join('')}
        </tbody></table></div>
        ${p.people.filter(x => x.note).map(x => `<p class="dash-meta"><b>${esc(x.name)}:</b> &ldquo;${esc(x.note)}&rdquo;</p>`).join('')}
        <ul class="cp-people">${p.people.map(x => `<li><span>${esc(x.name)}</span>${links[x.id] ? `<button type="button" class="dash-btn dash-small" data-cp-copy="${esc(links[x.id])}" data-name="${esc(x.name)}" data-title="${esc(p.title)}">Copy invite</button>` : ''}<button type="button" class="dash-btn dash-small" data-cp="relink" data-person="${x.id}" data-plan="${p.id}">${links[x.id] ? 'New link' : 'Make a link'}</button></li>`).join('')}</ul>
        <div class="dash-actions">${p.decided ? `<button type="button" class="dash-btn dash-small" data-cp="undecide" data-id="${p.id}">Unpick the night</button>` : ''}<button type="button" class="dash-btn dash-small" data-cp="delete" data-id="${p.id}">Delete plan</button></div></article>`;
    }).join('') : '<p class="dash-note">No collab plans right now.</p>';
  }
  async function loadPlans() { const { status, data } = await api('collabplan'); if (status === 200) { cp = data; drawPlans(); } }
  function keepLinks(d) { if (!d.links) return; const plan = d.plan, people = (d.plans || []).find(x => x.id === plan)?.people || []; cpLinks[plan] = cpLinks[plan] || {}; for (const l of d.links) { const person = people.filter(x => x.name === l.name).at(-1); if (person) cpLinks[plan][person.id] = cpUrl(l.token); } for (const k of Object.keys(cpLinks)) if (!(d.plans || []).some(x => String(x.id) === k)) delete cpLinks[k]; cpKeep(); }
  async function cpAct(body, done) {
    const { status, data } = await api('collabplan', body);
    if (status !== 200) { flash($('cp-msg'), data.error || 'Couldn’t save.'); return null; }
    cp = data; keepLinks(data); drawPlans(); if (done) flash($('cp-msg'), done); return data;
  }
  $('cp-nights').innerHTML = cpNightRow();
  $('cp-add-night').addEventListener('click', () => { const last = [...$('cp-nights').querySelectorAll('.cp-night')].at(-1); $('cp-nights').insertAdjacentHTML('beforeend', cpNightRow('', last?.querySelectorAll('input')[1].value || '20:00')); });
  $('cp-nights').addEventListener('click', e => { if (e.target.closest('[data-cp-rm]') && $('cp-nights').children.length > 1) e.target.closest('.cp-night').remove(); });
  $('cp-new').addEventListener('toggle', async () => {
    if (!$('cp-new').open || $('cp-crew').dataset.done) return;
    const crew = await fetch('/api/content/crew').then(r => r.json()).then(x => (x.crew || []).map(c => String(c.name || '').slice(0, 30)).filter(Boolean)).catch(() => []);
    $('cp-crew').innerHTML = crew.map(n => `<button type="button" class="gl-c" data-c="${esc(n)}" aria-pressed="false">${esc(n)}</button>`).join(''); $('cp-crew').dataset.done = '1';
  });
  $('cp-crew').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); });
  $('cp-form').addEventListener('submit', async e => {
    e.preventDefault();
    const nights = [...$('cp-nights').querySelectorAll('.cp-night')].map(r => { const [d, t] = r.querySelectorAll('input'); return { date: d.value, time: t.value }; }).filter(n => n.date && n.time);
    const people = [...$('cp-crew').querySelectorAll('[aria-pressed="true"]')].map(b => b.dataset.c).concat($('cp-others').value.split(',').map(x => x.trim()).filter(Boolean));
    const d = await cpAct({ action: 'create', title: $('cp-title').value, note: $('cp-note').value, minutes: Number($('cp-min').value), nights, people, showAll: $('cp-showall').checked }, 'Plan made. Copy each friend’s invite below and send it to them.');
    if (d) { $('cp-form').reset(); $('cp-nights').innerHTML = cpNightRow(); $('cp-crew').querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', 'false')); $('cp-new').open = false; }
  });
  $('cp-reload').addEventListener('click', loadPlans);
  $('cp-body').addEventListener('click', async e => {
    const c = e.target.closest('[data-cp-copy]');
    if (c) { const msg = `Hey ${c.dataset.name}! Want to collab on stream? Pick the nights that work for you for "${c.dataset.title}": ${c.dataset.cpCopy}\n(This link is just for you.)`; try { await navigator.clipboard.writeText(msg); flash($('cp-msg'), `Invite for ${c.dataset.name} copied. Send it to them privately.`); } catch { flash($('cp-msg'), c.dataset.cpCopy); } return; }
    const b = e.target.closest('[data-cp]'); if (!b) return;
    const a = b.dataset.cp;
    if (a === 'decide') { const sched = confirm(`Pick ${cpWhen({ date: b.dataset.date, time: b.dataset.time })}?\n\nOK also adds it to your stream schedule. Cancel to stop.`); if (!sched) return; const d = await cpAct({ action: 'decide', id: Number(b.dataset.id), date: b.dataset.date, time: b.dataset.time, schedule: true }); if (d) flash($('cp-msg'), d.scheduled?.ok ? 'Locked in and added to your schedule. Friends see it on their links.' : `Locked in, but it couldn’t be added to the schedule: ${d.scheduled?.error || ''}`); return; }
    if (a === 'relink' && !confirm('Make a new link for this friend? Any link they already have stops working.')) return;
    if (a === 'delete' && !confirm('Delete this plan and everyone’s answers?')) return;
    await cpAct(a === 'relink' ? { action: 'relink', person: Number(b.dataset.person) } : { action: a, id: Number(b.dataset.id) }, { relink: 'New link made. Copy the invite.', delete: 'Deleted.', undecide: 'Unpicked.' }[a]);
  });

  // Weekly Discord digest
  const dgCount = () => { $('dg-count').textContent = `(${$('dg-text').value.length} / 2,000 characters)`; };
  $('dg-make').addEventListener('click', async () => {
    const { status, data } = await api('digest');
    if (status !== 200) return flash($('dg-msg'), 'Couldn’t write it. Try again?');
    $('dg-text').value = data.text; $('dg-out').hidden = false; dgCount(); $('dg-text').focus();
  });
  $('dg-text').addEventListener('input', dgCount);
  $('dg-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('dg-text').value); flash($('dg-msg'), 'Copied. Paste it in the Discord.'); }
    catch { $('dg-text').select(); flash($('dg-msg'), 'Press and hold (or Ctrl+C) to copy the selected text.'); }
  });
  // Stream recap (one stream, for Discord)
  const rpCount = () => { $('recap-count').textContent = `(${$('recap-text').value.length} / 2,000 characters)`; };
  const rpDays = list => {
    const cur = $('recap-day').value, nice = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    $('recap-day').innerHTML = `<option value="">The latest one</option>${(list || []).map(d => `<option value="${esc(d)}">${esc(nice(d))}</option>`).join('')}`;
    $('recap-day').value = cur;
  };
  $('recap-make').addEventListener('click', async () => {
    const d = $('recap-day').value, { status, data } = await api(`recap${d ? `?day=${encodeURIComponent(d)}` : ''}`);
    if (status !== 200) return flash($('recap-msg'), 'Couldn’t write it. Try again?');
    rpDays(data.days);
    if (!data.text) return flash($('recap-msg'), 'No streams yet to recap.');
    $('recap-text').value = data.text; $('recap-out').hidden = false; rpCount(); $('recap-text').focus();
  });
  $('recap-text').addEventListener('input', rpCount);
  $('recap-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('recap-text').value); flash($('recap-msg'), 'Copied. Paste it in the Discord.'); }
    catch { $('recap-text').select(); flash($('recap-msg'), 'Press and hold (or Ctrl+C) to copy the selected text.'); }
  });
  $('ovl-list').addEventListener('click', async e => {
    if (e.target.closest('[data-ovl-roll]')) { const { status } = await api('credits', {}); return flash($('ovl-msg'), status === 200 ? 'Rolling! The credits start within a few seconds.' : 'Couldn\u2019t reach the site. Try again?'); }
    const b = e.target.closest('[data-ovl]'); if (!b) return;
    try { await navigator.clipboard.writeText(`${location.origin}/overlay/?w=${b.dataset.ovl}`); flash($('ovl-msg'), 'Copied. Paste it into an OBS Browser source.'); } catch { flash($('ovl-msg'), 'Couldn\u2019t copy. Press and hold the link to copy it.'); }
  });

  // ---------- Business card QR ----------
  // Everything is drawn in the browser. The link is built only from the fixed page list, never from typed text.
  const QR_PAGES = ['/', '/work/', '/voice/'];
  const qrUrl = () => { const pg = QR_PAGES.includes($('qr-page').value) ? $('qr-page').value : '/'; return `https://denizen-dismeigh.com${pg}${$('qr-count').checked ? '?src=card' : ''}`; };
  const qrPrefs = () => { try { return JSON.parse(localStorage.getItem('dm-qr') || '{}'); } catch { return {}; } };
  (p => { if (QR_PAGES.includes(p.page)) $('qr-page').value = p.page; if (typeof p.count === 'boolean') $('qr-count').checked = p.count; if (typeof p.l1 === 'string') $('qr-line1').value = p.l1.slice(0, 40); if (typeof p.l2 === 'string') $('qr-line2').value = p.l2.slice(0, 40); })(qrPrefs());
  const qrDraw = () => {
    const url = qrUrl();
    $('qr-url').textContent = url;
    $('qr-box').innerHTML = window.dismeighQrSvg ? window.dismeighQrSvg(url, 'H', 'QR code that opens denizen-dismeigh.com') : '';
    try { localStorage.setItem('dm-qr', JSON.stringify({ page: $('qr-page').value, count: $('qr-count').checked, l1: $('qr-line1').value, l2: $('qr-line2').value })); } catch {}
  };
  $('qr-form').addEventListener('input', qrDraw); $('qr-form').addEventListener('change', qrDraw); $('qr-form').addEventListener('submit', e => e.preventDefault());
  qrDraw();
  const qrPaint = (ctx, x, y, size) => {
    const m = window.dismeighQrMatrix(qrUrl(), 'H'), q = 4, cell = size / (m.n + q * 2);
    ctx.fillStyle = '#fff'; ctx.fillRect(x, y, size, size); ctx.fillStyle = '#000';
    for (let r = 0; r < m.n; r++) for (let c = 0; c < m.n; c++) if (m.dark(r, c)) ctx.fillRect(Math.floor(x + (c + q) * cell), Math.floor(y + (r + q) * cell), Math.ceil(cell), Math.ceil(cell));
  };
  const qrSave = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const qrCanvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; };
  const qrDone = (cv, name) => cv.toBlob(b => { if (b) { qrSave(b, name); flash($('qr-msg'), 'Downloaded.'); } else flash($('qr-msg'), 'Couldn’t make the image. Try another browser.'); }, 'image/png');
  $('qr-png').addEventListener('click', () => { if (!window.dismeighQrMatrix) return; const [cv, ctx] = qrCanvas(1200, 1200); qrPaint(ctx, 0, 0, 1200); qrDone(cv, 'dismeigh-qr.png'); });
  $('qr-svg').addEventListener('click', () => { if (!window.dismeighQrSvg) return; qrSave(new Blob([window.dismeighQrSvg(qrUrl(), 'H', 'QR code that opens denizen-dismeigh.com')], { type: 'image/svg+xml' }), 'dismeigh-qr.svg'); flash($('qr-msg'), 'Downloaded.'); });
  $('qr-card').addEventListener('click', async () => {
    if (!window.dismeighQrMatrix) return;
    try { await Promise.all([document.fonts.load('80px Anton'), document.fonts.load('32px "Work Sans"'), document.fonts.load('600 32px "Work Sans"')]); } catch {}
    const W = 1050, H = 600, [cv, ctx] = qrCanvas(W, H), fit = (t, max, font) => { ctx.font = font; let s = String(t); while (s && ctx.measureText(s).width > max) s = s.slice(0, -1); return s; };
    ctx.fillStyle = '#141414'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e0a526'; ctx.fillRect(0, 0, 18, H);
    qrPaint(ctx, W - 440 - 50, 80, 440);
    const tx = 64, max = W - 440 - 50 - tx - 30;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#e0a526'; ctx.fillText(fit('DISMEIGH', max, '84px Anton, Impact, sans-serif'), tx, 225);
    ctx.fillStyle = '#eeeeee'; ctx.fillText(fit($('qr-line1').value, max, '30px "Work Sans", sans-serif'), tx, 290);
    ctx.fillText(fit($('qr-line2').value, max, '30px "Work Sans", sans-serif'), tx, 336);
    ctx.fillStyle = '#4fb3a9'; ctx.fillText(fit('denizen-dismeigh.com', max, '600 30px "Work Sans", sans-serif'), tx, 450);
    ctx.fillStyle = '#9a9a9a'; ctx.fillText(fit('Scan to visit →', max, '24px "Work Sans", sans-serif'), tx, 494);
    qrDone(cv, 'dismeigh-business-card.png');
  });

  // ---------- Backup and restore ----------
  const saveFile = (obj, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  // Automatic weekly backups: list, download, use one for a restore, or make one now
  let abkPicked = null;
  const drawAbk = d => {
    $('abk-where').innerHTML = d.store === 'kv'
      ? `Kept in separate Cloudflare storage, so they survive even if the database is damaged. The newest 8 are kept.${d.last ? ` Last one: ${esc(when(d.last))}.` : ''}`
      : `Kept inside the site's database (newest 8). That covers mistakes and bad restores. For extra safety, add a KV namespace named BACKUPS in Cloudflare (see Help).${d.last ? ` Last one: ${esc(when(d.last))}.` : ''}`;
    $('abk-body').innerHTML = (d.backups || []).length ? `<ul class="dash-list">${d.backups.map(b => `<li class="dash-row"><div class="dash-row-main"><b>${esc(new Date(b.at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}</b> <span class="dash-meta">${Math.max(1, Math.round(b.size / 1024))} KB</span></div>
      <div class="dash-row-actions"><a class="dash-btn dash-small" href="/api/admin/autobackup?id=${encodeURIComponent(b.id)}" download>Download</a><button type="button" class="dash-btn dash-small" data-abk="${esc(b.id)}">Restore from this</button></div></li>`).join('')}</ul>`
      : '<p class="dash-note">None yet. The first one is made automatically within a day or so, or tap Back up now.</p>';
  };
  const loadAbk = async () => { const { status, data } = await api('autobackup'); if (status === 200) drawAbk(data); };
  $('abk-now').addEventListener('click', async () => {
    $('abk-now').disabled = true;
    const { status, data } = await api('autobackup', { action: 'now' });
    $('abk-now').disabled = false;
    if (status !== 200) return flash($('abk-msg'), data.error || 'Couldn\u2019t make a backup.');
    drawAbk(data); flash($('abk-msg'), 'Backed up.', true);
  });
  $('abk-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-abk]'); if (!b) return;
    const r = await fetch(`/api/admin/autobackup?id=${encodeURIComponent(b.dataset.abk)}`, { credentials: 'same-origin' });
    if (!r.ok) return flash($('abk-msg'), 'Couldn\u2019t load that backup.');
    abkPicked = await r.json(); $('bk-file').value = '';
    flash($('bk-msg'), `Using the automatic backup from ${when(abkPicked.at)}. Pick the parts below, then tap Restore.`, true);
    $('bk-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('bk-file').addEventListener('change', () => { abkPicked = null; });
  $('bk-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = $('bk-file').files[0]; if (!f && !abkPicked) return flash($('bk-msg'), 'Pick a backup file first.');
    let backup = abkPicked; if (f) { try { backup = JSON.parse(await f.text()); } catch { return flash($('bk-msg'), 'That file couldn\u2019t be read.'); } }
    if (backup?.app !== 'dismeigh-dashboard-backup') return flash($('bk-msg'), 'That isn\u2019t a dashboard backup file.');
    const only = [...document.querySelectorAll('#bk-only input:checked')].map(i => i.value);
    if (!only.length) return flash($('bk-msg'), 'Pick at least one part to restore.');
    if (!confirm(`Restore from the backup made ${when(backup.at)}? The parts you picked get replaced (the Ship\u2019s Log only gets missing entries added).`)) return;
    const { data } = await api('backup', { backup, only });
    flash($('bk-msg'), data.error || `Restored: ${data.done.join(', ')}.`); $('bk-file').value = ''; abkPicked = null;
  });
  $('bk-before').addEventListener('click', async () => {
    const { status, data } = await api('backup', { action: 'before' });
    if (status !== 200) return flash($('bk-msg'), data.error || 'Couldn\u2019t get it.');
    saveFile(data, 'dismeigh-backup-before-restore.json');
  });

  // ---------- Clients: quote requests + job board ----------
  const STAGE = { quote: 'Quote', booked: 'Booked', deposit: 'Deposit paid', progress: 'In progress', done: 'Done' };
  let board = { requests: [], jobs: [], services: [] }, rqView = 'open', jbView = 'active', editingJob = null;
  const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  function drawRequests() {
    const list = board.requests.filter(r => (rqView === 'archived' ? r.status === 'archived' : r.status !== 'archived'));
    const n = board.requests.filter(r => r.status === 'new').length;
    $('cl-new').hidden = !n; $('cl-new').textContent = n;
    $('rq-body').innerHTML = list.length ? `<ul class="dash-list">${list.map(r => `
      <li class="dash-row dash-req${r.status === 'new' ? ' is-new' : ''}" data-focus="rq-${r.id}"><div class="dash-row-main">
        <b>${esc(r.name)}</b> <span class="dash-meta">${esc(r.service)} · ${esc(when(r.at))}${r.status === 'new' ? ' · <span class="dash-new">New</span>' : r.status === 'replied' ? ' · replied' : ''}</span>
        <p class="dash-req-meta">${esc(r.contact)} · Budget: ${esc(r.budget || 'not given')} · ${esc(r.timeline || '')}</p>
        ${r.referred_by ? `<p class="dash-req-ref">Referred by ${esc(r.referred_by)}</p>` : ''}
        <p class="dash-note-text">${esc(r.message)}</p>
        ${r.links.length ? `<p class="dash-req-links">${r.links.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow">${esc(u.replace(/^https:\/\//, ''))}</a>`).join(' ')}</p>` : ''}
        <span class="dash-meta">${r.keep ? 'Kept' : `Deletes ${esc(when(r.expires))}`}</span></div>
        <div class="dash-row-actions">
          ${isEmail(r.contact) ? `<a class="dash-btn dash-small" href="mailto:${esc(r.contact)}?subject=${encodeURIComponent(`Your ${r.service} quote`)}">Email</a>` : ''}
          ${r.status === 'new' ? `<button type="button" class="dash-btn dash-small" data-rq-act="replied" data-id="${r.id}">Mark replied</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-primary" data-rq-act="job" data-id="${r.id}">Make it a job</button>
          <button type="button" class="dash-btn dash-small" data-rq-act="${r.keep ? 'unkeep' : 'keep'}" data-id="${r.id}">${r.keep ? 'Don\u2019t keep' : 'Keep'}</button>
          ${r.status !== 'archived' ? `<button type="button" class="dash-btn dash-small" data-rq-act="archive" data-id="${r.id}">Archive</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-danger" data-rq-act="delete" data-id="${r.id}">Delete</button>
        </div></li>`).join('')}</ul>` : `<p class="dash-note">${rqView === 'archived' ? 'Nothing archived.' : 'No requests right now.'}</p>`;
  }
  const jobForm = (j = {}) => `<form class="dash-job-form" data-job-form="${j.id || ''}">
    <div class="dash-two"><div><label for="jf-client">Client</label><input id="jf-client" maxlength="80" value="${esc(j.client || '')}" required></div>
      <div><label for="jf-contact">Contact</label><input id="jf-contact" maxlength="120" value="${esc(j.contact || '')}"></div></div>
    <div class="dash-two"><div><label for="jf-service">Service</label><input id="jf-service" maxlength="60" list="jf-services" value="${esc(j.service || '')}"><datalist id="jf-services">${(board.services || []).map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
      <div><label for="jf-price">Price</label><input id="jf-price" maxlength="40" placeholder="$300" value="${esc(j.price || '')}"></div></div>
    <div class="dash-two"><div><label for="jf-stage">Stage</label><select id="jf-stage">${Object.entries(STAGE).map(([k, v]) => `<option value="${k}"${(j.stage || 'quote') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      <div><label for="jf-due">Due</label><input id="jf-due" type="date" value="${esc(j.due || '')}"></div></div>
    <label for="jf-notes">Notes</label><textarea id="jf-notes" rows="4" maxlength="3000">${esc(j.notes || '')}</textarea>
    <div class="dash-actions"><button type="submit" class="dash-btn dash-primary">Save job</button><button type="button" class="dash-btn" data-job-cancel>Cancel</button></div></form>`;
  const money = c => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const paidFor = id => (board.payments || []).filter(p => p.job_id === id).reduce((s, p) => s + p.amount_cents, 0);
  let openMore = null;
  const invRow = (i = {}) => `<div class="dash-inv-row"><label class="sr-only">Line</label><input data-inv="desc" maxlength="120" placeholder="Discord server setup" value="${esc(i.desc || '')}"><label class="sr-only">Amount</label><input data-inv="amount" inputmode="decimal" placeholder="50" value="${i.cents ? (i.cents / 100).toFixed(2) : ''}"><button type="button" class="dash-btn dash-small dash-danger" data-inv-del>Remove</button></div>`;
  function jobTools(j) {
    const inv = j.invoice || {}, today = new Date().toISOString().slice(0, 10);
    const pays = (board.payments || []).filter(p => p.job_id === j.id);
    const ag = j.agreement || {};
    const sv = (board.services || []).includes(j.service) ? j.service : '';
    const pr = j.proposal || {}, po = k => (pr.options || [])[k] || {}, NAMES = ['Basic', 'Standard', 'Full'];
    const optHtml = k => `<fieldset class="dash-prop-opt"><legend>Option ${k + 1}</legend>
        <div class="dash-two"><div><label for="po-${j.id}-${k}-name">Name</label><input id="po-${j.id}-${k}-name" maxlength="40" placeholder="${NAMES[k]}" value="${esc(po(k).name || '')}"></div>
        <div><label for="po-${j.id}-${k}-price">Price</label><input id="po-${j.id}-${k}-price" maxlength="40" placeholder="$300" value="${esc(po(k).price || '')}"></div></div>
        <label for="po-${j.id}-${k}-summary">One line</label><input id="po-${j.id}-${k}-summary" maxlength="200" value="${esc(po(k).summary || '')}">
        <label for="po-${j.id}-${k}-points">What&rsquo;s included <span>(one per line)</span></label><textarea id="po-${j.id}-${k}-points" rows="3" maxlength="1500">${esc(po(k).points || '')}</textarea>
        <label for="po-${j.id}-${k}-rounds">Rounds of changes <span>(number, optional)</span></label><input id="po-${j.id}-${k}-rounds" type="number" min="0" max="10" inputmode="numeric" value="${po(k).rounds ?? ''}"></fieldset>`;
    return `<div class="dash-tools">
      <h4>Proposal</h4>
      ${pr.accepted ? `<p class="dash-signed">Accepted: <b>${esc((pr.options[pr.accepted.option] || {}).name || '')}</b> by <b>${esc(pr.accepted.name)}</b> on ${esc(when(pr.accepted.at))}. It became their signed agreement below.</p>` : '<p class="dash-hint">Up to 3 options (like Basic, Standard, Full) on a private link. The client picks one and accepts; that becomes their signed agreement, sets the rounds of changes and moves the job to Booked. Leave an option&rsquo;s name empty to skip it.</p>'}
      <details class="dash-job-more"${j.proposal && !pr.accepted ? ' open' : ''}><summary>${j.proposal ? 'Edit proposal' : 'Write a proposal'}</summary>
      <label for="pi-${j.id}">Intro <span>(optional: what you heard and what you suggest)</span></label><textarea id="pi-${j.id}" rows="3" maxlength="1200">${esc(pr.intro || '')}</textarea>
      <button type="button" class="dash-btn dash-small" data-tool="prop-fill" data-id="${j.id}">Fill options from my rates</button>
      ${optHtml(0)}${optHtml(1)}${optHtml(2)}
      <div class="dash-two"><div><label for="pk-${j.id}">Recommended option</label><select id="pk-${j.id}">${[0, 1, 2].map(k => `<option value="${k}"${(pr.pick ?? 1) === k ? ' selected' : ''}>Option ${k + 1}</option>`).join('')}</select></div>
      <div><label for="pv-${j.id}">Good until <span>(optional)</span></label><input id="pv-${j.id}" type="date" value="${esc(pr.valid || '')}"></div></div>
      <label for="pt-${j.id}">Timeline</label><input id="pt-${j.id}" maxlength="120" placeholder="About 2 weeks after content is in" value="${esc(pr.timeline || '')}">
      <label for="py-${j.id}">Payment</label><textarea id="py-${j.id}" rows="2" maxlength="600" placeholder="50% to start, the rest before launch.">${esc(pr.payment || '')}</textarea>
      <label for="px-${j.id}">Anything else <span>(optional)</span></label><textarea id="px-${j.id}" rows="2" maxlength="1500">${esc(pr.extra || '')}</textarea>
      </details>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small dash-primary" data-tool="prop-save" data-id="${j.id}">${pr.accepted ? 'Save as a new proposal' : 'Save proposal'}</button>
        ${j.proposal ? (j.prop_token ? `<button type="button" class="dash-btn dash-small" data-tool="copy-prop" data-id="${j.id}">Copy proposal link</button><a class="dash-btn dash-small" href="/proposal/?p=${esc(j.prop_token)}" target="_blank" rel="noopener noreferrer">View</a><button type="button" class="dash-btn dash-small dash-danger" data-tool="prop-off" data-id="${j.id}">Turn link off</button>` : `<button type="button" class="dash-btn dash-small" data-tool="prop-on" data-id="${j.id}">Turn link on</button>`) : ''}</div>
      <h4>Project agreement</h4>
      ${ag.signed ? `<p class="dash-signed">Signed by <b>${esc(ag.signed.name)}</b> on ${esc(when(ag.signed.at))}. Editing it makes a new version that needs signing again.</p>` : '<p class="dash-hint">What you\u2019re doing, for how much. The client signs it on a private link.</p>'}
      <label for="ags-${j.id}">What&rsquo;s included</label><textarea id="ags-${j.id}" rows="4" maxlength="2000" placeholder="One-page website: home section, links, contact form, mobile-friendly, connected to your domain.">${esc(ag.scope || '')}</textarea>
      <div class="dash-two"><div><label for="agp-${j.id}">Price</label><input id="agp-${j.id}" maxlength="40" placeholder="$300" value="${esc(ag.price || j.price || '')}"></div>
        <div><label for="agr-${j.id}">Rounds of changes</label><input id="agr-${j.id}" maxlength="60" placeholder="2 rounds" value="${esc(ag.rounds || '')}"></div></div>
      <label for="agt-${j.id}">Timeline</label><input id="agt-${j.id}" maxlength="120" placeholder="About 2 weeks after content is in" value="${esc(ag.timeline || '')}">
      <label for="agy-${j.id}">Payment</label><textarea id="agy-${j.id}" rows="2" maxlength="600" placeholder="50% to start, the rest before launch.">${esc(ag.payment || '')}</textarea>
      <label for="agx-${j.id}">Anything else <span>(optional)</span></label><textarea id="agx-${j.id}" rows="2" maxlength="1500" placeholder="Client provides text and photos. Client owns the site and domain.">${esc(ag.extra || '')}</textarea>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small dash-primary" data-tool="ag-save" data-id="${j.id}">Save agreement</button>
        ${j.agreement ? (j.agr_token ? `<button type="button" class="dash-btn dash-small" data-tool="copy-ag" data-id="${j.id}">Copy signing link</button><a class="dash-btn dash-small" href="/agree/?a=${esc(j.agr_token)}" target="_blank" rel="noopener noreferrer">View</a><button type="button" class="dash-btn dash-small dash-danger" data-tool="ag-off" data-id="${j.id}">Turn off link</button>` : `<button type="button" class="dash-btn dash-small" data-tool="ag-on" data-id="${j.id}">Turn link back on</button>`) : ''}</div>
      <h4>Referral link</h4>
      <p class="dash-hint">For happy clients to share. Quote requests that come through it show &ldquo;Referred by ${esc(j.client)}&rdquo;.</p>
      <div class="dash-actions">${j.ref_code ? `<code class="dash-code">${esc(location.origin)}/work/?ref=${esc(j.ref_code)}</code><button type="button" class="dash-btn dash-small" data-tool="copy-ref" data-id="${j.id}">Copy</button><button type="button" class="dash-btn dash-small dash-danger" data-tool="ref-off" data-id="${j.id}">Turn off</button>` : `<button type="button" class="dash-btn dash-small" data-tool="ref-on" data-id="${j.id}">Make a referral link</button>`}</div>
      <h4>&ldquo;Built by&rdquo; badge</h4>
      <p class="dash-hint">A small link for ${esc(j.client)}&rsquo;s site footer (or their server&rsquo;s about channel). Visitors who tap it land on your Work page, and any quote they send shows &ldquo;Referred by ${esc(j.client)}&rdquo;. ${j.ref_code ? `<b>${j.badge.recent}</b> visit${j.badge.recent === 1 ? '' : 's'} from it in the last 90 days${j.badge.total > j.badge.recent ? ` (${j.badge.total} in all)` : ''}${j.badge.referred ? `, <b>${j.badge.referred}</b> referred request${j.badge.referred === 1 ? '' : 's'}` : ''}.` : ''}</p>
      <div class="dash-actions">${j.ref_code ? `<button type="button" class="dash-btn dash-small" data-tool="badge-dark" data-id="${j.id}">Copy badge (dark)</button><button type="button" class="dash-btn dash-small" data-tool="badge-light" data-id="${j.id}">Copy badge (light)</button><button type="button" class="dash-btn dash-small" data-tool="badge-text" data-id="${j.id}">Copy text for Discord</button>
        <span class="dash-badge-preview" aria-hidden="true">${badgeHtml(j.ref_code, 'dark')}</span>` : `<button type="button" class="dash-btn dash-small" data-tool="ref-on" data-id="${j.id}">Make a badge</button><span class="dash-hint">(turns on their referral link too)</span>`}</div>
      <h4>Client page</h4>
      <p class="dash-hint">One private link for ${esc(j.client)}: stage, due date, your note, plus their agreement and invoice when those are on. Never shows contact info or your private notes.</p>
      <div class="dash-actions">${j.token ? `<button type="button" class="dash-btn dash-small dash-primary" data-tool="copy-status" data-id="${j.id}">Copy link</button><a class="dash-btn dash-small" href="/status/?s=${esc(j.token)}" target="_blank" rel="noopener noreferrer">View</a><button type="button" class="dash-btn dash-small dash-danger" data-tool="status-off" data-id="${j.id}">Turn off</button>`
        : `<button type="button" class="dash-btn dash-small dash-primary" data-tool="status-on" data-id="${j.id}">Turn on client page</button>`}</div>
      <label for="cn-${j.id}">Note for the client <span>(shows on their page)</span></label>
      <textarea id="cn-${j.id}" rows="2" maxlength="600" placeholder="Homepage is done. Waiting on your photos for the gallery.">${esc(j.client_note || '')}</textarea>
      <button type="button" class="dash-btn dash-small" data-tool="note" data-id="${j.id}">Save note</button>
      <label for="nd-${j.id}">What you need from them <span>(one per line, up to 15; they tick each off on their page)</span></label>
      <textarea id="nd-${j.id}" rows="3" maxlength="1900" placeholder="Logo (PNG or SVG)&#10;Brand colors&#10;Text for the About page">${esc((j.needs || []).map(n => n.t).join('\n'))}</textarea>
      ${(j.needs || []).length ? `<ul class="dash-needs">${j.needs.map(n => `<li class="${n.done ? 'is-done' : ''}">${n.done ? '\u2713' : '\u25cb'} ${esc(n.t)}</li>`).join('')}</ul>` : ''}
      <button type="button" class="dash-btn dash-small" data-tool="needs" data-id="${j.id}">Save list</button>
      <h4>Intake questions</h4>
      <p class="dash-hint">${j.intake?.on ? 'On: the questions show on their client page.' : 'A short questionnaire on their client page (brand, audience, must-haves; voice and Discord jobs get their own questions).'}</p>
      <button type="button" class="dash-btn dash-small" data-tool="intake" data-id="${j.id}" data-on="${j.intake?.on ? '0' : '1'}">${j.intake?.on ? 'Turn questions off' : 'Ask the questions'}</button>
      ${j.intake?.answers && Object.keys(j.intake.answers).length ? `<dl class="dash-intake">${(j.intakeQuestions || []).filter(([k]) => j.intake.answers[k]).map(([k, q]) => `<dt>${esc(q)}</dt><dd>${esc(j.intake.answers[k])}</dd>`).join('')}</dl><p class="dash-meta">Answered ${esc(when(j.intake.at))}${j.intake.edited ? `, updated ${esc(when(j.intake.edited))}` : ''}</p>` : ''}
      <h4>Timeline</h4>
      <label for="ms-${j.id}">Steps for their client page <span>(one per line, like &ldquo;Design | 2026-12-05&rdquo;; put &ldquo;x &rdquo; in front when it&rsquo;s done)</span></label>
      <textarea id="ms-${j.id}" rows="4" maxlength="1200" placeholder="x Kickoff | 2026-12-01&#10;Design | 2026-12-05&#10;Build | 2026-12-12&#10;Your review | 2026-12-15&#10;Launch | 2026-12-18">${esc((j.milestones || []).map(m => `${m.done ? 'x ' : ''}${m.name}${m.date ? ` | ${m.date}` : ''}`).join('\n'))}</textarea>
      <button type="button" class="dash-btn dash-small" data-tool="milestones" data-id="${j.id}">Save timeline</button>
      <h4>Case study</h4>
      <p class="dash-hint">Turns this job into a card for your Work page. Nothing shows until you publish it (Case studies card, above). Get the client&rsquo;s OK first.</p>
      <details class="dash-job-more"><summary>Make a case study</summary>
        <label for="cs-t-${j.id}">Title</label><input id="cs-t-${j.id}" maxlength="60" value="${esc(j.client)}">
        <label for="cs-g-${j.id}">Tag line <span>(like &ldquo;Website &middot; Hampton Roads&rdquo;)</span></label><input id="cs-g-${j.id}" maxlength="60" value="${esc(j.service || '')}">
        <label for="cs-s-${j.id}">What it is <span>(a sentence or two)</span></label><textarea id="cs-s-${j.id}" rows="2" maxlength="300"></textarea>
        <label for="cs-p-${j.id}">What you built <span>(one per line, up to 6)</span></label><textarea id="cs-p-${j.id}" rows="3" maxlength="900"></textarea>
        <label for="cs-l-${j.id}">Link <span>(optional, https://...)</span></label><input id="cs-l-${j.id}" type="url" maxlength="300">
        ${(board.files?.[j.id] || []).some(f => /^image\/(png|jpeg|webp|gif)$/.test(f.type)) ? `<label for="cs-f-${j.id}">Picture <span>(from their uploads)</span></label><select id="cs-f-${j.id}"><option value="">No picture</option>${board.files[j.id].filter(f => /^image\/(png|jpeg|webp|gif)$/.test(f.type)).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>` : '<p class="dash-hint">No pictures uploaded on this job yet, so it\u2019ll be text only (you can add one later by remaking it).</p>'}
        <label class="dash-check-line"><input type="checkbox" id="cs-r-${j.id}" checked> <span>Add their review, if they approved one for the site</span></label>
        <button type="button" class="dash-btn dash-small dash-primary" data-tool="case-save" data-id="${j.id}">Save case study</button>
      </details>
      <h4>Files from ${esc(j.client)}</h4>
      ${board.uploads ? '' : '<p class="dash-hint">File uploads are off until you add a free R2 bucket to the site (Help, at the bottom: &ldquo;Turn on client file uploads&rdquo;).</p>'}
      ${(board.files?.[j.id] || []).length ? `<ul class="dash-files">${board.files[j.id].map(f => `<li><a href="/api/admin/jobfile?id=${f.id}" download>${esc(f.name)}</a> <span class="dash-meta">${esc(f.size >= 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB')} \u00b7 ${esc(when(f.at))}${f.need ? ` \u00b7 for \u201c${esc(f.need)}\u201d` : ''}</span> <button type="button" class="dash-btn dash-small dash-danger" data-tool="file-del" data-id="${j.id}" data-fid="${f.id}" aria-label="Delete ${esc(f.name)}">Delete</button></li>`).join('')}</ul>
        <p class="dash-hint">Files delete themselves 30 days after you mark the project Done. Download anything you want to keep.</p>` : `<p class="dash-hint">${board.uploads ? 'Nothing yet. Clients upload from their client page (turn it on below).' : ''}</p>`}
      <label for="rds-${j.id}">Rounds of changes included <span>(0 to 10; empty = don&rsquo;t track. Clients send each round from their page)</span></label>
      <div class="dash-inline-row"><input id="rds-${j.id}" type="number" min="0" max="10" inputmode="numeric" value="${j.rounds ?? ''}"><button type="button" class="dash-btn dash-small" data-tool="rounds" data-id="${j.id}">Save</button></div>
      ${(j.changes || []).length ? `<ol class="dash-changes">${j.changes.map((c, i) => `<li class="${c.done ? 'is-done' : ''}"><b>Round ${i + 1}${c.extra ? ' (extra: quote it)' : ''}</b> <span class="dash-meta">${esc(new Date(c.at).toLocaleDateString([], { month: 'short', day: 'numeric' }))}</span><p>${esc(c.text)}</p>
        <button type="button" class="dash-btn dash-small" data-tool="ch-done" data-id="${j.id}" data-i="${i}" data-done="${c.done ? '0' : '1'}">${c.done ? 'Mark not done' : 'Mark done'}</button></li>`).join('')}</ol>` : ''}
      <h4>Invoice</h4>
      <div class="dash-inv" id="inv-${j.id}">${(inv.items?.length ? inv.items : [{}]).map(invRow).join('')}</div>
      <button type="button" class="dash-btn dash-small" data-tool="inv-add" data-id="${j.id}">+ Add a line</button>
      <div class="dash-two">
        <div><label for="idp-${j.id}">Deposit %</label><input id="idp-${j.id}" type="number" min="0" max="100" inputmode="numeric" value="${inv.deposit ?? 50}"></div>
        <div><label for="ist-${j.id}">Status</label><select id="ist-${j.id}">${[['unpaid', 'Unpaid'], ['deposit', 'Deposit paid'], ['paid', 'Paid in full']].map(([k, v]) => `<option value="${k}"${(inv.status || 'unpaid') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      </div>
      <div class="dash-two">
        <div><label for="ipl-${j.id}">Pay link <span>(Ko-fi, PayPal, Stripe&hellip;)</span></label><input id="ipl-${j.id}" type="url" placeholder="https://ko-fi.com/..." value="${esc(inv.payLink || '')}"></div>
        <div><label for="ipb-${j.id}">Button text</label><input id="ipb-${j.id}" maxlength="40" placeholder="Pay on Ko-fi" value="${esc(inv.payLabel || '')}"></div>
      </div>
      <label for="itm-${j.id}">Terms <span>(optional)</span></label>
      <textarea id="itm-${j.id}" rows="2" maxlength="600" placeholder="Half up front, the rest before launch.">${esc(inv.terms || '')}</textarea>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small dash-primary" data-tool="inv-save" data-id="${j.id}">Save invoice</button>
        ${j.invoice ? (j.inv_token ? `<button type="button" class="dash-btn dash-small" data-tool="copy-inv" data-id="${j.id}">Copy invoice link</button><a class="dash-btn dash-small" href="/invoice/?i=${esc(j.inv_token)}" target="_blank" rel="noopener noreferrer">View</a><button type="button" class="dash-btn dash-small dash-danger" data-tool="inv-off" data-id="${j.id}">Turn off link</button>` : `<button type="button" class="dash-btn dash-small" data-tool="inv-on" data-id="${j.id}">Turn link back on</button>`) : ''}</div>
      <h4>Payments received</h4>
      ${pays.length ? `<ul class="dash-pays">${pays.map(p => `<li>${esc(p.day)} · <b>${esc(money(p.amount_cents))}</b> · ${esc(p.method)}${p.note ? ` · ${esc(p.note)}` : ''} <button type="button" class="dash-btn dash-small dash-danger" data-tool="pay-del" data-pid="${p.id}" data-id="${j.id}">Delete</button></li>`).join('')}</ul>` : '<p class="dash-hint">None recorded yet.</p>'}
      <div class="dash-pay-form">
        <div><label for="pa-${j.id}">Amount</label><input id="pa-${j.id}" inputmode="decimal" placeholder="150"></div>
        <div><label for="pd-${j.id}">Date</label><input id="pd-${j.id}" type="date" value="${today}"></div>
        <div><label for="pm-${j.id}">How</label><select id="pm-${j.id}">${(board.methods || []).map(m => `<option>${esc(m)}</option>`).join('')}</select></div>
        <button type="button" class="dash-btn dash-small dash-primary" data-tool="pay-add" data-id="${j.id}">Record payment</button>
      </div>
      <p class="dash-hint">Ko-fi payments already count in Income automatically, so recording one here just ties it to this job.</p>
    </div>`;
  }
  function drawJobs() {
    const list = board.jobs.filter(j => (jbView === 'active' ? j.stage !== 'done' : j.stage === jbView));
    const today = new Date().toISOString().slice(0, 10);
    $('jb-body').innerHTML = (editingJob === 'new' ? jobForm() : '') + (list.length ? `<ul class="dash-list">${list.map(j => editingJob === j.id ? `<li class="dash-row">${jobForm(j)}</li>` : `
      <li class="dash-row dash-job stage-${esc(j.stage)}" data-focus="job-${j.id}"><div class="dash-row-main">
        <b>${esc(j.client)}</b> <span class="dash-meta">${esc(j.service || '')}${j.price ? ` · ${esc(j.price)}` : ''}</span>
        <p class="dash-req-meta">${esc(STAGE[j.stage])}${j.due ? ` · due ${esc(j.due)}${j.stage !== 'done' && j.due < today ? ' <span class="dash-late">overdue</span>' : ''}` : ''}${j.contact ? ` · ${esc(j.contact)}` : ''}</p>
        ${j.notes ? `<p class="dash-note-text">${esc(j.notes)}</p>` : ''}
        <p class="dash-job-tags">${j.agreement ? `<span>${j.agreement.signed ? `Agreement signed by ${esc(j.agreement.signed.name)}` : 'Agreement not signed yet'}</span>` : ''}${j.token ? '<span>Client link on</span>' : ''}${(j.needs || []).length ? `<span>${j.needs.every(n => n.done) ? 'Client sent everything' : `Waiting on client: ${j.needs.filter(n => !n.done).length} of ${j.needs.length}`}</span>` : ''}${j.invoice ? `<span>Invoice ${esc(j.invoice.number)} · ${esc({ unpaid: 'unpaid', deposit: 'deposit paid', paid: 'paid' }[j.invoice.status])}${j.inv_token ? '' : ' · link off'}</span>` : ''}${paidFor(j.id) ? `<span>Received ${esc(money(paidFor(j.id)))}</span>` : ''}</p>
        <details class="dash-job-more" data-job-more="${j.id}"${openMore === j.id ? ' open' : ''}><summary>Agreement, client link, invoice &amp; payments</summary>${jobTools(j)}</details></div>
        <div class="dash-row-actions">
          <label class="sr-only" for="js-${j.id}">Stage</label><select id="js-${j.id}" data-job-stage="${j.id}">${Object.entries(STAGE).map(([k, v]) => `<option value="${k}"${j.stage === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
          <button type="button" class="dash-btn dash-small" data-job-edit="${j.id}">Edit</button>
          <button type="button" class="dash-btn dash-small dash-danger" data-job-del="${j.id}">Delete</button>
        </div></li>`).join('')}</ul>` : `<p class="dash-note">${jbView === 'active' ? 'No active jobs.' : 'Nothing here.'}</p>`);
  }
  // Calendar: job due dates + upcoming streams
  let calMonth = new Date(); calMonth.setDate(1); let streams = null, calPick = null;
  const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  async function drawCal() {
    if (streams === null) { streams = []; try { const d = (await api('streams')).data; streams = (d.upcoming || []).map(s => ({ day: dkey(new Date(s.start)), title: s.title || 'Stream', time: new Date(s.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })); } catch {} }
    const y = calMonth.getFullYear(), m = calMonth.getMonth(), first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), today = dkey(new Date());
    $('cal-month').textContent = first.toLocaleDateString([], { month: 'long', year: 'numeric' });
    const due = {}; board.jobs.filter(j => j.due && j.stage !== 'done').forEach(j => (due[j.due] ||= []).push(j));
    const st = {}; streams.forEach(s => (st[s.day] ||= []).push(s));
    const au = {}; (board.auditions || []).filter(a => a.deadline && ['sent', 'callback'].includes(a.status)).forEach(a => (au[a.deadline] ||= []).push(a));
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="cal-h" aria-hidden="true">${d}</span>`).join('') + '<span></span>'.repeat(first.getDay());
    for (let d = 1; d <= days; d++) {
      const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, J = due[k] || [], S = st[k] || [], A = au[k] || [];
      cells += `<button type="button" class="cal-d${k === today ? ' is-today' : ''}${k === calPick ? ' is-pick' : ''}${J.length && k < today ? ' is-late' : ''}" data-day="${k}" aria-label="${d}${J.length ? `, ${J.length} job${J.length > 1 ? 's' : ''} due` : ''}${A.length ? `, ${A.length} audition deadline${A.length > 1 ? 's' : ''}` : ''}${S.length ? `, ${S.length} stream${S.length > 1 ? 's' : ''}` : ''}">${d}<i>${J.length ? '<b class="cal-job"></b>' : ''}${A.length ? '<b class="cal-aud"></b>' : ''}${S.length ? '<b class="cal-stream"></b>' : ''}</i></button>`;
    }
    $('cal-grid').innerHTML = cells;
    const P = calPick && (due[calPick] || st[calPick] || au[calPick]) ? calPick : null;
    $('cal-day').innerHTML = P ? `<b>${esc(new Date(P + 'T12:00:00').toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}</b><ul>${(due[P] || []).map(j => `<li>Due: ${esc(j.client)} (${esc(j.service || 'job')}, ${esc(STAGE[j.stage])})</li>`).join('')}${(au[P] || []).map(a => `<li>Audition deadline: ${esc(a.project)}${a.role ? ` (${esc(a.role)})` : ''}</li>`).join('')}${(st[P] || []).map(s => `<li>Stream ${esc(s.time)}: ${esc(s.title)}</li>`).join('')}</ul>` : '';
  }
  $('cal-prev').addEventListener('click', () => { calMonth.setMonth(calMonth.getMonth() - 1); drawCal(); });
  $('cal-next').addEventListener('click', () => { calMonth.setMonth(calMonth.getMonth() + 1); drawCal(); });
  $('cal-grid').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { calPick = b.dataset.day; drawCal(); } });


  // ---------- Streams (the stream calendar) ----------
  let stBoard = null, stEdit = null;
  const DN = { SU: 'Sun', MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat' }, DORDER = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const LENS = [30, 60, 90, 120, 150, 180, 210, 240, 300, 360, 480, 600, 720];
  const t12 = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const len = m => (m % 60 ? `${Math.floor(m / 60) ? `${Math.floor(m / 60)}h ` : ''}${m % 60}m` : `${m / 60}h`);
  const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const etWhen = iso => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const stForm = (s = {}) => {
    const weekly = s.repeat === 'weekly', [d, t] = (s.start || `${todayET()}T20:00`).split('T'), mins = s.minutes || 180;
    return `<form class="dash-job-form" data-st-form="${s.id || ''}">
    <label for="sf-title">Title</label><input id="sf-title" maxlength="80" required placeholder="Chill games and car talk" value="${esc(s.title || '')}">
    <div class="dash-two"><div><label for="sf-repeat">Repeats</label><select id="sf-repeat"><option value="none">One time</option><option value="weekly"${weekly ? ' selected' : ''}>Every week</option></select></div>
      <div><label for="sf-date" id="sf-date-l">${weekly ? 'Starting' : 'Date'}</label><input id="sf-date" type="date" required value="${esc(d)}"></div></div>
    <fieldset class="dash-checks sf-weekly"${weekly ? '' : ' hidden'}><legend>On these days</legend><div class="dash-days">${DORDER.map(k => `<label><input type="checkbox" value="${k}"${(s.days || []).includes(k) ? ' checked' : ''}> ${DN[k]}</label>`).join('')}</div></fieldset>
    <div class="dash-two"><div><label for="sf-time">Starts (Eastern)</label><input id="sf-time" type="time" required value="${esc(t)}"></div>
      <div><label for="sf-len">Length</label><select id="sf-len">${[...new Set([...LENS, mins])].sort((a, b) => a - b).map(m => `<option value="${m}"${m === mins ? ' selected' : ''}>${len(m)}</option>`).join('')}</select></div></div>
    <div class="sf-weekly"${weekly ? '' : ' hidden'}><label for="sf-until">Ends on <span>(optional)</span></label><input id="sf-until" type="date" value="${esc(s.until || '')}"></div>
    <label for="sf-link">Link <span>(optional, like a special stream&rsquo;s page)</span></label><input id="sf-link" type="url" placeholder="https://..." value="${esc(s.link || '')}">
    <label for="sf-note">Description <span>(optional, shows in calendar apps)</span></label><textarea id="sf-note" rows="2" maxlength="400">${esc(s.note || '')}</textarea>
    <div class="dash-actions"><button type="submit" class="dash-btn dash-primary">Save</button><button type="button" class="dash-btn" data-st-cancel>Cancel</button></div></form>`;
  };
  let stCancel = null, stLate = null;
  function drawStreams() {
    const b = stBoard, today = todayET();
    if (!b) return;
    const weekly = b.streams.filter(s => s.repeat === 'weekly'), once = b.streams.filter(s => s.repeat !== 'weekly');
    const soon = once.filter(s => s.start.slice(0, 10) >= today), old = once.filter(s => s.start.slice(0, 10) < today).reverse();
    const item = s => {
      if (stEdit === s.id) return `<li class="dash-row">${stForm(s)}</li>`;
      const [d, t] = s.start.split('T'), w = s.repeat === 'weekly';
      const ended = w && s.until && s.until < today, skips = (s.skips || []).filter(x => x >= today);
      return `<li class="dash-row${ended || (!w && d < today) ? ' is-hidden' : ''}"><div class="dash-row-main"><b>${esc(s.title)}</b>
        <p class="dash-req-meta">${w ? `Every ${DORDER.filter(k => s.days.includes(k)).map(k => DN[k]).join(', ')}` : esc(fmtDay(d))} · ${esc(t12(t))} · ${esc(len(s.minutes))}${w ? ` · from ${esc(fmtDay(d))}${s.until ? ` until ${esc(fmtDay(s.until))}` : ''}${ended ? ' · <span class="dash-late">ended</span>' : ''}` : ''}</p>
        ${s.link ? `<p class="dash-req-links"><a href="${esc(s.link)}" target="_blank" rel="noopener noreferrer nofollow">Link</a></p>` : ''}${s.note ? `<p class="dash-note-text">${esc(s.note)}</p>` : ''}
        ${w ? `<div class="dash-skip"><label for="sk-${s.id}">Skip a date</label><input id="sk-${s.id}" type="date" min="${today}"><button type="button" class="dash-btn dash-small" data-st-skip="${s.id}">Skip</button></div>
        ${skips.length ? `<p class="dash-skips">Skipping: ${skips.map(x => `<button type="button" class="dash-chip-btn" data-st-unskip="${s.id}" data-date="${x}" aria-label="Stop skipping ${esc(fmtDay(x))}">${esc(fmtDay(x))} <span aria-hidden="true">&times;</span></button>`).join(' ')}</p>` : ''}` : ''}</div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-st-edit="${s.id}">Edit</button><button type="button" class="dash-btn dash-small dash-danger" data-st-del="${s.id}">Delete</button></div></li>`;
    };
    $('st-body').innerHTML = (stEdit === 'new' ? stForm() : '')
      + (weekly.length ? `<h3 class="dash-h3">Every week</h3><ul class="dash-list">${weekly.map(item).join('')}</ul>` : '')
      + (soon.length ? `<h3 class="dash-h3">One-time</h3><ul class="dash-list">${soon.map(item).join('')}</ul>` : '')
      + (old.length ? `<details class="dash-job-more"><summary>Past one-time streams (${old.length})</summary><ul class="dash-list">${old.map(item).join('')}</ul></details>` : '')
      + (!b.streams.length && stEdit !== 'new' ? '<p class="dash-note">No streams yet. Tap &ldquo;Add a stream&rdquo; to set up your schedule.</p>' : '');
    // Coming up: each night can be cancelled (viewers see "Cancelled" and your note) or put back
    const soonDays = [today, new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)];
    const tellBox = id => b.alertCount ? `<label class="dash-check"><input type="checkbox" id="${id}"> Also send a heads-up to the ${b.alertCount} ${b.alertCount === 1 ? 'person' : 'people'} with live alerts on</label>` : '';
    const upRow = e => {
      const key = `${e.sid}|${e.date}`, open = stCancel === key, lateOpen = stLate === key, canLate = e.sid && soonDays.includes(e.date);
      return `<li class="st-up-row"><span><b>${esc(etWhen(e.start))}</b> · ${esc(e.title)}${e.late ? `<small class="st-late-tag">Running ${e.late} min late${e.lateNote ? `: &ldquo;${esc(e.lateNote)}&rdquo;` : ''}</small>` : ''}</span>
        <span class="dash-row-actions">${e.late ? `<button type="button" class="dash-btn dash-small" data-st-ontime>Back on time</button>` : ''}${canLate && !open && !lateOpen ? `<button type="button" class="dash-btn dash-small" data-st-late="${esc(key)}">${e.late ? 'Change' : 'Running late'}</button>` : ''}${e.sid ? `<button type="button" class="dash-btn dash-small" data-st-x="${esc(key)}"${open || lateOpen ? ' hidden' : ''}>Cancel</button>` : ''}</span>
        ${lateOpen ? `<form class="st-x-form" data-st-lform="${esc(key)}"><label for="stl-min">How late?</label>
          <select id="stl-min">${(b.lateSteps || []).map(m => `<option value="${m}"${m === (e.late || 30) ? ' selected' : ''}>${m < 60 ? `${m} minutes` : m === 60 ? '1 hour' : `${m / 60} hours`}</option>`).join('')}</select>
          <label for="stl-note">Note for viewers <span>(optional, shows on the home page)</span></label>
          <input id="stl-note" maxlength="140" placeholder="Pluto knocked the mic over. Be right there!" autocomplete="off" value="${esc(e.lateNote || '')}">
          ${tellBox('stl-tell')}
          <div class="dash-actions"><button type="submit" class="dash-btn dash-primary">Push it back</button><button type="button" class="dash-btn" data-st-xno>Never mind</button></div></form>` : ''}
        ${open ? `<form class="st-x-form" data-st-xform="${esc(key)}"><label for="stx-note">Note for viewers <span>(optional, shows on the home page)</span></label>
          <input id="stx-note" maxlength="140" placeholder="Something came up. See you Friday!" autocomplete="off">
          ${tellBox('stx-tell')}
          <div class="dash-actions"><button type="submit" class="dash-btn dash-primary">Cancel this stream</button><button type="button" class="dash-btn" data-st-xno>Never mind</button></div></form>` : ''}</li>`;
    };
    $('st-up').innerHTML = (b.upcoming.length ? `<ul class="dash-pays st-up-list">${b.upcoming.slice(0, 20).map(upRow).join('')}</ul>` : '<p class="dash-note">Nothing in the next few weeks. The home page shows &ldquo;no streams scheduled&rdquo; until you add some.</p>')
      + ((b.cancelled || []).length ? `<h3 class="dash-h3">Cancelled</h3><ul class="dash-pays st-up-list">${b.cancelled.map(c => `<li class="st-up-row"><span><b>${esc(fmtDay(c.date))}</b> · <s>${esc(c.title)}</s>${c.note ? `<small class="dash-note-text">&ldquo;${esc(c.note)}&rdquo;</small>` : ''}</span><button type="button" class="dash-btn dash-small" data-st-back="${c.id}" data-date="${esc(c.date)}">Put it back</button></li>`).join('')}</ul>` : '');
  }
  const stAct = async body => {
    const { status, data } = await api('streams', body);
    if (status !== 200) { flash($('st-msg'), data.error || 'Couldn’t save.'); return null; }
    stBoard = data; streams = null; drawStreams(); drawGraphic(); return data;
  };

  // Pre-stream checklist
  let ck = { items: [], done: [] };
  function drawCk() {
    const n = ck.done.length, t = ck.items.length;
    $('ck-list').innerHTML = ck.items.map(x => `<li><label class="dash-check-line"><input type="checkbox" data-ck="${x.id}"${ck.done.includes(x.id) ? ' checked' : ''}> <span>${esc(x.text)}</span></label></li>`).join('') || '<li class="dash-note">No items. Tap Edit list to add some.</li>';
    $('ck-chip').className = `dash-chip ${t && n === t ? 'dash-chip-ok' : ''}`; $('ck-chip-text').textContent = t && n === t ? 'Ready to go live' : `${n} of ${t}`;
  }
  const ckAct = async body => { const { status, data } = await api('checklist', body); if (status !== 200) return flash($('ck-msg'), data.error || 'Couldn’t save.'); ck = data; drawCk(); return data; };
  $('ck-list').addEventListener('change', async e => {
    const b = e.target.closest('[data-ck]'); if (!b) return;
    const d = await ckAct({ action: 'tick', id: Number(b.dataset.ck), on: b.checked });
    if (d && d.items.length && d.done.length === d.items.length) flash($('ck-msg'), 'All set. Have a good stream!');
  });
  $('ck-reset').addEventListener('click', () => ckAct({ action: 'reset' }));
  $('ck-edit').addEventListener('click', () => { $('ck-items').value = ck.items.map(x => x.text).join('\n'); $('ck-editor').hidden = false; $('ck-items').focus(); });
  $('ck-cancel').addEventListener('click', () => { $('ck-editor').hidden = true; });
  $('ck-save').addEventListener('click', async () => {
    const lines = $('ck-items').value.split('\n').map(x => x.trim()).filter(Boolean), used = new Set();
    const items = lines.map(t => { const old = ck.items.find(x => x.text === t && !used.has(x.id)); if (old) used.add(old.id); return { id: old ? old.id : 0, text: t }; });
    if (await ckAct({ action: 'items', items })) { $('ck-editor').hidden = true; flash($('ck-msg'), 'List saved.'); }
  });

  // Schedule graphic
  const SG = { square: [1080, 1080], story: [1080, 1920], wide: [1600, 900] };
  let sgAvatar = null;
  const etDay = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso));
  const etTime = iso => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).replace(':00', '');
  const plusDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const short = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  function drawGraphic() {
    const wk = stBoard?.weeks?.[$('sg-week').value]; if (!wk) return;
    const [W, H] = SG[$('sg-size').value], c = $('sg-canvas'), x = c.getContext('2d'); c.width = W; c.height = H;
    const C = { ink: '#14110f', ink2: '#1e1a17', paper: '#efe6d2', dim: '#8f8471', mustard: '#e3a92b', red: '#b73b2c' };
    const fit = (t, font, size, max, min = 12) => { let z = size; do { x.font = font.replace('#', z); if (x.measureText(t).width <= max) break; z -= 2; } while (z > min); return z; };
    const wide = W > H, tall = H > W, P = Math.round(Math.min(W, H) * 0.065), M = Math.min(W, H);
    // Stories: Instagram/TikTok cover the top and bottom ~10% with their own buttons, so keep text out of there
    const safe = tall ? Math.round(H * 0.09) : 0;
    const LINKS = ['twitch.tv/dismeigh', 'denizen-dismeigh.com'];
    // Two lines (stacked) for stories and the wide layout's left column, one line for square
    const stacked = tall || wide, fz = Math.round(M * (tall ? 0.036 : wide ? 0.034 : 0.032)), lineH = fz * 1.45;
    const foot = stacked ? lineH * 2 : lineH;
    x.fillStyle = C.ink; x.fillRect(0, 0, W, H);
    // Header
    const days = Array.from({ length: 7 }, (_, i) => { const d = plusDays(wk.start, i); return { d, ev: (wk.events || []).filter(e => etDay(e.start) === d) }; });
    const hx = P, hy = P + safe, hw = wide ? W * 0.34 : W - 2 * P;
    const av = wide ? Math.min(hw * 0.5, H * 0.3) : M * (tall ? 0.22 : 0.16);
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.fillStyle = C.mustard; x.font = `${Math.round(av * 0.16)}px "Special Elite", monospace`;
    const kick = 'STREAM SCHEDULE', range = `${short(days[0].d)} – ${short(days[6].d)}`;
    if (wide) {
      if (sgAvatar) { x.drawImage(sgAvatar, hx, hy, av, av); x.strokeStyle = C.paper; x.lineWidth = 6; x.strokeRect(hx, hy, av, av); }
      let y = hy + av + av * 0.3; x.fillText(kick, hx, y);
      x.fillStyle = C.paper; const z = fit('DISMEIGH', '#px Anton, Impact, sans-serif', av * 0.5, hw); y += z * 1.05; x.fillText('DISMEIGH', hx, y);
      x.fillStyle = C.dim; x.font = `${Math.round(av * 0.15)}px "Special Elite", monospace`; x.fillText(range, hx, y + av * 0.24);
    } else {
      if (sgAvatar) { x.drawImage(sgAvatar, W - P - av, hy, av, av); x.strokeStyle = C.paper; x.lineWidth = 6; x.strokeRect(W - P - av, hy, av, av); }
      let y = hy + av * 0.22; x.fillText(kick, hx, y);
      x.fillStyle = C.paper; const z = fit('DISMEIGH', '#px Anton, Impact, sans-serif', av * 0.62, W - 3 * P - av); y += z * 1.0; x.fillText('DISMEIGH', hx, y);
      x.fillStyle = C.dim; x.font = `${Math.round(av * 0.15)}px "Special Elite", monospace`; x.fillText(range, hx, y + av * 0.24);
    }
    // Rows
    const rx = wide ? W * 0.42 : P, rw = W - P - rx, ry = wide ? P : hy + av + P * 1.6;
    const rowsEnd = wide ? H - P : H - safe - P * (tall ? 0.9 : 0.6) - foot, rh = (rowsEnd - ry) / 7;
    // Titles wrap to two lines when the rows are tall enough (stories), otherwise they get a … at the end
    const wrap = (t, max, lines) => {
      const words = t.split(/\s+/), out = []; let cur = '';
      for (const w of words) { const next = cur ? `${cur} ${w}` : w; if (x.measureText(next).width <= max || !cur) cur = next; else { out.push(cur); cur = w; } }
      out.push(cur);
      const keep = out.slice(0, lines); if (out.length > lines) keep[lines - 1] += '…';
      return keep.map(l => { while (x.measureText(l).width > max && l.length > 4) l = l.slice(0, -2).trimEnd() + '…'; return l.replace(/……$/, '…'); });
    };
    // Slabs: under the header, never across the text
    x.save();
    if (wide) { x.beginPath(); x.rect(0, 0, rx - P * 0.6, H); x.clip(); x.translate(0, H - P - foot - M * 0.05); x.rotate(-0.05); }
    else { x.translate(0, ry - P * 0.55); x.rotate(-0.025); }
    x.fillStyle = C.mustard; x.fillRect(-W * 0.2, 0, W * 1.5, M * 0.026); x.fillStyle = C.red; x.fillRect(-W * 0.2, M * 0.026, W * 1.5, M * 0.012); x.restore();
    days.forEach((day, i) => {
      const y = ry + i * rh, on = day.ev.length > 0;
      x.fillStyle = i % 2 ? C.ink : C.ink2; x.fillRect(rx, y, rw, rh - 4);
      if (on) { x.fillStyle = C.mustard; x.fillRect(rx, y, 8, rh - 4); }
      const dn = new Date(`${day.d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' }).toUpperCase();
      // rk: row size for widths and the day label, capped so tall story rows don't eat the title space
      const rk = Math.min(rh, M * 0.13), mid = y + rh / 2;
      x.fillStyle = on ? C.mustard : C.dim; x.font = `${Math.round(rk * 0.38)}px Anton, Impact, sans-serif`; x.fillText(dn, rx + rk * 0.35, mid);
      x.font = `${Math.round(rk * 0.2)}px "Special Elite", monospace`; x.fillStyle = C.dim; x.fillText(short(day.d), rx + rk * 0.35, mid + rk * 0.28);
      const tx = rx + rk * 1.75, tw = rw - (tx - rx) - rk * 0.3;
      if (!on) { x.fillStyle = C.dim; x.font = `${Math.round(rk * 0.28)}px "Special Elite", monospace`; x.fillText('Off', tx, mid + rk * 0.1); return; }
      const e = day.ev[0], more = day.ev.length > 1 ? `  +${day.ev.length - 1} more` : '';
      // Stories wrap long titles to two lines; square and wide shrink the title a little before cutting it off
      const two = tall, tz = two ? Math.round(rk * 0.21) : fit(e.title, '800 #px "Work Sans", sans-serif', Math.round(rh * (wide ? 0.22 : 0.24)), tw, Math.round(rh * 0.17));
      x.font = `800 ${tz}px "Work Sans", sans-serif`; const lines = wrap(e.title, tw, two ? 2 : 1);
      const tmz = Math.round(rk * (two ? 0.2 : 0.24)), block = tmz + tz * 0.35 + lines.length * tz * 1.2 - tz * 0.2;
      const timeY = two ? mid - block / 2 + tmz - tz * 0.12 : y + rh * 0.38, firstY = two ? timeY + tz * 0.35 + tz * 1.05 : y + rh * 0.74;
      x.fillStyle = C.mustard; x.font = `${tmz}px "Special Elite", monospace`; x.fillText(etTime(e.start) + ' ET' + more, tx, timeY);
      x.fillStyle = C.paper; x.font = `800 ${tz}px "Work Sans", sans-serif`; lines.forEach((l, k) => x.fillText(l, tx, firstY + k * tz * 1.2));
    });
    // Footer: Twitch and the website (stacked on stories and wide, side by side on square)
    const fx = wide ? hx : W / 2, base = H - safe - P * (wide ? 1 : 0.6) - fz * 0.3; x.textAlign = wide ? 'left' : 'center';
    const footFont = z => `${z}px "Special Elite", monospace`;
    if (stacked) {
      const z = Math.min(fz, fit(LINKS[1], footFont('#'), fz, (wide ? hw : W - 2 * P)));
      x.font = footFont(z); x.fillStyle = C.paper; x.fillText(LINKS[0], fx, base - lineH); x.fillStyle = C.mustard; x.fillText(LINKS[1], fx, base);
    } else {
      const sep = '   \u2022   ', z = fit(LINKS.join(sep), footFont('#'), fz, W - 2 * P); x.font = footFont(z);
      const w0 = x.measureText(LINKS[0] + sep).width, total = x.measureText(LINKS.join(sep)).width; let lx = W / 2 - total / 2; x.textAlign = 'left';
      x.fillStyle = C.paper; x.fillText(LINKS[0], lx, base); x.fillStyle = C.dim; x.fillText(sep, lx + x.measureText(LINKS[0]).width, base);
      x.fillStyle = C.mustard; x.fillText(LINKS[1], lx + w0, base);
    }
  }
  const sgReady = Promise.all([document.fonts.load('40px Anton'), document.fonts.load('20px "Special Elite"'), document.fonts.load('800 20px "Work Sans"'),
    new Promise(res => { const i = new Image(); i.onload = () => { sgAvatar = i; res(); }; i.onerror = res; i.src = '/avatar-420.jpg?v=2'; })]).catch(() => {});
  ['sg-week', 'sg-size'].forEach(id => $(id).addEventListener('change', drawGraphic));
  const sgBlob = () => new Promise(r => $('sg-canvas').toBlob(r, 'image/png'));
  const sgName = () => `dismeigh-schedule-${stBoard?.weeks?.[$('sg-week').value]?.start || 'week'}-${$('sg-size').value}.png`;
  $('sg-dl').addEventListener('click', async () => {
    const b = await sgBlob(); if (!b) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = sgName(); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
  if (navigator.canShare) {
    $('sg-share').hidden = false;
    $('sg-share').addEventListener('click', async () => { const b = await sgBlob(); if (!b) return; const f = new File([b], sgName(), { type: 'image/png' }); if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} } else $('sg-dl').click(); });
  }

  // Stream stats log
  let ssRows = [], ssEdit = 0, ssBest = null;
  const ssNum = v => (v === null || v === undefined ? '' : String(v));
  const lenText = m => (m == null ? '' : `${Math.floor(m / 60) ? `${Math.floor(m / 60)}h ` : ''}${m % 60 ? `${m % 60}m` : ''}`.trim() || '0m');
  const lenParse = t => { const v = String(t || '').trim(); if (!v) return null; const c = v.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/); if (c) return +c[1] * 60 + +c[2];
    const h = v.match(/(\d+(?:\.\d+)?)\s*h/i), m = v.match(/(\d+)\s*m/i); if (h || m) return Math.round((h ? +h[1] * 60 : 0) + (m ? +m[1] : 0)); const n = Number(v); return Number.isFinite(n) ? Math.round(n * 60) : null; };
  // Reads numbers out of a pasted Twitch stream summary. Handles "Label 12" and "12 Label" layouts; you check them before saving.
  function readTwitch(raw) {
    const t = String(raw || '').replace(/ /g, ' ');
    const num = v => { const m = String(v).replace(/,/g, '').match(/^(\d+(?:\.\d+)?)\s*([kKmM]?)$/); if (!m) return null; return Math.round(Number(m[1]) * (m[2].toLowerCase() === 'k' ? 1e3 : m[2].toLowerCase() === 'm' ? 1e6 : 1) * 10) / 10; };
    const N = '(\\d[\\d,]*(?:\\.\\d+)?\\s*[kKmM]?)';
    const L = { avg: 'average viewers|avg\\.? viewers|average ccv', peak: 'peak viewers|max(?:imum)? viewers|peak ccv', follows: 'new followers|followers gained|follows gained|new follows', subs: 'new subscribers|new subscriptions|new subs|subscribers gained|subs gained|subscriptions', chatters: 'unique chatters|chatters', views: 'live views' };
    const fwd = {}, back = {};
    for (const [k, l] of Object.entries(L)) {
      const f = t.match(new RegExp(`(?:${l})\\s*:?[ \\t]*\\n?[ \\t]*${N}(?![\\d%])`, 'i')); if (f) fwd[k] = num(f[1]);
      const b = t.match(new RegExp(`${N}[ \\t]*\\n?[ \\t]*(?:${l})`, 'i')); if (b) back[k] = num(b[1]);
    }
    const use = Object.keys(back).length > Object.keys(fwd).length ? back : fwd;
    const len = t.match(/(?:stream(?:ed)? (?:length|time)|airtime|hours streamed|duration|time live)\s*:?\s*\n?\s*((?:\d+\s*h(?:ours?|rs?)?\s*)?(?:\d+\s*m(?:in(?:utes?)?)?)?|\d{1,2}:\d{2}(?::\d{2})?)/i);
    if (len && len[1].trim()) use.minutes = lenParse(len[1].replace(/ours?|rs?|in(?:utes?)?/gi, ''));
    return use;
  }
  function drawStats() {
    const rows = ssRows, day = 86400000, now = Date.now();
    const inRange = (r, a, b) => { const t = Date.parse(r.day + 'T12:00:00'); return t > now - a * day && t <= now - b * day; };
    const sum = (list, k) => list.reduce((s, r) => s + (r[k] || 0), 0), avgOf = (list, k) => { const v = list.filter(r => r[k] != null); return v.length ? sum(v, k) / v.length : null; };
    const cur = rows.filter(r => inRange(r, 30, 0)), prev = rows.filter(r => inRange(r, 60, 30));
    const delta = (a, b) => (a == null || b == null || !b ? '' : ` <span class="${a >= b ? 'is-up' : 'is-down'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / b * 100))}%</span>`);
    const a1 = avgOf(cur, 'avg'), a0 = avgOf(prev, 'avg'), f1 = sum(cur, 'follows'), f0 = sum(prev, 'follows'), s1 = sum(cur, 'subs'), s0 = sum(prev, 'subs'), sAll = sum(rows, 'subs'), p1 = Math.max(0, ...cur.map(r => r.peak || 0));
    $('ss-sum').innerHTML = rows.length ? `<div class="dash-stats dash-ss-stats">
      <div class="dash-stat"><span class="dash-stat-k">Streams, 30 days</span><b>${cur.length}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Avg viewers</span><b>${a1 == null ? '–' : a1.toFixed(1)}${delta(a1, a0)}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">New followers</span><b>+${f1}${delta(f1, f0)}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">New subs</span><b>+${s1}${delta(s1, s0)}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Best peak</span><b>${p1}</b></div></div><p class="dash-hint">Compared with the 30 days before.${sAll ? ` ${sAll} sub${sAll === 1 ? '' : 's'} logged in all.` : ''}</p>` : '<p class="dash-note">No streams logged yet. After a stream, tap &ldquo;Log a stream&rdquo; and paste Twitch&rsquo;s summary email.</p>';
    // Chart: average and peak viewers for the last 20 logged streams
    const pts = rows.filter(r => r.avg != null || r.peak != null).slice(0, 20).reverse();
    if (pts.length >= 2) {
      const W = 600, H = 180, pad = 28, max = Math.max(1, ...pts.map(r => Math.max(r.avg || 0, r.peak || 0)));
      const X = i => pad + i * (W - 2 * pad) / (pts.length - 1), Y = v => H - pad - v / max * (H - 2 * pad);
      const line = k => pts.map((r, i) => r[k] == null ? '' : `${X(i)},${Y(r[k])}`).filter(Boolean).join(' ');
      $('ss-chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average and peak viewers for the last ${pts.length} logged streams, highest ${max}">
        <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" class="ss-axis"/><text x="${pad}" y="${pad - 10}" class="ss-lbl">${max}</text>
        <polyline points="${line('peak')}" class="ss-peak"/><polyline points="${line('avg')}" class="ss-avg"/>
        <text x="${pad}" y="${H - 6}" class="ss-lbl">${esc(pts[0].day)}</text><text x="${W - pad}" y="${H - 6}" class="ss-lbl" text-anchor="end">${esc(pts.at(-1).day)}</text></svg>
        <p class="dash-hint"><span class="ss-key ss-key-avg"></span> average <span class="ss-key ss-key-peak"></span> peak</p>`;
    } else $('ss-chart').innerHTML = '';
    const B = ssBest;
    if (!B || B.counted < 3) $('ss-best').innerHTML = rows.length ? `<h3 class="dash-h3">Best time to stream</h3><p class="dash-note">Log ${Math.max(1, 3 - (B?.counted || 0))} more stream${3 - (B?.counted || 0) === 1 ? '' : 's'} with average viewers to see which days and start times do best.</p>` : '';
    else {
      const bars = (list, unit) => { const top = Math.max(1, ...list.map(x => x.avg)); return `<ul class="dash-bars">${list.map(x => `<li><span>${esc(x.label)}</span><span class="dash-bar"><i style="width:${Math.round(x.avg / top * 100)}%"></i></span><b>${x.avg}</b></li>`).join('')}</ul><p class="dash-hint">Average viewers, from ${list.reduce((s, x) => s + x.n, 0)} logged ${unit}.</p>`; };
      const tip = [B.bestDay && `<b>${esc(B.bestDay.label)}s</b> (${B.bestDay.avg} avg over ${B.bestDay.n} streams)`, B.bestHour && `starting around <b>${esc(B.bestHour.label)}</b> (${B.bestHour.avg} avg)`].filter(Boolean).join(', ');
      $('ss-best').innerHTML = `<h3 class="dash-h3">Best time to stream</h3>${tip ? `<p class="dash-best-tip">Your best so far: ${tip}.</p>${B.versus ? `<p class="dash-note">${esc(B.bestDay.label)}s pull <b>${B.versus.times}&times;</b> the viewers of your ${esc(B.versus.label)}s (${B.versus.avg} avg).</p>` : ''}` : '<p class="dash-note">Not enough repeats yet to call a winner. Each day or time needs at least 2 streams.</p>'}
        <details class="dash-job-more"><summary>By day and start time</summary><h4 class="dash-h4">By day</h4>${bars(B.days, 'streams')}${B.hours.length ? `<h4 class="dash-h4">By start time <span class="dash-meta">(from your stream schedule)</span></h4>${bars(B.hours, 'streams that were on the schedule')}` : '<p class="dash-hint">Start times come from the Streams schedule. Streams that weren\u2019t on it only count by day.</p>'}</details>
        <p class="dash-hint">Small numbers swing a lot, so treat this as a hint, not a rule. It gets better the more you log.</p>`;
    }
    $('ss-list').innerHTML = rows.length ? `<div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">Date</th><th scope="col">Avg</th><th scope="col">Peak</th><th scope="col">Follows</th><th scope="col">Subs</th><th scope="col">Chatters</th><th scope="col">Length</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${rows.slice(0, 30).map(r => `<tr><th scope="row">${esc(r.day)}${r.title ? `<small class="dash-meta"> ${esc(r.title)}</small>` : ''}${r.note ? `<br><small class="dash-meta">${esc(r.note)}</small>` : ''}</th><td>${ssNum(r.avg)}</td><td>${ssNum(r.peak)}</td><td>${r.follows == null ? '' : `+${r.follows}`}</td><td>${r.subs == null ? '' : `+${r.subs}`}</td><td>${ssNum(r.chatters)}</td><td>${esc(lenText(r.minutes))}</td>
        <td><button type="button" class="dash-btn dash-small" data-ss-edit="${r.id}">Edit</button> <button type="button" class="dash-btn dash-small dash-danger" data-ss-del="${r.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>` : '';
  }
  const ssFill = (r = {}) => {
    $('ss-day').value = r.day || todayET(); $('ss-title').value = r.title || ''; $('ss-note').value = r.note || ''; $('ss-paste').value = ''; $('ss-read-msg').textContent = '';
    for (const k of ['avg', 'peak', 'follows', 'subs', 'chatters', 'views']) $(`ss-${k}`).value = ssNum(r[k]);
    $('ss-len').value = lenText(r.minutes);
  };
  // New records: celebrate, and offer a one-tap site banner
  const REC = { peak: ['Best peak ever', v => `${v} viewers at once`], avg: ['Best average ever', v => `${v} average viewers`], follows: ['Most new followers in one stream', v => `+${v} followers`], subs: ['Most new subs in one stream', v => `+${v} subs`],
    firstsub: ['First subscriber ever', v => v === 1 ? 'your very first sub' : `your first ${v} subs`] };
  function showRecords(list, day) {
    const box = $('ss-record');
    if (!list.length) { box.hidden = true; return; }
    const top = list[0], line = REC[top.kind][1](top.value);
    const recent = day >= plusDays(todayET(), -3), when = recent ? 'last stream' : `on ${new Date(day + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    const banner = top.kind === 'firstsub' ? `We got our first ${top.value === 1 ? 'subscriber' : 'subscribers'} ${when}! Thank you for believing in the crew.` : `New record: ${line} ${when}! Thanks, crew.`;
    box.innerHTML = `<div class="dash-record-burst" aria-hidden="true">${'<i></i>'.repeat(14)}</div>
      <p class="dash-record-kicker">${top.kind === 'firstsub' ? 'Your first sub!' : `New record${list.length > 1 ? 's' : ''}!`}</p>
      <ul>${list.map(r => `<li><b>${esc(REC[r.kind][0])}:</b> ${esc(REC[r.kind][1](r.value))}${r.kind === 'firstsub' ? '' : ` <span class="dash-meta">(was ${esc(String(r.before))})</span>`}</li>`).join('')}</ul>
      <p class="dash-hint">Show it off? This puts a banner on every page for 2 days:</p><p class="dash-record-banner">&ldquo;${esc(banner)}&rdquo;</p>
      <div class="dash-actions"><button type="button" class="dash-btn dash-primary" id="rec-banner">Put it on the site</button><button type="button" class="dash-btn" id="rec-close">Not now</button></div>`;
    box.hidden = false; box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    $('rec-close').addEventListener('click', () => { box.hidden = true; });
    $('rec-banner').addEventListener('click', async () => {
      const { status, data } = await api('site', { what: 'banner', text: banner, link: 'https://twitch.tv/dismeigh', until: Date.now() + 48 * 3600000 });
      box.hidden = true; flash($('ss-msg'), status === 200 ? 'Banner is up for 2 days. Change it any time in the Site tab.' : (data.error || 'Couldn’t set the banner.'));
    });
  }
  const loadStats = async () => { const d = (await api('streamstats')).data; ssRows = d.stats || []; ssBest = d.best || null; drawStats(); };
  $('ss-new').addEventListener('click', () => { ssEdit = 0; ssFill(); $('ss-form').hidden = false; $('ss-paste').focus(); });
  $('ss-cancel').addEventListener('click', () => { $('ss-form').hidden = true; });
  $('ss-read').addEventListener('click', () => {
    const got = readTwitch($('ss-paste').value), names = { avg: 'average viewers', peak: 'peak viewers', follows: 'new followers', subs: 'new subs', chatters: 'unique chatters', views: 'live views', minutes: 'length' };
    for (const k of ['avg', 'peak', 'follows', 'subs', 'chatters', 'views']) if (got[k] != null) $(`ss-${k}`).value = got[k];
    if (got.minutes != null) $('ss-len').value = lenText(got.minutes);
    const found = Object.keys(got).filter(k => got[k] != null).map(k => names[k]);
    $('ss-read-msg').textContent = found.length ? `Found ${found.join(', ')}. Double-check them before saving.` : 'Couldn’t spot any numbers. Type them in below instead.';
  });
  $('ss-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { status, data } = await api('streamstats', { action: 'save', id: ssEdit, day: $('ss-day').value, title: $('ss-title').value, note: $('ss-note').value, minutes: lenParse($('ss-len').value),
      ...Object.fromEntries(['avg', 'peak', 'follows', 'subs', 'chatters', 'views'].map(k => [k, $(`ss-${k}`).value.trim()])) });
    if (status !== 200) return flash($('ss-msg'), data.error || 'Couldn’t save.');
    ssRows = data.stats || []; ssBest = data.best || null; drawStats(); $('ss-form').hidden = true; flash($('ss-msg'), 'Logged.');
    showRecords(data.records || [], $('ss-day').value);
  });
  $('ss-list').addEventListener('click', async e => {
    const ed = e.target.closest('[data-ss-edit]');
    if (ed) { const r = ssRows.find(x => x.id === Number(ed.dataset.ssEdit)); ssEdit = r.id; ssFill(r); $('ss-form').hidden = false; return $('ss-day').focus(); }
    const del = e.target.closest('[data-ss-del]');
    if (del && confirm('Delete these stats?')) { const { data } = await api('streamstats', { action: 'delete', id: Number(del.dataset.ssDel) }); ssRows = data.stats || []; ssBest = data.best || null; drawStats(); }
  });
  // Go-live alerts for viewers
  function drawGl(d) {
    $('gl-count').textContent = `${d.count} signed up`; $('gl-chip').className = `dash-chip ${d.count ? 'dash-chip-ok' : ''}`;
    if (document.activeElement !== $('gl-message')) $('gl-message').value = d.message || ''; $('gl-auto').checked = !!d.auto;
    const nw = d.pings?.news, ng = d.pings?.nights;
    $('gl-topics').innerHTML = `<b>${d.nightsCount || 0}</b> want game night pings &middot; <b>${d.newsCount || 0}</b> want big news.${nw ? ` Last big news: ${esc(when(new Date(nw.at).toISOString()))}, sent to ${nw.sent} of ${nw.total}.` : ''}${ng ? ` Last game night ping: ${esc(when(new Date(ng.at).toISOString()))}.` : ''}`;
    const j = d.job; if (j) $('gl-msg').textContent = `Last alert: ${when(new Date(j.at).toISOString())}, sent to ${j.sent} of ${j.total}${j.done ? '' : ' (still sending)'}.`;
  }
  const loadGl = async () => drawGl((await api('golive')).data);
  $('gl-news-send').addEventListener('click', async () => {
    const msg = $('gl-news').value.trim(); if (!msg) return flash($('gl-news-msg'), 'Write the message first.');
    if (!confirm(`Send this to everyone who picked big news?\n\n"${msg}"\n\nYou can only send one a week.`)) return;
    const r = await api('golive', { action: 'news', message: msg, url: $('gl-news-url').value.trim() });
    drawGl(r.data); flash($('gl-news-msg'), r.status === 200 ? 'Sending now.' : r.data.error || 'Couldn\u2019t send.');
    if (r.status === 200) { $('gl-news').value = ''; $('gl-news-url').value = ''; }
  });
  $('gl-save').addEventListener('click', async () => { const { data } = await api('golive', { action: 'settings', auto: $('gl-auto').checked, message: $('gl-message').value }); drawGl(data); flash($('gl-msg'), 'Saved.'); });
  $('gl-send').addEventListener('click', async e => {
    const btn = e.currentTarget; btn.disabled = true;
    try {
      let { data } = await api('golive', { action: 'start', message: $('gl-message').value });
      if (data.skipped && !confirm('An alert already went out in the last 3 hours. Send another one anyway?')) { drawGl(data); return; }
      if (data.skipped) data = (await api('golive', { action: 'start', message: $('gl-message').value, force: true })).data;
      for (let i = 0; i < 400 && data.job && !data.job.done; i++) { drawGl(data); data = (await api('golive', { action: 'work' })).data; }
      drawGl(data); flash($('gl-msg'), `Sent to ${data.job?.sent ?? 0} viewer${data.job?.sent === 1 ? '' : 's'}.`);
    } finally { btn.disabled = false; }
  });
  // Death counter
  let dc = null, dcBusy = false;
  function drawDc() {
    if (!dc) return;
    const on = !!dc.game;
    $('dc-run').hidden = !on; $('dc-form').hidden = on && !$('dc-form').dataset.open;
    $('dc-game').textContent = dc.game; $('dc-count').textContent = dc.count.toLocaleString('en-US');
    $('dc-home').checked = !!dc.home;
    $('dc-runs').innerHTML = dc.runs.length ? dc.runs.map(r => `<li class="dash-row"><div class="dash-row-main"><b>${esc(r.game)}</b> <span class="dash-meta">${r.count.toLocaleString('en-US')} death${r.count === 1 ? '' : 's'} · ${esc(new Date(r.since || r.ended).toLocaleDateString())} – ${esc(new Date(r.ended).toLocaleDateString())}</span></div></li>`).join('')
      + '<li><button type="button" class="dash-btn dash-small" id="dc-clear">Clear past runs</button></li>' : '<li class="dash-note">None yet. When you start a new game, the old count lands here.</li>';
  }
  const dcAct = async body => {
    if (dcBusy) return; dcBusy = true;
    try { const { status, data } = await api('deaths', body); if (status !== 200) flash($('dc-msg'), data.error || 'Couldn\u2019t save.'); else dc = data.deaths; } catch { flash($('dc-msg'), 'Couldn\u2019t save. Check your connection.'); }
    dcBusy = false; drawDc();
  };
  const loadDc = async () => { dc = (await api('deaths')).data.deaths; drawDc(); };
  // Taps show right away; quick taps are bundled into one save so none get lost
  let dcPending = 0, dcTimer = 0;
  const dcFlush = async () => {
    if (dcBusy) { dcTimer = setTimeout(dcFlush, 150); return; }
    const n = dcPending; dcPending = 0; if (!n) return;
    await dcAct({ action: 'add', n });
    if (dcPending && dc) { dc.count = Math.max(0, dc.count + dcPending); drawDc(); }
  };
  const dcBump = n => {
    if (!dc?.game || (n < 0 && dc.count === 0)) return;
    dc.count = Math.max(0, dc.count + n); dcPending += n; $('dc-count').textContent = dc.count.toLocaleString('en-US');
    $('dc-count').classList.remove('is-bump'); void $('dc-count').offsetWidth; $('dc-count').classList.add('is-bump');
    clearTimeout(dcTimer); dcTimer = setTimeout(dcFlush, Math.abs(dcPending) >= 40 ? 0 : 250);
  };
  $('dc-add').addEventListener('click', () => dcBump(1));
  $('dc-sub').addEventListener('click', () => dcBump(-1));
  const dcOpen = rename => { const f = $('dc-form'); f.dataset.open = rename ? 'rename' : 'new'; f.hidden = false; $('dc-go').textContent = rename ? 'Save name' : 'Start counting'; $('dc-game-in').value = rename ? dc.game : ''; $('dc-game-in').focus(); };
  $('dc-new').addEventListener('click', () => dcOpen(false));
  $('dc-rename').addEventListener('click', () => dcOpen(true));
  $('dc-cancel').addEventListener('click', () => { delete $('dc-form').dataset.open; drawDc(); });
  $('dc-form').addEventListener('submit', async e => { e.preventDefault(); const rename = $('dc-form').dataset.open === 'rename'; delete $('dc-form').dataset.open; await dcAct({ action: rename ? 'rename' : 'start', game: $('dc-game-in').value }); });
  $('dc-set').addEventListener('click', () => { const v = prompt('Set the death count to:', dc?.count ?? 0); if (v !== null && v.trim() !== '') dcAct({ action: 'set', count: Number(v.replace(/,/g, '')) }); });
  $('dc-end').addEventListener('click', () => { if (confirm('End this run? The count is saved in Past runs and the overlay hides.')) dcAct({ action: 'end' }); });
  $('dc-home').addEventListener('change', e => dcAct({ action: 'home', on: e.target.checked }));
  $('dc-runs').addEventListener('click', e => { if (e.target.id === 'dc-clear' && confirm('Clear all past runs?')) dcAct({ action: 'clearRuns' }); });
  // + and - keys count while the card is on screen (not while typing)
  document.addEventListener('keydown', e => {
    if (!dc?.game || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const r = $('dc-run').getBoundingClientRect(); if (!r.height || r.bottom < 0 || r.top > innerHeight) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); dcBump(1); } else if (e.key === '-' || e.key === '_') { e.preventDefault(); dcBump(-1); }
  });
  // ---------- Game nights ----------
  let gnNights = [], gnChamps = [], gnEdit = 0;
  const gnLocal = ms => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  function drawGn() {
    const now = Date.now();
    $('gn-list').innerHTML = gnNights.length ? gnNights.map(n => `<div class="dash-gn${n.at < now ? ' is-past' : ''}">
      <p><b>${esc(n.game)}</b>${n.title && n.title !== 'Crew game night' ? ` &middot; ${esc(n.title)}` : ''} <span class="dash-meta">${esc(new Date(n.at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}${n.at < now ? ' (past)' : ''}</span></p>
      <p class="dash-meta">${n.signups.length} of ${n.slots} spots taken${n.open ? '' : ' &middot; sign-ups closed'}${n.note ? ` &middot; ${esc(n.note)}` : ''}</p>
      ${n.signups.length ? `<ul class="dash-gn-who">${n.signups.map(u => `<li>${esc(u.name)} <button type="button" class="dash-btn dash-small" data-gn-kick="${u.id}" aria-label="Remove ${esc(u.name)}">Remove</button></li>`).join('')}</ul>` : ''}
      ${n.waitlist.length ? `<p class="dash-meta">Waitlist (moves up on its own when a spot opens):</p><ul class="dash-gn-who is-wait">${n.waitlist.map((u, i) => `<li>#${i + 1} ${esc(u.name)} <button type="button" class="dash-btn dash-small" data-gn-kick="${u.id}" aria-label="Remove ${esc(u.name)} from the waitlist">Remove</button></li>`).join('')}</ul>` : ''}
      ${n.champ ? `<p class="dash-gn-champ">&#127942; ${n.champ.winner ? `<b>${esc(n.champ.winner)}</b>` : ''}${n.champ.moment ? ` &ldquo;${esc(n.champ.moment)}&rdquo;` : ''}</p>` : ''}
      <details class="dash-job-more" data-gn-hof="${n.id}"><summary>${n.champ ? 'Edit Hall of Fame entry' : 'Add to the Hall of Fame'}</summary>
        <div class="dash-two"><div><label for="gn-w-${n.id}">Winner <span>(optional)</span></label><input id="gn-w-${n.id}" maxlength="32" value="${esc(n.champ?.winner || '')}"></div>
        <div><label for="gn-m-${n.id}">Best moment <span>(optional)</span></label><input id="gn-m-${n.id}" maxlength="140" value="${esc(n.champ?.moment || '')}"></div></div>
        <div class="dash-actions"><button type="button" class="dash-btn dash-small dash-primary" data-gn-champ="${n.id}">Save</button></div>
        <p class="dash-hint">Shows on the home page. Leave both empty and save to take it down. Only use names people are happy to have shown.</p></details>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small" data-gn-edit="${n.id}">Edit</button><button type="button" class="dash-btn dash-small" data-gn-toggle="${n.id}">${n.open ? 'Close sign-ups' : 'Reopen sign-ups'}</button>${n.signups.length ? `<button type="button" class="dash-btn dash-small" data-gn-copy="${n.id}">Copy names</button>` : ''}<button type="button" class="dash-btn dash-small dash-danger" data-gn-del="${n.id}">Delete</button></div></div>`).join('')
      : '<p class="dash-note">No game nights yet. Post one and it shows up on the home page.</p>';
    const loose = gnChamps.filter(c => !c.night);
    $('gn-list').insertAdjacentHTML('beforeend', loose.length ? `<h3 class="dash-h3">Hall of Fame from older nights</h3><ul class="dash-gn-who">${loose.map(c => `<li>${esc(c.game)}: ${esc(c.winner || c.moment)} <button type="button" class="dash-btn dash-small dash-danger" data-gn-unchamp="${c.id}">Remove</button></li>`).join('')}</ul>` : '');
  }
  // ---------- Giveaways (fair draw, see lib/giveaways.js) ----------
  let gws = [], gwEdit = 0;
  const gwWhen = iso => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const GWS = { open: 'Running', closed: 'Ended, ready to draw', drawn: 'Drawn' };
  function drawGw() {
    $('gw-body').innerHTML = gws.length ? `<ul class="dash-list">${gws.map(g => `<li class="dash-row" data-focus="gw-${g.id}"><div class="dash-row-main"><b>${esc(g.title)}</b> <span class="dash-meta">${esc(GWS[g.status] || g.status)} · ends ${esc(gwWhen(g.endsAt))}</span>
        <p>${esc(g.prize)}</p>
        ${g.winners.length ? `<p class="dash-signed">${g.winners.map(w => `Round ${w.round}: ticket #${w.ticket}, <b>${esc(w.name)}</b>`).join('<br>')}</p>` : ''}
        <details><summary>${g.entriesGone ? 'Entries deleted (30 days passed)' : `${g.entries.length} ${g.entries.length === 1 ? 'entry' : 'entries'}`}</summary>${g.entries.length ? `<ul class="dash-gw-entries">${g.entries.map(e => `<li>#${e.ticket} ${esc(e.name)}${g.status !== 'drawn' ? ` <button type="button" class="dash-btn dash-small dash-danger" data-gw="removeEntry" data-id="${g.id}" data-ticket="${e.ticket}">Remove</button>` : ''}</li>`).join('')}</ul>` : '<p class="dash-note">No entries yet.</p>'}</details></div>
        <div class="dash-row-actions">${g.status === 'open' ? `<button type="button" class="dash-btn dash-small" data-gw="edit" data-id="${g.id}">Edit</button><button type="button" class="dash-btn dash-small" data-gw="close" data-id="${g.id}">End now</button>` : ''}
          ${g.status === 'closed' ? `<button type="button" class="dash-btn dash-small dash-primary" data-gw="draw" data-id="${g.id}">Draw the winner</button>` : ''}
          ${g.status === 'drawn' && g.winners.length < g.entries.length ? `<button type="button" class="dash-btn dash-small" data-gw="reroll" data-id="${g.id}">Draw again (no answer)</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-danger" data-gw="delete" data-id="${g.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No giveaways yet.</p>';
  }
  const loadGw = async () => { const r = await api('giveaways'); if (r.status === 200) { gws = r.data.giveaways || []; drawGw(); } };
  const gwLocal = iso => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  $('gw-new').addEventListener('click', () => { gwEdit = 0; $('gw-form').reset(); const t = new Date(Date.now() + 7 * 86400000); t.setHours(20, 0, 0, 0); $('gw-ends').value = gwLocal(t.toISOString()); $('gw-form').hidden = false; $('gw-title').focus(); });
  $('gw-cancel').addEventListener('click', () => { $('gw-form').hidden = true; });
  $('gw-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { status, data } = await api('giveaways', { action: gwEdit ? 'edit' : 'create', id: gwEdit, title: $('gw-title').value, prize: $('gw-prize').value, rules: $('gw-rules').value, endsAt: new Date($('gw-ends').value).toISOString() });
    if (status !== 200) return flash($('gw-msg'), data.error || 'Couldn’t save.');
    $('gw-form').hidden = true; gws = data.giveaways; drawGw(); flash($('gw-msg'), gwEdit ? 'Saved.' : 'It’s live at /giveaway/. Share the link!');
  });
  $('gw-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-gw]'); if (!b) return;
    const id = Number(b.dataset.id), g = gws.find(x => x.id === id), act = b.dataset.gw;
    if (act === 'edit') { gwEdit = id; $('gw-title').value = g.title; $('gw-prize').value = g.prize; $('gw-rules').value = g.rules; $('gw-ends').value = gwLocal(g.endsAt); $('gw-form').hidden = false; $('gw-title').focus(); return; }
    if (act === 'delete' && !confirm('Delete this giveaway and all its entries? This can’t be undone.')) return;
    if (act === 'close' && !confirm('End it now? No more entries after this.')) return;
    if (act === 'removeEntry' && !confirm(`Remove ticket #${b.dataset.ticket}? It won\u2019t be in the draw.`)) return;
    if (act === 'reroll' && !confirm('Draw a new winner? Do this if the last winner didn’t answer.')) return;
    const { status, data } = await api('giveaways', { action: act, id, ticket: Number(b.dataset.ticket) || 0 });
    if (status !== 200) return flash($('gw-msg'), data.error || 'Couldn’t do that.');
    gws = data.giveaways; drawGw();
    flash($('gw-msg'), data.winner ? `Ticket #${data.winner.ticket} won: ${data.winner.name}. Message them on Discord!` : 'Done.');
  });
  const loadGn = async () => { const d = (await api('gamenights')).data; gnNights = d.nights || []; gnChamps = d.champs || []; drawGn(); };
  const gnSend = async body => { const r = await api('gamenights', body); if (r.status !== 200) { flash($('gn-msg'), r.data.error || 'Could not save.'); return false; } gnNights = r.data.nights; gnChamps = r.data.champs || []; drawGn(); return true; };
  const gnOpen = (n = {}) => { gnEdit = n.id || 0; $('gn-form').hidden = false; $('gn-game').value = n.game || ''; $('gn-title').value = n.title || ''; $('gn-at').value = n.at ? gnLocal(n.at) : ''; $('gn-mins').value = n.minutes || 120; $('gn-slots').value = n.slots || 4; $('gn-note').value = n.note || ''; $('gn-game').focus(); };
  $('gn-new').addEventListener('click', () => gnOpen());
  $('gn-cancel').addEventListener('click', () => { $('gn-form').hidden = true; });
  $('gn-form').addEventListener('submit', async e => {
    e.preventDefault();
    const at = new Date($('gn-at').value).getTime();
    if (await gnSend({ action: 'save', id: gnEdit, game: $('gn-game').value, title: $('gn-title').value, at, minutes: $('gn-mins').value, slots: $('gn-slots').value, note: $('gn-note').value })) { $('gn-form').hidden = true; flash($('gn-msg'), 'Saved. It\u2019s on the home page.'); }
  });
  $('gn-list').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.gnEdit) gnOpen(gnNights.find(n => n.id === Number(d.gnEdit)));
    if (d.gnToggle) gnSend({ action: 'toggle', id: d.gnToggle });
    if (d.gnKick) gnSend({ action: 'kick', signup: d.gnKick });
    if (d.gnChamp) { if (await gnSend({ action: 'champ', id: d.gnChamp, winner: $(`gn-w-${d.gnChamp}`).value, moment: $(`gn-m-${d.gnChamp}`).value })) flash($('gn-msg'), 'Hall of Fame updated.'); }
    if (d.gnUnchamp && confirm('Remove this Hall of Fame entry?')) gnSend({ action: 'champHide', champ: d.gnUnchamp });
    if (d.gnDel && confirm('Delete this game night and its sign-ups?')) gnSend({ action: 'delete', id: d.gnDel });
    if (d.gnCopy) { const n = gnNights.find(x => x.id === Number(d.gnCopy)); try { await navigator.clipboard.writeText(n.signups.map(u => u.name).join('\n')); flash($('gn-msg'), 'Names copied.'); } catch { flash($('gn-msg'), 'Could not copy.'); } }
  });
  loaders.streams = async () => { stBoard = (await api('streams')).data; drawStreams(); sgReady.then(drawGraphic); ck = (await api('checklist')).data; drawCk(); loadStats(); loadGl(); loadDc(); loadGn(); loadGw(); loadPlans(); loadStreak(); };
  $('st-new').addEventListener('click', () => { stEdit = 'new'; drawStreams(); $('sf-title').focus(); });
  $('st-body').addEventListener('change', e => {
    if (e.target.id !== 'sf-repeat') return;
    const w = e.target.value === 'weekly';
    document.querySelectorAll('#st-body .sf-weekly').forEach(x => { x.hidden = !w; });
    $('sf-date-l').textContent = w ? 'Starting' : 'Date';
  });
  $('st-body').addEventListener('click', async e => {
    if (e.target.closest('[data-st-cancel]')) { stEdit = null; return drawStreams(); }
    const ed = e.target.closest('[data-st-edit]'); if (ed) { stEdit = Number(ed.dataset.stEdit); drawStreams(); return $('sf-title').focus(); }
    const del = e.target.closest('[data-st-del]'); if (del && confirm('Delete this stream? (To cancel just one night, use "Cancel" under Coming up instead.)')) { await stAct({ action: 'delete', id: Number(del.dataset.stDel) }); return flash($('st-msg'), 'Deleted.'); }
    const sk = e.target.closest('[data-st-skip]');
    if (sk) { const v = $(`sk-${sk.dataset.stSkip}`).value; if (!v) return flash($('st-msg'), 'Pick the date to skip first.'); if (await stAct({ action: 'skip', id: Number(sk.dataset.stSkip), date: v })) flash($('st-msg'), `Skipping ${fmtDay(v)}. It’s off the schedule.`); return; }
    const un = e.target.closest('[data-st-unskip]'); if (un && await stAct({ action: 'unskip', id: Number(un.dataset.stUnskip), date: un.dataset.date })) flash($('st-msg'), `${fmtDay(un.dataset.date)} is back on.`);
  });
  $('st-up').addEventListener('click', async e => {
    const x = e.target.closest('[data-st-x]'); if (x) { stCancel = x.dataset.stX; stLate = null; drawStreams(); return $('stx-note')?.focus(); }
    if (e.target.closest('[data-st-xno]')) { stCancel = stLate = null; return drawStreams(); }
    const lt = e.target.closest('[data-st-late]'); if (lt) { stLate = lt.dataset.stLate; stCancel = null; drawStreams(); return $('stl-min')?.focus(); }
    if (e.target.closest('[data-st-ontime]') && await stAct({ action: 'ontime' })) return flash($('st-upmsg'), 'Back on the normal time.');
    const bk = e.target.closest('[data-st-back]');
    if (bk && await stAct({ action: 'uncancel', id: Number(bk.dataset.stBack), date: bk.dataset.date })) flash($('st-upmsg'), `${fmtDay(bk.dataset.date)} is back on the schedule.`);
  });
  $('st-up').addEventListener('submit', async e => {
    const lf = e.target.closest('[data-st-lform]');
    if (lf) {
      e.preventDefault();
      const [id, date] = lf.dataset.stLform.split('|'), tell = !!$('stl-tell')?.checked, minutes = Number($('stl-min').value);
      lf.querySelector('[type=submit]').disabled = true; stLate = null;
      const d = await stAct({ action: 'late', id: Number(id), date, minutes, note: $('stl-note').value, tell });
      if (!d) { drawStreams(); return; }
      return flash($('st-upmsg'), `Pushed back ${minutes} minutes. The countdown and home page show the new time.${tell ? (d.told?.ok ? ' The heads-up is going out.' : ` The heads-up didn\u2019t go out: ${d.told?.error || 'try again later.'}`) : ''}`);
    }
    const f = e.target.closest('[data-st-xform]'); if (!f) return; e.preventDefault();
    const [id, date] = f.dataset.stXform.split('|'), tell = !!$('stx-tell')?.checked;
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    stCancel = null;
    const d = await stAct({ action: 'cancel', id: Number(id), date, note: $('stx-note').value, tell });
    if (!d) { btn.disabled = false; return; }
    flash($('st-upmsg'), `${fmtDay(date)} is cancelled. The home page says so now.${tell ? (d.told?.ok ? ' The heads-up is going out.' : ` The heads-up didn\u2019t go out: ${d.told?.error || 'try again later.'}`) : ''}`);
  });
  $('st-body').addEventListener('submit', async e => {
    const f = e.target.closest('[data-st-form]'); if (!f) return; e.preventDefault();
    const d = await stAct({ action: 'save', id: Number(f.dataset.stForm) || 0, title: $('sf-title').value, repeat: $('sf-repeat').value, date: $('sf-date').value, time: $('sf-time').value,
      minutes: Number($('sf-len').value), days: [...f.querySelectorAll('.dash-days input:checked')].map(x => x.value), until: $('sf-until').value, link: $('sf-link').value, note: $('sf-note').value });
    if (d) { stEdit = null; drawStreams(); flash($('st-msg'), 'Saved. It’s on the site now.'); }
  });


  // Booth mode link: which clips play
  const boothLink = () => { const on = [...document.querySelectorAll('#booth-clips input:checked')].map(x => x.value); $('booth-open').href = `/booth/?clips=${on.length ? on.map(v => encodeURIComponent(v.replace(/[^\w-]/g, ''))).join(',') : 'none'}`; try { localStorage.setItem('dm-booth-clips', on.join(',') || 'none'); } catch {} };
  try { const saved = localStorage.getItem('dm-booth-clips'); if (saved) document.querySelectorAll('#booth-clips input').forEach(x => { x.checked = saved !== 'none' && saved.split(',').includes(x.value); }); } catch {}
  $('booth-clips').addEventListener('change', boothLink); boothLink();
  // Site feedback
  let fbRows = [];
  const FBT = { bug: 'Bug', idea: 'Idea', other: 'Other' };
  function drawFb() {
    $('fbk-body').innerHTML = fbRows.length ? `<ul class="dash-list">${fbRows.map(f => `
      <li class="dash-row${f.done ? ' is-hidden' : ''}" data-focus="fb-${f.id}"><div class="dash-row-main"><b>${esc(FBT[f.type] || 'Other')}</b> <span class="dash-meta">${esc(when(f.at))}${f.done ? ' · done' : ''}</span>
        <p class="dash-note-text">${esc(f.message)}</p>
        <p class="dash-req-meta">${f.page ? `Page: <a href="${esc(f.page)}" target="_blank" rel="noopener">${esc(f.page)}</a> · ` : ''}${f.width ? `${f.width}px wide · ` : ''}${esc(f.browser || '')}${f.contact ? ` · Reply to: <b>${esc(f.contact)}</b>` : ''}</p></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-fbk="${f.done ? 'undone' : 'done'}" data-id="${f.id}">${f.done ? 'Not done' : 'Done'}</button><button type="button" class="dash-btn dash-small dash-danger" data-fbk="delete" data-id="${f.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No feedback yet.</p>';
  }
  const loadFb = async () => { fbRows = (await api('feedback')).data.feedback || []; drawFb(); };
  $('fbk-refresh').addEventListener('click', loadFb);
  $('fbk-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-fbk]'); if (!b) return;
    if (b.dataset.fbk === 'delete' && !confirm('Delete this note?')) return;
    const { status, data } = await api('feedback', { action: b.dataset.fbk, id: Number(b.dataset.id) });
    if (status !== 200) return flash($('fbk-msg'), data.error || 'Couldn’t save.');
    fbRows = data.feedback || []; drawFb();
  });
  // Link taps
  async function loadClicks() {
    const d = (await api(`clicks?days=${$('lc-days').value}`)).data, list = d.links || [], top = Math.max(1, ...list.map(x => x.n));
    const pages = d.pages || [], pname = p => p === '/' ? 'Home' : p.replace(/^\/|\/$/g, '').replace(/^./, c => c.toUpperCase());
    const best = pages.filter(p => p.views >= 20 && p.rate !== null).sort((a, b) => b.rate - a.rate)[0];
    $('lp-body').innerHTML = pages.length ? `${best ? `<p class="dash-note">Best at turning visits into Twitch taps: <b>${esc(pname(best.page))}</b> (${best.rate}% of its visits).</p>` : ''}
      <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">Page</th><th scope="col">Twitch</th><th scope="col">Discord</th><th scope="col">Ko-fi</th><th scope="col">Visits</th><th scope="col">Twitch rate</th></tr></thead>
      <tbody>${pages.map(p => `<tr><th scope="row">${esc(pname(p.page))}</th><td>${p.Twitch}</td><td>${p.Discord}</td><td>${p['Ko-fi']}</td><td>${p.views || '–'}</td><td>${p.rate === null ? '–' : `${p.rate}%`}</td></tr>`).join('')}</tbody></table></div>
      <p class="dash-hint">Counted from today on. Rates show once a page has a few visits; small numbers jump around, so look at 30 or 90 days.</p>`
      : '<p class="dash-note">Nothing yet. Every Twitch, Discord or Ko-fi tap from now on is counted with the page it happened on.</p>';
    $('lc-body').innerHTML = list.length ? `<ul class="dash-bars dash-bars-wide">${list.map(x => `<li><span>${esc(x.name)}</span><span class="dash-bar"><i style="width:${Math.round(x.n / top * 100)}%"></i></span><b>${x.n}</b></li>`).join('')}</ul>` : '<p class="dash-note">No taps counted yet in this range.</p>';
  }
  $('lc-days').addEventListener('change', loadClicks);
  // Business card funnel: scans, which path they picked, what they did after
  async function loadCard() {
    const { status, data: d } = await api(`card?days=${$('cf-days').value}`);
    if (status !== 200) { $('cf-body').innerHTML = '<p class="dash-note">Couldn\u2019t load the card numbers.</p>'; return; }
    if (!d.scans && ![...d.picks, ...d.actions].some(x => x.n)) { $('cf-body').innerHTML = '<p class="dash-note">No scans yet in this range. Once your cards are out, every scan shows up here.</p>'; return; }
    const pct = n => d.scans ? ` <small>(${Math.round(n / d.scans * 100)}%)</small>` : '';
    const bars = list => { const top = Math.max(1, ...list.map(x => x.n)); return `<ul class="dash-bars dash-bars-wide">${list.map(x => `<li><span>${esc(x.name)}</span><span class="dash-bar"><i style="width:${Math.round(x.n / top * 100)}%"></i></span><b>${x.n}</b></li>`).join('')}</ul>`; };
    const won = d.actions.filter(x => ['quote', 'collab', 'sponsor'].includes(x.key)).reduce((a, x) => a + x.n, 0);
    $('cf-body').innerHTML = `<div class="dash-stats"><div class="dash-stat"><span class="dash-stat-k">Scans</span><b>${d.scans}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Saved your contact</span><b>${d.picks.find(x => x.key === 'save').n}${pct(d.picks.find(x => x.key === 'save').n)}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Requests sent</span><b>${won}${pct(won)}</b></div></div>
      <h3 class="dash-h3">Where they went</h3>${bars(d.picks.filter(x => x.key !== 'save'))}
      <h3 class="dash-h3">What they did after</h3>${bars(d.actions)}`;
  }
  $('cf-days').addEventListener('change', loadCard);
  // Free check-ups (/checkup/)
  async function loadCheckups() {
    const { status, data: d } = await api(`checkups?days=${$('ck-days').value}`);
    if (status !== 200) { $('ck-body').innerHTML = '<p class="dash-note">Couldn\u2019t load the check-up numbers.</p>'; return; }
    const n = k => d.counts.find(x => x.key === k)?.n || 0, runs = n('discord') + n('web'), won = n('discord_quote') + n('web_quote');
    if (!runs && !won) { $('ck-body').innerHTML = '<p class="dash-note">No check-ups yet in this range. Share /checkup/ in your Discord, bios and DMs.</p>'; return; }
    $('ck-body').innerHTML = `<div class="dash-stats"><div class="dash-stat"><span class="dash-stat-k">Discord check-ups</span><b>${n('discord')}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Website check-ups</span><b>${n('web')}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Scores shared</span><b>${n('discord_share') + n('web_share')}</b></div>
      <div class="dash-stat"><span class="dash-stat-k">Became quote requests</span><b>${won}${runs ? ` <small>(${Math.round(won / runs * 100)}%)</small>` : ''}</b></div></div>`;
  }
  $('ck-days').addEventListener('change', loadCheckups);
  // ---------- Weekly goals ----------
  let wg = null;
  function drawGoals(d) {
    wg = d; $('wg-week').textContent = `Week of ${new Date(d.weekOf + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
    if (!d.set) { $('wg-body').innerHTML = '<p class="dash-note">No goals yet. Set a few weekly targets (like 3 streams and 2 Shorts) and this card tracks them for you.</p>'; return; }
    const rows = Object.entries(d.goals).filter(([, n]) => n).map(([k, n]) => {
      const have = d.progress[k], pct = Math.min(100, Math.round(have / n * 100));
      return `<li class="${have >= n ? 'is-done' : ''}"><span>${esc(d.kinds[k])}</span><span class="dash-bar" role="img" aria-label="${have} of ${n}"><i style="width:${pct}%"></i></span><b>${have} of ${n}${have >= n ? ' \u2713' : ''}</b></li>`;
    }).join('');
    $('wg-body').innerHTML = `<ul class="dash-bars dash-bars-wide dash-goal-bars">${rows}</ul>
      <p class="dash-goal-streak">${d.done ? '\ud83c\udf89 Every goal hit this week!' : ''} ${d.streak ? `\ud83d\udd25 <b>${d.streak}</b>-week streak${d.best > d.streak ? ` (best: ${d.best})` : ''}` : d.weeks ? 'Streak: 0 weeks. This week can start a new one.' : 'Your streak starts counting after your first full week.'}</p>`;
  }
  const loadGoals = async () => { const r = await api('goals'); if (r.status === 200) drawGoals(r.data); };
  $('wg-edit').addEventListener('click', () => { $('wg-form').hidden = false; for (const k of ['streams', 'shorts', 'posts', 'answers']) $(`wg-${k}`).value = wg?.goals?.[k] || 0; $('wg-streams').focus(); });
  $('wg-cancel').addEventListener('click', () => { $('wg-form').hidden = true; });
  $('wg-form').addEventListener('submit', async e => {
    e.preventDefault();
    const r = await api('goals', Object.fromEntries(['streams', 'shorts', 'posts', 'answers'].map(k => [k, Number($(`wg-${k}`).value) || 0])));
    if (r.status === 200) { $('wg-form').hidden = true; drawGoals(r.data); }
  });

  // Today: the one card to check first
  async function loadToday() {
    loadGoals();
    $('td-date').textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const get = p => api(p).then(r => r.data).catch(() => ({}));
    const [sched, ckd, ask, cl, co, fbk, sug, rvw, gn, stl, lg, ks, ibx] = await Promise.all([fetch('/api/schedule', { cache: 'no-store' }).then(r => r.json()).catch(() => ({})), get('checklist'), get('ask'), get('clients'), get('collab'), get('feedback'), get('suggest'), get('reviews'), get('gamenights'), get('stale'), get('log'), get('kill'), get('inbox')]);
    const items = [], next = sched.next;
    if (ibx?.count) items.push({ tab: 'overview', icon: '\ud83d\udce5', text: `Inbox: <b>${ibx.count}</b> waiting on you (just below)` });
    const todayKey = todayET(), nextDay = next ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(next.start)) : '';
    if (next) items.push({ tab: 'streams', icon: next.live ? '🔴' : '📺', text: next.live ? `Live now: <b>${esc(next.title)}</b>` : `${nextDay === todayKey ? 'Streaming today' : 'Next stream'}: <b>${esc(next.title)}</b>, ${esc(etWhen(next.start))} ET` });
    else items.push({ tab: 'streams', icon: '📺', text: 'No streams on the schedule. Add some in the Streams tab.' });
    if (nextDay === todayKey && !next.live && ckd.items) { const d = ckd.done.length, t = ckd.items.length; items.push({ tab: 'streams', icon: d === t ? '✅' : '☐', text: d === t ? 'Pre-stream checklist done. Ready to go live.' : `Pre-stream checklist: <b>${d} of ${t}</b> done` }); }
    const gnSoon = (gn.nights || []).filter(n => n.at > Date.now() && n.at < Date.now() + 36 * 3600000).sort((a, b) => a.at - b.at)[0];
    if (gnSoon) items.push({ tab: 'streams', icon: '🎮', text: `Game night: <b>${esc(gnSoon.game)}</b> ${esc(new Date(gnSoon.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}, ${gnSoon.signups.length} of ${gnSoon.slots} spots taken` });
    const pausedNow = Object.values(ks.switches || {}).filter(x => x.on).map(x => x.label);
    if (pausedNow.length) items.unshift({ tab: 'security', icon: '\u23f8\ufe0f', text: `Still paused: <b>${esc(pausedNow.join(', '))}</b>. Turn it back on when things calm down.` });
    const heldLog = (lg.entries || []).filter(e => e.held).length;
    if (heldLog) items.push({ tab: 'guestbook', icon: '\ud83d\udee1\ufe0f', text: `<b>${heldLog}</b> Ship\u2019s Log entr${heldLog === 1 ? 'y is' : 'ies are'} waiting for your OK (troll-wave shield)` });
    const flagged = (lg.entries || []).filter(e => e.reports && e.hidden && !e.held).length;
    if (flagged) items.push({ tab: 'guestbook', icon: '\u2691', text: `<b>${flagged}</b> Ship\u2019s Log entr${flagged === 1 ? 'y was' : 'ies were'} hidden after reports. Check ${flagged === 1 ? 'it' : 'them'}` });
    const waiting = (ask.questions || []).filter(q => !q.answered_at).length; if (waiting) items.push({ tab: 'guestbook', icon: '❓', text: `<b>${waiting}</b> question${waiting === 1 ? '' : 's'} waiting for an answer` });
    const newReq = (cl.requests || []).filter(r => r.status === 'new').length; if (newReq) items.push({ tab: 'clients', icon: '📥', text: `<b>${newReq}</b> new quote request${newReq === 1 ? '' : 's'}` });
    const newCo = (co.collabs || []).filter(c => !c.replied).length; if (newCo) items.push({ tab: 'clients', icon: '🤝', text: `<b>${newCo}</b> collab request${newCo === 1 ? '' : 's'} to answer` });
    const newRv = (rvw.reviews || []).filter(r => r.status === 'new').length; if (newRv) items.push({ tab: 'clients', icon: '⭐', text: `<b>${newRv}</b> client review${newRv === 1 ? '' : 's'} waiting for your OK` });
    const newFb = (fbk.feedback || []).filter(f => !f.done).length; if (newFb) items.push({ tab: 'overview', icon: '\ud83d\udee0\ufe0f', text: `<b>${newFb}</b> site feedback note${newFb === 1 ? '' : 's'} to read` });
    const newSug = (sug.suggestions || []).length; if (newSug) items.push({ tab: 'content', icon: '\ud83d\udcac', text: `<b>${newSug}</b> quote or clip suggestion${newSug === 1 ? '' : 's'} waiting` });
    const dueSoon = (cl.jobs || []).filter(j => j.due && j.stage !== 'done' && j.due <= plusDays(todayKey, 3)).length; if (dueSoon) items.push({ tab: 'clients', icon: '⏰', text: `<b>${dueSoon}</b> job${dueSoon === 1 ? '' : 's'} due in the next 3 days` });
    // Getting stale: things that make the site look abandoned if they sit too long. Each can be dismissed for 30 days.
    const nudges = [...(stl.nudges || [])], now = Date.now();
    if (next && !(sched.upcoming || []).some(e => Date.parse(e.start) < now + 7 * 86400000)) nudges.push({ key: `nosched:${todayKey}`, tab: 'streams', icon: '\ud83d\uddd3\ufe0f', text: 'Nothing on the schedule for the next 7 days. The home page looks quiet without it.' });
    const oldQ = (ask.questions || []).filter(q => !q.answered_at && now - q.at > 14 * 86400000).length;
    if (oldQ) nudges.push({ key: `oldask:${oldQ}`, tab: 'guestbook', icon: '\u23f3', text: `<b>${oldQ}</b> question${oldQ === 1 ? ' has' : 's have'} waited over 2 weeks. Answer, put up for votes, or delete?` });
    for (const n of (gn.nights || []).filter(n => n.open && n.at > now && n.at < now + 48 * 3600000 && !n.signups.length)) nudges.push({ key: `gnempty:${n.id}`, tab: 'streams', icon: '\ud83d\udce3', text: `Nobody has signed up for <b>${esc(n.game)}</b> game night yet. Worth a shout-out on stream or Discord?` });
    const hidden = (() => { try { return JSON.parse(localStorage.getItem('dm-nudges-hidden') || '{}'); } catch { return {}; } })();
    for (const n of nudges) if (!(hidden[n.key] > now)) items.push({ ...n, stale: true });
    if (items.length === 1 && next) items.push({ tab: '', icon: '✨', text: 'Nothing else needs you right now.' });
    catGreeting({ next, todayKey, inbox: ibx?.count || 0, dueSoon, waiting, newReq });
    $('td-list').innerHTML = items.map(i => `<li${i.stale ? ' class="td-stale"' : ''}>${i.tab ? `<button type="button" data-td="${i.tab}">` : '<span>'}<span aria-hidden="true">${i.icon}</span> <span>${i.text}</span>${i.tab ? '</button>' : '</span>'}${i.stale ? `<button type="button" class="td-hide" data-hide="${esc(i.key)}" aria-label="Hide this for 30 days" title="Hide for 30 days">&times;</button>` : ''}</li>`).join('');
  }
  $('td-list').addEventListener('click', e => {
    const h = e.target.closest('[data-hide]');
    if (h) { try { const m = JSON.parse(localStorage.getItem('dm-nudges-hidden') || '{}'); for (const k in m) if (m[k] < Date.now()) delete m[k]; m[h.dataset.hide] = Date.now() + 30 * 86400000; localStorage.setItem('dm-nudges-hidden', JSON.stringify(m)); } catch {} h.closest('li').remove(); }
  });
  $('td-list').addEventListener('click', e => { const b = e.target.closest('[data-td]'); if (b) { openTab(b.dataset.td); $('panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); } });
  $('td-refresh').addEventListener('click', loadToday);
  // Pluto (the ship's cat) says hi: today's diary page and a pep talk that fits the day. "Shoo" hides it until tomorrow.
  const CAT_SIT = ['.........o...o..', '........opo.opo.', '........ooowooo.', '.......ooeowoeoo', '.......oowwpwwoo', '........owwwwwo.', '....ooooooowwwo.', '...ooddooddwwwo.', '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.'];
  const CAT_COL = { o: '#7a808c', d: '#6b707c', w: '#f3f1ec', p: '#eaa2a8', e: '#141416', s: '#cfccc4', R: '#d23a2f', W: '#f4efe4', Y: '#e3a92b', P: '#ec7fa0' };
  const PEP = [
    'Small streams grow one regular at a time. Keep showing up.', 'Drink some water. I’ll watch the chat.', 'You built this whole ship yourself. That’s not nothing.',
    'Rest counts as work too. Ask any cat.', 'Every big streamer started with an empty chat. You’re in good company.', 'The people who show up for you chose to. That’s a real crew.',
    'One clip, one post, one stream at a time. That’s how ships get built.', 'You don’t have to do everything today. Pick one thing. I’ll nap meanwhile.',
  ];
  async function catGreeting({ next, todayKey, inbox, dueSoon, waiting, newReq }) {
    const box = $('td-cat'); let hide = ''; try { hide = localStorage.getItem('dm-dash-cat') || ''; } catch {}
    if (hide === todayKey) { box.hidden = true; return; }
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    const dow = new Date(`${todayKey}T12:00:00Z`).getUTCDay(), streamToday = next && new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(next.start)) === todayKey;
    const seed = [...todayKey].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 3);
    const pep = next?.live ? 'You’re live! I’ll be under the desk. Go get ’em.'
      : hour < 5 ? 'It’s late, captain. The ship will still be here tomorrow. Get some sleep.'
      : streamToday ? 'Stream day! Checklist, water, snacks. I’ll guard the warm spot until you’re back.'
      : dueSoon ? `${dueSoon === 1 ? 'A client job is' : `${dueSoon} client jobs are`} due soon. You’ve got this. I believe in you (and in snacks).`
      : newReq ? `Someone wants to hire you! ${newReq === 1 ? 'A new quote request is' : `${newReq} quote requests are`} waiting. That’s worth a happy dance.`
      : inbox >= 5 ? `${inbox} things in the inbox. Do one, then pet a cat. Repeat.`
      : waiting ? 'Viewers asked you questions. They like hearing from you. So do I, mostly.'
      : dow === 1 ? 'New week. Fresh start. I already took my first nap of it.'
      : dow === 5 ? 'It’s Friday. Even cats take the weekend seriously.'
      : PEP[seed % PEP.length];
    const [mm, dd] = todayKey.slice(5).split('-').map(Number);
    const hat = mm === 12 && dd === 1 && Number(todayKey.slice(0, 4)) > 2026 ? ['..Y..', '..P..', '.PYP.', 'PYPYP'] : mm === 12 ? ['....W', '..RR.', '.RRR.', 'WWWWW'] : null;
    let r = ''; CAT_SIT.forEach((row, y) => [...row].forEach((c, x) => { if (CAT_COL[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${CAT_COL[c]}"/>`; }));
    if (hat) hat.forEach((row, y) => [...row].forEach((c, x) => { if (CAT_COL[c]) r += `<rect x="${9 + x}" y="${y - 3}" width="1.02" height="1.02" fill="${CAT_COL[c]}"/>`; }));
    const diary = await fetch('/api/cat').then(x => (x.ok ? x.json() : null)).catch(() => null);
    box.innerHTML = `<svg viewBox="0 ${hat ? -3 : 0} 16 ${hat ? 16 : 13}" width="56" height="${hat ? 56 : 46}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>
      <div><p class="dash-cat-say"><b>Pluto:</b> ${esc(pep)}</p>${diary?.today?.text ? `<p class="dash-cat-diary">Diary, day ${esc(diary.today.n)}: ${esc(diary.today.text)}</p>` : ''}
      <button type="button" class="dash-cat-shoo">Shoo (back tomorrow)</button></div>`;
    box.hidden = false;
    box.querySelector('.dash-cat-shoo').addEventListener('click', () => { try { localStorage.setItem('dm-dash-cat', todayKey); } catch {} box.hidden = true; });
  }
  // Income
  let incomeMonths = [];
  async function loadIncome() {
    const { data } = await api('clients?income=1'); incomeMonths = data.months || [];
    const sum = k => incomeMonths.reduce((s, m) => s + m[k], 0);
    const yr = String(new Date().getFullYear()), ytd = incomeMonths.filter(m => m.month.startsWith(yr)).reduce((s, m) => s + m.total, 0);
    const name = k => new Date(k + '-15').toLocaleDateString([], { month: 'short', year: 'numeric' });
    const ytdP = incomeMonths.filter(m => m.month.startsWith(yr)).reduce((s, m) => s + m.profit, 0);
    loadTax();
    $('inc-body').innerHTML = incomeMonths.length ? `<p class="dash-inc-ytd">${yr} so far: <b>${esc(money(ytd))}</b> in &middot; <b class="${ytdP < 0 ? 'is-neg' : ''}">${esc(money(ytdP))}</b> profit</p>
      <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">Month</th><th scope="col">Tips</th><th scope="col">Memberships</th><th scope="col">Ko-fi sales</th><th scope="col">Clients</th><th scope="col">Total in</th><th scope="col">Expenses</th><th scope="col">Profit</th></tr></thead>
      <tbody>${incomeMonths.slice(0, 12).map(m => `<tr><th scope="row">${esc(name(m.month))}</th><td>${money(m.tips)}</td><td>${money(m.memberships)}</td><td>${money(m.kofiSales)}</td><td>${money(m.clients)}</td><td><b>${money(m.total)}</b></td><td>${m.expenses ? `&minus;${money(m.expenses)}` : money(0)}</td><td><b class="${m.profit < 0 ? 'is-neg' : ''}">${money(m.profit)}</b></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="dash-note">Nothing yet. Ko-fi payments and payments you record on jobs show up here.</p>';
  }
  // Tax set-aside: how much of each period's profit to put away, and when estimated taxes are due
  async function loadTax(d) {
    if (!d) { const r = await api('tax'); if (r.status !== 200) return; d = r.data; }
    $('tx-rate').value = d.settings.rate; $('tx-remind').checked = d.settings.remind;
    const nice = s => new Date(s + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    const span = p => `${new Date(p.from + 'T12:00:00').toLocaleDateString([], { month: 'short' })}\u2013${new Date(p.to + 'T12:00:00').toLocaleDateString([], { month: 'short' })} ${p.year}`;
    const n = d.next;
    $('tx-body').innerHTML = `${n ? `<p class="dash-best-tip">Next due: <b>${esc(nice(n.due))}</b> for ${esc(span(n))}. ${n.now ? 'So far this period' : 'That period'}: set aside <b>${esc(money(n.setAside))}</b>.</p>` : ''}
      <p class="dash-note">${new Date().getFullYear()} so far: <b>${esc(money(d.ytdSetAside))}</b> to set aside at ${d.settings.rate}%.</p>
      <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">Period</th><th scope="col">Due</th><th scope="col">Profit</th><th scope="col">Set aside</th></tr></thead>
      <tbody>${d.periods.map(p => `<tr${p.now ? ' class="is-now"' : ''}><th scope="row">${esc(span(p))}${p.now ? ' <small class="dash-meta">(now)</small>' : ''}</th><td>${esc(nice(p.due))}${p.past ? ' <small class="dash-meta">past</small>' : ''}</td><td class="${p.profit < 0 ? 'is-neg' : ''}">${esc(money(p.profit))}</td><td><b>${esc(money(p.setAside))}</b></td></tr>`).join('')}</tbody></table></div>`;
  }
  $('tx-save').addEventListener('click', async () => {
    const { status, data } = await api('tax', { rate: $('tx-rate').value, remind: $('tx-remind').checked });
    if (status !== 200) return flash($('tx-msg'), data.error || 'Couldn\u2019t save.');
    loadTax(data); flash($('tx-msg'), 'Saved.');
  });
  function drawExpenses() {
    if (!$('ex-cat').options.length) { $('ex-cat').innerHTML = (board.categories || []).map(c => `<option>${esc(c)}</option>`).join(''); $('ex-day').value = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); }
    const list = (board.expenses || []).slice(0, 15);
    $('ex-list').innerHTML = list.length ? `<ul class="dash-pays">${list.map(e => `<li>${esc(e.day)} · <b>${esc(money(e.amount_cents))}</b> · ${esc(e.category)}${e.note ? ` · ${esc(e.note)}` : ''} <button type="button" class="dash-btn dash-small dash-danger" data-exp-del="${e.id}">Delete</button></li>`).join('')}</ul>${(board.expenses || []).length > 15 ? '<p class="dash-hint">Showing the newest 15. The spreadsheet has them all.</p>' : ''}` : '<p class="dash-hint">No expenses logged yet.</p>';
  }
  $('ex-add').addEventListener('click', async () => {
    const d = await clientAct({ action: 'expAdd', amount: $('ex-amt').value, day: $('ex-day').value, category: $('ex-cat').value, note: $('ex-note').value });
    if (d) { $('ex-amt').value = ''; $('ex-note').value = ''; flash($('ex-msg'), 'Expense added.'); loadIncome(); }
  });
  $('ex-list').addEventListener('click', async e => { const b = e.target.closest('[data-exp-del]'); if (b && confirm('Delete this expense?')) { await clientAct({ action: 'expDelete', id: Number(b.dataset.expDel) }); loadIncome(); } });

  // Auditions
  const AUD = { sent: 'Sent', callback: 'Callback', booked: 'Booked', passed: 'Passed' };
  let auView = 'open', auEdit = null;
  const audForm = (a = {}) => `<form class="dash-job-form" data-aud-form="${a.id || ''}">
    <div class="dash-two"><div><label for="af-project">Project</label><input id="af-project" maxlength="80" required value="${esc(a.project || '')}"></div><div><label for="af-role">Role</label><input id="af-role" maxlength="80" value="${esc(a.role || '')}"></div></div>
    <div class="dash-two"><div><label for="af-sent">Sent</label><input id="af-sent" type="date" value="${esc(a.sent || new Date().toISOString().slice(0, 10))}"></div><div><label for="af-deadline">Deadline or results date</label><input id="af-deadline" type="date" value="${esc(a.deadline || '')}"></div></div>
    <div class="dash-two"><div><label for="af-status">Status</label><select id="af-status">${Object.entries(AUD).map(([k, v]) => `<option value="${k}"${(a.status || 'sent') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div><div><label for="af-link">Casting link</label><input id="af-link" type="url" placeholder="https://..." value="${esc(a.link || '')}"></div></div>
    <label for="af-notes">Notes</label><textarea id="af-notes" rows="3" maxlength="1500">${esc(a.notes || '')}</textarea>
    <div class="dash-actions"><button type="submit" class="dash-btn dash-primary">Save</button><button type="button" class="dash-btn" data-aud-cancel>Cancel</button></div></form>`;
  function drawAuditions() {
    const all = board.auditions || [], list = all.filter(a => auView === 'all' || (auView === 'open' ? ['sent', 'callback'].includes(a.status) : a.status === auView));
    const booked = all.filter(a => a.status === 'booked').length, decided = all.filter(a => ['booked', 'passed'].includes(a.status)).length;
    $('au-stats').textContent = all.length ? `${all.length} audition${all.length === 1 ? '' : 's'} logged · ${booked} booked${decided ? ` (${Math.round(booked / decided * 100)}% of decided)` : ''}` : '';
    const today = new Date().toISOString().slice(0, 10);
    $('au-body').innerHTML = (auEdit === 'new' ? audForm() : '') + (list.length ? `<ul class="dash-list">${list.map(a => auEdit === a.id ? `<li class="dash-row">${audForm(a)}</li>` : `
      <li class="dash-row dash-aud aud-${esc(a.status)}"><div class="dash-row-main"><b>${esc(a.project)}</b>${a.role ? ` <span class="dash-meta">as ${esc(a.role)}</span>` : ''}
        <p class="dash-req-meta">${esc(AUD[a.status])}${a.sent ? ` · sent ${esc(a.sent)}` : ''}${a.deadline ? ` · deadline ${esc(a.deadline)}${['sent', 'callback'].includes(a.status) && a.deadline < today ? ' <span class="dash-late">past</span>' : ''}` : ''}</p>
        ${a.link ? `<p class="dash-req-links"><a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer nofollow">Casting link</a></p>` : ''}${a.notes ? `<p class="dash-note-text">${esc(a.notes)}</p>` : ''}</div>
        <div class="dash-row-actions"><label class="sr-only" for="as-${a.id}">Status</label><select id="as-${a.id}" data-aud-status="${a.id}">${Object.entries(AUD).map(([k, v]) => `<option value="${k}"${a.status === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
          <button type="button" class="dash-btn dash-small" data-aud-edit="${a.id}">Edit</button><button type="button" class="dash-btn dash-small dash-danger" data-aud-del="${a.id}">Delete</button></div></li>`).join('')}</ul>` : `<p class="dash-note">${auView === 'open' ? 'Nothing waiting on an answer.' : 'Nothing here.'}</p>`);
  }
  $('au-new').addEventListener('click', () => { auEdit = 'new'; drawAuditions(); $('af-project').focus(); });
  document.querySelectorAll('#au-filter [data-au]').forEach(b => b.addEventListener('click', () => { auView = b.dataset.au; document.querySelectorAll('#au-filter [data-au]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawAuditions(); }));
  $('au-body').addEventListener('click', async e => {
    if (e.target.closest('[data-aud-cancel]')) { auEdit = null; return drawAuditions(); }
    const ed = e.target.closest('[data-aud-edit]'); if (ed) { auEdit = Number(ed.dataset.audEdit); drawAuditions(); return $('af-project').focus(); }
    const del = e.target.closest('[data-aud-del]'); if (del && confirm('Delete this audition?')) await clientAct({ action: 'audDelete', id: Number(del.dataset.audDel) });
  });
  $('au-body').addEventListener('change', async e => { const s = e.target.closest('[data-aud-status]'); if (s) { await clientAct({ action: 'audStatus', id: Number(s.dataset.audStatus), status: s.value }); flash($('au-msg'), s.value === 'booked' ? 'Booked! Nice work.' : `Marked ${AUD[s.value]}.`); } });
  $('au-body').addEventListener('submit', async e => {
    const f = e.target.closest('[data-aud-form]'); if (!f) return; e.preventDefault();
    const d = await clientAct({ action: 'audSave', id: Number(f.dataset.audForm) || 0, project: $('af-project').value, role: $('af-role').value, sent: $('af-sent').value, deadline: $('af-deadline').value, status: $('af-status').value, link: $('af-link').value, notes: $('af-notes').value });
    if (d) { auEdit = null; drawAuditions(); flash($('au-msg'), 'Saved.'); }
  });

  $('inc-csv').addEventListener('click', () => {
    const q = v => `"${String(v).replace(/"/g, '""')}"`, rows = [['Month', 'Tips', 'Memberships', 'Ko-fi sales', 'Client payments', 'Total in', 'Expenses', 'Profit']];
    incomeMonths.forEach(m => rows.push([m.month, ...['tips', 'memberships', 'kofiSales', 'clients', 'total', 'expenses', 'profit'].map(k => (m[k] / 100).toFixed(2))]));
    rows.push([], ['Client payments'], ['Date', 'Client', 'Amount', 'How', 'Note']);
    (board.payments || []).forEach(p => rows.push([p.day, board.jobs.find(j => j.id === p.job_id)?.client || '', (p.amount_cents / 100).toFixed(2), p.method, p.note || '']));
    rows.push([], ['Expenses'], ['Date', 'Category', 'Amount', 'What for']);
    (board.expenses || []).forEach(e => rows.push([e.day, e.category, (e.amount_cents / 100).toFixed(2), e.note || '']));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `dismeigh-income-${new Date().toISOString().slice(0, 10)}.csv`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });

  const drawBoard = d => { if (d && d.requests) board = d; drawRequests(); drawJobs(); drawExpenses(); drawAuditions(); if ($('cal-grid')) drawCal(); };
  // Collab requests
  let collabs = [];
  function drawCollabs() {
    $('cr-body').innerHTML = collabs.length ? `<ul class="dash-list">${collabs.map(c => `
      <li class="dash-row${c.replied ? ' is-hidden' : ''}" data-focus="cr-${c.id}"><div class="dash-row-main"><b>${esc(c.name)}</b> <span class="dash-meta">${esc(c.kind)} · ${esc(when(c.at))}${c.replied ? ' · replied' : ''}</span>${c.night ? `<p class="dash-req-meta">Night they picked: <b>${esc(new Date(`${c.night}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' }))}</b></p>` : ''}
        <p class="dash-req-meta">Reply to: <b>${esc(c.contact)}</b></p>${c.link ? `<p class="dash-req-links"><a href="${esc(c.link)}" target="_blank" rel="noopener noreferrer nofollow">Their link</a></p>` : ''}
        <p class="dash-note-text">${esc(c.message)}</p></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-cr="${c.replied ? 'unreplied' : 'replied'}" data-id="${c.id}">${c.replied ? 'Mark not replied' : 'Mark replied'}</button>
          <button type="button" class="dash-btn dash-small dash-danger" data-cr="delete" data-id="${c.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No collab requests yet.</p>';
  }
  const loadCollabs = async () => { collabs = (await api('collab')).data.collabs || []; drawCollabs(); };
  // ---------- Case studies on the Work page ----------
  let caseList = [];
  function drawCases(list) {
    if (list) caseList = list;
    $('csl-body').innerHTML = caseList.length ? `<ul class="dash-list">${caseList.map(c => `<li class="dash-row" data-focus="cs-${c.id}"><div class="dash-row-main"><b>${esc(c.title)}</b> <span class="dash-meta">${esc(c.tag)}</span>
      <div class="dash-meta">${c.published ? 'On the Work page' : 'Not published'}${c.image ? ' \u00b7 has a picture' : ''}${c.review ? ' \u00b7 with their review' : ''}</div>${c.summary ? `<p>${esc(c.summary)}</p>` : ''}</div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small${c.published ? '' : ' dash-primary'}" data-cs="publish" data-id="${c.id}" data-on="${c.published ? '0' : '1'}">${c.published ? 'Unpublish' : 'Publish'}</button>
      <button type="button" class="dash-btn dash-small dash-danger" data-cs="delete" data-id="${c.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No case studies yet. Open a finished job and use &ldquo;Make a case study&rdquo;.</p>';
  }
  const loadCases = async () => { const r = await api('cases'); if (r.status === 200) drawCases(r.data.cases || []); };
  $('csl-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-cs]'); if (!b) return;
    if (b.dataset.cs === 'delete' && !confirm('Delete this case study? It comes off the Work page and sits in the trash (Site tab) for 30 days.')) return;
    const { status, data } = await api('cases', { action: b.dataset.cs, id: Number(b.dataset.id), on: b.dataset.on === '1' });
    if (status !== 200) return flash($('csl-msg'), data.error || 'Couldn\u2019t do that.');
    drawCases(data.cases); flash($('csl-msg'), b.dataset.cs === 'publish' ? (b.dataset.on === '1' ? 'It\u2019s on your Work page now.' : 'Taken off the Work page.') : 'Deleted.');
  });
  // "Built by Denizen Technologies" badge: plain HTML with its own styles, nothing loaded from this site, no tracking pixel
  function badgeHtml(code, look = 'dark') {
    const dark = look === 'dark', bg = dark ? '#14110f' : '#fffaf0', fg = dark ? '#efe6d2' : '#14110f', ac = dark ? '#e3a92b' : '#b73b2c';
    return `<a href="https://www.denizen-dismeigh.com/built/${code}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:2px solid ${ac};border-radius:3px;background:${bg};color:${fg};font:600 12px/1.2 system-ui,-apple-system,'Segoe UI',sans-serif;text-decoration:none;letter-spacing:.02em">Built by <span style="color:${ac};font-weight:800;text-transform:uppercase">Denizen Technologies</span></a>`;
  }
  // ---------- Sponsor deals: tracked /go/ links and private reports ----------
  let deals = [], sdEdit = 0, sdSegs = [];
  const sdToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const sdDay = d => new Date(d + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  const sdGo = d => `${location.origin}/go/${d.code}`, sdReport = d => `${location.origin}/sponsor/?t=${d.token}`;
  const drawSegs = () => { $('sd-segs').innerHTML = sdSegs.map(s => `<li><span>${esc(sdDay(s))}</span><button type="button" class="dash-sd-x" data-seg-x="${esc(s)}" aria-label="Remove ${esc(sdDay(s))}">&times;</button></li>`).join(''); };
  function drawDeals() {
    const today = sdToday();
    $('sd-body').innerHTML = deals.length ? `<ul class="dash-list">${deals.map(d => {
      const state = d.end < today ? 'Finished' : d.start > today ? 'Starts ' + sdDay(d.start) : 'Running';
      return `<li class="dash-row" data-focus="sd-${d.id}"><div class="dash-row-main"><b>${esc(d.name)}</b>${d.package ? ` <span class="dash-meta">${esc(d.package)}</span>` : ''}
        <div class="dash-meta">${esc(sdDay(d.start))} to ${esc(sdDay(d.end))} \u00b7 ${esc(state)} \u00b7 ${d.taps} tap${d.taps === 1 ? '' : 's'} (${d.people} ${d.people === 1 ? 'person' : 'people'})${d.segments.length ? ` \u00b7 ${d.segments.length} segment${d.segments.length === 1 ? '' : 's'}` : ''}</div>
        <div class="dash-meta">Tracked link: <b>/go/${esc(d.code)}</b>${d.token ? '' : ' \u00b7 report link turned off'}${d.note ? `<br>${esc(d.note)}` : ''}</div></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-sd="go" data-id="${d.id}">Copy tracked link</button>
          ${d.token ? `<button type="button" class="dash-btn dash-small" data-sd="report" data-id="${d.id}">Copy report link</button><a class="dash-btn dash-small" href="/sponsor/?t=${encodeURIComponent(d.token)}" target="_blank" rel="noopener noreferrer">Open report</a>` : ''}
          <button type="button" class="dash-btn dash-small" data-sd="edit" data-id="${d.id}">Edit</button>
          <button type="button" class="dash-btn dash-small" data-sd="newlink" data-id="${d.id}">${d.token ? 'New report link' : 'Turn report link on'}</button>
          ${d.token ? `<button type="button" class="dash-btn dash-small" data-sd="nolink" data-id="${d.id}">Turn report link off</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-danger" data-sd="delete" data-id="${d.id}">Delete</button></div></li>`;
    }).join('')}</ul>` : '<p class="dash-note">No sponsor deals yet. When a brand says yes, add the deal here to get their tracked link and report.</p>';
  }
  const loadDeals = async () => {
    deals = (await api('sponsors')).data.deals || []; drawDeals();
    fetch('/api/content/sponsors').then(r => r.json()).then(d => { $('sd-packages').innerHTML = (d.sponsors || []).map(p => `<option value="${esc(p.name)}"></option>`).join(''); }).catch(() => {});
  };
  const sdFill = (d = {}) => {
    $('sd-name').value = d.name || ''; $('sd-package').value = d.package || ''; $('sd-start').value = d.start || sdToday(); $('sd-end').value = d.end || '';
    $('sd-link').value = d.link || ''; $('sd-code').value = d.code || ''; $('sd-note').value = d.note || ''; $('sd-seg').value = '';
    sdSegs = [...(d.segments || [])]; drawSegs(); $('sd-code-show').textContent = d.code || 'name';
  };
  $('sd-new').addEventListener('click', () => { sdEdit = 0; sdFill(); $('sd-form').hidden = false; $('sd-name').focus(); });
  $('sd-cancel').addEventListener('click', () => { $('sd-form').hidden = true; });
  $('sd-code').addEventListener('input', () => { $('sd-code-show').textContent = $('sd-code').value.trim().toLowerCase() || 'name'; });
  $('sd-seg-add').addEventListener('click', () => { const v = $('sd-seg').value; if (v && !sdSegs.includes(v)) { sdSegs.push(v); sdSegs.sort(); drawSegs(); } $('sd-seg').value = ''; });
  $('sd-segs').addEventListener('click', e => { const x = e.target.closest('[data-seg-x]'); if (x) { sdSegs = sdSegs.filter(s => s !== x.dataset.segX); drawSegs(); } });
  $('sd-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { status, data } = await api('sponsors', { action: 'save', id: sdEdit, name: $('sd-name').value, package: $('sd-package').value, start: $('sd-start').value, end: $('sd-end').value,
      link: $('sd-link').value, code: $('sd-code').value, segments: sdSegs, note: $('sd-note').value });
    if (status !== 200) return flash($('sd-msg'), data.error || 'Couldn\u2019t save.');
    deals = data.deals || []; drawDeals(); $('sd-form').hidden = true; flash($('sd-msg'), sdEdit ? 'Saved.' : 'Deal added. Copy the tracked link for your chat command and panels.');
  });
  $('sd-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-sd]'); if (!b) return;
    const d = deals.find(x => x.id === Number(b.dataset.id)); if (!d) return;
    const act = b.dataset.sd;
    if (act === 'go' || act === 'report') { const url = act === 'go' ? sdGo(d) : sdReport(d); try { await navigator.clipboard.writeText(url); flash($('sd-msg'), act === 'go' ? 'Tracked link copied.' : `Report link copied. Send it to ${d.name}.`); } catch { prompt('Copy this link:', url); } return; }
    if (act === 'edit') { sdEdit = d.id; sdFill(d); $('sd-form').hidden = false; return $('sd-name').focus(); }
    if (act === 'newlink' && d.token && !confirm('Make a new report link? The old one stops working.')) return;
    if (act === 'delete' && !confirm(`Delete the ${d.name} deal? Its tracked link stops working. It sits in the trash (Site tab) for 30 days if you change your mind.`)) return;
    const { status, data } = await api('sponsors', { action: act, id: d.id });
    if (status !== 200) return flash($('sd-msg'), data.error || 'Couldn\u2019t do that.');
    deals = data.deals || []; drawDeals();
  });
  $('cr-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-cr]'); if (!b) return;
    if (b.dataset.cr === 'delete' && !confirm('Delete this collab request?')) return;
    const { status, data } = await api('collab', { action: b.dataset.cr, id: Number(b.dataset.id) });
    if (status !== 200) return flash($('cr-msg'), data.error || 'Couldn’t save.');
    collabs = data.collabs || []; drawCollabs();
  });
  // Client reviews: approve before they show on the Work page
  let reviews = [];
  const RVS = { new: 'waiting for you', approved: 'on the Work page', hidden: 'hidden' };
  function drawReviews() {
    $('rv-body').innerHTML = reviews.length ? `<ul class="dash-list">${reviews.map(r => `
      <li class="dash-row${r.status === 'hidden' ? ' is-hidden' : ''}${r.status === 'new' ? ' is-new' : ''}" data-focus="rv-${r.id}"><div class="dash-row-main"><b>${'\u2605'.repeat(r.rating)}${'\u2606'.repeat(5 - r.rating)}</b> <span class="dash-meta">${esc(r.name)}${r.client && r.client !== r.name ? ` (job: ${esc(r.client)})` : ''} · ${esc(r.service || 'No service')} · ${esc(when(r.at))} · ${esc(RVS[r.status] || r.status)}</span>
        <p class="dash-note-text">${esc(r.text)}</p></div>
        <div class="dash-row-actions">${r.status !== 'approved' ? `<button type="button" class="dash-btn dash-small dash-primary" data-rv="approve" data-id="${r.id}">Approve</button>` : ''}${r.status !== 'hidden' ? `<button type="button" class="dash-btn dash-small" data-rv="hide" data-id="${r.id}">Hide</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-danger" data-rv="delete" data-id="${r.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No reviews yet. They show up after you mark a job Done.</p>';
  }
  const loadReviews = async () => { reviews = (await api('reviews')).data.reviews || []; drawReviews(); };
  $('rv-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-rv]'); if (!b) return;
    if (b.dataset.rv === 'delete' && !confirm('Delete this review for good?')) return;
    const { status, data } = await api('reviews', { action: b.dataset.rv, id: Number(b.dataset.id) });
    if (status !== 200) return flash($('rv-msg'), data.error || 'Couldn\u2019t save.');
    reviews = data.reviews || []; drawReviews(); flash($('rv-msg'), b.dataset.rv === 'approve' ? 'Approved. It\u2019s on the Work page now.' : 'Saved.', true);
  });
  loaders.clients = async () => { const { data } = await api('clients'); drawBoard(data); loadIncome(); loadCollabs(); loadDeals(); loadCases(); loadReviews(); loaders.site(); };   // site: commissions + collab settings live on this tab
  const clientAct = async body => { const { status, data } = await api('clients', body); if (status !== 200) return flash($('jb-msg'), data.error || 'Couldn\u2019t save.'); drawBoard(data); return data; };
  $('rq-refresh').addEventListener('click', loaders.clients);
  document.querySelectorAll('#rq-filter [data-rq]').forEach(b => b.addEventListener('click', () => { rqView = b.dataset.rq; document.querySelectorAll('#rq-filter [data-rq]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawRequests(); }));
  document.querySelectorAll('#jb-filter [data-jb]').forEach(b => b.addEventListener('click', () => { jbView = b.dataset.jb; document.querySelectorAll('#jb-filter [data-jb]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawJobs(); }));
  $('rq-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-rq-act]'); if (!b) return;
    const id = Number(b.dataset.id), a = b.dataset.rqAct;
    if (a === 'delete' && !confirm('Delete this request for good?')) return;
    const body = { replied: { action: 'reqStatus', status: 'replied' }, archive: { action: 'reqStatus', status: 'archived' }, keep: { action: 'reqKeep', keep: true }, unkeep: { action: 'reqKeep', keep: false }, delete: { action: 'reqDelete' }, job: { action: 'toJob' } }[a];
    const d = await clientAct({ ...body, id });
    if (d && a === 'job') { flash($('jb-msg'), 'Added to your jobs as a Quote.'); $('jb-h').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  $('jb-new').addEventListener('click', () => { editingJob = 'new'; drawJobs(); $('jf-client').focus(); });
  $('jb-body').addEventListener('click', async e => {
    if (e.target.closest('[data-job-cancel]')) { editingJob = null; return drawJobs(); }
    const ed = e.target.closest('[data-job-edit]'); if (ed) { editingJob = Number(ed.dataset.jobEdit); drawJobs(); return $('jf-client').focus(); }
    const del = e.target.closest('[data-job-del]'); if (del && confirm('Delete this job? It goes to the trash (Site tab) for 30 days, so you can restore it.')) await clientAct({ action: 'jobDelete', id: Number(del.dataset.jobDel) });
  });
  $('jb-body').addEventListener('toggle', e => { const d = e.target.closest?.('[data-job-more]'); if (d) openMore = d.open ? Number(d.dataset.jobMore) : (openMore === Number(d.dataset.jobMore) ? null : openMore); }, true);
  $('jb-body').addEventListener('click', async e => {
    const t = e.target.closest('[data-tool]'); if (!t) return;
    const id = Number(t.dataset.id), job = board.jobs.find(j => j.id === id), act = t.dataset.tool;
    const copy = async (url, what) => { try { await navigator.clipboard.writeText(url); flash($('jb-msg'), `${what} copied. Send it to ${job.client}.`); } catch { prompt('Copy this link:', url); } };
    openMore = id;
    if (act === 'copy-status') return copy(`${location.origin}/status/?s=${job.token}`, 'Client link');
    if (act === 'copy-inv') return copy(`${location.origin}/invoice/?i=${job.inv_token}`, 'Invoice link');
    if (act === 'copy-ag') return copy(`${location.origin}/agree/?a=${job.agr_token}`, 'Signing link');
    if (act === 'copy-ref') return copy(`${location.origin}/work/?ref=${job.ref_code}`, 'Referral link');
    if (act === 'badge-dark' || act === 'badge-light') return copy(badgeHtml(job.ref_code, act.slice(6)), 'Badge code (paste it into their site\u2019s footer)');
    if (act === 'badge-text') return copy(`Server built by Denizen Technologies: https://www.denizen-dismeigh.com/built/${job.ref_code}`, 'Discord text');
    if (act === 'case-save') {
      const { status, data } = await api('cases', { action: 'save', jobId: id, title: $(`cs-t-${id}`).value, tag: $(`cs-g-${id}`).value, summary: $(`cs-s-${id}`).value, points: $(`cs-p-${id}`).value,
        link: $(`cs-l-${id}`).value, fileId: Number($(`cs-f-${id}`)?.value) || 0, useReview: $(`cs-r-${id}`).checked });
      if (status !== 200) return flash($('jb-msg'), data.error || 'Couldn\u2019t save it.');
      drawCases(data.cases); return flash($('jb-msg'), 'Case study saved. Publish it from the Case studies card when you\u2019re ready.');
    }
    if (act === 'file-del') {
      if (!confirm('Delete this file? It can\u2019t be brought back.')) return;
      const { status, data } = await api('jobfile', { action: 'delete', id: Number(t.dataset.fid) });
      if (status !== 200) return flash($('jb-msg'), data.error || 'Couldn\u2019t delete it.');
      return loaders.clients().then(() => flash($('jb-msg'), 'File deleted.'));
    }
    if (act === 'copy-prop') return copy(`${location.origin}/proposal/?p=${job.prop_token}`, 'Proposal link');
    if (act === 'prop-fill') {
      const rates = ((await fetch('/api/content/pricing').then(r => r.json()).catch(() => ({}))).pricing || []);
      const group = /discord|mod team|server care/i.test(job.service || '') ? 'discord' : 'web', pick = rates.filter(r => r.group === group).slice(0, 3);
      if (!pick.length) return flash($('jb-msg'), 'No rates found to copy. Add some in Content, Rates.');
      pick.forEach((r, k) => { $(`po-${id}-${k}-name`).value = r.name; $(`po-${id}-${k}-price`).value = r.price; $(`po-${id}-${k}-summary`).value = r.summary || ''; $(`po-${id}-${k}-points`).value = r.points || ''; });
      return flash($('jb-msg'), `Copied ${pick.length} of your ${group === 'web' ? 'website' : 'Discord'} rates. Adjust them, then Save proposal.`);
    }
    if (act === 'prop-off' && !confirm('Turn off the proposal link? The old link stops working.')) return;
    if (act === 'prop-save' && job.proposal?.accepted && !confirm('This proposal was already accepted. Save these options as a brand-new proposal with a new link?')) return;
    if (act === 'ag-save' && job.agreement?.signed && !confirm('This agreement is already signed. Saving makes a new version with a new link that needs signing again. Go ahead?')) return;
    if ((act === 'ag-off' || act === 'ref-off') && !confirm('Turn off this link? The old link stops working.')) return;
    if (act === 'inv-add') { $(`inv-${id}`).insertAdjacentHTML('beforeend', invRow()); return; }
    if (act === 'status-off' && !confirm('Turn off this client link? The old link stops working.')) return;
    if (act === 'inv-off' && !confirm('Turn off the invoice link? The old link stops working.')) return;
    if (act === 'pay-del' && !confirm('Delete this payment?')) return;
    const body = {
      'ag-save': { action: 'agreementSave', agreement: { scope: $(`ags-${id}`).value, price: $(`agp-${id}`).value, rounds: $(`agr-${id}`).value, timeline: $(`agt-${id}`).value, payment: $(`agy-${id}`).value, extra: $(`agx-${id}`).value } },
      'prop-save': { action: 'proposalSave', fresh: !!job.proposal?.accepted, proposal: {
        intro: $(`pi-${id}`).value, pick: Number($(`pk-${id}`).value), valid: $(`pv-${id}`).value, timeline: $(`pt-${id}`).value, payment: $(`py-${id}`).value, extra: $(`px-${id}`).value,
        options: [0, 1, 2].map(k => ({ name: $(`po-${id}-${k}-name`).value, price: $(`po-${id}-${k}-price`).value, summary: $(`po-${id}-${k}-summary`).value, points: $(`po-${id}-${k}-points`).value, rounds: $(`po-${id}-${k}-rounds`).value })) } },
      'prop-off': { action: 'proposalOff' }, 'prop-on': { action: 'proposalOn' },
      'ag-off': { action: 'agreementOff' }, 'ag-on': { action: 'agreementOn' }, 'ref-on': { action: 'refOn' }, 'ref-off': { action: 'refOff' },
      'status-on': { action: 'jobShare', on: true }, 'status-off': { action: 'jobShare', on: false },
      note: { action: 'jobClientNote', note: $(`cn-${id}`)?.value },
      needs: { action: 'jobNeeds', needs: $(`nd-${id}`)?.value },
      intake: { action: 'jobIntake', on: t.dataset.on === '1' }, milestones: { action: 'jobMilestones', text: $(`ms-${id}`)?.value },
      rounds: { action: 'jobRounds', rounds: $(`rds-${id}`)?.value }, 'ch-done': { action: 'changeDone', i: Number(t.dataset.i), done: t.dataset.done === '1' },
      'inv-off': { action: 'invoiceOff' }, 'inv-on': { action: 'invoiceNewLink' },
      'inv-save': { action: 'invoiceSave', invoice: {
        number: job.invoice?.number, issued: job.invoice?.issued, deposit: $(`idp-${id}`).value, status: $(`ist-${id}`).value,
        payLink: $(`ipl-${id}`).value, payLabel: $(`ipb-${id}`).value, terms: $(`itm-${id}`).value,
        items: [...$(`inv-${id}`).querySelectorAll('.dash-inv-row')].map(r => ({ desc: r.querySelector('[data-inv="desc"]').value, amount: r.querySelector('[data-inv="amount"]').value })) } },
      'pay-add': { action: 'payAdd', job_id: id, amount: $(`pa-${id}`)?.value, day: $(`pd-${id}`)?.value, method: $(`pm-${id}`)?.value, note: '' },
      'pay-del': { action: 'payDelete', id: Number(t.dataset.pid) },
    }[act];
    if (!body) return;
    const d = await clientAct({ id, ...body });
    if (d && (act === 'pay-add' || act === 'pay-del')) loadIncome();
    if (d) flash($('jb-msg'), { 'ag-save': 'Agreement saved. Tap Copy signing link to send it.', 'ref-on': 'Referral link made. Tap Copy to send it.', 'status-on': 'Client link is on. Tap Copy link to send it.', note: 'Note saved. The client sees it on their page.', 'inv-save': 'Invoice saved.', 'pay-add': 'Payment recorded.', intake: 'Saved. Their client page shows the questions when on.', milestones: 'Timeline saved. They see it on their client page.', 'prop-save': 'Proposal saved. Tap Copy proposal link to send it.', rounds: 'Saved. Their client page shows the rounds and a change request form.', 'ch-done': 'Updated. They see it on their page.' }[act] || 'Saved.');
  });
  $('jb-body').addEventListener('click', e => { if (e.target.closest('[data-inv-del]')) e.target.closest('.dash-inv-row').remove(); });
  $('jb-body').addEventListener('change', async e => {
    const s = e.target.closest('[data-job-stage]'); if (!s) return;
    await clientAct({ action: 'jobStage', id: Number(s.dataset.jobStage), stage: s.value }); flash($('jb-msg'), `Moved to ${STAGE[s.value]}.`);
  });
  $('jb-body').addEventListener('submit', async e => {
    const f = e.target.closest('[data-job-form]'); if (!f) return; e.preventDefault();
    const d = await clientAct({ action: 'jobSave', id: Number(f.dataset.jobForm) || 0, client: $('jf-client').value, contact: $('jf-contact').value, service: $('jf-service').value, price: $('jf-price').value, stage: $('jf-stage').value, due: $('jf-due').value, notes: $('jf-notes').value });
    if (d) { editingJob = null; drawJobs(); flash($('jb-msg'), 'Saved.'); }
  });

  // ---------- Private notes ----------
  const CAT = { stream: 'Stream idea', quote: 'Future quote', other: 'Other' };
  let notes = [], noteFilter = 'all', editing = null;
  function drawNotes() {
    const list = notes.filter(n => (noteFilter === 'done' ? n.done : !n.done && (noteFilter === 'all' || n.cat === noteFilter)));
    $('notes-body').innerHTML = list.length ? `<ul class="dash-list">${list.map(n => `
      <li class="dash-row dash-noterow cat-${esc(n.cat)}${n.done ? ' is-hidden' : ''}">
        <div class="dash-row-main"><span class="dash-meta">${esc(CAT[n.cat] || 'Other')} · ${esc(when(new Date(n.at).toISOString()))}${n.edited ? ' · edited' : ''}</span>
          ${editing === n.id ? `<label class="sr-only" for="ne-${n.id}">Edit note</label><textarea id="ne-${n.id}" rows="4" maxlength="1000">${esc(n.text)}</textarea>` : `<p class="dash-note-text">${esc(n.text)}</p>`}</div>
        <div class="dash-row-actions">
          ${editing === n.id ? `<button type="button" class="dash-btn dash-small dash-primary" data-note="save" data-id="${n.id}">Save</button><button type="button" class="dash-btn dash-small" data-note="cancel" data-id="${n.id}">Cancel</button>`
            : `<button type="button" class="dash-btn dash-small" data-note="${n.done ? 'undo' : 'done'}" data-id="${n.id}">${n.done ? 'Not done' : 'Done'}</button><button type="button" class="dash-btn dash-small" data-note="edit" data-id="${n.id}">Edit</button>`}
          <button type="button" class="dash-btn dash-small dash-danger" data-note="delete" data-id="${n.id}">Delete</button>
        </div></li>`).join('')}</ul>` : `<p class="dash-note">${noteFilter === 'done' ? 'Nothing marked done yet.' : 'No notes here yet.'}</p>`;
  }
  loaders.notes = async () => { const { data } = await api('notes'); notes = data.notes || []; drawNotes(); };
  $('note-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { status, data } = await api('notes', { action: 'add', cat: $('nt-cat').value, text: $('nt-text').value });
    if (status !== 200) return flash($('note-msg'), data.error || 'Couldn\u2019t add it.');
    $('nt-text').value = ''; notes = data.notes; drawNotes(); flash($('note-msg'), 'Added.');
  });
  document.querySelectorAll('#note-filter [data-cat]').forEach(b => b.addEventListener('click', () => {
    noteFilter = b.dataset.cat;
    document.querySelectorAll('#note-filter [data-cat]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    drawNotes();
  }));
  $('notes-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-note]'); if (!b) return;
    const id = Number(b.dataset.id), act = b.dataset.note;
    if (act === 'edit') { editing = id; drawNotes(); $(`ne-${id}`)?.focus(); return; }
    if (act === 'cancel') { editing = null; drawNotes(); return; }
    if (act === 'delete' && !confirm('Delete this note?')) return;
    const body = act === 'delete' ? { action: 'delete', id } : act === 'save' ? { action: 'update', id, text: $(`ne-${id}`).value } : { action: 'update', id, done: act === 'done' };
    const { status, data } = await api('notes', body);
    if (status !== 200) return alert(data.error || 'Couldn\u2019t save that.');
    editing = null; notes = data.notes; drawNotes();
  });

  // ---------- Login history ----------
  // Passkey list and adding one (Security tab)
  const pkName = () => { const ua = navigator.userAgent; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'This device'; };
  function drawPasskeys(list) {
    $('pk-add').hidden = !pkSupported;
    $('pk-list').innerHTML = list.length ? `<ul class="dash-pk-list">${list.map(k => `<li><span><b>${esc(k.name)}</b><span class="dash-meta">Added ${esc(when(new Date(k.created).toISOString()))}${k.last ? ` &middot; last used ${esc(when(new Date(k.last).toISOString()))}` : ' &middot; not used yet'}</span></span><span class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-pk-rename="${esc(k.id)}">Rename</button><button type="button" class="dash-btn dash-small dash-danger" data-pk-remove="${esc(k.id)}">Remove</button></span></li>`).join('')}</ul>`
      : `<p class="dash-note">${pkSupported ? 'No passkeys yet. Tap \u201cAdd a passkey\u201d on the phone or computer you sign in from most.' : 'This browser can\u2019t make passkeys. Try Safari, Chrome or Edge on a recent phone or computer.'}</p>`;
  }
  const loadPasskeys = async () => { const r = await api('passkey'); if (r.status === 200) drawPasskeys(r.data.passkeys); };
  $('pk-add').addEventListener('click', async () => {
    const o = await api('passkey', { action: 'registerOptions' });
    if (o.status !== 200) return flash($('pk-msg'), o.data.error || 'Couldn\u2019t start.');
    const d = o.data;
    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey: { ...d, challenge: unb64u(d.challenge), user: { ...d.user, id: unb64u(d.user.id) }, excludeCredentials: d.excludeCredentials.map(c => ({ type: 'public-key', id: unb64u(c.id) })) } });
    } catch (err) { return flash($('pk-msg'), err?.name === 'InvalidStateError' ? 'This device already has a passkey here.' : err?.name === 'NotAllowedError' ? 'Cancelled.' : 'This device couldn\u2019t make a passkey.'); }
    const r = cred.response;
    if (!r.getPublicKey || !r.getAuthenticatorData) return flash($('pk-msg'), 'This browser is too old for passkeys here. Update it and try again.');
    const name = prompt('Name this passkey (so you know which device it is):', pkName()) || pkName();
    const res = await api('passkey', { action: 'register', id: cred.id, clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.getAuthenticatorData()), publicKey: b64u(r.getPublicKey()), alg: r.getPublicKeyAlgorithm(), name });
    if (res.status !== 200) return flash($('pk-msg'), res.data.error || 'Couldn\u2019t add it.');
    drawPasskeys(res.data.passkeys); flash($('pk-msg'), `Added. Next time, tap \u201cSign in with a passkey\u201d on this device.`);
  });
  $('pk-list').addEventListener('click', async e => {
    const rm = e.target.closest('[data-pk-remove]'), rn = e.target.closest('[data-pk-rename]');
    if (rm && confirm('Remove this passkey? That device will need the password and code again.')) { const r = await api('passkey', { action: 'remove', id: rm.dataset.pkRemove }); if (r.status === 200) drawPasskeys(r.data.passkeys); }
    if (rn) { const name = prompt('New name:'); if (name) { const r = await api('passkey', { action: 'rename', id: rn.dataset.pkRename, name }); if (r.status === 200) drawPasskeys(r.data.passkeys); } }
  });

  // ---------- Pause switches ----------
  function drawKill(sw) {
    const paused = Object.values(sw).filter(x => x.on).length;
    $('ks-chip').className = `dash-chip ${paused ? 'dash-chip-warn' : 'dash-chip-ok'}`; $('ks-chip-text').textContent = paused ? `${paused} paused` : 'All on';
    $('ks-list').innerHTML = Object.entries(sw).map(([k, x]) => `<label class="dash-kill-row${x.on ? ' is-paused' : ''}"><input type="checkbox" data-kill="${k}" ${x.on ? 'checked' : ''}> <span>${esc(x.label)}</span><b>${x.on ? 'Paused' : 'On'}</b></label>`).join('');
  }
  const loadKill = async () => { const r = await api('kill'); if (r.status === 200) drawKill(r.data.switches); };
  $('ks-list').addEventListener('change', async () => {
    const body = Object.fromEntries([...document.querySelectorAll('[data-kill]')].map(i => [i.dataset.kill, i.checked]));
    const r = await api('kill', body);
    if (r.status !== 200) return flash($('ks-msg'), 'Couldn\u2019t save. Try again.');
    drawKill(r.data.switches); flash($('ks-msg'), 'Saved. It takes effect within about 15 seconds.');
  });
  loaders.security = async () => {
    loadKill(); loadPasskeys();
    loadBackup(); loadDevices(); loadAbk();
    const { data } = await api('history');
    const bad = ev => /wrong|blocked/i.test(ev);
    $('sec-body').innerHTML = (data.history || []).length ? `<ul class="dash-list">${data.history.map(h => `
      <li class="dash-row${bad(h.event) ? ' is-bad' : ''}"><div class="dash-row-main"><b>${esc(h.event)}</b> <span class="dash-meta">${esc(when(h.at))}</span><p>${esc(h.device)} · ${esc(h.place)}</p></div></li>`).join('')}</ul>` : '<p class="dash-note">Nothing yet.</p>';
  };

  // ---------- Phone alerts (Web Push) ----------
  const alertKinds = () => [...document.querySelectorAll('#al-kinds input:checked')].map(i => i.value);
  const deviceName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows PC' : 'Device'; };
  const KIND_NAMES = { log: 'Ship\u2019s Log', kofi: 'Ko-fi', goal: 'Goal', login: 'Logins', recap: 'Weekly recap', health: 'Site health', quote: 'Quote requests' };
  const toKey = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  let pushKey = '', mySub = null;
  const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  // Quiet hours (shared by every device)
  const hourName = h => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
  for (const id of ['qh-from', 'qh-to']) $(id).innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}">${hourName(h)}</option>`).join('');
  function drawQuiet(q, now, held) {
    if (!q) return;
    $('qh-on').checked = q.on; $('qh-from').value = q.from; $('qh-to').value = q.to;
    document.querySelectorAll('#qh-allow input').forEach(i => { i.checked = q.allow.includes(i.value); });
    const snoozed = q.snooze > Date.now(), until = snoozed ? new Date(q.snooze).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    $('qh-chip').className = `dash-chip ${q.on || snoozed ? 'dash-chip-ok' : ''}`;
    $('qh-chip-text').textContent = snoozed ? `Snoozed till ${until}${held ? ` \u00b7 ${held} waiting` : ''}` : q.on ? (now ? `Quiet now${held ? ` \u00b7 ${held} waiting` : ''}` : `${hourName(q.from)} to ${hourName(q.to)}`) : 'Off';
    $('qh-snooze-line').textContent = snoozed ? `Snoozed until ${until}. Alerts you picked below still come through.` : 'Need a break right now?';
    $('qh-unsnooze').hidden = !snoozed;
  }
  document.querySelectorAll('[data-snooze]').forEach(b => b.addEventListener('click', async () => {
    const r = await api('push', { action: 'snooze', hours: Number(b.dataset.snooze) });
    if (r.status !== 200) return flash($('qh-msg'), r.data.error || 'Couldn\u2019t do that.');
    flash($('qh-msg'), b.dataset.snooze === '0' ? 'Snooze ended. Anything that waited is on its way.' : `Snoozed for ${b.dataset.snooze} hour${b.dataset.snooze === '1' ? '' : 's'}.`); loaders.alerts();
  }));
  $('qh-save').addEventListener('click', async () => {
    const quiet = { on: $('qh-on').checked, from: Number($('qh-from').value), to: Number($('qh-to').value), allow: [...document.querySelectorAll('#qh-allow input:checked')].map(i => i.value) };
    if (quiet.on && quiet.from === quiet.to) return flash($('qh-msg'), 'Pick different start and end times.');
    const r = await api('push', { action: 'quiet', quiet });
    if (r.status !== 200) return flash($('qh-msg'), r.data.error || 'Couldn\u2019t save.');
    flash($('qh-msg'), quiet.on ? 'Saved. Your phone will stay quiet during those hours.' : 'Quiet hours are off.'); loaders.alerts();
  });
  loaders.alerts = async () => {
    const { data } = await api('push'); pushKey = data.key; drawQuiet(data.quiet, data.quietNow, data.held);
    const iosBrowser = /iPhone|iPad/.test(navigator.userAgent) && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone);
    mySub = pushOk() ? await navigator.serviceWorker.ready.then(r => r.pushManager.getSubscription()).catch(() => null) : null;
    const mine = mySub && (data.devices || []).find(d => d.endpoint === mySub.endpoint);
    if (mine) document.querySelectorAll('#al-kinds input').forEach(i => { i.checked = mine.kinds.includes(i.value); });
    $('al-chip').className = `dash-chip ${mine ? 'dash-chip-ok' : ''}`; $('al-chip-text').textContent = mine ? 'On here' : 'Off here';
    $('al-on').textContent = mine ? 'Save choices' : 'Turn on alerts here';
    $('al-test').hidden = $('al-off').hidden = !mine;
    $('al-on').disabled = !pushOk() || iosBrowser;
    $('al-note').textContent = iosBrowser ? 'On iPhone, alerts only work in the installed dashboard app. Add it to your home screen (Share \u2192 Add to Home Screen), open it from there, then come back to this tab.'
      : !pushOk() ? 'This browser can\u2019t do alerts. Try the installed dashboard app on your phone.'
      : 'Get a notification when something happens on the site. Each phone or computer picks its own alerts.';
    $('al-devices').innerHTML = (data.devices || []).length ? `<ul class="dash-list">${data.devices.map(d => `
      <li class="dash-row"><div class="dash-row-main"><b>${esc(d.label)}${mySub && d.endpoint === mySub.endpoint ? ' (this one)' : ''}</b> <span class="dash-meta">since ${esc(when(d.at))}</span>
        <p>${d.kinds.length ? esc(d.kinds.map(k => KIND_NAMES[k] || k).join(', ')) : 'No alerts picked'}</p></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-danger" data-unsub="${esc(d.endpoint)}">Remove</button></div></li>`).join('')}</ul>` : '<p class="dash-note">None yet.</p>';
  };
  $('al-on').addEventListener('click', async () => {
    try {
      if (mySub && !$('al-off').hidden) { await api('push', { action: 'kinds', endpoint: mySub.endpoint, kinds: alertKinds() }); flash($('al-msg'), 'Saved.'); return loaders.alerts(); }
      if ((await Notification.requestPermission()) !== 'granted') return flash($('al-msg'), 'Notifications are blocked. Allow them in your phone\u2019s settings for this app, then try again.');
      const reg = await navigator.serviceWorker.ready;
      const old = await reg.pushManager.getSubscription();
      if (old && old.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(old.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== pushKey) await old.unsubscribe();
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(pushKey) });
      const { data } = await api('push', { action: 'subscribe', sub: sub.toJSON(), kinds: alertKinds(), label: deviceName() });
      flash($('al-msg'), data.error || 'Alerts are on for this device. Try "Send a test".');
    } catch { flash($('al-msg'), 'Couldn\u2019t turn alerts on here. Try again in the installed app.'); }
    loaders.alerts();
  });
  $('al-test').addEventListener('click', async () => { if (!mySub) return; const { data } = await api('push', { action: 'test', endpoint: mySub.endpoint }); flash($('al-msg'), data.error || 'Sent. It should pop up in a few seconds.'); });
  $('al-off').addEventListener('click', async () => {
    if (!mySub) return;
    await api('push', { action: 'remove', endpoint: mySub.endpoint }); await mySub.unsubscribe().catch(() => {});
    flash($('al-msg'), 'Alerts are off for this device.'); loaders.alerts();
  });
  $('al-devices').addEventListener('click', async e => {
    const b = e.target.closest('[data-unsub]'); if (!b || !confirm('Stop alerts on that device?')) return;
    await api('push', { action: 'remove', endpoint: b.dataset.unsub });
    if (mySub && b.dataset.unsub === mySub.endpoint) await mySub.unsubscribe().catch(() => {});
    loaders.alerts();
  });

  // ---------- Help search ----------
  $('help-find').addEventListener('input', () => {
    const q = $('help-find').value.trim().toLowerCase(); let shown = 0;
    document.querySelectorAll('.dash-help-item').forEach(d => { const hit = !q || d.textContent.toLowerCase().includes(q); d.hidden = !hit; d.open = !!q && hit; if (hit) shown++; });
    document.querySelectorAll('.dash-help h3').forEach(h => { let n = h.nextElementSibling, any = false; while (n && n.matches('.dash-help-item')) { if (!n.hidden) any = true; n = n.nextElementSibling; } h.hidden = !any; });
    $('help-none').hidden = shown > 0;
  });

  // ---------- Known devices + sign out everywhere ----------
  async function loadDevices() {
    const { data } = await api('devices'); const list = data.devices || [];
    $('dv-body').innerHTML = list.length ? `<ul class="dash-list">${list.map(d => `<li class="dash-row"><div class="dash-row-main"><b>${esc(d.label)}</b> <span class="dash-meta">${esc(d.place)}</span><p class="dash-req-meta">First seen ${esc(when(d.first))} · last login ${esc(when(d.last))}</p></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-dv="${esc(d.h)}">Forget</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No devices remembered yet. They\u2019re added the next time you log in.</p>';
  }
  $('dv-body').addEventListener('click', async e => { const b = e.target.closest('[data-dv]'); if (!b || !confirm('Forget this device? Its next login will count as new and ping your phone.')) return; await api('devices', { action: 'forget', h: b.dataset.dv }); loadDevices(); });
  $('dv-out').addEventListener('click', async () => {
    if (!confirm('Sign out everywhere? Every other phone and computer gets logged out right away. You stay logged in here.')) return;
    const { status } = await api('devices', { action: 'signout' });
    flash($('dv-msg'), status === 200 ? 'Done. Everywhere else is signed out.' : 'That didn\u2019t work. Try again.');
  });

  // ---------- Backup codes ----------
  let shownCodes = [];
  const loadBackup = async () => {
    const { data } = await api('backupcodes');
    $('bc-info').textContent = data.made ? `${data.left} of 10 left, made ${when(data.made)}.${data.left <= 3 ? ' Running low: make a fresh set.' : ''}` : 'You don\u2019t have any yet. Make a set now, before you need them.';
  };
  $('bc-make').addEventListener('click', async () => {
    if (!confirm('Make a new set of 10 backup codes? Any old ones stop working.')) return;
    const { data } = await api('backupcodes', { action: 'make' }); shownCodes = data.codes || [];
    $('bc-list').innerHTML = shownCodes.map(c => `<li><code>${esc(c)}</code></li>`).join(''); $('bc-show').hidden = false; loadBackup();
  });
  const codesText = () => `Dismeigh dashboard backup codes (made ${new Date().toLocaleDateString()})\nEach works once instead of the 6-digit code.\n\n${shownCodes.join('\n')}\n`;
  $('bc-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(codesText()); flash($('bc-info'), 'Copied.'); } catch {} });
  $('bc-save').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([codesText()], { type: 'text/plain' })); a.download = 'dismeigh-backup-codes.txt'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); });

  // ---------- Install as an app ----------
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('install-btn').hidden = false; });
  $('install-btn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $('install-btn').hidden = true; });
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('install-note').textContent = 'You’re using the installed dashboard app.';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const offline = () => { document.body.classList.toggle('dash-offline', !navigator.onLine); };
  addEventListener('online', offline); addEventListener('offline', offline); offline();

  // ---------- Search everything (Ctrl+K or /) ----------
  (() => {
    const dlg = $('sx'), box = $('sx-q'), list = $('sx-list'), msg = $('sx-msg');
    if (!dlg) return;
    let hits = [], sel = 0, timer = 0, seq = 0;
    const draw = () => {
      list.innerHTML = hits.map((h, i) => `<li role="option" id="sx-${i}" aria-selected="${i === sel}" data-i="${i}"><span class="sx-kind">${esc(h.kind)}</span><b>${esc(h.title)}</b>${h.text ? `<span class="sx-text">${esc(h.text)}</span>` : ''}</li>`).join('');
      box.setAttribute('aria-activedescendant', hits.length ? `sx-${sel}` : '');
      list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    };
    async function run() {
      const q = box.value.trim(), me = ++seq;
      if (q.length < 2) { hits = []; draw(); msg.textContent = 'Type at least 2 letters.'; return; }
      msg.textContent = 'Searching…';
      const r = await api(`search?q=${encodeURIComponent(q)}`).catch(() => null);
      if (me !== seq) return;
      if (!r || r.status !== 200) { msg.textContent = 'Search didn’t work. Try again.'; return; }
      hits = r.data.results || []; sel = 0; draw();
      msg.textContent = hits.length ? `${hits.length} found.` : 'Nothing found.';
    }
    function open() { if (dlg.open) return; dlg.showModal(); box.select(); if (box.value.trim().length >= 2) run(); else msg.textContent = 'Type at least 2 letters.'; }
    async function go(h) {
      if (!h) return;
      dlg.close();
      if (h.ckey) {
        location.hash = 'content'; openTab('content', false);
        const btn = document.querySelector(`#content-pick [data-content="${h.ckey}"]`);
        if (btn && (await loadContent(h.ckey)) !== false) location.hash = `content:ct-${h.index || 0}`;
        return;
      }
      location.hash = h.focus ? `${h.tab}:${h.focus}` : h.tab;
      if (!h.focus) openTab(h.tab);
    }
    box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; draw(); } }
      else if (e.key === 'Enter') { e.preventDefault(); go(hits[sel]); }
    });
    list.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) go(hits[Number(li.dataset.i)]); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    $('sx-open')?.addEventListener('click', open);
    document.addEventListener('keydown', e => {
      if (document.body.classList.contains('dash-out') || !$('sx-open') || $('sx-open').closest('[hidden]')) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) { e.preventDefault(); open(); }
    });
  })();
})();
