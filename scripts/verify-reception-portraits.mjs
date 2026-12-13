import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {generateReception} from '../assets/mission-reception.js';

const all=new Set();
for(const level of [1,2,3]){
 let previous=[];
 for(let i=0;i<1000;i++){
  const round=generateReception(level,{excludePortraits:previous});
  assert.equal(new Set(round.portraitIds).size,5);
  assert.ok(round.portraitIds.every(id=>!previous.includes(id)));
  const availableFaces=new Set(round.cards.map(x=>x.face));
  const referencedFaces=round.questions.flatMap(q=>q.face?[q.face]:Object.values(q.faceOptions??{}));
  assert(referencedFaces.every(face=>availableFaces.has(face)));
  for(const q of round.questions.filter(q=>q.faceOptions)){
   assert.equal(new Set(Object.values(q.faceOptions)).size,q.options.length);
   assert.deepEqual(new Set(Object.keys(q.faceOptions)),new Set(q.options));
  }
  assert.equal(round.questions.length,5);
  for(const q of round.questions)assert.equal(q.options.filter(x=>x===q.answer).length,1);
  round.cards.forEach(x=>all.add(x.face));
  previous=round.portraitIds;
 }
}
assert.equal(all.size,12);
assert.equal(generateReception(1,{excludePortraits:Array.from({length:8},(_,i)=>i)}),null);
for(const file of all){
 const bytes=await readFile(new URL('../'+file,import.meta.url));
 assert.equal(bytes.toString('ascii',8,12),'WEBP');
 assert.ok(bytes.length<35000);
}

const root='/betsuhan-memory-training/';
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',webp:'image/webp',svg:'image/svg+xml',mp3:'audio/mpeg',jpg:'image/jpeg',png:'image/png'};
const server=createServer(async(req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname;
 if(!route.startsWith(root)){res.writeHead(404).end();return}
 const file=route.slice(root.length)||'index.html';
 if(!/^(?:index\.html|assets\/[\w.-]+)$/.test(file)){res.writeHead(404).end();return}
 try{res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]||'application/octet-stream'}).end(await readFile(new URL('../'+file,import.meta.url)))}
 catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+root;
