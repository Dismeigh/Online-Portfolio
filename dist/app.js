// Shared across every page: app install support, the spaceship cursor, and the secret achievements.
// Error reports: if a script on this site breaks, send a short note to the dashboard (no personal info, max 5 per page)
if (!window.__dismeighErrors) {
  window.__dismeighErrors = true;
  const sent = new Set();
  const report = (msg, src, line) => {
    try {
      if (!msg || !src || sent.size >= 5 || location.hostname === 'localhost') return;
      const u = new URL(src, location.href); if (u.origin !== location.origin) return;
      const key = `${msg}|${u.pathname}|${line}`; if (sent.has(key)) return; sent.add(key);
      fetch('/api/errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ msg: String(msg).slice(0, 300), src: u.pathname, line: line || 0, page: location.pathname }) }).catch(() => {});
    } catch {}
  };
  addEventListener('error', e => { if (e.error || e.message) report(e.message || String(e.error), e.filename, e.lineno); });
  addEventListener('unhandledrejection', e => {
    const r = e.reason, stack = String(r?.stack || ''), m = stack.match(/(https?:\/\/[^\s)]+?):(\d+):\d+/);
    if (m) report(r?.message || String(r), m[1], Number(m[2]));
  });
  // Content Security Policy: if the browser blocks something on this site, report it (only the kind of thing and where
  // it came from, never page content), so a too-strict rule or an injected script shows up in Error reports
  addEventListener('securitypolicyviolation', e => {
    let from = 'inline'; try { from = e.blockedURI && /^https?:/.test(e.blockedURI) ? new URL(e.blockedURI).host : e.blockedURI || 'inline'; } catch {}
    report(`Security policy blocked ${String(e.effectiveDirective || e.violatedDirective).split(' ')[0]} from ${from}`, location.href, e.lineNumber || 0);
  });
}
// dmGet: one fetch per address per page view, shared by every script that asks (same code in app.js, home.js and
// log.js; whichever loads first defines it). Each caller gets its own copy. { fresh: true } asks the server again.
window.dmGet = window.dmGet || ((url, { fresh = false, cache } = {}) => {
  const memo = window.dmGet.memo || (window.dmGet.memo = new Map());
  if (fresh || !memo.has(url)) memo.set(url, fetch(url, cache ? { cache } : undefined).then(r => (r.ok ? r.json() : null)).catch(() => null));
  return memo.get(url).then(d => (d == null ? null : typeof structuredClone === 'function' ? structuredClone(d) : JSON.parse(JSON.stringify(d))));
});
// Shared behavior for the site's public forms (quote, collab, sponsorship, Ask the Captain, recommendations, letters,
// suggestions, feedback, the Ship's Log...). Each form keeps its own fields and wording; this only makes them behave
// the same: the button is locked while sending (no double submits), "Sent" only appears when the server accepted it,
// errors say what to fix and move focus to that field, and the result is announced to screen readers.
//   const d = await dmSubmit({ form, btn, msg, url, data, ok: 'Sent!' or d => '...', fail: 'Couldn't send that.' });
//   d is the server's reply when it worked, or null when it didn't (the message is already shown).
window.dmFormMsg = (msg, text, ok) => {
  if (!msg) return;
  if (!msg.hasAttribute('role')) msg.setAttribute('role', 'status');
  msg.classList.add('form-msg'); msg.classList.toggle('is-ok', ok === true); msg.classList.toggle('is-error', ok === false);
  msg.textContent = text || '';
};
// Cloudflare Turnstile ("are you human?") for the forms that send Dismeigh a message (lib/turnstile.js). Does nothing
// until the keys are set in Cloudflare. The check script loads only when one of these forms is sent, and the widget
// sits just above the form's status line: invisible unless Cloudflare needs a click. Returns a one-use token,
// null when the check is off, or false when it failed or timed out.
window.dmHuman = window.dmHuman || (() => {
  let keyP, libP;
  const key = () => keyP || (keyP = fetch('/api/turnstile').then(r => (r.ok ? r.json() : {})).then(d => d.siteKey || null).catch(() => null));
  const lib = () => libP || (libP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
    s.onload = () => res(window.turnstile); s.onerror = () => { libP = null; rej(new Error('turnstile')); };
    document.head.append(s);
  }));
  const run = async msg => {
    const k = await key(); if (!k) return null;
    let ts; try { ts = await lib(); } catch { return false; }
    const box = document.createElement('div'); box.className = 'dm-human';
    (msg?.parentNode ? msg.before(box) : document.body.append(box));
    return new Promise(done => {
      let id; const end = v => { clearTimeout(t); try { ts.remove(id); } catch {} box.remove(); done(v); };
      const t = setTimeout(() => end(false), 60000);
      try { id = ts.render(box, { sitekey: k, appearance: 'interaction-only', callback: tok => end(tok), 'error-callback': () => end(false), 'timeout-callback': () => end(false) }); }
      catch { end(false); }
    });
  };
  run.forms = /^\/api\/(ask|collab|feedback|letters|log|quote|recs|suggest)$/;
  return run;
})();
window.dmSubmit = async ({ btn, msg, url, data, ok, fail = 'Couldn’t send that. Try again.', focus, method = 'POST' }) => {
  if (btn?.getAttribute('aria-busy') === 'true') return null;
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  window.dmFormMsg(msg, 'Sending…', null);
  try {
    if (window.dmHuman.forms.test(url) && method === 'POST') {
      const token = await window.dmHuman(msg);
      if (token === false) { window.dmFormMsg(msg, 'The “are you human?” check didn’t finish. Please try again.', false); return null; }
      if (token) data = { ...data, cfTurnstile: token };
    }
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      window.dmFormMsg(msg, d.error || fail, false);
      if (d.field) { const el = typeof focus === 'function' ? focus(d.field) : document.getElementById(d.field); el?.focus?.(); }
      return null;
    }
    window.dmFormMsg(msg, typeof ok === 'function' ? ok(d) : ok || 'Sent!', true);
    return d;
  } catch { window.dmFormMsg(msg, 'Couldn’t reach the site. Check your connection and try again.', false); return null; }
  finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
};
(() => {
  // Ship Configuration (the footer's settings button): every visitor preference in one place. Kept on this device only
  // (localStorage), like everything else here; the keys are the same ones the site has always used, so nothing resets.
  const pref = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const PREF = { motion: pref('dm-motion') === 'less', fx: pref('dm-fx') !== 'off', hats: pref('dm-cat-hats') !== 'off', cursor: pref('dm-cursor') !== 'off', chatter: pref('dm-cat-quiet') !== '1' };
  window.dismeighPrefs = PREF;
  if (PREF.motion && !document.documentElement.classList.contains('less-motion')) {  // pages without the early head check
    document.documentElement.classList.add('less-motion');
    const mm = matchMedia.bind(window);
    window.matchMedia = q => (/prefers-reduced-motion:\s*reduce/.test(q) ? { matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } } : mm(q));
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Ship Configuration: one place to switch things off ----------
  (() => {
    const legal = document.querySelector('.footer-legal');
    if (!legal || /^\/(dashboard|overlay)/.test(location.pathname)) return;
    const sysMotion = (() => { try { return window.matchMedia === matchMedia && !PREF.motion && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
    const open = document.createElement('button'); open.type = 'button'; open.className = 'footer-settings'; open.innerHTML = '<span aria-hidden="true">&#9881;</span> Ship configuration';
    const dot = document.createElement('span'); dot.setAttribute('aria-hidden', 'true'); dot.textContent = '·'; legal.append(' ', dot, ' ', open);
    const set = (k, v) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
    // [group, id, label, note, read, write]. Every switch only turns things off; your device's "reduce motion" always wins.
    const ITEMS = [
      ['Pluto', 'cat', 'Pluto, the ship’s cat', 'Shows Pluto at the bottom of every page.', () => pref('dm-cat-hide') !== '1', v => set('dm-cat-hide', v ? null : '1')],
      ['Pluto', 'chatter', 'Pluto speaks up on his own', 'Now and then he comments on the page or suggests a stretch. He always answers when you tap him.', () => PREF.chatter, v => set('dm-cat-quiet', v ? null : '1')],
      ['Pluto', 'hats', 'Pluto’s holiday hats', 'Santa hats, party hats and the rest.', () => PREF.hats, v => set('dm-cat-hats', v ? null : 'off')],
      ['Look and motion', 'motion', 'Less motion', sysMotion ? 'Already on: your device asks for less motion.' : 'Stops animations, the title intro and moving effects. Pluto sits still.', () => sysMotion || PREF.motion, v => set('dm-motion', v ? 'less' : null)],
      ['Look and motion', 'intro', 'Opening title sequence', 'The “Now showing” title card on your first home page visit of the day. You can always skip it.', () => pref('dm-intro') !== 'off', v => set('dm-intro', v ? null : 'off')],
      ['Look and motion', 'seasonal', 'Holiday looks', 'The home page’s seasonal colors for holidays and channel anniversaries.', () => pref('dm-seasonal') !== 'off', v => set('dm-seasonal', v ? null : 'off')],
      ['Look and motion', 'fx', 'Falling effects', 'Snow, confetti, leaves and the other holiday effects.', () => PREF.fx, v => { set('dm-fx', v ? null : 'off'); if (!v) set('dm-snow', '0'); }],
      ['Look and motion', 'cursor', 'Spaceship cursor', 'The little ship that follows your mouse, and its trail.', () => PREF.cursor, v => set('dm-cursor', v ? null : 'off')],
    ];
    const KEYS = ['dm-cat-hide', 'dm-cat-quiet', 'dm-cat-hats', 'dm-motion', 'dm-intro', 'dm-seasonal', 'dm-fx', 'dm-snow', 'dm-cursor'];
    let dlg = null, changed = false;
    function build() {
      dlg = document.createElement('dialog'); dlg.className = 'site-settings'; dlg.setAttribute('aria-labelledby', 'ss-h');
      dlg.innerHTML = '<h2 id="ss-h">Ship Configuration</h2><p class="ss-sub">Saved on this device only. No account needed.</p><div class="ss-groups"></div>'
        + '<section class="ss-group" aria-labelledby="ss-g-alerts"><h3 class="ss-group-h" id="ss-g-alerts">Alerts</h3><p class="ss-alerts">Go-live alerts, game night pings and calendar reminders are set up from the schedule, and your browser asks before anything is turned on. <a href="/#remind" class="ss-alert-link">Set up alerts</a></p></section>'
        + '<div class="ss-actions"><button type="button" class="ss-reset">Restore defaults</button><button type="button" class="ss-done">Done</button></div>';
      const groups = dlg.querySelector('.ss-groups');
      for (const g of [...new Set(ITEMS.map(i => i[0]))]) {
        const sec = document.createElement('section'), h = document.createElement('h3'), ul = document.createElement('ul');
        sec.className = 'ss-group'; h.className = 'ss-group-h'; h.id = `ss-g-${g.replace(/\W+/g, '-').toLowerCase()}`; h.textContent = g; sec.setAttribute('aria-labelledby', h.id); ul.className = 'ss-list';
        sec.append(h, ul); groups.append(sec);
        for (const [, id, label, note, get, write] of ITEMS.filter(i => i[0] === g)) {
          const li = document.createElement('li'), lab = document.createElement('label'), box = document.createElement('input'), txt = document.createElement('span');
          box.type = 'checkbox'; box.setAttribute('role', 'switch'); box.id = `ss-${id}`; box.checked = !!get();
          if (id === 'motion' && sysMotion) box.disabled = true;
          box.addEventListener('change', () => { try { write(box.checked); changed = true; } catch {} });
          txt.className = 'ss-text'; txt.append(Object.assign(document.createElement('b'), { textContent: label }), Object.assign(document.createElement('small'), { textContent: note }));
          lab.append(txt, box); li.append(lab); ul.append(li);
        }
      }
      dlg.querySelector('.ss-reset').addEventListener('click', () => {
        KEYS.forEach(k => { try { localStorage.removeItem(k); } catch {} });
        dlg.querySelectorAll('.ss-list input').forEach(b => { if (!b.disabled) b.checked = b.id !== 'ss-motion'; });  // defaults: everything on, less motion off
        changed = true;
      });
      dlg.querySelector('.ss-alert-link').addEventListener('click', () => { changed = false; dlg.close(); });
      const done = () => { dlg.close(); if (changed) location.reload(); };
      dlg.querySelector('.ss-done').addEventListener('click', done);
      dlg.addEventListener('cancel', e => { e.preventDefault(); done(); });
      dlg.addEventListener('click', e => { if (e.target === dlg) done(); });  // tap outside to close
      document.body.append(dlg);
    }
    const show = () => { if (!dlg) build(); changed = false; if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); dlg.querySelector('input:not([disabled])')?.focus(); };
    open.addEventListener('click', show);
    window.dismeighSettings = show;
    if (location.hash === '#settings') show();
    addEventListener('hashchange', () => { if (location.hash === '#settings') { show(); history.replaceState(null, '', location.pathname + location.search); } });
  })();

  // Welcome for people arriving from a clip or post (TikTok, YouTube, X, Instagram...): a one-time card with who
  // Dismeigh is, when the next stream is, and one follow button. Never shown again on this device once closed or used.
  (() => {
    try {
      if (localStorage.getItem('dm-welcome')) return;
      const ref = document.referrer ? new URL(document.referrer).hostname.replace(/^(www|m|l|lm|out|mobile)\./, '') : '';
      const SOCIAL = { 'tiktok.com': 'TikTok', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'x.com': 'X', 't.co': 'X', 'twitter.com': 'X', 'instagram.com': 'Instagram',
        'facebook.com': 'Facebook', 'reddit.com': 'Reddit', 'threads.net': 'Threads', 'bsky.app': 'Bluesky' };
      const from = SOCIAL[ref]; if (!from) return;
      let seen = []; try { seen = JSON.parse(localStorage.getItem('dismeigh-explored')) || []; } catch {}
      if (seen.length > 1 || /^\/(dashboard|status|agree|invoice|overlay|booth|share)\//.test(location.pathname)) return;
      localStorage.setItem('dm-welcome', '1');
      const card = document.createElement('aside'); card.className = 'welcome-card'; card.setAttribute('aria-label', 'Welcome');
      card.innerHTML = `<button type="button" class="welcome-x" aria-label="Close">&times;</button>
        <p class="welcome-kicker">Found me on ${from}? Welcome aboard!</p>
        <p class="welcome-next" id="welcome-next">Checking when I&rsquo;m live next&hellip;</p>
        <div class="welcome-btns"><a class="subscribe-btn" href="https://www.twitch.tv/dismeigh" target="_blank" rel="noopener noreferrer" data-welcome="follow">Follow on Twitch</a><a class="welcome-tour" href="/?tour=1">New here? Pluto will show you around</a></div>`;
      // On the home page, Pluto's tour starts right here; elsewhere the link opens it on the home page
      card.querySelector('.welcome-tour').addEventListener('click', e => { if (window.dismeighPlutoTour && /^\/(index\.html)?$/.test(location.pathname)) { e.preventDefault(); close(); window.dismeighPlutoTour(); } });
      const close = () => { card.classList.add('is-out'); setTimeout(() => card.remove(), 300); };
      card.querySelector('.welcome-x').addEventListener('click', close);
      card.querySelector('[data-welcome]').addEventListener('click', () => setTimeout(close, 400));
      addEventListener('keydown', e => { if (e.key === 'Escape' && card.isConnected) close(); });
      // Wait for the home page's title intro to finish so the card isn't hidden behind it
      let waited = 0;
      const show = () => { const intro = document.getElementById('title-intro'); if (intro && !intro.hidden && intro.isConnected && getComputedStyle(intro).display !== 'none' && (waited += 300) < 9000) return setTimeout(show, 300); document.body.append(card); };
      setTimeout(show, 1200);
      const when = d => { const t = new Date(d), today = new Date(), tm = new Date(Date.now() + 86400000);
        const day = t.toDateString() === today.toDateString() ? 'today' : t.toDateString() === tm.toDateString() ? 'tomorrow' : t.toLocaleDateString([], { weekday: 'long' });
        return `${day} at ${t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; };
      Promise.all([fetch('/api/live').then(r => r.ok ? r.json() : {}).catch(() => ({})), fetch('/api/schedule').then(r => r.ok ? r.json() : {}).catch(() => ({}))]).then(([l, sc]) => {
        const el = card.querySelector('#welcome-next'); if (!el) return;
        const n = sc.next;
        el.innerHTML = l.live ? '<b class="welcome-live">I&rsquo;m live right now!</b> Come hang out.'
          : n && !n.allDay ? `Next stream: <b>${when(n.start)}</b>${n.title ? ` &middot; ${String(n.title).replace(/[&<>"']/g, '')}` : ''}` : 'Follow so you catch the next stream.';
      });
    } catch {}
  })();

  // Real-world speed (lib/vitals.js): how fast this page loaded and reacted, sent once when leaving the page.
  // Only the page, "phone" or "computer", and four timings. Nothing about the visitor.
  (() => {
    try {
      if (!('PerformanceObserver' in window) || /^\/(dashboard|overlay)\//.test(location.pathname)) return;
      const v = { lcp: null, cls: 0, inp: null };
      const watch = (type, fn) => { try { new PerformanceObserver(l => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...(type === 'event' ? { durationThreshold: 40 } : {}) }); } catch {} };
      // Pages opened in a background tab (or prerendered) report a load time that counts the time nobody was looking:
      // only count paints from before the page was first hidden, measured from when it was actually shown
      let hiddenAt = document.visibilityState === 'hidden' ? 0 : Infinity;
      try { for (const e of performance.getEntriesByType('visibility-state')) if (e.name === 'hidden') hiddenAt = Math.min(hiddenAt, e.startTime); } catch {}
      addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hiddenAt = Math.min(hiddenAt, performance.now()); }, { capture: true });
      const shownAt = (performance.getEntriesByType('navigation')[0] || {}).activationStart || 0;
      watch('largest-contentful-paint', e => { const t = e.renderTime || e.startTime; if (t < hiddenAt) v.lcp = Math.max(0, Math.round(t - shownAt)); });
      // Layout jumps: biggest burst (shifts less than 1 s apart, within 5 s), ignoring ones right after a tap or key
      let burst = 0, first = 0, last = 0;
      watch('layout-shift', e => { if (e.hadRecentInput) return; if (e.startTime - last > 1000 || e.startTime - first > 5000) { burst = 0; first = e.startTime; } burst += e.value; last = e.startTime; v.cls = Math.max(v.cls, burst); });
      watch('event', e => { if (e.interactionId) v.inp = Math.max(v.inp || 0, Math.round(e.duration)); });
      let sent = false;
      const send = () => {
        if (sent) return; sent = true;
        const nav = performance.getEntriesByType('navigation')[0];
        const body = JSON.stringify({ p: location.pathname, d: matchMedia('(max-width: 760px), (pointer: coarse)').matches ? 'phone' : 'computer', lcp: v.lcp, cls: Math.round(v.cls * 1000) / 1000, inp: v.inp, ttfb: nav ? Math.max(0, Math.round(nav.responseStart - (nav.activationStart || 0))) : null });
        try { navigator.sendBeacon && navigator.sendBeacon('/api/vitals', new Blob([body], { type: 'application/json' })); } catch {}
      };
      addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); });
      addEventListener('pagehide', send);
    } catch {}
  })();

  // Installable app: register the service worker
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  // Spaceship cursor with a faint trail (mouse and trackpad only)
  if (!PREF.cursor) document.documentElement.classList.add('no-ship-cursor');  // also hides the home page's cursor glow
  if (PREF.cursor && matchMedia('(hover: hover) and (pointer: fine)').matches) {  // Ship Configuration can switch it off
    document.documentElement.classList.add('ship-cursor');
    if (!reduceMotion) {
      let last = 0;
      window.addEventListener('pointermove', e => {
        const now = performance.now();
        if (now - last < 45 || e.pointerType !== 'mouse') return;
        last = now;
        const dot = document.createElement('span');
        dot.className = 'ship-trail';
        dot.style.left = `${e.clientX}px`;
        dot.style.top = `${e.clientY}px`;
        document.body.appendChild(dot);
        setTimeout(() => dot.remove(), 600);
      }, { passive: true });
    }
  }

  // Secret achievements: hidden easter eggs, tracked in this browser
  const SECRETS = { bang: 'BANG!', redline: 'Redline', bounty: 'Bounty claimed', realone: 'For the real ones', swordfish: 'Swordfish', explorer: 'Explorer', spotted: 'Spotted in the wild', konami: 'Cheat code', nightowl: 'Night owl', arcade: 'Arcade master', lorebuff: 'Lore buff', tourgrad: 'Tour graduate', stowaway: 'Stowaway', catspotter: 'Pluto spotter' };
  const KEY = 'dismeigh-secrets';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  function updateFooter() {
    const footer = document.querySelector('.footer');
    if (!footer) return;
    const found = load().filter(id => SECRETS[id]);
    let line = document.getElementById('footer-secrets');
    if (!found.length) { if (line) line.remove(); return; }
    if (!line) {
      line = document.createElement('p');
      line.id = 'footer-secrets';
      line.className = 'footer-secrets';
      footer.appendChild(line);
    }
    const total = Object.keys(SECRETS).length;
    if (found.length >= total) {
      line.replaceChildren(`All ${total} secrets found. `);
      const get = document.createElement('button');
      get.type = 'button'; get.className = 'footer-license'; get.textContent = 'Get your Bounty Hunter license';
      get.addEventListener('click', showReward);
      line.append(get);
    } else {
      const a = document.createElement('a'); a.href = '/secrets/'; a.textContent = 'Need a hint?';
      line.replaceChildren(`Secrets found: ${found.length} of ${total}. `, a);
    }
  }

  // Reward for finding every secret: a downloadable "Certified Bounty Hunter" license wallpaper
  const LICENSE = '/assets/wallpapers/certified-bounty-hunter-k7w3.jpg';
  function showReward() {
    let dlg = document.getElementById('reward-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'reward-dialog';
      dlg.className = 'reward';
      dlg.setAttribute('aria-labelledby', 'reward-title');
      dlg.innerHTML = `
        <p class="reward-kicker">All secrets found</p>
        <h2 id="reward-title">Certified Bounty Hunter</h2>
        <p class="reward-text">You found every hidden thing on the ship. Here&rsquo;s your license, sized as a phone wallpaper.</p>
        <img src="/assets/wallpapers/certified-bounty-hunter-k7w3-thumb.webp" width="360" height="780" alt="Bounty Hunter License wallpaper: Certified Bounty Hunter, 14 of 14 secrets, with Dismeigh's art and a Verified stamp">
        <div class="reward-actions"><a class="reward-dl" href="${LICENSE}" download="dismeigh-bounty-hunter-license.jpg">Download license</a><button type="button" class="reward-close">Close</button></div>`;
      document.body.append(dlg);
      dlg.querySelector('.reward-close').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    }
    if (!dlg.open) dlg.showModal();
  }
  window.dismeighShowReward = showReward;

  function toast(title, detail) {
    const old = document.querySelector('.achievement-toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'achievement-toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<p class="at-kicker"></p><p class="at-title"></p>';
    el.querySelector('.at-kicker').textContent = detail;
    el.querySelector('.at-title').textContent = title;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('is-leaving'), 3600);
    setTimeout(() => el.remove(), 4200);
  }

  window.dismeighUnlock = id => {
    if (!SECRETS[id]) return;
    const list = load();
    const total = Object.keys(SECRETS).length;
    if (list.includes(id)) {
      toast(SECRETS[id], 'Already in your collection');
      return;
    }
    list.push(id);
    save(list);
    const count = list.filter(x => SECRETS[x]).length;
    // Count it for the private stats: which secret, nothing about who found it
    try {
      const send = sid => { const body = JSON.stringify({ id: sid }); if (!(navigator.sendBeacon && navigator.sendBeacon('/api/secret', new Blob([body], { type: 'application/json' })))) fetch('/api/secret', { method: 'POST', body, keepalive: true }).catch(() => {}); };
      send(id); if (count >= total) send('license');
    } catch {}
    document.dispatchEvent(new CustomEvent('dismeigh:secret', { detail: id }));
    toast(SECRETS[id], count >= total ? `Secret ${count} of ${total}: all found!` : `Secret found: ${count} of ${total}`);
    if (count >= total) setTimeout(showReward, 2400);
    buzz(count >= total ? [40, 60, 40, 60, 120] : [30, 50, 60]);
    updateFooter();
  };

  updateFooter();

  // Holiday looks: a light falling effect (the colors come from styles.css). Re-run if the dashboard changes the look.
  window.dismeighSeasonFx = () => {
    document.querySelector('.season-fx')?.remove();
    const FX = {
      newyear: ['confetti', ['#e3a92b', '#b73b2c', '#3f8f8c', '#efe6d2']],
      valentines: ['heart', ['#f28ab2', '#b73b2c', '#efe6d2']],
      stpatricks: ['clover', ['#5fbf6a', '#1f6633', '#9bd88f']],
      easter: ['egg', ['#f7b3c9', '#b3d9f7', '#c9f0b3', '#f7e7a3', '#d9b3f7']],
      mothers: ['petal', ['#f28ab2', '#f7c6d9', '#efe6d2']],
      july4: ['star', ['#b73b2c', '#efe6d2', '#7fb3e8']],
      thanksgiving: ['leaf', ['#e8762b', '#b73b2c', '#e3a92b', '#8a4b2a']],
      holiday: ['flake', ['#efe6d2']],
      birthday: ['confetti', ['#e3a92b', '#b73b2c', '#3f8f8c', '#efe6d2']],
      anniversary: ['confetti', ['#e3a92b', '#efe6d2', '#b73b2c']],
    };
    const look = FX[document.documentElement.dataset.season];
    if (look && !reduceMotion && PREF.fx && !document.querySelector('.season-fx')) {
      const [shape, colors] = look;
      const fx = document.createElement('div');
      fx.className = `season-fx fx-${shape}`;
      fx.setAttribute('aria-hidden', 'true');
      const sized = { flake: [3, 8], confetti: [5, 10], heart: [10, 18], clover: [12, 18], egg: [9, 14], petal: [8, 14], star: [9, 16], leaf: [12, 20] }[shape] || [4, 8];
      for (let i = 0, n = innerWidth < 600 ? 16 : 28; i < n; i++) {
        const piece = document.createElement('i');
        const size = sized[0] + Math.random() * (sized[1] - sized[0]);
        const tall = shape === 'confetti' ? 1.6 : shape === 'egg' ? 1.3 : 1;
        piece.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size * tall}px;` +
          `background-color:${colors[i % colors.length]};animation-duration:${10 + Math.random() * 10}s;animation-delay:${-Math.random() * 20}s;` +
          `--drift:${(Math.random() * 80 - 40).toFixed(0)}px;--spin:${(Math.random() * 540 - 270).toFixed(0)}deg;opacity:${(0.3 + Math.random() * 0.35).toFixed(2)}`;
        fx.append(piece);
      }
      document.body.append(fx);
    }
  };
  window.dismeighSeasonFx();

  // Secret 4: visit on Dismeigh's birthday or Twitch anniversary (the real date, not a preview)
  {
    const special = document.documentElement.dataset.season;
    let previewing = false;
    try { previewing = new URLSearchParams(location.search).has('season'); } catch {}
    if ((special === 'birthday' || special === 'anniversary') && !previewing) {
      setTimeout(() => window.dismeighUnlock('realone'), 2600);
    }
  }

  // Secret 5: type "swordfish" anywhere (or search it) and the password gets accepted
  {
    const WORD = 'swordfish';
    let typed = '';
    const launch = () => {
      document.querySelector('.swordfish-fx')?.remove();
      const fx = document.createElement('div');
      fx.className = 'swordfish-fx';
      fx.setAttribute('aria-hidden', 'true');
      fx.innerHTML = `
        <span class="sf-streak"></span>
        <svg class="sf-ship" viewBox="0 0 28 28"><path d="M2 2 L25 11 L15.5 13.5 L13 24 Z" fill="#efe6d2" stroke="#14110f" stroke-width="1.6" stroke-linejoin="miter"/><path d="M2 2 L15.5 13.5" stroke="#b73b2c" stroke-width="1.4"/><path d="M15.5 13.5 L19.5 17.5" stroke="#e3a92b" stroke-width="2.2" stroke-linecap="square"/></svg>
        <div class="sf-words"><p class="sf-big">Swordfish</p><p class="sf-small">Password accepted. Cleared for launch.</p></div>`;
      document.body.append(fx);
      requestAnimationFrame(() => fx.classList.add('is-firing'));
      setTimeout(() => fx.classList.add('is-leaving'), 2600);
      setTimeout(() => fx.remove(), 3200);
      setTimeout(() => window.dismeighUnlock('swordfish'), 900);
    };
    window.dismeighSwordfish = launch;
    document.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      typed = (typed + e.key.toLowerCase()).slice(-WORD.length);
      if (typed === WORD) { typed = ''; launch(); }
    });
  }

  // Secret 6: visit every main page on the site (tracked in this browser)
  {
    // Every room on the Ship map (keep in step with /map/, which reads the same list to light up rooms)
    const PAGES = ['/', '/mail/', '/guide/', '/vote/', '/lore/', '/map/', '/secrets/', '/shelf/', '/voice/', '/work/', '/crew/', '/arcade/', '/dispatch/', '/press/', '/birthday/', '/garage/', '/rewind/'];
    const VKEY = 'dismeigh-explored';
    let path = location.pathname.replace(/index\.html$/, '');
    if (!path.endsWith('/')) path += '/';
    if (PAGES.includes(path)) {
      let seen = [];
      try { seen = JSON.parse(localStorage.getItem(VKEY)) || []; } catch {}
      // Fold in rooms saved by the short-lived first version of the map explorer
      try { const old = JSON.parse(localStorage.getItem('dm-rooms') || '[]'); seen = [...new Set([...seen, ...old.filter(p => PAGES.includes(p))])]; localStorage.removeItem('dm-rooms'); } catch {}
      // The Ship's Log and Ask the Captain became Crew mail (Dec 2026); a visit to either counts for it
      if (seen.some(p => p === '/log/' || p === '/ask/')) seen = [...new Set([...seen.filter(p => PAGES.includes(p)), '/mail/'])];
      if (!seen.includes(path)) seen.push(path);
      try { localStorage.setItem(VKEY, JSON.stringify(seen)); } catch {}
      if (PAGES.every(p => seen.includes(p)) && !(() => { try { return JSON.parse(localStorage.getItem('dismeigh-secrets')) || []; } catch { return []; } })().includes('explorer')) setTimeout(() => window.dismeighUnlock('explorer'), 1500);
    }
  }

  // Secret: the Konami code (up up down down left right left right B A), or the same as swipes + two taps on a phone
  {
    const CODE = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];
    const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', b: 'b', B: 'b', a: 'a', A: 'a' };
    let got = [];
    const feed = k => {
      got = [...got, k].slice(-CODE.length);
      if (got.join() === CODE.join()) { got = []; cheat(); }
    };
    function cheat() {
      document.querySelector('.cheat-fx')?.remove();
      const fx = document.createElement('div');
      fx.className = 'cheat-fx';
      fx.setAttribute('aria-hidden', 'true');
      fx.innerHTML = '<div class="cheat-words"><p class="cheat-big">Cheat code accepted</p><p class="cheat-small">Infinite lives unlocked. (Not really.)</p></div>';
      document.body.append(fx);
      setTimeout(() => fx.classList.add('is-leaving'), 2600);
      setTimeout(() => fx.remove(), 3200);
      setTimeout(() => window.dismeighUnlock('konami'), 700);
    }
    document.addEventListener('keydown', e => {
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const k = KEYS[e.key];
      if (k) feed(k);
    });
    // Phones: swipe up, up, down, down, left, right, left, right, then tap twice (B, A)
    let sx = 0, sy = 0, st = 0;
    document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    document.addEventListener('touchend', e => {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Date.now() - st > 600) return;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) { if (got.length >= 8) feed(got.length === 8 ? 'b' : 'a'); return; }
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return;
      feed(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    }, { passive: true });
  }

  // Secret: visit between 3 and 4 in the morning (your own time)
  if (new Date().getHours() === 3) setTimeout(() => window.dismeighUnlock('nightowl'), 2000);

  // Pluto, the ship's cat: a little pixel cat (gray and white, like Dismeigh's real cat) that lives on the footer of every page. It wanders, naps while Dismeigh is live,
  // peeks out from behind things now and then, and keeps a diary (one page a day, see /cat/).
  (() => {
    const foot = document.querySelector('.footer');
    if (!foot || /^\/(dashboard|overlay|booth|spotted)/.test(location.pathname)) return;
    let hidden = false; try { hidden = localStorage.getItem('dm-cat-hide') === '1'; } catch {}
    if (hidden) {
      const back = document.createElement('p'); back.className = 'cat-callback';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Call Pluto back';
      b.addEventListener('click', () => { try { localStorage.removeItem('dm-cat-hide'); } catch {} location.reload(); });
      back.append(b); foot.append(back); return;
    }
    // Pluto, the ship’s cat (gray and white). o fur, d darker patches, w white, p nose and ears, e eyes, - closed eyes, s paw shading
    const SPRITES = {
      sit: ['.........o...o..', '........opo.opo.', '........ooowooo.', '.......ooeowoeoo', '.......oowwpwwoo', '........owwwwwo.', '....ooooooowwwo.', '...ooddooddwwwo.', '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.'],
      walkA: ['...............o...o..', 'o.............opo.opo.', 'o.............ooooooo.', 'o............oooooeoow', '.o...........oooooowwp', '..oooooooooooooooooww.', '..ooddooddoooooww.....', '..oooddooooooowww.....', '...ooooooooooowww.....', '...oooooowwwwwww......', '..oo.oo......ww.ww....', '..oo..oo....ww...ww...', '..ww...ww...ww....ww..'],
      walkB: ['...............o...o..', 'o.............opo.opo.', 'o.............ooooooo.', 'o............oooooeoow', '.o...........oooooowwp', '..oooooooooooooooooww.', '..ooddooddoooooww.....', '..oooddooooooowww.....', '...ooooooooooowww.....', '...oooooowwwwwww......', '...ooo.......www......', '...oo.o......ww.w.....', '...ww.ww.....ww.ww....'],
      tail: ['.........o...o..', '........opo.opo.', '........ooowooo.', '.......ooeowoeoo', 'o......oowwpwwoo', 'o.......owwwwwo.', '.o..oooooowwwo..', '.oooddooddwwwo..', '..oooddooowwwoo.', '..oooooooowwwwo.', '..oooooooowwwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.'],
      yawn: ['.........o...o..', '........opo.opo.', '........ooowooo.', '.......oo-owo-oo', '.......oowwpwwoo', '........owpppwo.', '....ooooooowwwo.', '...ooddooddwwwo.', '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.'],
      groomA: ['.........o...o...', '........opo.opo..', '........ooowooo..', '.......oo-owo-oow', '.......oowwpwwoww', '........owwpwwww.', '....ooooooowwwww.', '...ooddooddwwwo..', '..oooddooowwwoo..', 'o.ooooooooowwwo..', 'o.ooooooooowwwo..', '.oooooooooowwwo..', '..ww.ww...ww.....'],
      groomB: ['.........o...o...', '........opo.opo..', '........ooowooo..', '.......oo-owo-oo.', '.......oowwpwwoow', '........owwwwwoww', '....ooooooowwwww.', '...ooddooddwwwo..', '..oooddooowwwoo..', 'o.ooooooooowwwo..', 'o.ooooooooowwwo..', '.oooooooooowwwo..', '..ww.ww...ww.....'],
      stretch: ['o.....................', 'o.....................', '.o.oooo...............', '..oddoooo.............', '..ooddooooo...........', '..ooooooooooo..o...o..', '...oooooooooooopo.opo.', '...oooooooooooooooooo.', '...oo.ooooooooooooeoow', '...oo...oooowoooooowwp', '...oo.oo......oooooww.', '...oo.oo..wwwwwwwwwwww', '...ww.ww..wwwwwwwwwwww'],
      swat: ['.........o...o.......', '........opo.opo...ww.', '........ooooooo..wwww', '.......oooooeoowwwwp.', '.......oooooowwpwws..', '........ooooowwwws...', '....ooooooooowwws....', '...ooddooddwwwo......', '..oooddooowwwoo......', 'o.ooooooooowwwo......', 'o.ooooooooowwwo......', '.oooooooooowwwo......', '..ww.ww...ww.........'],
      swatReady: ['.........o...o.......', '........opo.opo......', '........ooooooo......', '.......oooooeoow.....', '.......oooooowwp.....', '........oooooww......', '....ooooooooowwo.....', '...ooddooddwwwo......', '..oooddooowwwoo......', 'o.ooooooooowwwo......', 'o.ooooooooowwwo......', '.oooooooooowwwo......', '..ww.ww...ww.ww......'],
      sleep: ['..........o...o.', '.........opo.opo', '...ooooooooowooo', '..ooddoooo--w--o', '.oooooooooowpwwo', 'oooooooooowwwwww', '.ooooooooowwwww.'],
    };
    const COL = { o: '#7a808c', d: '#6b707c', w: '#f3f1ec', p: '#eaa2a8', e: '#141416', s: '#cfccc4', '-': '#3f434b' };
    // Outfits that match the site's holiday looks (R red, W white, K witch purple, O orange, G green, Y gold, P pink, B blue, N pilgrim gray)
    const HC = { R: '#d23a2f', W: '#f4efe4', K: '#7b4bb7', O: '#e08a2c', G: '#2f9a4a', Y: '#e3a92b', P: '#ec7fa0', B: '#3a64c8', N: '#7d7268', A: '#8a5a2b' };
    const party = ['..Y..', '..P..', '.PYP.', 'PYPYP'], flag = ['.BBB.', '.RWR.', '.BBB.', 'RRRRR'];
    // December hats: the visitor can pick one behind a door of the December countdown (/advent/)
    const DEC_HATS = { santa: ['....W', '..RR.', '.RRR.', 'WWWWW'], antlers: ['A...A', 'AA.AA', '.A.A.'], elf: ['....W', '...G.', '..GG.', '.GGG.', 'RRRRR'], beanie: ['..W..', '.BBB.', 'BBBBB', 'WWWWW'] };
    let decHat = 'santa'; try { decHat = localStorage.getItem('dm-cat-hat') || 'santa'; } catch {}
    const HATS = { holiday: decHat === 'none' ? null : DEC_HATS[decHat] || DEC_HATS.santa, spooky: ['...K.', '..KK.', '.KOK.', 'KKKKK'], thanksgiving: ['.NNN.', '.NYN.', 'NNNNN'],
      valentines: ['P...P', 'PP.PP', '.PPP.', '..P..'], stpatricks: ['.GGG.', '.GGG.', '.YYY.', 'GGGGG'], easter: ['W...W', 'W...W', 'P...P'],
      birthday: party, anniversary: party, newyear: party, july4: flag, veterans: flag, memorial: flag, presidents: flag };
    const HAT_X = { sit: 9, swat: 9, swatReady: 9, walkA: 15, walkB: 15, sleep: 10, tail: 9, yawn: 9, groomA: 9, groomB: 9, stretch: 15 };
    const HAT_Y = { stretch: 5 };   // poses where the head sits lower
    const svg = name => {
      const rows = SPRITES[name], w = rows[0].length, h = rows.length, hat = PREF.hats ? HATS[catBday() ? 'birthday' : document.documentElement.dataset.season] : null; let r = '';
      rows.forEach((row, y) => [...row].forEach((c, x) => { if (COL[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${COL[c]}"/>`; }));
      const top = hat ? hat.length - 1 : 0;
      if (hat) hat.forEach((row, y) => [...row].forEach((c, x) => { if (HC[c]) r += `<rect x="${HAT_X[name] + x}" y="${y - top + (HAT_Y[name] || 0)}" width="1.02" height="1.02" fill="${HC[c]}"/>`; }));
      return `<svg viewBox="0 ${-top} ${w} ${h + top}" width="${w * 3}" height="${(h + top) * 3}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
    };
    // The cat came aboard Dec 1, 2026: every Dec 1 after that is its birthday (party hat all day)
    const etDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
    const catBday = () => etDay.slice(5) === '12-01' && Number(etDay.slice(0, 4)) > 2026;
    const wrap = document.createElement('div'); wrap.className = 'ship-cat';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cat-btn'; btn.setAttribute('aria-label', 'Pluto, the ship’s cat. Tap to check on him.');
    const bub = document.createElement('div'); bub.className = 'cat-bubble'; bub.hidden = true; bub.setAttribute('role', 'status');
    wrap.append(bub, btn); foot.prepend(wrap);

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Today's mood: the same all day for everyone (from the date), so the cat feels like one cat
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
    const daySeed = [...todayKey].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    let st = { mood: ['playful', 'happy', 'happy', 'sleepy', 'curious'][daySeed % 5], today: null }, pose = 'sit', pos = 12, dir = 1, walking = false, frame = 0;
    let steered = false;  // Twitch chat is steering Pluto (homepage, while live): awake, and on screen
    const live = () => !!window.dismeighLive;
    const draw = () => { btn.innerHTML = svg(pose); wrap.style.setProperty('--x', `${pos}%`); wrap.classList.toggle('is-left', dir < 0); wrap.dataset.mood = live() && !steered ? 'nap' : st.mood; wrap.classList.toggle('is-far', pos > 50); };
    const LINES = {
      playful: ['Full of energy today. Watch your shoelaces.', 'Zooming up and down the deck. Nobody knows why.', 'Batting at your cursor. You’re it.'],
      happy: ['Purring loudly. Life on the ship is good.', 'Tail up. He’s having a great day.', 'Blinking slowly at you. That means he likes you.'],
      sleepy: ['Yawning. It’s been a long day of naps.', 'Half asleep, but he opened one eye for you.', 'Thinking about his next nap. Maybe this one.'],
      curious: ['Sniffing everything you scroll past.', 'Staring at something you can’t see.', 'Wondering what’s in your pockets.'],
      nap: ['Napping while the captain’s live. Shh.', 'Curled up asleep. The stream’s on, so he’s off duty.'],
    };
    const pick = a => a[Math.floor(Math.random() * a.length)];
    // Things the cat says about the page you're on
    const PAGE_LINES = {
      '/': ['Home sweet ship.', 'The schedule’s up there. I don’t read it. I just show up.', 'Welcome aboard. Mind the tail.'],
      '/garage/': ['I like sitting on the warm hood after a drive.', 'The car is loud. I respect it from a safe distance.', 'I’ve left paw prints on that car. Several times.'],
      '/arcade/': ['I’m better at this than you. Probably.', 'My high score is one very long nap.', 'Go on, beat the master score. I’ll watch.'],
      '/work/': ['The captain builds websites. I supervise from the keyboard.', 'I would hire the captain. I can’t afford it. I’m a cat.'],
      '/voice/': ['The captain does lots of voices. I do one: meow.', 'Shh. If the light’s on, the voice booth is recording.'],
      '/lore/': ['Some of this lore is about me. Not nearly enough of it.', 'I was there for most of these. I was asleep for the rest.'],
      '/crew/': ['I’ve met everyone here. I approve of most of them.', 'Say hi to the crew. They’re good people. They pet me.'],
      '/mail/': ['I sign this every week. You should too.', 'Ask the captain anything. Or ask me, I’m right here.', 'My answers are better. Just saying.'],
      '/quiz/': ['I already know my role. Boss.', 'Pick the windowsill answer. Trust me.'],
      '/vote/': ['I voted for both. Twice.', 'Whichever one has more snacks.'],
      '/dispatch/': ['I write the horoscopes. They are all true.', 'Read all about it. Mostly about me.'],
      '/ghosts/': ['I can see ghosts. I just don\u2019t tell her.', 'It\u2019s always the Mimic. Trust me.'],
      '/cat/': ['Hey, that’s my diary. Fine, you can read it.', 'Every word in there is true. Most of them.'],
      '/shelf/': ['I’ve knocked most of these games off the shelf at least once.', 'My verdict on every game: needs more cat.'],
      '/map/': ['I know every room on this ship. Especially the warm ones.', 'The best room isn’t on the map. It’s under the console.'],
      '/secrets/': ['I know where all the secrets are. I’m not telling.', 'Hint: look where a cat would look.'],
      '/advent/': ['Did you open today’s door yet? I already peeked.', 'I’m on the calendar. Front and center, as it should be.'],
      '/checkup/': ['The captain checks servers. I check for snacks.'],
      '/giveaway/': ['If I win, I just want the box it comes in.'],
      '/newyear/': ['Fireworks. I’ll be under the bed if you need me.'],
      '/press/': ['Press kit? I’d like to be on the cover.'],
      '/rewind/': ['A whole year on the ship. I was here for the best parts.'],
      '/guide/': ['New here? Welcome aboard. Snacks are in the galley. Don’t tell the captain.'],
      '/birthday/': ['Cake! For me? No? Fine.'],
      '/card/': ['You found the captain’s card. Good eye. Mine are better.'],
    };
    const pageLines = PAGE_LINES[location.pathname.replace(/index\.html$/, '')] || null;
    function say(extra = '') {
      bub.classList.remove('is-guide');
      const mood = live() ? 'nap' : st.mood;
      bub.replaceChildren();
      const h = document.createElement('p'); h.className = 'cat-name'; h.textContent = 'Pluto, the ship’s cat';
      const yrs = Number(etDay.slice(0, 4)) - 2026;
      const l = document.createElement('p'); l.textContent = extra || (catBday() && !live() ? `It’s Pluto’s birthday! ${yrs} year${yrs === 1 ? '' : 's'} aboard the ship. Party hat: on.` : pageLines && !live() && Math.random() < 0.4 ? pick(pageLines) : pick(LINES[mood]));
      const di = document.createElement('p'); di.className = 'cat-diary';
      if (st.today?.text) di.append(Object.assign(document.createElement('b'), { textContent: `Diary, day ${st.today.n}: ` }), st.today.text);
      const dl = document.createElement('a'); dl.href = '/cat/'; dl.className = 'cat-diary-link'; dl.textContent = 'Read his diary and meet the real Pluto';
      const pet = document.createElement('button'); pet.type = 'button'; pet.className = 'cat-pet'; pet.textContent = 'Pet Pluto';
      pet.addEventListener('click', () => { startPet(); setTimeout(() => stopPet(true), 1600); });
      const ask = document.createElement('button'); ask.type = 'button'; ask.className = 'cat-ask-btn'; ask.textContent = 'Ask a yes-or-no (just for fun)';
      const guide = document.createElement('button'); guide.type = 'button'; guide.className = 'cat-ask-btn cat-guide-btn'; guide.textContent = 'Ask Pluto about Dismeigh';
      guide.addEventListener('click', openGuide);
      ask.addEventListener('click', askForm);
      const rec = document.createElement('button'); rec.type = 'button'; rec.className = 'cat-ask-btn'; rec.textContent = 'What does Pluto recommend?';
      rec.addEventListener('click', recommend);
      const tip = document.createElement('p'); tip.className = 'cat-tip'; tip.textContent = 'Tip: press and hold Pluto to pet him.';
      const hide = document.createElement('button'); hide.type = 'button'; hide.className = 'cat-hide'; hide.textContent = 'Shoo (hide Pluto)';
      hide.addEventListener('click', () => { try { localStorage.setItem('dm-cat-hide', '1'); } catch {} wrap.remove(); });
      bub.append(h, l, ...(st.today ? [di] : []), guide, ...(live() ? [] : [pet, ask, rec, tip]), dl, hide); bub.hidden = false;
      clearTimeout(say.t); say.t = setTimeout(() => { bub.hidden = true; }, st.today ? 12000 : 7000);
    }
    // Pluto, the site guide: answers questions about Dismeigh and the site from public info (/pluto-guide.js, loaded
    // only when someone opens it). Nothing typed is sent anywhere.
    let guideLoad = null;
    async function openGuide() {
      clearTimeout(say.t); bub.replaceChildren(Object.assign(document.createElement('p'), { className: 'cat-name', textContent: 'Ask Pluto' }), Object.assign(document.createElement('p'), { textContent: 'Waking up\u2026' })); bub.hidden = false;
      guideLoad ||= new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = '/pluto-guide.js?v=5'; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
      try { await guideLoad; window.plutoGuide.open(bub, { back: () => say() }); }
      catch { guideLoad = null; bub.lastChild.textContent = 'Pluto couldn\u2019t wake up. Try again in a moment.'; }
    }
    window.dismeighAskPluto = openGuide;
    // "Show me around": Pluto's guided tour of the home page (lives in pluto-guide.js). /?tour=1 starts it too.
    window.dismeighPlutoTour = async () => { await openGuide(); window.plutoGuide?.tour?.(); };
    if (/^\/(index\.html)?$/.test(location.pathname) && new URLSearchParams(location.search).has('tour')) setTimeout(() => window.dismeighPlutoTour(), 900);
    const askHash = () => { if (location.hash === '#ask-pluto') { history.replaceState(null, '', location.pathname + location.search); openGuide(); } };
    addEventListener('hashchange', askHash); setTimeout(askHash, 0);
    // Ask the cat: a yes-or-no question gets an answer in cat logic. Nothing is sent anywhere; the same question gets
    // the same answer all day (the cat is consistent, if nothing else).
    const ANSWERS = [
      'Yes. Now feed me.', 'Purr. That’s a yes.', 'Pluto slow-blinks at you. Definitely yes.', 'Signs point to yes. Also to the snack drawer.', 'Yes, but only if you scratch behind my ears first.',
      'No. (Pluto knocks your question off the table.)', 'Pluto turns around and walks away. That’s a no.', 'Absolutely not.', 'Hiss. No.', 'My sources (the warm spot on the PC) say no.',
      'Ask again after my nap.', 'Pluto is busy staring at a wall. Try again later.', 'Unclear. The red dot got in the way.', 'Maybe. Depends on the fish situation.', 'Pluto yawned. Read into that however you want.',
    ];
    function askForm() {
      bub.classList.remove('is-guide');
      clearTimeout(say.t); bub.replaceChildren();
      const h = document.createElement('p'); h.className = 'cat-name'; h.textContent = 'Ask Pluto';
      const f = document.createElement('form'); f.className = 'cat-ask';
      const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 120; inp.placeholder = 'A yes-or-no question…'; inp.setAttribute('aria-label', 'Your question for Pluto'); inp.autocomplete = 'off';
      const go = document.createElement('button'); go.type = 'submit'; go.textContent = 'Ask';
      const out = document.createElement('p'); out.className = 'cat-answer'; out.setAttribute('role', 'status');
      f.append(inp, go);
      f.addEventListener('submit', e => {
        e.preventDefault(); const q = inp.value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '');
        if (q.length < 3) { out.textContent = 'Pluto waits. That wasn’t really a question.'; return; }
        const seed = [...`${q}|${todayKey}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
        out.textContent = '…'; go.disabled = true;
        setTimeout(() => { out.textContent = ANSWERS[seed % ANSWERS.length]; go.disabled = false; inp.select(); window.dismeighBuzz?.(12); if (!still && !live()) { pose = 'tail'; draw(); setTimeout(() => { pose = 'sit'; draw(); }, 400); } }, 700);
      });
      const back = document.createElement('button'); back.type = 'button'; back.className = 'cat-hide'; back.textContent = 'Back';
      back.addEventListener('click', () => say());
      bub.append(h, f, out, back); bub.hidden = false; inp.focus();
    }
    // The cat recommends: one random thing from around the ship (a lore bit, a game verdict, a crew member or a room)
    let recPool = null, lastRec = '';
    async function recommend() {
      clearTimeout(say.t); bub.replaceChildren();
      const h = document.createElement('p'); h.className = 'cat-name'; h.textContent = 'Pluto recommends';
      const out = document.createElement('div'); out.className = 'cat-rec'; out.textContent = 'Sniffing around…';
      const again = document.createElement('button'); again.type = 'button'; again.className = 'cat-ask-btn'; again.textContent = 'Something else';
      again.addEventListener('click', recommend);
      const back = document.createElement('button'); back.type = 'button'; back.className = 'cat-hide'; back.textContent = 'Back';
      back.addEventListener('click', () => say());
      bub.append(h, out, again, back); bub.hidden = false;
      if (!recPool) {
        const get = u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
        const [lore, verdicts, crew] = await Promise.all([get('/api/content/lore'), get('/api/content/verdicts'), get('/api/content/crew')]);
        recPool = [
          ...(lore?.entries || []).filter(e => e.term).map(e => ({ title: e.term, note: `A bit from the channel lore${e.game ? ` (${e.game})` : ''}. I was there. Probably napping.`, href: `/lore/?q=${encodeURIComponent(e.term)}`, go: 'Read the lore' })),
          ...(verdicts?.verdicts || []).filter(v => v.game && v.score >= 4).map(v => ({ title: `${v.game} ${'★'.repeat(v.score)}`, note: v.take ? `The captain says: “${v.take}”` : 'One of the captain’s favorites.', href: '/shelf/', go: 'See the Shelf' })),
          ...(crew?.crew || []).filter(c => c.name).map(c => ({ title: c.name, note: 'Part of the crew. Go say hi and drop a follow.', href: '/crew/', go: 'Meet the crew' })),
          { title: 'Bounty Run', note: 'The ship’s arcade game. My best score is a nap.', href: '/arcade/', go: 'Play' },
          { title: 'The Garage', note: 'The captain’s car. I like the warm hood.', href: '/garage/', go: 'Visit the Garage' },
          { title: 'Secret hints', note: 'There are secrets hidden all over the ship. I know where they are.', href: '/secrets/', go: 'Start hunting' },
          { title: 'The Ship map', note: 'Every room on the ship. Some you might have missed.', href: '/map/', go: 'Open the map' },
          { title: 'Ask the Captain', note: 'Ask the captain anything. They actually answer.', href: '/mail/#ask', go: 'Ask something' },
          { title: 'My emoji pack', note: 'Me, as Discord emoji and stickers. Obviously the best thing on the site.', href: '/cat/#pack-h', go: 'Get the pack' },
        ];
      }
      const choices = recPool.filter(x => x.title !== lastRec && x.href.split('?')[0] !== location.pathname);
      const r = choices[Math.floor(Math.random() * choices.length)] || recPool[0]; lastRec = r.title;
      out.replaceChildren();
      const t = document.createElement('b'); t.textContent = r.title;
      const n = document.createElement('p'); n.textContent = r.note;
      const a = document.createElement('a'); a.href = r.href; a.className = 'cat-diary-link'; a.textContent = `${r.go} \u2192`;
      out.append(t, n, a); window.dismeighBuzz?.(10);
    }
    function puff(text) {
      const p = document.createElement('span'); p.className = 'cat-puff'; p.textContent = text; p.setAttribute('aria-hidden', 'true');
      wrap.append(p); setTimeout(() => p.remove(), 1600);
    }
    // Petting: press and hold the cat (or use the button in its bubble). It purrs, wiggles and drops hearts.
    let petting = false, petTimer = 0, petHearts = 0, justPetted = false, swatting = false, idling = false;
    // An idle moment while it sits: [pose, ms] frames, then back to sitting (sleepy cats yawn and stretch more)
    const IDLES = { tail: [['tail', 260], ['sit', 200], ['tail', 260], ['sit', 1]], yawn: [['yawn', 1100], ['sit', 1]], groom: [['groomA', 230], ['groomB', 230], ['groomA', 230], ['groomB', 230], ['groomA', 230], ['groomB', 230], ['sit', 1]], stretch: [['stretch', 1500], ['sit', 1]] };
    function idle() {
      const pool = st.mood === 'sleepy' ? ['yawn', 'yawn', 'stretch', 'groom', 'tail'] : ['tail', 'tail', 'groom', 'yawn', 'stretch'];
      const seq = IDLES[pool[Math.floor(Math.random() * pool.length)]];
      idling = true; let t = 0;
      seq.forEach(([p, ms], i) => { setTimeout(() => { if (petting || swatting || live()) { idling = false; return; } pose = p; draw(); if (i === seq.length - 1) idling = false; }, t); t += ms; });
    }
    function startPet() {
      if (petting || live()) return;
      petting = true; walking = false; pose = 'sit'; draw(); wrap.classList.add('is-petting');
      puff('purr'); window.dismeighBuzz?.([12, 60, 12, 60, 12]);
      petHearts = setInterval(() => { puff('♥'); window.dismeighBuzz?.(8); }, 420);
    }
    function stopPet(fromButton = false) {
      clearTimeout(petTimer); if (!petting) return;
      petting = false; clearInterval(petHearts); wrap.classList.remove('is-petting'); justPetted = !fromButton;
      say(pick(['Purrrrr. He liked that.', 'He leaned right into it. You’re his favorite now.', 'Slow blink. That’s a cat thank-you.', 'Purring like a little engine.']));
    }
    btn.addEventListener('pointerdown', e => { if (e.button > 0) return; clearTimeout(petTimer); petTimer = setTimeout(startPet, 450); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => btn.addEventListener(t, () => stopPet()));
    btn.addEventListener('contextmenu', e => { if (petting) e.preventDefault(); });
    btn.addEventListener('click', () => {
      if (justPetted) { justPetted = false; return; }
      if (!bub.hidden) { bub.hidden = true; return; }
      say(); if (!live() && ['happy', 'playful'].includes(st.mood)) puff('♥'); window.dismeighBuzz?.(15);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') bub.hidden = true; });

    // Behavior loop: nap while live, otherwise wander along the footer now and then (more when it's playful)
    function tick() {
      if (live() && !steered) { pose = 'sleep'; walking = false; draw(); return; }
      if (steered) return;
      if (petting || swatting || idling) return;
      if (walking) {
        frame++; pose = frame % 2 ? 'walkA' : 'walkB'; pos += dir * (st.mood === 'playful' ? 1.6 : st.mood === 'sleepy' ? 0.7 : 1.1);
        if (pos > 86 || pos < 4) { dir = -dir; pos = Math.max(4, Math.min(86, pos)); }
        if (Math.random() < 0.03) { walking = false; pose = 'sit'; }
      } else {
        pose = 'sit';
        const chance = { playful: 0.08, happy: 0.05, curious: 0.05, sleepy: 0.015 }[st.mood] ?? 0.04;
        if (!still && Math.random() < 0.009) { idle(); return; }
        if (!still && Math.random() < chance) { walking = true; if (Math.random() < 0.4) dir = -dir; }
      }
      draw();
    }
    draw();
    // Swats at the mouse: on computers, hold the pointer near the cat for a moment and it bats at it
    if (matchMedia('(hover: hover) and (pointer: fine)').matches && !still) {
      let nearSince = 0, rest = 0, mx = 0, my = 0, queued = false;
      const check = () => {
        queued = false;
        if (petting || swatting || live() || !wrap.isConnected) return;
        const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, near = Math.hypot(mx - cx, my - cy) < 95;
        if (!near) { nearSince = 0; return; }
        const now = Date.now(); if (!nearSince) nearSince = now;
        if (now - nearSince < 500 || now < rest) return;
        swatting = true; walking = false; dir = mx > cx ? 1 : -1;
        const seq = ['swatReady', 'swat', 'swatReady', 'swat', 'swatReady', 'swat', 'swatReady', 'sit'];  // turns to look, then bats at it
        seq.forEach((p, i) => setTimeout(() => { pose = p; draw(); if (i === seq.length - 1) { swatting = false; rest = Date.now() + 5000; nearSince = 0; } }, i * 170));
        if (Math.random() < 0.3) puff('!');
      };
      addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; if (!queued) { queued = true; requestAnimationFrame(check); } }, { passive: true });
    }
    // Finding a secret: the cat hops, spins and throws confetti
    function confetti() {
      const cols = ['#e3a92b', '#d23a2f', '#ec7fa0', '#6fd0ff', '#7be08a'];
      for (let i = 0; i < 14; i++) {
        const c = document.createElement('span'); c.className = 'cat-confetti'; c.setAttribute('aria-hidden', 'true');
        c.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 140)}px`); c.style.setProperty('--dy', `${Math.round(-40 - Math.random() * 70)}px`);
        c.style.background = cols[i % cols.length]; c.style.animationDelay = `${Math.random() * 120}ms`;
        wrap.append(c); setTimeout(() => c.remove(), 1500);
      }
    }
    document.addEventListener('dismeigh:secret', e => {
      if (!wrap.isConnected) return;
      setTimeout(() => {
        if (live()) { puff('!'); return; }
        stopPet(true); walking = false; pose = 'sit'; draw();
        if (!still) { wrap.classList.remove('is-celebrate'); void wrap.offsetWidth; wrap.classList.add('is-celebrate'); setTimeout(() => wrap.classList.remove('is-celebrate'), 1300); confetti(); }
        const lines = e.detail === 'catspotter' ? ['You caught me! Fine. That one’s yours.'] : ['You found a secret! I knew you would.', 'A secret! Don’t tell the captain I helped.', 'Ooh, nice find. I’ve been sitting on that one for ages.'];
        const h = document.createElement('p'); h.className = 'cat-name'; h.textContent = 'Pluto, the ship’s cat';
        const l = document.createElement('p'); l.textContent = pick(lines);
        bub.replaceChildren(h, l); bub.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { bub.hidden = true; }, 6000);
      }, 900);  // after the secret's own pop-up has started
    });
    // Stretch-break buddy: after about 20 minutes on the site (time with a page open, counted across pages for this
    // visit, kept only in this tab), the cat stretches and suggests you do too. Once per visit; not while the captain's live.
    (() => {
      const KEY = 'dm-stretch', LIMIT = 20 * 60000;
      let st2 = { ms: 0, done: false }; try { st2 = JSON.parse(sessionStorage.getItem(KEY)) || st2; } catch {}
      if (st2.done || window.dismeighPrefs?.chatter === false) return;  // Ship Configuration: "Pluto speaks up on his own"
      let last = Date.now();
      const timer = setInterval(() => {
        const now = Date.now();
        if (!document.hidden) st2.ms += Math.min(now - last, 15000);
        last = now;
        try { sessionStorage.setItem(KEY, JSON.stringify(st2)); } catch {}
        if (st2.ms < LIMIT || live() || petting || !bub.hidden || !wrap.isConnected) return;
        st2.done = true; try { sessionStorage.setItem(KEY, JSON.stringify(st2)); } catch {} clearInterval(timer);
        walking = false; idling = true; pose = 'stretch'; draw();
        setTimeout(() => { pose = 'sit'; idling = false; draw(); }, 2200);
        const h = document.createElement('p'); h.className = 'cat-name'; h.textContent = 'Pluto, the ship’s cat';
        const l = document.createElement('p'); l.textContent = pick(['You’ve been here a while. I’m stretching. You should too.', 'Stretch break! Roll your shoulders, blink a few times, drink some water. I’ll wait.', 'Twenty minutes on the ship. Time for a stretch and a sip of water. Cat’s orders.']);
        bub.replaceChildren(h, l); bub.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { bub.hidden = true; }, 9000);
      }, 10000);
    })();
    // Now and then the cat pipes up about the page you're reading (about 1 in 3 visits, once, after a little while)
    if (pageLines && window.dismeighPrefs?.chatter !== false && Math.random() < 0.33) setTimeout(() => {
      if (!bub.hidden || live() || petting || document.hidden || !wrap.isConnected) return;
      const h = document.createElement('p'); h.className = 'cat-name'; h.textContent = 'Pluto, the ship’s cat';
      const l = document.createElement('p'); l.textContent = pick(pageLines);
      bub.replaceChildren(h, l); bub.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { bub.hidden = true; }, 6000);
    }, 15000 + Math.random() * 20000);
    if (!still) setInterval(() => { if (!document.hidden) tick(); }, 220);
    addEventListener('dismeigh:live', tick);

    // Twitch chat steers Pluto: on the homepage while Dismeigh is live, chat commands (!jump, !nap, !zoomies, !knock...)
    // move the cat for everyone on the site at that moment. The browser reads the channel's public chat directly,
    // read-only and anonymously (like the stream overlay); only the command word is used, never who sent it, and
    // nothing is sent or kept. A short queue keeps it watchable when chat spams.
    if (/^\/(index\.html)?$/.test(location.pathname)) (() => {
      const CMDS = ['jump', 'nap', 'left', 'right', 'zoomies', 'knock', 'meow', 'stretch', 'groom', 'treat', 'tail'];
      const MEOWS = ['mrrp!', 'meow!', 'mrow?', 'prrrt', 'MEOW', 'mew.'];
      let ws = null, wait = 3000, retry = 0, queue = [], busy = false, recent = [], quietTimer = 0, dismissed = false;
      const bar = document.createElement('div'); bar.className = 'cat-steer'; bar.hidden = true; bar.setAttribute('role', 'status');
      bar.innerHTML = '<p class="cat-steer-title"><span class="cat-steer-dot" aria-hidden="true"></span>Pluto is being steered by Dismeigh&rsquo;s Twitch chat right now</p>'
        + '<p class="cat-steer-how">Join in: type <b>!jump</b> <b>!zoomies</b> <b>!knock</b> <b>!nap</b> <b>!meow</b> in chat. <a href="https://www.twitch.tv/dismeigh" rel="noopener">Open the stream</a></p>'
        + '<p class="cat-steer-last" aria-live="off"></p><button type="button" class="cat-steer-x" aria-label="Hide this and send Pluto back to the footer">&times;</button>';
      document.body.append(bar);
      const lastEl = bar.querySelector('.cat-steer-last');
      bar.querySelector('.cat-steer-x').addEventListener('click', () => { dismissed = true; stop(); });
      const wait2 = ms => new Promise(r => setTimeout(r, ms));
      const seq = async (frames) => { for (const [p, ms] of frames) { pose = p; draw(); await wait2(ms); } };
      const walkTo = async (target, speed = 1.4) => {
        dir = target > pos ? 1 : -1; target = Math.max(4, Math.min(86, target));
        while (Math.abs(pos - target) > speed) { frame++; pose = frame % 2 ? 'walkA' : 'walkB'; pos += dir * speed; draw(); await wait2(still ? 0 : 110); }
        pos = target; pose = 'sit'; draw();
      };
      const ACT = {
        jump: async () => { pose = 'sit'; draw(); wrap.classList.remove('is-jump'); void wrap.offsetWidth; wrap.classList.add('is-jump'); await wait2(700); wrap.classList.remove('is-jump'); },
        nap: async () => { pose = 'sleep'; draw(); puff('z'); await wait2(2600); puff('z'); await wait2(1800); },
        left: () => walkTo(pos - 14),
        right: () => walkTo(pos + 14),
        zoomies: async () => { puff('!'); await walkTo(pos > 45 ? 6 : 84, 4.2); },
        knock: async () => {
          const mug = document.createElement('span'); mug.className = 'cat-mug'; mug.setAttribute('aria-hidden', 'true'); wrap.append(mug);
          await seq([['swatReady', 260], ['swat', 220]]); mug.classList.add('is-falling'); await seq([['swatReady', 200], ['sit', 700]]); mug.remove();
        },
        meow: async () => { pose = 'yawn'; draw(); puff(MEOWS[Math.floor(Math.random() * MEOWS.length)]); await wait2(900); },
        stretch: () => seq([['stretch', 1600], ['sit', 200]]),
        groom: () => seq([['groomA', 230], ['groomB', 230], ['groomA', 230], ['groomB', 230], ['sit', 150]]),
        treat: async () => { puff('\u2665'); await wait2(300); puff('\u2665'); await seq([['tail', 260], ['sit', 200], ['tail', 260], ['sit', 300]]); },
        tail: () => seq([['tail', 260], ['sit', 200], ['tail', 260], ['sit', 200]]),
      };
      async function run() {
        if (busy) return; busy = true;
        while (queue.length && steered) { const c = queue.shift(); lastEl.textContent = `Chat says: !${c}`; try { await ACT[c](); } catch {} await wait2(250); }
        busy = false;
      }
      function command(text) {
        const m = /^!(\w+)/.exec(String(text).trim().toLowerCase()); if (!m || !CMDS.includes(m[1])) return;
        if (!steered) begin();
        const now = Date.now(); recent = recent.filter(t => now - t < 60000); recent.push(now);
        if (queue.length < 5) queue.push(m[1]);
        bar.querySelector('.cat-steer-title').lastChild.textContent = ` Pluto is being steered by Dismeigh\u2019s Twitch chat right now${recent.length > 2 ? ` (${recent.length} commands in the last minute)` : ''}`;
        clearTimeout(quietTimer); quietTimer = setTimeout(() => { steered = false; wrap.classList.remove('is-steered'); bar.hidden = true; tick(); }, 90000);  // quiet chat: back to napping
        run();
      }
      function begin() {
        if (dismissed) return;
        steered = true; walking = false; bub.hidden = true; pose = 'sit'; draw();
        bar.hidden = false; wrap.style.setProperty('--deck', `${bar.offsetHeight}px`); wrap.classList.add('is-steered'); puff('!');
      }
      function connect() {
        if (ws || dismissed || !live() || document.hidden) return;
        try { ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443'); } catch { return; }
        ws.onopen = () => { wait = 3000; ws.send('PASS SCHMOOPIIE'); ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 89999)}`); ws.send('JOIN #dismeigh'); };
        ws.onmessage = e => {
          for (const line of String(e.data).split('\r\n')) {
            if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
            const m = /^(?:@\S+ )?:\w+!\S+ PRIVMSG #dismeigh :(.*)$/.exec(line);
            if (m) command(m[1]);
          }
        };
        ws.onclose = () => { ws = null; if (live() && !dismissed) { clearTimeout(retry); retry = setTimeout(connect, wait); wait = Math.min(60000, wait * 2); } };
      }
      function stop() {
        clearTimeout(retry); clearTimeout(quietTimer); queue = [];
        if (ws) { ws.onclose = null; try { ws.close(); } catch {} ws = null; }
        steered = false; wrap.classList.remove('is-steered'); bar.hidden = true; tick();
      }
      addEventListener('dismeigh:live', e => (e.detail ? connect() : stop()));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) connect(); });
      if (live()) connect();
    })();

    // Cat sightings: now and then the cat peeks out from behind something on the page. Catch it 5 times for the
    // "Pluto spotter" secret (counted only in this browser).
    const PEEK = ['...o...o...', '..opo.opo..', '..ooowooo..', '.ooeowoeoo.', '.oowwpwwoo.', '..owwwwwo..', '.ww.....ww.'];
    const peekSvg = () => {
      const hat = PREF.hats ? HATS[catBday() ? 'birthday' : document.documentElement.dataset.season] : null, top = hat ? hat.length - 1 : 0; let r = '';
      PEEK.forEach((row, y) => [...row].forEach((c, x) => { if (COL[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${COL[c]}"/>`; }));
      if (hat) hat.forEach((row, y) => [...row].forEach((c, x) => { if (HC[c]) r += `<rect x="${3 + x}" y="${y - top}" width="1.02" height="1.02" fill="${HC[c]}"/>`; }));
      return `<svg viewBox="0 ${-top} ${PEEK[0].length} ${PEEK.length + top}" width="${PEEK[0].length * 4}" height="${(PEEK.length + top) * 4}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
    };
    function peekOut() {
      if (live() || document.querySelector('.cat-peek')) return;
      const vh = innerHeight, picks = [...document.querySelectorAll('main section, main article, .content-section > div, .clip-stage, .split-title, main h2, main img, .site-nav')]
        .filter(el => { const r = el.getBoundingClientRect(); return r.width > 120 && r.top > vh * 0.18 && r.top < vh * 0.8 && getComputedStyle(el).visibility !== 'hidden'; });
      if (!picks.length) return false;
      const t = picks[Math.floor(Math.random() * picks.length)], r = t.getBoundingClientRect();
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cat-peek'; b.innerHTML = peekSvg();
      b.setAttribute('aria-label', 'Pluto is peeking out! Tap to catch him.');
      b.style.left = `${Math.round(scrollX + r.left + 16 + Math.random() * Math.max(0, r.width - 80))}px`;
      b.style.top = `${Math.round(scrollY + r.top)}px`;
      document.body.append(b);
      const gone = setTimeout(() => { b.classList.add('is-gone'); setTimeout(() => b.remove(), 400); }, 7000);
      b.addEventListener('click', () => {
        clearTimeout(gone); b.classList.add('is-caught'); window.dismeighBuzz?.([20, 30, 20]);
        let n = 0; try { n = Number(localStorage.getItem('dm-cat-spots') || 0) + 1; localStorage.setItem('dm-cat-spots', String(n)); } catch {}
        const tag = document.createElement('span'); tag.className = 'cat-peek-tag'; tag.textContent = n >= 5 ? 'Caught!' : `Caught! (${Math.min(n, 5)}/5)`; b.append(tag);
        if (n >= 5) window.dismeighUnlock?.('catspotter');
        setTimeout(() => { b.classList.add('is-gone'); setTimeout(() => b.remove(), 400); }, 1400);
      }, { once: true });
      return true;
    }
    // About 1 in 4 page views, sometime between 10 and 40 seconds in (only while the page is open and someone's looking)
    if (Math.random() < 0.25 || new URLSearchParams(location.search).has('catpeek')) {
      let tries = 0;
      const wait = new URLSearchParams(location.search).has('catpeek') ? 1500 : 10000 + Math.random() * 30000;
      const go = () => { if (document.hidden) return setTimeout(go, 3000); if (peekOut() === false && ++tries < 5) setTimeout(go, 5000); };
      setTimeout(go, wait);
    }

    fetch('/api/cat').then(r => (r.ok ? r.json() : null)).then(d => { if (d?.today) st.today = d.today; }).catch(() => {});
  })();

  // December countdown (/advent/): a menu link from Dec 1 to Jan 6, and the snow it can switch on
  (() => {
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()).split('-').map(Number);
    const menu = document.getElementById('nav-menu');
    // Dismeigh Rewind (the year in review) is in the menu for December and January only
    if (menu && (m === 12 || m === 1) && !menu.querySelector('a[href="/rewind/"]') && location.pathname !== '/rewind/') {
      const a = document.createElement('a'); a.href = '/rewind/'; a.className = 'nav-advent-link'; a.textContent = 'Dismeigh Rewind';
      const before = menu.querySelector('.nav-all-link'); if (before) before.before(a); else menu.append(a);
    }
    const season = (m === 12) || (m === 1 && d <= 6);
    if (!season) return;
    if (menu && !menu.querySelector('a[href="/advent/"]') && location.pathname !== '/advent/') {
      const a = document.createElement('a'); a.href = '/advent/'; a.className = 'nav-advent-link'; a.textContent = 'December countdown';
      const after = menu.querySelector('.nav-new-link'); if (after) after.after(a); else menu.prepend(a);
    }
    const nye = (m === 12 && d >= 26) || (m === 1 && d <= 2);
    if (menu && nye && !menu.querySelector('a[href="/newyear/"]') && location.pathname !== '/newyear/') {
      const a = document.createElement('a'); a.href = '/newyear/'; a.className = 'nav-advent-link'; a.textContent = 'New Year’s countdown';
      const after = menu.querySelector('.nav-new-link'); if (after) after.after(a); else menu.prepend(a);
    }
    let on = false; try { on = localStorage.getItem('dm-snow') === '1'; } catch {}
    window.dismeighSnow = want => { try { localStorage.setItem('dm-snow', want ? '1' : '0'); } catch {} if (want) start(); else stop(); };
    let cv = null, raf = 0;
    function stop() { cancelAnimationFrame(raf); cv?.remove(); cv = null; }
    function start() {
      if (cv || !PREF.fx || matchMedia('(prefers-reduced-motion: reduce)').matches || /^\/(dashboard|overlay)/.test(location.pathname)) return;
      cv = document.createElement('canvas'); cv.className = 'snow-layer'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
      const x = cv.getContext('2d'), N = Math.min(70, Math.round(innerWidth / 18));
      let W = 0, H = 0; const size = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; }; size(); addEventListener('resize', size);
      const flakes = Array.from({ length: N }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.4, s: 0.4 + Math.random() * 1.1, w: Math.random() * 6.28 }));
      const step = () => {
        if (!cv) return;
        if (!document.hidden) {
          x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(244, 239, 228, 0.85)';
          for (const f of flakes) {
            f.y += f.s; f.w += 0.02; f.x += Math.sin(f.w) * 0.4;
            if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
            x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283); x.fill();
          }
        }
        raf = requestAnimationFrame(step);
      };
      step();
    }
    if (on) start();
  })();

  // Site feedback box: a small link in every footer that sends a note to the dashboard
  (() => {
    const foot = document.querySelector('.footer');
    if (!foot || /^\/(dashboard|overlay|booth)/.test(location.pathname)) return;
    const p = document.createElement('p'); p.className = 'footer-feedback';
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'Spot a bug or have an idea?';
    p.append(open); foot.append(p);
    let dlg = null, opened = 0;
    const browser = () => { const u = navigator.userAgent; return /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Other'; };
    open.addEventListener('click', () => {
      if (!dlg) {
        dlg = document.createElement('dialog'); dlg.className = 'fb-dialog'; dlg.setAttribute('aria-labelledby', 'fb-h');
        dlg.innerHTML = `<form class="fb-form" novalidate>
          <h2 id="fb-h">Tell Dismeigh</h2>
          <fieldset class="fb-types"><legend>What is it?</legend>
            <label><input type="radio" name="type" value="bug" checked> Something&rsquo;s broken</label>
            <label><input type="radio" name="type" value="idea"> An idea</label>
            <label><input type="radio" name="type" value="other"> Something else</label></fieldset>
          <label for="fb-message">What happened, or what&rsquo;s the idea?</label><textarea id="fb-message" name="message" rows="4" maxlength="1000" required></textarea>
          <label for="fb-contact">How to reach you <span>(optional, if you want a reply)</span></label><input id="fb-contact" name="contact" maxlength="100" placeholder="Email or Discord name">
          <label class="log-trap" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
          <p class="fb-fine">To help fix bugs, this also sends which page you&rsquo;re on, your screen width and your browser name. Nothing else.</p>
          <div class="fb-actions"><button type="submit" class="fb-send">Send</button><button type="button" class="fb-close">Close</button></div>
          <p class="fb-msg" role="alert"></p></form>`;
        document.body.append(dlg);
        const form = dlg.querySelector('form'), msg = dlg.querySelector('.fb-msg');
        dlg.querySelector('.fb-close').addEventListener('click', () => dlg.close());
        dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
        form.addEventListener('submit', async e => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(form));
          Object.assign(data, { page: location.pathname, width: innerWidth, browser: browser(), elapsed: Date.now() - opened });
          const d = await window.dmSubmit({ btn: form.querySelector('.fb-send'), msg, url: '/api/feedback', data, ok: 'Sent. Thank you!' });
          if (d) { form.reset(); setTimeout(() => dlg.open && dlg.close(), 1600); }
        });
      }
      opened = Date.now(); dlg.querySelector('.fb-msg').textContent = ''; dlg.showModal(); dlg.querySelector('#fb-message').focus();
    });
  })();

  // Business card funnel (lib/cardfunnel.js): the card's QR opens /card/. This browser remembers the scan for 30 days
  // (localStorage "dm-card": the time and which things it already counted), so what a card scanner does next (the path
  // they pick, saving the contact, a quote or collab request, alerts, Twitch or Discord) adds 1 to a daily count, once
  // per phone. Nothing about the visitor is sent.
  {
    const KEY = 'dm-card', TTL = 30 * 86400000;
    let st = null;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    if (!st || typeof st.t !== 'number' || !Array.isArray(st.done) || Date.now() - st.t > TTL) { st = null; try { localStorage.removeItem(KEY); } catch {} }
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
    if (location.pathname === '/card/') { st = st ? { ...st, t: Date.now() } : { t: Date.now(), done: [] }; keep(); }
    window.dmCard = e => {
      if (!st || st.done.includes(e)) return;
      st.done.push(String(e).slice(0, 20)); keep();
      const body = JSON.stringify({ e });
      try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/card', new Blob([body], { type: 'application/json' })))) fetch('/api/card', { method: 'POST', body, keepalive: true }).catch(() => {}); } catch {}
    };
    document.addEventListener('click', e => { const a = e.target.closest?.('[data-card]'); if (a) window.dmCard(a.dataset.card); }, { capture: true, passive: true });
  }

  // Link tap counts for the dashboard: only which kind of outside link (Twitch, Discord, Ko-fi...) and which page of this
  // site it was on, nothing about who tapped
  if (!/^\/(dashboard|overlay|booth)/.test(location.pathname)) {
    document.addEventListener('click', e => {
      const a = e.target.closest?.('a[href]'); if (!a) return;
      let h = '';
      if (/^mailto:/i.test(a.href)) h = 'email';
      else if (/^webcal:/i.test(a.href)) h = 'calendar';
      else { try { const u = new URL(a.href); if (u.origin === location.origin || !/^https?:$/.test(u.protocol)) return; h = u.hostname; } catch { return; } }
      if (/(^|\.)twitch\.tv$/i.test(h)) window.dmCard?.('twitch'); else if (/(^|\.)discord\.(gg|com)$/i.test(h)) window.dmCard?.('discord');
      const body = JSON.stringify({ h, p: location.pathname });
      try { if (!(navigator.sendBeacon && navigator.sendBeacon('/api/click', new Blob([body], { type: 'application/json' })))) fetch('/api/click', { method: 'POST', body, keepalive: true }).catch(() => {}); } catch {}
    }, { capture: true, passive: true });
  }

  // "What's new" dot: shows on the menu button and the What's new link when there's a post this visitor hasn't seen.
  // It goes away when they open the notice board on /map/, or on its own 14 days after the newest post.
  (() => {
    const more = [...document.querySelectorAll('.site-nav .nav-more, .site-nav .nav-group[data-group="about"]')], link = document.querySelector('.nav-new-link');
    if (!more.length || !link) return;
    const show = latest => {
      let seen = ''; try { seen = localStorage.getItem('dm-seen-new') || ''; } catch {}
      const fresh = latest && latest > seen && Date.now() - Date.parse(`${latest}T12:00:00`) < 14 * 86400000 && location.pathname !== '/map/' && location.pathname !== '/signal/';
      more.forEach(b => b.classList.toggle('has-new', !!fresh)); link.classList.toggle('has-new', !!fresh);
      if (fresh) link.setAttribute('aria-label', 'The Signal: latest news (new update)'); else link.removeAttribute('aria-label');
    };
    window.dismeighNewSeen = () => show('');
    let cached = null; try { cached = JSON.parse(sessionStorage.getItem('dm-new-latest') || 'null'); } catch {}
    if (cached && Date.now() - cached.at < 30 * 60000) return show(cached.date);
    window.dmGet('/api/content/updates').then(d => {
      const date = d?.updates?.[0]?.date || '';
      try { sessionStorage.setItem('dm-new-latest', JSON.stringify({ date, at: Date.now() })); } catch {}
      show(date);
    }).catch(() => {});
  })();

  // Haptic buzz on Android phones (iPhones don't allow websites to vibrate)
  function buzz(pattern) {
    try { if (!reduceMotion && navigator.vibrate) navigator.vibrate(pattern); } catch {}
  }
  window.dismeighBuzz = buzz;

  // Touchscreens: a crosshair shockwave wherever you tap
  if (!reduceMotion) {
    window.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      const wave = document.createElement('span');
      wave.className = 'tap-wave';
      wave.style.left = `${e.clientX}px`;
      wave.style.top = `${e.clientY}px`;
      document.body.appendChild(wave);
      setTimeout(() => wave.remove(), 650);
    }, { passive: true });
  }

  // Fuel gauge: how far down the page you are (shown on phones and tablets)
  const fuel = document.getElementById('fuel-gauge-fill');
  if (fuel) {
    let ticking = false;
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      fuel.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
      ticking = false;
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  // Sections hidden until they're filled in from the dashboard (Transmissions, Captain's Quarters): their links carry
  // data-when and stay hidden until /api/livepages says the section is live (cached for 5 minutes in this tab)
  window.dismeighLivePages = (async () => {
    let v = null; try { const c = JSON.parse(sessionStorage.getItem('dm-live') || 'null'); if (c && Date.now() - c.at < 300000) v = c.v; } catch {}
    if (!v) { v = await fetch('/api/livepages').then(r => (r.ok ? r.json() : null)).catch(() => null); if (v) try { sessionStorage.setItem('dm-live', JSON.stringify({ v, at: Date.now() })); } catch {} }
    if (v) document.querySelectorAll('[data-when]').forEach(e => { if (v[e.dataset.when] === true) e.hidden = false; });
    return v || {};
  })();

  // Top nav: Watch, About, Work and Explore open their own dropdown; on phones, Menu opens all six sections.
  // One panel (#nav-menu) serves both: data-show says which section is showing ('all' on phones).
  const menu = document.getElementById('nav-menu');
  const openers = [...document.querySelectorAll('.site-nav .nav-group, .site-nav .nav-more')];
  if (menu && openers.length) {
    let opener = null;
    const place = () => {
      const nav = opener.closest('.site-nav').getBoundingClientRect(), b = opener.getBoundingClientRect();
      menu.style.top = `${Math.round(nav.bottom)}px`;
      if (menu.dataset.show === 'all') { menu.style.left = ''; menu.style.right = `${Math.max(8, Math.round(innerWidth - b.right))}px`; }
      else { menu.style.right = ''; menu.style.left = `${Math.max(8, Math.min(Math.round(b.left), innerWidth - menu.offsetWidth - 8))}px`; }
    };
    const close = (focusBack = false) => {
      if (menu.hidden) return;
      menu.hidden = true; openers.forEach(b => b.setAttribute('aria-expanded', 'false'));
      if (focusBack) opener?.focus(); opener = null;
    };
    const open = btn => {
      openers.forEach(b => b.setAttribute('aria-expanded', String(b === btn)));
      opener = btn; menu.dataset.show = btn.dataset.group || 'all'; menu.hidden = false; place();
      [...menu.querySelectorAll('a:not([hidden])')].find(l => l.offsetParent)?.focus({ preventScroll: true });
    };
    window.dismeighCloseMenu = () => close();
    openers.forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); if (opener === btn) close(); else open(btn); }));
    document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) close(); });
    document.addEventListener('keydown', e => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { close(true); return; }
      // Up/down arrows move through the open section's links
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const links = [...menu.querySelectorAll('a')].filter(l => l.offsetParent), k = links.indexOf(document.activeElement);
        if (!links.length) return; e.preventDefault();
        links[(k + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length].focus();
      }
    });
    // Tabbing out of the panel closes it
    menu.addEventListener('focusout', e => { if (!menu.hidden && e.relatedTarget && !menu.contains(e.relatedTarget) && !openers.includes(e.relatedTarget)) close(); });
    menu.addEventListener('click', e => { if (e.target.closest('a')) close(); });
    window.addEventListener('resize', () => { if (!menu.hidden) { if (!opener.offsetParent) close(); else place(); } });
    window.addEventListener('scroll', () => { if (!menu.hidden) place(); }, { passive: true });
  }

  // Install as an app
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; hideInstall(); if (quick) quick.hidden = true; });

  function hideInstall() {
    document.querySelectorAll('[data-install-card], [data-install], [data-install-sep]').forEach(el => { el.hidden = true; });
  }
  if (standalone) hideInstall();

  // On the install page: offer the one-tap install where the browser supports it
  const quick = document.getElementById('ins-quick');
  const showQuick = () => { if (quick && deferredPrompt && !standalone) quick.hidden = false; };
  window.addEventListener('beforeinstallprompt', showQuick);
  showQuick();
  document.getElementById('ins-now')?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    quick.hidden = true;
    if (choice?.outcome === 'accepted') document.getElementById('ins-installed').hidden = false;
  });
})();

// Clean up the language setting from the removed Spanish toggle
try { localStorage.removeItem('dismeigh-lang'); } catch {}

// Site-wide search (button in the top nav; "/" or Ctrl+K opens it)
(() => {
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getJSON = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
  // Quotes are only needed by search now, so they load when search opens, not on every page
  let quotesP; const quotesReady = () => quotesP || (quotesP = getJSON('/api/content/quotes').then(d => (d?.quotes || []).filter(q => q && q.text)));

  const footer = document.querySelector('.footer');

  // Footer odometer: a creator statistic Dismeigh picks in the dashboard (days since the channel began, streams,
  // hours live...; lib/creatorstat.js). Visitors are still counted once each, privately (functions/api/visits.js),
  // but the total isn't shown publicly any more.
  if (footer) {
    const KEY = 'dismeigh-visitor';
    let counted = null; try { counted = localStorage.getItem(KEY); } catch {}
    if (!counted) fetch('/api/visits', { method: 'POST' }).then(r => { if (r.ok) { try { localStorage.setItem(KEY, '1'); } catch {} } }).catch(() => {});
    fetch('/api/creatorstat').then(r => (r.ok ? r.json() : null)).then(d => {
      if (!d?.on || !Number.isInteger(d.value) || d.value < 0) return;
      if (d.placement === 'home' && location.pathname !== '/') return;
      const digits = String(d.value).padStart(5, '0');
      const p = document.createElement('p'); p.className = 'footer-visitor footer-stat';
      const odo = document.createElement('span'); odo.className = 'odo'; odo.setAttribute('aria-hidden', 'true');
      for (const ch of digits) odo.append(Object.assign(document.createElement('b'), { textContent: ch }));
      const label = Object.assign(document.createElement('span'), { textContent: ` ${d.label}` });
      const sr = Object.assign(document.createElement('span'), { className: 'sr-only', textContent: `: ${d.value.toLocaleString('en-US')} ${d.label}` });
      p.append(odo, label, sr);
      if (d.note) p.append(Object.assign(document.createElement('small'), { className: 'footer-stat-note', textContent: d.note }));
      const brand = footer.querySelector('.footer-brand');
      brand ? brand.before(p) : footer.append(p);
    }).catch(() => {});
  }

  // End credits: "Roll credits" in the footer plays a credits scroll of the people around the channel
  if (footer && typeof HTMLDialogElement !== 'undefined') {
    const SPONSORS = ['Xssy', 'Dubby'];  // keep in step with the sponsor buttons on the home page
    const rollBtn = document.createElement('button');
    rollBtn.type = 'button';
    rollBtn.className = 'roll-credits';
    rollBtn.textContent = 'Roll credits';
    const links = footer.querySelector('.footer-nav');
    links ? links.after(rollBtn) : footer.append(rollBtn);

    const dlg = document.createElement('dialog');
    dlg.className = 'credits';
    dlg.setAttribute('aria-label', 'End credits');
    dlg.innerHTML = '<button type="button" class="credits-close">Close</button><div class="credits-window"><div class="credits-roll"></div></div>';
    document.body.append(dlg);
    const roll = dlg.querySelector('.credits-roll');
    const unique = names => [...new Map(names.filter(Boolean).map(n => [String(n).toLowerCase(), String(n)])).values()];
    const block = (title, names) => names.length ? `<section class="cr-block"><h3>${esc(title)}</h3>${names.map(n => `<p>${esc(n)}</p>`).join('')}</section>` : '';

    const build = async () => {
      const [crew, log, bounty, drag] = await Promise.all([
        getJSON('/api/content/crew'), getJSON('/api/log'), getJSON('/api/arcade/scores?game=bounty'), getJSON('/api/arcade/scores?game=drag'),
      ]);
      let visitor = null;
      try { visitor = Number(localStorage.getItem('dismeigh-visitor')) || null; } catch {}
      roll.innerHTML = `
        <p class="cr-title">Dismeigh</p>
        <p class="cr-sub">a stream about questionable decisions</p>
        <section class="cr-block"><h3>Starring</h3><p>Dismeigh <span>as themselves</span></p></section>
        <section class="cr-block"><h3>And introducing</h3><p>The Sojourn ST <span>as the car</span></p></section>
        ${block('The Crew', unique((crew?.crew || []).map(c => c.name)))}
        ${block('With support from', SPONSORS)}
        ${block('Bounty Run legends', unique((bounty?.all || []).map(r => r.name)).slice(0, 5))}
        ${block('Launch Control legends', unique((drag?.all || []).map(r => r.name)).slice(0, 5))}
        ${block('Signed the Ship\u2019s Log', unique((log?.entries || []).map(e => e.name)).slice(0, 24))}
        <section class="cr-block"><h3>Special thanks</h3><p>${visitor ? `You, visitor #${visitor.toLocaleString('en-US')}` : 'You, for watching'}</p><p>Everyone in chat</p></section>
        <p class="cr-end">See you next session.</p>`;
    };
    const start = async () => {
      roll.innerHTML = '<p class="cr-sub">Rolling&hellip;</p>';
      dlg.showModal();
      document.documentElement.classList.add('search-open');
      await build();
      if (!dlg.open) return;
      const windowH = dlg.querySelector('.credits-window').clientHeight;
      const distance = roll.scrollHeight + windowH * 0.55;
      roll.style.setProperty('--cr-from', `${Math.round(windowH * 0.55)}px`);
      roll.style.setProperty('--cr-to', `${-roll.scrollHeight}px`);
      roll.style.setProperty('--cr-time', `${Math.max(12, distance / 45)}s`);
      roll.classList.remove('is-rolling'); void roll.offsetWidth;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) roll.classList.add('is-rolling');
      dlg.querySelector('.credits-close').focus();
    };
    rollBtn.addEventListener('click', start);
    dlg.querySelector('.credits-close').addEventListener('click', () => dlg.close());
    roll.addEventListener('animationend', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { roll.classList.remove('is-rolling'); document.documentElement.classList.remove('search-open'); rollBtn.focus(); });
  }

  // Site search
  const nav = document.querySelector('.site-nav');
  if (typeof HTMLDialogElement === 'undefined') return;
  const PAGES = [
    ['Live', '/#live', 'Home', 'See if Dismeigh is live on Twitch right now.', 'twitch stream live now watch status'],
    ['This Week’s Streams', '/#schedule', 'Home', 'The stream schedule, plus buttons to add it to your own calendar.', 'schedule when times calendar google apple outlook subscribe ics next stream'],
    ['Clips', '/#highlights', 'Home', 'Highlights and the latest YouTube Shorts.', 'clips highlights youtube shorts videos pinned clip'],
    ['Bounty Run', '/arcade/', 'Arcade', 'The arcade game, with a weekly leaderboard.', 'game arcade play high score leaderboard scoreboard'],
    ['Support & Shop', '/#support-heading', 'Home', 'Ways to support the stream.', 'support tip donate shop merch sponsor xssy'],
    ['Ship’s Log', '/mail/#log', 'Page', 'The guestbook, on Crew mail. Leave a note for the crew.', 'guestbook log sign message note crew mail'],
    ['The Garage', '/garage/', 'Page', 'Project Sojourn: the 2014 Ford Focus ST and its build sheet.', 'car garage sojourn st focus ford mods build sheet'],
    ['Launch Control', '/garage/#launch-control', 'Arcade', 'Drag race the Sojourn ST. Best reaction and time wins.', 'drag race game launch quarter mile reaction leaderboard'],
    ['Work', '/work/', 'Page', 'Websites, Discord servers, VTubing and creative tech.', 'work website web design discord server denizen technologies vtuber hire commission'],
    ['Voice', '/voice/', 'Page', 'Voice acting: Sir Ian in Alvion, and open for roles.', 'voice acting actor sir ian alvion roles commissions'],
    ['The Crew', '/crew/', 'Page', 'Streamer friends, with live status from Twitch.', 'crew friends streamers'],
    ['Dismeigh’s Shelf', '/shelf/', 'Page', 'Favorite anime, games, cars and music.', 'shelf favorites anime cowboy bebop arifureta games fallout new vegas fallout 4 phasmophobia repo r.e.p.o. music xssy wesghost'],
    ['New Viewer Guide', '/guide/', 'Page', 'House rules, chat commands and what to expect.', 'guide new viewer rules chat commands botrix first time'],
    ['Channel Lore', '/lore/', 'Page', 'The running jokes and legendary moments, explained.', 'lore jokes inside moments'],
    ['Quote Board', '/lore/#quotes', 'Page', 'Things that were said out loud, on purpose, in front of chat.', 'quotes quote said'],
    ['Dismeigh Rewind', '/rewind/', 'Page', 'The year in streams: hours, games and busiest nights.', 'rewind year review stats hours top games wrapped'],
    ['Events', '/event/', 'Page', 'Special streams and their run of show.', 'event special stream charity marathon'],
    ['Ask the Captain', '/mail/#ask', 'Page', 'On Crew mail: send Dismeigh a question and read the answers.', 'ask question questions q&a qa answer captain faq crew mail'],
    ['Recommend a game or anime', '/shelf/#recs', 'Page', 'Suggest a game for Dismeigh to play or an anime to watch, and see the answers.', 'recommend recommendation suggest game play backlog anime show watch'],
    ['Accessibility', '/accessibility/', 'Page', 'How the site works with screen readers, keyboards, zoom and reduced motion, and how to report a problem.', 'accessibility a11y screen reader keyboard blind low vision zoom contrast wcag disability'],
    ['Terms of service', '/terms/', 'Page', 'Terms for website, Discord and voice work: payment, changes, ownership, support and cancelling.', 'terms service policy contract payment refund cancel deposit ownership rules'],
    ['Flight jacket', '/patches/', 'Page', 'Mission patches for every channel milestone: streams, hours, new crew, marathons and more.', 'patches patch milestones achievements badges jacket goals'],
    ['Game library', '/games/', 'Page', 'Every game Dismeigh has streamed for 6+ hours: hours, verdicts, quotes and lore.', 'games library played hours history fallout repo phasmophobia'],
    ['All pages', '/map/', 'Page', 'The Ship map: every page on the site in one place.', 'all pages map sitemap everything directory list'],
    ['What\u2019s new', '/map/#new', 'Page', 'The latest upgrades to the site.', 'new whats news updates changelog changes latest'],
    ['Car meets', '/garage/#meets', 'Page', 'Where the Sojourn ST will be next.', 'car meet meets meetup event cars and coffee show'],
    ['Ship Configuration', '#settings', 'Setting', 'Site settings: Pluto, his comments and hats, less motion, the title intro, holiday looks, falling effects, the cursor and alerts.', 'settings site settings ship configuration preferences options pluto hide cat motion animations reduce intro title snow effects holiday hats cursor alerts notifications'],
    ['Find your spot on the ship', '/quiz/', 'Page', 'Six quick questions to find your role on the crew, plus a crew card.', 'quiz crew role personality which am i card navigator mechanic snack lookout comms handler'],
    ['Your Choice vote', '/vote/', 'Page', 'Vote on what Dismeigh streams on the next Your Choice night.', 'vote poll your choice pick game stream choose this or that results'],
    ['Ghost tracker', '/ghosts/', 'Page', 'Every Phasmophobia hunt: the real ghost, Dismeigh\u2019s guess, chat\u2019s guesses and the leaderboard.', 'phasmophobia ghost tracker guess leaderboard demon wraith hunt stats chat'],
    ['The Dismeigh Dispatch', '/dispatch/', 'Page', 'The monthly paper from the ship: stream news, Your Choice results, letters and Pluto\u2019s horoscope.', 'dispatch newspaper news monthly recap paper horoscope month report'],
    ['Pluto\u2019s diary', '/cat/', 'Page', 'What Pluto, the ship\u2019s cat, got up to each day.', 'cat kitty pet diary ship cat journal pluto'],
    ['Secret hints', '/secrets/', 'Page', 'Clues for the hidden secrets around the site.', 'secret secrets hint hints achievements easter eggs clue clues license bounty hunter'],
    ['Ship map', '/map/', 'Page', 'A deck plan of the ship: every room is a page.', 'map ship deck plan rooms directory sitemap navigate'],
    ['Clip of the Month', '/#highlights', 'Page', 'Vote for your favorite home page clip.', 'clip of the month vote voting favorite clips'],
    ['Press kit', '/press/', 'Page', 'Bios, images, colors and links for events and collabs.', 'press kit media kit bio logo avatar colors fonts collab event feature contact'],
    ['Get the app', '/install/', 'Page', 'Add the site to your phone or computer as an app.', 'install app home screen download'],
    ['Currently in Session', '/#session', 'Page', 'What Dismeigh is playing, watching, listening to and working on right now.', 'currently in session right now playing watching listening working on now what is he doing'],
    ['Under the Hood', '/under-the-hood/', 'Page', 'How this site is built, plus a free Discord server builder and website theme builder.', 'under the hood case study how built tech stack discord server builder planner template channels roles theme builder colors fonts contrast website design tools free'],
    ['The Signal', '/signal/', 'Page', 'What\u2019s happening across the ship: streams, videos, voice work, the Garage, community and site upgrades.', 'signal news updates whats new what\'s new announcements activity feed latest'],
    ['The Journey So Far', '/journey/', 'Page', 'Dismeigh\u2019s story, told one session at a time: streaming, VTubing, voice acting, development and more.', 'journey story timeline history milestones sessions about biography began beginning'],
    ['Ask Pluto', '#ask-pluto', 'Setting', 'Ask Pluto, the ship\u2019s cat, about Dismeigh and the site.', 'ask pluto help guide question questions cat assistant who is dismeigh'],
  ].map(([title, url, kind, text, words]) => ({ title, url, kind, text, words }));

  let index = null;
  // Same slugs as the lore page's share links
  const slug = s => String(s).toLowerCase().replace(/[\u2018\u2019']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 6).join('-');
  const buildIndex = async () => {
    if (index) return index;
    const [lore, quotes, crew, verdicts, journey, live] = await Promise.all([getJSON('/api/content/lore'), quotesReady(), getJSON('/api/content/crew'), getJSON('/api/content/verdicts'), getJSON('/api/journey'), window.dismeighLivePages]);
    const tx = live?.transmissions ? await getJSON('/api/transmissions') : null;
    index = [
      ...PAGES,
      ...(lore?.entries || []).map(e => ({ title: e.term, url: `/lore/#lore-${slug(e.term)}`, kind: 'Lore', text: e.what, words: e.game || '' })),
      ...quotes.map(q => ({ title: `“${q.text}”`, url: `/lore/#quote-${slug(q.text)}`, kind: 'Quote', text: [q.game, q.context].filter(Boolean).join(' · '), words: '' })),
      ...(crew?.crew || []).map(c => ({ title: c.name, url: '/crew/', kind: 'Crew', text: c.note || 'Part of the crew.', words: c.twitch || '' })),
      ...(verdicts?.verdicts || []).filter(v => v && v.game).map(v => ({ title: v.game, url: '/shelf/#verdicts', kind: 'Verdict', text: `${Math.round(v.score)}/5${v.take ? ` \u00b7 ${v.take}` : ''}`, words: 'verdict rating review' })),
      ...(live?.transmissions ? [{ title: 'Transmissions', url: '/transmissions/', kind: 'Page', text: 'Posts from Dismeigh: stream notes, dev logs, the Garage, voice acting and more.', words: 'transmissions blog posts articles news log writing rss' }] : []),
      ...(live?.gear ? [{ title: 'Captain\u2019s Quarters', url: '/gear/', kind: 'Page', text: 'The setup behind the streams: camera, mic, PC, VTuber rig and the desk.', words: 'gear setup equipment camera mic microphone pc specs vtuber rig desk captains quarters' }] : []),
      ...(tx?.posts || []).map(t => ({ title: t.title, url: `/transmissions/${t.slug}/`, kind: 'Post', text: t.summary || t.categoryName, words: t.categoryName })),
      ...(journey?.sessions || []).map(j => ({ title: `Session ${String(j.session).padStart(3, '0')}: ${j.title}`, url: `/journey/#session-${Number(j.session)}`, kind: 'Journey', text: j.summary || j.when || '', words: `${j.categoryName || ''} ${j.when || ''} journey story` })),
    ];
    return index;
  };
  const norm = s => String(s || '').toLowerCase().replace(/[‘’']/g, '').replace(/[^a-z0-9.]+/g, ' ');
  const search = (items, query) => {
    const terms = norm(query).split(' ').filter(Boolean);
    if (!terms.length) return [];
    // Results that match every word first; if nothing does, fall back to results matching any word
    const scored = items.map(it => {
      const title = norm(it.title), all = `${title} ${norm(it.text)} ${norm(it.words)} ${norm(it.kind)}`;
      const hits = terms.filter(t => all.includes(t));
      if (!hits.length) return null;
      let score = 0;
      for (const t of hits) score += title.startsWith(t) ? 6 : title.includes(t) ? 4 : 1;
      if (it.kind === 'Page' || it.kind === 'Home' || it.kind === 'Arcade') score += 0.5;
      return { it, score, full: hits.length === terms.length };
    }).filter(Boolean);
    const full = scored.filter(r => r.full);
    return (full.length ? full : scored).sort((a, b) => b.score - a.score).slice(0, 8).map(r => r.it);
  };

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nav-search';
  btn.setAttribute('aria-label', 'Search the site');
  btn.innerHTML = '<svg viewBox="0 0 512 512" aria-hidden="true" focusable="false"><path d="M416 208c0 45.9-14.9 88.3-40 122.7l126.6 126.7c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376c-34.4 25.2-76.8 40-122.7 40C93.1 416 0 322.9 0 208S93.1 0 208 0s208 93.1 208 208M208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288"/></svg><span>Search</span>';
  if (nav) {
    const gauge = nav.querySelector('.fuel-gauge');
    gauge ? nav.insertBefore(btn, gauge) : nav.append(btn);
  }

  const dlg = document.createElement('dialog');
  dlg.className = 'search-dialog';
  dlg.setAttribute('aria-labelledby', 'search-title');
  dlg.innerHTML = `
    <form method="dialog" class="search-box" role="search">
      <div class="search-top">
        <h2 id="search-title">Search the ship</h2>
        <button class="search-close" type="submit" aria-label="Close search">&times;</button>
      </div>
      <label class="search-label" for="site-search-input">Pages, lore, quotes and crew</label>
      <input id="site-search-input" type="search" autocomplete="off" spellcheck="false" placeholder="Try &ldquo;Sir Ian&rdquo; or &ldquo;Pluto&rdquo;" aria-controls="site-search-results">
      <ul class="search-results" id="site-search-results" aria-live="polite"></ul>
      <p class="search-empty" hidden>Nothing on the ship matches that yet.</p>
    </form>`;
  document.body.append(dlg);
  const input = dlg.querySelector('input');
  const list = dlg.querySelector('.search-results');
  const none = dlg.querySelector('.search-empty');
  // Count what people searched for (the words only), once they stop typing or pick a result
  let logged = '', logTimer = 0, lastCount = 0;
  const logTerm = () => {
    clearTimeout(logTimer);
    const t = input.value.trim().toLowerCase();
    if (t.length < 2 || t === logged) return;
    logged = t;
    const body = JSON.stringify({ t, n: lastCount });
    try { navigator.sendBeacon ? navigator.sendBeacon('/api/searchlog', new Blob([body], { type: 'text/plain' })) : fetch('/api/searchlog', { method: 'POST', body, keepalive: true }); } catch {}
  };
  const render = async () => {
    const q = input.value;
    const results = search(await buildIndex(), q);
    if (q !== input.value) return;
    lastCount = results.length; clearTimeout(logTimer); logTimer = setTimeout(logTerm, 2500);
    list.innerHTML = results.map(r => `
      <li><a href="${esc(r.url)}"><span class="search-kind">${esc(r.kind)}</span><strong>${esc(r.title)}</strong>${r.text ? `<small>${esc(r.text)}</small>` : ''}</a></li>`).join('');
    none.hidden = !q.trim() || results.length > 0;
  };
  input.addEventListener('input', () => {
    if (input.value.trim().toLowerCase() === 'swordfish' && window.dismeighSwordfish) {
      input.value = ''; list.innerHTML = ''; dlg.close(); window.dismeighSwordfish(); return;
    }
    render();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); list.querySelector('a')?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('a')?.focus(); }
  });
  list.addEventListener('keydown', e => {
    const links = [...list.querySelectorAll('a')], i = links.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && i > -1) { e.preventDefault(); links[Math.min(i + 1, links.length - 1)].focus(); }
    if (e.key === 'ArrowUp' && i > -1) { e.preventDefault(); (i === 0 ? input : links[i - 1]).focus(); }
  });
  // Close after picking a result (also handles links to a spot on the same page)
  list.addEventListener('click', e => { if (e.target.closest('a')) { logTerm(); dlg.close(); } });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { logTerm(); document.documentElement.classList.remove('search-open'); });
  const open = (query) => {
    if (typeof query === 'string') input.value = query;
    if (dlg.open) { if (typeof query === 'string') render(); return; }
    window.dismeighCloseMenu?.();
    dlg.showModal();
    document.documentElement.classList.add('search-open');
    input.select();
    buildIndex();
    if (input.value) render();
  };
  btn.addEventListener('click', () => open());
  window.dismeighSearch = open;
  document.addEventListener('keydown', e => {
    const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      e.preventDefault(); open();
    }
  });
})();

