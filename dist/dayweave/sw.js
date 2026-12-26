// DayWeaver's own service worker (scope /dayweave/). Keeps only the app's shell (page, script, styles, icons) for
// opening offline. Never stores anything from /api/: private data always comes fresh from the server.
const CACHE = 'dayweave-v124';
const SHELL = ['/dayweave/decode.js?v=1','/dayweave/five.js?v=1','/dayweave/five.css?v=1','/dayweave/joint.js?v=1','/dayweave/solo.js?v=1','/dayweave/records.js?v=1','/dayweave/little.js?v=1','/dayweave/little.css?v=1','/dayweave/hub.js?v=2','/dayweave/hub.css?v=1','/dayweave/four.js?v=3','/dayweave/four.css?v=1','/dayweave/ballot.js?v=5','/dayweave/feeding.js?v=1','/dayweave/weaver.js?v=3','/dayweave/atlas.js?v=5','/dayweave/atlas.css?v=3','/dayweave/fitmath.js?v=2','/dayweave/fitex.js?v=2','/dayweave/fitscan.js?v=1','/dayweave/fitness.js?v=7','/dayweave/fitness.css?v=7','/dayweave/companion.js?v=3','/dayweave/companion.css?v=1','/dayweave/organize.js?v=8','/dayweave/organize.css?v=1','/dayweave/letters.js?v=1','/dayweave/edition.js?v=8','/dayweave/recovery.js?v=2','/dayweave/', '/dayweave/dayweave.css?v=21', '/dayweave/appearance.css?v=2', '/dayweave/living.css?v=2', '/dayweave/living.js?v=6', '/dayweave/appearance.js?v=5', '/dayweave/rest.js?v=1', '/dayweave/sleep.js?v=2', '/dayweave/motion.js?v=13','/dayweave/dashboard.js?v=29', '/dayweave/timeline.css?v=1', '/dayweave/timeline.js?v=5', '/dayweave/gallery.css?v=3', '/dayweave/gallery.js?v=4', '/dayweave/moments.css?v=3', '/dayweave/moments.js?v=6', '/dayweave/refine.js?v=57','/dayweave/refine.css?v=3','/dayweave/tools.js?v=11','/dayweave/shifts.js?v=2','/dayweave/pulse.js?v=7','/dayweave/pulse.css?v=2','/dayweave/together.js?v=6','/dayweave/assist.js?v=3','/dayweave/match.js?v=2','/dayweave/planning.js?v=4','/dayweave/guide.js?v=6','/dayweave/symbols.js?v=1', '/dayweave/threads.js?v=2', '/dayweave/diagnostics.js?v=3', '/dayweave/weave.js?v=84', '/dayweave/calendar.js?v=7', '/dayweave/kitchen.js?v=8', '/dayweave/household.js?v=8', '/dayweave/pets.js?v=6', '/dayweave/couple.js?v=9', '/dayweave/notices.js?v=9', '/dayweave/organizer.js?v=11', '/dayweave/moments-tools.js?v=15', '/dayweave/activities.js?v=7', '/dayweave/tastes.js?v=4', '/dayweave/start.js?v=4', '/dayweave/materials.css?v=16', '/dayweave/coast.js?v=4', '/dayweave/icons/icon-192.png', '/dayweave/icons/apple-touch-icon.png'];
// The previous complete shell remains available for automatic recovery.
const rescue='dw-last-healthy',home='/dayweave/';
// The v77 worker cached newer navigation HTML under its own key. Re-link that
// one shell to its installed resources before using it as a recovery target.
async function priorShell(key){
 const c=await caches.open(key);
 if(key==='dayweave-v77'){
   const r=await c.match(home);
   if(!r)return false;
   const html=await r.text();
   if(html.includes('/dayweave/edition.js?v=')){
     const old={'gallery.js':2,'living.js':3,'together.js':2,'coast.js':1,'motion.js':3,'diagnostics.js':1,'pulse.js':1,'materials.css':2,'dashboard.js':11,'moments.js':3,'refine.js':14,'weave.js':69,'calendar.js':1,'household.js':1,'couple.js':1,'notices.js':1,'organizer.js':1,'moments-tools.js':1,'activities.js':1,'start.js':1};
     const page=html.replace(/<script src="\/dayweave\/(edition|recovery|letters)\.js\?v=\d+"[^>]*><\/script>\s*/g,'')
       .replace(/\/dayweave\/([-\w]+\.(?:js|css))\?v=\d+/g,(url,file)=>old[file]?home+file+'?v='+old[file]:url);
     const headers=new Headers(r.headers);
     for(const name of ['Content-Encoding','Content-Length','ETag','Vary'])headers.delete(name);
     await c.put(home,new Response(page,{headers}));
   }
 }
 return complete(c);
}
async function complete(c){
 const page=await c.match(home);
 if(!page?.ok)return false;
 const html=await page.text();
 const paths=Array.from(html.matchAll(/(?:src|href)="(\/dayweave\/[-\w]+\.(?:css|js)\?v=\d+)"/g),m=>m[1]);
 const keys=new Set((await c.keys()).map(r=>new URL(r.url)).map(u=>u.pathname+u.search));
 return paths.length>10&&paths.every(p=>keys.has(p))&&paths.some(p=>p.includes('/start.js?'));
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const fresh=await caches.open(CACHE);
 await fresh.addAll(SHELL.map(p=>new Request(p,{cache:'reload'})));
 if(!await complete(fresh))throw Error('Incomplete DayWeaver shell');
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=(await caches.keys()).filter(k=>/^dayweave-v\d+$/.test(k)&&k!==CACHE);
 const state=await caches.open(rescue);
 const pinned=await (await state.match('/dayweave/_healthy'))?.text();
 let keep;
 for(const key of keys.sort((a,b)=>Number(b===pinned)-Number(a===pinned)||Number(b.split("-v")[1])-Number(a.split("-v")[1]))){
   if(!keep&&await priorShell(key))keep=key;
   else await caches.delete(key);
 }
 if(keep)await state.put('/dayweave/_previous',new Response(keep));
 await self.clients.claim();
})()));
self.addEventListener('message',e=>e.waitUntil((async()=>{
 if(!e.source?.url?.startsWith(self.location.origin+home)||'dayweave-v'+e.data?.build!==CACHE)return;
 const state=await caches.open(rescue);
 if(e.data.type==='dw-ready')await state.put('/dayweave/_healthy',new Response(CACHE));
 if(e.data.type==='dw-restore'){
   const key=await (await state.match('/dayweave/_previous'))?.text();
   const valid=key&&key!==CACHE&&await caches.has(key)&&await complete(await caches.open(key));
   if(valid)await state.put('/dayweave/_failed',new Response(CACHE));
   e.ports[0]?.postMessage(valid?key:false);
 }
})()));
async function openShell(req){
 const state=await caches.open(rescue);
 const failed=await (await state.match('/dayweave/_failed'))?.text();
 if(failed===CACHE){
   const key=await (await state.match('/dayweave/_previous'))?.text();
   const old=key&&await caches.has(key)&&await (await caches.open(key)).match(home);
   if(old)return old;
 }
 try{
   const r=await fetch(req);
   if(r.ok&&r.headers.get('content-type')?.includes('text/html'))return r;
 }catch{}
 return await (await caches.open(CACHE)).match(home)||Response.error();
}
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
    e.respondWith(openShell(req));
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
    e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(req) || (url.searchParams.has('v') && await caches.match(req)); if(hit && url.searchParams.has('v'))return hit; const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit); return hit || net; }));
  }
});

