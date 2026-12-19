// The rosette is based on the sixteen alternating petals of the marble inlay.
export function graphics(c,s,t,W,H,short){
 const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
 const a=t*s.sec,rem=s.sec-a;
 const gold='#ffdb99',paper='#fffaf0',ink='#132e31';
 const start=s.id==='facade',finish=s.id==='twilight';
 const hero=start||finish;
 const skip=short?['living','shrine','inlay','suite','guest','balcony','climb','pergola']:['living','inlay','balcony'];
 let title=s.label;
 if(skip.includes(s.id))title='';
 if(s.id==='outside'&&!short&&a>5.2)title='The garden swing';
 if(s.id==='escape'&&a>s.sec*.66)title='West terrace';
 if(s.id==='pergola')title='';
 c.save();
 const scale=short?W/1080:W/1920;
 c.scale(scale,scale);const w=W/scale,h=H/scale;
 function text(value,x,y,font,spacing,col=paper,align='left'){
   c.fillStyle=col;c.textAlign=align;c.font=font;c.letterSpacing=spacing+'px';
   c.fillText(value,x+(align==='center'?spacing/2:0),y);
 }
 function shade(x,y,x1,y1,strength){
   const g=c.createLinearGradient(x,y,x1,y1);
   g.addColorStop(0,'rgba(8,20,22,'+strength+')');g.addColorStop(.55,'rgba(10,21,22,'+strength*.52+')');g.addColorStop(1,'rgba(10,21,22,0)');
   c.fillStyle=g;c.fillRect(0,0,w,h);
 }
 function rosette(x,y,r,progress,col){
   c.save();c.translate(x,y);c.rotate(-.24*(1-progress));
   c.strokeStyle=col;c.lineWidth=r*.047;c.lineJoin='round';
   for(let j=0;j<16;j++){
     c.save();c.rotate(j*Math.PI/8);
     const d=r*(j%2?.79:1)*(.71+.29*progress);
     c.beginPath();c.moveTo(0,-r*.17);c.quadraticCurveTo(-d*.19,-d*.46,0,-d);c.quadraticCurveTo(d*.19,-d*.46,0,-r*.17);c.stroke();c.restore();
   }
   c.beginPath();c.arc(0,0,r*.08,0,2*Math.PI);c.fillStyle=col;c.fill();
   c.lineWidth=1.6;c.beginPath();
   for(const k of [-1,1]){c.moveTo(r*1.48*k,0);c.lineTo(k*r*(1.48+progress*2.12),0)}
   c.stroke();c.restore();
 }
 if(hero){
   const q=finish?ease((a-.54)/.76):ease((a+.12)/.82);
   const alpha=finish?q:ease((rem-.17)/.64);
   const x=short?540:121,y=(short?403:884)+15*(1-q);
   c.globalAlpha=alpha;
   if(!short){shade(0,1080,163,568,.81);shade(0,1020,805,800,.34)}
   else if(!start)shade(0,0,0,770,.4);
   const dark=short&&start;
   const align=short?'center':'left';
   c.shadowBlur=dark?0:10*scale;c.shadowColor='rgba(7,11,10,.45)';c.shadowOffsetY=2*scale;
   if(short)rosette(x,y-159,47,q,dark?'#85542b':gold);
   else rosette(x+112,y-121,31,q,gold);
   text('Villa Aurelia',x-(!short?5:0),y,(short?141:108)+'px Baskerville, Georgia, serif',-2+.9*(1-q),dark?ink:paper,align);
   const tagline=finish?'BLUE HOUR':short?'3 FLOORS  /  60 SECONDS':'A THREE-STOREY HOME TOUR';
   text(tagline,x,y+(short?75:58),'600 '+(short?31:22)+'px "Avenir Next",sans-serif',short?6:5,dark?ink:paper,align);
 }else if(title){
   const time=a-(s.id==='escape'?s.sec*.66:s.id==='outside'?5.2:0);
   const q=ease(time/.56),alpha=ease(time/.28)*ease((Math.min(rem,(short?2.54:3.6)-time)-.1)/.38);
   c.globalAlpha=alpha;
   const x=short?83:112,y=(short?1382:924)+(short?26:19)*(1-q);
   if(short)shade(0,1680,0,1010,.57);
   else {shade(0,1090,100,666,.66);shade(0,1000,710,880,.33)}
   c.shadowColor='rgba(9,18,17,.66)';c.shadowBlur=8*scale;c.shadowOffsetY=2*scale;
   // Miniature stack of floor plates with the current level lit.
   c.save();c.translate(x+(short?36:26),y-(short?57:41));
   const r=short?34:25;
   for(let j=2;j>=0;j--){
     c.save();c.translate(0,(1-j)*r*(.4+.27*q));
     c.beginPath();c.moveTo(-r,0);c.lineTo(0,-.43*r);c.lineTo(r,0);c.lineTo(0,.43*r);c.closePath();
     c.fillStyle=j===s.floor?gold:'rgba(20,36,34,.83)';c.fill();
     c.strokeStyle=j===s.floor?gold:paper;c.lineWidth=short?2.45:1.65;c.stroke();c.restore();
   }
   c.restore();
   const tx=x+(short?103:82);
   text(['GROUND FLOOR','FIRST FLOOR','SECOND FLOOR'][s.floor],tx,y-(short?83:59),'600 '+(short?27:19)+'px "Avenir Next",sans-serif',short?5:4);
   text(title,tx-3,y,(short?title.length>13?73:83:63)+'px Baskerville, Georgia, serif',-.94);
 }
 if(!short&&finish&&rem<.49){c.globalAlpha=ease(1-rem/.49);c.fillStyle='#080f11';c.fillRect(0,0,w,h)}
 c.restore();
}
