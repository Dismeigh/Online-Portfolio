// Loaded before the application. A recovery never alters private data or queued operations.
(()=>{
 const sw=navigator.serviceWorker,build=Number(document.currentScript.dataset.build);
 let done=false,failed=false;
 const here=new URL(location.href);
 const registration=sw?.register('/dayweave/sw.js',{scope:'/dayweave/'}).catch(()=>null);
 async function recover(){
   if(done||failed)return;
   failed=true;
   if(sw&&!here.searchParams.has('dwRestore')){
     try{
       await registration;
       await Promise.race([sw.ready,new Promise(resolve=>setTimeout(resolve,4000))]);
       const answer=await new Promise(resolve=>{
         const channel=new MessageChannel();
         channel.port1.onmessage=e=>resolve(e.data);
         sw.controller?.postMessage({type:'dw-restore',build},[channel.port2]);
         setTimeout(()=>resolve(false),2200);
       });
       if(answer){here.searchParams.set('dwRestore',answer);location.replace(here);return}
     }catch{}
   }
   const gate=document.createElement('main'),b=document.createElement('button');
   gate.className='glass card';gate.textContent='DayWeaver couldn’t start. Saved changes are still on this device. ';
   b.textContent='Try again';b.className='btn';b.onclick=()=>{here.searchParams.delete('dwRestore');location.replace(here)};
   gate.append(b);document.body?.replaceChildren(gate);
 }
 window.dwBoot={fail:recover,ready(){
   if(failed)return;done=true;
   sw?.controller?.postMessage({type:'dw-ready',build});
 }};
 addEventListener('error',e=>{
   const asset=e.target?.tagName==='SCRIPT'?e.target.src:e.target?.rel==='stylesheet'?e.target.href:e.filename;
   if(asset?.startsWith(location.origin+'/dayweave/'))recover();
 },true);
 addEventListener('load',()=>{if(!window.dwStarting)recover()},{once:true});
})();
