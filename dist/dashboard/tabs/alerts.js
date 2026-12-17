// Dashboard: the Alerts tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  // ---------- Phone alerts (Web Push) ----------
  const alertKinds = () => [...document.querySelectorAll('#al-kinds input:checked')].map(i => i.value);
  const deviceName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows PC' : 'Device'; };
  const KIND_NAMES = { log: 'Ship\u2019s Log', kofi: 'Ko-fi', goal: 'Goal', login: 'Logins', recap: 'Weekly recap', health: 'Site health', quote: 'Quote requests', briefing: 'Morning briefing', stash: 'Stash guardian' };
  const toKey = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  let pushKey = '', mySub = null;
  const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function drawQuiet(q, now, held) {
    if (!q) return;
    $('qh-on').checked = q.on; $('qh-from').value = q.from; $('qh-to').value = q.to;
    document.querySelectorAll('#qh-allow input').forEach(i => { i.checked = q.allow.includes(i.value); });
    const snoozed = q.snooze > Date.now(), until = snoozed ? new Date(q.snooze).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    $('qh-chip').className = `dash-chip ${q.on || snoozed ? 'dash-chip-ok' : ''}`;
    $('qh-chip-text').textContent = snoozed ? `Snoozed till ${until}${held ? ` \u00b7 ${held} waiting` : ''}` : q.on ? (now ? `Quiet now${held ? ` \u00b7 ${held} waiting` : ''}` : `${hourName(q.from)} to ${hourName(q.to)}`) : 'Off';
    $('qh-snooze-line').textContent = snoozed ? `Snoozed until ${until}. Alerts you picked below still come through.` : 'Need a break right now?';
    $('qh-unsnooze').hidden = !snoozed;
  }
  document.querySelectorAll('[data-snooze]').forEach(b => b.addEventListener('click', async () => {
    const r = await api('push', { action: 'snooze', hours: Number(b.dataset.snooze) });
    if (r.status !== 200) return flash($('qh-msg'), r.data.error || 'Couldn\u2019t do that.');
    flash($('qh-msg'), b.dataset.snooze === '0' ? 'Snooze ended. Anything that waited is on its way.' : `Snoozed for ${b.dataset.snooze} hour${b.dataset.snooze === '1' ? '' : 's'}.`); loaders.alerts();
  }));
  $('qh-save').addEventListener('click', async () => {
    const quiet = { on: $('qh-on').checked, from: Number($('qh-from').value), to: Number($('qh-to').value), allow: [...document.querySelectorAll('#qh-allow input:checked')].map(i => i.value) };
    if (quiet.on && quiet.from === quiet.to) return flash($('qh-msg'), 'Pick different start and end times.');
    const r = await api('push', { action: 'quiet', quiet });
    if (r.status !== 200) return flash($('qh-msg'), r.data.error || 'Couldn\u2019t save.');
    flash($('qh-msg'), quiet.on ? 'Saved. Your phone will stay quiet during those hours.' : 'Quiet hours are off.'); loaders.alerts();
  });
  loaders.alerts = async () => {
    loadBriefingSettings();
    const { data } = await api('push'); pushKey = data.key; drawQuiet(data.quiet, data.quietNow, data.held);
    const iosBrowser = /iPhone|iPad/.test(navigator.userAgent) && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone);
    mySub = pushOk() ? await navigator.serviceWorker.ready.then(r => r.pushManager.getSubscription()).catch(() => null) : null;
    const mine = mySub && (data.devices || []).find(d => d.endpoint === mySub.endpoint);
    if (mine) document.querySelectorAll('#al-kinds input').forEach(i => { i.checked = mine.kinds.includes(i.value); });
    $('al-chip').className = `dash-chip ${mine ? 'dash-chip-ok' : ''}`; $('al-chip-text').textContent = mine ? 'On here' : 'Off here';
    $('al-on').textContent = mine ? 'Save choices' : 'Turn on alerts here';
    $('al-test').hidden = $('al-off').hidden = !mine;
    $('al-on').disabled = !pushOk() || iosBrowser;
    $('al-note').textContent = iosBrowser ? 'On iPhone, alerts only work in the installed dashboard app. Add it to your home screen (Share \u2192 Add to Home Screen), open it from there, then come back to this tab.'
      : !pushOk() ? 'This browser can\u2019t do alerts. Try the installed dashboard app on your phone.'
      : 'Get a notification when something happens on the site. Each phone or computer picks its own alerts.';
    $('al-devices').innerHTML = (data.devices || []).length ? `<ul class="dash-list">${data.devices.map(d => `
      <li class="dash-row"><div class="dash-row-main"><b>${esc(d.label)}${mySub && d.endpoint === mySub.endpoint ? ' (this one)' : ''}</b> <span class="dash-meta">since ${esc(when(d.at))}</span>
        <p>${d.kinds.length ? esc(d.kinds.map(k => KIND_NAMES[k] || k).join(', ')) : 'No alerts picked'}</p></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small dash-danger" data-unsub="${esc(d.endpoint)}">Remove</button></div></li>`).join('')}</ul>` : '<p class="dash-note">None yet.</p>';
  };
  $('al-on').addEventListener('click', async () => {
    try {
      if (mySub && !$('al-off').hidden) { await api('push', { action: 'kinds', endpoint: mySub.endpoint, kinds: alertKinds() }); flash($('al-msg'), 'Saved.'); return loaders.alerts(); }
      if ((await Notification.requestPermission()) !== 'granted') return flash($('al-msg'), 'Notifications are blocked. Allow them in your phone\u2019s settings for this app, then try again.');
      const reg = await navigator.serviceWorker.ready;
      const old = await reg.pushManager.getSubscription();
      if (old && old.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(old.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== pushKey) await old.unsubscribe();
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(pushKey) });
      const { data } = await api('push', { action: 'subscribe', sub: sub.toJSON(), kinds: alertKinds(), label: deviceName() });
      flash($('al-msg'), data.error || 'Alerts are on for this device. Try "Send a test".');
    } catch { flash($('al-msg'), 'Couldn\u2019t turn alerts on here. Try again in the installed app.'); }
    loaders.alerts();
  });
  $('al-test').addEventListener('click', async () => { if (!mySub) return; const { data } = await api('push', { action: 'test', endpoint: mySub.endpoint }); flash($('al-msg'), data.error || 'Sent. It should pop up in a few seconds.'); });
  $('al-off').addEventListener('click', async () => {
    if (!mySub) return;
    await api('push', { action: 'remove', endpoint: mySub.endpoint }); await mySub.unsubscribe().catch(() => {});
    flash($('al-msg'), 'Alerts are off for this device.'); loaders.alerts();
  });
  $('al-devices').addEventListener('click', async e => {
    const b = e.target.closest('[data-unsub]'); if (!b || !confirm('Stop alerts on that device?')) return;
    await api('push', { action: 'remove', endpoint: b.dataset.unsub });
    if (mySub && b.dataset.unsub === mySub.endpoint) await mySub.unsubscribe().catch(() => {});
    loaders.alerts();
  });

  // ---------- Morning briefing settings (lib/briefing.js) ----------
  $('mbs-hour').innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}">${h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`}</option>`).join('');
  function drawBriefingSettings(s) { $('mbs-on').checked = s.on; $('mbs-hour').value = s.hour; $('mbs-chip').textContent = s.on ? `Daily at ${$('mbs-hour').selectedOptions[0].textContent}` : 'Off'; }
  async function loadBriefingSettings() { const { status, data } = await api('briefing'); if (status === 200) drawBriefingSettings(data.settings); }
  $('mbs-save').addEventListener('click', async () => {
    const { status, data } = await api('briefing', { settings: { on: $('mbs-on').checked, hour: Number($('mbs-hour').value) } });
    if (status !== 200) return flash($('mbs-msg'), 'Couldn’t save.');
    drawBriefingSettings(data.settings); flash($('mbs-msg'), data.settings.on ? 'Saved. Your first briefing comes tomorrow morning (or tap Send one now).' : 'Turned off.');
    loaders.alerts();
  });
  $('mbs-now').addEventListener('click', async () => {
    const { status, data } = await api('briefing', { action: 'now' });
    if (status !== 200) return flash($('mbs-msg'), 'Couldn’t make one.');
    flash($('mbs-msg'), `Sent: “${data.last.title}”. The full version is on the Overview tab.`);
  });
