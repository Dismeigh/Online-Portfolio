// Stream remote: the live co-pilot (lib/copilot.js). Asks the site every 45 seconds while this page is open and visible.
// Hints you close and thank-yous you tick off are remembered in this browser tab only (sessionStorage), for tonight.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'dm-copilot-seen';
  let seen = {}; try { seen = JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch {}
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(seen)); } catch {} };
  let last = null;
  function draw(d) {
    last = d;
    if (!d.live) { $('rm-cp-meta').textContent = ''; $('rm-cp-hints').innerHTML = '<li class="dash-note">Co-pilot wakes up a few minutes after you go live.</li>'; $('rm-cp-thanks-wrap').hidden = true; return; }
    $('rm-cp-meta').textContent = `${d.viewers} watching · ${d.elapsed >= 60 ? `${Math.floor(d.elapsed / 60)}h ${String(d.elapsed % 60).padStart(2, '0')}m` : `${d.elapsed} min`} live`;
    const hints = d.hints.filter(h => !seen[`h:${h.id}`]);
    $('rm-cp-hints').innerHTML = hints.length ? hints.map(h => `<li class="rm-hint rm-hint-${esc(h.kind)}"><span>${esc(h.text)}</span><button type="button" class="dash-btn dash-small" data-cp-hide="${esc(h.id)}" aria-label="Got it, hide this">Got it</button></li>`).join('')
      : '<li class="dash-note">All good. Nothing needs you right now.</li>';
    const thanks = d.thanks.filter(t => !seen[`t:${t.id}`]);
    $('rm-cp-thanks-wrap').hidden = !thanks.length;
    $('rm-cp-thanks').innerHTML = thanks.map(t => `<li><span>${esc(t.text)}</span><button type="button" class="dash-btn dash-small" data-cp-thank="${esc(t.id)}">Thanked</button></li>`).join('');
  }
  async function load() {
    if (document.hidden) return;
    try { const r = await fetch('/api/admin/copilot', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) draw(await r.json()); } catch {}
  }
  document.addEventListener('click', e => {
    const h = e.target.closest('[data-cp-hide]'), t = e.target.closest('[data-cp-thank]');
    if (h) seen[`h:${h.dataset.cpHide}`] = 1; else if (t) seen[`t:${t.dataset.cpThank}`] = 1; else return;
    keep(); if (last) draw(last);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load(); setInterval(load, 45000);
})();
