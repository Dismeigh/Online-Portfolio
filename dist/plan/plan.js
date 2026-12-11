// Collab planner, friend's side (/plan/?k=...): pick yes / maybe / no for each night. See lib/collabplan.js.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const k = new URLSearchParams(location.search).get('k') || '';
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // A night is "YYYY-MM-DD HH:MM" in Eastern time; show it in the friend's own time zone too
  const toMs = (date, time) => { const guess = Date.parse(`${date}T${time}:00Z`); const off = (d => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).map(x => [x.type, x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - d.getTime(); })(new Date(guess)); return guess - off; };
  const show = (ms, z) => new Date(ms).toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: z, timeZoneName: 'short' }).replace(':00', '');
  let data = null, answers = {};
  const LABEL = { yes: 'Yes', maybe: 'Maybe', no: 'No' };
  function draw() {
    const p = data.plan, eastern = zone === 'America/New_York';
    $('pl-title').textContent = p.title;
    $('pl-lede').textContent = `Hi ${data.me.name}! Dismeigh wants to stream together. Which of these nights work for you?`;
    $('pl-zone').textContent = zone.replace(/_/g, ' ');
    if (p.note) { $('pl-note').hidden = false; $('pl-note').textContent = p.note; }
    if (p.decided) { const ms = toMs(p.decided.date, p.decided.time); $('pl-decided').hidden = false; $('pl-decided').textContent = `Locked in: ${show(ms, zone)}. See you then!`; }
    $('pl-nights').innerHTML = p.nights.map(n => {
      const key = `${n.date} ${n.time}`, ms = toMs(n.date, n.time), mine = answers[key];
      const who = data.others.filter(o => o.answers[key] === 'yes').map(o => o.name), maybe = data.others.filter(o => o.answers[key] === 'maybe').map(o => o.name);
      return `<li class="pl-night${p.decided && p.decided.date === n.date && p.decided.time === n.time ? ' is-picked' : ''}"><div class="pl-when"><b>${esc(show(ms, zone))}</b>${eastern ? '' : `<span>${esc(show(ms, 'America/New_York'))} for Dismeigh</span>`}<span>About ${Math.round(p.minutes / 60 * 10) / 10} hours</span></div>
        <div class="pl-pick" role="radiogroup" aria-label="${esc(show(ms, zone))}">${['yes', 'maybe', 'no'].map(a => `<button type="button" role="radio" aria-checked="${mine === a}" class="pl-a pl-${a}${mine === a ? ' is-on' : ''}" data-k="${esc(key)}" data-a="${a}">${LABEL[a]}</button>`).join('')}</div>
        ${who.length || maybe.length ? `<p class="pl-others">${who.length ? `Yes: ${who.map(esc).join(', ')}` : ''}${who.length && maybe.length ? ' &middot; ' : ''}${maybe.length ? `Maybe: ${maybe.map(esc).join(', ')}` : ''}</p>` : ''}</li>`;
    }).join('');
  }
  $('pl-nights')?.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; answers[b.dataset.k] = b.dataset.a; draw(); $('pl-status').textContent = 'Not saved yet.'; });
  $('pl-save')?.addEventListener('click', async () => {
    $('pl-save').disabled = true;
    try {
      const r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, answers, note: $('pl-msg-in').value }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { data = d; answers = { ...d.me.answers }; draw(); $('pl-status').textContent = 'Saved! Thanks. You can change it any time with this same link.'; }
      else $('pl-status').textContent = d.error || 'Couldn’t save. Try again?';
    } catch { $('pl-status').textContent = 'Couldn’t reach the site. Try again?'; }
    $('pl-save').disabled = false;
  });
  (async () => {
    if (!k) { $('pl-lede').textContent = 'This page needs the personal link Dismeigh sent you.'; return; }
    try {
      const r = await fetch(`/api/plan?k=${encodeURIComponent(k)}`, { cache: 'no-store' }); const d = await r.json().catch(() => ({}));
      if (!r.ok) { $('pl-lede').textContent = d.error || 'This link doesn’t work anymore.'; return; }
      data = d; answers = { ...d.me.answers }; $('pl-msg-in').value = d.me.note || ''; $('pl-body').hidden = false; draw();
    } catch { $('pl-lede').textContent = 'Couldn’t reach the site. Try again in a bit.'; }
  })();
})();
