import test from 'node:test';
import assert from 'node:assert/strict';
import '../dist/dayweave/rest.js';

const {night,windows,clean,hh,defaults}=globalThis.DWRest;
const shift={owner:'one',date:'2026-12-19',start:'03:00',end:'11:00',status:'scheduled'};
const iso='2026-12-18';
const p={...defaults,mode:'auto',goal:390,prep:15,commute:15};

test('A 6.5 hour goal before an early shift starts on the previous date',()=>{
  const w=night(p,[shift],'one',iso);
  assert.deepEqual([hh(w.a),hh(w.b),w.b-w.a],['20:00','02:30',390]);
  assert.equal(night(p,[shift],'other',iso),null);
  assert.equal(night(p,[{...shift,status:'cancelled'}],'one',iso),null);
  assert.equal(night({...p,mode:'manual'},[shift],'one',iso),null);
});
test('A custom night works without a shift and stays on its own date',()=>{
  const plan=clean({...p,days:{[iso]:{bed:'21:30',wake:'06:00'}}});
  assert.equal(windows(plan,[],'one',iso)[0].from,1290);
  assert.equal(windows(plan,[],'one',shift.date)[0].to,360);
  assert.equal(night(plan,[],'one',shift.date),null);
  assert.equal(hh(night(plan,[shift],'one',iso).a),'21:30');
  assert.equal(hh(night({...plan,mode:'auto'},[shift],'one',iso).a),'21:30');
});
test('Nap and one-night opt-out are independent of the shift suggestion',()=>{
  const plan=clean({...p,days:{[iso]:{skip:true}},naps:[{date:iso,start:'23:45',length:30}]});
  assert.equal(night(plan,[shift],'one',iso),null);
  assert.equal(windows(plan,[shift],'one',shift.date)[0].to,15);
  assert.equal(clean({...p,goal:391}),null);
  assert.equal(clean({...p,days:{[iso]:{bed:'25:45',wake:'12:00'}}}),null);
});