// Back-to-top ship (long pages). (The old automatic first-visit tour now lives in Pluto's guide: "Show me around".)
(() => {
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Back to top: appears once you've scrolled a good way down, and flies you back up
  const ship = document.createElement('button');
  ship.type = 'button';
  ship.className = 'to-top';
  ship.setAttribute('aria-label', 'Back to top');
  ship.hidden = true;
  ship.innerHTML = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M2 2 L25 11 L15.5 13.5 L13 24 Z" fill="#efe6d2" stroke="#14110f" stroke-width="1.6" stroke-linejoin="miter"/><path d="M2 2 L15.5 13.5" stroke="#b73b2c" stroke-width="1.4"/><path d="M15.5 13.5 L19.5 17.5" stroke="#e3a92b" stroke-width="2.2" stroke-linecap="square"/></svg>';
  document.body.append(ship);
  const toggle = () => { ship.hidden = window.scrollY < window.innerHeight * 1.5 && !ship.classList.contains('is-flying'); };
  window.addEventListener('scroll', toggle, { passive: true });
  toggle();
  ship.addEventListener('click', () => {
    ship.classList.add('is-flying');
    window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' });
    setTimeout(() => {
      ship.classList.remove('is-flying'); toggle();
      (document.querySelector('.nav-brand') || document.body).focus?.({ preventScroll: true });
    }, reduce() ? 0 : 700);
  });
})();

