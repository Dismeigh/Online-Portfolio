// Flight jacket (/patches/): mission patches from /api/patches (lib/patches.js), drawn by /patches/patch.js
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('year').textContent = new Date().getFullYear();
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); } }, { threshold: 0.15 });
  document.querySelectorAll('.sweep').forEach(el => io.observe(el));
  const when = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const draw = d => {
    const P = window.MissionPatch;
    $('pj-count').textContent = d.count ? `${d.count} patch${d.count === 1 ? '' : 'es'} sewn on so far.` : '';
    $('pj-grid').innerHTML = d.earned.map((p, i) => `<li class="pj-patch${i === 0 ? ' pj-newest' : ''}" id="patch-${esc(p.id)}">${P.svg(p)}<b>${esc(p.name)}</b><span>${esc(p.desc)}</span><time datetime="${esc(p.earned)}">Earned ${esc(when(p.earned))}</time></li>`).join('');
    $('pj-empty').hidden = d.earned.length > 0;
    $('pj-next').innerHTML = d.next.map(p => {
      const pct = Math.max(0, Math.min(100, Math.round(p.have / p.need * 100)));
      const sub = p.on ? `On ${when(p.on)}` : p.progress || '';
      return `<li class="pj-locked">${P.svg(p, { title: false })}<div><b>${esc(p.name)}</b><span>${esc(p.desc)}</span>${p.on ? '' : `<span class="pj-bar" role="progressbar" aria-label="${esc(p.name)} progress" aria-valuemin="0" aria-valuemax="${p.need}" aria-valuenow="${p.have}"><i style="width:${pct}%"></i></span>`}<small>${esc(sub)}</small></div></li>`;
    }).join('');
    $('pj-next-h').hidden = !d.next.length;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  };
  const go = () => fetch('/api/patches').then(r => (r.ok ? r.json() : Promise.reject())).then(draw).catch(() => { $('pj-count').textContent = 'The jacket is in the wash. Try again in a bit.'; });
  if (window.MissionPatch) go(); else addEventListener('load', go, { once: true });
})();
