import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const begin=html.indexOf('const esc='),end=html.indexOf('/* ===== 画面の層:');
const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
let seed=27351011,id=0;
const crypto={randomUUID:()=>String(++id),getRandomValues:buf=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;buf[0]=seed;return buf}};
const harness=new Function('crypto','localStorage','assert','op',html.slice(begin,end)+String.raw`
const state={page:'',stageId:null};
function setPage(p){state.page=p} function render(){} function beginMission(page){state.page=page}
const document={querySelector:()=>null};const window={scrollTo(){}};
function noveltyAlert(){throw Error('Novelty exhausted')}
const date=({y,m,d},offset=0)=>new Date(Date.UTC(y,m-1,d+offset));
const day=(base,offset=0)=>date(base,offset).getUTCDay();
const wday=(base,offset=0)=>['日','月','火','水','木','金','土'][day(base,offset)]+'曜日';
const sets=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
function wdExpected(q){
  const p=q.proof;
  switch(q.family){
    case 'day-of-date': return wday(p.base);
    case 'wrong-record': {
      const wrong=p.labels.map(({delta,claimed},i)=>day(p.base,delta)!==claimed?i:-1).filter(i=>i!==-1);
      assert.equal(wrong.length,1);return 'ABCD'[wrong[0]]+'の記録';
    }
    case 'known-day-shift': case 'compare-dates': return wday(p.base,p.delta);
    case 'chained-shifts': return wday(p.base,p.first+p.second);
    case 'next-occurrence': {
      let occurrences=0;
      for(let d=1;d<65;d++)if(day(p.base,d)===day(p.target)&&++occurrences===p.skip+1)return d+'日後';
      throw Error('no next weekday');
    }
    case 'weekday-frequency': return Array.from({length:p.len},(_,i)=>day(p.base,i)).filter(x=>x===p.target).length+'回';
    case 'nth-weekday-of-month': {
      return Array.from({length:31},(_,i)=>date(p.base,i)).filter(x=>x.getUTCMonth()+1===p.base.m&&x.getUTCDay()===p.target)[p.k-1].getUTCDate()+'日';
    }
    case 'next-shared-cycle': {
      const [a,b]=p.cycles;
      const left=new Set(Array.from({length:b},(_,i)=>(i+1)*a));
      const first=Array.from({length:a},(_,i)=>(i+1)*b).find(x=>left.has(x));
      return wday(p.base,first);
    }
    case 'workday-count': return Array.from({length:p.len},(_,d)=>d).filter(d=>![0,6].includes(day(p.base,d))&&!p.holidays.includes(d)).length+'日';
    default: throw Error(q.family);
  }
}
function shuffledOrder(names){
  if(names.length===1)return [names];
  return names.flatMap(x=>shuffledOrder(names.filter(y=>x!==y)).map(t=>[x,...t]));
}
const permutations={5:shuffledOrder([0,1,2,3,4]),6:shuffledOrder([0,1,2,3,4,5])};
function iqExpected(q,level){
  if(q.orderProof){
    const {names,clues,slot}=q.orderProof;
    const parsers=clues.map(line=>{
      const [a,b]=names.filter(n=>line.includes(n)).sort((a,b)=>line.indexOf(a)-line.indexOf(b)).map(n=>names.indexOf(n));
      const between=line.match(/には(\d+)人/);
      if(between)return seq=>Math.abs(seq.indexOf(a)-seq.indexOf(b))===Number(between[1])+1;
      if(line.endsWith('は隣り合わない'))return seq=>Math.abs(seq.indexOf(a)-seq.indexOf(b))>1;
      assert.ok(line.endsWith('より左'));return seq=>seq.indexOf(a)<seq.indexOf(b);
    });
    const candidates=permutations[names.length].filter(seq=>parsers.every(accept=>accept(seq)));
    assert.equal(candidates.length,1);
    return names[candidates[0][slot]];
  }
  const p=q.proof;if(!p)return null;
  switch(q.family){
    case 'set-overlap': return String(level<2?p.neither:level>=4?p.a+p.b:p.both);
    case 'position-movement': {
      let r=p.heading,north=0,east=0;
      for (const [turn,n] of p.ops){
        r=(r+turn+4)%4;
        if(r===0)north+=n;else if(r===1)east+=n;else if(r===2)north-=n;else east-=n;
      }
      const h=east===0?'東西移動なし':east>0?'東'+east:'西'+(-east),v=north===0?'南北移動なし':north>0?'北'+north:'南'+(-north);
      return h+'・'+v;
    }
    case 'exclusive-logic': {
      const matches=p.names.filter(n=>p.statements.filter(s=>s.includes('どちらか')?s.includes(n):!s.includes(n)).length===p.k);
      assert.equal(matches.length,1);return matches[0];
    }
    case 'budget-optimization': {
      function top(left,remaining,budget){
        if(remaining===0)return 0;
        if(left.length<remaining)return -Infinity;
        const [first,...rest]=left,choose=first.cost<=budget?first.pt+top(rest,remaining-1,budget-first.cost):-Infinity;
        return Math.max(choose,top(rest,remaining,budget));
      }
      return String(top(p.items,p.n,p.cap));
    }
    case 'reverse-code': {
      const raw=p.codeList,original=p.mode===0?[...raw].reverse():p.mode===1?[raw.at(-1),...raw.slice(0,-1)]:[...raw.slice(1),raw[0]];
      return original.map(v=>String.fromCharCode(65+((v+8-p.shift)%8))).join('');
    }
  }
}
if(op){
 const {level,event}=op;
 for(let i=0;i<level;i++){wdStats[i]={cleared:true,best:5};iqStats[i]={cleared:true,best:5}}
 return event==='weekday'?
  (assert.ok(wdGo(level)),wd.dates.map(q=>[q.family,q.noveltyKey])):
  (assert.ok(iqGo(level)),iq.questions.map(q=>[q.family,iqNoveltyKey(q)]));
}
let calendar=0,puzzles=0,orders=0,checkedIQ=0;
for(let level=0;level<5;level++){
  let setWD=[],setIQ=[],seenWD=new Set(),seenIQ=new Set(),allWD=new Set(),allIQ=new Set();
  for(let r=0;r<160;r++){
    const dates=wdMakeQuestions(level,seenWD,5,setWD),qs=iqMake(level,seenIQ,5,setIQ);
    assert.equal(dates.length,5);assert.equal(qs.length,5);
    const w=dates.map(q=>q.family),q=qs.map(q=>q.family);
    assert.equal(new Set(w).size,5);assert.equal(new Set(q).size,5);
    assert.equal(sets(w,setWD),false);assert.equal(sets(q,setIQ),false);setWD=w;setIQ=q;
    for(const x of dates){
      assert.ok(!seenWD.has(x.noveltyKey));seenWD.add(x.noveltyKey);allWD.add(x.family);
      assert.ok(x.options.includes(x.answer));assert.equal(new Set(x.options).size,x.options.length);
      assert.ok(x.why&&x.prompt);assert.equal(x.answer,wdExpected(x));calendar++;
    }
    for(const x of qs){
      assert.ok(!seenIQ.has(iqNoveltyKey(x)));seenIQ.add(iqNoveltyKey(x));allIQ.add(x.family);
      assert.equal(new Set(x.options).size,4);assert.ok(x.options.includes(x.answer));assert.ok(x.why&&x.prompt);
      const independent=iqExpected(x,level);if(independent!==null){assert.equal(x.answer,independent);checkedIQ++}
      if(x.orderProof)orders++;
      puzzles++;
    }
  }
  assert.ok(allWD.size>=6);assert.ok(allIQ.size>=9);
  const pair1=wdMakeQuestions(level,new Set(),2),pair2=iqMake(level,new Set(),2);
  assert.equal(new Set(pair1.map(q=>q.family)).size,2);assert.equal(new Set(pair2.map(q=>q.family)).size,2);
}
const blockedCalendarFamily='day-of-date';
const calendarGenerator=wdDiverse;
wdDiverse=(level,family)=>family===blockedCalendarFamily?null:calendarGenerator(level,family);
for(let i=0;i<35;i++){
  const qs=wdMakeQuestions(0);
  assert.equal(qs.length,5);
  assert.ok(qs.every(q=>q.family!==blockedCalendarFamily));
}
wdDiverse=calendarGenerator;
const iqMaker=IQ_MAKERS[0][6];
IQ_MAKERS[0][6]=()=>({...iqMaker(),prompt:'unusable'});
for(let i=0;i<35;i++){
  const qs=iqMake(0,new Set(['unusable']),5,['constant-sequence','interleaved-sequence','relative-order','unit-rate','equivalence-groups']);
  assert.equal(qs.length,5);
  assert.ok(qs.every(q=>q.family!=='ratio-sequence'));
  assert.ok(qs.some(q=>IQ_EXTRA_FAMILIES.includes(q.family)));
}
IQ_MAKERS[0][6]=iqMaker;
wdStats[2]={cleared:true,best:5};iqStats[2]={cleared:true,best:5};
assert.ok(wdUnlocked(3)&&!wdUnlocked(4));assert.ok(iqUnlocked(3)&&!iqUnlocked(4));
for(let level=3;level<=4;level++){
  assert.equal(wdGo(level),true);
  const seen=wd.dates.map(q=>q.noveltyKey),families=wd.dates.map(q=>q.family);
  wd.dates.forEach((d,i)=>wdAnswer((wdCorrectIndex(d)+(i===0?1:0))%d.options.length));
  assert.equal(wdStats[level].cleared,false);
  assert.equal(wdGo(level),true);
  assert.ok(wd.dates.every(d=>!seen.includes(d.noveltyKey)));
  assert.equal(sets(families,wd.dates.map(q=>q.family)),false);
  wd.dates.forEach(d=>wdAnswer(wdCorrectIndex(d)));
  assert.equal(wdStats[level].best,5);assert.equal(wdStats[level].cleared,true);
  assert.equal(iqGo(level),true);
  const asked=iq.questions.map(q=>q.prompt),iqFamilies=iq.questions.map(q=>q.family);
  iq.questions.forEach((q,i)=>iqAnswer(i===0?q.options.find(o=>o!==q.answer):q.answer));
  assert.equal(iqStats[level].cleared,false);
  assert.equal(iqGo(level),true);
  assert.ok(iq.questions.every(q=>!asked.includes(q.prompt)));assert.equal(sets(iqFamilies,iq.questions.map(q=>q.family)),false);
  iq.questions.forEach(q=>iqAnswer(q.answer));
  assert.equal(iqStats[level].best,5);assert.equal(iqStats[level].cleared,true);
}
assert.equal(wdUnlocked(5),false);assert.equal(iqUnlocked(5),false);
assert.equal(wdStats[2].best,5);assert.equal(iqStats[2].best,5);
return {calendar,puzzles,orders,checkedIQ};
`);
const coverage=harness(crypto,storage,assert,null);
for(const event of ['weekday','iq'])for(let level=0;level<5;level++){
  // Evaluate a fresh page scope each time, sharing only disk. Forcing the same random stream
  // reproduces the selected family set unless the previous composition is read from disk.
  let aSeed=seed;
  const a=harness(crypto,storage,assert,{level,event});
  seed=aSeed;
  const b=harness(crypto,storage,assert,{level,event});
  assert.ok(b.some(([f])=>!a.some(([g])=>f===g)),event+' level '+level+' after reload');
  assert.ok(b.every(([,id])=>!a.some(([,old])=>id===old)));
}
console.log('PASS diverse calendar and IQ',coverage,'same-rank reload and assignment pair coverage');
