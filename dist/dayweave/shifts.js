// Local schedule reader. No image data leaves the browser.
const ShiftReader=(()=>{
 const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
 const month='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
 const weekday=/\b(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday|s|rs)?\b/i;
 const time=/\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\s*(?:-|to|until)\s*(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\b/ig;
 const pad=n=>String(n).padStart(2,'0');
 const monthNo=s=>months.indexOf(s.toLowerCase().slice(0,3))+1;
 function clock(h,m,ap){
   h=Number(h);
   if(ap){if(h<1||h>12)return '';h=h%12+(ap==='pm'?12:0)}
   if(h>23)return '';
   return pad(h)+':'+(m||'00');
 }
 function parse(text,today){
   const days=[], seen=new Set(), problems=[];
   const lines=text.toLowerCase().replace(/[—–−‑~]/g,'-').replace(/([ap])\s*\.?\s*m\.?\b/g,'$1m').replace(/(\d)\s*[:;]\s*(\d\d)/g,'$1:$2').split('\n');
   // Mobile schedule apps put month text inside a toolbar between icons.
   // Ignore those glyphs only on short header lines, never on timed rows.
   const toolbar=new RegExp('(?:^|\\s)('+month+')\\b(?:\\s+(20\\d\\d))?');
   const app=lines.some(l=>/my schedule|full schedule|no shift scheduled|today.s notes/.test(l));
   let mo=0, year=0, date='', range, carry='', pending=0;
   const yearNow=+today.slice(0,4);
   function resolve(m,d,y){
     const options=(y?[y]:[yearNow-1,yearNow,yearNow+1]).map(n=>n+'-'+pad(m)+'-'+pad(d))
       .filter(s=>Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s);
     return options.sort((a,b)=>Math.abs(Date.parse(a)-Date.parse(today))-Math.abs(Date.parse(b)-Date.parse(today)))[0]||'';
   }
   for(let raw of lines){
     let s=raw.trim().replace(/(\d)(?:st|nd|rd|th)\b/g,'$1').replace(/[|,]/g,' ').replace(/\s+/g,' ');
     if(!s)continue;
     if(app){
       const top=s.match(toolbar);
       if(top&&s.length<=30&&!/\d:\d|\d\s*-|-\s*\d/.test(s)&&
          !/\b\d{1,2}\b/.test(s.replace(/\b20\d\d\b/,''))){
         mo=monthNo(top[1]);year=+top[2]||0;date='';range=null;continue;
       }
       if(/today.s notes|my schedule|full schedule|dashboard.*shifts/i.test(s)){date='';carry='';continue}
     }
     const header=s.match(new RegExp('\\b(?:('+month+')\\.?\\s+)?(\\d{1,2})\\s*-\\s*(?:('+month+')\\.?\\s+)?(\\d{1,2})(?:\\s+('+month+'))?(?:\\s+(20\\d\\d))?\\b'));
     if(header&&(header[1]||header[3]||header[5])&&!s.includes(':')&&!/\d\s*[ap]m/.test(s)){
       mo=monthNo(header[1]||header[5]||header[3]);year=+header[6]||0;
       range={first:+header[2],last:+header[4],next:header[3]?monthNo(header[3]):mo};
       date='';continue;
     }
     const wd=s.match(weekday), row=s.replace(weekday,' ').trim();
     const numeric=row.match(/\b(?:(20\d\d)[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})[/.](\d{1,2})(?:[/.](20\d\d|\d\d))?)\b/);
     const named=row.match(new RegExp('\\b('+month+')\\.?\\s+(\\d{1,2})\\b(?!:)(?:\\s+(20\\d\\d))?\\b'));
     const rev=row.match(new RegExp('\\b(\\d{1,2})\\s+('+month+')\\b(?:\\s+(20\\d\\d))?'));
     const label=row.match(new RegExp('^('+month+')\\.?(?:\\s+(20\\d\\d))?$'));
     const bare=row.match(/^(\d{1,2})(?:\s+|$)(?![ap]m\b)/);
     if(label){mo=monthNo(label[1]);year=+label[2]||0;date='';range=null;continue}
     let d=0,m=mo,y=year, token='';
     if(numeric){
       m=+(numeric[2]||numeric[4]);d=+(numeric[3]||numeric[5]);y=+(numeric[1]||numeric[6])||year;if(y&&y<100)y+=2000;token=numeric[0];
     }else if(named||rev){
       const a=named||rev;m=monthNo(a[named?1:2]);d=+a[named?2:1];y=+a[3]||year;token=a[0];
     }else if(bare&&mo&&(wd||range||row===bare[1]||/^\d{1,2} (?:\d|off|no shift)/.test(row))){
       d=+bare[1];token=bare[1];
       if(range&&range.first>range.last&&d<=range.last){m=range.next;if(y&&m<mo)y++}
     }
     if(token){
       date=resolve(m,d,y);carry='';
       if(!range){mo=m;year=y}
       if(wd&&date&&new Date(date).getUTCDay()!==['sun','mon','tue','wed','thu','fri','sat'].indexOf(wd[1])){date='';problems.push('Check the weekday and date.')}
     }else if(wd){
       const target=['sun','mon','tue','wed','thu','fri','sat'].indexOf(wd[1]);
       if(!date||new Date(date).getUTCDay()!==target)date='';
       if(range){
         const first=resolve(mo,range.first,year);
         if(first){
           const match=new Date(first);
           match.setUTCDate(match.getUTCDate()+(target-match.getUTCDay()+7)%7);
           const end=new Date(first);end.setUTCDate(end.getUTCDate()+6);
           if(end.getUTCDate()===range.last&&end.getUTCMonth()+1===range.next)
             date=match.toISOString().slice(0,10);
         }
       }
       carry='';
     }
     let rest=row.replace(token,'').trim()
       .replace(/(\d:\d\d)\s*([ap])\b/g,'$1$2m')
       .replace(/\b([012]\d)([0-5]\d)\s*-\s*([012]\d)([0-5]\d)\b/g,'$1:$2 - $3:$4')
       .replace(/(\d:\d\d\s*(?:am|pm)?)\s+(?=\d{1,2}:\d\d)/g,'$1 - ');
     if(carry){rest=carry+' '+rest;carry=''}
     if(/\d(?::\d\d)?\s*(?:[ap]m)?\s*-$/.test(rest)){carry=rest;continue}
     const off=/\b(?:off|no shifts?(?: scheduled)?|not scheduled|no work)\b/.test(rest);
     if(app&&!token&&!wd&&/^[a-z]/.test(rest)&&!/^(?:no shift|off|not scheduled)/.test(rest))continue;
     let matches=[...rest.matchAll(time)];
     if(!matches.length&&!off){
       if(/\d:\d\d|\d\s*[ap]m\b/.test(rest))pending++;
       continue;
     }
     if(!date){pending++;continue}
     if(!matches.length&&off)matches=[null];
     for(const a of matches){
       let start='',end='';
       if(a){
         if((!!a[3]!==!!a[6])||(!a[3]&&(!a[2]||!a[5]))){pending++;continue}
         start=clock(a[1],a[2],a[3]);end=clock(a[4],a[5],a[6]);
         if(!start||!end||start===end){pending++;continue}
       }
       const key=date+start+end;
       if(!seen.has(key)){days.push({date,status:a?'scheduled':'off',start,end,workplace:''});seen.add(key)}
     }
   }
   return {days,uncertain:!!(pending||carry||problems.length)};
 }
 const base='/dayweave/reader/';
 let loading;
 async function create(){
   if(!window.Tesseract){
     if(!loading)loading=new Promise((ok,no)=>{
       const s=document.createElement('script');s.src=base+'tesseract.min.js';s.onload=ok;s.onerror=()=>{loading=null;no(Error())};document.head.append(s);
     });
     await loading;
   }
   return Tesseract.createWorker('eng',1,{workerBlobURL:false,workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.js',langPath:location.origin+base.slice(0,-1),cacheMethod:'none'});
 }
 async function readCards(worker,ctx,c,text){
   const w=c.width,h=c.height;
   if(h<1.25*w)return '';
   const colors=ctx.getImageData(0,0,w,h).data;
   const at=(x,y)=>colors[4*(Math.floor(w*x)+w*y)+1];
   const spans=[];
   let start=-1;
   for(let y=0;y<h;y++){
     const fill=at(.222,y);
     const card=at(.17,y)-fill>38&&Math.abs(fill-at(.885,y))<21;
     if(card&&start<0)start=y;
     if(!card&&start>=0){
       if(y-start>w*.103&&y-start<w*.29)spans.push([start,y]);
       start=-1;
     }
   }
   if(!spans.length)return '';
   const parsed=parse(text,new Date().toISOString().slice(0,10));
   if(parsed.days.filter(x=>x.status==='scheduled').length+(text.match(/today.s notes/gi)||[]).length>=spans.length)return '';
   // Make a single high-contrast page from the aligned text bands, keeping each
   // date beside its own time. A note without hours can never become a shift.
   const page=document.createElement('canvas');page.width=1100;page.height=spans.length*150;
   const g=page.getContext('2d',{willReadFrequently:true});
   g.fillStyle='white';g.fillRect(0,0,page.width,page.height);
   for(const [i,[a,b]] of spans.entries()){
     g.drawImage(c,.04*w,a,.114*w,(b-a)*.46,26,150*i+20,134,86);
     g.filter='invert(1)';g.drawImage(c,.226*w,a+.13*(b-a),.47*w,(b-a)*.44,195,150*i+22,735,86);g.filter='none';
   }
   const pixels=g.getImageData(0,0,page.width,page.height);
   for(let i=0;i<pixels.data.length;i+=4){
     const shade=pixels.data[i+1]<108?0:255;
     pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=shade;
   }
   g.putImageData(pixels,0,0);
   const extracted=(await worker.recognize(page)).data.text;
   const additions=extracted.split('\n').filter(l=>/^\s*\d{1,2}\s+\d{1,2}:\d\d/.test(l));
   const missing=additions.filter(l=>!parsed.days.some(d=>Number(d.date.slice(-2))===Number(l.trim().split(/\s/)[0])));
   return missing.length?text+'\n'+missing.join('\n'):'';
 }
 async function read(worker,file){
   const bmp=await createImageBitmap(file);
   const k=Math.min(2,1700/bmp.width,3600/bmp.height), c=document.createElement('canvas');
   c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);bmp.close();
   const im=ctx.getImageData(0,0,c.width,c.height),p=im.data;
   let sum=0;
   for(let i=0;i<p.length;i+=4)sum+=p[i+1];
   const dark=sum/(p.length/4)<120;
   for(let i=0;i<p.length;i+=4){
     let v=(p[i]+2*p[i+1]+p[i+2])/4;
     p[i]=p[i+1]=p[i+2]=((dark?255-v:v)-128)*1.35+128;
   }
   ctx.putImageData(im,0,0);
   const r=await worker.recognize(c);
   let text=r.data.text;
   // Reflow the date gutter and inverted shift cards when the page pass missed rows.
   if(/my schedule|full schedule|no shift scheduled/i.test(text)){
     const repaired=await readCards(worker,ctx,c,text);
     if(repaired)text=repaired;
   }
   return text;
 }
 return {parse,create,read};
})();
if(typeof module!=='undefined')module.exports=ShiftReader;
