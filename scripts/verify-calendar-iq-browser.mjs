import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/'&&!/^\/assets\/[a-z0-9_.-]+$/i.test(path)){res.writeHead(404).end();return}
  const file=path==='/'?'index.html':path.slice(1),ext=file.split('.').at(-1);
  const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',jpg:'image/jpeg',webp:'image/webp',mp3:'audio/mpeg',svg:'image/svg+xml'};
  try{const b=await readFile(new URL('../'+file,import.meta.url));res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream'}).end(b)}
  catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=process.env.TEST_URL||('http://127.0.0.1:'+server.address().port+'/');
const widths=(process.env.WIDTHS||'390,1440').split(',').map(Number);
const cases=[];
async function run(page,event,level,{pass}){
  assert.match(await page.locator('#h-play').innerText(),level===3?/特級/:/最上級/);
  const seen=[];
  for(let n=0;n<5;n++){
    const data=await page.evaluate(event=>{
      if(event==='weekday'){
        const x=wd.dates[wd.answers.length];
        return {text:x.prompt,answer:wdCorrectIndex(x),key:x.noveltyKey,family:x.family};
      }
      const q=iq.questions[iq.answers.length];
      return {text:q.prompt,answer:q.answer,key:iqNoveltyKey(q),family:q.family};
    },event);
    assert.equal((await page.locator('.qtext').innerText()).replace(/\s/g,''),data.text.replace(/\s/g,''));
    const options=page.locator('button[data-action="'+(event==='weekday'?'wd-answer':'iq-answer')+'"]');
    const index=(await options.evaluateAll(nodes=>nodes.map(n=>n.dataset.value))).indexOf(String(data.answer));
    assert.ok(index>=0);
    await options.nth(!pass&&n===0?(index+1)%(await options.count()):index).click();
    seen.push(data);
  }
  const text=await page.locator('main').innerText();
  assert.match(text,pass?/合格/:/失敗/);
  if(await page.locator('button[data-action="dossier"]').count())await page.locator('button[data-action="dossier"]').click();
  const commands=page.getByRole('button',{name:pass&&level===3?'次のステージへ':'再挑戦（新しい問題）',exact:true});
  assert.equal(await commands.count(),1);
  assert.equal((await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)),true);
  if(pass&&level===4)assert.equal(await page.getByRole('button',{name:'次のステージへ',exact:true}).count(),0);
  return seen;
}
try{
  for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')){
    const browser=await engines[engine].launch({headless:true,...(engine==='chromium'&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
    try{
      for(const width of widths){
        const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        await page.goto(base);
        // Seed a completed legacy upper tier without altering the current URL or public storage.
        await page.evaluate(()=>{
          for(const key of ['betsuhan-weekday-v1','betsuhan-iq-progress-v1'])localStorage.setItem(key,JSON.stringify({0:{cleared:true,best:5},1:{cleared:true,best:5},2:{cleared:true,best:5}}));
        });
        await page.reload();
        for(const event of ['weekday','iq']){
          if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
          await page.locator('.command-entry[data-action=mission]').click();
          await page.locator('.mission-card[data-event="'+event+'"]').click();
          const stages=page.locator('button[data-action=brief-open][data-event="'+event+'"]');
          assert.equal(await stages.count(),5);
          assert.equal(await stages.nth(3).isEnabled(),true);
          assert.equal(await stages.nth(4).isDisabled(),true);
          await stages.nth(3).click();
          await page.locator('button[data-action=event-start][data-event="'+event+'"][data-stage="3"]').click();
          assert.equal(await page.evaluate(()=>state.page),event+'-play',errors.join('；'));

          const failed=await run(page,event,3,{pass:false});
          await page.getByRole('button',{name:'再挑戦（新しい問題）',exact:true}).click();
          const passed=await run(page,event,3,{pass:true});
          assert.ok(passed.every(x=>!failed.some(y=>x.key===y.key)));
          assert.ok(passed.some(x=>!failed.some(y=>x.family===y.family)));
          await page.getByRole('button',{name:'次のステージへ',exact:true}).click();
          await run(page,event,4,{pass:true});
          assert.deepEqual(await page.evaluate(event=>{
            const key=event==='weekday'?'betsuhan-weekday-v1':'betsuhan-iq-progress-v1';
            const v=JSON.parse(localStorage.getItem(key));
            return [v[2].cleared,v[3].cleared,v[4].cleared,v[2].best,v[3].best,v[4].best];
          },event),[true,true,true,5,5,5]);
        }
        assert.deepEqual(errors,[]);
        cases.push(engine+'/'+width);
        await page.close();
      }
    }finally{await browser.close()}
  }
  console.log('PASS advanced calendar and IQ browser:',cases.join(', '));
}finally{server.close()}
