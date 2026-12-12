// Dashboard: the Guestbook tab. Loaded the first time that tab opens (see "Tab files" in /dashboard.js).
// Shares the dashboard's top-level names ($, esc, api, flash, loaders, openTab, ...) with /dashboard.js and the other tab
// files: they're all plain scripts on one page. Run "node scripts/dash-tabs.mjs" after editing to update version numbers.
  // ---------- Ask the captain ----------
  let askRows = [], askView = 'new';
  function drawAsk() {
    const list = askRows.filter(q => (askView === 'new') === !q.answered_at);
    const waiting = askRows.filter(q => !q.answered_at).length;
    document.querySelector('#ask-filter [data-ask="new"]').textContent = `Waiting${waiting ? ` (${waiting})` : ''}`;
    $('ask-body').innerHTML = list.length ? `<ul class="dash-list">${list.map(q => `
      <li class="dash-row${q.hidden ? ' is-hidden' : ''}" data-focus="ask-${q.id}"><div class="dash-row-main"><b>${esc(q.name)}</b> <span class="dash-meta">${esc(when(q.at))}${q.hidden ? ' · hidden' : ''}${q.voting ? ' · up for votes' : ''}</span>${q.votes ? ` <span class="dash-badge">&#128075; ${q.votes} me too</span>` : ''}<p>${esc(q.q)}</p>
        <form class="dash-ask-form" data-ask-form="${q.id}"><label for="aa-${q.id}">${q.answered_at ? 'Your answer' : 'Answer'}</label><textarea id="aa-${q.id}" rows="3" maxlength="1200" placeholder="Your answer shows under the question on the Ask page">${esc(q.answer)}</textarea>
        <div class="dash-actions"><button type="submit" class="dash-btn dash-small dash-primary">${q.answered_at ? 'Update answer' : 'Answer and post'}</button></div></form></div>
        <div class="dash-row-actions">${q.answered_at ? `<button type="button" class="dash-btn dash-small" data-ask-act="${q.hidden ? 'unhide' : 'hide'}" data-id="${q.id}">${q.hidden ? 'Show' : 'Hide'}</button>` : `<button type="button" class="dash-btn dash-small" data-ask-act="${q.voting ? 'unvote' : 'vote'}" data-id="${q.id}" title="${q.voting ? 'Takes it off the Ask page and clears its votes' : 'Shows the question (not the answer) on the Ask page so viewers can tap Me too'}">${q.voting ? 'Take down from votes' : 'Put up for votes'}</button>`}
          <button type="button" class="dash-btn dash-small dash-danger" data-ask-act="delete" data-id="${q.id}">Delete</button></div></li>`).join('')}</ul>`
      : `<p class="dash-note">${askView === 'new' ? 'No questions waiting.' : 'Nothing answered yet.'}</p>`;
  }
  const loadAsk = async () => { askRows = (await api('ask')).data.questions || []; drawAsk(); };
  const askAct = async body => { const { status, data } = await api('ask', body); if (status !== 200) { flash($('ask-msg'), data.error || 'Couldn’t save.'); return null; } askRows = data.questions || []; drawAsk(); return data; };
  $('ask-refresh').addEventListener('click', loadAsk);
  document.querySelectorAll('#ask-filter [data-ask]').forEach(b => b.addEventListener('click', () => { askView = b.dataset.ask; document.querySelectorAll('#ask-filter [data-ask]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawAsk(); }));
  $('ask-body').addEventListener('submit', async e => {
    const f = e.target.closest('[data-ask-form]'); if (!f) return; e.preventDefault();
    if (await askAct({ action: 'answer', id: Number(f.dataset.askForm), answer: $(`aa-${f.dataset.askForm}`).value })) flash($('ask-msg'), 'Posted on the Ask page.');
  });
  $('ask-body').addEventListener('click', async e => {
    const b = e.target.closest('[data-ask-act]'); if (!b) return;
    if (b.dataset.askAct === 'delete' && !confirm('Delete this question for good?')) return;
    await askAct({ action: b.dataset.askAct, id: Number(b.dataset.id) });
  });

  // ---------- Ship's Log ----------
  loaders.guestbook = async () => {
    loadAsk();
    const { data } = await api('log');
    const rows = (data.entries || []).sort((a, b) => (b.held - a.held) || ((b.reports && b.hidden) - (a.reports && a.hidden)));
    const heldN = rows.filter(r => r.held).length, shieldOn = data.shield > Date.now();
    const shieldBar = shieldOn || heldN ? `<div class="dash-shield"><p><b>&#128737;&#65039; ${shieldOn ? `Shield is up until ${esc(new Date(data.shield).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}.` : 'Shield is down.'}</b> ${heldN ? `${heldN} entr${heldN === 1 ? 'y is' : 'ies are'} waiting for your OK.` : 'Nothing waiting.'}</p>
      <div class="dash-actions">${heldN ? '<button type="button" class="dash-btn dash-small dash-primary" data-shield="approveAll">Approve all</button><button type="button" class="dash-btn dash-small dash-danger" data-shield="deleteHeld">Delete all waiting</button>' : ''}${shieldOn ? '<button type="button" class="dash-btn dash-small" data-shield="shieldOff">Lower the shield now</button>' : ''}</div></div>`
      : '<p class="dash-hint">Troll-wave shield: if lots of different people post within 10 minutes, new entries wait for your OK for an hour. <button type="button" class="dash-btn dash-small" data-shield="shieldOn">Raise it now</button></p>';
    $('log-body').innerHTML = shieldBar + (rows.length ? `<ul class="dash-list">${rows.map(r => `
      <li class="dash-row${r.hidden ? ' is-hidden' : ''}${r.pinned ? ' is-pinned' : ''}">
        <div class="dash-row-main"><b>${esc(r.name)}</b> <span class="dash-meta">${esc(when(r.at))}${r.pinned ? ' · 📌 pinned' : ''}${r.held ? ' · waiting for your OK (shield)' : r.hidden ? ' · hidden' : ''}</span>${r.reports ? ` <span class="dash-badge dash-badge-warn">&#9873; ${r.reports} report${r.reports === 1 ? '' : 's'}${r.hidden ? ', hidden until you check it' : ''}</span>` : ''}<p>${esc(r.message)}</p></div>
        <div class="dash-row-actions">
          <button type="button" class="dash-btn dash-small" data-log="${r.pinned ? 'unpin' : 'pin'}" data-id="${r.id}">${r.pinned ? 'Unpin' : 'Pin'}</button>
          ${r.held ? `<button type="button" class="dash-btn dash-small dash-primary" data-log="approve" data-id="${r.id}">Approve</button>` : r.reports && r.hidden ? `<button type="button" class="dash-btn dash-small dash-primary" data-log="restore" data-id="${r.id}" title="Shows it again; reports can't hide it again">It&rsquo;s fine, restore</button>` : `<button type="button" class="dash-btn dash-small" data-log="${r.hidden ? 'unhide' : 'hide'}" data-id="${r.id}">${r.hidden ? 'Show' : 'Hide'}</button>`}${r.reports && !r.hidden ? `<button type="button" class="dash-btn dash-small" data-log="restore" data-id="${r.id}">Clear reports</button>` : ''}
          <button type="button" class="dash-btn dash-small dash-danger" data-log="delete" data-id="${r.id}">Delete</button>
        </div></li>`).join('')}</ul>` : '<p class="dash-note">No entries yet.</p>');
  };
  $('log-body').addEventListener('click', async e => {
    const sh = e.target.closest('[data-shield]');
    if (sh) { if (sh.dataset.shield === 'deleteHeld' && !confirm('Delete every entry waiting for your OK?')) return; sh.disabled = true; await api('log', { action: sh.dataset.shield }); loaders.guestbook(); return; }
    const b = e.target.closest('[data-log]'); if (!b) return;
    if (b.dataset.log === 'delete' && !confirm('Delete this entry for good?')) return;
    b.disabled = true; await api('log', { id: Number(b.dataset.id), action: b.dataset.log }); loaders.guestbook();
  });
