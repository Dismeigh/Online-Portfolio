// Artwork coordinates are native image pixels, aligned with the headland and lantern.
const CoastArt=image=>{
const {sin,cos,PI,exp,pow}=Math,rand=i=>Math.abs(sin(i*721.451)*8721.65)%1;
function cv(w,h){let v=document.createElement('canvas');v.width=w;v.height=h;return v}
let scene=cv(720,304),c=scene.getContext('2d'),base=cv(720,304),b=base.getContext('2d');
b.drawImage(image,-403,0);
const rgb=b.getImageData(0,0,720,304),px=rgb.data;
for(let y=17;y<116;y++)for(let x=413;x<693;x++){
 let d=Math.abs(x-579),h=y-59-d*.203;
 if(d<23)continue;
 let a=Math.min(1,(d-23)/7,((x<579?163:112)-d)/52,((9+.127*d)-Math.abs(h))/4);
 if(a<=0)continue;
 for(let n=0;n<3;n++){
 let i=(y*720+x)*4+n,k=[14,38,75][n]+(y-38)*[.1,.27,.47][n]+(x<579?(560-x)/6:0);
 px[i]=px[i]*(1-a)+k*a;
 }
}
b.putImageData(rgb,0,0);
const clip=fn=>{c.save();fn();c.restore()};
const glow=(x,y,w,h,col,alpha)=>{if(alpha<=0)return;clip(()=>{c.translate(x,y);c.scale(w,h);let g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(.42,col+'72');g.addColorStop(1,col+'00');c.fillStyle=g;c.globalAlpha=alpha;c.fillRect(-1,-1,2,2)})};
const path=(p,col)=>{c.fillStyle=col;c.fill(new Path2D(p))};
function stroke(x,y,X,Y,w,col,a){c.globalAlpha=Math.min(1,Math.max(0,a));c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();c.globalAlpha=1}
const sea=new Path2D('M0 190L449 190 440 200 424 194 416 211 403 210 386 241 358 237 345 263 321 274 285 255 254 262 223 281 194 297 141 290 114 304H0Z');
const headland=new Path2D('M720 145L692 148 676 119 665 116 651 127 627 128 602 143 596 85 608 78 607 67 599 66 599 48 601 47 593 39 585 34 580 18 575 34 565 39 557 47 560 48 560 67 551 68 551 80 564 89 555 159 526 163 485 175 470 187 455 185 441 200 424 194 416 211 403 210 386 241 358 237 345 263 321 274 285 255 254 262 223 281 194 297 141 290 114 304 720 304Z');
const terrain=cv(720,304),tc=terrain.getContext('2d');tc.clip(headland);tc.drawImage(base,0,0);
function ship(t){
 const x=485-(t*5+119)%548, y=204+.65*sin(t*1.52)+.3*sin(t*2.47);
 clip(()=>{
 c.clip(sea);c.globalCompositeOperation='screen';
 for(let i=0;i<95;i++){
 let z=rand(i+11),dx=(z*77+t*11)%77,F=dx/77,dy=(rand(i+100)-.5)*(4+12*F);
 stroke(x+13+dx,y+dy,x+14+dx+rand(i)*6,y+dy+.24,.45+rand(i+9)*.6,'#d7f9ff',(1-F)*(.39+.32*sin(t*3+i)));
 }
 for(let i=1;i<17;i++){
 let X=x+2+sin(t*3+i*14)*4, Y=y+i*.95;
 stroke(X-4,Y,X+4,Y,.9,'#ffae51',(1-i/17)*(.57+.34*cos(t*4+i)));
 }
 });
 clip(()=>{
 c.translate(x,y);c.rotate(.032*sin(t*1.52+.7)+.011*sin(t*2.47));
 path('M-23 -7Q-8 -4 20 -5L18 -1Q12 2 -15 1Z','#06182c');
 path('M-21 -5Q0 -3 19 -4L18 -2Q-5 -1 -19 -4Z','#ae4a30');
 path('M-14 -6L-10 -10H-6L-4 -15H6L7 -9H13L15 -5Z','#163044');
 path('M-6 -15H7V-14H-6Z M-23 -7Q-11 -5 20 -5V-4Q-11 -4 -23 -6Z','#d4ced0');
 stroke(1,-15,1,-26,.9,'#112644',1);stroke(-5,-20,7,-20,.75,'#122338',1);stroke(1,-25,16,-5,.4,'#13223a',1);stroke(1,-24,-19,-6,.4,'#12253b',1);
 c.fillStyle='#ffda90';for(let i=-3;i<6;i+=3)c.fillRect(i,-13,2.1,2.9);for(let i=-9;i<13;i+=4)c.fillRect(i,-8,1.7,1.25);
 glow(1,-12,13,8,'#ffaf45',.56);glow(1,-26,3,3,'#ffffcc',1);glow(-17,-6,3,3,'#ff362a',.98);
 c.fillStyle='white';c.fillRect(.3,-26.5,1.4,1.3);
 });
 for(let i=0;i<34;i++){let p=(t*1.15+rand(i))%1;glow(x-18+p*12,y-.2-sin(p*PI)*rand(i)*3,1,.6,'#def7ff',.78*(1-p))}
}

function draw(t,boost,particles){
 c.setTransform(1,0,0,1,0,0);c.drawImage(base,0,0);
 clip(()=>{
 c.globalCompositeOperation='screen';
 for(let i=1;i<(particles?95:0);i++){let X=rand(i)*720,Y=rand(i+78)*92,r=.4+rand(i+9);glow(X,Y,r,r,'#d8faff',.25+.24*sin(i+t*1.65))}
 glow(384,44,92,84,'#b9eaff',.16+.04*sin(t*.51));
 for(let i=0;i<36;i++){let s=i*91;glow((rand(s+1)*940+t*3)%940-110,173+rand(s+2)*19,34+rand(s+21)*69,3+rand(s+9)*10,'#7fb0df',.035+rand(s+77)*.086)}
 for(let i=0;i<20;i++){const x=rand(i)*760+t*3.8-70,y=rand(i+3)*40+64;glow(x,y,83,7,'#8fbbdf',.052)}
 for(let i=0;i<18;i++){let x=69+i*8;glow(x,189+sin(i*12),2.4,1.4,'#ffa35b',.33+.22*sin(i+t));}
 });
 clip(()=>{
 c.clip(sea);
 for(let y=190;y<=303;y+=1){
 let r=(y-190)/114,dy=(.18+r*1.8)*sin(12*Math.sqrt(r+.01)-t*1.88)+.5*sin(48*r-t*2.3),dx=(1+5*r)*sin(39*r-t*1.8)+.65*cos(y*4-t*3);
 c.drawImage(base,6+dx,Math.max(190,Math.min(303,y+dy)),474,1,6,y,474,1);
 }
 c.globalCompositeOperation='screen';
 for(let i=0;i<(particles?390:75);i++){
 let z=rand(i+40),X=rand(i*3+5)*460,Y=191+z*z*100+sin(t*2+i)*z;
 let scale=Math.exp(-(((X-328)/(19+z*54))**2));
 let v=pow((1+sin(X*.17+Y*1.1+t*(2.3+z)))*.5,3);
 let x=X+sin(i+t*2)*z*3;
 stroke(x,Y,x+(.8+z*7)*(.3+v),Y+.12,.38+z*.55,scale>.35?'#fff1cd':'#84e6ff',v*(.26+.7*scale));
 }
 for(let i=0;i<5;i++){let x=95+i*66+sin(t*1.4+i)*5;glow(x,230+i*2,33,3,'#93ecff',.18+.15*sin(t*2+i))}
 });
 // The headland occludes the hull. Only the wake is clipped to the sea.
 ship(t);
 c.drawImage(terrain,0,0,720,304);
 const angle=t*2*PI/13+.12,h=cos(angle),f=sin(angle),flash=Math.min(1,boost+pow(Math.max(0,f),16));
 clip(()=>{
 c.globalCompositeOperation='screen';c.translate(579,59);
 let W=-h*550,Y=69+f*114;
 const grad=c.createLinearGradient(0,0,W,Y);grad.addColorStop(0,'#ffba53');grad.addColorStop(.22,'#ffcf7abd');grad.addColorStop(.75,'#ffdb8d36');grad.addColorStop(1,'#ffdda200');
 c.fillStyle=grad;
 for(let i=1;i<=32;i++){
 let r=i/32,half=r*(27+Math.abs(h)*35);
 c.globalAlpha=(.72+.26*f)*(1-r*r)*.046;
 c.beginPath();c.moveTo(0,-8*r);c.lineTo(W,Y-half);c.lineTo(W,Y+half);c.lineTo(0,8*r);c.fill();
 }
 c.globalAlpha=1;
 glow(0,0,65+flash*70,47+flash*57,'#ffb448',.33+.46*flash);
 glow(0,0,22,16,'#ffe391',.68+.26*f);
 glow(0,0,160,2.2,'#ffdf93',.62*flash);
 });
 clip(()=>{
 c.clip(sea);c.globalCompositeOperation='screen';
 let pos=579-310*h/Math.max(.18,f);
 if(f>.15){glow(pos,206,83,14,'#ffc260',.33*f);
 for(let i=0;i<185;i++){let x=pos+(rand(i)-.5)*113,y=192+rand(i+3)*37;stroke(x,y,x+7,y,.95,'#ffca7c',f*rand(i+1)*(.42+.42*sin(i+t*4)))}}});
 for(let i=0;i<4;i++){let x=634+i*13;glow(x,150,14,10,'#ffb44d',.4+.13*sin(t*.75+i))}
 for(let i=0;i<(particles?110:0);i++){
 let x=392+rand(i+748)*343,y=322-(x-392)*.225+rand(i*3)*27,H=10+rand(i+12)*32,
 end=x+H*(.21+.2*sin(t*1.5+x*.027)+.05*sin(t*4+i));
 c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x-3,y-H*.72,end,y-H);c.lineWidth=rand(i+22)*1.3+.4;c.strokeStyle=['#17383b','#315248','#153031','#617747'][i%4];c.stroke();
 if(i%5===0){c.fillStyle=i%2?'#e8d3cd':'#dfa0a7';for(let j=0;j<5;j++){c.beginPath();c.ellipse(end+cos(j*1.257)*2.1,y-H+sin(j*1.257)*1.7,1.8,1.5,j*1.257,0,7);c.fill()}glow(end,y-H,2,2,'#ffbe49',1)}
 }
 for(let i=1;i<(particles?39:0);i++){let x=414+rand(i+22)*301+sin(t*.64+i)*11,y=261-(x-414)*.25+rand(i+3)*58+sin(t*.84+i)*6;let a=pow(.5+.5*sin(t*1.6+i),2);glow(x,y,5,5,'#ffc359',a*.39);glow(x,y,1.6,1.6,'#fff7a5',a)}
 clip(()=>{
   const fade=c.createLinearGradient(0,0,720,0);
   fade.addColorStop(0,'#0000');fade.addColorStop(.08,'#000');fade.addColorStop(.93,'#000');fade.addColorStop(1,'#0000');
   c.globalCompositeOperation='destination-in';c.fillStyle=fade;c.fillRect(0,0,720,304);
 });
 return scene;
}
return draw;
};
