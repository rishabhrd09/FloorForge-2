// Render in the same WebGL viewer as the published model. The renderer reads
// only local files. Every frame is sampled at a known time, independent of GPU speed.
// node scripts/render_tirumala_12_reel.mjs --proof   (first, middle, last)
// node scripts/render_tirumala_12_reel.mjs           (30 fps, 2160 x 3840)
// Use --only=facade,drive or --resume for individual edits.
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync,renameSync,existsSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {cuts} from './tirumala_12_shots.mjs';
const {chromium}=await import(resolve(process.env.HOME,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs')).catch(()=>import('playwright'));
const args=process.argv.slice(2),opt=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1];
const proof=args.includes('--proof'),only=opt('only')?.split(','),resume=args.includes('--resume');
const W=proof?432:2160,H=W*16/9, fps=30, work=resolve('tmp/t12-film'),out=resolve('output/tirumala-12-reel');
for (const path of [work,out,work+'/clips',work+'/proof']) mkdirSync(path,{recursive:true});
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
 Object.assign(scene.presentation.interior,{contrast:1.15,daylightExposureScale:.55,punch:.47,warmth:.075});
 Object.assign(scene.presentation.exterior,{contrast:1.13,punch:.5,warmth:.14});
 Object.assign(scene.presentation.lighting.dusk,{exposure:1.59,lamps:1,bloom:.32});
 v.setScene(scene);v.paused=true;v.resize();v.setMode('walk');v.setCarVisible(false);v.hud?.show(false);
 v.renderer.shadowMap.autoUpdate=false;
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
 function lotus(x,y,r) {
   ctx.save();ctx.translate(x,y);ctx.strokeStyle='#ffebc0';ctx.lineWidth=1.8;
   for(let j=0;j<8;j++){ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(0,-r*.19);
     ctx.quadraticCurveTo(-r*.30,-r*.53,0,-r);ctx.quadraticCurveTo(r*.30,-r*.53,0,-r*.19);ctx.stroke()}
   ctx.fillStyle='#ffebc0';ctx.beginPath();ctx.arc(0,0,3.8,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 function overlay(cut,t) {
   ctx.save();ctx.scale(W/1080,W/1080);
   const duration=cut.beats/2,sec=t*duration;
   const opening=cut.id==='facade',closing=cut.id==='evening',hero=opening||closing;
   const a=smooth((sec+(opening?.26:0))/.31)*smooth((duration-sec-.035)/.30);
   const rise=19*(1-smooth((sec+.03)/.51));
   if(cut.shots.length===2){ctx.fillStyle='#f9eedc';ctx.fillRect(0,957,1080,6)}
   if(hero||cut.label) {
     const shade=ctx.createLinearGradient(0,hero?0:1920,0,hero?740:1050);
     shade.addColorStop(0,'rgba(14,25,27,'+(hero?.52:.27)+')');
     shade.addColorStop(.49,'rgba(14,24,21,'+(hero?.32:.365)+')');shade.addColorStop(1,'rgba(11,20,18,0)');
     ctx.globalAlpha=.65+.35*a;ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1920);
     ctx.shadowColor='rgba(15,16,13,.59)';ctx.shadowOffsetY=3;ctx.shadowBlur=10;
     ctx.globalAlpha=a;
     if(hero){
       lotus(540,252+rise,30);
       text(opening?'40 × 50 ft':'Tirumala 12',540,401+rise,opening?'126px Baskerville, Georgia, serif':'113px Baskerville, Georgia, serif',-2,'center');
       text(opening?'THREE FLOORS IN 60 SECONDS':'A 3D HOME TOUR',540,469+rise,'600 29px "Avenir Next",sans-serif',5.2,'center');
     }else{
       const hdr=cut.start<76?'GROUND FLOOR':cut.start<96?'FIRST FLOOR':'SECOND FLOOR';
       const y=(cut.shots.length===2?1150:1383)+rise;
       ctx.fillStyle='#f5d597';ctx.fillRect(92,y-12,64,3);
       text(hdr,178,y,'600 28px "Avenir Next",sans-serif',4.5);
       text(cut.label,90,y+88, (cut.label.length>16?'73':'81')+'px Baskerville, Georgia, serif',-1.1);
     }
   }
   ctx.restore();
 }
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
     const grade=s.grade||'day';if(v.gradeName!==grade)v.setGrade(grade);
     let moving=false;
     if(fresh||s.gate||s.door){
       for(const item of v.openings?.items||[]){
         let value=item.initial;
         if(item.id==='north-vehicle-gate'&&s.gate)value=key==='step'?1:lerp(.06,1,smooth(t*1.48));
         if(item.id.includes('main_double_doors')&&s.door)value=smooth((t+.05)*1.75);
         if(s.sliders&&item.id.includes('slider'))value=1;
         if(item.value!==value){item.value=item.goal=value;v.openings.pose(item);moving=true}
       }
       if(moving)v.openings.syncGeometry();
     }
     // Meter once from the centre of each route and lock it for the take.
     if(previous!==key+i){
       place(s,.5);v.indoor=v.isIndoors(v.camera.position)?1:0;
       v.metered=null;v.updateProbe();if(v.env.probe?.statsReady)await v.env.probe.statsReady;
       v.adapt(4);
       if(s.light){const m=v.gradeEffect.uniforms.get('exposure');m.value*=s.light}
       v.gradeEffect.set('saturation',1.045);
       previous=key+i;
     }
     place(s,t);v.updateLights(fresh);
     if(fresh||moving)v.renderer.shadowMap.needsUpdate=true;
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
},{W,H,proof,token,data:readFileSync('examples/gallery/tirumala-12/scene.json','utf8')});
console.log(info);
const started=Date.now();
for(const [index,cut] of cuts.entries()){
 const id=String(index+1).padStart(2,'0')+'-'+cut.id;
 const file=work+'/clips/'+id+'.mp4';
 if(only&&!only.includes(cut.id)||resume&&!proof&&existsSync(file))continue;
 const length=cut.beats*fps/2;
 const samples=proof?[0,.5,1]:Array.from({length},(_,i)=>i/(length-1));
 let n=0,ff,done;
 if(proof)receiver=buf=>writeFileSync(work+'/proof/'+id+'-'+(n++)+'.jpg',buf);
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
