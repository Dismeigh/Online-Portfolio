// Your Choice vote: viewers pick what Dismeigh streams on a Your Choice night. Draws into any element with data-tot
// ("card" on the home page, "full" on /vote/). One vote per person (you can switch); results show once you've voted.
(() => {
  const boxes = [...document.querySelectorAll('[data-tot]')]; if (!boxes.length) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const when = t => new Date(t).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: zone }).replace(':00', '');
  const nightOf = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '');
  const left = t => { const ms = t - Date.now(); if (ms <= 0) return 'closing now'; const h = Math.floor(ms / 3600000), d = Math.floor(h / 24); return d >= 1 ? `${d}d ${h % 24}h left` : h >= 1 ? `${h}h ${Math.floor(ms / 60000) % 60}m left` : `${Math.max(1, Math.floor(ms / 60000))}m left`; };
  let data = null, busy = false;
  const choice = (p, k) => {
    const r = p.result, n = r ? r.pct[k] : null, mine = p.mine === k, lead = r && r.total && n === Math.max(...r.pct);
    return `<button type="button" class="tot-pick${mine ? ' is-mine' : ''}${lead ? ' is-ahead' : ''}" data-pick="${k}" aria-pressed="${mine}">
      ${r ? `<span class="tot-fill" style="width:${n}%" aria-hidden="true"></span>` : ''}<span class="tot-label">${esc(p.options[k])}</span>${r ? `<span class="tot-pct">${n}%</span>` : ''}</button>`;
  };
  function draw() {
    for (const box of boxes) {
      const full = box.dataset.tot === 'full', wrap = box.closest('[data-tot-wrap]') || box, p = data?.poll, H = full ? 'h2' : 'h3';
      if (p) {
        wrap.hidden = false;
        box.innerHTML = `<${H} class="tot-q">${esc(p.prompt)}</${H}>
          <p class="tot-for">${p.streamDate ? `For the Your Choice stream on <b>${esc(nightOf(p.streamDate))}</b> · ` : ''}<span class="tot-left" data-closes="${p.closes}">${esc(left(p.closes))}</span></p>
          <div class="tot-picks tot-n${p.options.length}" role="group" aria-label="${esc(p.prompt)}">${p.options.map((_, k) => choice(p, k)).join('')}</div>
          <p class="tot-msg" role="status">${p.result ? `${p.result.total.toLocaleString()} vote${p.result.total === 1 ? '' : 's'} so far. Changed your mind? Tap another one.` : 'Tap one to vote and see how everyone else picked.'}</p>`;
      } else if (data?.picked) {
        wrap.hidden = false;
        box.innerHTML = `<${H} class="tot-q">Chat picked <span class="tot-win">${esc(data.picked.winner)}</span></${H}><p class="tot-for">${data.picked.streamDate ? `for the Your Choice stream on <b>${esc(nightOf(data.picked.streamDate))}</b>.` : ''} See you there!</p>`
          + (full && data.next ? `<p class="tot-msg">Next vote opens ${esc(when(data.next.opens))}.</p>` : '');
      } else if (full) {
        box.innerHTML = data?.next ? `<p class="tot-empty">The next vote opens <b>${esc(when(data.next.opens))}</b>${data.next.streamDate ? ` for the stream on ${esc(nightOf(data.next.streamDate))}` : ''}.</p>` : '<p class="tot-empty">No vote running right now. Check back before the next Your Choice stream!</p>';
      } else wrap.hidden = true;
      if (full) {
        const past = (data?.past || []).filter(x => x.total);
        const pastBox = document.getElementById('tot-past');
        if (pastBox) { pastBox.hidden = !past.length; pastBox.querySelector('ol').innerHTML = past.map(x => `<li><b>${esc(x.prompt)}</b>${x.streamDate ? ` <small>(${esc(nightOf(x.streamDate))})</small>` : ''}<span class="tot-past-opts">${x.options.map((o, i) => `<span class="${o === x.winner ? 'is-win' : ''}">${esc(o)} ${x.pct[i]}%</span>`).join(' <span class="tot-vs">·</span> ')}</span> <small>(${x.total.toLocaleString()} votes)</small></li>`).join(''); }
      }
    }
  }
  setInterval(() => document.querySelectorAll('.tot-left[data-closes]').forEach(el => { el.textContent = left(Number(el.dataset.closes)); if (Number(el.dataset.closes) < Date.now() - 2000 && !busy) { el.removeAttribute('data-closes'); load(); } }), 30000);
  async function load() {
    try { const r = await fetch('/api/thisorthat', { cache: 'no-store' }); if (r.ok) data = await r.json(); } catch {}
    draw();
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-tot] [data-pick]'); if (!b || busy || !data?.poll) return;
    const pick = Number(b.dataset.pick); if (data.poll.mine === pick) return;
    busy = true; b.closest('[data-tot]').querySelectorAll('[data-pick]').forEach(x => { x.disabled = true; });
    try {
      const r = await fetch('/api/thisorthat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ poll: data.poll.id, pick }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { data = d; draw(); }
      else { await load(); const m = document.querySelector('[data-tot] .tot-msg'); if (m) m.textContent = d.error || 'Couldn’t vote. Try again?'; }
    } catch { draw(); const m = document.querySelector('[data-tot] .tot-msg'); if (m) m.textContent = 'Couldn’t reach the site. Try again?'; }
    busy = false;
  });
  load();
})();
