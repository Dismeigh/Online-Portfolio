// Game library (/games/): cover tiles for every game with 6+ hours (lib/games.js), with filters and sorting
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('year').textContent = new Date().getFullYear();
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); } }, { threshold: 0.15 });
  document.querySelectorAll('.sweep').forEach(el => io.observe(el));
  const STATUS = { playing: 'Playing now', beaten: 'Finished', next: 'Up next', dropped: 'Shelved' };
  const stars = n => (n ? `<span class="gl-stars" aria-label="${n} out of 5">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>` : '');
  const when = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '');
  let games = [], filter = 'all';
  const draw = () => {
    const sort = $('gl-sort').value;
    let list = games.filter(g => filter === 'all' || g.status === filter);
    list = [...list].sort(sort === 'az' ? (a, b) => a.name.localeCompare(b.name) : sort === 'recent' ? (a, b) => (b.last || '').localeCompare(a.last || '') : (a, b) => b.hours - a.hours);
    $('gl-grid').innerHTML = list.map(g => `<li class="gl-card"><a href="/games/${esc(g.slug)}/">
      <span class="gl-name">${esc(g.name)}</span>
      ${(g.badges || []).length ? `<span class="gl-badges">${g.badges.map(b => `<span class="gl-badge is-${esc(b.id)}">${esc(b.label)}</span>`).join('')}</span>` : ''}
      ${g.status || g.choiceWins ? `<span class="gl-tags">${g.status ? `<span class="gl-tag is-${esc(g.status)}">${esc(STATUS[g.status] || '')}</span>` : ''}${g.choiceWins ? `<span class="gl-tag is-choice">Your Choice winner</span>` : ''}</span>` : ''}
      <span class="gl-hours"><b>${g.hours}</b> hours</span>
      <span class="gl-meta">${g.streams} stream${g.streams === 1 ? '' : 's'}${g.clipCount ? ` &middot; ${g.clipCount} clip${g.clipCount === 1 ? '' : 's'}` : ''}${g.last ? ` &middot; last played ${esc(when(g.last))}` : ''}</span>
      ${stars(g.verdict)}</a></li>`).join('');
    $('gl-empty').hidden = !!list.length;
    if (!list.length && games.length) $('gl-empty').textContent = 'Nothing in this group right now.';
  };
  document.querySelectorAll('.gl-chip').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.f; document.querySelectorAll('.gl-chip').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw();
  }));
  $('gl-sort').addEventListener('change', draw);
  fetch('/api/games').then(r => (r.ok ? r.json() : null)).then(d => {
    games = (d?.games || []).filter(g => /^[a-z0-9-]{1,64}$/.test(g.slug));
    $('gl-tools').hidden = !games.length; draw();
  }).catch(() => { $('gl-empty').hidden = false; });
})();
