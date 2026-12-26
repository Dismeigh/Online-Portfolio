// Only publicBallot may leave the server. Eligibility is computed against a fixed household roster.
const points={love:3,yes:2,maybe:1,no:0};
export function setupBallot(options,people,now=Date.now()){
 const mins=[5,15,30,60].includes(options.minutes)?options.minutes:0;
 return {people,mode:options.mode==='quick'?'quick':'best',rule:['majority','ranked'].includes(options.rule)?options.rule:'all',
 anonymous:options.anonymous===true,deadline:mins?now+60000*mins:0,finals:[],votes:{},ties:[],revision:1};
}
export function ballotState(d,now=Date.now()){
 const a=d.ballot,guests=Object.keys(d.guests||{}),ids=a.people.concat(guests);
 const cards=d.deck.filter(p=>!guests.length||!p.mine);
 const sw=u=>(a.people.includes(u)?d.swipes:d.gsw)?.[u]||{};
 const counts=ids.map(u=>cards.filter(p=>sw(u)[p.id]).length);
 const expired=!!a.deadline&&now>=a.deadline;
 const complete=!(d.loadingUntil>now)&&counts.every(n=>n===cards.length);
 return {ids,cards,sw,counts,expired,complete};
}
export function publicBallot(d,who){
 const a=d.ballot,{ids,cards,counts,complete,expired}=ballotState(d);
 return {loading:d.loadingUntil>Date.now(),incomplete:!!d.incomplete||!!d.loadingUntil&&d.loadingUntil<=Date.now(),mode:a.mode,rule:a.rule,anonymous:a.anonymous,deadline:a.deadline,expired,complete,
   people:ids.length,total:cards.length,finished:counts.filter(n=>n===cards.length).length,
   progress:counts.reduce((s,n)=>s+n,0),finals:a.finals,finalCount:Object.keys(a.votes).length,
   voted:!!a.votes[who],ties:a.ties,revision:a.revision,host:who===d.by,reason:a.reason||''};
}
function finish(d,id,reason,now){
 d.match=id;d.matchedAt=now;d.ballot.reason=reason;
}
function shortlist(d,partial,now){
 const a=d.ballot,{ids,cards,sw}=ballotState(d,now);
 const majority=a.rule==='majority'&&ids.length>=3;
 const ranked=[];
 for(const p of cards){
   const v=ids.map(u=>sw(u)[p.id]).filter(Boolean);
   if(v.length<(partial?Math.min(ids.length,2):ids.length))continue;
   const yes=v.filter(x=>points[x]>=2).length;
   if(majority?yes<=ids.length/2:v.includes('no')||!yes)continue;
   ranked.push({id:p.id,score:v.reduce((n,x)=>n+points[x],0)/v.length,yes});
 }
 ranked.sort((x,y)=>y.score-x.score||y.yes-x.yes);
 if(a.mode==='quick'){
   const win=ranked.find(x=>majority?x.yes>ids.length/2:x.yes===ids.length);
   if(win)finish(d,win.id,'Quick Match',now);
 }else if(ranked.length){
   a.finals=ranked.slice(0,3).map(x=>x.id);a.revision++;
 }
}
export function finishLoading(d,now=Date.now()){
 delete d.loadingUntil;
 const a=d.ballot;
 if(!d.match&&!a.finals.length&&a.mode!=='quick'&&ballotState(d,now).complete){
   shortlist(d,false,now);
   if(a.finals.length&&a.deadline)a.deadline=Math.max(a.deadline,now+300000);
 }
}
export function vote(d,who,b,now=Date.now()){
 if(d.loadingUntil>now&&b.action==='close')return 'Still finding more places.';
 if(d.loadingUntil&&d.loadingUntil<=now){delete d.loadingUntil;d.incomplete=true}
 const a=d.ballot,{ids,cards,sw,expired}=ballotState(d,now);
 if(!ids.includes(who))return 'Join this round first.';
 if(d.match)return 'This round has ended.';
 if(b.revision!==a.revision)return 'The round changed. Review the current choices.';
 const host=who===d.by;
 if(b.action==='resolve'){
   if(!host||!a.ties.length||!['spin','weaver'].includes(b.value))return 'There is no tie to resolve.';
   const spin=b.value==='spin';
   finish(d,spin?a.ties[Math.floor(Math.random()*a.ties.length)]:a.ties[0],spin?'Tie wheel':'Weaver · highest initial score among tied picks',now);
   return;
 }
 if(b.action==='extend'){
   if(!host||!expired)return 'Only the host can extend an expired timer.';
   a.deadline=now+15*60000;return;
 }
 if(a.ties.length)return 'The host can settle this tie.';
 if(b.action==='close'){
   if(!host||!expired)return 'Only the host can close voting at the deadline.';
   if(!a.finals.length){shortlist(d,true,now);if(!a.finals.length&&!d.match)return 'No overlap yet. Extend voting or start over.';a.deadline=now+5*60000;return}
   if(Object.keys(a.votes).length<Math.min(2,ids.length))return 'Extend the timer to collect more votes.';
 }else if(expired)return 'The host can extend the timer or count submitted votes.';
 else if(a.finals.length){
   const order=b.order;
   if(b.action!=='final'||!Array.isArray(order)||order.length!==(a.rule==='ranked'?a.finals.length:1)||new Set(order).size!==order.length||!order.every(x=>a.finals.includes(x)))return 'Choose from the finalists.';
   a.votes[who]=order;
   if(!ids.every(u=>a.votes[u]))return;
 }else{
   if(!cards.some(p=>p.id===b.place))return 'Choose a restaurant in this round.';
   const box=a.people.includes(who)?d.swipes:(d.gsw??={});
   const mine=box[who]??={};
   if(b.action==='undo'){if(!mine[b.place])return 'That vote is already cleared.';delete mine[b.place];return}
   if(!Object.hasOwn(points,b.value)||typeof b.value!=='string')return 'Choose a valid vote.';
   mine[b.place]=b.value;
   if(a.mode==='quick'){
     const yes=ids.filter(u=>points[sw(u)[b.place]]>=2).length;
     if(yes===ids.length||(a.rule==='majority'&&ids.length>2&&yes>ids.length/2))finish(d,b.place,'Quick Match',now);
   }else if(ballotState(d,now).complete){
     shortlist(d,false,now);if(a.finals.length&&a.deadline)a.deadline=Math.max(a.deadline,now+5*60000);
   }
   return;
 }
 const tally=a.finals.map(id=>({id,score:Object.values(a.votes).reduce((sum,order)=>sum+(order.includes(id)?order.length-order.indexOf(id):0),0)}));
 const high=Math.max(...tally.map(t=>t.score));
 const tied=tally.filter(t=>t.score===high).map(t=>t.id);
 if(tied.length===1)finish(d,tied[0],a.rule==='ranked'?'Ranked vote':'Final vote',now);
 else a.ties=tied;
}