// Live favicon: a red dot on the browser tab icon while Dismeigh is live
(() => {
  const links = [...document.querySelectorAll('link[rel="icon"]')];
  if (!links.length) return;
  const originals = links.map(l => l.href);
  let dotted = null, isOn = false;
  const makeDotted = () => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, 64, 64);
      x.beginPath(); x.arc(48, 16, 14, 0, Math.PI * 2);
      x.fillStyle = '#e0312a'; x.fill();
      x.lineWidth = 5; x.strokeStyle = '#14110f'; x.stroke();
      try { resolve(c.toDataURL('image/png')); } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = '/favicon-48.png';
  });
  const set = async on => {
    if (on === isOn) return;
    isOn = on;
    window.dismeighLive = on; dispatchEvent(new CustomEvent('dismeigh:live', { detail: on }));
    if (on && !dotted) dotted = await makeDotted();
    links.forEach((l, i) => { l.href = on && dotted ? dotted : originals[i]; });
  };
  const status = document.getElementById('stream-status');
  if (status) {
    // Home page already checks Twitch; just follow its status light
    const sync = () => set(status.classList.contains('is-live'));
    new MutationObserver(sync).observe(status, { attributes: true, attributeFilter: ['class'] });
    sync();
    return;
  }
  const check = async () => {
    try {
      const r = await fetch('/api/live', { cache: 'no-store' });
      if (r.ok) set(!!(await r.json()).live);
    } catch {}
  };
  if (new URLSearchParams(location.search).has('livefavicon')) set(true);
  else { check(); setInterval(check, 180000); }
})();

