import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
 try{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path!=='/'&&!/^\/assets\/[a-z0-9_./-]+$/i.test(path)){res.writeHead(404).end();return}
   const file=path==='/'?'index.html':path.slice(1);
   const mime={html:'text/html;charset=utf-8',jpg:'image/jpeg',js:'text/javascript',svg:'image/svg+xml',mp3:'audio/mpeg',png:'image/png',webp:'image/webp'};
   res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]||'application/octet-stream'}).end(await readFile(new URL('../'+file,import.meta.url)));
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port;
const labels=['初級','中級','上級','特級','最上級'];
const missions=['memory','weekday','iq','reception','radio','mental'];
const legacy={'memory-instant-20':{cleared:true,freshClear:true,best:100,seen:true}};
const levels='[data-action=start-assignment-test]';
try{
 for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')){
  const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  try{
   for(const width of [320,390,430,1440]){
    const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const nav=name=>page.locator('nav button[data-action='+name+']:visible').first();
    const bounds=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow');
    const noOld=async()=>assert.doesNotMatch(await page.locator('main').innerText(),/自由訓練|配属審査|追加練習|続きから再開/);
    await page.addInitScript(legacy=>localStorage.setItem('betsuhan-v2-stage-progress',JSON.stringify(legacy)),legacy);
    await page.goto(base);await bounds();await noOld();
    const entries=page.getByTestId('command-entries');
    assert.deepEqual(await entries.locator('button strong').allTextContents(),['個別任務','配属テスト']);
    assert.equal(await page.locator('main button').count(),2);
    assert.equal(await nav('records').count(),1);
    await entries.locator('[data-action=exam-menu]').click();await noOld();await bounds();
    const menu=page.getByTestId('assignment-level-menu');
    assert.match(await menu.innerText(),/全6ファイルから各2問がランダム/);
    assert.deepEqual(await menu.locator(levels+' b').allTextContents(),labels);
    assert.deepEqual(await menu.locator(levels).evaluateAll(items=>items.map(x=>[x.dataset.level,x.disabled,x.getBoundingClientRect().height>=44])),labels.map((_,i)=>[String(i),false,true]));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'h-mis');
    await page.getByRole('button',{name:'司令室へ'}).click();
    await entries.locator('[data-action=mission]').click();await bounds();await noOld();
    assert.deepEqual(await page.locator('.mission-card').evaluateAll(items=>items.map(x=>x.dataset.event)),missions);
    for(const mission of missions){
      await page.locator('.mission-card[data-event='+mission+']').click();
      if(mission==='memory')await page.locator('.genre-card[data-group=instant]').click();
      assert.deepEqual(await page.locator('.ranked-stages .stage b').allTextContents(),labels);
      await noOld();await bounds();
      if(mission==='memory')await page.getByRole('button',{name:'ジャンル選択へ'}).click();
      await page.getByRole('button',{name:'任務一覧へ'}).click();
    }
    await nav('records').click();
    assert.match(await page.locator('main').innerText(),/入門/);
    assert.match(await page.locator('main').innerText(),/旧版の記録/);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('betsuhan-v2-stage-progress'))),legacy);
    assert.deepEqual(errors,[]);
    console.log(engine+'/'+width+': two routes, five tiers, six mission cards, accessible controls, and preserved legacy record');
    await page.close();
   }
  }finally{await browser.close()}
 }
}finally{server.close()}

