// One Signal entry as a list item (homepage and /signal/). Text only, never HTML from the feed.
window.dismeighSignalItem = it => {
  const li = document.createElement('li'); li.className = `sig-item${it.pinned ? ' is-pinned' : ''}`;
  const meta = document.createElement('p'); meta.className = 'sig-meta';
  const cat = Object.assign(document.createElement('span'), { className: `sig-cat sig-cat-${String(it.cat).replace(/[^a-z]/g, '')}`, textContent: it.catName || 'News' });
  const when = document.createElement('time'); const t = Date.parse(it.date);
  if (Number.isFinite(t)) { when.dateTime = new Date(t).toISOString(); when.textContent = new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
  meta.append(cat, when);
  if (it.pinned) meta.append(Object.assign(document.createElement('span'), { className: 'sig-pin', textContent: 'Pinned' }));
  const h = Object.assign(document.createElement('h3'), { className: 'sig-title', textContent: it.title });
  li.append(meta, h);
  if (it.text) li.append(Object.assign(document.createElement('p'), { className: 'sig-text', textContent: it.text }));
  const href = String(it.link || '');
  if (/^\/(?!\/)/.test(href) || /^https:\/\//.test(href)) {
    const a = Object.assign(document.createElement('a'), { className: 'sig-go', href, textContent: `${it.label || 'Take a look'} →` });
    if (/^https:/.test(href)) a.rel = 'noopener';
    li.append(a);
  }
  return li;
};
