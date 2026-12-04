// Ghost tracker page (/ghosts/): stats from /api/ghosts?stats=1. Rounds are logged by Dismeigh; chat guesses come from
// Dismeigh’s chat while guessing is open (see lib/ghosts.js).
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = v => Number(v || 0).toLocaleString('en-US');
  const ago = t => { const d = Math.round((Date.now() - t) / 86400000); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); };
  fetch('/api/ghosts?stats=1').then(r => r.json()).then(d => {
    const s = d.stats;
    if (!s || !s.total) { $('gh-empty').textContent = 'No hunts logged yet. The first case file opens on the next Phasmophobia stream.'; return; }
    $('gh-empty').hidden = true; $('gh-body').hidden = false;
    $('gh-tiles').innerHTML = [
      [n(s.total), 'hunts logged'], [`${s.accuracy}%`, `right (${s.right} of ${s.guessed} guesses)`], [n(s.best), `best streak${s.streak ? ` · ${s.streak} right now` : ''}`],
      [n(s.deaths), s.deaths === 1 ? 'death' : 'deaths'], [`$${n(s.money)}`, 'earned'],
    ].map(([big, small]) => `<li><b>${esc(big)}</b><span>${esc(small)}</span></li>`).join('');
    const v = s.vs;
    $('gh-vs').innerHTML = v.rounds ? `<p class="gh-score"><span>Dismeigh <b>${v.dismeigh}</b></span><i>vs</i><span><b>${v.chat}</b> Chat</span></p>
      <p class="gh-small">Out of ${v.rounds} hunt${v.rounds === 1 ? '' : 's'} where both guessed. Chat&rsquo;s guess is whatever most of chat picked. ${v.dismeigh > v.chat ? 'The captain leads.' : v.chat > v.dismeigh ? 'Chat is winning. Pluto is embarrassed.' : 'Dead even.'}</p>`
      : '<p class="gh-small">Starts once chat guesses on a hunt.</p>';
    $('gh-lb').innerHTML = s.board.length ? s.board.map(x => `<li><span class="gh-name">${esc(x.name)}</span><b>${n(x.right)}</b><span class="gh-of">of ${n(x.total)} · ${x.pct}%</span></li>`).join('') : '<li class="gh-none">No chat guesses yet. Be the first!</li>';
    $('gh-mix').innerHTML = s.mixups.length ? s.mixups.map(m => `<li>Called a <b>${esc(m.ghost)}</b> a ${esc(m.as)}${m.n > 1 ? ` <span class="gh-x">×${m.n}</span>` : ''}</li>`).join('') : '<li class="gh-none">No wrong calls yet. Suspicious.</li>';
    $('gh-maps').innerHTML = s.maps.map(m => `<li>${esc(m.map)} <span class="gh-x">${m.n}</span></li>`).join('');
    $('gh-crew').innerHTML = s.crew.length ? s.crew.map(c => `<li>With <b>${esc(c.name)}</b> <span class="gh-x">${c.n}</span></li>`).join('') : '';
    $('gh-by').innerHTML = s.ghosts.map(g => `<tr><th scope="row">${esc(g.ghost)}</th><td>${g.seen}</td><td>${g.guessed ? `${Math.round(g.right / g.guessed * 100)}% <span class="gh-x">(${g.right}/${g.guessed})</span>` : '—'}</td></tr>`).join('');
    $('gh-recent').innerHTML = s.recent.map(r => `<li><b>${esc(r.ghost)}</b>${r.guess ? (r.guess === r.ghost ? ' <span class="gh-ok">✓ called it</span>' : ` <span class="gh-no">guessed ${esc(r.guess)}</span>`) : ''}
      <span class="gh-meta">${esc([r.map, r.level, ago(r.at)].filter(Boolean).join(' · '))}${r.died ? ' · \u{1F480}' : ''}${r.crew.length ? ` · with ${esc(r.crew.join(', '))}` : ''}${r.chatTop ? ` · chat said ${esc(r.chatTop)}` : ''}</span></li>`).join('');
  }).catch(() => { $('gh-empty').textContent = 'Couldn’t load the case files. Try again in a bit.'; });
})();
