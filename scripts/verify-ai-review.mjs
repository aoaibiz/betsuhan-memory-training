import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path!=='/'&&!/^\/assets\/[\w.-]+$/.test(path)){res.writeHead(404).end();return}
    const f=path==='/'?'index.html':path.slice(1);
    const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp'};
    res.writeHead(200,{'Content-Type':types[f.split('.').at(-1)]||'application/octet-stream','X-Content-Type-Options':'nosniff'}).end(await readFile(new URL('../'+f,import.meta.url)));
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/';
const preview=new URL(base);preview.searchParams.set('muse-preview','1');
try{
  browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  for(const [width,mode] of [[320,'iphone-preview'],[390,'iphone-preview'],[430,'iphone-release'],[1280,'desktop-preview']]){
    const mobile=mode.startsWith('iphone'),isPreview=mode.endsWith('preview');
    const page=await browser.newPage({viewport:{width,height:844},...(mobile?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',isMobile:true,hasTouch:true}:{})});
    await page.addInitScript(()=>{
      window.testShares=[];
      Object.defineProperty(navigator,'canShare',{value:o=>typeof o.text==='string'});
      Object.defineProperty(navigator,'share',{value:o=>{window.testShares.push(o);return window.shareCancelled?Promise.reject(new DOMException('cancelled','AbortError')):Promise.resolve()}});
    });
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const action=page.getByRole('button',{name:'AIに解説を聞く'});
    await page.goto(isPreview?preview.href:base);
    for(const mode of ['iq','weekday','memory']){
      await page.evaluate(mode=>{
        if(mode==='iq'){
          const q={prompt:'3、6、12、？',answer:'24',why:'毎回2倍',options:['12','24','25','30']};
          iq={level:0,questions:[q,{...q,prompt:'正解済みの別問題'}],answers:['12','24'],score:1,saved:true};
          setPage('iq-result');
        }
        if(mode==='weekday'){
          const date={y:1962,m:4,d:17};
          wd={level:0,dates:[date,{...date,d:18}],answers:[1,3],score:1,saved:true};
          dossierFor=wd;setPage('weekday-result');
        }
        if(mode==='memory'){
          state.round={boards:[[{id:'key',color:'red'},{id:'note',digits:'0007'}]]};
          state.result={kind:'instant',duration:20,total:2,score:1,pct:50,details:[{label:'色',text:'鍵の色は？',correct:'赤',given:'青',ok:false},{label:'数字',text:'付箋の番号は？',correct:'0007',given:'0007',ok:true}]};
          dossierFor=state.result;setPage('result');
        }
      },mode);
      assert.equal(await action.count(),1,'Only incorrect answers receive the button');
      await action.click();
      const d=page.getByRole('dialog');
      await d.waitFor();
      assert.equal(await d.getByRole('link').count(),1);
      const href=new URL(await d.getByRole('link',{name:'ChatGPT'}).getAttribute('href'));
      assert.equal(href.origin,'https://chatgpt.com');
      const prompt=href.searchParams.get('prompt');
      const expected={iq:['3、6、12、？','私の回答：12','正解：24','毎回2倍'],weekday:['1962年4月17日は何曜日？','月曜日','火曜日'],memory:['鍵の色は？','私の回答：青','正解：赤','左上＝鍵 赤']}[mode];
      for(const part of expected) assert.ok(prompt.includes(part),part);
      assert.ok(!prompt.includes('正解済みの別問題'));
      const muse=d.getByRole('button',{name:'Muse（共有・試験）'});
      assert.equal(await muse.count(),mobile&&isPreview?1:0);
      await page.evaluate(()=>window.testShares=[]);
      if(mobile&&isPreview){
        await muse.click();
        assert.deepEqual(await page.evaluate(()=>window.testShares),[{text:prompt}]);
        await page.evaluate(()=>window.shareCancelled=true);
        await muse.click();
        assert.equal(await d.locator('.ai-review-feedback').isVisible(),false);
        await page.evaluate(()=>window.shareCancelled=false);
      }
      const box=await d.boundingBox();
      assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=844);
      await d.getByRole('button',{name:'閉じる'}).click();
      // Open again from the very bottom of a scrolled result page: the dialog must stay in view, centred, without jumping the page.
      await page.evaluate(()=>{document.querySelector('[data-ai-review]').closest('.iq-explain,.kv,div')?.insertAdjacentHTML('beforebegin','<div style="height:3000px" data-test-spacer></div>');window.scrollTo(0,document.documentElement.scrollHeight)});
      await action.scrollIntoViewIfNeeded();
      const before=await page.evaluate(()=>scrollY);
      assert.ok(before>500,'the result page is scrolled down before opening');
      await action.click();
      await d.waitFor();
      const after=await page.evaluate(()=>scrollY);
      assert.equal(after,before,'opening the dialog must not move the page');
      const r=await d.evaluate(e=>{const b=e.getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,vw:innerWidth,vh:innerHeight}});
      assert.ok(r.top>=0&&r.bottom<=r.vh&&r.left>=0&&r.right<=r.vw,'dialog inside the visible area after scrolling: '+JSON.stringify(r));
      assert.ok(Math.abs((r.left+r.right)/2-r.vw/2)<=2,'dialog is horizontally centred: '+JSON.stringify(r));
      assert.ok(Math.abs((r.top+r.bottom)/2-r.vh/2)<=2,'dialog is vertically centred: '+JSON.stringify(r));
      await page.evaluate(()=>document.querySelector('[data-test-spacer]')?.remove());
      await d.getByRole('button',{name:'閉じる'}).click();
      assert.equal(await d.count(),0);
      assert.equal(await action.evaluate(n=>n===document.activeElement),true);
    }
    assert.deepEqual(errors,[]);
    console.log(width+': '+mode+' — wrong-only, exact GPT prompt, correct beta gating and share payload, cancellation and focus');
    await page.close();
  }
}finally{await browser?.close();server.close();}
