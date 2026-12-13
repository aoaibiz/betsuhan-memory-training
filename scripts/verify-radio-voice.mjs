// 無線傍受の音声(Gemini TTS の部品の音声)の検査。
// 1) 部品の表: 全難易度の問題文が部品だけで組める・部品のファイルが全部ある・mp3 である・部品が無い文は null(不採点)。
// 2) 本物のブラウザで再生: 問題の生成→音声を聞く→部品の mp3 を読み込み Web Audio で順に鳴らす→問題→回答→結果。鳴った順番と時刻を測る。
// 3) 音声が欠けた時: 部品の取得に失敗した回は不採点の画面になり、成績は変わらない。
// 環境: PLAYWRIGHT_MODULE / BROWSER(chromium|webkit・既定 chromium)/ CHROME_EXECUTABLE(任意)・EVIDENCE_DIR(任意: 測った順番と時刻を JSON で残す)。
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const root = new URL('../', import.meta.url);
const {RADIO_VOICE, radioClips} = await import(new URL('assets/radio-voice.js', root).href);
const {generateRadio} = await import(new URL('assets/mission-radio.js', root).href);

// ---- 1) 部品の表
const keys = Object.keys(RADIO_VOICE.parts);
assert.equal(keys.length, 152, '部品の数(mission-radio.js の語の表から作った 152)');
for (const a of keys) for (const b of keys) if (a !== b) assert.ok(!b.startsWith(a), '部品が別の部品の頭になっている: ' + a);
let bytes = 0;
for (const [text, [file, sec]] of Object.entries(RADIO_VOICE.parts)) {
  assert.match(file, /^[a-z0-9-]+$/);
  const data = await readFile(new URL('assets/radio-voice/' + file + '.mp3', root));
  assert.ok(data.length > 1500, 'mp3 が小さすぎる: ' + file);
  assert.notEqual(data.subarray(0, 3).toString('latin1'), 'ID3', '付帯情報なしの mp3: ' + file);
  assert.equal(data[0], 0xff, 'mp3 の frame sync: ' + file);
  assert.equal(data[1] & 0xfe, 0xfa, 'MPEG-1 Layer III: ' + file);
  assert.ok(sec >= 0.4 && sec <= 6, '長さ ' + file + ' ' + sec);
  assert.ok(text.endsWith('、') || text.endsWith('。'), '部品は句読点で終わる: ' + text);
  bytes += data.length;
}
let rounds = 0, linesSeen = 0;
const used = new Set();
for (let i = 0; i < 30000; i++) {
  const level = 1 + (i % 5);
  const pack = generateRadio(level);
  const clips = radioClips(pack.transcript);
  assert.ok(clips, '部品で組めない文: ' + pack.transcript);
  const byFile = Object.fromEntries(Object.entries(RADIO_VOICE.parts).map(([t, [f]]) => ['assets/radio-voice/' + f + '.mp3', t]));
  assert.equal(clips.map(c => byFile[c.src]).join(''), pack.transcript.replaceAll('\n', ''));
  const lines = pack.transcript.split('\n').length;
  assert.equal(clips.filter(c => c.after === 'line').length, lines - 1);
  assert.equal(clips.at(-1).after, 'end');
  assert.equal(clips.filter(c => c.after === 'end').length, 1);
  clips.forEach(c => used.add(c.src));
  rounds++; linesSeen += lines;
}
assert.equal(used.size, 152, '全部の部品がどこかの問題で使われる');
assert.equal(radioClips(''), null);
assert.equal(radioClips('未知の連絡です。'), null);
assert.equal(radioClips(generateRadio(1).transcript + '追加の連絡です。'), null);
assert.equal(radioClips(generateRadio(2).transcript.replace('のケースは、', 'のケースは')), null);
console.log('parts ok: 152 parts, ' + bytes + ' bytes, ' + rounds + ' rounds / ' + linesSeen + ' lines covered, missing part -> null');

