// Dashboard: the Streams tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  // ---------- Stream overlays ----------
  const OVERLAYS = [['deaths', 'Death counter', '420 \u00d7 200', 'Shows the game and count from the Streams tab. Hidden when no run is going.'], ['cat', 'The ship\u2019s cat', '1920 \u00d7 340', 'Walks along the bottom, naps, and reads today\u2019s diary page when it starts and every 40 minutes. Hops when a Ko-fi tip lands. Welcomes first-time chatters, and greets returning ones with what happened last time and a ship rank (Deckhand at 3 visits, up to First Mate at 40). That memory stays in Meld on your PC; anyone can type !forgetme. Put it at the bottom of your scene.'], ['goal', 'Ko-fi goal bar', '700 \u00d7 220', 'Hidden while no goal is on. Pops when a tip lands.'], ['log', 'Ship\u2019s Log messages', '700 \u00d7 150', 'Cycles through the newest five entries.'], ['arcade', 'Arcade top 5 this week', '420 \u00d7 330', 'Switches between Bounty Run and Launch Control.'], ['tips', 'Alerts', '800 \u00d7 260', 'See-through until something lands. Ko-fi tips and memberships (amount only, never names), plus follows, subs, gifted subs, cheers, raids and channel point rewards once Twitch is connected (Live Twitch events card). Preview shows a test tip, follow, raid and treat.'], ['ghost', 'Ghost guessing (Phasmophobia)', '440 \u00d7 130', 'Put it in the top-left corner of your game scene. It\u2019s hidden until you start guessing on the ghost logger, shows chat\u2019s top guesses with a countdown, shrinks to one line when guesses lock, and shows the answer for 10 seconds after you save the round. Preview shows a sample.'], ['previously', '\u201cPreviously on\u201d slideshow', '1920 \u00d7 1080', 'For your starting-soon scene. Recaps your last stream with only the slides that fit it (what you played, Pluto\u2019s diary, time on air and new crew, the Your Choice winner, ghost hunts if there were any) and what\u2019s up next. Add &secs=12 for slower slides. Preview shows a sample.'], ['credits', 'End-of-stream credits', '1920 \u00d7 1080', 'Add it as a browser layer in your ending scene. It quietly collects tonight\u2019s chatters, raiders, subs and cheers while your streaming app is open. Switch to the ending scene and tap Roll credits (here, from your phone or laptop). Preview shows sample names (click to replay).']];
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
  const qrPrefs = () => { try { return JSON.parse(localStorage.getItem('dm-qr') || '{}'); } catch { return {}; } };
  (p => { if (QR_PAGES.includes(p.page)) $('qr-page').value = p.page; if (typeof p.count === 'boolean') $('qr-count').checked = p.count; if (typeof p.l1 === 'string') $('qr-line1').value = p.l1.slice(0, 40); if (typeof p.l2 === 'string') $('qr-line2').value = p.l2.slice(0, 40); })(qrPrefs());
  $('qr-form').addEventListener('input', qrDraw); $('qr-form').addEventListener('change', qrDraw); $('qr-form').addEventListener('submit', e => e.preventDefault());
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
  const DN = { SU: 'Sun', MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat' }, DORDER = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const LENS = [30, 60, 90, 120, 150, 180, 210, 240, 300, 360, 480, 600, 720];
  const t12 = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const len = m => (m % 60 ? `${Math.floor(m / 60) ? `${Math.floor(m / 60)}h ` : ''}${m % 60}m` : `${m / 60}h`);
  const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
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
  const sgReady = Promise.all([document.fonts.load('40px Anton'), document.fonts.load('20px "Special Elite"'), document.fonts.load('800 20px "Work Sans"'),
    new Promise(res => { const i = new Image(); i.onload = () => { sgAvatar = i; res(); }; i.onerror = res; i.src = '/avatar-420.jpg?v=2'; })]).catch(() => {});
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
  const loadDc = async () => { dc = (await api('deaths')).data.deaths; drawDc(); };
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

  // ---------- Live Twitch events (lib/twitchevents.js) ----------
  const twWhen = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const twLine = e => ({ follow: `<b>${esc(e.name)}</b> followed`, sub: `<b>${esc(e.name)}</b> subscribed${e.tier > 1 ? ` (tier ${e.tier})` : ''}`, resub: `<b>${esc(e.name)}</b> resubscribed${e.months ? ` (${e.months} months)` : ''}`,
    gift: `<b>${esc(e.name)}</b> gifted ${e.count} sub${e.count === 1 ? '' : 's'}`, cheer: `<b>${esc(e.name)}</b> cheered ${e.bits} bits`, raid: `<b>${esc(e.name)}</b> raided with ${e.viewers}`,
    reward: `<b>${esc(e.name)}</b> redeemed ${esc(e.reward)}${e.input ? `: &ldquo;${esc(e.input)}&rdquo;` : ''}`, online: 'You went live', offline: 'You went offline', update: `Game/title: ${esc(e.game || '')}${e.title ? ` &middot; ${esc(e.title)}` : ''}` }[e.type] || esc(e.type));
  function drawTw(d) {
    if (!d) return;
    $('tw-state').textContent = !d.keys ? 'Needs Twitch keys' : d.connected ? 'Connected' : 'Not connected';
    $('tw-chip').className = `dash-chip ${d.connected ? 'dash-chip-ok' : d.keys ? '' : 'dash-chip-warn'}`;
    if (d.error) flash($('tw-msg'), d.error, true);
    if (!d.keys) { $('tw-body').innerHTML = '<p class="dash-note">Add <code>TWITCH_CLIENT_ID</code> and <code>TWITCH_CLIENT_SECRET</code> in Cloudflare (Settings, Variables and secrets) first. In the Twitch developer console, add this OAuth redirect URL to the app: <code>https://www.denizen-dismeigh.com/api/twitch/callback</code></p>'; return; }
    if (!d.connected) { $('tw-body').innerHTML = '<p class="dash-note">Make sure the Twitch app has this OAuth redirect URL: <code>https://www.denizen-dismeigh.com/api/twitch/callback</code></p><div class="dash-actions"><button type="button" class="dash-btn dash-primary" data-tw="connect">Connect Twitch</button></div>'; return; }
    const subs = d.subscriptions, bad = (subs || []).filter(s => s.status !== 'enabled');
    const c = d.today || {};
    $('tw-body').innerHTML = `
      <p class="dash-note">Connected ${esc(twWhen(d.connectedAt))}${d.lastEvent ? ` &middot; last event ${esc(twWhen(new Date(d.lastEvent).toISOString()))}` : ''}.
        ${subs ? (bad.length ? `<b>${bad.length} of ${subs.length} events aren&rsquo;t working:</b> ${bad.map(s => esc(s.name)).join(', ')}. Try &ldquo;Ask Twitch again&rdquo;.` : `All ${subs.length} events are on.`) : 'Couldn&rsquo;t ask Twitch which events are on right now.'}</p>
      <p class="dash-note">Today: ${[['follow', c.follows], ['sub', c.subs], ['raid', c.raids], ['bit', c.bits]].map(([w, n]) => `${n || 0} ${w}${n === 1 ? '' : 's'}`).join(' &middot; ')}</p>
      <div class="dash-actions"><button type="button" class="dash-btn dash-small" data-tw="test">Send test alerts</button><button type="button" class="dash-btn dash-small" data-tw="resubscribe">Ask Twitch again</button><button type="button" class="dash-btn dash-small dash-danger" data-tw="disconnect">Disconnect</button></div>
      <h3 class="dash-h3">Recent</h3>
      ${d.recent.length ? `<ul class="dash-list tw-list">${d.recent.map(e => `<li><span class="dash-meta">${esc(twWhen(e.at))}</span> ${twLine(e)}</li>`).join('')}</ul>` : '<p class="dash-note">Nothing yet. Events show up here as they happen (kept 2 days).</p>'}
      <h3 class="dash-h3">Raid log</h3>
      ${d.raids.length ? `<ul class="dash-list tw-list">${d.raids.map(r => `<li><span class="dash-meta">${esc(twWhen(r.at))}</span> <a href="https://www.twitch.tv/${encodeURIComponent(r.login)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}</a> raided with ${r.viewers}</li>`).join('')}</ul>` : '<p class="dash-note">No raids logged yet. Return the favor when you can.</p>'}`;
  }
  async function loadTw() {
    const { status, data } = await api('twitch'); if (status === 200) drawTw(data);
    const m = /twitch-([01])/.exec(location.hash);
    if (m) { flash($('tw-msg'), m[1] === '1' ? 'Connected to Twitch. Events are on the way.' : (data?.error || 'Twitch wasn’t connected.'), m[1] !== '1'); history.replaceState(null, '', '#streams'); }
  }
  $('tw-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-tw]'); if (!b) return;
    const action = b.dataset.tw;
    if (action === 'disconnect' && !confirm('Disconnect Twitch? Live alerts stop until you connect again. The raid log stays.')) return;
    b.disabled = true;
    const { status, data } = await api('twitch', { action });
    b.disabled = false;
    if (status !== 200) { flash($('tw-msg'), data?.error || 'That didn’t work.', true); return; }
    if (action === 'connect' && data.url) { location.href = data.url; return; }
    drawTw(data);
    flash($('tw-msg'), { test: 'Sent 4 test alerts. Watch the Alerts and cat overlays.', resubscribe: 'Asked Twitch for every event again.', disconnect: 'Disconnected.' }[action] || 'Done.');
  });

  // ---------- Stream heartbeat (lib/heartbeat.js) ----------
  const hbClock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const hbLen = m => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`);
  const HB_COLORS = ['rgba(63,143,140,.16)', 'rgba(227,169,47,.14)', 'rgba(183,59,44,.14)', 'rgba(123,94,167,.18)', 'rgba(239,230,210,.08)'];
  const HB_MARK = { raid: ['Raid', '#3f8f8c', 'M0,-7 L6,4 L-6,4 Z'], follow: ['Follow', '#efe6d2', 'M0,0 m-3,0 a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0'], sub: ['Sub', '#e2725b', 'M0,-6 L1.8,-1.8 L6,-1.8 L2.6,1 L3.8,5.5 L0,3 L-3.8,5.5 L-2.6,1 L-6,-1.8 L-1.8,-1.8 Z'],
    resub: ['Sub', '#e2725b', 'M0,-6 L1.8,-1.8 L6,-1.8 L2.6,1 L3.8,5.5 L0,3 L-3.8,5.5 L-2.6,1 L-6,-1.8 L-1.8,-1.8 Z'], gift: ['Gifted subs', '#e2725b', 'M-5,-5 H5 V5 H-5 Z'], cheer: ['Cheer', '#b48be0', 'M0,-6 L5,0 L0,6 L-5,0 Z'], reward: ['Reward', '#e3a92f', 'M0,-5 L5,0 L0,5 L-5,0 Z'] };
  function drawBeat(d) {
    const sel = $('hb-stream');
    sel.innerHTML = d.streams.map(x => `<option value="${esc(x.id)}">${esc(new Date(`${x.day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }))} &middot; ${esc(hbLen(x.minutes))} &middot; peak ${x.peak}</option>`).join('');
    sel.hidden = !d.streams.length;
    if (!d.stream) { $('hb-body').innerHTML = '<p class="dash-note">Nothing yet. Your first timeline shows up here after your next stream (the site needs to see you live for a few minutes).</p>'; return; }
    const st = d.stream; sel.value = st.id;
    const B = st.beats, W = 900, H = 230, L = 34, R = 10, T = 26, Bt = 28;
    const t0 = Date.parse(st.id), t1 = Math.max(B.at(-1).at, t0 + 60000), vmax = Math.max(4, ...B.map(b => b.v));
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => T + (1 - v / vmax) * (H - T - Bt);
    const bands = st.games.map((g, i) => { const x1 = X(g === st.games[0] ? t0 : g.from), x2 = X(st.games[i + 1]?.from ?? t1); return `<rect x="${x1}" y="${T}" width="${Math.max(0, x2 - x1)}" height="${H - T - Bt}" fill="${HB_COLORS[i % HB_COLORS.length]}"/><text x="${x1 + 4}" y="${T - 8}" class="hb-game">${esc(g.game.length > 26 && x2 - x1 < 220 ? g.game.slice(0, 24) + '…' : g.game)}</text>`; }).join('');
    const line = B.map((b, i) => `${i ? 'L' : 'M'}${X(b.at).toFixed(1)},${Y(b.v).toFixed(1)}`).join(' ');
    const area = `${line} L${X(B.at(-1).at).toFixed(1)},${H - Bt} L${X(B[0].at).toFixed(1)},${H - Bt} Z`;
    const vAt = t => { let b = B[0]; for (const x of B) { if (x.at <= t) b = x; else break; } return b.v; };
    const marks = st.marks.filter(m => HB_MARK[m.kind]).map(m => { const [name, col, path] = HB_MARK[m.kind]; return `<g transform="translate(${X(m.at).toFixed(1)},${(Y(vAt(m.at)) - 12).toFixed(1)})"><path d="${path}" fill="${col}" stroke="#14110f" stroke-width="1"/><title>${esc(`${name} at ${hbClock(m.at)}${m.label && m.kind !== 'follow' ? `: ${m.label}` : ''}`)}</title></g>`; }).join('');
    const deathTicks = B.map((b, i) => (i && b.d != null && B[i - 1].d != null && b.d > B[i - 1].d ? `<g><rect x="${X(b.at) - 1.5}" y="${H - Bt + 4}" width="3" height="${Math.min(14, 4 + 2 * (b.d - B[i - 1].d))}" fill="#e2725b"/><title>${b.d - B[i - 1].d} death${b.d - B[i - 1].d === 1 ? '' : 's'} by ${hbClock(b.at)}</title></g>` : '')).join('');
    const ticks = []; for (let m = 0; m <= (t1 - t0) / 60000; m += (t1 - t0) > 4 * 3600000 ? 60 : 30) ticks.push(`<text x="${X(t0 + m * 60000)}" y="${H - 2}" class="hb-axis" text-anchor="middle">${esc(hbClock(t0 + m * 60000))}</text>`);
    const yt = [0, Math.round(vmax / 2), vmax].map(v => `<text x="${L - 6}" y="${Y(v) + 4}" class="hb-axis" text-anchor="end">${v}</text><line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="hb-grid"/>`).join('');
    const used = [...new Set(st.marks.map(m => HB_MARK[m.kind]?.[0]).filter(Boolean))];
    const sm = st.summary;
    $('hb-body').innerHTML = `
      <div class="dash-numbers hb-nums"><div><b>${esc(hbLen(sm.minutes))}</b><span>long</span></div><div><b>${sm.avg}</b><span>average viewers</span></div><div><b>${sm.peak}</b><span>peak</span></div><div><b>${sm.follows}</b><span>follows</span></div><div><b>${sm.subs}</b><span>subs</span></div></div>
      <div class="hb-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Viewers over the stream: from ${B[0].v} to ${B.at(-1).v}, peak ${sm.peak}.">${bands}${yt}<path d="${area}" class="hb-area"/><path d="${line}" class="hb-line"/>${deathTicks}${marks}${ticks.join('')}</svg></div>
      <p class="hb-legend">${used.map(n => { const k = Object.values(HB_MARK).find(x => x[0] === n); return `<span><svg viewBox="-7 -7 14 14" width="14" height="14" aria-hidden="true"><path d="${k[2]}" fill="${k[1]}"/></svg>${esc(n)}</span>`; }).join('')}${B.some(b => b.d != null) ? '<span><i class="hb-death"></i>Deaths</span>' : ''}<span><i class="hb-band"></i>Game</span></p>
      <h3 class="dash-h3">What happened</h3>
      <ul class="dash-list hb-find">${st.findings.map(f => `<li class="hb-${esc(f.kind)}">${esc(f.text)}</li>`).join('')}</ul>
      ${d.games.length > 1 ? `<h3 class="dash-h3">By game <span class="dash-meta">(last 10 streams)</span></h3>
      <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">Game</th><th scope="col">Hours</th><th scope="col">Avg viewers</th><th scope="col">Follows / hour</th></tr></thead>
        <tbody>${d.games.map(g => `<tr><td>${esc(g.game)}</td><td>${g.hours}</td><td>${g.avg}</td><td>${g.followsPerHour}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  async function loadBeat(id = '') { const { status, data } = await api(`heartbeat${id ? `?stream=${encodeURIComponent(id)}` : ''}`); if (status === 200) drawBeat(data); }
  $('hb-stream').addEventListener('change', e => loadBeat(e.target.value));

  // ---------- Weekly stream coach (lib/coach.js) ----------
  function drawCoach(d) {
    const r = d.report, tr = new Set(d.trying.map(t => t.id));
    $('wc-on').checked = !d.off;
    $('wc-when').textContent = `Updated ${new Date(r.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
    const w = r.week, b = r.before, cmp = (x, y) => (y == null || x == null ? '' : x > y ? ' <span class="co-up">&uarr;</span>' : x < y ? ' <span class="co-down">&darr;</span>' : '');
    $('wc-body').innerHTML = `
      <div class="dash-numbers"><div><b>${w.streams}</b><span>stream${w.streams === 1 ? '' : 's'} this week</span></div><div><b>${w.hours}</b><span>hours</span></div><div><b>${w.avg ?? '–'}${cmp(w.avg, b?.avg)}</b><span>avg viewers${b?.avg != null ? ` (was ${b.avg})` : ''}</span></div><div><b>${w.follows}</b><span>follow${w.follows === 1 ? '' : 's'}</span></div></div>
      ${r.checkIn?.length ? `<h3 class="dash-h3">How your picks went</h3><ul class="dash-list co-check">${r.checkIn.map(c => `<li><b>${esc(c.title)}</b><p>${esc(c.text)}</p></li>`).join('')}</ul>` : ''}
      <h3 class="dash-h3">Try this next week</h3>
      ${r.moves.length ? `<ol class="co-moves">${r.moves.map(m => `<li><b>${esc(m.title)}</b><p>${esc(m.why)}</p><p class="co-try">${esc(m.tryText)}</p>
        <button type="button" class="dash-btn dash-small${tr.has(m.id) ? ' dash-primary' : ''}" data-co="${tr.has(m.id) ? 'untry' : 'try'}" data-id="${esc(m.id)}" aria-pressed="${tr.has(m.id)}">${tr.has(m.id) ? '&#10003; Trying it' : 'I&rsquo;ll try this'}</button></li>`).join('')}</ol>`
        : `<p class="dash-note">${esc(r.note || 'Nothing to change right now.')}</p>`}`;
  }
  async function loadCoach(fresh) { const { status, data } = await api(`coach${fresh ? '?fresh=1' : ''}`); if (status === 200) drawCoach(data); }
  $('wc-fresh').addEventListener('click', async () => { await loadCoach(true); flash($('wc-msg'), 'Updated with your latest streams.'); });
  $('wc-on').addEventListener('change', async e => { const { status, data } = await api('coach', { action: 'off', off: !e.target.checked }); if (status === 200) { drawCoach(data); flash($('wc-msg'), e.target.checked ? 'You’ll get it Sunday evenings.' : 'Sunday reports are off.'); } });
  $('wc-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-co]'); if (!b) return;
    const { status, data } = await api('coach', { action: b.dataset.co, id: b.dataset.id });
    if (status !== 200) return flash($('wc-msg'), data.error || 'That didn’t work.');
    drawCoach(data); flash($('wc-msg'), b.dataset.co === 'try' ? 'Noted. Next Sunday’s report will check how it went.' : 'Okay, not tracking that one.');
  });
  loaders.streams = async () => { stBoard = (await api('streams')).data; drawStreams(); sgReady.then(drawGraphic); ck = (await api('checklist')).data; drawCk(); loadStats(); loadGl(); loadDc(); loadGn(); loadGw(); loadPlans(); loadStreak(); loadTw(); loadBeat(); loadCoach(); };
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
  try { const saved = localStorage.getItem('dm-booth-clips'); if (saved) document.querySelectorAll('#booth-clips input').forEach(x => { x.checked = saved !== 'none' && saved.split(',').includes(x.value); }); } catch {}
  $('booth-clips').addEventListener('change', boothLink);
