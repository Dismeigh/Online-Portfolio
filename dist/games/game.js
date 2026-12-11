// One game's page (/games/<slug>/): numbers, verdict, stream history, Your Choice, quotes, lore and deaths (lib/games.js)
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('year').textContent = new Date().getFullYear();
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); } }, { threshold: 0.15 });
  document.querySelectorAll('.sweep').forEach(el => io.observe(el));
  const slug = (location.pathname.match(/^\/games\/([a-z0-9-]{1,64})\/?$/) || [])[1];
  const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const hm = m => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
  const STATUS = { playing: 'Playing now', beaten: 'Finished', next: 'Up next', dropped: 'Shelved' };
  const box = (k, title, inner) => `<section class="g-box" aria-labelledby="g-${k}"><h2 id="g-${k}" class="shelf-row-title">${title}</h2>${inner}</section>`;
  const gone = () => { $('g-name').textContent = 'Game not found'; $('g-sub').innerHTML = 'That game doesn&rsquo;t have a page (yet). Games get one at 6 hours.'; };
  if (!slug) return gone();
  fetch(`/api/games?slug=${slug}`).then(r => (r.ok ? r.json() : null)).then(g => {
    if (!g?.name) return gone();
    $('g-name').textContent = g.name;
    if (g.badges?.length) $('g-name').insertAdjacentHTML('afterend', `<p class="gl-badges g-badges">${g.badges.map(b => `<span class="gl-badge is-${esc(b.id)}">${esc(b.label)}</span>`).join('')}</p>`);
    $('g-sub').textContent = g.note || (g.first ? `First streamed ${day(g.first)}${g.last && g.last !== g.first ? `, most recently ${day(g.last)}` : ''}.` : '');
    const stat = (n, l) => `<div class="g-stat"><b>${n}</b><span>${l}</span></div>`;
    $('g-stats').innerHTML = stat(g.hours, 'hours in all') + stat(g.streams, `stream${g.streams === 1 ? '' : 's'}`) + (g.offHours ? stat(g.streamHours, 'on stream') + stat(g.offHours, 'off stream') : '')
      + (g.longest?.minutes ? stat(hm(g.longest.minutes), 'longest stream') : '')
      + (g.choiceWins ? stat(g.choiceWins, `Your Choice win${g.choiceWins === 1 ? '' : 's'}`) : '') + (g.deaths ? stat(g.deaths.total, 'deaths') : '');
    const B = [];
    if (g.verdict || g.backlog) {
      const v = g.verdict;
      B.push(box('verdict', 'The verdict', `${v ? `<p class="g-stars" aria-label="${v.score} out of 5">${'★'.repeat(v.score)}${'☆'.repeat(5 - v.score)}</p>${v.take ? `<p class="g-take">&ldquo;${esc(v.take)}&rdquo;${v.pluto ? ' <span class="g-pluto">(Pluto&rsquo;s take)</span>' : ''}</p>` : ''}` : ''}${g.backlog ? `<p class="g-status"><span class="gl-tag is-${esc(g.backlog.status)}">${esc(STATUS[g.backlog.status] || '')}</span>${g.backlog.note ? ` ${esc(g.backlog.note)}` : ''}</p>` : ''}`));
    }
    if (g.nights?.length) B.push(box('nights', 'Stream history', `<ol class="g-nights">${g.nights.map(n => `<li><span>${esc(day(n.day))}</span><span>${n.minutes ? esc(hm(n.minutes)) : ''}</span></li>`).join('')}</ol>`));
    if (g.choices?.length) B.push(box('choice', 'Your Choice', `<ul class="g-list">${g.choices.map(c => `<li>Chat picked it${c.pct ? ` with <b>${c.pct}%</b> of the vote` : ''}${c.against?.length ? ` over ${esc(c.against.join(', '))}` : ''} <span class="g-when">${esc(new Date(c.ended).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }))}</span></li>`).join('')}</ul>`));
    const clipOk = u => /^\/(api\/clipfile\?slot=\d&(poster=1&)?v=\d+|assets\/clips\/clip-0\d(-poster\.webp)?(\.mp4)?\?v=\d+)$/.test(u || '');
    const clips = (g.clips || []).filter(c => clipOk(c.src));
    if (clips.length) B.push(box('clips', 'Clips', `<ul class="g-clips">${clips.map(c => `<li><video controls muted playsinline preload="none"${clipOk(c.poster) ? ` poster="${esc(c.poster)}"` : ''} aria-label="${esc(c.label || `${g.name} clip`)}"><source src="${esc(c.src)}"></video>${c.label ? `<p class="g-when">${esc(c.label)}</p>` : ''}</li>`).join('')}</ul>`));
    if (g.quotes?.length) B.push(box('quotes', 'Said on stream', `<ul class="g-quotes">${g.quotes.map(q => `<li><blockquote>&ldquo;${esc(q.text)}&rdquo;</blockquote>${q.context ? `<p class="g-when">${esc(q.context)}</p>` : ''}</li>`).join('')}</ul><p class="g-more"><a href="/lore/#quotes">The whole Quote Board &rarr;</a></p>`));
    if (g.lore?.length) B.push(box('lore', 'Channel lore', `<dl class="g-lore">${g.lore.map(e => `<dt>${esc(e.term)}</dt><dd>${esc(e.what)}</dd>`).join('')}</dl>`));
    if (g.stats?.length) B.push(box('stats', 'Game stats', `<dl class="g-extras">${g.stats.map(x => `<div><dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd></div>`).join('')}</dl>`));
    if (g.extras?.items?.length) B.push(box('extras', esc(g.extras.title), `<dl class="g-extras">${g.extras.items.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${/^\/[a-z0-9/-]*$/.test(g.extras.link || '') ? `<p class="g-more"><a href="${g.extras.link}">${esc(g.extras.linkText || 'More')} &rarr;</a></p>` : ''}`));
    if (g.longest?.minutes && g.nights?.length > 1) B.push(box('longest', 'Marathon', `<p>Longest stream: <b>${esc(hm(g.longest.minutes))}</b> on ${esc(day(g.longest.day))}.</p>`));
    if (g.deaths) B.push(box('deaths', 'Casualty report', `<p>${g.deaths.total} deaths across ${g.deaths.runs} run${g.deaths.runs === 1 ? '' : 's'}. Worst run: <b>${g.deaths.worst}</b>.</p>`));
    $('g-body').innerHTML = B.join('');
  }).catch(gone);
})();
