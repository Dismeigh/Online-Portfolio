// Client details encrypted at rest (AES-256-GCM). With CLIENT_DATA_KEY set in Cloudflare, the database wrapper below
// encrypts the columns listed in FIELDS whenever they're written (INSERT and UPDATE ... SET col = ?), and decrypts any
// encrypted value whenever anything is read, so the rest of the site works unchanged. A copy of the database (or a
// leaked D1 export) shows only "enc:v1:..." for client names, contact details, notes, messages, intake answers,
// agreements, invoices and proposals.
//   CLIENT_DATA_KEY       32 random bytes, base64 (make one in the dashboard, Security, Client data encryption)
//   CLIENT_DATA_KEY_OLD   the previous key, while rotating: still read, never written; "Encrypt existing" re-encrypts
// Without a key, nothing is encrypted and anything already encrypted reads as "[locked]".
// Values can't be searched or compared in SQL once encrypted: lib/search.js filters in code, restore matching uses at.
export const FIELDS = {
  jobs: ['client', 'contact', 'notes', 'client_note', 'intake', 'agreement', 'invoice', 'proposal', 'needs', 'changes'],
  quote_requests: ['name', 'contact', 'message', 'links'],
  support_tickets: ['message', 'reply'],
  trash: ['label', 'data'],
};
const PREFIX = 'enc:v1:';
const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const keys = new Map();
async function keyOf(raw) {
  if (!raw) return null;
  if (keys.has(raw)) return keys.get(raw);
  let bytes; try { bytes = unb64(String(raw).trim()); } catch { return null; }
  if (bytes.length !== 32) return null;
  const k = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  keys.set(raw, k); return k;
}
export const isEncrypted = v => typeof v === 'string' && v.startsWith(PREFIX);
export async function encryptValue(env, v) {
  if (v === null || v === undefined || isEncrypted(v)) return v;
  const k = await keyOf(env.CLIENT_DATA_KEY); if (!k) return v;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(String(v))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return PREFIX + b64(out);
}
export async function decryptValue(env, v) {
  if (!isEncrypted(v)) return v;
  const buf = unb64(v.slice(PREFIX.length)), iv = buf.slice(0, 12), ct = buf.slice(12);
  for (const raw of [env.CLIENT_DATA_KEY, env.CLIENT_DATA_KEY_OLD]) {
    const k = await keyOf(raw); if (!k) continue;
    try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, ct)); } catch {}
  }
  return '[locked]';
}
// Columns that hold JSON: if they can't be decrypted (wrong or missing key) they read as empty, so pages and the
// dashboard keep working (with those details missing) instead of failing to parse "[locked]"
const JSON_COLS = new Set(['intake', 'agreement', 'invoice', 'proposal', 'needs', 'changes', 'links', 'data']);
async function decryptRow(env, row) {
  if (!row || typeof row !== 'object') return row;
  const out = Array.isArray(row) ? [...row] : { ...row };
  for (const k of Object.keys(out)) if (isEncrypted(out[k])) { const v = await decryptValue(env, out[k]); out[k] = v === '[locked]' && JSON_COLS.has(k) ? null : v; }
  return out;
}
// Which bound values (by position) go into encrypted columns, for one SQL statement
const splitTop = s => { const out = []; let d = 0, cur = '', q = null; for (const ch of s) { if (q) { cur += ch; if (ch === q) q = null; continue; } if (ch === "'" || ch === '"') { q = ch; cur += ch; continue; } if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
const qCount = s => (s.replace(/'[^']*'/g, '').match(/\?/g) || []).length;
const plans = new Map();
export function planFor(sql) {
  if (plans.has(sql)) return plans.get(sql);
  let plan = null;
  const ins = /^\s*INSERT\s+(?:OR\s+\w+\s+)?INTO\s+(\w+)\s*\(([^)]*)\)\s*VALUES\s*\(([\s\S]*)\)\s*$/i.exec(sql);
  const upd = !ins && /^\s*UPDATE\s+(\w+)\s+SET\s+([\s\S]+?)\s+WHERE\s+[\s\S]*$/i.exec(sql);
  if (ins && FIELDS[ins[1]]) {
    const cols = splitTop(ins[2]), vals = splitTop(ins[3]), at = []; let n = 0;
    cols.forEach((c, i) => { const v = vals[i] || ''; if (v === '?' && FIELDS[ins[1]].includes(c)) at.push(n); n += qCount(v); });
    plan = at;
  } else if (upd && FIELDS[upd[1]]) {
    const at = []; let n = 0;
    for (const a of splitTop(upd[2])) { const m = /^(\w+)\s*=\s*([\s\S]+)$/.exec(a); if (m && m[2].trim() === '?' && FIELDS[upd[1]].includes(m[1])) at.push(n); n += qCount(a); }
    plan = at;
  }
  if (plans.size > 500) plans.clear();
  plans.set(sql, plan);
  return plan;
}
// Wrap a D1 database so the listed columns are encrypted on write and anything encrypted is decrypted on read
export function withFieldCrypto(db, env) {
  if (!db || db._fieldCrypto || !(env.CLIENT_DATA_KEY || env.CLIENT_DATA_KEY_OLD)) return db;
  const wrap = (sql, stmt, args = []) => {
    const plan = planFor(sql);
    const ready = async () => {
      if (!plan?.length || !env.CLIENT_DATA_KEY) return args.length ? stmt.bind(...args) : stmt;
      const a = [...args]; for (const i of plan) if (typeof a[i] === 'string' && a[i] !== '') a[i] = await encryptValue(env, a[i]);
      return stmt.bind(...a);
    };
    return {
      _fieldCrypto: true, _ready: ready,
      bind: (...a) => wrap(sql, stmt, a),
      run: async () => (await ready()).run(),
      all: async () => { const r = await (await ready()).all(); return { ...r, results: await Promise.all((r.results || []).map(x => decryptRow(env, x))) }; },
      first: async col => { const r = await (await ready()).first(col); return col ? (isEncrypted(r) ? decryptValue(env, r) : r) : decryptRow(env, r); },
      raw: async () => Promise.all((await (await ready()).raw()).map(x => decryptRow(env, x))),
      get _noop() { return stmt._noop; },
    };
  };
  return new Proxy(db, {
    get(target, prop) {
      if (prop === '_fieldCrypto') return true;
      if (prop === '_raw') return target;  // the database as stored (encrypted values left as they are)
      if (prop === 'prepare') return sql => wrap(String(sql), target.prepare(sql));
      if (prop === 'batch') return async list => target.batch(await Promise.all(list.map(s => (s?._ready ? s._ready() : s))));
      const v = Reflect.get(target, prop); return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}
// Dashboard: how much is encrypted, and encrypt (or re-encrypt with the current key) everything that isn't yet
export async function cryptoStatus(env, rawDb) {
  const out = { on: !!(await keyOf(env.CLIENT_DATA_KEY)), rotating: !!env.CLIENT_DATA_KEY_OLD, badKey: !!env.CLIENT_DATA_KEY && !(await keyOf(env.CLIENT_DATA_KEY)), tables: [] };
  for (const [t, cols] of Object.entries(FIELDS)) {
    const where = cols.map(c => `(${c} IS NOT NULL AND ${c} != '')`).join(' OR ');
    const enc = cols.map(c => `${c} LIKE 'enc:v1:%'`).join(' OR ');
    const total = (await rawDb.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${where}`).first().catch(() => null))?.n || 0;
    const done = (await rawDb.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${enc}`).first().catch(() => null))?.n || 0;
    out.tables.push({ table: t, rows: total, encrypted: done });
  }
  return out;
}
export async function encryptExisting(env, rawDb) {
  if (!(await keyOf(env.CLIENT_DATA_KEY))) return { error: 'Add CLIENT_DATA_KEY in Cloudflare first.' };
  let changed = 0;
  for (const [t, cols] of Object.entries(FIELDS)) {
    const rows = (await rawDb.prepare(`SELECT id, ${cols.join(', ')} FROM ${t}`).all().catch(() => ({ results: [] }))).results || [];
    for (const r of rows) {
      const sets = [], vals = [];
      for (const c of cols) {
        const v = r[c]; if (v === null || v === undefined || v === '') continue;
        const plain = isEncrypted(v) ? await decryptValue(env, v) : v;
        if (plain === '[locked]') continue;  // can't read it with either key: leave it alone
        if (isEncrypted(v) && env.CLIENT_DATA_KEY_OLD === undefined) continue;  // already on the current key
        sets.push(`${c} = ?`); vals.push(await encryptValue(env, plain));
      }
      if (sets.length) { await rawDb.prepare(`UPDATE ${t} SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, r.id).run(); changed++; }
    }
  }
  return { ok: true, changed };
}
