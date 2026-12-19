import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const asset=name=>readFileSync(new URL('../dist/dayweave/'+name,import.meta.url),'utf8');
test('Recovery retains a complete versioned startup shell without API responses',async()=>{
  const html=asset('index.html'),version=JSON.parse(asset('version.json')).version;
  const context={self:{addEventListener(){}},URL};
  runInNewContext(asset('sw.js')+'\nObject.assign(this,{CACHE,SHELL,complete});',context);
  assert.equal(context.CACHE,'dayweave-v'+version);
  assert.ok(html.includes('data-build="'+version+'"'));
  assert.ok(!context.SHELL.some(s=>s.startsWith('/api/')));
  const cache={match:async()=>new Response(html),keys:async()=>context.SHELL.map(s=>new Request('https://example.invalid'+s))};
  assert.equal(await context.complete(cache),true);
  context.SHELL.splice(context.SHELL.findIndex(s=>s.includes('/start.js?')),1);
  assert.equal(await context.complete(cache),false);
});
test('Scheduled wake-up uses household time across daylight saving boundaries',()=>{
  const document={documentElement:{},addEventListener(){}};
  const env={document,addEventListener(){},TZ:()=> 'America/New_York'};
  runInNewContext(asset('rest.js')+'\n'+asset('edition.js')+'\nthis.convert=Edition.instant;',env);
  const wall=(iso,h)=>env.DWRest.base(iso)+60*h;
  assert.equal(env.convert(wall('2027-03-13',7)),Date.parse('2027-03-13T12:00Z'));
  assert.equal(env.convert(wall('2027-03-14',7)),Date.parse('2027-03-14T11:00Z'));
  assert.ok(Number.isNaN(env.convert(wall('2027-03-14',2))));
});
