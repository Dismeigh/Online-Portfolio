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
 return {install,sample,illuminate,get interval(){return [32,15,15][tier]},get scale(){return [.64,1,1.35][tier]},get light(){return !tier}};
})();
// One clock for the visible landscapes. Coordinates follow the original picture,
// including its aspect ratio and object-position, even in the portrait viewer.
(()=>{
 const tau=2*Math.PI,{sin,cos,pow}=Math,root=document.documentElement;
 const frac=x=>x-Math.floor(x),seed=i=>frac(sin(i*127.1+31)*43758.5453);
 const wave=x=>.5+.5*sin(x), clamp=x=>Math.max(0,Math.min(1,x));
 const active=new Set(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let frame,last=-100,elapsed=0,painting=false;
 function enabled(){return !document.hidden&&!reduce.matches&&!root.matches('.dw-no-drift,.dw-still,.dw-economy,.rf-battery,.rf-low,.calm')}
 function schedule(){
   if(!enabled()||!active.size){
     cancelAnimationFrame(frame);frame=0;last=-100;
     for(const v of active){
       v.style.visibility="hidden";
       if(v.dataset.scene==='evening')v.parentElement?.querySelector('.still-sail')?.style.removeProperty('display');
     }
   }else if(!frame)frame=requestAnimationFrame(tick);
 }
 // Other views have no landscape canvas. Keep glass responsive at low cost.
 setInterval(()=>{
   if(active.size||!enabled()||!document.querySelector('#root .wrap .glass'))return;
   elapsed+=.5;DWRender.illuminate(elapsed);
 },500);
 // Reuse the completed hero for its wallpaper. Both use the same
 // artwork coordinates even when their CSS crops differ.
 const paintedViews=new Map();
 function tick(ms){
   frame=0;
   DWRender.sample(ms);
   if(ms-last>=DWRender.interval-.6){
     elapsed+=Math.min(64,ms-last)/1000;last=ms;
     const cinema=document.querySelector('#dwCinema[open]'),gallery=document.querySelector('#themeStudio[open]');
     if(!cinema)DWRender.illuminate(elapsed);
     painting=true;
     paintedViews.clear();
     const ordered=Array.from(active).sort((a,b)=>Number(!!a.wall)-Number(!!b.wall));
     for(const v of ordered){
       if(cinema&&!cinema.contains(v))continue;
       if(gallery&&!gallery.contains(v))continue;
       if(v.wall&&ms-v.updated<83)continue;
       if(!v.wall&&!v.preview&&ms-v.updated<15)continue;
       if(v.preview&&ms-v.updated<110)continue;
       const key=v.dataset.scene;
       v.draw(elapsed,v.wall?paintedViews.get(key):null);v.updated=ms;
       if(v instanceof Landscape&&!v.wall&&!v.preview&&v.canvas)paintedViews.set(key,v.canvas);
     }
     paintedViews.clear();painting=false;
   }
   schedule();
 }
 const fit=new ResizeObserver(entries=>{
   for(const {target:v} of entries){
     if(v.canvas&&v.isConnected){
       const css=getComputedStyle(v.image);
       v.canvas.style.objectPosition=css.objectPosition;
       if(v.canvas.style.objectFit!==css.objectFit||v.layoutWidth!==v.clientWidth||v.layoutHeight!==v.clientHeight)v.lite=null;
     }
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
     const particles=!DWRender.light&&!root.classList.contains('dw-no-specks'),wind=t*speed;


     c.save();c.globalCompositeOperation='screen';
     if(type==='orbit'||type==='cafe'||type==='dust'||type==='water'){c.restore();return}
     // Soft banks crossing at different speeds, fading before the horizon.
     for(let j=0;j<2;j++){
       const x=(frac(wind*(.016+j*.012)+.21+j*.58)*1.9-.45)*w;
       for(let i=0;i<9;i++){
         const dy=seed(i+50*j)*.036+.015*sin(.39*t+i);
         glow(c,x+w*(i-4)*.047,h*(.18+j*.21+dy),w*(.1+seed(i)*.1),h*(.022+.05*seed(i+9)),color,(.039)*(.68+.3*sin(t*.3+i)));
       }
     }
     if(type==='ribbon'){
       for(let i=0;i<55;i++){
         const u=i/54,x=w*u,y=h*(.105+.034*sin(u*8+wind));
         glow(c,x,y,w*.045,h*.11,color,.063*wave(u*10+wind));
       }
     }
     if(particles&&['stars','ribbon','marine'].includes(type)){
       for(let i=0;i<54;i++){
         const x=seed(i+96)*w,y=seed(i+55)*h*.48,a=pow(wave(t*(.6+seed(i+23))+i),5)*.85;
         c.fillStyle='#eff7ff';c.globalAlpha=a;c.beginPath();c.arc(x,y,.45+seed(i)*.63,0,tau);c.fill();
         if(i%9===0)glow(c,x,y,4,4,color,a*.75);
       }
     }
     c.restore();
     const k=this.dataset.scene,wx=Number(this.dataset.weather);
     const fallback=this.dataset.local==='false';
     if(!this.wall&&!root.classList.contains('dw-no-specks')){
       if(wx===3||(fallback&&k==='cabin'))snowfall(c,t,w,h);
       const level=sceneRain(k,wx,+this.dataset.code);
       if(level>=0)rainField(c,t,w,h,level,DWRender.light);
     }
     if(this.dataset.scene==='evening'){
       const sail=this.parentElement.querySelector('.still-sail');if(sail)sail.style.display='none';
     }
     if(['woven','slate','evening'].includes(this.dataset.scene))quietMotion(c,t,this.dataset.scene,w,h);
     if(!particles)return;
     if(['woven','slate','evening'].includes(this.dataset.scene)&&+this.dataset.weather<2){
       c.save();c.scale(w/960,h/430);flyby(c,t,430,this.dataset.scene);c.restore();
     }
   }
 }
 customElements.define('dw-canopy',Canopy);
 // Sample bright, local features of the actual scene once. The sparse
 // response map keeps changing light attached to a window, star or leaf.
 const highlights={
   // material, left, top, right, bottom, tint, maximum accents
   cabin:['ember',586,86,935,202,'#ffbc66',61],
   library:['ember',14,119,484,458,'#ffbc67',67],
   cafe:['glass',14,12,507,221,'#fff0bf',55],
   shrine:['ember',446,192,942,371,'#ffab5c',49],
   kyoto:['ember',327,193,863,311,'#ffd589',53],
   lanterns:['ember',147,38,837,310,'#ffd393',47],
   tokyo:['neon',211,82,933,175,'#ffdfff',96],
   rooftop:['neon',175,120,953,357,'#debcff',104],
   coast:['star',232,8,748,91,'#bcdfff',25],
   starfall:['star',163,8,951,132,'#ded5ff',65],
   orbit:['star',73,9,600,139,'#a9d4ff',47],
   observatory:['star',22,6,591,223,'#d6d8ff',87],
   aurora:['star',181,6,928,108,'#cdfff8',54],
   tide:['star',38,6,643,182,'#c8ddff',64],
   hawaii:['leaf',696,312,958,471,'#ffb874',54],
   bungalow:['ember',618,169,938,270,'#ffc474',42],
   meadow:['leaf',69,307,945,472,'#ffe57e',162],
   autumn:['leaf',5,12,948,224,'#ffc467',138],
   springs:['leaf',458,137,934,246,'#fff4c1',64],
   reef:['coral',151,250,944,473,'#a1ffed',141]
 };
 const highlightCache=new Map();
 function locateHighlights(img,key){
   if(!highlights[key])return null;
   if(highlightCache.has(key))return highlightCache.get(key);
   const [kind,left,top,right,bottom,tint,limit]=highlights[key];
   const tile=document.createElement('canvas');
   tile.width=960;tile.height=Math.round(960*img.naturalHeight/img.naturalWidth);
   const brush=tile.getContext('2d',{willReadFrequently:true});
   brush.drawImage(img,0,0,960,tile.height);
   const values=brush.getImageData(0,0,960,tile.height).data;
   const points=[],stride=kind==='star'?18:13;
   const luminance=i=>.27*values[i]+.61*values[i+1]+.12*values[i+2];
   for(let x0=left;x0<right;x0+=stride)for(let y0=top;y0<bottom;y0+=stride){
     let best=kind==='star'?49:24,point;
     for(let y=y0;y<Math.min(bottom,tile.height-2,y0+stride);y++){
       for(let x=x0;x<Math.min(right,958,x0+stride);x++){
         const i=(x+960*y)*4,l=luminance(i);
         if(l<94||kind==='ember'&&values[i]<values[i+2]+39)continue;
         const contrast=l-(luminance(i-7680)+luminance(i+7680)+luminance(i-8)+luminance(i+8))*.25;
         if(contrast>best){best=contrast;point=[x,y,best]}
       }
     }
     if(point)points.push(point);
   }
   points.sort((a,b)=>b[2]-a[2]);points.length=Math.min(limit,points.length);
   const result={points,kind,tint};
   if(highlightCache.size>=6)highlightCache.delete(highlightCache.keys().next().value);
   highlightCache.set(key,result);return result;
 }
 function relight(c,material,t){
   if(!material)return;
   const {points,kind,tint}=material;
   c.save();c.globalCompositeOperation='screen';c.fillStyle=tint;
   for(let i=0;i<points.length;i++){
     const [x,y,contrast]=points[i];
     const drift=x*.034+y*.071+t*.94;
     let pulse,width,height;
     switch(kind){
       case 'leaf':
         pulse=pow(wave(drift+sin(t*.85+x*.009)+.31*sin(i+4*t)),4);
         width=1.6+seed(i)*2.8;height=.68;break;
       case 'coral':
         pulse=pow(wave(x*.046+t*1.25+sin(y*.067-t)),5);width=2.1;height=1.1;break;
       case 'ember':
         pulse=.46+.24*sin(t*2.04+x)+.17*sin(t*5.28+y)+.11*sin(9*t+i);
         width=2.7;height=1.5;break;
       case 'glass':
         pulse=pow(wave(x*.073+t*.81+sin(i+t*.48)),5);width=.84;height=2.3;break;
       case 'neon':
         pulse=pow(wave(t*.84+x*.018+Math.floor(y/12)),3);width=1.25;height=1.8;break;
       default:
         pulse=pow(wave(t*(.62+seed(i))+x*4.7+y),6);width=1.05;height=1.05;
     }
     if(pulse<.035)continue;
     c.globalAlpha=.68*pulse*clamp(contrast/108);
     c.fillStyle=tint;
     c.beginPath();c.ellipse(x+.5,y+.5,width,height,kind==='leaf'?sin(i)+.22*sin(drift):0,0,tau);c.fill();
     if(kind==='star'&&i<12){
       const r=1+3.5*pulse;
       c.fillRect(x+.25,y+.5-r,.52,2*r);c.fillRect(x+.5-r,y+.25,2*r,.52);
     }
     if(kind==='ember'||kind==='neon'||i<14)glow(c,x,y,width*4,height*4,tint,.38*pulse);
   }
   c.restore();
 }
 // Small-scale motion at the focal point of each composition.
 // Emitted trails are evaluated at their birth time so the upper part
 // continues its original drift when the breeze changes direction.
 function thermal(c,t,x,y,dx,dy,width,speed,tint,opacity){
   c.save();c.globalCompositeOperation='screen';c.lineCap='round';
   for(let j=0;j<4;j++){
     const phase=t*speed+j*.8;
     let px=x,py=y;
     for(let i=0;i<=28;i++){
       const u=i/28,birth=phase-u*6.2,eddy=sin(birth*1.28)+.39*sin(birth*2.8);
       const a=x+dx*u*u+width*(.13*(j-1.5)+u*.48*eddy+.14*sin(9*u+birth));
       const b=y-dy*u+u*width*.13*cos(birth);
       if(i){
         const fade=opacity*pow(sin(u*Math.PI),.8)*(.73+.21*sin(birth+j));
         for(const size of [.52,.19,.047]){
           line(c,px,py,a-px,b-py,tint,fade*(size>.3?.16:size>.1?.28:.5),.38+width*(.29+u)*size);
         }
       }
       px=a;py=b;
     }
   }
   c.restore();
 }
 function cafeWindow(c,img,t,level){
   c.save();c.beginPath();c.moveTo(0,0);c.lineTo(449,0);c.lineTo(448,291);c.lineTo(0,468);c.clip();
   const rain=!root.classList.contains('dw-no-specks');
   if(rain){
     c.save();c.scale(1.55,1.55);
     rainField(c,t,290,303,level,DWRender.light);
     c.restore();
   }
   // Travelling headlights and the longer reflected path on the wet road.
   const p=frac(.09+t/13.2),x=10+430*p,y=246-64*p,a=sin(p*Math.PI);
   for(const dx of [-9,9]){
     glow(c,x+dx,y,31,19,'#ffb967',a*.59);
     glow(c,x+dx,y,7,6,'#fffaca',a);
     glow(c,x+dx,y+52,14,65,'#fb9557',a*.48);
   }
   for(let i=0;rain&&i<(DWRender.light?30:52+level*6);i++){
     const u=frac(seed(i)+t*(.10+.093*seed(i+85))),r=1.6+2.3*seed(i+2);
     const fall=Math.max(0,(u-.29)/.71);
     const X=8+430*seed(i+99)+1.7*sin(fall*9+i),Y=18+124*seed(i+14)+267*fall*fall;
     const h=r*(1.08+fall*.9),length=Math.min(37,267*fall*fall);
     c.save();c.globalAlpha=clamp(Math.min(u,1-u)*7);
     const g=c.createLinearGradient(X,Y-length-1,X,Y);
     g.addColorStop(0,'#aeddff00');g.addColorStop(1,'#bae3ff73');
     c.strokeStyle=g;c.lineWidth=r*.58;c.beginPath();c.moveTo(X-1,Y-length);
     c.quadraticCurveTo(X+2,Y-.35*length,X,Y);c.stroke();
     c.beginPath();c.ellipse(X,Y,r,h,0,0,tau);c.strokeStyle='#171536aa';c.lineWidth=.8;c.stroke();
     c.clip();c.translate(X,Y);c.rotate(Math.PI);
     c.drawImage(img,(X-12)*img.naturalWidth/960,(Y-14)*img.naturalWidth/960,22,25,-r,-h,2*r,2*h);
     c.fillStyle='#e7fbff';c.beginPath();c.arc(.25*r,h*.62,.27*r,0,tau);c.fill();
     c.restore();
   }
   c.restore();
   thermal(c,t,655,260,-22,113,31,1.32,'#ffecd3',.17);
   glow(c,474+92*p,408,29,57,'#ffc583',.16*a);
 }
 function runoff(c,t,source,landing,tint){
   const [x,y]=source,[X,Y]=landing,p=frac(t*.59+seed(x));
   if(p<.52){
     const u=p/.52;
     line(c,x+(X-x)*u,y+(Y-y)*u*u,0,-1-11*u,'#d2ecff',.69*sin(Math.PI*u)**.4,1.12);
   }else{
     const u=(p-.52)/.48;
     for(let i=-3;i<=3;i++){
       const q=clamp(u*2.45);
       line(c,X+i*3*q,Y-30*q*(1-q)*seed(i+40),.4,1.2,tint,.73*(1-q),.93);
     }
     for(let i=-1;i<=1;i+=2){
       const dx=i*Math.sqrt(u)*16;
       line(c,X+dx,Y+sin(4*u+i)*1.6,-dx*.58,0,tint,.68*(1-u),.96);
     }
   }
 }
 const wetStreets=new Map();
 function streetRain(c,k,t,level){
   if(!wetStreets.has(k))wetStreets.set(k,new Path2D(mirrors[k][2]));
   const top=mirrors[k][0],n=(DWRender.light?24:51)+level*11;
   c.save();c.clip(wetStreets.get(k));
   for(let i=0;i<n;i++){
     const z=seed(i+251),age=frac(t*(1.7+.94*seed(i+71))+seed(i+31));
     const x=170+668*seed(i+142),y=top+z*(473-top);
     const r=(2+10*z)*Math.sqrt(age),fade=(1-age)**2;
     c.strokeStyle=k==='kyoto'&&i%3===0?'#ffdbab':'#d4eaff';
     c.globalAlpha=.67*fade;c.lineWidth=.65+.52*z;
     c.beginPath();c.ellipse(x,y,r,r*.21,0,0,tau);c.stroke();
     if(age<.23)line(c,x,y,1,-(2+6*z)*sin(age*13),c.strokeStyle,.75*fade,1);
   }
   c.restore();
 }
 function cityMotion(c,k,t,wet){
   c.save();
   if(k==='kyoto'){
     // Silk tassels pivot at the bottom seam of each paper lantern.
     for(const [x,y,len] of [[455,284,13],[807,274,19],[544,294,9],[730,285,11]]){
       const phase=1.97*t-x*.009;
       const swing=.29*sin(phase)+.12*sin(1.51*phase+.8);
       const dx=len*sin(swing);
       for(let j=-2;j<=2;j++){
         c.strokeStyle=j%2?'#a63925':'#ffae50';c.lineWidth=.75;
         c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+dx*.81,y+len*.74,x+dx+j*.79+sin(phase-.5),y+len*cos(swing));c.stroke();
       }
       glow(c,x-dx*.9,y+85,7,48,'#ffb661',.28+.17*sin(phase));
     }
     runoff(c,t,[351,241],[353,387],'#ffd396');
     runoff(c,t+.4,[767,247],[763,404],'#ffc77e');
   }else if(k==='shrine'){
     for(const [x,y,X,Y] of [[565,103,556,412],[624,139,616,413],[818,116,803,424],[491,79,479,435]]){
       runoff(c,t,[x,y],[X,Y],'#c9eaff');
     }
     for(let i=0;i<8;i++){
       const p=frac(.65*t+seed(i)),y=325+7*i,x=637+129*seed(i+3);
       line(c,x,y,3,7*p,'#bce3ff',.54*sin(p*Math.PI),1.1);
       glow(c,x,y+7*p,10,1.1,'#eecdb8',.31*wave(i+t*2));
     }
   }else if(k==='rooftop'){
     // The fan is behind its guard. A pulse circles the elevated track
     // and shows up again on the wet terrace.
     c.save();c.translate(35,338);c.scale(.68,1);
     c.fillStyle='#151628';c.beginPath();c.arc(0,0,44,0,tau);c.fill();
     c.save();c.rotate(t*3.8);
     for(let i=0;i<5;i++){
       c.rotate(tau/5);c.fillStyle='#343046';c.beginPath();c.moveTo(0,0);
       c.bezierCurveTo(-18,-13,-15,-39,4,-41);c.quadraticCurveTo(20,-33,0,0);c.fill();
     }
     c.restore();c.strokeStyle='#645770';c.lineWidth=.86;
     for(let r=7;r<=45;r+=5.3){c.beginPath();c.arc(0,0,r,0,tau);c.stroke()}
     for(let i=0;i<6;i++){c.rotate(Math.PI/6);line(c,-44,0,88,0,'#80648a',.62,1)}
     glow(c,0,0,8,9,'#ffc1fb',.7);c.restore();
     for(let j=0;j<18;j++){
       const a=t*.73-j*.014,x=811+268*cos(a),y=63+61*sin(a)-.19*(x-811);
       if((x<772||x>858||y<34)&&y>0)glow(c,x,y,10,5,'#ffccff',.82*(1-j/18));
       if(!j)glow(c,470+(x-813)*.48,431,29,47,'#f769ff',.31*wave(a));
     }
     if(wet)runoff(c,t,[229,241],[238,414],'#abf6ff');
   }
   c.restore();
 }
 // A gust travels from stem to tip. Each smaller branch inherits the
 // accumulated deflection of its parent, with a softer delayed response.
 function canopyEdge(c,t,k){
   const oak=k==='meadow';
   const stems=oak?[[642,129,382,156,-41],[546,51,320,71,-20]]:
     [[0,34,331,103,-68],[591,0,415,104,-7],[28,183,158,189,-50]];
   c.save();c.lineCap='round';
   for(const [x,y,X,Y,bow] of stems){
     const sign=Math.sign(X-x),n=13;
     let px=x,py=y;
     for(let j=1;j<=n;j++){
       const u=j/n,tick=t*.96-1.58*u+x*.009;
       const breeze=sin(tick)+.47*sin(tick*2.25+1)+.24*cos(.63*t+Y);
       const a=x+(X-x)*u+u*u*breeze*5,b=y+(Y-y)*u+4*bow*u*(1-u)+u*u*breeze*7;
       line(c,px,py,a-px,b-py,oak?'#514322':'#452636',.9,.72+(1-u)*4);
       px=a;py=b;
       const side=j%2?1:-1,length=12+seed(j+x)*22;
       const tx=a+sign*length,ty=b+side*length*.47+breeze*3;
       line(c,a,b,tx-a,ty-b,'#462840',.83,1.17);
       for(let m=0;m<7;m++){
         const id=39*j+x+17*m,r=seed(id+67);
         const v=.23+seed(id)*.92,lx=a+(tx-a)*v,ly=b+(ty-b)*v;
         const angle=side*.75+1.4*sin(m*17+j)+breeze*.21+.24*sin(t*2.36-u*3+id);
         c.save();c.translate(lx,ly);c.rotate(angle);c.scale(sign,1);
         const tones=oak?['#4b5516','#727525','#9c9225','#bcad44']:['#96211a','#db401f','#f65321','#ff9325'];
         c.fillStyle=tones[Math.floor(r*4)];
         const l=7+11*r,w=4+2*r;
         c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(l*.46,-w*1.6,l,0);
         c.quadraticCurveTo(l*.34,w,0,0);c.fill();
         if(!oak)for(const d of [-1,1]){
           c.beginPath();c.moveTo(0,0);c.lineTo(.57*l,d*w*1.1);c.lineTo(l*.45,0);c.fill();
         }
         c.restore();
       }
     }
   }
   c.restore();
 }
 function driftLeaves(c,t,petals){
   c.save();
   for(let i=0;i<22;i++){
     const p=frac(t/(9+seed(i+71)*5)+seed(i*41)),u=clamp(p/.68);
     const depth=seed(i+27),phase=5*u+i*.84;
     const release=petals?565+237*seed(i+29):270+240*seed(i+13);
     const landing=petals?190+29*depth:404+32*depth;
     const wind=sin(phase*2.6)+.58*cos(phase*4.1);
     const flow=Math.max(0,(p-.68)/.32);
     const x=release+wind*(6+9*depth)+(petals?-159:46)*u+flow*(petals?-53:136);
     const y=landing*u+(1-u)*(petals?29:44)+4*sin(phase*6)*(1-u)+flow*(petals?2:39)+flow*sin(t*2+i);
     const impact=clamp(flow*8);
     c.save();c.translate(x,y);c.globalAlpha=.84*clamp(Math.min(p,1-p)*12);
     c.rotate((1-impact)*sin(phase*2.1)*1.16+.18*sin(t+i));
     const length=petals?1.15+depth*1.85:4+depth*4;
     c.scale(length,length*((.17+.44*Math.abs(cos(phase*3)))*(1-impact)+.21*impact));
     c.fillStyle=petals?(i%2?'#ffcadf':'#fff1de'):['#db4a20','#ff9728','#fa651a'][i%3];
     c.beginPath();c.moveTo(-1,0);c.bezierCurveTo(-.4,-1.1,.77,-.98,1,.02);c.bezierCurveTo(.29,1.1,-.72,.77,-1,0);c.fill();c.restore();
     if(flow>0&&impact<1){
       for(const d of [-1,1])line(c,x+d*impact*14,y,-d*6*impact,0,'#fff1ce',.77*(1-impact),.84);
     }
   }
   c.restore();
 }
 function valley(c,k,t,fine){
   if(k!=='sakura'&&k!=='springs')canopyEdge(c,t,k);
   if(k==='springs'){
     // Droplets follow short ballistic arcs from the spillway.
     if(fine)for(let i=0;i<48;i++){
       const u=frac(t*(1.85+.74*seed(53+i))+seed(i)),side=seed(i+11)-.5;
       const x=813+50*side+u*side*31;
       const y=419+side*8-4*u*(1-u)*(3+11*seed(i+55))+u*5;
       line(c,x,y,side*.91,1.32*(2*u-1),'#edffff',.75*sin(Math.PI*u),.74);
     }
     // Impact froth follows the same pulse as the nearby cascade.
     for(let i=0;i<41;i++){
       const age=frac(t*.55+seed(i)),flux=wave((t-age/.55)*2.4);
       const x=816-91*age+44*(seed(i+7)-.5);
       const y=420+age*34*(seed(i+13)-.5)+7*sin(i+age);
       line(c,x,y,-3-8*age,1,'#dfffff',(.26+.52*flux)*sin(Math.PI*age),1.1);
     }
     for(let i=0;i<4;i++)thermal(c,t+i*1.9,284+i*109,377-i*4,64,77,54,.68,'#dbfaff',.068);
   }else if(k==='meadow'){
     // A broad pressure front bends the wheat in rows across the slope.
     for(let row=0;row<6;row++)for(let i=0;i<45;i++){
       const x=i*9+seed(i+row)*7,y=373+row*8-x*.176+5*seed(i+row*43);
       const q=t*2.15-x*.029+row*.37;
       const length=5+row*1.8+4*seed(i),bend=length*(.34+.29*sin(q)+.13*sin(q*1.71));
       line(c,x,y,bend,-length,'#7c642d',.58,.85);
       line(c,x+bend,y-length,bend*.42,-3,'#ffe495',.42+.4*wave(q),1.38);
     }
     thermal(c,t,888,69,56,64,21,.87,'#e7d9c7',.19);
   }else if(fine)driftLeaves(c,t,k==='sakura');
 }
 // Lift the principal lanterns out of the sky, preserving the hand-painted
 // paper seams. The small distant lights remain at atmospheric depth.
 function festival(img){
   const sky=document.createElement('canvas');sky.width=960;sky.height=180;
   const ctx=sky.getContext('2d');ctx.drawImage(img,0,0,960,474);
   const lights=[[592,34,31,34],[380,87,18,22],[289,139,12,15],[513,82,11,14],
     [685,56,10,13],[405,21,7,8],[519,19,8,10],[664,86,8,10],[469,109,7,9]];
   const cuts=lights.map(([x,y,w,h],i)=>{
     const l=x-w-5,r=x+w+5,top=Math.max(y-h-6,0),rows=y+h+7-top;
     const tile=ctx.getImageData(l,top,r-l,rows),values=tile.data;
     const sprite=document.createElement('canvas');sprite.width=r-l;sprite.height=rows;
     for(let j=0;j<rows;j++){
       const a=4*j*(r-l),z=a+(r-l-1)*4;
       for(let u=0;u<r-l;u++){
         const pos=a+4*u,red=values[pos],blue=values[pos+2];
         values[pos+3]=255*clamp((red-blue+35)/61)*clamp(Math.min(u,r-l-u,rows-j)/3);
       }
     }
     sprite.getContext('2d').putImageData(tile,0,0);
     const fill=ctx.getImageData(l,top,r-l,rows);
     for(let j=0;j<rows;j++){
       const a=4*j*(r-l),z=a+(r-l-1)*4;
       for(let u=0;u<r-l;u++){
         const pos=a+4*u,f=u/(r-l-1);
         for(let ch=0;ch<3;ch++)fill.data[pos+ch]=fill.data[a+ch]*(1-f)+fill.data[z+ch]*f+seed(pos)*2;
         fill.data[pos+3]=255*clamp(Math.min(u,r-l-u,rows-j,top?j:10)/5);
       }
     }
     return {sprite,fill,l,top,x,y,w,h,i};
   });
   ctx.clearRect(0,0,960,180);
   for(const a of cuts)ctx.putImageData(a.fill,a.l,a.top);
   return (c,t)=>{
     c.drawImage(sky,0,0);
     for(const {sprite,l,top,x,y,w,h,i} of cuts){
       const period=26+i*1.77,p=frac(t/period+(154-y)/209);
       const X=x+14*sin(t*.38+i)+38*(p-.42),Y=154-209*p;
       const fade=clamp(p*6)*clamp((1-p)*9);
       const flame=.74+.15*sin(t*4.6+x)+.1*cos(t*2.61+y);
       c.save();c.translate(X,Y);c.rotate(.071*sin(t*1.24+i));c.globalAlpha=fade;
       glow(c,0,h*.64,w*2.1,h*1.9,'#ff8737',.34*fade*flame);
       c.drawImage(sprite,l-x,top-y);
       glow(c,0,h*.68,w*.77,h*.56,'#ffef9b',flame*fade);c.restore();
       if(i<3)reflection(c,t,X,301,16,104,'#ffad54',fade*flame*(1-p));
     }
   };
 }
 function cityFerry(c,t){
   const p=frac(.24+t/36),x=218+573*p,y=188+28*p+.57*sin(t*2.81);
   c.save();c.translate(x,y);c.rotate(.044+.01*sin(t*2.81));
   const a=clamp(Math.min(p,1-p)*9);
   for(let j=0;j<30;j++){
     const u=j/30;
     line(c,-13-u*59,u*5.3*sin(j*31)+sin(t*3-j),5,0,'#c4daef',a*(1-u)*.46,.72);
   }
   c.globalAlpha=a;c.fillStyle='#151c38';c.fill(new Path2D('M-19 -3L19 -4L14 1H-14Z'));
   c.fillStyle='#4d5682';c.fillRect(-12,-8,23,5);c.fillRect(-3,-11,11,3);
   c.fillStyle='#ffce93';for(let i=0;i<7;i++)c.fillRect(-11+3*i,-7,2,2.4);
   glow(c,13,-5,4,3,'#ffffcb',a);glow(c,-14,-4,3,3,'#ff435f',a);
   reflection(c,t,7,3,9,14,'#ffcf83',a);c.restore();
 }
 // The bridge and track are painted once. Distance along the route is
 // projected separately for every coupling so the coaches follow the bend.
 function viaduct(img){
   const h=960*img.naturalHeight/img.naturalWidth;
   const plate=document.createElement('canvas');
   plate.width=1440;plate.height=Math.ceil(1.5*h);
   const b=plate.getContext('2d');b.scale(1.5,1.5);
   b.drawImage(img,0,0,960,h);
   const crop=(c,x,y,w,l,X,Y,W,L)=>{
     const s=img.naturalWidth/960;
     c.drawImage(img,x*s,y*s,w*s,l*s,X,Y,W,L);
   };
   // Extend the distant range behind the engine, with two progressively
   // darker ridgelines at the foot of the valley.
   b.save();b.clip(new Path2D('M212 239L467 194L572 150L676 88L674 0H960V450C816 309 713 287 510 280L212 272Z'));
   b.save();b.translate(960,0);b.scale(-1,1);
   crop(b,0,0,494,219,0,0,488,250);b.restore();
   for(let i=0;i<2;i++){
     b.save();b.beginPath();b.moveTo(200,450);
     for(let x=200;x<=965;x+=2){
       const y=216+i*26-38*sin(x*.008+1.4*i)-.066*(x-510)+8*sin(x*.028+i);
       b.lineTo(x,y-6*seed(x+i));
     }
     b.lineTo(965,450);b.closePath();b.clip();
     crop(b,5,155,205,80,190,112,800,240);
     b.fillStyle=i?'#0b1a37a8':'#192e538c';b.fillRect(190,110,800,350);
     b.restore();
   }
   b.restore();
   // Feather the overlap between the moonlit sky and the eastern ridge.
   const sky=document.createElement('canvas');
   sky.width=270;sky.height=150;
   const m=sky.getContext('2d');
   crop(m,590,0,135,75,0,0,270,150);
   m.globalCompositeOperation='destination-in';
   const veil=m.createRadialGradient(78,56,48,78,56,91);
   veil.addColorStop(0,'white');veil.addColorStop(1,'transparent');
   m.fillStyle=veil;m.fillRect(0,0,270,150);
   b.drawImage(sky,590,0,135,75);
   // Reuse silhouettes from the wooded bank; individual crowns overlap
   // the ridge without painting over the arches below.
   const grove=document.createElement('canvas');grove.width=780;grove.height=188;
   const g=grove.getContext('2d');g.scale(2,2);
   for(let j=0;j<5;j++){
     const x=77*j;
     crop(g,11+j*8,151,105,86,x,4+8*sin(j),112,94);
   }
   g.globalCompositeOperation='destination-in';
   const fade=g.createLinearGradient(0,0,0,94);
   fade.addColorStop(.1,'transparent');fade.addColorStop(.62,'#000');fade.addColorStop(1,'#000');
   g.fillStyle=fade;g.fillRect(0,0,390,94);
   const end=g.createLinearGradient(0,0,390,0);
   end.addColorStop(0,'transparent');end.addColorStop(.07,'black');end.addColorStop(.69,'black');end.addColorStop(1,'transparent');
   g.fillStyle=end;g.fillRect(0,0,390,94);
   b.drawImage(grove,204,177,390,94);
   // Cubic interpolation through points on the visible edge of the masonry.
   const knots=[[175,270],[230,272],[370,274],[514,280],[607,287],[695,302],[778,330],[830,357],[889,393],[960,451],[1090,595],[1330,931],[1760,1510]];
   function edge(x){
     let i=1;while(i<knots.length-3&&x>knots[i+1][0])i++;
     const [a,b]=knots[i],[d,e]=knots[i+1],u=(x-a)/(d-a);
     const slope=j=>(knots[j+1][1]-knots[j-1][1])/(knots[j+1][0]-knots[j-1][0]);
     return b+(e-b)*u*u*(3-2*u)+(d-a)*u*(1-u)*((1-u)*slope(i)-u*slope(i+1));
   }
   const scaleAt=x=>Math.exp((Math.min(x,970)-880)/333);
   const rail=x=>x>960?edge(960)-2-29*scaleAt(960)**2+(x-960)*.68:edge(x)-2-29*scaleAt(x)**2;
   const band=(a,d,ink)=>{
     b.fillStyle=ink;b.beginPath();
     for(let x=221;x<=962;x++)b.lineTo(x,rail(x)+a*scaleAt(x)**2);
     for(let x=962;x>=221;x--)b.lineTo(x,rail(x)+d*scaleAt(x)**2);
     b.fill();
   };
   band(-43,30,'#131b2b');
   for(let x=221;x<962;x+=15*scaleAt(x)){
     const s=scaleAt(x),y=rail(x),w=39*s;
     line(b,x-w,y,x<400?2*w:2.06*w,1.8*s,'#080e1f',1,6*s);
     line(b,x-w,y-1*s,2*w,1.8*s,'#524452',1,2.8*s);
     line(b,x-w,y-2*s,2*w,1.8*s,'#918080',.69,.86*s);
   }
   for(const r of [-30,24]){
     band(r-4,r+3,'#0b1220');band(r-4,r-1,'#836962');band(r-4,r-3,'#e7bf92');
   }
   // The distant portal is occluded by the original stand of trees.
   const portal=new Path2D('M224 272L231 263L225 255L230 248L219 238L217 0H970V480H220Z');
   const cab=new Path2D('M695 301L695 187L726 172L769 160L774 161L780 156L789 150L792 144L796 151L802 155L805 148L818 142L821 135L825 142L839 147L840 128L834 125L838 119Q858 114 877 119L881 125L876 131L872 144Q895 139 900 175Q928 187 928 230L923 248L943 249L943 254L938 254L951 289L956 291L956 307L947 309L955 343L909 354L873 353L819 344L788 334L774 324L748 318Z');
   const coach=new Path2D('M600 287V212Q602 201 619 200L696 184V302Z');
   // Equal travel in route space projects to increasing screen speed.
   const project=u=>u>0?880+u:880-333*Math.log(1-u/333);
   const travel=x=>333*(1-Math.exp((880-x)/333));
   const length=-travel(695),pitch=travel(695)-travel(601);
   const speed=71,period=50,count=7;
   function engine(c,u){
     const x=project(u),back=project(u-length),y=rail(x),s=scaleAt(x);
     const sx=(x-back)/185,sy=.86*s+.14*sx;
     const skew=Math.max(-.055,(y-rail(back)-53*sy)/185);
     c.save();c.translate(x,y);c.transform(sx,skew,0,sy,0,0);c.translate(-880,-354);
     c.save();c.clip(cab);c.drawImage(img,0,0,960,h);c.restore();
     const angle=u/10;
     for(const a of [735,751,767]){
       const j=277+.269*(a-735);
       c.save();c.translate(a,j);c.scale(.49,1);c.rotate(angle);
       c.beginPath();c.arc(0,0,12,0,tau);c.fillStyle='#101727';c.fill();
       for(let n=0;n<5;n++){c.rotate(Math.PI/5);line(c,-11,0,22,0,'#84716a',.61,1.7)}
       c.restore();
     }
     line(c,735+3.3*cos(angle),277+6.73*sin(angle),32,8.6,'#e3b77e',.78,2);
     glow(c,880,158,44,41,'#ffb152',.45);glow(c,880,222,32,30,'#ffaf52',.33);
     for(const a of [825,931])glow(c,a,352,19,8,'#ffad4a',.77);
     c.restore();
   }
   return (c,t)=>{
     c.save();c.beginPath();c.rect(210,0,750,h);c.clip();c.drawImage(plate,0,0,960,h);
     c.clip(portal);
     const head=((t+25)%period-25)*speed-470;
     for(const u of [head+period*speed,head]){
       if(u<travel(145)||u-length-count*pitch>100)continue;
       for(let i=count-1;i>=0;i--){
         const front=u-length-i*pitch;
         if(front>100+pitch||front<travel(205))continue;
         const x=project(front),a=project(front-pitch),w=x-a;
         const y=rail(x),j=rail(a),s=(scaleAt(x)+scaleAt(a))*.74;
         c.save();c.translate(a,j);
         c.transform((w+1.6)/95,(y-j-15*s)/95,0,s,0,0);
         c.translate(-600,-287);c.clip(coach);c.drawImage(img,0,0,960,h);c.restore();
       }
       if(u<length+103){
         const x=project(u);
         glow(c,x+57*scaleAt(x),rail(x)+18*scaleAt(x),105*scaleAt(x),21*scaleAt(x),'#ffb65b',.45);
         engine(c,u);
       }
       for(let i=0;i<54;i++){
         const age=frac(t/3.4+i/54),v=u-age*3.4*speed;
         if(v>290)continue;
         const x=project(v),s=scaleAt(x),r=s*(16+51*age)*(.86+.29*seed(i+4));
         const X=x-s*(20+age*83+17*sin(i)*age),Y=rail(x)-s*(235+56*(1-Math.exp(-7*age))+38*sin(i*5)*age+7*cos(i*3));
         glow(c,X,Y-r*.43,r*.56,r*.46,'#a7b7dc',.31*(1-age));
         glow(c,X,Y,r*1.36,r,'#8797c1',.27*(1-age));
         glow(c,X,Y-r*.32,r,r*.61,'#d4d8ed',.12*(1-age));
       }
     }
     c.restore();
   };
 }
 function snowyPine(c,t,fine){
   const gust=sin(.85*t)+.31*sin(1.63*t+.85);
   c.save();
   for(const [x,y,length,dir] of [[0,22,170,1],[0,53,87,1],[960,12,75,-1]]){
     let px=x,py=y;
     for(let j=1;j<=18;j++){
       const u=j/18,X=x+dir*u*length,Y=y+28*u*u+7*u*gust+1.6*sin(9*u+t);
       line(c,px,py,X-px,Y-py,'#0a1632',1,5-4*u);
       for(let n=0;n<6;n++){
         const d=4+13*seed(153*j+n);
         line(c,px+(X-px)*n/6,py,dir*d*.49,d+gust*u*3,'#0a2038',.93,1.9);
       }
       line(c,px,py-2,X-px,Y-py,'#7087b6',.89,6.5-4*u);
       line(c,px,py-5,X-px,Y-py,'#b4c8e9',.84,2.5-u);
       if(fine&&j>10){
         const p=frac(t*.21-j*.011+.18);
         const dropX=x+dir*u*length+19*p+6*sin(p*6+j);
         glow(c,dropX,y+28*u*u+155*p*p,2.7,2.8,'#e1f4ff',clamp((1-p)*2)*.86);
       }
       px=X;py=Y;
     }
   }
   thermal(c,t,817,30,64,51,21,.91,'#f5edff',.19);
   c.restore();
 }
 function closeDetail(c,k,t){
   c.save();
   if(k==='meadow'){
     for(let i=0;i<112;i++){
       const x=17+seed(i+320)*881,y=440+seed(i+990)*41;
       const length=9+seed(i+10)*27,angle=.25*sin(x*.031-t*1.7)+.14*sin(t*2.6+i);
       const end=x+angle*length;
       c.strokeStyle=i%3?'#bfa349':'#496531';c.lineWidth=1.05;c.globalAlpha=.74;
       c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x,y-length*.55,end,y-length);c.stroke();
       c.fillStyle=i%4?'#f4d083':'#fff0ae';c.beginPath();
       c.ellipse(end,y-length,1.1,4,angle*1.7,0,tau);c.fill();
     }
   }else if(k==='library'){
     for(const [x,y,r] of [[48,325,1.9],[106,380,1.5],[792,374,2.1],[933,270,2.4]]){
       const sway=sin(t*4+x)+.46*sin(t*7+y);
       c.fillStyle='#ffcf78';c.beginPath();c.moveTo(x-r,y);
       c.quadraticCurveTo(x-r*1.3,y-3*r,x+sway*r,y-r*(5+.7*sway));
       c.quadraticCurveTo(x+2*r,y-1.5*r,x+r,y);c.fill();
       glow(c,x,y-r,r*1.2,r*2.5,'#fffcd1',.86);
     }
   }else if(k==='springs'||k==='autumn'){
     const springs=k==='springs';
     for(let i=0;i<48;i++){
       const u=frac(seed(i)+t*(springs?.054:.19));
       const x=springs?347+260*seed(i+8)+11*sin(i+t):357+145*u+69*seed(i+3);
       const y=springs?385+64*u:396+72*u;
       line(c,x,y,1+6*seed(i),springs?-.32:1.2,'#fff8ce',.61*sin(u*Math.PI),.82);
     }
   }else if(k==='sakura'||k==='lanterns'){
     const petal=k==='sakura';
     for(let i=0;i<17;i++){
       const p=frac(seed(i)+t*(petal?.015:.008)),x=(petal?259:94)+p*(petal?459:388);
       const y=(petal?191:315)+(petal?32:118)*seed(i+4)+1.25*sin(t*2+i);
       c.globalAlpha=sin(p*Math.PI)*.82;c.fillStyle=petal?'#ffc1dc':'#ffbd6f';
       c.beginPath();c.ellipse(x,y,2+seed(i)*2,.91,.24*sin(t+i),0,tau);c.fill();
       if(!petal)glow(c,x,y+3,4,8,'#ff9a33',.42*sin(p*Math.PI));
     }
   }
   c.restore();
 }
 // Hawaiian Paradise: the sun is fixed in world space. Cloud banks at
 // different distances cross the ridge independently of the water.
 let island;
 function islandArt(img){
   const canvas=(w,h)=>{
     const a=document.createElement('canvas');a.width=w;a.height=h;
     return a.getContext('2d');
   };
   const ridge=new Path2D('M0 0H960V118L946 124 925 133 907 133 892 130 876 134 861 133 845 131 826 134 806 137 790 136 779 143 754 145 739 146 721 147 702 148 677 146 654 150 633 143 612 122 605 117 588 118 574 120 568 118 559 124 544 124 537 131 530 134 525 144 512 152 505 161 494 173 488 174 481 182 469 183 462 188 451 188 444 192 421 192 413 199 401 201 395 207 365 210 359 214 350 226 346 232 335 228 331 230 324 226 312 234 296 235 289 245 284 248 266 255 246 260 217 261 207 266 190 267 175 271 150 289 135 292H0Z');
   const heaven=canvas(960,294),gradient=heaven.createLinearGradient(0,0,0,294);
   for(const [stop,color] of [[0,'#827db2'],[.44,'#ea8c9a'],[.75,'#ff9c71'],[.89,'#ffca80'],[1,'#ee8382']])gradient.addColorStop(stop,color);
   heaven.fillStyle=gradient;heaven.fillRect(0,0,960,294);
   glow(heaven,116,252,197,106,'#ffb648',.78);
   glow(heaven,116,255,59,42,'#fff58a',.87);
   heaven.fillStyle='#fffde0';heaven.beginPath();heaven.arc(117,256,8,0,tau);heaven.fill();
   // Recover the optical density and illuminated edges of the cloud material
   // from an unobstructed patch. The fixed solar disk stays out of the atlas.
   const sheet=canvas(1200,272);
   sheet.drawImage(img,0,0,960,960*img.naturalHeight/img.naturalWidth);
   const patch=sheet.getImageData(0,0,600,272);
   const skyline=[[0,272],[140,272],[215,259],[275,247],[345,221],[381,206],[441,186],[483,177],[532,124],[600,110]];
   for(let x=0;x<600;x++){
     const j=skyline.findIndex(p=>p[0]>x),a=skyline[j-1],b=skyline[j];
     const limit=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
     for(let y=0;y<272;y++){
       const i=(x+y*600)*4;
       const sun=Math.hypot((x-117)*.42,y-256);
       patch.data[i+3]=255*clamp((limit-y)/15)*clamp((sun-10)/20)*clamp((600-x)/80);
     }
   }
   sheet.clearRect(0,0,1200,272);sheet.putImageData(patch,0,0);
   sheet.save();sheet.translate(1200,0);sheet.scale(-1,1);
   sheet.drawImage(sheet.canvas,0,0,600,272,0,-15,600,287);sheet.restore();
   const seabed=canvas(960,474);seabed.drawImage(img,0,0,960,474);
   const trunk=new Path2D('M812 53Q831 120 876 201L899 200Q848 95 827 46ZM864 122L906 198 922 195 878 116ZM906 0L960 94V51L929 0Z');

   const rays=froth();
   // Three samples along each camera ray through windblown coastal mist.
   const vapor=canvas(768,96),pixels=vapor.createImageData(768,96);
   for(let y=0;y<96;y++)for(let x=0;x<768;x++){
     let density=0;
     for(let d=0;d<3;d++){
       const u=(x+d*17)%256,v=(y+d*53)%256;
       density+=clamp((rays[u+256*v]-.48)*3.5+.24-Math.abs(y-46)/75)*(1-density);
     }
     const i=4*(x+768*y);
     pixels.data.set([255,184+y*.3,167+y*.55,Math.round(172*density*sin(Math.PI*y/96))],i);
   }
   vapor.putImageData(pixels,0,0);
   // Flexible palm midribs. Each leaflet hangs from its own moving joint.
   // Bend is integrated along the branch, with a lag at the distal joints.
   const fronds=[
     [817,48,619,106,-.79,.97,51],[818,47,727,158,-1.12,.46,39],
     [818,45,600,57,-.66,1.04,49],[816,51,670,-39,-1.36,.87,36],
     [823,48,826,-88,-1.1,.68,30],[820,48,944,117,-.97,.96,34],
     [820,48,984,27,-1.28,.76,34],[816,49,791,112,-.49,.36,19],
     [870,124,793,177,-.79,.64,18],[873,124,790,126,-1.03,1.12,16],
     [874,122,839,63,-1.15,.55,15],[871,124,934,75,-1.29,.53,18],
     [873,124,949,148,-1.19,.84,18],[872,124,906,206,-.2,1.35,17],
     [951,77,1008,5,-.93,.64,34],[955,79,873,-10,-1.2,.88,25],
     [819,48,692,30,-.47,1.2,35],[819,48,742,-31,-.36,.51,45],
     [812,49,786,86,-1.02,.64,24],[818,46,980,60,-.95,.63,46],
     [874,121,789,135,-.58,.42,20],[872,119,855,59,-.75,.92,19]
   ];
   const blades=fronds.map(([x,y,X,Y,arch,spread,width],i)=>{
     const length=Math.hypot(X-x,Y-y),dir=Math.sign(X-x)||1;
     const n=Math.max(19,Math.round(length*.25)),base=Math.atan2(Y-y,Math.abs(X-x));
     const ribs=[];
     for(let j=0;j<n;j++){
       const u=(j+.5)/n;
       ribs.push({u,angle:base+arch*(1-2*u),size:width*pow(sin(Math.PI*u),.59),id:j+83*i});
     }
     return {x,y,dir,spread,ribs,step:length/n*(1+arch*arch*.17),i};
   });
   function palm(c,t){
     c.save();c.lineCap='round';
     const wind=sin(.92*t)+.49*sin(1.63*t+.86)+.18*sin(t*3.4);
     for(const {x,y,dir,spread,ribs,step,i} of blades){
       let px=x,py=y;
       const far=i>=8&&i<14||i>=20;
       for(const {u,angle,size,id} of ribs){
         const breeze=.054*wind+.065*sin(t*1.53-u*3.7+i*.68)+.049*sin(t*2.33-u*5.5+i);
         const a=angle+breeze*(.24+u);
         const nx=px+dir*step*cos(a),ny=py+step*sin(a);
         c.strokeStyle=far?'#362d32':'#261e2b';c.lineWidth=(far?2.6:4.6)*(1-u)+.55;
         c.beginPath();c.moveTo(px,py);c.lineTo(nx,ny);c.stroke();
         for(let side=0;side<2;side++){
           const v=seed(id+side*901);
           const arc=a*.32+(.81+.25*v)+(side?-.28:.39)*spread+.093*wind+.17*sin(2.51*t-4*u+i+v);
           const bow=(1+v*1.3)*step;
           const len=size*(.69+.51*v);
           const ex=nx+dir*len*cos(arc),ey=ny+len*sin(arc);
           const w=step*(side?.55:.73);
           c.fillStyle=side?(far?'#383535':v>.73?'#393334':'#282932'):(far?'#242935':v>.76?'#242531':'#131c2b');
           c.beginPath();c.moveTo(px,py);c.quadraticCurveTo((nx+ex)*.5+dir*(w+bow),(ny+ey)*.5-w,ex,ey+2);
           c.quadraticCurveTo((nx+ex)*.5-dir*(w-bow*.75),(ny+ey)*.5-w*.44,nx,ny);c.fill();
           if(v>.51){
             c.lineWidth=.54;
             c.strokeStyle=side?'rgba(244,166,86,.38)':'rgba(255,199,124,.24)';
             c.beginPath();c.moveTo(nx,ny);c.quadraticCurveTo((nx+ex)*.5+dir*bow,(ny+ey)*.5-w,ex,ey);c.stroke();
           }
         }
         px=nx;py=ny;
       }
     }
     c.restore();
   }
   return (c,t)=>{
     c.save();c.clip(ridge);c.drawImage(heaven.canvas,0,0);
     const shift=t*3.84%1200;
     c.globalAlpha=.91;
     c.drawImage(sheet.canvas,-shift,0);c.drawImage(sheet.canvas,1200-shift,0);
     c.globalAlpha=.47;
     const plume=t*5.6%256;
     c.drawImage(vapor.canvas,0,0,768,96,-plume*2.35,72,1804.8,109);
     c.restore();
     c.save();c.clip(trunk);c.drawImage(seabed.canvas,0,0);c.restore();
     palm(c,t);
   };
 }
 // The turtle's shell, head and four flippers have separate pivots.
 // A feathered water plate fills the space behind the animal.
 function reefSwimmer(img){
   const plate=document.createElement('canvas');plate.width=960;plate.height=474;
   const b=plate.getContext('2d');b.drawImage(img,0,0,960,474);
   const box=b.getImageData(382,114,175,94),pixels=box.data;
   for(let y=0;y<94;y++){
     const a=y*175*4,z=a+174*4;
     for(let x=1;x<174;x++){
       const w=x/174,i=a+4*x,grain=seed(i)*2;
       for(let j=0;j<3;j++)pixels[i+j]=pixels[a+j]*(1-w)+pixels[z+j]*w+grain;
       pixels[i+3]=255*clamp(Math.min(x,174-x,y,94-y)/11);
     }
   }
   b.clearRect(0,0,960,474);b.putImageData(box,382,114);
   const body=new Path2D('M421 163Q429 161 435 156Q462 132 494 133Q504 133 510 141Q526 132 540 137L541 145Q534 152 517 153L516 157Q487 173 447 173L427 168Z');
   const far=new Path2D('M514 155Q526 154 519 166Q510 189 490 196Q487 193 497 182Q503 174 505 162Z');
   const hind=new Path2D('M438 166Q421 174 404 182Q404 174 430 166Z');
   const near=new Path2D('M499 149Q495 144 488 148Q470 161 453 176Q469 171 493 157Z');
   return (c,t)=>{
     c.drawImage(plate,0,0);
     const phase=t*1.68+.31*sin(t*.77),beat=sin(phase);
     const dx=94*sin(.102*t)-2.8*cos(phase),dy=14*sin(.24*t+.65)+2.1*sin(phase-.8);
     c.save();c.translate(470+dx,157+dy);c.rotate(.083*cos(.24*t)+.03*beat);
     c.translate(-470,-157);
     function part(path,x,y,angle){
       c.save();c.translate(x,y);c.rotate(angle);c.translate(-x,-y);
       c.clip(path);c.drawImage(img,0,0,960,474);c.restore();
     }
     part(far,514,158,.52*beat-.18);part(hind,434,167,.21*sin(phase-.66));
     part(body,0,0,0);part(near,494,149,.48*sin(phase-.31)+.13);
     c.restore();
   };
 }
 // Project each frond from a fixed crown. Travel time down the stem
 // makes the leaflets respond to the same gust in sequence.
 function coastalWind(c,k,t){
   const warm=k==='bungalow';
   const ribs=warm?[[729,-18,536,102,56],[773,-12,604,67,42],[917,-12,719,93,54],[898,-7,819,57,33]]:
      [[867,7,728,86,36],[904,6,788,138,42],[891,6,954,104,28],[946,57,860,145,27]];
   const gust=sin(t*.83)+.52*sin(t*1.39+.7)+.13*sin(t*3);
   c.save();
   for(const [x,y,X,Y,H] of ribs){
     const dir=Math.sign(X-x);
     const point=u=>[x+(X-x)*u+gust*u*u*6,y+(Y-y)*u-1.92*H*u*(1-u)+u*u*(5.2*gust+4*sin(1.36*t-3*u+x))];
     for(let j=0;j<32;j++){
       const u=j/32,[a,b]=point(u),[d,e]=point(u+.032);
       line(c,a,b,d-a,e-b,warm?'#735629':'#0c2238',.95,2.7-2*u);
       for(const side of [-1,1]){
         const id=x+side*150+j,spread=H*(.37+.35*seed(id))*pow(sin(u*Math.PI),.67);
         const angle=.57+.32*side+.21*gust+.18*sin(2.8*t-u*5+x);
         const tx=a+dir*spread*sin(angle),ty=b+spread*cos(angle);
         c.beginPath();c.moveTo(a,b);c.quadraticCurveTo(tx,b+spread*.16,tx,ty);
         c.quadraticCurveTo(tx+dir*3.2,b+spread*.14,d,e);
         c.fillStyle=warm?(seed(id)>.68?'#918032':side>0?'#45491e':'#585e1c'):side>0?'#0e2839':'#061a2c';c.fill();
       }
     }
   }
   c.restore();
 }
 class Landscape extends HTMLElement{
   connectedCallback(){
     this.style.cssText='display:block;position:absolute;inset:0;overflow:hidden;pointer-events:none';
     this.image=this.parentElement.querySelector('img');
     this.wall=!!this.closest(".dw-wall");
     this.preview=!!this.closest('.ga-picture');
     this.updated=-200;this.flash=-10;
     fit.observe(this);watch.observe(this);
   }
   disconnectedCallback(){this.rail=null;this.swimmer=null;this.surf=null;this.lightMap=null;this.coast=null;this.ctx=null;this.canvas=null;fit.unobserve(this);watch.unobserve(this);active.delete(this);schedule()}
   draw(t,hero){
     const img=this.image;
     if(!img?.naturalWidth)return;
     if(!this.canvas||this.lite!==DWRender.light){
       this.lite=DWRender.light;
       const scene=this.dataset.scene;
       this.surf=surface(scene,img,this.lite||this.preview);
       this.lightMap=this.wall||this.preview?null:locateHighlights(img,scene);
       const canvas=this.canvas=document.createElement('canvas');
       const css=getComputedStyle(img);
       canvas.style.cssText='display:block;width:100%;height:100%;object-fit:'+css.objectFit+';object-position:'+css.objectPosition;
       this.layoutWidth=this.clientWidth;this.layoutHeight=this.clientHeight;
       const fitScale=(css.objectFit==='cover'?Math.max:Math.min)(
         this.clientWidth/img.naturalWidth,this.clientHeight/img.naturalHeight);
       const full=Math.min(2.2,Math.max(1.1,fitScale*devicePixelRatio),1920/img.naturalWidth);
       const factor=this.wall ? .62 : this.preview ? .5 : this.lite ? Math.min(1.28,full) : full;
       canvas.width=Math.round(img.naturalWidth*factor);canvas.height=Math.round(img.naturalHeight*factor);
       this.replaceChildren(canvas);
       this.ctx=canvas.getContext('2d');
       if(this.ctx)this.ctx.imageSmoothingQuality='high';
     }
     const c=this.ctx;if(!c)return;
     if(this.style.visibility)this.style.visibility="";
     const scale=this.canvas.width/960,h=this.canvas.height/scale;
     c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,961,h+1);
     if(hero&&this.wall){
       c.drawImage(hero,0,0,960,h);
       return;
     }
     const boost=clamp(1-(elapsed-this.flash)/2.45);
     const k=this.dataset.scene,particles=!root.classList.contains('dw-no-specks')&&!DWRender.light;
    const weather=this.wall?(Math.max(0,['clear','cloud','rain','snow','fog','storm'].indexOf(root.dataset.weather))):+this.dataset.outside||0;
    const local=this.wall?!!root.dataset.weather:this.dataset.local==='true';
    const rain=sceneRain(k,weather,+this.dataset.code);
    const rough=weather===5?1:weather===2?.55:rain>=0&&!root.classList.contains('dw-no-specks')?.55:.06;
    if(k==='train'){this.rail??=viaduct(img);this.rail(c,t)}
    if(k==='library'){
      this.books??=readingRoom(img);this.books(c,t);
    }
    if(k==='lanterns'){
      this.festival??=festival(img);
      this.festival(c,t);
    }
    if(k==='reef'){
      this.swimmer??=reefSwimmer(img);
      this.swimmer(c,t);
    }
    if(k==='tide'||k==='bungalow')coastalWind(c,k,t);
    if(k==='observatory'||k==='starfall'){
      this.skyMotion??=nightSky(img,k);this.skyMotion(c,t);
    }
    sceneLight(c,k,t);
    if(k==='hawaii'){
      island??=islandArt(img);island(c,t);
    }else windBank(c,k,t);
    illumination(c,k,t);
    if(k!=='coast'||this.wall)this.surf?.(c,t,rough);
    if(this.wall){
      if(DWRender.light)return;
      if(k!=='coast')paint(c,k,t,h,0,false);
      animatePlace(c,k,t,h,particles,weather,local);
      return;
    }
    if(k==='coast'){
      this.coast??=CoastArt(img);
      c.setTransform(this.canvas.width/1254,0,0,this.canvas.height/304,0,0);
      c.drawImage(this.coast(t,boost*boost,particles,this.surf,rough),403,0);
      c.setTransform(scale,0,0,scale,0,0);

      animatePlace(c,k,t,h,particles,weather,local);
      return;
    }
    if(['springs','sakura','autumn','meadow'].includes(k))valley(c,k,t,particles);
    if(rain>=0&&['kyoto','shrine','rooftop'].includes(k)&&!root.classList.contains('dw-no-specks'))streetRain(c,k,t,rain);
    if(k==='cabin')snowyPine(c,t,particles);
    if(k==='tokyo')cityFerry(c,t);
    if(k==='cafe')cafeWindow(c,img,t,rainLevel(+this.dataset.code,weather===5));
    if(['shrine','kyoto','rooftop'].includes(k))cityMotion(c,k,t,rain>=0);
    if((k==='observatory'||k==='starfall')&&particles)starlight(c,t,k);
    if(k!=='starfall'&&k!=='observatory')relight(c,this.lightMap,t);
    if(!this.preview&&!DWRender.light)closeDetail(c,k,t);
    if(k!=='orbit'&&k!=='cafe')atmosphere(c,k,t,h,particles);
    paint(c,k,t,h,boost*boost,particles);
    details(c,k,t,h,particles,boost,rain>=0);
    if(particles&&k==='meadow')foreground(c,k,t,h);
    animatePlace(c,k,t,h,particles,weather,local);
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
     c.strokeStyle=k==='coast'?'#dddff7':'#322642';c.lineWidth=1.35;
     c.beginPath();c.moveTo(-r,-b);c.quadraticCurveTo(-r*.35,-5,0,0);c.quadraticCurveTo(r*.4,-5,r,-b);c.stroke();c.restore();
   }
 }
 // Shore transects in artwork coordinates: [x, offshore, impact, reach].
 // The contact line is measured independently of the camera's crop.
 // [screen x, open water, break, wet beach, dry beach]. The final two
 // boundaries include the old whitewater, even at the lowest tide.
 const beaches={
   hawaii:[[0,292,380,490,536],[130,293,381,465,515],[315,294,377,433,475],[490,295,358,398,435],[640,297,337,367,396],[745,301,320,341,362],[817,309,315,325,337]],
   bungalow:[[0,237,446,591,640],[250,241,430,500,553],[442,247,406,458,502],[574,251,392,417,468],[602,301,379,409,454],[707,309,353,379,412],[804,311,336,352,381],[874,312,322,330,344]],
   tide:[[0,246,341,487,544],[172,247,336,469,517],[350,249,323,426,472],[580,250,306,386,423],[723,256,287,344,381],[821,266,279,305,334],[879,268,274,284,303]],
   coast:[[135,148,193,234,241],[300,146,184,230,238],[414,145,180,228,235],[505,145,173,204,224],[596,145,162,186,201],[636,146,151,168,173]]
 };
 // Periodic multiscale turbulence, made once. Sample it in moving water
 // coordinates, so the foam stays coherent as its leading edge fans out.
 let field;
 function froth(){
   if(field)return field;
   field=new Float32Array(256*256);
   for(let n=8;n<=256;n*=2){
     const a=Float32Array.from({length:n*n},(_,i)=>seed(91+i+n));
     const v=(x,y)=>a[(x%n)+n*(y%n)];
     for(let i=0;i<65536;i++){
       const X=(i&255)*n/256,Y=(i>>8)*n/256,x=X|0,y=Y|0,u=X-x,w=Y-y;
       field[i]+=((v(x,y)*(1-u)+v(x+1,y)*u)*(1-w)+(v(x,y+1)*(1-u)+v(x+1,y+1)*u)*w)/6;
     }
   }
   return field;
 }
 const rockLine='M126 145H640L627 151L616 148L604 161L592 162L579 183L561 181L551 199L532 208L514 195L499 198L481 201L459 214L436 225L416 220L394 233H320L285 212L253 211L248 200L207 206L183 186L137 178Z';
 // A projected, displaced grid for the water and intertidal zone.
 // Share one GL context between the dashboard, wallpaper and cinema.
 let ocean;
 function oceanRenderer(){
   const view=document.createElement('canvas');
   const gl=view.getContext('webgl2',{antialias:false,premultipliedAlpha:false,depth:false});
   if(!gl)return null;
   view.addEventListener('webglcontextlost',e=>e.preventDefault());
   view.addEventListener('webglcontextrestored',()=>{surfaceCache.clear();ocean=undefined;
     for(const v of active)if(v instanceof Landscape)v.lite=null;
   });
   const program=gl.createProgram();
   const common=`#version 300 es
   precision highp float;
   precision highp int;
   uniform float time,storm;
   uniform vec4 box;
   uniform int theme;
   uniform sampler2D field, radiance;
   uniform float chopScale,aspect,runoff;
   uniform vec2 waterSpan;
   // Angle since breaking at this point on the beach. Offshore refraction
   // and shoaling delay the break towards the sheltered end of the bay.
   float breaker(float x,float t){
     float speed=theme==2?1.31:theme==3?1.08:theme==1?.916:.987;
     float angle=t*speed;
     return angle+.18*sin(angle*.46)+.25*sin(angle*.24)
          -x*.0034-.54*sin(x*.009-angle*.13)-.17*sin(x*.027+angle*.15);
   }
   // Short directional waves with several periods.
   vec2 capillaries(vec2 q,float t){
     float a=sin(dot(q,vec2(.14,.94))-t*2.74+sin(q.x*.077+t*.57));
     float b=sin(dot(q,vec2(-.22,1.32))-t*3.37+1.51*a);
     float c=sin(dot(q,vec2(.43,2.11))-t*4.12+b);
     return vec2(.57*a-.49*b+.29*c,.55*a+.31*b+.19*c);
   }
   float noise(vec2 p){return textureLod(field,p/256.,0.).r;}
   float sat(float x){return clamp(x,0.,1.);}
   const float tau=6.2831853;
   `;
   function compile(type,source){
     const shader=gl.createShader(type);
     gl.shaderSource(shader,common+source);gl.compileShader(shader);
     if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
     gl.attachShader(program,shader);gl.deleteShader(shader);
   }
   compile(gl.VERTEX_SHADER,`
     uniform vec4 row[9];
     uniform float xs[9];
     uniform int count;
     out vec3 world;
     out vec4 beach;
     out vec3 swell;
     out float screenY;
     out vec3 shoalData;
     void main(){
       int column=gl_VertexID/2;
       float u=float(column)/288.;
       if(theme>=4){
         vec2 corner=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
         gl_Position=vec4((corner*2.-1.)*vec2(1.,-1.),0.,1.);
         world=vec3(corner,0.);beach=vec4(0.);swell=vec3(0.);screenY=0.;shoalData=vec3(0.);
         return;
       }
       float v=float(gl_InstanceID+gl_VertexID%2)/144.;
       float x=box.x+u*box.z;
       vec4 r=row[0];
       for(int j=1;j<9;j++){
         if(j>=count)break;
         r=mix(r,row[j],sat((x-xs[j-1])/(xs[j]-xs[j-1])));
       }
       float y=mix(r.x,box.y+box.w,v*(.58+.42*v));
       float span=r.z-r.x;
       float d=(y-r.x)/span;
       float b=(r.y-r.x)/span;
       float scale=clamp(span/178.,.13,1.25);
       // Perspective compresses offshore wavelengths. The primary swell
       // refracts towards the beach and steepens on the shoal.
       float z=log(1.+d*4.)*1.33;
       float a=x*.011;
       float lag=breaker(x,time);
       // Local variations in shoal depth cause the crest to peel in sections.
       if(theme!=3)lag+=.17*sin(.049*x+time*.28)+.072*sin(.11*x-time*.41)+.21*sin(.021*x+.27*time);
       float travel=(z-1.33*log(1.+b*4.))*8.15;
       float phase=travel-lag;
       float setSize=.82+.16*cos(.34*lag+a*.31)+.083*sin(a*1.23-.47*lag);
       float peak=cos(phase);
       float chop=sin(travel*1.62+a*2.9-time*1.47)+.6*sin(travel*2.23-a*3.3-time*1.96);
       float amp=(theme==2?3.5:10.8)*scale*(1.+storm*.27)*smoothstep(.0,b,d)
                 *(1.-smoothstep(b-.01,b+.22,d))*setSize;
       // Only the front reaching the sandbar curls. The next swell
       // offshore keeps its height while this breaker collapses.
       float localAge=mod(lag+tau*.5,tau)-tau*.5;
       float curl=theme!=3?smoothstep(-1.65,-.32,localAge)*(1.-smoothstep(.02,.63,localAge)):0.;
       float lift=scale*(1.+storm*.27)*setSize;
       shoalData=vec3(r.y,span,lift);
       if(theme!=3){
         float zone=smoothstep(b-.22,b,d);
         amp*=1.+.68*curl-.88*zone*smoothstep(.0,.67,localAge)*(1.-smoothstep(1.9,3.1,localAge));
       }
       float h=amp*(peak*.76+.18*cos(phase*2.)+.12*chop);
       float push=-amp*.43*sin(phase);
       push+=curl*lift*4.1*pow(max(0.,peak),4.);
       vec2 screen=vec2(x+push*.14*sin(u*3.14),y-h+push);
       gl_Position=vec4(((screen-box.xy)/box.zw*2.-1.)*vec2(1.,-1.),0.,1.);
       world=vec3(x,h,z*123.);
       beach=vec4(d,b,scale,(y-r.z)/(r.w-r.z));
       screenY=screen.y;
       swell=vec3(phase,lag,screen.y-r.x);
     }`);
   compile(gl.FRAGMENT_SHADER,`
     in vec3 world;
     in vec4 beach;
     in vec3 swell;
     in float screenY;
     in vec3 shoalData;
     out vec4 frag;
     vec3 art(vec2 p){return texture(radiance,p*vec2(1.,aspect)/960.).rgb;}
     // Each jet is traced by time since leaving the lip. Compress the
     // streaks at the crest, and widen them as air mixes into the sheet.
     vec3 fall(vec2 p, vec3 base, vec4 jet,float radius,float rate){
       float z=(p.y-jet.y)/jet.w;
       if(z<0.||z>1.13)return base;
       float age=(sqrt(.04+3.2*z)-.2)/1.6;
       float x=p.x-jet.x-jet.z*age;
       float r=radius*(1.+.18*age);
       float edge=1.-smoothstep(.74,1.04,abs(x)/r);
       if(edge<=0.)return base;
       float clock=age-time*rate;
       float lane=x+.85*sin(.44*x+age*3.)+age*1.4*sin(11.*clock+x*.16);
       float sheet=noise(vec2(lane*.41,clock*11.));
       float grit=noise(vec2(lane*1.24,clock*31.));
       float flux=noise(vec2(lane*.13,clock*5.));
       float a=edge*smoothstep(0.,.09,z)*(1.-smoothstep(.87,1.13,z));
       float water=smoothstep(-.11,.09,base.b-base.r+.07)*smoothstep(.26,.66,base.b);
       float streak=clamp((sheet-.5)*1.8+(grit-.5)*.93+(flux-.5)*1.28,-.48,.54);
       float air=smoothstep(.61,.99,age);
       // Break up the baked white streaks in the direction of the current.
       vec2 slip=vec2(jet.z,jet.w*(.2+1.6*age))*(.07*streak);
       vec3 stream=art(p+slip+vec2(air*streak*2.,0.));
       vec3 foam=mix(vec3(.45,.72,.89),vec3(1.),.56+streak);
       vec3 col=mix(stream,foam,.29+.38*streak)+streak*.57;
       if(theme==8)col*=vec3(.58,.68,.86);
       return mix(base,col,a*(.06+.94*water));
     }
     // The sky and reflected bands share their displacement field.
     float green(vec3 c){
       return smoothstep(.02,.24,c.g-c.r)*smoothstep(-.055,.15,c.g-.76*c.b);
     }
     vec3 polar(vec2 p,bool lake){
       float y=lake?max(0.,312.-p.y):p.y;
       float x=p.x;
       float phase=x*.014+y*.023;
       float dx=23.*sin(.49*time+phase)+12.*sin(.63*time-x*.022)+4.*sin(.91*time+.043*x);
       float dy=8.*sin(.52*time+x*.012)+4.*sin(.71*time-x*.031);
       float safe=smoothstep(188.,290.,x)*(1.-smoothstep(912.,960.,x));
       if(!lake){
         safe*=smoothstep(19.,61.,length(p-vec2(805.,79.)));
         safe*=1.-smoothstep(105.,149.,y);
       }else safe*=smoothstep(247.,275.,p.y);
       vec2 offset=vec2(dx,dy*(lake?-.39:1.))*safe;
       vec3 still=art(p);
       vec3 sky=art(p+offset);
       // Keep neutral highlights, stars and moonlight fixed.
       vec3 backdrop=lake?vec3(.085,.245,.42):mix(vec3(.019,.068,.19),vec3(.13,.32,.55),sat(y/149.));
       float source=green(still),target=green(sky);
       float stars=smoothstep(.33,.8,still.r)*(1.-source);
       vec3 clean=mix(still,backdrop,source);
       if(!lake){
         float star=max(0.,still.r-.5*(art(p+vec2(1.4,0.)).r+art(p-vec2(1.4,0.)).r))*1.58+max(0.,still.r-.18-.2*still.g)*.55;
         vec3 deep=backdrop+vec3(.05,.095,.15)*(noise(p*.14)-.5)+star*(1.-source);
         clean=mix(clean,deep,smoothstep(.0,.65,safe));
       }
       sky=mix(clean,sky,target*(1.-stars));
       float ray=noise(vec2((x+dx-.23*y)*.42-time*1.4,y*.017+time*.33));
       float light=target;
       return mix(still,sky*(1.+light*(.14*sin(phase+time*1.56)+.47*(ray-.5))),smoothstep(0.,.32,safe));
     }
     void main(){
       if(theme==5){
         // Project the visible cap of Earth onto a sphere. Rotate longitude
         // and sample the painted features without touching the window frame.
         vec2 point=box.xy+world.xy*box.zw;
         vec2 q=(point-vec2(141.,2115.))/1925.;
         float r=dot(q,q);
         float z=sqrt(max(0.,1.-r));
         float angle=.074*sin(time*.091);
         float delta=1925.*(q.x*(cos(angle)-1.)-z*sin(angle));
         float weight=smoothstep(0.,.016,1.-r)*smoothstep(0.,84.,point.x)
             *(1.-smoothstep(460.,650.,point.x))*(1.-smoothstep(314.,343.,point.y));
         vec2 uv=(point+vec2(delta*weight,0.))*vec2(1.,aspect)/960.;
         vec3 color=texture(radiance,uv).rgb;
         float sun=exp(-pow(abs(point.x-260.-220.*sin(time*.14))*.006,2.));
         color+=vec3(.14,.31,.42)*sun*exp(-abs(1.-r)*62.);
         frag=vec4(color,weight);
         return;
       }
       if(theme==8){
         vec2 p=box.xy+world.xy*box.zw;
         frag=vec4(fall(p,art(p),vec4(149.,300.,8.,99.),9.,.88),1.);return;
       }
       if(theme>=6){
         vec2 p=box.xy+world.xy*box.zw;
         vec3 base=art(p);
         if(theme==6&&p.y<160.){frag=vec4(polar(p,false),1.);return;}
         if(theme==7&&p.y<120.){
           float flex=(1.-smoothstep(535.,946.,p.x))*(1.-smoothstep(50.,108.,p.y));
           float gust=sin(time*.97+p.x*.014)+.39*sin(time*1.93+p.x*.037);
           frag=vec4(art(p+vec2(1.64,3.38)*gust*flex*smoothstep(470.,524.,p.x)),1.);return;
         }
         if(theme==9&&(p.y<323.||p.x>777.&&p.y<429.)){
           base=fall(p,base,vec4(406.,123.,-38.,129.),21.,.77);
           base=fall(p,base,vec4(843.,346.,-30.,73.),32.,1.26);
           frag=vec4(base,1.);return;
         }
         if(theme==10&&p.y<414.){
           base=fall(p,base,vec4(421.,245.,5.,22.),43.,1.26);
           base=fall(p,base,vec4(383.,274.,5.,26.),42.,1.6);
           base=fall(p,base,vec4(414.,370.,35.,40.),30.,1.57);
           base=fall(p,base,vec4(580.,355.,29.,37.),49.,1.6);
           base=fall(p,base,vec4(669.,356.,8.,26.),37.,1.54);
           frag=vec4(base,1.);return;
         }
       }
       if(theme==4||theme>=6){
         vec2 point=box.xy+world.xy*box.zw;
         float v=theme==4?world.y:sat((point.y-waterSpan.x)/waterSpan.y);
         float reach=smoothstep(0.,.22,v)*(1.-smoothstep(.84,1.,v));
         vec2 uv=point*vec2(1.,aspect)/960.;
         vec3 base=texture(radiance,uv).rgb;
         // The pavement holds only a thin film of water. A localized
         // impact alters the reflected lantern rather than moving the paving.
         if(chopScale<.4){
           vec2 cell=point*vec2(.022,.071);
           vec2 tile=floor(cell);
           float random=fract(dot(mod(tile,31.),vec2(.157,.617)));
           float lifetime=time*(.39+.26*random)+random*35.;
           float phase=fract(lifetime);
           vec2 shift=fract(vec2(1.618,2.376)*(random*31.+floor(lifetime)));
           vec2 offset=fract(cell)-.25-.5*shift;
           float dist=length(offset);
           float packet=dist-.41*phase;
           float slope=sin(81.*packet)*exp(-340.*packet*packet)*smoothstep(0.,.08,phase)*(1.-smoothstep(.22,.94,phase));
           float amount=smoothstep(.08,.48,storm)*.88+chopScale*.34;
           vec2 delta=offset/(dist+.001)*slope*amount;
           vec3 bounce=texture(radiance,uv+delta*vec2(.002,.016)).rgb;
           frag=vec4(mix(base,bounce,.74)+.11*delta.y,reach);
           return;
         }
         // Smooth, long waves for the lake. Runoff moves diagonally
         // downstream, carrying the shorter facets with it.
         vec2 q=vec2(point.x,v*waterSpan.y/(.56+.44*v));
         q-=runoff*time*vec2(19.,11.);
         float swellY=(noise(q*vec2(.15,.73)-vec2(.4,3.1)*time)-.5)*4.;
         vec2 tilt=capillaries(q*.49,time*.36+swellY);
         float amplitude=(.32+.8*v)*chopScale*(1.+.24*storm);
         vec2 ripple=vec2(tilt.x*.8,tilt.y*1.8+2.4*swellY)*amplitude;
         vec3 incident=texture(radiance,uv+vec2(ripple.x,ripple.y*aspect)/960.).rgb;
         if(theme==6){
           base=polar(point,true);incident=polar(point+ripple,true);
           reach=1.;
         }
         vec3 water=mix(base,incident,.75)*(1.+.081*tilt.y*amplitude);
         float flash=smoothstep(.81,1.05,tilt.y+.11*swellY)*amplitude;
         frag=vec4(water+flash*(.04+incident*.26),theme==6?1.:reach*.94);
         return;
       }
       float x=world.x,d=beach.x,b=beach.y,s=beach.z,t=time;
       bool night=theme==1,lagoon=theme==2,rock=theme==3;
       float p=swell.x;
       vec2 uv=vec2(x,world.z);
       float nearShore=smoothstep(b-.07,b+.22,d);
       float age=swell.y;
       bool beachBreak=!rock;
       // At the lip the crest detaches. Give the falling sheet time to
       // land before releasing the forward rush of aerated water.
       float impact=lagoon?.29:beachBreak?.44:0.;
       float clock=(age-impact)/tau;
       // Each crest leaves a bore on the sloping shelf. Calculate the advance
       // of both the new bore and the previous draining sheet, then keep the
       // outer envelope. Their intersection is continuous across cycles.
       float a0=fract(clock);
       float setIndex=floor(clock);
       float furthest=b,frontAge=0.,band=0.,leftover=0.;
       for(int i=0;i<2;i++){
         float elapsed=a0+float(i);
         float id=setIndex-float(i);
         float force=.95+.055*cos(2.11*id+x*.0034)+.02*sin(x*.036-id);
         float duration=1.27+.12*sin(id*2.1+x*.002);
         float q=sat(elapsed/duration);
         float f=beachBreak?q*pow((q+.065)/1.065,-.23):pow(q,.77);
         float run=4.*f*(1.-f);
         float start=b+(beachBreak?.048:0.);
         float reach=start+(1.015-start)*run*force;
         float behind=(reach-d)*s*178.;
         if(beachBreak)reach=mix(b,reach,1.-smoothstep(1.12,1.40,elapsed));
         if(reach>furthest){furthest=reach;frontAge=elapsed;}
         band+=exp(-abs(behind)/max(1.,4.+7.*s))*smoothstep(.0,.15,elapsed)*(1.-smoothstep(.43,.9,elapsed));
         leftover+=smoothstep(.0,.18,elapsed)*(1.-smoothstep(.35,.97,elapsed))*smoothstep(-.04,.035,reach-d);
       }
       float slide=(furthest-b)*s*178.;
       float ebb=smoothstep(.41,.91,frontAge);

       vec2 flow=vec2(x-2.*sin(.32*t+x*.017),screenY-slide*.81);
       float n=noise(vec2(x*.49,(world.z-12.*t)*.46));
       float m=noise(uv*vec2(.26,1.12)+vec2(1.4,-9.)*t);
       float perspective=.32+.68*smoothstep(.0,.27,d);
       vec2 detail=capillaries(vec2(x*.69,world.z*.56)+vec2(n*3.5,m*2.7),t*.86+.15*sin(p));
       detail*=perspective*(1.-.68*nearShore);
       float fine=noise(uv*vec2(.75,1.48)-vec2(1.,17.)*t);
       vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
       if(normal.y<0.)normal=-normal;
       normal=normalize(normal+vec3((m-.5)*.52+.044*detail.x,0.,(.117*detail.y+(m-.5)*.74+(fine-.5)*.31+(n-.5)*.48)*(1.+storm)));
       vec3 eye=normalize(vec3((480.-x)*.00041,.10+.38*sat(d),1.));
       vec3 reflected=reflect(-eye,normal);
       float sun=rock?563.:lagoon?209.:night?870.:117.;
       float across=(x-sun)/(25.+sat(d)*100.);
       vec3 deep=night?vec3(.016,.075,.21):rock?vec3(.047,.105,.21):lagoon?vec3(.19,.38,.55):vec3(.19,.28,.42);
       vec3 shoal=night?vec3(.004,.21,.33):rock?vec3(.04,.24,.35):lagoon?vec3(.024,.64,.69):vec3(.029,.385,.42);
       vec3 sky=night?vec3(.07,.32,.61):rock?vec3(.52,.68,.91):vec3(.95,.56,.54);
       vec3 glint=rock?vec3(1.,1.,.95):vec3(1.,.74,.48);
       if(lagoon)sky=mix(sky,deep,.42);
       float shallow=smoothstep(.02,b+.13,d+.12*(n-.5));
       vec3 sea=mix(deep,shoal,shallow);
       float face=reflected.y;
       float fresnel=pow(1.-sat(dot(eye,normal)),4.);
       sea*=.95+.71*(n-.5)+.52*normal.z+.085*detail.y;
       // Break the sky reflection into cool creases and warm, thin facets.
       float facet=smoothstep(.44,.74,detail.y+.56*(n-.5)+.27*cos(p));
       vec3 light=night?vec3(.11,.62,.99):rock?sky:mix(sky,vec3(1.,.85,.67),.55);
       sea+=facet*light*(.075+.21*fresnel);
       if(lagoon){
         float reef=noise(vec2(x*.12,screenY*.24));
         sea*=1.-smoothstep(.5,.65,reef)*.44*shallow;
         float caustic=abs(noise(uv*.29+vec2(t*1.2,n*12.))-.53);
         sea+=vec3(.26,.24,.14)*(1.-smoothstep(.001,.014,caustic))*shallow;
       }
       sea=mix(sea,sky,(.065+.36*fresnel)*smoothstep(-.22,.24,face));
       float ray=across+normal.x*9.;
       float flash=exp(-ray*ray*2.-pow(abs(face-.18)*6.,2.));
       sea+=glint*(.11*exp(-across*across)+flash*.55+smoothstep(.63,.96,flash)*.78)*(night?.31:1.);
       // Water thins over sand. Foam moves with the sheet, stretches as it
       // advances, and separates into strands on the receding edge.
       float ruffle=noise(vec2(x*.32+time,slide*.21));
       float edge=(furthest-d)*s*178.+(ruffle-.5)*26.*s+1.32*sin(x*.108+.12*slide);
       vec2 foamUV=flow*vec2(.42,.85);
       float foam=noise(foamUV+vec2(3.*n,5.*ruffle));
       float bubbles=noise(foamUV*2.43+vec2(6.*foam,t*.69));
       float lace=abs(foam-.49);
       float crest=cos(p-.17)+(n-.5)*1.05+(fine-.5)*.36;
       float breakage=smoothstep(b-.16,b+.02,d)*(1.-smoothstep(b+.07,b+.28,d));
       float speck=smoothstep(.54,.63,bubbles+.24*(m-.5));
       float lip=smoothstep(.83,1.08,crest+.16*speck)*breakage;
       float ridge=1.-smoothstep(.027,.21,abs(sin(p-.31)+.65*(n-.5)));
       lip+=ridge*smoothstep(.65,.95,crest)*(.17+.72*breakage);
       sea*=1.-.24*breakage*smoothstep(.26,.79,sin(p));
       float trail=nearShore*(1.-smoothstep(.004,.027,lace))*(.17+.32*leftover+.2*ebb);
       float rim=exp(-abs(edge)/(.57+1.38*s));
       float fringe=exp(-abs(edge-1.3)/(1.+8.*s))*(speck+.68*(1.-smoothstep(.008,.027,lace)));
       trail+=fringe*.62+speck*nearShore*smoothstep(.46,.62,foam)*.75;
       if(beachBreak){
         float stage=mod(age+tau*.5,tau)-tau*.5;
         float scale=shoalData.z;
         float span=shoalData.y;
         float depth=shoalData.x;
         // Solve the same perspective equation as the grid for the
         // undisplaced crest. Measure foam against its projected position.
         float location=((1.+4.*b)*exp(stage/(1.33*8.15))-1.)*.25;
         float rise=smoothstep(-1.65,-.32,stage)*(1.-smoothstep(1.65,2.9,stage));
         float plunge=sat((stage+.13)/(impact+.13));
         float high=(lagoon?3.5:10.8)*scale*smoothstep(0.,b,location)*(1.+.68*rise);
         float crestY=depth+span*(location-b)-.94*high+4.1*rise*scale;
         float contact=depth+.048*span;
         float size=max(.26,scale);
         float turbulence=noise(vec2(.41*x,clock*31.));
         float foamTop=(turbulence-.5)*19.+(fine-.5)*5.+.8*sin(.116*x+t*2.);
         float split=stage+1.45*(turbulence-.5)+.09*sin(.061*x+age);
         float whitecap=smoothstep(-.79,-.09,split)*(1.-smoothstep(.32,.81,split));
         // The lip accelerates down the face, leaving a dark pocket below.
         float bottom=mix(crestY,contact,plunge*plunge);

         float lipNoise=noise(vec2(x*.95,screenY*.56-9.*t));
         float beads=noise(vec2(.26*x,stage*11.+.17*screenY));
         float above=(screenY-crestY)/size+foamTop+18.*(beads-.5)+7.*(lipNoise-.5);
         float under=(screenY-bottom)/size+foamTop*.57+20.*(beads-.5)+11.*(lipNoise-.5);
         float width=.47+1.55*rise+2.9*plunge+sat(6.*(beads-.46))*2.;
         float veil=smoothstep(-width-1.,-.3,above)*(1.-smoothstep(width-.6,width+1.5,under));
         float falling=smoothstep(.13,.38,plunge)*(1.-smoothstep(.67,1.,plunge));
         float pocket=exp(-abs(under-5.)*.13)*falling;
         sea*=1.-.37*pocket;
         sea+=vec3(.02,.119,.105)*exp(-abs(above-1.)*.23)*rise*(1.-plunge);
         float lather=noise(vec2(.76*x,under*.66+age*4.3));
         lip=whitecap*veil*sat(.64+(lather-.49)*3.8+(lipNoise-.49)*2.7+speck*.38);
         float windblown=exp(-abs(above+3.)*.25)*smoothstep(.52,.67,lipNoise);
         lip+=whitecap*windblown*.95;
         // On impact the leading roller spreads, loses height and drains.
         float life=fract(clock);
         float travel=sat(life/(1.27+.12*sin(setIndex*2.1+x*.002)));
         float q=travel*pow((travel+.065)/1.065,-.23);
         float front=contact+span*(1.015-b-.048)*4.*q*(1.-q)*(.95+.055*cos(2.11*setIndex+x*.0034)+.02*sin(x*.036-setIndex));
         float distance=(front-screenY)/size+foamTop+15.*(foam-.5)+14.*(bubbles-.5);
         float roll=smoothstep(0.,.029,life)*(1.-smoothstep(.14,.4,life));
         float fill=smoothstep(-4.,1.,distance)*(1.-smoothstep(3.,20.+49.*life,distance));
         float air=noise(vec2(x*.54,distance*.57+life*10.));
         lip+=roll*fill*sat(.61+(air-.5)*4.3+speck*.33);
         float splash=stage-impact;
         float burst=smoothstep(-.16,.08,splash)*(1.-smoothstep(.18,.94,splash));
         float sprayY=(screenY-contact)/size+foamTop+9.*(bubbles-.5);
         float froth=exp(-abs(sprayY+3.-splash*11.)*.108);
         lip+=burst*froth*sat(.84+3.8*(air-.5)+.26*speck);
         float arc=sat((splash+.045)/.65);
         float spray=4.*arc*(1.-arc)*(.8+sat(5.*(turbulence-.45)));
         float mist=smoothstep(-19.*spray-2.,-2.*spray, sprayY)*(1.-smoothstep(-3.,2.,sprayY));
         float drops=noise(vec2(x*1.55,1.44*(screenY+size*spray*15.)));
         lip+=spray*mist*(.21+.86*smoothstep(.54,.65,drops));
         trail*=.35+.65*leftover;
         rim*=.52+.31*(1.-ebb);
         band*=.38;
         if(lagoon){
           lip*=.54;
           // Moving reflections under the deck, clipped by the pilings.
           float beam=x+3.*detail.y+17.*(m-.5);
           float post=abs(fract((beam-602.)/24.)-.5);
           float deck=smoothstep(565.,640.,x)*(1.-smoothstep(315.,381.,screenY));
           sea*=1.-deck*(.16+.53*smoothstep(.32,.49,post));
           sea+=vec3(1.,.62,.25)*deck*exp(-abs(beam-775.)*.048)*(.32+.27*detail.y);
         }
         if(night){
           // Brief blue emission at impact, then an afterglow downstream.
           float emission=burst*exp(-abs(sprayY)*.059)+roll*fill+lip*.62;
           sea+=vec3(.005,.41,.58)*emission;
           float flecks=smoothstep(.62,.72,foam+.5*(bubbles-.5));
           sea+=vec3(.08,.72,.81)*flecks*leftover*nearShore;
         }
       }
       float wash=sat(lip+trail+rim*(.93-.19*ebb)+nearShore*band*sat(.57+4.*(foam-.5)+.44*speck));
       vec3 white=night?vec3(.07,.94,1.):rock?vec3(.76,.89,1.):vec3(1.,.94,.88);
       vec3 wet=night?vec3(.036,.094,.21):lagoon?vec3(.85,.61,.49):vec3(.65,.399,.415);
       float reflection=exp(-abs(x-(night?835.:607.)+13.*(m-.5))*.035);
       wet+=sky*(.079+.12*(m-.5)+.29*reflection);
       wet+=glint*.18*reflection*sat((fine-.45)*6.);
       wet+=vec3(.14,.115,.091)*(noise(vec2(x*.36,screenY*1.18))-.5);
       float film=smoothstep(0.,s*74.+3.,edge);
       if(!rock)sea=mix(wet*.88+sky*.12,sea,mix(1.,.26+.74*film,nearShore));
       if(night)sea+=vec3(.0,.33,.49)*(breakage*max(crest,0.)+rim+band*.73);
       else sea+=shoal*.33*max(crest,0.)*breakage;
       sea=mix(sea,white,wash*(.86+.14*speck));
       if(night)sea+=vec3(.22,.62,.73)*smoothstep(.64,.7,bubbles)*(wash+.16);
       else sea+=vec3(.26,.18,.11)*speck*wash;
       wet+=white*rim*.68;
       wet*=1.-.21*exp(-abs(edge+2.)*.53);
       float alpha=smoothstep(.0,rock?5.:9.,swell.z)*smoothstep(0.,44.,box.x+box.z-x);
       if(lagoon)alpha*=1.-smoothstep(540.,620.,x)*(1.-smoothstep(306.,348.,screenY));
       if(rock)alpha*=smoothstep(0.,60.,x-box.x);
       else alpha*=1.-smoothstep(-.23,.94,beach.w);
       frag=vec4(rock?sea:mix(wet,sea,smoothstep(-1.,1.2,edge)),alpha);
     }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   const loc=name=>gl.getUniformLocation(program,name);
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from(froth(),v=>255*v));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   const clock=loc('time'),wind=loc('storm');
   gl.uniform1i(loc('radiance'),1);
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
   // Reuse a frame only during this synchronous paint. The GL drawing
   // buffer is transient and may be discarded after the browser composites.
   let previous,lastT,lastR;
   function render(id,t,rough,mirror){
     if(painting&&id===previous&&t===lastT&&rough===lastR)return;
     gl.uniform1f(clock,t);gl.uniform1f(wind,rough);
     if(mirror)gl.drawArrays(gl.TRIANGLES,0,3);
     else{
       gl.clear(gl.COLOR_BUFFER_BIT);
       gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,578,144);
     }
     previous=id;lastT=t;lastR=rough;
   }
   const resize=(w,h)=>{
     view.width=Math.ceil(w);view.height=Math.ceil(h);
     gl.viewport(0,0,view.width,view.height);
   };
   return (c,k,t,rough,small,img)=>{
     if(img&&!gl.isContextLost()){
       const [begin,end,,strength]=mirrors[k],special=materials[k];
       const top=special?special[1]:begin,height=end-top;
       if(previous!==k){
         const density=small?1:k==='sakura'?2:1.5;resize(960*density,height*density);
         gl.uniform2f(loc('waterSpan'),begin,end-begin);
         gl.uniform1i(loc('theme'),special?special[0]:k==='orbit'?5:4);
         gl.uniform4f(loc('box'),0,top,960,height);
         gl.uniform1f(loc('chopScale'),strength);
         gl.uniform1f(loc('runoff'),k==='autumn'?1:k==='springs'?.13:0);
         gl.uniform1f(loc('aspect'),img.naturalWidth/img.naturalHeight);
         gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
       }
       render(k,t,rough,true);
       c.drawImage(view,0,top,960,height);
       return true;
     }
     if(gl.isContextLost())return false;
     const chart=beaches[k],x=chart[0][0],y=Math.min(...chart.map(r=>r[1]))-2;
     const w=chart.at(-1)[0]-x,h=(k==='coast'?233:474)-y;
     const id=k+small;
     if(previous!==id){
       const ratio=small?1.25:2.;
       resize(w*ratio,h*ratio);
       gl.uniform4f(loc('box'),x,y,w,h);
       gl.uniform1i(loc('theme'),['hawaii','tide','bungalow','coast'].indexOf(k));
       gl.uniform1i(loc('count'),chart.length);
       gl.uniform1fv(loc('xs[0]'),chart.map(r=>r[0]));
       gl.uniform4fv(loc('row[0]'),chart.flatMap(r=>r.slice(1)));
     }
     render(id,t,rough,false);
     c.drawImage(view,x,y,w,h);
     return true;
   };
 }
 function waterLayer(k,small,img){
   if(ocean===undefined){
     try{ocean=oceanRenderer()}catch(error){console.warn('Ocean renderer unavailable',error);ocean=null}
   }
   const mirror=mirrors[k];
   const mask=mirror?new Path2D(mirror[2]):k==='coast'?new Path2D(rockLine):null;
   let fallback;
   if(materials[k]){
     const extra=new Path2D(materials[k][2]);
     mask.addPath(extra);
   }
   return (c,t,rough)=>{
     if(mask){c.save();c.clip(mask,materials[k]?'nonzero':'evenodd')}
     const drawn=ocean?.(c,k,t,rough,small,mirror?img:null);
     if(mask)c.restore();
     if(!drawn&&k!=='orbit'&&k!=='train')(fallback??=mirror?mirrorWater(img,k):surfLayer(k,small))(c,t,rough);
   };
 }
 function surfLayer(k,small){
   const chart=beaches[k],night=k==='tide',rocks=k==='coast',lagoon=k==='bungalow';
   const unit=small?2.5:1.5,x0=chart[0][0],y0=Math.min(...chart.map(r=>r[1]))-2;
   const W=Math.ceil((chart.at(-1)[0]-x0)/unit),H=Math.ceil(((rocks?233:474)-y0)/unit);
   const buffer=document.createElement('canvas');buffer.width=W;buffer.height=H;
   const pen=buffer.getContext('2d'),frame=pen.createImageData(W,H),rgba=frame.data,noise=froth();
   const columns=Array.from({length:W},(_,i)=>{
     const x=x0+i*unit,b=chart.findIndex(pt=>pt[0]>x),l=chart[b-1],r=chart[b],p=(x-l[0])/(r[0]-l[0]);
     const [,start,hit,end,sand]=l.map((v,j)=>v+(r[j]-v)*p);
     const fade=clamp((W-i)*unit/(rocks?15:34))*clamp((i*unit+(!x0?60:0))/54);
     const reach=end-start,focus=rocks?563:lagoon?209:night?880:117;
     const sun=(x-focus)/(rocks?62:lagoon?51:night?33:60);
     const ledge=rocks?[[135,173],[213,184],[268,205],[313,222],[399,224],[440,213],[472,202],[515,187],[549,196],[575,174],[608,153],[636,145]]:null;
     let bottom=500;
     if(rocks){
       const j=ledge.findIndex(a=>a[0]>x),a=ledge[j-1],b=ledge[j];
       bottom=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
     }
     const hue=lagoon?0:clamp((x-80)/690);
     return {x,start,hit,end,sand,fade,reach,sun,hue,bottom};
   });
   const boundary=rocks?new Path2D(rockLine):null;
   // Interpolate a continuous periodic field. Two crossing swell systems
   // travel at different speeds. High-frequency capillaries roughen the normals.
   function sample(X,Y){
     const a=Math.floor(X),b=Math.floor(Y),u=X-a,v=Y-b;
     const i=a&255,j=(a+1)&255,A=(b&255)<<8,B=((b+1)&255)<<8;
     return (noise[A+i]*(1-u)+noise[A+j]*u)*(1-v)+(noise[B+i]*(1-u)+noise[B+j]*u)*v;
   }
   const lut=Float32Array.from({length:4096},(_,i)=>sin(i*.0015339807878856412));
   const S=x=>lut[(x*651.8986469)&4095];
   let last=-1;
   return (c,t,rough)=>{
     if(t-last>=(small?.045:.029)||last<0||t<last){
       last=t;rgba.fill(0);
       const T=t*(1+.15*rough),velocity=rocks?1.48:lagoon?.97:1.2;
       for(let i=0;i<W;i++){
         const {x,start,hit,end,sand,fade,reach,sun,hue,bottom}=columns[i];
         const depth=clamp(reach/139),slope=(hit-start)/reach;
         const jitter=S(.043*x+T)*.13+S(.017*x-T*.71)*.24+S(.12*x+T*.43)*.046;
         const along=x*.0036+jitter,phase=velocity*T-along;
         const set=.85+.13*S(T*.48+x*.014)+.09*S(T*.84+x*.037);
         const amp=(rocks?9:lagoon?6.4:14)*depth*set*(1+.35*rough);
         const tide=phase-13.9,swash=.5+.5*S(tide+.35*S(tide));
         const front=end+(swash-.5)*depth*42+(sample(x*.33,17+T*1.6)-.5)*19*depth;
         const limit=Math.min(H,Math.ceil((sand-y0)/unit));
         const light=1/(1+sun*sun*2.1);
         // Project displaced water samples from the horizon toward the eye.
         // Near facets overwrite farther ones when a steep wave folds over.
         let prev=Math.floor((start-y0)/unit)-1,pr=0,pg=0,pb=0;
         for(let row=prev+1;row<limit;row++){
           const y=y0+row*unit,dist=y-start,v=Math.max(0,dist/reach);
           const d=front-y;
           const idx=(row*W+i)*4;
           const fit=fade*clamp(dist/(lagoon?21:9))*clamp((sand-y)/16)*clamp((bottom-y)/16);
           if(!rocks&&d<0){
             // Exposed sand retains the sky color. It darkens on retreat
             // and loses its reflection above the high-water line.
             const sheen=clamp(1+d/45),grain=noise[(x&255)+((y&255)<<8)]-.5;
             const sparkle=clamp(1-Math.abs(x-(night?866:lagoon?650:604)+grain*93)/59)*(.67+sheen*.33);
             const film=sample(x*.41,d*.91+T*.9),residue=clamp(1+d/22)*clamp((film-.57)*9)*.6;
             const streak=9*S(y*.8+x*.19+grain)*sheen;
             rgba[idx]=(night?15:lagoon?220:191)+grain*79+sparkle*67+streak+residue*(night?28:74);
             rgba[idx+1]=(night?48:lagoon?159:120)+grain*62+sheen*12+sparkle*58+streak+residue*97;
             rgba[idx+2]=(night?82:lagoon?121:111)+grain*50+sheen*18+sparkle*25+streak+residue*121;
             rgba[idx+3]=fit*254;continue;
           }
           const z=v/(.42+.58*v),q=13.9*z-phase;
           const chop=S(x*.027+z*31-T*1.82)+.53*S(z*54-.052*x-T*2.65)+.32*S(x*.075+z*130-T*3.76);
           const swell=S(q+.21*chop),crest=clamp(.5+.5*swell);
           const shoal=clamp(v*3)*clamp((1-v)*2.7);
           const height=amp*shoal*(crest*crest+.086*chop-.24);
           const projected=row-Math.round(height/unit);
           if(projected<0||projected>=H)continue;
           const slopeY=S(q+1.571)*crest*1.35+.21*chop;
           const texU=x*.36+7*S(z*14+T*.5),texV=395*z-T*13;
           const ripple=sample(texU,texV)-.5;
           const grain=sample(x*.91+z*14,775*z+4*T)-.5;
           const normal=slopeY*shoal+3.2*ripple+grain*1.64;
           const glint=clamp(1-Math.abs(normal-.19)*1.95);
           const spec=glint*glint*light;
           const shade=clamp(.49+normal*.47),near=clamp(v*2);
           const rim=clamp((crest-.78)*4.6)*shoal;
           const reflected=shade*(.55+.45*near);
           let R,G,B;
           if(night){
             R=1+reflected*13;G=26+reflected*59+near*13+rim*41;B=57+reflected*78+rim*37;
           }else if(rocks){
             R=4+reflected*40;G=22+reflected*60+rim*22;B=44+reflected*72+rim*20;
           }else if(lagoon){
             R=10+reflected*66;G=94+reflected*74+near*47;B=127+reflected*63+near*15;
           }else{
             R=22+reflected*86+18*(1-hue)-rim*25;
             G=62+reflected*61+near*27+hue*15+rim*17;
             B=94+reflected*50+near*5+rim*9;
           }
           const solar=spec*192+light*35+clamp((normal-.63)*3.6)*15;
           if(lagoon){
             const net=clamp(1-Math.abs(1.6*ripple+.53*grain+.22*S(x*.084+z*32-T))*13)*near;
             R+=net*74;G+=net*48;B+=net*39;
           }
           R+=solar;G+=solar*(rocks?.97:.74);B+=solar*(rocks?.92:.53);
           const terrace=clamp((v-slope+.11)*4.6),frothFront=clamp(1-d/(depth*44+2));
           const eddy=sample(x*.57+4*chop,d*1.06-T*3.3),lace=sample(x*1.27,d*2.12-T*5.2);
           const turbulent=clamp((eddy-.49)*5.8+(lace-.5)*4.4);
           const scud=clamp((.053-Math.abs(eddy+.31*lace-.64))*19);
           const breaking=clamp((crest-.74)*4.6)*clamp((v-slope+.31)*4.8);
           const lip=clamp(1-d/(1.75+depth*4.8));
           const bubbles=clamp(turbulent*(.04+.5*terrace+frothFront*.47)+lip*.82+breaking*(turbulent+.17)+scud*.41*terrace);
           const foam=clamp(bubbles*(.14+.86*clamp(v*2.1))+clamp(8*grain-1.26)*.36);
           const glow=night?(breaking*.42+frothFront*.26+turbulent*.16):0;
           R+=((night?37:rocks?161:255)-R)*foam;
           G+=((night?249:rocks?200:lagoon?255:228)-G)*foam+glow*127;
           B+=((night?255:rocks?223:lagoon?248:220)-B)*foam+glow*149;
           // Linearly shade the projected face between adjacent mesh vertices.
           const gap=projected-prev;
           for(let m=1;m<gap;m++){
             const j=((prev+m)*W+i)*4,u=m/gap;
             rgba[j]=pr+(R-pr)*u;rgba[j+1]=pg+(G-pg)*u;rgba[j+2]=pb+(B-pb)*u;rgba[j+3]=fit*255;
           }
           const j=(projected*W+i)*4;
           rgba[j]=R;rgba[j+1]=G;rgba[j+2]=B;rgba[j+3]=fit*255;
           prev=projected;pr=R;pg=G;pb=B;
         }
       }
       pen.putImageData(frame,0,0);
     }
     if(boundary){c.save();c.clip(boundary)}
     c.drawImage(buffer,x0,y0,W*unit,H*unit);
     if(boundary)c.restore();
   };
 }
 // Each polygon is a receiving surface. Vertices follow the water, not the
 // rectangular crop of the whole scene. The last value controls roughness.
 // Additional material masks use the same camera as the original art.
 const materials={
   aurora:[6,0,'M164 0H960V113L910 123L873 110L833 133L770 118L733 100L710 110L671 81L626 116L609 107L580 131L536 135L472 130L380 155L303 133L275 140L230 125L193 115Z'],
   sakura:[7,0,'M469 0H960V109H780L707 87H470Z'],
   train:[8,299,'M133 299H176V405H133Z'],
   springs:[9,115,'M382 120L435 118L390 260H331Z M802 342L882 344L858 429H778Z'],
   autumn:[10,236,'M327 240H476V311H327Z M373 347H727V414H373Z']
 };
 const mirrors={
   train:[299,405,'',0],
   orbit:[165,369,'M0 165H645L641 326L0 369Z',0],
   sakura:[159,231,'M111 186L420 166L687 173L836 212L778 232H198Z',.67],
   aurora:[222,310,'M187 268L434 230L960 224V313H352Z',.88],
   starfall:[213,310,'M196 249L492 224L950 218L960 319H312Z',.74],
   lanterns:[255,474,'M0 282L386 257L873 277L960 309V371L823 377L703 479H0Z M529 304H596V362H529Z M788 300H888V382H788Z',.92],
   tokyo:[170,232,'M126 180L411 171L854 203L930 236H311Z',1.08],
   rooftop:[373,473,'M163 386L359 374L710 457L757 475H100Z',.29],
   shrine:[388,474,'M308 464L582 389L769 396L682 474H340Z',.32],
   kyoto:[305,473,'M598 311L703 315L890 473H238Z',.18],
   springs:[326,471,'M87 390L302 337L560 330L820 360L881 454L326 465L267 427Z',.75],
   autumn:[405,474,'M384 410L791 407L950 474H564Z',1.3]
 };
 function mirrorWater(img,k){
   const [top,end,path,chop]=mirrors[k],shape=new Path2D(path);
   const W=720,H=Math.ceil((end-top)*.75);
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
   const b=canvas.getContext('2d',{willReadFrequently:true});
   const height=img.naturalHeight*W/img.naturalWidth;
   // Recover a local map of incoming light. Isolate reflected light from
   // the baked ripples by integrating several neighboring rows.
   b.drawImage(img,0,-top*.75,W,height);
   const ref=b.getImageData(0,0,W,H),src=ref.data,out=b.createImageData(W,H),dst=out.data;
   const map=new Uint8ClampedArray(src.length);
   for(let i=0;i<src.length;i++){
     const up=Math.max(i-8*W,0),down=Math.min(i+8*W,src.length-1);
     map[i]=(src[i]*2+src[up]+src[down])*.25;
   }
   const n=froth();let last=-1;
   return (c,t,rough)=>{
     if(t-last>.046||t<last){
       last=t;
       for(let y=0;y<H;y++){
         const v=y/H,z=v/(.39+.61*v),strength=chop*(.6+v*1.27)*(1+rough*.5);
         const q=z*59-2.8*t,shift=t*8.6-z*516;
         const a=Math.floor(shift),f=shift-a,A=(a&255)*256,B=((a+1)&255)*256;
         const long=sin(q),across=cos(q);
         for(let x=0;x<W;x++){
           const i=x+y*W,j=x>>2&255,h=x>>1&255;
           const slope=((n[A+j]*(1-f)+n[B+j]*f)-.5)*6.7;
           const capillary=n[((x+23)&255)+((y&255)<<8)]-.5;
           const tilt=long*(n[256+h]-.5)+across*(n[768+h]-.5)+slope;
           const u=Math.max(0,Math.min(W-1,x+strength*(slope*2+capillary)));
           const r=Math.max(0,Math.min(H-1,y+strength*(tilt*6+capillary*8)));
           const index=((u|0)+(r|0)*W)*4,next=Math.min(index+4*W,map.length-4);
           const blend=r%1,gain=1+strength*.23*tilt,glitter=clamp((tilt-.63)*2.8)*38*strength;
           for(let ch=0;ch<3;ch++)dst[i*4+ch]=gain*(map[index+ch]*(1-blend)+map[next+ch]*blend)+glitter;
           dst[4*i+3]=Math.min(1,4*v)*Math.min(1,10*(1-v))*(chop>.5?225:129);
         }
       }
       b.putImageData(out,0,0);
     }
     c.save();c.clip(shape,'evenodd');c.drawImage(canvas,0,top,960,end-top);c.restore();
   };
 }
 // Cache per material rather than per element. The wallpaper and foreground
 // see the same clock and use one raster. Release the old pair on rotation.
 const surfaceCache=new Map();
 function surface(k,img,small){
   if(!beaches[k]&&!mirrors[k])return null;
   const id=k+':'+small;
   if(!surfaceCache.has(id)){
     if(surfaceCache.size>=3)surfaceCache.delete(surfaceCache.keys().next().value);
     surfaceCache.set(id,waterLayer(k,small,img));
   }
   return surfaceCache.get(id);
 }
 // Source light and its receiving surfaces change together. Coordinates
 // are in the painting's own perspective, before screen cropping.
 const lighting={
   cabin:[[725,148,87,42,710,191,129,28],[794,150,33,23,832,177,81,20]],
   library:[[763,367,34,47,746,419,114,35],[79,361,42,52,145,418,112,40],[921,290,34,43,894,339,62,45]],
   cafe:[[683,54,73,72,638,320,176,89],[937,297,38,48,866,388,87,41]],
   kyoto:[[804,255,41,48,786,418,30,98],[454,270,29,37,432,397,23,66]],
   shrine:[[886,224,40,52,846,362,82,78],[568,297,21,27,530,425,23,67]],
   lanterns:[[565,343,37,38,565,412,28,74],[835,357,62,52,845,418,31,54]],
   bungalow:[[772,203,54,57,753,344,48,29]],
   tokyo:[[684,147,37,29,689,212,28,33],[487,146,44,33,491,206,41,36]],
   rooftop:[[148,182,32,42,215,423,31,48],[728,99,156,58,604,438,45,72]],
   observatory:[[767,288,38,45,737,343,78,32]],
   orbit:[[818,296,18,23,818,347,35,15]]
 };
 function illumination(c,k,t){
   if(!lighting[k])return;
   c.save();
   const neon=k==='tokyo'||k==='rooftop';
   for(const [x,y,w,h,X,Y,W,H] of lighting[k]){
     const intensity=neon?wave(t*.85+x)*.72+.26*wave(t*2.34+y):.51+.21*sin(t*2.06+x)+.14*sin(t*4.38+y)+.07*sin(t*7+x);
     c.globalCompositeOperation='multiply';
     glow(c,x,y,w*1.43,h*1.38,'#312033',.61*(1-intensity));
     glow(c,X,Y,W,H,'#261728',.43*(1-intensity));
     c.globalCompositeOperation='screen';
     const tint=neon?(x>600?'#e357ff':'#57cbff'):'#ffac4a';
     glow(c,x,y,w,h,tint,.55*intensity);
     glow(c,X,Y,W,H,tint,.36*intensity);
   }
   c.restore();
 }
 function causticField(c,t){
   // Refracted beams meet and separate on the seabed. Fade the pattern
   // across open water, away from the coral and the right-hand arches.
   c.save();c.globalCompositeOperation='screen';
   for(let i=0;i<37;i++){
     const x=i*26+31*sin(.69*t+i*.5),s=wave(.92*t+.83*i);
     const g=c.createLinearGradient(x,0,x+94,446);
     g.addColorStop(0,'#90ffff');g.addColorStop(.63,'#03dee88a');g.addColorStop(1,'#79fff600');
     c.globalAlpha=.025+.098*s*s;
     c.beginPath();c.moveTo(x-5,0);c.lineTo(x+13,0);c.lineTo(x+168+27*s,445);c.lineTo(x+60+65*s,445);c.fillStyle=g;c.fill();
   }
   c.strokeStyle='#8fffed';
   for(let j=0;j<11;j++){
     const Y=300+j*17;
     for(let i=0;i<14;i++){
       const x=23+i*65,y=Y+16*sin(i*.91+t*.81+j);
       const tilt=sin(x*.05+j+t*.8);
       c.globalAlpha=.026+.18*wave(t*1.35+j*3+i)*wave(i*.84+j);
       c.lineWidth=.7+wave(t*.76+i+j);
       c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+28,y-15*tilt,x+64,y+11*sin(t+i));c.stroke();
     }
   }
   c.restore();
 }
 function nightSky(img,k){
   const obs=k==='observatory',height=960*img.naturalHeight/img.naturalWidth;
   const canvas=document.createElement('canvas');canvas.width=960;canvas.height=Math.ceil(height);
   const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,960,height);
   // Clear the static streaks before animating the meteor flight.
   for(const [x,y,X,Y] of obs?[[128,128,226,72],[545,72,635,19]]:[[350,58,439,9],[844,77,895,37],[903,99,935,77]]){
     ctx.save();ctx.beginPath();ctx.moveTo(x,y-7);ctx.lineTo(X,Y-7);ctx.lineTo(X,Y+6);ctx.lineTo(x,y+6);ctx.clip();
     ctx.drawImage(img,6,-13,960,height);ctx.restore();
   }
   const barrel=new Path2D('M682 135L690 111L716 118L766 142L779 140L808 164L811 177L786 177L770 170L747 161L735 158Z');
   if(obs){
     ctx.save();ctx.clip(barrel);const shade=ctx.createLinearGradient(681,134,805,157);
     shade.addColorStop(0,'#291e29');shade.addColorStop(.66,'#64362e');shade.addColorStop(1,'#dc8046');
     ctx.fillStyle=shade;ctx.fillRect(670,96,150,93);ctx.restore();
   }
   const skyMask=new Path2D(obs?'M0 0H692L655 79 615 149 586 257 453 297 298 300 0 263Z':
     'M174 0H960V110L879 136 772 111 703 128 600 151 492 162 375 141 292 156 237 113 211 76Z');
   return (c,t)=>{
     c.save();c.clip(skyMask);
     c.drawImage(canvas,0,0);
     // Apparent rotation about the celestial pole, confined to the sky.
     c.translate(440,-360);c.rotate(.023*sin(.096*t));c.translate(-440,360);
     c.drawImage(canvas,0,0);c.restore();
     if(obs){
       const tilt=.159*sin(t*.39-.55)+.012*sin(.76*t);
       c.save();c.clip(barrel);c.drawImage(canvas,0,0);c.restore();
       c.save();c.beginPath();c.rect(657,82,159,92);c.clip();
       c.translate(743,165);c.rotate(tilt);c.translate(-743,-165);
       c.clip(barrel);c.drawImage(img,0,0,960,height);c.restore();
       glow(c,688+6*tilt,123-55*tilt,6,11,'#a0deff',.35*wave(t*.8));
     }
   };
 }
 function starlight(c,t,k){
   const obs=k==='observatory',period=obs?22:16;
   for(let i=0;i<(obs?1:3);i++){
     const u=frac((t+period-2.2-i*1.14)/period)*period/(1.12+i*.38);
     if(u>=1)continue;
     const x=(obs?434:688)-i*119-(205-19*i)*u,y=7+(obs?139:83)*u;
     const a=sin(u*Math.PI)**1.3;
     c.save();c.translate(x,y);c.rotate(obs?-.59:-.4);
     const g=c.createLinearGradient(0,0,113,0);g.addColorStop(0,'#ffffff');g.addColorStop(.35,'#a7bbffc9');g.addColorStop(1,'#bad5ff00');
     line(c,0,0,112,0,g,a,1.15);glow(c,0,0,10,5,'#b3eaff',a);c.restore();
     if(!obs){
       glow(c,x,237+y*.56,28,8,'#bf9dff',a*.35);
       reflection(c,t,x,238,21,43,'#eecaff',.85*a);
     }
   }
 }
 function sceneLight(c,k,t){
   if(k==='reef')causticField(c,t);
   if(['meadow','autumn','shrine','springs','kyoto','cabin'].includes(k)){
     c.save();c.globalCompositeOperation='multiply';
     const near=k==='cabin';
     const wind=sin(.91*t)+.41*sin(1.43*t);
     for(let i=0;i<45;i++){
       const x=960*seed(i+9),y=(near?210:441)*seed(i+41);
       const p=x*.023+t*1.34,flutter=sin(p)*.62+wind;
       c.save();c.translate(x+flutter*18,y+6*cos(p+wind));c.rotate(.71+.12*wind);
       glow(c,0,0,16+52*seed(i+5),5+16*seed(i),'#192b40',.14+.084*sin(p*.8));c.restore();
     }
     c.restore();
   }
   if(k==='orbit'){
     // Sunlight sweeps over the hull and the floor together.
     const a=wave(t*.128-1.1),x=136+458*a;
     c.save();c.globalCompositeOperation='screen';
     glow(c,x,194+.00019*(x-136)**2,150,61,'#90dbff',.45*a);
     c.translate(802-309*a,408);c.rotate(-.16);
     glow(c,0,0,188,18,'#64b6ff',a*.49);c.restore();
   }
   if(k==='cafe'||k==='library'){
     // Passing light is visible through the window, then reaches the table.
     const coffee=k==='cafe',p=frac(t/(coffee?15:34)+.22),a=sin(p*Math.PI)**3;
     c.save();c.globalCompositeOperation='screen';
     glow(c,coffee?400*p:660+p*136,coffee?216:166,coffee?105:77,128,coffee?'#ffd49c':'#4de6ff',a*.42);
     glow(c,coffee?419+194*p:672+114*p,412,167,32,coffee?'#ffa240':'#40b9d9',a*.29);c.restore();
   }
 }
 // Horizontal slices of a bank of vapour in world coordinates. The near
 // layer overtakes the far one. Each profile stays below the open sky and
 // behind its ridge, window or tree line.
 const banks={
   bungalow:[-65,578,91,68,8,'#754666','#ffd598',.37],
   tide:[-70,632,164,57,5,'#060f32','#526faf',.57],
   cabin:[110,563,48,48,6,'#433b66','#e79a9f',.47],
   meadow:[-70,530,137,92,11,'#97727a','#fff5c5',.45],
   starfall:[158,816,146,38,6,'#24183e','#b291d4',.51],
   observatory:[-65,517,327,44,8,'#182149','#938abe',.54],
   tokyo:[-32,993,43,52,8,'#0b123c','#f78094',.29],
   rooftop:[32,562,93,83,12,'#190e38','#9756b5',.44],
   lanterns:[-37,510,155,46,6,'#532c65','#f9aaab',.35],
   shrine:[60,355,282,128,8,'#172e4e','#aabed8',.38],
   autumn:[75,575,206,49,6,'#9b6755','#ffedbc',.24],
   springs:[69,551,276,105,9,'#7b9aa5','#ffffff',.37],
   kyoto:[285,446,95,42,8,'#193251','#ac9fe0',.45],
   woven:[-31,412,65,19,3,'#417081','#c8eadb',.41],
   evening:[-21,406,59,25,4,'#7b496e','#ffd7a9',.38],
   slate:[-25,383,101,17,4,'#5f7e9f','#e4f6ff',.54]
 };
 const airCache=new Map();
 function windBank(c,k,t){
   const config=banks[k];if(!config)return;
   const [x,span,y,r,speed,shade,rim,strength]=config;
   let bank=airCache.get(k);
   if(!bank){
     const surface=document.createElement('canvas');
     const w=surface.width=Math.ceil(span/2.6),h=surface.height=Math.ceil(2*r/2.6);
     const ctx=surface.getContext('2d');
     const rgb=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
     bank={surface,w,h,ctx,frame:ctx.createImageData(w,h),lo:rgb(shade),hi:rgb(rim),last:-1};
     if(airCache.size>=4)airCache.delete(airCache.keys().next().value);
     airCache.set(k,bank);
   }
   const {surface,w,h,ctx,frame,lo,hi}=bank;
   if(t-bank.last>.041||t<bank.last){
     const field=froth(),data=frame.data;
     const noise=(u,v)=>{
       u+=4096;v+=4096;
       const a=Math.floor(u),b=Math.floor(v),i=a&255,j=(a+1)&255,row=(b&255)*256,next=((b+1)&255)*256;
       const fx=u-a,fy=v-b;
       return (field[row+i]*(1-fx)+field[row+j]*fx)*(1-fy)+(field[next+i]*(1-fx)+field[next+j]*fx)*fy;
     };
     for(let j=0;j<h;j++){
       const v=(j+.5)/h,z=2*v-1;
       const drift=t*speed;
       for(let i=0;i<w;i++){
         const u=i/w,index=(j*w+i)*4;
         const a=(span*u-drift)*.12,b=v*47+17;
         const ridge=6*(noise(a,b+t*.39)-.5)+2*(noise(2.34*a-.45*drift,2*b)-.5);
         const vertical=z+.25*sin(a*.094)+.17*sin(a*.21+.39*t);
         const density=clamp(.61+ridge-1.57*vertical*vertical);
         const light=clamp(.42-.52*vertical+.36*ridge);
         for(let q=0;q<3;q++)data[index+q]=lo[q]+(hi[q]-lo[q])*light;
         data[index+3]=255*strength*density*clamp(6*Math.min(u,1-u,v,1-v));
       }
     }
     ctx.putImageData(frame,0,0);bank.last=t;
   }
   c.drawImage(surface,x,y-r,span,r*2);
 }
 // A reflection breaks across facets. The same travelling phase drives
 // neighboring facets, with more angular spread closer to the viewer.
 function reflection(c,t,x,y,w,depth,color,amount=1){
   const rows=DWRender.light?14:39;
   for(let i=0;i<rows;i++){
     const v=i/rows,phase=t*(1.3+v*.34)-v*23+x;
     const glint=sin(phase+sin(phase*.57+v*11))*.6+.4*sin(v*34-t*.87+x);
     const X=x+w*(v+.13)*(.37*glint+.63*(seed(i+9)-.5));
     const Y=y+v*depth+sin(phase)*1.4;
     const len=(.09+v*.39)*w*(.5+.5*seed(i));
     line(c,X-len/2,Y,len,.34*glint,color,amount*(.09+.45*wave(phase+seed(i+5)*3))*(1-v*v),.65+v*.95);
   }
 }
 function plume(c,t,x,y,dx,dy,r,rate,color){
   const count=DWRender.light?14:33;
   for(let i=0;i<count;i++){
     const p=frac(i/count+t*rate),curl=sin(8*p-t*1.19)+.42*sin(17*p-t*1.41);
     const X=x+dx*p*(.31+.69*p)+r*(.32*curl+.23*sin(i*9))*p;
     const Y=y-dy*(1-(1-p)**1.44)+r*.16*p*sin(t+i);
     glow(c,X,Y,r*(.18+.87*p),r*(.26+.41*p),color,(.075+.038*sin(i*3))*sin(p*Math.PI)**.72);
   }
 }
 function glassRain(c,t,x,y,w,h,n){
   c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
   for(let i=0;i<n;i++){
     const a=seed(i+62),p=frac(seed(i)+t*(.044+.16*a*a)),r=.85+1.82*a;
     const s=p*p*(.93+.07*sin(12*p+i)),X=x+seed(i+7)*w+1.8*sin(s*13+i),Y=y+s*h;
     const fade=sin(Math.PI*p);
     line(c,X,Y,1,-r*(3+16*s),'#cae6ff',.18*fade,r*.64);
     glow(c,X,Y,r*1.65,r*2.24,'#06132a',.62*fade);
     glow(c,X-.34*r,Y-r*.63,r*.78,r*.48,'#f3ffff',.89*fade);
     glow(c,X,Y+.85*r,r,r*.81,'#a1d8fd',.73*fade);
   }c.restore();
 }
 function windField(c,t,x,y,width,height,color,n){
   for(let i=0;i<n;i++){
     const X=x+width*seed(i+6),Y=y+seed(i+4)*height;
     const gust=sin(1.4*t-X*.015)+.37*sin(3.1*t-X*.034);
     const L=6+seed(i+3)*height*.54,dx=L*(.16+.23*gust);
     c.strokeStyle=color;c.lineWidth=.85+seed(i+10);c.globalAlpha=.31+.29*seed(i+4);
     c.beginPath();c.moveTo(X,Y);c.quadraticCurveTo(X,Y-.51*L,X+dx,Y-L+.3*Math.abs(dx));c.stroke();
     if(i%3===0){c.fillStyle=i%2?'#e1bd74':'#ffe8ad';c.beginPath();c.ellipse(X+dx,Y-L+.3*Math.abs(dx),1.2,3.6,dx/L,0,tau);c.fill()}
   }c.globalAlpha=1;
 }
 // Physical fall speed stays independent of the viewport. Wrap above
 // and below the frame, so longer drops never blink into existence.
 function rainField(c,t,w,h,level,light){
   const storm=level===3;
   const count=Math.round(Math.min(520,Math.max(95,w*h/810))*[.67,1,1.36,1.66][level]*(light?.72:1));
   const slope=(storm?.27:.105)+.032*sin(.94*t)+.014*sin(1.72*t);
   const pace=[.82,1,1.16,1.28][level];
   c.save();c.lineCap='round';
   for(let i=0;i<count;i++){
     const z=seed(i+34),v=(395+448*z)*pace;
     const y=frac(seed(i+49)+t*v/(h+68))*(h+68)-23;
     const tilt=slope+.025*(seed(i+218)-.5);
     const x=frac(seed(i+82)-y*tilt/w)*w;
     const len=v*(.014+.014*z),width=.65+.67*z;
     const alpha=(.27+.31*z)*(.82+.18*seed(i+320));
     if(z>.72)line(c,x+.8,y,tilt*len,-len,'#16365b',.31,width+.45);
     line(c,x,y,tilt*len,-len,'#d2eaff',alpha*.68,width);
     if(z>.45)line(c,x,y,tilt*len*.35,-len*.35,'#f3fbff',alpha*.67,width);
   }
   c.restore();
 }
 function rainLevel(code,storm){
   if(storm)return 3;
   if([65,67,82].includes(code))return 2;
   return [51,53,56].includes(code)?0:1;
 }
 // Theme rain is independent of the household forecast and its caption.
 function sceneRain(scene,weather,code){
   if(weather===3)return -1;
   const baseline=['kyoto','shrine','rooftop','tokyo'].includes(scene)?1:-1;
   return weather===2||weather===5?Math.max(baseline,rainLevel(code,weather===5)):baseline;
 }
 function snowfall(c,t,w,h){
   const gust=.62*sin(.83*t)+.32*sin(1.49*t+.7);
   const n=Math.round(Math.min(200,Math.max(43,w*h/1850))*(DWRender.light?.48:1));
   c.save();
   for(let i=0;i<n;i++){
     const z=seed(i+34),speed=18+42*z;
     const y=frac(seed(i+49)+t*speed/(h+50))*(h+50)-25;
     const drift=18*sin(t*.59+i)+11*gust;
     const x=frac(seed(i+82)+(drift-y*(.09+gust*.035))/w)*w;
     const r=.4+1.37*z;
     c.fillStyle='#f6faff';c.globalAlpha=.27+.51*z;
     c.beginPath();c.arc(x,y,r,0,tau);c.fill();
     if(z>.86)glow(c,x,y,r*2.6,r*2.6,'#eaf7ff',.23);
   }c.restore();
 }
 // Hinges, outlines and page turns share each book's local frame.
 function readingRoom(img){
   const h=960*img.naturalHeight/img.naturalWidth;
   const books=[
     [616,282,1,-.24,'M573 270L578 263Q596 259 601 263Q615 248 625 251L646 274L590 295Z'],
     [513,83,.72,.14,'M488 76L500 59Q511 59 516 68Q524 62 540 66L536 76L540 89L512 87Z'],
     [574,191,.67,.32,'M551 180L568 166Q580 168 582 178Q594 173 603 183L594 200Z'],
     [665,234,.5,-.19,'M646 226Q654 218 662 222L673 215L684 226L655 239Z']
   ].map(([x,y,size,angle,path])=>({x,y,size,angle,cut:new Path2D(path)}));
   return (c,t)=>{
     for(const {x,y,size,angle,cut} of books){
       // Continue the vertical architecture through the vacated silhouette.
       c.save();c.clip(cut);c.drawImage(img,0,y===83?-34:46*size,960,h);c.restore();
       const beat=.84*t+x,dy=8*sin(beat)+2*sin(beat*1.7);
       c.save();c.translate(x+3*cos(.55*beat),y+dy);c.rotate(.084*cos(beat));c.translate(-x,-y);
       c.save();c.clip(cut);c.drawImage(img,0,0,960,h);c.restore();
       c.translate(x,y);c.rotate(angle);c.scale(size,size);
       const p=Math.min(1,frac((t-8)/8+(616-x)*.013)*4.2);
       if(p<1){
         const w=30*cos(p*Math.PI),lift=23*sin(p*Math.PI);
         c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(w*.5,-8-lift,w,-4-lift);
         c.lineTo(w-10,-24-lift);c.quadraticCurveTo(w*.45-10,-26-lift,-12,-19);c.closePath();
         const leaf=c.createLinearGradient(0,0,w||.01,-lift);
         leaf.addColorStop(0,'#ad7843');leaf.addColorStop(.42,'#fff5cd');leaf.addColorStop(1,'#f3c080');
         c.fillStyle=leaf;c.globalAlpha=clamp(9*Math.min(p,1-p));c.fill();
       }
       c.restore();
     }
   };
 }
 function quietMotion(c,t,k,w,h){
   c.save();
   const scale=c.canvas.parentElement.closest('.quiet-wall')?Math.max(w/400,h/180):Math.min(w/400,h/180);
   c.translate((w-400*scale)/2,h-180*scale);c.scale(scale,scale);
   windBank(c,k,t);
   if(k==='woven'){
     const warmth=.25+.08*sin(t*1.73)+.03*sin(t*4.6);
     glow(c,326,119,24,12,'#ffd37a',warmth);
     thermal(c,t,335,98,29,39,8,1.25,'#e2eff1',.092);
     for(const x of [313,332]){
       const light=.57+.28*sin(t*.93+x)+.13*sin(t*1.65+x);
       glow(c,x+3,119,9,10,'#ffaf53',light);
       c.save();c.fillStyle='#582f37';c.globalAlpha=.36*(1-light);
       c.fillRect(x,115,6,8);c.restore();
     }
     for(let i=0;i<43;i++){
       const x=12+379*seed(i+44),y=170+12*seed(i),h=5+12*seed(38+i);
       const d=h*(.22+.18*sin(1.86*t-x*.074)+.06*sin(t*3.1+i));
       line(c,x,y,d,-h,'#102f3b',.95,1);
       c.fillStyle=i%3?'#cf975d':'#f4ca86';c.beginPath();
       c.ellipse(x+d,y-h,.85,2.35,Math.atan2(d,h),0,tau);c.fill();
     }
     windField(c,t,0,170,400,11,'#123343',91);
   }else if(k==='slate'){
     for(let i=0;i<8;i++){
       const p=frac(i/8+t*.015);
       glow(c,533*p-55,106+8*sin(i*3+t*.13),64,6+5*seed(i),'#c3d6e7',.23*sin(p*Math.PI));
     }
     c.save();c.clip(new Path2D('M140 138H239L226 156Z'));
     for(let i=0;i<24;i++){
       const u=frac(t*.115+seed(i)),x=172+105*seed(i+31);
       line(c,x+6*sin(t+i),138+19*u,7+16*u,0,'#c3e1ee',.56*sin(u*Math.PI),.75);
     }
     c.restore();
     for(let i=0;i<24;i++){
       const x=i<12?i*12:269+(i-12)*12,y=x<150?141+.25*x:168-.29*(x-227);
       const h=22+28*seed(i+49),gust=.057*sin(t*1.22-x*.049)+.021*sin(2*t+i);
       c.save();c.translate(x,y);c.fillStyle='#10283f';
       for(let j=0;j<5;j++){
         const u=1-j*.165,w=h*(.078+.025*j);
         c.beginPath();c.moveTo(h*u*u*gust,-h*u);
         c.lineTo(-w+h*gust*u*u*.54,h*(.35-u));c.lineTo(w+h*gust*u*u*.54,h*(.35-u));c.fill();
       }
       c.restore();
     }
     glow(c,282,68,21,14,'#ffebd3',.16*wave(t*.24));
   }else if(k==='evening'){
     const x=258+27*sin(.084*t),y=139+.5*sin(t*1.45);
     c.save();c.translate(x,y);c.rotate(.044*sin(t*1.45+.8));
     const wind=1.8+.88*sin(t*1.2)+.42*sin(t*2.4);
     c.fillStyle='#683d60';c.fill(new Path2D('M-11 -2H8L4 1H-8ZM-1 -21H0V-2H-1Z'));
     c.beginPath();c.moveTo(-1,-20);c.quadraticCurveTo(-6-wind,-10,-10,-3);
     c.quadraticCurveTo(-6,-5+wind,-1,-3);c.fill();
     c.fillStyle='#ffe2ba';c.beginPath();c.moveTo(.5,-17);
     c.quadraticCurveTo(4+wind,-10,7,-3);c.lineTo(.5,-3);c.fill();c.restore();
     const dir=Math.tanh(6*cos(.084*t));
     for(let i=0;i<15;i++){
       const u=frac(i/15+t*.32);
       line(c,x-dir*(8+20*u),y+1+4*u+.48*sin(i+t*2),-dir*6,1,'#ffda99',.52*(1-u),.72);
       const r=i/15;
       line(c,x-8+7*r+sin(i+t*2)*1.5,y+2+.84*i,15-14*r,0,i%4?'#753755':'#ffe2ba',.53*(1-r),.8);
     }
     reflection(c,t,307,127,26,48,'#ffe1a4',1.25);
     for(let i=0;i<20;i++){
       const p=frac(seed(i)+t*.045),x=199+133*seed(i+12);
       line(c,x,130+48*p,7+14*p,0,'#ffcdb8',.28*sin(p*Math.PI),.7);
     }
   }
   c.restore();
 }
 function natural(c,k,t,h,fine,wet,rough){
   c.save();
   switch(k){
     case 'coast':{
       // Spray follows a ballistic arc and falls back behind the rocks.
       const angle=t*1.08;
       const pulse=frac((angle+.18*sin(.46*angle)+.25*sin(.24*angle)-545*.0034-.54*sin(545*.009-angle*.13)-.17*sin(545*.027+angle*.15)-.63)/tau);
       const surge=pow(1-clamp(pulse/.37),2);
       for(let j=0;j<14;j++){
         const u=j/14,px=534-96*u,py=195+27*u;
         glow(c,px,py-3*sin(u*8),11,2+6*surge,'#bfecff',.43*surge);
       }
       if(fine&&pulse<.43)for(let i=0;i<45;i++){
         const p=pulse*5.4-.31*seed(i);if(p<0||p>1)continue;
         const rise=(7+15*seed(i+37))*(1+rough*.4);
         glow(c,535+16*seed(i+3)-p*(4+25*seed(i+7)),194-4*rise*p*(1-p),1.1,1.7,'#e6faff',.65*sin(p*Math.PI));
       }break;
     }
     case 'hawaii':break;
     case 'bungalow':
       for(const x of [612,674,788])reflection(c,t,x,338,18,31,'#ffde98',.72);
       break;
     case 'tide':break;
     case 'meadow':
       windField(c,t,2,444,481,34,'#75632b',fine?134:45);

       for(let i=0;i<9;i++){
         const x=frac(t*.021+i*.115)*905-190;
         glow(c,x,355-.08*x,126,18,'#484539',.102*wave(i+t*.43));
       }break;
     case 'springs':
       break;
     case 'cafe':
       break;
     case 'cabin':

       glow(c,696,181,67,14,'#fcbc67',.22+.09*sin(t*2.03));break;
     case 'shrine':
       reflection(c,t,551,392,21,72,'#ffc67f',.76);break;
     case 'kyoto':break;
     case 'sakura':
       reflection(c,t,632,178,55,43,'#ffc594',1.15);
       break;
     case 'tokyo':
       for(const x of [368,514,631,779])reflection(c,t,x,189,18,37,x%2?'#ff78b0':'#66ddff',.85);
       break;
     case 'rooftop':
       reflection(c,t,420,406,23,61,'#e986ff',.62);
       reflection(c,t,529,420,18,45,'#6be8ff',.67);break;
     case 'library':
       for(const [x,y] of [[24,340],[75,340],[759,372],[933,260],[774,297]]){
         const flick=sin(6.8*t+x)+.45*sin(13*t+y);
         glow(c,x,y,14,22,'#ff9935',.36+.095*flick);
         c.fillStyle='#fff6bc';c.globalAlpha=.82;c.beginPath();c.ellipse(x+flick*.55,y,1.44,4+.69*flick,.13*flick,0,tau);c.fill();
       }break;
     case 'lanterns':
       for(const x of [339,570,839])reflection(c,t,x,x===339?314:378,27,89,'#ffb449',1.17);break;
     case 'reef':
       c.globalCompositeOperation='screen';
       for(let i=0;i<19;i++){
         const X=123+i*31+11*sin(t*.48+i),s=.5+.5*sin(i*4+t*.6);
         c.save();c.translate(X,0);c.rotate(-.32+.09*sin(t*.29+i*.41));
         glow(c,0,39,13+24*s,335,'#76faff',.04+.1*s*s);c.restore();
       }break;
     case 'starfall':break;
     case 'observatory':
       
       glow(c,715,343,144,21,'#ffb061',.074+.033*sin(t*.53));break;
     case 'orbit':{
       const p=frac(t/68+.2),x=58+568*p,y=185+.00019*(x-113)**2;
       glow(c,x,y,87,9,'#85e4ff',.51*sin(p*Math.PI));
       glow(c,x,y,22,17,'#fafcff',.35*sin(p*Math.PI)**8);
       glow(c,556+78*p,420,66,17,'#98dbff',.24*sin(p*Math.PI)**8);
       if(fine){
         const u=frac(.17+t/55),X=123+482*u,Y=139-61*u+21*u*u;
         c.save();c.translate(X,Y);c.rotate(-.32+u*.41);c.globalAlpha=sin(Math.PI*u);
         c.fillStyle='#a8cde7';c.fillRect(-2,-1.4,4,2.8);
         c.fillStyle='#5378ae';
         for(const a of [-1,1])c.fillRect(a*3,-1.6,a*6,3.2);
         glow(c,1,-1,6,4,'#fff4c4',pow(wave(4*u+1),9));c.restore();
       }
       break;
     }
   }
   c.restore();
 }
 function placeDetails(c,k,t,h,fine,wet,rough,weather){
   const flame=(x,y,r)=>glow(c,x,y,r,r*1.2,'#ffb54d',.17+.22*wave(t*1.65+x)+.038*sin(t*7+y));
   if(k==='kyoto'){
     for(const [x,y] of [[455,270],[805,253],[731,270],[348,271],[543,279]]){
       flame(x,y,30);glow(c,x,382,14,89,'#ff944d',.14+.09*wave(t*2+x));

     }
   }else if(k==='cafe'||k==='springs'){
     const coffee=k==='cafe';
     if(coffee){flame(684,51,52);flame(929,303,33)}
     else shimmer(c,t,533,410,208,49,'#aaffff',fine?46:13);
   }else if(k==='lanterns'){
     for(const [x,y] of [[568,338],[839,355],[332,298]]){
       flame(x,y,53);shimmer(c,t,x,410,31,54,'#ffb853',fine?24:6);
     }
   }else if(k==='bungalow'){
       flame(777,218,64);
       if(fine&&weather<2)flyby(c,t,h,k);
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
     }else{
       flame(771,285,53);flame(681,272,30);
       for(let i=0;i<11;i++)glow(c,165+i*43+42*sin(t*.2+i),343+13*sin(i*3+t*.22),95,24,'#c3cbff',.125);

     }
   }
 }
 function animatePlace(c,k,t,h,particles,weather,local){
   const wet=weather===2||weather===5, rough=weather===5?1:wet?.6:.15;
   const fine=particles&&!DWRender.light,wind=sin(t*1.16)+.35*sin(t*2.9);
   c.save();
   natural(c,k,t,h,fine,wet,rough);
   placeDetails(c,k,t,h,fine,wet,rough,weather);
   if(['autumn','meadow','shrine','kyoto','springs','cabin'].includes(k)&&root.dataset.season!=='off'){
     const spring=root.dataset.season==='spring',fall=root.dataset.season==='autumn';
     if(spring||fall){
       const anchor=({meadow:[590,74],autumn:[283,59],shrine:[785,78],kyoto:[556,175],springs:[564,192],cabin:[867,81]})[k];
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
       const p=frac(t/76+.73),x=28+p*575,y=303+1.6*sin(t*1.5);
       c.save();c.translate(x,y);c.rotate(.07*sin(t*1.4));c.globalAlpha=.86*sin(Math.PI*p);
       c.fillStyle='#fff1d2';c.beginPath();c.moveTo(0,-21);c.lineTo(-1,-3);c.lineTo(-12,-3);c.closePath();c.moveTo(2,-16);c.lineTo(10,-4);c.lineTo(2,-4);c.fill();
       c.fillStyle='#5b3854';c.fillRect(-12,-2,24,3);c.restore();
       glow(c,x,y+8,6,10,'#ffebce',.27*sin(Math.PI*p));
     }
   }else if(k==='tokyo'||k==='rooftop'){
     const tokyo=k==='tokyo';
     const lights=tokyo?[[460,142],[561,128],[854,141],[691,106]]:[[546,254],[711,231],[451,273]];
     for(const [x,y] of lights){
       glow(c,x,y,14,9,'#f77cba',.13+.08*sin(.74*t+x));
       glow(c,x,y,9,12,'#73deff',.12+.07*cos(.72*t+x));
     }
     if(tokyo){
       const p=frac((t+2)/33)*4;
       if(p<1){
         c.save();c.globalAlpha=clamp(Math.min(p,1-p)*8);c.translate(371+p*255,156);c.scale(.61,.56);
         for(let i=0;i<4;i++){
           c.fillStyle='#293361';c.fillRect(-i*28,0,27,7);c.fillStyle='#ffe6a6';
           for(let j=0;j<5;j++)c.fillRect(2-i*28+j*5,1,3,3);
         }c.restore();
       }
     }
   }else if(k==='cabin'){
     glow(c,720,151,44,30,'#ff8828',.23+.12*sin(t*8)+.06*wind);
   }else if(k==='library'){
     if(weather){
       glow(c,740,149,154,222,'#13234c',weather===5?.53:.27);
       if(wet&&!root.classList.contains('dw-no-specks')){
         c.save();c.clip(new Path2D('M644 310V119Q660 54 741 30Q818 47 832 118V310Z'));
         c.translate(644,30);c.scale(1.35,1.35);
         rainField(c,t,140,209,weather===5?3:1,DWRender.light);
         c.restore();
         if(particles)glassRain(c,t,644,84,188,224,45);
       }
     }
   }else if(k==='reef'){
     if(weather)glow(c,398,49,740,423,'#032043',wet?.55:.27);
   }else if(k==='starfall'){
     const p=frac(t/53)*6;
     if(p<1)for(let i=0;i<3;i++)glow(c,621+72*p+i*12,240+4*sin(t+i),9,3,'#ffe9b1',sin(p*Math.PI)*.78);
   }else if(k==='shrine'||k==='meadow'){
     if(fine&&!wet&&['summer','spring'].includes(root.dataset.season))for(let i=0;i<12;i++){
       const x=364+415*seed(i)+18*sin(t*.52+i),y=314+104*seed(i+5)+15*cos(t*.93+i);
       glow(c,x,y,5,6,'#faff84',.85*pow(wave(t*2+i),3));
     }
   }
   c.restore();
 }
 function details(c,k,t,h,particles,boost,rain){
   c.save();
   const lamp=(x,y,r,color,speed=2)=>{
     const pulse=.5+.32*sin(speed*t+x)+.18*sin(4.7*t+y);
     glow(c,x,y,r,r*.9,color,.11+.3*pulse+boost*.26);
     glow(c,x,y,r*.27,r*.36,'#fffada',.15+.52*pulse);
   };
   switch(k){
    case 'cabin':
      glow(c,730,183,93,15,'#ffd180',.12+.07*sin(t*2));
      break;
    case 'starfall':
      for(const x of [653,690,719,735,747,771,793]){
        glow(c,x,234,6,19,'#ffc581',.18+.3*wave(t*1.7+x));
        shimmer(c,t,x,221,9,26,'#ffdd9f',6);
      }
      glow(c,678,54,178,56,'#cba1ff',.07+.09*wave(t*.46));
      break;
    case 'shrine':
      for(let i=0;i<5;i++)glow(c,506+19*sin(t*.29+i)+i*29,335+i*11,139,20,'#90c9ed',.11*wave(t*.53+i));
      break;
    case 'rooftop':{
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
      break;
    case 'library':
      for(const [x,y,r] of [[606,271,42],[665,225,24],[577,182,27],[514,74,24],[774,374,33],[932,276,29]])lamp(x,y,r,'#ffbf52');
      break;
    case 'reef':
      // Small fish turn together, with tails beating out of phase.
      for(let i=0;i<10;i++){
        const p=frac(.24+t/37+seed(i)*.028),x=1040-1160*p+87*seed(i),y=211+36*sin(6*p+.3)+46*seed(i+7)+4*sin(t+i);
        c.save();c.translate(x,y);c.rotate(-.14*cos(6*p+.3)-.055*cos(t+i));c.scale(.62+seed(i+12)*.5,.84);
        c.globalAlpha=.64*clamp(Math.min(p,1-p)*10);
        c.fillStyle='#095575';c.beginPath();c.ellipse(0,0,7,3,0,0,tau);c.fill();
        const tip=10+1.5*cos(8*t+i),sweep=1.6*sin(8*t+i);
        c.beginPath();c.moveTo(4,0);c.lineTo(tip,-3.6+sweep);c.lineTo(tip-2,sweep);c.lineTo(tip,3.6+sweep);c.fill();
        c.fillStyle='#81eada';c.beginPath();c.ellipse(-.6,-1.76,4,.54,0,0,tau);c.fill();c.restore();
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
 // Distant haze moves slowly. Foreground elements have independent trajectories.
 function atmosphere(c,k,t,h,particles){
    const color=k==='reef'?'#62ffdf':k==='library'?'#ffc18b':'#a1dfff';
    c.save();c.globalCompositeOperation='screen';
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
   if(k==='meadow'){
     for(let i=1;i<46;i++){
       const x=seed(i)*980,H=h*(.03+.08*seed(i+4)),dx=H*(.34+.19*sin(t*1.6+i*.46));
       c.save();c.strokeStyle=k==='autumn'?'#6d4024':'#214738';c.globalAlpha=.53;
       c.lineWidth=.85+seed(i+3)*1.8;c.beginPath();c.moveTo(x,h);c.quadraticCurveTo(x+3,h-H*.8,x+dx,h-H);c.stroke();c.restore();
     }
   }
 }
 function paint(c,k,t,h,boost,particles){
   switch(k){
     case 'cabin':
       for(const [x,y,r] of [[720,126,35],[735,154,56],[658,191,18],[799,153,21]])
         glow(c,x,y,r,r*.88,'#ffaf4b',.19+.09*wave(t*3+x)+.04*sin(8*t)+boost*.54);
       break;
     case 'shrine':
       for(const [x,y] of [[903,228],[828,310],[563,287]]){
         glow(c,x,y,47,52,'#ffbe61',.23+.08*sin(t*2+x)+.04*sin(t*4.5)+boost*.68);
       }
       break;
     case 'sakura':case 'autumn':
       if(particles&&k==='sakura')shimmer(c,t,625,191,147,35,'#ffdca1');
       break;
     case 'tokyo':case 'rooftop':
       if(k==='rooftop'){
         glow(c,762,95,182,68,'#fb6aff',.11+.08*sin(t*.7));

       }
       break;
     case 'reef':
       if(particles)for(let i=0;i<23;i++){
         const z=frac(seed(i)+t*(.045+.049*seed(i+4))),x=120+seed(i+12)*747+sin(16*z+i)*9;
         const r=(.82+2.58*seed(i+5))*(1+.28*z),y=471-z*447,fade=sin(z*Math.PI);
         c.beginPath();c.ellipse(x,y,r,r*.88,.19*sin(10*z+i),.24,5.82);
         c.strokeStyle='rgba(175,244,255,'+(.43*fade)+')';c.lineWidth=.72;c.stroke();
         glow(c,x-.36*r,y-.57*r,.61*r,.34*r,'#ffffff',fade*.89);
       }break;
     case 'library':
       if(particles)for(let i=0;i<39;i++){
         const p=frac(seed(i)+t*.025),x=520+245*seed(i+40)+13*sin(p*6+i);
         glow(c,x,360-291*p,1.7,1.7,'#ffe1aa',.61*sin(p*Math.PI)*wave(i+t*.65));
       }break;
     case 'starfall':
       if(particles){
         for(let i=0;i<70;i++)glow(c,seed(i)*960,seed(i+8)*144,1.6,1.6,'#e3f7ff',pow(wave(t*(.6+seed(i))+i),4));
       }break;
   }
 }
})();
