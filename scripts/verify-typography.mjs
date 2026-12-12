import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=createServer(async (req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/'&&!/^\/assets\/[a-z0-9_.-]+$/i.test(path)){res.writeHead(404).end();return}
  const file=path==='/'?'index.html':path.slice(1),ext=file.split('.').at(-1);
  const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',jpg:'image/jpeg',
    svg:'image/svg+xml',mp3:'audio/mpeg',png:'image/png',webp:'image/webp'};
  try{
    const data=await readFile(new URL('../'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=process.env.TEST_URL||'http://127.0.0.1:'+server.address().port+'/';
const requested=(process.env.BROWSERS||'chromium').split(',');
const widths=(process.env.WIDTHS||'320,390,430,768,1280').split(',').map(Number);
const exact='月5,600円のツールを10人が1年間利用します。予算上限は704,000円です。予算内に収まりますか？';
const ask='予算内に収まりますか？';
const facts=[
  {label:'月額（1人あたり）',value:'5,600円'},{label:'利用人数',value:'10人'},
  {label:'利用期間',value:'1年間'},{label:'予算上限',value:'704,000円'}
];
const longOption='704,000円を超過する場合は、全員の利用条件を確認する';
const checks=[];

async function display(page,fixture){
  await page.evaluate(({scene,exact,ask,facts,longOption})=>{
    if(scene==='home')setPage('home');
    if(scene==='settings')setPage('settings');
    if(scene==='cards')showMissions();
    if(scene==='records'){
      campaign['memory-instant-20']={seen:true,cleared:true,best:100,freshClear:true};
      wdStats[0]={cleared:true,best:5,freshClear:true};
      iqStats[0]={cleared:false,best:4};
      for(const id of ['reception','radio','mental'])write(fieldKey(id,'records'),{0:{best:4,last:4,at:Date.now()}});
      setPage('records');
    }
    if(scene==='memory'||scene==='memory-review'){
      const q={type:'choice',text:'24時間表記で19:45に記録した証拠品はどれ？',answer:'封筒',options:['封筒',longOption]};
      state.kind='instant';state.duration=20;state.sealed=true;state.index=0;state.answers=[];
      state.round={boards:[[{id:'note',digits:'1945'}]],questions:[q]};
      if(scene==='memory')setPage('question');
      else{
        state.result={kind:'instant',duration:20,score:0,total:1,pct:0,retry:false,details:[{
          label:'長い証拠品名と時刻19:45を最終確認する',text:q.text,correct:'封筒',given:longOption,ok:false
        }]};
        dossierFor=state.result;setPage('result');
      }
    }
    if(scene==='weekday'||scene==='weekday-review'){
      wd={level:0,dates:[{y:1962,m:4,d:17}],answers:scene==='weekday'?[]:[1],score:0,retry:false,saved:true};
      if(scene==='weekday')setPage('weekday-play');
      else{dossierFor=wd;setPage('weekday-result')}
    }
    if(scene==='iq'||scene==='iq-review'){
      const q={prompt:'月5,600円のツールを2026年12月13日から10人で使います。予算上限704,000円を超える場合、次に確認すべきことはどれですか？',
        options:[longOption,'初期費用を確認する','全員で共有する','保留する'],answer:'初期費用を確認する',why:'704,000円以下が目安です。'};
      iq={level:0,questions:[q],answers:scene==='iq'?[]:[longOption],score:0,saved:true};
      setPage(scene==='iq'?'iq-play':'iq-result');
    }
    if(/^(reception|radio|mental)(?:-review)?$/.test(scene)){
      const id=scene.split('-')[0],cfg=FIELD_CONFIGS.find(c=>c.id===id),pack=window.BetsuhanMissionContent[cfg.generator](1);
      if(id==='mental')pack.questions[scene==='mental'?1:0]={prompt:exact,presentation:{facts,ask},options:['予算内','予算超過'],answer:'予算内',explanation:'5,600円×10人×12か月で672,000円。704,000円より少ない。'};
      else{
        pack.questions[0].prompt=id==='reception'?'この招待客が19:45に話していた内容と名前は？':'2026年12月13日19:45に変更された連絡の担当者は？';
        pack.questions[0].options[1]=longOption;
        pack.questions[0].explanation='19:45の連絡と704,000円の上限を再確認してください。';
      }
      fieldRound={cfg,level:0,pack,phase:'report',score:0,saved:true,answers:scene.endsWith('-review')?['予算超過']:scene==='mental'?[pack.questions[0].answer]:[]};
      setPage(scene.endsWith('-review')?'field-result':'field-play');
    }
  },{scene:fixture,exact,ask,facts,longOption});
  await page.evaluate(()=>document.fonts.ready);
}
async function geometry(page,scene){
  const findings=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('main h1,main h2,main h3,.qtext,.mission-card-title,.mission-card-summary,.stage .stx,.stage .st,.rectable td,.kv b,.kv>span,.setrow b,.setrow select,.wd-math,.wd-answers button,.choices button,.field-facts dt,.field-facts dd,dialog p,dialog a,dialog button,.type-unit')];
    const fail=[];
    if(document.documentElement.scrollWidth>innerWidth+1)fail.push('document width '+document.documentElement.scrollWidth);
    for(const n of nodes){
      if(!n.getClientRects().length)continue;
      const el=n.getBoundingClientRect();
      if(el.left < -1.5||el.right>innerWidth+1.5)fail.push('outside viewport: '+n.textContent.trim().slice(0,100)+' '+[el.left,el.right].map(Math.round));
      if(n.matches('select'))continue; // native controls expose value, not text glyph geometry
      if(n.matches('.type-unit')&&getComputedStyle(n).display==='inline-block'&&n.scrollWidth>n.clientWidth+2)fail.push('unit clipped: '+n.textContent);
      const textNodes=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);
      let t;while(t=textNodes.nextNode()){
        if(!t.textContent.trim())continue;
        const range=document.createRange();range.selectNodeContents(t);
        for(const r of range.getClientRects()){
          if(r.width<1)continue;
          if(r.left < Math.max(el.left,0)-2||r.right>Math.min(el.right,innerWidth)+2)fail.push('glyph overflow: '+t.textContent.trim().slice(0,100)+' '+[r.left,r.right].map(Math.round));
        }
      }
    }
    return fail.slice(0,18);
  });
  assert.deepEqual(findings,[],scene);
}
async function assertRun(page,selector,token){
  const loc=page.locator(selector).filter({hasText:token});
  assert.ok(await loc.count()>0,`${selector} lacks ${token}`);
  const found=await loc.first().evaluate((el,token)=>{
    const matcher=el.textContent.indexOf(token), chars=[],walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let tn,offset=0;
    while(tn=walker.nextNode()){
      for(let i=0;i<tn.length;i++,offset++) {
        if(offset<matcher||offset>=matcher+token.length)continue;
        const r=document.createRange();r.setStart(tn,i);r.setEnd(tn,i+1);
        chars.push(...Array.from(r.getClientRects()).filter(x=>x.width>0).map(x=>({mid:(x.top+x.bottom)/2,h:x.height})));
      }
    }
    const mids=chars.map(x=>x.mid), delta=Math.max(...mids)-Math.min(...mids);
    return {match:matcher>=0,count:chars.length,delta};
  },token);
  assert.equal(found.match,true,token);
  assert.ok(found.count>=4,`${token} missing glyph measurements: ${JSON.stringify(found)}`);
  assert.ok(found.delta<4,`${token} broke across lines: ${JSON.stringify(found)}`);
}
try{
  for(const engine of requested){
    const browser=await engines[engine].launch({headless:true,...(engine==='chromium'&&process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
    try{
      for(const width of widths){
        const mobile=width<=430, page=await browser.newPage({viewport:{width,height:844},isMobile:mobile,
          hasTouch:mobile,reducedMotion:'reduce',deviceScaleFactor:mobile?2:1});
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        await page.goto(base);await page.waitForFunction(()=>!!window.BetsuhanMissionContent);
        for(const scene of ['home','cards','records','settings','memory','weekday','iq','reception','radio','mental',
          'memory-review','weekday-review','iq-review','reception-review','radio-review','mental-review']){
          await display(page,scene);
          if(scene==='mental'){
            const layout=page.locator('.field-facts'),question=page.locator('.field-ask');
            assert.match(await page.locator('.qcount').textContent(),/問 2 \/ 5/,'match the user screenshot question number');
            assert.equal(await layout.count(),1,'math conditions need a separate section');
            assert.ok((await layout.textContent()).includes('利用人数'));
            assert.ok((await layout.textContent()).includes('利用期間'));
            assert.equal((await question.textContent()).trim(),ask);
            assert.equal(await question.locator('.field-facts').count(),0);
            await assertRun(page,'.field-facts','5,600円');
            await assertRun(page,'.field-facts','704,000円');
            if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/math-type-'+engine+'-'+width+'.png',fullPage:true});
          }
          if(scene==='weekday')await assertRun(page,'#phaseBox h2','1962年4月17日');
          if(scene==='iq'){
            await assertRun(page,'#phaseBox h2','5,600円');
            await assertRun(page,'#phaseBox h2','704,000円');
            await assertRun(page,'#phaseBox h2','2026年12月13日');
            await assertRun(page,'button[data-action=iq-answer]','704,000円');
          }
          if(scene==='radio')await assertRun(page,'#phaseBox h2','19:45');
          await geometry(page,engine+'/'+width+'/'+scene);
          if(width===320&&scene==='iq-review'){
            await page.getByRole('button',{name:'AIに解説を聞く'}).click();
            await page.getByRole('dialog').waitFor();
            await assertRun(page,'.ai-review-question','704,000円');
            await geometry(page,engine+'/'+width+'/AI dialog');
            const prompt=new URL(await page.getByRole('link',{name:'ChatGPT',exact:true}).getAttribute('href')).searchParams.get('prompt');
            assert.ok(prompt.includes('予算上限704,000円'), 'display-only typography must not modify the original AI handoff');
            await page.getByRole('button',{name:'閉じる',exact:true}).click();
          }
        }
        for(const id of ['reception','radio','mental']){
          for(const score of [4,5]){
            await page.evaluate(({id,score})=>{
              const cfg=FIELD_CONFIGS.find(c=>c.id===id);
              const pack=window.BetsuhanMissionContent[cfg.generator](1);
              const answers=pack.questions.map((q,i)=>i<score?String(q.answer):'未回答');
              fieldRound={cfg,level:0,pack,phase:'report',score,saved:true,answers};
              setPage('field-result');
            },{id,score});
            const label=engine+'/'+width+'/'+id+'/'+score;
            assert.doesNotMatch(await page.locator('main').innerText(),/\b(?:undefined|null|NaN)\b/,label);
            assert.equal(await page.getByRole('heading',{name:'つまずいた箇所',exact:true}).count(),0,label);
            assert.equal(await page.getByRole('heading',{name:'全問の見直し',exact:true}).count(),1,label);
            assert.equal(await page.locator('main .iq-explain').count(),5,label);
            const next=page.getByRole('button',{name:score===5?'次のステージへ':'再挑戦（新しい問題）',exact:true});
            assert.equal(await next.getAttribute('data-stage'),score===5?'1':'0',label);
          }
        }
        for(const scene of ['memory-review','weekday-review','iq-review']){
          await display(page,scene);
          assert.equal(await page.getByRole('heading',{name:'つまずいた箇所',exact:true}).count(),1,scene);
          assert.doesNotMatch(await page.locator('main').innerText(),/\b(?:undefined|null|NaN)\b/,scene);
        }
        assert.deepEqual(errors,[]);
        checks.push(`${engine}/${width}`);
        console.log(checks.at(-1)+': all six questions and reviews, result text and progression, exact amounts/ranges, long options, shell, records, settings');
        await page.close();
      }
    }finally{await browser.close()}
  }
}finally{server.close()}
assert.equal(checks.length,requested.length*widths.length);
