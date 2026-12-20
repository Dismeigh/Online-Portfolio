const Living=(()=>{
  let together=false, lastBeat=0, currentTheme='', audio, gain, volume=20, sound=false;
  const read=k=>{try{return localStorage.getItem('dw-'+ME.id+'-'+k)}catch{return null}};
  const write=(k,v)=>{try{localStorage.setItem('dw-'+ME.id+'-'+k,v)}catch{}};
  const enabled=()=>!!(ME&&PARTNER&&read('heartbeat')==='on');
  function indicator(value){
    together=value;
    for(const el of document.querySelectorAll('.little-heart')){
      el.classList.toggle('both',value);
      el.title=value?'Both here now':'Little things';
      el.setAttribute('aria-label',el.title);
    }
    const label=$('#presenceLabel');
    if(label)label.textContent=value?'Both here now':'Shared heartbeat';
  }
  async function beat(){
    if(document.hidden||!enabled()||document.body.classList.contains('gated')||!navigator.onLine)return indicator(false);
    const owner=ME, stamp=lastBeat=Date.now();
    try{
      const r=await api('presence',{active:true});
      if(ME===owner&&stamp===lastBeat)indicator(enabled()&&!document.hidden&&!!r.together);
    }catch{indicator(false)}
  }
  const heart=()=>'<span class="little-heart'+(together&&enabled()?' both':'')+'" role="img" aria-label="'+(together&&enabled()?'Both here now':'Little things')+'">♥</span>';
  function season(){
    const m=Number(todayIso().slice(5,7)), south=homeNear()?.lat<0;
    return ['winter','spring','summer','autumn'][Math.floor((m%12)/3+(south?2:0))%4];
  }
  // Synodic month since the January 2000 new moon. Draw the illuminated limb.
  function moon(){
    const cycle=((Date.now()-Date.UTC(2000,0,6,18,14))/86400000/29.530588853%1+1)%1;
    const angle=cycle*Math.PI*2, pct=Math.round(50*(1-Math.cos(angle)));
    const label=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'][Math.round(cycle*8)%8];
    const flip=(cycle>.5)!==(homeNear()?.lat<0);
    const path='M12 2 A10 10 0 0 1 12 22 A'+Math.abs(10*Math.cos(angle))+' 10 0 0 '+(Math.cos(angle)<0?1:0)+' 12 2';
    return {label,pct,icon:'<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#243353" stroke="#c4d3e4"/><path fill="#fff5d7" transform="'+(flip?'translate(24 0) scale(-1 1)':'')+'" d="'+path+'"/></svg>'};
  }
  function weather(){
    const {iso,hour}=dayParts();
    if(!HH?.near||!WXD||HH.near!==skyArea)return '';
    const c=WXD.days?.[iso]?.hours?.[hour]?.code;
    return c==null?'':c>=95?'storm':c>=85||c>=71&&c<=77?'snow':c>=51?'rain':c>=45?'fog':c>=2?'cloud':'clear';
  }
  function atmosphere(){
    if(!ME||!HH)return;
    const root=document.documentElement;
    DWPlus.light();
    const local=weather();
    const theme=root.dataset.theme;
    root.dataset.weather=['library','reef','orbit','cafe'].includes(theme)||local==='snow'&&!ThemeGallery.snowy(theme)?'':local;
    const world=$('.dw-world:not(.leaving)');
    if(world&&!world.querySelector('.weather-layer'))world.insertAdjacentHTML('beforeend','<div class="weather-layer"></div>');
  }
  function sky(k,w,theme){
    atmosphere();
    const m=moon();
    return `<button class="moon-info" data-act="skyInfo" aria-label="${m.label}, ${m.pct}% illuminated. Sky details">${m.icon}</button>
      <i aria-hidden="true" class="season-veil"></i><i class="season-detail" aria-hidden="true"></i>${k===3&&w<2?'<i class="rare-star"></i>':''}${w===5?'<i class="far-storm"></i>':''}`;
  }
  function skyInfo(){
    const m=moon(), area=homeNear(), wx=weather();
    openSheet(`<h2>Today’s sky</h2><div class="glass card"><div class="row">${m.icon}<b>${m.label}</b></div><p class="small">About ${m.pct}% illuminated</p>
      <b style="text-transform:capitalize">${season()}</b><p class="small">${wx?esc((area?.name||'Home')+' · '+({cloud:'Cloudy',clear:'Clear',rain:'Rain',snow:'Snow',storm:'Thunderstorms',fog:'Fog'})[wx]):area?'Local forecast currently unavailable.':'Set your home area in Household to bring local weather into your theme.'}</p></div>
      <button class="btn ghost" data-act="sheet" data-arg="appearance">Appearance & sound</button>`);
  }
  const nowMin=()=>restNow()%1440;
  function hello(){
    const a=annivInfo();
    if(a?.days===0&&a.nth>0)return 'Happy anniversary';
    return dayParts().hour<5?'Good morning':greeting();
  }
  function brief(){
    const day=todayIso(), now=nowMin(), a=annivInfo(), parts=[];
    const work=shiftsOn(day,ME.id);
    const start=work.filter(s=>s.status==='scheduled'&&s.start).map(s=>tmin(s.start)-now).filter(n=>n>0).sort((a,b)=>a-b)[0];
    if(a?.days===0&&a.nth>0)parts.push(a.together+' together today.');
    else if(a?.days>0&&a.days<=7)parts.push('Your anniversary is '+(a.days===1?'tomorrow':'in '+a.days+' days')+'.');
    if(start&&start<=180)parts.push('Work starts in '+restDuration(start)+'.');
    else if(!start&&work.some(s=>OFF_KINDS.includes(s.status))&&!work.some(s=>WORKS.includes(s.status)))parts.push('You’re off today.');
    const date=dateEvents().filter(e=>e.date>=day&&e.date<=isoAdd(day,1)&&(e.date!==day||!e.end||tmin(e.end)>now)).sort((a,b)=>a.date.localeCompare(b.date))[0];
    if(date)parts.push((date.date===day?'Today':'Tomorrow')+' · '+date.title+(date.start&&!date.allDay?' at '+tfmt(tmin(date.start)):'')+'.');
    const o=ourTime(day), windows=o.kind==='allday'?[[420,1380]]:o.windows||[];
    const free=windows.find(([a,b])=>b-Math.max(now,a)>=30);
    if(free)parts.push('You’re both free '+(free[0]<=now?'until '+restClock(free[1]):'from '+restClock(free[0])+' to '+restClock(free[1]))+'.');
    const dinner=mealsOn(day).find(m=>m.slot==='dinner'&&m.name);
    if(dinner&&now<1260)parts.push('Dinner is planned · '+dinner.name+'.');
    const done=D.task.filter(t=>t.history?.some(h=>h.by===ME.id&&h.day===day)).length;
    if(done)parts.unshift('You finished '+done+(done===1?' chore':' chores')+' today.');
    return parts.slice(0,3).join(' ')||(PARTNER?'Leave '+PARTNER.name+' a little something for later.':'What would you like to plan today?');
  }
  function strip(){
    return `<button id="littleBrief" data-act="little" class="glass little-row">${heart()}<span>${esc(brief())}</span><span aria-hidden="true">›</span></button>`;
  }
  function update(){
    atmosphere();
    const el=$('#littleBrief span:nth-child(2)');
    if(el)el.textContent=brief();
  }
  function tile(){
    return `<button class="glass little-row" data-act="little">${heart()}<span><strong>Little things</strong><br>Hugs, surprise notes & our love jar</span>›</button>`;
  }
  const memories=()=>D.memory.filter(m=>m.date<todayIso());
  function pick(list){
    const n=Math.floor(Date.parse(todayIso())/86400000);
    return list[Math.floor((Math.sin(n*1337)+1)*.5*list.length)%list.length];
  }
  function little(){
    SHEET_LIVE=null;
    const a=annivInfo(), m=pick(memories()), partner=PARTNER?.name;
    openSheet(`<h2>Little things</h2>
      ${a&&partner?`<button class="glass card little-date" data-act="openCountdowns"><strong>${esc(ME.name)} & ${esc(partner||'you')}</strong><b>${a.days===0?'Today!':a.days+' day'+(a.days===1?'':'s')}</b>${a.nth>0?'Our '+ord(a.nth)+' anniversary':'Our special day'} · ${esc(longDate(a.next))}</button>`:'<button class="btn ghost" data-act="sheet" data-arg="household">Set our anniversary</button>'}
      ${partner?`<div class="btns"><button class="btn" data-act="sendHug">Send a hug</button><button class="btn ghost" data-act="timedLove">Surprise note</button></div>`:'<p>Invite your partner to exchange hugs and notes.</p>'}
      <button class="glass little-row" data-act="loveJar">${heart()}<span><strong>Our love jar</strong><br>${D.love.length||"No"} ${D.love.length===1?"note":"notes"} · Add one or draw one</span>›</button>
      ${handoffCard()}
      ${m?`<div class="spread"><h3>Remember this?</h3><button class="chip" data-act="shuffleLove">Shuffle</button></div><div id="loveMemory">${memoryCard(m)}</div>`:'<button class="btn ghost" data-act="memoryNew">Save a memory</button>'}
      ${partner?`<label class="dw-opt"><span id="presenceLabel">${together?'Both here now':'Shared heartbeat'}</span><input type="checkbox" data-act="beatToggle" ${enabled()?'checked':''}></label><p class="small dim">Let ${esc(partner)} see when you have DayWeaver open on this device. The heart pulses when you both opt in and are here.</p>`:''}`);
  }
  function jar(id){
    SHEET_LIVE=null;
    const note=D.love.find(x=>x.id===id)||pick(D.love);
    openSheet(`<h2>Our love jar</h2><div class="glass card little-date" id="jarNote" data-id="${esc(note?.id||'')}">
    ${note?`<p>“${esc(note.body)}”</p><strong>♥ ${esc(nameOf(note.owner))}</strong>`:'What’s one small thing you love about each other?'}</div>
    ${note?`<div class="btns"><button class="btn ghost" data-act="drawLove" ${D.love.length<2?'disabled':''}>Draw another</button>${note.owner===ME.id?`<button class="chip" data-act="dropLove" data-arg="${esc(note.id)}">Remove mine</button>`:''}</div>`:''}
    <form data-act="addLove"><div class="field"><label for="loveBody">I love how you…</label><textarea class="input" id="loveBody" required maxlength="400" rows="3" placeholder="Always save me the last bite."></textarea></div><button class="btn">Add to our jar</button></form><p class="dim small">You can both read these notes.</p>`);
  }

  function hug(){
    document.querySelector('.hug-wrap')?.remove();
    const box=document.createElement('div');
    box.className='hug-wrap';box.setAttribute('aria-hidden','true');
    box.innerHTML='<i>♥</i><i>♥</i><b>♡</b>';
    document.body.appendChild(box);setTimeout(()=>box.remove(),1900);
  }
  async function sendHug(back=false){
    const owner=ME;
    try{
      await api('pulse',{hug:true,back});
      if(owner!==ME)return;
      hug();toast(back?'Hugged back ♥':'Hug sent ♥');
    }catch(e){toast(e.message)}
  }
  let lastHug;
  function received(p){
    if(lastHug===p.id)return;
    lastHug=p.id;hug();
    snack(p.title,p.arg==='back'?null:()=>{api('inbox-act',{id:p.id}).catch(()=>{});sendHug(true)});
    if($('#snack button'))$('#snack button').textContent='Hug back';
  }
  // A loop of filtered noise with slow modulation, synthesized locally.
  function stop(){
    if(audio)audio.close().catch(()=>{});
    audio=gain=null;sound=false;
    const input=$('#ambientOn');if(input)input.checked=false;
  }
  function theme(id){
    if(currentTheme===id)return;
    currentTheme=id;
    if(sound)start();
  }
  function start(){
    stop();
    try{
      const ctx=audio=new (window.AudioContext||window.webkitAudioContext)();
      const [cut,period,depth]=({shrine:[2450,12,.12],reef:[290,9,.28],autumn:[780,6,.3],hawaii:[1050,7,.5],rooftop:[520,13,.2],meadow:[920,8,.34],library:[410,11,.18],train:[600,1.4,.15],coast:[650,8,.47],sakura:[1200,6,.21],aurora:[380,13,.31],cabin:[850,4,.12],tokyo:[2600,11,.08],starfall:[480,17,.29]})[currentTheme]||[700,9,.28];
      const src=ctx.createBufferSource(), buffer=ctx.createBuffer(1,ctx.sampleRate*8,ctx.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.6;
      if(currentTheme==='cabin')for(let j=0;j<48;j++){
        const at=Math.floor(Math.random()*(data.length-1000));
        for(let i=0;i<1000;i++)data[at+i]+=Math.exp(-i/150)*(Math.random()-.5)*1.7;
      }
      src.buffer=buffer;src.loop=true;
      const filter=ctx.createBiquadFilter(), swell=ctx.createGain(), osc=ctx.createOscillator(), amp=ctx.createGain();
      filter.frequency.value=cut;swell.gain.value=.6;osc.frequency.value=1/period;amp.gain.value=depth;
      osc.connect(amp).connect(swell.gain);osc.start();
      gain=ctx.createGain();gain.gain.value=0;gain.gain.linearRampToValueAtTime(volume/100,ctx.currentTime+.6);
      src.connect(filter).connect(swell).connect(gain).connect(ctx.destination);src.start();sound=true;
      ctx.resume().catch(()=>{if(ctx===audio)stop()});
      if($('#ambientOn'))$('#ambientOn').checked=true;
    }catch{stop();toast('Ambient sound is unavailable on this device.')}
  }
  function soundControls(){
    if(!audio)volume=Math.max(0,Math.min(100,Number(read('volume')??20)||0));
    return `<label class="dw-opt">Ambient sound · this session<input id="ambientOn" type="checkbox" data-act="soundToggle" ${sound?'checked':''}></label>
    <label class="dw-slider">Sound volume<output>${volume}%</output><input type="range" data-act="soundVolume" min="0" max="100" value="${volume}"></label>`;
  }
  // A sealed surprise has no client-side record until its release time.
  async function refreshNotes(){
    if(!ME||!PARTNER||document.hidden||document.body.classList.contains('gated')||!navigator.onLine||OUT.length)return;
    const owner=ME, previous=D.handoff;
    try{
      const r=await api('data?kinds=handoff');
      if(owner!==ME||D.handoff!==previous||!r.handoff||OUT.length)return;
      if(r.handoff.some(n=>n.to===ME.id&&!n.locked&&!previous.some(old=>old.id===n.id&&!old.locked))){
        D.handoff=r.handoff;saveSnap();
        if(VIEW==='home'&&!DWLook.editing)refresh();
        if($('#presenceLabel')&&$('#sheet').classList.contains('on'))little();
      }
    }catch{}
  }
  function install(){
    Object.assign(ACT,{
      little,skyInfo,loveJar:()=>jar(),sendHug:()=>sendHug(),
      receiveHug:el=>{hug();openSheet('<h2>A hug from '+esc(PARTNER?.name||'your partner')+'</h2>'+(el.dataset.arg==='back'?'<p>They hugged you back ♥</p>':'<button class="btn" data-act="returnHug">Hug back</button>'))},
      returnHug:()=>{closeSheet();sendHug(true)},
      timedLove:()=>{ACT.handoffNew();if($('#hoS')){$('#hoS').checked=true;$('[name="hoW"][value="custom"]').checked=true;$('#sheetBody h2').textContent='A surprise for '+PARTNER.name;}},
      shuffleLove:()=>{
        const list=memories().filter(x=>x.id!==$('#loveMemory button')?.dataset.arg);
        if(list.length)$('#loveMemory').innerHTML=memoryCard(list[Math.floor(Math.random()*list.length)]);
        else toast('Save another memory to shuffle.');
      },
      addLove:async(el,e)=>{
        e.preventDefault();const body=$('#loveBody').value.trim();
        if(!body)return toast('Write your note first');
        el.querySelector('button').disabled=true;
        const r=await save('love',{body});
        el.querySelector('button').disabled=false;
        if(r&&el.isConnected&&$('#sheet').classList.contains('on')){jar(r.id);DWLook.finish()}
      },
      drawLove:()=>{
        const list=D.love.filter(x=>x.id!==$('#jarNote').dataset.id), draft=$('#loveBody').value;
        jar(list[Math.floor(Math.random()*list.length)]?.id);$('#loveBody').value=draft;
      },
      dropLove:async el=>{if(confirm('Remove your note from the shared jar?')&&await remove('love',el.dataset.arg))jar()},
      beatToggle:el=>{
        write('heartbeat',el.checked?'on':'off');
        if(el.checked)beat();else{indicator(false);api('presence',{active:false}).catch(()=>{})}
      },
      soundToggle:el=>el.checked?start():stop(),
      soundVolume:el=>{volume=Number(el.value);write('volume',volume);el.previousElementSibling.textContent=volume+'%';if(gain)gain.gain.setTargetAtTime(volume/100,audio.currentTime,.03)}
    });
    setInterval(beat,20000);
    setInterval(refreshNotes,60000);
    setInterval(()=>{if(ME&&!document.hidden&&!document.body.classList.contains('gated'))atmosphere()},60000);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){indicator(false);if(audio)audio.suspend().catch(stop)}
      else{beat();refreshNotes();if(audio)audio.resume().catch(stop)}
    });
    window.addEventListener('pagehide',stop);
  }
  return {install,strip,sky,hello,update,tile,theme,soundControls,received,stop,pick,memories,beat};
})();