// "Live soon" in the browser tab: within an hour of a scheduled stream, the tab title counts down ("Live in 12m ·"),
// and it shows "LIVE ·" while Dismeigh is live (from the live check above). Only the page's own title changes.
(() => {
  if (/^\/(dashboard|overlay)/.test(location.pathname)) return;
  const base = document.title;
  let start = 0, live = !!window.dismeighLive, tick = 0;
  const draw = () => {
    const left = start - Date.now();
    let t = base;
    if (live) t = `\u{1F534} LIVE \u00b7 ${base}`;
    else if (start && left <= 60 * 60000 && left > -15 * 60000) {
      const m = Math.ceil(left / 60000);
      t = m > 1 ? `Live in ${m}m \u00b7 ${base}` : `Live any minute \u00b7 ${base}`;
    }
    if (document.title !== t) document.title = t;
  };
  const load = (fresh = false) => window.dmGet('/api/schedule', { cache: 'no-store', fresh }).then(d => {
    const n = d && d.next, at = n && !n.allDay ? Date.parse(n.start) : NaN;
    start = Number.isFinite(at) ? at : 0; draw();
  }).catch(() => {});
  addEventListener('dismeigh:live', e => { live = !!e.detail; draw(); });
  load(); setInterval(() => load(true), 15 * 60000);
  tick = setInterval(draw, 30000);
})();

