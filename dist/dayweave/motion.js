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
 function tick(ms){
   frame=0;
   if(ms-last>=32){
     elapsed+=Math.min(64,ms-last)/1000;last=ms;
     const cinema=document.querySelector('#dwCinema[open]');
     for(const v of active){
       if(cinema&&!cinema.contains(v))continue;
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
 class Canopy extends HTMLElement{
   connectedCallback(){
     this.layer=document.createElement('canvas');this.replaceChildren(this.layer);
     this.ctx=this.layer.getContext('2d');this.size=new ResizeObserver(([entry])=>{
       const {width,height}=entry.contentRect,r=Math.min(1.6,devicePixelRatio,1050/Math.max(width,height,1));
       this.w=width;this.h=height;this.layer.width=Math.round(width*r);this.layer.height=Math.round(height*r);
       this.ctx?.setTransform(r,0,0,r,0,0);
     });
     this.size.observe(this);watch.observe(this);
   }
   disconnectedCallback(){this.size.disconnect();watch.unobserve(this);active.delete(this);schedule()}
   draw(t){
     const c=this.ctx,w=this.w,h=this.h;if(!w||!h||!c)return;
     if(this.style.visibility)this.style.visibility='';
     c.clearRect(0,0,w,h);
     const [color,type,speed]=climates[this.dataset.scene]||climates.slate;
     const particles=!root.classList.contains('dw-no-specks'),wind=t*speed, gust=sin(wind*2)+.35*sin(wind*4.7);
     const glass=type==='rain'||type==='city'||type==='steam';
     const wet=type==='rain'||[2,5].includes(+this.dataset.weather);
     const forest=['grass','leaves','petals','palms','pines','snow'].includes(type);
     c.save();c.globalCompositeOperation='screen';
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
       for(let i=0;i<26;i++){
         const x=w*(.1+i*.035+.032*sin(wind+i*.24)),y=h*(.16+.08*sin(i*.29+t*.29));
         const g=c.createLinearGradient(x,0,x,h*.65);g.addColorStop(0,color);g.addColorStop(1,color+'00');
         c.beginPath();c.moveTo(x,0);c.lineTo(x+w*(curtain?.028:.016),0);
         c.lineTo(x-w*(curtain?.15:.36),curtain?y:h*.67);c.lineTo(x-w*(curtain?.19:.5),curtain?y:h*.7);
         c.fillStyle=g;c.globalAlpha=(curtain?.28:.1)*wave(i*.58+wind);c.fill();
       }
     }
     if(particles&&['stars','peaks','ribbon','sunset','marine'].includes(type)){
       for(let i=0;i<54;i++){
         const x=seed(i+96)*w,y=seed(i+55)*h*.48,a=pow(wave(t*(.6+seed(i+23))+i),5)*.85;
         c.fillStyle='#eff7ff';c.globalAlpha=a;c.beginPath();c.arc(x,y,.45+seed(i)*.63,0,tau);c.fill();
         if(i%9===0)glow(c,x,y,4,4,color,a*.75);
       }
       if(type==='stars'){
         const p=frac(t/19+.08)*14;
         if(p<1)for(let i=0;i<25;i++){
           const u=p-i*.004;
           line(c,w*(.95-.54*u),h*(.03+.31*u),2,-1,'#ffe9ff',sin(Math.PI*p)*(1-i/25),1);
         }
       }
     }
     c.restore();
     if(!particles)return;
     // Wind bends each branch around a fixed root. Leaf tips follow its tangent.
     if(forest){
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
       const trail=wet?1:.45;
       for(let i=0;i<22;i++){
         const p=frac(seed(i+114)+t*(.035+.065*seed(i))*trail);
         const x=w*seed(i+36)+sin(p*19+i)*1.6,y=h*(seed(i+51)*.55+pow(p,3)*.59);
         const r=.55+1.75*seed(i+64),a=.6*sin(p*Math.PI);
         if(wet){
           line(c,x,y,0,-p*p*r*10,color,a*.3,r*.68);
           c.globalAlpha=a;c.strokeStyle='#dfefff';c.lineWidth=.7;c.beginPath();c.ellipse(x,y,r,r*1.36,.1,.3,2.6);c.stroke();c.globalAlpha=1;
           glow(c,x-r*.4,y-r,r*.65,r*.6,'#ffffff',a);
         }else glow(c,x,y,r*3,r*3,color,a*.36);
       }
     }else if(forest||type==='water'||type==='dust'){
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
     this.preview=!!this.closest('.ga-picture');
     this.updated=-200;this.flash=-10;
     fit.observe(this);watch.observe(this);
   }
   disconnectedCallback(){fit.unobserve(this);watch.unobserve(this);active.delete(this);schedule()}
   draw(t){
     const img=this.image;
     if(!img?.naturalWidth)return;
     if(!this.canvas){
       const canvas=this.canvas=document.createElement('canvas');
       const css=getComputedStyle(img);
       canvas.style.cssText='display:block;width:100%;height:100%;object-fit:'+css.objectFit+';object-position:'+css.objectPosition;
       const factor=this.preview ? .5 : 1;
       canvas.width=Math.round(img.naturalWidth*factor);canvas.height=Math.round(img.naturalHeight*factor);
       this.replaceChildren(canvas);
       this.ctx=canvas.getContext('2d');
     }
     const c=this.ctx;if(!c)return;
     if(this.style.visibility)this.style.visibility="";
     const scale=this.canvas.width/960,h=this.canvas.height/scale;
     c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,961,h+1);
     const boost=clamp(1-(elapsed-this.flash)/2.45);
     const k=this.dataset.scene,particles=!root.classList.contains('dw-no-specks');
    if(k==='coast'&&!this.preview){
      this.coast??=CoastArt(img);
      c.setTransform(this.canvas.width/1254,0,0,this.canvas.height/304,0,0);
      c.drawImage(this.coast(t,boost*boost,particles),403,0);
      return;
    }
    atmosphere(c,k,t,h,particles);
    paint(c,k,t,h,boost*boost,particles);
    details(c,k,t,h,particles,boost);
    if(particles)foreground(c,k,t,h);
   }
   illuminate(){this.flash=elapsed}
 }
 customElements.define('dw-landscape',Landscape);
 // Local light and motion anchored in each painting's 960-unit coordinate system.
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
        const p=frac(t/27),x=1040-1160*p+87*seed(i),y=231+46*sin(6*p+.3)+46*seed(i+7)+4*sin(t+i);
        c.save();c.translate(x,y);c.rotate(.18*cos(t+i));c.scale(.62+seed(i+12)*.5,.84);
        c.globalAlpha=.8*clamp(Math.min(p,1-p)*10);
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
       for(let i=0;i<3;i++){
         const p=frac(t*.125+i/3);
         for(let j=0;j<76;j++){
           const x=3+j*9,y=428-x*.183+24*p+3*sin(j*.31+t*.63);
           line(c,x,y,8,-1.4,'#fff5de',sin(p*Math.PI)*.36*wave(j*.47+t*1.2),.8+1.8*p);
         }
       }break;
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
