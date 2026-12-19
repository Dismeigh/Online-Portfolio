// Scheduled only. No household data or Cloudflare API credentials are needed here.
export default {
  async scheduled() {
    for(let i=0;i<2;i++){
      try{
        const r=await fetch('https://www.denizen-dismeigh.com/api/dw/tick',{
          cache:'no-store',signal:AbortSignal.timeout(18000)
        });
        if(r.ok&&(await r.json()).ok)return;
        throw Error('Clock returned '+r.status);
      }catch(error){if(i)throw error}
    }
  }
}