// Site banner and holiday look set from the dashboard (/api/site), plus the private page-view count (/api/hit)
(() => {
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Count this page view: page and day only, nothing about the visitor
  try {
    if (!/^\/(dashboard|spotted)/.test(location.pathname)) {
      // Where they came from: just the other site's name, once per visit (not when clicking around this site)
      let r = null;
      try {
        const qs = new URLSearchParams(location.search);
        if (qs.get('src') === 'card' || qs.get('src') === 'booth') {
          // Scanned from the business card or booth QR: count it once, then drop ?src= so shared links don't count as scans
          r = qs.get('src') === 'booth' ? 'qr-booth' : 'qr-card'; sessionStorage.setItem('dm-src', '1');
          qs.delete('src'); history.replaceState(history.state, '', location.pathname + (qs.toString() ? `?${qs}` : '') + location.hash);
        } else if (!sessionStorage.getItem('dm-src')) {
          const ref = document.referrer ? new URL(document.referrer).hostname : '';
          if (ref !== location.hostname) { r = ref || (location.pathname === '/card/' ? 'qr-card' : 'direct'); sessionStorage.setItem('dm-src', '1'); }
        }
      } catch {}
      const body = JSON.stringify(r ? { p: location.pathname, r } : { p: location.pathname });
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' })))) fetch('/api/hit', { method: 'POST', body, keepalive: true }).catch(() => {});
    }
  } catch {}

  // Remember whether a banner showed, so the next visit can hold its space (see the head script and styles.css)
  const bannerSettle = () => {
    const on = !!document.querySelector('.site-nav > .site-banner:not([hidden])');
    try { on ? localStorage.setItem('dm-banner-on', '1') : localStorage.removeItem('dm-banner-on'); } catch {}
    if (!on) delete document.documentElement.dataset.banner;
  };
  addEventListener('load', () => setTimeout(bannerSettle, 1500));
  document.addEventListener('click', e => { if (e.target.closest?.('.site-banner button')) setTimeout(bannerSettle, 0); });
  fetch('/api/site').then(r => (r.ok ? r.json() : null)).then(s => {
    if (!s) return;
    // Holiday look: cache it so the next page load applies it right away (see the head script), and apply it now
    const previewing = new URLSearchParams(location.search).has('season');
    const before = localStorage.getItem('dm-look');
    try { s.look ? localStorage.setItem('dm-look', JSON.stringify(s.look)) : localStorage.removeItem('dm-look'); } catch {}
    const after = s.look ? JSON.stringify(s.look) : null;
    if (!previewing && before !== after) {
      const root = document.documentElement;
      if (s.look && (() => { try { return localStorage.getItem('dm-seasonal'); } catch { return null; } })() !== 'off') { if (s.look.mode === 'off') delete root.dataset.season; else root.dataset.season = s.look.mode; }
      else { try { const old = JSON.parse(before || 'null'); if (old?.mode && root.dataset.season === old.mode) delete root.dataset.season; } catch {} }
      window.dismeighSeasonFx?.();
    }
    // Gear page link in the footer, only while the page is switched on (dashboard: Content -> Gear)
    if (s.debut) document.querySelectorAll('.footer-nav a[href="/arcade/"]').forEach(a => {
      const li = a.closest('li'); if (!li || li.parentNode.querySelector('a[href="/debut/"]')) return;
      const g = document.createElement('li'); g.innerHTML = `<a href="/debut/">${s.debut.revealed ? 'VTuber debut' : 'VTuber debut <span aria-hidden="true">&#128225;</span>'}</a>`; li.after(g);
    });
    if (s.gear) document.querySelectorAll('.footer-nav a[href="/press/"]').forEach(a => {
      const li = a.closest('li'); if (!li || li.parentNode.querySelector('a[href="/gear/"]')) return;
      const g = document.createElement('li'); g.innerHTML = '<a href="/gear/">My gear</a>'; li.after(g);
    });
    // "Right now" status line on the home page
    const rn = document.getElementById('right-now');
    if (rn) {
      if (s.now?.text) { rn.innerHTML = `<span class="right-now-k">Right now</span> ${esc(s.now.text)}`; rn.hidden = false; }
      else rn.hidden = true;
    }
    // Commissions open/closed: voice, web and discord each have their own switch. "work" shows both web and discord.
    const cm = s.commissions || {}, NAME = { voice: 'Voice acting', web: 'Websites', discord: 'Discord servers' };
    const shown = k => cm[k] === 'open' || cm[k] === 'closed';
    document.querySelectorAll('[data-commissions]').forEach(el => {
      const k = el.dataset.commissions;
      if (k === 'work') {
        const parts = ['web', 'discord'].filter(shown);
        if (!parts.length) { el.hidden = true; return; }
        const anyOpen = parts.some(p => cm[p] === 'open');
        el.className = `commission-badge is-${anyOpen ? 'open' : 'closed'}`;
        el.innerHTML = `<span class="commission-dot" aria-hidden="true"></span>${parts.map(p => `<b>${NAME[p]}: ${cm[p]}</b>${cm.notes?.[p] ? `<span>${esc(cm.notes[p])}</span>` : ''}`).join('<i class="commission-sep" aria-hidden="true">&middot;</i>')}`;
        el.hidden = false; return;
      }
      if (!shown(k)) { el.hidden = true; return; }
      el.className = `${el.classList.contains('rate-status') ? 'rate-status ' : ''}commission-badge is-${cm[k]}`;
      el.innerHTML = `<span class="commission-dot" aria-hidden="true"></span><b>${el.classList.contains('rate-status') ? cm[k] : `${k === 'voice' ? 'Commissions' : NAME[k]} ${cm[k]}`}</b>${cm.notes?.[k] ? `<span>${esc(cm.notes[k])}</span>` : ''}`;
      el.hidden = false;
    });
    // Spots left (from the dashboard's Spots setting), next to the Discord/Websites headings
    for (const k of ['web', 'discord']) {
      const c = s.capacity?.[k], el = document.querySelector(`.rate-status[data-commissions="${k}"]`);
      if (!c || !el || el.hidden || c.full) continue;
      const sp = document.createElement('span'); sp.className = 'rate-spots'; sp.textContent = `${c.left} spot${c.left === 1 ? '' : 's'} left`; el.append(sp);
    }
    // Quote button on the Work page: a waitlist when both web and discord are closed
    const qb = document.getElementById('rates-quote');
    if (qb && cm.web === 'closed' && cm.discord === 'closed') { qb.textContent = 'Join the waitlist'; qb.href = 'mailto:denizen.dismeigh@gmail.com?subject=Waitlist'; }
    window.dismeighCommissions = cm;
    // "Live now" strip on every page while streaming (the home page has its own On Air bar)
    if (s.liveBar !== false && !document.getElementById('onair-bar') && !/^\/(dashboard|spotted)/.test(location.pathname)) {
      const nav = document.querySelector('.site-nav');
      const live = document.createElement('div');
      live.className = 'site-banner is-live'; live.setAttribute('role', 'status'); live.hidden = true;
      live.innerHTML = '<p><span class="live-dot" aria-hidden="true"></span> Dismeigh is live on Twitch right now. <a href="https://twitch.tv/dismeigh" target="_blank" rel="noopener noreferrer">Watch now</a></p>';
      if (nav) nav.prepend(live); else { live.classList.add('is-loose'); document.body.prepend(live); }
      const sync = on => {
        live.hidden = !on;
        nav?.classList.toggle('is-live-now', on);
        if (nav) nav.classList.toggle('has-banner', on || !!nav.querySelector('.site-banner:not(.is-live)'));
      };
      addEventListener('dismeigh:live', e => sync(e.detail));
      sync(!!window.dismeighLive);
    }
    // Birthday (April 12) and Twitch anniversary (June 10): a strip across every page for the day, closable
    {
      const day = document.documentElement.dataset.season;
      if ((day === 'birthday' || day === 'anniversary') && !/^\/(dashboard|overlay)/.test(location.pathname)) {
        const key = `dm-party-${day}-${new Date().getFullYear()}`;
        let shut = false; try { shut = localStorage.getItem(key) === '1'; } catch {}
        if (!shut) {
          const yrs = Number(document.documentElement.dataset.streamYears || 1);
          const strip = document.createElement('div');
          strip.className = 'site-banner is-party'; strip.setAttribute('role', 'note');
          strip.innerHTML = day === 'birthday'
            ? '<p>It\u2019s Dismeigh\u2019s birthday! Come hang out and celebrate on stream. <a href="https://twitch.tv/dismeigh" target="_blank" rel="noopener noreferrer">Say happy birthday</a></p><button type="button" aria-label="Close">&times;</button>'
            : `<p>${yrs} year${yrs === 1 ? '' : 's'} of Dismeigh on Twitch! Thanks for being part of the crew. <a href="/rewind/">See the Rewind</a></p><button type="button" aria-label="Close">&times;</button>`;
          const nav = document.querySelector('.site-nav');
          if (nav) { nav.prepend(strip); nav.classList.add('has-banner'); } else { strip.classList.add('is-loose'); document.body.prepend(strip); }
          strip.querySelector('button').addEventListener('click', () => {
            strip.remove(); try { localStorage.setItem(key, '1'); } catch {}
            if (nav) nav.classList.toggle('has-banner', !!nav.querySelector('.site-banner:not([hidden])'));
          });
        }
      }
    }
    // Banner across the top of every page, until it ends or the visitor closes it
    const b = s.banner;
    let closed = null; try { closed = localStorage.getItem('dm-banner-closed'); } catch {}
    if (!b || !b.text || String(b.id) === closed || document.querySelector('.site-banner:not(.is-live):not(.is-party)')) return;
    const safeLink = typeof b.link === 'string' && (/^https:\/\//.test(b.link) || /^\/(?!\/)/.test(b.link)) ? b.link : '';
    const bar = document.createElement('div');
    bar.className = 'site-banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Announcement');
    bar.innerHTML = `<p>${esc(b.text)}${safeLink ? ` <a href="${esc(safeLink)}"${/^https:/.test(safeLink) ? ' target="_blank" rel="noopener noreferrer"' : ''}>More</a>` : ''}</p><button type="button" aria-label="Close announcement">&times;</button>`;
    bar.querySelector('button').addEventListener('click', () => { bar.remove(); const n = document.querySelector('.site-nav'); n?.classList.toggle('has-banner', !!n.querySelector('.site-banner.is-live:not([hidden])')); try { localStorage.setItem('dm-banner-closed', String(b.id)); } catch {} });
    // Sits inside the sticky top bar so it stays on screen while scrolling (and below the phone's status bar)
    const nav = document.querySelector('.site-nav');
    if (nav) { nav.classList.add('has-banner'); nav.prepend(bar); } else { bar.classList.add('is-loose'); document.body.prepend(bar); }
  }).catch(() => {});
})();

