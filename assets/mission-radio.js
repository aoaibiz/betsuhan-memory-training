const DAYS = ["月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日", "日曜日"];
const TIMES = ["午前九時", "午前十時", "午前十一時", "午後一時", "午後二時", "午後三時", "午後四時"];
const PLACES = ["資料室", "展示室", "会議室", "準備室", "受付", "休憩室", "音楽室"];
const PEOPLE = ["あおい", "いずみ", "かえで", "すみれ", "つばき", "なぎさ", "ひかり", "みずき", "れん"];
const COLORS = ["青", "赤", "白", "黒", "緑", "黄色", "紫", "オレンジ", "灰色"];

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const DIMS = {
  day: { pool: DAYS, label: "曜日", ask: "何曜日" },
  time: { pool: TIMES, label: "時刻", ask: "何時" },
  place: { pool: PLACES, label: "場所", ask: "どこ" },
  person: { pool: PEOPLE, label: "担当", ask: "誰" },
};

function update(items, item, key) {
  const occupied = new Set(items.map(candidate => candidate[key][0]));
  const replacement = shuffle(DIMS[key].pool).find(value => !occupied.has(value) && !item[key].includes(value));
  item[key].push(replacement);
  return `${item.color}のケースの${DIMS[key].label}だけ、${replacement}に変更します。`;
}

function question(item, key) {
  const {pool, label, ask} = DIMS[key];
  const history = item[key];
  const answer = history.at(-1);
  const earlier = history.slice(0, -1);
  const distractors = shuffle(pool.filter(v => !history.includes(v))).slice(0, 3 - earlier.length);
  return {
    family: history.length>1 ? "final-update" : "retained-value",
    prompt: `${item.color}のケースの最終${label}は${ask}？`,
    options: shuffle([answer, ...earlier, ...distractors]),
    answer,
    explanation: earlier.length
      ? `${label}は${history.join(" → ")}の順に変更されました。最後に伝えられた「${answer}」が正解です。`
      : `${item.color}のケースの${label}は変更されていないため、最初に伝えられた「${answer}」が正解です。`,
  };
}


const named = (family, q) => ({...q,family});
const caseName = i => i.color + 'のケース';
const closed = (family, prompt, answer, distractors, explanation) =>
 ({family,prompt,answer,options:shuffle([answer,...distractors.filter(x=>x!==answer)].slice(0,4)),explanation});
const caseQuestion = (family, prompt, answer, items, explanation) =>
 closed(family,prompt,caseName(answer),items.map(caseName),explanation);
