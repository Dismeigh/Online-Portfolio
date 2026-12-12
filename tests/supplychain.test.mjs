// Supply chain: the build can only use exactly the versions we chose, and CI tools are pinned to exact commits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const workflows = fs.readdirSync('.github/workflows').filter(f => f.endsWith('.yml')).map(f => [f, fs.readFileSync(`.github/workflows/${f}`, 'utf8')]);
test('every dependency is pinned to an exact version (no ^, ~, *, ranges, git or URLs)', () => {
  const loose = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies }).filter(([, v]) => !/^\d+\.\d+\.\d+$/.test(v));
  assert.deepEqual(loose, []);
});
test('every GitHub Action is pinned to a full commit, with the version in a comment', () => {
  const bad = [];
  for (const [f, s] of workflows) for (const m of s.matchAll(/uses:\s*([^\s#]+)(\s*#\s*\S+)?/g)) {
    if (m[1].startsWith('./') || m[1].startsWith('docker://')) continue;
    if (!/@[0-9a-f]{40}$/.test(m[1]) || !m[2]) bad.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});
test('workflows are read-only by default; write access only on the job that needs it', () => {
  const bad = [];
  for (const [f, s] of workflows) {
    const top = s.split(/\njobs:/)[0];
    if (!/\npermissions:/.test(top)) bad.push(`${f}: no top-level permissions`);
    else if (/:\s*write\b|write-all/.test(top.split(/\npermissions:/)[1] || '')) bad.push(`${f}: write access at the top level`);
  }
  assert.deepEqual(bad, []);
});
test('checkouts don\u2019t leave a GitHub token on disk unless the job pushes', () => {
  const bad = [];
  for (const [f, s] of workflows) if (!/git push/.test(s) && /actions\/checkout@/.test(s) && !/persist-credentials: false/.test(s)) bad.push(f);
  assert.deepEqual(bad, []);
});
test('Docker images in CI are pinned to a version tag, never latest', () => {
  const bad = [];
  for (const [f, s] of workflows) for (const m of s.matchAll(/docker run[^\n]*?\s((?:ghcr\.io|docker\.io)?[\w./-]+\/[\w.-]+)(:[\w.-]+)?(@sha256:[0-9a-f]{64})?\s/g)) if (!m[2] && !m[3] || m[2] === ':latest') bad.push(`${f}: ${m[1]}${m[2] || ''}`);
  assert.deepEqual(bad, []);
});
