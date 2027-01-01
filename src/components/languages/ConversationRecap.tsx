import {useEffect,useState} from 'react';
import {useVisibleNow} from '../useVisibleNow';
import {PRIVATE_EDITED,PRIVATE_REMOTE,PRIVATE_PREFIX} from '../../services/privateStudyKey';
import {TALK_CARDS} from '../../data/conversationCards';
import {checkPhrase,phraseQueue,reviewExamples,savePhrase,phraseKey,type PhraseRecord} from '../../services/conversationReview';
import type {ConversationMessage} from '../../services/conversationApi';
import '../learning/contextTutor.css';

/** Only the learner's confirmed utterances are used. A persisted card contains no transcript. */
export function ConversationRecap({scope,locale,messages,onResume}:{scope:string;locale:string;messages:readonly ConversationMessage[];onResume:()=>void}){
  const [lines,setLines]=useState(()=>messages.filter(x=>x.role==='user').slice(-8).map(x=>x.content));
  const [confirmed,setConfirmed]=useState(false),[saved,setSaved]=useState<string[]>([]),[error,setError]=useState('');
  const results=confirmed?reviewExamples(locale,lines):[];
  return <section className="card phrase-recap" data-testid="talk-recap" aria-label="Разбор разговора">
    <h3 tabIndex={-1} ref={el=>{if(el&&!confirmed&&document.activeElement?.tagName==='BODY')el.focus();}}>Разбор разговора</h3>
    {!confirmed?<div className="phrase-recap-content">
      <p>Проверьте, что это ваши слова. Ошибку распознавания исправьте или удалите реплику: она не должна становиться учебной ошибкой.</p>
      {lines.map((s,i)=><label className="phrase-review-row" key={i}>Реплика {i+1}
        <textarea rows={2} className="input" lang={locale} maxLength={500} value={s} onChange={e=>setLines(old=>old.map((x,j)=>j===i?e.target.value:x))}/></label>)}
      <div className="tutor-actions"><button type="button" className="btn btn-primary" disabled={!lines.some(x=>x.trim())} onClick={()=>setConfirmed(true)}>Подтвердить текст</button><button type="button" className="btn btn-secondary" onClick={onResume}>Вернуться в диалог</button></div>
    </div>:<div className="phrase-recap-content">
      <p>Разбор по проверенным конструкциям курса. Это не оценка акцента или всей реплики.</p>
      {results.length?results.map(({card,quote,better})=><article className="phrase-review-row" key={card.id}><small>{card.error?'Конструкция для разбора':'Полезное выражение'} · {card.label}</small>
        <p>Вы сказали: <q lang={locale}>{quote}</q></p>{better&&<strong lang={locale}>{better}</strong>}<p>{card.tip}</p>
        <button type="button" className="btn btn-secondary btn-sm" disabled={saved.includes(card.id)} onClick={()=>{
          try{savePhrase(scope,card.id);setSaved(v=>[...v,card.id]);setError('');window.dispatchEvent(new Event('spriq-phrase-update'));window.dispatchEvent(new Event(PRIVATE_EDITED));}
          catch{setError('Не удалось сохранить повторение. Проверьте доступ к хранилищу.');}
        }}>{saved.includes(card.id)?'В практике языка':'Повторить в другой ситуации'}</button>
      </article>):<div className="card-subtle"><p>Для этих фраз нет проверенного исправления в банке. Это не означает, что ошибок нет.</p><p>Ваша реплика: <q lang={locale}>{lines.filter(x=>x.trim()).at(-1)}</q></p><p>Попробуйте выразить ту же мысль другому собеседнику: например, вместо друга обратитесь к сотруднику гостиницы. Чтобы потренировать конкретную конструкцию, можно попросить собеседника повторить сказанное.</p><button type="button" className="btn btn-secondary btn-sm" disabled={saved.length>0} onClick={()=>{
        try{const id=locale.split('-')[0].toLowerCase()+':clarify';savePhrase(scope,id);setSaved([id]);setError('');window.dispatchEvent(new Event('spriq-phrase-update'));window.dispatchEvent(new Event(PRIVATE_EDITED));}
        catch{setError('Не удалось сохранить упражнение.');}
      }}>{saved.length?'В практике языка':'В практику: как переспросить'}</button></div>}
      <small>При добавлении в практику сохраняется только тема выражения и срок повторения. Звук и текст разговора не сохраняются.</small>
      {saved.length>0&&<PhraseQueue scope={scope} locale={locale}/>}
      {error&&<p role="alert">{error}</p>}
      <div className="tutor-actions"><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{setSaved([]);setError('');setConfirmed(false);}}>Уточнить текст</button><button type="button" className="btn btn-secondary btn-sm" onClick={onResume}>Вернуться в диалог</button></div>
    </div>}
  </section>;
}
export function PhraseQueue({scope,locale,startDue=false}:{scope:string;locale:string;startDue?:boolean}){return <Queue key={scope+':'+locale} scope={scope} locale={locale} startDue={startDue}/>;}
function Queue({scope,locale,startDue}:{scope:string;locale:string;startDue:boolean}){
  const [open,setOpen]=useState(startDue);
  const [now]=useVisibleNow();
  const [rows,setRows]=useState<PhraseRecord[]>([]),[error,setError]=useState(''),[active,setActive]=useState<PhraseRecord|null>(null),[input,setInput]=useState(''),[verdict,setVerdict]=useState('');
  useEffect(()=>{
    function refresh(){try{setRows(phraseQueue(scope,locale));setError('');}catch{setError('Не удалось прочитать очередь повторения выражений.');}}
    const storage=(e:StorageEvent)=>{if(e.key===null||e.key.startsWith(PRIVATE_PREFIX)){setActive(null);refresh();}};
    refresh();if(startDue){try{setActive(phraseQueue(scope,locale).find(r=>r.dueAt<=Date.now())??null);}catch{/* refresh already reports storage error */}}
    const remote=(e:Event)=>{const change=(e as CustomEvent<{scope:string;keys:string[]}>).detail;if(change?.scope===scope&&change.keys.some(k=>k.startsWith(PRIVATE_PREFIX)&&k.includes('speaking-practice'))){setActive(null);refresh();}};window.addEventListener(PRIVATE_REMOTE,remote);window.addEventListener('storage',storage);window.addEventListener('spriq-phrase-update',refresh);
    return()=>{window.removeEventListener(PRIVATE_REMOTE,remote);window.removeEventListener('storage',storage);window.removeEventListener('spriq-phrase-update',refresh);};
  },[scope,locale,startDue]);
  const card=active&&TALK_CARDS.find(c=>c.id===active.cardId);
  if(!rows.length&&!error)return null;
  const date=(n:number)=>new Date(n).toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
  return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)} className="phrase-recap" data-testid="talk-queue"><summary>Фразы из разговоров · {rows.filter(r=>r.dueAt<=now).length} к повторению</summary><div className="phrase-recap-content">
    {error&&<p role="alert">{error}</p>}
    {card&&active?<div className="phrase-review-row"><strong>{card.label} · новая ситуация</strong>
      <form onSubmit={e=>{e.preventDefault();if(!input.trim()||verdict)return;try{const result=checkPhrase(scope,active,input);setVerdict((result.correct?'Верно.':'Ответ по ключу: '+result.key+'.')+' Следующее повторение: '+date(result.dueAt)+'.');window.dispatchEvent(new Event('spriq-phrase-update'));window.dispatchEvent(new Event(PRIVATE_EDITED));}catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить проверку.');}}}>
        <label>{card.practice[active.round%card.practice.length][0]}<input className="input" aria-label="Пропущенное слово" lang={locale} value={input} disabled={!!verdict} onChange={e=>setInput(e.target.value)}/></label>
        {!verdict&&<button type="submit" className="btn btn-primary btn-sm" disabled={!input.trim()}>Проверить слово</button>}
      </form>{verdict&&<p role="status">{verdict}</p>}
      <button type="button" className="btn btn-secondary btn-sm" onClick={()=>setActive(null)}>К списку выражений</button></div>:
      rows.map(row=><div className="phrase-review-row" key={row.cardId}><strong>{TALK_CARDS.find(c=>c.id===row.cardId)?.label}</strong>
        <small>{row.dueAt<=now?'Можно повторить сейчас':'Следующее повторение: '+date(row.dueAt)}</small>
        <div className="tutor-actions"><button type="button" className="btn btn-secondary btn-sm" onClick={()=>{setActive(row);setInput('');setVerdict('');}}>{row.dueAt<=now?'Начать':'Потренироваться раньше'}</button><button type="button" className="btn btn-ghost btn-sm" onClick={()=>{try{localStorage.removeItem(phraseKey(scope,row.cardId));window.dispatchEvent(new Event('spriq-phrase-update'));window.dispatchEvent(new Event(PRIVATE_EDITED));}catch{setError('Не удалось удалить повторение.');}}}>Убрать</button></div></div>)}
  </div></details>;
}
