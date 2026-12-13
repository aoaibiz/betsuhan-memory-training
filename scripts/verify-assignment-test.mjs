import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const pw=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',mp3:'audio/mpeg'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/'&&!/^\/assets\/(?:radio-voice\/)?[a-z0-9_.-]+$/i.test(path))return res.writeHead(404).end();
  const file=path==='/'?'index.html':path.slice(1);
  try{const buf=await readFile(new URL('../'+file,import.meta.url));res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]||'application/octet-stream'}).end(buf)}
  catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
try{
 for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')){
  const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  try{
   for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const acceptDialog=d=>d.accept();page.on('dialog',acceptDialog);
    const epoch=new Date('2026-12-13T00:00:00Z');
    await page.clock.install({time:epoch});
    await page.clock.pauseAt(new Date(+epoch+1000));
    await page.addInitScript(()=>{
      class Sound {
        constructor(){this.currentTime=0;this.state='running';this.destination={}}
        resume(){return Promise.resolve()}
        close(){return Promise.resolve()}
        decodeAudioData(buf,ok,fail){if(window.testFailAudio){const e=new Error('test clip decode failure');fail?.(e);return Promise.reject(e)}const b={duration:1,bytes:buf.byteLength};ok(b);return Promise.resolve(b)}
        createBufferSource(){return {connect(){},start(){window.testRadio.push(this)},stop(){}}}
      }
      window.testRadio=[];
      window.AudioContext=Sound;window.webkitAudioContext=Sound;
    });
    await page.goto(url);
    await page.waitForFunction(()=>!!window.BetsuhanMissionContent);
    const act=(a,s='')=>page.locator('button[data-action="'+a+'"]'+s);
    const app=page.locator('#app');
    const mode=async s=>app.evaluate((el,expected)=>el.dataset.page===expected,s);
    const checksum=()=>page.evaluate(()=>JSON.stringify([STORE,STAGE_KEY,WD_KEY,IQ_KEY,...FIELD_CONFIGS.map(c=>fieldKey(c.id,'records'))].map(k=>[k,localStorage.getItem(k)])));
    const go=async level=>{
      await act('exam-menu').click();
      await act('start-assignment-test','[data-level="'+level+'"]').click();
      await page.waitForFunction(()=>!!assignment);
      assert.equal(await page.evaluate(()=>assignment.sections.every(s=>s.questions.length===2&&new Set(s.questions.map(q=>q.family)).size===2)),true);
    };
    const fingerprint=()=>page.evaluate(()=>assignment.sections.map(s=>({
      id:s.id,combo:assignmentCombo(s.questions),
      evidence:s.id==='memory'?boardKey(s.pack):['reception','radio'].includes(s.id)?s.pack.signature:null,
      keys:s.questions.map(q=>q.noveltyKey??q.prompt??q.text)
    })));
    const assertFresh=(first,next,label)=>next.forEach((x,i)=>{
      const prior=first[i];assert.equal(x.id,prior.id);
      assert.notEqual(x.combo,prior.combo,label+' '+x.id+' family mix');
      if(x.evidence!==null){
        assert.ok(x.evidence,label+' '+x.id+' evidence identity');
        assert.notEqual(x.evidence,prior.evidence,label+' '+x.id+' evidence');
      }else assert.equal(x.keys.some(key=>prior.keys.includes(key)),false,label+' '+x.id+' question identity');
    });
    for(let level=0;level<5;level++){
      await go(level);const first=await fingerprint();
      assert.deepEqual(first.map(x=>x.id),['memory','weekday','iq','reception','radio','mental']);
      await act('assignment-leave').click();
      await act('start-assignment-test','[data-level="'+level+'"]').click();
      const second=await fingerprint();
      assertFresh(first,second,'retry level '+level);
      await act('assignment-leave').click();await act('home',':visible').first().click();
    }
    const before=await checksum();
    const target=width===390?0:4;
    await go(target);const beforeReload=await fingerprint();
    await page.reload();await page.waitForFunction(()=>!!window.BetsuhanMissionContent);
    await go(target);const afterReload=await fingerprint();
    assertFresh(beforeReload,afterReload,'reload level '+target);
    await act('observe').click();
    await page.locator('#count').waitFor();
    const seal=act('unseal');
    for(let step=0;step<100&&!(await seal.isVisible());step++)await page.clock.runFor(250);
    assert.equal(await seal.isVisible(),true,'all boards should expire and the seal should appear');
    await seal.click();
    for(let i=0;i<2;i++){
      const q=await page.evaluate(()=>state.round.questions[state.index]);
      if(q.type==='input')await page.locator('#answer').fill(q.answer.replace(':',''));
      else for(const val of Array.isArray(q.answer)?q.answer:[q.answer])await act('choose').getByText(val,{exact:true}).click();
      await act('answer').click();
    }
    for(const file of ['weekday','iq']){
      assert.equal(await mode('assignment-next'),true);
      await act('assignment-next').click();
      for(let i=0;i<2;i++){
        const q=await page.evaluate(()=>assignment.sections[assignment.step].questions[assignment.answers.length]);
        await act('assignment-answer').nth(q.options.indexOf(q.answer)).click();
      }
    }
    for(const file of ['reception','radio','mental']){
      await act('assignment-next').click();
      if(file==='reception'){
        await act('field-show').click();
        await page.locator('.field-face').first().waitFor();
        for(let i=0;i<5;i++)await page.clock.runFor((target===0?4500:4700)+80);
        await act('field-distractor').first().click();
      }else if(file==='radio'){
        await act('field-show').click();
        const clipCount=await page.evaluate(()=>window.BetsuhanMissionContent.radioClips(fieldRound.pack.transcript).length);
        await page.waitForFunction(n=>window.testRadio.length===n,clipCount);
        assert.equal(await page.evaluate(()=>testRadio.every(x=>x.buffer.bytes>1500)),true);
        await page.evaluate(()=>testRadio.at(-1).onended());
      }
      for(let i=0;i<2;i++){
        const q=await page.evaluate(()=>fieldRound.pack.questions[fieldRound.answers.length]);
        if(q.numberInput){await page.locator('#field-amount').fill(String(q.answer));await page.locator('[data-field-number] button').click()}
        else await act('field-answer').nth(q.options.indexOf(String(q.answer))).click();
      }
    }
    assert.equal(await mode('assignment-result'),true);
    assert.match(await page.locator('.verdict').innerText(),/12 \/ 12/);
    assert.equal(await page.locator('details summary').count(),6);
    assert.equal(await checksum(),before,'individual scores must not be written by the assignment test');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('betsuhan-assignment-scores-v1')).length),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if(width===390){
      await act('start-assignment-test').click();
      const scores=await page.evaluate(()=>localStorage.getItem('betsuhan-assignment-scores-v1'));
      // Earlier files are stood in here: the completed 12/12 path above already drives every screen.
      await page.evaluate(()=>{
        for(const id of ['memory','weekday','iq','reception']){
          assignmentCompleteFile(id,[{ok:true},{ok:false}]);
          assignmentNext();
        }
        window.testFailAudio=true;
      });
      await act('field-show').click();
      await page.getByRole('heading',{name:'日本語の音声を再生できませんでした'}).waitFor();
      const cancel=page.waitForEvent('dialog').then(async d=>{assert.match(d.message(),/最初から/);await d.dismiss()});
      // Use a one-shot override instead of the general auto-accept handler.
      page.off('dialog',acceptDialog);
      await Promise.all([cancel,page.getByRole('button',{name:'配属テストを最初からやり直す'}).click()]);
      assert.equal(await page.evaluate(()=>assignment.rounds.length),4);
      assert.equal(await page.evaluate(()=>localStorage.getItem('betsuhan-assignment-scores-v1')),scores);
      assert.equal(await checksum(),before);
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS combined 6×2, all ranks, real UI navigation, retry after reload, separate scores',engine,width);
   }
  }finally{await browser.close()}
 }
}finally{await new Promise(resolve=>server.close(resolve))}
