// "What Weaver has learned" (dist/dayweave/tastes.js): learning happens on the phone from what that phone can already
// see. These tests pin down the privacy rules: a partner's private swipes never count, Weaver is only told preferences
// that rest on your own signals, and dislikes keep things from coming up.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../dist/dayweave/tastes.js', import.meta.url), 'utf8');
const day = n => new Date(Date.parse('2026-12-21') - n * 864e5).toISOString().slice(0, 10);
function setup(prefs = {}) {
  const D = { meal: [], recipe: [], dateidea: [], plan: [], eatround: [] };
  const env = { ME: { id: 'a', prefs: { tastes: prefs } }, PARTNER: { id: 'b', name: 'Sam' }, D, ACT: {}, todayIso: () => '2026-12-21', esc: String, Math };
  runInNewContext(source + '\nthis.T=DWTastes;', env);
  return { D, T: env.T };
}

test('cooking a recipe often makes it, and its cuisine, a learned like with a reason', () => {
  const { D, T } = setup();
  D.recipe.push({ id: 'r1', name: 'Green curry', cuisine: 'Thai' }, { id: 'r2', name: 'Plain toast', cuisine: '' });
  for (const n of [2, 9, 16]) D.meal.push({ date: day(n), recipeId: 'r1', name: 'Green curry', kind: 'homemade' });
  const t = T.learn(), curry = t.likes.find(x => x.key === 'recipe:r1');
  assert.ok(curry, 'learned the recipe');
  assert.equal(T.because(curry), 'cooked 3 times lately');
  assert.ok(t.likes.some(x => x.key === 'cuisine:thai'), 'and the cuisine');
  assert.equal(T.score(D.recipe[0], 'recipe', t).why, 'you’ve cooked it 3 times lately');
});

test('a partner’s private swipe never counts; only a match you were both told about does', () => {
  const { D, T } = setup();
  D.dateidea.push({ id: 'i1', title: 'Kayaking', category: 'outdoor', swipes: { b: 'no' } }, { id: 'i2', title: 'Bowling', category: 'entertainment', swipes: { b: 'yes' } });
  assert.equal(T.learn().likes.length + T.learn().avoid.length, 0, 'her swipes alone teach nothing');
  D.dateidea[1].swipes.a = 'yes';
  assert.ok(T.learn().likes.some(x => x.key === 'idea:i2' && x.why['you both said yes']), 'a match counts');
});

test('Weaver is only told preferences from your own signals, not your partner’s favorites', () => {
  const { D, T } = setup();
  D.recipe.push({ id: 'r1', name: 'Her lasagna', cuisine: 'Italian', favs: ['b'] }, { id: 'r2', name: 'My ramen', cuisine: 'Japanese', favs: ['a'] });
  const s = T.summary();
  assert.match(s, /My ramen/);
  assert.doesNotMatch(s, /Her lasagna|Italian/);
});

test('dislikes keep things from coming up; hidden lines and "off" are respected', () => {
  const { D, T } = setup({ dislike: ['mushroom'] });
  D.recipe.push({ id: 'r1', name: 'Mushroom risotto', cuisine: 'Italian' }, { id: 'r2', name: 'Tacos', cuisine: 'Mexican' });
  let r1 = 0; for (let i = 0; i < 400; i++) if (T.pick(D.recipe, 'recipe').item.id === 'r1') r1++;
  assert.equal(r1, 0, 'a disliked dish doesn’t come up while there’s anything else');
  assert.equal(T.pick([D.recipe[0]], 'recipe').item.id, 'r1', 'unless it’s the only one left');
  const hid = setup({ hide: ['recipe:r1'] }); hid.D.recipe.push({ id: 'r1', name: 'Curry', cuisine: '' });
  for (const n of [1, 2, 3]) hid.D.meal.push({ date: day(n), recipeId: 'r1', name: 'Curry', kind: 'homemade' });
  assert.ok(!hid.T.learn().likes.some(x => x.key === 'recipe:r1'), 'a hidden line stays hidden');
  const off = setup({ off: true }); assert.equal(off.T.learn().off, true); assert.equal(off.T.summary(), '');
});

test('your taste edits are saved to your own profile only, never sent to your partner', async () => {
  const { saveProfile } = await import('../lib/dayweave.js');
  let saved;
  const db = { prepare: sql => ({ bind: (...a) => ({ run: async () => { if (/UPDATE dw_users/.test(sql)) saved = JSON.parse(a[1]); return {}; }, first: async () => null }) }) };
  const res = await saveProfile({ ARCADE: db }, { id: 'a', name: 'TJ', prefs: {} }, { tastes: { off: false, like: ['spicy', '<b>x</b>'], dislike: ['mushroom'], hide: ['recipe:abc', 'evil:<script>'] } });
  assert.equal(res.status, 200);
  assert.deepEqual(saved.tastes, { off: false, hide: ['recipe:abc'], like: ['spicy', 'b x /b'], dislike: ['mushroom'] });
  const meSrc = readFileSync(new URL('../lib/dayweave.js', import.meta.url), 'utf8');
  const partnerLine = meSrc.split('\n').find(l => l.includes('partner: partner ?'));
  assert.ok(partnerLine && !partnerLine.includes('tastes') && !/\.\.\.pp[,}\s]/.test(partnerLine), 'the partner view lists its fields and leaves tastes out');
});
