// Clip Studio (dashboard only): turns a stream clip into a vertical 1080x1920 video with a layout, captions, a hook
// title and Pluto, right here in the browser. The server only keeps saved layouts and turns the clip's sound into
// timed words (/api/admin/studio). Export records the canvas in real time (MediaRecorder), so a 30-second clip takes
// about 30 seconds.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const W = 1080, H = 1920;
  const LAYOUTS = [['split', 'Split'], ['half', 'Half'], ['basecam', 'Basecam'], ['small', 'Small facecam'], ['circle', 'Circle facecam'], ['blurred', 'Blurred'], ['full', 'Fullscreen']];
  const NO_CAM = new Set(['blurred', 'full']);
  const STYLES = {
    pop: { label: 'Bold pop', font: s => `${96 * s}px Anton, Impact, sans-serif`, upper: true },
    box: { label: 'Highlight box', font: s => `${88 * s}px Anton, Impact, sans-serif`, upper: true },
    clean: { label: 'Clean', font: s => `800 ${70 * s}px "Work Sans", system-ui, sans-serif`, upper: false },
    typed: { label: 'Typed', font: s => `${70 * s}px "Special Elite", "Courier New", monospace`, upper: false },
    neon: { label: 'Neon', font: s => `${92 * s}px Anton, Impact, sans-serif`, upper: true },
  };
  const SWEARS = /^(f+u+c+k+\w*|shit\w*|bitch\w*|ass(hole)?s?|bastard\w*|damn\w*|dick\w*|piss\w*|crap|cunt\w*|motherf\w*|wtf|goddamn\w*|hell)$/i;
  const PLUTO = ['.........o...o..', '........opo.opo.', '........ooowooo.', '.......ooeowoeoo', '.......oowwpwwoo', '........owwwwwo.', '....ooooooowwwo.', '...ooddooddwwwo.', '..oooddooowwwoo.', 'o.ooooooooowwwo.', 'o.ooooooooowwwo.', '.oooooooooowwwo.', '..ww.ww...ww.ww.'];
  const PCOL = { o: '#7a808c', d: '#6b707c', w: '#f3f1ec', p: '#eaa2a8', e: '#141416' };

  const st = {
    file: null, url: '', dur: 0, a: 0, b: 0, layout: 'split',
    game: { x: 0.2, y: 0, w: 0.6, h: 1 }, cam: { x: 0.74, y: 0.62, w: 0.24, h: 0.36 },
    words: [], style: 'pop', capY: 0.62, capOn: true, per: 3, hook: '', hookSecs: 3, hookX: 0.5, hookY: 0.11, hookSize: 84, pluto: false, plutoX: 0.86, plutoY: 0.9, plutoSize: 9,
    presets: [], preset: '', ai: false, mode: 'edit',
  };
  const vid = $('st-video'), cv = $('st-canvas'), cx = cv.getContext('2d');
  const msg = (el, t) => { el.textContent = t || ''; };
  const fmt = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };
  const post = async (body, type) => {
    const r = await fetch('/api/admin/studio', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': type || 'application/json' }, body: type ? body : JSON.stringify(body) });
    if (r.status === 401) { location.href = '/dashboard/'; throw new Error('signed out'); }
    return r.json().catch(() => ({ error: 'Something went wrong. Try again.' }));
  };

  // ---------- drawing ----------
  const small = document.createElement('canvas'); small.width = 54; small.height = 96;
  const sx = small.getContext('2d');
  function srcRect(r) { const vw = vid.videoWidth || 1920, vh = vid.videoHeight || 1080; return { x: r.x * vw, y: r.y * vh, w: r.w * vw, h: r.h * vh }; }
  // Draw part of a video into a box: cover (fills, trims the edges) or contain (all of it, centered)
  function region(ctx, v, r, dx, dy, dw, dh, mode) {
    let s = srcRect(r);
    if (!s.w || !s.h) return;
    if (mode === 'contain') {
      const k = Math.min(dw / s.w, dh / s.h), w = s.w * k, h = s.h * k;
      ctx.drawImage(v, s.x, s.y, s.w, s.h, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h); return;
    }
    const want = dw / dh, have = s.w / s.h;
    if (have > want) { const nw = s.h * want; s = { ...s, x: s.x + (s.w - nw) / 2, w: nw }; }
    else { const nh = s.w / want; s = { ...s, y: s.y + (s.h - nh) / 2, h: nh }; }
    ctx.drawImage(v, s.x, s.y, s.w, s.h, dx, dy, dw, dh);
  }
  function blurred(ctx, v) {
    sx.imageSmoothingEnabled = true; region(sx, v, st.game, 0, 0, 54, 96, 'cover');
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(small, 0, 0, W, H);
    ctx.fillStyle = 'rgba(10,8,7,0.45)'; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function frameBox(ctx, x, y, w, h) { ctx.save(); ctx.strokeStyle = '#e3a92b'; ctx.lineWidth = 8; ctx.strokeRect(x, y, w, h); ctx.restore(); }
  function drawLayout(ctx, v) {
    ctx.fillStyle = '#0d0b0a'; ctx.fillRect(0, 0, W, H);
    if (!v.videoWidth) return;
    const L = st.layout;
    if (L === 'split') { region(ctx, v, st.cam, 0, 0, W, H * 0.4, 'cover'); region(ctx, v, st.game, 0, H * 0.4, W, H * 0.6, 'cover'); }
    else if (L === 'half') { region(ctx, v, st.cam, 0, 0, W, H / 2, 'cover'); region(ctx, v, st.game, 0, H / 2, W, H / 2, 'cover'); }
    else if (L === 'basecam') { region(ctx, v, st.game, 0, 0, W, H * 0.6, 'cover'); region(ctx, v, st.cam, 0, H * 0.6, W, H * 0.4, 'cover'); }
    else if (L === 'full') region(ctx, v, st.game, 0, 0, W, H, 'cover');
    else {
      blurred(ctx, v);
      const g = srcRect(st.game), gh = Math.min(H * 0.62, W * g.h / g.w), gy = L === 'blurred' ? (H - gh) / 2 : H * 0.36;
      region(ctx, v, st.game, 0, gy, W, gh, 'contain');
      if (L === 'small') { const bw = W * 0.5, bh = bw * 0.75, bx = (W - bw) / 2, by = gy - bh * 0.55; region(ctx, v, st.cam, bx, by, bw, bh, 'cover'); frameBox(ctx, bx, by, bw, bh); }
      if (L === 'circle') {
        const d = W * 0.44, cxp = W / 2, cyp = gy - d * 0.18;
        ctx.save(); ctx.beginPath(); ctx.arc(cxp, cyp, d / 2, 0, Math.PI * 2); ctx.clip(); region(ctx, v, st.cam, cxp - d / 2, cyp - d / 2, d, d, 'cover'); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.arc(cxp, cyp, d / 2, 0, Math.PI * 2); ctx.strokeStyle = '#e3a92b'; ctx.lineWidth = 10; ctx.stroke(); ctx.restore();
      }
    }
  }
  const shown = w => (w.c ? w.w.replace(/[A-Za-z0-9]/g, (ch, i) => (i === 0 ? ch : '*')) : w.w);
  // Captions come in small groups of words; a new group starts after a pause
  function groups() {
    const out = []; let cur = [];
    for (const w of st.words) {
      if (w.s < st.a - 0.05 || w.s > st.b) continue;
      const last = cur[cur.length - 1];
      if (cur.length && (cur.length >= st.per || w.s - last.e > 0.6)) { out.push(cur); cur = []; }
      cur.push(w);
    }
    if (cur.length) out.push(cur);
    return out;
  }
  let groupCache = null;
  const invalidate = () => { groupCache = null; };
  function drawCaptions(ctx, t, editing) {
    if (!st.capOn) return;
    groupCache = groupCache || groups();
    let g = st.words.length ? groupCache.find((grp, i) => t >= grp[0].s - 0.05 && t <= (groupCache[i + 1] ? Math.min(groupCache[i + 1][0].s, grp[grp.length - 1].e + 0.5) : grp[grp.length - 1].e + 0.5)) : null;
    if (!g && editing) g = (groupCache[0] || [{ w: 'Captions go here', s: -1, e: -1 }]);  // so they can be placed while paused
    if (!g) return;
    const S = STYLES[st.style] || STYLES.pop, words = g.map(w => ({ ...w, t: S.upper ? shown(w).toUpperCase() : shown(w) }));
    let k = 1; ctx.font = S.font(k); const space = ctx.measureText(' ').width;
    let widths = words.map(w => ctx.measureText(w.t).width), total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
    if (total > W * 0.9) { k = (W * 0.9) / total; ctx.font = S.font(k); widths = words.map(w => ctx.measureText(w.t).width); total = widths.reduce((a, b) => a + b, 0) + space * k * (words.length - 1); }
    const y = H * st.capY, size = parseFloat(ctx.font.match(/(\d+(\.\d+)?)px/)[1]);
    ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    if (st.style === 'typed') { ctx.fillStyle = '#efe6d2'; ctx.fillRect(W / 2 - total / 2 - 26, y - size * 0.75, total + 52, size * 1.5); }
    let x = W / 2 - total / 2;
    words.forEach((w, i) => {
      const on = t >= w.s && t < w.e + 0.02, ww = widths[i];
      ctx.save();
      if (on && (st.style === 'pop' || st.style === 'neon')) { const p = Math.min(1, (t - w.s) / 0.12), sc = 1 + 0.14 * Math.sin(p * Math.PI / 2); ctx.translate(x + ww / 2, y); ctx.scale(sc, sc); ctx.translate(-(x + ww / 2), -y); }
      if (st.style === 'pop') { ctx.lineWidth = size * 0.16; ctx.strokeStyle = '#0b0908'; ctx.strokeText(w.t, x, y); ctx.fillStyle = on ? '#ffd23f' : '#ffffff'; ctx.fillText(w.t, x, y); }
      else if (st.style === 'box') {
        if (on) { ctx.fillStyle = '#e3a92b'; const pad = size * 0.14; ctx.fillRect(x - pad, y - size * 0.62, ww + pad * 2, size * 1.24); ctx.fillStyle = '#14110f'; ctx.fillText(w.t, x, y); }
        else { ctx.lineWidth = size * 0.14; ctx.strokeStyle = '#0b0908'; ctx.strokeText(w.t, x, y); ctx.fillStyle = '#ffffff'; ctx.fillText(w.t, x, y); }
      } else if (st.style === 'clean') { ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; ctx.fillStyle = on ? '#7fdbff' : '#ffffff'; ctx.fillText(w.t, x, y); }
      else if (st.style === 'typed') { ctx.fillStyle = on ? '#b73b2c' : '#14110f'; ctx.fillText(w.t, x, y); }
      else { ctx.shadowColor = on ? '#ff4fd8' : '#3df2ff'; ctx.shadowBlur = 34; ctx.fillStyle = '#ffffff'; ctx.fillText(w.t, x, y); ctx.shadowBlur = 12; ctx.fillText(w.t, x, y); }
      ctx.restore();
      x += ww + space * k;
    });
    ctx.restore();
    hit.cap = { x: W / 2 - total / 2 - 30, y: y - size * 0.8, w: total + 60, h: size * 1.6 };
  }
  function wrap(ctx, text, max) { const out = []; let line = ''; for (const w of text.split(' ')) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out.slice(0, 3); }
  // Where the hook, captions and Pluto were last drawn (in 1080x1920 space), so they can be dragged on the preview
  const hit = { hook: null, cap: null, pluto: null };
  function drawHook(ctx, t, editing) {
    const into = t - st.a; hit.hook = null;
    if (!st.hook || (!editing && into > st.hookSecs)) return;
    const alpha = editing && into > st.hookSecs ? 0.55 : Math.min(1, (st.hookSecs - into) / 0.3, (into + 0.2) / 0.25);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    let size = st.hookSize; ctx.font = `${size}px Anton, Impact, sans-serif`;
    let lines = wrap(ctx, st.hook.toUpperCase(), W * 0.8);
    if (lines.length > 2) { size *= 0.82; ctx.font = `${size}px Anton, Impact, sans-serif`; lines = wrap(ctx, st.hook.toUpperCase(), W * 0.8); }
    const bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + size * 0.8, bh = lines.length * size * 1.15 + size * 0.6;
    const cxp = Math.min(W - bw / 2, Math.max(bw / 2, st.hookX * W)), cyp = Math.min(H - bh / 2, Math.max(bh / 2, st.hookY * H));
    ctx.translate(cxp, cyp); ctx.rotate(-0.025);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(-bw / 2 + 12, -bh / 2 + 12, bw, bh);
    ctx.fillStyle = '#e3a92b'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.fillStyle = '#14110f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, 0, -bh / 2 + size * 0.3 + size * 1.15 * (i + 0.5)));
    ctx.restore();
    hit.hook = { x: cxp - bw / 2, y: cyp - bh / 2, w: bw, h: bh };
  }
  function drawPluto(ctx) {
    hit.pluto = null; if (!st.pluto) return;
    const s = st.plutoSize, pw = 16 * s, ph = 13 * s;
    const x0 = Math.min(W - pw, Math.max(0, st.plutoX * W - pw / 2)), y0 = Math.min(H - ph, Math.max(0, st.plutoY * H - ph / 2));
    PLUTO.forEach((row, y) => [...row].forEach((c, x) => { if (PCOL[c]) { ctx.fillStyle = PCOL[c]; ctx.fillRect(x0 + x * s, y0 + y * s, s, s); } }));
    hit.pluto = { x: x0, y: y0, w: pw, h: ph };
  }
  // While editing: dashed outlines show what can be dragged (never in the exported video)
  function drawHandles(ctx) {
    ctx.save(); ctx.setLineDash([18, 12]); ctx.lineWidth = 5;
    for (const [k, c] of [['hook', '#ffffff'], ['cap', '#7fdbff'], ['pluto', '#9ccf3c']]) { const b = hit[k]; if (!b) continue; ctx.strokeStyle = c; ctx.strokeRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16); }
    ctx.restore();
  }
  function drawAll(ctx, v, t, editing) { drawLayout(ctx, v); hit.cap = null; drawCaptions(ctx, t, editing); drawHook(ctx, t, editing); drawPluto(ctx); if (editing) drawHandles(ctx); }
  function preview() { cx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); drawAll(cx, vid, vid.currentTime, vid.paused); }

  // ---------- drag the hook, captions and Pluto around on the preview ----------
  let pdrag = null;
  const toCanvas = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
  const inside = (b, p) => b && p.x >= b.x - 30 && p.x <= b.x + b.w + 30 && p.y >= b.y - 30 && p.y <= b.y + b.h + 30;
  cv.addEventListener('pointerdown', e => {
    if (!vid.paused) return;
    const p = toCanvas(e), k = ['pluto', 'hook', 'cap'].find(n => inside(hit[n], p)); if (!k) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    pdrag = { k, p, start: k === 'hook' ? { x: st.hookX, y: st.hookY } : k === 'pluto' ? { x: st.plutoX, y: st.plutoY } : { y: st.capY } };
  });
  cv.addEventListener('pointermove', e => {
    if (!pdrag) { const p = toCanvas(e); cv.style.cursor = vid.paused && ['pluto', 'hook', 'cap'].some(n => inside(hit[n], p)) ? 'move' : ''; return; }
    const p = toCanvas(e), dx = (p.x - pdrag.p.x) / W, dy = (p.y - pdrag.p.y) / H, c = v => Math.min(0.98, Math.max(0.02, v));
    if (pdrag.k === 'hook') { st.hookX = c(pdrag.start.x + dx); st.hookY = c(pdrag.start.y + dy); }
    else if (pdrag.k === 'pluto') { st.plutoX = c(pdrag.start.x + dx); st.plutoY = c(pdrag.start.y + dy); }
    else { st.capY = c(pdrag.start.y + dy); $('st-capy').value = String(st.capY); }
    preview();
  });
  const endP = () => { pdrag = null; };
  cv.addEventListener('pointerup', endP); cv.addEventListener('pointercancel', endP);

  // ---------- source boxes ----------
  const boxes = { game: $('st-box-game'), cam: $('st-box-cam') };
  function placeBoxes() {
    for (const k of ['game', 'cam']) { const r = st[k], el = boxes[k]; el.style.left = `${r.x * 100}%`; el.style.top = `${r.y * 100}%`; el.style.width = `${r.w * 100}%`; el.style.height = `${r.h * 100}%`; }
    boxes.cam.hidden = NO_CAM.has(st.layout);
  }
  let drag = null;
  $('st-src').addEventListener('pointerdown', e => {
    const el = e.target.closest('.st-box'); if (!el) return;
    e.preventDefault(); const k = el.dataset.box, box = $('st-src').getBoundingClientRect();
    drag = { k, resize: !!e.target.closest('.st-handle'), x: e.clientX, y: e.clientY, r: { ...st[k] }, bw: box.width, bh: box.height };
    el.setPointerCapture(e.pointerId); el.classList.add('is-drag');
  });
  $('st-src').addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / drag.bw, dy = (e.clientY - drag.y) / drag.bh, r = { ...drag.r };
    if (drag.resize) { r.w = Math.min(1 - r.x, Math.max(0.05, r.w + dx)); r.h = Math.min(1 - r.y, Math.max(0.05, r.h + dy)); }
    else { r.x = Math.min(1 - r.w, Math.max(0, r.x + dx)); r.y = Math.min(1 - r.h, Math.max(0, r.y + dy)); }
    st[drag.k] = r; placeBoxes(); preview();
  });
  const endDrag = () => { if (!drag) return; boxes[drag.k].classList.remove('is-drag'); drag = null; };
  $('st-src').addEventListener('pointerup', endDrag); $('st-src').addEventListener('pointercancel', endDrag);

  // ---------- controls ----------
  function drawLayouts() {
    $('st-layouts').innerHTML = LAYOUTS.map(([k, l]) => `<button type="button" role="radio" class="st-chip" data-layout="${k}" aria-checked="${k === st.layout}">${l}</button>`).join('');
    $('st-styles').innerHTML = Object.entries(STYLES).map(([k, s]) => `<button type="button" role="radio" class="st-chip st-chip-${k}" data-style="${k}" aria-checked="${k === st.style}">${s.label}</button>`).join('');
  }
  $('st-layouts').addEventListener('click', e => { const b = e.target.closest('[data-layout]'); if (!b) return; st.layout = b.dataset.layout; drawLayouts(); placeBoxes(); preview(); });
  $('st-styles').addEventListener('click', e => { const b = e.target.closest('[data-style]'); if (!b) return; st.style = b.dataset.style; drawLayouts(); preview(); });
  $('st-capy').addEventListener('input', e => { st.capY = Number(e.target.value); preview(); });
  $('st-per').addEventListener('input', e => { st.per = Number(e.target.value); invalidate(); preview(); });
  $('st-capon').addEventListener('change', e => { st.capOn = e.target.checked; preview(); });
  $('st-hook').addEventListener('input', e => { st.hook = e.target.value.trim(); if (vid.currentTime > st.a + st.hookSecs) vid.currentTime = st.a; preview(); });
  $('st-hooks').addEventListener('input', e => { st.hookSecs = Math.min(10, Math.max(1, Number(e.target.value) || 3)); });
  $('st-pluto').addEventListener('change', e => { st.pluto = e.target.checked; preview(); });
  $('st-hsize').addEventListener('input', e => { st.hookSize = Number(e.target.value); preview(); });
  $('st-psize').addEventListener('input', e => { st.plutoSize = Number(e.target.value); preview(); });

  function syncTrim() {
    $('st-a').max = $('st-b').max = String(st.dur);
    $('st-a').value = String(st.a); $('st-b').value = String(st.b);
    $('st-a-out').textContent = fmt(st.a); $('st-b-out').textContent = fmt(st.b);
    $('st-len').textContent = `Clip length: ${fmt(st.b - st.a)}`; invalidate();
  }
  $('st-a').addEventListener('input', e => { st.a = Math.min(Number(e.target.value), st.b - 0.5); vid.currentTime = st.a; syncTrim(); });
  $('st-b').addEventListener('input', e => { st.b = Math.max(Number(e.target.value), st.a + 0.5); vid.currentTime = st.b; syncTrim(); });
  $('st-seta').addEventListener('click', () => { st.a = Math.min(vid.currentTime, st.b - 0.5); syncTrim(); });
  $('st-setb').addEventListener('click', () => { st.b = Math.max(vid.currentTime, st.a + 0.5); syncTrim(); });
  let loop = 0;
  function playPart() {
    if (!vid.paused) { vid.pause(); return; }
    if (vid.currentTime < st.a || vid.currentTime >= st.b - 0.05) vid.currentTime = st.a;
    vid.play().catch(() => {});
  }
  $('st-play').addEventListener('click', playPart); $('st-play2').addEventListener('click', playPart);
  vid.addEventListener('play', () => { $('st-play').textContent = $('st-play2').textContent = 'Pause'; cancelAnimationFrame(loop); const step = () => { if (vid.currentTime >= st.b) { vid.pause(); vid.currentTime = st.a; } preview(); if (!vid.paused) loop = requestAnimationFrame(step); }; step(); });
  vid.addEventListener('pause', () => { $('st-play').textContent = 'Play'; $('st-play2').textContent = 'Play preview'; preview(); });
  vid.addEventListener('seeked', preview);

  // ---------- load a video ----------
  $('st-pick').addEventListener('click', () => $('st-file').click());
  $('st-file').addEventListener('change', () => {
    const f = $('st-file').files[0]; if (!f) return;
    if (st.url) URL.revokeObjectURL(st.url);
    st.file = f; st.url = URL.createObjectURL(f); st.words = []; invalidate(); drawWords();
    $('st-fname').textContent = f.name; msg($('st-msg'), 'Loading…'); $('st-result').hidden = true;
    vid.src = st.url; vid.load();
  });
  vid.addEventListener('loadedmetadata', () => {
    st.dur = vid.duration || 0; st.a = 0; st.b = Math.min(st.dur, 180);
    $('st-src').style.aspectRatio = `${vid.videoWidth || 16} / ${vid.videoHeight || 9}`;
    // A vertical source (already 9:16) starts as Fullscreen with the box around everything
    if (vid.videoHeight > vid.videoWidth) { st.layout = 'full'; st.game = { x: 0, y: 0, w: 1, h: 1 }; drawLayouts(); }
    syncTrim(); placeBoxes(); $('st-work').hidden = false;
    msg($('st-msg'), st.dur > 180 ? 'Long video: the first 3 minutes are selected. Move Start and End to the part you want.' : '');
  });
  vid.addEventListener('loadeddata', () => { vid.currentTime = st.a + 0.01; });
  vid.addEventListener('error', () => msg($('st-msg'), 'That video couldn’t be opened here. Try an MP4.'));

  // ---------- captions ----------
  function wav16(samples, rate) {
    const b = new ArrayBuffer(44 + samples.length * 2), d = new DataView(b), str = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); d.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE'); str(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); d.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return new Blob([b], { type: 'audio/wav' });
  }
  const capMsg = t => { msg($('st-capmsg'), t); };
  // Fallback when the browser can't pull the sound out of the file directly (some iPhone videos):
  // play the trimmed part silently and record its sound as it plays. Takes as long as the clip.
  async function audioByPlaying(ac) {
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.src = st.url;
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
    v.currentTime = st.a; await new Promise(ok => { v.onseeked = ok; });
    const node = ac.createMediaElementSource(v), proc = ac.createScriptProcessor(4096, 2, 1), parts = [];
    proc.onaudioprocess = e => {
      const L = e.inputBuffer.getChannelData(0), R = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : L, m = new Float32Array(L.length);
      for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2;
      if (!v.paused) parts.push(m); e.outputBuffer.getChannelData(0).fill(0);
    };
    node.connect(proc); proc.connect(ac.destination);
    await ac.resume(); await v.play();
    await new Promise(ok => { const t = setInterval(() => { capMsg(`Listening… ${Math.round(((v.currentTime - st.a) / (st.b - st.a)) * 100)}%`); if (v.currentTime >= st.b - 0.05 || v.ended) { clearInterval(t); ok(); } }, 250); });
    v.pause(); proc.disconnect(); node.disconnect();
    const n = parts.reduce((a, p) => a + p.length, 0), all = new Float32Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    const buf = ac.createBuffer(1, Math.max(1, n), ac.sampleRate); buf.getChannelData(0).set(all);
    return { buf, offset: 0, len: n / ac.sampleRate };
  }
  $('st-cap').addEventListener('click', async () => {
    if (!st.file) return;
    if (st.b - st.a > 300) { capMsg('Trim it to under 5 minutes first.'); return; }
    if (!st.ai) { capMsg('Captions need Workers AI switched on first (see the note above).'); return; }
    const AC = window.AudioContext || window.webkitAudioContext, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ac = new AC();  // made right away, inside the tap
    const btn = $('st-cap'); btn.disabled = true; btn.textContent = 'Listening…'; capMsg('Getting the sound from the clip…');
    try {
      let src;
      try {
        const buf = await new Promise((ok, no) => st.file.arrayBuffer().then(ab => ac.decodeAudioData(ab, ok, no)).catch(no));
        src = { buf, offset: st.a, len: st.b - st.a };
      } catch { capMsg('Listening to the clip (this takes as long as the clip)…'); src = await audioByPlaying(ac); }
      const len = Math.max(1, Math.ceil(src.len * 16000)), off = new OAC(1, len, 16000), node = off.createBufferSource();
      node.buffer = src.buf; node.connect(off.destination); node.start(0, src.offset, src.len);
      const out = await off.startRendering();
      btn.textContent = 'Writing captions…'; capMsg('Writing captions…');
      const r = await post(wav16(out.getChannelData(0), 16000), 'audio/wav');
      if (r.error) capMsg(r.error);
      else {
        st.words = r.words.map(w => ({ w: w.w, s: w.s + st.a, e: Math.max(w.e, w.s + 0.1) + st.a, c: false }));
        capMsg(st.words.length ? `${st.words.length} words. Tap any to fix or censor it.` : 'No talking was found in that part.');
        invalidate(); drawWords(); preview();
      }
    } catch (e) { if (String(e?.message) !== 'signed out') capMsg('Couldn’t get the sound from this clip. Try exporting it again as an MP4 and loading that.'); }
    try { ac.close(); } catch {}
    btn.disabled = false; btn.textContent = st.words.length ? 'Redo captions' : 'Make captions';
  });
  function drawWords() {
    $('st-words-wrap').hidden = !st.words.length;
    $('st-words').innerHTML = st.words.map((w, i) => `<button type="button" class="st-word${w.c ? ' is-censored' : ''}" data-i="${i}" aria-pressed="${w.c}">${w.w.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</button>`).join('');
  }
  document.querySelector('.st-modes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; st.mode = b.dataset.mode; document.querySelectorAll('.st-modes [data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('st-words').addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return; const w = st.words[Number(b.dataset.i)];
    vid.currentTime = w.s;
    if (st.mode === 'censor') w.c = !w.c;
    else { const t = prompt('Fix this word', w.w); if (t !== null) { const v = t.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40); if (v) w.w = v; } }
    invalidate(); drawWords(); preview();
  });
  $('st-swears').addEventListener('click', () => {
    let n = 0; for (const w of st.words) if (SWEARS.test(w.w.replace(/[^a-z]/gi, '')) && !w.c) { w.c = true; n++; }
    drawWords(); preview(); capMsg(n ? `Censored ${n} word${n === 1 ? '' : 's'}. Tap any to undo.` : 'No swears found.');
  });

  // ---------- hook ideas ----------
  $('st-ideas').addEventListener('click', async () => {
    const b = $('st-ideas'); b.disabled = true; b.textContent = 'Thinking…';
    const r = await post({ action: 'hooks', text: st.words.filter(w => w.s >= st.a && w.s <= st.b).map(w => w.w).join(' '), game: st.preset }).catch(() => ({ error: 'Try again.' }));
    b.disabled = false; b.textContent = 'Suggest hooks';
    $('st-ideas-list').innerHTML = '';
    if (r.error) { msg($('st-hookmsg'), r.error); return; } msg($('st-hookmsg'), '');
    for (const idea of r.ideas) { const c = document.createElement('button'); c.type = 'button'; c.className = 'st-chip'; c.textContent = idea; c.addEventListener('click', () => { $('st-hook').value = idea; st.hook = idea; vid.currentTime = st.a; preview(); }); $('st-ideas-list').append(c); }
  });

  // ---------- presets ----------
  function drawPresets() {
    $('st-preset').innerHTML = '<option value="">Saved layouts…</option>' + st.presets.map(p => `<option${p.name === st.preset ? ' selected' : ''}>${p.name.replace(/[&<>"]/g, '')}</option>`).join('');
    $('st-pdel').hidden = !st.preset;
  }
  $('st-preset').addEventListener('change', e => {
    st.preset = e.target.value; const p = st.presets.find(x => x.name === st.preset);
    if (p) Object.assign(st, { layout: p.layout, game: { ...p.game }, cam: { ...p.cam }, style: STYLES[p.style] ? p.style : st.style, capY: p.capY, pluto: p.pluto }, p.spots || {});
    $('st-capy').value = String(st.capY); $('st-pluto').checked = st.pluto; $('st-hsize').value = String(st.hookSize); $('st-psize').value = String(st.plutoSize);
    drawPresets(); drawLayouts(); placeBoxes(); preview();
  });
  async function savePresets(note) { const r = await post({ action: 'presets', presets: st.presets }); if (r.presets) { st.presets = r.presets; drawPresets(); msg($('st-msg'), note); } else msg($('st-msg'), r.error || 'Couldn’t save.'); }
  $('st-psave').addEventListener('click', () => {
    const name = (prompt('Name this layout (like the game)', st.preset || '') || '').trim().slice(0, 40); if (!name) return;
    st.presets = [{ name, layout: st.layout, game: st.game, cam: st.cam, style: st.style, capY: st.capY, pluto: st.pluto, spots: { hookX: st.hookX, hookY: st.hookY, hookSize: st.hookSize, plutoX: st.plutoX, plutoY: st.plutoY, plutoSize: st.plutoSize } }, ...st.presets.filter(p => p.name.toLowerCase() !== name.toLowerCase())];
    st.preset = name; savePresets(`Saved “${name}”.`);
  });
  $('st-pdel').addEventListener('click', () => { if (!st.preset || !confirm(`Delete the “${st.preset}” layout?`)) return; st.presets = st.presets.filter(p => p.name !== st.preset); st.preset = ''; savePresets('Deleted.'); });

  // ---------- export ----------
  // H.264 MP4 first (what TikTok, Shorts and Reels want). Plain "video/mp4" is H.264 in Safari; elsewhere WEBM is the fallback.
  const isSafari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
  const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4;codecs=avc1', ...(isSafari ? ['video/mp4'] : []), 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  let result = null;
  $('st-export').addEventListener('click', async () => {
    if (!st.file || typeof MediaRecorder === 'undefined') { msg($('st-xmsg'), 'This browser can’t make videos. Use Chrome, Edge or Safari.'); return; }
    const mime = MIMES.find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { msg($('st-xmsg'), 'This browser can’t make videos. Use Chrome, Edge or Safari.'); return; }
    const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();  // made right away, inside the tap
    const btn = $('st-export'), bar = $('st-bar'); btn.disabled = true; bar.hidden = false; bar.firstElementChild.style.width = '0%';
    msg($('st-xmsg'), 'Making your video… keep this tab open.'); vid.pause();
    const out = document.createElement('canvas'); out.width = W; out.height = H; const ox = out.getContext('2d');
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.src = st.url;
    try {
      await document.fonts.ready;
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
      v.currentTime = st.a; await new Promise(ok => { v.onseeked = ok; });
      const node = ac.createMediaElementSource(v), voice = ac.createGain(), dest = ac.createMediaStreamDestination();
      node.connect(voice).connect(dest);
      const osc = ac.createOscillator(), beep = ac.createGain(); osc.frequency.value = 1000; beep.gain.value = 0; osc.connect(beep).connect(dest); osc.start();
      drawAll(ox, v, v.currentTime);
      const stream = new MediaStream([...out.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000, audioBitsPerSecond: 160000 }), chunks = [];
      rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
      const done = new Promise(ok => { rec.onstop = ok; });
      let poster = null;
      rec.start(500); await ac.resume(); await v.play();
      const t0 = ac.currentTime - (v.currentTime - st.a);
      for (const w of st.words) if (w.c && w.s >= st.a && w.s < st.b) {  // censored words: mute the voice, play a beep
        const s = t0 + (w.s - st.a), e = t0 + (Math.min(w.e, st.b) - st.a);
        voice.gain.setValueAtTime(0, s); voice.gain.setValueAtTime(1, e); beep.gain.setValueAtTime(0.18, s); beep.gain.setValueAtTime(0, e);
      }
      await new Promise(ok => {
        let fin = false; const finish = () => { if (!fin) { fin = true; ok(); } };
        v.addEventListener('ended', finish, { once: true });  // the frame callback stops at the very end, so listen for that too
        const guard = setInterval(() => { if (v.currentTime >= st.b - 0.03 || v.ended || v.paused) { clearInterval(guard); finish(); } }, 200);
        const step = () => {
          if (fin) return;
          const t = v.currentTime; drawAll(ox, v, t);
          bar.firstElementChild.style.width = `${Math.min(100, ((t - st.a) / (st.b - st.a)) * 100).toFixed(1)}%`;
          if (!poster && t >= st.a + Math.min(1, (st.b - st.a) / 3)) { poster = 'pending'; out.toBlob(b => { poster = b; }, 'image/webp', 0.8); }
          if (t >= st.b - 0.03 || v.ended) { finish(); return; }
          if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step); else requestAnimationFrame(step);
        };
        step();
      });
      v.pause(); rec.stop(); await done; osc.stop(); ac.close?.();
      const type = mime.split(';')[0], blob = new Blob(chunks, { type });
      if (result?.url) URL.revokeObjectURL(result.url);
      result = { blob, url: URL.createObjectURL(blob), poster: poster instanceof Blob ? poster : null, ext: type === 'video/mp4' ? 'mp4' : 'webm' };
      $('st-out').src = result.url; $('st-dl').href = result.url; $('st-dl').download = `dismeigh-clip-${new Date().toISOString().slice(0, 10)}.${result.ext}`;
      $('st-result').hidden = false; bar.firstElementChild.style.width = '100%';
      msg($('st-xmsg'), result.ext === 'mp4' ? `Done! ${(blob.size / 1048576).toFixed(1)} MB, ready to post.` : `Done (${(blob.size / 1048576).toFixed(1)} MB). This browser made a WEBM; TikTok and Shorts prefer MP4, so use Chrome, Edge or Safari for posting.`);
    } catch (e) { msg($('st-xmsg'), 'Couldn’t make the video. Try again, or try a shorter clip.'); try { ac.close(); } catch {} }
    btn.disabled = false; setTimeout(() => { bar.hidden = true; }, 1200);
  });
  $('st-put').addEventListener('click', () => {
    if (!result) return; const slot = $('st-slot').value;
    if (result.blob.size > 95 * 1024 * 1024) { msg($('st-xmsg'), 'That video is over 95 MB, too big for a home page spot. Trim it a little.'); return; }
    if (!confirm(`Put this on the home page as clip ${slot}? It replaces what’s there, and that spot’s reactions start over.`)) return;
    const fd = new FormData(); fd.append('slot', slot); fd.append('video', result.blob, `clip.${result.ext}`); if (result.poster) fd.append('poster', result.poster, 'poster.webp');
    const bar = $('st-bar'), xhr = new XMLHttpRequest(); bar.hidden = false; bar.firstElementChild.style.width = '0%'; msg($('st-xmsg'), `Uploading to clip ${slot}…`);
    xhr.open('POST', '/api/admin/clipslots'); xhr.withCredentials = true;
    xhr.upload.onprogress = ev => { if (ev.lengthComputable) bar.firstElementChild.style.width = `${Math.round(ev.loaded / ev.total * 100)}%`; };
    xhr.onload = () => { let d = {}; try { d = JSON.parse(xhr.responseText); } catch {} bar.hidden = true; msg($('st-xmsg'), d.error || `Clip ${slot} on the home page is now this one.`); };
    xhr.onerror = () => { bar.hidden = true; msg($('st-xmsg'), 'Upload failed. Check your connection and try again.'); };
    xhr.send(fd);
  });

  // ---------- start ----------
  fetch('/api/admin/studio', { credentials: 'same-origin' }).then(async r => {
    if (r.status === 401) { $('st-gate').hidden = false; return; }
    const d = await r.json(); st.presets = d.presets || []; st.ai = !!d.ai;
    $('st-ai-note').hidden = st.ai; $('st-app').hidden = false;
    drawLayouts(); drawPresets();
    document.fonts.load('80px Anton'); document.fonts.load('70px "Special Elite"'); document.fonts.load('800 70px "Work Sans"');
  }).catch(() => { $('st-gate').hidden = false; });
})();