const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
try{
 for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')){
  const executablePath=engine==='chromium'?process.env.CHROME_EXECUTABLE:undefined;
  const browser=await engines[engine].launch({headless:true,...(executablePath?{executablePath}:{})});
  try{
   for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await page.clock.install();
    await page.goto(base);
    const btn=(a)=>page.locator('button[data-action='+a+']');
    const portrait=page.locator('.field-face');
    const go=async(level=0)=>{
     if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
     await page.locator('.command-entry[data-action=mission]').click();
     await page.locator('.mission-card[data-event=reception]').click();
     await page.locator('button[data-action=brief-open][data-stage="'+level+'"]').click();
     await page.locator('button[data-action=event-start][data-stage="'+level+'"]').click();
    };
    const record=()=>page.evaluate(()=>localStorage.getItem(fieldKey('reception','records')));
    const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(fieldKey('reception','history'))||'[]'));
    const capture=async()=>{
     await btn('field-show').click();
     const faces=[];
     const cadence=await page.evaluate(()=>[4500,3300,2500][fieldRound.level]);
     for(let i=0;i<5;i++){
      await portrait.waitFor();
      await page.waitForFunction(i=>document.querySelector('.qcount')?.textContent==='招待客 '+(i+1)+' / 5',i);
      faces.push(await portrait.evaluate(async el=>{await el.decode();if(el.naturalWidth!==320||el.naturalHeight!==320)throw Error('bad portrait');return el.getAttribute('src')}));
      if(i===0&&process.env.SCREENSHOT_DIR) await page.screenshot({path:process.env.SCREENSHOT_DIR+'/'+engine+'-'+width+'.png'});
      await page.clock.runFor(cadence+5);
     }
     const copy=await page.locator('main').innerText();
     assert.match(copy,/同じ図形は？/); assert.doesNotMatch(copy,/採点されません/);
     assert.equal(await btn('field-distractor').count(),4);
     assert.equal(await portrait.count(),0);
     const before=await record();
     const target=copy.match(/目印「([^」]+)」/)?.[1];
     assert.ok(target);
     const wrong=btn('field-distractor').filter({hasNotText:target}).first();
     await wrong.click();
     await page.locator('.iq-prompt').waitFor();
     assert.equal(await record(),before,'figure selection never saves a score');
     assert.equal(await page.evaluate(()=>fieldRound.answers.length),0);
     assert.equal(faces.length,new Set(faces).size);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
     return faces;
    };
    const solve=async failing=>{
     for(let i=0;i<5;i++){
      const q=await page.evaluate(i=>fieldRound.pack.questions[i],i);
      if(q.face)assert.equal(await portrait.getAttribute('src'),q.face);
      else if(q.faceOptions){const actual=await page.locator('.field-face-options img').evaluateAll(a=>a.map(i=>i.getAttribute('src')));assert.deepEqual(actual,q.options.map(v=>q.faceOptions[v]));}
      else assert.equal(await portrait.count(),0);
      const choice=failing&&i===0?q.options.find(x=>x!==q.answer):q.answer;
      await btn('field-answer').nth(q.options.indexOf(choice)).click();
     }
     await page.locator('.verdict').waitFor();
     assert.match(await page.locator('.verdict').innerText(),failing?/失敗/:/合格/);
    };
    await page.waitForFunction(()=>!!window.BetsuhanMissionContent);
    await page.evaluate(()=>{
     localStorage.setItem(fieldKey('reception','history'),JSON.stringify(['evidence:old-illustration-round']));
     localStorage.setItem(fieldKey('reception','records'),JSON.stringify({0:{best:4,last:4,cleared:false,at:1}}));
    });
    await go();
    const a=await capture();await solve(true);
    await page.getByRole('button',{name:'再挑戦（新しい問題）',exact:true}).click();
    const b=await capture();assert.ok(a.every(x=>!b.includes(x)));
    await page.reload();await go();
    const c=await capture();assert.ok(b.every(x=>!c.includes(x)));await solve(false);
    await page.getByRole('button',{name:'次のステージへ',exact:true}).click();
    const d=await capture();assert.ok(c.every(x=>!d.includes(x)));
    const seen=await history();
    assert.equal(seen.filter(x=>x.startsWith('last-portrait:')).length,5);
    assert.equal(seen.filter(x=>x.startsWith('evidence:')).length,5);
    assert.ok(seen.includes('evidence:old-illustration-round'));
    const before=await record();
    assert.deepEqual(errors,[]);
    await page.close();
    // Use a fresh browser context: warmed WebKit image cache can avoid an abort route.
    const fault=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    let delivered=0;
    await fault.route('**/assets/reception-portrait-*.webp',route=>{delivered++;return route.abort()});
    await fault.goto(base);
    await fault.waitForFunction(()=>!!window.BetsuhanMissionContent);
    await fault.evaluate(v=>localStorage.setItem(fieldKey('reception','records'),v),before);
    if(await fault.locator('#app').getAttribute('data-page')!=='home')await fault.locator('nav button[data-action=home]:visible').first().click();
    await fault.locator('.command-entry[data-action=mission]').click();
    await fault.locator('.mission-card[data-event=reception]').click();
    await fault.locator('button[data-action=brief-open][data-stage="0"]').click();
    await fault.locator('button[data-action=event-start][data-stage="0"]').click();
    await fault.locator('button[data-action=field-show]').click();
    await fault.getByRole('heading',{name:'顔写真を読み込めませんでした'}).waitFor();
    assert.ok(delivered>0,'at least one WebP request was actually intercepted');
    assert.equal(await fault.locator('button[data-action=field-answer]').count(),0);
    assert.equal(await fault.evaluate(()=>localStorage.getItem(fieldKey('reception','records'))),before);
    await fault.close();
    console.log(engine+' '+width+': real portraits, disjoint retry/reload/next level, optional figure copy removed, failed loading never scored');
   }
  }finally{await browser.close()}
 }
}finally{server.close()}
