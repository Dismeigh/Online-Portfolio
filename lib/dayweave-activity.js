// DayWeaver activity history: who changed what and when, kept 90 days, with enough of the old version to undo it.
// Private things (a private event, an older private note) are only ever shown to the person they belong to.
// Surprise Mode, running-late and status updates are never recorded here.
export async function activityTables(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS dw_activity (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, item_id TEXT NOT NULL, action TEXT NOT NULL, summary TEXT NOT NULL, before TEXT NOT NULL DEFAULT '', bdate TEXT NOT NULL DEFAULT '', ver INTEGER NOT NULL DEFAULT 0, private_to TEXT NOT NULL DEFAULT '', undone INTEGER NOT NULL DEFAULT 0)").run();
  await db.prepare('CREATE INDEX IF NOT EXISTS dw_activity_at ON dw_activity (at)').run();
}
const SKIP = new Set(['secret', 'vault', 'late', 'status', 'trip', 'handoff', 'mood', 'eatround', 'sitter', 'surprise', 'qa', 'qpool', 'inbound', 'fitday', 'fitlift', 'fitfood', 'fitroutine', 'fitplan', 'fitphoto']);  // surprises: history would give them away  // shift-end notes too: history mustn't spoil a surprise
export const LABEL = { shift: 'work shift', event: 'event', meal: 'meal', recipe: 'recipe', idea: 'meal suggestion', gitem: 'grocery item', task: 'chore', routine: 'routine', inv: 'pantry item', note: 'note', pet: 'pet', vehicle: 'vehicle', dateidea: 'date idea', memory: 'memory', album: 'album', photo: 'photo', bucket: 'bucket list item', wish: 'wish', countdown: 'countdown', travel: 'trip', plan: 'loose plan' };
const t12 = s => { if (!s) return ''; const [h, m] = s.split(':').map(Number), ap = h < 12 ? 'AM' : 'PM', hh = h % 12 || 12; return m ? `${hh}:${String(m).padStart(2, '0')} ${ap}` : `${hh} ${ap}`; };
const day = iso => iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }) : '';
export function describe(kind, d) {
  if (!d) return LABEL[kind] || kind;
  if (kind === 'shift') return `work shift · ${day(d.date)}${d.start ? ` · ${t12(d.start)}–${t12(d.end)}` : ` · ${({ off: 'day off', pto: 'PTO', sick: 'sick day', vacation: 'vacation' })[d.status] || d.status}`}`;
  if (kind === 'meal') return `${d.slot}: ${d.name} · ${day(d.date)}`;
  if (kind === 'event') return `${d.category === 'date' ? 'date night' : 'event'}: ${d.title} · ${day(d.date)}`;
  const name = d.title || d.name || d.nickname || [d.make, d.model].filter(Boolean).join(' ') || d.caption || '';
  return `${LABEL[kind] || kind}${name ? `: ${name}` : ''}`;
}
const privateTo = (kind, d, owner) => (kind === 'event' && d?.visibility === 'private') || (kind === 'note' && d?.visibility && d.visibility !== 'shared') ? owner : '';
// action: create | update | delete | done | restore | undo
export async function logAct(db, me, kind, itemId, action, d, opt = {}) {
  if (SKIP.has(kind)) return;
  try {
    await activityTables(db);
    await db.prepare('INSERT INTO dw_activity (at, user_id, kind, item_id, action, summary, before, bdate, ver, private_to) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(Date.now(), me, kind, itemId, action, (opt.summary || describe(kind, d)).slice(0, 160), opt.before ? JSON.stringify(opt.before) : '', opt.bdate || '', opt.ver || 0, (privateTo(kind, d, opt.owner || me) || privateTo(kind, opt.before, opt.owner || me))).run();
  } catch {}
}
