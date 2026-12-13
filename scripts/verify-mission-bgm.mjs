import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/'&&!/^\/assets\/[a-z0-9_.-]+$/i.test(path)){res.writeHead(404).end();return}
  const file=path==='/'?'index.html':path.slice(1);
  const type={html:'text/html; charset=utf-8',mp3:'audio/mpeg',jpg:'image/jpeg',webp:'image/webp',js:'text/javascript; charset=utf-8',svg:'image/svg+xml'}[file.split('.').at(-1)]||'application/octet-stream';
  try{const data=await readFile(new URL('../'+file,import.meta.url));res.writeHead(200,{'Content-Type':type}).end(data)}
  catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  for(const width of [390,1280]){
    const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));page.on('dialog',dialog=>dialog.accept());
    await page.addInitScript(()=>{
      const play=HTMLMediaElement.prototype.play;
      window.bgmCalls=[];window.bgmMedia=[];
      HTMLMediaElement.prototype.play=function(){
        window.bgmCalls.push({src:this.src,gesture:navigator.userActivation.isActive});
        window.bgmMedia.push(this);
        return play.call(this);
      };
    });
    const action=(name,extra='')=>page.locator('button[data-action="'+name+'"]'+extra);
    const nav=name=>page.locator('nav button[data-action="'+name+'"]:visible').first();
    let plays=0;
    const stopped=()=>page.evaluate(()=>!window.bgmMedia.length||window.bgmMedia.at(-1).paused);
    const unchanged=async()=>assert.equal(await page.evaluate(()=>bgmCalls.length),plays);
    const silent=async()=>{await unchanged();assert.equal(await stopped(),true)};
    const started=async()=>{
      plays++;
      await page.waitForFunction(n=>window.bgmCalls.length===n&&window.bgmMedia.at(-1).currentTime>0,plays,{timeout:5000});
      const m=await page.evaluate(()=>({call:bgmCalls.at(-1),volume:bgmMedia.at(-1).volume,paused:bgmMedia.at(-1).paused,loop:bgmMedia.at(-1).loop}));
      assert.match(m.call.src,/\/assets\/bgm-mission-start\.mp3$/);
      assert.equal(m.call.gesture,true);assert.equal(m.volume,0.3);assert.equal(m.paused,false);assert.equal(m.loop,false);await unchanged();
    };
    const select=async(event,id,group)=>{
      await nav('mission').click();
      await page.locator('.mission-card[data-event="'+event+'"]').click();
      if(group)await page.locator('.genre-card[data-group="'+group+'"]').click();
      await action('brief-open','[data-stage="'+id+'"]').click();
      await silent();
      await action('event-start','[data-stage="'+id+'"]').click();
      await started();
    };
    await page.addInitScript(()=>localStorage.setItem('betsuhan-v1-prefs',JSON.stringify({duration:3,bgmVolume:0.3})));
    await page.goto(base);await silent();
    assert.equal(await nav('settings').count(),0);
    for(const kind of ['instant','layout','cipher','change']){
      await select('memory','memory-'+kind+'-20',kind);
      await action('observe').click();
      await page.waitForFunction(()=>document.querySelector('#app').dataset.page==='stage');
      await unchanged();
      if(kind==='change'){
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
        await silent();
        await action('restart-new').click();await started();
      }
      await action('leave').click();await silent();
    }
    await select('weekday','0');
    for(let i=0;i<5;i++){
      const day=await page.evaluate(()=>wdCalc(wd.dates[wd.answers.length]).answer);
      await action('wd-answer','[data-value="'+day+'"]').click();
      await unchanged();
    }
    await silent();
    await action('dossier').click();await silent();
    await action('event-start','[data-event="weekday"][data-stage="1"]').click();await started();
    await action('wd-leave').click();await silent();
    await select('iq','0');
    for(let i=0;i<5;i++){
      const ix=await page.evaluate(()=>{const q=iq.questions[iq.answers.length];return q.options.findIndex(x=>x!==q.answer)});
      await action('iq-answer').nth(ix).click();await unchanged();
    }
    await silent();
    await action('event-start','[data-event="iq"][data-stage="0"]').click();await started();
    await action('iq-leave').click();await silent();
    await nav('home').click();
    await action('event-start','[data-event="iq"][data-stage="0"]').click();await started();
    await action('iq-leave').click();await silent();
    await nav('home').click();
    await action('enter','[data-page="training"]').click();await silent();
    await action('train','[data-kind="layout"]').click();await started();
    await action('leave').click();await silent();
    await action('enter','[data-page="exam-menu"]').click();await silent();
    await action('exam-start').click();await started();
    await action('leave').click();await silent();
    for(const id of ['reception','radio','mental']){await select(id,'0');await action('field-leave').click();await silent()}
    assert.deepEqual(errors,[]);
    console.log(width+'px: '+plays+' real plays; all mission starts, memory interruption/restart, weekday next, IQ retry/resume, free, exam, volume and stops');
    await page.close();
  }
}finally{await browser?.close();server.close()}
