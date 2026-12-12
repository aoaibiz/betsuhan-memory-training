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
    prompt: `${item.color}のケースの最終${label}は${ask}？`,
    options: shuffle([answer, ...earlier, ...distractors]),
    answer,
    explanation: earlier.length
      ? `${label}は${history.join(" → ")}の順に変更されました。最後に伝えられた「${answer}」が正解です。`
      : `${item.color}のケースの${label}は変更されていないため、最初に伝えられた「${answer}」が正解です。`,
  };
}

export function generateRadio(level) {
  const rank = Number(level);
  if (![1, 2, 3].includes(rank)) throw new RangeError("無線傍受の難易度は1〜3です");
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
    questions,
  };
}
