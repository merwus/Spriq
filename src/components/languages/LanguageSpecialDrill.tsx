import { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2, XCircle } from 'lucide-react';
import type { WorldSpecialDrillItem } from '../../data/languages/types';
import { speakLangText, stopLangSpeech } from '../../services/multiLangSpeech';
import { WorldVoiceNotice } from './WorldPronunciation';
import './languageWorkspace.css';

interface LanguageSpecialDrillProps {
  title:string;description:string;items:WorldSpecialDrillItem[];accentCode:string;accentColor:string;showReading:boolean;
}

export function LanguageSpecialDrill({title,description,items,accentCode,showReading}:LanguageSpecialDrillProps){
  const [idx,setIdx]=useState(0),[picked,setPicked]=useState<number|null>(null),[score,setScore]=useState(0),[doneCount,setDoneCount]=useState(0);
  useEffect(()=>{return()=>stopLangSpeech();},[idx,accentCode]);
  if(!items.length)return null;
  const item=items[idx],finished=doneCount>=items.length,correct=picked===item.correctIndex;
  return <section className="card lang-content-card" aria-label={title} style={{maxWidth:760,marginInline:'auto',width:'100%'}}>
    <header className="lang-section-intro">
      <span className="lang-kicker">Короткий тренажёр</span><h3>{title}</h3><p>{description}</p>
    </header>
    <div className="lang-control-row" style={{justifyContent:'space-between'}}><span className="badge lang-level">Задание {idx+1}/{items.length}</span><span className="badge">{score} верно из {doneCount}</span></div>
    <div className="progress-track" role="progressbar" aria-label="Ход тренировки" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={items.length}><div className="progress-fill" style={{width:doneCount/items.length*100+'%'}}/></div>
    <div key={item.id} className="card-subtle lang-vocab-face lang-study-item" style={{minHeight:180,textAlign:'center',display:'grid',justifyItems:'center',gap:8}}>
      <span className="lang-kicker">{item.prompt}</span>
      <strong className="lang-speech-phrase" lang={accentCode} style={{color:'var(--text)',borderBottom:item.badgeColor?'3px solid '+item.badgeColor:undefined,paddingBottom:item.badgeColor?5:0}}>{item.word}</strong>
      {showReading&&item.reading&&<span className="mono" style={{color:'var(--text-secondary)'}}>{item.reading}</span>}
      <span style={{color:'var(--text-secondary)'}}>{item.ru}</span>
      <div className="lang-control-row" style={{justifyContent:'center'}}><button type="button" className="btn btn-secondary btn-sm" onClick={()=>speakLangText(item.word,accentCode,1)}><Volume2 size={16}/> Прослушать</button><button type="button" className="btn btn-secondary btn-sm" onClick={()=>speakLangText(item.word,accentCode,.72)}>Медленно</button></div><WorldVoiceNotice locale={accentCode} compact/>
    </div>
    <div className="lang-check-grid">
      {item.options.map((opt,oi)=>{
        const isRight=oi===item.correctIndex,isPicked=oi===picked;
        return <button key={opt} type="button" className="lang-choice" disabled={picked!==null}
          aria-pressed={isPicked} data-correct={picked!==null&&isRight} data-wrong={picked!==null&&isPicked&&!isRight}
          onClick={()=>{setPicked(oi);setDoneCount(c=>c+1);if(isRight)setScore(s=>s+1);}}
          style={{fontWeight:650,border:'1px solid '+(picked!==null&&isRight?'var(--success-border)':isPicked?'var(--danger-border)':'var(--border)'),background:picked!==null&&isRight?'var(--success-soft)':isPicked?'var(--danger-soft)':'var(--surface)'}}>{opt}</button>;
      })}
    </div>
    {picked!==null&&<div className="lang-feedback lang-answer-note" data-outcome={correct?'correct':'wrong'} role="status" style={{border:'1px solid '+(correct?'var(--success-border)':'var(--danger-border)'),background:correct?'var(--success-soft)':'var(--danger-soft)',padding:13,borderRadius:12}}>
      <div><strong className="lang-control-row" style={{color:correct?'var(--success)':'var(--danger)'}}>{correct?<CheckCircle2 size={17}/>:<XCircle size={17}/>} {correct?'Верно':'Разберите ответ'}</strong>{item.explanation}</div>
      {!finished&&<button type="button" className="btn btn-primary" onClick={()=>{setPicked(null);setIdx(i=>i+1)}}>Следующее</button>}
    </div>}
    {finished&&<div className="card-subtle lang-control-row" role="status" style={{justifyContent:'space-between'}}><strong>Тренировка завершена · {score}/{items.length}</strong><button type="button" className="btn btn-secondary" onClick={()=>{setIdx(0);setPicked(null);setScore(0);setDoneCount(0)}}><RotateCcw size={15}/> Пройти заново</button></div>}
  </section>;
}
