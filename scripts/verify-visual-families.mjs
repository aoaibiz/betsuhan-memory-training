import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const logic=html.slice(html.indexOf('const esc='),html.indexOf('/* FILE 02:'));
const storage=new Map();
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
let entropy=879123, uu=0;
const fakeCrypto={getRandomValues:buf=>{entropy=(Math.imul(entropy,1664525)+1013904223)>>>0;buf[0]=entropy;return buf},randomUUID:()=>String(++uu)};
const make=()=>new Function('crypto','localStorage',logic+'\nreturn {STAGES,KEYS,drawStage,drawAssignmentMemory,memoryTrack,boardKey,answerKey}') (fakeCrypto,localStorage);
const names={key:'鍵',phone:'古い携帯',envelope:'封筒',watch:'腕時計',photo:'写真',notebook:'手帳',note:'付箋',red:'赤札',blue:'青札',green:'緑札',ivory:'白札'};
const colors={red:'赤',blue:'青',green:'緑',ivory:'白'};
const positions=['左上','右上','左中','右中','左下','右下'];
const name=o=>names[o.id];
const family=r=>r.questions.map(q=>q.family).sort().join(',');
function check(r,count){
 assert.equal(r.questions.length,count);
 assert.equal(new Set(r.questions.map(q=>q.family)).size,count);
 for(const evidence of r.boards)assert.equal(new Set(evidence.map(o=>o.id)).size,6);
 for(const q of r.questions){
   if(q.options){
     assert.equal(q.options.length,new Set(q.options).size,q.text);
     assert.ok(q.options.length>=2,q.text);
   }
   if(q.type==='choice')assert.ok(q.options.includes(q.answer),q.text);
   if(q.type==='multi'){assert.equal(q.answer.length,q.count);assert.equal(q.answer.length,new Set(q.answer).size);assert.ok(q.answer.every(a=>q.options.includes(a)),q.text);}
   const [from,to]=[...q.text.matchAll(/盤面(\d+)/g)].map(m=>+m[1]-1);
   const a=r.boards[from??0],b=r.boards[to];
   const an=a.map(name),bn=b?.map(name);
   const indexOf=n=>an.indexOf(n);
   const target=q.text.split('、').at(-1);
   const eq=(actual,expected)=>assert.deepEqual(actual,expected,q.text);
   const equalSet=(actual,expected)=>eq([...actual].sort(),[...expected].sort());
   const everyExcept=(predicate)=>q.options.forEach(v=>eq(predicate(v),v===q.answer));
   switch(q.family){
    case 'place-by-item':eq(q.answer,positions[indexOf(target.split('があった')[0])]);break;
    case 'item-by-place':eq(q.answer,an[positions.indexOf(target.split('にあった')[0])]);break;
    case 'relative-position':eq(q.answer,an[indexOf(target.split('のすぐ右')[0])+1]);break;
    case 'pair-in-row':{const row=['一番上','真ん中','一番下'].findIndex(r=>target.startsWith(r));equalSet(q.answer,an.slice(row*2,row*2+2));break;}
    case 'reconstruct-column':{const col=target[0]==='左'?0:1;eq(q.answer,[0,2,4].map(i=>an[i+col]).join(' → '));break;}
    case 'verify-layout':everyExcept(v=>v.split('、').every(part=>{const [who,where]=part.split('は');return an[positions.indexOf(where)]===who}));break;
    case 'recognize-absence':everyExcept(v=>!an.includes(v));break;
    case 'color-recall':eq(q.answer,colors[a.find(o=>o.id==='key').color]);break;
    case 'direct-digit-recall':
    case 'recognize-exact-digits':eq(q.answer,a.find(o=>name(o)===target.split('に')[0].replace('時計','腕時計')).digits);break;
    case 'item-by-code':eq(q.answer,name(a.find(o=>o.digits===target.split('が')[0])));break;
    case 'compare-stable':everyExcept(v=>an.includes(v)&&bn.indexOf(v)===indexOf(v));break;
    case 'compare-moved':equalSet(q.answer,an.filter((v,p)=>bn.includes(v)&&bn.indexOf(v)!==p));break;
    case 'new-item':everyExcept(v=>bn.includes(v)&&!an.includes(v));break;
    case 'missing-item':everyExcept(v=>an.includes(v)&&!bn.includes(v));break;
    case 'compare-changed-places':equalSet(q.answer,positions.filter((v,p)=>an[p]!==bn[p]));break;
    case 'compare-direction':{
      const v=target.split('は')[0],x=indexOf(v),y=bn.indexOf(v);
      assert.ok(x>=0&&y>=0&&x!==y,q.text);
      if(target.includes('どの段'))eq(q.answer,Math.floor(x/2)===Math.floor(y/2)?'同じ段':Math.floor(x/2)<Math.floor(y/2)?'下の段':'上の段');
      else eq(q.answer,x%2===y%2?'同じ側':y%2===0?'左側':'右側');break;
    }
    case 'compare-pair-order':{const [x,y]=target.split('の上下関係')[0].split('と');
      assert.ok(indexOf(x)>=0&&indexOf(y)>=0&&bn.includes(x)&&bn.includes(y),q.text);
      const first=Math.sign(Math.floor(indexOf(x)/2)-Math.floor(indexOf(y)/2));
      const last=Math.sign(Math.floor(bn.indexOf(x)/2)-Math.floor(bn.indexOf(y)/2));
      assert.notEqual(first,0,q.text);
      eq(q.answer,last===0?'同じ段になった':first===last?'上下の順番は同じ':'上下が逆になった');break;}
    case 'compare-same-side':everyExcept(v=>an.includes(v)&&bn.includes(v)&&indexOf(v)!==bn.indexOf(v)&&indexOf(v)%2===bn.indexOf(v)%2);break;
    case 'compare-same-row':everyExcept(v=>an.includes(v)&&bn.includes(v)&&indexOf(v)!==bn.indexOf(v)&&Math.floor(indexOf(v)/2)===Math.floor(bn.indexOf(v)/2));break;
    case 'source-by-color':eq(q.answer,'盤面'+(r.boards.findIndex(board=>board.some(o=>o.id==='key'&&colors[o.color]===q.text.split('」')[0].slice(1)))+1));break;
    case 'source-by-code':eq(q.answer,'盤面'+(r.boards.findIndex(board=>board.some(o=>o.id==='note'&&o.digits===q.text.match(/\d{4}/)[0]))+1));break;
    default:assert.fail(q.family);
   }
 }
}
let api=make();
const ranked=api.STAGES.filter(s=>s.hard||[10,5,2].includes(s.duration));
const prior=new Map(),tested=new Set();
for(let cycle=0;cycle<130;cycle++){
 if(cycle%20===0)api=make();
 // Interleave levels and genres so the per-stage family exclusion is exercised.
 for(const stage of ranked){
   const old=prior.get(stage.id),r=api.drawStage(stage);
   assert.ok(r,stage.id+' '+cycle);
   if(old){
     assert.notEqual(api.boardKey(r),api.boardKey(old),stage.id);
     assert.notEqual(api.answerKey(r),api.answerKey(old),stage.id);
     assert.notEqual(family(r),family(old),stage.id);
   }
   prior.set(stage.id,r);r.questions.forEach(q=>tested.add(q.family));
   check(r,stage.hard?.questions??{instant:4,layout:6,cipher:4,change:3}[stage.kind]);
 }
}
for(let level=0;level<5;level++){
 let old;
 for(let i=0;i<90;i++){
  if(i%20===0)api=make();
  const r=api.drawAssignmentMemory(level,old?[old]:[],old?family(old):undefined);
  assert.ok(r);
  assert.equal(r.duration,[10,5,2,3,3][level]);
  if(old)assert.notEqual(family(r),family(old));
  old=r;check(r,2);
 }
}
assert.ok(tested.size>=17,[...tested].join(','));
console.log('VISUAL FAMILIES OK: 2,600 individual + 450 assignment draws, '+tested.size+' families, reload/retry and all independently graded');
