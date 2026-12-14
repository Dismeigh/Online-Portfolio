// Viewer suggestion forms (Quote Board on the Lore page, clips on the home page). Posts to /api/suggest.
(() => {
  document.querySelectorAll('form[data-suggest]').forEach(form => {
    const opened = Date.now(), kind = form.dataset.suggest, msg = form.querySelector('.suggest-msg'), btn = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form)); data.kind = kind; data.elapsed = Date.now() - opened;
      const d = await window.dmSubmit({ btn, msg, url: '/api/suggest', data, ok: kind === 'quote' ? 'Sent! If it makes the Quote Board, you’ll see it here.' : 'Sent! Thanks for the clip.' });
      if (d) form.reset();
    });
  });
})();
