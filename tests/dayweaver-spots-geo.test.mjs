// "Find places nearby" (Activities): Geoapify first, from the server, with OpenStreetMap as the backup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spotsArea, spotsList } from '../lib/dayweave-spots.js';

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE site_settings(key TEXT PRIMARY KEY, value TEXT); CREATE TABLE dw_household(k TEXT PRIMARY KEY, v TEXT)');
  const ARCADE = { prepare(sql) { let args = []; return { bind(...a) { args = a; return this; }, async first() { return db.prepare(sql).get(...args); }, async run() { return { meta: db.prepare(sql).run(...args) }; }, async all() { return { results: db.prepare(sql).all(...args) }; } }; } };
  return { env: { ARCADE, GEOAPIFY_API_KEY: 'test-key' }, db };
}
const me = { id: 'a', name: 'A', prefs: {} };
const here = { lat: 36.79, lon: -76.08 };
const feature = (id, name, categories, raw = {}) => ({ properties: { place_id: 'pl' + id, name, lat: 36.8, lon: -76.09, categories, street: 'Atlantic Ave', city: 'Virginia Beach', datasource: { raw } } });

test('Geoapify answers first: right kinds, Free/Paid from the listing, remembered so it is not asked twice', async t => {
  const { env } = setup(), urls = [];
  t.mock.method(globalThis, 'fetch', async u => {
    urls.push(String(u));
    return Response.json({ features: [
      feature(1, 'First Landing State Park', ['leisure', 'leisure.park'], { fee: 'yes' }),
      feature(2, 'Virginia Aquarium', ['entertainment', 'entertainment.aquarium']),
      feature(3, 'Mystery Escape VB', ['entertainment', 'entertainment.escape_game']),
      feature(4, 'Not asked for', ['entertainment', 'entertainment.cinema']),
    ] });
  });
  const body = { kinds: ['parks', 'museums', 'escape'], radius: 10, ...here };
  const area = await (await spotsArea(env, me, body)).json();
  assert.equal(area.cached, true, 'the phone does not need to ask OpenStreetMap');
  assert.equal(urls.length, 1);
  const sent = new URL(urls[0]);
  assert.equal(sent.hostname, 'api.geoapify.com');
  assert.match(sent.searchParams.get('filter'), /^circle:-76\.08,36\.79,\d+$/, 'only the rounded area');
  const list = await (await spotsList(env, me, { kinds: body.kinds, radius: 10, center: area.center })).json();
  const by = Object.fromEntries(list.places.map(p => [p.name, p]));
  assert.deepEqual(Object.keys(by).sort(), ['First Landing State Park', 'Mystery Escape VB', 'Virginia Aquarium']);
  assert.equal(by['First Landing State Park'].kind, 'parks');
  assert.deepEqual([by['First Landing State Park'].cost, by['First Landing State Park'].sure], ['paid', true], 'fee from the listing');
  assert.equal(by['Virginia Aquarium'].kind, 'museums');
  assert.equal(by['Mystery Escape VB'].kind, 'escape');
  await spotsArea(env, me, body);
  assert.equal(urls.length, 1, 'a repeat search is served from memory');
});

test('if Geoapify cannot answer, OpenStreetMap is still the backup; without a key it is never asked', async t => {
  const { env } = setup();
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  const area = await (await spotsArea(env, me, { kinds: ['beaches'], radius: 10, ...here })).json();
  assert.equal(area.cached, false);
  assert.ok(area.query && area.servers.length, 'the phone gets the OpenStreetMap search as before');
  const none = setup(); delete none.env.GEOAPIFY_API_KEY;
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw new Error('should not be called'); });
  const b = await (await spotsArea(none.env, me, { kinds: ['beaches'], radius: 10, ...here })).json();
  assert.equal(b.cached, false); assert.equal(calls.mock.callCount(), 0);
});
