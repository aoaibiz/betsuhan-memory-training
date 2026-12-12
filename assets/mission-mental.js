// Original fictional arithmetic scenarios. No network or stored user data.
const yen = (x) => x.toLocaleString("ja-JP") + "円";
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const shuffled = (xs) => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const range = (n, m, step = 1) => {
  const out = [];
  for (let x = n; x <= m; x += step) out.push(x);
  return out;
};

// The semantic prompt remains stable for retry history and AI explanations.
const present = (question, facts, ask) => ({
  ...question,
  presentation: {facts: facts.map(([label, value]) => ({label, value})), ask},
});

function amount(prompt, value, explanation, step, numberInput) {
  // Distractors are distinct and nonnegative, including for small results.
  const deltas = shuffled([-3, -2, -1, 1, 2, 3, 4, 5]);
  const distractors = deltas.map((x) => value + x * step).filter((x) => x >= 0).slice(0, 3);
  return {
    prompt, options: numberInput ? [] : shuffled([value, ...distractors]).map(yen),
    answer: numberInput ? String(value) : yen(value), explanation,
    ...(numberInput ? {numberInput:true} : {}),
  };
}

function budget(level) {
  const unit = pick(range(2400, 8400, 200));
  const seats = pick(level === 1 ? [5, 8, 10] : range(5, 18));
  const discount = level === 1 ? 0 : pick([5, 10, 15, 20, 25]);
  const full = unit * seats * 12;
  const reduced = full * (100 - discount) / 100;
  const step = pick(range(8000, 72000, 4000));
  const cap = reduced + step * pick([-1, 1]);
  const intro = `月${yen(unit)}のツールを${seats}人が1年間利用します。${discount ? `年払いで${discount}％引き。 ` : ""}予算上限は${yen(cap)}です。`;
  const inBudget = reduced <= cap;
  const detail = `${yen(unit)} × ${seats}人 × 12か月${discount ? ` × ${100 - discount}％` : ""} = ${yen(reduced)}`;
  const explanation = `${detail}。予算に対し${yen(step)}${inBudget ? "余ります" : "足りません"}。`;
  const question = level === 3
    ? amount(intro + `予算が${inBudget ? "余る" : "足りない"}金額を、符号なしで答えてください。`, step, explanation, 4000, true)
    : {prompt:intro + "予算内に収まりますか？", options:shuffled(["予算内", "予算超過"]),
       answer:inBudget ? "予算内" : "予算超過", explanation};
  return present(question, [
    ["月額（1人分）", yen(unit)],
    ["利用人数", `${seats}人`],
    ["利用期間", "1年間"],
    ...(discount ? [["年払い割引", `${discount}％引き`]] : []),
    ["予算上限", yen(cap)],
  ], level === 3 ? "予算と年間の支払額の差は何円？（符号は不要）" : "予算内に収まりますか？");
}

function lineItems(level) {
  const a = pick(range(600, 2400, 100));
  const b = pick(range(300, 1700, 100));
  const n = pick(level === 1 ? range(2, 6) : range(4, 18));
  const m = pick(level === 1 ? range(2, 6) : range(5, 14));
  const shipping = level === 1 ? 0 : pick(range(400, 1200, 100));
  const total = a * n + b * m + shipping;
  const question = amount(
    `資材Aは1個${yen(a)}を${n}個、資材Bは1個${yen(b)}を${m}個。${shipping ? `送料は全体で${yen(shipping)}。` : ""}合計は何円？`,
    total, `${yen(a)} × ${n} ＋ ${yen(b)} × ${m}${shipping ? ` ＋ ${yen(shipping)}` : ""} ＝ ${yen(total)}。`, 300, level === 3
  );
  return present(question, [
    ["資材Aの単価", yen(a)], ["資材Aの個数", `${n}個`],
    ["資材Bの単価", yen(b)], ["資材Bの個数", `${m}個`],
    ...(shipping ? [["送料（全体）", yen(shipping)]] : []),
  ], "合計は何円？");
}

function rebate(level) {
  const cost = pick(range(4000, 96000, 400));
  const rate = pick(level === 1 ? [10, 25, 50] : [5, 15, 20, 30, 35, 45]);
  const fixed = level === 3 ? pick(range(200, 2200, 200)) : 0;
  const discount = cost * rate / 100;
  const after = cost - discount + fixed;
  const question = amount(
    `本体価格${yen(cost)}から${rate}％引き。${fixed ? `割引後に手数料${yen(fixed)}を加えます。` : ""}支払額は何円？`,
    after, `値引き額は ${yen(cost)} × ${rate}％ ＝ ${yen(discount)}。支払額は ${yen(cost)} − ${yen(discount)}${fixed ? ` ＋ ${yen(fixed)}` : ""} ＝ ${yen(after)}。`,
    200, level === 3
  );
  return present(question, [
    ["本体価格", yen(cost)],
    ["本体の割引", `${rate}％引き`],
    ...(fixed ? [["割引後に加える手数料", yen(fixed)]] : []),
  ], "支払額は何円？");
}

function proportional(level) {
  const people = pick(level === 1 ? [2, 3, 4] : [4, 5, 6, 8, 10, 12]);
  const totalPeople = people * pick(level === 1 ? [2, 3, 4] : [2, 3, 4, 5, 7]);
  const price = pick(range(700, 4800, 100));
  const charge = price * people;
  const total = price * totalPeople;
  const question = amount(`人数に比例する利用料が${people}人で${yen(charge)}。${totalPeople}人では何円？`, total,
    `1人分は ${yen(charge)} ÷ ${people} ＝ ${yen(price)}。${totalPeople}人なら ${yen(price)} × ${totalPeople} ＝ ${yen(total)}。`, 300, false);
  return present(question, [
    ["計算条件", "利用料は人数に比例"],
    [`${people}人分の利用料`, yen(charge)],
  ], `${totalPeople}人では何円？`);
}

function compare(level) {
  const base = pick(range(1800, 4800, 100));
  const delta = pick(range(200, 1200, 100));
  const duration = pick(level === 1 ? [3, 6, 12] : range(5, 18));
  const premium = duration * delta + pick([-1, 1]) * pick([300, 500, 700, 900]);
  const A = base * duration + (level === 1 ? 0 : premium);
  const B = (base + delta) * duration;
  const difference = Math.abs(A - B);
  const cheap = A < B ? "A" : "B";
  const intro = `Aは月${yen(base)}${level > 1 ? `＋初回だけ${yen(premium)}` : ""}、Bは月${yen(base + delta)}のみ。${duration}か月使います。`;
  const explanation = `Aは${yen(A)}、Bは${yen(B)}。安いのは${cheap}で、差額は${yen(difference)}。`;
  const question = level === 3
    ? amount(intro + "総額の差は何円？", difference, explanation, 200, true)
    : {prompt:intro + "総額が安いのはどちら？", options:shuffled(["A", "B"]), answer:cheap, explanation};
  return present(question, [
    ["プランAの月額", yen(base)],
    ...(level > 1 ? [["プランAの初回費用", yen(premium)]] : []),
    ["プランBの月額", yen(base + delta)],
    ["両プランの利用期間", `${duration}か月`],
  ], level === 3 ? "総額の差は何円？" : "総額が安いのはどちら？");
}

export function generateMental(level) {
  if (![1, 2, 3].includes(level)) throw new RangeError("level must be 1, 2 or 3");
  const questions = shuffled([budget(level), lineItems(level), rebate(level), proportional(level), compare(level)]);
  return {
    signature: JSON.stringify(questions.map(({prompt}) => prompt).sort()),
    questions,
  };
}
