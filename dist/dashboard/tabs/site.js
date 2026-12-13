// Dashboard: the Site tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  // ---------- Banner and looks ----------
  const toLocal = ms => { if (!ms) return ''; const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const fromLocal = v => (v ? new Date(v).getTime() : null);
  // Collab nights: weekdays you're open, plus nights marked taken (same rules as the press kit page)
  const CO_DAYS = [['MO', 'Mon'], ['TU', 'Tue'], ['WE', 'Wed'], ['TH', 'Thu'], ['FR', 'Fri'], ['SA', 'Sat'], ['SU', 'Sun']];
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

  // ---------- Automations (lib/automations.js) ----------
  let auB = null, auEditing = 0;
  const auTrigText = t => { const k = auB.triggers[t.type]; if (!k) return t.type;
    if (t.type === 'game') return `I switch to ${t.game}`; if (t.type === 'reward') return t.reward ? `Someone redeems “${t.reward}”` : k.name;
    if (t.type === 'follows') return `Follows today reach ${t.min}`;
    if (t.type === 'before') return `${t.min >= 60 && t.min % 60 === 0 ? `${t.min / 60} hour${t.min === 60 ? '' : 's'}` : `${t.min} minutes`} before a scheduled stream`;
    if (t.type === 'late') return `Not live ${t.min} minutes after my start time`; if (['raid', 'cheer'].includes(t.type) && t.min) return `${k.name} (${t.min}+ ${t.type === 'raid' ? 'viewers' : 'bits'})`; return k.name; };
  const auActText = a => { const k = auB.actions[a.type]; let x = k ? k.name : a.type;
    if (a.text) x += `: “${a.text}”`; if (a.mode) x += `: ${a.mode}`; if (a.lateby) x += `: ${a.lateby} minutes`; if (a.minutes) x += ` for ${a.minutes >= 60 ? `${Math.round(a.minutes / 60 * 10) / 10} h` : `${a.minutes} min`}`; return x; };
  function auStepRow(a = {}) {
    const opts = Object.entries(auB.actions).map(([k, v]) => `<option value="${k}"${a.type === k ? ' selected' : ''}>${esc(v.name)}</option>`).join('');
    const seasons = ['auto', 'off', ...(auB.seasons || [])].map(m => `<option value="${esc(m)}"${a.mode === m ? ' selected' : ''}>${esc(m === 'auto' ? 'Automatic (by date)' : m === 'off' ? 'No holiday looks' : m)}</option>`).join('');
    return `<fieldset class="au-step"><legend>Then</legend><select class="au-type" aria-label="What to do">${opts}</select>
      <div data-au="text"><label>Text</label><input class="au-text" maxlength="400" value="${esc(a.text || '')}"></div>
      <div data-au="link"><label>Link <span>(optional: /page/ or https://...)</span></label><input class="au-link" maxlength="200" value="${esc(a.link || '')}"></div>
      <div data-au="minutes"><label>Keep it up for (minutes, 0 = until changed)</label><input class="au-min" inputmode="numeric" value="${a.minutes || 0}"></div>
      <div data-au="mode"><label>Look</label><select class="au-mode">${seasons}</select></div>
      <div data-au="lateby"><label>How late</label><select class="au-lateby">${[10, 15, 20, 30, 45, 60, 90, 120].map(n => `<option value="${n}"${(a.lateby || 15) === n ? ' selected' : ''}>${n} minutes</option>`).join('')}</select></div>
      <button type="button" class="dash-btn dash-small dash-danger au-rm">Remove step</button></fieldset>`;
  }
  function auShowFields() {
    for (const f of $('aut-steps').querySelectorAll('.au-step')) {
      const fields = auB.actions[f.querySelector('.au-type').value]?.fields || [];
      f.querySelectorAll('[data-au]').forEach(d => { d.hidden = !fields.includes(d.dataset.au); });
      f.querySelector('.au-rm').hidden = $('aut-steps').children.length < 2;
    }
    const t = auB.triggers[$('aut-trig').value] || {};
    $('aut-param-wrap').hidden = !t.param;
    $('aut-param-l').textContent = { game: 'Game (part of the name is enough)', reward: 'Reward name (part is enough; blank = any)', min: { follows: 'Number of follows', raid: 'At least this many raiders (0 = any)', cheer: 'At least this many bits (0 = any)', before: 'Minutes before the start (like 30)', late: 'Minutes after the start (like 10)' }[$('aut-trig').value] || '' }[t.param] || '';
    $('aut-param').inputMode = t.param === 'min' ? 'numeric' : 'text';
    $('aut-words').textContent = t.words?.length ? `In any text you can use ${t.words.map(w => `{${w}}`).join(', ')} and it gets filled in.` : '';
  }
  function auReset(rule) {
    auEditing = rule?.id || 0;
    $('aut-name').value = rule?.name || ''; $('aut-trig').value = rule?.trigger.type || 'live';
    $('aut-param').value = rule ? (rule.trigger.game ?? rule.trigger.reward ?? (rule.trigger.min ?? '')) : '';
    $('aut-steps').innerHTML = (rule?.actions || [{}]).map(auStepRow).join('');
    $('aut-edit-sum').textContent = rule ? `Editing: ${rule.name || auTrigText(rule.trigger)}` : 'Make your own';
    $('aut-cancel').hidden = !rule; auShowFields();
  }
  function drawAuto(d) {
    auB = d; const on = d.rules.filter(r => r.on).length;
    $('aut-count').textContent = d.rules.length ? `${on} on` : 'None yet'; $('aut-chip').className = `dash-chip ${on ? 'dash-chip-ok' : ''}`;
    const warn = [];
    if (!d.twitch) warn.push('Twitch isn’t connected yet, so only “I go live / offline / switch to a game” and Ko-fi rules can run.');
    if (!d.discord && d.rules.some(r => r.actions.some(a => a.type === 'discord'))) warn.push('A rule posts to Discord, but DISCORD_WEBHOOK_URL isn’t set in Cloudflare yet (Discord: Server settings, Integrations, Webhooks).');
    $('aut-warn').hidden = !warn.length; $('aut-warn').textContent = warn.join(' ');
    if (!$('aut-trig').options.length) { $('aut-trig').innerHTML = Object.entries(d.triggers).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join(''); auReset(); }
    $('aut-starters').innerHTML = d.starters.map((x, i) => `<button type="button" class="dash-btn dash-small" data-au-start="${i}">+ ${esc(x.name)}</button>`).join('');
    $('aut-list').innerHTML = d.rules.length ? d.rules.map(r => `<li class="dash-row${r.on ? '' : ' is-off'}"><div class="dash-row-main"><b>${esc(r.name || auTrigText(r.trigger))}</b>
        <p><span class="dash-meta">When</span> ${esc(auTrigText(r.trigger))}</p><p><span class="dash-meta">Do</span> ${r.actions.map(a => esc(auActText(a))).join(' · ')}</p></div>
      <div class="dash-row-actions"><label class="dash-check-line"><input type="checkbox" data-au-on="${r.id}"${r.on ? ' checked' : ''}> <span>On</span></label>
        <button type="button" class="dash-btn dash-small" data-au-try="${r.id}">Try it</button><button type="button" class="dash-btn dash-small" data-au-ed="${r.id}">Edit</button><button type="button" class="dash-btn dash-small dash-danger" data-au-del="${r.id}">Delete</button></div></li>`).join('')
      : '<li class="dash-note">No automations yet. Add a starter above or make your own.</li>';
    $('aut-log').innerHTML = d.log.length ? d.log.map(l => `<li><span class="dash-meta">${esc(new Date(l.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span> ${esc(l.name)} ${l.ok ? '&#10003;' : `<b>had problems:</b> ${esc(l.errors.join(' · '))}`}</li>`).join('') : '<li class="dash-note">Nothing has run yet.</li>';
  }
  async function loadAuto() { const { status, data } = await api('automations'); if (status === 200) drawAuto(data); }
  async function auSend(body, ok) { const { status, data } = await api('automations', body); if (status !== 200) return flash($('aut-msg'), data.error || 'That didn’t work.'); drawAuto(data); flash($('aut-msg'), data.tried || ok); return true; }
  $('aut-trig').addEventListener('change', auShowFields);
  $('aut-steps').addEventListener('change', e => { if (e.target.classList.contains('au-type')) auShowFields(); });
  $('aut-steps').addEventListener('click', e => { if (e.target.classList.contains('au-rm')) { e.target.closest('.au-step').remove(); auShowFields(); } });
  $('aut-add-step').addEventListener('click', () => { if ($('aut-steps').children.length >= 5) return flash($('aut-msg'), 'Five steps at most.'); $('aut-steps').insertAdjacentHTML('beforeend', auStepRow()); auShowFields(); });
  $('aut-cancel').addEventListener('click', () => { auReset(); $('aut-edit').open = false; });
  $('aut-form').addEventListener('submit', async e => {
    e.preventDefault();
    const type = $('aut-trig').value, param = auB.triggers[type]?.param, v = $('aut-param').value.trim();
    const trigger = { type, ...(param === 'game' ? { game: v } : param === 'reward' ? { reward: v } : param === 'min' ? { min: Number(v) || 0 } : {}) };
    const actions = [...$('aut-steps').querySelectorAll('.au-step')].map(f => ({ type: f.querySelector('.au-type').value, text: f.querySelector('.au-text').value, link: f.querySelector('.au-link').value, minutes: Number(f.querySelector('.au-min').value) || 0, mode: f.querySelector('.au-mode').value, lateby: Number(f.querySelector('.au-lateby').value) }));
    if (await auSend({ action: 'save', rule: { id: auEditing || undefined, name: $('aut-name').value, trigger, actions } }, auEditing ? 'Saved your changes.' : 'Automation saved and on.')) { auReset(); $('aut-edit').open = false; }
  });
  $('aut-starters').addEventListener('click', e => { const b = e.target.closest('[data-au-start]'); if (b) auSend({ action: 'starter', n: Number(b.dataset.auStart) }, 'Added. It’s on.'); });
  $('aut-list').addEventListener('change', e => { const c = e.target.closest('[data-au-on]'); if (c) auSend({ action: 'toggle', id: Number(c.dataset.auOn), on: c.checked }, c.checked ? 'Turned on.' : 'Turned off.'); });
  $('aut-list').addEventListener('click', e => {
    const t = e.target.closest('[data-au-try]'), ed = e.target.closest('[data-au-ed]'), del = e.target.closest('[data-au-del]');
    if (t && confirm('Run it once now with test values? It really happens (a banner goes up, a phone alert or Discord post is sent).')) auSend({ action: 'try', id: Number(t.dataset.auTry) }, 'Ran it.');
    if (ed) { const r = auB.rules.find(x => x.id === Number(ed.dataset.auEd)); if (r) { auReset(r); $('aut-edit').open = true; $('aut-edit').scrollIntoView({ block: 'start', behavior: 'smooth' }); } }
    if (del && confirm('Delete this automation?')) auSend({ action: 'delete', id: Number(del.dataset.auDel) }, 'Deleted.');
  });


  // ---------- Footer creator statistic (lib/creatorstat.js) ----------
  function odsDraw(d) {
    const s = d.settings;
    $('ods-on').checked = s.on; $('ods-label').value = s.label || ''; $('ods-start').value = s.start || ''; $('ods-place').value = s.placement || 'all';
    $('ods-kinds').innerHTML = Object.entries(d.kinds).map(([k, name]) => { const p = d.previews[k]; return `<label class="ods-radio"><input type="radio" name="ods-kind" value="${esc(k)}" ${k === s.kind ? 'checked' : ''} ${p?.on ? '' : 'disabled'}> ${esc(name)} <span class="dash-meta">${p?.on ? `${p.value.toLocaleString('en-US')} ${esc(p.label)}${p.note ? ` &middot; ${esc(p.note)}` : ''}` : 'no data yet'}</span></label>`; }).join('');
    const cur = d.previews[s.kind];
    $('ods-preview').innerHTML = s.on && cur?.on ? `<p class="footer-visitor"><span class="odo" aria-hidden="true">${String(cur.value).padStart(5, '0').split('').map(c => `<b>${c}</b>`).join('')}</span> <span>${esc(s.label || cur.label)}</span></p>` : '<p class="dash-meta">Hidden right now.</p>';
    $('ods-visitors').textContent = Number.isInteger(d.visitors) ? `Private: ${d.visitors.toLocaleString('en-US')} visitors counted so far (only you see this).` : '';
  }
  $('ods-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('creatorstat', { on: $('ods-on').checked, kind: document.querySelector('input[name="ods-kind"]:checked')?.value, label: $('ods-label').value, start: $('ods-start').value, placement: $('ods-place').value });
    if (data.error) return flash($('ods-msg'), data.error); odsDraw(data); flash($('ods-msg'), 'Saved. The footer updates within 10 minutes.');
  });
  loaders.site = async () => {
    api('creatorstat').then(r => { if (r.status === 200) odsDraw(r.data); }).catch(() => {});
    loadScheduled(); loadAuto();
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
  $('look-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('site', { what: 'look', mode: $('l-mode').value, until: fromLocal($('l-until').value) });
    flash($('look-msg'), data.error || ($('l-mode').value === 'auto' ? 'Back to automatic.' : 'Saved. Visitors see it on their next page load.')); loaders.site();
  });

  // ---------- Scheduled changes (lib/scheduled.js) ----------
  const schWhen = t => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const schLocal = v => (v ? new Date(v).getTime() : null);  // datetime-local is in this device's time zone
  function schFields() { const k = $('sch-kind').value; document.querySelectorAll('[data-sch]').forEach(d => { d.hidden = !d.dataset.sch.split(' ').includes(k); }); }
  function drawScheduled(d) {
    $('sch-chip').textContent = d.coming.length ? `${d.coming.length} coming up` : 'Nothing scheduled';
    $('sch-list').innerHTML = d.coming.length ? d.coming.map(x => `<li><div><b>${esc(schWhen(x.at))}</b> &middot; ${esc(x.name)}${x.detail ? `: ${esc(x.detail)}` : ''}${x.until ? ` <span class="dash-meta">(until ${esc(schWhen(x.until))})</span>` : ''}</div><button type="button" class="dash-btn dash-small dash-danger" data-sch-cancel="${esc(String(x.id))}">Cancel</button></li>`).join('') : '<li class="dash-note">Nothing scheduled.</li>';
    $('sch-done').innerHTML = d.recent.length ? d.recent.map(x => `<li class="${x.error ? 'is-failed' : ''}"><div><b>${esc(schWhen(x.ranAt))}</b> &middot; ${esc(x.name)}${x.detail ? `: ${esc(x.detail)}` : ''}${x.error ? ` <span class="dash-meta">(didn&rsquo;t work: ${esc(x.error)})</span>` : ''}</div></li>`).join('') : '<li class="dash-note">Nothing yet.</li>';
  }
  async function loadScheduled() {
    if (!$('sch-mode').dataset.filled) { const { data } = await api('site'); if (data?.seasons) { $('sch-mode').insertAdjacentHTML('beforeend', data.seasons.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')); $('sch-mode').dataset.filled = '1'; } }
    const { status, data } = await api('scheduled'); if (status === 200) drawScheduled(data);
  }
  $('sch-kind').addEventListener('change', schFields); schFields();
  $('sch-form').addEventListener('submit', async e => {
    e.preventDefault();
    const kind = $('sch-kind').value, at = schLocal($('sch-at').value);
    if (!at) return flash($('sch-msg'), 'Pick when it should happen.');
    const data = { text: $('sch-text').value, link: $('sch-link').value, note: $('sch-note').value, mode: $('sch-mode').value, until: schLocal($('sch-until').value),
      title: $('sch-title').value, prize: $('sch-prize').value, rules: $('sch-rules').value, endsAt: schLocal($('sch-ends').value) };
    const { status, data: r } = await api('scheduled', { action: 'add', kind, at, data });
    if (status !== 200) return flash($('sch-msg'), r.error || 'Couldn’t schedule that.');
    drawScheduled(r); flash($('sch-msg'), `Scheduled for ${schWhen(at)}.`);
    ['sch-text', 'sch-link', 'sch-note', 'sch-until', 'sch-title', 'sch-prize', 'sch-rules', 'sch-ends', 'sch-at'].forEach(id => { $(id).value = ''; });
  });
  $('sch-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-sch-cancel]'); if (!b) return;
    const { status, data } = await api('scheduled', { action: 'cancel', id: b.dataset.schCancel });
    if (status === 200) { drawScheduled(data); flash($('sch-msg'), 'Cancelled.'); }
  });
