import {test} from 'node:test';
import assert from 'node:assert/strict';
import {site} from './helpers.mjs';
import {hhToday} from '../lib/dayweave-data.js';

async function setup(t){
 const s=await site(),admin=await s.admin();
 t.after(()=>s.close());
 const users=[];
 for(const name of ['Alex','Sam']){
   const v=s.visitor(61+users.length);
   const token=(await admin.post('/api/admin/dayweave',{action:'invite'})).json.path.split('=')[1];
   const r=await v.post('/api/dw/join',{token,name,email:name+'@example.com',password:'a long test password'});
   const Cookie=r.headers.getSetCookie().find(x=>x.startsWith('dw_session=')).split(';')[0];
   users.push({post:(path,b)=>v.post('/api/dw/'+path,b,{Cookie}),get:path=>v.get('/api/dw/'+path,{Cookie})});
 }
 return {s,a:users[0],b:users[1],today:await hhToday(s.rawDb)};
}
import {notify,localNow} from '../lib/dayweave-notify.js';
import {feedSlot} from '../lib/dayweave-pets.js';
import {sameBranch} from '../lib/dayweave-eat.js';
test('Both cooks share steps and timer deadlines. Stale edits cannot replace progress',async t=>{
 const {a,b}=await setup(t);
 const r=(await a.post('save',{kind:'recipe',item:{name:'Pasta',steps:['Boil','Drain']}})).json.item;
 const uid=(await a.get('me')).json.me.id;
 const item={id:'cook_'+r.id,recipe:r.id,tasks:{0:{by:uid}},timers:[{end:Date.now()+60000,label:'Drain'}]};
 const create=await a.post('save',{kind:'cooking',item});
 assert.equal(create.status,200,create.text);
 const first=(await b.get('data?kinds=cooking')).json.cooking[0];
 assert.equal(first.tasks[0].by,uid);
 assert.equal(first.timers[0].end,item.timers[0].end);
 first.tasks[0].done=true;
 assert.equal((await b.post('save',{kind:'cooking',item:first})).status,200);
 assert.equal((await a.post('save',{kind:'cooking',item:create.json.item})).status,409);
 assert.equal((await a.get('data?kinds=cooking')).json.cooking[0].tasks[0].done,true);
});
test('Profile designs and pet traits survive sync, and invalid artwork is ignored',async t=>{
 const {a,b}=await setup(t);
 const portrait={color:'#113355',art:'sea',symbol:'moon'};
 await a.post('profile',{portrait});
 assert.deepEqual((await b.get('me')).json.partner.portrait,portrait);
 await a.post('profile',{portrait:{art:'<script>',color:'bad',symbol:'missing'}});
 assert.equal((await b.get('me')).json.partner.portrait.art,'ridge');
 await a.post('save',{kind:'pet',item:{name:'Clover',traits:{quirks:'talks',toys:'mouse'}}});
 assert.equal((await b.get('data?kinds=pet')).json.pet[0].traits.quirks,'talks');
});
test('Only the intended account and meal can use a single pet feed action once',async t=>{
 const {a,b,s}=await setup(t);
 const me=(await a.get('me')).json.me;
 const times=['09:00','21:00'],now=localNow('America/New_York'),slot=feedSlot(times,now.iso,now.min);
 const pet=(await a.post('save',{kind:'pet',item:{name:'Pluto',feedTimes:times}})).json.item;
 await notify(s.env,me.id,{cat:'pets',title:'Feeding',body:'Pluto',act:'openPets',arg:pet.id,k:'petfeed:'+slot.key});
 const row=(await a.get('inbox')).json.items.find(i=>i.arg===pet.id&&i.choices.some(([k])=>k==='fed'));
 assert.ok(row);
 const body={id:row.id,at:row.at,action:'fed'};
 assert.equal((await b.post('phone-action',body)).status,409);
 assert.equal((await a.post('phone-action',body)).status,200);
 assert.equal((await a.post('phone-action',body)).status,409);
 assert.equal((await b.get('data?kinds=pet')).json.pet[0].fed.length,1)
});
test('Cross-provider identity keeps distinct addresses and other branches',()=>{
 const p={name:'Café & Co.',lat:36.8,lon:-76.2,addr:'41 Park Road'};
 assert.ok(sameBranch(p,{...p,name:'Cafe and Co',lat:36.80004}));
 assert.ok(!sameBranch(p,{...p,addr:'43 Park Road'}));
 assert.ok(!sameBranch(p,{...p,lat:36.82}));
});
