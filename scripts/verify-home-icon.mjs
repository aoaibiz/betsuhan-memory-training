import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const root=new URL('../',import.meta.url);
const type={'.html':'text/html; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg'};
const prefix='/betsuhan-memory-training/';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(!path.startsWith(prefix)){res.writeHead(404).end();return;}
    const file=path.slice(prefix.length)||'index.html';
    if(!/^(?:assets\/)?[a-z0-9_.-]+$/i.test(file)){res.writeHead(404).end();return;}
    const suffix=file.slice(file.lastIndexOf('.'));
    const bytes=await readFile(new URL(file,root));
    res.writeHead(200,{'Content-Type':type[suffix]||'application/octet-stream'}).end(bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  const target=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+prefix;
  browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  for(const width of [390,412,1280]){
    const page=await browser.newPage({viewport:{width,height:844}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(target);
    const result=await page.evaluate(async()=>{
      const manifestPath=document.querySelector('link[rel="manifest"]').href;
      const apple=document.querySelector('link[rel="apple-touch-icon"][sizes="180x180"]').href;
      const icon=document.querySelector('link[rel="icon"][type="image/svg+xml"]').href;
      const response=await fetch(manifestPath),spec=await response.json();
      const images=await Promise.all([{src:apple,sizes:'180x180',purpose:'apple'},...spec.icons].map(async item=>{
        const src=new URL(item.src,manifestPath).href;
        const img=new Image();img.src=src;await img.decode();
        const c=document.createElement('canvas');c.width=c.height=img.naturalWidth;
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
        const {data}=ctx.getImageData(0,0,c.width,c.height);
        let minAlpha=255,gold=0,maskOutside=0;
        for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
          const k=(y*c.width+x)*4;
          const [r,g,b,a]=data.subarray(k,k+4);
          minAlpha=Math.min(minAlpha,a);
          if(r>165&&g>110&&g<225&&r>b+30){
            gold++;
            if(Math.hypot(x-(c.width-1)/2,y-(c.height-1)/2)>c.width*.4)maskOutside++;
          }
        }
        const corner=Array.from(data.subarray(0,4));
        return {src,sizes:item.sizes,purpose:item.purpose,width:img.naturalWidth,height:img.naturalHeight,minAlpha,gold,maskOutside,corner};
      }));
      return {manifestPath,icon,spec,images,status:response.status,start:new URL(spec.start_url,manifestPath).href,scope:new URL(spec.scope,manifestPath).href,identity:new URL(spec.id,manifestPath).href,registered:typeof navigator.serviceWorker==='object'?(await navigator.serviceWorker.getRegistrations()).length:0};
    });
    const base=new URL('./',target).href;
    assert.equal(result.status,200);
    for(const key of ['manifestPath','icon'])assert.ok(result[key].startsWith(base));
    for(const key of ['start','scope','identity'])assert.equal(result[key],base);
    assert.equal(result.spec.name,'別班配属テスト');
    assert.equal(result.spec.display,'standalone');
    assert.equal(result.registered,0,'icon registration must not install a service worker');
    assert.equal(result.images.length,4);
    assert.equal(result.images.filter(o=>o.purpose==='maskable').length,1);
    for(const img of result.images){
      assert.ok(img.src.startsWith(base+'assets/'));
      assert.equal(img.width+'x'+img.height,img.sizes);
      assert.equal(img.minAlpha,255);
      assert.ok(img.gold>img.width*img.height*.025,'blank or near-blank emblem');
      assert.ok(img.corner.slice(0,3).every(v=>v<85),'expected a full-bleed dark backplate');
      if(img.purpose==='maskable')assert.equal(img.maskOutside,0,'gold motif outside 40% safe radius');
    }
    const session=await page.context().newCDPSession(page);
    const manifest=await session.send('Page.getAppManifest');
    assert.ok(manifest.url.endsWith('/manifest.webmanifest'));
    assert.ok(!manifest.errors?.length,JSON.stringify(manifest.errors||[]));
    if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
    await page.locator('.command-entry[data-action=mission]').click();
    assert.deepEqual(await page.locator('.mission-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.event)),['memory','weekday','iq','reception','radio','mental']);
    assert.deepEqual(errors,[]);
    console.log(width+': valid browser manifest, Apple 180 + Pixel 192/512/maskable 512, subpath, opaque art and 40% mask safe area, app navigation');
    await page.close();
  }
}finally{await browser?.close();server.close();}
