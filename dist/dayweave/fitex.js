'use strict';
// DayWeaver Fitness: the exercise library. Each entry: [name, nicknames ("|" between), muscles worked (first = main),
// kind (c = compound lift, i = isolation, b = bodyweight, k = cardio), MET (how hard it is, for calories burned)].
// find() matches what was typed or said ("db bench", "RDLs", "skull crushers", "inclin dumbell press") to one entry.
// Pure: no DOM or network, so tests/dayweaver-fitness.test.mjs runs it as is.
const FitEx=(()=>{
 const L=[
  // chest
  ['Bench press','barbell bench|bb bench|flat bench|bench|flat barbell bench press','Chest,Triceps,Shoulders','c',6],
  ['Incline bench press','incline barbell bench|incline bb bench|incline bench','Chest,Shoulders,Triceps','c',6],
  ['Decline bench press','decline bench|decline barbell bench','Chest,Triceps','c',6],
  ['Close-grip bench press','cgbp|close grip bench|close grip','Triceps,Chest','c',6],
  ['Dumbbell bench press','db bench|dumbbell bench|db press|flat dumbbell press|db flat press','Chest,Triceps,Shoulders','c',6],
  ['Dumbbell floor press','db floor press|floor press|dumbbell floor presses','Chest,Triceps,Shoulders','c',5],
  ['Close-grip dumbbell floor press','close grip db floor press|close grip floor press|close grip dumbbell floor press','Triceps,Chest','c',5],
  ['Incline dumbbell press','incline db press|incline db bench|incline dumbbell bench|incline press','Chest,Shoulders,Triceps','c',6],
  ['Decline dumbbell press','decline db press','Chest,Triceps','c',6],
  ['Machine chest press','chest press|seated chest press|hammer strength press','Chest,Triceps','c',5],
  ['Dumbbell fly','db fly|dumbbell flyes|flat fly|chest fly|db flyes','Chest','i',3.5],
  ['Incline dumbbell fly','incline fly|incline db fly','Chest,Shoulders','i',3.5],
  ['Cable fly','cable crossover|cable flyes|crossovers|cable chest fly','Chest','i',3.5],
  ['Pec deck','pec fly|machine fly|butterfly','Chest','i',3.5],
  ['Push-up','pushups|push ups|press ups|press-up','Chest,Triceps,Core','b',4],
  ['Close-grip push-up','close grip push ups|close grip pushups|close grip pushup|narrow push ups|diamond push ups|diamond pushups','Triceps,Chest,Core','b',4],
  ['Dip','dips|chest dip|parallel bar dip','Chest,Triceps,Shoulders','b',5],
  // back
  ['Deadlift','conventional deadlift|deads|dl|barbell deadlift','Back,Hamstrings,Glutes,Forearms','c',6],
  ['Sumo deadlift','sumo dl|sumo','Glutes,Quads,Back','c',6],
  ['Romanian deadlift','rdl|rdls|stiff leg deadlift|sldl|romanian','Hamstrings,Glutes,Back','c',6],
  ['Dumbbell Romanian deadlift','db rdl|dumbbell rdl','Hamstrings,Glutes','c',5],
  ['Trap bar deadlift','hex bar deadlift|trap bar|hex bar','Quads,Glutes,Back','c',6],
  ['Rack pull','rack pulls|block pull','Back,Glutes','c',6],
  ['Barbell row','bent over row|bb row|bent-over row|pendlay row|barbell bent over row','Back,Biceps','c',6],
  ['Dumbbell row','db row|one arm row|single arm row|one arm dumbbell row|kroc row','Back,Biceps','c',5],
  ['Bent-over dumbbell row','bent over dumbbell rows|bent over dumbbell row|bent over db row|db bent over row|dumbbell bent over row','Back,Biceps','c',5],
  ['Seated cable row','cable row|seated row|low row','Back,Biceps','c',5],
  ['T-bar row','tbar row|t bar row|landmine row','Back,Biceps','c',6],
  ['Chest-supported row','chest supported row|incline row|seal row|machine row','Back,Biceps','c',5],
  ['Pull-up','pullups|pull ups|wide grip pull up','Back,Biceps','b',8],
  ['Chin-up','chinups|chin ups|underhand pull up','Back,Biceps','b',8],
  ['Lat pulldown','pulldown|lat pull down|pull down|wide grip pulldown','Back,Biceps','c',5],
  ['Close-grip pulldown','v bar pulldown|close grip lat pulldown','Back,Biceps','c',5],
  ['Straight-arm pulldown','straight arm pulldown|pullover cable|lat prayer','Back','i',3.5],
  ['Dumbbell pullover','db pullover|pullover','Back,Chest','i',3.5],
  ['Back extension','hyperextension|hyperextensions|back extensions|roman chair','Back,Glutes,Hamstrings','i',3.5],
  ['Good morning','good mornings','Hamstrings,Back','c',5],
  ['Shrug','shrugs|barbell shrug|dumbbell shrug|db shrugs|trap shrug','Back','i',3.5],
  ['Face pull','face pulls|rope face pull','Shoulders,Back','i',3.5],
  ['Inverted row','body row|australian pull up','Back,Biceps','b',5],
  // shoulders
  ['Overhead press','ohp|military press|standing press|barbell overhead press|shoulder press barbell|strict press','Shoulders,Triceps','c',6],
  ['Seated dumbbell shoulder press','db shoulder press|dumbbell shoulder press|seated db press|dumbbell overhead press|db ohp','Shoulders,Triceps','c',5],
  ['Standing dumbbell shoulder press','standing dumbbell shoulder press|standing db shoulder press|standing dumbbell press|standing db press','Shoulders,Triceps,Core','c',5],
  ['Arnold press','arnold','Shoulders,Triceps','c',5],
  ['Machine shoulder press','shoulder press machine|shoulder press','Shoulders,Triceps','c',5],
  ['Push press','push presses','Shoulders,Triceps,Quads','c',6],
  ['Lateral raise','lateral raises|side raise|side raises|lat raise|lat raises|db lateral raise|side lateral','Shoulders','i',3.5],
  ['Cable lateral raise','cable lateral|cable side raise','Shoulders','i',3.5],
  ['Front raise','front raises|db front raise','Shoulders','i',3.5],
  ['Rear delt fly','rear delt|reverse fly|reverse flyes|rear delt raise|bent over fly|reverse pec deck','Shoulders,Back','i',3.5],
  ['Upright row','upright rows','Shoulders,Back','i',4],
  // arms
  ['Barbell curl','bb curl|barbell curls|standing curl|straight bar curl','Biceps,Forearms','i',3.5],
  ['EZ-bar curl','ez bar curl|ez curl|ezbar curl','Biceps,Forearms','i',3.5],
  ['Dumbbell curl','db curl|dumbbell curls|dumbbell bicep curls|dumbbell bicep curl|bicep curls|bicep curl|biceps curl|curls|alternating curl','Biceps,Forearms','i',3.5],
  ['Hammer curl','hammer curls|db hammer curl|rope hammer curl','Biceps,Forearms','i',3.5],
  ['Incline dumbbell curl','incline curl|incline db curl','Biceps','i',3.5],
  ['Preacher curl','preacher curls|scott curl|preacher','Biceps','i',3.5],
  ['Cable curl','cable curls|cable bicep curl','Biceps','i',3.5],
  ['Concentration curl','concentration curls','Biceps','i',3.5],
  ['Triceps pushdown','tricep pushdown|pushdown|pushdowns|rope pushdown|cable pushdown|tricep pressdown','Triceps','i',3.5],
  ['Overhead triceps extension','overhead tricep extension|overhead extension|french press|cable overhead extension|db overhead extension','Triceps','i',3.5],
  ['Skull crusher','skull crushers|skullcrusher|lying triceps extension|lying tricep extension|ez skull crusher','Triceps','i',3.5],
  ['Triceps kickback','tricep kickback|kickbacks|kickback','Triceps','i',3.5],
  ['Wrist curl','wrist curls|forearm curl','Forearms','i',3],
  ['Farmer’s carry','farmers carry|farmer carry|farmers walk|farmer walk','Forearms,Back,Core','c',6],
  ['Suitcase hold','dumbbell suitcase hold|suitcase holds|db suitcase hold','Core,Forearms','b',3],
  // legs
  ['Back squat','squat|squats|barbell squat|bb squat|high bar squat|low bar squat','Quads,Glutes,Hamstrings','c',6],
  ['Front squat','front squats','Quads,Glutes,Core','c',6],
  ['Goblet squat','goblet squats|kb squat|db squat','Quads,Glutes','c',5],
  ['Hack squat','hack squats|machine hack squat','Quads,Glutes','c',6],
  ['Leg press','leg presses|45 degree leg press|sled press','Quads,Glutes','c',5],
  ['Bulgarian split squat','bss|bulgarians|rear foot elevated split squat|split squat','Quads,Glutes','c',6],
  ['Walking lunge','lunges|lunge|walking lunges|db lunges|forward lunge','Quads,Glutes','c',6],
  ['Reverse lunge','reverse lunges|step back lunge','Quads,Glutes','c',6],
  ['Step-up','step ups|step up|box step up','Quads,Glutes','c',6],
  ['Leg extension','leg extensions|quad extension|knee extension','Quads','i',3.5],
  ['Lying leg curl','leg curl|leg curls|hamstring curl|lying hamstring curl','Hamstrings','i',3.5],
  ['Seated leg curl','seated hamstring curl','Hamstrings','i',3.5],
  ['Nordic curl','nordics|nordic hamstring curl','Hamstrings','b',5],
  ['Hip thrust','hip thrusts|barbell hip thrust','Glutes,Hamstrings','c',5],
  ['Glute bridge','glute bridges|weighted glute bridges|weighted glute bridge|dumbbell glute bridge|bridge|bridges','Glutes,Hamstrings','c',4],
  ['Cable kickback','glute kickback|cable glute kickback','Glutes','i',3.5],
  ['Hip abduction','abductor|abduction machine|hip abductor','Glutes','i',3],
  ['Hip adduction','adductor|adduction machine|hip adductor','Quads','i',3],
  ['Standing calf raise','calf raise|calf raises|calves|standing calves','Calves','i',3.5],
  ['Seated calf raise','seated calves|seated calf raises','Calves','i',3.5],
  ['Kettlebell swing','kb swing|swings|kettlebell swings|russian swing','Glutes,Hamstrings,Core','c',8],
  ['Power clean','clean|cleans|power cleans|hang clean','Back,Quads,Glutes,Shoulders','c',8],
  ['Box jump','box jumps','Quads,Glutes,Calves','b',8],
  // core
  ['Plank','planks|front plank','Core','b',3],
  ['Side plank','side planks','Core','b',3],
  ['Crunch','crunches|sit up|sit ups|situps','Core','b',3.8],
  ['Reverse crunch','reverse crunches','Core','b',3.8],
  ['Heel taps','heel tap|heel touches|alternating heel touches','Core','b',3],
  ['Bird dog','bird dogs','Core','b',2.5],
  ['Cable crunch','cable crunches|kneeling cable crunch','Core','i',3.8],
  ['Hanging leg raise','leg raises|hanging leg raises|hanging knee raise|knee raises|captains chair','Core','b',4],
  ['Ab wheel rollout','ab wheel|rollouts|ab rollout','Core','b',4],
  ['Russian twist','russian twists','Core','b',3.8],
  ['Pallof press','pallof','Core','i',3],
  ['Dead bug','dead bugs','Core','b',3],
  ['Mountain climber','mountain climbers','Core,Cardio','b',8],
  ['Burpee','burpees','Cardio,Chest,Quads','b',8],
  // cardio (log minutes)
  ['Running','run|jog|jogging|treadmill run|treadmill','Cardio','k',9.8],
  ['Walking','walk|treadmill walk|incline walk|brisk walk','Cardio','k',4.3],
  ['Cycling','bike|biking|stationary bike|spin|spinning|peloton','Cardio','k',7.5],
  ['Rowing','rower|row machine|erg|rowing machine|concept 2','Cardio,Back','k',7],
  ['Elliptical','cross trainer|elliptical trainer','Cardio','k',5],
  ['Stair climber','stairmaster|stair master|stairs|stepmill|stair stepper','Cardio,Glutes','k',9],
  ['Jump rope','skipping|skip rope|jumping rope','Cardio,Calves','k',11],
  ['Swimming','swim|laps','Cardio,Back,Shoulders','k',7],
  ['HIIT','intervals|interval training|sprints|circuit','Cardio','k',8],
  ['Basketball','hoops','Cardio','k',6.5],
  ['Hiking','hike','Cardio,Quads','k',6],
  ['Boxing','heavy bag|bag work|kickboxing|sparring','Cardio,Shoulders','k',7.8],
  ['Yoga','stretching|mobility|stretch','Core','k',2.5]
 ];
 const MUSCLES=['Chest','Back','Shoulders','Biceps','Triceps','Forearms','Quads','Hamstrings','Glutes','Calves','Core'];
 const WORD={db:'dumbbell',dumbell:'dumbbell',dumbells:'dumbbell',dbs:'dumbbell',bb:'barbell',kb:'kettlebell',ez:'ez',inc:'incline',dec:'decline',ext:'extension',exts:'extension',tri:'triceps',tricep:'triceps',bi:'biceps',bicep:'biceps',delt:'delt',delts:'delt',lat:'lat',lats:'lat',ham:'hamstring',hams:'hamstring',quad:'quad',quads:'quad',glute:'glute',glutes:'glute',ab:'ab',abs:'ab',sm:'smith',machine:'machine'};
 const sing=w=>w.length>3&&!/ss$/.test(w)?w.replace(/(?:(s|x|ch|sh)es|([^s])s)$/,'$1$2'):w;
 const norm=t=>String(t||'').toLowerCase().replace(/[’']/g,'').replace(/&/g,' and ').replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(Boolean).map(w=>WORD[w]||sing(w)).join(' ');
 const ITEMS=L.map(([name,alias,mus,kind,met])=>{const m=mus.split(',');return {name,muscles:m.filter(x=>x!=='Cardio'),cardio:kind==='k',kind,met,keys:[name,...alias.split('|')].map(norm)}});
 const INDEX=new Map();for(const it of ITEMS)for(const k of it.keys)if(!INDEX.has(k))INDEX.set(k,it);
 function lev(a,b){if(Math.abs(a.length-b.length)>3)return 9;const d=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[b.length]}
 // the library entry for what was typed or said, with how sure it is (1 = exact name or nickname)
 function find(text){
   const n=norm(text);if(!n)return null;
   const hit=INDEX.get(n);if(hit)return {...hit,score:1};
   const words=n.split(' ');let best=null;
   for(const it of ITEMS)for(const k of it.keys){
     const kw=k.split(' '),fix=w=>kw.some(x=>x===w||(w.length>4&&lev(w,x)<=1));
     const shared=words.filter(fix).length;if(!shared)continue;
     const score=shared/Math.max(words.length,kw.length)+(lev(n,k)<=Math.max(1,Math.floor(k.length/8))?0.3:0);
     if(!best||score>best.score)best={...it,score:Math.min(0.99,score)};
   }
   return best&&best.score>=0.6?best:null;
 }
 // calories burned: (MET − resting) × body weight (kg) × hours
 const burn=(met,kg,minutes)=>Math.max(0,(met-1)*kg*minutes/60);
 return {find,burn,norm,MUSCLES,names:ITEMS.map(x=>x.name),all:ITEMS};
})();
if(typeof module!=='undefined')module.exports=FitEx;
