// Thumbnail maker (dashboard, Streams tab): a 1280 x 720 YouTube thumbnail from a screenshot, with big title text in
// the site's style, an optional game tag, episode badge and Pluto. Everything happens in this browser: the screenshot
// is never uploaded anywhere.
(() => {
  const $ = id => document.getElementById(id);
  if (!$('th-canvas')) return;
  const W = 1280, H = 720, cv = $('th-canvas'), x = cv.getContext('2d');
  const SIT = [".........o...o..", "........opo.opo.", "........ooowooo.", ".......ooeowoeoo", ".......oowwpwwoo", "........owwwwwo.", "....ooooooowwwo.", "...ooddooddwwwo.", "..oooddooowwwoo.", "o.ooooooooowwwo.", "o.ooooooooowwwo.", ".oooooooooowwwo.", "..ww.ww...ww.ww."];
  const COL = { o: '#7a808c', d: '#6b707c', w: '#f3f1ec', p: '#eaa2a8', e: '#141416', s: '#cfccc4', '-': '#3f434b' };
  const INK = { gold: '#e3a92b', white: '#f6f0e3', red: '#e0523f' };
  let img = null, fontsReady = false;
  try {
    const anton = new FontFace('Anton', 'url(/fonts/anton.woff)'), sans = new FontFace('Work Sans', 'url(/fonts/work-sans.woff)'), typed = new FontFace('Special Elite', 'url(/fonts/special-elite.woff)');
    Promise.all([anton.load(), sans.load(), typed.load()]).then(f => { f.forEach(ff => document.fonts.add(ff)); fontsReady = true; draw(); }).catch(() => draw());
  } catch { fontsReady = true; }
  const val = id => $(id).value.trim();
  const fit = (text, font, max, start, min) => { let s = start; do { x.font = font(s); if (x.measureText(text).width <= max) break; s -= 4; } while (s > min); return s; };
  function draw() {
    x.clearRect(0, 0, W, H);
    // Background: the screenshot, cropped to fill, or the ship's night sky
    if (img) { const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), sw = W / k, sh = H / k; x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, W, H); }
    else { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1d1a2e'); g.addColorStop(1, '#0d0c10'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 90; i++) { const sx = (i * 397) % W, sy = (i * 211) % H; x.fillRect(sx, sy, i % 7 ? 2 : 3, i % 7 ? 2 : 3); } }
    const pos = $('th-pos').value, dark = Number($('th-dark').value);
    if (dark) {  // darken behind the text side, so it stays readable over busy screenshots
      const g = pos === 'center' ? x.createLinearGradient(0, H, 0, 0) : pos === 'left' ? x.createLinearGradient(0, 0, W, 0) : x.createLinearGradient(W, 0, 0, 0);
      g.addColorStop(0, `rgba(10,8,6,${dark})`); g.addColorStop(0.65, `rgba(10,8,6,${dark * 0.35})`); g.addColorStop(1, 'rgba(10,8,6,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    if ($('th-frame').checked) { x.fillStyle = '#e3a92b'; x.fillRect(0, 0, 18, H); x.strokeStyle = 'rgba(0,0,0,.85)'; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, H - 10); }
    const M = 80, align = pos === 'center' ? 'center' : pos, tx = pos === 'center' ? W / 2 : pos === 'left' ? M : W - M;
    x.textAlign = align; x.textBaseline = 'alphabetic';
    // Top: game tag (left) and episode badge (right)
    const tag = val('th-tag'), ep = val('th-ep');
    if (tag) { x.font = '700 34px "Work Sans", sans-serif'; const w = x.measureText(tag.toUpperCase()).width + 36; x.fillStyle = '#e3a92b'; x.fillRect(M - 8, 50, w, 56); x.fillStyle = '#14110f'; x.textAlign = 'left'; x.fillText(tag.toUpperCase(), M + 10, 90); x.textAlign = align; }
    if (ep) { x.font = '400 40px "Special Elite", monospace'; const t = ep.toUpperCase(), w = x.measureText(t).width + 40; x.fillStyle = '#14110f'; x.fillRect(W - M - w + 8, 48, w, 60); x.strokeStyle = '#e3a92b'; x.lineWidth = 4; x.strokeRect(W - M - w + 8, 48, w, 60); x.fillStyle = '#f6f0e3'; x.textAlign = 'right'; x.fillText(t, W - M - 12, 92); x.textAlign = align; }
    // The title: big, bold, outlined
    const l1 = val('th-l1').toUpperCase(), l2 = val('th-l2'), ink = INK[$('th-ink').value] || INK.gold;
    const maxW = W - 2 * M - ($('th-pluto').value !== 'none' && pos !== 'center' ? 230 : 0);
    let base = H - 90;
    if (l2) {
      x.font = '700 50px "Work Sans", sans-serif'; const s2 = fit(l2, s => `700 ${s}px "Work Sans", sans-serif`, maxW - 40, 50, 28);
      const w = x.measureText(l2).width + 40, bx = align === 'center' ? W / 2 - w / 2 : align === 'left' ? M - 10 : W - M - w + 10;
      x.fillStyle = 'rgba(20,17,15,.88)'; x.fillRect(bx, base - s2 - 16, w, s2 + 34); x.fillStyle = '#f6f0e3'; x.fillText(l2, align === 'center' ? W / 2 : align === 'left' ? M + 10 : W - M - 10, base); base -= s2 + 46;
    }
    if (l1) {
      const words = l1.split(/\s+/), lines = [];  // up to 2 lines, then shrink to fit
      if (words.length > 2 && x.measureText(l1).width > maxW) { const half = Math.ceil(words.length / 2); lines.push(words.slice(0, half).join(' '), words.slice(half).join(' ')); } else lines.push(l1);
      const size = Math.min(...lines.map(l => fit(l, s => `400 ${s}px Anton, Impact, sans-serif`, maxW, lines.length > 1 ? 150 : 190, 60)));
      x.font = `400 ${size}px Anton, Impact, sans-serif`; x.lineJoin = 'round';
      lines.reverse().forEach((l, i) => {
        const y = base - i * size * 1.02;
        x.lineWidth = Math.max(10, size / 9); x.strokeStyle = '#0b0907'; x.strokeText(l, tx, y);
        x.fillStyle = 'rgba(0,0,0,.55)'; x.fillText(l, tx + size / 22, y + size / 22);
        x.fillStyle = ink; x.fillText(l, tx, y);
      });
    }
    // Pluto, sitting in a bottom corner
    const pl = $('th-pluto').value;
    if (pl !== 'none') {
      const S = 13, pw = SIT[0].length * S, ph = SIT.length * S, px = pl === 'left' ? 40 : W - pw - 40, py = H - ph - 30;
      SIT.forEach((row, yy) => [...row].forEach((c, xx) => { if (COL[c]) { x.fillStyle = COL[c]; x.fillRect(px + xx * S, py + yy * S, S + 0.5, S + 0.5); } }));
    }
  }
  ['th-l1', 'th-l2', 'th-tag', 'th-ep', 'th-ink', 'th-pos', 'th-dark', 'th-pluto', 'th-frame'].forEach(id => $(id).addEventListener('input', draw));
  $('th-file').addEventListener('change', () => {
    const f = $('th-file').files[0]; if (!f) return;
    const im = new Image(), url = URL.createObjectURL(f);
    im.onload = () => { img = im; draw(); URL.revokeObjectURL(url); $('th-msg').textContent = ''; };
    im.onerror = () => { $('th-msg').textContent = 'Couldn’t open that picture. Try a JPG or PNG.'; URL.revokeObjectURL(url); };
    im.src = url;
  });
  $('th-clear').addEventListener('click', () => { img = null; $('th-file').value = ''; draw(); });
  const save = type => {
    draw();
    const name = `thumbnail-${(val('th-l1') || 'dismeigh').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dismeigh'}.${type === 'image/png' ? 'png' : 'jpg'}`;
    cv.toBlob(async b => {
      if (!b) { $('th-msg').textContent = 'Couldn’t make the picture. Try again.'; return; }
      const file = new File([b], name, { type });
      if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      $('th-msg').textContent = 'Saved. Check your downloads.';
    }, type, 0.92);
  };
  $('th-png').addEventListener('click', () => save('image/png'));
  $('th-jpg').addEventListener('click', () => save('image/jpeg'));
  // Game names for the tag box (from the Game library)
  fetch('/api/admin/games', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).then(d => { if (d) $('th-games').innerHTML = (d.games || []).filter(g => g.streams).map(g => `<option value="${g.name.replace(/"/g, '&quot;')}">`).join(''); }).catch(() => {});
  draw();
})();
