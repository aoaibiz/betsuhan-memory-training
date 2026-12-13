import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(path!=='/'&&!/^\/assets\/[a-z0-9_.-]+$/i.test(path)){res.writeHead(404).end();return}
    const file=path==='/'?'index.html':path.slice(1);
    const type={html:'text/html; charset=utf-8',jpg:'image/jpeg',js:'text/javascript; charset=utf-8',svg:'image/svg+xml',mp3:'audio/mpeg',png:'image/png',webp:'image/webp'}[file.split('.').at(-1)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type}).end(await readFile(new URL('../'+file,import.meta.url)));
  } catch { if(!res.headersSent)res.writeHead(404);res.end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  const action=(page,a)=>page.locator('button[data-action="'+a+'"]');
  const root=page=>page.locator('main');
  const report=page=>action(page,'dossier').click();
  const expectOutcome=async(page,word)=>{
    const result=await root(page).innerText();
    assert.ok(result.includes(word),result.slice(0,500));
    assert.ok(!(word==='失敗'&&result.includes('合格')),'Failed result shows a passing verdict');
  };
  const bounds=async(page)=>{
    const {horizontal,warning}=await page.evaluate(()=>({horizontal:document.documentElement.scrollWidth>innerWidth,warning:[...document.querySelectorAll('main button')].filter(b=>b.textContent.includes('再挑戦')&&b.getBoundingClientRect().height<44).length}));
    assert.equal(horizontal,false,'horizontal overflow');assert.equal(warning,0,'small retry control');
  };
  const stageTreatment=async(page,ids)=>{
    const R=await page.locator('main .stage').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.dataset.stage,{label:n.innerText,disabled:n.disabled,next:n.classList.contains('is-next'),bg:getComputedStyle(n).backgroundColor}])));
    const [passed,next,locked]=ids.map(id=>R[id]);
    assert.match(passed.label,/✓ 合格/);assert.equal(passed.disabled,false);assert.equal(passed.bg,'rgb(30, 48, 46)');assert.equal(passed.next,false);
    assert.match(next.label,/(次の挑戦|再挑戦) →/);assert.equal(next.disabled,false);assert.equal(next.bg,'rgb(44, 42, 34)');assert.equal(next.next,true);
    assert.match(locked.label,/未解放/);assert.equal(locked.disabled,true);assert.equal(locked.bg,'rgb(23, 29, 38)');assert.equal(locked.next,false);
    assert.equal(Object.values(R).filter(x=>x.next).length,1);
    await bounds(page);
  };
  const start=async(page,event,id)=>{
    if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
    await page.locator('.command-entry[data-action=mission]').click();
    assert.deepEqual(await page.locator('.mission-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.event)),['memory','weekday','iq','reception','radio','mental'],'Add browser freshness/entry coverage before introducing another card');
    assert.equal(await action(page,'brief-open').count(),0);
    await page.locator('.mission-card img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
    await bounds(page);
    await page.locator('.mission-card[data-event="'+event+'"]').click();
    if(event==='memory'){
      assert.equal(await page.locator('.genre-card').count(),4);
      assert.equal(await action(page,'brief-open').count(),0);
      await page.locator('.genre-card[data-group="'+id.split('-')[1]+'"]').click();
      assert.equal(await page.locator('.ranked-stages [data-action=brief-open]').count(),5);
      assert.equal(await page.locator('.memory-practice [data-action=brief-open]').count(),0);
    } else assert.equal(await action(page,'brief-open').count(),5);
    await bounds(page);
    await page.locator('button[data-action="brief-open"][data-event="'+event+'"][data-stage="'+id+'"]').click();
    await page.locator('button[data-action="event-start"][data-event="'+event+'"][data-stage="'+id+'"]').click();
  };
  const memoryBoard=async page=>{
    await action(page,'observe').click();
    await page.locator('#count').waitFor();
    await page.clock.runFor(3550);
    const props=page.locator('[data-board=live] .prop');
    await props.first().waitFor();
    return await props.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')).join('|'));
  };
  const failMemory=async page=>{
    await page.clock.runFor(21100);
    await page.locator('#phSeal').click();
    while(await action(page,'skip').count())await action(page,'skip').click();
    await expectOutcome(page,'失敗');
  };
  const passMemory=async page=>{
    await page.clock.runFor(21100);
    await page.locator('#phSeal').click();
    const questions=await page.evaluate(()=>state.round.questions);
    for(const q of questions){
      if(q.type==='input')await page.locator('#answer').fill(String(q.answer).replace(':',''));
      else for(const a of Array.isArray(q.answer)?q.answer:[q.answer]){
        const choices=action(page,'choose');
        const optionIndex=q.options.indexOf(a);
        assert.ok(optionIndex>=0);
        assert.equal(await choices.nth(optionIndex).getAttribute('data-value'),a);
        assert.equal((await choices.nth(optionIndex).locator('span.readable-copy').innerText()).replace(/\s/g,''),String(a).replace(/\s/g,''));
        await choices.nth(optionIndex).click();
      }
      await action(page,'answer').click();
    }
    await expectOutcome(page,'合格');
  };
  const weekday=async(page,pass)=>{
    const dates=[];
    for(let i=0;i<5;i++){
      const value=await page.locator('.wd-date').innerText();
      dates.push(value);
      const [answer,count]=await page.evaluate(()=>{const q=wd.dates[wd.answers.length];return [wdCorrectIndex(q),q.options.length]});
      await page.locator('button[data-action="wd-answer"][data-value="'+(pass||i>0?answer:(answer+1)%count)+'"]').click();
    }
    return dates;
  };
  const runIQ=async(page,pass,level)=>{
    if(level!==undefined)assert.match(await page.locator('#h-play').innerText(),new RegExp(['初級','中級','上級','特級','最上級'][level]));
    const prompts=[];
    for(let i=0;i<5;i++){
      const prompt=await page.locator('.iq-prompt').innerText();
      prompts.push(prompt);
      const answer=await page.evaluate(()=>iq.questions[iq.answers.length].answer);
      const opts=action(page,'iq-answer');
      assert.equal(await opts.count(),4);
      const target=pass||i>0?opts.filter({hasText:new RegExp('^'+answer+'$')}):opts.filter({hasNotText:new RegExp('^'+answer+'$')}).first();
      await target.click();
    }
    await expectOutcome(page,pass?'合格':'失敗');
    assert.equal(await page.locator('.iq-explain').count(),5);
    await bounds(page);
    return prompts;
  };
  for(const width of [320,390,430,1280]){
    const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.clock.install();
    await page.goto(base);
    await start(page,'memory','memory-instant-10');
    const board1=await memoryBoard(page);
    await failMemory(page);
    await bounds(page);
    await report(page);
    await expectOutcome(page,'失敗');
    assert.equal(await page.getByRole('button',{name:'この問題を復習する'}).count(),0);
    assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),0);
    await page.getByRole('button',{name:'証拠盤面を見返す'}).click();
    assert.equal(await page.locator('[data-board=review]').count(),1);
    await page.getByRole('button',{name:'再挑戦（新しい問題）'}).click();
    const board2=await memoryBoard(page);
    assert.notEqual(board2,board1);
    await page.evaluate(()=>dispatchEvent(new Event('blur')));
    assert.equal(await action(page,'observe').count(),0);
    assert.equal(await page.locator('[data-board=live]').count(),0);
    await action(page,'restart-new').click();
    const board3=await memoryBoard(page);
    assert.notEqual(board3,board1);assert.notEqual(board3,board2);
    await page.reload();
    await start(page,'memory','memory-instant-10');
    const board4=await memoryBoard(page);
    assert.ok(![board1,board2,board3].includes(board4));
    await passMemory(page);
    await report(page);await expectOutcome(page,'合格');await bounds(page);
    assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),1);
    const memNext=page.getByRole('button',{name:'次のステージへ',exact:true});
    assert.equal(await memNext.getAttribute('data-stage'),'memory-instant-5');
    await page.getByRole('button',{name:'難易度選択へ'}).click();

    assert.match(await page.locator('[data-stage="memory-instant-10"]').innerText(),/合格/);
    assert.equal(await page.locator('[data-stage="memory-instant-5"]').isEnabled(),true);
    assert.equal(await page.locator('[data-stage="memory-instant-2"]').isDisabled(),true);
    assert.equal(await page.locator('.ranked-stages .stage.is-next').getAttribute('data-stage'),'memory-instant-5');
    assert.equal(await page.locator('[data-stage="memory-instant-20"]').count(),0);
    await page.getByRole('button',{name:'ジャンル選択へ'}).click();
    assert.equal(await page.locator('.genre-card').count(),4);
    await page.getByRole('button',{name:'任務一覧へ'}).click();
    assert.deepEqual(await page.locator('.mission-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.event)),['memory','weekday','iq','reception','radio','mental'],'Add browser freshness/entry coverage before introducing another card');
    if(process.env.SCREENSHOT_DIR) await page.screenshot({path:process.env.SCREENSHOT_DIR+'/missions-'+width+'.png',fullPage:true});
    await page.reload();
    await start(page,'weekday','0');
    const fails=await weekday(page,false);
    await expectOutcome(page,'失敗');await report(page);await expectOutcome(page,'失敗');await bounds(page);
    assert.equal(await page.getByRole('button',{name:'この問題を復習する'}).count(),0);
    await page.getByRole('button',{name:'再挑戦（新しい問題）'}).click();
    const passes=await weekday(page,true);
    assert.equal(new Set([...fails,...passes]).size,10,'Previous dates reappeared');
    await expectOutcome(page,'合格');await report(page);await expectOutcome(page,'合格');await bounds(page);
    assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),1);
    await page.getByRole('button',{name:'難易度選択へ'}).click();
    assert.match(await page.locator('main [data-stage="0"]').innerText(),/合格/);
    assert.equal(await page.locator('main [data-stage="1"]').isEnabled(),true);
    assert.equal(await page.locator('main [data-stage="2"]').isDisabled(),true);
    await stageTreatment(page,['0','1','2']);
    await page.reload();await start(page,'weekday','0');
    const reloaded=await weekday(page,false);
    assert.equal(new Set([...fails,...passes,...reloaded]).size,15,'Weekday dates repeated across reload');
    await page.reload();
    await start(page,'iq','0');
    const iq1=await runIQ(page,false,0);
    assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),0);
    await page.getByRole('button',{name:'再挑戦（新しい問題）'}).click();
    const iq2=await runIQ(page,true,0);
    assert.equal(new Set([...iq1,...iq2]).size,10);
    await page.getByRole('button',{name:'難易度選択へ'}).click();
    assert.match(await page.locator('main [data-stage="0"]').innerText(),/合格/);
    assert.equal(await page.locator('main [data-stage="1"]').isEnabled(),true);
    assert.equal(await page.locator('main [data-stage="2"]').isDisabled(),true);
    await stageTreatment(page,['0','1','2']);
    await page.reload();
    await start(page,'iq','0');
    const iq3=await runIQ(page,true,0);
    assert.equal(new Set([...iq1,...iq2,...iq3]).size,15);
    await page.getByRole('button',{name:'次のステージへ',exact:true}).click();
    await runIQ(page,true,1);
    await page.getByRole('button',{name:'次のステージへ',exact:true}).click();
    await runIQ(page,true,2);
    await page.getByRole('button',{name:'次のステージへ',exact:true}).click();
    const advanced=await runIQ(page,false,3);
    await page.getByRole('button',{name:'再挑戦（新しい問題）',exact:true}).click();
    const fresh=await runIQ(page,true,3);
    assert.equal(new Set([...advanced,...fresh]).size,10);
    await page.getByRole('button',{name:'次のステージへ',exact:true}).click();
    await runIQ(page,true,4);
    assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),0);
    assert.deepEqual(errors,[]);
    console.log(width+': mission cards and images, genres, progression, pass/fail and retry after reload (all three missions), layout and JS');
    await page.close();
  }
} finally {await browser?.close();server.close();}
