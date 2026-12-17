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
// Dashboard sections: tabs, stats, content editors, Ship's Log, leaderboards, banner and looks, login history, install.
// Not wrapped in a function on purpose: the tab files in /dashboard/tabs/ (loaded when their tab first opens) use these
// same top-level names, which plain scripts on one page share.
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0)); };
  const pkSupported = !!(window.PublicKeyCredential && navigator.credentials);
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Re-verify before risky changes (lib/admin.js, stepUpFor): the server answers 403 { stepUp: true, what }; ask for
  // Face ID / passkey or a code, then send the same request again once.
  const suB64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const suUnb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0)); };
  const suPost = body => fetch('/api/admin/stepup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }).then(async r => ({ status: r.status, data: await r.json().catch(() => ({})) }));
  function stepUpAsk(what) {
    return new Promise(resolve => {
      const d = document.createElement('dialog'); d.className = 'su-dialog'; d.setAttribute('aria-labelledby', 'su-h');
      d.innerHTML = `<form method="dialog" class="su-form"><h2 id="su-h">Confirm it&rsquo;s you</h2><p>To ${esc(what)}, confirm with Face ID / your passkey or a code from your authenticator app. Good for 5 minutes on this device.</p>
        <button type="button" class="dash-btn dash-primary su-pk" hidden>Use Face ID / passkey</button>
        <label for="su-code">Authenticator code <span>(or a backup code)</span></label><input id="su-code" inputmode="numeric" autocomplete="one-time-code" maxlength="9">
        <p class="dash-msg su-msg" role="status"></p>
        <div class="dash-actions"><button type="submit" class="dash-btn dash-primary su-go">Confirm</button><button type="button" class="dash-btn su-cancel">Cancel</button></div></form>`;
      document.body.append(d);
      const msg = t => { d.querySelector('.su-msg').textContent = t; };
      const done = ok => { d.close(); d.remove(); resolve(ok); };
      d.querySelector('.su-cancel').addEventListener('click', () => done(false));
      d.addEventListener('cancel', e => { e.preventDefault(); done(false); });
      suPost({ action: 'options' }).then(({ data: o }) => {
        if (!o.passkeys || !window.PublicKeyCredential) return;
        const b = d.querySelector('.su-pk'); b.hidden = false;
        b.addEventListener('click', async () => {
          try {
            const cred = await navigator.credentials.get({ publicKey: { challenge: suUnb64u(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: 'required', allowCredentials: o.allowCredentials.map(c => ({ type: 'public-key', id: suUnb64u(c.id) })) } });
            const r = await suPost({ action: 'passkey', id: suB64u(cred.rawId), clientDataJSON: suB64u(cred.response.clientDataJSON), authenticatorData: suB64u(cred.response.authenticatorData), signature: suB64u(cred.response.signature) });
            if (r.status === 200) done(true); else msg(r.data.error || 'That didn’t work.');
          } catch { msg('Passkey cancelled. You can use a code instead.'); }
        });
      }).catch(() => {});
      d.querySelector('.su-form').addEventListener('submit', async e => {
        e.preventDefault();
        const code = d.querySelector('#su-code').value.trim(); if (!code) return msg('Type the code from your authenticator app.');
        const r = await suPost({ action: 'code', code });
        if (r.status === 200) done(true); else msg(r.data.error || 'That didn’t work.');
      });
      d.showModal(); d.querySelector('#su-code').focus();
    });
  }
  const api = async (path, body, again = false) => {
    const r = await fetch(`/api/admin/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' });
    if (r.status === 401) { location.reload(); throw new Error('signed out'); }
    const data = await r.json().catch(() => ({}));
    if (r.status === 403 && data.stepUp && !again && await stepUpAsk(data.what || 'do that')) return api(path, body, true);
    return { status: r.status, data };
  };  const when = iso => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const flash = (el, msg) => { el.textContent = msg; clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ''; }, 4000); };

  // ---------- Tabs ----------
  const loaders = {};
  let current = 'overview';
  function openTab(name, push = true) {
    current = name;
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
    document.querySelectorAll('.dash-tabs [data-tab]').forEach(b => { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (push) history.replaceState(null, '', `#${name}`);
    return needTab(name).then(() => { if (current === name && Object.hasOwn(loaders, name)) loaders[name](); }, () => {
      const panel = document.querySelector(`[data-panel="${name}"]`);
      if (panel && !panel.querySelector('.dash-tab-error')) panel.insertAdjacentHTML('afterbegin', '<p class="dash-note dash-tab-error" role="alert">This tab didn\u2019t load. Check your connection and reload the page. The other tabs still work.</p>');
    });
  }
  // Tab files: each tab's code is its own file, loaded the first time the tab opens (or when you point at its button),
  // so the dashboard starts faster and a broken tab can't stop the others. TAB_NEEDS lists tabs whose code calls into
  // another tab's. Version numbers come from scripts/dash-tabs.mjs (run it after editing a tab file; the tests check).
  const TAB_FILES = { alerts: 'e39df852c8', arcade: '19eba996cd', clients: 'e1af26489a', content: 'fe3f41da47', guestbook: 'b0af1da7ad', help: '25cfc67513', notes: 'b3ba3baaa2', security: 'e9e958e2ec', site: '516527c4f6', streams: '0a6f7f2b63' };
  const TAB_NEEDS = { site: ['clients'], clients: ['site'] };
  const tabScripts = {};
  const loadTabScript = name => tabScripts[name] ||= new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = `/dashboard/tabs/${name}.js?v=${TAB_FILES[name]}`;
    el.onload = ok; el.onerror = () => { delete tabScripts[name]; el.remove(); fail(new Error(`tab ${name}`)); };
    document.head.append(el);
  });
  function needTab(name) {
    const all = new Set(), add = n => { if (Object.hasOwn(TAB_FILES, n) && !all.has(n)) { all.add(n); (TAB_NEEDS[n] || []).forEach(add); } };
    add(name);
    return Promise.all([...all].map(loadTabScript));
  }
  document.querySelectorAll('.dash-tabs [data-tab]').forEach(b => { const warm = () => { needTab(b.dataset.tab).catch(() => {}); }; b.addEventListener('pointerenter', warm, { once: true }); b.addEventListener('focus', warm, { once: true }); });
  document.querySelectorAll('.dash-tabs [data-tab]').forEach(b => b.addEventListener('click', () => { openTab(b.dataset.tab); $('panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); }));
  document.querySelectorAll('[data-refresh]').forEach(b => b.addEventListener('click', () => loaders[b.dataset.refresh]?.()));
  // A tapped phone alert opens #tab:item (like #guestbook:ask-12): open the tab, then scroll to and outline that item
  function fromHash() {
    const [raw, item] = location.hash.slice(1).split(':'), want = /^[a-z]+$/.test(raw || '') ? raw : (layout.pinned.some(k => home.has(k)) ? 'desk' : 'overview');
    openTab(document.querySelector(`[data-panel="${want}"]`) ? want : 'overview', false);
    if (!/^[a-z]+-\d+$/.test(item || '')) return;
    let tries = 0;
    const find = () => {
      const el = document.querySelector(`[data-focus="${item}"]`);
      if (el) {
        // the thing may be on a card that's pinned to My desk, or hidden: go where it is, and unfold hidden cards
        const tab = el.closest('[data-panel]')?.dataset.panel; if (tab && tab !== current) openTab(tab, false);
        if (el.closest('.dash-card-off')) { el.closest('[data-panel]').classList.add('dash-show-off'); applyLayout(); }
        el.classList.add('dash-focus'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.querySelector('textarea, button')?.focus({ preventScroll: true }); setTimeout(() => el.classList.remove('dash-focus'), 4000); history.replaceState(null, '', `#${current}`); }
      else if (++tries < 20) setTimeout(find, 200);
    };
    find();
  }
  // ---------- Your layout: pin cards to My desk, hide the ones you don't use, move them around (lib/layout.js) ----------
  // Every card in a tab gets a "…" menu. Pinned cards move to the My desk tab (which then opens first); hidden cards
  // fold away behind "N hidden cards: show them" at the bottom of their tab. Saved to your account, so every device matches.
  let layout = { pinned: [], hidden: [], order: {} };
  const cards = [...document.querySelectorAll('[data-panel] > .dash-card[aria-labelledby]')];
  const home = new Map(cards.map((c, i) => [c.getAttribute('aria-labelledby'), { card: c, tab: c.parentElement.dataset.panel, at: i }]));
  const cardName = c => (document.getElementById(c.getAttribute('aria-labelledby'))?.textContent || 'this card').trim();
  for (const { card } of home.values()) {
    const key = card.getAttribute('aria-labelledby');
    card.insertAdjacentHTML('afterbegin', `<details class="dash-cardmenu"><summary aria-label="Options for the ${esc(cardName(card))} card"><span aria-hidden="true">&hellip;</span></summary><div class="dash-cardmenu-list">
      <button type="button" data-lay="pin" data-key="${key}"></button><button type="button" data-lay="up" data-key="${key}">Move up</button><button type="button" data-lay="down" data-key="${key}">Move down</button><button type="button" data-lay="hide" data-key="${key}"></button></div></details>`);
  }
  function applyLayout() {
    const pinned = layout.pinned.filter(k => home.has(k)), desk = document.querySelector('[data-panel="desk"]');
    const tabs = new Map();  // tab -> keys in order
    for (const [k, h] of home) if (!pinned.includes(k)) { if (!tabs.has(h.tab)) tabs.set(h.tab, []); tabs.get(h.tab).push(k); }
    for (const [tab, keys] of tabs) {
      const want = (layout.order[tab] || []).filter(k => keys.includes(k));
      const rest = keys.filter(k => !want.includes(k)).sort((a, b) => home.get(a).at - home.get(b).at);
      // keep saved order, slotting cards that weren't in it (new ones) back near their usual spot
      const list = [...want]; for (const k of rest) { const after = list.findIndex(x => home.get(x).at > home.get(k).at); list.splice(after < 0 ? list.length : after, 0, k); }
      const panel = document.querySelector(`[data-panel="${tab}"]`), anchor = panel.querySelector('.dash-hidden-note');
      for (const k of list) panel.insertBefore(home.get(k).card, anchor);
    }
    for (const k of pinned) desk.appendChild(home.get(k).card);
    for (const [k, { card }] of home) {
      const off = layout.hidden.includes(k) && !pinned.includes(k);
      card.classList.toggle('dash-card-off', off);
      card.querySelector('[data-lay="pin"]').textContent = pinned.includes(k) ? 'Unpin from My desk' : 'Pin to My desk';
      card.querySelector('[data-lay="hide"]').textContent = off ? 'Show this card again' : 'Hide this card';
      card.querySelector('[data-lay="hide"]').hidden = pinned.includes(k);
    }
    // "N hidden cards" note at the bottom of each tab
    document.querySelectorAll('[data-panel]').forEach(panel => {
      const n = panel.querySelectorAll(':scope > .dash-card-off').length;
      let note = panel.querySelector(':scope > .dash-hidden-note');
      if (!n) { note?.remove(); panel.classList.remove('dash-show-off'); return; }
      if (!note) { note = document.createElement('p'); note.className = 'dash-hidden-note'; panel.appendChild(note); }
      note.innerHTML = `${n} hidden card${n === 1 ? '' : 's'}. <button type="button" class="dash-linkbtn" data-lay="peek">${panel.classList.contains('dash-show-off') ? 'Fold them away' : 'Show them'}</button>`;
      panel.appendChild(note);
    });
    document.querySelector('.dash-tabs [data-tab="desk"]').hidden = !pinned.length;
    desk.querySelector('.desk-intro').hidden = !pinned.length;
  }
  async function saveLayout() { const { status, data } = await api('layout', layout); if (status === 200) layout = data; }
  document.querySelector('.dash-panels, main')?.addEventListener('click', e => {
    const b = e.target.closest('[data-lay]'); if (!b) return;
    if (b.dataset.lay === 'peek') { const p = b.closest('[data-panel]'); p.classList.toggle('dash-show-off'); return applyLayout(); }
    const k = b.dataset.key, card = home.get(k)?.card; if (!card) return;
    card.querySelector('.dash-cardmenu').open = false;
    const act = b.dataset.lay;
    if (act === 'pin') {
      layout.pinned = layout.pinned.includes(k) ? layout.pinned.filter(x => x !== k) : [...layout.pinned, k];
      layout.hidden = layout.hidden.filter(x => x !== k);
      flash($('dash-layout-msg'), layout.pinned.includes(k) ? `Pinned to My desk: ${cardName(card)}.` : `Back in its usual tab: ${cardName(card)}.`);
    } else if (act === 'hide') {
      layout.hidden = layout.hidden.includes(k) ? layout.hidden.filter(x => x !== k) : [...layout.hidden, k];
      flash($('dash-layout-msg'), layout.hidden.includes(k) ? `Hidden: ${cardName(card)}. Find it at the bottom of this tab.` : `Showing ${cardName(card)} again.`);
    } else {
      const panel = card.parentElement, tab = panel.dataset.panel;
      const keys = [...panel.querySelectorAll(':scope > .dash-card[aria-labelledby]')].map(c => c.getAttribute('aria-labelledby'));
      const i = keys.indexOf(k), j = act === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= keys.length) return;
      [keys[i], keys[j]] = [keys[j], keys[i]];
      if (tab === 'desk') layout.pinned = keys; else layout.order = { ...layout.order, [tab]: keys };
    }
    applyLayout(); saveLayout();
    if (act === 'up' || act === 'down') { card.querySelector('.dash-cardmenu summary').focus(); card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  });
  // My desk: load each tab that owns a pinned card, so the cards fill in
  loaders.desk = async () => {
    const owners = [...new Set(layout.pinned.map(k => home.get(k)?.tab).filter(Boolean))];
    for (const t of owners) { try { await needTab(t); loaders[t]?.(); } catch {} }
  };
  async function loadLayout() { try { const { status, data } = await api('layout'); if (status === 200) layout = data; } catch {} applyLayout(); }
  document.addEventListener('dash:in', async () => { await loadLayout(); fromHash(); });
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
  // Morning briefing (lib/briefing.js): the latest one, first on Overview, each line linking to where it's handled
  function drawBriefing(b) {
    const card = $('mb-card'); if (!b?.lines) { card.hidden = true; return; }
    const at = new Date(b.at), old = Date.now() - at.getTime() > 36 * 3600000;
    $('mb-when').textContent = `Morning briefing \u00b7 ${at.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}${old ? ' (older)' : ''}`;
    $('mb-h').textContent = b.lines.length ? b.title.replace(/^Morning briefing: ?/, '') || 'Your briefing' : 'All clear';
    $('mb-list').innerHTML = b.lines.length ? b.lines.map(l => `<li class="mb-${esc(l.level)}"><button type="button" class="dash-linkbtn" data-mb-tab="${esc(l.tab)}" data-mb-focus="${esc(l.focus || '')}">${esc(l.text)}</button></li>`).join('') : '<li class="dash-note">Nothing waiting. Enjoy your day!</li>';
    card.hidden = false;
  }
  $('mb-list').addEventListener('click', e => {
    const b = e.target.closest('[data-mb-tab]'); if (!b) return;
    if (b.dataset.mbFocus) location.hash = `${b.dataset.mbTab}:${b.dataset.mbFocus}`; else { openTab(b.dataset.mbTab); $('panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  });
  $('mb-refresh').addEventListener('click', async () => { const { status, data } = await api('briefing?fresh=1'); if (status === 200) drawBriefing(data.last); });
  // ---------- Traffic right now (lib/spike.js) ----------
  async function loadTraffic() {
    const { status, data: t } = await api('traffic'); if (status !== 200) return;
    const max = Math.max(1, ...t.steps.map(x => x.n)), hot = t.last15 >= t.alertAt;
    $('tn-chip-t').textContent = hot ? 'Spike!' : `${t.last15} in 15 min`; $('tn-chip').className = `dash-chip ${hot ? 'dash-chip-warn' : ''}`;
    const tm = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    $('tn-body').innerHTML = `<div class="tn-bars" role="img" aria-label="Visits per 5 minutes over the last hour: ${t.steps.map(x => x.n).join(', ')}">${t.steps.map(x => `<span style="height:${Math.max(3, Math.round(x.n / max * 100))}%" title="${esc(tm(x.at))}: ${x.n}"></span>`).join('')}</div>
      <p class="dash-note">${t.last15} visit${t.last15 === 1 ? '' : 's'} in the last 15 minutes. Usually ${t.usual15 < 1 ? 'less than 1' : `about ${Math.round(t.usual15)}`}; an alert goes out at ${t.alertAt}.</p>
      ${t.lastSpike ? `<p class="dash-note"><b>Last spike:</b> ${esc(new Date(t.lastSpike.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}, ${t.lastSpike.n} visits in 15 minutes${t.lastSpike.source ? `, mostly from ${esc(t.lastSpike.source)}` : ''}${t.lastSpike.page ? `, landing on ${esc(t.lastSpike.page)}` : ''}.</p>` : ''}`;
  }
  loaders.overview = async () => {
    loadTraffic();
    api('briefing').then(r => { if (r.status === 200 && (r.data.settings.on || r.data.last)) drawBriefing(r.data.last); }).catch(() => {});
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
    spotlight: { note: 'The \u201cOn the ship\u2019s speakers\u201d card on the home page. Add every track you want (up to 50): visitors can skip through them all with the arrows, and the next track starts when they skip while one is playing. Paste a YouTube, Spotify or SoundCloud link. A Spotify artist link works too: its player plays through all of the songs on its own, and the card always starts on it. The player only loads when a visitor taps play.', fields: [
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
    updates: { note: 'Your posts for The Signal (the home page feed and /signal/) and the notice board on the Ship map: one list, shown in both. Visitors see a small \u201cNew\u201d dot in the menu until they open it. Pick a future date to schedule a post; drafts stay private. Site changes are best as friendly notes (\u201cPluto learned a few new tricks\u201d), no links needed.', fields: [
      F('date', 'Date', 'date', { required: true }), F('title', 'Title', 'text', { max: 80, required: true }), F('text', 'What changed', 'textarea', { max: 400 }),
      F('link', 'Link (like /garage/, optional)', 'text', { max: 120 }), F('label', 'Button words (optional, like \u201cListen\u201d)', 'text', { max: 30 }),
      F('cat', 'Category', 'select', { options: [['website', 'Ship upgrades (site changes)'], ['streaming', 'Streaming'], ['youtube', 'YouTube'], ['voice', 'Voice acting'], ['automotive', 'Garage'], ['community', 'Community'], ['projects', 'Projects'], ['personal', 'Personal'], ['milestones', 'Milestones'], ['partnerships', 'Partnerships'], ['collaborations', 'Collabs']] }),
      F('pinned', 'Pin to the top of The Signal', 'select', { options: [['false', 'No'], ['true', 'Yes']] }), F('draft', 'Status', 'select', { options: [['false', 'Published (a future date waits until that day)'], ['true', 'Draft (only you see it)']] }),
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
    plutoqa: { note: 'Pluto\u2019s own answers when visitors ask him things (the paw button on any page). He already answers the basics himself from the site (live, schedule, games, work, voice, the car, Discord, what\u2019s new); add answers here for anything else, or to say it your way. Yours win when the words match.', fields: [
      F('keys', 'Words that bring it up (comma separated, like: merch, shirt, hoodie)', 'text', { max: 300, required: true }), F('say', 'What Pluto says (one per line; he picks one at random)', 'textarea', { max: 1200, required: true }),
      F('link', 'Button (optional): Label | /page/ or https://...', 'text', { max: 300 }), F('page', 'Only on this page (optional, like /garage/)', 'text', { max: 60 }),
    ] },
    plutohints: { note: 'Pluto\u2019s secret hints. When someone asks him for a hint, he picks a secret they haven\u2019t found yet and gives the clue; ask again for the bigger nudge. Keep nudges vague: never the full answer (the Secret hints page has the big hints).', fields: [
      F('id', 'Secret', 'select', { options: [['bang', 'BANG!'], ['redline', 'Redline'], ['bounty', 'Bounty claimed'], ['realone', 'For the real ones'], ['swordfish', 'Swordfish'], ['explorer', 'Explorer'], ['spotted', 'Spotted in the wild'], ['konami', 'Cheat code'], ['nightowl', 'Night owl'], ['arcade', 'Arcade'], ['lorebuff', 'Lore buff'], ['tourgrad', 'Tour graduate'], ['stowaway', 'Stowaway'], ['catspotter', 'Cat spotter']] }),
      F('clue', 'Clue', 'text', { max: 200, required: true }), F('nudge', 'Bigger nudge (still not the answer)', 'text', { max: 200 }),
    ] },
    plutoguide: { single: true, note: 'Pluto as the site guide: whether he answers questions, the suggested questions he offers, and a short note he shows first (like \u201cSubathon this Saturday!\u201d).', fields: [
      F('on', 'Pluto answers questions', 'select', { options: [['true', 'On'], ['false', 'Off']] }), F('prompts', 'Suggested questions (one per line, up to 8; leave empty for his usual ones)', 'textarea', { max: 600 }),
      F('note', 'Note at the top (optional)', 'text', { max: 160 }), F('noteLink', 'Note button (optional): Label | link', 'text', { max: 300 }), F('noteUntil', 'Show the note until (YYYY-MM-DD, optional)', 'text', { max: 10 }),
      F('pick', '\u201cSurprise me\u201d sometimes picks this (optional): Label | link', 'text', { max: 300 }),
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
    gear: { note: 'Captain\u2019s Quarters (/gear/): what you stream with. Pick a section for each item. Links are optional (a store or product page). Nothing shows until you switch the page on below.', fields: [
      F('group', 'Section', 'select', { options: [['stream', 'Streaming (camera, capture, lights)'], ['audio', 'Audio (mic, headphones)'], ['pc', 'PC'], ['vtuber', 'VTuber setup'], ['desk', 'Desk & extras'], ['car', 'In the car']] }),
      F('name', 'What it is', 'text', { max: 80, required: true }), F('note', 'Note (optional, like why you like it)', 'text', { max: 200 }), F('link', 'Link (https://..., optional)', 'text', { max: 300 }),
    ] },
    pinned: { single: true, note: 'Pins a clip at the top of Clips on the home page. Twitch, YouTube or TikTok links.', fields: [
      F('url', 'Clip link (https://...)', 'text', { max: 300 }), F('title', 'Title (optional)', 'text', { max: 100 }), F('by', 'Clipped by', 'text', { max: 40 }),
      F('reason', 'Why it’s pinned (optional, e.g. Clip of the Month)', 'text', { max: 120 }), F('until', 'Unpin after', 'date'),
    ] },
  };
  const WRAP = { watching: 'watching', approved: 'approved', newyear: 'goals', advent: 'notes', backlog: 'backlog', gear: 'gear', quotes: 'quotes', lore: 'entries', verdicts: 'verdicts', crew: 'crew', pinned: 'pinned', pricing: 'pricing', sponsors: 'sponsors', casting: 'casting', faq: 'faq', builder: 'builder', garage: 'garage', captions: 'captions', collabs: 'collabs', meets: 'meets', updates: 'updates', dyno: 'dyno', spotlight: 'spotlight', plutoqa: 'answers', plutoguide: 'guide', plutohints: 'hints' };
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
  async function loadContent(k) {
    if (dirty && !confirm('You have unsaved changes. Leave them?')) return false;
    kind = k; dirty = false; $('content-msg').textContent = '';
    document.querySelectorAll('#content-pick [data-content]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.content === k)));
    $('content-body').innerHTML = '<p class="dash-note">Loading&hellip;</p>';
    const { data } = await api(`content?key=${k}`);
    const v = data[WRAP[k]];
    items = SCHEMA[k].single ? (v ? [v] : []) : (Array.isArray(v) ? v.map(x => ({ ...x })) : v && typeof v === 'object' ? [{ ...v }] : []);  // a list that used to be one item (like the speakers' track)
    if (k === 'gear') api('site').then(r => { $('gear-on').checked = !!r.data.gear; }).catch(() => {});
    drawContent();
    return true;
  }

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

  // Game library: off-stream hours, hide, merge names, "why I play it"
  let gm = null;

  // Your Choice votes: schedule a vote for a stream night, watch it live, copy Discord posts, settle ties
  let tot = null, totEdit = 0;
  const toLocalInput = t => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  function totFormReset() {
    totEdit = 0; $('tot-form').reset(); $('tot-form-h').textContent = 'New vote'; $('tot-save').textContent = 'Schedule vote'; $('tot-cancel-edit').hidden = true;
    $('tot-opens').value = toLocalInput(Date.now()); $('tot-closes').value = toLocalInput(Date.now() + 3 * 86400000);
  }
  totFormReset();
  const clipsDirty = () => { $('cl-msg').textContent = 'Unsaved changes'; };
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
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  const NAMES = { newyear: 'New Year', mlk: 'MLK Day', valentines: 'Valentine’s', presidents: 'Presidents’ Day', stpatricks: 'St. Patrick’s', easter: 'Easter', mothers: 'Mother’s Day', memorial: 'Memorial Day', fathers: 'Father’s Day', juneteenth: 'Juneteenth', july4: 'Fourth of July', labor: 'Labor Day', spooky: 'Spooky (October)', veterans: 'Veterans Day', thanksgiving: 'Thanksgiving', holiday: 'Holidays (December)', birthday: 'Your birthday', anniversary: 'Twitch anniversary' };
  let coTaken = new Set();
  // ---------- One inbox (lib/inbox.js) ----------
  const IB_ICON = { 'Quote request': '💼', 'Voice inquiry': '🎙️', 'Collab request': '🤝', 'Sponsorship request': '🤝', 'Change request': '✏️', 'File upload': '📎', 'Intake answers': '📝',
    'Review to approve': '⭐', 'Ask the Captain': '❓', 'Ship’s Log entry': '📖', 'Dispatch letter': '📰', 'Game recommendation': '🎮', 'Anime recommendation': '📺',
    'Clip suggestion': '🎬', 'Quote suggestion': '💬', 'Site feedback': '🛠️' };
  let ib = { items: [], snoozed: [], resolved: [], archived: [], categories: {}, states: {} };
  const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
  const IB_MARK = [['read', 'Read'], ['pending', 'Waiting on them'], ['responded', 'Replied'], ['done', 'Resolved'], ['archived', 'Archive'], ['unread', 'Mark as new']];
  function drawInbox() {
    const view = $('ib-view').value, cat = $('ib-cat').value, sort = $('ib-sort').value, q = $('ib-q').value.trim().toLowerCase();
    if ($('ib-cat').options.length <= 1) $('ib-cat').insertAdjacentHTML('beforeend', Object.entries(ib.categories || {}).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join(''));
    let list = (ib[view] || []).filter(it => (!cat || it.cat === cat) && (!q || `${it.kind} ${it.title} ${it.text} ${it.note}`.toLowerCase().includes(q)));
    list = [...list].sort((a, b) => (sort === 'old' ? a.at.localeCompare(b.at) : sort === 'unread' ? ((a.state === 'new' ? 0 : 1) - (b.state === 'new' ? 0 : 1)) || b.at.localeCompare(a.at) : b.at.localeCompare(a.at)));
    const row = it => `<li class="dash-row dash-ib-row${it.state === 'new' ? ' is-new' : ''}"><div class="dash-row-main"><span class="dash-ib-kind"><span aria-hidden="true">${IB_ICON[it.kind] || '✉️'}</span> ${esc(it.kind)}</span>
        <span class="ib-state ib-state-${esc(it.state)}">${esc(ib.states?.[it.state] || it.state)}</span> <span class="dash-meta">${esc(ago(it.at))}${it.until ? ` · until ${esc(when(it.until))}` : ''}</span>
      <b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}
      <details class="ib-note"${it.note ? ' open' : ''}><summary>${it.note ? 'Your note' : 'Add a private note'}</summary><label class="dash-sr" for="ibn-${esc(it.key)}">Private note</label><textarea id="ibn-${esc(it.key)}" rows="2" maxlength="1000" data-ib-note="${esc(it.key)}">${esc(it.note)}</textarea><button type="button" class="dash-btn dash-small" data-ib="note" data-key="${esc(it.key)}">Save note</button></details></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-primary" data-ib="open" data-key="${esc(it.key)}">Open</button>
      ${view === 'items' ? `<label class="dash-sr" for="ibm-${esc(it.key)}">Mark ${esc(it.title)} as</label><select class="ib-mark" id="ibm-${esc(it.key)}" data-key="${esc(it.key)}"><option value="">Mark as&hellip;</option>${IB_MARK.filter(([k]) => k !== it.state && !(k === 'unread' && it.state === 'new')).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <button type="button" class="dash-btn dash-small" data-ib="snooze" data-hours="20" data-key="${esc(it.key)}">Tomorrow</button><button type="button" class="dash-btn dash-small" data-ib="snooze" data-hours="168" data-key="${esc(it.key)}">Next week</button>`
        : `<button type="button" class="dash-btn dash-small" data-ib="undo" data-key="${esc(it.key)}">Back to the inbox</button>`}</div></li>`;
    $('ib-count').textContent = ib.unread ? `${ib.unread} new` : ib.items.length; $('ib-count').hidden = !ib.items.length;
    const empty = view === 'items' ? (cat || q ? 'Nothing matches.' : 'Inbox zero. Nothing waiting on you.') : 'Nothing here.';
    $('ib-body').innerHTML = list.length ? `<ul class="dash-list">${list.slice(0, 60).map(row).join('')}</ul>${list.length > 60 ? `<p class="dash-note">Showing 60 of ${list.length}. Search or pick a category to narrow it down.</p>` : ''}` : `<p class="dash-note">${empty}</p>`;
  }
  const loadInbox = async () => { const { status, data } = await api('inbox'); if (status === 200) { ib = data; drawInbox(); } };
  $('ib-refresh').addEventListener('click', loadInbox);
  ['ib-view', 'ib-cat', 'ib-sort'].forEach(id => $(id).addEventListener('change', drawInbox));
  $('ib-q').addEventListener('input', drawInbox);
  const ibAll = () => [...ib.items, ...ib.snoozed, ...(ib.resolved || []), ...(ib.archived || [])];
  const ibSend = async (key, action, extra = {}) => {
    const { status, data } = await api('inbox', { key, action, ...extra });
    if (status !== 200) { flash($('ib-msg'), data.error || 'Couldn’t do that.'); return false; }
    ib = data; drawInbox(); return true;
  };
  $('ib-body').addEventListener('change', async e => {
    const sel = e.target.closest('.ib-mark'); if (!sel || !sel.value) return;
    const label = IB_MARK.find(([k]) => k === sel.value)?.[1];
    if (await ibSend(sel.dataset.key, sel.value)) flash($('ib-msg'), sel.value === 'done' ? 'Resolved.' : sel.value === 'archived' ? 'Archived.' : `Marked: ${label}.`);
  });
  $('ib-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-ib]'); if (!b) return;
    const it = ibAll().find(x => x.key === b.dataset.key); if (!it) return;
    if (b.dataset.ib === 'open') {
      if (it.state === 'new') api('inbox', { key: it.key, action: 'read' }).then(r => { if (r.status === 200) { ib = r.data; drawInbox(); } });
      location.hash = it.focus ? `${it.tab}:${it.focus}` : it.tab; if (!it.focus) { openTab(it.tab); $('panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); } return;
    }
    if (b.dataset.ib === 'note') { const t = $('ib-body').querySelector(`[data-ib-note="${CSS.escape(it.key)}"]`); if (await ibSend(it.key, 'note', { note: t ? t.value : '' })) flash($('ib-msg'), 'Note saved. Only you can see it.'); return; }
    if (await ibSend(it.key, b.dataset.ib, { hours: Number(b.dataset.hours) || 0 })) flash($('ib-msg'), { snooze: 'Snoozed.', undo: 'Back in the inbox.' }[b.dataset.ib] || 'Done.');
  });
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

  // ---------- Business card QR ----------
  // Everything is drawn in the browser. The link is built only from the fixed page list, never from typed text.
  const QR_PAGES = ['/', '/work/', '/voice/'];
  const qrUrl = () => { const pg = QR_PAGES.includes($('qr-page').value) ? $('qr-page').value : '/'; return `https://denizen-dismeigh.com${pg}${$('qr-count').checked ? '?src=card' : ''}`; };
  const qrDraw = () => {
    const url = qrUrl();
    $('qr-url').textContent = url;
    $('qr-box').innerHTML = window.dismeighQrSvg ? window.dismeighQrSvg(url, 'H', 'QR code that opens denizen-dismeigh.com') : '';
    try { localStorage.setItem('dm-qr', JSON.stringify({ page: $('qr-page').value, count: $('qr-count').checked, l1: $('qr-line1').value, l2: $('qr-line2').value })); } catch {}
  };
  qrDraw();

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
      ${pr.opened && !pr.accepted ? `<p class="dash-opened">Opened by the client ${esc(when(pr.opened))}</p>` : ''}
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
      ${ag.opened && !ag.signed ? `<p class="dash-opened">Opened by the client ${esc(when(ag.opened))}, not signed yet</p>` : ''}
      ${ag.signed ? `<p class="dash-signed">Signed by <b>${esc(ag.signed.name)}</b> on ${esc(when(ag.signed.at))}${ag.signed.terms ? ` (terms version ${esc(ag.signed.terms.version)})` : ''}. Editing it makes a new version that needs signing again.</p>` : '<p class="dash-hint">What you\u2019re doing, for how much. The client signs it on a private link.</p>'}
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
      ${inv.opened ? `<p class="dash-opened">Opened by the client ${esc(when(inv.opened))}</p>` : ''}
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
      <h4>Monthly care plan</h4>
      <p class="dash-hint">On the 1st of each month the site makes ${esc(j.client)}&rsquo;s invoice, puts it on their client page with a pay button, and nudges you if it&rsquo;s still unpaid after 5 days. Marking one paid records the payment in Income.</p>
      <label class="dash-check-line"><input type="checkbox" id="cp-on-${j.id}"${j.care?.on ? ' checked' : ''}> <span>Bill ${esc(j.client)} every month</span></label>
      <div class="dash-two">
        <div><label for="cp-amt-${j.id}">Monthly amount</label><input id="cp-amt-${j.id}" inputmode="decimal" placeholder="40" value="${j.care?.cents ? (j.care.cents / 100).toFixed(2) : ''}"></div>
        <div><label for="cp-start-${j.id}">First month</label><input id="cp-start-${j.id}" type="month" value="${esc(j.care?.start || today.slice(0, 7))}"></div>
      </div>
      <label for="cp-label-${j.id}">Invoice line <span>(optional; the month is added)</span></label><input id="cp-label-${j.id}" maxlength="80" placeholder="${esc(j.service || 'Monthly site care')}" value="${esc(j.care?.label || '')}">
      <div class="dash-two">
        <div><label for="cp-pl-${j.id}">Pay link <span>(Ko-fi, PayPal, Stripe&hellip;)</span></label><input id="cp-pl-${j.id}" type="url" placeholder="https://ko-fi.com/..." value="${esc(j.care?.payLink || '')}"></div>
        <div><label for="cp-pb-${j.id}">Button text</label><input id="cp-pb-${j.id}" maxlength="40" placeholder="Pay on Ko-fi" value="${esc(j.care?.payLabel && j.care.payLabel !== 'Pay now' ? j.care.payLabel : '')}"></div>
      </div>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small dash-primary" data-tool="care-save" data-id="${j.id}">Save care plan</button>${j.care?.on && !(j.bills || []).some(b => b.month === today.slice(0, 7)) ? `<button type="button" class="dash-btn dash-small" data-tool="care-now" data-id="${j.id}">Save and bill this month now</button>` : ''}</div>
      ${(j.bills || []).length ? `<ul class="dash-bills">${j.bills.map(b => `<li class="is-${esc(b.status)}"><b>${esc(b.monthName)}</b> · ${esc(money(b.cents))} · ${b.status === 'paid' ? `paid ${esc(b.paidDay || '')}` : 'unpaid'}${b.opened ? ` · opened ${esc(when(b.opened))}` : ''}${b.token ? '' : ' · link off'}
        <span class="dash-actions">${b.status === 'paid' ? `<button type="button" class="dash-btn dash-small" data-tool="bill-unpaid" data-id="${j.id}" data-bid="${b.id}">Mark unpaid</button>` : `<select aria-label="Paid how" id="bm-${b.id}">${(board.methods || []).map(m => `<option>${esc(m)}</option>`).join('')}</select><button type="button" class="dash-btn dash-small dash-primary" data-tool="bill-paid" data-id="${j.id}" data-bid="${b.id}">Mark paid</button>`}
        ${b.token ? `<button type="button" class="dash-btn dash-small" data-tool="bill-copy" data-id="${j.id}" data-code="${esc(b.token)}">Copy link</button><a class="dash-btn dash-small" href="/invoice/?c=${esc(b.token)}" target="_blank" rel="noopener noreferrer">View</a><button type="button" class="dash-btn dash-small dash-danger" data-tool="bill-off" data-id="${j.id}" data-bid="${b.id}">Turn off link</button>` : `<button type="button" class="dash-btn dash-small" data-tool="bill-on" data-id="${j.id}" data-bid="${b.id}">Turn link on</button>`}
        <button type="button" class="dash-btn dash-small dash-danger" data-tool="bill-del" data-id="${j.id}" data-bid="${b.id}">Delete</button></span></li>`).join('')}</ul>` : ''}
      <h4>Renewals</h4>
      <label for="rn-${j.id}">Domain, hosting, paid bots&hellip; <span>(one per line: what | date | who pays: client or me | yearly, monthly or once)</span></label>
      <textarea id="rn-${j.id}" rows="3" maxlength="1500" placeholder="Domain bluebird.com | 2027-03-03 | client | yearly&#10;Hosting (Netlify Pro) | 2027-01-15 | me | monthly">${esc(j.renewalsText || '')}</textarea>
      <p class="dash-hint">You get a heads-up 30 and 7 days before each one. They show on ${esc(j.client)}&rsquo;s client page too. Yearly and monthly ones move to the next date on their own.</p>
      <button type="button" class="dash-btn dash-small" data-tool="renewals" data-id="${j.id}">Save renewals</button>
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


  // ---------- Streams (the stream calendar) ----------
  let stBoard = null, stEdit = null;
  const todayET = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const etWhen = iso => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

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
  ['sg-week', 'sg-size'].forEach(id => $(id).addEventListener('change', drawGraphic));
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
  // + and - keys count while the card is on screen (not while typing)
  document.addEventListener('keydown', e => {
    if (!dc?.game || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const r = $('dc-run').getBoundingClientRect(); if (!r.height || r.bottom < 0 || r.top > innerHeight) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); dcBump(1); } else if (e.key === '-' || e.key === '_') { e.preventDefault(); dcBump(-1); }
  });


  // Booth mode link: which clips play
  const boothLink = () => { const on = [...document.querySelectorAll('#booth-clips input:checked')].map(x => x.value); $('booth-open').href = `/booth/?clips=${on.length ? on.map(v => encodeURIComponent(v.replace(/[^\w-]/g, ''))).join(',') : 'none'}`; try { localStorage.setItem('dm-booth-clips', on.join(',') || 'none'); } catch {} }; boothLink();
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
  function drawExpenses() {
    if (!$('ex-cat').options.length) { $('ex-cat').innerHTML = (board.categories || []).map(c => `<option>${esc(c)}</option>`).join(''); $('ex-day').value = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); }
    const list = (board.expenses || []).slice(0, 15);
    $('ex-list').innerHTML = list.length ? `<ul class="dash-pays">${list.map(e => `<li>${esc(e.day)} · <b>${esc(money(e.amount_cents))}</b> · ${esc(e.category)}${e.note ? ` · ${esc(e.note)}` : ''} <button type="button" class="dash-btn dash-small dash-danger" data-exp-del="${e.id}">Delete</button></li>`).join('')}</ul>${(board.expenses || []).length > 15 ? '<p class="dash-hint">Showing the newest 15. The spreadsheet has them all.</p>' : ''}` : '<p class="dash-hint">No expenses logged yet.</p>';
  }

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

  const drawBoard = d => { if (d && d.requests) board = d; drawRequests(); drawJobs(); drawExpenses(); drawAuditions(); if ($('cal-grid')) drawCal(); };
  // "Built by Denizen Technologies" badge: plain HTML with its own styles, nothing loaded from this site, no tracking pixel
  function badgeHtml(code, look = 'dark') {
    const dark = look === 'dark', bg = dark ? '#14110f' : '#fffaf0', fg = dark ? '#efe6d2' : '#14110f', ac = dark ? '#e3a92b' : '#b73b2c';
    return `<a href="https://www.denizen-dismeigh.com/built/${code}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:2px solid ${ac};border-radius:3px;background:${bg};color:${fg};font:600 12px/1.2 system-ui,-apple-system,'Segoe UI',sans-serif;text-decoration:none;letter-spacing:.02em">Built by <span style="color:${ac};font-weight:800;text-transform:uppercase">Denizen Technologies</span></a>`;
  }
  // Quiet hours (shared by every device)
  const hourName = h => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
  for (const id of ['qh-from', 'qh-to']) $(id).innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}">${hourName(h)}</option>`).join('');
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

