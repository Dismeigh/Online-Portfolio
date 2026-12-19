// DayWeaver's own service worker (scope /dayweave/). Keeps only the app's shell (page, script, styles, icons) for
// opening offline. Never stores anything from /api/: private data always comes fresh from the server.
const CACHE = 'dayweave-v76';
const SHELL = ['/dayweave/', '/dayweave/dayweave.css?v=19', '/dayweave/appearance.css?v=2', '/dayweave/living.css?v=2', '/dayweave/living.js?v=3', '/dayweave/appearance.js?v=3', '/dayweave/rest.js?v=1', '/dayweave/sleep.js?v=1', '/dayweave/motion.js?v=2','/dayweave/dashboard.js?v=10', '/dayweave/timeline.css?v=1', '/dayweave/timeline.js?v=4', '/dayweave/gallery.css?v=2', '/dayweave/gallery.js?v=2', '/dayweave/moments.css?v=2', '/dayweave/moments.js?v=3', '/dayweave/refine.js?v=13','/dayweave/refine.css?v=2','/dayweave/tools.js?v=7','/dayweave/shifts.js?v=2','/dayweave/pulse.js?v=1','/dayweave/pulse.css?v=2','/dayweave/together.js?v=2','/dayweave/assist.js?v=1','/dayweave/match.js?v=2','/dayweave/planning.js?v=2','/dayweave/guide.js?v=3','/dayweave/symbols.js?v=1', '/dayweave/threads.js?v=1', '/dayweave/diagnostics.js?v=1', '/dayweave/weave.js?v=69', '/dayweave/calendar.js?v=1', '/dayweave/kitchen.js?v=1', '/dayweave/household.js?v=1', '/dayweave/pets.js?v=1', '/dayweave/couple.js?v=1', '/dayweave/notices.js?v=1', '/dayweave/organizer.js?v=1', '/dayweave/moments-tools.js?v=1', '/dayweave/activities.js?v=1', '/dayweave/start.js?v=1', '/dayweave/materials.css?v=1', '/dayweave/coast.js?v=1', '/dayweave/icons/icon-192.png', '/dayweave/icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dayweave-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  // Android share menu → DayWeaver: keep what was shared, then open the app at #share (it reads it from here and clears it)
  if (req.method === 'POST' && url.origin === location.origin && url.pathname === '/dayweave/share-in') {
    e.respondWith((async () => { try { const f = await req.formData(), c = await caches.open('dw-share'), s = v => (typeof v === 'string' ? v : '').slice(0, 6000);
      await c.put('/dayweave/__share.json', new Response(JSON.stringify({ title: s(f.get('title')), text: s(f.get('text')), url: s(f.get('url')) }), { headers: { 'Content-Type': 'application/json' } }));
      const img = f.get('image'); if (img && img.size && img.size <= 15 * 1024 * 1024 && /^image\//.test(img.type)) await c.put('/dayweave/__share.img', new Response(img, { headers: { 'Content-Type': img.type } })); else await c.delete('/dayweave/__share.img');
    } catch {} return Response.redirect('/dayweave/#share', 303); })());
    return;
  }
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (/^\/dayweave\/(guest|sitter)\//.test(url.pathname)) return;  // the friends' guest page is never cached or used as the app
  if (req.mode === 'navigate' && url.pathname.startsWith('/dayweave/')) {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put('/dayweave/', c)); } return r; }).catch(async () => (await caches.match('/dayweave/')) || Response.error()));
    return;
  }
  if (url.pathname.startsWith('/dayweave/scenes/')) {
    e.respondWith((async()=>{
      const hit=await caches.match(req);
      if(hit)return hit;
      const r=await fetch(req);
      if(r.ok&&r.headers.get('content-type')?.startsWith('image/')){
        try{await (await caches.open(CACHE)).put(req,r.clone())}catch{}
      }
      return r;
    })());
    return;
  }
  if (url.pathname.startsWith('/dayweave/') && /\.(css|js|png|svg|webp|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(req); if(hit && url.searchParams.has('v'))return hit; const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit); return hit || net; }));
  }
});

// Phone notifications (encrypted end to end by the site; the push service can't read them)
function receipt(action,token){
 if(!token)return Promise.resolve();
 return fetch('/api/dw/diagnostics',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token})}).catch(()=>{});
}
self.addEventListener('push', e => {
  e.waitUntil(self.clients.matchAll({type:'window'}).then(windows=>windows.filter(w=>new URL(w.url).pathname.startsWith('/dayweave/')).forEach(w=>w.postMessage({dwChange:true}))));
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch {}
  const options = { body: d.body || '', tag: d.tag || 'dayweave', icon: '/dayweave/icons/icon-192.png', badge: '/dayweave/icons/badge-96.png', data: { token:d.token, at:d.at, url: d.url || '/dayweave/' } };
  const actions=(Array.isArray(d.actions)?d.actions:[]).slice(0,self.Notification?.maxActions ?? 2);
  const display=opts=>self.registration.showNotification(d.title || 'DayWeaver',opts);
  e.waitUntil((actions.length ? display({...options,actions}).catch(()=>display(options)) : display(options)).then(()=>receipt('received',d.token)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if(e.notification.data?.token)e.waitUntil(receipt('opened',e.notification.data.token));
  const url = new URL((e.notification.data && e.notification.data.url) || '/dayweave/', self.location.origin);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/dayweave/')) return;
  if (e.action && /^#n=\d+$/.test(url.hash)) url.hash+='&choice='+encodeURIComponent(e.action);
  e.waitUntil((async()=>{
    const id=Number(url.hash.match(/^#n=(\d+)&/)?.[1]),at=e.notification.data?.at;
    if(id&&at&&['complete','snooze','delay','ack','accept'].includes(e.action)){
      try{
        const r=await fetch('/api/dw/phone-action',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,at,action:e.action})});
        if(r.ok&&(await r.json()).ok){
          const tabs=await self.clients.matchAll({type:'window'});
          for(const tab of tabs)if(new URL(tab.url).pathname.startsWith('/dayweave/'))tab.postMessage({dwChange:true});
          return;
        }
      }catch{}
    }
    const list=await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = list.find(w => new URL(w.url).pathname.startsWith('/dayweave/'));
    if (c) { c.postMessage({ open: url.href }); return c.focus(); }
    return self.clients.openWindow(url.href);
  })());
});
