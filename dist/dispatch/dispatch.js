// The Dismeigh Dispatch page: draws one issue from /api/dispatch (?m=YYYY-MM picks a back issue). See lib/dispatch.js.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = v => Number(v || 0).toLocaleString('en-US');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hours = m => (m >= 60 ? `${Math.round(m / 6) / 10} hours` : `${m} minutes`);
  const story = (kicker, title, body) => `<section class="dp-story"><p class="dp-k">${esc(kicker)}</p>${title ? `<h2>${esc(title)}</h2>` : ''}${body}</section>`;
  const m = (new URLSearchParams(location.search).get('m') || '').match(/^\d{4}-\d{2}$/)?.[0] || '';
  fetch(`/api/dispatch${m ? `?m=${m}` : ''}`).then(r => r.json()).then(d => {
    issue = d; $('dp-share').hidden = false;
    $('dp-vol').textContent = `Vol. 1 · No. ${d.issue}`;
    $('dp-date').textContent = `${d.name}${d.early ? ' (early edition)' : ''}`;
    $('dp-early').hidden = !d.early;
    $('dp-head').textContent = d.headline; $('dp-deck').textContent = d.deck;
    if (d.photo && /^\/api\/dispatchphoto\?m=\d{4}-\d{2}&v=\d+$/.test(d.photo.src)) {
      const img = $('dp-photo-img'); img.src = d.photo.src; img.width = d.photo.w; img.height = d.photo.h;
      img.alt = d.photo.caption || `Front-page photo for ${d.name}`; $('dp-photo-cap').textContent = d.photo.caption || ''; $('dp-photo-cap').hidden = !d.photo.caption;
      $('dp-photo').hidden = false;
    }
    document.title = `${d.name} | The Dismeigh Dispatch`;
    const S = [];
    if (d.note) S.push(story('From the captain’s desk', '', `<p class="dp-note">${esc(d.note).replace(/\n/g, '<br>')}</p><p class="dp-sig">&mdash; Dismeigh</p>`));
    const s = d.streams;
    S.push(story('Stream report', s.count ? `${s.count} stream${s.count === 1 ? '' : 's'}${s.minutes ? `, ${hours(s.minutes)} on air` : ''}` : 'Off the air',
      s.count ? `${s.games.length ? `<p>On the screen: ${s.games.map(g => `<b data-game="${esc(g.game)}">${esc(g.game)}</b>${g.n > 1 ? ` (${g.n} nights)` : ''}`).join(', ')}.</p>` : ''}${s.follows || s.subs ? `<p>New crew: ${[s.follows ? `<b>${n(s.follows)}</b> follow${s.follows === 1 ? '' : 's'}` : '', s.subs ? `<b>${n(s.subs)}</b> new sub${s.subs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}. Welcome aboard!</p>` : ''}`
        : '<p>No streams logged this month. The ship drifted quietly. Pluto approved.</p>'));
    if (d.choices?.length) S.push(story('Your Choice', d.choices.length === 1 ? `Chat picked ${d.choices[0].winner}` : 'Chat’s picks', `<ul>${d.choices.map(c => `<li><b>${esc(c.winner)}</b>${c.pct ? ` with ${c.pct}% of the vote` : ''}${c.date ? ` (${esc(new Date(`${c.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }))})` : ''}</li>`).join('')}</ul><p><a href="/vote/">Vote on the next one &rarr;</a></p>`));
    if (d.clip) S.push(story('Clip of the month', `Clip #${d.clip.n} takes the crown`, `<p>Voted best of the month by visitors. <a href="/#clip-${encodeURIComponent(d.clip.n)}">Watch it on the home page &rarr;</a></p>`));
    if (d.ghosts) { const g = d.ghosts; S.push(story('Game night extras', '', `<p>Ghost hunts: <b>${g.hunts}</b>${g.guessed ? `, ${g.right} called right by the captain` : ''}.${g.champ ? ` Top guesser in chat: <b>${esc(g.champ.name)}</b>.` : ''} <a href="/ghosts/">Details &rarr;</a></p>`)); }
    if (d.deaths) S.push(story('Casualty report', `${n(d.deaths.total)} deaths`, `<p>The most dangerous place on the ship: <b>${esc(d.deaths.worst.game)}</b>, with ${n(d.deaths.worst.count)}. Thoughts and prayers.</p>`));
    const toPluto = (d.letters || []).filter(l => l.pluto), toEditor = (d.letters || []).filter(l => !l.pluto);
    if (toPluto.length) S.push(story('Dear Pluto', 'Advice from the ship’s cat', toPluto.map(l => `<div class="dp-letter dp-pluto"><p>${/^\s*dear pluto\b/i.test(l.body) ? '' : '<i>Dear Pluto,</i> '}${esc(l.body)}</p><p class="dp-from">&mdash; ${esc(l.name)}</p>${l.reply ? `<p class="dp-reply"><b>Pluto:</b> ${esc(l.reply).replace(/\n/g, '<br>')}</p>` : ''}</div>`).join('')));
    if (toEditor.length) S.push(story('Letters to the editor', '', toEditor.map(l => `<div class="dp-letter"><p>${esc(l.body)}</p><p class="dp-from">&mdash; ${esc(l.name)}</p>${l.reply ? `<p class="dp-reply"><b>${esc(l.replyBy || 'Dismeigh')}:</b> ${esc(l.reply).replace(/\n/g, '<br>')}</p>` : ''}</div>`).join('')));
    if (d.news?.length) S.push(story('Ship news', '', `<ul>${d.news.map(x => `<li><b>${x.link ? `<a href="${esc(x.link)}">${esc(x.title)}</a>` : esc(x.title)}</b>: ${esc(x.text)}</li>`).join('')}</ul>`));
    if (d.next?.length) S.push(story('Coming up', '', `<ul>${d.next.map(e => `<li>${esc(new Date(e.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: zone }).replace(':00', ''))}: <b>${esc(e.title)}</b></li>`).join('')}</ul><p><a href="/#schedule">Full schedule &rarr;</a></p>`));
    S.push(story('Pluto’s horoscope', '', `<p class="dp-quote">${esc(d.horoscope)}</p>`));
    S.push(story('Classifieds', '', `<p class="dp-ad">${esc(d.classified)}</p><p class="dp-ad">NOW PLAYING on the ship&rsquo;s speakers: music by <b>Xssy</b>.</p>`));
    $('dp-cols').innerHTML = S.join('');
    if (d.comic?.panels?.length) {  // Pluto's comic of the month
      const cv = $('dp-comic-cv'), draw = () => window.PlutoComic?.draw(cv, d.comic);
      if (window.PlutoComic) draw(); else addEventListener('load', draw, { once: true });
      cv.setAttribute('aria-label', `Pluto's comic of the month: ${d.comic.panels.map(p => [p.caption, p.bubble && `Pluto says: ${p.bubble}`].filter(Boolean).join(' ')).join(' Then: ')}`);
      $('dp-comic').hidden = false;
    }
    if (d.patches?.length) {  // milestones the ship sewed on this month
      const show = () => { $('dp-patch-list').innerHTML = d.patches.map(p => `<li><a href="/patches/#patch-${esc(p.id)}">${window.MissionPatch ? window.MissionPatch.svg(p) : ''}<span>${esc(p.name)}</span></a></li>`).join(''); };
      if (window.MissionPatch) show(); else addEventListener('load', show, { once: true });
      $('dp-patches').hidden = false;
    }
    puzzle(d);
    // The covers wall: every issue as a little front page (photo, or the headline in big type), newest first
    const covers = (d.covers || []).filter(c => /^\d{4}-\d{2}$/.test(c.month));
    if (covers.length) {
      $('dp-archive').hidden = false;
      $('dp-issues').innerHTML = covers.map(c => {
        const here = c.month === d.month, photo = /^\/api\/dispatchphoto\?m=\d{4}-\d{2}&v=\d+$/.test(c.photo || '') ? c.photo : '';
        return `<li class="dp-cover${here ? ' is-here' : ''}${photo ? ' has-photo' : ''}"><a href="/dispatch/?m=${c.month}"${here ? ' aria-current="page"' : ''}>
          <span class="dp-cover-mast">The Dismeigh Dispatch</span><span class="dp-cover-line">No. ${Number(c.issue) || ''} &middot; ${esc(c.name)}</span>
          ${c.early ? '<span class="dp-cover-ribbon">Early edition</span>' : ''}${photo ? `<img src="${esc(photo)}" alt="" loading="lazy" decoding="async">` : ''}<span class="dp-cover-head">${esc(c.headline)}</span>
          ${here ? '<span class="dp-cover-here">Reading now</span>' : ''}</a></li>`;
      }).join('');
    }
  }).catch(() => { $('dp-date').textContent = 'The presses jammed. Try again in a bit.'; });

  // Word search: tap a word's first letter, then its last. Found words are remembered on this device for that issue.
  function puzzle(d) {
    const P = d.puzzle; if (!P?.words?.length) return;
    const KEY = `dm-dp-found-${d.month}`, grid = $('dp-ws-grid'), list = $('dp-ws-words'), msg = $('dp-ws-msg');
    let found = []; try { found = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}
    found = found.filter(w => P.words.some(x => x.w === w));
    const cellsOf = x => [...x.w].map((_, i) => `${x.r + x.dr * i}-${x.c + x.dc * i}`);
    grid.style.setProperty('--n', P.size);
    // One Tab stop for the whole grid; the arrow keys (and Home/End) move between letters, Enter or Space picks one
    grid.innerHTML = P.rows.map((row, r) => [...row].map((ch, c) => `<button type="button" class="dp-ws-cell" data-rc="${r}-${c}" tabindex="${r || c ? -1 : 0}" aria-label="Row ${r + 1}, column ${c + 1}: ${ch}">${ch}</button>`).join('')).join('');
    grid.addEventListener('keydown', e => {
      const b = e.target.closest('.dp-ws-cell'); if (!b) return;
      const [r, c] = b.dataset.rc.split('-').map(Number), n = P.size;
      const to = { ArrowUp: [r - 1, c], ArrowDown: [r + 1, c], ArrowLeft: [r, c - 1], ArrowRight: [r, c + 1], Home: [r, 0], End: [r, n - 1] }[e.key];
      if (!to) return;
      e.preventDefault();
      const next = grid.querySelector(`[data-rc="${Math.max(0, Math.min(n - 1, to[0]))}-${Math.max(0, Math.min(n - 1, to[1]))}"]`);
      if (next && next !== b) { b.tabIndex = -1; next.tabIndex = 0; next.focus(); }
    });
    const draw = () => {
      const on = new Map(); P.words.forEach((x, i) => { if (found.includes(x.w)) cellsOf(x).forEach(k => on.set(k, i % 5)); });  // each found word gets its own color
      grid.querySelectorAll('.dp-ws-cell').forEach(b => {
        const c = on.get(b.dataset.rc), [r, col] = b.dataset.rc.split('-').map(Number);
        b.classList.toggle('is-found', c !== undefined); if (c !== undefined) b.dataset.c = c; else delete b.dataset.c;
        b.setAttribute('aria-label', `Row ${r + 1}, column ${col + 1}: ${b.textContent}${c !== undefined ? ', part of a found word' : ''}`);
      });
      list.innerHTML = P.words.map((x, i) => `<li class="${found.includes(x.w) ? 'is-found' : ''}" data-c="${i % 5}">${esc(x.w)}</li>`).join('');
      if (found.length === P.words.length) msg.textContent = 'All found! Pluto is impressed. Mildly.';
    };
    let start = null;
    grid.addEventListener('click', e => {
      const b = e.target.closest('.dp-ws-cell'); if (!b) return;
      if (!start) { start = b; b.classList.add('is-start'); b.setAttribute('aria-pressed', 'true'); msg.textContent = 'Now pick the last letter.'; return; }
      start.removeAttribute('aria-pressed');
      start.classList.remove('is-start');
      if (start === b) { start = null; msg.textContent = ''; return; }
      const a = start.dataset.rc, z = b.dataset.rc; start = null;
      const hit = P.words.find(x => { const c = cellsOf(x); return (c[0] === a && c.at(-1) === z) || (c[0] === z && c.at(-1) === a); });
      if (!hit) { msg.textContent = 'Not a word from the list. Try again!'; return; }
      if (found.includes(hit.w)) { msg.textContent = `Already found ${hit.w}.`; return; }
      found.push(hit.w); try { localStorage.setItem(KEY, JSON.stringify(found)); } catch {}
      msg.textContent = `Found ${hit.w}! ${P.words.length - found.length || 'That’s all of them.'}${P.words.length - found.length ? ' to go.' : ''}`;
      draw();
    });
    draw(); $('dp-puzzle').hidden = false;
  }

  // Sharing: a link to this issue, the phone's share sheet, a picture of the front page, or the browser's Save as PDF
  let issue = null;
  const say = t => { $('dp-share-status').textContent = t; };
  const link = () => `${location.origin}/dispatch/?m=${issue.month}`;
  $('dp-copy')?.addEventListener('click', async () => {
    if (!issue) return;
    try { await navigator.clipboard.writeText(link()); say('Link copied. Paste it anywhere.'); } catch { say(`Copy this link: ${link()}`); }
  });
  if (navigator.share) {
    $('dp-native').hidden = false;
    $('dp-native').addEventListener('click', () => { if (issue) navigator.share({ title: `The Dismeigh Dispatch, ${issue.name}`, text: issue.headline, url: link() }).catch(() => {}); });
  }
  // Save as PDF / print: the full issue, on as many pages as it needs (sections don't split across pages)
  $('dp-pdf')?.addEventListener('click', () => { say('In the print window, pick “Save as PDF” as the printer.'); setTimeout(() => window.print(), 50); });

  // The front page as a 1080 x 1350 picture (fits Discord, Instagram and texts)
  const W = 1080, H = 1350, M = 60, C = { paper: '#efe6d2', ink: '#1d1915', red: '#b73b2c', dim: '#5b5146' };
  const lines = (x, text, max, n) => {
    const out = []; let cur = '';
    for (const w of String(text).split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${w}` : w;
      if (x.measureText(t).width <= max || !cur) cur = t; else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    if (out.length > n) { out.length = n; let l = out[n - 1]; while (l && x.measureText(`${l}…`).width > max) l = l.replace(/\s*\S+$/, ''); out[n - 1] = `${l}…`; }
    return out;
  };
  const briefs = d => {
    const b = [], s = d.streams;
    b.push(['Stream report', s.count ? `${s.count} stream${s.count === 1 ? '' : 's'}` : 'Off the air', s.count ? [s.games.length ? `On the screen: ${s.games.slice(0, 3).map(g => g.game).join(', ')}.` : '', s.follows ? `${s.follows} new crew aboard.` : ''].filter(Boolean).join(' ') : 'The ship drifted quietly. Pluto approved.']);
    if (d.choices?.[0]) b.push(['Your Choice', `Chat picked ${d.choices[0].winner}`, d.choices[0].pct ? `${d.choices[0].pct}% of the vote.` : 'Chat has spoken.']);
    if (d.clip) b.push(['Clip of the month', `Clip #${d.clip.n} wins`, 'Voted best of the month by visitors.']);
    if (d.letters?.length) b.push(['Letters', `${d.letters.length} letter${d.letters.length === 1 ? '' : 's'} printed`, 'Read them in this issue.']);
    if (d.next?.[0]) b.push(['Coming up', d.next[0].title, new Date(d.next[0].start).toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: zone }).replace(':00', '')]);
    if (d.news?.[0]) b.push(['Ship news', d.news[0].title, d.news[0].text]);
    b.push(['Classifieds', '', d.classified]);
    return [...b.slice(0, 3), ['Pluto’s horoscope', '', d.horoscope]];
  };
  const drawCard = function (d) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    x.fillStyle = C.paper; x.fillRect(0, 0, W, H);
    x.strokeStyle = C.ink; x.lineWidth = 4; x.strokeRect(24, 24, W - 48, H - 48);
    x.fillStyle = C.ink; x.textBaseline = 'alphabetic';
    x.font = '24px "Special Elite", "Courier New", monospace';
    x.textAlign = 'left'; x.fillText(`VOL. 1 · NO. ${d.issue}`, M, 92);
    x.textAlign = 'right'; x.fillText('PRICE: ONE CAT TREAT', W - M, 92);
    x.textAlign = 'center'; let fs = 118; do { x.font = `${fs}px Anton, Impact, sans-serif`; fs -= 4; } while (x.measureText('THE DISMEIGH DISPATCH').width > W - 2 * M && fs > 40);
    x.fillText('THE DISMEIGH DISPATCH', W / 2, 220);
    x.fillRect(M, 246, W - 2 * M, 2);
    x.font = '24px "Special Elite", "Courier New", monospace';
    x.textAlign = 'left'; x.fillText(`${d.name}${d.early ? ' (early edition)' : ''}`.toUpperCase(), M, 282);
    x.textAlign = 'right'; x.fillText('ALL THE NEWS FROM THE SHIP', W - M, 282);
    x.fillRect(M, 298, W - 2 * M, 2); x.fillRect(M, 306, W - 2 * M, 2);
    let y = 330, hs = 92, hl;
    do { x.font = `${hs}px Anton, Impact, sans-serif`; hl = lines(x, d.headline.toUpperCase(), W - 2 * M, 9); hs -= 6; } while (hl.length > 3 && hs > 50);
    x.font = `${hs + 6}px Anton, Impact, sans-serif`; hl = lines(x, d.headline.toUpperCase(), W - 2 * M, 3);
    x.textAlign = 'center'; for (const l of hl) { y += hs + 6; x.fillText(l, W / 2, y); }
    x.font = '30px "Special Elite", "Courier New", monospace'; y += 24;
    for (const l of lines(x, d.deck, W - 2 * M - 80, 3)) { y += 40; x.fillText(l, W / 2, y); }
    y += 34; x.fillRect(M, y, W - 2 * M, 4);
    const photo = arguments[1];
    if (photo) {  // the front-page photo, cropped to fill a wide box
      const bx = M, by = y + 26, bwid = W - 2 * M, bht = 330, k = Math.max(bwid / photo.naturalWidth, bht / photo.naturalHeight);
      const sw = bwid / k, sh = bht / k;
      x.drawImage(photo, (photo.naturalWidth - sw) / 2, (photo.naturalHeight - sh) / 2, sw, sh, bx, by, bwid, bht);
      x.lineWidth = 3; x.strokeRect(bx, by, bwid, bht); y = by + bht;
    }
    const rows = photo ? 1 : 2, top = y + 30, bw = (W - 2 * M - 40) / 2, bh = (H - 130 - top - 30 * (rows - 1)) / rows;
    briefs(d).slice(0, rows * 2).forEach(([k, t, body], i) => {
      const bx = M + (i % 2) * (bw + 40), by = top + Math.floor(i / 2) * (bh + 30);
      let yy = by + 26; x.textAlign = 'left';
      x.fillStyle = C.red; x.font = '22px "Special Elite", "Courier New", monospace'; x.fillText(k.toUpperCase(), bx, yy);
      x.fillStyle = C.ink;
      if (t) { x.font = '42px Anton, Impact, sans-serif'; for (const l of lines(x, t.toUpperCase(), bw, 2)) { yy += 48; x.fillText(l, bx, yy); } }
      x.font = `${t ? 27 : 30}px ${t ? '"Work Sans", system-ui, sans-serif' : '"Special Elite", "Courier New", monospace'}`;
      yy += 12; for (const l of lines(x, body, bw, Math.max(1, Math.floor((by + bh - yy) / 38)))) { yy += 38; x.fillText(l, bx, yy); }
      if (i % 2 === 0) { x.fillStyle = 'rgba(29, 25, 21, 0.35)'; x.fillRect(M + bw + 19, by, 2, bh); x.fillStyle = C.ink; }
    });
    x.fillRect(M, H - 118, W - 2 * M, 2);
    x.textAlign = 'center'; x.fillStyle = C.dim; x.font = '26px "Special Elite", "Courier New", monospace';
    x.fillText('Read the whole issue at denizen-dismeigh.com/dispatch', W / 2, H - 70);
    return cv;
  };
  $('dp-img')?.addEventListener('click', async () => {
    if (!issue) return;
    say('Printing a copy…');
    try { await Promise.all([document.fonts.load('80px Anton'), document.fonts.load('30px "Special Elite"'), document.fonts.load('27px "Work Sans"')]); } catch {}
    let photo = null;
    if (issue.photo) photo = await new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = issue.photo.src; });
    let blob = null; try { blob = await new Promise(r => drawCard(issue, photo).toBlob(r, 'image/jpeg', 0.9)); } catch { blob = null; }
    if (!blob) { say('Couldn’t make the picture. Try again?'); return; }
    const name = `dismeigh-dispatch-${issue.month}.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file], title: `The Dismeigh Dispatch, ${issue.name}` }); say(''); return; } catch (e) { if (e?.name === 'AbortError') { say(''); return; } }
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); say('Saved. Check your downloads.');
  });

  // Letters to the editor
  const form = $('lt-form'), body = $('lt-body'), opened = Date.now();
  if (new URLSearchParams(location.search).get('to') === 'pluto') { const r = form?.querySelector('[value="pluto"]'); if (r) r.checked = true; }
  body?.addEventListener('input', () => { $('lt-count').textContent = `${body.value.length} / 400`; });
  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button'); btn.disabled = true; $('lt-status').textContent = 'Sending\u2026';
    try {
      const r = await fetch('/api/letters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: form.querySelector('[name="lt-to"]:checked')?.value || 'editor', name: $('lt-name').value, body: body.value, website: $('lt-website').value, elapsed: Date.now() - opened }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { const cat = form.querySelector('[name="lt-to"]:checked')?.value === 'pluto'; form.reset(); $('lt-count').textContent = '0 / 400'; $('lt-status').textContent = cat ? 'Sent to Pluto! He\u2019s thinking it over (napping). If the editor picks it, his answer prints in an upcoming issue.' : 'Sent! If the editor picks it, it\u2019ll be in an upcoming issue.'; }
      else { $('lt-status').textContent = d.error || 'Couldn\u2019t send it. Try again?'; if (d.field) $(d.field)?.focus(); }
    } catch { $('lt-status').textContent = 'Couldn\u2019t reach the site. Try again?'; }
    btn.disabled = false;
  });
})();
