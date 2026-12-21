'use strict';
// DayWeaver Fitness: a barcode reader for the live camera (EAN-13, UPC-A, EAN-8 and the short UPC-E codes on cans).
// iPhone's browser has no built-in barcode reader, so this reads the bars itself: it takes lines of brightness across
// the picture, turns them into bar and gap widths, and matches those against the barcode alphabet, keeping only reads
// whose check digit adds up. Pure: decode functions take numbers, so tests run them on made-up barcodes.
const FitScan=(()=>{
 const L=['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112'].map(s=>[...s].map(Number));
 const G=L.map(w=>[...w].reverse());
 const FIRST=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 const UPCE=['GGGLLL','GGLGLL','GGLLGL','GGLLLG','GLGGLL','GLLGGL','GLLLGG','GLGLGL','GLGLLG','GLLGLG'];  // number system 0
 const sumCheck=d=>{const s=[...d].reverse().reduce((a,c,i)=>a+Number(c)*(i%2?1:3),0);return (10-s%10)%10};
 const valid=code=>sumCheck(code.slice(0,-1))===Number(code.at(-1));
 // the digit whose widths best fit these 4 runs; table = [L] or [L,G]. barsAt = which runs are dark (1,3 left; 0,2 right).
 // Matching uses edge-to-edge distances (bar+gap pairs), which stay right when blur or lighting fattens or thins the
 // bars, and the dark width only to tell 1 from 7 and 2 from 8, which share those distances.
 function digit(runs,tables,barsAt=[1,3]){
   const t=runs.reduce((a,b)=>a+b,0),u=t/7,e1=(runs[0]+runs[1])/u,e2=(runs[1]+runs[2])/u,bars=(runs[barsAt[0]]+runs[barsAt[1]])/u;
   let best=null;
   tables.forEach((tab,k)=>tab.forEach((p,d)=>{const pe1=p[0]+p[1],pe2=p[1]+p[2],pb=p[barsAt[0]]+p[barsAt[1]],e=Math.abs(e1-pe1)+Math.abs(e2-pe2)+0.35*Math.abs(bars-pb);if(!best||e<best.e)best={d,k,e}}));
   return best&&best.e<1.5?best:null;
 }
 const guard=(runs,unit,n)=>runs.slice(0,n).every(r=>r>unit*0.4&&r<unit*1.9);
 // the light gap after the last bar must be wide (a quiet zone), or this is part of a longer barcode
 const quiet=(runs,j,unit)=>j>=runs.length||runs[j]>unit*4;
 // try one barcode starting at runs[i] (a dark bar)
 function at(runs,i){
   const out=[];
   // EAN-13 / UPC-A: 3 + 24 + 5 + 24 + 3 runs over 95 modules
   if(i+59<=runs.length){
     const seg=runs.slice(i,i+59),unit=seg.reduce((a,b)=>a+b,0)/95;
     if(guard(seg,unit,3)&&guard(seg.slice(27),unit,5)&&guard(seg.slice(56),unit,3)&&quiet(runs,i+59,unit)){
       let par='',left='',right='',ok=true;
       for(let k=0;k<6&&ok;k++){const d=digit(seg.slice(3+k*4,7+k*4),[L,G]);if(!d)ok=false;else{left+=d.d;par+=d.k?'G':'L'}}
       for(let k=0;k<6&&ok;k++){const d=digit(seg.slice(32+k*4,36+k*4),[L],[0,2]);if(!d)ok=false;else right+=d.d}
       const f=FIRST.indexOf(par);
       if(ok&&f>=0){const code=f+left+right;if(valid(code))out.push(code[0]==='0'?code.slice(1):code)}
     }
   }
   // EAN-8: 3 + 16 + 5 + 16 + 3 runs over 67 modules
   if(i+43<=runs.length){
     const seg=runs.slice(i,i+43),unit=seg.reduce((a,b)=>a+b,0)/67;
     if(guard(seg,unit,3)&&guard(seg.slice(19),unit,5)&&guard(seg.slice(40),unit,3)&&quiet(runs,i+43,unit)&&runs[i-1]>unit*4){
       let code='',ok=true;
       for(let k=0;k<4&&ok;k++){const d=digit(seg.slice(3+k*4,7+k*4),[L]);if(!d)ok=false;else code+=d.d}
       for(let k=0;k<4&&ok;k++){const d=digit(seg.slice(24+k*4,28+k*4),[L],[0,2]);if(!d)ok=false;else code+=d.d}
       if(ok&&valid(code))out.push(code);
     }
   }
   // UPC-E: 3 + 24 + 6 runs over 51 modules; the mix of L and G digits carries the number system and check digit
   if(i+33<=runs.length){
     const seg=runs.slice(i,i+33),unit=seg.reduce((a,b)=>a+b,0)/51;
     if(guard(seg,unit,3)&&guard(seg.slice(27),unit,6)&&quiet(runs,i+33,unit)&&runs[i-1]>unit*4){
       let par='',six='',ok=true;
       for(let k=0;k<6&&ok;k++){const d=digit(seg.slice(3+k*4,7+k*4),[L,G]);if(!d)ok=false;else{six+=d.d;par+=d.k?'G':'L'}}
       if(ok){for(const sys of ['0','1']){const p=sys==='0'?par:[...par].map(c=>c==='G'?'L':'G').join(''),chk=UPCE.indexOf(p);if(chk<0)continue;const code=sys+six+chk;if(valid(upcA(code)))out.push(code)}}
     }
   }
   return out;
 }
 // UPC-E (8 digits) -> UPC-A (12), to check it
 function upcA(e){const [s,a,b,c,d,x,f,k]=e;let body;if('012'.includes(f))body=a+b+f+'0000'+c+d+x;else if(f==='3')body=a+b+c+'00000'+d+x;else if(f==='4')body=a+b+c+d+'00000'+x;else body=a+b+c+d+x+'0000'+f;return s+body+k}
 // brightness values along one line -> codes found on it (either direction)
 function readLine(px0){
   if(px0.length<60)return [];
   // doubled with in-between values, so thin bars keep their width to a half pixel
   const px=new Float32Array(px0.length*2-1);for(let i=0;i<px0.length;i++){px[2*i]=px0[i];if(i)px[2*i-1]=(px0[i-1]+px0[i])/2}
   const n=px.length;
   const s=new Float32Array(n);for(let i=0;i<n;i++)s[i]=(px[Math.max(0,i-1)]+4*px[i]+px[Math.min(n-1,i+1)])/6;
   // threshold that follows lighting across the line
   const win=Math.max(16,Math.round(n/10)),dark=new Uint8Array(n);
   for(let i=0;i<n;i++){let lo=255,hi=0;for(let j=Math.max(0,i-win);j<Math.min(n,i+win);j+=2){const v=s[j];if(v<lo)lo=v;if(v>hi)hi=v}dark[i]=hi-lo<28?0:s[i]<(lo+hi)/2?1:0}
   const found=[];
   for(const dir of [1,-1]){
     const runs=[],col=[];let cur=dir>0?dark[0]:dark[n-1],len=0;
     for(let k=0;k<n;k++){const v=dir>0?dark[k]:dark[n-1-k];if(v===cur)len++;else{runs.push(len);col.push(cur);cur=v;len=1}}
     runs.push(len);col.push(cur);
     for(let i=1;i<runs.length;i++)if(col[i]===1&&runs[i-1]>runs[i]*3)for(const c of at(runs,i))found.push(c);  // a dark bar after a wide light gap
   }
   return found;
 }
 // a grayscale frame (Uint8 luminance, width × height) -> the code most lines agree on, or ''
 function readFrame(lum,w,h,lines=21){
   const votes=new Map();
   for(let k=0;k<lines;k++){const y=Math.round(h*(0.25+0.5*k/(lines-1)));const row=lum.subarray(y*w,(y+1)*w);for(const c of readLine(row))votes.set(c,(votes.get(c)||0)+1)}
   let best='',n=0;for(const [c,v] of votes)if(v>n){best=c;n=v}
   return n>=2?best:'';
 }
 // for tests: the bar and gap widths (in modules) of a valid code
 function widths(code){
   const D=[...code].map(Number),R=[];const push=a=>R.push(...a);
   if(code.length===13||code.length===12){const c=code.length===12?'0'+code:code,d=[...c].map(Number),par=FIRST[d[0]];push([1,1,1]);for(let k=0;k<6;k++)push(par[k]==='G'?G[d[1+k]]:L[d[1+k]]);push([1,1,1,1,1]);for(let k=0;k<6;k++)push(L[d[7+k]]);push([1,1,1]);return R}
   if(code.length===8&&code[0]==='0'&&valid(upcA(code))&&!valid(code)){const par=UPCE[D[7]];push([1,1,1]);for(let k=0;k<6;k++)push(par[k]==='G'?G[D[1+k]]:L[D[1+k]]);push([1,1,1,1,1,1]);return R}
   push([1,1,1]);for(let k=0;k<4;k++)push(L[D[k]]);push([1,1,1,1,1]);for(let k=4;k<8;k++)push(L[D[k]]);push([1,1,1]);return R;
 }
 return {readLine,readFrame,widths,upcA,valid};
})();
if(typeof module!=='undefined')module.exports=FitScan;
