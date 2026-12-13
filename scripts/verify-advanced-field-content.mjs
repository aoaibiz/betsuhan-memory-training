import assert from 'node:assert/strict';
import {generateReception} from '../assets/mission-reception.js';
import {generateMental} from '../assets/mission-mental.js';
import {generateRadio} from '../assets/mission-radio.js';
import {radioClips} from '../assets/radio-voice.js';

const count = s => Number(s.replaceAll(',', '').match(/\d+/)?.[0]);
const fit = (budget, spent, unit, result) => {
  assert(result * unit + spent <= budget);
  assert((result + 1) * unit + spent > budget);
};
const firstSeen={4:new Set(),5:new Set()};
let excluded=[];
for (let cycle=0; cycle<2000; cycle++) {
  for (const level of [4,5]) {
    const pack=generateReception(level,{excludePortraits:excluded});
    assert(pack && pack.cards.length===5 && pack.questions.length===5);
    assert.equal(new Set(pack.portraitIds).size,5);
    assert(pack.portraitIds.every(id=>!excluded.includes(id)));
    excluded=pack.portraitIds;
    assert(!firstSeen[level].has(pack.signature));
    firstSeen[level].add(pack.signature);
    const guests=pack.cards.map(c=>{
      const m=/^話題：(.+)。場所：([^。]+)(?:。バッジ：(.+))?$/.exec(c.fact);
      assert(m);
      return {name:c.name,face:c.face,topic:m[1],room:m[2],badge:m[3]};
    });
    assert.equal(new Set(guests.map(g=>g.room)).size,5);
    if(level===5) assert.equal(new Set(guests.map(g=>g.badge)).size,5);
    for(const q of pack.questions){
      assert.equal(q.options.length,4);
      assert.equal(new Set(q.options).size,4);
      assert(q.options.includes(q.answer));
      const p=guests.find(g=>g.face===q.face);
      const cue=label=>q.prompt.includes('「'+label+'」');
      const before=key=>guests[guests.findIndex(g=>cue(g[key]))-1];
      const next=key=>guests[guests.findIndex(g=>cue(g[key]))+1];
      const photo=(g)=>Object.keys(q.faceOptions).find(k=>q.faceOptions[k]===g.face);
      let answer;
      switch(q.family){
        case 'face-to-room-pair': answer=[p.name,p.room].join('｜'); break;
        case 'detail-to-room-pair': {const g=guests.find(g=>cue(g.topic)); answer=[g.name,g.room].join('｜'); break;}
        case 'room-to-face': answer=photo(guests.find(g=>cue(g.room))); break;
        case 'room-to-detail': answer=guests.find(g=>cue(g.room)).topic; break;
        case 'relative-room': answer=before('room').room; break;
        case 'detail-to-badge-pair': {const g=guests.find(g=>cue(g.topic)); answer=[g.name,g.badge].join('｜'); break;}
        case 'badge-to-detail-pair': {const g=guests.find(g=>cue(g.badge)); answer=[g.topic,g.room].join('｜'); break;}
        case 'badge-to-face': answer=photo(guests.find(g=>cue(g.badge))); break;
        case 'relative-badge-pair': {const g=next('badge'); answer=[g.room,g.badge].join('｜'); break;}
        case 'crosscheck': assert(!guests.some(g=>cue(g.room)&&cue(g.badge)));answer='該当者なし'; break;
        case 'detail-to-name': answer=guests.find(g=>cue(g.topic)).name; break;
        case 'name-to-detail': answer=guests.find(g=>cue(g.name)).topic; break;
        case 'face-to-detail': answer=p.topic; break;
        case 'face-pair': answer=[p.name,p.topic].join('｜'); break;
        case 'detail-to-face': answer=photo(guests.find(g=>cue(g.topic))); break;
        case 'between': {const at=guests.flatMap((g,i)=>cue(g.name)?[i]:[]);assert.equal(at[1]-at[0],2);answer=guests[at[0]+1].topic;break;}
        default: assert.fail(q.family);
      }
      assert.equal(q.answer,answer,q.prompt);
    }
    const math=generateMental(level);
    const deep=level===5;
    assert.equal(math.questions.length,5);
    assert.equal(new Set(math.questions.map(q=>q.prompt)).size,5);
    for(const q of math.questions){
      assert.equal(q.numberInput,true);
      assert.match(q.answer,/^\d+$/);
      assert.deepEqual(q.options,[]);
      assert(q.presentation.ask && q.explanation);
      const n=q.presentation.facts.map(({value})=>count(value));
      const y=Number(q.answer);
      switch(q.presentation.ask.split('。')[0]){
        case '途中で増員する契約': {
          const gross=n[0]*(n[1]*12+n[3]*(12-n[2]));
          assert.equal(y,deep?n[6]-gross*(100-n[5])/100:gross);break;
        }
        case '二段階値引きの決裁': {
          if(deep) assert.equal(y*(100-n[0])*(100-n[1])/10000+n[2],n[3]);
          else assert.equal(y,n[0]*(100-n[1])*(100-n[2])/10000+n[3]);
          break;
        }
        case '契約の分岐点': {
          const advantage=m=>(n[2]-n[0])*m-n[1];
          if(deep){assert(advantage(y)>=n[4]);assert(advantage(y-1)<n[4]);}
          else assert.equal(advantage(y),0);
          break;
        }
        case '段階料金の発注': {
          const limit=Number(q.presentation.facts[1].label.match(/～(\d+)個/)[1]);
          const spent=n[0]+limit*n[1];
          if(deep) fit(n[3],spent-limit*n[2],n[2],y);
          else assert.equal(y,spent+(n[3]-limit)*n[2]);
          break;
        }
        case '返品と代替品': {
          const pairs=q.presentation.facts[0].value.replaceAll(',','').match(/\d+/g).map(Number);
          const price=pairs.at(-1);
          const replacement=Number(q.presentation.facts[3].value.replaceAll(',','').match(/\d+/g).at(-1));
          const spent=price*pairs[0]-price*n[1]*n[2]/100+n[1]*replacement+n[4];
          if(deep) fit(n[5],spent,replacement,y);
          else assert.equal(y,spent);
          break;
        }
        case '立替金の残高': assert.equal(y,n[0]-n[1]-n[2]+n[3]); break;
        case '請求額から単価を逆算': assert.equal(y*n[1]*(100-n[3])/100+n[2],n[0]); break;
        case '予算で揃えられる最大個数': {
          assert.equal(y%n[2],0); const cost=n[3]+y/n[2]*n[1];
          assert(cost<=n[0]&&cost+n[1]>n[0]);break;
        }
        case '平均支出の条件': assert.equal((n[2]+y)/n[0],n[1]); break;
        case '対象外を見分ける値引き': assert.equal(y,n[0]*(100-n[2])/100+n[1]+n[3]);break;
        default: assert.fail(q.prompt);
      }
    }
  }
}
for(const level of [1,2,3]) {
  assert.equal(generateReception(level).questions.length,5);
  assert.equal(generateMental(level).questions.length,5);
}
for(const make of [generateReception,generateRadio,generateMental]) {
 for(const level of [1,2,3,4,5]){
  const combinations=new Set(),families=new Set();
  for(let round=0;round<350;round++){
   const pack=make(level),qs=pack.questions;
   assert.equal(qs.length,5);
   assert.equal(new Set(qs.map(q=>q.family)).size,5);
   combinations.add(qs.map(q=>q.family).sort().join(','));
   if(make===generateRadio)assert(radioClips(pack.transcript)?.length);
   for(const q of qs){
    assert(q.family&&q.prompt&&q.explanation);families.add(q.family);
    if(q.numberInput){ assert.match(q.answer,/^\d+$/);assert.equal(q.options.length,0); }
    else { assert(q.options.length>=2);assert.equal(q.options.length,new Set(q.options).size);assert(q.options.includes(q.answer)); }
   }
  }
  assert(families.size>=6&&combinations.size>=6,make.name+' level '+level+': '+families.size+' families; '+combinations.size+' combinations');
 }
}
console.log('All 15 mission/tier combos: ≥6 families and retry compositions. 4,000 reception rounds verified: exact cue/options, portrait disjoints; 20,000 mental answers independently verified.');

