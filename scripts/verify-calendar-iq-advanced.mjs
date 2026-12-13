import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const begin=html.indexOf('const esc='),end=html.indexOf('/* ===== 画面の層:');
const store=new Map();
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
let seed=27351011,id=0;
const rng={randomUUID:()=>String(++id),getRandomValues:buf=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;buf[0]=seed;return buf}};
const coverage=new Function('crypto','localStorage','assert',html.slice(begin,end)+String.raw`
const state={page:'',stageId:null};
function setPage(p){state.page=p} function render(){} function beginMission(page){state.page=page}
const document={querySelector:()=>null};const window={scrollTo(){}};
function noveltyAlert(){throw Error('Novelty exhausted')}
function shuffledOrder(names){
  if(names.length===1)return [names];
  return names.flatMap(x=>shuffledOrder(names.filter(y=>x!==y)).map(t=>[x,...t]));
}
const permutations={5:shuffledOrder([0,1,2,3,4]),6:shuffledOrder([0,1,2,3,4,5])};
let calendar=0,puzzles=0,orders=0;
assert.equal(WD_LEVELS.length,5);assert.equal(IQ_LEVELS.length,5);
for(let level=3;level<=4;level++){
  let prev=[],seenIQ=new Set();
  for(let r=0;r<350;r++){
    const dates=wdSet(level,prev); assert.equal(dates.length,5);
    assert.equal(new Set(dates.map(wdLabel)).size,5);
    assert.ok(dates.every(x=>!prev.some(y=>wdLabel(x)===wdLabel(y))));
    prev=dates.concat(prev).slice(0,150);
    for(const x of dates){
      assert.equal(x.first===null,level===3);
      if(x.first!==null)assert.equal(x.first+x.second,x.delta);
      const d=new Date(Date.UTC(x.base.y,x.base.m-1,x.base.d)+x.delta*86400000);
      assert.deepEqual(wdDate(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()),wdDate(x.y,x.m,x.d));
      assert.equal(wdCalc(x).answer,d.getUTCDay());
      assert.notEqual(x.base.m,x.m);
      assert.match(wdPrompt(x),/何曜日？$/);
      assert.ok(wdPrompt(x).includes(wdLabel(x.base)));
      calendar++;
    }
    const qs=iqMake(level,seenIQ);assert.equal(qs.length,5);
    assert.ok(qs.some(q=>q.orderProof));
    for(const q of qs){
      assert.equal(seenIQ.has(iqNoveltyKey(q)),false);seenIQ.add(iqNoveltyKey(q));
      assert.equal(new Set(q.options).size,4);assert.ok(q.options.includes(q.answer));
      assert.ok(q.why&&q.prompt);
      if(!q.orderProof){assert.ok(Number(q.answer)>0);puzzles++;continue}
      const {names,clues,slot}=q.orderProof;
      assert.equal(names.length,level===3?5:6);
      const parsers=clues.map(line=>{
        const tokens=names.filter(n=>line.includes(n));
        assert.equal(tokens.length,2);
        const [a,b]=tokens.sort((a,b)=>line.indexOf(a)-line.indexOf(b)).map(n=>names.indexOf(n));
        const between=line.match(/には(\d+)人/);
        if(between)return seq=>Math.abs(seq.indexOf(a)-seq.indexOf(b))===Number(between[1])+1;
        if(line.endsWith('は隣り合わない'))return seq=>Math.abs(seq.indexOf(a)-seq.indexOf(b))>1;
        assert.ok(line.endsWith('より左'));
        return seq=>seq.indexOf(a)<seq.indexOf(b);
      });
      const candidates=permutations[names.length].filter(seq=>parsers.every(accept=>accept(seq)));
      assert.equal(candidates.length,1);
      assert.equal(names[candidates[0][slot]],q.answer);
      assert.ok(clues.every(x=>q.prompt.includes(x)));
      orders++;puzzles++;
    }
  }
}
wdStats[2]={cleared:true,best:5};iqStats[2]={cleared:true,best:5};
assert.ok(wdUnlocked(3)&&!wdUnlocked(4));assert.ok(iqUnlocked(3)&&!iqUnlocked(4));
for(let level=3;level<=4;level++){
  assert.equal(wdGo(level),true);
  const seen=wd.dates.map(wdLabel);
  wd.dates.forEach((d,i)=>wdAnswer((wdCalc(d).answer+(i===0?1:0))%7));
  assert.equal(wdStats[level].cleared,false);
  assert.equal(wdGo(level),true);
  assert.ok(wd.dates.every(d=>!seen.includes(wdLabel(d))));
  wd.dates.forEach(d=>wdAnswer(wdCalc(d).answer));
  assert.equal(wdStats[level].best,5);
  assert.equal(wdStats[level].cleared,true);
  assert.equal(iqGo(level),true);
  const asked=iq.questions.map(q=>q.prompt);
  iq.questions.forEach((q,i)=>iqAnswer(i===0?q.options.find(o=>o!==q.answer):q.answer));
  assert.equal(iqStats[level].cleared,false);
  assert.equal(iqGo(level),true);
  assert.ok(iq.questions.every(q=>!asked.includes(q.prompt)));
  iq.questions.forEach(q=>iqAnswer(q.answer));
  assert.equal(iqStats[level].best,5);
  assert.equal(iqStats[level].cleared,true);
}
assert.equal(wdUnlocked(5),false);assert.equal(iqUnlocked(5),false);
assert.equal(wdStats[2].best,5);assert.equal(iqStats[2].best,5);
return {calendar,puzzles,orders};
`)(rng,storage,assert);
console.log('PASS advanced calendar and IQ',coverage);