// ---- 2) 3) 本物のブラウザ
const engines = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright'), engine = process.env.BROWSER || 'chromium';
const served = [];
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path !== '/' && !/^\/assets\/(?:radio-voice\/)?[a-z0-9_.-]+$/i.test(path)) { res.writeHead(404).end(); return; }
  const file = path === '/' ? 'index.html' : path.slice(1);
  const types = {html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', mp3: 'audio/mpeg', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png'};
  try { const data = await readFile(new URL(file, root)); served.push(file); res.writeHead(200, {'Content-Type': types[file.split('.').at(-1)] || 'application/octet-stream'}).end(data); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const evidence = {at: new Date().toISOString(), rounds: []};
let browser;
try {
  browser = await engines[engine].launch({headless: true, ...(engine === 'chromium' && process.env.CHROME_EXECUTABLE ? {executablePath: process.env.CHROME_EXECUTABLE} : {})});
  evidence.browser = engine + ' ' + browser.version();
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.addInitScript(() => {
    window.radioProbe = {starts: [], ended: [], speak: 0};
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, ...rest) {
      const rec = {when, dur: this.buffer && this.buffer.duration, scheduledAt: this.context.currentTime};
      radioProbe.starts.push(rec);
      this.addEventListener('ended', () => { rec.endedCtx = this.context.currentTime; rec.endedWall = performance.now(); radioProbe.ended.push(rec); });
      return start.call(this, when, ...rest);
    };
    if (window.speechSynthesis) window.speechSynthesis.speak = () => { radioProbe.speak++; };
  });
  const action = (a, s = '') => page.locator('button[data-action="' + a + '"]' + s);
  const go = async (n) => {
    if(await page.locator('#app').getAttribute('data-page')!=='home')await page.locator('nav button[data-action=home]:visible').first().click();
    await page.locator('.command-entry[data-action=mission]').click();
    await page.locator('.mission-card[data-event="radio"]').click();
    await action('brief-open', '[data-stage="' + n + '"]').click();
    await action('event-start', '[data-stage="' + n + '"]').click();
    await page.locator('#app[data-page=field-play]').waitFor();
  };
  await page.goto(base);
  await page.waitForFunction(() => !!window.BetsuhanMissionContent);
  const levels = (process.env.RADIO_TEST_LEVELS || "1,2,3").split(",").map(v => Number(v) - 1);
  assert.ok(levels.length && levels.every(i => Number.isInteger(i) && i >= 0 && i < 5));
  for (const level of levels) {
    // 前の難易度を合格にして解放する(成績の形は index.html と同じ)
    await page.evaluate(level => { const k = 'betsuhan-field-v1-radio-records', d = JSON.parse(localStorage.getItem(k) || '{}'); for (let i = 0; i < level; i++) d[i] = {best: 5, last: 5, cleared: true, at: Date.now()}; localStorage.setItem(k, JSON.stringify(d)); }, level);
    await page.reload(); await page.waitForFunction(() => !!window.BetsuhanMissionContent);
    await go(level);
    const transcript = await page.evaluate(() => fieldRound.pack.transcript);
    const clips = await page.evaluate(t => window.BetsuhanMissionContent.radioClips(t), transcript);
    assert.ok(clips && clips.length > 5);
    await page.evaluate(() => { radioProbe.starts = []; radioProbe.ended = []; });
    const t0 = Date.now();
    await action('field-show').click();
    assert.equal(await page.evaluate(t => document.body.textContent.includes(t.split('\n')[1]), transcript), false, '聞いている間に文を出さない');
    await page.locator('.iq-prompt').waitFor({timeout: 120000});
    const wall = (Date.now() - t0) / 1000;
    const probe = await page.evaluate(() => radioProbe);
    assert.equal(probe.speak, 0, '端末の読み上げを使わない');
    assert.equal(probe.starts.length, clips.length, '部品の数だけ鳴らす');
    assert.equal(probe.ended.length, clips.length, '全部の部品が鳴り終わってから問題');
    const gapOf = c => ({comma: .14, sentence: .45, line: .8, end: 0}[c.after] * [1.3, 1.15, 1, 1, 1][level]);
    let expectedEnd = probe.starts[0].when;
    probe.starts.forEach((s, i) => {
      assert.ok(Math.abs(s.when - expectedEnd) < 0.002, '順番と間: ' + i);
      assert.ok(Math.abs(s.dur - clips[i].sec) < 0.08, '長さ(表とデコード後): ' + clips[i].src + ' ' + s.dur + ' ' + clips[i].sec);
      expectedEnd = s.when + s.dur + gapOf(clips[i]);
    });
    const audioSec = probe.starts.at(-1).when + probe.starts.at(-1).dur - probe.starts[0].when;
    const lastEnded = probe.ended.reduce((m, r) => Math.max(m, r.endedCtx), 0);
    assert.ok(lastEnded >= probe.starts.at(-1).when + probe.starts.at(-1).dur - 0.05, '最後の部品が最後まで鳴った');
    assert.ok(wall >= audioSec - 0.5 && wall <= audioSec + 15, '実時間 ' + wall + ' / 音 ' + audioSec);
    // 回答(全問正解)→ 結果
    for (let i = 0; i < 5; i++) {
      const q = await page.evaluate(() => fieldRound.pack.questions[fieldRound.answers.length]);
      await action('field-answer').nth(q.options.indexOf(q.answer)).click();
    }
    assert.match(await page.locator('.verdict').innerText(), /合格/);
    const saved = await page.evaluate(level => JSON.parse(localStorage.getItem('betsuhan-field-v1-radio-records'))[level], level);
    assert.equal(saved.cleared, true); assert.equal(saved.last, 5);
    evidence.rounds.push({level, lines: transcript.split('\n').length, parts: clips.length, audio_sec: +audioSec.toFixed(3), wall_sec: +wall.toFixed(3),
      order: probe.starts.map((s, i) => ({src: clips[i].src, start: +(s.when - probe.starts[0].when).toFixed(3), dur: +s.dur.toFixed(3), after: clips[i].after}))});
    console.log('level ' + level + ': ' + clips.length + ' parts played in order, audio ' + audioSec.toFixed(2) + 's, wall ' + wall.toFixed(2) + 's, 5/5 recorded');
  }
  // 3) 音声が欠けた時(部品の取得の失敗)= 不採点・成績は変わらない
  const before = await page.evaluate(() => localStorage.getItem('betsuhan-field-v1-radio-records'));
  await page.route('**/assets/radio-voice/**', r => r.abort());
  await go(0);
  await action('field-show').click();
  await page.getByText('この回は採点しません。').waitFor({timeout: 10000});   // the failure is immediate, well before the 15 s start limit
  assert.match(await page.locator('main').innerText(), /再生できません/);
  assert.equal(await action('field-answer').count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('betsuhan-field-v1-radio-records')), before);
  await page.unroute('**/assets/radio-voice/**');
  evidence.missing_audio = 'route abort -> 不採点の画面・回答なし・成績は同じ';
  console.log('missing audio: not scored, records unchanged');
  assert.deepEqual(errors, []);
  evidence.served_mp3 = served.filter(f => f.startsWith('assets/radio-voice/')).length;
  if (process.env.EVIDENCE_DIR) await writeFile(process.env.EVIDENCE_DIR + '/radio-playback-' + engine + '.json', JSON.stringify(evidence, null, 1));
  console.log('PASS radio voice (' + engine + '): ' + evidence.rounds.map(r => r.parts).join('/') + ' parts, real decode + Web Audio order/timing, missing audio not scored');
} finally { await browser?.close(); server.close(); }