for(let i=0;i<500;i++)for(const level of [1,2,3]){
 const reception=generateReception(level);
 const names=reception.cards.map(c=>c.name),pByFace=face=>reception.cards.find(c=>c.face===face);
 const optionFace=(p,q)=>Object.keys(q.faceOptions).find(o=>q.faceOptions[o]===p.face);
 for(const q of reception.questions){
  const cue=x=>q.prompt.includes('「'+x+'」');
  const cueName=reception.cards.find(x=>cue(x.name)),cueFact=reception.cards.find(x=>cue(x.fact));
  const current=pByFace(q.face);
  let expected;
  switch(q.family){
    case 'face-to-name': expected=current.name;break;
    case 'name-to-face': expected=optionFace(cueName,q);break;
    case 'position': expected=names[Number(q.prompt.match(/(\d)番目/)[1])-1];break;
    case 'neighbor': expected=names[names.indexOf(cueName.name)+(q.prompt.includes('すぐ前')?-1:1)];break;
    case 'sequence-check': {
     const ordered=q.options.filter(o=>{const [a,b]=o.split(' → ');return names.indexOf(a)<names.indexOf(b)});
     assert.equal(ordered.length,1);expected=ordered[0];break;
    }
    case 'exclusion': {const missing=q.options.filter(o=>!names.includes(o));assert.equal(missing.length,1);expected=missing[0];break;}
    case 'detail-to-name': expected=cueFact.name;break;
    case 'name-to-detail': expected=cueName.fact;break;
    case 'face-to-detail': expected=current.fact;break;
    case 'face-pair': expected=current.name+'｜'+current.fact;break;
    case 'detail-to-face': expected=optionFace(cueFact,q);break;
    case 'between': {const at=names.flatMap((n,i)=>cue(n)?[i]:[]);assert.equal(at[1]-at[0],2);expected=reception.cards[at[0]+1].fact;break;}
    default:assert.fail(q.family);
  }
  assert.equal(q.answer,expected,q.prompt);
 }
 const math=generateMental(level);
 for(const q of math.questions){
  const n=q.presentation.facts.map(({value})=>count(value));
  const y=count(q.answer);
  let expected;
  switch(q.family){
   case 'budget-fit': {
    const [unit,people,months,...rest]=n;
    const total=unit*people*12*(100-(level>=2?rest[0]:0))/100,cap=n.at(-1);
    if(level===3)expected=Math.abs(cap-total);
    else {assert.equal(q.answer,cap>=total?'予算内':'予算超過');continue;}
    break;
   }
   case 'sum-line-items': expected=n[0]*n[1]+n[2]*n[3]+(n[4]??0);break;
   case 'discount-forward':expected=n[0]*(100-n[1])/100+(n[2]??0);break;
   case 'proportion':expected=n[1]/Number(q.presentation.facts[1].label.match(/^\d+/)[0])*Number(q.presentation.ask.match(/^\d+/)[0]);break;
   case 'compare-contracts': {
    const a=n[0]*n.at(-1)+(level>=2?n[1]:0), b=n.at(-2)*n.at(-1);
    if(level===3)expected=Math.abs(a-b);
    else {assert.equal(q.answer,a<b?'A':'B');continue;}
    break;
   }
   case 'ledger-net':expected=n[0]-n[1]-(n[2]??0);break;
   case 'reverse-invoice':expected=(n[0]-(n[2]??0))/n[1];break;
   case 'discrete-capacity':expected=Math.floor((n[0]-(n[3]??0))/n[1])*n[2];break;
   case 'average-target':expected=n[1]*n[0]-n[2];break;
   case 'partwise-rate':expected=n[0]*(100-n[2])/100+n[1]+n[3];break;
   default:assert.fail(q.family);
  }
  assert.equal(y,expected,q.prompt);
 }
}
console.log('15,000 lower-tier reception and mental answers independently verified.');
