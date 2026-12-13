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


const qText = (family, prompt, answer, alternatives, explanation, extra = {}) => ({
  family, prompt, answer, options: shuffled([answer, ...alternatives]), explanation, ...extra,
});

function receptionQuestions(level, participants) {
  const person = () => shuffled(participants)[0];
  const other = p => shuffled(participants.filter(x => x !== p));
  const single = (family, prompt, p, field, extra) => {
    const answer = p[field];
    return qText(family, prompt, answer, other(p).slice(0, 3).map(x => x[field]),
      p.name + 'の' + ({name:'名前', fact:'話題', room:'場所', badge:'バッジ'}[field]) + 'は「' + answer + '」。', extra);
  };
  const pair = (family, prompt, p, left, right, extra) => {
    const [a, b, c] = other(p);
    const fmt = (l, r) => l[left] + '｜' + r[right];
    return qText(family, prompt, fmt(p, p), [fmt(p, a), fmt(b, p), fmt(c, c)],
      p.name + 'の組み合わせは「' + fmt(p, p) + '」。片方が合っていても、もう片方も確かめます。', extra);
  };
  const reverseFace = (family, prompt, p) => {
    const entries = shuffled([p, ...other(p).slice(0, 3)]);
    const options = ['写真A', '写真B', '写真C', '写真D'];
    const answer = options[entries.indexOf(p)];
    return {family, prompt, options, answer, faceOptions: Object.fromEntries(options.map((label, i) => [label, entries[i].face])),
      explanation: '「' + p.name + '」に対応するのは' + answer + 'です。'};
  };
  const position = () => {
    const n = shuffled([0, 1, 2, 3, 4])[0];
    const p = participants[n];
    return single('position', '名簿で' + (n + 1) + '番目に登場した招待客は？', p, 'name');
  };
  const neighbor = () => {
    const back = Math.random() < .5;
    const pivot = shuffled(participants.slice(back ? 1 : 0, back ? 5 : 4))[0];
    const p = participants[participants.indexOf(pivot) + (back ? -1 : 1)];
    return single('neighbor', '「' + pivot.name + '」のすぐ' + (back ? '前' : '後') + 'に登場した招待客は？', p, 'name');
  };
  const ordering = () => {
    const candidates = shuffled(participants).slice(0,4);
    const [a,b,c,d] = candidates.sort((l,r)=>participants.indexOf(l)-participants.indexOf(r));
    const fmt = (x,y) => x.name + ' → ' + y.name;
    return qText('sequence-check', '矢印が登場の早い人から遅い人を指しているのは？',
      fmt(a,b), [fmt(b,a), fmt(c,a), fmt(d,b)], '「' + a.name + '」は「' + b.name + '」より先に登場しました。');
  };
  const oddOne = () => {
    const absent = shuffled(guests.map(g=>g.join(' ')).filter(n=>!participants.some(p=>p.name===n)))[0];
    return qText('exclusion', '見た名簿にいなかった招待客は？', absent,
      shuffled(participants).slice(0,3).map(p=>p.name), '名簿にいないのは「' + absent + '」。ほかの3人は登場しました。');
  };
  const generators = [
    () => { const p=person(); return single('face-to-name','この招待客の名前は？',p,'name',{face:p.face}); },
    () => { const p=person(); return reverseFace('name-to-face','「'+p.name+'」の顔写真はどれ？',p); },
    position, neighbor, ordering, oddOne,
  ];
  if(level >= 2) generators.push(
    () => { const p=person(); return single('detail-to-name','話題が「'+p.fact+'」だった招待客は？',p,'name'); },
    () => { const p=person(); return single('name-to-detail','「'+p.name+'」が話した話題は？',p,'fact'); },
    () => { const p=person(); return single('face-to-detail','この招待客の話題は？',p,'fact',{face:p.face}); },
  );
  if(level >= 3) generators.push(
    () => { const p=person(); return pair('face-pair','この招待客の名前と話題の組み合わせは？',p,'name','fact',{face:p.face}); },
    () => { const p=person(); return reverseFace('detail-to-face','話題が「'+p.fact+'」だった招待客の顔写真は？',p); },
    () => {
      const start=shuffled([0,1,2])[0], a=participants[start], b=participants[start+1], c=participants[start+2];
      return single('between', '登場順で「'+a.name+'」と「'+c.name+'」の間にいた招待客の話題は？',b,'fact');
    },
  );
  if(level >= 4) generators.push(
    () => { const p=person(); return pair('face-to-room-pair','この招待客の名前と場所の組み合わせは？',p,'name','room',{face:p.face}); },
    () => { const p=person(); return pair('detail-to-room-pair','話題が「'+p.fact+'」だった招待客の名前と場所の組み合わせは？',p,'name','room'); },
    () => { const p=person(); return reverseFace('room-to-face','場所が「'+p.room+'」だった招待客の顔写真はどれ？',p); },
    () => { const p=person(); return single('room-to-detail','場所が「'+p.room+'」だった招待客の話題は？',p,'fact'); },
    () => {
      const p=shuffled(participants.slice(1))[0], prior=participants[participants.indexOf(p)-1];
      return single('relative-room', '「'+p.room+'」の招待客のすぐ前に登場した人の場所は？', prior, 'room');
    },
  );
  if(level === 5) generators.push(
    () => { const p=person(); return pair('detail-to-badge-pair','話題が「'+p.fact+'」だった招待客の名前とバッジは？',p,'name','badge'); },
    () => { const p=person(); return pair('badge-to-detail-pair','バッジが「'+p.badge+'」だった招待客の話題と場所は？',p,'fact','room'); },
    () => { const p=person(); return reverseFace('badge-to-face','バッジが「'+p.badge+'」だった招待客の顔写真は？',p); },
    () => {
      const p=shuffled(participants.slice(0,4))[0], later=participants[participants.indexOf(p)+1];
      return pair('relative-badge-pair','バッジが「'+p.badge+'」だった人のすぐ後に登場した招待客の場所とバッジは？',later,'room','badge');
    },
    () => {
      const p=person(), none=other(p)[0];
      const candidates=other(p).filter(x=>x!==none);
      return qText('crosscheck','場所が「'+p.room+'」で、同時にバッジが「'+none.badge+'」だった招待客は？','該当者なし',
        shuffled([p,none,candidates[0]]).map(x=>x.name), '場所が合うのは「'+p.name+'」、バッジが合うのは「'+none.name+'」。同じ人ではありません。');
    },
  );
  // Harder tiers never fall back to a whole set of elementary cues.
  const tierStart = [0,0,6,6,12,17][level];
  const levelFamilies = generators.slice(tierStart);
  const reserve = level >= 2 ? shuffled(generators.slice(level===2?0:6,tierStart)) : [];
  return shuffled([...shuffled(levelFamilies).slice(0, Math.min(5,Math.max(3,levelFamilies.length-1))), ...reserve].slice(0,5).map(make=>make()));
}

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
  const signature = JSON.stringify(participants.map((p, position) => [position,
    p.id, p.name, level === 1 ? "" : p.fact, ...(level >= 4 ? [p.room, p.badge ?? ""] : []),
  ]));
  const shapes = ["○", "△", "◇", "☆"];
  const shape = shapes[Math.floor(Math.random() * shapes.length)];
  const interlude = {prompt: "目印「" + shape + "」と同じ図形は？", options: shuffled(shapes)};
  const cards = participants.map((p) => ({
    name: p.name, face: p.face,
    fact: level === 1 ? "" : level < 4 ? p.fact :
      "話題：" + p.fact + "。場所：" + p.room + (p.badge ? "。バッジ：" + p.badge : ""),
  }));
  const questions = receptionQuestions(level, participants);
  const briefing = "登場する5人の顔・名前と登場順を覚えろ。" + (level < 2 ? "" : level < 4 ? "話題も覚えよう。" : level === 4 ? "話題と場所も覚えよう。" : "話題・場所・バッジも覚えよう。顔からでも、手がかりからでもたどれるように。");
  return {signature, portraitIds: portraits, briefing, interlude, cards, questions};
}
