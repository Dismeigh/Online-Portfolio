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
    $('dp-vol').textContent = `Vol. 1 · No. ${d.issue}`;
    $('dp-date').textContent = `${d.name}${d.early ? ' (early edition)' : ''}`;
    $('dp-early').hidden = !d.early;
    $('dp-head').textContent = d.headline; $('dp-deck').textContent = d.deck;
    document.title = `${d.name} | The Dismeigh Dispatch`;
    const S = [];
    if (d.note) S.push(story('From the captain’s desk', '', `<p class="dp-note">${esc(d.note).replace(/\n/g, '<br>')}</p><p class="dp-sig">&mdash; Dismeigh</p>`));
    const s = d.streams;
    S.push(story('Stream report', s.count ? `${s.count} stream${s.count === 1 ? '' : 's'}${s.minutes ? `, ${hours(s.minutes)} on air` : ''}` : 'Off the air',
      s.count ? `${s.games.length ? `<p>On the screen: ${s.games.map(g => `<b>${esc(g.game)}</b>${g.n > 1 ? ` (${g.n} nights)` : ''}`).join(', ')}.</p>` : ''}${s.follows || s.subs ? `<p>New crew: ${[s.follows ? `<b>${n(s.follows)}</b> follow${s.follows === 1 ? '' : 's'}` : '', s.subs ? `<b>${n(s.subs)}</b> new sub${s.subs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}. Welcome aboard!</p>` : ''}`
        : '<p>No streams logged this month. The ship drifted quietly. Pluto approved.</p>'));
    if (d.ghosts) { const g = d.ghosts; S.push(story('Ghost desk', `${g.hunts} hunt${g.hunts === 1 ? '' : 's'}${g.guessed ? `, ${g.right} called right` : ''}`,
      `${g.vs ? `<p>Dismeigh vs. Chat: <b>${g.vs.me}</b> to <b>${g.vs.chat}</b>.</p>` : ''}<p>Ghost of the month: the <b>${esc(g.common)}</b>, spotted most often.</p>${g.mixup ? `<p>Most embarrassing call: a <b>${esc(g.mixup.ghost)}</b> written down as a ${esc(g.mixup.as)}.</p>` : ''}${g.champ ? `<p class="dp-champ">Guesser of the month: <b>${esc(g.champ.name)}</b>, ${g.champ.right} right of ${g.champ.total}.</p>` : ''}<p><a href="/ghosts/">The full case files &rarr;</a></p>`)); }
    if (d.choices?.length) S.push(story('Your Choice', d.choices.length === 1 ? `Chat picked ${d.choices[0].winner}` : 'Chat’s picks', `<ul>${d.choices.map(c => `<li><b>${esc(c.winner)}</b>${c.pct ? ` with ${c.pct}% of the vote` : ''}${c.date ? ` (${esc(new Date(`${c.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }))})` : ''}</li>`).join('')}</ul><p><a href="/vote/">Vote on the next one &rarr;</a></p>`));
    if (d.clip) S.push(story('Clip of the month', `Clip #${d.clip.n} takes the crown`, `<p>Voted best of the month by visitors. <a href="/#clip-${encodeURIComponent(d.clip.n)}">Watch it on the home page &rarr;</a></p>`));
    if (d.deaths) S.push(story('Casualty report', `${n(d.deaths.total)} deaths`, `<p>The most dangerous place on the ship: <b>${esc(d.deaths.worst.game)}</b>, with ${n(d.deaths.worst.count)}. Thoughts and prayers.</p>`));
    if (d.letters?.length) S.push(story('Letters to the editor', '', d.letters.map(l => `<div class="dp-letter"><p>${esc(l.body)}</p><p class="dp-from">&mdash; ${esc(l.name)}</p>${l.reply ? `<p class="dp-reply"><b>${esc(l.replyBy || 'Dismeigh')}:</b> ${esc(l.reply).replace(/\n/g, '<br>')}</p>` : ''}</div>`).join('')));
    if (d.news?.length) S.push(story('Ship news', '', `<ul>${d.news.map(x => `<li><b>${x.link ? `<a href="${esc(x.link)}">${esc(x.title)}</a>` : esc(x.title)}</b>: ${esc(x.text)}</li>`).join('')}</ul>`));
    if (d.next?.length) S.push(story('Coming up', '', `<ul>${d.next.map(e => `<li>${esc(new Date(e.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: zone }).replace(':00', ''))}: <b>${esc(e.title)}</b></li>`).join('')}</ul><p><a href="/#schedule">Full schedule &rarr;</a></p>`));
    S.push(story('Pluto’s horoscope', '', `<p class="dp-quote">${esc(d.horoscope)}</p>`));
    S.push(story('Classifieds', '', `<p class="dp-ad">${esc(d.classified)}</p><p class="dp-ad">NOW PLAYING on the ship&rsquo;s speakers: music by <b>Xssy</b>.</p>`));
    $('dp-cols').innerHTML = S.join('');
    if (d.months.length > 1) { $('dp-archive').hidden = false; $('dp-issues').innerHTML = d.months.map(x => `<li>${x === d.month ? `<b>${esc(new Date(`${x}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</b>` : `<a href="/dispatch/?m=${x}">${esc(new Date(`${x}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</a>`}</li>`).join(''); }
  }).catch(() => { $('dp-date').textContent = 'The presses jammed. Try again in a bit.'; });

  // Letters to the editor
  const form = $('lt-form'), body = $('lt-body'), opened = Date.now();
  body?.addEventListener('input', () => { $('lt-count').textContent = `${body.value.length} / 400`; });
  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button'); btn.disabled = true; $('lt-status').textContent = 'Sending\u2026';
    try {
      const r = await fetch('/api/letters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('lt-name').value, body: body.value, website: $('lt-website').value, elapsed: Date.now() - opened }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { form.reset(); $('lt-count').textContent = '0 / 400'; $('lt-status').textContent = 'Sent! If the editor picks it, it\u2019ll be in an upcoming issue.'; }
      else { $('lt-status').textContent = d.error || 'Couldn\u2019t send it. Try again?'; if (d.field) $(d.field)?.focus(); }
    } catch { $('lt-status').textContent = 'Couldn\u2019t reach the site. Try again?'; }
    btn.disabled = false;
  });
})();
