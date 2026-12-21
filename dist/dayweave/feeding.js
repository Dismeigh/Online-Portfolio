// Shared by the household, offline queue and sitter. Use household wall time.
globalThis.DWFeedSlot = (times, iso, min) => {
  const t = (times || []).filter(x => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x)).sort();
  if (!t.length) return null;
  const minutes = s => Number(s.slice(0,2))*60 + Number(s.slice(3));
  // Keep daytime windows intact. Allow an early breakfast once it is
  // closer than yesterday's last meal, without shrinking an existing window.
  const first = minutes(t[0]);
  const midpoint = Math.ceil((minutes(t.at(-1)) - 1440 + first) / 2);
  let time = null;
  for (let i=0; i<t.length; i++) {
    const start = i===0 && first<720 ? Math.min(first-120, midpoint) : minutes(t[i])-120;
    if (min >= start) time = t[i];
  }
  if (!time) {
    iso = new Date(Date.parse(iso+'T12:00:00Z')-86400000).toISOString().slice(0,10);
    time = t.at(-1);
  }
  return {key:iso+'@'+time,time};
};
