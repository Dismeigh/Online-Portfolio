// Crew TV guide on /crew/: the next 7 days of Dismeigh's and the Crew's streams, grouped by day in the visitor's time zone.
(() => {
  const box = document.getElementById('cg-days'); if (!box) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  document.getElementById('cg-zone').textContent = zone.replace(/_/g, ' ');
  const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(t));
  const dayName = t => { const k = dayKey(t), today = dayKey(Date.now()), tom = dayKey(Date.now() + 86400000); return k === today ? 'Today' : k === tom ? 'Tomorrow' : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: zone }); };
  const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone }).replace(':00', '');
  fetch('/api/crewguide').then(r => (r.ok ? r.json() : null)).then(d => {
    const items = (d?.items || []).filter(x => !x.end || Date.parse(x.end) > Date.now());
    if (!items.length || !items.some(x => !x.me)) return;  // only worth showing once a friend has something on
    const days = new Map(); for (const x of items) { const k = dayKey(x.start); if (!days.has(k)) days.set(k, []); days.get(k).push(x); }
    box.innerHTML = [...days].map(([, list]) => `<section class="cg-day"><h3>${esc(dayName(list[0].start))}</h3><ul>${list.map(x => {
      const on = Date.parse(x.start) <= Date.now() && (!x.end || Date.parse(x.end) > Date.now());
      return `<li class="cg-item${x.me ? ' is-me' : ''}"><span class="cg-time">${esc(clock(x.start))}${on ? ' <b class="cg-on">on now?</b>' : ''}</span>
        <a class="cg-who" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.who)}</a>
        <span class="cg-what">${esc([x.game, x.title].filter(Boolean).join(' · ') || (x.source === 'usual' ? 'Usual stream night' : ''))}</span></li>`;
    }).join('')}</ul></section>`).join('');
    document.getElementById('guide').hidden = false;
  }).catch(() => {});
})();
