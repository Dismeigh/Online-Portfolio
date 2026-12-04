// This or that: draws the weekly two-choice vote into any element with data-tot ("card" on the home page, "full" on
// /vote/). One vote per person per question (you can switch); results show once you've voted. See lib/thisorthat.js.
(() => {
  const boxes = [...document.querySelectorAll('[data-tot]')]; if (!boxes.length) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let data = null, busy = false;
  const choice = (p, k) => {
    const label = k ? p.b : p.a, r = p.result, n = r ? (k ? r.b : r.a) : null, mine = p.mine === k;
    return `<button type="button" class="tot-pick${mine ? ' is-mine' : ''}${r && n > (k ? r.a : r.b) ? ' is-ahead' : ''}" data-pick="${k}" aria-pressed="${mine}">
      ${r ? `<span class="tot-fill" style="width:${n}%" aria-hidden="true"></span>` : ''}
      <span class="tot-label">${esc(label)}</span>${r ? `<span class="tot-pct">${n}%</span>` : ''}</button>`;
  };
  function draw() {
    for (const box of boxes) {
      const full = box.dataset.tot === 'full', p = data?.poll, wrap = box.closest('[data-tot-wrap]') || box;
      if (!p) { if (full) box.innerHTML = '<p class="tot-empty">No vote running right now. Check back soon!</p>'; else wrap.hidden = true; }
      else {
        wrap.hidden = false;
        box.innerHTML = `<${full ? 'h2' : 'h3'} class="tot-q">${esc(p.prompt)}</${full ? 'h2' : 'h3'}>
          <div class="tot-picks" role="group" aria-label="${esc(p.prompt)}">${choice(p, 0)}<span class="tot-or" aria-hidden="true">or</span>${choice(p, 1)}</div>
          <p class="tot-msg" role="status">${p.result ? `${p.result.total.toLocaleString()} vote${p.result.total === 1 ? '' : 's'} so far. Changed your mind? Tap the other one.` : 'Tap one to vote and see how everyone else picked.'}</p>`;
      }
      if (full) {
        const past = (data?.past || []).filter(x => x.result.total);
        const pastBox = document.getElementById('tot-past');
        if (pastBox) { pastBox.hidden = !past.length; pastBox.querySelector('ol').innerHTML = past.map(x => `<li><b>${esc(x.prompt)}</b> <span class="${x.result.a >= x.result.b ? 'is-win' : ''}">${esc(x.a)} ${x.result.a}%</span> <span class="tot-vs">vs</span> <span class="${x.result.b > x.result.a ? 'is-win' : ''}">${esc(x.b)} ${x.result.b}%</span> <small>(${x.result.total.toLocaleString()} votes)</small></li>`).join(''); }
      }
    }
  }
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
