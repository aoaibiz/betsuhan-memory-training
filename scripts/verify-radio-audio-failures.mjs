// 無線傍受の音声の失敗の扱い(時計を止めたブラウザ・Web Audio は差し替え・部品の mp3 は本物を配る)。
// 未開始(resume が返らない)・欠損(部品が無い/取得の失敗/デコードの失敗)・中断(読み込み中/再生中)・遅れて来た callback・
// 同期の例外・開始待ちと再生完了の 2 つの見張り。どれも不採点(成績を書かない)になり、既存の「新しい問題でやり直し」へ進める事を確かめる。
// 実機の再現ではない(AudioContext は差し替え・時間は Playwright の時計)。測った時間は EVIDENCE_DIR/radio-failures.json に残す。
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../', import.meta.url);
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path !== '/' && !/^\/assets\/(?:radio-voice\/)?[a-z0-9_.-]+$/i.test(path)) { res.writeHead(404).end(); return; }
  const file = path === '/' ? 'index.html' : path.slice(1);
  const types = {html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', mp3: 'audio/mpeg', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png'};
  try { const data = await readFile(new URL(file, root)); res.writeHead(200, {'Content-Type': types[file.split('.').at(-1)] || 'application/octet-stream'}).end(data); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const KEY = 'betsuhan-field-v1-radio-records';
const evidence = {at: new Date().toISOString(), note: '実機の再現ではない(AudioContext の差し替えと Playwright の時計)', cases: {}};
let browser;
try {
  browser = await chromium.launch({headless: true, ...(process.env.CHROME_EXECUTABLE ? {executablePath: process.env.CHROME_EXECUTABLE} : {})});
  const page = await browser.newPage({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.clock.install();
  await page.addInitScript(() => {
    // 差し替えの AudioContext: cfg で resume の保留・同期の例外・デコードの失敗を起こす。
    window.radioMock = {cfg: {resume: 'ok'}, sources: [], contexts: [], pendingResumes: [], handlers: []};
    class Ctx {
      constructor() { if (radioMock.cfg.ctorThrows) throw new Error('ctor'); this.currentTime = 0; this.state = radioMock.cfg.resume === 'ok' ? 'running' : 'suspended'; this.destination = {}; this.closed = false; radioMock.contexts.push(this); }
      resume() {
        if (radioMock.cfg.resume === 'throw') throw new Error('resume sync');
        if (radioMock.cfg.resume === 'pending') return new Promise(ok => radioMock.pendingResumes.push(() => { this.state = 'running'; ok(); }));
        this.state = 'running'; return Promise.resolve();
      }
      close() { this.closed = true; return Promise.resolve(); }
      decodeAudioData(data, ok, no) {
        if (radioMock.cfg.decodeFail) { const e = new Error('decode'); if (no) no(e); return Promise.reject(e); }
        const b = {duration: 1, bytes: data.byteLength}; if (ok) ok(b); return Promise.resolve(b);
      }
      createBufferSource() {
        if (radioMock.cfg.createThrows) throw new Error('create');
        let h = null;
        const s = {connect() {}, start(t) { if (radioMock.cfg.startThrows) throw new Error('start'); this.when = t; radioMock.sources.push(this); }, stop() { this.stopped = true; }};
        Object.defineProperty(s, 'onended', {get() { return h; }, set(v) { h = v; if (v) radioMock.handlers.push(v); }});
        return s;
      }
    }
    window.AudioContext = Ctx; window.webkitAudioContext = Ctx;
    if (window.speechSynthesis) window.speechSynthesis.speak = () => { radioMock.speak = (radioMock.speak || 0) + 1; };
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
  const settle = () => page.evaluate(async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); });
  // polled from node in real time (the page clock is paused: only clock.runFor fires the page's timers)
  const waitReal = async (pred, arg, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(pred, arg)) return Date.now() - t0; await new Promise(r => setTimeout(r, 25)); } return null; };
  const phase = () => page.evaluate(() => fieldRound.phase);
  const records = () => page.evaluate(k => localStorage.getItem(k), KEY);
  // fresh round: reload, unlock up to `level`, set the mock, start the round (not yet listening)
  const fresh = async (level, cfg) => {
    await page.goto(base); await page.waitForFunction(() => !!window.BetsuhanMissionContent);
    await page.evaluate(level => { const k = 'betsuhan-field-v1-radio-records', d = JSON.parse(localStorage.getItem(k) || '{}'); for (let i = 0; i < level; i++) d[i] = {best: 5, last: 5, cleared: true, at: 1}; localStorage.setItem(k, JSON.stringify(d)); }, level);
    await page.reload(); await page.waitForFunction(() => !!window.BetsuhanMissionContent);
    await page.evaluate(cfg => { radioMock.cfg = {resume: 'ok', ...cfg}; }, cfg);
    await go(level);
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));   // from here the page's timers fire only with clock.runFor
    return {before: await records(), signature: await page.evaluate(() => fieldRound.pack.signature), clips: await page.evaluate(() => window.BetsuhanMissionContent.radioClips(fieldRound.pack.transcript).length)};
  };
  // not scored + the existing retry flow gives a new problem
  const notScored = async (name, s, pattern) => {
    assert.equal(await records(), s.before, name + ': 成績は変わらない');
    assert.equal(await action('field-answer').count(), 0, name + ': 問題は出ない');
    assert.match(await page.locator('main').innerText(), pattern, name);
    const btn = action('event-start', '[data-event="radio"]');
    assert.equal(await btn.count(), 1, name + ': やり直しのボタン');
    await btn.click();
    assert.equal(await phase(), 'ready', name + ': 新しい問題の準備');
    assert.notEqual(await page.evaluate(() => fieldRound.pack.signature), s.signature, name + ': 新しい問題');
  };
  const audioError = /再生できませんでした[\s\S]*この回は採点しません。/;
  const interrupted = /任務が中断されました[\s\S]*見聞きした問題は採点しません。/;
  const stepUntil = async (pred, step, max) => { let t = 0; while (t < max) { await page.clock.runFor(step); t += step; await settle(); if (await page.evaluate(pred)) return t; } return null; };

  // 1) 未開始: resume が返らない(上級= 30 部品)。部品を始めず「音声を受信中」+ 読み込み中の表示のまま待ち、開始待ちの見張りで不採点。
  {
    const s = await fresh(2, {resume: 'pending'});
    assert.equal(s.clips, 30);
    await action('field-show').click(); await settle();
    const heading = await page.locator('[data-field-focus]').innerText(), status = await page.locator('.field-audio-status').innerText();
    const waited = await stepUntil(() => fieldRound.phase !== 'listen', 50, 120000);
    evidence.cases.not_started = {clips: 30, heading, status, waited_ms: waited, sources_started: await page.evaluate(() => radioMock.sources.length)};
    console.log('未開始(resume 保留・30 部品): 表示「' + heading + '」「' + status + '」・不採点までの待ち ' + (waited / 1000).toFixed(2) + ' 秒・始めた部品 ' + evidence.cases.not_started.sources_started);
    if (process.env.EVIDENCE_DIR) await writeFile(process.env.EVIDENCE_DIR + '/radio-failures-not-started.json', JSON.stringify(evidence.cases.not_started, null, 1));
    assert.equal(heading, '音声を受信中');
    assert.equal(status, '音声を読み込んでいます。', '読み込み中を表示する');
    assert.ok(waited !== null && waited >= 14950 && waited <= 15050, '開始待ちの見張りは 15 秒');
    assert.equal(evidence.cases.not_started.sources_started, 0, '部品を始めない');
    assert.equal(await phase(), 'audio-error');
    // 遅れて来た callback: 見張りの後に resume が返っても始めない
    await page.evaluate(() => radioMock.pendingResumes.forEach(f => f())); await settle();
    assert.equal(await page.evaluate(() => radioMock.sources.length), 0, '遅れた resume で始めない');
    assert.equal(await page.evaluate(() => radioMock.contexts.every(c => c.closed)), true, 'AudioContext は閉じた');
    await notScored('未開始', s, audioError);
  }
  // 2) 遅れて来た callback: 部品の取得が見張りの後に届く
  {
    const s = await fresh(1, {});
    let held = null;
    await page.route('**/assets/radio-voice/**', r => { if (!held) { held = r; return; } r.continue(); });
    await action('field-show').click(); await settle();
    const waited = await stepUntil(() => fieldRound.phase !== 'listen', 250, 60000);
    assert.equal(waited, 15000, '取得が返らない時も 15 秒で不採点');
    await held.continue(); await page.waitForTimeout(300); await settle();
    assert.equal(await page.evaluate(() => radioMock.sources.length), 0, '遅れて届いた部品で始めない');
    assert.equal(await phase(), 'audio-error');
    await page.unroute('**/assets/radio-voice/**');
    evidence.cases.late_fetch = {waited_ms: waited, sources_started: 0};
    await notScored('遅れて届いた取得', s, audioError);
  }
  // 3) 欠損: 表に無い部品・取得の失敗・デコードの失敗
  {
    const s = await fresh(0, {});
    const ctxBefore = await page.evaluate(() => radioMock.contexts.length);
    await page.evaluate(() => { fieldRound.pack.transcript += '\n未知の連絡です。'; });
    await action('field-show').click(); await settle();
    assert.equal(await phase(), 'audio-error', '表に無い部品はすぐ不採点');
    assert.equal(await page.evaluate(() => radioMock.contexts.length), ctxBefore, '音を作らない');
    await notScored('部品が表に無い', s, audioError);
  }
  {
    const s = await fresh(0, {});
    await page.route('**/assets/radio-voice/**', r => r.abort());
    await action('field-show').click();
    assert.ok(await waitReal(() => fieldRound.phase !== 'listen') !== null, '取得の失敗はすぐ不採点(開始待ちの見張りを待たない)');
    assert.equal(await phase(), 'audio-error');
    await page.unroute('**/assets/radio-voice/**');
    assert.equal(await page.evaluate(() => radioMock.sources.length), 0);
    await notScored('取得の失敗', s, audioError);
  }
  {
    const s = await fresh(0, {decodeFail: true});
    await action('field-show').click();
    assert.ok(await waitReal(() => fieldRound.phase !== 'listen') !== null, 'デコードの失敗はすぐ不採点(開始待ちの見張りを待たない)');
    assert.equal(await phase(), 'audio-error');
    assert.equal(await page.evaluate(() => radioMock.sources.length), 0);
    await notScored('デコードの失敗', s, audioError);
  }
  // 4) 中断: 読み込み中(resume 保留)と再生中。後から来る resume / onended では何も起きない。
  {
    const s = await fresh(1, {resume: 'pending'});
    await action('field-show').click(); await settle();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable: true, value: true}); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', {configurable: true, value: false}); });
    assert.equal(await phase(), 'interrupted');
    await page.evaluate(() => radioMock.pendingResumes.forEach(f => f())); await settle();
    await page.clock.runFor(20000); await settle();
    assert.equal(await page.evaluate(() => radioMock.sources.length), 0, '中断の後に始めない');
    assert.equal(await phase(), 'interrupted');
    await notScored('読み込み中の中断', s, interrupted);
  }
  {
    const s = await fresh(1, {});
    await action('field-show').click();
    assert.ok(await waitReal(n => radioMock.sources.length === n && radioMock.handlers.length === 1, s.clips) !== null);
    assert.equal(await page.locator('.field-audio-status').innerText(), '再生が終わると問題が表示されます。');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable: true, value: true}); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', {configurable: true, value: false}); });
    assert.equal(await phase(), 'interrupted');
    assert.equal(await page.evaluate(() => radioMock.sources.every(x => x.stopped && !x.onended) && radioMock.contexts.at(-1).closed), true);
    await page.evaluate(() => radioMock.handlers.at(-1)()); await settle();
    assert.equal(await phase(), 'interrupted', '遅れて来た onended で問題に進まない');
    await notScored('再生中の中断', s, interrupted);
  }
  // 5) 同期の例外: AudioContext の作成・部品の作成・start・fetch。どれも止まらずに不採点へ進む(時計を進めない)。
  for (const [name, cfg, extra] of [['AudioContext の作成', {ctorThrows: true}], ['部品の作成', {createThrows: true}], ['start', {startThrows: true}], ['fetch', {}, true]]) {
    const s = await fresh(0, cfg);
    if (extra) await page.evaluate(() => { window.fetch = () => { throw new TypeError('sync fetch'); }; });
    await action('field-show').click(); await settle();
    assert.ok(await waitReal(() => fieldRound.phase !== 'listen') !== null, name + ': すぐ不採点(開始待ちの見張りを待たない)');
    assert.equal(await phase(), 'audio-error', name);
    assert.equal(await page.evaluate(() => radioMock.contexts.every(c => c.closed)), true, name + ': 閉じた');
    await notScored('同期の例外(' + name + ')', s, audioError);
  }
  // 6) 2 つの見張り: 再生が始まると開始待ちは消え、再生完了の見張り(予定の終わり + 10 秒)だけが残る。
  //    resume が同期で例外を出しても処理は続き(部品を始める)、終わりが来なければ再生完了の見張りで不採点。
  for (const [name, cfg] of [['再生が止まる', {}], ['resume の同期の例外', {resume: 'throw'}]]) {
    const s = await fresh(1, cfg);
    await action('field-show').click();
    assert.ok(await waitReal(n => radioMock.sources.length === n, s.clips) !== null);
    const plan = await page.evaluate(() => { const last = radioMock.sources.at(-1); return {endSec: last.when + 1}; });
    const deadline = Math.round(plan.endSec * 1000) + 10000;
    await page.clock.runFor(16000); await settle();
    assert.equal(await phase(), 'listen', name + ': 開始待ちの 15 秒では止めない');
    const waited = await stepUntil(() => fieldRound.phase !== 'listen', 50, 120000);
    const total = 16000 + waited;
    evidence.cases[name === '再生が止まる' ? 'playback_stalled' : 'resume_throws'] = {clips: s.clips, scheduled_end_ms: Math.round(plan.endSec * 1000), waited_ms: total};
    console.log(name + ': 予定の終わり ' + plan.endSec.toFixed(2) + ' 秒 → 不採点まで ' + (total / 1000).toFixed(2) + ' 秒');
    assert.ok(total >= deadline - 50 && total <= deadline + 100, name + ': 再生完了の見張り ' + total + ' / ' + deadline);
    assert.equal(await phase(), 'audio-error');
    await page.evaluate(() => radioMock.handlers.at(-1)()); await settle();
    assert.equal(await phase(), 'audio-error', name + ': 遅れて来た onended で問題に進まない');
    await notScored(name, s, audioError);
  }
  // 7) ふつうに終わる時は今までどおり問題へ進み、採点と記録をする(差し替えの音で)。
  {
    await fresh(0, {});
    await action('field-show').click();
    assert.ok(await waitReal(() => radioMock.handlers.length === 1) !== null);
    await page.evaluate(() => radioMock.handlers[0]());
    assert.ok(await waitReal(() => fieldRound.phase === 'report') !== null);
    await page.locator('.iq-prompt').waitFor();
    for (let i = 0; i < 5; i++) {
      const q = await page.evaluate(() => fieldRound.pack.questions[fieldRound.answers.length]);
      await action('field-answer').nth(q.options.indexOf(q.answer)).click();
    }
    assert.match(await page.locator('.verdict').innerText(), /合格/);
    assert.equal(JSON.parse(await records())[0].last, 5);
  }
  assert.equal(await page.evaluate(() => radioMock.speak || 0), 0);
  assert.deepEqual(errors, []);
  if (process.env.EVIDENCE_DIR) await writeFile(process.env.EVIDENCE_DIR + '/radio-failures.json', JSON.stringify(evidence, null, 1));
  console.log('PASS radio failures: not started / late fetch / missing x3 / interrupted x2 / sync exceptions x4 / playback stall x2 -> not scored + retry; normal end scores');
} finally { await browser?.close(); server.close(); }