// "Refuel the ship": any [data-kofi-tip] link opens Ko-fi's own tip panel in a window over the page.
// The payment happens entirely on Ko-fi (inside their frame); if anything fails, the link just opens Ko-fi normally.
(() => {
  const URL_ = 'https://ko-fi.com/dismeigh/?hidefeed=true&widget=true&embed=true&preview=true';
  let dlg = null;
  const build = () => {
    dlg = document.createElement('dialog');
    dlg.className = 'tip-dialog';
    dlg.setAttribute('aria-labelledby', 'tip-title');
    dlg.innerHTML = `<div class="tip-head"><div><p class="tip-kicker">Tip on Ko-fi</p><h2 id="tip-title">Refuel the ship</h2></div>
      <button type="button" class="tip-close" aria-label="Close">&times;</button></div>
      <p class="tip-copy">Every tip keeps the streams, the site and the Sojourn ST running. Thank you, space cowboy.</p>
      <div class="tip-frame"><p class="tip-loading">Loading Ko-fi&hellip;</p><iframe title="Tip Dismeigh on Ko-fi" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"></iframe></div>
      <p class="tip-alt"><a href="https://ko-fi.com/dismeigh" target="_blank" rel="noopener noreferrer">Open Ko-fi in a new tab instead</a></p>`;
    document.body.append(dlg);
    const close = () => dlg.close();
    dlg.querySelector('.tip-close').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.querySelector('.tip-alt a').addEventListener('click', close);
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-kofi-tip]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || typeof HTMLDialogElement !== 'function') return;
    e.preventDefault();
    try {
      if (!dlg) build();
      const f = dlg.querySelector('iframe');
      if (!f.src) { f.addEventListener('load', () => dlg.querySelector('.tip-loading')?.remove(), { once: true }); f.src = URL_; }
      dlg.showModal();
    } catch { window.open(a.href, '_blank', 'noopener'); }
  });
})();
