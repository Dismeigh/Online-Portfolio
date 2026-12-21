// DayWeaver guest page: a friend joins one restaurant round from a link. No account. They see only that round's
// place cards (never anything else in DayWeaver), and nobody sees anyone else's answers — only the winner.
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KINDS = { fast: ['🍔', 'Fast food'], sit: ['🍽️', 'Sit-down'], sweet: ['☕', 'Coffee & dessert'], bar: ['🍺', 'Bars & breweries'] };
  const HERO = { fast: ['#F2994A', '#EB5757'], sit: ['#6C5CE7', '#A29BFE'], sweet: ['#B07A57', '#E6C29A'], bar: ['#D4A017', '#8E5B1A'] };
  document.addEventListener('error', e => { if (e.target && e.target.dataset && e.target.dataset.hero) { const box = e.target.parentElement; e.target.remove(); if (box && box.dataset.hero) box.remove(); } }, true);
  const FOOD_EMOJI = [[/donut|doughnut|dunkin|krispy/, '🍩'], [/coffee|cafe|caf[eé]|espresso|starbucks|tea/, '☕'], [/ice.?cream|frozen.?yogurt|gelato|custard|dairy.?queen/, '🍦'], [/bakery|pastry|bagel|croissant|cake|cupcake/, '🥐'], [/pizza/, '🍕'], [/mexican|taco|burrito|tex.?mex/, '🌮'], [/sushi|japanese|ramen/, '🍣'], [/chinese|thai|vietnamese|pho|asian|korean/, '🥡'], [/chicken|wings|fried/, '🍗'], [/sandwich|sub|deli|subway|jersey mike/, '🥪'], [/seafood|fish|crab|oyster|shrimp/, '🦐'], [/bbq|barbecue|steak/, '🍖'], [/breakfast|pancake|waffle|diner|ihop/, '🥞'], [/italian|pasta/, '🍝'], [/indian|curry/, '🍛'], [/burger|hamburger|mcdonald|wendy|five guys|cook out|sonic/, '🍔'], [/brewery|beer|pub|bar|tavern/, '🍺'], [/wine/, '🍷']];
  const emojiFor = p => { const t = `${p.cuisine || ''} ${p.name || ''}`.toLowerCase(); for (const [re, e] of FOOD_EMOJI) if (re.test(t)) return e; return { fast: '🍟', sit: '🍽️', sweet: '☕', bar: '🍺' }[p.kind] || '🍽️'; };
  const mapUrl = p => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.lat != null ? `${p.name} ${p.lat},${p.lon}` : p.name)}`;
  const b64u = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  // the link's secret lives in the #part (never sent to the server in the address); keep it on this phone, then tidy the address bar
  let S = {}; try { S = JSON.parse(localStorage.getItem('dwGuest') || '{}'); } catch {}
  const fromHash = location.hash.slice(1);
  if (/^[A-Za-z0-9_-]{30,40}$/.test(fromHash)) { if (S.t !== fromHash) S = { t: fromHash }; history.replaceState(null, '', location.pathname); }
  if (!S.k) S.k = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const keep = () => { try { localStorage.setItem('dwGuest', JSON.stringify(S)); } catch {} };
  keep();
  let R = null, busy = false, poll = null;
  async function call(a, extra) {
    const r = await fetch('/api/dw/' + a, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: S.t, k: S.k, r: S.r, ...extra }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status }); return j;
  }
  const set = j => { R = j; if (j.r) { S.r = j.r; keep(); } draw(); };
  function draw() {
    clearTimeout(poll); const root = $('#root');
    if (!R) return;
    const win = R.match || R.best;
    if (win) { root.innerHTML = `<div style="text-align:center;padding:20px 0 6px"><p style="font-size:56px;margin:0">${R.match ? '🎉' : '🏆'}</p><h1 style="margin:6px 0;font-size:22px">${R.match ? (R.ballot?'Winning pick':'Everyone picked') : 'Most picked'}</h1><p class="head" style="font-size:30px;margin:4px 0">${esc(win.name)}</p>${win.addr ? `<p class="small">📍 ${esc(win.addr)}</p>` : ''}<p class="dim">${esc([win.cuisine, win.dist != null ? `${win.dist} mi` : '', R.best && !R.match ? `${R.best.yes} of ${R.best.of} said yes` : ''].filter(Boolean).join(' · '))}</p></div><a class="btn" href="${esc(mapUrl(win))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">📍 Directions</a><p class="dim tiny" style="text-align:center;margin-top:14px">Made with DayWeaver. This link stops working when the round ends.</p>`; return; }
    if (!R.joined) {
      root.innerHTML = `<div style="text-align:center;padding:10px 0 4px"><p style="font-size:52px;margin:0">🍔</p><h1 style="margin:8px 0 4px;font-size:24px">${esc(R.by)} wants your vote</h1><p class="dim small" style="margin:0 0 18px">Swipe through ${R.deck.length} places within ${R.radius} miles. ${R.ballot?.mode==='best'?'Vote privately, then pick from the finalists.':'The first agreement wins.'} Nobody sees your answers.</p></div>
      <form id="join" class="glass card"><label for="nm" class="small" style="font-weight:700">Your first name</label><input id="nm" maxlength="20" autocomplete="given-name" required style="margin:8px 0 12px"><button class="btn">Start swiping</button></form><p class="dim tiny" style="margin-top:10px">No account needed. ${R.ballot?.anonymous?'Anonymous progress. Use a nickname.':'The household can see your first name.'}</p>`;
      $('#join').addEventListener('submit', async e => { e.preventDefault(); if (busy) return; busy = true; try { set(await call('guest-join', { name: $('#nm').value })); } catch (x) { toast(x.message); } busy = false; });
      $('#nm').focus(); return;
    }
    if(R.ballot){
      root.innerHTML=DWBallot.render(R.ballot,R.deck,R.swipes);
      DWBallot.bind(root,R.ballot,R.deck,R.swipes,async payload=>{
        busy=true;
        try{set(await call('guest-swipe',payload))}
        catch(e){if(e.status===409){toast(e.message);set(await call('guest-round'))}else throw e}
        finally{busy=false}
      });
      if(!R.match)poll=setTimeout(refresh,6000);return;
    }
    const p = R.deck.find(d => !R.swipes[d.id]), done = Object.keys(R.swipes).length;
    const head = `<div class="spread"><h1 style="margin:0;font-size:22px">🍔 Where should we eat?</h1><span class="dim small">${done}/${R.deck.length}</span></div><p class="dim tiny" style="margin:4px 2px 12px">Hi ${esc(R.name)} · ${R.people} people swiping · within ${R.radius} mi</p>`;
    if (!p) { root.innerHTML = `${head}<div class="glass card" style="text-align:center;padding:26px 16px"><p style="font-size:40px;margin:0">⏳</p><h2 style="font-size:19px">Waiting for everyone else</h2><p class="dim small">Keep this page open — the winner shows up here.</p></div>`; wait(); return; }
    const k = KINDS[p.kind] || ['🍽️', 'Food'];
    const hue = HERO[p.kind] || HERO.sit, more = [p.addr && `<p class="small" style="margin:6px 0 0">📍 ${esc(p.addr)}</p>`, (p.facts || []).length && `<p style="margin:6px 0 0;display:flex;gap:6px;flex-wrap:wrap">${p.facts.map(f => `<span class="tag" style="font-size:11px">${esc(f)}</span>`).join('')}</p>`, p.about && `<p class="small dim" style="margin:6px 0 0">${esc(p.about)}</p>`, p.web && `<p class="small" style="margin:6px 0 0"><a href="${esc(p.web)}" target="_blank" rel="noopener noreferrer">🌐 Website</a></p>`].filter(Boolean).join('');
    root.innerHTML = `${head}<div id="card" class="glass" style="border-radius:24px;padding:170px 18px 22px;min-height:300px;display:flex;flex-direction:column;justify-content:flex-end;position:relative;overflow:hidden;touch-action:pan-y;user-select:none"><div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(135deg,${hue[0]},${hue[1]});display:grid;place-items:center;font-size:64px">${emojiFor(p)}${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : p.logo ? `<span data-hero="1" style="position:absolute;inset:0;background:#fff;display:grid;place-items:center"><img src="${esc(p.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="max-width:62%;max-height:96px;object-fit:contain"></span>` : ''}</div><span id="stamp" class="tag" style="position:absolute;top:18px;left:18px;font-size:16px;opacity:0;z-index:2"></span><div><span class="tag">${esc(k[1])}</span><h2 style="margin:10px 0 4px;font-size:28px">${esc(p.name)}</h2><p class="dim" style="margin:0">${esc([p.cuisine, p.dist != null ? `${p.dist} mi away` : ''].filter(Boolean).join(' · '))}</p><p class="small" style="margin:6px 0 0">${p.open === true ? '🟢 Open now' : p.open === false ? '🔴 Closed now' : 'Hours unknown'}</p>${more}</div></div>
    <div class="row" style="gap:16px;justify-content:center;margin-top:16px"><button type="button" class="iconbtn" style="width:64px;height:64px;font-size:26px" data-v="no" aria-label="Not this one">✕</button><a class="iconbtn" style="width:48px;height:48px;display:grid;place-items:center;text-decoration:none" href="${esc(mapUrl(p))}" target="_blank" rel="noopener noreferrer" aria-label="Look it up">ⓘ</a><button type="button" class="iconbtn" style="width:72px;height:72px;font-size:30px;background:var(--accent);color:var(--accent-ink)" data-v="yes" aria-label="Yes, I’d eat here">♥</button></div><p class="dim tiny" style="text-align:center;margin-top:8px">Swipe right for yes, left for no.</p>`;
    root.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => swipe(p.id, b.dataset.v)));
    const c = $('#card'); let x0 = null, dx = 0;
    c.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; x0 = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; });
    c.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; const s = $('#stamp'); s.textContent = dx > 0 ? 'YES ♥' : 'NOPE'; s.style.opacity = Math.min(1, Math.abs(dx) / 90); });
    const end = () => { if (x0 == null) return; x0 = null; c.style.transition = 'transform .25s'; if (Math.abs(dx) > 90) { c.style.transform = `translateX(${dx > 0 ? 600 : -600}px)`; swipe(p.id, dx > 0 ? 'yes' : 'no'); } else { c.style.transform = ''; $('#stamp').style.opacity = 0; } };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    poll = setTimeout(refresh, 15000);  // notice if someone else's swipe settled it
  }
  async function swipe(id, v) { if (busy) return; busy = true; R.swipes[id] = v; try { set(await call('guest-swipe', { place: id, value: v })); } catch (x) { delete R.swipes[id]; toast(x.message); draw(); } busy = false; }
  async function refresh() { if (document.hidden) return; if (busy) { poll=setTimeout(refresh,2000); return; }
    const old=R;
    try { const next=await call('guest-round');
      if(old!==R||busy)return;
      if(R.ballot&&JSON.stringify(next)===JSON.stringify(R)){poll=setTimeout(refresh,6000);return}
      set(next);
    } catch (x) { if (x.status === 404) gone(x.message);else poll=setTimeout(refresh,10000); } }
  const gone = m => { $('#root').innerHTML = `<div style="text-align:center;padding:30px 0"><p style="font-size:48px;margin:0">🍽️</p><h1 style="font-size:22px">This link isn’t working</h1><p class="dim">${esc(m)}</p></div>`; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && R && R.joined) { clearTimeout(poll);refresh(); } });
  if (!S.t && !S.r) return gone('Open the link your friend sent you.');
  call('guest-round').then(set).catch(x => gone(x.message));
})();