const recordOrder = (x,y,initial=false) => {
 const at = i => initial ? i[0] : i.at(-1);
 return DAYS.indexOf(at(x.day)) - DAYS.indexOf(at(y.day)) ||
   (x.time ? TIMES.indexOf(at(x.time)) - TIMES.indexOf(at(y.time)) : 0);
};
function extraRadio(items, keys, updates, rank) {
 const [first,last] = [updates[0],updates.at(-1)];
 const changedLabel = ([item,key])=>caseName(item)+'の'+DIMS[key].label;
 const changedOptions = items.flatMap(item=>keys.map(k=>changedLabel([item,k])));
 const candidates = [
  closed('first-change','変更の連絡に入って、最初に変わった項目は？',changedLabel(first),shuffle(changedOptions),
    '変更の最初は「'+changedLabel(first)+'」です。'),
  closed('last-change','変更の連絡で、最後に変わった項目は？',changedLabel(last),shuffle(changedOptions),
    '変更の最後は「'+changedLabel(last)+'」です。'),
  (() => {
    const [item,key] = shuffle(updates)[0];
    const [v,...next]=item[key];
    return closed('initial-value',caseName(item)+'の'+DIMS[key].label+'は、変更前の最初の連絡では何でしたか？',v,shuffle(DIMS[key].pool),
      '最初は「'+v+'」、更新された順は「'+next.join(' → ')+'」です。');
  })(),
  (() => {
    const unchanged=shuffle(items.flatMap(i=>keys.filter(k=>i[k].length===1).map(k=>[i,k])))[0];
    const [i,k]=unchanged;
    return closed('unchanged','変更されず、最初の連絡のままなのはどの項目？',changedLabel(unchanged),
      shuffle([...new Set(updates.map(changedLabel))]), '「'+caseName(i)+'」の'+DIMS[k].label+'は変更の対象になりませんでした。');
  })(),
  (() => {
    const key=shuffle(keys.filter(k=>new Set(items.map(i=>i[k].at(-1))).size===items.length))[0];
    const i=shuffle(items)[0], v=i[key].at(-1);
    return caseQuestion('reverse-lookup','最終の'+DIMS[key].label+'が「'+v+'」なのはどのケース？',i,items,
      '変更後に「'+v+'」が該当するのは'+caseName(i)+'です。');
  })(),
  (() => {
    const chronological=[...items].sort((x,y)=>recordOrder(x,y,true));
    const i=chronological[0];
    return caseQuestion('initial-order','月曜日を週の始めとすると、変更前の最初の予定がいちばん早かったケースは？',i,items,
      '変更前の早い順は'+chronological.map(x=>caseName(x)+'（'+x.day[0]+(x.time?.[0]??'')+'）').join(' → ')+'です。');
  })(),
  (() => {
    const [i,key]=shuffle(updates)[0];
    const otherKey=shuffle(keys.filter(k=>k!==key))[0];
    return closed('parallel-field',caseName(i)+'の'+DIMS[key].label+'が変更された連絡がありました。最後に有効な'+DIMS[otherKey].label+'は？',i[otherKey].at(-1),
      shuffle(DIMS[otherKey].pool),'変更は項目ごとに確認します。'+caseName(i)+'の最終'+DIMS[otherKey].label+'は「'+i[otherKey].at(-1)+'」です。');
  })(),
 ];
 if(rank>=2) candidates.push((()=>{
  const target=shuffle(items)[0], chosen=shuffle(keys).slice(0,2);
  const [k1,k2]=chosen;
  const l=target[k1].at(-1),r=target[k2].at(-1),f=(x,y)=>x+'／'+y;
  const wrongL=shuffle(DIMS[k1].pool.filter(v=>v!==l))[0];
  const wrongR=shuffle(DIMS[k2].pool.filter(v=>v!==r))[0];
  return closed('pair-reconstruct',caseName(target)+'の最終'+DIMS[k1].label+'と'+DIMS[k2].label+'の組み合わせは？',
    f(l,r),[f(l,wrongR),f(wrongL,r),f(wrongL,wrongR)],'2項目を別々に確認すると「'+f(l,r)+'」です。');
 })());
 if(rank>=3) candidates.push((()=>{
  const item=items.find(i=>keys.some(k=>i[k].length>=3));
  const key=keys.find(k=>item[k].length>=3), mid=item[key][1];
  return closed('intermediate-value',caseName(item)+'の'+DIMS[key].label+'は、1回目の変更直後には何でしたか？',mid,
    shuffle(DIMS[key].pool),'変更を含む順序は「'+item[key].join(' → ')+'」です。');
 })());
 return rank===1 ? candidates.filter(q=>q.family!=='first-change') : candidates;
}
const pickFamilies = (priority, extra, numberPriority) => {
 const uniq = list => list.filter((q,i)=>list.findIndex(o=>o.family===q.family)===i);
 const required = shuffle(uniq(priority)).slice(0,numberPriority);
 const families = new Set(required.map(q=>q.family));
 return shuffle([...required,...shuffle(uniq(extra).filter(q=>!families.has(q.family))).slice(0,5-required.length)]);
};

