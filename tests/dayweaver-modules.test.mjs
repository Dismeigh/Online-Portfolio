// DayWeaver's browser code is split into modules shaped like `const Name=(()=>{ ... return {a,b,get c(){...}} })();`.
// A call such as Refine.sound() to a name the module never returns only fails in the browser, when that line runs
// (it broke the new-notification sound on Home in 3.5.x). This catches that before it ships.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const dir = new URL('../dist/dayweave/', import.meta.url);
const src = Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.js')).map(f => [f, readFileSync(new URL(f, dir), 'utf8')]));

function modules() {
  const found = {};
  for (const [file, s] of Object.entries(src)) {
    for (const m of s.matchAll(/(?:^|\n)\s*(?:const|var|let)\s+([A-Z]\w*)\s*=\s*\(\(\)\s*=>\s*\{/g)) {
      const end = s.indexOf('\n})()', m.index);
      if (end < 0) continue;
      const seg = s.slice(m.index, end), at = Math.max(seg.lastIndexOf('return {'), seg.lastIndexOf('return{'));
      if (at < 0) continue;
      const body = seg.slice(at) + '}';
      const keys = new Set([
        ...[...body.matchAll(/[{,]\s*([A-Za-z_$][\w$]*)\s*(?=[,:}(])/g)].map(x => x[1]),
        ...[...body.matchAll(/\b(?:get|set)\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(x => x[1]),
      ]);
      found[m[1]] = {file, keys};
    }
  }
  return found;
}

test('every Module.name the DayWeaver app uses is returned by that module (or set on it)', () => {
  const mods = modules(), missing = [];
  assert.ok(Object.keys(mods).length >= 10, 'found the modules');
  assert.ok(mods.Refine?.keys.has('sound'), 'Refine.sound is exported');
  for (const [name, {file, keys}] of Object.entries(mods)) {
    for (const [user, s] of Object.entries(src)) {
      for (const m of s.matchAll(new RegExp('(?<![\\w$.])' + name + '\\.([A-Za-z_$][\\w$]*)', 'g'))) {
        const k = m[1];
        if (keys.has(k)) continue;
        const assigned = Object.values(src).some(t => new RegExp('(?<![\\w$.])' + name + '\\.' + k + '\\s*=(?!=)').test(t));
        if (!assigned) missing.push(`${user}: ${name}.${k} (not returned by ${file})`);
      }
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});
