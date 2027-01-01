import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDB } from '../scripts/devserver.mjs';
import { MIGRATIONS, SCHEMA_VERSION, migrate } from '../lib/schema.js';
import { visitorKey } from '../lib/arcade.js';

const OLD = 'SELECT DISTINCT who FROM decoy_hits WHERE until > ?';
const NEW = 'SELECT DISTINCT who FROM decoy_hits INDEXED BY decoy_hits_until_who WHERE until > ?';
const now = 1798848000000;
const DAY = 86400000;
const decoyMigration = MIGRATIONS.find(group => group.some(sql => sql.includes('CREATE TABLE IF NOT EXISTS decoy_hits ')));
const sortedKeys = (db, query, cutoff) => db._sql.prepare(query).all(cutoff).map(r => r.who).sort();
const hasIndex = db => db._sql.prepare("SELECT name FROM sqlite_schema WHERE type='index' AND name='decoy_hits_until_who'").get()?.name;
const request = ip => new Request('https://fixture.invalid/api/live', { headers: {'CF-Connecting-IP': ip} });

test('decoy expiry index migrates existing database without changing block membership or history', async () => {
  const db = makeDB();
  try {
    db.exec('CREATE TABLE site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    for (const sql of decoyMigration) db.exec(sql);
    await db.prepare("INSERT INTO site_settings (key,value) VALUES ('schema:version',?)").bind(String(SCHEMA_VERSION - 1)).run();
    const insert = db._sql.prepare("INSERT INTO decoy_hits (who, at, until, bait, targeted) VALUES (?,?,?,?,?)");
    for (let i=0; i<2580; i++) insert.run('expired-'+(i%411), now-2*DAY, now-DAY, 'fixture', 0);
    insert.run('boundary', now-DAY, now, 'fixture', 0);
    for (let i=0; i<19; i++) insert.run('active-'+(i%10), now-DAY+300000, now+300000, 'fixture', 0);
    const before = sortedKeys(db, OLD, now);
    assert.equal(before.length, 10);
    assert.ok(!before.includes('boundary'));
    assert.equal(hasIndex(db), undefined);
    await migrate(db);
    assert.equal(hasIndex(db), 'decoy_hits_until_who');
    const plan = db._sql.prepare('EXPLAIN QUERY PLAN '+NEW).all(now).map(row=>row.detail).join('\n');
    assert.match(plan, /SEARCH decoy_hits USING COVERING INDEX decoy_hits_until_who \(until>\?\)/);
    assert.deepEqual(sortedKeys(db, NEW, now), before);
    assert.deepEqual(sortedKeys(db, NEW, now+300000), []);
    assert.equal(db._sql.prepare('SELECT COUNT(*) n FROM decoy_hits').get().n, 2600);
    assert.equal(db._sql.prepare("SELECT value FROM site_settings WHERE key='schema:version'").get().value, String(SCHEMA_VERSION));
    await migrate(db);
    assert.deepEqual(sortedKeys(db, NEW, now), before);
  } finally { db._sql.close(); }
});

test('fresh schema contains the expiry-led covering index', async () => {
  const db=makeDB();
  try {
    await migrate(db);
    assert.equal(hasIndex(db), 'decoy_hits_until_who');
    assert.deepEqual(sortedKeys(db, NEW, now), []);
  } finally { db._sql.close(); }
});

test('gate creates index before the schema migrator and still blocks when index is missing', async () => {
  const db = makeDB();
  try {
    for (const sql of decoyMigration) db.exec(sql);
    const env = { ARCADE: db };
    const activeReq = request('203.0.113.15'), expiredReq = request('203.0.113.16');
    const active = await visitorKey(activeReq,env), expired = await visitorKey(expiredReq,env);
    const insert = db._sql.prepare("INSERT INTO decoy_hits (who, at, until, bait, targeted) VALUES (?,?,?,?,?)");
    insert.run(active, now-DAY+300000, now+300000, 'fixture', 0);
    insert.run(active, now-DAY+200000, now+200000, 'fixture', 0);
    insert.run(expired, now-DAY, now, 'fixture', 0);
    const { decoyGate, unblock } = await import('../lib/decoys.js');
    assert.equal((await decoyGate({request:activeReq, env},now)).status,403);
    assert.equal(await decoyGate({request:expiredReq, env},now),null);
    assert.equal(hasIndex(db), 'decoy_hits_until_who');
    // Missing-index fallback is deliberate, so a rollback or partial migration doesn't skip enforcement.
    db.exec('DROP INDEX decoy_hits_until_who');
    assert.equal((await decoyGate({request:activeReq, env},now+61000)).status,403);
    assert.equal(await decoyGate({request:expiredReq, env},now+61000),null);
    await unblock(db,'all',now+62000);
    assert.equal(await decoyGate({request:activeReq,env},now+62000),null);
    assert.equal(db._sql.prepare('SELECT COUNT(*) n FROM decoy_hits').get().n,3);
  } finally { db._sql.close(); }
});
