import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, PenLine, Volume2 } from 'lucide-react';
import type { WorldWritingPrompt } from '../../data/languages/types';
import { speakLangText, stopLangSpeech } from '../../services/multiLangSpeech';
import { WorldVoiceNotice } from './WorldPronunciation';
import './languageWorkspace.css';

interface LanguageWritingLabProps {
  prompts: WorldWritingPrompt[];
  accentCode: string;
  completedIds: string[];
  accentColor: string;
  onComplete: (id: string) => void;
}

export function LanguageWritingLab({prompts,accentCode,completedIds,onComplete}:LanguageWritingLabProps) {
  const [selectedId,setSelectedId]=useState(prompts[0]?.id??'');
  // Keep the text when switching between prompts during this study visit.
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [checked,setChecked]=useState(false);
  const [showModel,setShowModel]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{return()=>stopLangSpeech();},[selectedId,accentCode,showModel]);
  const prompt=prompts.find(p=>p.id===selectedId)??prompts[0];
  if(!prompt)return <div className="lang-empty">На этой ступени нет письменных заданий. Выберите другой уровень.</div>;
  const draft=drafts[prompt.id]??'',isCjk=accentCode.startsWith('zh'),unit=isCjk?'иероглифов':'слов';
  const wordsCount=isCjk?(draft.match(/\p{Script=Han}/gu)??[]).length:draft.trim()?draft.trim().split(/\s+/).length:0;
  const lowDraft=draft.toLowerCase(),matchedKeywords=prompt.targetKeywords.filter(k=>lowDraft.includes(k.toLowerCase()));
  const enoughLength=wordsCount>=prompt.minWords,passed=enoughLength&&matchedKeywords.length>=Math.max(1,prompt.targetKeywords.length-1);
  return <section className="lang-lab" aria-label="Письменная практика">
    <div className="lang-section-intro"><h2>Письмо</h2><p>Напишите свой текст для заданной ситуации. Используйте образец и критерии, чтобы оценить смысл, структуру и язык.</p></div>
    <div className="lang-index" role="group" aria-label="Темы письменной практики">
      {prompts.map(p=>{
        const active=p.id===prompt.id,done=completedIds.includes(p.id);
        return <button key={p.id} type="button" className={`btn btn-sm ${active?'btn-primary':'btn-secondary'}`} aria-pressed={active} onClick={()=>{setSelectedId(p.id);setChecked(false);setShowModel(false);requestAnimationFrame(()=>heading.current?.focus());}}>
          <span className="mono">{p.level}</span> {p.title} {done?'✓':''}
        </button>;
      })}
    </div>
    <article key={prompt.id} className="card lang-content-card">
      <div className="lang-section-intro">
        <div className="lang-control-row"><span className="badge lang-level">{prompt.level}</span><span className="badge">Минимум: {prompt.minWords} {unit}</span></div>
        <h3 ref={heading} tabIndex={-1}>{prompt.title}</h3>
        <p>{prompt.scenario}</p>
      </div>
      <div className="card-subtle lang-glossary">
        <span className="lang-kicker">Опорные маркеры</span>
        {prompt.targetKeywords.map(kw=>{
          const hit=lowDraft.includes(kw.toLowerCase());
          return <span key={kw} className={`badge mono ${hit?'badge-success':''}`} lang={accentCode}>{hit?'✓ ':''}{kw}</span>;
        })}
      </div>
      <div style={{display:'grid',gap:8}}>
        <label htmlFor="language-written-answer" style={{fontWeight:650}}>Ваш письменный ответ</label>
        <textarea id="language-written-answer" aria-label="Ваш письменный ответ" lang={accentCode} className="textarea lang-write-body"
          value={draft} placeholder="Напишите свой ответ здесь…" onChange={e=>{setDrafts(prev=>({...prev,[prompt.id]:e.target.value}));if(checked)setChecked(false);}}/>
        <div className="lang-control-row" style={{justifyContent:'space-between'}}>
          <span className={`badge mono ${enoughLength?'badge-success':''}`}>{wordsCount} / {prompt.minWords} {unit}</span>
          <span style={{fontSize:12,color:'var(--text-secondary)'}}>Маркеры: {matchedKeywords.length}/{prompt.targetKeywords.length}</span>
        </div>
        <div className="progress-track" role="progressbar" aria-label="Объём письменного ответа" aria-valuenow={Math.min(wordsCount,prompt.minWords)} aria-valuemin={0} aria-valuemax={prompt.minWords}>
          <div className="progress-fill" style={{width:Math.min(100,wordsCount/Math.max(1,prompt.minWords)*100)+'%'}}/>
        </div>
      </div>
      <div className="lang-control-row" style={{justifyContent:'space-between'}}>
        <button type="button" className="btn btn-secondary" aria-expanded={showModel} onClick={()=>setShowModel(v=>!v)}>{showModel?<EyeOff size={16}/>:<Eye size={16}/>} {showModel?'Скрыть образец':'Образец'}</button>
        <button type="button" className="btn btn-primary" disabled={wordsCount===0} onClick={()=>{setChecked(true);if(passed&&!completedIds.includes(prompt.id))onComplete(prompt.id);}}><PenLine size={16}/> Проверить по рубрике</button>
      </div>
      {checked&&<div className="card-subtle lang-response" data-outcome={passed?'correct':'review'} role="status" style={{borderColor:passed?'var(--success-border)':'var(--warning-border)',background:passed?'var(--success-soft)':'var(--warning-soft)',fontSize:13.5}}>
        <div className="lang-control-row" style={{fontWeight:700,color:'var(--text)',marginBottom:8}}><CheckCircle2 size={17} color={passed?'var(--success)':'var(--warning)'}/>{passed?'Проверены длина и опорные слова. Смысл, стиль и точность оцените по критериям ниже.':'Не хватает объёма или опорных слов. Автопроверка не оценивает смысл ответа.'}</div>
        <ul style={{margin:0,paddingLeft:20,lineHeight:1.65,color:'var(--text-secondary)'}}>{prompt.rubricChecklist.map(r=><li key={r}>{r}</li>)}</ul>
      </div>}
      {showModel&&<div className="card-subtle lang-translation" style={{display:'grid',gap:10}}>
        <div className="lang-control-row" style={{justifyContent:'space-between'}}><strong>Пример ответа</strong><button type="button" className="btn btn-secondary btn-sm" onClick={()=>speakLangText(prompt.modelAnswer,accentCode,0.94)}><Volume2 size={16}/> Озвучить</button></div>
        <WorldVoiceNotice locale={accentCode} compact/>
        <p lang={accentCode} style={{margin:0,fontSize:16,lineHeight:1.75,color:'var(--text)',whiteSpace:'pre-line'}}>{prompt.modelAnswer}</p>
        <p lang="ru" style={{margin:0,fontSize:14,lineHeight:1.65}}>{prompt.modelTranslationRu}</p>
      </div>}
    </article>
  </section>
}
