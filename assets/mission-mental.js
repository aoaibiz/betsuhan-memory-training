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

// The two advanced tiers use new scenarios rather than larger numbers in old drills.
function advancedQuestion(facts, ask, answer, explanation, scene) {
  return present(amount(scene + "。" + facts.map(([k,v])=>k+"："+v).join("、") + "。" + ask,
    answer, explanation, 1, true), facts, scene + "。" + ask);
}

function advancedMental(level) {
  const deep = level === 5;
  const proration = () => {
    const unit=pick(range(1000,4800,200)), first=pick(range(7,16)), extra=pick(range(2,7));
    const months=pick(range(3,9)), discount=pick([10,15,20]);
    const base = unit*first*12, added = unit*extra*(12-months);
    const total=base+added, invoice=total*(100-(deep?discount:0))/100;
    const facts=[["月額（1人分）",yen(unit)],["当初の人数",first+"人"],["増員の時点",months+"か月が終わった直後"],["追加人数",extra+"人"],["利用期間","12か月"]];
    if(deep) {
      const cap=invoice+pick(range(5000,23000,500));
      facts.push(["割引",discount+"％引き（12か月分の合計に適用）"],["予算上限",yen(cap)]);
      return advancedQuestion(facts,"予算は何円余りますか？",cap-invoice,
        "当初の"+first+"人は12か月、追加の"+extra+"人は"+(12-months)+"か月。割引前"+yen(total)+" → 割引後"+yen(invoice)+"。予算との差は"+yen(cap-invoice)+"。","途中で増員する契約");
    }
    return advancedQuestion(facts,"12か月分の支払総額はいくら？",total,
      "当初の"+first+"人は12か月で"+yen(base)+"、追加の"+extra+"人は残り"+(12-months)+"か月で"+yen(added)+"。合計"+yen(total)+"。","途中で増員する契約");
  };
  const nestedDiscount = () => {
    const base=pick(range(14000,76000,2000)), r1=pick([10,20,25]), r2=pick([10,20]);
    const fee=pick(range(400,1800,100)), after1=base*(100-r1)/100, after2=after1*(100-r2)/100;
    const invoice=after2+fee;
    const facts=[["最初の割引",r1+"％引き"],["次の割引","最初の割引後の金額を"+r2+"％引き"],["手数料","割引をすべて適用した後に"+yen(fee)+"を加算"]];
    if(deep) {
      facts.push(["手数料込みの支払額",yen(invoice)]);
      return advancedQuestion(facts,"割引前の本体価格はいくら？",base,
        "手数料を引くと"+yen(after2)+"。これを"+(100-r2)+"％で割ると"+yen(after1)+"、さらに"+(100-r1)+"％で割ると"+yen(base)+"。","二段階値引きの決裁");
    }
    facts.unshift(["本体価格",yen(base)]);
    return advancedQuestion(facts,"手数料込みの支払額はいくら？",invoice,
      yen(base)+" × "+(100-r1)+"％ ＝ "+yen(after1)+"。さらに × "+(100-r2)+"％ ＝ "+yen(after2)+"、手数料を足して"+yen(invoice)+"。","二段階値引きの決裁");
  };
  const breakEven = () => {
    const a=pick(range(600,1800,100)), delta=pick(range(200,1200,100)),
      equal=pick(range(5,22)), fee=delta*equal;
    const facts=[["Aの月額",yen(a)],["Aの初回費用",yen(fee)],["Bの月額",yen(a+delta)],["Bの初回費用","0円"]];
    if(deep) {
      const target=pick(range(2,9))*delta+pick([0,50]);
      facts.push(["目標","Aの総額をBより"+yen(target)+"以上安くする"]);
      const months=Math.ceil((fee+target)/delta);
      return advancedQuestion(facts,"最短で何か月？（数字のみ）",months,
        "1か月あたりの差が"+yen(delta)+"。初回費用と目標差の合計"+yen(fee+target)+"以上を埋めるには、割った結果を切り上げて"+months+"か月。","契約の分岐点");
    }
    return advancedQuestion(facts,"AとBの総額が同じになるのは何か月？（数字のみ）",equal,
      "Aは月に"+yen(delta)+"安い。初回費用"+yen(fee)+"を取り戻すのに "+fee+" ÷ "+delta+" ＝ "+equal+"か月。","契約の分岐点");
  };
  const tiered = () => {
    const limit=pick(range(8,20)), first=pick(range(500,1300,100)), lower=first-pick([100,200,300]);
    const over=pick(range(5,19)), fee=pick(range(400,1800,100)), spill=deep?pick(range(1,lower-1,50)):0;
    const total=fee+limit*first+over*lower;
    const facts=[["基本料金",yen(fee)],["1～"+limit+"個目の単価",yen(first)],[(limit+1)+"個目以降の単価",yen(lower)]];
    if(deep) {
      facts.push(["総予算",yen(total+spill)]);
      return advancedQuestion(facts,"予算以内で最大何個買える？（数字のみ）",limit+over,
        "基本料金と最初の"+limit+"個で"+yen(fee+limit*first)+"。残りで"+yen(lower)+"の品を"+over+"個買える（端数は切り捨て）。合計"+(limit+over)+"個。","段階料金の発注");
    }
    facts.push(["発注数",(limit+over)+"個"]);
    return advancedQuestion(facts,"基本料金込みでいくら？",total,
      yen(first)+" × "+limit+" ＋ "+yen(lower)+" × "+over+" ＋ "+yen(fee)+" ＝ "+yen(total)+"。","段階料金の発注");
  };
  const mixed = () => {
    const n=pick(range(4,14)), a=pick(range(1200,3400,200)), b=pick(range(1400,4200,200));
    const change=pick(range(1,n-1)), shipping=pick(range(500,2000,100)), refund=pick([10,15,20,25]);
    const returned=a*change*(100-refund)/100, replace=b*change, net=a*n-returned+replace+shipping;
    const facts=[["当初の発注",n+"個・1個"+yen(a)],["当初の注文から返品",change+"個"],["返品の返金率","返品分の購入額の"+(100-refund)+"％"],
      ["代替品の発注","返品と同数・1個"+yen(b)],["変更時の送料",yen(shipping)]];
    if(deep) {
      const cap=net+pick(range(2300,7300,100));
      facts.push(["すべての支払いに使える予算",yen(cap)],["追加発注","代替品と同じ単価。追加の送料は不要"]);
      const remaining=cap-net,count=Math.floor(remaining/b);
      return advancedQuestion(facts,"予算内で代替品をさらに最大何個追加できる？（数字のみ）",count,
        "当初"+yen(a*n)+"から返金"+yen(returned)+"を引き、代替品"+yen(replace)+"と送料"+yen(shipping)+"を加えると"+yen(net)+"。残り"+yen(remaining)+"を単価"+yen(b)+"で割って切り捨て、"+count+"個。","返品と代替品");
    }
    return advancedQuestion(facts,"返金を引いたあとの支払総額はいくら？",net,
      "当初"+yen(a*n)+" − 返金"+yen(returned)+" ＋ 代替品"+yen(replace)+" ＋ 送料"+yen(shipping)+" ＝ "+yen(net)+"。","返品と代替品");
  };
  return [proration(), nestedDiscount(), breakEven(), tiered(), mixed()];
}


