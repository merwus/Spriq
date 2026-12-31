import { useEffect, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, Eye, EyeOff, Volume2, XCircle } from 'lucide-react';
import type { WorldReadingPassage } from '../../data/languages/types';
import { speakLangText, stopLangSpeech } from '../../services/multiLangSpeech';
import { WorldVoiceNotice } from './WorldPronunciation';
import './languageWorkspace.css';

interface LanguageReadingLabProps {
  passages: WorldReadingPassage[];
  accentCode: string;
  showReading: boolean;
  completedIds: string[];
  accentColor: string;
  onComplete: (id: string) => void;
}

export function LanguageReadingLab({passages,accentCode,showReading,completedIds,onComplete}:LanguageReadingLabProps) {
  const [selectedId,setSelectedId]=useState(passages[0]?.id ?? '');
  const [showTranslation,setShowTranslation]=useState(false);
  const [answers,setAnswers]=useState<Record<string,number>>({});
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{return()=>stopLangSpeech();},[selectedId,accentCode]);
  const passage=passages.find(p=>p.id===selectedId)??passages[0];
  if(!passage)return <div className="lang-empty">На этой ступени нет текстов. Выберите другой уровень.</div>;
  const correctCount=passage.questions.filter((q,i)=>answers[passage.id+'_'+i]===q.correctIndex).length;
  const allCorrect=correctCount===passage.questions.length;
  return <section className="lang-lab" aria-label="Практика чтения">
    <div className="lang-section-intro"><h2>Чтение</h2><p>Прочитайте материал без перевода, затем проверьте понимание и разберите ответы.</p></div>
    <div className="lang-index" role="group" aria-label="Тексты для чтения">
      {passages.map(p=>{
        const active=p.id===passage.id,done=completedIds.includes(p.id);
        return <button key={p.id} type="button" className={`btn btn-sm ${active?'btn-primary':'btn-secondary'}`}
          aria-pressed={active} onClick={()=>{setSelectedId(p.id);setShowTranslation(false);requestAnimationFrame(()=>heading.current?.focus());}}>
          <span className="mono">{p.level}</span> {p.title} {done?'✓':''}</button>;
      })}
    </div>
    <article key={passage.id} className="card lang-content-card">
      <header className="lang-control-row" style={{justifyContent:'space-between',alignItems:'flex-start'}}>
        <div className="lang-section-intro"><div className="lang-control-row"><span className="badge lang-level mono">{passage.level}</span><span className="lang-kicker">{passage.genre}</span></div>
          <h3 ref={heading} tabIndex={-1}>{passage.title}</h3>
        </div>
        <div className="lang-control-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={()=>speakLangText(passage.text,accentCode,0.92)}><Volume2 size={16}/> Озвучить</button>
          <button type="button" className="btn btn-secondary btn-sm" aria-expanded={showTranslation} onClick={()=>setShowTranslation(v=>!v)}>{showTranslation?<EyeOff size={16}/>:<Eye size={16}/>} {showTranslation?'Скрыть перевод':'Перевод'}</button>
        </div>
      </header>
      <WorldVoiceNotice locale={accentCode} compact/>
      <p className="lang-reading-copy" lang={accentCode}>{passage.text}</p>
      {showReading&&passage.reading&&<div className="card-subtle mono" style={{fontSize:14,lineHeight:1.75,color:'var(--text-secondary)'}}>{passage.reading}</div>}
      {showTranslation&&<div className="card-subtle lang-translation" lang="ru"><strong>Перевод</strong><p style={{margin:'6px 0 0'}}>{passage.translationRu}</p></div>}
      {passage.glossary.length>0&&<div className="lang-glossary"><span className="lang-kicker">Слова к тексту</span>{passage.glossary.map(g=><span className="badge" key={g.term}><strong lang={accentCode}>{g.term}</strong> — {g.ru}</span>)}</div>}
    </article>
    <section key={passage.id+':questions'} className="card lang-content-card" aria-label="Проверка понимания">
      <div className="lang-control-row" style={{justifyContent:'space-between'}}>
        <strong className="lang-control-row"><BookOpen size={19} color="var(--accent)"/> Проверка понимания</strong>
        <span className="badge lang-level">{correctCount}/{passage.questions.length}</span>
      </div>
      <div className="progress-track" role="progressbar" aria-label="Верных ответов" aria-valuenow={correctCount} aria-valuemin={0} aria-valuemax={passage.questions.length}><div className="progress-fill" style={{width:correctCount/Math.max(1,passage.questions.length)*100+'%'}}/></div>
      {passage.questions.map((q,qi)=>{
        const key=passage.id+'_'+qi,picked=answers[key],correct=picked===q.correctIndex;
        return <div key={key} style={{display:'grid',gap:9,paddingTop:12,borderTop:'1px solid var(--border)'}}>
          <h4 style={{fontSize:15.5,lineHeight:1.45,margin:0}}>{qi+1}. {q.prompt}</h4>
          <div className="lang-check-grid">
            {q.options.map((opt,oi)=>{
              const isPicked=picked===oi,isRight=oi===q.correctIndex,answered=picked!==undefined;
              const border=answered&&isRight?'var(--success-border)':answered&&isPicked?'var(--danger-border)':'var(--border)';
              const background=answered&&isRight?'var(--success-soft)':answered&&isPicked?'var(--danger-soft)':'var(--surface)';
              return <button key={oi} type="button" className="lang-choice" aria-pressed={isPicked} data-correct={answered&&isRight} data-wrong={answered&&isPicked&&!isRight}
                style={{border:'1.5px solid '+border,background,cursor:'pointer'}}
                onClick={()=>{const next={...answers,[key]:oi};setAnswers(next);if(passage.questions.every((qq,qii)=>next[passage.id+'_'+qii]===qq.correctIndex)&&!completedIds.includes(passage.id))onComplete(passage.id);}}>{opt}</button>;
            })}
          </div>
          {picked!==undefined&&<div key={key+':'+picked} role="status" className="lang-answer-note" data-outcome={correct?'correct':'wrong'} style={{padding:11,borderRadius:10,background:correct?'var(--success-soft)':'var(--danger-soft)',color:'var(--text)'}}>
            <span className="lang-control-row" style={{fontWeight:700,color:correct?'var(--success)':'var(--danger)'}}>{correct?<CheckCircle2 size={16}/>:<XCircle size={16}/>} {correct?'Верно':'Попробуйте ещё раз'}</span><div>{q.explanation}</div>
          </div>}
        </div>;
      })}
      {allCorrect&&<div className="badge badge-success" role="status" style={{justifySelf:'start'}}>Текст прочитан и понят полностью!</div>}
    </section>
  </section>;
}
