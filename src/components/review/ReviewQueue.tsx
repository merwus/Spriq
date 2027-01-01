import { useEffect, useState } from 'react';
import { ArrowRight, Clock3 } from 'lucide-react';
import { loadCodeSrsMap } from '../../services/codeSrs';
import { loadEnglishSrsMap } from '../../services/englishSrs';
import { loadWorldSrs } from '../../services/multiLangSrs';
import { loadFlashcards, noteKeys } from '../../services/notesStore';
import { phraseQueue } from '../../services/conversationReview';
import { buildReviewQueue, type ReviewQueueItem, type ReviewTarget } from '../../services/reviewQueue';
import './reviewQueue.css';

// Only the already-existing spaced review systems are read here. Guest sample
// flashcards are not a pending commitment until explicitly stored/created.
function readQueue(scope: string): ReviewQueueItem[] {
  const now=Date.now();
  try {
    const values=<T,>(record:Record<string,T>)=>Object.values(record??{});
    const phrases=(id:string)=>{try{return phraseQueue(scope,id)}catch{return []}};
    return buildReviewQueue({
      code:values(loadCodeSrsMap(scope)),
      english:values(loadEnglishSrsMap(scope)),
      world:{de:values(loadWorldSrs('de',scope)),fr:values(loadWorldSrs('fr',scope)),es:values(loadWorldSrs('es',scope)),zh:values(loadWorldSrs('zh',scope))},
      phrases:{en:phrases('en'),de:phrases('de'),fr:phrases('fr'),es:phrases('es'),zh:phrases('zh')},
      notes:localStorage.getItem(noteKeys(scope)[1])!==null?loadFlashcards(scope):[],
    },now,new Date(now).toISOString().slice(0,10));
  } catch {return [];}
}
export function ReviewQueue({scope,onOpen}: {scope:string;onOpen:(target:ReviewTarget)=>void}) {
  const [items,setItems]=useState(()=>readQueue(scope));
  useEffect(()=>{
    const refresh=()=>setItems(readQueue(scope));
    const onRemote=(e:Event)=>{if((e as CustomEvent<{scope:string}>).detail?.scope===scope)refresh();};
    refresh();window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);window.addEventListener('spriq:private-study-remote',onRemote);
    const visible=()=>{if(!document.hidden)refresh();};
    document.addEventListener('visibilitychange',visible);
    const interval=window.setInterval(visible,60_000);
    return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh);window.removeEventListener('spriq:private-study-remote',onRemote);document.removeEventListener('visibilitychange',visible);window.clearInterval(interval);};
  },[scope]);
  if(!items.length)return null;
  return <section className="card cross-review" aria-labelledby="cross-review-title">
    <details>
      <summary><span className="cross-review-title"><Clock3 size={20} aria-hidden="true"/><span id="cross-review-title">Другие повторы на сегодня</span></span><span className="badge tabular">{items.reduce((sum,item)=>sum+item.count,0)}</span></summary>
      <div className="cross-review-list">{items.map(item=><button type="button" className="cross-review-row" key={item.id} onClick={()=>onOpen(item.target)}><strong>{item.title}</strong><span>{item.count} к повтору</span><ArrowRight size={16} aria-hidden="true"/></button>)}</div>
      <p>Переход к вашему текущему расписанию практики без дублирования карточек.</p>
    </details>
  </section>;
}
