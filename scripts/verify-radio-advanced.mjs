import assert from 'node:assert/strict';
import {generateRadio} from '../assets/mission-radio.js';
import {radioClips} from '../assets/radio-voice.js';

const days = '月曜日 火曜日 水曜日 木曜日 金曜日 土曜日 日曜日'.split(' ');
const times = '午前九時 午前十時 午前十一時 午後一時 午後二時 午後三時 午後四時'.split(' ');
const seen = new Set();
for (let i = 0; i < 20000; i++) {
  const rank = 4 + (i % 2);
  const {transcript, questions, signature} = generateRadio(rank);
  assert.ok(!seen.has(signature), 'no repeated evidence');
  seen.add(signature);
  const data = new Map(), original = new Map(), changed=[];
  const clips = radioClips(transcript);
  assert.ok(clips && clips.length === (rank === 4 ? 41 : 47), 'every sentence has a Gemini recording');
  assert.ok(clips.reduce((sum, clip) => sum + clip.sec + ({comma: .14, sentence: .45, line: .8, end: 0}[clip.after]), 0) < 110);
  let updates = 0;
  for (const line of transcript.split('\n')) {
    let m = /^受付係です。(.+?)のケースは、(.+?)の(.+?)に、(.+?)へ運びます。担当は、(.+?)さんです。$/.exec(line);
    if (m) {
      assert.ok(!data.has(m[1]));
      data.set(m[1], {曜日: m[2], 時刻: m[3], 場所: m[4], 担当: m[5]});
      original.set(m[1],{...data.get(m[1])});
      continue;
    }
    m = /^(?:受付係|進行係)です。(.+?)のケースの(曜日|時刻|場所|担当)だけ、(.+?)に変更します。$/.exec(line);
    if (m) {
      const target = data.get(m[1]);
      assert.notEqual(target[m[2]], m[3]);
      target[m[2]] = m[3];
      changed.push([m[1],m[2],m[3]]);
      updates++;
    }
  }
  assert.equal(data.size, 4);
  assert.equal(updates, rank === 4 ? 6 : 8);
  const ordered = [...data].sort(([, a], [, b]) =>
    days.indexOf(a.曜日) * 7 + times.indexOf(a.時刻) - days.indexOf(b.曜日) * 7 - times.indexOf(b.時刻));
  if (rank === 5) {
    assert.ok(ordered[0][1].曜日 === ordered[1][1].曜日 || ordered[2][1].曜日 === ordered[3][1].曜日,
      'times must decide one of the earliest/latest questions');
    assert.equal(new Set([...data.values()].map(entry => entry.時刻)).size, 4);
  }
  assert.equal(questions.length, 5);
  assert.equal(new Set(questions.map(q => q.prompt)).size, 5);
  for (const q of questions) {
    assert.ok(q.options.length>=2 && q.options.length<=4);
    assert.equal(new Set(q.options).size, q.options.length);
    let expected;
    let m = /^最終(?:の)?(曜日|時刻|場所|担当)が「(.+?)」(?:なの)?(のケース|はどのケース)は？$/.exec(q.prompt) ??
      /^最終の(曜日|時刻|場所|担当)が「(.+?)」なのはどのケース？$/.exec(q.prompt);
    if (m) {
      const matching = [...data].filter(([, values]) => values[m[1]] === m[2]);
      assert.equal(matching.length, 1);
      expected = matching[0][0] + 'のケース';
    }
    m = /^(.+?)のケースの最終(曜日|時刻|場所|担当)(?:と(曜日|時刻|場所|担当)の組み合わせは？|は.+？)$/.exec(q.prompt);
    if (m) expected = m[3] ? data.get(m[1])[m[2]] + '／' + data.get(m[1])[m[3]] : data.get(m[1])[m[2]];
    if (q.prompt.includes('最も早い')) expected = ordered[0][0] + 'のケース';
    if (q.prompt.includes('最も遅い')) expected = ordered.at(-1)[0] + 'のケース';
    if(q.family==='initial-order'){
      const chronological=[...original].sort(([,a],[,b])=>days.indexOf(a.曜日)*7+times.indexOf(a.時刻)-days.indexOf(b.曜日)*7-times.indexOf(b.時刻));
      expected=chronological[0][0]+'のケース';
    }
    if(q.family==='first-change'||q.family==='last-change'){
      const [c,k]=q.family==='first-change'?changed[0]:changed.at(-1); expected=c+'のケースの'+k;
    }
    if(q.family==='unchanged'){
      const yes=q.options.filter(o=>!changed.some(([c,k])=>o===c+'のケースの'+k));assert.equal(yes.length,1,q.prompt);expected=yes[0];
    }
    if(q.family==='initial-value'||q.family==='intermediate-value'){
      const [,c,k]=/^(.+?)のケースの(曜日|時刻|場所|担当)/.exec(q.prompt);
      expected=q.family==='initial-value'?original.get(c)[k]:changed.find(x=>x[0]===c&&x[1]===k)[2];
    }
    if(q.family==='parallel-field'){
      const [,c,,k]=/^(.+?)のケースの(曜日|時刻|場所|担当)が変更された連絡がありました。最後に有効な(曜日|時刻|場所|担当)は？$/.exec(q.prompt);
      expected=data.get(c)[k];
    }
    assert.equal(q.answer, expected, q.prompt);
    assert.ok(q.options.includes(expected));
  }
}
assert.throws(() => generateRadio(6), RangeError);
console.log('PASS: 20,000 novel advanced rounds, 100,000 answers checked from actual narration, 41/47 Gemini clips per round');

