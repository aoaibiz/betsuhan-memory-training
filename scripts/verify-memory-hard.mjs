import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const local=new Map([['betsuhan-v1-scores',JSON.stringify({records:[{kind:'layout',duration:3,pct:80}],exams:[]})]]);
const storage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)};
const logic=html.slice(html.indexOf('const esc='),html.indexOf('/* FILE 02:'));
let entropy=984931,uu=0;
const random={getRandomValues:buf=>{entropy=(Math.imul(entropy,1664525)+1013904223)>>>0;buf[0]=entropy;return buf},randomUUID:()=>String(++uu)};
const {levels,stages,variants,generate,draw}=new Function('crypto','localStorage','updateStats','updateExamStats',
  logic+'\nreturn {levels:MEMORY_HARD_LEVELS,stages:STAGES,variants:KEYS,generate:createHardMemory,draw:drawStage}'
)(random,storage,()=>{},()=>{});
assert.equal(stages.length,28);
assert.equal(stages.filter(s=>s.hard).length,8);
assert.deepEqual(stages.slice(0,20).map(s=>s.id),[20,10,5,3,2].flatMap(d=>variants.map(k=>'memory-'+k+'-'+d)));
const names={key:'鍵',phone:'古い携帯',envelope:'封筒',watch:'腕時計',photo:'写真',note:'付箋',notebook:'手帳',red:'赤',blue:'青',green:'緑',ivory:'白'};
const pos=['左上','右上','左中','右中','左下','右下'];
const fingerprints=r=>JSON.stringify(r.boards);
let variantRounds=0;
for(const kind of variants)for(const hard of levels){
  let prior;
  const stage=stages.find(s=>s.kind===kind&&s.hard===hard);
  for(let i=0;i<400;i++){
    const round=generate(kind,hard);
    assert.equal(round.boards.length,hard.boards);
    assert.equal(round.questions.length,hard.questions);
    round.boards.forEach(b=>assert.equal(new Set(b.map(o=>o.id)).size,6));
    for(const q of round.questions){
      const [from,to]=[...q.text.matchAll(/盤面(\d+)/g)].map(m=>+m[1]-1);
      const board=round.boards[from];
      if(q.type==='multi'){
        const other=round.boards[to];
        assert.deepEqual([...q.answer].sort(),board.filter((o,p)=>o.id!==other[p].id).map(o=>names[o.id]).sort());
      }else if(q.text.includes('場所は？')){
        const who=q.text.match(/で(.+)があった場所は？/)[1];
        assert.equal(q.answer,pos[board.findIndex(o=>names[o.id]===who)]);
      }else if(q.swatches){
        assert.equal(q.answer,names[board.find(o=>o.id==='key').color]);
      }else{
        const name=q.text.match(/の(付箋|赤い札|青い札|時計)の/)[1];
        const id={付箋:'note',赤い札:'red',青い札:'blue',時計:'watch'}[name];
        assert.equal(q.answer,board.find(o=>o.id===id).digits);
      }
      if(q.options)assert.equal(q.options.length,new Set(q.options).size);
    }
    const fresh=draw(stage,prior);
    assert.ok(fresh);
    assert.notEqual(fingerprints(prior||{boards:[]}),fingerprints(fresh));
    if(prior)assert.notDeepEqual(prior.questions.map(q=>[q.text,q.answer]).sort(),fresh.questions.map(q=>[q.text,q.answer]).sort());
    prior=fresh;variantRounds++;
  }
}
console.log('GENERATOR OK',variantRounds);
if(process.env.GENERATOR_ONLY)process.exit(0);
const require=createRequire(import.meta.url);
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('../',import.meta.url);
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path!=='/'&&!/^\/assets\/[a-z0-9_./-]+$/i.test(path)){res.writeHead(404).end();return}
    const file=path==='/'?'index.html':path.slice(1);
    const mime={html:'text/html;charset=utf-8',jpg:'image/jpeg',js:'text/javascript',svg:'image/svg+xml',mp3:'audio/mpeg',png:'image/png',webp:'image/webp'};
    res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]||'application/octet-stream'}).end(await readFile(new URL(file,root)));
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 const url=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
 for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')){
  const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  try{
   for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    const epoch=new Date('2026-12-13T00:00:00Z');
    await page.clock.install({time:epoch});
    await page.clock.pauseAt(new Date(+epoch+1000));
    await page.addInitScript(({variants})=>{
      const key='betsuhan-v2-stage-progress';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(Object.fromEntries(variants.map(kind=>['memory-'+kind+'-2',{cleared:true,freshClear:true,best:100}]))));
    },{variants});
    await page.goto(url);
    const action=(a,s='')=>page.locator('button[data-action="'+a+'"]'+s);
    const stageButton=(kind,suffix)=>action('brief-open','[data-stage="memory-'+kind+'-'+suffix+'"]');
    const startFromMenu=async(kind)=>{
      if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
      await page.locator('.command-entry[data-action=mission]').click();
      await page.locator('.mission-card[data-event="memory"]').click();
      await page.locator('.genre-card[data-group="'+kind+'"]').click();
    };
    const startExpert=async(kind)=>{
      await stageButton(kind,'expert').click();
      await action('event-start','[data-stage="memory-'+kind+'-expert"]').click();
    };
    const tickUntil=async locator=>{
      for(let step=0;step<45;step++){
        if(await locator.isVisible())return;
        await page.clock.runFor(200);
      }
      assert.equal(await locator.isVisible(),true,'expected timed UI before end of 9 virtual seconds');
    };
    const observe=async(n)=>{
      await action('observe').click();await page.locator('#count').waitFor();
      const seen=[];
      for(let i=0;i<n;i++){
        const board=page.getByText('盤面 '+(i+1)+' / '+n,{exact:true});
        await tickUntil(board);
        seen.push(await page.locator('[data-board=live] .prop').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('aria-label'))));
        assert.equal(seen[i].length,6);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        if(i+1<n)await page.clock.fastForward(2900);
      }
      const seal=page.locator('#phSeal');
      await tickUntil(seal);
      await seal.click();
      assert.equal(await page.locator('[data-board=live]').count(),0);
      return seen;
    };
    const answer=async(n,pass)=>{
      for(let i=0;i<n;i++){
        if(!pass){await action('skip').click();continue}
        const q=await page.evaluate(()=>state.round.questions[state.index]);
        if(q.type==='input')await page.locator('#answer').fill(q.answer.replace(':',''));
        else for(const a of Array.isArray(q.answer)?q.answer:[q.answer])await action('choose').getByText(a,{exact:true}).click();
        await action('answer').click();
      }
      await action('dossier').click();
      assert.match(await page.locator('.outcome strong').innerText(),pass?/合格/:/失敗/);
    };
    for(const kind of width===390?variants:['layout']){
      await startFromMenu(kind);
      assert.equal(await page.locator('.ranked-stages [data-action=brief-open]').count(),5);
      assert.deepEqual(await page.locator('.ranked-stages [data-action=brief-open]').evaluateAll(items=>items.map(item=>item.dataset.stage.split('-').at(-1))),['10','5','2','expert','master']);
      assert.equal(await page.locator('.memory-practice [data-action=brief-open]').count(),0);
      assert.equal(await stageButton(kind,'expert').isEnabled(),true);
      assert.equal(await stageButton(kind,'master').isDisabled(),true);
      await startExpert(kind);
      const first=await observe(2);
      await answer(5,false);
      assert.equal(await action('event-start','[data-stage="memory-'+kind+'-master"]').count(),0);
      await action('event-start','[data-stage="memory-'+kind+'-expert"]').click();
      const second=await observe(2);assert.notDeepEqual(second,first);
      await answer(5,true);
      assert.equal(await action('event-start','[data-stage="memory-'+kind+'-master"]').count(),1);
      await action('event-start','[data-stage="memory-'+kind+'-master"]').click();
      const third=await observe(3);
      await answer(6,true);
      assert.equal(third.length,3);
      await page.reload();
      await startFromMenu(kind);
      assert.match(await stageButton(kind,'master').innerText(),/合格/);
      await startExpert(kind);
      const fourth=await observe(2);
      assert.notDeepEqual(fourth,first);assert.notDeepEqual(fourth,second);
      await answer(5,false);
      const keep=await page.evaluate(({kind})=>JSON.parse(localStorage.getItem('betsuhan-v2-stage-progress'))['memory-'+kind+'-2'],{kind});
      assert.deepEqual(keep,{cleared:true,freshClear:true,best:100});
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('BROWSER OK',engine,width);
   }
  }finally{await browser.close()}
 }
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
