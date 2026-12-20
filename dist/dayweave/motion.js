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
     const cinema=document.querySelector('#dwCinema[open]'),gallery=document.querySelector('#themeStudio[open]');
     if(!cinema)DWRender.illuminate(elapsed);
     for(const v of active){
       if(cinema&&!cinema.contains(v))continue;
       if(gallery&&!gallery.contains(v))continue;
       if(v.wall&&ms-v.updated<83)continue;
       if(beaches[v.dataset.scene]&&!v.wall&&ms-v.updated<30)continue;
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
       if(wx===3||(fallback&&k==='cabin'))precipitation(c,t,w,h,true,false);
       if(wx===2||wx===5||(fallback&&(k==='shrine'||k==='tokyo')))precipitation(c,t,w,h,false,wx===5);
     }
     if(['woven','slate','evening'].includes(this.dataset.scene))quietMotion(c,t,this.dataset.scene,w,h);
     if(!particles)return;
     if(['woven','slate','evening'].includes(this.dataset.scene)&&+this.dataset.weather<2){
       c.save();c.scale(w/960,h/430);flyby(c,t,430,this.dataset.scene);c.restore();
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
   disconnectedCallback(){this.surf=null;this.coast=null;this.ctx=null;this.canvas=null;fit.unobserve(this);watch.unobserve(this);active.delete(this);schedule()}
   draw(t){
     const img=this.image;
     if(!img?.naturalWidth)return;
     if(!this.canvas||this.lite!==DWRender.light){
       this.lite=DWRender.light;
       const scene=this.dataset.scene;
       this.surf=surface(scene,img,this.lite||this.preview);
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
    const rough=weather===5?1:weather===2?.55:.06;
    sceneLight(c,k,t);
    movingLight(c,k,t);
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
    if(k!=='orbit'&&k!=='cafe')atmosphere(c,k,t,h,particles);
    paint(c,k,t,h,boost*boost,particles);
    details(c,k,t,h,particles,boost,weather===2||weather===5||(!local&&k==='shrine'));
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
   const boundary=rocks?new Path2D('M126 145H640L627 151L616 148L604 161L592 162L579 183L561 181L551 199L532 208L514 195L499 198L481 201L459 214L436 225L416 220L394 233H320L285 212L253 211L248 200L207 206L183 186L137 178Z'):null;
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
 const mirrors={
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
     surfaceCache.set(id,beaches[k]?surfLayer(k,small):mirrorWater(img,k));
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
   train:[[877,161,32,37,887,239,46,83]],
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
 // Wind and water cast travelling bands of light and shadow on the
 // terrain. Fade both ends of the path before the bank repeats.
 const windLight={
   meadow:[340,56,-.135],autumn:[224,172,-.29],sakura:[57,43,-.1],
   springs:[111,132,-.33],shrine:[104,173,-.45],hawaii:[198,74,-.16],
   bungalow:[142,72,.12],kyoto:[124,96,-.18],cabin:[88,63,.05],
   observatory:[345,49,-.27],train:[167,41,-.16],starfall:[176,45,-.12],
   aurora:[178,48,-.09],tide:[145,87,-.14]
 };
 // Render material-specific lighting at the scene's native coordinates.
 // Columns of falling water gain speed under gravity. A rough lip fans
 // them apart and the same flux drives the spray at the foot of the fall.
 const falls={
   springs:[[396,127,-42,117,29],[827,334,-23,67,55]],
   autumn:[[361,270,7,28,71],[384,354,36,45,147],[539,338,23,24,79]],
   train:[[139,295,4,61,16]]
 };
 function stream(c,t,x,y,dx,dy,width){
   const strands=DWRender.light?24:59;
   c.save();
   for(let i=0;i<strands;i++){
     const u=i/strands,jitter=seed(i+66),off=width*(u-.5);
     const speed=.85+.3*seed(i+24);
     const flux=.53+.21*sin(11*u+2.4*t)+.16*sin(u*27-1.4*t);
     const lipX=x+off,lipY=y+3*sin(u*14)+jitter*4;
     for(let j=0;j<4;j++){
       const p=frac(t*speed+j*.25+seed(i+21)),s=p*(.21+.79*p);
       const X=lipX+dx*p+off*.22*p+2.7*sin(7*p+13*u+t)*p;
       const Y=lipY+dy*s;
       const foam=wave(i*3.1+11*p-t*5);
       const size=width/strands;
       line(c,X,Y,.18*dx,.18*dy*(.21+1.58*p),foam>.44?'#f6fbff':'#6196b4',
         (.16+.57*foam)*flux*sin(p*Math.PI)**.5,size*(1.33+.91*p));
     }
     if(i%4===0){
       const q=frac(t*1.54+jitter);
       glow(c,lipX+dx+sin(i)*11*q,y+dy-35*q*(1-q),4+7*q,2+4*q,'#f1faff',.28*flux*(1-q));
     }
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
 function airglow(c,t){
   c.save();c.globalCompositeOperation='screen';
   for(let j=0;j<2;j++){
     for(let x=129;x<873;x+=DWRender.light?8:4){
       const u=(x-129)/744,phase=x*.015+t*.39+j*2.1;
       const fold=sin(phase+1.6*sin(.42*phase+.31*t));
       const y=66+28*fold+14*sin(x*.032-t*.6)+21*j;
       const g=c.createLinearGradient(x,0,x,y+4);
       g.addColorStop(0,'#914dff00');g.addColorStop(.56,'#42d6e24a');
       g.addColorStop(.91,j?'#63ffc5':'#4ff7b4');g.addColorStop(1,'#0ca6d100');
       line(c,x,y+4,22+29*fold,-y-4,g,(.09+.26*wave(phase*2.1+t*.45))*sin(u*Math.PI),DWRender.light?10:6);
     }
   }
   c.restore();
 }
 function sceneLight(c,k,t){
   if(falls[k])for(const fall of falls[k])stream(c,t,...fall);
   if(k==='reef')causticField(c,t);
   if(k==='aurora')airglow(c,t);
   if(['meadow','autumn','sakura','shrine','springs','kyoto','cabin'].includes(k)){
     c.save();c.globalCompositeOperation='multiply';
     const near=k==='sakura'||k==='cabin';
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
 function movingLight(c,k,t){
   const spec=windLight[k];if(!spec)return;
   const [y,h,slope]=spec;
   c.save();c.globalCompositeOperation='multiply';
   for(let i=0;i<5;i++){
     const p=frac(i*.213+t*(.014+.002*seed(i))),x=p*1580-310;
     c.save();c.translate(x,y+sin(i+t*.34)*h*.29);c.rotate(slope);
     glow(c,0,0,187+92*seed(i+3),h,'#253953',.24*sin(Math.PI*p));
     c.restore();
   }
   c.restore();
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
 function meteor(c,t,x,y,length,angle,period){
   const n=Math.floor(t/period),p=(t%period-3-seed(n)*period*.42)/1.45;
   if(p<=0||p>=1)return;
   const a=sin(p*Math.PI)**1.5;
   c.save();c.translate(x+seed(n+5)*95,y+19*seed(n));c.rotate(angle);
   c.translate(-p*length,0);
   const tail=length*.49*clamp(p*3);
   const g=c.createLinearGradient(0,0,tail,0);g.addColorStop(0,'#fffbec');g.addColorStop(.3,'#bbdbffbe');g.addColorStop(1,'#91b4ff00');
   line(c,0,0,tail,0,g,a,1.28);glow(c,0,0,8,5,'#f8fffe',a);c.restore();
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
 // Use the viewport of the scene, independent of how much of the artwork
 // is cropped on a phone. Wind is shared by both depth layers.
 function precipitation(c,t,w,h,snow,storm){
   const gust=.62*sin(.83*t)+.32*sin(1.49*t+.7);
   const n=Math.round(Math.min(200,Math.max(43,w*h/1850))*(storm?1.45:1)*(DWRender.light?.48:1));
   c.save();
   for(let i=0;i<n;i++){
     const z=seed(i+34),speed=snow?(18+42*z):(335+405*z)*(storm?1.26:1);
     const p=frac(seed(i+49)+t*speed/(h+50)),y=p*(h+50)-25;
     const tilt=(storm?.27:.09)+gust*.035;
     const drift=snow?18*sin(t*.59+i)+11*gust:0;
     const x=frac(seed(i+82)+(drift-y*tilt)/w)*w;
     if(snow){
       const r=.4+1.37*z;
       c.fillStyle='#f6faff';c.globalAlpha=.27+.51*z;
       c.beginPath();c.arc(x,y,r,0,tau);c.fill();
       if(z>.86)glow(c,x,y,r*2.6,r*2.6,'#eaf7ff',.23);
     }else{
       const len=speed*(.011+.013*z);
       line(c,x,y,tilt*len,-len,'#cddff4',.14+.22*z,.44+.67*z);
     }
   }c.restore();
 }
 function quietMotion(c,t,k,w,h){
   c.save();
   const scale=c.canvas.parentElement.closest('.quiet-wall')?Math.max(w/400,h/180):Math.min(w/400,h/180);
   c.translate((w-400*scale)/2,h-180*scale);c.scale(scale,scale);
   if(k==='woven'){
     const warmth=.25+.08*sin(t*1.73)+.03*sin(t*4.6);
     glow(c,326,119,24,12,'#ffd37a',warmth);
     plume(c,t,335,103,25,38,9,.113,'#dfeef7');
     windField(c,t,0,170,400,11,'#123343',91);
   }else if(k==='slate'){
     for(let i=0;i<8;i++){
       const p=frac(i/8+t*.015);
       glow(c,533*p-55,106+8*sin(i*3+t*.13),64,6+5*seed(i),'#c3d6e7',.23*sin(p*Math.PI));
     }
     glow(c,267,74,21,14,'#ffebd3',.16*wave(t*.24));
   }else if(k==='evening'){
     reflection(c,t,300,129,26,46,'#ffe1a4',1.25);
     for(let i=0;i<20;i++){
       const p=frac(seed(i)+t*.045),x=71+253*seed(i+12);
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
       const pulse=frac((t*(1+.13*rough)/6.6+.46+545*.00029-.47)*2);
       if(fine&&pulse<.43)for(let i=0;i<45;i++){
         const p=pulse*3.1-.31*seed(i);if(p<0||p>1)continue;
         const rise=(9+21*seed(i+37))*(1+rough*.4);
         glow(c,543+17*seed(i+3)-p*(4+25*seed(i+7)),185-4*rise*p*(1-p),1.1,1.7,'#e6faff',.65*sin(p*Math.PI));
       }break;
     }
     case 'hawaii':reflection(c,t,117,298,69,101,'#ffd59e',1.06);break;
     case 'bungalow':
       for(const x of [612,674,788])reflection(c,t,x,338,18,31,'#ffde98',.72);
       break;
     case 'tide':
       if(fine)for(let i=0;i<88;i++){
         const x=45+700*seed(i),p=frac(t*.24+seed(i+51)),Y=415-.141*x;
         glow(c,x+9*p,Y+seed(i+9)*36+12*p,1+seed(i+22)*3,1.35,'#44fffd',.8*sin(p*Math.PI)**4);
       }break;
     case 'meadow':
       windField(c,t,2,444,481,34,'#75632b',fine?134:45);
       plume(c,t,890,74,52,57,23,.15,'#efe7d9');
       for(let i=0;i<9;i++){
         const x=frac(t*.021+i*.115)*905-190;
         glow(c,x,355-.08*x,126,18,'#484539',.102*wave(i+t*.43));
       }break;
     case 'springs':
       for(let i=0;i<4;i++)plume(c,t+i,223+i*123,365+i*5,38,72,41,.089,'#d6f3f6');break;
     case 'cafe':
       plume(c,t,646,262,-21,113,27,.235,'#ffead2');
       plume(c,t+.51,668,260,-16,97,18,.24,'#fff3e3');
       if(fine)glassRain(c,t,7,0,397,288,wet?53:23);break;
     case 'cabin':
       plume(c,t,818,34,73,58,23,.12,'#dee4ee');
       glow(c,696,181,67,14,'#fcbc67',.22+.09*sin(t*2.03));break;
     case 'train':
       plume(c,t,858,116,-270,69,51,.16,'#c7d4e9');
       plume(c,t+.6,866,117,-135,62,32,.205,'#e2edff');
       glow(c,881,158,28,22,'#ffe8a9',.42+.03*sin(t*17));
       break;
     case 'shrine':
       if(fine)for(const [x,y] of [[646,122],[745,179],[883,230]]){
         const p=frac(t*.41+seed(x));if(p<.34)line(c,x,y+161*(p/.34)**2,0,-2-13*p,'#e4eeff',.59*sin(p/.34*Math.PI),1.14);
       }
       reflection(c,t,551,392,21,72,'#ffc67f',.76);break;
     case 'kyoto':
       if(fine)for(const [x,y] of [[451,176],[530,236],[821,203]]){
         const p=frac(t*.55+seed(x));
         if(p<.31)line(c,x,y+(366-y)*(p/.31)**2,0,-3-17*p,'#e4eeff',.52,1.2);
         else if(p<.6){const r=36*(p-.31);line(c,x-r,366,2*r,0,'#fff1d8',.45*(1-r/11),.9)}
       }break;
     case 'sakura':
       reflection(c,t,632,178,55,43,'#ffc594',1.15);
       if(fine)for(let i=0;i<12;i++){
         const p=frac(seed(i+41)+t*.019),x=361+407*p,y=196+26*seed(i)+.85*sin(2*t+i);
         line(c,x,y,3.5,.62*sin(t+i),'#ffbccd',sin(Math.PI*p)*.82,1.6);
       }break;
     case 'tokyo':
       for(const x of [368,514,631,779])reflection(c,t,x,189,18,37,x%2?'#ff78b0':'#66ddff',.85);
       break;
     case 'rooftop':
       reflection(c,t,420,406,23,61,'#e986ff',.62);
       reflection(c,t,529,420,18,45,'#6be8ff',.67);break;
     case 'library':
       for(const [x,y] of [[82,355],[116,381],[768,366],[928,279],[866,377]]){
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
     case 'aurora':
       if(fine)reflection(c,t,588,245,139,54,'#72ffd2',.63);break;
     case 'starfall':if(fine)meteor(c,t,757,12,228,-.47,23);break;
     case 'observatory':
       if(fine)meteor(c,t,434,16,232,-.46,37);
       glow(c,715,343,144,21,'#ffb061',.074+.033*sin(t*.53));break;
     case 'orbit':{
       const p=frac(t/68+.2),x=58+568*p,y=185+.00019*(x-113)**2;
       glow(c,x,y,87,9,'#85e4ff',.51*sin(p*Math.PI));
       glow(c,x,y,22,17,'#fafcff',.35*sin(p*Math.PI)**8);
       glow(c,556+78*p,420,66,17,'#98dbff',.24*sin(p*Math.PI)**8);
       if(fine){const u=frac(t/55);glow(c,161+441*u,104-40*u,2.5,1.45,'#ffefcc',sin(Math.PI*u))}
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
       if(fine)shimmer(c,t,x,378,19,59,'#ffb862',13);
     }
     if(fine&&wet)for(let i=0;i<17;i++){
       const p=frac(seed(i)+t*(wet?.9:.33)),x=360+451*seed(i+6),y=343+109*seed(i+71);
       line(c,x-10*p,y,20*p,0,'#ffdcb2',.55*sin(p*Math.PI),1);
     }
   }else if(k==='cafe'||k==='springs'){
     const coffee=k==='cafe';
     if(coffee){flame(684,51,52);flame(929,303,33)}
     else shimmer(c,t,533,410,208,49,'#aaffff',fine?46:13);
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
       const p=frac(t/76+.73),x=28+p*575,y=303+1.6*sin(t*1.5);
       c.save();c.translate(x,y);c.rotate(.07*sin(t*1.4));c.globalAlpha=.86*sin(Math.PI*p);
       c.fillStyle='#fff1d2';c.beginPath();c.moveTo(0,-21);c.lineTo(-1,-3);c.lineTo(-12,-3);c.closePath();c.moveTo(2,-16);c.lineTo(10,-4);c.lineTo(2,-4);c.fill();
       c.fillStyle='#5b3854';c.fillRect(-12,-2,24,3);c.restore();
       glow(c,x,y+8,6,10,'#ffebce',.27*sin(Math.PI*p));
     }
   }else if(k==='sakura'||k==='autumn'){
     if(k==='sakura'&&fine&&weather<2)for(let i=0;i<3;i++){
       const x=692+108*sin(t*.37+i),y=122+28*cos(t*.66+i)+6*sin(t*3);
       for(const d of [-1,1]){
         c.fillStyle=i===1?'#ffb350':'#ffebcc';c.beginPath();c.ellipse(x+d*3,y,1+3*wave(t*15+i),6,d*.54,0,tau);c.fill();
       }
     }
   }else if(k==='tokyo'||k==='rooftop'){
     const tokyo=k==='tokyo';
     const lights=tokyo?[[460,142],[561,128],[854,141],[691,106]]:[[546,254],[711,231],[451,273]];
     for(const [x,y] of lights){
       glow(c,x,y,14,9,'#f77cba',.13+.08*sin(.74*t+x));
       glow(c,x,y,9,12,'#73deff',.12+.07*cos(.72*t+x));
     }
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
   }else if(k==='train'){
     // Reflected ridges and station lamps move across the lit carriage windows.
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
       glow(c,740,149,154,222,'#13234c',weather===5?.53:.27);
       if(wet&&particles)glassRain(c,t,644,84,188,228,34);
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
   }else if(k==='aurora'){
     for(let i=0;i<52;i++){
       const x=380+i*9,y=49+19*sin(t*.45+i*.11);
       glow(c,x,y,15,48+18*sin(i*.25+t),'#b379ff',.13*wave(t*.44+i*.12));
     }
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
      if(particles&&rain)ripples(426,400,325,66,'#ffcb9d',42);
      for(let i=0;i<5;i++)glow(c,506+19*sin(t*.29+i)+i*29,335+i*11,139,20,'#90c9ed',.11*wave(t*.53+i));
      break;
    case 'rooftop':{
      const a=.43*t;
      for(let i=0;i<22;i++){
        const u=a-i*.019,x=818+287*cos(u),y=57+61*sin(u)-.205*(x-818);
        if(x<770||x>860||y<27)glow(c,x,y,9,6,'#ffc2fe',.62*(1-i/22));
      }
      if(particles&&rain)ripples(235,402,359,63,'#92eeff',29);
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
        const p=frac(t/37+seed(i)*.028),x=1040-1160*p+87*seed(i),y=211+36*sin(6*p+.3)+46*seed(i+7)+4*sin(t+i);
        c.save();c.translate(x,y);c.rotate(.18*cos(t+i));c.scale(.62+seed(i+12)*.5,.84);
        c.globalAlpha=.64*clamp(Math.min(p,1-p)*10);
        c.fillStyle='#095575';c.beginPath();c.ellipse(0,0,7,3,0,0,tau);c.fill();
        const tip=10+2*sin(8*t+i),sweep=1.6*sin(8*t+i);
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
 function foliage(c,t,h,petals){
   for(let i=0;i<26;i++){
     const depth=seed(i+54),p=frac(seed(i)+t*(.044+depth*.069)),angle=i+p*11;
     const gust=sin(t*.77+seed(i)*.63),spin=angle+.6*sin(t*1.84+i);
     const x=seed(i+15)*1120-130*p+sin(spin)*18+gust*26,y=p*(h+40)-20+7*sin(spin*1.7);
     if(petals&&y>196&&x>271&&x<760)continue;
     c.save();c.translate(x,y);c.rotate(.8*sin(angle)+p*4+i);
     const size=(petals?3:4)+depth*5;
     c.scale(size*(.23+.77*Math.abs(cos(angle*.76))),size*.6);
     c.globalAlpha=(.38+depth*.44)*clamp(Math.min(p,1-p)*8)*(petals&&x>271&&x<760?clamp((196-y)/19):1);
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
     case 'train':
       glow(c,881,159,55,48,'#ffac52',.2+.08*sin(t*2.3));break;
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
