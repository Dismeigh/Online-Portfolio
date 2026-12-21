// Dashboard page for DayWeaver members (/api/admin/dayweave). Invites and resets need re-verification (lib/admin.js).
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const msg = t => { $('#msg').textContent = t || ''; };
const post = (p, b) => fetch(p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, data: await r.json().catch(() => ({})) }));
async function stepUp(what) {
  const o = (await post('/api/admin/stepup', { action: 'options' })).data;
  if (o.passkeys && window.PublicKeyCredential) {
    try {
      const c = await navigator.credentials.get({ publicKey: { challenge: unb64u(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: 'required', allowCredentials: o.allowCredentials.map(x => ({ type: 'public-key', id: unb64u(x.id) })) } });
      const r = await post('/api/admin/stepup', { action: 'passkey', id: b64u(c.rawId), clientDataJSON: b64u(c.response.clientDataJSON), authenticatorData: b64u(c.response.authenticatorData), signature: b64u(c.response.signature) });
      if (r.status === 200) return true;
    } catch {}
  }
  const code = prompt(`To ${what}, type a code from your authenticator app:`);
  if (!code) return false;
  const r = await post('/api/admin/stepup', { action: 'code', code: code.trim() });
  if (r.status !== 200) { msg(r.data.error || 'That code didn’t work.'); return false; }
  return true;
}
async function act(body) {
  let r = await post('/api/admin/dayweave', body);
  if (r.status === 403 && r.data.stepUp) { if (!(await stepUp(r.data.what || 'do that'))) return null; r = await post('/api/admin/dayweave', body); }
  if (r.status === 401) { location.href = '/dashboard/'; return null; }
  if (r.status !== 200) { msg(r.data.error || 'That didn’t work.'); return null; }
  return r.data;
}
function showLink(d, what) { $('#out').hidden = false; $('#link').value = location.origin + d.path; $('#exp').textContent = new Date(d.expires).toLocaleString(); msg(''); $('#out p').firstChild.textContent = `Send this ${what} privately (a text is fine). It works once and expires `; load(); }
async function load() {
  const r = await fetch('/api/admin/dayweave', { credentials: 'same-origin' });
  if (r.status === 401) { location.href = '/dashboard/'; return; }
  const d = await r.json();
  $('#members').innerHTML = d.members.length ? d.members.map(m => `<div class="li"><span class="grow"><span style="display:block;font-weight:600">${esc(m.name)}</span><span class="dim tiny">${esc(m.email)} · joined ${esc(new Date(m.created).toLocaleDateString())}</span><br><button type="button" style="margin:9px 0;padding:10px" class="tag" data-schedule="${m.id===d.scheduleAdmin?'':esc(m.id)}" data-name="${esc(m.name)}">${m.id===d.scheduleAdmin?'Schedule admin · Remove':'Make schedule admin'}</button> <button type="button" style="margin:9px 0;padding:10px" class="tag" data-fit="${m.id===d.fitOwner?'':esc(m.id)}" data-name="${esc(m.name)}">${m.id===d.fitOwner?'Private fitness tracker · Remove':'Give private fitness tracker'}</button></span><button type="button" class="tag" data-reset="${esc(m.id)}" data-name="${esc(m.name)}">Reset link</button></div>`).join('') : '<div class="li dim small">No one yet. Make an invite link for yourself first, then one for her.</div>';
  $('#invite').disabled = d.members.length >= d.max;
  $('#invite').textContent = d.members.length >= d.max ? 'DayWeaver is full (2 of 2)' : `Make an invite link (${d.members.length} of ${d.max} joined)`;
  const u = d.usage; if (u) { const mb = b => b == null ? 'unknown' : b < 1e6 ? `${(b / 1e3).toFixed(0)} KB` : `${(b / 1e6).toFixed(1)} MB`, pct = (b, m) => b == null ? '' : ` (${(b / m * 100).toFixed(b / m < 0.01 ? 2 : 1)}% of the free ${m / 1e9} GB)`;
    $('#usage').innerHTML = `<p style="margin:4px 0">Database: ${mb(u.dbBytes)}${pct(u.dbBytes, u.limits.d1)} — whole site</p><p style="margin:4px 0">Photos: ${u.photos} · ${mb(u.photoBytes)}${pct(u.photoBytes, u.limits.r2)}</p><p style="margin:4px 0">Screenshot reads today: ${u.reads} of ${u.readsMax}</p><p style="margin:4px 0">Phones with notifications: ${u.devices} · notifications kept: ${u.inbox} · history entries: ${u.activity}</p><p style="margin:4px 0">Records: ${u.kinds.map(k => `${esc(k.kind)} ${k.n}`).join(' · ') || 'none yet'}</p>`; }
  $('#pending').textContent = d.pending.length ? `${d.pending.length} unused link${d.pending.length > 1 ? 's' : ''} still open.` : 'No unused links.';
}
$('#invite').addEventListener('click', async () => { const d = await act({ action: 'invite' }); if (d) showLink(d, 'invite link'); });
$('#cancel').addEventListener('click', async () => { if (await act({ action: 'cancel' })) { $('#out').hidden = true; load(); msg(''); } });
$('#copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#link').value); $('#copy').textContent = 'Copied'; } catch { $('#link').select(); } });
$('#members').addEventListener('click', async e => {
  const fit=e.target.closest('[data-fit]');
  if(fit){
    const user=fit.dataset.fit;
    if(!confirm(user?`Turn on the private fitness tracker for ${fit.dataset.name}? Only they will see it. The other member is never shown it or told about it.`:'Turn off the private fitness tracker? Its records are kept, and come back if you turn it on again for the same person.'))return;
    if(await act({action:'fitness-owner',user})){await load();msg('Saved. Reopen DayWeaver to see Fitness under More.')}
    return;
  }
  const role=e.target.closest('[data-schedule]');
  if(role){
    const user=role.dataset.schedule;
    if(!confirm(user?`Let ${role.dataset.name} manage both work schedules? This replaces any previous schedule admin.`:'Remove shared schedule editing?'))return;
    const saved=await act({action:'schedule-admin',user});
    if(saved){await load();msg('Saved. Reopen DayWeaver to use the new settings.')}
    return;
  }
  const b = e.target.closest('[data-reset]'); if (!b) return;
  if (!confirm(`Make a one-time reset link for ${b.dataset.name}? Using it signs them out everywhere, and DayWeaver tells them a reset happened.`)) return;
  const d = await act({ action: 'reset', user: b.dataset.reset }); if (d) showLink(d, `reset link for ${b.dataset.name}`);
});
load();
