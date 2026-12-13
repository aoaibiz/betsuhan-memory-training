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
  const data = new Map();
  const clips = radioClips(transcript);
  assert.ok(clips && clips.length === (rank === 4 ? 41 : 47), 'every sentence has a Gemini recording');
  assert.ok(clips.reduce((sum, clip) => sum + clip.sec + ({comma: .14, sentence: .45, line: .8, end: 0}[clip.after]), 0) < 110);
  let updates = 0;
  for (const line of transcript.split('\n')) {
    let m = /^受付係です。(.+?)のケースは、(.+?)の(.+?)に、(.+?)へ運びます。担当は、(.+?)さんです。$/.exec(line);
    if (m) {
      assert.ok(!data.has(m[1]));
      data.set(m[1], {曜日: m[2], 時刻: m[3], 場所: m[4], 担当: m[5]});
      continue;
    }
    m = /^(?:受付係|進行係)です。(.+?)のケースの(曜日|時刻|場所|担当)だけ、(.+?)に変更します。$/.exec(line);
    if (m) {
      const target = data.get(m[1]);
      assert.notEqual(target[m[2]], m[3]);
      target[m[2]] = m[3];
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
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    let expected;
    let m = /^最終担当が「(.+?)」のケースは？$/.exec(q.prompt);
    if (m) {
      const matching = [...data].filter(([, values]) => values.担当 === m[1]);
      assert.equal(matching.length, 1);
      expected = matching[0][0] + 'のケース';
    }
    m = /^(.+?)のケースの最終(曜日|時刻|場所|担当)(?:と(曜日|時刻|場所|担当)の組み合わせは？|は.+？)$/.exec(q.prompt);
    if (m) {
      const record = data.get(m[1]);
      expected = m[3] ? record[m[2]] + '／' + record[m[3]] : record[m[2]];
    }
    if (q.prompt.includes('最も早い')) expected = ordered[0][0] + 'のケース';
    if (q.prompt.includes('最も遅い')) expected = ordered.at(-1)[0] + 'のケース';
    assert.equal(q.answer, expected, q.prompt);
    assert.ok(q.options.includes(expected));
  }
}
assert.throws(() => generateRadio(6), RangeError);
console.log('PASS: 20,000 novel advanced rounds, 100,000 answers checked from actual narration, 41/47 Gemini clips per round');
