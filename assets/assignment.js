/* Combined test: the six scored files share the existing play surfaces, not their score keys. */
'use strict';
const ASSIGNMENT_SEEN='betsuhan-assignment-seen-v1';
const ASSIGNMENT_SCORES='betsuhan-assignment-scores-v1';
const ASSIGNMENT_FILES=['memory','weekday','iq','reception','radio','mental'];
const ASSIGNMENT_PER_FILE=2;
const ASSIGNMENT_TOTAL=ASSIGNMENT_FILES.length*ASSIGNMENT_PER_FILE;
let assignment=null;

function assignmentPair(questions,previous){
  const distinct=q=>typeof q?.family==='string'&&q.family.length>0;
  const candidates=[];
  for(let i=0;i<questions.length;i++)for(let j=i+1;j<questions.length;j++){
    const a=questions[i],b=questions[j];
    if(distinct(a)&&distinct(b)&&a.family!==b.family&&assignmentCombo([a,b])!==previous)candidates.push([a,b]);
  }
  return candidates.length?shuffle(shuffle(candidates)[0]):null;
}
function assignmentCombo(qs){return JSON.stringify(qs.map(q=>q.family).sort())}
function assignmentStrings(x){return Array.isArray(x)?x.filter(v=>typeof v==='string'):[]}
function assignmentQuestionKey(q){return q.noveltyKey??q.prompt}
function assignmentSeenKeys(id){return assignmentStrings(read(ASSIGNMENT_SEEN,{})?.[id]?.keys)}
function assignmentPreviousPortraits(){const rows=read(ASSIGNMENT_SEEN,{})?.reception?.faces;return Array.isArray(rows)?rows.filter(Number.isInteger):[]}
function assignmentPrepare(level){
  const stored=read(ASSIGNMENT_SEEN,{});
  const since=stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{};
  const sections=[],reserved={...since};
  for(const id of ASSIGNMENT_FILES){
    const prior=since[id+':'+level]||{},recent=assignmentStrings(since[id]?.keys);
    const previous=prior.combo;
    let data=null;
    for(let attempt=0;attempt<60&&!data;attempt++){
      let questions,pack,keys;
      if(id==='memory'){
        pack=drawAssignmentMemory(level,[],previous?JSON.parse(previous).join(','):undefined);
        questions=pack?.questions;
        if(!questions||questions.length!==2||!assignmentPair(questions,previous))continue;
        keys=[boardKey(pack)];
      }else if(id==='weekday'||id==='iq'){
        const calendarHistory=read(WD_NOVELTY_KEY,[]);
        const past=id==='iq'?assignmentStrings(read(IQ_HISTORY,[])):(Array.isArray(calendarHistory)?calendarHistory.filter(q=>q&&typeof q==='object').map(q=>q.noveltyKey??('weekday:'+wdLabel(q)+'は何曜日？')):[]);
        const draw=id==='weekday'?wdMakeQuestions:iqMake;
        const generated=draw(level,new Set([...recent,...past]),5);
        questions=generated&&assignmentPair(generated,previous);
        if(!questions)continue;
        keys=questions.map(assignmentQuestionKey);
      }else{
        const cfg=FIELD_CONFIGS.find(c=>c.id===id),make=window.BetsuhanMissionContent?.[cfg.generator];
        if(typeof make!=='function')return null;
        const fieldHistory=assignmentStrings(read(fieldKey(id,'history'),[]));
        const lastFaces=since.reception?.faces;
        const excludePortraits=Array.isArray(lastFaces)?lastFaces:fieldHistory.filter(k=>/^last-portrait:\d+$/.test(k)).map(k=>Number(k.slice(14)));
        pack=id==='reception'?make(level+1,{excludePortraits}):make(level+1);
        if(!pack?.questions)continue;
        questions=assignmentPair(pack.questions,previous);
        if(!questions)continue;
        keys=id==='mental'?questions.map(q=>'question:'+q.prompt):['evidence:'+pack.signature];
        if(keys.some(k=>fieldHistory.includes(k)))continue;
      }
      if(keys.some(k=>typeof k!=='string'||!k||recent.includes(k))||new Set(keys).size!==keys.length)continue;
      data={id,questions,pack:pack&&{...pack,questions}};
      reserved[id]={keys:[...keys,...recent].slice(0,240),...(id==='reception'?{faces:pack.portraitIds}: {})};
      reserved[id+':'+level]={combo:assignmentCombo(questions)};
    }
    if(!data)return null;
    sections.push(data);
  }
  return write(ASSIGNMENT_SEEN,reserved)?sections:null;
}
function assignmentStart(level){
  if(!Number.isInteger(level)||!FIELD_LEVELS[level])return;
  let sections;
  try{sections=storageOK?assignmentPrepare(level):null}catch{sections=null}
  if(!sections){noveltyAlert();return}
  exitCampaign();
  assignment={id:uid(),level,sections,step:0,answers:[],rounds:[],result:null};
  assignmentPlaySection();
}
function assignmentPlaySection(){
  if(!assignment||assignment.result)return;
  const section=assignment.sections[assignment.step];if(!section)return;
  if(section.id==='memory'){
    state.duration=section.pack.duration;launch(section.pack.kind,false,section.pack);
  }else if(section.id==='weekday'||section.id==='iq'){
    assignment.answers=[];beginMission('assignment-question');
    document.querySelector('[data-assignment-focus]')?.focus({preventScroll:true});
  }else{
    fieldCancelAudio();
    const cfg=FIELD_CONFIGS.find(c=>c.id===section.id);
    fieldRound={cfg,level:assignment.level,pack:section.pack,answers:[],score:0,saved:true,phase:cfg.id==='mental'?'report':'ready',card:0,error:false};
    beginMission('field-play');fieldFocus();
  }
}
function assignmentHeading(){
  if(!assignment||assignment.result)return '';
  const e=evOf(assignment.sections[assignment.step].id);
  return '配属テスト・'+FIELD_LEVELS[assignment.level]+' ｜ FILE '+e.file+' / 06';
}
function assignmentQuestion(){
  const s=assignment.sections[assignment.step],i=assignment.answers.length,q=s.questions[i],e=evOf(s.id);
  return playScreen({back:'assignment-leave',eyebrow:assignmentHeading(),title:esc(e.name),flow:FLOW_PLAIN,step:1,
    body:'<p class="qcount">問 '+(i+1)+' / '+ASSIGNMENT_PER_FILE+'</p><h2 class="qtext readable-copy" tabindex="-1" data-assignment-focus>'+promptLines(q.prompt)+'</h2><div class="wd-answers iq-answers'+wideOptions(q.options)+'" role="group" aria-label="選択肢">'+q.options.map(x=>btn(formatReadable(x),'assignment-answer',false,'data-value="'+esc(x)+'"')).join('')+'</div>'});
}
function assignmentAnswer(value){
  if(!assignment||state.page!=='assignment-question')return;
  const s=assignment.sections[assignment.step],q=s.questions[assignment.answers.length];
  if(!q?.options.includes(value))return;
  assignment.answers.push(value);
  if(assignment.answers.length<ASSIGNMENT_PER_FILE){
    render();window.scrollTo(0,0);document.querySelector('[data-assignment-focus]')?.focus({preventScroll:true});
  }else{
    assignmentCompleteFile(s.id,assignmentDetails(s.questions,assignment.answers));
  }
}
function assignmentDetails(questions,answers){
  return questions.map((q,i)=>({text:q.prompt,correct:String(q.answer),given:String(answers[i]),ok:String(q.answer)===String(answers[i]),why:q.why??q.explanation??'',faceOptions:q.faceOptions}));
}
function assignmentCompleteFile(id,details){
  if(!assignment||assignment.sections[assignment.step]?.id!==id||assignment.rounds.length!==assignment.step||details.length!==ASSIGNMENT_PER_FILE)return;
  assignment.rounds.push({id,details,score:details.filter(x=>x.ok).length});
  if(assignment.rounds.length<ASSIGNMENT_FILES.length){
    setPage('assignment-next');document.querySelector('[data-assignment-next]')?.focus({preventScroll:true});return;
  }
  const score=assignment.rounds.reduce((n,x)=>n+x.score,0);
  const summary={id:assignment.id,level:assignment.level,at:Date.now(),score,total:ASSIGNMENT_TOTAL,files:assignment.rounds.map(x=>({id:x.id,score:x.score}))};
  const records=read(ASSIGNMENT_SCORES,[]);
  const old=Array.isArray(records)?records:[];
  assignment.result={...summary,saved:write(ASSIGNMENT_SCORES,[summary,...old.filter(x=>x?.id!==summary.id)].slice(0,80))};
  setPage('assignment-result');
}
function assignmentNext(){
  if(!assignment||state.page!=='assignment-next'||assignment.rounds.length!==assignment.step+1)return;
  ++assignment.step;assignmentPlaySection();
}
function assignmentNextView(){
  const e=evOf(assignment.sections[assignment.step+1].id);
  return playScreen({back:'assignment-leave',eyebrow:assignmentHeading(),title:'報告完了',flow:FLOW_PLAIN,step:2,
    body:'<div class="filebox"><p class="sub">回答済み '+(assignment.rounds.length*ASSIGNMENT_PER_FILE)+' / '+ASSIGNMENT_TOTAL+' 問</p><h2>次は '+esc(e.name)+'</h2>'+btn('次のファイルへ','assignment-next',true,'data-assignment-next')+'</div>'});
}
function assignmentResult(){
  const a=assignment,r=a.result,title='配属テスト・'+FIELD_LEVELS[a.level];
  const review=a.rounds.map(x=>{
    const e=evOf(x.id);
    return '<details class="field-tape"><summary>'+esc(e.name)+' '+x.score+' / 2</summary>'+x.details.map(d=>'<div class="iq-explain">'+kv(d.ok?'正解':'不正解','')+reviewCopy({prompt:d.text,answer:d.correct,faceOptions:d.faceOptions},d.given,d.why??'')+(!d.ok&&d.why&&x.id!=='reception'?aiReviewButton(title,d.text,d.given,d.correct,d.why):'')+'</div>').join('')+'</details>';
  }).join('');
  return dossier({stamp:outcomeHTML(r.score,r.total,false),title:esc(title),items:kv('出題','6ファイル × 2問'),
    after:'<div class="sec"><h2>ファイル別の結果</h2><div class="card paper">'+review+'</div></div>',
    notice:r.saved?'':'<p class="notice">結果を端末に保存できませんでした。</p>',
    next:btn('新しい問題で再挑戦','start-assignment-test',true,'data-level="'+a.level+'"','btn-wide'),
    buttons:btn('難易度を選び直す','exam-menu',false,'','btn-quiet')});
}
function assignmentRecordPanel(){
  const r=read(ASSIGNMENT_SCORES,[]),records=Array.isArray(r)?r:[];
  const rows=FIELD_LEVELS.map((name,level)=>{
    const scores=records.filter(x=>x?.level===level&&Number.isInteger(x.score)&&x.score>=0&&x.score<=ASSIGNMENT_TOTAL&&x.total===ASSIGNMENT_TOTAL);
    return scores.length?kv(name,'最高 '+Math.max(...scores.map(x=>x.score))+' / '+ASSIGNMENT_TOTAL):'';
  }).join('');
  return rows?'<section class="recsec" aria-label="配属テストの記録"><h2>配属テスト</h2><div class="card paper">'+rows+'</div></section>':'';
}
function assignmentLeave(){
  if(!assignment||!confirm('今回の配属テストを終了しますか？'))return;
  exitCampaign();setPage('exam-menu');
}