// Phone notifications (encrypted end to end by the site; the push service can't read them)
function receipt(action,token,state){
 if(!token)return Promise.resolve();
 return fetch('/api/dw/diagnostics',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,state})}).catch(()=>{});
}
let lastDisplay=Promise.resolve();
async function showBundle(d,options){
  const tag='dw-group-'+d.bundle;
  const active=await self.registration.getNotifications({tag}).catch(()=>[]);
  const n=(active.find(x=>x.tag===tag)?.data?.count||0)+1;
  const data={...options.data,count:n};
  const label=({love:'A Little Love',meals:'Meals',travel:'Travel',events:'Events',schedule:'Schedule',together:'Together'})[d.bundle.split('-')[0]]||'DayWeaver';
  if(n>1)data.url='/dayweave/#activity';
  return self.registration.showNotification(n>1&&d.title!=='DayWeaver'?label:d.title,{...options,tag,data,renotify:false,
    body:n>1?n+' updates'+(d.title&&d.title!=='DayWeaver'?' · Latest — '+d.title:'')+'. Open Activity.':options.body});
}
self.addEventListener('push', e => {
  e.waitUntil(self.clients.matchAll({type:'window'}).then(windows=>windows.filter(w=>new URL(w.url).pathname.startsWith('/dayweave/')).forEach(w=>w.postMessage({dwChange:true}))));
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch {}
  const options = { body: d.body || '', tag: d.tag || 'dayweave', icon: '/dayweave/icons/icon-192.png', badge: '/dayweave/icons/badge-96.png', data: { token:d.token, at:d.at, url: d.url || '/dayweave/' } };
  const actions=(Array.isArray(d.actions)?d.actions:[]).slice(0,self.Notification?.maxActions ?? 2);
  const display=opts=>self.registration.showNotification(d.title || 'DayWeaver',opts);
  const state=self.clients.matchAll({type:'window',includeUncontrolled:true}).then(all=>{
    const pages=all.filter(c=>new URL(c.url).pathname.startsWith('/dayweave/'));
    return pages.some(c=>c.visibilityState==='visible')?'visible':pages.length?'background':'closed';
  }).catch(()=>undefined);
  if(d.bundle&&!actions.length&&self.registration.getNotifications){
    lastDisplay=lastDisplay.catch(()=>{}).then(()=>showBundle(d,options)).catch(()=>display(options));
    e.waitUntil(lastDisplay.then(async()=>receipt('received',d.token,await state)));return;
  }
  e.waitUntil((actions.length ? display({...options,actions}).catch(()=>display(options)) : display(options)).then(async()=>receipt('received',d.token,await state)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if(e.notification.data?.token)e.waitUntil(receipt('opened',e.notification.data.token));
  const url = new URL((e.notification.data && e.notification.data.url) || '/dayweave/', self.location.origin);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/dayweave/')) return;
  if (e.action && /^#n=\d+$/.test(url.hash)) url.hash+='&choice='+encodeURIComponent(e.action);
  e.waitUntil((async()=>{
    const id=Number(url.hash.match(/^#n=(\d+)&/)?.[1]),at=e.notification.data?.at;
    if(id&&at&&['fed','complete','snooze','delay','ack','accept'].includes(e.action)){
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

// Keep this phone registered without opening DayWeaver: Android/Chrome sometimes rotates or drops a phone's push
// registration. Only runs while notifications are allowed and were turned on in DayWeaver (the saved key below);
// turning them off in DayWeaver removes the key, so nothing turns itself back on.
const META='dayweave-meta';
const keyBytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
async function keepRegistered(fresh){
  try{
    let k,uid;try{({k,uid}=JSON.parse(await (await (await caches.open(META)).match('/dayweave/__alerts')).text()))}catch{return}if(!k||!uid)return;
    const pm=self.registration.pushManager;
    if(await pm.permissionState({userVisibleOnly:true,applicationServerKey:keyBytes(k)})!=='granted')return;
    const send=(sub,extra)=>fetch('/api/dw/push',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-DayWeaver-Account':uid},body:JSON.stringify({sub:sub.toJSON(),...extra})}).then(r=>r.json()).catch(()=>({}));
    let sub=fresh||await pm.getSubscription();
    if(sub&&!fresh&&(await send(sub,{refresh:true})).registered)return;
    if(sub&&!fresh)await sub.unsubscribe().catch(()=>{});
    if(!fresh)sub=await pm.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(k)});
    await send(sub,{});
  }catch{}
}
self.addEventListener('pushsubscriptionchange',e=>e.waitUntil(keepRegistered(e.newSubscription||null)));
self.addEventListener('periodicsync',e=>{if(e.tag==='dw-keep-alerts')e.waitUntil(keepRegistered())});
