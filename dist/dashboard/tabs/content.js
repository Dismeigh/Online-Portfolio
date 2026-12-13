// Dashboard: the Content tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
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
    flash($('content-msg'), kept < sent ? `Saved. ${sent - kept} entr${sent - kept === 1 ? 'y was' : 'ies were'} skipped (something was missing or not valid${kind === 'captions' ? ', like an end time before the start time' : ''}).` : kind === 'gear' && !$('gear-on').checked ? 'Saved. Captain\u2019s Quarters is still hidden: tick the box above when you\u2019re ready.' : 'Saved. It’s live on the site now.');
  });
  $('gear-on').addEventListener('change', async e => {
    const on = e.target.checked;

    const { status, data } = await api('site', { what: 'gear', on });
    if (status !== 200) { e.target.checked = !on; return flash($('gear-msg'), data.error || 'Couldn\u2019t save.'); }
    flash($('gear-msg'), on ? (items.length ? 'On. Captain\u2019s Quarters and its menu links show for visitors within a few minutes.' : 'On, but it stays hidden until you add at least one item and save.') : 'Off. Visitors get \u201cpage not found\u201d now.');
  });

  // ---------- Transmissions (lib/transmissions.js) ----------
  let trm = null;
  const trmDay = t => (t ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t) : '');
  function trmDraw(d) {
    trm = d;
    if (!$('trm-cat').options.length) $('trm-cat').innerHTML = Object.entries(d.categories).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    $('trm-chip-t').textContent = d.live ? 'Live' : 'Hidden: nothing published yet';
    $('trm-chip').className = `dash-chip ${d.live ? 'dash-chip-ok' : ''}`;
    $('trm-list').innerHTML = d.posts.length ? d.posts.map(p => `<li class="dash-row${p.published ? '' : ' is-dim'}"><div class="dash-row-main">
        <b>${esc(p.title)}</b>
        <span class="dash-meta">${p.published ? (p.scheduled ? `Scheduled for ${esc(new Date(p.date).toLocaleDateString())}` : `Published ${esc(new Date(p.date).toLocaleDateString())}`) : 'Draft'} · ${esc(d.categories[p.category] || '')} · ${p.minutes} min read${p.cover ? ' · cover' : ''} · /transmissions/${esc(p.slug)}/</span></div>
        <div class="dash-row-actions">
          <button type="button" class="dash-btn dash-small" data-trm="edit" data-id="${p.id}">Edit</button>
          <a class="dash-btn dash-small" href="/transmissions/post/?preview=1&amp;slug=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">Preview</a>
          <button type="button" class="dash-btn dash-small" data-trm="${p.published ? 'unpublish' : 'publish'}" data-id="${p.id}">${p.published ? 'Unpublish' : 'Publish'}</button>
          <button type="button" class="dash-btn dash-small dash-danger" data-trm="delete" data-id="${p.id}">Delete</button>
        </div></li>`).join('') : '<li class="dash-empty">No posts yet. Write the first one; it stays a draft until you publish it.</li>';
    const open = Number($('trm-id').value); if (open) trmCover(d.posts.find(x => x.id === open));
    if (!d.uploads) { $('trm-upload').disabled = true; $('trm-file').disabled = true; }
  }
  function trmCover(p) {
    $('trm-cover').hidden = !p;
    if (!p) return;
    $('trm-cover-now').innerHTML = p.cover ? `<img class="jy-thumb" src="${esc(p.cover.src)}" alt=""> <span class="dash-meta">${esc(p.cover.alt || 'No description yet')}</span>` : '<p class="dash-meta">No cover yet.</p>';
    $('trm-cover-rm').hidden = !p.cover;
    $('trm-preview').hidden = false; $('trm-preview').href = `/transmissions/post/?preview=1&slug=${encodeURIComponent(p.slug)}`;
  }
  const trmLoad = () => api('transmissions').then(r => { if (r.status === 200) trmDraw(r.data); }).catch(() => {});
  const trmCount = () => { const w = ($('trm-body').value.match(/[A-Za-z0-9\u2019']+/g) || []).length; $('trm-count').textContent = `${w} word${w === 1 ? '' : 's'} \u00b7 about ${Math.max(1, Math.ceil(w / 200))} min read`; };
  $('trm-body').addEventListener('input', trmCount);
  function trmOpen(p) {
    $('trm-form').hidden = false; $('trm-form-h').textContent = p ? `Edit: ${p.title}` : 'New post';
    $('trm-id').value = p ? p.id : '';
    $('trm-title').value = p?.title || ''; $('trm-slug').value = p?.slug || ''; $('trm-cat').value = p?.category || 'log';
    $('trm-summary').value = p?.summary || ''; $('trm-body').value = p?.body || ''; $('trm-published').checked = !!p?.published;
    $('trm-publishon').value = p?.scheduled ? trmDay(p.date) : '';
    $('trm-preview').hidden = !p; trmCover(p || null); trmCount(); $('trm-title').focus();
  }
  $('trm-new').addEventListener('click', () => trmOpen(null));
  $('trm-cancel').addEventListener('click', () => { $('trm-form').hidden = true; $('trm-id').value = ''; });
  $('trm-form').addEventListener('submit', async e => {
    e.preventDefault();
    const body = { action: 'save', id: Number($('trm-id').value) || 0, title: $('trm-title').value, slug: $('trm-slug').value.trim(), category: $('trm-cat').value,
      summary: $('trm-summary').value, body: $('trm-body').value, published: $('trm-published').checked, publishOn: $('trm-publishon').value };
    const { data } = await api('transmissions', body);
    if (data.error) return flash($('trm-msg'), data.error);
    $('trm-id').value = data.id; $('trm-slug').value = data.slug; trmDraw(data); $('trm-form-h').textContent = `Edit: ${body.title}`;
    const p = data.posts.find(x => x.id === data.id);
    flash($('trm-msg'), !body.published ? 'Saved as a draft. Only you can see it (use Preview).' : p?.scheduled ? 'Saved. It goes out on the day you picked.' : 'Published. It\u2019s live, and on The Signal.');
  });
  $('trm-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-trm]'); if (!b) return;
    const id = Number(b.dataset.id), p = trm.posts.find(x => x.id === id);
    if (b.dataset.trm === 'edit') return trmOpen(p);
    if (b.dataset.trm === 'delete' && !confirm(`Delete "${p?.title}" and its cover? This can\u2019t be undone.`)) return;
    const { data } = await api('transmissions', { action: b.dataset.trm, id });
    if (data.error) return flash($('trm-msg'), data.error);
    if (b.dataset.trm === 'delete' && Number($('trm-id').value) === id) { $('trm-form').hidden = true; $('trm-id').value = ''; }
    trmDraw(data);
  });
  $('trm-upload').addEventListener('click', async () => {
    const id = Number($('trm-id').value), f = $('trm-file').files[0];
    if (!id) return flash($('trm-msg'), 'Save the post first.');
    if (!f) return flash($('trm-msg'), 'Pick a picture first.');
    $('trm-msg').textContent = 'Cleaning and uploading\u2026';
    try {
      const { b, w, h } = await cleanPhoto(f);
      const r = await fetch(`/api/admin/transmissions?id=${id}&w=${w}&h=${h}&alt=${encodeURIComponent($('trm-alt').value.trim())}`, { method: 'POST', headers: { 'Content-Type': b.type }, body: b, credentials: 'same-origin' });
      if (r.status === 401) { location.reload(); return; }
      const d = await r.json().catch(() => ({}));
      if (d.error) { $('trm-msg').textContent = d.error; return; }
      $('trm-file').value = ''; $('trm-alt').value = ''; trmDraw(d); flash($('trm-msg'), 'Cover added.');
    } catch { $('trm-msg').textContent = 'Couldn\u2019t read that picture. Try a JPG or PNG.'; }
  });
  $('trm-cover-rm').addEventListener('click', async () => {
    if (!confirm('Remove the cover picture?')) return;
    const { data } = await api('transmissions', { action: 'coverRemove', id: Number($('trm-id').value) });
    if (data.error) return flash($('trm-msg'), data.error); trmDraw(data);
  });

  // ---------- The Journey So Far (lib/journey.js) ----------
  let jy = null;
  const jyNum = n => String(n).padStart(3, '0');
  function jyDraw(d) {
    jy = d;
    if (!$('jy-cat').options.length) $('jy-cat').innerHTML = Object.entries(d.categories).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (!$('jy-pages').children.length) $('jy-pages').innerHTML = Object.entries(d.pages).map(([k, v]) => `<label class="dash-check"><input type="checkbox" value="${esc(k)}"> ${esc(v)}</label>`).join('');
    $('jy-list').innerHTML = d.items.length ? d.items.map((it, i) => `<li class="dash-row"><div class="dash-row-main">
        <b>${it.session ? `Session ${jyNum(it.session)}` : it.scheduled ? 'Scheduled' : 'Draft'} · ${esc(it.title)}</b>
        <span class="dash-meta">${esc(it.categoryName)}${it.when ? ` · ${esc(it.when)}` : ''}${it.media.length ? ` · ${it.media.length} picture${it.media.length > 1 ? 's' : ''}` : ''}${it.featured ? ' · featured' : ''}${it.published ? (it.scheduled ? ` · scheduled for ${new Date(it.publishAt).toLocaleDateString()}` : '') : ' · not published'}</span></div>
        <div class="dash-row-actions">
          <button type="button" class="dash-btn dash-small" data-jy="up" data-id="${it.id}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(it.title)} earlier">Up</button>
          <button type="button" class="dash-btn dash-small" data-jy="down" data-id="${it.id}" ${i === d.items.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(it.title)} later">Down</button>
          <button type="button" class="dash-btn dash-small" data-jy="edit" data-id="${it.id}">Edit</button>
          <button type="button" class="dash-btn dash-small" data-jy="${it.published ? 'unpublish' : 'publish'}" data-id="${it.id}">${it.published ? 'Unpublish' : 'Publish'}</button>
          <button type="button" class="dash-btn dash-small" data-jy="${it.featured ? 'unfeature' : 'feature'}" data-id="${it.id}">${it.featured ? 'Unfeature' : 'Feature'}</button>
          <button type="button" class="dash-btn dash-small dash-danger" data-jy="delete" data-id="${it.id}">Delete</button>
        </div></li>`).join('') : '<li class="dash-empty">No milestones yet. Add the first one: where it all began.</li>';
    const n = d.next || {}; $('jy-next-on').checked = n.on !== false; $('jy-next-title').value = n.title || ''; $('jy-next-text').value = n.text || '';
    const open = Number($('jy-id').value); if (open) jyMedia(d.items.find(x => x.id === open));
    if (!d.uploads) { $('jy-upload').disabled = true; $('jy-file').disabled = true; }
  }
  function jyMedia(it) {
    $('jy-media').hidden = !it;
    if (!it) return;
    $('jy-media-list').innerHTML = it.media.length ? it.media.map((m, i) => `<li class="dash-row"><img class="jy-thumb" src="${esc(m.src)}" alt="">
      <div class="dash-row-main"><label class="dash-sr" for="jy-alt-${m.id}">Description</label><input id="jy-alt-${m.id}" data-jyalt="${m.id}" maxlength="140" value="${esc(m.alt)}" placeholder="What's in it"></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-jym="mediaUp" data-m="${m.id}" ${i === 0 ? 'disabled' : ''}>Make it earlier</button><button type="button" class="dash-btn dash-small dash-danger" data-jym="mediaRemove" data-m="${m.id}">Remove</button></div></li>`).join('')
      : '<li class="dash-empty">No pictures yet.</li>';
  }
  const jyLoad = () => api('journey').then(r => { if (r.status === 200) jyDraw(r.data); }).catch(() => {});
  function jyOpen(it) {
    $('jy-form').hidden = false; $('jy-form-h').textContent = it ? `Edit: ${it.title}` : 'New milestone';
    $('jy-id').value = it ? it.id : '';
    $('jy-title').value = it?.title || ''; $('jy-subtitle').value = it?.subtitle || ''; $('jy-publishon').value = it?.publishAt ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(it.publishAt) : ''; $('jy-when').value = it?.when || ''; $('jy-sortdate').value = it?.sortDate || '';
    $('jy-cat').value = it?.category || 'personal'; $('jy-summary').value = it?.summary || ''; $('jy-story').value = it?.story || '';
    $('jy-video').value = it?.video || ''; $('jy-audio').value = it?.audio || '';
    const ls = it?.links || []; $('jy-l1l').value = ls[0]?.label || ''; $('jy-l1u').value = ls[0]?.url || ''; $('jy-l2l').value = ls[1]?.label || ''; $('jy-l2u').value = ls[1]?.url || '';
    const pg = new Set((it?.pages || []).map(p => p.href)); $('jy-pages').querySelectorAll('input').forEach(c => { c.checked = pg.has(c.value); });
    $('jy-featured').checked = !!it?.featured; $('jy-published').checked = !!it?.published;
    jyMedia(it || null); $('jy-title').focus();
  }
  $('jy-new').addEventListener('click', () => jyOpen(null));
  $('jy-cancel').addEventListener('click', () => { $('jy-form').hidden = true; $('jy-id').value = ''; });
  $('jy-sort').addEventListener('click', async () => {
    if (!confirm('Put every milestone that has a "date for ordering" in date order? Undated ones go after them, in their current order.')) return;
    const { data } = await api('journey', { action: 'sortByDate' }); if (data.error) return flash($('jy-msg'), data.error); jyDraw(data); flash($('jy-msg'), 'Sorted.');
  });
  $('jy-form').addEventListener('submit', async e => {
    e.preventDefault();
    const body = { action: 'save', id: Number($('jy-id').value) || 0, title: $('jy-title').value, subtitle: $('jy-subtitle').value, publishOn: $('jy-publishon').value, when: $('jy-when').value, sortDate: $('jy-sortdate').value, category: $('jy-cat').value,
      summary: $('jy-summary').value, story: $('jy-story').value, video: $('jy-video').value.trim(), audio: $('jy-audio').value.trim(),
      links: [[$('jy-l1l').value, $('jy-l1u').value], [$('jy-l2l').value, $('jy-l2u').value]].filter(([, u]) => u.trim()).map(([label, url]) => ({ label, url: url.trim() })),
      pages: [...$('jy-pages').querySelectorAll('input:checked')].map(c => c.value), featured: $('jy-featured').checked, published: $('jy-published').checked };
    const { data } = await api('journey', body);
    if (data.error) return flash($('jy-msg'), data.error);
    $('jy-id').value = data.id; jyDraw(data); $('jy-form-h').textContent = `Edit: ${body.title}`;
    flash($('jy-msg'), body.published ? 'Saved. It’s on the Journey page.' : 'Saved as a draft. Publish it when it’s ready.');
  });
  $('jy-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-jy]'); if (!b) return;
    const id = Number(b.dataset.id), it = jy.items.find(x => x.id === id);
    if (b.dataset.jy === 'edit') return jyOpen(it);
    if (b.dataset.jy === 'delete' && !confirm(`Delete "${it?.title}" and its pictures? This can’t be undone.`)) return;
    if (b.dataset.jy === 'feature' && jy.items.filter(x => x.featured && x.published).length >= 3) flash($('jy-msg'), 'The home page shows the 3 newest featured ones.');
    const { data } = await api('journey', { action: b.dataset.jy, id });
    if (data.error) return flash($('jy-msg'), data.error);
    if (b.dataset.jy === 'delete' && Number($('jy-id').value) === id) { $('jy-form').hidden = true; $('jy-id').value = ''; }
    jyDraw(data);
  });
  $('jy-upload').addEventListener('click', async () => {
    const item = Number($('jy-id').value), f = $('jy-file').files[0];
    if (!item) return flash($('jy-msg'), 'Save the milestone first.');
    if (!f) return flash($('jy-msg'), 'Pick a picture first.');
    $('jy-msg').textContent = 'Cleaning and uploading…';
    try {
      const { b, w, h } = await cleanPhoto(f);
      const r = await fetch(`/api/admin/journey?item=${item}&w=${w}&h=${h}&alt=${encodeURIComponent($('jy-alt').value.trim())}`, { method: 'POST', headers: { 'Content-Type': b.type }, body: b, credentials: 'same-origin' });
      if (r.status === 401) { location.reload(); return; }
      const d = await r.json().catch(() => ({}));
      if (d.error) { $('jy-msg').textContent = d.error; return; }
      $('jy-file').value = ''; $('jy-alt').value = ''; jyDraw(d); flash($('jy-msg'), 'Picture added.');
    } catch { $('jy-msg').textContent = 'Couldn’t read that picture. Try a JPG or PNG.'; }
  });
  $('jy-media-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-jym]'); if (!b) return;
    if (b.dataset.jym === 'mediaRemove' && !confirm('Remove this picture?')) return;
    const { data } = await api('journey', { action: b.dataset.jym, id: Number($('jy-id').value), media: Number(b.dataset.m) });
    if (data.error) return flash($('jy-msg'), data.error); jyDraw(data);
  });
  $('jy-media-list').addEventListener('change', async e => {
    const inp = e.target.closest('[data-jyalt]'); if (!inp) return;
    const { data } = await api('journey', { action: 'mediaAlt', id: Number($('jy-id').value), media: Number(inp.dataset.jyalt), alt: inp.value });
    flash($('jy-msg'), data.error || 'Description saved.');
  });
  $('jy-next-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('journey', { action: 'next', on: $('jy-next-on').checked, title: $('jy-next-title').value, text: $('jy-next-text').value });
    if (data.error) return flash($('jy-msg'), data.error); jyDraw(data); flash($('jy-msg'), 'Saved.');
  });

  // ---------- Intro trailer (lib/trailer.js) ----------
  function tlDraw(d) {
    const t = d.trailer;
    $('tl-chip-t').textContent = t.on ? 'Showing' : t.ready ? 'Ready, off' : 'Hidden: no video yet';
    $('tl-chip').className = `dash-chip ${t.on ? 'dash-chip-ok' : ''}`;
    $('tl-youtube').value = t.youtube || ''; $('tl-title').value = t.title || ''; $('tl-desc').value = t.description || ''; $('tl-place').value = t.placement || 'top';
    $('tl-captions').value = t.captions || ''; $('tl-transcript').value = t.transcript || ''; $('tl-on').checked = !!t.on;
    $('tl-rm-video').hidden = !t.hasUpload; $('tl-rm-poster').hidden = !t.hasPoster;
    const pv = $('tl-preview');
    pv.innerHTML = t.video ? `<video controls preload="metadata" ${t.poster ? `poster="${esc(t.poster)}"` : ''} src="${esc(t.video)}"></video>` : t.poster ? `<img src="${esc(t.poster)}" alt="Trailer poster">` : '';
    pv.hidden = !pv.innerHTML;
    if (!d.uploads) { $('tl-upload').querySelector('button[type=submit]').disabled = true; $('tl-msg').textContent = 'Uploads need the file storage (R2) switched on. A YouTube link still works.'; }
  }
  const tlLoad = () => api('trailer').then(r => { if (r.status === 200) tlDraw(r.data); }).catch(() => {});
  $('tl-vtt').addEventListener('change', async e => { const f = e.target.files[0]; if (f) { $('tl-captions').value = (await f.text()).slice(0, 60000); flash($('tl-msg'), 'Captions loaded. Press Save to keep them.'); } });
  $('tl-form').addEventListener('submit', async e => {
    e.preventDefault();
    const { data } = await api('trailer', { action: 'save', youtube: $('tl-youtube').value.trim(), title: $('tl-title').value, description: $('tl-desc').value, placement: $('tl-place').value,
      captions: $('tl-captions').value, transcript: $('tl-transcript').value, on: $('tl-on').checked });
    if (data.error) return flash($('tl-msg'), data.error);
    tlDraw(data); flash($('tl-msg'), data.trailer.on ? 'Saved. It shows on the home page within a minute.' : 'Saved. It stays hidden until you switch it on.');
  });
  $('tl-upload').addEventListener('submit', async e => {
    e.preventDefault();
    const v = $('tl-video').files[0], p = $('tl-poster').files[0];
    if (!v && !p) return flash($('tl-msg'), 'Pick a video or a poster first.');
    const fd = new FormData();
    if (v) fd.append('video', v);
    if (p) { try { const { b } = await cleanPhoto(p); fd.append('poster', b, 'poster'); } catch { return flash($('tl-msg'), 'Couldn’t read that poster. Try a JPG or PNG.'); } }
    const bar = $('tl-bar'); bar.hidden = false; bar.firstElementChild.style.width = '0%'; $('tl-msg').textContent = 'Uploading…';
    const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/admin/trailer'); xhr.withCredentials = true;
    xhr.upload.onprogress = ev => { if (ev.lengthComputable) bar.firstElementChild.style.width = `${Math.round(ev.loaded / ev.total * 100)}%`; };
    xhr.onload = () => {
      bar.hidden = true;
      if (xhr.status === 401) { location.reload(); return; }
      let d = {}; try { d = JSON.parse(xhr.responseText); } catch {}
      if (d.error) { $('tl-msg').textContent = d.error; return; }
      $('tl-upload').reset(); tlDraw(d); flash($('tl-msg'), 'Uploaded. Check it in the preview, then switch it on when you’re happy.');
    };
    xhr.onerror = () => { bar.hidden = true; $('tl-msg').textContent = 'Upload failed. Check your connection and try again.'; };
    xhr.send(fd);
  });
  for (const what of ['video', 'poster']) $(`tl-rm-${what}`).addEventListener('click', async () => {
    if (!confirm(`Remove the trailer ${what}?${what === 'video' ? ' If there’s no YouTube link, the trailer hides again.' : ''}`)) return;
    const { data } = await api('trailer', { action: 'remove', what }); if (data.error) return flash($('tl-msg'), data.error); tlDraw(data); flash($('tl-msg'), 'Removed.');
  });

  // ---------- The Signal (lib/signal.js) ----------
  function sgnDraw(d) {
    const st = d.settings;
    $('sgn-sources').innerHTML = Object.entries(d.sources).map(([k, v]) => `<label class="dash-check"><input type="checkbox" data-src="${esc(k)}" ${st.sources[k] ? 'checked' : ''}> ${esc(v)}</label>`).join('');
    $('sgn-cats').innerHTML = Object.entries(d.categories).map(([k, v]) => `<label class="dash-check"><input type="checkbox" data-hcat="${esc(k)}" ${st.hideCats.includes(k) ? 'checked' : ''}> ${esc(v)}</label>`).join('');
    $('sgn-home').value = String(st.home);
    const tag = it => it.hidden ? 'hidden' : it.state === 'draft' ? 'draft' : it.state === 'scheduled' ? 'scheduled' : '';
    $('sgn-list').innerHTML = d.items.length ? d.items.map(it => `<li class="dash-row${it.hidden || it.state !== 'published' ? ' is-dim' : ''}"><div class="dash-row-main">
        <b>${esc(it.title)}</b><span class="dash-meta">${esc(it.catName)} · ${new Date(it.date).toLocaleDateString()} · ${it.source === 'auto' ? 'automatic' : 'your post'}${it.pinned ? ' · pinned' : ''}${tag(it) ? ` · <strong>${tag(it)}</strong>` : ''}</span></div>
        ${it.source === 'auto' ? `<div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-sgn="${it.hidden ? 'unhide' : 'hide'}" data-id="${esc(it.id)}">${it.hidden ? 'Show' : 'Hide'}</button></div>` : ''}</li>`).join('')
      : '<li class="dash-empty">Nothing yet. Write a What’s new post, or wait for a stream or video.</li>';
  }
  const sgnLoad = () => api('signal').then(r => { if (r.status === 200) sgnDraw(r.data); }).catch(() => {});
  $('sgn-form').addEventListener('submit', async e => {
    e.preventDefault();
    const sources = Object.fromEntries([...$('sgn-sources').querySelectorAll('[data-src]')].map(c => [c.dataset.src, c.checked]));
    const hideCats = [...$('sgn-cats').querySelectorAll('[data-hcat]:checked')].map(c => c.dataset.hcat);
    const { data } = await api('signal', { action: 'settings', sources, hideCats, home: Number($('sgn-home').value) });
    if (data.error) return flash($('sgn-msg'), data.error); sgnDraw(data); flash($('sgn-msg'), 'Saved. Visitors see it within 5 minutes.');
  });
  $('sgn-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-sgn]'); if (!b) return;
    const { data } = await api('signal', { action: b.dataset.sgn, id: b.dataset.id }); if (data.error) return flash($('sgn-msg'), data.error); sgnDraw(data);
  });
  $('sgn-write').addEventListener('click', () => { document.querySelector('[data-content="updates"]')?.click(); $('content-body')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  loaders.content = () => { if (!$('content-body').children.length) loadContent(kind); trmLoad(); jyLoad(); tlLoad(); sgnLoad(); loadEvent(); loadClips(); loadVotes(); loadTot(); loadDp().then(() => { loadLetters(); loadDpp(); loadDpComic(); }); loadRecs(); loadWords(); loadGames(); loadCx(); loadSug(); };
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
  const totLink = id => `https://denizen-dismeigh.com/vote/${id ? `?q=${id}` : ''}`;
  const etFmt = t => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(':00', '');
  const nightName = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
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
  $('cl-reload').addEventListener('click', loadClips);
  $('cl-count').addEventListener('change', () => { clips.count = Number($('cl-count').value); clipsDirty(); });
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
