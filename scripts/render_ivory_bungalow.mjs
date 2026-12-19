// Render in the same WebGL viewer as the published model. The renderer reads
// only local files. Every frame is sampled at a known time, independent of GPU speed.
// node scripts/render_ivory_bungalow.mjs --proof  (first, middle and last of each shot)
// node scripts/render_ivory_bungalow.mjs --resume (native 2160x3840, 30 fps)
// Adapted from the project's Tirumala 12 offline rendering tool.
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync,renameSync,existsSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {cuts} from './ivory_bungalow_shots.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || resolve(process.env.HOME,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs')).catch(()=>import('playwright'));
const args=process.argv.slice(2),opt=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1];
const proof=args.includes('--proof'),only=opt('only')?.split(','),resume=args.includes('--resume');
const W=proof?432:2160,H=W*16/9, fps=30, work=resolve('tmp/ivory-tour');
const proofCount=Math.max(2,Math.round(Number(opt('samples'))||3));
for (const path of [work,work+'/clips',work+'/proof']) mkdirSync(path,{recursive:true});
const token='/'+randomUUID();
let receiver;
const local=createServer(async(req,res)=>{
  if(req.url===token && req.method==='POST' && receiver){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    await receiver(Buffer.concat(chunks));res.end('ok');
  }else if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><style>body{margin:0;background:black}canvas{display:block} .ff-hud{display:none!important}</style><canvas id="house"></canvas>')}
  else{res.writeHead(204);res.end()}
});
local.listen(0,'127.0.0.1');await once(local,'listening');
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=metal','--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
try {
const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});
page.on('pageerror',e=>console.log('ERROR',e.message));
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))});
await page.goto('http://127.0.0.1:'+local.address().port);
await page.addScriptTag({path:resolve('web/viewer.js')});
const info=await page.evaluate(async({W,H,proof,token,data})=>{
 const canvas=document.getElementById('house');
 canvas.style.width=W+'px';canvas.style.height=H+'px';
 const v=new FloorForgeViewer(canvas,{quality:proof?'high':'ultra'});
 v.autoQuality=false;v.frameInsets={top:0,bottom:0,left:0,right:0};
 const scene=JSON.parse(data);
 // Film lighting does not affect the saved project.
 scene.presentation.interior={contrast:1.13,daylightExposureScale:.96,punch:.39,warmth:.09,vignette:.24};
 scene.presentation.exterior={contrast:1.115,punch:.47,warmth:.13};
 scene.presentation.lighting={dusk:{exposure:1.91,env:1.35,lamps:1.02,bloom:.30},golden:{elevation:12,exposure:1.03,lamps:.38,bloom:.24}};
 // No game controller, walking avatar or cricket players in the export.
 scene.bungalowInteractive.enabled=false;
 // Take washing off both lines to open the view into the gardens.
 scene.nodes=scene.nodes.filter(n=>!(n.role==='detail' && ['hb-durrie','linen','fabric-dark','hb-curtain','hb-print'].includes(n.material)
      && n.position[1]>17 && n.position[1]<17.7 && ((n.floor===0 && n.position[0]<4.6)||(n.floor===1 && n.position[0]<12.1))));

 v.setScene(scene);v.paused=true;v.resize();v.setMode('walk');v.setCarVisible(false);v.hud?.show(false);
 if(v.bungalowLive?.avatar || v.bungalowLive?.cricket?.group) throw Error("Interactive actors enabled");
 v.renderer.shadowMap.autoUpdate=false;
 v.aoPass?.setQualityMode?.('High');
 const comp=document.createElement('canvas');comp.width=W;comp.height=H;
 const ctx=comp.getContext('2d',{alpha:false});
 const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>clamp(t)**2*(3-2*clamp(t));
 const lerp=(a,b,t)=>a+(b-a)*t;
 const eased=t=>.52*t+.48*smooth(t);
 const blend=(a,b,t,bow)=>a.map((p,i)=>lerp(p,b[i],t)+(bow?.[i]||0)*4*t*(1-t));
 const text=(str,x,y,font,tracking=0,align='left',color='#fffaf0')=>{
   ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.letterSpacing=tracking+'px';
   ctx.fillText(str,x,y);
 };
 // The five-petal fanlight above the garden windows is the mark for the film.
 function fan(x,y) {
   ctx.save();ctx.translate(x,y);ctx.strokeStyle='#ffdda1';ctx.lineWidth=2.7;
   ctx.beginPath();ctx.arc(0,0,57,Math.PI,2*Math.PI);ctx.lineTo(-57,0);
   for(let j=-2;j<=2;j++){
     ctx.save();ctx.rotate(j*.59);ctx.moveTo(0,-5);ctx.bezierCurveTo(-13,-21,-13,-36,0,-51);
     ctx.bezierCurveTo(13,-36,13,-21,0,-5);ctx.restore();
   }
   ctx.moveTo(-75,0);ctx.lineTo(-169,0);ctx.moveTo(75,0);ctx.lineTo(169,0);
   ctx.stroke();ctx.restore();
 }
 function overlay(cut,t) {
   ctx.save();ctx.scale(W/1080,W/1080);
   const duration=cut.beats/2,sec=t*duration;
   const opening=cut.id==='ivory',closing=cut.id==='evening',hero=opening||closing;
   const a=smooth((sec+(opening?.33:0))/.21)*smooth((duration-sec-.02)/.25);
   const rise=17*(1-smooth((sec+.04)/.5));
   for(let j=1;j<cut.shots.length;j++){ctx.fillStyle='#f9eedc';ctx.fillRect(0,1920*j/cut.shots.length-3,1080,6)}
   if(hero||cut.label){
     const shade=ctx.createLinearGradient(0,hero?0:1920,0,hero?845:1030);
     shade.addColorStop(0,'rgba(15,23,24,'+(hero?.56:.35)+')');
     shade.addColorStop(.46,'rgba(14,23,19,'+(hero?.30:.43)+')');shade.addColorStop(1,'rgba(11,20,18,0)');
     ctx.globalAlpha=.55+.45*a;ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1920);
     ctx.shadowColor='rgba(15,16,13,.58)';ctx.shadowOffsetY=4;ctx.shadowBlur=13;ctx.globalAlpha=a;
     if(hero) {
       fan(540,303+rise);
       text(opening?'Ivory Bungalow':'After sunset',540,437+rise,'119px Baskerville, Georgia, serif',-2,'center');
       text(opening?'4 BEDROOMS  /  60 SECONDS':'THE IVORY BUNGALOW',540,509+rise,'600 32px "Avenir Next",sans-serif',5.6,'center');
     }else{
       const hdr=['side','rear','lawn'].includes(cut.id)?'THE GARDENS':cut.start<89?'GROUND FLOOR':cut.id==='roof'?'ROOF LEVEL':'FIRST FLOOR';
       const y=(cut.shots.length===2?1242:1387)+rise;
       ctx.fillStyle='#f5cf89';ctx.fillRect(86,y-13,58,4);
       text(hdr,171,y,'600 30px "Avenir Next",sans-serif',4.7);
       text(cut.label,82,y+94, (cut.label.length>15?'77':'87')+'px Baskerville, Georgia, serif',-1.1);
     }
   }
   ctx.restore();
 }
 const normalSun=v.env.solarDir.clone();
 let lighting='';
 let span=0,lastID='',previous='';
 function place(s,t) {
   let f=eased(t);
   const [x,y,z]=blend(s.from,s.to,f,s.bow),[u,b,c]=blend(s.aim,s.end,f);
   v.camera.position.set(x,z,-y);v.camera.up.set(0,1,0);v.camera.lookAt(u,c,-b);
   v.camera.fov=lerp(s.fov,s.last,f);v.camera.aspect=W/span;v.camera.updateProjectionMatrix();
   if(v.walker)v.walker.position.set(x,Math.max(-.4,z-1.51),-y);
   v.floor=v.levelOf(Math.max(-.4,z-1.51));
 }
 async function frame(cut,t) {
   const count=cut.shots.length,key=cut.id;
   const fresh=lastID!==key;lastID=key;
   if(span!==H/count){
     span=H/count;v.renderer.setPixelRatio(1);v.renderer.setSize(W,span,false);v.composer.setSize(W,span,false);
     if(canvas.width!==W||canvas.height!==span)throw Error('Wrong buffer size');
   }
   for(const [i,s] of cut.shots.entries()){
     const grade=s.grade||'day', direction=s.garden?'garden':'front';
     if(v.gradeName!==grade||direction!==lighting){
       lighting=direction;
       if(s.garden) v.env.solarDir.set(-.62,.92,-.73).normalize();
       else v.env.solarDir.copy(normalSun);
       v.setGrade(grade);
     }
     let moving=false;
     if(fresh||s.door||count>1){
       for(const item of v.openings?.items||[]){
         if(item.kind==='window') continue;
         let value=item.id===s.shut?0:1;
         if(item.id.startsWith('g-drawing-main')) value=s.door ? smooth((t-.04)/.50) : +(cut.start>=22);
         if(item.value!==value){item.value=item.goal=value;v.openings.pose(item);moving=true}
       }
       if(moving)v.openings.syncGeometry();
     }
     // Meter once from the centre of each route and lock it for the take.
     if(previous!==key+i){
       place(s,s.meter??.5);v.indoor=v.isIndoors(v.camera.position)?1:0;
       v.metered=null;v.updateProbe();if(v.env.probe?.statsReady)await v.env.probe.statsReady;
       v.adapt(4);
       v.gradeEffect.set('saturation',1.045);
       previous=key+i;
     }
     if(fresh && key==='evening'){
       // Use the existing pool as a film lighting rig pointed at the house instead of the street.
       const spots=[[2.52,-1.2,3.16],[3.94,-.35,3.16],[6.55,-.59,2.6],[8.91,-.59,2.6],[11.26,-.59,2.6],[14.18,-.59,2.6]];
       const points=[[2.5,.32,2.39],[4,2.62,1.99],[5.7,-.52,1.85],[7.81,-.48,1.84],[10.07,-.48,1.84],[12.79,-.48,1.84],[16.19,-.48,1.84],[2.63,3.47,5.79],[7.84,1.22,1.66],[10.63,1.27,1.84],[16.21,1.42,1.76],[1.45,-4,.27]];
       let si=0,pi=0;
       for(const l of v.lightPool){
          const xyz=l.isSpotLight?spots[si++]:points[pi++];
          if(!xyz){l.intensity=0;continue}
          const [x,y,h]=xyz;
          l.position.set(x,h,-y); l.color.set('#ffd599');l.distance=6;
          l.intensity=l.isSpotLight?10:pi<3?5.8:pi<8?1.32:6.4;
          if(l.isSpotLight){l.angle=.95;l.target.position.set(x,h-3,-y-.21);l.target.updateMatrixWorld()}
       }
     }
     place(s,t);
     const clock=(cut.start+t*cut.beats)*.5;
     v.time=clock;v.vegetation?.update(clock,v.camera);
     if(fresh||moving||count>1)v.renderer.shadowMap.needsUpdate=true;
     v.composer.render(1/30);ctx.drawImage(canvas,0,i*span);
   }
   overlay(cut,t);
 }
 window.make=async(cut,frames)=>{
   let pending=Promise.resolve();
   for(const t of frames){
     await frame(cut,t);
     const snap=new Promise(resolve=>comp.toBlob(resolve,'image/jpeg',proof?.93:.966));
     await pending;
     pending=snap.then(blob=>fetch(token,{method:'POST',body:blob})).then(res=>{if(!res.ok)throw Error('transfer')});
   }
   await pending;
 };
 await document.fonts.ready;
 const gl=v.gl,dbg=gl.getExtension('WEBGL_debug_renderer_info');
 return [dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'gpu',canvas.width,canvas.height];
},{W,H,proof,token,data:readFileSync('examples/gallery/bungalow-part-2/scene.json','utf8')});
console.log(info);
const started=Date.now();
for(const [index,cut] of cuts.entries()){
 const id=String(index+1).padStart(2,'0')+'-'+cut.id;
 const file=work+'/clips/'+id+'.mp4';
 if(only&&!only.includes(cut.id)||resume&&!proof&&existsSync(file))continue;
 const length=cut.beats*fps/2;
 const count=proof?proofCount:length;
 const samples=Array.from({length:count},(_,i)=>i/(count-1));
 let n=0,ff,done;
 if(proof)receiver=buf=>writeFileSync(work+'/proof/'+id+'-'+String(n++).padStart(2,'0')+'.jpg',buf);
 else{
   ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-f','image2pipe','-vcodec','mjpeg','-i','pipe:0',
     '-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=lanczos,format=yuv420p','-an','-c:v','libx264','-threads','8','-preset','veryfast','-crf','16',
     '-profile:v','high','-level:v','5.2','-g','60','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',file+'.tmp.mp4'],{stdio:['pipe','ignore','inherit']});
   done=once(ff,'exit');receiver=async buf=>{n++;if(!ff.stdin.write(buf))await once(ff.stdin,'drain')};
 }
 await page.evaluate(([s,t])=>window.make(s,t),[cut,samples]);
 if(ff){ff.stdin.end();const [code]=await done;if(code||n!==length)throw Error('Encode '+id);renameSync(file+'.tmp.mp4',file)}
 console.log(id,n,((Date.now()-started)/1000).toFixed(1)+'s');
}
writeFileSync(work+'/shots.txt',cuts.map(({id},i)=>"file 'clips/"+String(i+1).padStart(2,'0')+'-'+id+".mp4'").join('\n')+'\n');
}finally{await browser.close();local.close()}