function generateAdvancedRadio(rank) {
  const keys = ["day", "time", "place", "person"];
  const colors = shuffle(COLORS).slice(0, 4);
  // Deliberately tie two final weekdays at one end in Level 5: times actually decide one answer.
  const tieDay = rank === 5 ? shuffle([DAYS[0], DAYS.at(-1)])[0] : null;
  const initial = Object.fromEntries(keys.map(key => [key, shuffle(DIMS[key].pool.filter(value => value !== tieDay))]));
  const items = colors.map((color, i) => ({
    color,
    ...Object.fromEntries(keys.map(key => [key, [initial[key][i]]])),
  }));
  const [a, b, c, d] = items;
  const updates = rank === 4
    ? [[a, "time"], [b, "person"], [c, "place"], [d, "day"], [a, "time"], [d, "place"]]
    : [[a, "day"], [b, "person"], [c, "place"], [a, "time"], [d, "day", tieDay], [b, "person"], [c, "time"], [a, "day", tieDay]];
  const final = (item, key) => item[key].at(-1);
  const changes = updates.map(([item, key, forced]) => {
    // Keep final people and times distinct so reverse lookups and chronological questions are unambiguous.
    const replacement = forced ?? shuffle(DIMS[key].pool).find(value =>
      value !== tieDay && !item[key].includes(value) && !items.some(candidate => final(candidate, key) === value));
    if (replacement === undefined) throw new Error("変更後の候補がありません");
    item[key].push(replacement);
    return item.color + "のケースの" + DIMS[key].label + "だけ、" + replacement + "に変更します。";
  });
  const caseName = item => item.color + "のケース";
  const byCase = (prompt, item, explanation) => ({
    family: prompt.includes("予定") ? "final-order" : "reverse-lookup",
    prompt, options: shuffle(items.map(caseName)), answer: caseName(item), explanation,
  });
  const pair = (item, left, right) => {
    const fmt = (l, r) => l + "／" + r;
    const l = final(item, left), r = final(item, right);
    const alternate = (key, value) => item[key].length > 1
      ? item[key][0]
      : shuffle(DIMS[key].pool.filter(candidate => candidate !== value))[0];
    const oldL = alternate(left, l), oldR = alternate(right, r);
    const answer = fmt(l, r);
    return {
      family: "pair-reconstruct",
      prompt: caseName(item) + "の最終" + DIMS[left].label + "と" + DIMS[right].label + "の組み合わせは？",
      options: shuffle([answer, fmt(oldL, r), fmt(l, oldR), fmt(oldL, oldR)]),
      answer,
      explanation: DIMS[left].label + "は「" + l + "」、" + DIMS[right].label + "は「" + r + "」です。それぞれ最後に有効な内容を組み合わせます。",
    };
  };
  const sorted = [...items].sort((x, y) =>
    DAYS.indexOf(final(x, "day")) - DAYS.indexOf(final(y, "day")) ||
    TIMES.indexOf(final(x, "time")) - TIMES.indexOf(final(y, "time")));
  const orderLabel = sorted.map(item => caseName(item) + "（" + final(item, "day") + final(item, "time") + "）").join(" → ");
  const questions = rank === 4
    ? [
      question(a, "time"), question(d, "day"),
      byCase("最終担当が「" + final(b, "person") + "」のケースは？", b,
        "担当変更を反映すると、" + caseName(b) + "が「" + final(b, "person") + "」です。"),
      pair(d, "day", "place"), question(c, "place"),
    ]
    : [
      byCase("月曜日を週の始めとすると、最終予定が最も" + (tieDay===DAYS[0] ? "早い" : "遅い") + "ケースは？",
        tieDay===DAYS[0] ? sorted[0] : sorted.at(-1), "最終予定の早い順は「" + orderLabel + "」です。"),
      pair(a, "day", "time"), pair(c, "place", "time"),
      byCase("最終担当が「" + final(b, "person") + "」のケースは？", b,
        "担当は「" + b.person.join(" → ") + "」の順に変わりました。最後の担当は" + caseName(b) + "の「" + final(b, "person") + "」です。"),
    ];
  const opening = items.map(item => "受付係です。" + caseName(item) + "は、" +
    item.day[0] + "の" + item.time[0] + "に、" + item.place[0] + "へ運びます。担当は、" + item.person[0] + "さんです。");
  return {
    signature: JSON.stringify([rank, [...items].sort((x, y) => COLORS.indexOf(x.color) - COLORS.indexOf(y.color))
      .map(item => [item.color, ...keys.map(key => item[key])])]),
    briefing: rank === 4
      ? "4件のケースを聞き取り、変更された項目だけを更新。最終情報の組み合わせや担当からケースを答えよ。"
      : "4件の連続変更を聞き取れ。最終の曜日・時刻を組み合わせ、月曜始まりで予定同士を比較する。",
    transcript: ["展示会の準備連絡です。", ...opening, "ここから変更の連絡です。",
      ...changes.map((line, i) => (i % 2 ? "受付係です。" : "進行係です。") + line), "連絡は以上です。"].join("\n"),
    questions: pickFamilies(questions, extraRadio(items, keys, updates, rank), rank === 5 ? 3 : 2),
  };
}

