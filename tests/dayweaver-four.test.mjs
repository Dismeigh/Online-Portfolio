import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setupBallot,publicBallot,vote,finishLoading} from '../lib/dayweave-ballot.js';
const source=readFileSync('dist/dayweave/four.js','utf8');
const Four=runInNewContext(source+'\nFour',{ACT:{},setInterval(){},document:{addEventListener(){}},isoAdd:(n,i)=>n+i,PARTNER:{id:'b',name:'Sam'},esc:String,OUT:[]});
test('shared countdown handles current, unknown, upcoming and next-day windows',()=>{
 assert.equal(Four.nextWindow(1,500,()=>({kind:'unknown'})),undefined);
 assert.equal(Four.nextWindow(1,500,()=>({kind:'allday'})).left,880);
 assert.equal(Four.nextWindow(1,500,()=>({windows:[[420,500],[600,900]]})).wait,100);
 assert.equal(Four.nextWindow(1,1390,day=>day===2?{windows:[[60,100]]}:{}).wait,110);
});
test('progress respects anonymous mode',()=>{
 const r={id:'R',deck:[{},{}],ballot:{anonymous:true,finals:[]},others:{b:1}};
 assert.equal(Four.progress(r),'');
 r.ballot.anonymous=false;assert.match(Four.progress(r),/1 \/ 2/);
});
test('no premature final while discovery is in flight, even if both finish',()=>{
 const d={by:'a',swipes:{},deck:[{id:'x'},{id:'y'}],loadingUntil:Date.now()+30000,ballot:setupBallot({},['a','b'])};
 for(const u of ['a','b'])for(const p of d.deck)assert.equal(vote(d,u,{revision:1,place:p.id,value:'yes'}),undefined);
 assert.equal(publicBallot(d,'a').complete,false);assert.equal(d.ballot.finals.length,0);
 finishLoading(d);assert.equal(d.ballot.finals.length,2);
});