function extraMental(level) {
  const deep=level>=4, typed=level>=3;
  function solve(family, scene, facts, ask, result, explanation) {
    return {family,...present(amount(scene+'。'+facts.map(([k,v])=>k+'：'+v).join('、')+'。'+ask,
      result,explanation,deep?1:100,typed),facts,scene+'。'+ask)};
  }
  const remaining = () => {
    const original=pick(range(6500,29000,500)), spent=pick(range(1000,4800,100));
    const charge=level>=2?pick(range(100,900,100)):0, cancelled=deep?pick(range(100,900,100)):0;
    const net=original-spent-charge+cancelled;
    return solve('ledger-net','立替金の残高',
      [['受け取った金額',yen(original)],['支払済み',yen(spent)],...(charge?[['これから払う額',yen(charge)]]:[]),...(cancelled?[['返金',yen(cancelled)]]:[])],
      '支払後に残る金額はいくら？',net, yen(original)+' − '+yen(spent)+' − '+yen(charge)+' ＋ '+yen(cancelled)+' ＝ '+yen(net)+'。');
  };
  const inverse = () => {
    const n=pick(range(2,deep?15:8)), unit=pick(range(300,3200,100));
    const shipping=level>=2?pick(range(200,900,100)):0, pct=deep?pick([5,10,20]):0;
    const intro=unit*n*(100-pct)/100+shipping;
    return solve('reverse-invoice','請求額から単価を逆算',
      [['全体の請求額',yen(intro)],['個数',n+'個'],...(shipping?[['送料（全体）',yen(shipping)]]:[]),...(pct?[['本体総額に適用された割引',pct+'％引き']]:[])],
      '割引前の1個の単価はいくら？',unit,'送料を除いた'+yen(intro-shipping)+(pct?'を'+(100-pct)+'％で割り戻し、':'を')+n+'で割ると'+yen(unit)+'。');
  };
  const capacity = () => {
    const budget=pick(range(3600,20000,200)), fixed=level>=2?pick(range(600,1800,200)):0;
    const a=pick(range(300,1200,100)), group=deep?pick(range(2,5)):1;
    const cases=Math.floor((budget-fixed)/a), result=cases*group;
    const facts=[['予算上限',yen(budget)],['1セットの値段',yen(a)],['1セットの中身',group+'個'],...(fixed?[['必須の初回費用',yen(fixed)]]:[])];
    if(typed)return solve('discrete-capacity','予算で揃えられる最大個数',facts,'最大で何個用意できる？（数字のみ）',result,
      '予算から固定費を引いて、セットの値段で割り切り捨てると'+cases+'セット。1セット'+group+'個なので計'+result+'個。');
    const q=amount(facts.map(([k,v])=>k+'：'+v).join('、')+'。最大で何個？',result,
      '予算から固定費を引いて、セットの値段で割り、端数を切り捨てると'+result+'個です。',1,false);
    return {family:'discrete-capacity',...present({...q,options:q.options.map(v=>v.replace('円','個')),answer:q.answer.replace('円','個')},facts,'最大で何個用意できる？')};
  };
  const average = () => {
    const n=deep?pick(range(6,10)):4, goal=pick(range(3600,6000,100)), delta=pick(range(200,1800,200)),
      actual=goal*(n-1)-delta, result=goal+delta;
    return solve('average-target','平均支出の条件',
      [['集計する回数',n+'回'],['目標にする1回あたり平均',yen(goal)],['最後の1回を除いた合計',yen(actual)]],
      '平均をちょうど目標額にするには、最後の1回をいくらにする？',result,
      '目標平均 × 全'+n+'回で合計'+yen(goal*n)+'。そこから過去の合計'+yen(actual)+'を引くと'+yen(result)+'。');
  };
  const parallelDiscounts = () => {
    const a=pick(range(5000,19000,500)), b=pick(range(2000,9000,500));
    const rate=pick([10,20,30]), fixed=pick(range(400,1500,100));
    const net=a+b-a*rate/100+fixed;
    return solve('partwise-rate','対象外を見分ける値引き',
      [['値引き対象の商品',yen(a)],['値引き対象外の商品',yen(b)],['対象商品の割引率',rate+'％'],['総額に加わる手数料',yen(fixed)]],
      '割引と手数料を反映した合計は何円？',net,
      yen(a)+'だけを'+rate+'％引きにします。対象外の商品と手数料を加えると'+yen(net)+'。');
  };
  return level===1 ? [remaining(),inverse(),capacity(),average()] :
    [remaining(),inverse(),capacity(),average(),parallelDiscounts()];
}

export function generateMental(level) {
  if (![1, 2, 3, 4, 5].includes(level)) throw new RangeError("level must be between 1 and 5");
  const classic = (level < 4 ? [budget(level), lineItems(level), rebate(level), proportional(level), compare(level)] : advancedMental(level))
    .map((q,i)=>({...q,family:(level < 4 ? ["budget-fit","sum-line-items","discount-forward","proportion","compare-contracts"] : ["proration","compound-discount","break-even","tiered-price","returns-and-replacement"])[i]}));
  const other=extraMental(level);
  const picked=[...shuffled(classic).slice(0,3),...shuffled(other).slice(0,2)];
  const questions=shuffled(picked);
  return {
    signature: JSON.stringify(questions.map(({prompt}) => prompt).sort()),
    questions,
  };
}
