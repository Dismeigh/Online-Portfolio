// Mission patch drawing (Flight jacket and the Dispatch): window.MissionPatch.svg(patch) -> an embroidered-look SVG.
// patch = { shape: circle|shield|hex|diamond, color: [main, edge], icon, label, name, game? } from /api/patches.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hex = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#555555');
  const SHAPES = {
    circle: '<circle cx="100" cy="100" r="94"/>',
    shield: '<path d="M100 6 L186 28 L180 118 Q172 170 100 196 Q28 170 20 118 L14 28 Z"/>',
    hex: '<path d="M100 4 L184 52 L184 148 L100 196 L16 148 L16 52 Z"/>',
    diamond: '<path d="M100 4 Q104 4 108 8 L192 92 Q196 100 192 108 L108 192 Q100 198 92 192 L8 108 Q4 100 8 92 L92 8 Q96 4 100 4 Z"/>',
  };
  const ICONS = {
    ship: '<path d="M12 2c3 3 4 7 4 11l2.5 3.5-3.5 1-1-2.5h-4l-1 2.5-3.5-1L8 13c0-4 1-8 4-11z"/><circle cx="12" cy="9" r="1.8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    crew: '<circle cx="9" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.4"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M14.5 14c3 0 6 2 6 5"/>',
    flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-6 0 2 1 3 2 3 0-3-1-5 1-8z"/>',
    pad: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5"/><circle cx="16" cy="11" r=".9"/><circle cx="18.2" cy="14" r=".9"/>',
    check: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 12l3 3 5-6"/>',
    ghost: '<path d="M5 21V11a7 7 0 0114 0v10l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2z"/><circle cx="9.5" cy="11" r=".9"/><circle cx="14.5" cy="11" r=".9"/>',
    heart: '<path d="M12 20s-8-5-8-11a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z"/><path d="M12 7.5l-1.6 4 3 1-1.4 4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  };
  let n = 0;
  function svg(p, { title = true } = {}) {
    const id = `mp${++n}`, [main, edge] = (p.color || []).map(hex), shape = SHAPES[p.shape] || SHAPES.circle;
    const ribbon = String(p.game || p.name || '').toUpperCase(), label = String(p.label || '');
    const fit = (len, max, w = max * 9.2) => (len > max ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : '');
    const band = { circle: 128, shield: 92 }[p.shape] || 0;  // the name banner fits inside round and shield patches only
    return `<svg class="mpatch" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(p.name)} patch">${title ? `<title>${esc(p.name)}</title>` : ''}
<defs><pattern id="${id}t" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="${main}"/><rect width="2" height="5" fill="#000" opacity=".1"/></pattern>
<clipPath id="${id}c">${shape.replace(/^<(\w+) /, '<$1 transform="translate(100 100) scale(.84) translate(-100 -100)" ')}</clipPath></defs>
<g fill="${edge}" stroke="#000" stroke-opacity=".35" stroke-width="2">${shape}</g>
<g fill="url(#${id}t)" transform="translate(100 100) scale(.84) translate(-100 -100)">${shape}</g>
<g fill="none" stroke="#f3e6c8" stroke-opacity=".75" stroke-width="2.4" stroke-dasharray="5 4" transform="translate(100 100) scale(.78) translate(-100 -100)">${shape}</g>
<g clip-path="url(#${id}c)">
<g transform="translate(74 30) scale(2.15)" fill="none" stroke="#f3e6c8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[p.icon] || ICONS.star}</g>
<text x="100" y="${(label.length > 3 ? 128 : 132) + (band ? 0 : 14)}" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="${label.length > 3 ? 40 : 50}" fill="#f3e6c8" stroke="${edge}" stroke-width="1.5" paint-order="stroke"${fit(label.length, 6)}>${esc(label)}</text>
${band ? `<rect x="${100 - band / 2}" y="${band === 128 ? 144 : 140}" width="${band}" height="24" fill="${edge}" opacity=".92"/>
<text x="100" y="${band === 128 ? 161.5 : 157.5}" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="${band === 128 ? 14 : 12.5}" letter-spacing=".5" fill="#f3e6c8"${fit(ribbon.length, band === 128 ? 12 : 9, band - 14)}>${esc(ribbon)}</text>` : ''}
</g></svg>`;
  }
  window.MissionPatch = { svg };
})();