for(let i=0;i<1000;i++)for(const rank of [1,2,3]){
 const {transcript,questions}=generateRadio(rank);
 const data=new Map(),initial=new Map(),changes=[];
 for (const line of transcript.split('\n')) {
  let m=/^(?:受付係です。)?(.+?)のケースは、(.+?曜日)(?:の(.+?時))?に、(.+?)へ運びます。(?:担当は、(.+?)さんです。)?$/.exec(line);
  if(m){const rec={曜日:m[2],時刻:m[3],場所:m[4],担当:m[5]};data.set(m[1],rec);initial.set(m[1],{...rec});continue;}
  m=/^(?:(?:進行係|受付係)です。)?(.+?)のケースの(曜日|時刻|場所|担当)だけ、(.+?)に変更します。$/.exec(line);
  if(m){changes.push([m[1],m[2],m[3]]);data.get(m[1])[m[2]]=m[3];}
 }
 assert.equal(data.size,rank===1?2:3);
 assert.equal(changes.length,[0,1,2,4][rank]);
 for(const q of questions){
  let expected,m;
  switch(q.family){
   case 'final-update':
   case 'retained-value':
    m=/^(.+?)のケースの最終(曜日|時刻|場所|担当)/.exec(q.prompt);
    expected=data.get(m[1])[m[2]];
    assert.equal(changes.some(([c,k])=>c===m[1]&&k===m[2]),q.family==='final-update');
    break;
   case 'first-change':
   case 'last-change': {const [c,k]=q.family==='first-change'?changes[0]:changes.at(-1);expected=c+'のケースの'+k;break;}
   case 'initial-value':
   case 'intermediate-value':
    m=/^(.+?)のケースの(曜日|時刻|場所|担当)/.exec(q.prompt);
    expected=q.family==='initial-value'?initial.get(m[1])[m[2]]:changes.find(([c,k])=>c===m[1]&&k===m[2])[2];break;
   case 'unchanged': {const yes=q.options.filter(o=>!changes.some(([c,k])=>o===c+'のケースの'+k));assert.equal(yes.length,1,q.prompt);expected=yes[0];break;}
   case 'reverse-lookup': {
    m=/^最終の(曜日|時刻|場所|担当)が「(.+?)」/.exec(q.prompt);
    const matching=[...data].filter(([,v])=>v[m[1]]===m[2]);assert.equal(matching.length,1);expected=matching[0][0]+'のケース';break;
   }
   case 'initial-order': expected=[...initial].sort(([,a],[,b])=>days.indexOf(a.曜日)-days.indexOf(b.曜日))[0][0]+'のケース';break;
   case 'parallel-field':
    m=/^(.+?)のケースの(曜日|時刻|場所|担当)が変更された連絡がありました。最後に有効な(曜日|時刻|場所|担当)は？$/.exec(q.prompt);
    expected=data.get(m[1])[m[3]];break;
   case 'pair-reconstruct':
    m=/^(.+?)のケースの最終(曜日|時刻|場所|担当)と(曜日|時刻|場所|担当)の組み合わせは？$/.exec(q.prompt);
    expected=data.get(m[1])[m[2]]+'／'+data.get(m[1])[m[3]];break;
   default: assert.fail(q.family);
  }
  assert.equal(q.answer,expected,q.prompt);
 }
}
console.log('PASS: 15,000 lower-tier radio answers independently verified');
