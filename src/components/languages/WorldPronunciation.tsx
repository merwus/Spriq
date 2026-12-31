import { useEffect, useState, useSyncExternalStore } from 'react';
import { Headphones, Keyboard, Mic, Square, Volume2 } from 'lucide-react';
import { checkTypedAnswer, speakLangText, stopLangSpeech } from '../../services/multiLangSpeech';
import { getSpeechStatus } from '../../services/speechApi';
import { getSpeechPlaybackState, subscribeSpeechPlayback } from '../../services/speechPlayback';
import { PronunciationPractice, type PronunciationPracticeResult } from './PronunciationPractice';
import type { WorldVocabItem } from '../../data/languages/types';

export type WorldPronunciationTarget = {text:string;reading?:string;ru?:string;label?:string};
export function vocabularyPronunciationTarget(word:WorldVocabItem):WorldPronunciationTarget{
  const article=word.article??'';
  const text=article?article+(/['’]$/u.test(article)?'':' ')+word.word:word.word;
  return {text,reading:word.reading,ru:word.ru,label:'Словарь'};
}

export function WorldVoiceNotice({locale,compact=false}:{locale:string;compact?:boolean}){
  const playback=useSyncExternalStore(subscribeSpeechPlayback,getSpeechPlaybackState,getSpeechPlaybackState);
  const [availability,setAvailability]=useState<{available:boolean;locale:string;voice:string|null;model:string|null}|null>(null);
  const [statusFailed,setStatusFailed]=useState(false);
  useEffect(()=>{
    let alive=true;
    setAvailability(null);setStatusFailed(false);
    getSpeechStatus().then(status=>{
      const v=status.tts[locale];
      if(alive)setAvailability(v?{available:v.available,locale:v.locale??locale,voice:v.voice??null,model:v.model??null}:null);
    }).catch(()=>{if(alive)setStatusFailed(true)});
    return()=>{alive=false};
  },[locale]);
  const own=playback.requestedLocale?.toLowerCase()===locale.toLowerCase();
  const waiting=own&&playback.phase==='loading';
  const active=own&&(playback.phase==='playing'||playback.phase==='ended');
  const actual=active?playback.locale:null;
  const source=active?(playback.source==='piper'?'Нейроголос SPRIQ (Piper)':playback.source==='browser'?'Локальный голос устройства':null):null;
  const mismatch=actual&&actual.toLowerCase()!==locale.toLowerCase();
  return <div className="lang-voice-notice" data-testid="world-voice-status" data-phase={own?playback.phase:'idle'} role="status" aria-live="polite">
    {waiting?<><span className="badge lang-level">Загрузка образца…</span></>:active&&source?<><span className="badge lang-level">{source}</span><span>{actual??'Фактическая локаль не указана'}{mismatch?' · вместо выбранного '+locale:''}{playback.voice?' · '+playback.voice:''}</span></>:own&&playback.phase==='error'?<span style={{color:'var(--danger)'}}>{playback.error??'Голос недоступен. Проверьте соединение или локальные голоса устройства.'}</span>:availability?.available?<><span className="badge lang-level">Нейроголос доступен</span><span>{availability.locale}{availability.locale.toLowerCase()!==locale.toLowerCase()?' · вместо выбранного '+locale:''}{!compact&&availability.voice?' · '+availability.voice:''}</span></>:<span>Выбран вариант <strong>{locale}</strong>. {statusFailed?'Сервер речи недоступен.':availability&&!availability.available?'Нейроголос пока недоступен.':'Проверяем доступность сервера речи.'} {!compact?'При отсутствии модели возможен только локальный голос устройства.':''}</span>}
    {!compact&&<a href="/speech-credits.html" target="_blank" rel="noopener noreferrer">Голоса и лицензии</a>}
  </div>;
}

interface Props extends WorldPronunciationTarget{
  locale:string;
  disabled?:boolean;
  onResult?:(result:PronunciationPracticeResult)=>void;
  onTypedSuccess?:(almost:boolean)=>void;
}

export function WorldPronunciationPanel({text,reading,ru,label,locale,disabled=false,onResult,onTypedSuccess}:Props){
  const playback=useSyncExternalStore(subscribeSpeechPlayback,getSpeechPlaybackState,getSpeechPlaybackState);
  const [busy,setBusy]=useState(false),[typedMode,setTypedMode]=useState(false),[typed,setTyped]=useState(''),[typedFailed,setTypedFailed]=useState(false),[playError,setPlayError]=useState('');
  const playing=playback.phase==='playing'||playback.phase==='loading';
  const isChinese=locale.toLowerCase().startsWith('zh');
  function play(rate:number){
    if(busy)return;
    setPlayError('');
    if(!speakLangText(text,locale,rate,undefined,reason=>setPlayError(reason)))setPlayError('Не удалось запустить образец. Проверьте соединение или локальный голос устройства.');
  }
  function checkText(){
    if(!typed.trim()||disabled||busy)return;
    const value=isChinese?typed.replace(/\s+/gu,''):typed;
    const expected=isChinese?text.replace(/\s+/gu,''):text;
    const outcome=checkTypedAnswer(value, expected);
    if(outcome.ok){setTypedFailed(false);onTypedSuccess?.(outcome.almost);}
    else setTypedFailed(true);
  }
  return <section className="lang-pronunciation-panel" aria-label="Тренировка произношения">
    <div className="card-subtle lang-pronunciation-target">
      {label&&<span className="lang-kicker">{label}</span>}
      <div className="lang-speech-phrase" lang={locale}>{text}</div>
      {reading&&<div className="mono" style={{fontSize:14,color:'var(--text-secondary)'}}>{reading}</div>}
      {ru&&<div style={{fontSize:14,color:'var(--text-secondary)'}}>{ru}</div>}
    </div>
    <div className="lang-section-intro">
      <h3>1. Послушайте образец</h3>
      <p>Обычный темп и замедленное произношение. Повторите фразу, затем проверьте, какие слова распознаны.</p>
    </div>
    <div className="lang-control-row">
      <button type="button" className="btn btn-secondary" data-testid="world-model-normal" disabled={busy} onClick={()=>play(1)}><Volume2 size={17}/> Образец</button>
      <button type="button" className="btn btn-secondary" data-testid="world-model-slow" disabled={busy} onClick={()=>play(.72)}><Headphones size={17}/> Медленно</button>
      {playing&&<button type="button" className="btn btn-ghost" onClick={()=>stopLangSpeech()}><Square size={15}/> Остановить образец</button>}
    </div>
    <WorldVoiceNotice locale={locale}/>
    {playError&&<div className="card-subtle" role="alert" style={{color:'var(--danger)',borderColor:'var(--danger-border)'}}>{playError}</div>}
    <div className="lang-section-intro">
      <h3>2. Повторите вслух</h3>
      <p>{isChinese?'Распознавание сверяет последовательность иероглифов в услышанной фразе, но не оценивает четыре тона, артикуляцию и интонацию.':'Распознавание сравнивает услышанные слова с образцом. Это не оценка акцента, артикуляции или фонетической правильности.'}</p>
    </div>
    <PronunciationPractice key={locale+':'+text} target={text} locale={locale} onBusyChange={setBusy} onStopModel={stopLangSpeech} modelPlaying={playing} disabled={disabled||typedMode} onResult={onResult}/>
    {onTypedSuccess&&<div className="card-subtle" style={{display:'grid',gap:10}}>
      <button type="button" className="btn btn-secondary" data-testid="world-typed-toggle" aria-expanded={typedMode} disabled={disabled||busy} onClick={()=>{stopLangSpeech();setTypedMode(v=>!v);setTypedFailed(false)}}><Keyboard size={16}/> {typedMode?'Вернуться к голосовой практике':'Ответить текстом вместо микрофона'}</button>
      {typedMode&&<>
        <div style={{fontSize:13,lineHeight:1.55,color:'var(--text-secondary)'}}>В этой альтернативе проверяется написание фразы. Успешный ответ завершает задание как текстовое упражнение, без оценки произношения.</div>
        <label style={{display:'grid',gap:6,fontSize:13,fontWeight:650}}>Введите фразу
          <textarea className="textarea" lang={locale} value={typed} data-testid="world-typed-answer" disabled={disabled} onChange={e=>{setTyped(e.target.value);setTypedFailed(false)}} style={{minHeight:80}}/>
        </label>
        <button type="button" className="btn btn-primary" data-testid="world-typed-check" disabled={!typed.trim()||disabled} onClick={checkText}>Проверить написание</button>
        {typedFailed&&<span role="status" style={{fontSize:13.5,color:'var(--danger)'}}>Написание пока не совпадает. Сравните с фразой выше и попробуйте ещё раз.</span>}
      </>}
    </div>}
  </section>;
}

export function WorldPronunciationButton({onClick,iconOnly=false,label}:{onClick:()=>void;iconOnly?:boolean;label?:string}){
  return <button type="button" className="btn btn-secondary btn-sm" aria-label={label?'Тренировать произношение: '+label:'Тренировать произношение'} title="Тренировать произношение" data-testid="world-pronunciation-open" onClick={onClick}><Mic size={16}/>{!iconOnly&&' Произношение'}</button>;
}
