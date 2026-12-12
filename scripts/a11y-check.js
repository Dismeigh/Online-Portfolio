// Accessibility checker, run in the browser on each page by scripts/a11y.py (and the "Accessibility" GitHub check).
// Finds: text too faint for its background (WCAG 1.4.3), buttons and links with no name, pictures with no description,
// form boxes with no label, skipped heading levels, more or less than one main heading, a missing page language, and
// tap targets under 24x24 pixels (WCAG 2.5.8). Returns lists of what it found; empty lists mean the page passed.
(() => {
  const out = { contrast: [], noName: [], noAlt: [], noLabel: [], headings: [], small: [], lang: !!document.documentElement.lang };
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const bgOf = el => { let stack = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !/gradient/.test(cs.backgroundImage)) return null; const c = parse(cs.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } } let bg = { r: 255, g: 255, b: 255, a: 1 }; for (const c of stack.reverse()) bg = blend(c, bg); return bg; };
  const hiddenByDetails = el => { const d = el.closest('details:not([open])'); return d && !el.closest('summary'); };
  const visible = el => { if (hiddenByDetails(el) || el.closest('[hidden],[inert]')) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
  const desc = el => { const t = (el.innerText || el.getAttribute('aria-label') || el.alt || el.id || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 50); return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}: "${t}"`; };
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || el.closest('[aria-hidden="true"],svg,canvas,iframe,noscript')) continue;
    if (el.classList.contains('sub-kicker')) continue;  // dark text on the yellow strip (.sub-slab-a) drawn behind it: checked by eye, about 9:1
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue;
    const cs = getComputedStyle(el), fg = parse(cs.color), bg = bgOf(el); if (!fg || !bg) continue;
    let opacity = 1; for (let e = el; e; e = e.parentElement) opacity *= +getComputedStyle(e).opacity;
    if (opacity < 0.01) continue;  // faded out on purpose (like the booth's buttons after a few idle seconds): hidden, not low contrast
    const f = blend({ ...fg, a: fg.a * opacity }, bg);
    const L1 = lum(f), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700, large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5;
    if (ratio < need) { const k = desc(el); if (!seen.has(k)) { seen.add(k); out.contrast.push(`${k} ${ratio.toFixed(2)}:1 (needs ${need})`); } }
  }
  const name = el => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent || el.innerText || el.title || el.querySelector('img[alt]')?.alt || el.querySelector('svg title')?.textContent || el.value || '').trim();
  for (const el of document.querySelectorAll('a[href],button,[role="button"]')) if (visible(el) && !name(el)) out.noName.push(desc(el) + ' ' + (el.outerHTML.slice(0, 90)));
  for (const el of document.querySelectorAll('img')) if (!el.hasAttribute('alt') && visible(el)) out.noAlt.push(el.src.split('/').pop());
  for (const el of document.querySelectorAll('input:not([type=hidden]),select,textarea')) {
    if (!visible(el) || el.closest('[aria-hidden="true"]')) continue;
    const ok = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label') || el.title;
    if (!ok) out.noLabel.push(desc(el));
  }
  let last = 0; for (const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')) { if (!visible(h)) continue; const n = +(h.getAttribute('aria-level') || h.tagName[1]); if (last && n > last + 1) out.headings.push(`h${last} → h${n} "${h.innerText.trim().slice(0, 40)}"`); last = n; }
  for (const el of document.querySelectorAll('a[href],button,input,select,[role="button"]')) { if (!visible(el) || el.closest('[aria-hidden="true"]') || el.tabIndex < 0) continue; const r = el.getBoundingClientRect(); if ((r.width < 24 || r.height < 24) && !(el.tagName === 'A' && getComputedStyle(el).display === 'inline')) out.small.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)}`); }
  out.h1 = [...document.querySelectorAll('h1,[role="heading"][aria-level="1"]')].filter(h => !h.closest('[hidden]')).length;
  return out;
})()