export function generateRadio(level) {
  const rank = Number(level);
  if (![1, 2, 3, 4, 5].includes(rank)) throw new RangeError("無線傍受の難易度は1〜5です");
  if (rank >= 4) return generateAdvancedRadio(rank);
  const keys = rank === 1 ? ["day", "place"] : rank === 2 ? ["day", "time", "place"] : ["day", "time", "place", "person"];
  const count = rank === 1 ? 2 : 3;
  const colors = shuffle(COLORS).slice(0, count);
  const initial = Object.fromEntries(keys.map(key => [key, shuffle(DIMS[key].pool)]));
  const items = colors.map((color, i) => ({
    color,
    ...Object.fromEntries(keys.map(key => [key, [initial[key][i]]])),
  }));
  const [a, b, c] = items;
  const opening = items.map(item => {
    const when = item.day[0] + (item.time ? "の" + item.time[0] : "");
    const person = item.person ? `担当は、${item.person[0]}さんです。` : "";
    return `${item.color}のケースは、${when}に、${item.place[0]}へ運びます。${person}`;
  });
  const updates = rank === 1
    ? [update(items, a, "day")]
    : rank === 2
      ? [update(items, b, "time"), update(items, a, "place")]
      : [update(items, b, "person"), update(items, a, "day"), update(items, c, "place"), update(items, a, "day")];

  // Level 1: four attributes, then a separate intentional question about the change.
  const order = rank === 1
    ? [[a, "day"], [b, "place"], [b, "day"], [a, "place"]]
    : rank === 2
      ? [[b, "time"], [a, "place"], [c, "day"], [a, "time"], [b, "place"]]
      : [[a, "day"], [b, "person"], [c, "place"], [b, "day"], [c, "time"]];
  const questions = order.map(([item, key]) => question(item, key));
  if (rank === 1) questions.push({
    family:"last-change",
    prompt: "最後の連絡で変更されたのはどの項目？",
    options: shuffle([a, b].flatMap(item => ["day", "place"].map(key => `${item.color}のケースの${DIMS[key].label}`))),
    answer: `${a.color}のケースの曜日`,
    explanation: `最後の連絡で変更されたのは${a.color}のケースの曜日だけ。他の情報は最初の連絡どおりです。`,
  });
  const transcript = [
    "展示会の準備連絡です。",
    ...opening.map(line => rank === 3 ? "受付係です。" + line : line),
    "ここから変更の連絡です。",
    ...updates.map((line, i) => rank === 3 ? (i % 2 ? "受付係です。" : "進行係です。") + line : line),
    "連絡は以上です。",
  ].join("\n");
  return {
    signature: JSON.stringify([rank, items.map(item => [item.color, ...keys.map(key => item[key])])]),
    briefing: rank === 1
      ? "2つのケースの曜日と行き先を聞き取れ。後から流れる変更に注意。"
      : rank === 2
        ? "3つのケースの曜日・時刻・行き先を聞き取れ。変更された項目だけを更新しよう。"
        : "担当も含めて聞き取れ。同じ項目が繰り返し変わった場合は、最後の連絡が有効。",
    transcript,
    questions: pickFamilies(questions, extraRadio(items, keys, rank === 1 ? [[a,"day"]] : rank === 2 ? [[b,"time"],[a,"place"]] : [[b,"person"],[a,"day"],[c,"place"],[a,"day"]], rank), 2),
  };
}
