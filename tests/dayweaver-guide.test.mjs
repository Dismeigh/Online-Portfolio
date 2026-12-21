import '../dist/dayweave/rest.js';
import '../dist/dayweave/match.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// The guide hands change requests ("delete…", "move…") to Companion.draft, so load the real one too.
const read=f=>readFileSync(new URL('../dist/dayweave/'+f,import.meta.url),'utf8');
const companion=read('companion.js'),from=companion.indexOf('const Companion=(()=>{'),to=companion.indexOf('\n})();',from)+6;
const source=companion.slice(from,to)+'\n'+read('guide.js');
function setup(){
  const ME={id:'a',name:'Sam'},PARTNER={id:'b',name:'Alex'};
  const D={meal:[],recipe:[],inv:[],gitem:[],plan:[],surprise:[],shift:[],event:[],task:[]};
  const env={DWMatch,confirmed:(d,id)=>DWMatch.confirmed(D.shift,id,d),Schedule25:{forPeople:who=>DWMatch.calendar(D,who)},ME,PARTNER,D,people:()=>[ME,PARTNER],todayIso:()=>'2026-12-19',weekStart:()=> '2026-12-14',
    isoAdd:(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10),
    RANGE:null,fmtDate:String,esc:String,ico:()=>'',Refine:{chip:()=>'',buffered:()=>[]},
    mealsOn:d=>D.meal.filter(m=>m.date===d),plansOn:d=>D.plan.filter(x=>x.date===d),
    shiftsOn:(d,id)=>D.shift.filter(x=>x.owner===id&&x.date===d),Daily:{blocks:()=>[]},sleepPlan:()=>null};
  env.DWRest=globalThis.DWRest; env.ACT={};
  return {D,...runInNewContext(source+'\nDayGuide',env)};
}

test('Shared days off require explicit records and respect flexible plans',()=>{
  const {D,query,examples}=setup();
  const date='2026-12-26';
  D.shift.push({owner:'a',date,status:'off'});
  assert.match(query(examples[0]).html,/No confirmed match/);
  D.shift.push({owner:'b',date,status:'pto'});
  assert.match(query(examples[0]).html,/Both off work/);
  D.plan.push({date,part:'anytime',status:'open'});
  assert.match(query(examples[0]).html,/No confirmed match/);
});
test('Recipe servings, pantry units and date follow-ups stay read-only',()=>{
  const {D,query,examples}=setup();
  D.meal.push({date:'2026-12-20',slot:'dinner',recipeId:'r',name:'Rice',servings:2});
  D.recipe.push({id:'r',servings:4,ingredients:[{name:'Rice',qty:4,unit:'cups'}]});
  D.inv.push({name:'rice',qty:1,unit:'cups'},{name:'rice',qty:3,unit:'bags'});
  const before=JSON.stringify(D),answer=query(examples[4]);
  assert.match(answer.html,/Need 1 cups/);
  assert.match(query('Tomorrow',answer.ctx).html,/Need 1 cups/);
  assert.match(query('Today',answer.ctx).html,/No matching meals/);
  assert.match(query('Delete dinner tomorrow',answer.ctx).html,/No matching personal entry|Choose an entry to review/, 'a delete only points to an editor; nothing is removed here');
  assert.equal(JSON.stringify(D),before);
});

