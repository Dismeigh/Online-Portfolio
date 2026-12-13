// Pluto, the site guide: visitors ask Pluto (the footer cat) about Dismeigh and the site, by tapping a suggested
// question or typing one. Loaded only when someone opens "Ask Pluto about Dismeigh" (see the cat in /app.js).
//
// How it answers, in this order:
//   1. Dismeigh's own answers from the dashboard (Content > Pluto the guide), when their words match.
//   2. Built-in answers built from the site's public data: live status, the schedule, the game library, the Journey,
//      What's new, plus the facts the site already states (Work, Voice, the Garage, Discord).
//   3. Otherwise a cat shrug and a few useful places to look. Pluto never makes up an answer.
// Everything runs in this browser. What a visitor types is not sent anywhere or kept.
(() => {
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const get = u => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const cache = {};
  const data = name => (cache[name] ||= get({ live: '/api/live', schedule: '/api/schedule', games: '/api/games', journey: '/api/journey', updates: '/api/content/updates',
    qa: '/api/content/plutoqa', guide: '/api/content/plutoguide', verdicts: '/api/content/verdicts', hints: '/api/content/plutohints', signal: '/api/signal' }[name]));
  const DISCORD = 'https://discord.gg/ttKfZbHnsj', TWITCH = 'https://www.twitch.tv/dismeigh';
  const when = iso => new Date(iso).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const norm = t => ` ${String(t ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' &.-]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
  // a link is a site page ("/work/") or https only
  const safeHref = h => (/^\/(?!\/)/.test(h) || /^https:\/\//.test(h) ? h : '');
  const linkOf = v => { const [label, href] = String(v || '').split('|').map(x => x.trim()); return href && safeHref(href) ? { label: label || 'Take a look', href } : null; };

  // ---------- built-in answers (facts only from the site itself) ----------
  const A = (say, ...links) => ({ say, links: links.filter(Boolean) });
  const L = (label, href) => ({ label, href });
  // Secrets found and decks walked, as this browser remembers them (the same lists the site already keeps)
  const stored = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  let lastHint = null;
  const EXPLORE = [
    ['/journey/', 'The Journey So Far', 'the whole story, one session at a time'], ['/lore/', 'Channel Lore', 'every inside joke, explained'],
    ['/garage/', 'the Garage', 'the Sojourn ST and its build sheet'], ['/voice/', 'Voice work', 'the voice acting side'],
    ['/work/', 'Work', 'websites and Discord servers he builds'], ['/under-the-hood/', 'Under the Hood', 'how this site works, and a Discord server builder'], ['/arcade/', 'the Arcade', 'a game with a weekly leaderboard'],
    ['/dispatch/', 'The Dispatch', 'the ship\u2019s monthly newspaper'], ['/ghosts/', 'the Ghost tracker', 'every Phasmophobia hunt, with chat\u2019s guesses'],
    ['/shelf/', 'Dismeigh\u2019s Shelf', 'favorite games, anime and music'], ['/crew/', 'the Crew', 'the people around the channel'],
    ['/mail/', 'Crew mail', 'the guestbook and Ask the Captain'], ['/patches/', 'the Flight jacket', 'a patch for every milestone'],
    ['/signal/', 'The Signal', 'everything happening aboard'], ['/cat/', 'my diary', 'my thoughts on every stream'],
  ];
  const INTENTS = [
    // first, so "show me around" isn't taken by "surprise me" or the explore suggestions
    { re: /show me around|\btour\b|walk me through|guide me|look around|what'?s (on )?(this|the) (site|page)/, go: async () => A('Sure. Follow me, and don\u2019t touch the buttons. (Kidding. Touch everything.)', L('Start the tour', '#pluto-tour')) },
    { re: /\b(bigger|more|another|harder|better) (hint|clue|nudge)|\bnudge\b|still stuck|^more$/, when: () => !!lastHint, go: async () => {
      const h = lastHint; lastHint = null;
      return A(h.nudge ? `Fine. Bigger nudge: ${h.nudge}` : 'That\u2019s all I\u2019ve got for that one. The Secret hints page has the big hints.', L('Secret hints', '/secrets/'));
    } },
    { re: /\b(hints?|clues?|secrets?|easter eggs?|stuck)\b/, go: async () => {
      const found = new Set(stored('dismeigh-secrets')), all = (await data('hints'))?.hints || [];
      const left = all.filter(h => !found.has(h.id));
      if (!all.length) return A('My lips are sealed. Mostly because I\u2019m a cat.', L('Secret hints', '/secrets/'));
      if (!left.length) return A(`You found all ${found.size} secrets already. I\u2019m impressed. Slightly.`, L('Your bounty license', '/secrets/'));
      lastHint = pick(left);
      return A(`Psst. ${lastHint.clue} (Ask me for a bigger hint if you\u2019re stuck. ${left.length} secret${left.length === 1 ? '' : 's'} left for you.)`, L('All the secret hints', '/secrets/'));
    } },
    { re: /explore next|what (should|can) i (see|do|explore|check out|look at)|where (should|do|can) i go|what else|recommend|suggest|i'?m new|first time/, go: async () => {
      const seen = new Set(stored('dismeigh-explored'));
      const fresh = EXPLORE.filter(([href]) => !seen.has(href) && href !== location.pathname);
      const [href, name, why] = pick(fresh.length ? fresh : EXPLORE.filter(([h]) => h !== location.pathname));
      return A(`${fresh.length ? 'You haven\u2019t been to' : 'Go back to'} ${name} yet: ${why}. ${pick(['Go on. I\u2019ll wait here.', 'I\u2019d go myself, but I\u2019m busy napping.', 'Trust the cat.'])}`, L(`Go to ${name}`, href), L('Ship map', '/map/'));
    } },
    { re: /\b(are|is) (he|dismeigh|the captain) (live|on|streaming)|live (right )?now|streaming (right )?now|on air/, go: async () => {
      const l = await data('live');
      if (l?.live) return A(`He's live right now${l.game ? `, playing ${l.game}` : ''}. Go! I'll guard the couch.`, L('Watch on Twitch', TWITCH));
      const s = await data('schedule'), n = s?.next;
      return A(`Not right now. ${n ? `Next up: “${n.title}”, ${when(n.start)}.` : 'Nothing on the schedule yet, so I’m napping in the meantime.'}`, L('See the schedule', '/#schedule'), L('Follow on Twitch', TWITCH));
    } },
    { re: /next stream|when (is|does) (he|dismeigh) (stream|go live)|schedule|stream (times|today|tonight)|when.*(live|stream)/, go: async () => {
      const s = await data('schedule'), n = s?.next;
      if (!n) return A('Nothing on the schedule yet. Follow on Twitch and you’ll know the moment he’s on.', L('Follow on Twitch', TWITCH));
      return A(n.live ? `“${n.title}” is on right now!` : `Next stream: “${n.title}”, ${when(n.start)} (your time). I’ll be asleep on the keyboard by then.`, L('Full schedule', '/#schedule'));
    } },
    { re: /\b(hire|hiring|commissions?|book (him|dismeigh)|work with|for hire|freelance|rates|prices?|pricing|quotes?|cost)\b/, go: async () => A('Absolutely. He builds websites and Discord servers, and he does voice acting. Personally, I think he should accept payment in tuna.', L('Explore his work', '/work/'), L('Voice work', '/voice/')) },
    { re: /website|web ?site|web design|build (a |my )?(site|website|app)|developer|coding|programm/, go: async () => A('Yep. He builds websites (this one included, I supervised) and Discord servers, through Denizen Technologies.', L('See websites & Discord', '/work/'), L('Free check-ups', '/checkup/')) },
    { re: /\bdiscord\b/, go: async () => A('The Discord is where the crew hangs out between streams. Wipe your paws before you come in.', L('Join the Discord', DISCORD)) },
    { re: /voice|acting|actor|sir ian|alvion|audition|casting/, go: async () => A('He voices Sir Ian in the animated series Alvion, and he’s open for more roles. I do one voice: meow.', L('Voice work', '/voice/'), L('Casting sheet', '/casting/')) },
    { re: /\b(car|cars|drive|drives|garage|focus st|sojourn|vehicle|mods|car meets?)\b/, go: async () => A('The Sojourn ST: a 2014 Ford Focus ST with a build sheet in the Garage. I like sitting on the warm hood.', L('Visit the Garage', '/garage/')) },
    { re: /\b(games?|play|plays|playing|favorite games?)\b/, go: async () => {
      const g = await data('games'), top = (g?.games || []).slice(0, 3).map(x => x.name);
      if (top.length) return A(`Most-played on stream: ${top.join(', ')}. I’ve knocked every one of them off the shelf at least once.`, L('Game library', '/games/'), L('His shelf', '/shelf/'));
      return A('His favorites are on the Shelf, with his verdicts. My verdict on every game: needs more cat.', L('Dismeigh’s Shelf', '/shelf/'));
    } },
    { re: /\b(equipment|gear|setup|pc|mic|microphone|camera|specs|hardware)\b/, go: async () => {
      const gear = await get('/api/content/gear');
      if (gear?.gear?.length) return A('His gear list is up. Most of it is warm, which is the important part.', L('See the gear', '/gear/'));
      return A('He hasn’t posted his gear list yet. I know where the warm spot on the PC is, if that helps.', L('Ask him yourself', '/mail/#ask'));
    } },
    { re: /\b(projects?|working on|building|journey|story|history|began|started)\b/, go: async () => {
      const j = await data('journey'), last = (j?.sessions || []).at(-1);
      if (last) return A(`The latest chapter: Session ${String(last.session).padStart(3, '0')}, “${last.title}”${last.when ? ` (${last.when})` : ''}. The whole story is in the archive.`, L('The Journey So Far', '/journey/'), L('What’s new', '/map/#new'));
      return A('He keeps busy with streams, voice work and building websites. The newest changes to the ship are on the map.', L('What’s new', '/map/#new'), L('His work', '/work/'));
    } },
    { re: /what'?s new|new on|updates?|changed|latest|news/, go: async () => {
      const it = (await data('signal'))?.items?.[0];
      const link = it && (/^\/(?!\/)/.test(it.link) || /^https:\/\//.test(it.link)) ? L(it.label || 'Take a look', it.link) : null;
      return it ? A(`Newest on The Signal: ${it.title}. ${it.text || ''}`.trim(), link, L('Everything on The Signal', '/signal/')) : A('Nothing new I can tell you about. Check the map, I keep losing it.', L('Ship map', '/map/'));
    } },
    { re: /who (is|are) (dismeigh|he|the captain|you'?re? owner)|about (dismeigh|him)|tell me about (dismeigh|him)|who'?s dismeigh|what does (he|dismeigh) do|content|kind of (stream|content)/, go: async () => A('Dismeigh is the captain of this ship: a streamer and VTuber on Twitch, a voice actor (Sir Ian in Alvion), a creative developer who builds websites and Discord servers through his company Denizen Technologies, and the founder of the 757 Anime Club. Mostly he yells at ghosts. I keep him humble.', L('New here? Start here', '/guide/'), L('The Journey So Far', '/journey/')) },
    { re: /who are you|your name|are you a cat|pluto/, go: async () => A('Pluto. Ship’s cat, unofficial navigator, professional napper. I keep a diary, if you’re into that.', L('Read my diary', '/cat/')) },
    { re: /\b(support|donate|tips?|merch|shop|ko-?fi|sponsors?)\b/, go: async () => A('Every bit of support keeps the ship flying (and the snacks coming).', L('Support & shop', '/#support-heading'), L('Press kit', '/press/')) },
    { re: /contact|email|reach|message (him|dismeigh)|ask (him|dismeigh)|question for/, go: async () => A('You can send him a question on Crew mail. He actually answers. I mostly ignore mine.', L('Ask the Captain', '/mail/#ask'), L('Work inquiries', '/work/')) },
    { re: /surprise me|something (interesting|cool|fun)|random|bored|show me/, go: async () => {
      const g = await data('guide'); const featured = linkOf(g?.guide?.pick);
      const POOL = [A('There are secrets hidden all over the ship. I know where they are. I’m not telling.', L('Start hunting', '/secrets/')),
        A('Play the arcade game and try to beat this week’s top score. Mine is one very long nap.', L('Bounty Run', '/arcade/')),
        A('Every Phasmophobia hunt is tracked, with chat’s guesses. Spoiler: it’s always the Mimic.', L('Ghost tracker', '/ghosts/')),
        A('The running jokes, explained. Some of them are about me. Not nearly enough.', L('Channel lore', '/lore/')),
        A('Find your role on the crew in six questions. I already know mine: boss.', L('Crew quiz', '/quiz/')),
        A('The whole story so far, one session at a time.', L('The Journey So Far', '/journey/'))];
      if (featured && Math.random() < 0.5) return A('The captain wanted you to see this one. I approve.', featured);
      return pick(POOL.filter(p => p.links[0]?.href !== location.pathname));
    } },
    { re: /help|what can (you|i) (do|ask)|how does this work/, go: async () => A('Ask me about Dismeigh: if he’s live, the next stream, his games, hiring him, voice work, his car, the Discord or what’s new. Or say “surprise me.”') },
  ];
  const FALLBACK = () => pick([
    'I don’t know that one. I’m a cat. But here’s where I’d look:',
    'No idea, and I refuse to make something up. Try one of these:',
    'That’s above my pay grade (one fish a day). These might help:',
  ]);

  async function answer(q) {
    const n = norm(q); if (n.trim().length < 2) return A('Pluto waits. That wasn’t really a question.');
    // 1. Dismeigh's own answers: most matching words wins (a page-only answer counts only on that page)
    const page = location.pathname;
    const own = ((await data('qa'))?.answers || []).filter(a => !a.page || a.page === page)
      .map(a => ({ a, score: a.keys.split(',').map(k => k.trim()).filter(k => k && n.includes(` ${k} `) || (k.includes(' ') && n.includes(k))).length }))
      .filter(x => x.score > 0).sort((x, y) => y.score - x.score)[0];
    if (own) { const l = linkOf(own.a.link); return A(pick(own.a.say.split('\n')), l); }
    // 2. built-in
    for (const it of INTENTS) if ((!it.when || it.when()) && it.re.test(n)) { try { return await it.go(); } catch { break; } }
    // 3. never invent
    return A(FALLBACK(), L('Ask the Captain', '/mail/#ask'), L(`Search the site`, '#search'), L('Ship map', '/map/'));
  }

  // Suggested questions: the page you're on first, then the usual ones (or Dismeigh's own list)
  const PAGE_PROMPTS = {
    '/': ['Show me around', 'Who is Dismeigh?', 'Is he live right now?'],
    '/garage/': ['What car does he drive?', 'Where are the car meets?'],
    '/voice/': ['What voice acting has he done?', 'Can I hire him?'],
    '/casting/': ['What voice acting has he done?', 'Can I hire him?'],
    '/work/': ['Does he build websites?', 'Can I hire him?'],
    '/journey/': ['What projects is he working on?', 'What should I explore next?'],
    '/secrets/': ['Give me a hint', 'Give me a bigger hint'],
    '/map/': ['What should I explore next?', 'Give me a hint'],
    '/games/': ['What games does he play?', 'When’s the next stream?'],
    '/shelf/': ['What games does he play?', 'Surprise me'],
    '/ghosts/': ['Is he live right now?', 'When’s the next stream?'],
  };
  const DEFAULT_PROMPTS = ['Who is Dismeigh?', 'Is he live right now?', 'When\u2019s the next stream?', 'Can I hire him?', 'What should I explore next?', 'Give me a hint', 'What\u2019s new aboard?', 'Surprise me'];


  // ---------- "Show me around": Pluto's guided tour of the home page ----------
  // Only ever started by the visitor (a chip, a question, the welcome card or /?tour=1). Stops that aren't on screen
  // (a hidden section, or top-bar buttons on phones) are skipped, or swapped for their phone version (alt).
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEPS = [
    { sel: '.status-console', title: 'Am I live?', text: 'The Ship’s Console: live status, the next stream and the road to the next follower goal.' },
    { sel: '#schedule-heading', title: 'When I’m live', text: 'This week’s streams. Add them to your own calendar or get a ping when I go live.' },
    { sel: '#signal-heading', title: 'The Signal', text: 'The latest news from every corner of the ship: videos, streams, voice work, the Garage and site upgrades.' },
    { sel: '#highlights h2', title: 'Gaming Clip Chaos', text: 'Featured clips from past streams, plus my newest YouTube videos in the second tab.' },
    { sel: '#session-heading', title: 'Currently in Session', text: 'What I’m playing, watching, listening to and working on right now.' },
    { sel: '#journey-strip-heading', title: 'The Journey So Far', text: 'The story so far, one session at a time.' },
    { sel: '#explore-heading', title: 'Explore the Ship', text: 'The arcade, the guestbook, votes and everything else aboard.' },
    { sel: '.nav-group[data-group="watch"]', title: 'Watch', text: 'Live, the schedule, clips, the game library and the Your Choice vote.',
      alt: { sel: '.nav-more', title: 'The Menu', text: 'Everything lives in here, sorted into Watch, About, Voice, Work, Garage and Explore.' } },
    { sel: '.nav-group[data-group="about"]', title: 'About', text: 'The Journey, the crew, The Signal and Channel lore: start there if chat isn’t making sense.' },
    { sel: '.site-nav a[href="/voice/"]', title: 'Voice and Work', text: 'Voice is my voice acting, like Sir Ian in Alvion. Work is everything you can hire me for.' },
    { sel: '.site-nav a[href="/garage/"]', title: 'The Garage', text: 'My car, the Sojourn ST, plus a drag race you can play.' },
    { sel: '.nav-group[data-group="explore"]', title: 'Explore', text: 'The ship map, secret hints, the arcade, Crew mail and the Dispatch.' },
    { sel: '.nav-search', title: 'Search the ship', text: 'Looking for something? Search the whole site from here. On a keyboard, just press /.' },
    { sel: null, title: 'That’s the tour', text: 'I’m always around: tap me to ask anything. And there are secrets hidden all over the ship. Happy hunting.' },
  ];
  let tourUI = null;
  function tour() {
    if (!/^\/(index\.html)?$/.test(location.pathname)) { location.href = '/?tour=1'; return; }
    document.querySelector('.cat-bubble.is-guide, .is-guide')?.setAttribute('hidden', '');
    if (!tourUI) {
      const spot = document.createElement('div'); spot.className = 'tour-spot'; spot.hidden = true;
      const card = document.createElement('div'); card.className = 'tour-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'tour-title'); card.hidden = true;
      card.innerHTML = '<p class="tour-count"></p><h2 id="tour-title"></h2><p class="tour-text"></p><div class="tour-actions"><button type="button" class="tour-next">Next</button><button type="button" class="tour-end">End tour</button></div>';
      document.body.append(spot, card);
      let step = -1, target = null, plan = [];
      const place = () => {
        if (!target) { card.style.width = `${Math.min(340, innerWidth - 24)}px`; card.style.left = `${(innerWidth - card.offsetWidth) / 2}px`; card.style.top = `${Math.max(12, (innerHeight - card.offsetHeight) / 2)}px`; return; }
        const r = target.getBoundingClientRect(), pad = 8, cw = Math.min(340, innerWidth - 24);
        Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
        card.style.width = `${cw}px`; card.style.left = `${Math.min(Math.max(12, r.left), innerWidth - cw - 12)}px`;
        const below = r.bottom + 18, ch = card.offsetHeight;
        card.style.top = `${below + ch < innerHeight - 12 ? below : Math.max(12, r.top - ch - 18)}px`;
      };
      const end = () => { step = -1; target = null; spot.hidden = card.hidden = true; removeEventListener('scroll', place); removeEventListener('resize', place); };
      const visible = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]');
      const buildPlan = () => STEPS.map(st => {
        if (!st.sel) return st;
        if (visible(document.querySelector(st.sel))) return st;
        if (st.alt && visible(document.querySelector(st.alt.sel))) return { ...st, ...st.alt };
        return null;
      }).filter(Boolean);
      const run = i => {
        if (i === 0) plan = buildPlan();
        step = i;
        if (i >= plan.length) return end();
        const st = plan[i];
        target = st.sel ? document.querySelector(st.sel) : null;
        if (target && !target.closest('.site-nav')) target.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
        card.querySelector('.tour-count').textContent = `${i + 1} of ${plan.length}`;
        card.querySelector('#tour-title').textContent = st.title;
        card.querySelector('.tour-text').textContent = st.text;
        card.querySelector('.tour-next').textContent = i === plan.length - 1 ? 'Done' : 'Next';
        spot.hidden = !target; card.hidden = false; card.classList.toggle('is-center', !target);
        place(); setTimeout(place, reduceMotion() ? 0 : 450);
        addEventListener('scroll', place, { passive: true }); addEventListener('resize', place);
        card.querySelector('.tour-next').focus({ preventScroll: true });
      };
      card.querySelector('.tour-next').addEventListener('click', () => { if (step === plan.length - 1) setTimeout(() => window.dismeighUnlock?.('tourgrad'), 300); run(step + 1); });
      card.querySelector('.tour-end').addEventListener('click', end);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && step > -1) end(); });
      tourUI = { run };
    }
    tourUI.run(0);
  }

  // ---------- the panel inside Pluto's speech bubble ----------
  async function open(box, { back }) {
    box.classList.add('is-guide');
    const g = (await data('guide'))?.guide || {};
    if (g.on === false) { box.replaceChildren(Object.assign(document.createElement('p'), { textContent: 'Pluto is off duty. (Napping.)' })); return; }
    const own = String(g.prompts || '').split('\n').map(x => x.trim()).filter(Boolean);
    const prompts = [...new Set([...(PAGE_PROMPTS[location.pathname] || []), ...(own.length ? own : DEFAULT_PROMPTS)])].slice(0, 6);
    const noteOn = g.note && (!g.noteUntil || g.noteUntil >= new Intl.DateTimeFormat('en-CA').format(new Date()));
    const nl = noteOn ? linkOf(g.noteLink) : null;
    box.innerHTML = `<p class="cat-name">Ask Pluto</p>
      ${noteOn ? `<p class="pg-note">${esc(g.note)}${nl ? ` <a href="${esc(nl.href)}">${esc(nl.label)}</a>` : ''}</p>` : ''}
      <div class="pg-prompts" role="group" aria-label="Questions you can ask">${prompts.map(p => `<button type="button" class="pg-chip">${esc(p)}</button>`).join('')}</div>
      <form class="pg-form"><label class="pg-sr" for="pg-q">Ask Pluto about Dismeigh</label><input id="pg-q" maxlength="120" autocomplete="off" placeholder="Ask about Dismeigh or the site…"><button type="submit">Ask</button></form>
      <div class="pg-answer" role="status" aria-live="polite"></div>
      <button type="button" class="cat-hide pg-back">Back</button>`;
    const out = box.querySelector('.pg-answer'), inp = box.querySelector('#pg-q');
    const ask = async q => {
      out.innerHTML = '<p class="pg-thinking">Pluto is thinking… (licking a paw)</p>';
      const r = await answer(q);
      out.innerHTML = `<p>${esc(r.say)}</p>${r.links.length ? `<p class="pg-links">${r.links.map(l => `<a class="cat-diary-link" href="${esc(l.href)}"${/^https:/.test(l.href) ? ' rel="noopener"' : ''}>${esc(l.label)} →</a>`).join(' ')}</p>` : ''}`;
      out.querySelector('a[href="#search"]')?.addEventListener('click', e => { e.preventDefault(); window.dismeighSearch?.(String(q).slice(0, 60)); });
      out.querySelector('a[href="#pluto-tour"]')?.addEventListener('click', e => { e.preventDefault(); tour(); });
      window.dismeighBuzz?.(10);
    };
    box.querySelectorAll('.pg-chip').forEach(b => b.addEventListener('click', () => { inp.value = ''; ask(b.textContent); }));
    box.querySelector('.pg-form').addEventListener('submit', e => { e.preventDefault(); if (inp.value.trim()) ask(inp.value); });
    box.querySelector('.pg-back').addEventListener('click', back);
    inp.focus({ preventScroll: true });
  }
  window.plutoGuide = { open, answer, tour };
})();
