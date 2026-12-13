// AI-generated fictional portraits. No real guest photos or identifying data.
const guests = [
  ["朝霧", "しおり"], ["風間", "れん"], ["水城", "あおい"], ["月代", "みなと"],
  ["白峰", "ゆい"], ["夏目", "りょう"], ["雨宮", "すず"], ["冬木", "かい"],
  ["高遠", "なぎ"], ["小鳥遊", "とうま"], ["早瀬", "まどか"], ["鳴海", "いおり"],
  ["桐谷", "りつ"], ["有沢", "ひなた"], ["藤白", "つばさ"], ["遠野", "はる"],
];
const facts = [
  "古い万年筆を集めている", "陶芸を習っている", "山小屋で星を見た",
  "朝に水泳をしている", "紅茶をよく飲む", "ジャズ喫茶に通っている",
  "海辺の町で育った", "野鳥を撮っている", "古書店で働いている",
  "日曜にパンを焼く", "灯台を見に行った", "小さな菜園を作っている",
  "鉱石を集めている", "夜行列車で旅をした", "チェスを教えている",
  "帆船の模型を作っている", "庭にバラを植えた", "手話を学んでいる",
];
const rooms = ["東ラウンジ", "西ラウンジ", "資料室", "中庭", "ギャラリー", "会議室", "テラス"];
const badges = ["銀の月", "金の星", "白い羽", "青い波", "赤い葉", "緑の丘", "紫の雲"];
const faces = Array.from({length: 12}, (_, i) =>
  'assets/reception-portrait-v1-' + String(i+1).padStart(2, '0') + '.webp');
function shuffled(items) {
  const list = [...items];
  for (let at = list.length - 1; at > 0; at--) {
    const pick = Math.floor(Math.random() * (at + 1));
    [list[at], list[pick]] = [list[pick], list[at]];
  }
  return list;
}
const ids = (list) => list.map((_, i) => i);

export function generateReception(level, {excludePortraits = []} = {}) {
  if (![1, 2, 3, 4, 5].includes(level)) throw new RangeError("Invalid reception level");
  const excluded = new Set(excludePortraits);
  const available = ids(faces).filter(id => !excluded.has(id));
  if (available.length < 5) return null;
  const portraits = shuffled(available).slice(0, 5);
  const names = shuffled(ids(guests)).slice(0, 5);
  const notes = shuffled(ids(facts)).slice(0, 5);
  const locations = level >= 4 ? shuffled(rooms) : [];
  const symbols = level === 5 ? shuffled(badges) : [];
  const participants = portraits.map((id, at) => ({
    id, name: guests[names[at]].join(" "), fact: facts[notes[at]], face: faces[id], room: locations[at], badge: symbols[at],
  }));
  const signature = JSON.stringify(participants.map((p) => [
    p.id, p.name, level === 1 ? "" : p.fact, ...(level >= 4 ? [p.room, p.badge ?? ""] : []),
  ]).sort((a, b) => a[0] - b[0]));
  const distractorIndex = Math.floor(Math.random() * 5);
  const shapes = ["○", "△", "◇", "☆"];
  const shape = shapes[Math.floor(Math.random() * shapes.length)];
  const interlude = {prompt: "目印「" + shape + "」と同じ図形は？", options: shuffled(shapes)};
  const cards = participants.map((p) => ({
    name: p.name, face: p.face,
    fact: level === 1 ? "" : level < 4 ? p.fact :
      "話題：" + p.fact + "。場所：" + p.room + (p.badge ? "。バッジ：" + p.badge : ""),
  }));
  const questions = shuffled(participants).map((p, at) => {
    const others = shuffled(participants.filter((v) => v !== p)).slice(0, 3);
    if (level >= 4) {
      let fields, prompt, face;
      if (level === 4 && at < 3) {
        fields = ["name", "room"];
        prompt = "この招待客の名前と場所の組み合わせは？";
        face = p.face;
      } else if (level === 4) {
        fields = ["fact", "room"];
        prompt = "この招待客の話題と場所の組み合わせは？";
        face = p.face;
      } else if (at < 2) {
        fields = ["name", "badge"];
        prompt = "話題「" + p.fact + "」と場所「" + p.room + "」に当てはまる名前とバッジは？";
      } else if (at < 4) {
        fields = ["fact", "room"];
        prompt = "バッジが「" + p.badge + "」だった招待客の話題と場所は？";
      } else {
        fields = ["room", "badge"];
        prompt = "名前が「" + p.name + "」だった招待客の場所とバッジは？";
      }
      const [a, b] = fields;
      const pair = (left, right) => left[a] + "｜" + right[b];
      const answer = pair(p, p);
      return {
        prompt, answer, ...(face ? {face} : {}),
        options: shuffled([answer, pair(p, others[0]), pair(others[1], p), pair(others[2], others[2])]),
        explanation: p.name + "の話題は「" + p.fact + "」、場所は「" + p.room + "」" +
          (p.badge ? "、バッジは「" + p.badge + "」" : "") + "。",
      };
    }
    const detail = level === 2 && (at + distractorIndex) % 2 === 0;
    const answer = level === 3 ? p.name + "｜" + p.fact : detail ? p.fact : p.name;
    const alternatives = level === 3 ? [
      others[0].name + "｜" + p.fact, p.name + "｜" + others[1].fact,
      others[2].name + "｜" + others[2].fact,
    ] : others.map((x) => detail ? x.fact : x.name);
    return {
      prompt: level === 3 ? "この招待客の名前と話題の正しい組み合わせは？" :
        detail ? "この招待客が話した話題は？" : "この招待客の名前は？",
      options: shuffled([answer, ...alternatives]), answer,
      explanation: level === 1 ? "この招待客の名前は「" + p.name + "」。" :
        "この招待客は「" + p.name + "」。話題は「" + p.fact + "」。",
      face: p.face,
    };
  });
  const briefing = level === 1 ? "5人の招待客の顔と名前を覚えろ。" :
    level <= 3 ? "5人の招待客の顔・名前・話した話題を覚えろ。" :
    level === 4 ? "顔と名前、話題に加えて、どの部屋にいたかも覚えろ。" :
    "5人の顔・名前・話題・場所・バッジを覚えろ。顔写真がなくても、手がかりを逆にたどれるように。";
  return {signature, portraitIds: portraits, briefing, interlude, cards, questions};
}
