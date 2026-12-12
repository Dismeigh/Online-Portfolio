// Dashboard: the Clients tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  const CO_KEYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const coNights = () => [...document.querySelectorAll('#co-nights input:checked')].map(x => x.value);
  function drawCoTaken() {
    const nights = coNights(), start = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()), days = [];
    for (let i = 1; i <= 21; i++) { const d = new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10); if (nights.includes(CO_KEYS[new Date(`${d}T12:00:00Z`).getUTCDay()])) days.push(d); }
    $('co-taken-wrap').hidden = !days.length;
    $('co-taken').innerHTML = days.map(d => `<button type="button" class="dash-taken-day" data-d="${d}" aria-pressed="${coTaken.has(d)}">${esc(new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }))}<small>${coTaken.has(d) ? 'Taken' : 'Open'}</small></button>`).join('');
  }
  $('co-nights').addEventListener('change', drawCoTaken);
  $('co-taken').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = b.dataset.d; coTaken.has(d) ? coTaken.delete(d) : coTaken.add(d); drawCoTaken(); flash($('co-msg'), 'Tap Save to update the press kit page.'); });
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
  $('cal-prev').addEventListener('click', () => { calMonth.setMonth(calMonth.getMonth() - 1); drawCal(); });
  $('cal-next').addEventListener('click', () => { calMonth.setMonth(calMonth.getMonth() + 1); drawCal(); });
  $('cal-grid').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { calPick = b.dataset.day; drawCal(); } });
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
  $('ex-add').addEventListener('click', async () => {
    const d = await clientAct({ action: 'expAdd', amount: $('ex-amt').value, day: $('ex-day').value, category: $('ex-cat').value, note: $('ex-note').value });
    if (d) { $('ex-amt').value = ''; $('ex-note').value = ''; flash($('ex-msg'), 'Expense added.'); loadIncome(); }
  });
  $('ex-list').addEventListener('click', async e => { const b = e.target.closest('[data-exp-del]'); if (b && confirm('Delete this expense?')) { await clientAct({ action: 'expDelete', id: Number(b.dataset.expDel) }); loadIncome(); } });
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
      <div class="dash-meta">${c.published ? 'On the Work page' : 'Not published'}${c.image ? ' \u00b7 has a picture' : ''}${c.review ? ' \u00b7 with their review' : ''}</div>${c.summary ? `<p>${esc(c.summary)}</p>` : ''}
      ${c.link ? `<p class="dash-meta cs-results">${c.results ? `Measured ${esc(csDay(c.results.measured))}: speed ${c.results.performance ?? '\u2013'}, accessibility ${c.results.accessibility ?? '\u2013'}, SEO ${c.results.seo ?? '\u2013'}${c.results.load ? `, loads in ${esc(c.results.load)} on a phone` : ''}` : 'Not measured yet'}${c.uptime ? ` \u00b7 up at ${c.uptime.up} of ${c.uptime.checks} daily checks` : ''}</p>` : ''}</div>
      <div class="dash-row-actions">${c.link ? `<button type="button" class="dash-btn dash-small" data-cs="measure" data-id="${c.id}">${c.results ? 'Measure again' : 'Measure now'}</button>` : ''}<button type="button" class="dash-btn dash-small${c.published ? '' : ' dash-primary'}" data-cs="publish" data-id="${c.id}" data-on="${c.published ? '0' : '1'}">${c.published ? 'Unpublish' : 'Publish'}</button>
      <button type="button" class="dash-btn dash-small dash-danger" data-cs="delete" data-id="${c.id}">Delete</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No case studies yet. Open a finished job and use &ldquo;Make a case study&rdquo;.</p>';
  }
  const csDay = d => new Date(`${d}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  // Measure a case study's site: Google's free PageSpeed test (phone), run from this browser like the public check-up;
  // if Google is busy here, the site asks Google itself (needs the PAGESPEED_KEY secret)
  async function measureCase(b) {
    const c = caseList.find(x => x.id === Number(b.dataset.id)); if (!c) return;
    b.disabled = true; const label = b.textContent; b.textContent = 'Measuring\u2026 (about 30 seconds)';
    let lighthouse = null;
    try {
      const u = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
      u.searchParams.set('url', c.link); u.searchParams.set('strategy', 'mobile');
      for (const k of ['PERFORMANCE', 'ACCESSIBILITY', 'BEST_PRACTICES', 'SEO']) u.searchParams.append('category', k);
      const r = await fetch(u); if (r.ok) { const lh = (await r.json()).lighthouseResult; lighthouse = { categories: lh.categories, audits: { 'largest-contentful-paint': lh.audits?.['largest-contentful-paint'], 'first-contentful-paint': lh.audits?.['first-contentful-paint'] } }; }
    } catch {}
    const { status, data } = await api('cases', lighthouse ? { action: 'results', id: c.id, lighthouse } : { action: 'measure', id: c.id });
    b.disabled = false; b.textContent = label;
    if (status !== 200) return flash($('csl-msg'), data.error || 'Couldn\u2019t measure it. Try again in a minute.');
    drawCases(data.cases); flash($('csl-msg'), 'Measured. The scores show on its Work page card.');
  }
  const loadCases = async () => { const r = await api('cases'); if (r.status === 200) drawCases(r.data.cases || []); };
  $('csl-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-cs]'); if (!b) return;
    if (b.dataset.cs === 'measure') return measureCase(b);
    if (b.dataset.cs === 'delete' && !confirm('Delete this case study? It comes off the Work page and sits in the trash (Site tab) for 30 days.')) return;
    const { status, data } = await api('cases', { action: b.dataset.cs, id: Number(b.dataset.id), on: b.dataset.on === '1' });
    if (status !== 200) return flash($('csl-msg'), data.error || 'Couldn\u2019t do that.');
    drawCases(data.cases); flash($('csl-msg'), b.dataset.cs === 'publish' ? (b.dataset.on === '1' ? 'It\u2019s on your Work page now.' : 'Taken off the Work page.') : 'Deleted.');
  });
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

  // ---------- Path to full-time (lib/fulltime.js) ----------
  const ftUsd = c => { c = Math.round(c); return (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 && Math.abs(c) < 10000 ? 2 : 0, maximumFractionDigits: c % 100 && Math.abs(c) < 10000 ? 2 : 0 }); };
  const ftNum = v => Math.max(0, Number(String(v ?? '').replace(/[$,\s]/g, '')) || 0);
  const ftMonth = k => new Date(`${k}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  function drawFulltime(d) {
    const s = d.settings;
    if (document.activeElement?.closest('#ft-form') == null) {
      $('ft-target').value = s.target ? s.target : ''; $('ft-subs').value = s.subs || ''; $('ft-subval').value = s.subValue; $('ft-other').value = s.other || ''; $('ft-months').value = String(s.months);
    }
    $('ft-chip-t').textContent = d.target ? `${d.pct}% there` : 'Set a goal'; $('ft-chip').className = `dash-chip ${d.target && d.pct >= 100 ? 'dash-chip-ok' : ''}`;
    const P = d.parts, rows = [['Ko-fi tips', P.tips], ['Ko-fi members', P.memberships], ['Ko-fi shop', P.kofiSales], ['Clients (web, Discord, care plans)', P.clients], [`Twitch subs (${s.subs} × ${ftUsd(s.subValue * 100)})`, P.twitch], ['Other', P.other]].filter(r => r[1]);
    const max = Math.max(1, ...d.trend.map(m => Math.abs(m.takeHome)), d.target || 0);
    if (!d.target) { $('ft-body').innerHTML = '<p class="dash-note">Open <b>Your numbers</b> below and set a monthly take-home goal (what you&rsquo;d need to live on). Everything else is filled in from what the site already records.</p>'; $('ft-set').open = true; return; }
    $('ft-body').innerHTML = `
      <p class="ft-big"><b>${ftUsd(d.takeHome)}</b> a month take-home <span class="dash-meta">of your ${ftUsd(d.target)} goal &middot; average of ${d.window.length === 1 ? 'last month' : `the last ${d.window.length} months`}</span></p>
      <div class="ft-bar" role="img" aria-label="${d.pct}% of the goal"><span style="width:${d.pct}%"></span></div>
      ${d.gap ? `<p class="dash-note">The gap is <b>${ftUsd(d.gap)}</b> a month after tax (${ftUsd(Math.ceil(d.gap / (1 - d.tax / 100)))} before your ${d.tax}% tax set-aside).${d.monthsToGo ? ` At your 6-month pace (+${ftUsd(d.pace)} a month each month), that&rsquo;s about <b>${d.monthsToGo} month${d.monthsToGo === 1 ? '' : 's'}</b> away.` : d.pace < 0 ? ' Lately it&rsquo;s been going down, not up.' : ''}</p>
        <h3 class="dash-h3">Any one of these closes the gap</h3>
        <ul class="dash-list ft-levers">${d.levers.map((l, i) => `<li${i === 0 ? ' class="is-best"' : ''}><b>${l.count.toLocaleString('en-US')} more ${esc(l.count === 1 ? l.one : l.what)}</b> <span class="dash-meta">${ftUsd(l.each)} each, ${esc(l.note)}</span></li>`).join('')}</ul>
        ${d.levers.length > 1 ? `<p class="dash-hint">The top one takes the fewest. Mixing works too: ${[0, 1].map(i => { const l = d.levers[i], n = Math.ceil(l.count / 2); return `${n.toLocaleString('en-US')} ${esc(n === 1 ? l.one : l.what)}`; }).join(' plus ')} also gets you there.</p>` : ''}`
        : '<p class="dash-note"><b>You&rsquo;re there.</b> Your average take-home meets the goal. Keep an eye on the trend below.</p>'}
      <h3 class="dash-h3">Where it comes from <span class="dash-meta">(a month, average)</span></h3>
      <ul class="dash-list ft-parts">${rows.map(([k, v]) => `<li><span>${esc(k)}</span><b>${ftUsd(v)}</b></li>`).join('')}
        <li><span>Costs</span><b>${d.costs ? '&minus;' : ''}${ftUsd(d.costs)}</b></li><li><span>Tax set-aside (${d.tax}%)</span><b>&minus;${ftUsd(Math.max(0, d.profit) * d.tax / 100)}</b></li><li class="ft-total"><span>Take-home</span><b>${ftUsd(d.takeHome)}</b></li></ul>
      <h3 class="dash-h3">Last 6 months</h3>
      <div class="ft-trend"><div class="ft-plot">${d.trend.map(m => `<span class="ft-col" style="height:${Math.max(2, Math.round(Math.max(0, m.takeHome) / max * 100))}%"></span>`).join('')}<i style="bottom:${Math.round(d.target / max * 100)}%"><em>Goal ${esc(ftUsd(d.target))}</em></i></div>
        <div class="ft-labels">${d.trend.map(m => `<small>${esc(ftMonth(m.month))}<br>${esc(ftUsd(m.takeHome))}</small>`).join('')}</div></div>`;
  }
  async function loadFulltime() { const { status, data } = await api('fulltime'); if (status === 200) drawFulltime(data); }
  $('ft-form').addEventListener('submit', async e => {
    e.preventDefault();
    const settings = { target: ftNum($('ft-target').value), subs: Math.round(ftNum($('ft-subs').value)), subValue: ftNum($('ft-subval').value) || 2.5, other: ftNum($('ft-other').value), months: Number($('ft-months').value) };
    const { status, data } = await api('fulltime', { settings });
    if (status !== 200) return flash($('ft-msg'), data.error || 'Couldn’t save that.');
    document.activeElement?.blur(); drawFulltime(data); flash($('ft-msg'), 'Saved.');
  });
  loaders.clients = async () => { const { data } = await api('clients'); drawBoard(data); drawBiz(data); loadSupport(); loadIncome(); loadFulltime(); loadCollabs(); loadDeals(); loadCases(); loadReviews(); loadTerms(); loaders.site(); };   // site: commissions + collab settings live on this tab
  const clientAct = async body => { const { status, data } = await api('clients', body); if (status !== 200) return flash($('jb-msg'), data.error || 'Couldn\u2019t save.'); drawBoard(data); drawBiz(data); return data; };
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
    if (act === 'bill-copy') return copy(`${location.origin}/invoice/?c=${t.dataset.code}`, 'Care invoice link');
    if (act === 'bill-del' && !confirm('Delete this monthly invoice? Its link stops working. (A payment you recorded for it stays.)')) return;
    if (act === 'bill-off' && !confirm('Turn off this invoice link? The old link stops working.')) return;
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
      'care-save': { action: 'jobCare', care: { on: $(`cp-on-${id}`)?.checked, amount: $(`cp-amt-${id}`)?.value, start: $(`cp-start-${id}`)?.value, label: $(`cp-label-${id}`)?.value, payLink: $(`cp-pl-${id}`)?.value, payLabel: $(`cp-pb-${id}`)?.value } },
      'care-now': { action: 'jobCare', billNow: true, care: { on: true, amount: $(`cp-amt-${id}`)?.value, start: $(`cp-start-${id}`)?.value, label: $(`cp-label-${id}`)?.value, payLink: $(`cp-pl-${id}`)?.value, payLabel: $(`cp-pb-${id}`)?.value } },
      'bill-paid': { action: 'billPaid', billId: Number(t.dataset.bid), method: $(`bm-${t.dataset.bid}`)?.value },
      'bill-unpaid': { action: 'billUnpaid', billId: Number(t.dataset.bid) },
      'bill-on': { action: 'billLink', on: true, billId: Number(t.dataset.bid) }, 'bill-off': { action: 'billLink', on: false, billId: Number(t.dataset.bid) },
      'bill-del': { action: 'billDelete', billId: Number(t.dataset.bid) },
      renewals: { action: 'jobRenewals', text: $(`rn-${id}`)?.value },
    }[act];
    if (!body) return;
    const d = await clientAct({ id, ...body });
    if (d && (act === 'pay-add' || act === 'pay-del' || act === 'bill-paid' || act === 'bill-unpaid')) loadIncome();
    if (d) flash($('jb-msg'), { 'ag-save': 'Agreement saved. Tap Copy signing link to send it.', 'ref-on': 'Referral link made. Tap Copy to send it.', 'status-on': 'Client link is on. Tap Copy link to send it.', note: 'Note saved. The client sees it on their page.', 'inv-save': 'Invoice saved.', 'pay-add': 'Payment recorded.', intake: 'Saved. Their client page shows the questions when on.', milestones: 'Timeline saved. They see it on their client page.', 'prop-save': 'Proposal saved. Tap Copy proposal link to send it.', rounds: 'Saved. Their client page shows the rounds and a change request form.', 'ch-done': 'Updated. They see it on their page.', 'care-save': 'Care plan saved. The next invoice is made on the 1st.', 'care-now': 'Saved, and this month\u2019s invoice is on their client page.', 'bill-paid': 'Marked paid and added to Income.', renewals: 'Renewals saved. You\u2019ll get a heads-up 30 and 7 days before each.' }[act] || 'Saved.');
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

  // ---------- Support desk (lib/support.js): client requests, replies, reply-time promises ----------
  const sdWhen = t => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const sdLeft = ms => { const h = Math.round(Math.abs(ms) / 3600000); return h < 1 ? 'under an hour' : h < 48 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.round(h / 24)} days`; };
  function drawSupport(d) {
    $('spd-chip').className = `dash-chip ${d.overdue ? 'dash-chip-bad' : d.open ? 'dash-chip-warn' : 'dash-chip-ok'}`;
    $('spd-chip-text').textContent = d.overdue ? `${d.overdue} late` : d.open ? `${d.open} waiting` : 'All answered';
    $('spd-list').innerHTML = d.tickets.length ? d.tickets.map(t => `<li class="spd-item spd-${esc(t.status)}${t.overdue ? ' spd-late' : ''}" data-focus="sup-${t.id}">
      <p class="spd-meta"><b>${esc(t.client)}</b> · ${esc(t.kindName)} · ${esc(t.planName)} · sent ${esc(sdWhen(t.at))}</p>
      <p class="spd-due">${t.status === 'open' ? (t.overdue ? `Late by ${esc(sdLeft(t.left))} (was due ${esc(sdWhen(t.due))})` : `Reply due in ${esc(sdLeft(t.left))} (${esc(sdWhen(t.due))})`) : t.status === 'answered' ? `Answered ${esc(sdWhen(t.replied))}` : 'Closed'}</p>
      <p class="spd-text">${esc(t.message)}</p>
      ${t.reply ? `<p class="spd-reply"><b>Your reply:</b> ${esc(t.reply)}</p>` : ''}
      ${t.status === 'closed' ? `<div class="dash-actions"><button type="button" class="dash-btn dash-small" data-spd="reopen" data-id="${t.id}">Reopen</button><button type="button" class="dash-btn dash-small" data-spd="delete" data-id="${t.id}">Delete</button></div>`
        : `<label class="spd-label">${t.status === 'answered' ? 'Update your reply (replaces the one on their page)' : 'Reply (the client sees this)'}<textarea id="spd-r-${t.id}" rows="3" maxlength="3000"></textarea></label>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small" data-spd="reply" data-id="${t.id}">${t.status === 'answered' ? 'Update reply' : 'Send reply'}</button><button type="button" class="dash-btn dash-small" data-spd="replyClose" data-id="${t.id}">Reply and close</button><button type="button" class="dash-btn dash-small" data-spd="close" data-id="${t.id}">Close without reply</button></div>`}
    </li>`).join('') : '<li class="dash-note">No requests yet. Clients see a &ldquo;Need help?&rdquo; box on their project page.</li>';
    const p = d.promise;
    [['care', 'care'], ['project', 'proj'], ['past', 'past']].forEach(([k, id]) => { $(`spd-${id}-d`).value = p[k].days; $(`spd-${id}-h`).value = p[k].urgentHours; });
    $('spd-window').value = p.windowDays;
  }
  async function loadSupport() { const { status, data } = await api('support'); if (status === 200) drawSupport(data); }
  $('spd-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-spd]'); if (!b) return;
    const id = Number(b.dataset.id), act = b.dataset.spd;
    if (act === 'delete' && !confirm('Delete this request for good?')) return;
    const body = act === 'reply' || act === 'replyClose' ? { action: 'reply', id, text: $(`spd-r-${id}`).value, close: act === 'replyClose' } : { action: act, id };
    b.disabled = true;
    const { status, data } = await api('support', body);
    b.disabled = false;
    if (status !== 200) return flash($('spd-msg'), data.error || 'Couldn’t save.');
    drawSupport(data); flash($('spd-msg'), act.startsWith('reply') ? 'Sent. It’s on their page now.' : 'Done.');
  });
  $('spd-save').addEventListener('click', async () => {
    const v = id => Number($(id).value);
    const promise = { care: { days: v('spd-care-d'), urgentHours: v('spd-care-h') }, project: { days: v('spd-proj-d'), urgentHours: v('spd-proj-h') }, past: { days: v('spd-past-d'), urgentHours: v('spd-past-h') }, windowDays: v('spd-window') };
    const { status, data } = await api('support', { action: 'promise', promise });
    if (status !== 200) return flash($('spd-msg'), data.error || 'Couldn’t save.');
    drawSupport(data); flash($('spd-msg'), 'Saved. New requests use these times.');
  });

  // ---------- Terms of service (lib/terms.js): sections, versions ----------
  const tosRow = (s = { h: '', body: '' }) => `<div class="tos-row"><label>Heading<input class="tos-h" maxlength="80" value="${esc(s.h)}"></label><label>Text <span class="dash-hint">(each line is its own paragraph)</span><textarea class="tos-b" rows="4" maxlength="2500">${esc(s.body)}</textarea></label><div class="dash-actions"><button type="button" class="dash-btn dash-small" data-tos="up">Move up</button><button type="button" class="dash-btn dash-small" data-tos="del">Remove</button></div></div>`;
  function drawTerms(t) {
    $('tos-chip').textContent = `Version ${t.version}`;
    $('tos-sections').innerHTML = t.sections.map(tosRow).join('');
    const nice = d => new Date(`${d}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    $('tos-versions').innerHTML = `Current: version ${t.version}, ${esc(nice(t.updated))}.${t.versions?.length ? ` Older: ${t.versions.map(v => `<a href="/terms/?v=${v.version}" target="_blank" rel="noopener">v${v.version}</a>`).join(', ')}.` : ''}`;
  }
  async function loadTerms() { const { status, data } = await api('terms'); if (status === 200) drawTerms(data); }
  $('tos-add').addEventListener('click', () => { $('tos-sections').insertAdjacentHTML('beforeend', tosRow()); $('tos-sections').lastElementChild.querySelector('input').focus(); });
  $('tos-sections').addEventListener('click', e => {
    const b = e.target.closest('[data-tos]'); if (!b) return;
    const row = b.closest('.tos-row');
    if (b.dataset.tos === 'del') row.remove(); else if (row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
  });
  $('tos-save').addEventListener('click', async () => {
    const sections = [...document.querySelectorAll('#tos-sections .tos-row')].map(r => ({ h: r.querySelector('.tos-h').value, body: r.querySelector('.tos-b').value }));
    const { status, data } = await api('terms', { sections, fix: $('tos-fix').checked });
    if (status !== 200) return flash($('tos-msg'), data.error || 'Couldn’t save.');
    $('tos-fix').checked = false;
    flash($('tos-msg'), data.same ? 'No changes to save.' : `Saved as version ${data.version}. The public page shows it now.`);
    loadTerms();
  });

  // ---------- Renewals coming up + Now booking (lib/care.js) ----------
  function drawBiz(d) {
    const soon = d.renewalsSoon || [], day = x => new Date(`${x}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });
    $('rnw-list').innerHTML = soon.length ? soon.map(r => `<li class="${r.days <= 7 ? 'is-soon' : ''}"><b>${esc(r.client)}</b>: ${esc(r.what)} · ${esc(day(r.date))} (${r.days === 0 ? 'today' : `in ${r.days} day${r.days === 1 ? '' : 's'}`}) · ${r.who === 'me' ? 'you pay' : 'they pay'}</li>`).join('') : '<li class="dash-note">Nothing in the next 60 days. Add renewal dates on each job (Agreement, client link, invoice &amp; payments).</li>';
    const b = d.booking || {};
    $('nbk-on').checked = !!b.on; $('nbk-cap').value = b.capacity || 3; $('nbk-count').checked = b.showCount !== false; $('nbk-note').value = b.note || '';
    fetch('/api/booking', { cache: 'no-store' }).then(r => r.json()).then(x => { $('nbk-preview').textContent = x.on ? `Work page shows: \u201c${x.text}\u201d` : 'Off: the Work page shows nothing.'; }).catch(() => {});
  }
  $('nbk-save').addEventListener('click', async () => {
    const d = await clientAct({ action: 'booking', booking: { on: $('nbk-on').checked, capacity: Number($('nbk-cap').value), showCount: $('nbk-count').checked, note: $('nbk-note').value } });
    if (d) flash($('nbk-msg'), 'Saved. The Work page updates within a few minutes.');
  });
