// Film graphics based on the sample’s botanical arch and three floors.
export function graphics(c,s,t,W,H,short){
 const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));
 const a=t*s.sec,rem=s.sec-a;
 const gold='#ffdb99',paper='#fffaf0',ink='#132e31';
 const start=s.id==='facade',finish=s.id==='twilight';
 const hero=start||finish;
 const title=short && !s.mobile ? '' : s.label;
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
 function bloom(x,y,r,progress,col){
   // Draw the botanical arch from Villa Tirumala's tour page, flanked by fine rules.
   c.save();c.translate(x,y);c.scale(r/31,r/31);c.translate(-25.5,-32);
   c.strokeStyle=col;c.lineCap='round';c.lineJoin='round';c.lineWidth=1.52;
   c.setLineDash([240,240]);c.lineDashOffset=151*(1-progress);
   c.stroke(new Path2D('M2 62V26a23.5 23.5 0 0 1 47 0v36ZM8 62V26a17.5 17.5 0 0 1 35 0v36M1 53h49M1 57h49'));
   c.setLineDash([]);
   c.stroke(new Path2D('M25 53V32m0 17q-12 0-13-12 11 0 13 12Zm0-5q11 0 13-12-11 0-13 12ZM25 35q-12-4-12-14 7 0 12 9 3-9 12-9 0 11-12 14Zm-3-10q-1-6 3-10 5 6 3 10'));
   c.beginPath();c.lineWidth=1.15;
   for(const k of [-1,1]){c.moveTo(25.5+k*42,37);c.lineTo(25.5+k*(42+progress*68),37)}
   c.stroke();c.restore();
 }
 if(hero){
   const q=finish?ease((a-.37)/.9):ease((a+.24)/.96);
   const alpha=finish?q:ease((rem-.17)/.64);
   const x=short?540:121,y=(short?403:884)+15*(1-q);
   c.globalAlpha=alpha;
   if(!short){shade(0,1080,163,568,.81);shade(0,1020,805,800,.34)}
   else if(!start)shade(0,0,0,770,.4);
   const dark=short&&start;
   const align=short?'center':'left';
   c.shadowBlur=dark?0:10*scale;c.shadowColor='rgba(7,11,10,.45)';c.shadowOffsetY=2*scale;
   if(short)bloom(x,y-154,51,q,dark?'#85542b':gold);
   else bloom(x+112,y-123,34,q,gold);
   text('Villa Tirumala',x-(!short?5:0),y,(short?127:105)+'px Baskerville, Georgia, serif',-2+.9*(1-q),dark?ink:paper,align);
   const tagline=finish?'AT DUSK':short?'3 FLOORS  /  60 SECONDS':'A WALK THROUGH THREE FLOORS';
   text(tagline,x,y+(short?75:58),'600 '+(short?31:22)+'px "Avenir Next",sans-serif',short?6:5,dark?ink:paper,align);
 }else if(title){
   const time=a-(s.delay||0);
   const q=ease(time/.56),alpha=ease(time/.28)*ease((Math.min(rem,(short?2.54:3.6)-time)-.1)/.38);
   c.globalAlpha=alpha;
   const x=short?80:107,y=(short?1382:924)+(short?26:19)*(1-q);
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
