/* A missed question stays local until the learner explicitly chooses a target. */
(() => {
  const make=(tag,name,text)=>{
    const node=document.createElement(tag);
    if(name)node.className=name;
    if(text)node.textContent=text;
    return node;
  };
  const draft=({mission,question,given,correct,evidence})=>[
    '「別班配属テスト」で間違えた1問を、日本語で解説してください。',
    '任務：'+mission,'問題：'+question,'私の回答：'+given,'正解：'+correct,
    evidence?'補足：'+evidence:'',
    '答えだけでなく、必要な条件をどう使えば正解にたどり着けるか、短い手順で示してください。私の回答と正解の違いと、次に見落とさないコツを1つ添えてください。回答を選んだ理由は決めつけないでください。'
  ].filter(Boolean).join('\n');
  // Muse has no official URL prefill. On a phone the text goes through the share sheet (the learner picks Muse, it lands as a draft);
  // elsewhere the learner copies it and opens Muse. MUSE_URL is the official web entry (Muse docs, Quick Facts).
  const MUSE_URL='https://muse.ai';
  const mobile=()=>/Android|iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest?.('[data-ai-review]');
    if(!trigger||document.querySelector('.ai-review-dialog'))return;
    let data;
    try{data=JSON.parse(trigger.dataset.aiReview)}catch{return}
    if(!data||!['mission','question','given','correct'].every(k=>typeof data[k]==='string'&&data[k]))return;
    const text=draft(data),payload={text};
    const dlg=make('dialog','ai-review-dialog paper');
    dlg.setAttribute('aria-labelledby','ai-review-heading');
    const heading=make('h2','mincho','AIに解説を聞く');heading.id='ai-review-heading';
    const summary=make('p','ai-review-question readable-copy',data.question);
    if(typeof promptLines==='function')summary.innerHTML=promptLines(data.question);
    const info=make('p','ai-review-info','相談先に渡すのは、この問題・回答・正解と解説に必要な情報だけです。');
    const actions=make('div','ai-review-options');
    const gpt=make('a','ai-review-target','ChatGPT');
    const url=new URL('https://chatgpt.com/');
    url.searchParams.set('prompt',text);
    gpt.href=url.href;gpt.target='_blank';gpt.rel='noopener noreferrer';gpt.referrerPolicy='no-referrer';
    const feedback=make('p','ai-review-feedback');feedback.setAttribute('role','status');feedback.hidden=true;
    const say=message=>{feedback.textContent=message;feedback.hidden=false;};
    let canUseShare=false;
    try{canUseShare=mobile()&&typeof navigator.share==='function'&&(!navigator.canShare||navigator.canShare(payload));}catch{}
    let note;
    if(canUseShare){
      const muse=make('button','ai-review-target','Muse');muse.type='button';
      muse.addEventListener('click',async()=>{
        muse.disabled=true;feedback.hidden=true;
        try{await navigator.share(payload);}
        catch(e){if(e?.name!=='AbortError')say('共有を開けませんでした。もう一度お試しください。');}
        finally{muse.disabled=false;}
      });
      actions.append(gpt,muse);
      note=make('p','ai-review-info','Museは共有の一覧から選ぶと、相談文が入力欄に下書きとして入ります。');
    }else{
      const copy=make('button','ai-review-target','Muse用にコピー');copy.type='button';
      copy.addEventListener('click',async()=>{
        feedback.hidden=true;
        try{await navigator.clipboard.writeText(text);say('コピーしました。Museを開いて入力欄に貼り付けてください。');}
        catch{say('コピーできませんでした。もう一度お試しください。');}
      });
      actions.append(gpt,copy);
      note=make('p','ai-review-info','Museは相談文をコピーしてから開き、入力欄に貼り付けます。');
      const open=make('a','ai-review-muse-open','Museを開く');
      open.href=MUSE_URL;open.target='_blank';open.rel='noopener noreferrer';open.referrerPolicy='no-referrer';
      note.append(' ',open);
    }
    const close=make('button','ai-review-close','閉じる');close.type='button';close.autofocus=true;
    close.addEventListener('click',()=>dlg.close());
    dlg.addEventListener('close',()=>{dlg.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});});
    dlg.append(heading,summary,info,actions,note,feedback,close);
    document.body.append(dlg);
    dlg.showModal();
  });
})();
