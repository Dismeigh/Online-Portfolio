// Ghost names for the ghost tracker, and the rule for turning a chat message into a guess. Shared by the overlay
// (/overlay/?w=ghost) and the stream remote (/dashboard/remote/). lib/ghosts.js keeps the same list (a test checks they match).
// A message counts only when it's just a ghost name: Twitch emotes, capitals and punctuation are ignored, and close
// misspellings of longer names count ("wraithe", "obaki"). Add new ghosts here and in lib/ghosts.js.
(g => {
  const GHOSTS = ['Aswang', 'Banshee', 'Dayan', 'Deildegast', 'Demon', 'Deogen', 'Gallu', 'Goryo', 'Hantu', 'Jinn', 'Kormos', 'Mare', 'Moroi', 'Myling', 'Obake',
    'Obambo', 'Oni', 'Onryo', 'Phantom', 'Poltergeist', 'Raiju', 'Revenant', 'Shade', 'Spirit', 'Thaye', 'The Mimic', 'The Twins', 'Wraith', 'Yokai', 'Yurei'];
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const KEYS = GHOSTS.map(n => [n, norm(n).replace(/^the /, '')]);
  const dist = (a, b) => {  // edit distance, small strings only
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
    return d[b.length];
  };
  // Remove Twitch emotes using the message's emotes tag ("id:0-4,6-10/id2:...")
  function stripEmotes(text, emotesTag) {
    const cut = []; for (const part of String(emotesTag || '').split('/')) { const r = part.split(':')[1]; if (r) for (const x of r.split(',')) { const [a, b] = x.split('-').map(Number); if (b >= a) cut.push([a, b]); } }
    if (!cut.length) return text;
    const chars = [...text]; for (const [a, b] of cut) for (let i = a; i <= b && i < chars.length; i++) chars[i] = ' ';
    return chars.join('');
  }
  function match(text, emotesTag) {
    let t = norm(stripEmotes(String(text || '').slice(0, 60), emotesTag)).replace(/^(the|a|an|its|it s|it is) /, '');
    if (!t || t.length > 20) return null;
    for (const [n, k] of KEYS) if (t === k) return n;
    if (t.length < 5) return null;
    const near = KEYS.filter(([, k]) => k.length >= 5 && dist(t, k) <= (k.length >= 8 ? 2 : 1));
    return near.length === 1 ? near[0][0] : null;
  }
  g.GhostMatch = { GHOSTS, match };
})(typeof window !== 'undefined' ? window : globalThis);
