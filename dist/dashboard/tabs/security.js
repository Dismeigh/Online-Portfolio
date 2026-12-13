// Dashboard: the Security tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  // ---------- Backup and restore ----------
  const saveFile = (obj, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  // Automatic weekly backups: list, download, use one for a restore, or make one now
  let abkPicked = null;
  const drawAbk = d => {
    $('abk-where').innerHTML = d.store === 'kv'
      ? `Kept in separate Cloudflare storage, so they survive even if the database is damaged. The newest 8 are kept.${d.last ? ` Last one: ${esc(when(d.last))}.` : ''}`
      : `Kept inside the site's database (newest 8). That covers mistakes and bad restores. For extra safety, add a KV namespace named BACKUPS in Cloudflare (see Help).${d.last ? ` Last one: ${esc(when(d.last))}.` : ''}`;
    $('abk-body').innerHTML = (d.backups || []).length ? `<ul class="dash-list">${d.backups.map(b => `<li class="dash-row"><div class="dash-row-main"><b>${esc(new Date(b.at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}</b> <span class="dash-meta">${Math.max(1, Math.round(b.size / 1024))} KB</span></div>
      <div class="dash-row-actions"><a class="dash-btn dash-small" href="/api/admin/autobackup?id=${encodeURIComponent(b.id)}" download>Download</a><button type="button" class="dash-btn dash-small" data-abk="${esc(b.id)}">Restore from this</button></div></li>`).join('')}</ul>`
      : '<p class="dash-note">None yet. The first one is made automatically within a day or so, or tap Back up now.</p>';
  };
  const loadAbk = async () => { const { status, data } = await api('autobackup'); if (status === 200) drawAbk(data); };
  $('abk-now').addEventListener('click', async () => {
    $('abk-now').disabled = true;
    const { status, data } = await api('autobackup', { action: 'now' });
    $('abk-now').disabled = false;
    if (status !== 200) return flash($('abk-msg'), data.error || 'Couldn\u2019t make a backup.');
    drawAbk(data); flash($('abk-msg'), 'Backed up.', true);
  });
  $('abk-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-abk]'); if (!b) return;
    const r = await fetch(`/api/admin/autobackup?id=${encodeURIComponent(b.dataset.abk)}`, { credentials: 'same-origin' });
    if (!r.ok) return flash($('abk-msg'), 'Couldn\u2019t load that backup.');
    abkPicked = await r.json(); $('bk-file').value = '';
    flash($('bk-msg'), `Using the automatic backup from ${when(abkPicked.at)}. Pick the parts below, then tap Restore.`, true);
    $('bk-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('bk-file').addEventListener('change', () => { abkPicked = null; });
  $('bk-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = $('bk-file').files[0]; if (!f && !abkPicked) return flash($('bk-msg'), 'Pick a backup file first.');
    let backup = abkPicked; if (f) { try { backup = JSON.parse(await f.text()); } catch { return flash($('bk-msg'), 'That file couldn\u2019t be read.'); } }
    if (backup?.app !== 'dismeigh-dashboard-backup') return flash($('bk-msg'), 'That isn\u2019t a dashboard backup file.');
    const only = [...document.querySelectorAll('#bk-only input:checked')].map(i => i.value);
    if (!only.length) return flash($('bk-msg'), 'Pick at least one part to restore.');
    if (!confirm(`Restore from the backup made ${when(backup.at)}? The parts you picked get replaced (the Ship\u2019s Log only gets missing entries added).`)) return;
    const { data } = await api('backup', { backup, only });
    flash($('bk-msg'), data.error || `Restored: ${data.done.join(', ')}.`); $('bk-file').value = ''; abkPicked = null;
  });
  $('bk-before').addEventListener('click', async () => {
    const { status, data } = await api('backup', { action: 'before' });
    if (status !== 200) return flash($('bk-msg'), data.error || 'Couldn\u2019t get it.');
    saveFile(data, 'dismeigh-backup-before-restore.json');
  });

  // ---------- Login history ----------
  // Passkey list and adding one (Security tab)
  const pkName = () => { const ua = navigator.userAgent; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'This device'; };
  function drawPasskeys(list) {
    $('pk-add').hidden = !pkSupported;
    $('pk-list').innerHTML = list.length ? `<ul class="dash-pk-list">${list.map(k => `<li><span><b>${esc(k.name)}</b><span class="dash-meta">Added ${esc(when(new Date(k.created).toISOString()))}${k.last ? ` &middot; last used ${esc(when(new Date(k.last).toISOString()))}` : ' &middot; not used yet'}</span></span><span class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-pk-rename="${esc(k.id)}">Rename</button><button type="button" class="dash-btn dash-small dash-danger" data-pk-remove="${esc(k.id)}">Remove</button></span></li>`).join('')}</ul>`
      : `<p class="dash-note">${pkSupported ? 'No passkeys yet. Tap \u201cAdd a passkey\u201d on the phone or computer you sign in from most.' : 'This browser can\u2019t make passkeys. Try Safari, Chrome or Edge on a recent phone or computer.'}</p>`;
  }
  const loadPasskeys = async () => { const r = await api('passkey'); if (r.status === 200) drawPasskeys(r.data.passkeys); };
  $('pk-add').addEventListener('click', async () => {
    const o = await api('passkey', { action: 'registerOptions' });
    if (o.status !== 200) return flash($('pk-msg'), o.data.error || 'Couldn\u2019t start.');
    const d = o.data;
    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey: { ...d, challenge: unb64u(d.challenge), user: { ...d.user, id: unb64u(d.user.id) }, excludeCredentials: d.excludeCredentials.map(c => ({ type: 'public-key', id: unb64u(c.id) })) } });
    } catch (err) { return flash($('pk-msg'), err?.name === 'InvalidStateError' ? 'This device already has a passkey here.' : err?.name === 'NotAllowedError' ? 'Cancelled.' : 'This device couldn\u2019t make a passkey.'); }
    const r = cred.response;
    if (!r.getPublicKey || !r.getAuthenticatorData) return flash($('pk-msg'), 'This browser is too old for passkeys here. Update it and try again.');
    const name = prompt('Name this passkey (so you know which device it is):', pkName()) || pkName();
    const res = await api('passkey', { action: 'register', id: cred.id, clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.getAuthenticatorData()), publicKey: b64u(r.getPublicKey()), alg: r.getPublicKeyAlgorithm(), name });
    if (res.status !== 200) return flash($('pk-msg'), res.data.error || 'Couldn\u2019t add it.');
    drawPasskeys(res.data.passkeys); flash($('pk-msg'), `Added. Next time, tap \u201cSign in with a passkey\u201d on this device.`);
  });
  $('pk-list').addEventListener('click', async e => {
    const rm = e.target.closest('[data-pk-remove]'), rn = e.target.closest('[data-pk-rename]');
    if (rm && confirm('Remove this passkey? That device will need the password and code again.')) { const r = await api('passkey', { action: 'remove', id: rm.dataset.pkRemove }); if (r.status === 200) drawPasskeys(r.data.passkeys); }
    if (rn) { const name = prompt('New name:'); if (name) { const r = await api('passkey', { action: 'rename', id: rn.dataset.pkRename, name }); if (r.status === 200) drawPasskeys(r.data.passkeys); } }
  });

  // ---------- Pause switches ----------
  function drawKill(sw) {
    const paused = Object.values(sw).filter(x => x.on).length;
    $('ks-chip').className = `dash-chip ${paused ? 'dash-chip-warn' : 'dash-chip-ok'}`; $('ks-chip-text').textContent = paused ? `${paused} paused` : 'All on';
    $('ks-list').innerHTML = Object.entries(sw).map(([k, x]) => `<label class="dash-kill-row${x.on ? ' is-paused' : ''}"><input type="checkbox" data-kill="${k}" ${x.on ? 'checked' : ''}> <span>${esc(x.label)}</span><b>${x.on ? 'Paused' : 'On'}</b></label>`).join('');
  }
  const loadKill = async () => { const r = await api('kill'); if (r.status === 200) drawKill(r.data.switches); };
  $('ks-list').addEventListener('change', async () => {
    const body = Object.fromEntries([...document.querySelectorAll('[data-kill]')].map(i => [i.dataset.kill, i.checked]));
    const r = await api('kill', body);
    if (r.status !== 200) return flash($('ks-msg'), 'Couldn\u2019t save. Try again.');
    drawKill(r.data.switches); flash($('ks-msg'), 'Saved. It takes effect within about 15 seconds.');
  });

  // ---------- Decoys (lib/decoys.js) ----------
  const dyWhen = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  function drawDecoys(d) {
    $('dy-chip-t').textContent = d.targeted.some(t => Date.now() - Date.parse(t.at) < 7 * 86400000) ? 'Bait touched this week' : `${d.week} scans this week`;
    $('dy-chip').className = `dash-chip ${d.targeted.some(t => Date.now() - Date.parse(t.at) < 7 * 86400000) ? 'dash-chip-warn' : 'dash-chip-ok'}`;
    $('dy-body').innerHTML = `
      <div class="dash-numbers"><div><b>${d.today}</b><span>scanner hits today</span></div><div><b>${d.week}</b><span>this week</span></div><div><b>${d.blocked.length}</b><span>blocked right now</span></div></div>
      <h3 class="dash-h3">Targeted bait</h3>
      ${d.targeted.length ? `<ul class="dash-list">${d.targeted.map(t => `<li><b>${esc(t.bait)}</b> <span class="dash-meta">${esc(dyWhen(t.at))}${t.place ? ` &middot; ${esc(t.place)}` : ''}</span></li>`).join('')}</ul>` : '<p class="dash-note">Nobody has touched the bait. Good.</p>'}
      ${d.blocked.length ? `<h3 class="dash-h3">Blocked right now</h3><ul class="dash-list">${d.blocked.map(b => `<li class="dash-row"><div class="dash-row-main"><b>${b.targeted ? 'Touched bait' : 'Scanner'}</b> <span class="dash-meta">${b.hits} hit${b.hits === 1 ? '' : 's'}${b.place ? ` &middot; ${esc(b.place)}` : ''} &middot; until ${esc(dyWhen(b.until))}</span></div>
        <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-dy-unblock="${esc(b.id)}">Unblock</button></div></li>`).join('')}</ul>
        <div class="dash-actions"><button type="button" class="dash-btn dash-small" data-dy-unblock="all">Unblock everyone</button></div>` : ''}`;
  }
  async function loadDecoys() { const { status, data } = await api('decoys'); if (status === 200) drawDecoys(data); }
  $('dy-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-dy-unblock]'); if (!b) return;
    const { status, data } = await api('decoys', { action: 'unblock', id: b.dataset.dyUnblock });
    if (status === 200) { drawDecoys(data); flash($('dy-msg'), 'Unblocked.'); }
  });

  // ---------- Audit trail (lib/audit.js) ----------
  async function loadAudit() {
    const { status, data } = await api(`audit${$('adt-sens').checked ? '?sensitive=1' : ''}`); if (status !== 200) return;
    const c = data.chain;
    $('adt-chip-t').textContent = c.ok ? `Sealed · ${c.count} entr${c.count === 1 ? 'y' : 'ies'}` : 'Chain broken!';
    $('adt-chip').className = `dash-chip ${c.ok ? 'dash-chip-ok' : 'dash-chip-warn'}`;
    const warn = c.ok ? '' : `<li class="dash-row is-bad"><div class="dash-row-main"><b>The trail was tampered with</b><p>Around ${esc(new Date(c.brokenAt).toLocaleString())}: ${esc(c.why)}. If you didn't restore an old backup, sign out everywhere and change your password.</p></div></li>`;
    $('adt-list').innerHTML = warn + (data.entries.length ? data.entries.map(e => `<li class="dash-row${e.sensitive ? ' is-bad' : ''}"><div class="dash-row-main"><b>${esc(e.what)}${e.action ? ` · ${esc(e.action)}` : ''}</b> <span class="dash-meta">${esc(new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(e.device)} · ${esc(e.place)}</span>${e.summary ? `<p>${esc(e.summary)}</p>` : ''}</div></li>`).join('') : '<li class="dash-note">No changes recorded yet.</li>');
  }
  $('adt-sens').addEventListener('change', loadAudit);

  // ---------- Client data encryption (lib/fieldcrypt.js) ----------
  // The key is made here in the browser (never sent to the site); you paste it into Cloudflare yourself.
  const ceKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  function drawCrypto(d) {
    const rows = d.tables.reduce((a, t) => a + t.rows, 0), enc = d.tables.reduce((a, t) => a + t.encrypted, 0), names = { jobs: 'Jobs', quote_requests: 'Quote requests', support_tickets: 'Support requests', trash: 'Trash' };
    $('ce-chip-t').textContent = d.badKey ? 'Key is wrong' : d.on ? (enc >= rows ? 'On' : `On · ${rows - enc} not yet`) : 'Off';
    $('ce-chip').className = `dash-chip ${d.badKey ? 'dash-chip-warn' : d.on && enc >= rows ? 'dash-chip-ok' : d.on ? 'dash-chip-warn' : ''}`;
    $('ce-body').innerHTML = `
      ${d.badKey ? '<p class="dash-note"><b>CLIENT_DATA_KEY isn&rsquo;t a valid key.</b> It must be 32 random bytes in base64 (44 characters). Make one below.</p>' : ''}
      ${!d.on ? `<ol class="ce-steps"><li>Tap <b>Make a key</b> and copy it.</li><li>Save it somewhere safe too (a password manager). <b>Without it, encrypted records can&rsquo;t be read.</b></li><li>In Cloudflare (your Pages project, Settings, Variables and secrets), add it as a secret named <code>CLIENT_DATA_KEY</code>.</li><li>Come back and tap <b>Encrypt existing records</b>.</li></ol>` : ''}
      <ul class="dash-list">${d.tables.map(t => `<li><b>${esc(names[t.table] || t.table)}</b> <span class="dash-meta">${t.encrypted} of ${t.rows} encrypted</span></li>`).join('')}</ul>
      ${d.rotating ? '<p class="dash-note">Changing keys: the old key (CLIENT_DATA_KEY_OLD) is still being read. Tap Encrypt existing records to move everything to the new key, then remove the old one.</p>' : ''}
      <div class="dash-actions"><button type="button" class="dash-btn dash-small" id="ce-make">Make a key</button>${d.on ? '<button type="button" class="dash-btn dash-small dash-primary" id="ce-run">Encrypt existing records</button>' : ''}</div>
      <p class="ce-key" id="ce-key" hidden><code></code> <button type="button" class="dash-btn dash-small" id="ce-copy">Copy</button></p>`;
  }
  async function loadCrypto() { const { status, data } = await api('crypto'); if (status === 200) drawCrypto(data); }
  $('ce-body').addEventListener('click', async e => {
    if (e.target.id === 'ce-make') { const k = $('ce-key'); k.hidden = false; k.querySelector('code').textContent = ceKey(); flash($('ce-msg'), 'Made in your browser. It isn’t saved anywhere until you add it in Cloudflare.'); }
    if (e.target.id === 'ce-copy') { try { await navigator.clipboard.writeText($('ce-key').querySelector('code').textContent); flash($('ce-msg'), 'Copied.'); } catch { flash($('ce-msg'), 'Select the key and copy it.'); } }
    if (e.target.id === 'ce-run') { e.target.disabled = true; const { status, data } = await api('crypto', { action: 'encrypt' }); e.target.disabled = false; if (status !== 200) return flash($('ce-msg'), data.error || 'That didn’t work.'); drawCrypto(data); flash($('ce-msg'), `Done: ${data.changed} record${data.changed === 1 ? '' : 's'} encrypted.`); }
  });

  // ---------- Lockdown (lib/lockdown.js) ----------
  let ldOn = false;
  function drawLock(d) {
    ldOn = d.on;
    $('ld-chip-t').textContent = d.on ? 'ON' : 'Off'; $('ld-chip').className = `dash-chip ${d.on ? 'dash-chip-warn' : 'dash-chip-ok'}`;
    $('ld-btn').textContent = d.on ? 'Lift lockdown' : 'Turn on lockdown';
    $('ld-btn').classList.toggle('ld-go', !d.on);
    if (d.on) $('ld-msg').textContent = `On since ${new Date(d.since).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (${d.by}).`;
  }
  async function loadLock() { const { status, data } = await api('lockdown'); if (status === 200) drawLock(data); }
  $('ld-btn').addEventListener('click', async () => {
    if (!ldOn && !confirm('Turn on lockdown? Every other device is signed out and public forms pause until you lift it.')) return;
    $('ld-btn').disabled = true;
    const { status, data } = await api('lockdown', { action: ldOn ? 'off' : 'on' });
    $('ld-btn').disabled = false;
    if (status !== 200) return flash($('ld-msg'), data.error || 'That didn’t work.');
    drawLock(data); flash($('ld-msg'), data.on ? 'Lockdown is on. Other devices are signed out.' : 'Lockdown lifted. Public forms are back.');
  });

  // ---------- Weekly security check (lib/secdigest.js) ----------
  function drawDigest(r) {
    const d = r.digest, n = d.numbers, when = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const label = { clear: 'All clear', look: 'Worth a look', act: 'Act now' }[d.grade];
    $('swd-chip-t').textContent = label; $('swd-chip').className = `dash-chip ${d.grade === 'clear' ? 'dash-chip-ok' : 'dash-chip-warn'}`;
    $('swd-off').checked = r.off;
    const li = (t, cls = '') => `<li class="dash-row${cls}"><div class="dash-row-main">${t}</div></li>`;
    const zap = d.zap ? `ZAP: last scan ${d.zap.last.ok ? 'passed' : '<b>found something</b>'} (${when(d.zap.last.at)})${d.zap.full ? `, full attack scan ${d.zap.full.ok ? 'passed' : '<b>failed</b>'} (${when(d.zap.full.at)})` : ''}` : 'ZAP: couldn’t reach GitHub just now';
    const sc = d.scorecard ? `OpenSSF Scorecard: <b>${esc(String(d.scorecard.score))}/10</b>${d.scorecard.low.length ? ` (weakest: ${esc(d.scorecard.low.join(', '))})` : ''}` : 'Scorecard: not available just now';
    $('swd-body').innerHTML = `
      ${d.act.length || d.look.length ? `<ul class="dash-list">${d.act.map(x => li(esc(x), ' is-bad')).join('')}${d.look.map(x => li(esc(x))).join('')}</ul>` : '<p class="dash-note">Nothing needs you this week.</p>'}
      <ul class="dash-list">
        ${li(`<b>${n.scans}</b> scanner probes caught, <b>${n.targeted}</b> targeted bait hits, <b>${n.blockedNow}</b> blocked right now`)}
        ${li(`<b>${n.signins}</b> sign-ins, <b>${n.failed}</b> failed, <b>${n.sensitive}</b> sensitive changes`)}
        ${li(`Audit trail: ${d.chain.ok ? `sealed (${d.chain.count} entries)` : `<b>broken</b>: ${esc(d.chain.why || '')}`}`, d.chain.ok ? '' : ' is-bad')}
        ${li(zap)}${li(sc)}
      </ul>
      <p class="dash-meta">Checked ${new Date(d.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>`;
  }
  async function loadDigest() { const { status, data } = await api('secdigest'); if (status === 200) drawDigest(data); }
  $('swd-refresh').addEventListener('click', async () => {
    $('swd-refresh').disabled = true; const { status, data } = await api('secdigest', { action: 'refresh' }); $('swd-refresh').disabled = false;
    if (status !== 200) return flash($('swd-msg'), data.error || 'That didn’t work.');
    drawDigest(data); flash($('swd-msg'), 'Up to date.');
  });
  $('swd-off').addEventListener('change', async e => { const { status, data } = await api('secdigest', { action: 'off', off: e.target.checked }); if (status === 200) drawDigest(data); });
  loaders.security = async () => {
    loadDigest();
    loadLock();
    loadCrypto();
    loadAudit();
    loadDecoys();
    loadKill(); loadPasskeys(); loadKeys();
    loadBackup(); loadDevices(); loadAbk();
    const { data } = await api('history');
    const bad = ev => /wrong|blocked/i.test(ev);
    $('sec-body').innerHTML = (data.history || []).length ? `<ul class="dash-list">${data.history.map(h => `
      <li class="dash-row${bad(h.event) ? ' is-bad' : ''}"><div class="dash-row-main"><b>${esc(h.event)}</b> <span class="dash-meta">${esc(when(h.at))}</span><p>${esc(h.device)} · ${esc(h.place)}</p></div></li>`).join('')}</ul>` : '<p class="dash-note">Nothing yet.</p>';
  };

  // ---------- Known devices + sign out everywhere ----------
  async function loadDevices() {
    const { data } = await api('devices'); const list = data.devices || [];
    $('dv-body').innerHTML = list.length ? `<ul class="dash-list">${list.map(d => `<li class="dash-row"><div class="dash-row-main"><b>${esc(d.label)}</b> <span class="dash-meta">${esc(d.place)}</span><p class="dash-req-meta">First seen ${esc(when(d.first))} · last login ${esc(when(d.last))}</p></div>
      <div class="dash-row-actions"><button type="button" class="dash-btn dash-small" data-dv="${esc(d.h)}">Forget</button></div></li>`).join('')}</ul>` : '<p class="dash-note">No devices remembered yet. They\u2019re added the next time you log in.</p>';
  }
  $('dv-body').addEventListener('click', async e => { const b = e.target.closest('[data-dv]'); if (!b || !confirm('Forget this device? Its next login will count as new and ping your phone.')) return; await api('devices', { action: 'forget', h: b.dataset.dv }); loadDevices(); });
  $('dv-out').addEventListener('click', async () => {
    if (!confirm('Sign out everywhere? Every other phone and computer gets logged out right away. You stay logged in here.')) return;
    const { status } = await api('devices', { action: 'signout' });
    flash($('dv-msg'), status === 200 ? 'Done. Everywhere else is signed out.' : 'That didn\u2019t work. Try again.');
  });

  // ---------- Backup codes ----------
  let shownCodes = [];
  const loadBackup = async () => {
    const { data } = await api('backupcodes');
    $('bc-info').textContent = data.made ? `${data.left} of 10 left, made ${when(data.made)}.${data.left <= 3 ? ' Running low: make a fresh set.' : ''}` : 'You don\u2019t have any yet. Make a set now, before you need them.';
  };
  $('bc-make').addEventListener('click', async () => {
    if (!confirm('Make a new set of 10 backup codes? Any old ones stop working.')) return;
    const { data } = await api('backupcodes', { action: 'make' }); shownCodes = data.codes || [];
    $('bc-list').innerHTML = shownCodes.map(c => `<li><code>${esc(c)}</code></li>`).join(''); $('bc-show').hidden = false; loadBackup();
  });
  const codesText = () => `Dismeigh dashboard backup codes (made ${new Date().toLocaleDateString()})\nEach works once instead of the 6-digit code.\n\n${shownCodes.join('\n')}\n`;
  $('bc-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(codesText()); flash($('bc-info'), 'Copied.'); } catch {} });
  $('bc-save').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([codesText()], { type: 'text/plain' })); a.download = 'dismeigh-backup-codes.txt'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); });

  // ---------- Install as an app ----------
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('install-btn').hidden = false; });
  $('install-btn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $('install-btn').hidden = true; });
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('install-note').textContent = 'You’re using the installed dashboard app.';

  // Key ages (lib/secretage.js): how old each secret is and when it's due. Values never leave Cloudflare.
  const kaDay = d => new Date(`${d}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  function drawKeys(d) {
    const keys = d.keys || [], due = keys.filter(k => k.overdue).length;
    $('ka-chip').className = `dash-chip ${due ? 'dash-chip-warn' : 'dash-chip-ok'}`;
    $('ka-chip-text').textContent = due ? `${due} due` : 'All fresh';
    $('ka-list').innerHTML = keys.map(k => {
      const age = !k.set ? 'Not set (that feature is off)' : `${k.known ? `Changed ${esc(kaDay(k.since))}` : `In place since at least ${esc(kaDay(k.since))}`} (${k.age} day${k.age === 1 ? '' : 's'})`;
      const when = !k.set ? '' : k.every ? (k.overdue ? '<b class="ka-due">Time for a new one</b>' : `Next change by ${esc(kaDay(k.due))}`) : 'No schedule';
      return `<li class="${k.overdue ? 'ka-old' : ''}"><div><b>${esc(k.label)}</b> <code>${esc(k.name)}</code><p>${age}${when ? ` &middot; ${when}` : ''}</p><p class="dash-hint">${esc(k.why)} ${esc(k.where)}</p></div>${k.set ? `<button type="button" class="dash-btn dash-small" data-ka="${esc(k.name)}">I changed it</button>` : ''}</li>`;
    }).join('');
  }
  async function loadKeys() { const { status, data } = await api('keys'); if (status === 200) drawKeys(data); }
  $('ka-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-ka]'); if (!b) return;
    const { status, data } = await api('keys', { name: b.dataset.ka });
    if (status === 200) { drawKeys(data); flash($('ka-msg'), 'Noted. Its clock starts over today.'); } else flash($('ka-msg'), data.error || 'Couldn’t save.');
  });
