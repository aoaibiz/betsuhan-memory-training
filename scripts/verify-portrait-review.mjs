import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/'&&!/^\/assets\/[a-z0-9_.-]+$/i.test(path)){res.writeHead(404).end();return}
  const file=path==='/'?'index.html':path.slice(1);
  const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',webp:'image/webp'};
  const body=await readFile(new URL('../'+file,import.meta.url));
  res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const [name,engine] of Object.entries({chromium,webkit})){
  const browser=await engine.launch({headless:true,...(name==='chromium'&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  try{
   for(const width of [320,1280]){
    const page=await browser.newPage({viewport:{width,height:850}});
    await page.goto(process.env.TEST_URL||'http://127.0.0.1:'+server.address().port);
    for(const route of ['field','assignment']){
     await page.evaluate(route=>{
      const q={prompt:'サキはどの顔写真？',answer:'写真B',explanation:'サキの顔を確認。',faceOptions:{写真A:'assets/reception-portrait-v1-01.webp',写真B:'assets/reception-portrait-v1-02.webp'}};
      const questions=[q,{prompt:'名前は？',answer:'サキ',explanation:'名前を確認。'}];
      if(route==='field'){
       fieldRound={cfg:{id:'reception',name:'潜入レセプション',topics:['顔と名前']},pack:{questions},level:0,answers:['写真A','サキ'],saved:true,score:1};
       setPage('field-result');
      }else{
       assignment={level:0,result:{score:1,total:12,saved:true},rounds:[{id:'reception',score:1,details:assignmentDetails(questions,['写真A','サキ'])}]};
       setPage('assignment-result');
      }
     },route);
     if(route==='assignment')await page.locator('details.field-tape summary').click();
     const figures=page.locator('.review-face-answers figure');
     assert.deepEqual(await figures.locator('figcaption').allTextContents(),['正解：写真B','あなたの回答：写真A']);
     const images=figures.locator('img');
     assert.deepEqual(await images.evaluateAll(async imgs=>{await Promise.all(imgs.map(i=>i.decode()));return imgs.map(i=>[i.getAttribute('src'),i.naturalWidth>0])}),[
      ['assets/reception-portrait-v1-02.webp',true],['assets/reception-portrait-v1-01.webp',true]
     ]);
     assert.equal(await page.locator('.review-answers').count(),1,'Normal answer must retain its text review');
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.close();
    console.log(name+' '+width+'px: individual + assignment failed-face review, exact portrait and label, normal review intact');
   }
  }finally{await browser.close()}
 }
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
