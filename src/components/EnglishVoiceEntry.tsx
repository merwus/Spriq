import { useEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowLeft, MessageCircle, Mic, Sparkles } from 'lucide-react';
import type { CefrLevel } from '../data/englishTypes';
import type { VoiceConversationProps } from './languages/VoiceConversation';
import './englishVoiceEntry.css';
export type EnglishVoiceSource = 'course' | 'lesson' | 'practice';
export interface EnglishVoiceContext { level: CefrLevel; source: EnglishVoiceSource }

interface EntryProps {
  source: EnglishVoiceSource;
  level: CefrLevel;
  accent: 'en-US' | 'en-GB';
  detailed?: boolean;
  disabled?: boolean;
  onOpen: (level: CefrLevel, source: EnglishVoiceSource, opener: HTMLButtonElement) => void;
}
export function EnglishVoiceEntry({ source, level, accent, detailed=false, disabled=false, onOpen }: EntryProps) {
  const button = (
    <button type="button" className={'btn '+(detailed?'btn-primary':'btn-secondary btn-sm')+' english-voice-open'}
      data-testid={'english-voice-open-'+source} aria-label={'Диалог с ИИ · '+level+' · '+(accent==='en-US'?'US':'UK')}
      disabled={disabled} onClick={event => onOpen(level, source, event.currentTarget)}>
      <MessageCircle size={16} aria-hidden="true" /> Диалог с ИИ
    </button>
  );
  if (!detailed) return button;
  return (
    <section className="card english-voice-entry" aria-label="Разговорная практика с ИИ">
      <div className="english-voice-entry-icon" aria-hidden="true"><Mic size={24}/></div>
      <div className="english-voice-entry-copy">
        <span className="lang-kicker"><Sparkles size={13} aria-hidden="true"/> Разговорная практика</span>
        <h2>Поговорите на английском с ИИ</h2>
        <p>Выберите ситуацию и общайтесь голосом или текстом. Свободный диалог отдельно от уроков и проверки произношения; опыт не начисляется.</p>
        <div className="english-voice-meta"><span className="badge lang-level mono">{level}</span><span className="badge mono">{accent==='en-US'?'US · en-US':'UK · en-GB'}</span></div>
      </div>
      {button}
    </section>
  );
}

export function EnglishVoicePanel({ context, accent, onClose,learnerScope }: {
  learnerScope?:string; context: EnglishVoiceContext; accent: 'en-US' | 'en-GB'; onClose: () => void;
}) {
  const backRef=useRef<HTMLButtonElement>(null);
  const [Conversation,setConversation]=useState<ComponentType<VoiceConversationProps>|null>(null);
  const [loadError,setLoadError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{backRef.current?.focus();},[]);
  useEffect(()=>{
    let mounted=true;
    setLoadError(false);
    // Lazy load only on explicit entry. A missing cached chunk/offline failure
    // must not take down the hidden course or lose the learner's lesson.
    void import('./languages/VoiceConversation').then(module=>{
      if(mounted)setConversation(()=>module.VoiceConversation);
    }).catch(()=>{if(mounted)setLoadError(true);});
    return ()=>{mounted=false;};
  },[attempt]);
  const backLabel=context.source==='lesson'?'Вернуться к уроку':context.source==='practice'?'Вернуться к практике':'Вернуться к курсу';
  return (
    <section data-testid="english-voice-panel" className="language-workspace english-voice-panel" aria-label="Диалог с ИИ на английском"
      onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();onClose();}}}>
      <div className="english-voice-panel-top">
        <button type="button" className="btn btn-secondary btn-sm" ref={backRef} data-testid="english-voice-back" onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true"/>{backLabel}
        </button>
        <span className="english-voice-panel-context">English · {context.level} · {accent==='en-US'?'US':'UK'}</span>
      </div>
      {Conversation?<Conversation learnerScope={learnerScope} locale={accent} level={context.level} courseTitle="Английский язык" onClose={onClose}/>:loadError?
        <div className="card lang-empty" role="alert"><p>Не удалось загрузить разговорную практику. Ваш урок сохранён. Проверьте соединение и попробуйте снова или вернитесь к курсу.</p><button type="button" className="btn btn-secondary btn-sm" onClick={()=>setAttempt(value=>value+1)}>Повторить загрузку</button></div>:
        <div className="card lang-empty" role="status">Загружаем разговорную практику…</div>}
      <p className="english-voice-note">Свободная практика не изменяет текущий урок, оценку произношения или XP курса.</p>
    </section>
  );
}
