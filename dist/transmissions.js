// Transmissions: turns a post's text into page elements. The text is never treated as HTML: every piece becomes a
// DOM node with textContent, and links only go to https:// addresses or pages on this site.
// Marks: "## Heading", "### Smaller heading", "- list item", "1. numbered item", "> quote", "---" (a divider),
// **bold**, *italic*, [link text](https://...). A blank line starts a new paragraph.
(() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const safeHref = u => { const s = String(u || '').trim(); if (/^\/(?!\/)[^\s]*$/.test(s)) return s; try { const x = new URL(s); return x.protocol === 'https:' && !x.username && !x.password ? x.href : ''; } catch { return ''; } };
  // **bold**, *italic*, [text](url): anything else stays as plain text
  const inline = (s, out) => {
    const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]{1,200})\]\(([^)\s]{1,300})\)/g;
    let last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) out.append(s.slice(last, m.index));
      if (m[1] != null) out.append(el('strong', '', m[1]));
      else if (m[2] != null) out.append(el('em', '', m[2]));
      else {
        const href = safeHref(m[4]);
        if (href) { const a = el('a', '', m[3]); a.href = href; if (/^https:/.test(href)) { a.rel = 'noopener noreferrer'; a.target = '_blank'; } out.append(a); }
        else out.append(m[0]);
      }
      last = re.lastIndex;
    }
    if (last < s.length) out.append(s.slice(last));
    return out;
  };
  window.dismeighRenderPost = text => {
    const frag = document.createDocumentFragment();
    for (const block of String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
      const lines = block.split('\n').map(l => l.trimEnd()).filter(l => l.trim());
      if (!lines.length) continue;
      const first = lines[0].trim();
      if (/^---+$/.test(first) && lines.length === 1) { frag.append(el('hr')); continue; }
      if (/^###\s+/.test(first) && lines.length === 1) { frag.append(inline(first.replace(/^###\s+/, ''), el('h3'))); continue; }
      if (/^##\s+/.test(first) && lines.length === 1) { frag.append(inline(first.replace(/^##\s+/, ''), el('h2'))); continue; }
      if (lines.every(l => /^\s*[-*]\s+/.test(l))) { const ul = el('ul'); lines.forEach(l => ul.append(inline(l.replace(/^\s*[-*]\s+/, ''), el('li')))); frag.append(ul); continue; }
      if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) { const ol = el('ol'); lines.forEach(l => ol.append(inline(l.replace(/^\s*\d+[.)]\s+/, ''), el('li')))); frag.append(ol); continue; }
      if (lines.every(l => /^\s*>/.test(l))) { const q = el('blockquote'); q.append(inline(lines.map(l => l.replace(/^\s*>\s?/, '')).join(' '), el('p'))); frag.append(q); continue; }
      const p = el('p'); lines.forEach((l, i) => { if (i) p.append(el('br')); inline(l.trim(), p); }); frag.append(p);
    }
    return frag;
  };
  const DATE = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
  window.dismeighPostDate = t => (t ? DATE.format(t) : '');
  // A card for the list page
  window.dismeighPostCard = p => {
    const li = el('li', 'tx-card'), a = el('a', 'tx-card-link'); a.href = `/transmissions/${p.slug}/`;
    if (p.cover) { const img = el('img', 'tx-card-img'); img.src = p.cover.src; img.alt = p.cover.alt || ''; img.width = p.cover.w; img.height = p.cover.h; img.loading = 'lazy'; img.decoding = 'async'; a.append(img); }
    const meta = el('p', 'tx-meta'); meta.append(el('span', 'tx-cat', p.categoryName), el('span', '', ` ${window.dismeighPostDate(p.date)} · ${p.minutes} min read`));
    if (p.state) meta.append(el('span', 'tx-state', ` · ${p.state}`));
    a.append(meta, el('h2', 'tx-title', p.title));
    if (p.summary) a.append(el('p', 'tx-summary', p.summary));
    li.append(a); return li;
  };
})();
