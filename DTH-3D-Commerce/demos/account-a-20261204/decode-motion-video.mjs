/** Decode recorded local QA WebM frames; does not load or change the app. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
const require=createRequire(import.meta.url);
const bundled=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(process.env.DTH_PLAYWRIGHT_MODULE||(existsSync(bundled)?bundled:'playwright'));
const input=resolve(process.argv[2]||'frontend/.impeccable/review/account-a-motion-20261204/after/2026-12-04T16-14-24-093Z');
const names=process.argv.slice(3).length?process.argv.slice(3):['flow-a','flow-b','reduced'];
function requestedTimes(name,chapters,duration){
  const at=text=>chapters.find(c=>c.label===text)?.videoSeconds;
  if(name==='flow-a'){
    const p=at('Garage to Profile'),d=at('Selected order to detail'),m=at('Orders to Messages'),c=at('Close to Garage');
    // Include a wide pre/post window: test chapters are approximately aligned
    // to the recorded video rather than exact presentation timestamps.
    return [(at('Original GLB drawn')||0)+.15,...[-.53,-.38,-.23,-.03,.27].map(x=>p+x),at('Profile to Orders')+.25,d+.16,m+.35,...[-.6,-.4,-.25,-.1,.1,.4].map(x=>c+x)];
  }
  if(name==='flow-b'){
    const start=at('Open then close while moving'),second=at('Second interruption ends at Profile');
    return [-.05,.05,.15,.25,.35,.45,.58,.73,.9,1.1,1.5,1.9].map(x=>start+x).concat([second-.1,second+.15,Math.min(duration-.1,second+.65)]);
  }
  const start=at('Reduced motion Garage to Profile')||.7;
  return [start-.07,start+.04,start+.1,start+.25,start+.5,start+.8,start+1,start+1.3,duration-.12];
}
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  for(const name of names){
    const file=join(input,`${name}.webm`),meta=JSON.parse(await readFile(join(input,`${name}.json`),'utf8')),out=join(input,'decoded',name);
    await mkdir(out,{recursive:true});
    const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    await context.route('**/*',route=>route.abort());
    const page=await context.newPage();
    try{
      await page.setContent('<!doctype html><html><body style="margin:0;background:black"><video muted preload="auto" playsinline></video><canvas></canvas></body></html>');
      const base64=(await readFile(file)).toString('base64');
      const info=await page.evaluate(async b64=>{
        const video=document.querySelector('video');video.src='data:video/webm;base64,'+b64;
        const event=(name,action)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(name+' timed out')),15000);video.addEventListener(name,()=>{clearTimeout(timer);resolve();},{once:true});action?.();});
        await event('loadeddata',()=>video.load());
        if(!Number.isFinite(video.duration))await event('seeked',()=>{video.currentTime=1e9;});
        video.pause();
        if(!Number.isFinite(video.duration))throw Error('Recorded video has no finite duration after end seek');
        return {duration:video.duration,width:video.videoWidth,height:video.videoHeight};
      },base64);
      const times=[...new Set(requestedTimes(name,meta.chapters||[],info.duration).filter(Number.isFinite).map(t=>Math.max(.001,Math.min(info.duration-.02,t)).toFixed(3)))].map(Number).sort((a,b)=>a-b);
      const frames=[];
      for(let index=0;index<times.length;index++){
        const requested=times[index];
        const value=await page.evaluate(async target=>{
          const video=document.querySelector('video'),canvas=document.querySelector('canvas');
          if(Math.abs(video.currentTime-target)>.0001)await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Seek timed out')),12000);video.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});video.currentTime=target;});
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          canvas.width=video.videoWidth;canvas.height=video.videoHeight;const ctx=canvas.getContext('2d');ctx.drawImage(video,0,0);
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let lit=0;for(let i=0;i<pixels.length;i+=16)if(pixels[i]+pixels[i+1]+pixels[i+2]>90)lit++;
          return {currentTime:video.currentTime,litFraction:lit/(pixels.length/16),png:canvas.toDataURL('image/png')};
        },requested);
        if(value.litFraction<.001)throw Error(`Blank decode at ${name} ${requested}`);
        const frameName=`frame-${String(index).padStart(2,'0')}-${requested.toFixed(3)}s.png`;
        await writeFile(join(out,frameName),Buffer.from(value.png.split(',')[1],'base64'));
        frames.push({index,requestedSeconds:requested,mediaCurrentTime:value.currentTime,litFraction:value.litFraction,file:frameName,png:value.png});
      }
      const strip=await page.evaluate(async({frames,name,width,height})=>{
        const w=480,h=Math.round(height*w/width),caption=26,cols=3,rows=Math.ceil(frames.length/cols),canvas=document.createElement('canvas');canvas.width=w*cols;canvas.height=(h+caption)*rows;const ctx=canvas.getContext('2d');ctx.fillStyle='#020617';ctx.fillRect(0,0,canvas.width,canvas.height);
        for(let i=0;i<frames.length;i++){const image=new Image();image.src=frames[i].png;await image.decode();const x=(i%cols)*w,y=Math.floor(i/cols)*(h+caption);ctx.drawImage(image,x,y,w,h);ctx.fillStyle='#f3f6ff';ctx.font='13px Arial';ctx.fillText(`${name} · recorded video ${frames[i].requestedSeconds.toFixed(3)} s`,x+10,y+h+18);}
        return canvas.toDataURL('image/png');
      },{frames,name,width:info.width,height:info.height});
      await writeFile(join(out,'filmstrip.png'),Buffer.from(strip.split(',')[1],'base64'));
      const report={sourceVideo:file,sourceReport:join(input,`${name}.json`),...info,chapters:meta.chapters,frames:frames.map(({png,...f})=>f),limitations:['Decoded original recorded WebM; no app animation seeking, time scaling or new rendering.','Timestamps are recorded-media seek targets; browser video decoding and recording cadence can repeat a frame.','Chapter labels originate from the test wall clock and are approximately aligned to video creation.','This is visual sampling, not an FPS, performance or exact first-paint measurement.']};
      await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
      console.log(`${name}: ${frames.length} decoded frames, ${info.width}x${info.height}, duration ${info.duration.toFixed(3)}s -> ${out}`);
    }finally{await context.close();}
  }
}finally{await browser?.close();}
