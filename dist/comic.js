// Pluto's comic strip renderer: draws a strip from /api/comic (lib/comic.js) onto a canvas, with the same pixel Pluto
// as the rest of the site. Used on Pluto's Diary page and in the dashboard. window.PlutoComic.draw(canvas, strip)
(() => {
  const SPR = {"sit": [".........o...o..", "........opo.opo.", "........ooowooo.", ".......ooeowoeoo", ".......oowwpwwoo", "........owwwwwo.", "....ooooooowwwo.", "...ooddooddwwwo.", "..oooddooowwwoo.", "o.ooooooooowwwo.", "o.ooooooooowwwo.", ".oooooooooowwwo.", "..ww.ww...ww.ww."], "walkA": ["...............o...o..", "o.............opo.opo.", "o.............ooooooo.", "o............oooooeoow", ".o...........oooooowwp", "..oooooooooooooooooww.", "..ooddooddoooooww.....", "..oooddooooooowww.....", "...ooooooooooowww.....", "...oooooowwwwwww......", "..oo.oo......ww.ww....", "..oo..oo....ww...ww...", "..ww...ww...ww....ww.."], "walkB": ["...............o...o..", "o.............opo.opo.", "o.............ooooooo.", "o............oooooeoow", ".o...........oooooowwp", "..oooooooooooooooooww.", "..ooddooddoooooww.....", "..oooddooooooowww.....", "...ooooooooooowww.....", "...oooooowwwwwww......", "...ooo.......www......", "...oo.o......ww.w.....", "...ww.ww.....ww.ww...."], "sleep": ["..........o...o.", ".........opo.opo", "...ooooooooowooo", "..ooddoooo--w--o", ".oooooooooowpwwo", "oooooooooowwwwww", ".ooooooooowwwww."], "swat": [".........o...o.......", "........opo.opo...ww.", "........ooooooo..wwww", ".......oooooeoowwwwp.", ".......oooooowwpwws..", "........ooooowwwws...", "....ooooooooowwws....", "...ooddooddwwwo......", "..oooddooowwwoo......", "o.ooooooooowwwo......", "o.ooooooooowwwo......", ".oooooooooowwwo......", "..ww.ww...ww........."], "swatReady": [".........o...o.......", "........opo.opo......", "........ooooooo......", ".......oooooeoow.....", ".......oooooowwp.....", "........oooooww......", "....ooooooooowwo.....", "...ooddooddwwwo......", "..oooddooowwwoo......", "o.ooooooooowwwo......", "o.ooooooooowwwo......", ".oooooooooowwwo......", "..ww.ww...ww.ww......"], "tail": [".........o...o..", "........opo.opo.", "........ooowooo.", ".......ooeowoeoo", "o......oowwpwwoo", "o.......owwwwwo.", ".o..oooooowwwo..", ".oooddooddwwwo..", "..oooddooowwwoo.", "..oooooooowwwwo.", "..oooooooowwwwo.", ".oooooooooowwwo.", "..ww.ww...ww.ww."], "groomA": [".........o...o...", "........opo.opo..", "........ooowooo..", ".......oo-owo-oow", ".......oowwpwwoww", "........owwpwwww.", "....ooooooowwwww.", "...ooddooddwwwo..", "..oooddooowwwoo..", "o.ooooooooowwwo..", "o.ooooooooowwwo..", ".oooooooooowwwo..", "..ww.ww...ww....."], "groomB": [".........o...o...", "........opo.opo..", "........ooowooo..", ".......oo-owo-oo.", ".......oowwpwwoow", "........owwwwwoww", "....ooooooowwwww.", "...ooddooddwwwo..", "..oooddooowwwoo..", "o.ooooooooowwwo..", "o.ooooooooowwwo..", ".oooooooooowwwo..", "..ww.ww...ww....."], "stretch": ["o.....................", "o.....................", ".o.oooo...............", "..oddoooo.............", "..ooddooooo...........", "..ooooooooooo..o...o..", "...oooooooooooopo.opo.", "...oooooooooooooooooo.", "...oo.ooooooooooooeoow", "...oo...oooowoooooowwp", "...oo.oo......oooooww.", "...oo.oo..wwwwwwwwwwww", "...ww.ww..wwwwwwwwwwww"], "yawn": [".........o...o..", "........opo.opo.", "........ooowooo.", ".......oo-owo-oo", ".......oowwpwwoo", "........owpppwo.", "....ooooooowwwo.", "...ooddooddwwwo.", "..oooddooowwwoo.", "o.ooooooooowwwo.", "o.ooooooooowwwo.", ".oooooooooowwwo.", "..ww.ww...ww.ww."]};
  const COL = { o: '#7a808c', d: '#6b707c', w: '#f3f1ec', p: '#eaa2a8', e: '#141416', s: '#cfccc4', '-': '#3f434b' };
  const W = 1500, H = 640, PW = 460, PH = 500, TOP = 100, XS = [40, 520, 1000];
  let fonts = null;
  const loadFonts = () => fonts || (fonts = Promise.all([['Anton', '/fonts/anton.woff'], ['Special Elite', '/fonts/special-elite.woff']].map(([n, u]) => new FontFace(n, `url(${u})`).load().then(f => document.fonts.add(f)).catch(() => {}))));
  function draw(cv, c) {
    const x = cv.getContext('2d'); cv.width = W; cv.height = H;
    const cat = (n, px, py, S, flip) => { const r = SPR[n] || SPR.sit, w = r[0].length; r.forEach((row, yy) => [...row].forEach((ch, xx) => { if (COL[ch]) { x.fillStyle = COL[ch]; x.fillRect(px + (flip ? w - 1 - xx : xx) * S, py + yy * S, S + 0.5, S + 0.5); } })); return { w: w * S, h: r.length * S }; };
    const wrap = (t, mx) => { const o = []; let cur = ''; for (const w of String(t).split(' ')) { const tt = cur ? `${cur} ${w}` : w; if (x.measureText(tt).width > mx && cur) { o.push(cur); cur = w; } else cur = tt; } if (cur) o.push(cur); return o.slice(0, 4); };
    x.fillStyle = '#efe6d2'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#14110f'; x.font = '54px Anton, Impact, sans-serif'; x.textAlign = 'left'; x.fillText("PLUTO'S DIARY", 40, 74);
    const d = new Date(`${c.day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase();
    x.font = '24px "Special Elite", monospace'; x.fillStyle = '#5b5146'; x.fillText(`STREAM ${c.nightNo || ''} · ${d}`, 380, 72);
    x.textAlign = 'right'; x.fillText('denizen-dismeigh.com/cat', W - 40, 72); x.textAlign = 'left';
    const [tA, tB] = c.tint || ['#c98a4a', '#8a5a34'];
    c.panels.forEach((p, i) => {
      const px = XS[i], py = TOP, floor = py + PH - 110;
      x.save(); x.beginPath(); x.rect(px, py, PW, PH); x.clip();
      const night = p.scene === 'window';
      x.fillStyle = night ? '#1b1830' : p.scene === 'deck' ? '#26221e' : '#2a2420'; x.fillRect(px, py, PW, PH);
      x.fillStyle = night ? '#13111f' : '#3a312a'; x.fillRect(px, floor, PW, 110); x.fillStyle = '#4a3e35'; x.fillRect(px, floor - 2, PW, 6);
      if (p.scene === 'console') {  // a monitor showing the game
        x.fillStyle = '#111'; x.fillRect(px + 40, py + 150, 250, 170); x.fillStyle = tA; x.fillRect(px + 52, py + 162, 226, 146);
        x.fillStyle = tB; x.beginPath(); x.moveTo(px + 52, py + 308); x.lineTo(px + 150, py + 210); x.lineTo(px + 200, py + 230); x.lineTo(px + 278, py + 308); x.fill();
        x.fillStyle = 'rgba(255,240,200,.7)'; x.beginPath(); x.arc(px + 240, py + 195, 16, 0, 7); x.fill();
        x.fillStyle = '#222'; x.fillRect(px + 150, py + 320, 30, floor - (py + 320));
        if (p.screen) { x.font = '30px Anton, Impact, sans-serif'; x.fillStyle = '#ff6b55'; x.textAlign = 'center'; x.fillText(p.screen, px + 165, py + 252, 210); x.textAlign = 'left'; }
      } else if (night) {  // a window full of stars
        x.fillStyle = '#0b0a14'; x.fillRect(px + 60, py + 150, 340, 170); x.fillStyle = '#fff';
        for (let k = 0; k < 40; k++) x.fillRect(px + 60 + (k * 83) % 340, py + 150 + (k * 47) % 170, 3, 3);
        x.fillStyle = '#e3c86a'; x.beginPath(); x.arc(px + 330, py + 200, 22, 0, 7); x.fill(); x.fillStyle = '#0b0a14'; x.beginPath(); x.arc(px + 340, py + 193, 20, 0, 7); x.fill();
      } else {  // the deck: crates and a porthole
        x.fillStyle = '#5a4634'; x.fillRect(px + 40, floor - 110, 120, 110); x.fillRect(px + 70, floor - 190, 90, 80);
        x.strokeStyle = '#3d2f23'; x.lineWidth = 4; x.strokeRect(px + 40, floor - 110, 120, 110); x.strokeRect(px + 70, floor - 190, 90, 80);
        x.fillStyle = '#4a3e35'; x.beginPath(); x.arc(px + 330, py + 220, 62, 0, 7); x.fill(); x.fillStyle = '#0b0a14'; x.beginPath(); x.arc(px + 330, py + 220, 50, 0, 7); x.fill();
        x.fillStyle = '#fff'; for (let k = 0; k < 8; k++) x.fillRect(px + 300 + (k * 23) % 60, py + 195 + (k * 17) % 50, 3, 3);
      }
      const S = p.pose === 'sleep' ? 12 : 9, r = SPR[p.pose] || SPR.sit, cw = r[0].length * S, ch = r.length * S;
      const cx = night ? px + 250 : px + PW - cw - 30, cy = floor - ch + 8;
      cat(p.pose, cx, cy, S, !night);
      if (night && p.pose === 'sleep') { x.font = '34px "Special Elite", monospace'; x.fillStyle = '#cfc6ff'; x.fillText('z', px + 400, floor - 40); x.font = '46px "Special Elite", monospace'; x.fillText('Z', px + 420, floor - 75); }
      x.restore();
      x.strokeStyle = '#14110f'; x.lineWidth = 6; x.strokeRect(px, py, PW, PH);
      // Caption box (top) and speech bubble (pointing at Pluto)
      let capH = 0;
      if (p.caption) { x.font = '22px "Special Elite", monospace'; const L = wrap(p.caption, PW - 52); capH = L.length * 28 + 18; x.fillStyle = '#e3a92b'; x.fillRect(px + 12, py + 12, PW - 24, capH); x.fillStyle = '#14110f'; L.forEach((l, k) => x.fillText(l, px + 26, py + 42 + k * 28)); }
      if (p.bubble) {
        x.font = '25px "Special Elite", monospace'; const bw = 300, L = wrap(p.bubble, bw - 36), bh = L.length * 31 + 26;
        // On the console, the bubble sits up top on the right, so the screen stays readable
        const onConsole = p.scene === 'console';
        const bx = onConsole ? px + PW - bw - 16 : Math.min(px + PW - bw - 16, Math.max(px + 16, cx + cw / 2 - bw / 2 - (night ? 40 : 60)));
        const by = onConsole ? py + 24 + capH : Math.max(py + 24 + capH, cy - bh - 40);
        const tx = Math.min(Math.max(cx + cw * (night ? 0.75 : 0.3), bx + 30), bx + bw - 30);
        x.fillStyle = '#f6f0e3'; x.strokeStyle = '#14110f'; x.lineWidth = 4; x.beginPath(); x.roundRect(bx, by, bw, bh, 14); x.fill(); x.stroke();
        x.beginPath(); x.moveTo(tx - 12, by + bh - 2); x.lineTo(tx, onConsole ? Math.max(by + bh + 30, cy - 10) : Math.min(cy - 6, by + bh + 34)); x.lineTo(tx + 14, by + bh - 2); x.closePath(); x.fill(); x.stroke();
        x.fillStyle = '#f6f0e3'; x.fillRect(tx - 10, by + bh - 6, 22, 8);
        x.fillStyle = '#14110f'; L.forEach((l, k) => x.fillText(l, bx + 18, by + 38 + k * 31));
      }
    });
    x.font = '18px "Special Elite", monospace'; x.fillStyle = '#5b5146'; x.fillText('Written by Pluto from the stream. He was there. Mostly napping.', 40, 628);
  }
  window.PlutoComic = { draw: (cv, c) => loadFonts().then(() => draw(cv, c)) };
})();
