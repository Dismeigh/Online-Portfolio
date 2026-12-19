import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('Notification buttons apply supported actions and open the app when review is needed',async()=>{
  const handlers={},posts=[],opened=[];
  let ok=true;
  const self={
    location:{origin:'https://example.invalid'},
    addEventListener:(k,f)=>handlers[k]=f,
    clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}
  };
  const fetch=async(path,opts)=>{
    posts.push({path,body:JSON.parse(opts.body),credentials:opts.credentials});
    return {ok,json:async()=>({ok})};
  };
  runInNewContext(readFileSync(new URL('../dist/dayweave/sw.js',import.meta.url),'utf8'),{self,URL,fetch});
  async function tap(action,at=123){
    let work;
    handlers.notificationclick({action,notification:{data:{url:'/dayweave/#n=32',at},close(){}},waitUntil:p=>work=p});
    await work;
  }
  for(const action of ['complete','snooze','delay','accept','ack']){
    await tap(action);
    assert.deepEqual(posts.at(-1),{path:'/api/dw/phone-action',credentials:'same-origin',body:{id:32,at:123,action}});
  }
  assert.equal(opened.length,0);
  ok=false;
  await tap('complete');
  await tap('suggest');
  await tap('');
  await tap('complete',null);
  assert.equal(posts.length,6);
  assert.equal(opened.length,4);
});
