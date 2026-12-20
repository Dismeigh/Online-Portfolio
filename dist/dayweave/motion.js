// Local to this device. The household appearance preference is shared across
// sign-ins, but a phone and a desktop can sustain different canvas workloads.
const DWRender=(()=>{
 const html=document.documentElement, key='dw-graphics-mode';
 let mode='auto',tier=1,start=0,frames=0,slow=0,fast=0,lit=-1;
 try{mode=localStorage.getItem(key)==='max'?'max':'auto'}catch{}
 function apply(level){
   tier=level;html.dataset.graphics=['light','balanced','high'][level];
   dispatchEvent(new Event('dw-resolution'));
 }
 function reset(){
   frames=slow=fast=start=0;
   apply(mode==='max'?2:(navigator.connection?.saveData||navigator.deviceMemory<=2?0:1));
 }
 reset();document.addEventListener('visibilitychange',()=>{start=frames=0});
 function sample(ms){
   if(mode==='max')return;
   if(!start||ms-start>5000){start=ms;frames=0;return}
   frames++;
   if(ms-start<2500)return;
   const fps=frames*1000/(ms-start);
   slow=fps<32?slow+1:0;fast=fps>51?fast+1:0;
   if(slow>=2&&tier){apply(tier-1);slow=0}
   if(fast>=3&&tier<2&&!navigator.connection?.saveData&&!(navigator.deviceMemory<=2)){apply(tier+1);fast=0}
   frames=0;start=ms;
 }
 const warm=['kyoto','lanterns','cafe','springs','coast','cabin','library','autumn','evening','train','shrine'];
 function illuminate(t){
   if(t-lit<(tier ? .125 : .3))return;
   lit=t;
   const wrap=document.querySelector('#root>.wrap');if(!wrap)return;
   if(!html.classList.contains('dw-lit'))return;
   const k=html.dataset.theme,angle=t*2*Math.PI/13+.12,beam=k==='coast',city=['tokyo','rooftop'].includes(k);
   const wave=.5+.5*Math.sin(t*(city?1.1:.52)),lamp=warm.includes(k);
   const storm=html.dataset.weather==='storm'&&Math.pow(Math.max(0,Math.sin(t*.64)),80);
   const water=['tide','bungalow','reef','hawaii','springs'].includes(k);
   const intensity=storm ? .85 : beam ? .34+.64*Math.pow(Math.max(0,Math.sin(angle)),8):.35+.32*wave+(lamp ? .08*Math.sin(t*4) : 0);
   wrap.style.setProperty('--glint-y',(water?62+32*Math.cos(t*.41):20+15*Math.sin(t*.39))+'%');
   wrap.style.setProperty('--shine-x',Math.round(beam?50-53*Math.cos(angle):water?50+38*Math.sin(.66*t)+8*Math.sin(1.63*t):10+wave*80)+'%');
   wrap.style.setProperty('--shine-tint',storm?'#d6e9ff':water?'var(--dw-secondary)':lamp?'#ffd598':city?'#fa9cef':'var(--dw-primary)');
   wrap.style.setProperty('--shine-power',intensity.toFixed(2));
 }
 function panel(){
   const choice=(id,label)=>'<button class="tag" aria-pressed="'+(id===mode)+'" data-act="graphicsSet" data-arg="'+id+'">'+(id===mode?'✓ ':'')+label+'</button>';
   openSheet('<h2>Graphics on this device</h2><div class="row">'+choice('auto','Adaptive')+choice('max','Maximum')+'</div><p>Adaptive adjusts detail and frame rate as your phone gets busier. Maximum favors smoother motion and uses more power.</p><p class="dim">Current detail · '+html.dataset.graphics+'. Battery saver and reduced motion still take priority.</p>');
 }
 function install(){
   ACT.graphics=panel;
   ACT.graphicsSet=el=>{mode=el.dataset.arg==='max'?'max':'auto';try{localStorage.setItem(key,mode)}catch{}reset();panel()};
 }
 return {install,sample,illuminate,get interval(){return [48,31,15][tier]},get scale(){return [.64,1,1.35][tier]},get light(){return !tier}};
})();
// One clock for the visible landscapes. Coordinates follow the original picture,
// including its aspect ratio and object-position, even in the portrait viewer.
(()=>{
 const tau=2*Math.PI,{sin,cos,pow}=Math,root=document.documentElement;
 const frac=x=>x-Math.floor(x),seed=i=>frac(sin(i*127.1+31)*43758.5453);
 const wave=x=>.5+.5*sin(x), clamp=x=>Math.max(0,Math.min(1,x));
 const active=new Set(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let frame,last=-100,elapsed=0;
 function enabled(){return !document.hidden&&!reduce.matches&&!root.matches('.dw-no-drift,.dw-still,.dw-economy,.rf-battery,.rf-low,.calm')}
 function schedule(){
   if(!enabled()||!active.size){
     cancelAnimationFrame(frame);frame=0;last=-100;
     for(const v of active)v.style.visibility="hidden";
   }else if(!frame)frame=requestAnimationFrame(tick);
 }
 // Other views have no landscape canvas. Keep glass responsive at low cost.
 setInterval(()=>{
   if(active.size||!enabled()||!document.querySelector('#root .wrap .glass'))return;
   elapsed+=.5;DWRender.illuminate(elapsed);
 },500);
 function tick(ms){
   frame=0;
   DWRender.sample(ms);
   if(ms-last>=DWRender.interval-.6){
     elapsed+=Math.min(64,ms-last)/1000;last=ms;
     const cinema=document.querySelector('#dwCinema[open]');
     if(!cinema)DWRender.illuminate(elapsed);
     for(const v of active){
       if(cinema&&!cinema.contains(v))continue;
       if(v.wall&&(ms-v.updated<83||document.querySelector('#themeStudio[open]')))continue;
       if(v.preview&&ms-v.updated<110)continue;
       v.draw(elapsed);v.updated=ms;
     }
   }
   schedule();
 }
 const fit=new ResizeObserver(entries=>{
   for(const {target:v} of entries){
     if(v.canvas&&v.isConnected)v.canvas.style.objectPosition=getComputedStyle(v.image).objectPosition;
   }
 });
 const watch=new IntersectionObserver(entries=>{
   for(const e of entries){
     if(e.isIntersecting&&e.target.isConnected)active.add(e.target);
     else active.delete(e.target);
   }
   schedule();
 });
 new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',schedule);
 reduce.addEventListener('change',schedule);
 // Distant sky, mid-distance haze and near weather use the same wind and
 // playback time as the native-resolution landscape, including in Cinema.
 const climates={
kyoto:['#ffae73','kyoto',.35],bungalow:['#6ce5db','bungalow',.35],observatory:['#bfafff','observatory',.35],cafe:['#f5be84','cafe',.35],lanterns:['#ffb36c','lanterns',.35],springs:['#8ce2c7','springs',.35],orbit:['#81cbff','orbit',.35],tide:['#57f6ed','tide',.35],
   starfall:['#cfadff','stars',.52],aurora:['#63f6dc','ribbon',.46],
   coast:['#98cfff','marine',.74],cabin:['#d6efff','snow',.38],
   library:['#ffcd85','dust',.19],reef:['#60f6ee','water',.27],
   shrine:['#9dd5ea','rain',.38],tokyo:['#c1adff','rain',.62],
   rooftop:['#ec92ff','city',.67],train:['#b9d7ff','steam',.87],
   meadow:['#fff9a8','grass',.53],autumn:['#ffba62','leaves',.65],
   sakura:['#ffbfd8','petals',.48],hawaii:['#ffd192','palms',.6],
   woven:['#badbc1','pines',.42],slate:['#badcff','peaks',.54],
   evening:['#ffb18d','sunset',.31]
 };
// Paint a separate sky at the actual width of the header. Sample only the
// colors at the join. No enlarged or repeated part of the landscape is used.
const skies={
kyoto:['#131c35','#36435e','#ffdbac'],bungalow:['#0b2734','#185566','#ffe2ae'],observatory:['#151534','#383763','#80dfff'],cafe:['#27191a','#594037','#ffd7ac'],lanterns:['#241536','#533353','#ffa6cc'],springs:['#102826','#345652','#f8d5ad'],orbit:['#07172f','#244473','#c1b9ff'],tide:['#061b30','#124964','#7cbfff'],
 starfall:['#0a0f33','#553987','#efa9eb'],aurora:['#030f28','#084968','#6dfcce'],
 coast:['#06132e','#29509c','#b6ddff'],train:['#080e22','#304468','#8eacde'],
 cabin:['#101632','#584e80','#e7e8ff'],tokyo:['#080e2b','#602e65','#fa8acd'],
 rooftop:['#130e35','#3c327e','#e98afa'],shrine:['#061024','#183e62','#7ba9ec'],
 reef:['#02668b','#1ca1b3','#c0fff1'],library:['#100f20','#254e52','#ffc87a'],
 autumn:['#4d1630','#b94b30','#ffc465'],sakura:['#292055','#bb6988','#ffc5eb'],
 hawaii:['#45275c','#e28982','#ffd484'],meadow:['#4354a1','#b6a5a0','#ffeba8']
};
class PaintedSky extends HTMLElement{
 connectedCallback(){
   const img=this.parentElement.querySelector('.dw-art img');
   this.draw=()=>{
     if(!this.isConnected||!img?.naturalWidth||this.clientHeight<1)return;
     const k=this.dataset.scene,palette=skies[k];if(!palette)return;
     const W=Math.min(1000,Math.ceil(this.clientWidth*1.7)),H=Math.min(680,Math.ceil(this.clientHeight*1.7));
     if(this.canvas?.width===W&&this.canvas?.height===H)return;
     const sky=this.canvas=document.createElement('canvas');sky.width=W;sky.height=H;
     const c=sky.getContext('2d');if(!c)return;
     const [dark,low,light]=palette;
     let state=137+k.charCodeAt(0)*357+k.length;
     const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
     const gradient=c.createLinearGradient(0,0,0,H);gradient.addColorStop(0,dark);gradient.addColorStop(1,low);
     c.fillStyle=gradient;c.fillRect(0,0,W,H);
     // Multi-scale cloud textures are built once per size, off the animation loop.
     const noise=document.createElement('canvas'),n=noise.getContext('2d');
     c.save();c.globalCompositeOperation='screen';
     for(let j=0;j<6;j++){
       noise.width=6<<j;noise.height=9<<j;
       const pixels=n.createImageData(noise.width,noise.height);
       for(let i=0;i<pixels.data.length;i+=4){
         pixels.data[i]=parseInt(light.slice(1,3),16);pixels.data[i+1]=parseInt(light.slice(3,5),16);pixels.data[i+2]=parseInt(light.slice(5),16);
         pixels.data[i+3]=255*Math.pow(rnd(),5);
       }
       n.putImageData(pixels,0,0);c.globalAlpha=.24/(1+j*.45);
       c.drawImage(noise,0,0,W,H);
     }
     c.restore();
     const stars=['observatory','orbit','tide','starfall','coast','aurora','train','cabin','rooftop'].includes(k);
     if(stars){
       c.fillStyle='#eef4ff';
       for(let i=0;i<(k==='starfall'?1650:460);i++){
         const x=rnd(),y=rnd(),r=.3+Math.pow(rnd(),6)*1.45;
         c.globalAlpha=.15+rnd()*.7;c.beginPath();c.arc(x*W,y*H,r,0,tau);c.fill();
       }
     }
     c.globalCompositeOperation='screen';
     if(k==='starfall'){
       for(let i=0;i<3600;i++){
         const y=rnd(),x=1.08-.395*y+(rnd()+rnd()+rnd()-1.5)*.22+sin(y*13)*.02;
         if(i<210)glow(c,W*x,H*y,W*.085,H*.125,i%3?light:'#827fff',.101);
         else{c.fillStyle=i%2?'#fff6e3':'#c4ceff';c.globalAlpha=.15+rnd()*.56;c.fillRect(W*x,H*y,rnd()*2,1.3)}
       }
     }else if(k==='reef'||k==='aurora'){
       for(let i=0;i<200;i++){
         const x=i/200,y=k==='reef'?.02:.3+.18*sin(x*8)+.04*sin(x*31);
         glow(c,W*x,H*y,W*.04,H*(.07+rnd()*.28),light,.047*(1+sin(x*14)));
       }
     }else{
       for(let i=0;i<110;i++){
         const x=rnd(),y=.32+.21*sin(x*5)+rnd()*.19;
         glow(c,x*W,y*H,W*(.03+.1*rnd()),H*(.025+.06*rnd()),light,rnd()*.085);
       }
     }
     c.globalCompositeOperation='source-over';c.globalAlpha=1;
     if(['sakura','autumn','meadow','cabin','shrine'].includes(k)){
       const blossom=k==='sakura',snow=k==='cabin',pine=snow||k==='shrine';
       const branch=(x,y,angle,len,d)=>{
         const endX=x+len*cos(angle),endY=y+len*sin(angle);
         c.lineWidth=d*d*.42+.7;c.strokeStyle='#111326';c.globalAlpha=.64;
         c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+len*.55*cos(angle+.17),y+len*.55*sin(angle+.17),endX,endY);c.stroke();
         if(d>0)for(const dir of [-1,1])branch(endX,endY,angle+dir*(.18+rnd()*.53),len*(.56+.26*rnd()),d-1);
         else for(let i=0;i<17;i++){
           c.fillStyle=pine?(snow&&i%5===0?'#acc9ef':'#09182e'):blossom?(i%3?light:'#d66c92'):k==='meadow'?'#476631':i%2?light:'#c43a2e';
           c.globalAlpha=.25+.58*rnd();c.beginPath();c.ellipse(endX+(rnd()-.5)*42,endY+(rnd()-.5)*39,pine?11:4+rnd()*8,pine?1.6:3+rnd()*4,angle+rnd()*2,0,tau);c.fill();
         }
       };
       branch(W+10,H*.06,2.68,W*.135,5);branch(-10,H*.09,-.22,W*.105,4);
     }
     if(k==='library'||k==='rooftop'){
       c.strokeStyle=light;
       for(let i=0;i<6;i++){
         c.globalAlpha=.36-i*.045;c.lineWidth=i%2?1:4;c.beginPath();
         c.ellipse(W*.62,H*1.06,W*(.39+i*.036),H*(.73+i*.04),k==='rooftop'?-.27:0,Math.PI,tau);c.stroke();
       }
     }
     c.globalAlpha=1;
     const strip=document.createElement('canvas');strip.width=32;strip.height=1;
     strip.getContext('2d').drawImage(img,0,0,img.naturalWidth,Math.max(1,img.naturalHeight*.045),0,0,32,1);
     const fade=document.createElement('canvas');fade.width=W;fade.height=H;
     const f=fade.getContext('2d');f.drawImage(strip,0,0,W,H);
     const blend=f.createLinearGradient(0,H*.5,0,H);
     blend.addColorStop(0,'#0000');blend.addColorStop(.58,'#0005');blend.addColorStop(1,'#000');
     f.globalCompositeOperation='destination-in';f.fillStyle=blend;f.fillRect(0,0,W,H);
     c.drawImage(fade,0,0);
     this.replaceChildren(sky);
   };
   this.img=img;img?.addEventListener('load',this.draw);
   this.ro=new ResizeObserver(this.draw);this.ro.observe(this);
 }
 disconnectedCallback(){this.img?.removeEventListener('load',this.draw);this.ro.disconnect();this.canvas=null}
}
customElements.define('dw-sky-paint',PaintedSky);
 class Canopy extends HTMLElement{
   connectedCallback(){
     this.wall=!!this.closest('.dw-wall');
     this.layer=document.createElement('canvas');this.replaceChildren(this.layer);
     this.ctx=this.layer.getContext('2d');this.resize=()=>{this.size.unobserve(this);this.size.observe(this)};addEventListener('dw-resolution',this.resize);this.size=new ResizeObserver(([entry])=>{
       const {width,height}=entry.contentRect,r=Math.min(1.6*DWRender.scale,devicePixelRatio,1050*DWRender.scale/Math.max(width,height,1));
       this.w=width;this.h=height;this.layer.width=Math.round(width*r);this.layer.height=Math.round(height*r);
       this.ctx?.setTransform(r,0,0,r,0,0);
     });
     this.size.observe(this);watch.observe(this);
   }
   disconnectedCallback(){removeEventListener('dw-resolution',this.resize);this.size.disconnect();watch.unobserve(this);active.delete(this);schedule()}
   draw(t){
     const c=this.ctx,w=this.w,h=this.h;if(!w||!h||!c)return;
     if(this.style.visibility)this.style.visibility='';
     c.clearRect(0,0,w,h);
     const [color,type,speed]=climates[this.dataset.scene]||climates.slate;
     const particles=!DWRender.light&&!root.classList.contains('dw-no-specks'),wind=t*speed, gust=sin(wind*2)+.35*sin(wind*4.7);
     const glass=type==='rain'||type==='city'||type==='steam';
     const wet=(type==='rain'&&this.dataset.local!=='true')||[2,5].includes(+this.dataset.weather);
     const forest=['grass','leaves','petals','palms','pines','snow'].includes(type);
     c.save();c.globalCompositeOperation='screen';
     if(type==='orbit'||type==='cafe'){c.restore();return}
     // Soft banks crossing at different speeds, fading before the horizon.
     for(let j=0;j<2;j++){
       const x=(frac(wind*(.016+j*.012)+.21+j*.58)*1.9-.45)*w;
       for(let i=0;i<9;i++){
         const dy=seed(i+50*j)*.036+.015*sin(.39*t+i);
         glow(c,x+w*(i-4)*.047,h*(.18+j*.21+dy),w*(.1+seed(i)*.1),h*(.022+.05*seed(i+9)),color,(glass?.025:.061)*(.68+.3*sin(t*.3+i)));
       }
     }
     if(type==='ribbon'||type==='water'||type==='dust'){
       const curtain=type==='ribbon';
       for(let i=0;i<(curtain?60:8);i++){
         const u=curtain?i/59:seed(i+16),x=w*(u+.035*sin(wind+u*7));
         const y=h*(.26+.09*sin(u*7+wind)+.052*sin(u*16+t*.41));
         c.save();c.translate(x,y);c.rotate(curtain?.26:.36);
         glow(c,0,0,w*(curtain?.049:.066),h*(curtain?.23:.62),color,(curtain?.105:.09)*wave(u*11+wind));
         c.restore();
       }
     }
     if(particles&&['stars','peaks','ribbon','sunset','marine'].includes(type)){
       for(let i=0;i<54;i++){
         const x=seed(i+96)*w,y=seed(i+55)*h*.48,a=pow(wave(t*(.6+seed(i+23))+i),5)*.85;
         c.fillStyle='#eff7ff';c.globalAlpha=a;c.beginPath();c.arc(x,y,.45+seed(i)*.63,0,tau);c.fill();
         if(i%9===0)glow(c,x,y,4,4,color,a*.75);
       }
       if(type==='stars'&&!this.closest('.screen-paint')){
         const p=frac(t/19+.08)*14;
         if(p<1)for(let i=0;i<25;i++){
           const u=p-i*.004;
           line(c,w*(.95-.54*u),h*(.03+.31*u),2,-1,'#ffe9ff',sin(Math.PI*p)*(1-i/25),1);
         }
       }
     }
     c.restore();
     if(!particles)return;
     if(['woven','slate','evening'].includes(this.dataset.scene)&&+this.dataset.weather<2){
       c.save();c.scale(w/960,h/430);flyby(c,t,430,this.dataset.scene);c.restore();
     }
     // Wind bends each branch around a fixed root. Leaf tips follow its tangent.
     if(forest&&['grass','pines','palms'].includes(type)){
       c.save();c.fillStyle='#101a2a';c.strokeStyle='#121e2b';
       for(let i=0;i<14;i++){
         const side=i%2?1:-1,x=side===1?w*seed(i)*.12:w*(1-seed(i)*.12);
         const low=type==='grass'||type==='pines',y=low?h:0,L=Math.min(w,h)*(.045+.115*seed(i+34));
         const dx=side*L*.5+(gust+sin(t*1.35+i))*.085*L,dy=L*(low?-1:1);
         c.globalAlpha=.26+.19*seed(i+94);c.lineWidth=1.1;
         c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+dx*.12,y+dy*.6,x+dx,y+dy);c.stroke();
         for(let j=1;j<7;j++){
           const p=j/7;c.beginPath();
           c.ellipse(x+dx*p*p,y+dy*p,low?1.2:2.5,L*(type==='palms'?.38:.14),.85*(j%2?1:-1)-dx/L,0,tau);c.fill();
         }
       }c.restore();
     }
     if(wet||glass){
       const trail=wet?.74:.4;
       for(let i=0;i<22;i++){
         const p=frac(seed(i+114)+t*(.035+.065*seed(i))*trail);
         const x=w*seed(i+36)+sin(p*15+i)*1.3,y=h*(-.02+seed(i+51)*.28+pow(p,2.6)*.79);
         const r=.55+1.75*seed(i+64),a=.6*sin(p*Math.PI);
         if(wet){
           line(c,x,y,0,-p*p*r*10,color,a*.3,r*.68);
           c.globalAlpha=a;c.strokeStyle='#dfefff';c.lineWidth=.7;c.beginPath();c.ellipse(x,y,r,r*1.36,.1,.3,2.6);c.stroke();c.globalAlpha=1;
           glow(c,x-r*.4,y-r,r*.65,r*.6,'#ffffff',a);
         }else glow(c,x,y,r*3,r*3,color,a*.36);
       }
     }else if((type!=='snow'||this.dataset.local!=='true'||+this.dataset.weather===3)&&['snow','leaves','petals','water','dust'].includes(type)){
       for(let i=0;i<22;i++){
         const p=frac(seed(99+i)+t*(.018+.056*seed(i))),a=sin(p*Math.PI);
         const y=(type==='water'||type==='dust'?1-p:p)*h,x=frac(seed(i+9)+.13*p+.026*sin(t*.74+i*5))*w,r=.65+seed(i+45)*1.9;
         if(type==='leaves'||type==='petals'){
           c.fillStyle=color;c.globalAlpha=a*.73;c.beginPath();c.ellipse(x,y,r*1.6,r*(.12+.74*wave(i+3*t)),i+t*1.6,0,tau);c.fill();c.globalAlpha=1;
         }else if(type==='water'){
           c.strokeStyle='#ccffff';c.globalAlpha=a*.56;c.beginPath();c.arc(x,y,r,3.2,5.8);c.stroke();c.globalAlpha=1;
         }else glow(c,x,y,r*1.45,r*1.45,color,a*(.5+.45*wave(t+i)));
       }
     }
   }
 }
 customElements.define('dw-canopy',Canopy);
 class Landscape extends HTMLElement{
   connectedCallback(){
     this.style.cssText='display:block;position:absolute;inset:0;overflow:hidden;pointer-events:none';
     this.image=this.parentElement.querySelector('img');
     this.wall=!!this.closest(".dw-wall");
     this.preview=!!this.closest('.ga-picture');
     this.updated=-200;this.flash=-10;
     fit.observe(this);watch.observe(this);
   }
   disconnectedCallback(){this.coast=null;this.ctx=null;this.canvas=null;fit.unobserve(this);watch.unobserve(this);active.delete(this);schedule()}
   draw(t){
     const img=this.image;
     if(!img?.naturalWidth)return;
     if(!this.canvas||this.lite!==DWRender.light){
       this.lite=DWRender.light;
       const canvas=this.canvas=document.createElement('canvas');
       const css=getComputedStyle(img);
       canvas.style.cssText='display:block;width:100%;height:100%;object-fit:'+css.objectFit+';object-position:'+css.objectPosition;
       const factor=this.wall?.62:this.preview ? .5 : this.lite?.7:1;
       canvas.width=Math.round(img.naturalWidth*factor);canvas.height=Math.round(img.naturalHeight*factor);
       this.replaceChildren(canvas);
       this.ctx=canvas.getContext('2d');
     }
     const c=this.ctx;if(!c)return;
     if(this.style.visibility)this.style.visibility="";
     const scale=this.canvas.width/960,h=this.canvas.height/scale;
     c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,961,h+1);
     const boost=clamp(1-(elapsed-this.flash)/2.45);
     const k=this.dataset.scene,particles=!root.classList.contains('dw-no-specks')&&!DWRender.light;
    const weather=this.wall?(Math.max(0,['clear','cloud','rain','snow','fog','storm'].indexOf(root.dataset.weather))):+this.dataset.outside||0;
    const local=this.wall?!!root.dataset.weather:this.dataset.local==='true';
    if(this.wall){
      if(DWRender.light)return;
      if(k!=='coast')paint(c,k,t,h,0,false);
      animatePlace(c,k,t,h,particles,weather,local);
      return;
    }
    if(k==='coast'&&!this.preview){
      this.coast??=CoastArt(img);
      c.setTransform(this.canvas.width/1254,0,0,this.canvas.height/304,0,0);
      c.drawImage(this.coast(t,boost*boost,particles),403,0);
      c.setTransform(scale,0,0,scale,0,0);
      animatePlace(c,k,t,h,particles,weather,local);
      return;
    }
    if(k!=='orbit'&&k!=='cafe')atmosphere(c,k,t,h,particles);
    paint(c,k,t,h,boost*boost,particles);
    details(c,k,t,h,particles,boost);
    if(particles&&(!local||weather===3||!['cabin','train'].includes(k)))foreground(c,k,t,h);
    if(!this.preview)animatePlace(c,k,t,h,particles,weather,local);
   }
   illuminate(){this.flash=elapsed}
 }
 customElements.define('dw-landscape',Landscape);
 // Local light and motion anchored in each painting's 960-unit coordinate system.
 // Occasional flights share the visible scene clock, so switching to Cinema
 // keeps the same bird, aircraft or meteor on its path.
 function flyby(c,t,h,k){
   const marine=k==='bungalow'||k==='hawaii'||k==='coast',city=k==='tokyo'||k==='rooftop'||k==='slate';
   const meteor=k==='aurora'||k==='cabin'||k==='evening'||k==='train';
   const period=marine?47:73,cycle=Math.floor(t/period),delay=cycle?seed(cycle+k.length)*28:4;
   const p=(t%period-delay)/(meteor?1.9:marine?17:23);
   if(p<=0||p>=1)return;
   const a=Math.min(1,Math.min(p,1-p)*9),y=h*(.14+.1*seed(cycle+5));
   if(meteor){
     const x=825-332*p,Y=y*.36+h*.28*p;
     const g=c.createLinearGradient(x,Y,x+106,Y-32);
     g.addColorStop(0,'#fff3cd');g.addColorStop(1,'#a0caff00');
     line(c,x,Y,106,-32,g,a,1.4);glow(c,x,Y,6,5,'#fff6e8',a);return;
   }
   const x=1020*p-30;
   if(city){
     line(c,x,y, -42,2,'#cedfff',a*.26,1.2);
     glow(c,x,y,4,2,'#fff7cf',a);glow(c,x-5,y,3,3,'#ff5162',a*pow(wave(t*5),9));return;
   }
   for(let i=0;i<5;i++){
     const X=x-i*24,Y=y+8*sin(t*.56+i*.6)+i*4,r=9-i*.85,b=r*(.28+.62*sin(5*t+i));
     c.save();c.translate(X,Y);c.rotate(.13*sin(t+i));c.globalAlpha=a*.87;
     c.strokeStyle=k==='coast'?'#dddff7':'#322642';c.lineWidth=1.8;
     c.beginPath();c.moveTo(-r,-b);c.quadraticCurveTo(-r*.35,-5,0,0);c.quadraticCurveTo(r*.4,-5,r,-b);c.stroke();c.restore();
   }
 }
 // A wave front changes height and foam density along the shore. Break it
 // into soft dashes so it follows the painted water without a hard outline.
 function breakers(c,t,x,y,length,slope,color,force,depth){
   const steps=DWRender.light?36:85;
   for(let i=0;i<3;i++){
     const p=frac(t*(.087+force*.033)+i/3),fade=sin(p*Math.PI);
     const crest=u=>y+slope*length*u+depth*p+4*sin(u*13+t*.7)+2.4*sin(u*27-t*.87+p*2);
     for(let j=0;j<steps;j++){
       const u=j/steps,a=fade*sin(u*Math.PI)*(.21+.68*wave(u*41+t*1.7+i));
       const X=x+u*length,Y=crest(u),dy=crest(u+1/steps)-Y;
       line(c,X,Y,length/steps,dy,color,a*.29,8+7*force);
       line(c,X,Y-1,length/steps,dy,color,a*.91,1.45+force);
       if(j%4===0)glow(c,X,Y-2,18,6+force*7,color,a*.4);
     }
   }
 }
 function placeDetails(c,k,t,h,fine,wet,rough,weather){
   const flame=(x,y,r)=>glow(c,x,y,r,r*1.2,'#ffb54d',.17+.22*wave(t*1.65+x)+.038*sin(t*7+y));
   if(k==='kyoto'){
     for(const [x,y] of [[455,270],[805,253],[731,270],[348,271],[543,279]]){
       flame(x,y,30);glow(c,x,382,14,89,'#ff944d',.14+.09*wave(t*2+x));
       if(fine)shimmer(c,t,x,378,19,59,'#ffb862',13);
     }
     if(fine)for(let i=0;i<17;i++){
       const p=frac(seed(i)+t*(wet?.9:.33)),x=360+451*seed(i+6),y=343+109*seed(i+71);
       line(c,x-10*p,y,20*p,0,'#ffdcb2',.55*sin(p*Math.PI),1);
     }
   }else if(k==='cafe'||k==='springs'){
     const coffee=k==='cafe';
     const count=DWRender.light?14:38;
     for(let i=0;i<count;i++){
       const p=frac(i/count+t*(coffee?.18:.1)),r=sin(Math.PI*p);
       const x=coffee?656+13*sin(p*9+t*.92)+19*sin(i*3+p*4)*p:150+635*seed(i)+48*p*sin(t*.37+i);
       const y=coffee?265-145*p:405+26*seed(i*14)-132*p;
       glow(c,x,y,coffee?6+23*p:45+63*p,coffee?12+9*p:13+26*p,'#fff6e3',r*(coffee?.094:.128));
     }
     if(coffee){
       flame(684,51,52);flame(929,303,33);
       if(fine)for(let i=0;i<(wet?39:14);i++){
         const p=frac(seed(i)+t*(.036+.14*seed(i+53))),x=18+406*seed(i+33),y=380*p*p;
         line(c,x,y,1,-6-26*p,'#d6f4ff',.36*sin(p*Math.PI),1.1);
         glow(c,x,y,2,4,'#fff4d9',.89*sin(p*Math.PI));
       }
     }else{
       shimmer(c,t,533,410,208,49,'#aaffff',fine?46:13);
       for(let i=0;i<20;i++){
         const p=frac(seed(i)+t*.7);
         line(c,396+seed(i+24)*34-p*46,130+117*p,-5,19,'#e8ffff',.41*sin(p*Math.PI),2);
       }
     }
   }else if(k==='lanterns'){
     for(const [x,y] of [[568,338],[839,355],[332,298]]){
       flame(x,y,53);shimmer(c,t,x,410,31,54,'#ffb853',fine?24:6);
     }
     if(fine)for(let i=0;i<12;i++){
       const p=frac(i*.618+t*(.021+.016*seed(i))),x=245+453*seed(i+71)+34*sin(p*3+i),y=253-p*280;
       const s=.38+.75*seed(i+9),a=clamp(6*Math.min(p,1-p));
       c.save();c.translate(x,y);c.scale(s,s);c.rotate(.1*sin(i+t));
       glow(c,0,0,30,34,'#ff7128',.5*a);
       c.globalAlpha=a;c.fillStyle='#ff9d43';c.beginPath();c.moveTo(-8,-10);c.quadraticCurveTo(0,-14,8,-10);c.lineTo(5,9);c.lineTo(-5,9);c.fill();
       glow(c,0,5,7,11,'#fff4ac',a);c.restore();
     }
   }else if(k==='bungalow'||k==='tide'){
     const night=k==='tide';
     breakers(c,t,night?28:195,night?310:462,night?825:634,night?-.035:-.21,night?'#12fafa':'#fffde5',rough,night?109:49);
     if(night){
       for(let i=0;i<19;i++)glow(c,150+i*38,317+14*sin(i+t),44,11,'#08dfff',.36*wave(i*.66+t*1.34));
       if(fine)shimmer(c,t,571,363,307,68,'#67ffff',68);
     }else{
       flame(777,218,64);shimmer(c,t,204,320,42,74,'#ffe8b2',36);
       if(fine&&weather<2)flyby(c,t,h,k);
     }
   }else if(k==='orbit'||k==='observatory'){
     const space=k==='orbit';
     if(fine)for(let i=0;i<61;i++){
       const x=88+seed(i)*539,y=seed(i+10)*(space?176:245);
       glow(c,x,y,2.6,2.4,'#ddeaff',pow(wave(t*.92+i),4));
     }
     if(space){
       for(let i=0;i<26;i++){
         const x=114+556*seed(i),y=254+94*seed(i+8);
         glow(c,x,y,5,2,'#ffc46f',.67*pow(wave(t*.83+i),4));
       }
       const p=frac(t/38);
       glow(c,90+p*638,184+76*p*p,73,14,'#c1ffff',.53*sin(p*Math.PI));
       line(c,863,191+51*wave(t),44,0,'#60cfff',.64,1.6);
     }else{
       flame(771,285,53);flame(681,272,30);
       for(let i=0;i<11;i++)glow(c,165+i*43+42*sin(t*.2+i),343+13*sin(i*3+t*.22),95,24,'#c3cbff',.125);
       if(fine&&weather<2)flyby(c,t,h,'aurora');
     }
   }
 }
 function animatePlace(c,k,t,h,particles,weather,local){
   const wet=weather===2||weather===5, rough=weather===5?1:wet?.6:.15;
   const fine=particles&&!DWRender.light,wind=sin(t*1.16)+.35*sin(t*2.9);
   c.save();
   placeDetails(c,k,t,h,fine,wet,rough,weather);
   if(['sakura','autumn','meadow','shrine','kyoto','springs','cabin'].includes(k)&&root.dataset.season!=='off'){
     const spring=root.dataset.season==='spring',fall=root.dataset.season==='autumn';
     if(spring||fall){
       const anchor=({meadow:[590,74],sakura:[813,28],autumn:[283,59],shrine:[785,78],kyoto:[556,175],springs:[564,192],cabin:[867,81]})[k];
       const strength=Number(root.style.getPropertyValue(spring?'--bloom':'--rust'))||0;
       for(let i=0;i<47;i++){
         const x=anchor[0]+(seed(i)-.5)*201,y=anchor[1]+(seed(i+17)-.5)*65;
         c.fillStyle=spring?(i%2?'#ffdae8':'#f78fa5'):(i%2?'#ff982c':'#d24722');
         c.globalAlpha=strength*.68;c.beginPath();
         c.ellipse(x+1.5*wind,y,1+4*strength,1+2*strength,i+.15*wind,0,tau);c.fill();
       }
       c.globalAlpha=1;
     }
   }
   if(fine&&weather<2&&['hawaii','coast','tokyo','rooftop','aurora','cabin','train','meadow','sakura'].includes(k))flyby(c,t,h,k);
   if(k==='hawaii'||k==='coast'){
     const beach=k==='hawaii';
     if(beach&&weather<2){
       const p=frac(t/76+.73),x=28+p*660,y=308+1.6*sin(t*1.5);
       c.save();c.translate(x,y);c.rotate(.07*sin(t*1.4));c.globalAlpha=.86*sin(Math.PI*p);
       c.fillStyle='#fff1d2';c.beginPath();c.moveTo(0,-21);c.lineTo(-1,-3);c.lineTo(-12,-3);c.closePath();c.moveTo(2,-16);c.lineTo(10,-4);c.lineTo(2,-4);c.fill();
       c.fillStyle='#5b3854';c.fillRect(-12,-2,24,3);c.restore();
       glow(c,x,y+8,6,10,'#ffebce',.27*sin(Math.PI*p));
     }
     breakers(c,t,beach?40:235,beach?400:159,beach?689:352,beach?-.149:.054,'#d7faff',rough,beach?47:33);
     if(beach){
       // Segmented fronds pivot at the crown, with a delayed tip.
       c.translate(811,23);
       for(let j=0;j<5;j++){
         c.save();c.rotate(.35+j*.57+.04*wind);
         const L=74+49*seed(j);
         for(let i=0;i<17;i++){
           const p=i/17,x=L*p,y=L*(.57*p*p-.34*p)+p*p*(8+rough*8)*sin(t*1.4+j+p);
           line(c,x,y,6,6*(p-.32),'#20252a',.92,2);
           line(c,x,y,5+3*wind,18*sin(p*3.14),'#20352b',.81,3);
         }c.restore();
       }
     }
   }else if(k==='sakura'||k==='autumn'){
     c.save();c.translate(960,0);c.rotate(.029*wind*(1+rough));
     c.strokeStyle='#452339';c.lineWidth=5;c.beginPath();c.moveTo(0,8);c.quadraticCurveTo(-120,64,-275,18+wind*3);c.stroke();
     for(let i=0;i<43;i++){
       const p=i/43,x=-267*p,y=8+99*p-89*p*p+11*sin(i*19)+4*wind*p;
       c.fillStyle=(k==='sakura'?['#fcbacb','#ffdee7','#bb6087']:['#af3014','#ffae32','#e85513'])[i%3];
       c.beginPath();c.ellipse(x,y,7,3.4,i+.21*wind,0,tau);c.fill();
     }c.restore();
     if(k==='sakura'&&fine&&weather<2)for(let i=0;i<3;i++){
       const x=692+108*sin(t*.37+i),y=122+28*cos(t*.66+i)+6*sin(t*3);
       for(const d of [-1,1]){
         c.fillStyle=i===1?'#ffb350':'#ffebcc';c.beginPath();c.ellipse(x+d*3,y,1+3*wave(t*15+i),6,d*.54,0,tau);c.fill();
       }
     }
     if(k==='autumn'&&particles)for(let i=0;i<(wet?17:5);i++){
       const p=frac(t*.58+seed(i));
       c.beginPath();c.ellipse(425+490*seed(i+6),414+52*seed(i+42),20*p,4*p,0,0,tau);
       c.strokeStyle='#ffecaf';c.globalAlpha=.59*(1-p);c.lineWidth=1;c.stroke();
     }
   }else if(k==='tokyo'||k==='rooftop'){
     const tokyo=k==='tokyo';
     for(let i=0;i<32;i++){
       const x=362+535*seed(i),y=(tokyo?105:205)+(tokyo?37:58)*seed(i+16);
       c.fillStyle=i%2?'#ffda8c':'#8befff';c.globalAlpha=.78*pow(wave(t*.67+i),4);c.fillRect(x,y,3,4);
     }
     for(const [x,y] of (tokyo?[[546,133],[657,128],[854,141]]:[[546,254],[711,231]])){
       const neon=wave(t*.9+x)>.48?'#ee66bd':'#82e9ff';
       c.globalAlpha=.67;c.fillStyle=neon;c.fillRect(x,y,14,7);
       c.fillStyle='#fff';c.fillRect(x+frac(t*.42)*12,y,2,7);
       glow(c,x+7,y,24,15,neon,.22);
     }
     c.globalAlpha=1;
     if(tokyo){
       const p=frac((t+2)/39)*4;
       if(p<1){
         c.save();c.globalAlpha=clamp(Math.min(p,1-p)*8);c.translate(300+p*490,153);c.rotate(.048);
         for(let i=0;i<4;i++){
           c.fillStyle='#293361';c.fillRect(-i*28,0,27,7);c.fillStyle='#ffe6a6';
           for(let j=0;j<5;j++)c.fillRect(2-i*28+j*5,1,3,3);
         }c.restore();
       }
     }
   }else if(k==='cabin'){
     glow(c,720,151,44,30,'#ff8828',.23+.12*sin(t*8)+.06*wind);
     if(weather===3||!local){
       const depth=1+4*(1-Math.exp(-t/58));
       line(c,713,17,73,87,'#e6efff',.82,depth);line(c,716,16,87,39,'#dce5ff',.79,depth);
     }
   }else if(k==='train'){
     // Reflected ridges and station lamps move across the lit carriage windows.
     for(let i=0;i<32;i++){
       const x=285+i*14,y=254-25*pow(i/32,2),a=wave(t*2.6+i*.66);
       c.fillStyle='#132950';c.globalAlpha=.17+.26*a;c.fillRect(x,y,10,10+9*a);
       glow(c,x,y+4,7,16,'#a6efff',.41*pow(wave(t*3+i*.36),5));
     }
     // A station canopy and the tree line slide past in the reflections.
     c.save();c.beginPath();
     for(let i=0;i<29;i++){
       const u=i/28;
       c.rect(274+426*u,251-25*u*u,5+7*u,9+15*u);
     }
     c.clip();
     for(let i=0;i<18;i++){
       const x=258+465*frac(i/18-t*.105),y=267-24*pow((x-274)/426,2);
       c.fillStyle='#101e3e';c.globalAlpha=.4;
       c.beginPath();c.moveTo(x-8,y+5);c.lineTo(x,y-12-13*seed(i));c.lineTo(x+8,y+5);c.fill();
     }
     const stop=frac(t/58)*5;
     if(stop<1){
       c.translate(756-677*stop,224+28*stop);c.rotate(-.059);
       c.globalAlpha=.8;c.fillStyle='#273455';c.fillRect(0,0,169,5);
       c.fillStyle='#ffdb8c';c.fillRect(2,5,165,2);
       for(let i=0;i<7;i++){c.fillStyle='#273455';c.fillRect(i*27,7,4,24)}
     }
     c.restore();
     const p=frac(t/58)*5;
     if(p<1)for(let i=0;i<6;i++){
       const x=254+485*p-31*i;
       if(x<245)continue;
       glow(c,x,270-26*p,12,35,'#ffb451',.69*sin(p*Math.PI));
       glow(c,x,267-26*p,4,5,'#fff6b9',sin(p*Math.PI));
     }
   }else if(k==='library'){
     if(weather){
       c.save();c.beginPath();c.rect(630,65,200,250);c.clip();
       glow(c,740,149,154,222,'#13234c',weather===5?.67:.37);
       if(wet&&particles)for(let i=0;i<36;i++){
         const p=frac(t*(.16+.23*seed(i))+seed(i+6));
         line(c,636+184*seed(i+2),63+232*p,-1,13,'#b7faff',sin(p*Math.PI)*.55,1.4);
       }c.restore();
     }
     for(const [x,y] of [[606,279],[512,76],[573,185]]){
       const p=frac(t/14+x*.01)*5;
       if(p>=1)continue;
       c.save();c.translate(x,y);c.rotate(-.14);
       const w=27*cos(p*Math.PI),lift=21*sin(p*Math.PI);
       c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(w*.4,-10-lift,w,-6-lift);c.lineTo(w,-24-lift);c.quadraticCurveTo(w*.4,-25-lift,0,-18);c.closePath();
       c.fillStyle='#ffedbc';c.globalAlpha=.88*sin(p*Math.PI);c.fill();c.restore();
     }
   }else if(k==='reef'){
     if(weather)glow(c,398,49,740,423,'#032043',wet?.55:.27);
     for(let i=0;i<14;i++){
       const x=41+seed(i)*842,L=36+seed(i+9)*57,dx=15*sin(t*1.2+i)+4*wind;
       c.fillStyle=i%2?'#075964':'#11847f';c.globalAlpha=.8;
       c.beginPath();c.moveTo(x,h);c.bezierCurveTo(x-25,h-L*.32,x+dx+14,h-L*.69,x+dx,h-L);
       c.bezierCurveTo(x+dx+30,h-L*.58,x-5,h-L*.28,x+11,h);c.fill();
     }
     if(fine)for(let i=0;i<36;i++){
       const x=40+23*i;
       line(c,x,370+17*sin(x*.03+t),24,10*cos(x*.03+t),'#7affee',.23*wave(i+t),2);
     }
   }else if(k==='aurora'){
     for(let i=0;i<52;i++){
       const x=380+i*9,y=49+19*sin(t*.45+i*.11);
       glow(c,x,y,15,48+18*sin(i*.25+t),'#b379ff',.13*wave(t*.44+i*.12));
     }
   }else if(k==='starfall'){
     const p=frac(t/53)*6;
     if(p<1)for(let i=0;i<3;i++)glow(c,621+72*p+i*12,240+4*sin(t+i),9,3,'#ffe9b1',sin(p*Math.PI)*.78);
   }else if(k==='shrine'||k==='meadow'){
     if(fine&&!wet)for(let i=0;i<12;i++){
       const x=364+415*seed(i)+18*sin(t*.52+i),y=314+104*seed(i+5)+15*cos(t*.93+i);
       glow(c,x,y,5,6,'#faff84',.85*pow(wave(t*2+i),3));
     }
   }
   c.restore();
 }
 function details(c,k,t,h,particles,boost){
   c.save();
   const lamp=(x,y,r,color,speed=2)=>{
     const pulse=.5+.32*sin(speed*t+x)+.18*sin(4.7*t+y);
     glow(c,x,y,r,r*.9,color,.11+.3*pulse+boost*.26);
     glow(c,x,y,r*.27,r*.36,'#fffada',.15+.52*pulse);
   };
   const ripples=(x,y,w,H,color,count)=>{
     for(let i=0;i<count;i++){
       const p=frac(t*(.38+.24*seed(i))+seed(i+38)),r=p*(4+6*seed(i+41));
       c.beginPath();c.ellipse(x+w*seed(i+30),y+H*seed(i+60),r,r*.22,0,0,tau);
       c.strokeStyle=color;c.lineWidth=.85;c.globalAlpha=.46*(1-p);c.stroke();
     }
     c.globalAlpha=1;
   };
   switch(k){
    case 'cabin':
      for(let i=0;i<14;i++){
        const p=frac(t*.144+i/14);
        glow(c,820+78*p*p+6*sin(p*8+t*.8),32-46*p,6+30*p,9+16*p,'#e6eafa',.16*sin(Math.PI*p));
      }
      glow(c,730,183,93,15,'#ffd180',.12+.07*sin(t*2));
      break;
    case 'aurora':
      for(let i=0;i<54;i++){
        const x=358+i*8,y=257+8*sin(t*.42+x*.023);
        glow(c,x,y,14,24+12*sin(t*.35+i*.28),'#49ecca',(.05+.105*wave(t*.8+i*.31))*sin(Math.PI*i/54));
      }
      shimmer(c,t,521,249,275,42,'#91ffdf',42);break;
    case 'starfall':
      for(const x of [653,690,719,735,747,771,793]){
        glow(c,x,234,6,19,'#ffc581',.18+.3*wave(t*1.7+x));
        shimmer(c,t,x,221,9,26,'#ffdd9f',6);
      }
      glow(c,678,54,178,56,'#cba1ff',.07+.09*wave(t*.46));
      break;
    case 'train':
      for(let i=0;i<16;i++){
        const x=385+23*i;
        glow(c,x,249-(x-385)*.057,13,18,'#ffb647',.03+.28*pow(wave(.047*x-2.8*t),3));
      }
      lamp(881,158,41,'#ffb552',1.3);
      glow(c,889,222,38,35,'#ffae49',.19+.11*wave(2*t));
      break;
    case 'shrine':
      if(particles)ripples(426,400,325,66,'#ffcb9d',42);
      for(let i=0;i<5;i++)glow(c,506+19*sin(t*.29+i)+i*29,335+i*11,139,20,'#90c9ed',.11*wave(t*.53+i));
      break;
    case 'rooftop':{
      const a=.43*t;
      for(let i=0;i<22;i++){
        const u=a-i*.019,x=818+287*cos(u),y=57+61*sin(u)-.205*(x-818);
        if(x<770||x>860||y<27)glow(c,x,y,9,6,'#ffc2fe',.62*(1-i/22));
      }
      if(particles)ripples(235,402,359,63,'#92eeff',29);
      lamp(115,185,43,'#ffb767',1);break;
    }
    case 'tokyo':
      for(let i=0;i<3;i++){
        const p=frac(t*.056+i/3),x=340+480*p,y=154+5*sin(p*4);
        glow(c,x,y,8,3,i===1?'#ff3e6a':'#ffe2b3',.87*sin(Math.PI*p));
        glow(c,x,192,5,17,'#ffbeb1',.34*sin(Math.PI*p));
      }
      glow(c,741,51,7,7,'#ff4131',pow(wave(t*3),6));break;
    case 'sakura':
      glow(c,634,124,84,32,'#ffc07a',.11+.12*wave(t*.58));
      for(let i=0;i<10;i++){
        const p=frac(i/10+t*.13),w=7+22*p;
        line(c,640-w+sin(t+i)*6,182+p*47,w*2,0,'#fff1b8',sin(Math.PI*p)*.45,1.6);
      }break;
    case 'autumn':
      for(const [x,y,w,dx,dy] of [[342,272,90,9,25],[394,370,62,16,35],[522,353,182,25,33],[452,412,228,35,53]]){
        for(let i=1;i<=27;i++){
          const p=frac(seed(i)+t*(.7+seed(i+11)*.68)),u=x+seed(i+5)*w+dx*p;
          line(c,u,y+dy*p+7*sin(i),dx*.17,dy*.18,'#fff8e7',sin(p*Math.PI)*.55,1.2);
        }
        glow(c,x+w*.5+dx,y+dy,w*.69,14,'#ffeac8',.16+.09*sin(t*3+x));
      }break;
    case 'hawaii':
      // Sunlit surf travelling diagonally along the sloping shore.
      for(let i=0;i<4;i++){
        const p=frac(i*.25+t*.072);
        glow(c,546+70*p,318+35*p,147,6,'#ffedce',.23*sin(p*Math.PI));
      }
      shimmer(c,t,624,314,77,18,'#ffe7be',32);break;
    case 'library':
      for(const [x,y,r] of [[606,271,42],[665,225,24],[577,182,27],[514,74,24],[774,374,33],[932,276,29]])lamp(x,y,r,'#ffbf52');
      if(particles)for(let i=0;i<22;i++){
        const p=frac(i/22+t*.1);
        glow(c,517+p*146+18*sin(9*p+t*.7),312-94*p+9*sin(i),3,3,'#fff3a9',sin(Math.PI*p)*wave(i+t*3));
      }
      break;
    case 'reef':
      // Small fish turn together, with tails beating out of phase.
      for(let i=0;i<10;i++){
        const p=frac(t/37+seed(i)*.028),x=1040-1160*p+87*seed(i),y=211+36*sin(6*p+.3)+46*seed(i+7)+4*sin(t+i);
        c.save();c.translate(x,y);c.rotate(.18*cos(t+i));c.scale(.62+seed(i+12)*.5,.84);
        c.globalAlpha=.64*clamp(Math.min(p,1-p)*10);
        c.fillStyle='#095575';c.beginPath();c.ellipse(0,0,7,3,0,0,tau);c.fill();
        const tip=10+2*sin(8*t+i);
        c.beginPath();c.moveTo(4,0);c.lineTo(tip,-3.6);c.lineTo(tip,3.6);c.fill();
        c.fillStyle='#81eada';c.fillRect(-4,-2,7,.9);c.restore();
      }break;
    case 'meadow':
      for(let i=0;i<7;i++){
        const p=frac(t*.09+i/7);
        glow(c,229+440*p,335+14*sin(p*4),104,17,'#ffe68b',.17*sin(Math.PI*p));
      }
      if(particles)for(let i=0;i<4;i++){
        const x=485+i*83+37*sin(t*.54+i),y=375-52*wave(t*.93+i)+8*sin(t*2.2+i);
        c.save();c.translate(x,y);c.rotate(.45*cos(t+i));c.fillStyle=i%2?'#ffeab2':'#ffb347';
        for(const side of [-1,1]){
          c.beginPath();c.ellipse(side*3,-2,1+3*wave(t*13+i),5,side*.6,0,tau);c.fill();
        }c.restore();
      }break;
   }
   c.restore();
 }

 function glow(c,x,y,w,h,color,a){
   if(a<=0)return;
   c.save();c.translate(x,y);c.scale(w,h);
   const g=c.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,color);g.addColorStop(1,color+'00');
   c.globalAlpha=clamp(a);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
 }
 function line(c,x,y,w,dy,color,a,width=1){
   c.strokeStyle=color;c.globalAlpha=clamp(a);c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y+dy);c.stroke();c.globalAlpha=1;
 }
 function shimmer(c,t,x,y,w,h,color,count=40){
   for(let i=1;i<=count;i++){
     const z=seed(i*9),p=t*(1.8+seed(i)*2)+i*83;
     const xx=x+(seed(i+9)-.5)*w*(.6+z)+sin(p*.53)*(1+4*z);
     const yy=y+h*z+.65*sin(p*.71);
     line(c,xx,yy,(2+z*7)*(.7+seed(i*3)),sin(p)*.24,color,.57*pow(wave(p),3),.45+z*.68);
   }
 }
 function beacon(c,t,boost){
   // A turning lens, with a foreshortened shaft of light in the sea mist.
   const phase=t*tau/13-.45,heading=cos(phase),front=sin(phase);
   const gleam=pow(Math.max(0,front),14);
   const span=heading*398, strength=.64+.44*front+.45*boost;
   // Soften the painted golden haze when the moving light faces elsewhere.
   c.save();
   for(const side of [-1,1]){
     c.save();c.translate(751.7,45.6);c.scale(side,1);
     const mist=c.createLinearGradient(13,0,132,0);
     mist.addColorStop(0,'#172b4a');mist.addColorStop(.46,'#1a3151cf');mist.addColorStop(1,'#16325900');
     c.fillStyle=mist;
     for(let i=0;i<10;i++){
       const r=.65+.065*i;
       c.globalAlpha=.18;
       c.beginPath();c.moveTo(14,-7*r);c.lineTo(142,15-19*r);
       c.lineTo(142,15+19*r);c.lineTo(14,7*r);c.fill();
     }
     c.restore();
   }
   c.restore();
   c.save();c.translate(751.7,45.6);c.globalCompositeOperation='screen';
   if(Math.abs(span)>5){
     const g=c.createLinearGradient(0,0,-span,0);
     g.addColorStop(0,'#ffcf78');g.addColorStop(.16,'#ffd887bd');g.addColorStop(.56,'#ffe9ac60');g.addColorStop(1,'#ffecc000');
     c.fillStyle=g;
     const drop=front*42+22,width=12+Math.abs(heading)*30;
     for(let i=1;i<=20;i++){
       const r=i/20;
       c.globalAlpha=strength*(1-r*r)/11;
       c.beginPath();c.moveTo(0,-4*r);c.lineTo(-span,drop-width*r);c.lineTo(-span,drop+width*r);c.lineTo(0,4*r);c.fill();
     }
   }
   c.globalAlpha=1;
   glow(c,0,0,39+gleam*33,29+gleam*23,'#ffb34d',.23+gleam*.52+boost*.5);
   glow(c,0,0,15,12,'#ffedac',.42+.29*front+boost);
   glow(c,0,0,94,2.2,'#ffe8b4',gleam*.45+boost*.27);
   c.restore();
 }
 function vessel(c,t){
   // The waterline meets the headland at x=633. The hull stays offshore.
   const p=frac((t+8)/128),x=628-680*p,y=153.5+1.45*sin(t*.23)+.56*sin(t*1.94);
   if(x< -40)return;
   const fade=clamp((620-x)/25);
   c.save();c.beginPath();c.rect(0,112,627,60);c.clip();
   for(let i=0;i<28;i++){
     const d=i*1.55,spread=sin(i*37.3)*(.3+d*.05);
     line(c,x+11+d,y+spread+.34*sin(t*3+i),2+seed(i)*5,-.12,'#d2f1ff',fade*(1-i/28)*(.24+.2*sin(i+t*3)),.64);
   }
   for(let i=0;i<8;i++){
     line(c,x+1+sin(i*3+t*3)*1.8,y+1+i*1.25,1+4*wave(i+t*2),.06,'#ffd485',fade*(8-i)*.058*wave(i*3+t*3));
   }
   c.translate(x,y);c.rotate(.028*sin(t*1.94+.8)+.012*sin(t*3.1));c.globalAlpha=fade;
   function shape(d,color){c.fillStyle=color;c.fill(new Path2D(d))}
   shape('M-17 -5 Q-5 -3 15 -4 L13 -.3 Q1 1 -13 0Z','#08182a');
   shape('M-14 -3.4 L14 -3.1 14 -2.4 -13 -2.7Z','#8e4c39');
   shape('M-9 -4 L-8 -7 -3 -7 -3 -11 5 -11 6 -7 11 -7 11 -4Z','#25354a');
   shape('M-4 -11.4 H6 L6 -10.5 H-4Z M-16 -5 L15 -4 -13 -4Z','#c0b699');
   shape('M1 -11 L1.4 -19 2 -11Z M-3 -14 H5 V-13.5 H-3Z M7 -7 V-10 H9 V-7Z','#101f33');
   c.fillStyle='#ffdf9b';
   for(const i of [-2.5,.1,2.7])c.fillRect(i,-10,1.7,1.8);
   for(const i of [-6,-3,0,3,6])c.fillRect(i,-6.2,1.35,.86);
   c.fillStyle='#fff8cb';c.fillRect(1,-19,1.15,1.1);
   glow(c,1,-9,8,5,'#ffb45b',.39*fade);
   glow(c,1.5,-18.4,3.5,3.5,'#fff7d1',.58*fade);
   glow(c,-10,-5,2.3,2.3,'#ff6b46',.96*fade);
   c.restore();
 }
 function steam(c,t){
   for(let i=0;i<18;i++){
     const p=frac(t/9+i/18),r=9+43*p;
     glow(c,858-241*p+7*sin(p*7),114-51*(1-Math.exp(-6*p))+16*sin(p*4.9+i*.1),r*1.55,r,'#d0d9f5',.12*sin(Math.PI*p));
   }
 }
 function sparks(c,t,x,y,w,h,color,count){
   for(let i=0;i<count;i++){
     const p=frac(i*.618+t*(.023+seed(i)*.042));
     const a=pow(sin(p*Math.PI),2)*(.35+.4*wave(i+t*1.5));
     const u=x+w*seed(i+21)+12*sin(i+t*.5),v=y+h*(1-p);
     glow(c,u,v,3.5,3.5,color,a*.55);
     line(c,u,v,1.4,0,color,a,1.35);
   }
 }
 function foliage(c,t,h,petals){
   for(let i=0;i<26;i++){
     const depth=seed(i+54),p=frac(seed(i)+t*(.044+depth*.069)),angle=i+p*11;
     const x=seed(i+15)*1120-130*p+sin(angle)*18,y=p*(h+40)-20;
     c.save();c.translate(x,y);c.rotate(.8*sin(angle)+p*4+i);
     const size=(petals?3:4)+depth*5;
     c.scale(size*(.23+.77*Math.abs(cos(angle*.76))),size*.6);
     c.globalAlpha=.47+depth*.44;
     c.fillStyle=petals?(i%2?'#ffd6e8':'#ff9cb9'):['#e44818','#ffbf46','#e6802f'][i%3];
     c.beginPath();c.moveTo(-1,0);c.bezierCurveTo(-.3,-1.05,.68,-.79,1,.06);c.bezierCurveTo(.35,.94,-.47,.66,-1,0);c.fill();c.restore();
   }
 }
 // Distant haze moves slowly. Foreground elements have independent trajectories.
 function atmosphere(c,k,t,h,particles){
    const warmth=['cabin','library','autumn','shrine','train'].includes(k);
    const color=warmth?'#ffc18b':k==='reef'?'#62ffdf':k==='sakura'?'#ffdee5':'#a1dfff';
    c.save();c.globalCompositeOperation='screen';
    for(let i=1;i<=9;i++){
      const x=frac(seed(17*i)+t*(.002+seed(i)*.002))*1320-180;
      glow(c,x,h*(.32+.27*seed(i+8)),165+42*seed(i),h*(.03+.1*seed(i+23)),color,.032+.035*wave(i+t*.43));
    }
    if(k==='reef'||k==='meadow'||k==='library'||k==='shrine'){
      for(let i=0;i<9;i++){
        const x=480+41*i+21*sin(t*.3+i),d=k==='library'?-170:125;
        const g=c.createLinearGradient(x,0,x,h);g.addColorStop(0,color);g.addColorStop(1,color+'00');
        c.fillStyle=g;c.globalAlpha=.052*wave(t*.6+i);
        c.beginPath();c.moveTo(x,0);c.lineTo(x+d,h);c.lineTo(x+d+75,h);c.lineTo(x+22,0);c.fill();
      }
    }
    if(k==='tokyo'||k==='rooftop'){
      const x=frac(t*.035)*1070-50;
      glow(c,x,h*.22,5,3,'#ff767f',.32+.58*wave(7*t));
      line(c,x-18,h*.22,18,0,'#fcb9c2',.25,1);
    }
    c.restore();
 }
 function foreground(c,k,t,h){
   if(['cabin','train','aurora','starfall'].includes(k))for(let i=0;i<27;i++){
     const z=seed(i+19),p=frac(seed(i)+t*(.025+.044*z));
     const x=seed(i*31)*960+14*sin(t*.8+i)+p*40;
     if(k==='starfall'||k==='aurora')glow(c,x,h*.6*seed(i),2,2,'#cbeaff',.42*wave(t+i));
     else glow(c,x,p*h,1+z*3,1+z*3,'#fff7ed',sin(p*Math.PI)*.58);
   }
   if(k==='meadow'||k==='autumn'){
     for(let i=1;i<46;i++){
       const x=seed(i)*980,H=h*(.03+.08*seed(i+4)),dx=H*(.34+.19*sin(t*1.6+i*.46));
       c.save();c.strokeStyle=k==='autumn'?'#6d4024':'#214738';c.globalAlpha=.53;
       c.lineWidth=.85+seed(i+3)*1.8;c.beginPath();c.moveTo(x,h);c.quadraticCurveTo(x+3,h-H*.8,x+dx,h-H);c.stroke();c.restore();
     }
   }
 }
 function paint(c,k,t,h,boost,particles){
   switch(k){
     case 'coast':
       beacon(c,t,boost);
       if(particles){shimmer(c,t,561,147,64,37,'#fff5ca',64);shimmer(c,t,431,155,230,16,'#9fdcfe',38)}
       vessel(c,t);break;
     case 'cabin':
       for(const [x,y,r] of [[720,126,35],[735,154,56],[658,191,18],[799,153,21]])
         glow(c,x,y,r,r*.88,'#ffaf4b',.19+.09*wave(t*3+x)+.04*sin(8*t)+boost*.54);
       break;
     case 'train':
       steam(c,t);glow(c,881,159,55,48,'#ffac52',.2+.08*sin(t*2.3));break;
     case 'hawaii':
       if(particles)shimmer(c,t,114,293,94,134,'#ffe39a',78);
       break;
     case 'shrine':
       for(const [x,y] of [[903,228],[828,310],[563,287]]){
         glow(c,x,y,47,52,'#ffbe61',.23+.08*sin(t*2+x)+.04*sin(t*4.5)+boost*.68);
       }
       if(particles)shimmer(c,t,557,394,37,75,'#ffcc84');break;
     case 'sakura':case 'autumn':
       if(particles){foliage(c,t,h,k==='sakura');if(k==='sakura')shimmer(c,t,625,191,147,35,'#ffdca1')}
       break;
     case 'tokyo':case 'rooftop':
       if(k==='tokyo'&&particles){
         for(const [x,w,color] of [[475,100,'#ffad94'],[746,46,'#ffc76c'],[650,68,'#8beeff']])shimmer(c,t,x,193,w,40,color);
       }else if(k==='rooftop'){
         glow(c,762,95,182,68,'#fb6aff',.11+.08*sin(t*.7));
         if(particles)shimmer(c,t,465,398,133,68,'#df91ff',18);
       }
       break;
     case 'reef':
       for(let i=0;i<8;i++){
         const x=170+i*47+15*sin(.51*t+i);
         glow(c,x,48,42,140,'#91ffff',.09*wave(i*2+t*.83));
       }
       if(particles)for(let i=0;i<23;i++){
         const z=frac(seed(i)+t*(.045+.049*seed(i+4))),x=120+seed(i+12)*747+sin(16*z+i)*9;
         c.beginPath();c.arc(x,473-z*440,1.3+z*3.7*seed(i),0,tau);
         c.strokeStyle='rgba(201,253,255,'+(.53*sin(z*Math.PI))+')';c.lineWidth=.85;c.stroke();
       }break;
     case 'library':case 'meadow':
       if(particles)sparks(c,t,90,k==='library'?50:200,799,k==='library'?386:260,'#ffea98',54);
       break;
     case 'aurora':
       for(let i=0;i<154;i++){
         const x=105+i*4.6,v=sin(x*.012+t*.47)+.42*sin(x*.033+t*.74);
         const y=76+v*21,gradient=c.createLinearGradient(x,0,x,y);
         gradient.addColorStop(0,'#57f8dc00');gradient.addColorStop(.72,'#5cffe3');gradient.addColorStop(1,'#5cffe300');
         line(c,x,y,31+v*8,-y,gradient,.065*wave(x*.031+t*.48),8);
       }
       break;
     case 'starfall':
       if(particles){
         for(let i=0;i<70;i++)glow(c,seed(i)*960,seed(i+8)*144,1.6,1.6,'#e3f7ff',pow(wave(t*(.6+seed(i))+i),4));
         const n=Math.floor(t/6),p=frac(t/6)*5;
         if(p<1){
           const x=440+seed(n+8)*438-p*174,y=11+seed(n+4)*44+98*p;
           const g=c.createLinearGradient(x,y,x+91,y-51);g.addColorStop(0,'#fff');g.addColorStop(1,'#bcdaff00');
           line(c,x,y,91,-51,g,sin(p*Math.PI),1.6);glow(c,x,y,5,5,'#f2fbff',sin(p*Math.PI));
         }
       }break;
   }
 }
})();
