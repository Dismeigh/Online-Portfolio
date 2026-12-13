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
    const FEATS = [['roles', 'Pick-your-own roles'], ['events', 'Events'], ['voice', 'Voice hangouts'], ['share', 'Sharing clips or art'], ['tickets', 'Private help tickets'], ['live', 'Go-live alerts'], ['mods', 'Mod team area']];
    const DEFAULT_FEATS = { streamer: ['roles', 'live', 'share', 'voice', 'mods'], gaming: ['roles', 'voice', 'events'], club: ['events', 'roles', 'voice'], business: ['tickets', 'events'], creative: ['share', 'roles', 'events'] };
    const st = { type: 'streamer', size: 'start', feats: new Set(DEFAULT_FEATS.streamer), touched: false };
    radios($('ds-type'), 'ds-type', TYPES, st.type, v => { st.type = v; if (!st.touched) { st.feats = new Set(DEFAULT_FEATS[v]); drawFeats(); } draw(); });
    radios($('ds-size'), 'ds-size', SIZES, st.size, v => { st.size = v; draw(); });
    const drawFeats = () => $('ds-feat').replaceChildren(...FEATS.map(([v, label]) => {
      const l = el('label', 'uth-opt'), i = el('input'); i.type = 'checkbox'; i.value = v; i.checked = st.feats.has(v);
      i.addEventListener('change', () => { st.touched = true; if (i.checked) st.feats.add(v); else st.feats.delete(v); draw(); });
      l.append(i, el('span', '', label)); return l;
    }));
    drawFeats();
    $('ds-name').addEventListener('input', () => draw());

    const plan = () => {
      const t = st.type, f = st.feats, big = st.size === 'big', grow = st.size !== 'start';
      const T = (name, extra) => ({ name, voice: false, ...extra }), V = (name, extra) => ({ name, voice: true, ...extra });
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
      if (f.has('mods') || grow) cats.push({ name: 'Mod team', priv: true, ch: [T('mod-chat'), T('mod-log', { note: 'AutoMod alerts' }), ...(big ? [V('Mod call')] : [])] });

      const roles = [{ name: 'Owner', color: '#e0a82e', can: 'Everything. Keep this to you.' }];
      roles.push({ name: 'Moderator', color: '#d9534f', can: 'Timeouts, deleting messages, managing threads. No admin powers.' });
      if (grow) roles.push({ name: 'Helper', color: '#5bc0be', can: 'Trusted members who answer questions. No mod powers.' });
      if (t === 'streamer') roles.push({ name: 'Supporter', color: '#b48ead', can: 'A thank-you role for subs and supporters, with its own color.' });
      if (t === 'business') roles.push({ name: 'Customer', color: '#8fbc8f', can: 'Verified customers. Unlocks customer-only channels if you want them.' });
      if (t === 'creative') roles.push({ name: 'Artist', color: '#b48ead', can: 'Can post in show-your-work.' });
      roles.push({ name: 'Member', color: '#efe6d2', can: 'Everyone who agreed to the rules.' });
      if (f.has('roles')) roles.push({ name: t === 'streamer' || f.has('live') ? 'Stream pings' : 'Announcement pings', color: '#7a8b99', can: 'Self-assigned. Gets pinged for news, so everyone else doesn’t.' });
      if (f.has('roles') && f.has('events')) roles.push({ name: 'Event pings', color: '#7a8b99', can: 'Self-assigned. Gets pinged when an event starts.' });

      const steps = [
        'Turn on Community in Server Settings. It unlocks Onboarding, rules screening and announcement channels.',
        `Set the verification level to ${big ? 'High' : 'Medium'} so brand-new accounts have to wait before they can talk.`,
        'Turn on AutoMod: block spam, mention spam and a list of words you don’t want.',
        'Require two-step login for anyone with moderator powers.',
        'Set default notifications to "Only @mentions" so people don’t mute you on day one.',
      ];
      if (f.has('roles')) steps.splice(1, 0, 'Use Onboarding to ask new members a question or two and hand out the matching roles.');
      if (big) steps.push('Add slowmode to the busiest channels and keep at least one moderator per time zone you cover.');
      if (st.size === 'start') steps.push('Start small. Empty channels make a server feel dead, so add more as people show up.');
      if (f.has('tickets')) steps.push('For help tickets, a private-threads channel works without any bot.');
      return { cats, roles, steps };
    };

    const ICON = { text: '#', voice: '\u{1F50A}︎' };
    const draw = () => {
      const p = plan(), name = $('ds-name').value.trim() || 'My server';
      const head = el('p', 'ds-server', name);
      const cats = p.cats.map(c => {
        const box = el('div', 'ds-cat'); box.append(el('p', 'ds-cat-h', `${c.name}${c.priv ? ' (private)' : ''}`));
        const ul = el('ul'); c.ch.forEach(ch => { const li = el('li', ch.voice ? 'is-voice' : ''); li.append(el('span', 'ds-ico', ch.voice ? ICON.voice : ICON.text), el('span', '', ch.name)); if (ch.note) li.append(el('small', '', ch.note)); ul.append(li); });
        box.append(ul); return box;
      });
      $('ds-preview').replaceChildren(head, ...cats);
      $('ds-roles').replaceChildren(...p.roles.map(r => { const li = el('li'); const dot = el('i', 'ds-dot'); dot.style.background = r.color; li.append(dot, el('b', '', r.name), el('span', '', r.can)); return li; }));
      $('ds-steps').replaceChildren(...p.steps.map(s => el('li', '', s)));
    };
    const asText = () => {
      const p = plan(), name = $('ds-name').value.trim() || 'My server';
      const type = TYPES.find(x => x[0] === st.type)[1], size = SIZES.find(x => x[0] === st.size)[1];
      return [`Discord server plan: ${name} (${type}, ${size})`, '',
        ...p.cats.flatMap(c => [`${c.name.toUpperCase()}${c.priv ? ' (private)' : ''}`, ...c.ch.map(ch => `  ${ch.voice ? '[voice]' : '#'} ${ch.name}${ch.note ? ` (${ch.note})` : ''}`)]), '',
        'ROLES', ...p.roles.map(r => `  ${r.name}: ${r.can}`), '',
        'SETTINGS', ...p.steps.map((s, i) => `  ${i + 1}. ${s}`)].join('\n');
    };
    $('ds-copy').addEventListener('click', () => copy(asText(), 'ds-note', 'Plan copied.'));
    $('ds-send').addEventListener('click', () => {
      const p = plan(), name = $('ds-name').value.trim() || 'my server';
      const type = TYPES.find(x => x[0] === st.type)[1], size = SIZES.find(x => x[0] === st.size)[1];
      const feats = FEATS.filter(([v]) => st.feats.has(v)).map(x => x[1]).join(', ') || 'none picked';
      handOff('discord', `From the Discord server builder: ${name} (${type}, ${size}).\nMust-haves: ${feats}.\nPlan: ${p.cats.length} categories, ${p.cats.reduce((n, c) => n + c.ch.length, 0)} channels, ${p.roles.length} roles.`);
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
    const st = { preset: 'lounge', bg: '#14110f', text: '#efe6d2', accent: '#e0a82e', font: 'poster', shape: 'sharp', shadow: 'offset' };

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
      $('tb-p-name').textContent = name; $('tb-p-title').textContent = name;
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
