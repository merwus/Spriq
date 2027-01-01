import { useState } from 'react';
import { Mic, Square, Loader2, X } from 'lucide-react';
import { useLocalNotesDictation } from '../notes/useLocalNotesDictation';
import type { NotesDictationLocale } from '../../services/notesDictation';
import './interviewVoiceAnswer.css';

interface InterviewVoiceAnswerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Voice is an optional input method, not automated evidence of competency.
 * Mount per question: on answer/route change the recorder aborts and releases
 * the microphone. Only accepted transcript text joins the editable answer. */
export function InterviewVoiceAnswer({ value, onChange, disabled = false }: InterviewVoiceAnswerProps) {
  const [expanded, setExpanded] = useState(false);
  const local = useLocalNotesDictation(expanded && !disabled, result => {
    const next = [value.trimEnd(), result.transcript].filter(Boolean).join(' ');
    if (next.length > 12000) return false;
    onChange(next);
    return true;
  });
  const close = () => { local.cancel(); setExpanded(false); };
  if (disabled) return null;
  if (!expanded) return (
    <button type="button" className="btn btn-secondary btn-sm interview-voice-toggle" data-testid="interview-voice-open"
      onClick={() => setExpanded(true)}><Mic size={15} aria-hidden="true"/> Ответить голосом</button>
  );
  return (
    <section className="interview-voice-panel" aria-label="Голосовой ввод ответа">
      <div className="interview-voice-head">
        <strong><Mic size={16} aria-hidden="true"/> Голосовой ввод</strong>
        <button type="button" className="btn btn-ghost btn-sm interview-voice-close" aria-label="Закрыть голосовой ввод" onClick={close}><X size={15} aria-hidden="true"/></button>
      </div>
      <p>Произнесите ответ как на интервью, короткими фрагментами до {local.maxSeconds} сек. Текст добавится в поле ответа, его можно исправить. Vosk распознаёт речь на сервере SPRIQ; запись не сохраняется и не используется как оценка.</p>
      <div className="interview-voice-actions">
        <label className="interview-voice-language">Язык речи
          <select className="select" value={local.locale} disabled={local.busy}
            onChange={event => local.setLocale(event.target.value as NotesDictationLocale)}>
            <option value="ru-RU">Русский</option><option value="en-US">English</option>
          </select>
        </label>
        <button type="button" className={'btn btn-sm '+(local.phase==='recording'?'btn-primary':'btn-secondary')}
          disabled={local.phase!=='recording'&&(local.busy||!local.available)}
          onClick={() => void (local.phase==='recording'?local.finish():local.start())}
          data-testid="interview-voice-record">
          {local.phase==='recording'?<Square size={15} aria-hidden="true"/>:local.busy?<Loader2 size={15} className="spin" aria-hidden="true"/>:<Mic size={15} aria-hidden="true"/>}
          {local.phase==='recording'?'Завершить запись':local.phase==='requesting'?'Запрос микрофона…':local.phase==='transcribing'?'Распознаём…':'Записать фрагмент'}
        </button>
        {local.busy&&<button type="button" className="btn btn-ghost btn-sm" onClick={() => local.cancel('Запись отменена.')}>Отменить</button>}
      </div>
      <div role="status" className="interview-voice-status" data-testid="interview-voice-status">
        {local.phase==='recording'?<><span className="interview-recording-dot" aria-hidden="true"/> Запись {Math.floor(local.elapsed)} / {local.maxSeconds} сек.</>:
          local.statusLoading?'Проверяем локальную модель…':local.error||local.message||
          (local.available?'Микрофон выключен. Готов к записи.':local.statusError||'Голосовой ввод недоступен. Ответьте текстом.')}
      </div>
      {!local.statusLoading&&!local.available&&!local.busy&&<button className="btn btn-ghost btn-sm interview-voice-retry" type="button" onClick={local.refreshStatus}>Проверить сервис</button>}
    </section>
  );
}
