// Paired screenshots in an isolated origin with synthetic data only.
const fs=require('node:fs'),path=require('node:path'),{PNG}=require('pngjs');
const engine=process.env.ENGINE||'chromium',pw=require('playwright');
const dir='visual-output/'+engine;
fs.mkdirSync(dir,{recursive:true});
const failures=[],results=[];
async function pageFor(browser,base,width,height){
 const page=await browser.newPage({viewport:{width,height},timezoneId:'America/New_York',reducedMotion:'reduce',serviceWorkers:'block'});
 page.on('pageerror',e=>failures.push(e.message));
 await page.clock.setFixedTime(new Date('2026-12-19T22:00:00Z'));
 await page.route('**/*',async r=>{
   const u=new URL(r.request().url()),p=path.join(base,u.pathname);
   if(u.origin==='https://visual.invalid'&&u.pathname.startsWith('/dayweave/')&&fs.existsSync(p)&&fs.statSync(p).isFile())return r.fulfill({path:p});
   return r.fulfill({status:401,json:{}});
 });
 await page.goto('https://visual.invalid/dayweave/index.html');
 await page.waitForSelector('.release-login',{timeout:8000});
 await page.addStyleTag({content:'*{transition:none!important;animation:none!important;caret-color:transparent!important}'});
 await page.evaluate(()=>{
   ME={name:'Avery',id:'a',prefs:{}};PARTNER={name:'Robin',id:'b',workColor:'#edabce',prefs:{}};
   HH={name:'Home',tz:'America/New_York'};document.body.classList.remove('gated');$('#dock').hidden=false;
 });
 return page;
}
async function shot(page,theme,mode,full,large,screen){
 const issues=await page.evaluate(async({theme,mode,full,large,screen})=>{
   const date=todayIso();
   ME.prefs={theme,mode,reduceMotion:true,workColor:'#70caff'};
   D.shift=full?[{id:'1',date,owner:'a',status:'scheduled',start:'03:00',end:'11:00'},{id:'2',date,owner:'b',status:'scheduled',start:'08:00',end:'16:00'}]:[];
   D.event=full?Array.from({length:7},(_,i)=>({id:'e'+i,date,owner:'a',title:'Shared plan '+i,category:'shared',start:(10+i)+':00',end:(10+i)+':45'})):[];
   D.meal=full?[{id:'m',date,slot:'dinner',name:'Homemade pasta with spinach and tomatoes'}]:[];
   applyLook();CALV='timeline';show(screen);
   for(const n of document.querySelectorAll('#root *,#dock *'))if(large)n.style.fontSize=parseFloat(getComputedStyle(n).fontSize)*1.22+'px';
   await Promise.all([...document.querySelectorAll('#root img')].map(i=>i.decode().catch(()=>{})));
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const issues=[];
   if(document.documentElement.scrollWidth>innerWidth+1)issues.push('Horizontal overflow');
   const dock=[...document.querySelectorAll('#dock button')].map(n=>n.getBoundingClientRect());
   if(dock.some((r,i)=>i&&r.left<dock[i-1].right-1))issues.push('Dock targets overlap');
   if([...document.querySelectorAll('#root h1,#root h2,#dock button')].some(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3&&getComputedStyle(n).textOverflow!=='ellipsis'))issues.push('Clipped heading or navigation');
   return issues;
 },{theme,mode,full,large,screen});
 return {issues,buf:await page.screenshot({animations:'disabled'})};
}
(async()=>{
 const browser=await pw[engine].launch({executablePath:process.env.BROWSER_PATH||undefined});
 try{
 const themes=process.env.SMOKE?['coast','shrine']:fs.readdirSync('dist/dayweave/scenes').filter(n=>n.endsWith('.webp')).map(n=>n.slice(0,-5)).concat(['slate','evening','woven']);
 for(const [w,h] of [[360,800],[430,932]]){
   const now=await pageFor(browser,'dist',w,h),before=await pageFor(browser,process.argv[2],w,h);
   for(const theme of themes)for(const mode of ['dark','light'])for(const full of [false,true]){
     const large=mode==='light'?full:!full;
     const name=[w,theme,mode,full?'busy':'empty',large?'large':'normal'].join('-');
     const [a,b]=await Promise.all([before,now].map(p=>shot(p,theme,mode,full,large,'home')));
     const [old,next]=[a,b].map(x=>PNG.sync.read(x.buf)),diff=new PNG({width:w,height:h});
     const pixelmatch=require('pixelmatch').default||require('pixelmatch');
     const change=pixelmatch(old.data,next.data,diff.data,w,h,{threshold:.18})/(w*h);
     results.push({name,change,issues:b.issues});
     for(const issue of b.issues)if(!a.issues.includes(issue))failures.push(name+' '+issue);
     if(change>.008||b.issues.length){
       for(const [key,buf] of [['previous',a.buf],['current',b.buf],['diff',PNG.sync.write(diff)]])fs.writeFileSync(dir+'/'+name+'-'+key+'.png',buf);
     }
   }
   for(const p of [before,now])await p.close();
 }
 }finally{await browser.close();fs.writeFileSync(dir+'/results.json',JSON.stringify({results,failures},null,2))}
 console.log(results.length+' comparisons · '+results.filter(r=>r.change>.008).length+' changed views for review');
 if(failures.length)throw Error([...new Set(failures)].slice(0,12).join('\n'));
})().catch(e=>{console.error(e);process.exitCode=1});

