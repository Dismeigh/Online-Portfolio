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
  assert.match(asset('refine.js'),new RegExp('\\bversion='+version+'\\b'));
  const refine=html.match(/src="(\/dayweave\/refine\.js\?v=\d+)"/)?.[1];
  assert.ok(refine&&context.SHELL.includes(refine));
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

test('updated recovery worker installs a new complete shell and retains its prior fallback',async()=>{
  const origin='https://example.invalid',home='/dayweave/',html=asset('index.html');
  const version=JSON.parse(asset('version.json')).version, previous='dayweave-v'+(version-1);
  const handlers={}, stores=new Map();
  const key=value=>new URL(typeof value==='string'?value:value.url,origin).pathname+new URL(typeof value==='string'?value:value.url,origin).search;
  function RequestAt(value,options){return new Request(new URL(value,origin),options)}
  function makeCache(){
    const items=new Map();
    return {
      async match(value){return items.get(key(value))?.clone()},
      async put(value,response){items.set(key(value),response.clone())},
      async keys(){return [...items.keys()].map(p=>new Request(origin+p))},
      async addAll(requests){for(const request of requests)await this.put(request,new Response(key(request)===home?html:'asset'))}
    };
  }
  const caches={
    async open(name){if(!stores.has(name))stores.set(name,makeCache());return stores.get(name)},
    async keys(){return [...stores.keys()]},
    async has(name){return stores.has(name)},
    async delete(name){return stores.delete(name)}
  };
  const self={location:{origin},addEventListener:(name,fn)=>{handlers[name]=fn},skipWaiting:async()=>{},clients:{claim:async()=>{}}};
  const context={self,caches,URL,Response,Request:RequestAt,fetch:async()=>{throw Error('offline')}};
  runInNewContext(asset('sw.js')+'\nObject.assign(this,{CACHE,SHELL,openShell});',context);
  const old=await caches.open(previous);
  const oldHtml=html.replace('data-build="'+version+'"','data-build="'+(version-1)+'"');
  for(const path of context.SHELL)await old.put(path,new Response(path===home?oldHtml:'asset'));
  const run=(name,event={})=>new Promise((resolve,reject)=>handlers[name]({...event,waitUntil:p=>Promise.resolve(p).then(resolve,reject)}));
  await run('install'); await run('activate');
  const current=await caches.open(context.CACHE), state=await caches.open('dw-last-healthy');
  assert.equal(await (await current.match(home)).text(),html);
  assert.equal(await (await state.match('/dayweave/_previous')).text(),previous);
  const source={url:origin+home};
  await run('message',{source,data:{type:'dw-ready',build:version-1}});
  assert.equal(await state.match('/dayweave/_healthy'),undefined);
  await run('message',{source,data:{type:'dw-ready',build:version}});
  assert.equal(await (await state.match('/dayweave/_healthy')).text(),context.CACHE);
  let answer;
  await run('message',{source,data:{type:'dw-restore',build:version},ports:[{postMessage:value=>{answer=value}}]});
  assert.equal(answer,previous);
  assert.equal(await (await context.openShell(new Request(origin+home))).text(),oldHtml);
});
