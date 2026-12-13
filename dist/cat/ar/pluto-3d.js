// "Bring Pluto home" (/cat/#ar): a 3D Pluto you can spin, and a button that puts him in your room with your phone's
// camera. iPhone and iPad use Apple's AR Quick Look (pluto.usdz); Android uses Google's Scene Viewer (pluto.glb).
// Both are built into the phone, so no app and nothing extra to load. On a computer, a QR code opens this page on
// your phone. Everything here is drawn from scripts/make-pluto-3d.py's files; nothing about visitors is sent or kept.
(() => {
  const root = document.getElementById('ar');
  if (!root) return;
  const SITE = 'https://www.denizen-dismeigh.com', PAGE = `${SITE}/cat/`, TWITCH = 'https://twitch.tv/dismeigh';
  const canvas = document.getElementById('ar-canvas'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const live = () => !!window.dismeighLive;

  // ---------- the spinning 3D preview ----------
  fetch('/cat/ar/pluto-voxels.json').then(r => r.json()).then(M => {
    const ctx = canvas.getContext('2d');
    const set = new Map(M.voxels.map(([x, y, z, c, g]) => [`${x},${y},${z}`, g]));
    const DIRS = [[[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
      [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
      [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]]];
    const faces = [];  // exposed faces only: { g: 0 body | 1 tail | 2 eyes, c, n, q }
    for (const [x, y, z, c, g] of M.voxels) for (const [n, q] of DIRS) {
      if (set.get(`${x + n[0]},${y + n[1]},${z + n[2]}`) === g) continue;
      faces.push({ g, c: M.colors[c], n, q: q.map(([a, b, d]) => [x + a, y + b, z + d]) });
    }
    for (const [y, z] of M.eyes) faces.push({ g: 2, c: M.colors.e, n: [1, 0, 0], q: [[10.01, y, z], [10.01, y + 1, z], [10.01, y + 1, z + 1], [10.01, y, z + 1]] });
    const xs = M.voxels.map(v => v[0]), CX = (Math.min(...xs) + Math.max(...xs) + 1) / 2, CY = 7.5, CZ = 3;
    const shadeCol = (hex, k) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * Math.min(1, k))).join(',')})`;
    const keyAt = (keys, t) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return v0 + (v1 - v0) * ((t - t0) / (t1 - t0 || 1)); } return keys[keys.length - 1][1]; };
    let yaw = 0.6, spin = still ? 0 : 0.35, drag = null, last = performance.now(), onScreen = true, running = false;
    const pitch = 0.32;
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!drag) yaw += spin * dt;
      const t = still ? 0 : (now / 1000) % M.loop, tail = keyAt(M.tailKeys, t) * Math.PI / 180, blink = keyAt(M.blinkKeys, t);
      const W = canvas.width, H = canvas.height, S = Math.min(W, H) / 19;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), ct = Math.cos(tail), st = Math.sin(tail);
      const [tpx, tpy, tpz] = M.tailPivot, [epx, epy] = M.eyePivot;
      const move = (p, g) => {  // the tail swishes around the body's length; the eyes squash for a blink
        let [x, y, z] = p;
        if (g === 1) { const dy = y - tpy, dz = z - tpz; y = tpy + dy * ct - dz * st; z = tpz + dy * st + dz * ct; }
        else if (g === 2) y = epy + (y - epy) * blink;
        return [x, y, z];
      };
      const view = ([x, y, z]) => {
        x -= CX; y -= CY; z -= CZ;
        [x, z] = [x * cy + z * sy, -x * sy + z * cy];
        [x, y] = [x * cp + y * sp, y * cp - x * sp];
        return [x, y, z];
      };
      const draw = [];
      for (const f of faces) {
        let n = f.n;
        if (f.g === 1) n = [n[0], n[1] * ct - n[2] * st, n[1] * st + n[2] * ct];
        const vn = view([n[0] + CX, n[1] + CY, n[2] + CZ]);
        if (vn[0] <= 0.001) continue;  // facing away
        const pts = f.q.map(p => view(move(p, f.g)));
        draw.push([pts.reduce((a, p) => a + p[0], 0) / 4, pts, shadeCol(f.c, 0.62 + 0.38 * Math.max(0, vn[0] * 0.6 + vn[1] * 0.5 + vn[2] * 0.1))]);
      }
      draw.sort((a, b) => a[0] - b[0]);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.82, S * 6, S * 1.6, 0, 0, Math.PI * 2); ctx.fill();  // floor shadow
      for (const [, pts, col] of draw) {
        ctx.beginPath(); pts.forEach(([, y, z], i) => ctx[i ? 'lineTo' : 'moveTo'](W / 2 - z * S, H * 0.55 - y * S)); ctx.closePath();
        ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 0.6; ctx.stroke();
      }
      running = (!still && onScreen && !document.hidden) || !!drag;
      if (running) requestAnimationFrame(frame);
    }
    const wake = () => { if (!running) { last = performance.now(); requestAnimationFrame(frame); } };  // only animates while you can see it
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    const size = () => { const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d); requestAnimationFrame(frame); };
    addEventListener('resize', size); size();
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw }; canvas.setPointerCapture(e.pointerId); if (still) requestAnimationFrame(frame); });
    canvas.addEventListener('pointermove', e => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) / 90; });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); yaw += e.key === 'ArrowLeft' ? -0.3 : 0.3; requestAnimationFrame(frame); } });
  }).catch(() => { canvas.hidden = true; });

  // ---------- "See him in your room" ----------
  const go = document.getElementById('ar-go'), note = document.getElementById('ar-note'), ios = document.getElementById('ar-ios'), qr = document.getElementById('ar-qr');
  const isIOS = document.createElement('a').relList?.supports?.('ar');
  const isAndroid = /Android/i.test(navigator.userAgent);
  function iosLink() {
    // Apple's AR banner: a title, and a button that brings you back (to the stream when Dismeigh is live)
    const p = new URLSearchParams({ checkoutTitle: 'Pluto, the ship’s cat', checkoutSubtitle: live() ? 'Dismeigh is live right now' : 'denizen-dismeigh.com', callToAction: live() ? 'Watch live' : 'Visit the ship', canonicalWebPageURL: PAGE });
    return `/cat/ar/pluto.usdz#${p.toString().replace(/\+/g, '%20')}`;
  }
  function androidLink() {
    const file = `${SITE}/cat/ar/pluto.glb`, link = live() ? TWITCH : PAGE;
    const q = `file=${encodeURIComponent(file)}&mode=ar_preferred&title=${encodeURIComponent(live() ? 'Pluto says: Dismeigh is live!' : 'Pluto, the ship’s cat')}&link=${encodeURIComponent(link)}`;
    return `intent://arvr.google.com/scene-viewer/1.0?${q}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(`${PAGE}#ar`)};end;`;
  }
  if (isIOS) {
    ios.hidden = false; canvas.hidden = true; ios.href = iosLink();
    ios.addEventListener('message', e => { if (e.data === '_apple_ar_quicklook_button_tapped') location.href = live() ? TWITCH : '/'; });
    go.addEventListener('click', () => { ios.href = iosLink(); ios.click(); });
  } else if (isAndroid) {
    go.addEventListener('click', () => { location.href = androidLink(); });
  } else {
    // A computer: open this page on a phone instead
    go.hidden = true;
    note.textContent = 'Scan this with your phone’s camera to put Pluto in your room. Works on iPhone, iPad and most Android phones.';
    const s = document.createElement('script'); s.src = '/qr.js?v=1';
    s.onload = () => { if (window.dismeighQrSvg) { qr.innerHTML = window.dismeighQrSvg(`${PAGE}#ar`, 'M', 'QR code: open Bring Pluto home on your phone'); qr.hidden = false; } };
    document.head.append(s);
  }
  if (location.hash === '#ar' && (isIOS || isAndroid)) go.classList.add('is-ready');
})();
