
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.BROWSER==='webkit'?webkit:chromium;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path!=='/'&&!/^\/assets\/(?:radio-voice\/)?[a-z0-9_.-]+$/i.test(path)){res.writeHead(404).end();return}
 const file=path==='/'?'index.html':path.slice(1);
 const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml',mp3:'audio/mpeg',jpg:'image/jpeg',webp:'image/webp',png:'image/png'};
 try{const data=await readFile(new URL('../'+file,import.meta.url));res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]||'application/octet-stream'}).end(data)}
 catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await engine.launch({headless:true,...(engine===chromium&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
 const widths=process.env.WIDTHS?process.env.WIDTHS.split(',').map(Number):[320,390,430,1280];
 for(const width of widths){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.clock.install();
  await page.addInitScript(()=>{
   // Web Audio stand-in: the mp3 parts are really fetched from the server, decoding/playing is recorded.
   window.radioMock={sources:[],contexts:0,closed:0,speak:0};
   class Ctx{constructor(){radioMock.contexts++;this.currentTime=0;this.state='running';this.destination={}}
    resume(){return Promise.resolve()}close(){radioMock.closed++;return Promise.resolve()}
    decodeAudioData(data,ok){const b={duration:1,bytes:data.byteLength};ok(b);return Promise.resolve(b)}
    createBufferSource(){return {connect(){},start(t){this.when=t;radioMock.sources.push(this)},stop(){this.stopped=true}}}}
   window.AudioContext=Ctx;window.webkitAudioContext=Ctx;
   if(window.speechSynthesis)window.speechSynthesis.speak=()=>{radioMock.speak++};
  });
  const action=(a,s='')=>page.locator('button[data-action="'+a+'"]'+s);
  const go=async(id,n=0)=>{
   if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
   await page.locator('.command-entry[data-action=mission]').click();
   await page.locator('.mission-card[data-event="'+id+'"]').click();
   await action('brief-open','[data-stage="'+n+'"]').click();
   await action('event-start','[data-stage="'+n+'"]').click();
   await page.locator('#app[data-page=field-play]').waitFor();
  };
  const prepare=async(id,level=0)=>{
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(id==='reception'){
    await action('field-show').click();
    await page.locator('.field-face').waitFor();
    for(let i=1;i<=5;i++){
     assert.match(await page.locator('.qcount').innerText(),new RegExp('招待客 '+i+' / 5'));
     await page.locator('.field-face').evaluate(i=>i.decode());
     await page.clock.runFor([4505,3305,2505,3805,4705][level]);
    }
    assert.equal(await page.locator('.field-face').count(),0);
    await action('field-distractor').first().click();
   }
   if(id==='radio'){
    const want=await page.evaluate(()=>{radioMock.sources=[];return window.BetsuhanMissionContent.radioClips(fieldRound.pack.transcript).length});
    await action('field-show').click();
    await page.waitForFunction(n=>radioMock.sources.length===n,want);
    const mock=await page.evaluate(()=>({bytes:radioMock.sources.every(s=>s.buffer.bytes>1500),hidden:!document.body.textContent.includes(fieldRound.pack.transcript.split('\n')[1]),speak:radioMock.speak,changes:/変更/.test(fieldRound.pack.transcript)}));
    assert.equal(mock.bytes,true);assert.equal(mock.hidden,true);assert.equal(mock.speak,0);assert.equal(mock.changes,true);
    assert.equal(await action('field-answer').count(),0);
    await page.evaluate(()=>radioMock.sources.at(-1).onended());
   }
   await page.locator('.iq-prompt').waitFor();
  };
  const identity=id=>page.evaluate(id=>id==='mental'?fieldRound.pack.questions.map(x=>x.prompt):[fieldRound.pack.signature],id);
  const composition=()=>page.evaluate(()=>fieldRound.pack.questions.map(q=>q.family).sort().join(","));
  const solve=async(ok,level)=>{
   for(let i=0;i<5;i++){
    const q=await page.evaluate(()=>fieldRound.pack.questions[fieldRound.answers.length]);
    if(q.numberInput){
     if(i===0||i===1){await page.locator('#field-amount').fill('abc');await page.locator('[data-field-number] button').click();assert.match(await page.locator('.field-input-error').innerText(),/数字/)}
     await page.locator('#field-amount').fill(ok||i?String(q.answer):String(Number(q.answer)+1));
     await page.locator('[data-field-number] button').click();
    } else {
     const value=ok||i?q.answer:q.options.find(x=>x!==q.answer);
     await action('field-answer').nth(q.options.indexOf(value)).click();
    }
   }
   const text=await page.locator('.verdict').innerText();
   assert.match(text,ok?/合格/:/失敗/);
   assert.equal(await page.locator('.iq-explain').count(),5);
   assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),ok&&level<4?1:0);
  };
  await page.goto(base);
  await page.waitForFunction(()=>!!window.BetsuhanMissionContent);
  const legacy={'betsuhan-v2-stage-progress':{'memory-instant-20':{cleared:true,freshClear:true,best:100}},'betsuhan-v1-prefs':{duration:3,bgmVolume:.3}};
  await page.evaluate(d=>Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,JSON.stringify(v))),legacy);
  await page.reload();
  if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
  await page.locator('.command-entry[data-action=mission]').click();
  assert.deepEqual(await page.locator('.mission-card').evaluateAll(a=>a.map(x=>x.dataset.event)),['memory','weekday','iq','reception','radio','mental']);
  await page.locator('.mission-card img').evaluateAll(a=>Promise.all(a.map(i=>i.decode())));
  if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/field-missions-'+width+'.png',fullPage:true});
  for(const id of ['reception','radio','mental']){
   await go(id);await prepare(id);const a=await identity(id),familyA=await composition();
   await solve(false,0);
   await page.getByRole('button',{name:'再挑戦（新しい問題）',exact:true}).click();
   await prepare(id);const b=await identity(id),familyB=await composition();assert.equal(a.some(x=>b.includes(x)),false);assert.notEqual(familyA,familyB);
   await page.reload();await go(id);await prepare(id);
   const c=await identity(id);assert.equal(c.some(x=>a.includes(x)||b.includes(x)),false);assert.notEqual(familyB,await composition());
   await solve(true,0);
   await page.getByRole('button',{name:'難易度選択へ'}).click();
   assert.match(await action('brief-open','[data-stage="0"]').innerText(),/合格/);
   assert.equal(await action('brief-open','[data-stage="1"]').isEnabled(),true);
   assert.equal(await action('brief-open','[data-stage="2"]').isDisabled(),true);
   if(id==='mental'){
    await go(id,1);await solve(true,1);
    await action('event-start','[data-stage="2"]').click();
    await solve(true,2);
   }
  }
  for(const id of ['reception','radio','mental']){
   const key='betsuhan-field-v1-'+id+'-records';
   await page.evaluate(key=>{
    const records=JSON.parse(localStorage.getItem(key)||'{}');
    records[2]={cleared:true,best:5,last:5,at:100};
    localStorage.setItem(key,JSON.stringify(records));
   },key);
   await go(id,3);
   await prepare(id,3);
   const first=await identity(id);
   const faces=id==='reception'?await page.evaluate(()=>fieldRound.pack.portraitIds):[];
   await solve(false,3);
   await page.getByRole('button',{name:'難易度選択へ'}).click();
   assert.equal(await action('brief-open','[data-stage="4"]').isDisabled(),true);
   await go(id,3);
   await prepare(id,3);
   assert.equal((await identity(id)).some(x=>first.includes(x)),false);
   if(id==='reception')assert.equal((await page.evaluate(()=>fieldRound.pack.portraitIds)).some(x=>faces.includes(x)),false);
   await solve(true,3);
   await action('event-start','[data-stage="4"]').click();
   await prepare(id,4);await solve(true,4);
   await page.reload();
   const rec=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   assert.deepEqual(rec[2],{cleared:true,best:5,last:5,at:100});
   assert.equal(rec[3].cleared,true);assert.equal(rec[4].cleared,true);
  }
  await page.route('**/assets/radio-voice/**',r=>r.abort());
  await go('radio');await action('field-show').click();
  await page.getByText('この回は採点しません。').waitFor();
  assert.match(await page.locator('main').innerText(),/再生できません/);
  assert.equal(await action('field-answer').count(),0);
  await page.unroute('**/assets/radio-voice/**');
  await action('field-leave').click();await go('radio');
  await page.evaluate(()=>{radioMock.sources=[]});await action('field-show').click();
  await page.waitForFunction(()=>radioMock.sources.length>0&&typeof radioMock.sources.at(-1).onended==='function');
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
  assert.equal(await page.evaluate(()=>radioMock.sources.every(s=>s.stopped&&!s.onended)),true);
  assert.match(await page.locator('main').innerText(),/中断/);
  assert.equal(await action('field-answer').count(),0);
  const saved=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,JSON.parse(localStorage.getItem(k))])),Object.keys(legacy));
  assert.deepEqual(saved,legacy);
  assert.deepEqual(errors,[]);
  console.log(width+'px: 6 cards, new modes fresh retry/reload, 5/5 unlock, portrait/interlude, radio audio contract/error/cancel, numeric input, old records');
  await page.close();
 }
}finally{await browser?.close();server.close();server.closeAllConnections()}
