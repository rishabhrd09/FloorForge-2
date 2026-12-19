// From repo root: node scripts/villa_tirumala_film/render.mjs [short|tour] [--proof=5] [--only=arrival,...] [--resume]
import {resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {timeline} from './timeline.mjs';
import {graphics} from './titles.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||resolve(process.env.HOME,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs')).catch(()=>import('playwright'));
const args=process.argv.slice(2),opt=k=>args.find(s=>s.startsWith('--'+k+'='))?.split('=')[1];
const proof=Number(opt('proof'))||0,only=opt('only')?.split(','),fps=30,work=resolve('tmp/villa-tirumala');
const short=args.includes('short'), version=short?'short':'tour',size=+(opt('size')||(proof?40:240)),W=size*(short?9:16),H=size*(short?16:9);
for(const path of ['clips','test',version])mkdirSync(work+'/'+path,{recursive:true});
const cuts=timeline(short);
let total=0;
for(const [i,s] of cuts.entries()){
  if(s.from){const prev=cuts[i-1];if(prev.id!==s.from)throw Error(s.id);prev.continues=true}
  s.start=total;total+=s.sec
}
if(total!==(short?60:120))throw Error('Length '+total);
console.log(version,W,H,total+' seconds');
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--use-gl=angle','--use-angle=metal','--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});
 page.on('pageerror',e=>console.log('ERROR',e.message));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))});
 writeFileSync(work+'/test/screen.html','<!doctype html><meta charset="utf-8"><style>body{margin:0}canvas{display:block}</style><canvas id="film"></canvas>');
 await page.goto('file://'+work+'/test/screen.html');
 await page.addScriptTag({path:resolve('web/viewer.js')});
 await page.addScriptTag({content:'window.titles='+graphics.toString()});
 console.log(await page.evaluate(async({W,H,fps,short,proof,data})=>{
  const canvas=document.querySelector('#film');
  canvas.style.width=W+'px';canvas.style.height=H+'px';
  const v=new FloorForgeViewer(canvas,{quality:'ultra'});
  v.autoQuality=false;v.frameInsets={top:0,bottom:0,left:0,right:0};
  const model=JSON.parse(data);
  if(!model.villaTirumalaMetrics || !model.rooms.find(r=>r.id==='home_icu'))throw Error('Expected Villa Tirumala');
  Object.assign(model.presentation.interior,{contrast:1.13,punch:.42,warmth:.088,vignette:.19});
  Object.assign(model.presentation.exterior,{contrast:1.125,punch:.425,warmth:.135});
  Object.assign(model.presentation.lighting.dusk,{exposure:1.68,env:1.16,bloom:.36});
  Object.assign(model.presentation.lighting.day,{fogDensity:.0085,sunColor:"#ffebcd",sun:3.55});model.presentation.lighting.golden={elevation:16,exposure:1.02,lamps:.44,bloom:.25};
  v.setScene(model);v.paused=true;v.resize();v.setMode('walk');v.setCarVisible(false);v.hud?.show(false);
  v.renderer.setPixelRatio(1); v.renderer.setSize(W,H,false);v.composer.setSize(W,H,false);
  v.renderer.shadowMap.autoUpdate=false;
  v.camera.aspect=W/H;v.camera.near=.035;
  const comp=document.createElement('canvas');comp.width=W;comp.height=H;
  const ctx=comp.getContext('2d',{alpha:false,desynchronized:false});
  const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x)),mix=(a,b,t)=>a+(b-a)*t;
  const rad=Math.PI/180;
  // Cubic Hermite interpolation of eye, unwrapped heading, elevation and lens.
  function interpolate(points,u) {
    let i=0;const n=points.length-1;
    while(i<n-1&&points[i+1][0]<u)i++;
    const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(n,i+2)],span=c[0]-b[0],t=clamp((u-b[0])/span);
    return b.slice(1).map((x,k)=>{
      const j=k+1,y=c[j],m0=span*(y-a[j])/(c[0]-a[0]),m1=span*(d[j]-x)/(d[0]-b[0]);
      return mix(x,y,smooth(t))+t*(1-t)*((1-t)*m0-t*m1)
    });
  }
  function place(s,t){
    const u=mix(t,smooth(t),s.ease??.42);
    let [x,y,z,h,p,f]=interpolate(s.path,u);
    h*=rad;p*=rad;
    if(s.walk){
      const phase=2*Math.PI*u*s.walk;
      x-=.013*Math.sin(h)*Math.sin(phase);y+=.013*Math.cos(h)*Math.sin(phase);z+=.009*Math.sin(2*phase);
    }
    v.camera.position.set(x,z,-y);v.camera.up.set(0,1,0);
    v.camera.lookAt(x+Math.cos(h),z+Math.tan(p),-y-Math.sin(h));
    v.camera.fov=f;v.camera.updateProjectionMatrix();
    if(v.walker)v.walker.position.set(x,Math.max(-.4,z-1.53),-y);
    v.floor=v.levelOf(Math.max(-.4,z-1.53));
  }
  function doors(s,t){
    let moved=false;
    for(const item of v.openings.items){
      const id=item.id.includes('main_double_doors')?'main':item.id;
      const action=s.doors?.[id]??item.initial;
      let value=Array.isArray(action)?smooth((t-action[0])/(action[1]-action[0])):action;
      if(value!==item.value){item.value=item.goal=value;v.openings.pose(item);moved=true}
    }
    if(moved)v.openings.syncGeometry();
    return moved;
  }
  const sun=v.env.solarDir.clone();
  let last='',direction,exp;
  async function frame(s,t) {
    const fresh=last!==s.id;
    const linked=last!=='' && last===s.from;
    if(linked)last=s.id;
    if(fresh&&!linked){
      last=s.id;
      if((s.grade||'day')!==v.gradeName||direction!==String(s.sun)){
        direction=String(s.sun);
        if(s.sun)v.env.solarDir.set(...s.sun).normalize();else v.env.solarDir.copy(sun);
        v.setGrade(s.grade||'day');
      }
      const meter=s.meter??.52;
      place(s,meter);doors(s,meter);
      if(s.lightAt){
        const [x,y,z]=s.lightAt;
        place({path:[[0,x,y,z,176,-4,65],[1,x,y,z,176,-4,65]]},0);
      }
      v.indoor=v.isIndoors(v.camera.position)?1:0;v.metered=null;v.updateProbe();
      if(v.env.probe?.statsReady)await v.env.probe.statsReady;
      v.adapt(4);v.updateLights(true);
      v.gradeEffect.set('saturation',s.sat||1.07);
      exp=v.gradeEffect.uniforms.get('exposure').value;
    }
    const moved=doors(s,t);
    if(fresh||moved)v.renderer.shadowMap.needsUpdate=true;
    const light=Array.isArray(s.light)?mix(...s.light,smooth(t)):s.light||1;
    v.gradeEffect.set('exposure',exp*light*(v.indoor?1.15:1));
    place(s,t);const sec=s.start+t*s.sec;
    v.time=sec;v.vegetation?.update(sec,v.camera);
    v.composer.render(1/fps);
    if(canvas.width!==W||canvas.height!==H)throw Error('Buffer size');
    ctx.drawImage(canvas,0,0);
    window.titles(ctx,s,t,W,H,short);
  }
  window.shoot=async(s,count)=>{
    const frames=[],stamps=[];let enc,error;
    if(!proof){
      enc=new VideoEncoder({error:e=>{error=e},output:chunk=>{const buf=new Uint8Array(chunk.byteLength);chunk.copyTo(buf);frames.push(buf);stamps.push(chunk.timestamp)}});
      enc.configure({codec:'avc1.640034',width:W,height:H,framerate:fps,hardwareAcceleration:'prefer-hardware',bitrate:80000000,latencyMode:'quality',avc:{format:'annexb'}});
    }
    for(let i=0;i<count;i++){
      await frame(s,i/(proof||!s.continues?count-1:count));
      if(proof)frames.push(comp.toDataURL('image/jpeg',.95).split(',')[1]);
      else{
        if(error)throw error;
        const vf=new VideoFrame(comp,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
        enc.encode(vf,{keyFrame:i%(fps*2)===0});vf.close();
        if(enc.encodeQueueSize>8)await new Promise(r=>enc.addEventListener('dequeue',r,{once:true}));
      }
    }
    if(proof)return frames;
    await enc.flush();enc.close();
    if(error)throw error;
    if(frames.length!==count||stamps.some((t,i)=>Math.abs(t-i*1e6/fps)>2))throw Error('Unexpected timestamp sequence '+stamps.slice(0,12)+' length '+frames.length);
    const blob=new Blob(frames);
    return await new Promise(r=>{const reader=new FileReader();reader.onload=()=>r(reader.result.split(',')[1]);reader.readAsDataURL(blob)});
  };
  await document.fonts.ready;
  return [v.gl.getParameter(v.gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),v.openings.items.filter(o=>o.kind==='glazed'||o.kind==='entry').map(o=>o.id)];
 },{W,H,fps,short,proof,data:readFileSync('examples/gallery/villa-tirumala/scene.json','utf8')}));
 const start=Date.now();
 for(const [j,s] of cuts.entries()){
   const id=String(j+1).padStart(2,'0')+'-'+s.id,file=work+'/clips/'+version+'-'+s.id+'.mp4';
   if(only&&!only.includes(s.id)||!proof&&args.includes('--resume')&&existsSync(file))continue;
   const count=proof||Math.round(fps*s.sec);
   const result=await page.evaluate(([s,n])=>window.shoot(s,n),[s,count]);
   if(proof)result.forEach((buf,i)=>writeFileSync(work+'/'+version+'/'+id+'-'+String(i).padStart(2,'0')+'.jpg',Buffer.from(buf,'base64')));
   else{
     execFileSync('ffmpeg',['-loglevel','error','-y','-r',String(fps),'-f','h264','-i','pipe:0','-c:v','copy','-bsf:v','h264_metadata=tick_rate=60/1','-video_track_timescale','30000',file+'.tmp.mp4'],{input:Buffer.from(result,'base64')});
     renameSync(file+'.tmp.mp4',file);
   }
   console.log(id,count,((Date.now()-start)/1000).toFixed(1)+'s');
 }
 writeFileSync(work+'/'+version+'.txt',cuts.map(s=>"file 'clips/"+version+'-'+s.id+".mp4'").join('\n')+'\n');
}finally{await browser.close()}
