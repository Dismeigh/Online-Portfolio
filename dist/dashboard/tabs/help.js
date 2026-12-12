// Dashboard: the Help tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  // ---------- Help search ----------
  $('help-find').addEventListener('input', () => {
    const q = $('help-find').value.trim().toLowerCase(); let shown = 0;
    document.querySelectorAll('.dash-help-item').forEach(d => { const hit = !q || d.textContent.toLowerCase().includes(q); d.hidden = !hit; d.open = !!q && hit; if (hit) shown++; });
    document.querySelectorAll('.dash-help h3').forEach(h => { let n = h.nextElementSibling, any = false; while (n && n.matches('.dash-help-item')) { if (!n.hidden) any = true; n = n.nextElementSibling; } h.hidden = !any; });
    $('help-none').hidden = shown > 0;
  });
