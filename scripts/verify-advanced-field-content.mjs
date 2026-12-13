import assert from 'node:assert/strict';
import {generateReception} from '../assets/mission-reception.js';
import {generateMental} from '../assets/mission-mental.js';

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
      let who,pair;
      if (q.face) {
        who=guests.filter(g=>g.face===q.face);
        pair=g=>q.prompt.includes('名前')?[g.name,g.room]:[g.topic,g.room];
      } else if (q.prompt.startsWith('話題')) {
        who=guests.filter(g=>q.prompt.includes('話題「'+g.topic+'」')&&q.prompt.includes('場所「'+g.room+'」'));
        pair=g=>[g.name,g.badge];
      } else if (q.prompt.startsWith('バッジ')) {
        who=guests.filter(g=>q.prompt.includes('「'+g.badge+'」'));
        pair=g=>[g.topic,g.room];
      } else {
        who=guests.filter(g=>q.prompt.includes('「'+g.name+'」'));
        pair=g=>[g.room,g.badge];
      }
      assert.equal(who.length,1);
      assert.equal(q.answer,pair(who[0]).join('｜'));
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
        default: assert.fail(q.prompt);
      }
    }
  }
}
for(const level of [1,2,3]) {
  assert.equal(generateReception(level).questions.length,5);
  assert.equal(generateMental(level).questions.length,5);
}
console.log('4,000 reception rounds verified: exact cue/options, portrait disjoints; 20,000 mental answers independently verified.');

