// Under the Hood (/under-the-hood/): the Discord server builder and the theme builder.
// Everything here runs in the visitor's browser. Nothing is sent anywhere; "Send with a quote request" only
// hands a short summary to the quote form on /work/ (through this tab's sessionStorage), where the visitor
// can read and edit it before choosing to send. Text the visitor types is only ever shown with textContent.
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const note = (id, msg) => { const n = $(id); n.textContent = msg; clearTimeout(n._t); n._t = setTimeout(() => { n.textContent = ''; }, 4000); };
  const copy = async (text, id, ok) => {
    try { await navigator.clipboard.writeText(text); note(id, ok); }
    catch { note(id, 'Couldn’t copy here. Select the text and copy it yourself.'); }
  };
  const handOff = (kind, summary) => {
    try { sessionStorage.setItem('dm-blueprint', JSON.stringify({ kind, summary: summary.slice(0, 1100), at: Date.now() })); } catch {}
    location.href = '/work/#quote';
  };
  // Radio-button groups built from a list: [[value, label], ...]
  const radios = (box, name, opts, pick, onChange) => {
    box.replaceChildren(...opts.map(([v, label]) => {
      const l = el('label', 'uth-opt'), i = el('input'); i.type = 'radio'; i.name = name; i.value = v; i.checked = v === pick;
      i.addEventListener('change', () => onChange(v)); l.append(i, el('span', '', label)); return l;
    }));
  };

  /* ---------- Discord server builder ---------- */
  if ($('ds-form')) {
    const TYPES = [['streamer', 'Streamer community'], ['gaming', 'Gaming group'], ['club', 'Club or community'], ['business', 'Small business'], ['creative', 'Art or music']];
    const SIZES = [['start', 'Just starting (under 50)'], ['grow', 'Growing (50 to 500)'], ['big', 'Big (500+)']];
    const AGES = [['teen', 'Teens welcome (13+)'], ['adult', 'Adults only (18+)']];
    const NAMES = [['plain', 'Plain'], ['emoji', 'With emoji'], ['space', 'Space crew'], ['fantasy', 'Fantasy guild'], ['cafe', 'Cozy café']];
    const FEATS = [['roles', 'Pick-your-own roles'], ['events', 'Events'], ['voice', 'Voice hangouts'], ['share', 'Sharing clips or art'], ['tickets', 'Private help tickets'], ['live', 'Go-live alerts'], ['mods', 'Mod team area']];
    const DEFAULT_FEATS = { streamer: ['roles', 'live', 'share', 'voice', 'mods'], gaming: ['roles', 'voice', 'events'], club: ['events', 'roles', 'voice'], business: ['tickets', 'events'], creative: ['share', 'roles', 'events'] };
    const st = { type: 'streamer', size: 'start', age: 'teen', names: 'plain', feats: new Set(DEFAULT_FEATS.streamer), touched: false, pick: 'general' };

    // Channel names: every channel has a plain key; a name style turns it into the name shown and copied
    const EMOJI = { welcome: '👋', rules: '📜', announcements: '📣', 'pick-your-roles': '🎭', faq: '❓', general: '💬', introductions: '🙋', 'stream-schedule': '🗓️', 'going-live': '🔴', 'looking-for-group': '🎯', 'game-chat': '🎮', meetups: '📍', feedback: '💡', showcase: '⭐', 'works-in-progress': '🛠️', 'off-topic': '🌀', clips: '🎬', 'show-your-work': '🎨', events: '📅', 'event-chat': '🗨️', 'open-a-ticket': '🎫', 'mod-chat': '🛡️', 'mod-log': '📋' };
    const THEMES = {
      space: {
        cat: { 'Start here': 'Airlock', 'Hang out': 'Main deck', Community: 'Main deck', Events: 'Mission control', Voice: 'Comms', Help: 'Med bay', Support: 'Med bay', 'Mod team': 'Bridge' },
        ch: { welcome: 'docking-bay', rules: 'ship-rules', announcements: 'captains-log', 'pick-your-roles': 'crew-assignments', faq: 'flight-manual', general: 'main-deck', introductions: 'new-crew', 'stream-schedule': 'launch-schedule', 'going-live': 'liftoff', 'looking-for-group': 'find-a-crew', 'game-chat': 'sim-room', meetups: 'shore-leave', feedback: 'suggestion-box', showcase: 'trophy-case', 'works-in-progress': 'hangar', 'off-topic': 'deep-space', clips: 'black-box', 'show-your-work': 'gallery-deck', events: 'missions', 'event-chat': 'mission-chat', 'open-a-ticket': 'call-the-medic', 'mod-chat': 'bridge-crew', 'mod-log': 'flight-recorder' },
        vc: { Hangout: 'Lounge pod', 'Watch party': 'Viewing deck', 'Squad 1': 'Shuttle 1', 'Squad 2': 'Shuttle 2', 'Squad 3': 'Shuttle 3', 'Co-working': 'Workshop', 'Quiet room': 'Observation deck', 'Event stage': 'Launch pad', 'Mod call': 'Bridge comms' },
      },
      fantasy: {
        cat: { 'Start here': 'The gatehouse', 'Hang out': 'The tavern', Community: 'The tavern', Events: 'Quest board', Voice: 'Campfires', Help: 'The healer', Support: 'The healer', 'Mod team': 'Council chamber' },
        ch: { welcome: 'the-gate', rules: 'code-of-the-guild', announcements: 'town-crier', 'pick-your-roles': 'choose-your-class', faq: 'the-library', general: 'tavern', introductions: 'new-adventurers', 'stream-schedule': 'adventure-schedule', 'going-live': 'the-horn-sounds', 'looking-for-group': 'party-finder', 'game-chat': 'war-room', meetups: 'gatherings', feedback: 'wishing-well', showcase: 'hall-of-heroes', 'works-in-progress': 'the-forge', 'off-topic': 'the-wilds', clips: 'bards-tales', 'show-your-work': 'artisans-hall', events: 'quests', 'event-chat': 'quest-chatter', 'open-a-ticket': 'ask-the-healer', 'mod-chat': 'council', 'mod-log': 'the-ledger' },
        vc: { Hangout: 'Campfire', 'Watch party': 'Theater', 'Squad 1': 'Party 1', 'Squad 2': 'Party 2', 'Squad 3': 'Party 3', 'Co-working': 'The forge', 'Quiet room': 'Library', 'Event stage': 'Great hall', 'Mod call': 'Council call' },
      },
      cafe: {
        cat: { 'Start here': 'Front door', 'Hang out': 'The counter', Community: 'The counter', Events: 'Specials board', Voice: 'Tables', Help: 'Help desk', Support: 'Help desk', 'Mod team': 'Back office' },
        ch: { welcome: 'come-on-in', rules: 'house-rules', announcements: 'chalkboard', 'pick-your-roles': 'pick-your-order', faq: 'the-menu', general: 'the-counter', introductions: 'say-hi', 'stream-schedule': 'opening-hours', 'going-live': 'fresh-brew', 'looking-for-group': 'find-a-table', 'game-chat': 'game-corner', meetups: 'meetups', feedback: 'suggestion-jar', showcase: 'pastry-case', 'works-in-progress': 'in-the-oven', 'off-topic': 'back-booth', clips: 'gallery-wall', 'show-your-work': 'gallery-wall', events: 'specials', 'event-chat': 'specials-chat', 'open-a-ticket': 'ask-the-barista', 'mod-chat': 'staff-room', 'mod-log': 'receipts' },
        vc: { Hangout: 'Corner table', 'Watch party': 'Movie night', 'Squad 1': 'Table 1', 'Squad 2': 'Table 2', 'Squad 3': 'Table 3', 'Co-working': 'Study nook', 'Quiet room': 'Reading nook', 'Event stage': 'Open mic', 'Mod call': 'Staff call' },
      },
    };
    const TOPICS = { welcome: 'New here? Read the rules, then pick your roles.', rules: 'The rules everyone agrees to before chatting.', announcements: 'News from the team. Only staff post here.', 'pick-your-roles': 'Choose the roles and pings you want.', faq: 'Answers to the questions people ask most.', general: 'Everyday chat.', introductions: 'Say hi and tell everyone what brought you here.', 'stream-schedule': 'When the next streams are.', 'going-live': 'A ping when the stream starts.', 'looking-for-group': 'Find people to play with.', 'game-chat': 'Talk about the games.', meetups: 'Plan get-togethers.', feedback: 'Ideas and suggestions.', showcase: 'The latest work.', 'works-in-progress': 'Share what you’re making. Rough is fine.', 'off-topic': 'Anything else.', clips: 'Best moments and clips.', 'show-your-work': 'Finished pieces.', events: 'What’s coming up.', 'event-chat': 'Chat during events.', 'open-a-ticket': 'Need help? Open a private thread here.', 'mod-chat': 'Staff only.', 'mod-log': 'AutoMod alerts and mod actions land here.' };
    const catName = c => (THEMES[st.names]?.cat[c] || c);
    const chName = ch => {
      if (ch.voice) return THEMES[st.names]?.vc[ch.key] || ch.key;
      if (THEMES[st.names]) return THEMES[st.names].ch[ch.key] || ch.key;
      return st.names === 'emoji' && EMOJI[ch.key] ? `${EMOJI[ch.key]}┃${ch.key}` : ch.key;
    };

    radios($('ds-type'), 'ds-type', TYPES, st.type, v => { st.type = v; if (!st.touched) { st.feats = new Set(DEFAULT_FEATS[v]); drawFeats(); } draw(); });
    radios($('ds-size'), 'ds-size', SIZES, st.size, v => { st.size = v; draw(); });
    radios($('ds-age'), 'ds-age', AGES, st.age, v => { st.age = v; draw(); });
    radios($('ds-names'), 'ds-names', NAMES, st.names, v => { st.names = v; draw(); });
    const drawFeats = () => $('ds-feat').replaceChildren(...FEATS.map(([v, label]) => {
      const l = el('label', 'uth-opt'), i = el('input'); i.type = 'checkbox'; i.value = v; i.checked = st.feats.has(v);
      i.addEventListener('change', () => { st.touched = true; if (i.checked) st.feats.add(v); else st.feats.delete(v); draw(); });
      l.append(i, el('span', '', label)); return l;
    }));
    drawFeats();
    $('ds-name').addEventListener('input', () => draw());

    const plan = () => {
      const t = st.type, f = st.feats, big = st.size === 'big', grow = st.size !== 'start', teen = st.age === 'teen';
      const T = (key, extra) => ({ key, voice: false, ...extra }), V = (key, extra) => ({ key, voice: true, ...extra });
      const cats = [];
      const start = [T('welcome', { note: 'read-only' }), T('rules', { note: 'read-only' }), T('announcements', { note: 'read-only' })];
      if (f.has('roles')) start.push(T('pick-your-roles', { note: 'Onboarding' }));
      if (t === 'business') start.push(T('faq', { note: 'read-only' }));
      cats.push({ name: 'Start here', ch: start });
      const talk = [T('general', big ? { note: 'slowmode' } : {}), T('introductions')];
      if (t === 'streamer') { talk.push(T('stream-schedule', { note: 'read-only' })); if (f.has('live')) talk.splice(2, 0, T('going-live', { note: 'alerts' })); }
      if (t === 'gaming') talk.push(T('looking-for-group'), T('game-chat'));
      if (t === 'club') talk.push(T('meetups'));
      if (t === 'business') { talk.length = 0; talk.push(T('general'), T('feedback'), T('showcase', { note: 'your work' })); }
      if (t === 'creative') talk.push(T('works-in-progress'), T('feedback'));
      if (t !== 'business' && grow) talk.push(T('off-topic'));
      if (f.has('share')) talk.push(T(t === 'creative' ? 'show-your-work' : 'clips', { note: 'media' }));
      if (f.has('live') && t !== 'streamer') talk.push(T('going-live', { note: 'alerts' }));
      cats.push({ name: t === 'business' ? 'Community' : 'Hang out', ch: talk });
      if (f.has('events')) cats.push({ name: 'Events', ch: [T('events', { note: 'Discord Events' }), T('event-chat'), ...(t === 'club' || grow ? [V('Event stage')] : [])] });
      if (f.has('voice')) {
        const vc = t === 'gaming' ? [V('Squad 1'), V('Squad 2'), ...(grow ? [V('Squad 3')] : [])] : t === 'creative' ? [V('Co-working'), V('Hangout')] : t === 'streamer' ? [V('Hangout'), V('Watch party')] : [V('Hangout')];
        if (big) vc.push(V('Quiet room'));
        cats.push({ name: 'Voice', ch: vc });
      }
      if (f.has('tickets')) cats.push({ name: t === 'business' ? 'Support' : 'Help', ch: [T('open-a-ticket', { note: 'private threads' })] });
      const modTeam = f.has('mods') || grow;
      if (modTeam) cats.push({ name: 'Mod team', priv: true, ch: [T('mod-chat'), T('mod-log', { note: 'AutoMod alerts' }), ...(big ? [V('Mod call')] : [])] });

      // Roles, with what each can do (the permissions map below)
      const Y = true, N = false;
      const roles = [{ name: 'Owner', color: '#e0a82e', can: 'Everything. Keep this to you.', perms: [Y, Y, Y, Y, Y, Y, Y, Y, Y], people: 1 }];
      roles.push({ name: 'Moderator', color: '#d9534f', can: 'Timeouts, deleting messages, kicks and bans. No admin powers.', perms: [Y, Y, Y, N, Y, Y, Y, N, N], people: big ? 6 : grow ? 3 : 1 });
      if (grow) roles.push({ name: 'Helper', color: '#5bc0be', can: 'Trusted members who answer questions. No mod powers.', perms: [Y, Y, Y, N, N, N, N, N, N], people: big ? 8 : 3 });
      if (t === 'streamer') roles.push({ name: 'Supporter', color: '#b48ead', can: 'A thank-you role for subs and supporters, with its own color.', perms: [Y, Y, Y, N, N, N, N, N, N], people: big ? 40 : grow ? 12 : 3 });
      if (t === 'business') roles.push({ name: 'Customer', color: '#8fbc8f', can: 'Verified customers. Unlocks customer-only channels if you want them.', perms: [Y, Y, Y, N, N, N, N, N, N], people: big ? 120 : grow ? 30 : 6 });
      if (t === 'creative') roles.push({ name: 'Artist', color: '#b48ead', can: 'Can post in show-your-work.', perms: [Y, Y, Y, N, N, N, N, N, N], people: big ? 60 : grow ? 15 : 4 });
      roles.push({ name: 'Member', color: '#efe6d2', can: 'Everyone who agreed to the rules.', perms: [Y, Y, Y, N, N, N, N, N, N], people: big ? 900 : grow ? 140 : 20 });
      const pings = [];
      if (f.has('roles')) pings.push({ name: t === 'streamer' || f.has('live') ? 'Stream pings' : 'Announcement pings', color: '#7a8b99', can: 'Self-assigned. Gets pinged for news, so everyone else doesn’t.' });
      if (f.has('roles') && f.has('events')) pings.push({ name: 'Event pings', color: '#7a8b99', can: 'Self-assigned. Gets pinged when an event starts.' });

      // The build, in order. Safety follows who the server is for.
      const modCat = catName('Mod team'), roleNames = roles.map(r => r.name).concat(pings.map(r => r.name)).join(', ');
      const steps = [
        ['create', 'Create the server from scratch ("Create My Own"), then give it a name and icon.'],
        ['roles', `Make the roles from the top down: ${roleNames}. Roles higher in the list outrank the ones below them.`],
        ['channels', `Make the categories and channels shown here. In ${catName('Start here')}, only staff can post.`],
      ];
      if (modTeam) steps.push(['lockmods', `Lock ${modCat}: turn off View Channel for @everyone and turn it on for Moderator${grow ? ' and Helper' : ''}.`]);
      steps.push(['community', 'Turn on Community in Server Settings. It unlocks Onboarding, rules screening and announcement channels.']);
      steps.push(['verify', `Set the verification level to ${big ? 'High' : 'Medium'} so brand-new accounts have to wait before they can talk.`]);
      if (teen) {
        steps.push(['imgfilter', 'In Safety Setup, set the explicit image filter to scan messages from all members.']);
        steps.push(['automod', 'Turn on AutoMod: block mention spam, suspected spam and the Profanity, Sexual Content and Slurs word lists.']);
        steps.push(['sfw', 'Teens will be here: keep every channel safe for work and don’t make any age-restricted channels.']);
        steps.push(['dms', 'Mods talk to members in public channels or tickets, not in private DMs.']);
      } else {
        steps.push(['imgfilter', 'In Safety Setup, set the explicit image filter to scan messages from members without roles.']);
        steps.push(['automod', 'Turn on AutoMod: block mention spam, suspected spam and the Slurs word list.']);
        steps.push(['adult', 'Say 18+ in the rules and ask it in Onboarding. Mark any channel with mature topics Age-Restricted in its settings.']);
      }
      steps.push(['twostep', 'Require two-step login for anyone with moderator powers.']);
      if (f.has('roles')) steps.push(['onboarding', 'Use Onboarding to ask new members a question or two and hand out the matching roles.']);
      steps.push(['notify', 'Set default notifications to "Only @mentions" so people don’t mute you on day one.']);
      if (f.has('tickets')) steps.push(['tickets', 'For help tickets, a private-threads channel works without any bot.']);
      if (big) steps.push(['slowmode', 'Add slowmode to the busiest channels and keep at least one moderator per time zone you cover.']);
      steps.push(['viewas', 'Use "View Server As Role" to check exactly what a new member sees.']);
      steps.push(['invite', st.size === 'start' ? 'Invite your mods first, then a few friends. Add more channels as people show up; empty ones make a server feel quiet.' : 'Invite your mods first, then announce the server where your people already are.']);
      return { cats, roles, pings, steps };
    };

    // Permissions map columns (same order as each role's perms)
    const PERMS = ['See and chat', 'Links and images', 'Voice', 'Ping @everyone', 'Delete messages', 'Timeout', 'Kick and ban', 'Manage roles and channels', 'Administrator'];
    // Launch checklist: ticked steps are remembered in this browser only (dm-ds-done), by each step's short ID, so ticks
    // survive changing names or size
    const done = new Set((() => { try { return JSON.parse(localStorage.getItem('dm-ds-done') || '[]').filter(x => typeof x === 'string').slice(0, 80); } catch { return []; } })());
    const saveDone = () => { try { localStorage.setItem('dm-ds-done', JSON.stringify([...done].slice(-80))); } catch {} };

    const ICON = { text: '#', voice: '\u{1F50A}︎', lock: '\u{1F512}︎' };
    const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => [...w][0]).join('').toUpperCase() || 'S';
    const draw = () => {
      const p = plan(), name = $('ds-name').value.trim() || 'My server';
      const all = p.cats.flatMap(c => c.ch.map(ch => ({ ...ch, cat: c })));
      const sel = all.find(ch => ch.key === st.pick && !ch.voice) || all.find(ch => !ch.voice);
      st.pick = sel.key;
      // 1. Server preview: rail, channel list, the picked channel, members by role
      const rail = el('div', 'ds-rail'); rail.append(el('span', 'ds-icon', initials(name)));
      const side = el('div', 'ds-side-list'); side.append(el('p', 'ds-server', name));
      p.cats.forEach(c => {
        const box = el('div', 'ds-cat'); const h = el('p', 'ds-cat-h', catName(c.name)); if (c.priv) h.append(el('span', 'ds-lock', ` ${ICON.lock}`)); box.append(h);
        const ul = el('ul');
        c.ch.forEach(ch => {
          const li = el('li'); const b = el('button', `ds-ch${ch.voice ? ' is-voice' : ''}${!ch.voice && ch.key === sel.key ? ' is-on' : ''}`); b.type = 'button';
          if (ch.voice) b.disabled = true; else { b.setAttribute('aria-pressed', String(ch.key === sel.key)); b.addEventListener('click', () => { st.pick = ch.key; draw(); $('ds-preview').querySelector('.ds-ch.is-on')?.focus(); }); }
          b.append(el('span', 'ds-ico', ch.voice ? ICON.voice : ICON.text), el('span', 'ds-ch-name', chName(ch)));
          if (ch.note) b.append(el('small', '', ch.note));
          li.append(b); ul.append(li);
        });
        box.append(ul); side.append(box);
      });
      const main = el('div', 'ds-main');
      const head = el('p', 'ds-main-h'); head.append(el('span', 'ds-ico', ICON.text), el('b', '', chName(sel)));
      const topic = TOPICS[sel.key] || '';
      main.append(head, el('p', 'ds-topic', topic + (st.names !== 'plain' ? ` Plain name: ${sel.key}.` : '')),
        el('p', 'ds-start', `This is the start of #${chName(sel)}.`),
        el('p', 'ds-perm', sel.cat.priv ? 'Only staff can see this channel.' : sel.note === 'read-only' ? 'Everyone can read; only staff can post.' : 'Members can read and post.'));
      const mem = el('div', 'ds-members');
      p.roles.forEach(r => { const g = el('p', 'ds-mem-h', `${r.name} — ${r.people}`); const n = el('p', 'ds-mem'); n.style.color = r.color; n.textContent = r.name === 'Owner' ? 'You' : `${r.name.toLowerCase()}_${(r.people % 9) + 1}`; mem.append(g, n); });
      $('ds-preview').replaceChildren(rail, side, main, mem);
      // 2. Roles
      $('ds-roles').replaceChildren(...p.roles.concat(p.pings).map(r => { const li = el('li'); const dot = el('i', 'ds-dot'); dot.style.background = r.color; li.append(dot, el('b', '', r.name), el('span', '', r.can)); return li; }));
      // 3. Permissions map
      const table = $('ds-perms'); const thead = el('thead'), tr = el('tr'); tr.append(el('th', '', 'Role')); PERMS.forEach(x => { const th = el('th', '', x); th.scope = 'col'; tr.append(th); }); thead.append(tr);
      const tbody = el('tbody');
      const rows = p.roles.concat([{ name: '@everyone (before the rules)', perms: [null, false, false, false, false, false, false, false, false], color: '#9aa0a8' }]);
      rows.forEach(r => { const row = el('tr'); const th = el('th', '', r.name); th.scope = 'row'; row.append(th);
        r.perms.forEach(v => { const td = el('td', v ? 'is-yes' : 'is-no'); if (v === null) { td.className = 'is-some'; td.textContent = `${catName('Start here')} only`; } else { td.textContent = v ? '✓' : '–'; td.setAttribute('aria-label', v ? 'Yes' : 'No'); } row.append(td); });
        tbody.append(row); });
      table.replaceChildren(el('caption', '', 'Who can do what'), thead, tbody);
      $('ds-perms-note').textContent = st.age === 'teen' ? 'Images from everyone go through Discord’s explicit image filter. Pick-your-own roles (pings) add no powers.' : 'Pick-your-own roles (pings) add no powers.';
      // 4. Launch checklist
      const live = new Set(p.steps.map(([id]) => id));
      $('ds-steps').replaceChildren(...p.steps.map(([id, s]) => {
        const li = el('li'), l = el('label', 'ds-step'), i = el('input'); i.type = 'checkbox'; i.checked = done.has(id);
        i.addEventListener('change', () => { if (i.checked) done.add(id); else done.delete(id); saveDone(); progress(); li.classList.toggle('is-done', i.checked); });
        li.classList.toggle('is-done', i.checked); l.append(i, el('span', '', s)); li.append(l); return li;
      }));
      const progress = () => { const n = [...live].filter(id => done.has(id)).length; $('ds-progress').value = n; $('ds-progress').max = live.size; $('ds-progress-t').textContent = `${n} of ${live.size} done`; };
      progress();
    };
    $('ds-reset').addEventListener('click', () => { done.clear(); saveDone(); draw(); note('ds-note', 'Checklist cleared.'); });
    const asText = () => {
      const p = plan(), name = $('ds-name').value.trim() || 'My server';
      const type = TYPES.find(x => x[0] === st.type)[1], size = SIZES.find(x => x[0] === st.size)[1], age = AGES.find(x => x[0] === st.age)[1];
      return [`Discord server plan: ${name} (${type}, ${size}, ${age})`, '',
        ...p.cats.flatMap(c => [`${catName(c.name).toUpperCase()}${c.priv ? ' (private)' : ''}`, ...c.ch.map(ch => `  ${ch.voice ? '[voice]' : '#'} ${chName(ch)}${st.names !== 'plain' && !ch.voice ? ` (${ch.key})` : ''}${ch.note ? ` (${ch.note})` : ''}`)]), '',
        'ROLES', ...p.roles.concat(p.pings).map(r => `  ${r.name}: ${r.can}`), '',
        'WHO CAN DO WHAT', ...p.roles.map(r => `  ${r.name}: ${PERMS.filter((_, i) => r.perms[i]).join(', ') || 'nothing extra'}`), '',
        'BUILD CHECKLIST', ...p.steps.map(([, s], i) => `  [ ] ${i + 1}. ${s}`)].join('\n');
    };
    $('ds-copy').addEventListener('click', () => copy(asText(), 'ds-note', 'Plan copied.'));
    $('ds-send').addEventListener('click', () => {
      const p = plan(), name = $('ds-name').value.trim() || 'my server';
      const type = TYPES.find(x => x[0] === st.type)[1], size = SIZES.find(x => x[0] === st.size)[1], age = AGES.find(x => x[0] === st.age)[1], names = NAMES.find(x => x[0] === st.names)[1];
      const feats = FEATS.filter(([v]) => st.feats.has(v)).map(x => x[1]).join(', ') || 'none picked';
      handOff('discord', `From the Discord server builder: ${name} (${type}, ${size}, ${age}).\nMust-haves: ${feats}. Channel names: ${names}.\nPlan: ${p.cats.length} categories, ${p.cats.reduce((n, c) => n + c.ch.length, 0)} channels, ${p.roles.length + p.pings.length} roles.`);
    });
    draw();
  }

  /* ---------- Theme builder ---------- */
  if ($('tb-form')) {
    const PRESETS = {
      lounge: ['Late-night lounge', '#14110f', '#efe6d2', '#e0a82e', 'poster', 'sharp', 'offset'],
      arcade: ['Neon arcade', '#0d0b1f', '#f2ecff', '#ff4fd8', 'poster', 'round', 'glow'],
      cafe: ['Cozy cafe', '#f6efe6', '#2b211b', '#b5542d', 'classic', 'round', 'soft'],
      studio: ['Clean studio', '#ffffff', '#1b1f24', '#2f6fed', 'clean', 'round', 'soft'],
      garage: ['Garage', '#1a1d1f', '#e9ecef', '#d63b2f', 'type', 'sharp', 'offset'],
    };
    const FONTS = {
      poster: ['Bold poster (Anton + Work Sans)', "'Anton', Impact, sans-serif", "'Work Sans', system-ui, sans-serif"],
      type: ['Typewriter (Special Elite + Work Sans)', "'Special Elite', 'Courier New', monospace", "'Work Sans', system-ui, sans-serif"],
      classic: ['Classic (Georgia)', "Georgia, 'Times New Roman', serif", "Georgia, 'Times New Roman', serif"],
      clean: ['Clean (system fonts)', 'system-ui, -apple-system, sans-serif', 'system-ui, -apple-system, sans-serif'],
    };
    const SHAPES = [['sharp', 'Sharp corners'], ['round', 'Rounded corners']];
    const SHADOWS = { offset: '6px 6px 0 rgba(0,0,0,.45)', soft: '0 6px 18px rgba(0,0,0,.18)', glow: '0 0 18px rgba(255,79,216,.35)' };
    const HEX = /^#[0-9a-f]{6}$/i;
    const st = { preset: 'lounge', bg: '#14110f', text: '#efe6d2', accent: '#e0a82e', font: 'poster', shape: 'sharp', shadow: 'offset', page: 'home', device: 'desktop', logo: null, logoMode: 'dark' };

    // WCAG contrast
    const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const onAccent = () => (ratio('#000000', st.accent) >= ratio('#ffffff', st.accent) ? '#000000' : '#ffffff');
    // Nudge a color toward black or white until it reaches the target contrast against another
    const nudge = (hex, against, target) => {
      const toward = lum(against) > 0.18 ? 0 : 255; let c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
      for (let k = 0; k < 40 && ratio(`#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`, against) < target; k++) c = c.map(v => Math.round(v + (toward - v) * 0.12));
      return `#${c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
    };

    const fontSel = $('tb-font');
    fontSel.replaceChildren(...Object.entries(FONTS).map(([k, [label]]) => { const o = el('option', '', label); o.value = k; return o; }));
    const presetBox = $('tb-preset');
    const drawPresets = () => radios(presetBox, 'tb-preset', [...Object.entries(PRESETS).map(([k, p]) => [k, p[0]]), ...(st.preset === 'custom' ? [['custom', 'Custom']] : [])], st.preset, v => {
      const p = PRESETS[v]; if (!p) return; Object.assign(st, { preset: v, bg: p[1], text: p[2], accent: p[3], font: p[4], shape: p[5], shadow: p[6] }); sync(); });
    const drawShapes = () => radios($('tb-shape'), 'tb-shape', SHAPES, st.shape, v => { st.shape = v; custom(); draw(); });
    const custom = () => { if (st.preset !== 'custom') { st.preset = 'custom'; drawPresets(); } };
    ['bg', 'text', 'accent'].forEach(k => $(`tb-${k}`).addEventListener('input', e => { if (HEX.test(e.target.value)) { st[k] = e.target.value.toLowerCase(); custom(); draw(); } }));
    fontSel.addEventListener('change', () => { if (FONTS[fontSel.value]) { st.font = fontSel.value; custom(); draw(); } });
    $('tb-name').addEventListener('input', () => draw());

    const css = () => {
      const [, display, body] = FONTS[st.font];
      return `:root {\n  --bg: ${st.bg};\n  --text: ${st.text};\n  --accent: ${st.accent};\n  --on-accent: ${onAccent()};\n  --font-display: ${display};\n  --font-body: ${body};\n  --radius: ${st.shape === 'round' ? '12px' : '0'};\n  --shadow: ${SHADOWS[st.shadow]};\n}`;
    };
    const draw = () => {
      const pv = $('tb-preview'), [, display, body] = FONTS[st.font], name = $('tb-name').value.trim() || 'Your business';
      Object.entries({ '--tb-bg': st.bg, '--tb-text': st.text, '--tb-accent': st.accent, '--tb-on': onAccent(), '--tb-display': display, '--tb-body': body, '--tb-radius': st.shape === 'round' ? '12px' : '0', '--tb-shadow': SHADOWS[st.shadow] })
        .forEach(([k, v]) => pv.style.setProperty(k, v));
      $('tb-p-name').textContent = name; drawPage(name);
      $('tb-frame').className = `tb-frame is-${st.device}`;
      $('tb-url').textContent = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'yourbusiness'}.com`;
      const checks = [
        ['Text on background', ratio(st.text, st.bg), 4.5],
        ['Accent on background (links, borders)', ratio(st.accent, st.bg), 3],
        ['Button text on accent', ratio(onAccent(), st.accent), 4.5],
      ];
      $('tb-checks').replaceChildren(...checks.map(([label, r, need]) => {
        const ok = r >= need, li = el('li', ok ? 'is-ok' : 'is-bad');
        li.append(el('b', '', ok ? 'Pass' : 'Too faint'), el('span', '', ` ${label}: ${r.toFixed(1)} to 1 (needs ${need})`)); return li;
      }));
      $('tb-fix').hidden = checks.every(([, r, need]) => r >= need);
      $('tb-code').value = css();
    };
    // Sample site: four pages built with textContent only (the name is the visitor's own text)
    const PAGES = [['home', 'Home'], ['services', 'Services'], ['about', 'About'], ['contact', 'Contact']];
    const P = (cls, text) => el('p', cls, text);
    const btn = (text, ghost) => el('span', ghost ? 'tb-link' : 'tb-btn', text);
    const drawPage = name => {
      $('tb-nav').replaceChildren(...PAGES.map(([k, label]) => { const b = el('button', 'tb-navb', label); b.type = 'button'; b.setAttribute('aria-pressed', String(st.page === k)); b.addEventListener('click', () => { st.page = k; draw(); }); return b; }));
      const page = $('tb-page'); let kids;
      if (st.page === 'services') {
        kids = [el('div', 'tb-hero'), el('div', 'tb-cards tb-cards-3')];
        kids[0].append(P('tb-kick', 'What we do'), P('tb-title', 'Services'), P('tb-body', 'Three ways we can help. Every project starts with a free chat.'));
        [['Starter', 'The essentials, done well and done quickly.'], ['Standard', 'Our most popular option, with room to grow.'], ['Full care', 'We handle everything, month after month.']].forEach(([t, d]) => { const c = el('div', 'tb-card'); c.append(el('b', '', t), el('span', '', d), btn('Ask about it', true)); kids[1].append(c); });
      } else if (st.page === 'about') {
        kids = [el('div', 'tb-hero'), el('div', 'tb-quote')];
        kids[0].append(P('tb-kick', 'Our story'), P('tb-title', `About ${name}`), P('tb-body', 'Who you are, why you started and what makes you different. Short paragraphs read best on a phone.'));
        kids[1].append(P('', '“They made the whole thing easy. We’d hire them again tomorrow.”'), P('tb-quote-by', 'A happy customer'));
      } else if (st.page === 'contact') {
        kids = [el('div', 'tb-hero'), el('div', 'tb-form')];
        kids[0].append(P('tb-kick', 'Say hello'), P('tb-title', 'Contact'), P('tb-body', 'We answer within a day.'));
        ['Your name', 'Email', 'How can we help?'].forEach((l, i) => { const f = el('div', 'tb-input' + (i === 2 ? ' is-big' : '')); f.textContent = l; kids[1].append(f); });
        kids[1].append(el('p', '', '')); kids[1].lastChild.append(btn('Send message'));
      } else {
        kids = [el('div', 'tb-hero'), el('div', 'tb-cards')];
        const actions = el('p'); actions.append(btn('Book a call'), btn('See our work', true));
        kids[0].append(P('tb-kick', 'Now open'), P('tb-title', name), P('tb-body', 'A short line about what you do and who it’s for. This is how your words will look.'), actions);
        [['Fast', 'Loads quickly on any phone.'], ['Friendly', 'Easy to read and use.']].forEach(([t, d]) => { const c = el('div', 'tb-card'); c.append(el('b', '', t), el('span', '', d)); kids[1].append(c); });
      }
      page.replaceChildren(...kids);
    };
    radios($('tb-device'), 'tb-device', [['desktop', 'Computer'], ['phone', 'Phone']], st.device, v => { st.device = v; draw(); });

    // Theme from a logo: the picture is read in this browser only (never uploaded), shrunk to 80 px, and its main
    // colors are counted. The most colorful common one becomes the accent; background and text are built from its hue,
    // then checked for contrast like everything else.
    const hex = c => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
    const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
    const fromHsl = (h, s2, l) => { const k = n => (n + h / 30) % 12, a = s2 * Math.min(l, 1 - l); return hex([0, 8, 4].map(n => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))); };
    const logoColors = img => {
      const c = document.createElement('canvas'), N = 80, r = Math.min(N / img.naturalWidth, N / img.naturalHeight, 1) || 1;
      c.width = Math.max(1, Math.round(img.naturalWidth * r)); c.height = Math.max(1, Math.round(img.naturalHeight * r));
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data, bins = new Map();
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4; const b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b); }
      const list = [...bins.values()].map(b => ({ rgb: [b[0] / b[3], b[1] / b[3], b[2] / b[3]], n: b[3] })).sort((a, b) => b.n - a.n);
      const out = []; for (const col of list) { if (out.every(o => Math.hypot(...o.rgb.map((v, i) => v - col.rgb[i])) > 48)) out.push(col); if (out.length >= 6) break; }
      return out.map(col => ({ ...col, hex: hex(col.rgb), hsl: toHsl(col.rgb) }));
    };
    const applyLogo = () => {
      const L = st.logo; if (!L) return;
      const pick = L.colors[L.pick] || L.colors[0]; const [h, s2] = pick.hsl, sat = Math.min(s2, 0.35);
      if (st.logoMode === 'dark') { st.bg = fromHsl(h, sat * 0.6, 0.08); st.text = fromHsl(h, sat * 0.4, 0.92); }
      else { st.bg = fromHsl(h, sat * 0.5, 0.97); st.text = fromHsl(h, sat * 0.5, 0.12); }
      st.accent = pick.hex; st.text = nudge(st.text, st.bg, 7); st.accent = nudge(st.accent, st.bg, 3.1); st.preset = 'custom'; sync();
    };
    $('tb-logo').addEventListener('change', e => {
      const f = e.target.files?.[0]; if (!f) return;
      if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(f.type) || f.size > 10 * 1024 * 1024) { note('tb-note', 'Pick a PNG, JPG, WebP, GIF or SVG under 10 MB.'); return; }
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        try {
          const colors = logoColors(img);
          if (!colors.length) throw new Error('empty');
          // The accent: common and colorful, not near-white or near-black
          const score = c => c.n * (0.2 + c.hsl[1]) * (c.hsl[2] > 0.12 && c.hsl[2] < 0.9 ? 1 : 0.05);
          const best = colors.indexOf([...colors].sort((a, b) => score(b) - score(a))[0]);
          st.logo = { colors, pick: best };
          if (st.logoUrl) URL.revokeObjectURL(st.logoUrl); st.logoUrl = url;
          $('tb-logo-img').src = url; $('tb-logo-out').hidden = false;
          $('tb-swatches').replaceChildren(...colors.map((c, i) => { const b = el('button', 'tb-sw'); b.type = 'button'; b.style.background = c.hex; b.setAttribute('aria-label', `Use ${c.hex} as the accent`); b.setAttribute('aria-pressed', String(i === best)); b.addEventListener('click', () => { st.logo.pick = i; [...$('tb-swatches').children].forEach((x, j) => x.setAttribute('aria-pressed', String(j === i))); applyLogo(); }); return b; }));
          applyLogo(); note('tb-note', 'Built a theme from your logo.');
        } catch { note('tb-note', 'Couldn’t read colors from that image. Try a PNG or JPG.'); URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); note('tb-note', 'Couldn’t open that image.'); };
      img.src = url;
    });
    radios($('tb-logo-mode'), 'tb-logo-mode', [['dark', 'Dark version'], ['light', 'Light version']], st.logoMode, v => { st.logoMode = v; applyLogo(); });

    const sync = () => { drawPresets(); drawShapes(); ['bg', 'text', 'accent'].forEach(k => { $(`tb-${k}`).value = st[k]; }); fontSel.value = st.font; draw(); };
    $('tb-fix').addEventListener('click', () => {
      st.text = nudge(st.text, st.bg, 4.6); st.accent = nudge(st.accent, st.bg, 3.1); custom(); sync(); note('tb-note', 'Adjusted the colors so everyone can read them.');
    });
    const shareCode = () => [st.bg, st.text, st.accent].map(c => c.slice(1)).concat(st.font, st.shape, st.shadow).join('-');
    $('tb-copy').addEventListener('click', () => copy(css(), 'tb-note', 'Code copied.'));
    $('tb-share').addEventListener('click', () => copy(`${location.origin}/under-the-hood/#theme=${shareCode()}`, 'tb-note', 'Share link copied.'));
    $('tb-send').addEventListener('click', () => {
      const p = PRESETS[st.preset];
      handOff('theme', `From the theme builder: ${p ? p[0] : 'a custom theme'} (background ${st.bg}, text ${st.text}, accent ${st.accent}, ${FONTS[st.font][0]}, ${st.shape === 'round' ? 'rounded' : 'sharp'} corners).\nShare link: ${location.origin}/under-the-hood/#theme=${shareCode()}`);
    });
    // A shared link (#theme=bg-text-accent-font-shape-shadow): every part is checked before use
    const fromHash = () => {
      const m = /^#theme=([0-9a-f]{6})-([0-9a-f]{6})-([0-9a-f]{6})-([a-z]+)-([a-z]+)-([a-z]+)$/i.exec(location.hash);
      if (!m || !FONTS[m[4]] || !SHAPES.some(s => s[0] === m[5]) || !SHADOWS[m[6]]) return false;
      Object.assign(st, { preset: 'custom', bg: `#${m[1]}`.toLowerCase(), text: `#${m[2]}`.toLowerCase(), accent: `#${m[3]}`.toLowerCase(), font: m[4], shape: m[5], shadow: m[6] });
      return true;
    };
    const shared = fromHash();
    sync();
    if (shared) setTimeout(() => $('theme').scrollIntoView(), 50);
  }
})();
