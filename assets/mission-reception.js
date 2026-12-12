// Original fictional portraits: no real photographs, likenesses, or personal data.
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
const faces = [
  ["#503049","#c78259","#38262b","#7ab3a6",26,30,0,0],
  ["#1b4652","#b67651","#25262b","#e1b469",30,25,1,1],
  ["#563d33","#e0a47c","#723a2a","#8fabcf",23,32,2,2],
  ["#2f4136","#955633","#312429","#e5af7f",28,32,3,3],
  ["#403b61","#f0b991","#49465b","#c27166",29,27,4,4],
  ["#553639","#b67a57","#29292e","#b4baa8",25,30,5,5],
  ["#314c62","#d09368","#512d22","#dfa36b",28,26,6,6],
  ["#4d4731","#dcb18b","#a25436","#7db7b8",25,34,7,7],
  ["#394059","#a95f42","#33252b","#c294ba",29,30,2,0],
  ["#334e46","#e7aa84","#2c292c","#d5a459",27,26,5,1],
  ["#59414e","#c08362","#6a473c","#9fbace",26,30,6,4],
  ["#263f4a","#f3c19b","#353240","#c0786a",24,32,4,8],
];
const haircuts = [
  "M21 55Q12 17 49 16Q84 17 79 57L68 45Q56 43 50 29Q40 47 25 46Z",
  "M18 55Q14 16 46 15Q77 10 83 48L68 49V39Q48 50 27 41L24 57Z",
  "M20 50Q16 18 50 16Q84 18 80 58L72 76L69 46Q55 43 47 33Q37 44 27 46L24 76Z",
  "M19 47Q16 22 32 19Q43 6 53 13Q74 7 84 46L74 54L69 35L28 41L24 54Z",
  "M20 61Q8 24 35 16Q57 1 74 20Q90 32 79 61L69 42Q55 45 45 30Q40 48 25 48Z",
  "M19 57Q18 18 52 16Q80 13 83 44L74 50L72 37L30 35L24 58Z",
  "M23 56Q15 25 35 17Q48 8 65 17Q84 23 80 58L72 45L59 34L46 43L26 51Z",
  "M24 57Q7 37 18 27Q10 17 29 17Q36 7 50 16Q62 6 71 19Q88 16 83 38L78 59L72 42L27 44Z",
];
const details = [
  '<path d="M34 60l3 1m27-1l3 1" stroke="#f5bc96" stroke-width="3" stroke-linecap="round"/>',
  '<g fill="none" stroke="#efe8d6" stroke-width="2"><rect x="27" y="46" width="18" height="14" rx="5"/><rect x="55" y="46" width="18" height="14" rx="5"/><path d="M45 51h10"/></g>',
  '<circle cx="25" cy="60" r="3" fill="#eccc85"/><circle cx="75" cy="60" r="3" fill="#eccc85"/>',
  '<path d="M36 69q14 11 28 0-4 16-14 15t-14-15Z" fill="#482e2b"/>',
  '<g fill="none" stroke="#ddd7ce" stroke-width="2"><circle cx="36" cy="52" r="8"/><circle cx="64" cy="52" r="8"/><path d="M44 52h12"/></g>',
  '<circle cx="23" cy="62" r="3" fill="none" stroke="#efd285" stroke-width="2"/><path d="M65 65l8-4" stroke="#8d4941" stroke-width="2"/>',
  '<path d="M40 67q10-6 20 0" fill="none" stroke="#654034" stroke-width="3"/>',
  '<path d="M25 48q4-7 14-6m22 0q10-1 14 6" fill="none" stroke="#7b4637" stroke-width="2"/>',
  '<path d="M63 42l7-3M24 62v8m52-8v8" fill="none" stroke="#efcb85" stroke-width="2"/>',
];
function face(id) {
  const [back, skin, hair, clothes, rx, ry, cut, detail] = faces[id];
  return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="架空の招待客の似顔絵">' +
    '<rect width="100" height="100" rx="12" fill="' + back + '"/><path d="M0 84 84 0M26 100 100 26" stroke="#fff" stroke-opacity=".1"/>' +
    '<circle cx="50" cy="48" r="38" fill="none" stroke="#fff" stroke-opacity=".18"/>' +
    '<path d="M10 100q3-18 31-20h18q28 2 31 20Z" fill="' + clothes + '"/>' +
    '<ellipse cx="50" cy="53" rx="' + rx + '" ry="' + ry + '" fill="' + skin + '"/>' +
    '<path d="' + haircuts[cut] + '" fill="' + hair + '"/>' +
    '<path d="M34 53h4m24 0h4m-17 2-2 8h5m-8 7q6 3 12 0" stroke="#4d3031" stroke-width="2" fill="none" stroke-linecap="round"/>' +
    details[detail] + "</svg>";
}
function shuffled(items) {
  const list = [...items];
  for (let at = list.length - 1; at > 0; at--) {
    const pick = Math.floor(Math.random() * (at + 1));
    [list[at], list[pick]] = [list[pick], list[at]];
  }
  return list;
}
const ids = (list) => list.map((_, i) => i);

export function generateReception(level) {
  if (![1, 2, 3].includes(level)) throw new RangeError("Invalid reception level");
  const portraits = shuffled(ids(faces)).slice(0, 5);
  const names = shuffled(ids(guests)).slice(0, 5);
  const notes = shuffled(ids(facts)).slice(0, 5);
  const participants = portraits.map((id, at) => ({
    id, name: guests[names[at]].join(" "), fact: facts[notes[at]], face: face(id),
  }));
  const signature = JSON.stringify(participants.map((p) => [
    p.id, p.name, level === 1 ? "" : p.fact,
  ]).sort((a, b) => a[0] - b[0]));
  const distractorIndex = Math.floor(Math.random() * 5);
  const interlude = {prompt: "目印「◇」と同じ図形は？", options: shuffled(["○", "△", "◇", "☆"]),
    answer: "◇", explanation: "目印はひし形。ここでは点数に影響しません。"};
  const cards = participants.map((p) => ({
    name: p.name, fact: level === 1 ? "" : p.fact, face: p.face,
  }));
  const questions = shuffled(participants).map((p, at) => {
    const others = shuffled(participants.filter((v) => v !== p)).slice(0, 3);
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
    "5人の招待客の顔・名前・話した話題を覚えろ。";
  return {signature, briefing, interlude, cards, questions};
}
