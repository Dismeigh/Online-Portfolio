// Turns game names into links to their Game library page (/games/<slug>/), wherever a page marks a name with
// data-game="..." (Shelf, lore and Quote Board, the Dispatch). Names without a page stay plain text.
(() => {
  const key = s => String(s || '').toLowerCase().normalize('NFKD').replace(/^the\s+/, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  let map = null;
  const apply = () => {
    if (!map?.size) return;
    document.querySelectorAll('[data-game]:not([data-gl])').forEach(el => {
      el.dataset.gl = '1';
      const slug = map.get(key(el.dataset.game)); if (!slug || el.closest('a')) return;
      const a = document.createElement('a'); a.href = `/games/${slug}/`; a.className = 'game-link'; a.textContent = el.textContent; el.replaceChildren(a);
    });
  };
  fetch('/api/games?links=1').then(r => (r.ok ? r.json() : null)).then(d => {
    map = new Map((d?.links || []).filter(l => /^[a-z0-9-]{1,64}$/.test(l.slug)).map(l => [l.key, l.slug]));
    if (!map.size) return;
    apply(); let t = 0;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(apply, 50); }).observe(document.body, { childList: true, subtree: true });
  }).catch(() => {});
})();
