import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, AudioLines, CheckCircle2, CircleHelp, Languages, Loader2, MessageCircle, Mic, MicOff, RotateCcw, Send, Settings2, Square, ShieldCheck, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { normalizeSpeechLocale, speechLanguage } from '../../services/speechApi';
import { resolveConversationLocale } from '../../services/conversationApi';
import {ConversationRecap} from './ConversationRecap';
import { useVoiceConversation } from './useVoiceConversation';
import './voiceConversation.css';

export interface VoiceConversationProps {
  learnerScope?:string;
  locale:string;
  level?:string;
  courseTitle?:string;
  onClose?:()=>void;
}

const SCENARIOS=[
  ['cafe','Кафе · заказ еды'],
  ['travel','Путешествие'],
  ['shop','Магазин'],
  ['daily','Повседневный разговор'],
  ['study','Учёба'],
  ['interview','Собеседование'],
  ['free','Свободная тема'],
  ['hotel','Отель'],['restaurant','Ресторан'],['airport','Аэропорт'],['directions','Как добраться'],['work','Работа'],['doctor','У врача · языковая ситуация'],
] as const;
const LEVELS=[
  ['A0','A0 · первые фразы'],['A1','A1 · начинающий'],['A2','A2 · базовый'],
  ['B1','B1 · средний'],['B2','B2 · уверенный'],['C1','C1 · продвинутый'],['C2','C2 · свободный'],
] as const;
const LANGUAGE_LABELS:Record<string,string>={en:'Английский',de:'Немецкий',fr:'Французский',es:'Испанский',zh:'Китайский',ru:'Русский'};
const LOCALE_LABELS:Record<string,string>={'en-US':'США','en-GB':'Великобритания','de-DE':'Германия','de-AT':'Австрия','de-CH':'Швейцария','fr-FR':'Франция','fr-CA':'Канада','es-ES':'Испания','es-MX':'Мексика','zh-CN':'大陆 · материковый Китай','zh-TW':'Тайвань'};

type RecordValue=Record<string,unknown>;
const object=(value:unknown):RecordValue|null=>value&&typeof value==='object'&&!Array.isArray(value)?value as RecordValue:null;
const shortText=(value:unknown)=>typeof value==='string'?value.trim().slice(0,200):'';
const finite=(value:unknown,fallback:number,min:number,max:number)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
function modelInfo(status:unknown,profile:string){
  const root=object(status);
  // Only an explicit capability flag is enough to present an engine as available.
  const profileInfo=object(object(root?.profiles)?.[profile])??object(object(root?.models)?.[profile]);
  const available=root?.available===true&&profileInfo?.available===true;
  return {available,model:shortText(profileInfo?.model??profileInfo?.name??root?.model),reason:shortText(profileInfo?.reason??root?.reason),loaded:profileInfo?.loaded===true||profileInfo?.ready===true};
}
function timeLabel(seconds:number){
  const safe=Math.max(0,Math.floor(seconds));
  return Math.floor(safe/60).toString().padStart(2,'0')+':'+(safe%60).toString().padStart(2,'0');
}

export function VoiceConversation(props:VoiceConversationProps){
  const locale=normalizeSpeechLocale(props.locale)??props.locale;
  // Changing the actual language owns a new transient session, never continuing the old microphone or dialogue.
  return <VoiceConversationPanel key={locale+':'+(props.learnerScope??'guest')} {...props} locale={locale}/>;
}

function VoiceConversationPanel({locale,level,courseTitle,onClose,learnerScope='guest'}:VoiceConversationProps){
  const conversation=useVoiceConversation(locale,level);
  const {
    phase,status,statusLoading,messages,partial,draft,setDraft,scenario,level:activeLevel,profile,rate,setScenario,
    setLevel,setProfile,setRate,autoTurn,setAutoTurn,error,refused,voiceError,notice,micAvailable,micDuration,micRms,playing,audioLoading,requestingMic,activeModel,
    refreshStatus,start,warmup,startRecording,stopRecording,cancelRecording,sendText,interrupt,replay,clear,dispose,
    voiceEnabled,setVoiceEnabled,speechStatus,playbackSource,playbackLocale,playbackVoice,ttsAvailable,ttsVoice,ttsLocale,ttsSource,
  }=conversation;
  const [recap,setRecap]=useState(false);
  const [confirmClear,setConfirmClear]=useState(false);
  const [hasNew,setHasNew]=useState(false);
  const [showSettings,setShowSettings]=useState(true);
  const transcriptRef=useRef<HTMLDivElement>(null);
  const nearBottom=useRef(true);
  const clearRef=useRef<HTMLButtonElement>(null);
  const cancelClearRef=useRef<HTMLButtonElement>(null);
  const inputRef=useRef<HTMLTextAreaElement>(null);
  const panelRef=useRef<HTMLElement>(null);
  const recordRef=useRef<HTMLButtonElement>(null);
  const stopRef=useRef<HTMLButtonElement>(null);
  const cancelMicRef=useRef<HTMLButtonElement>(null);
  const interruptRef=useRef<HTMLButtonElement>(null);
  const closeButtonRef=useRef<HTMLButtonElement>(null);
  // The keyboard owner follows the mic control across permission, recording,
  // transcription and review. A user who moves focus elsewhere keeps it.
  const micFocusOwner=useRef(false);
  const base=speechLanguage(locale);
  const canonical=normalizeSpeechLocale(locale)??locale;
  const languageLabel=base?LANGUAGE_LABELS[base]:locale;
  const localeLabel=LOCALE_LABELS[canonical]??canonical;
  const model=modelInfo(status,profile);
  const quality=modelInfo(status,'quality');
  const fast=modelInfo(status,'fast');
  const actualLocale=status?resolveConversationLocale(canonical,status.supportedLocales):canonical;
  const localeSupported=Boolean(actualLocale);
  const checkingStatus=statusLoading||(!status&&!error);
  const backendReady=Boolean(status&&!statusLoading&&model.available&&localeSupported);
  const limits=object(object(status)?.limits);
  const maxChars=finite(limits?.maxMessageChars??limits?.maxTextChars,500,1,500);
  const maxHistory=finite(limits?.maxMessages??limits?.maxHistoryMessages,13,1,13);
  const pendingPartial=partial.trim()&&!(messages.at(-1)?.role==='assistant'&&messages.at(-1)?.content===partial);
  const hasConversation=messages.length>0||Boolean(partial.trim());
  const isPermission=phase==='permission'||requestingMic;
  const isConnecting=phase==='connecting';
  const isRecording=phase==='listening';
  const isTranscribing=phase==='transcribing';
  const isThinking=phase==='thinking';
  const isSpeaking=phase==='speaking'||playing||audioLoading;
  const isWarmup=phase==='warming';
  const busy=isPermission||isConnecting||isRecording||isTranscribing||isThinking||isSpeaking||isWarmup;
  const draftCount=Array.from(draft).length;
  const canSend=backendReady&&!busy&&Boolean(draft.trim())&&draftCount<=maxChars&&!confirmClear;
  const canStart=backendReady&&!busy&&!hasConversation&&!draft.trim()&&!confirmClear;
  const canRecord=backendReady&&micAvailable&&!isPermission&&!isRecording&&!isTranscribing&&!isWarmup&&!confirmClear&&!draft.trim();
  const canSpeak=ttsAvailable;
  const preferredVoiceLabel=ttsSource==='piper'?'Piper':'Локальный голос устройства';
  const currentVoiceLabel=playbackSource==='piper'?'Piper':playbackSource==='browser'?'Локальный голос устройства':preferredVoiceLabel;
  const asrModel=base?speechStatus?.asr[base]:null;
  const maxRecord=finite(speechStatus?.maxRecordingSeconds,15,1,15);
  const elapsed=Math.max(0,Math.min(maxRecord,Number.isFinite(micDuration)?micDuration:0));
  const rms=Number.isFinite(micRms)?Math.max(0,Math.min(1,micRms)):0;
  // Mic RMS is a genuine amplitude; no synthetic waveform or animation in idle.
  const rmsPercent=Math.round(rms*100);
  const clearEnabled=hasConversation||Boolean(draft)||busy;

  let phaseLabel:string;
  let phaseDetail:string;
  if(isPermission){phaseLabel='Запрашиваем доступ к микрофону';phaseDetail='Подтвердите разрешение браузера. До записи звук не передаётся.';}
  else if(isConnecting){phaseLabel='Подключаемся к локальной модели';phaseDetail='Ждём подтверждение соединения. Микрофон не активен.';}
  else if(isRecording){phaseLabel='Запись вашей реплики';phaseDetail=autoTurn?'После паузы запись завершится. Уверенно распознанная реплика отправится автоматически; при сомнениях вы сможете её проверить.':'Говорите и нажмите «Завершить запись», когда закончите.';}
  else if(isTranscribing){phaseLabel='Распознаём речь';phaseDetail='Запись передана локальной речевой модели SPRIQ.';}
  else if(isWarmup){phaseLabel='Загружаем локальную модель';phaseDetail='Первое подключение может занять больше времени.';}
  else if(isThinking){phaseLabel=playing?'Ответ формируется и озвучивается':'ИИ формирует ответ';phaseDetail=playing?'Готовые фразы уже звучат. Можно прервать ответ.':'Ожидаем фактический ответ локальной модели.';}
  else if(isSpeaking){phaseLabel=audioLoading&&!playing?'Готовим озвучивание':'ИИ озвучивает ответ';phaseDetail='Можно прервать звук и начать свою реплику.';}
  else if(phase==='review'){phaseLabel='Проверьте реплику перед отправкой';phaseDetail='При необходимости исправьте текст и отправьте его вручную.';}
  else if(refused){phaseLabel='Запрос не выполнен';phaseDetail='Можно отредактировать реплику и продолжить разговор.';}
  else if(error||phase==='error'){phaseLabel='Не удалось завершить действие';phaseDetail='Попробуйте ещё раз или воспользуйтесь текстовым ответом.';}
  else if(checkingStatus){phaseLabel='Проверяем локальные модели';phaseDetail='Микрофон не активен.';}
  else if(!backendReady){phaseLabel='Локальная модель недоступна';phaseDetail='Диалог не будет имитироваться. Проверьте другой профиль или состояние сервера.';}
  else{phaseLabel=hasConversation?'Ваш ход':'Готово к разговору';phaseDetail=hasConversation?'Ответьте голосом или напишите реплику.':'Выберите ситуацию и начните реальный диалог.';}

  useEffect(()=>{
    const node=transcriptRef.current;
    if(!node)return;
    if(nearBottom.current){node.scrollTop=node.scrollHeight;setHasNew(false);}
    else if(messages.length>0||partial)setHasNew(true);
  },[messages.length,partial]);
  useEffect(()=>{if(confirmClear)cancelClearRef.current?.focus();},[confirmClear]);
  useEffect(()=>{
    const onFocus=(event:FocusEvent)=>{
      if(!micFocusOwner.current)return;
      const target=event.target;
      if(target!==document.body&&target!==document.documentElement&&target!==recordRef.current&&target!==stopRef.current&&target!==cancelMicRef.current){
        micFocusOwner.current=false;
      }
    };
    document.addEventListener('focusin',onFocus);
    return()=>document.removeEventListener('focusin',onFocus);
  },[]);
  useLayoutEffect(()=>{
    const focused=document.activeElement;
    const noFocus=focused===null||focused===document.body||focused===document.documentElement;
    if(!micFocusOwner.current){
      // A completed manual transcription with no deliberate focus target may
      // still offer the editable text immediately.
      if(phase==='review'&&noFocus)inputRef.current?.focus({preventScroll:true});
      return;
    }
    if(!noFocus&&focused!==recordRef.current&&focused!==stopRef.current&&focused!==cancelMicRef.current){
      micFocusOwner.current=false;return;
    }
    if(isRecording){stopRef.current?.focus({preventScroll:true});return;}
    if(isPermission||isTranscribing){cancelMicRef.current?.focus({preventScroll:true});return;}
    const next=phase==='review'?inputRef.current:canRecord?recordRef.current:
      !busy?inputRef.current:interruptRef.current??closeButtonRef.current;
    micFocusOwner.current=false;
    if(next&&!next.disabled)next.focus({preventScroll:true});
  },[phase,isPermission,isRecording,isTranscribing,canRecord,busy]);
  useEffect(()=>{
    // React's wrapper handles Escape while focus is inside the panel. This
    // fallback is only for a removed mic control that temporarily left focus
    // on the document itself; it must never capture unrelated page shortcuts.
    if(!onClose)return;
    const onKey=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.defaultPrevented||!micFocusOwner.current)return;
      const focused=document.activeElement;
      if(focused&&focused!==document.body&&focused!==document.documentElement)return;
      event.preventDefault();micFocusOwner.current=false;dispose();onClose();
    };
    document.addEventListener('keydown',onKey);
    return()=>document.removeEventListener('keydown',onKey);
  },[dispose,onClose]);

  function scrollLatest(){
    const node=transcriptRef.current;
    if(node){node.scrollTop=node.scrollHeight;nearBottom.current=true;setHasNew(false);}
  }
  function followNext(){nearBottom.current=true;setHasNew(false);}
  function close(){
    dispose();
    onClose?.();
  }
  function confirmReset(){
    setRecap(false);clear();
    setConfirmClear(false);
    followNext();
  }
  function cancelReset(){
    setConfirmClear(false);
    clearRef.current?.focus();
  }
  function submit(){
    if(!canSend)return;
    followNext();
    void sendText(draft.trim());
  }
  function begin(){
    if(!canStart)return;
    followNext();
    void start();
  }
  function record(){
    if(!canRecord)return;
    micFocusOwner.current=document.activeElement===recordRef.current||document.activeElement===document.body||document.activeElement===document.documentElement;
    followNext();
    void startRecording();
  }
  const actionDisabled=busy||confirmClear;
  return <section ref={panelRef} className="voice-conversation" data-testid="voice-conversation" data-voice-phase={phase} aria-label="Разговор с ИИ"
    onKeyDown={event=>{if(event.key!=='Escape'||event.defaultPrevented)return;
      if(confirmClear){event.preventDefault();event.stopPropagation();cancelReset();}
      else if(onClose){event.preventDefault();event.stopPropagation();close();}
    }}>
    <header className="voice-conversation-head">
      <div className="voice-conversation-title">
        <span className="voice-conversation-icon"><MessageCircle size={23}/></span>
        <div><span className="voice-kicker">РАЗГОВОРНАЯ ПРАКТИКА</span>
          <h2>Разговор с ИИ</h2>
          <p>{languageLabel} · {localeLabel}{courseTitle&&courseTitle.trim().toLocaleLowerCase('ru')!==languageLabel.toLocaleLowerCase('ru')?' · '+courseTitle:''}</p>
        </div>
      </div>
      <div className="voice-header-actions">
        <span className={'voice-engine-badge'+(backendReady?' voice-engine-ready':'')}>
          <span aria-hidden="true" className="voice-state-dot"/>{checkingStatus?'Проверка моделей':backendReady?'Локальная модель доступна':'Модель недоступна'}
        </span>
        {onClose&&<button type="button" className="btn btn-ghost voice-icon-btn" onClick={close} aria-label="Закрыть разговор" data-testid="voice-close" ref={closeButtonRef}><X size={20}/></button>}
      </div>
    </header>

    <p className="voice-privacy-inline"><ShieldCheck size={17}/><span>Локальные модели SPRIQ, без платного внешнего API. Микрофон включается только по вашей команде; запись обрабатывается сервером SPRIQ.</span></p>
    {/HSK\s*[1-6]/i.test(level??'')&&<p className="voice-small" data-testid="voice-level-mapping">Уровень курса: {level}. {/^[ABC][012]$/.test(activeLevel)?'Для разговора используется примерно '+activeLevel+' (настройка сложности, а не официальное соответствие HSK и CEFR).':'Уровень сложности разговора будет определён после проверки модели.'}</p>}
    {level&&/^A[012]$|^B[12]$|^C[12]$/i.test(level)&&activeLevel.toUpperCase()!==level.toUpperCase()&&<p className="voice-small">Уровень курса {level}; модель разговора использует {activeLevel}.</p>}
    {actualLocale&&actualLocale!==canonical&&<p className="voice-small">Языковая модель разговора использует {actualLocale}; курс выбран на {canonical}.</p>}
    <details className="voice-info">
      <summary><CircleHelp size={16}/> Как работает разговор и приватность</summary>
      <p>Это диалог с локальными моделями на сервере SPRIQ, без платного внешнего API. Реплики и уровень учитываются моделью при ответе. Ошибки модели возможны; это не замена преподавателю.</p>
      <p>Микрофон включается только после вашей команды. Короткая запись отправляется на сервер SPRIQ для распознавания Vosk; история этого окна не сохраняется. Можно разговаривать текстом, отключить озвучивание или остановить запись/ответ.</p>
    </details>

    <div className="voice-settings">
      <button type="button" className="voice-settings-toggle" aria-expanded={showSettings} aria-controls="voice-conversation-settings" onClick={()=>setShowSettings(v=>!v)}>
        <Settings2 size={17}/><span>Настройки разговора</span><strong>{showSettings?'Свернуть':'Развернуть'}</strong>
      </button>
      {showSettings&&<div id="voice-conversation-settings" className="voice-settings-body">
        <div className="voice-settings-grid">
          <label><span>Ситуация</span>
            <select data-testid="voice-scenario" value={scenario} disabled={actionDisabled||hasConversation||Boolean(draft.trim())||!status}
              onChange={event=>setScenario(event.target.value as typeof scenario)}>
              {SCENARIOS.filter(([value])=>!status||status.scenarios.includes(value)).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label><span>Уровень</span>
            <select data-testid="voice-level" value={activeLevel} disabled={actionDisabled||hasConversation||Boolean(draft.trim())||!status}
              onChange={event=>setLevel(event.target.value as typeof activeLevel)}>
              {LEVELS.filter(([value])=>!status||status.levels.includes(value)).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label><span>Модель</span>
            <select data-testid="voice-profile" value={profile} disabled={actionDisabled||!status}
              onChange={event=>setProfile(event.target.value as typeof profile)}>
              <option value="quality" disabled={Boolean(status&&!quality.available&&profile!=='quality')}>Качество{status&&!quality.available?' · недоступно':''}</option>
              <option value="fast" disabled={Boolean(status&&!fast.available&&profile!=='fast')}>Быстрее{status&&!fast.available?' · недоступно':''}</option>
            </select>
          </label>
          <label><span>Скорость речи</span>
            <select value={rate} aria-label="Скорость речи" disabled={actionDisabled||!canSpeak||!voiceEnabled}
              onChange={event=>setRate(Number(event.target.value))}>
              {[0.65,0.8,1,1.15,1.3].map(speed=><option key={speed} value={speed}>{speed===1?'Обычная · 1×':speed.toLocaleString('ru-RU')+'×'}</option>)}
            </select>
          </label>
        </div>
        {(hasConversation||draft.trim())&&<p className="voice-small">Чтобы сменить ситуацию или уровень, начните новый диалог или очистите черновик.</p>}
        <div className="voice-toggle-list">
          <label className="voice-toggle">
            <input type="checkbox" checked={voiceEnabled} disabled={confirmClear||isRecording||isPermission||isTranscribing||isWarmup} data-testid="voice-speak-replies"
              onChange={event=>setVoiceEnabled(event.target.checked)}/>
            <span><strong>Озвучивать ответы</strong><small>{canSpeak?preferredVoiceLabel+' · только локальная озвучка.':'Если локальный голос недоступен, останется текстовый ответ.'}</small></span>
          </label>
          <label className="voice-toggle">
            <input type="checkbox" checked={autoTurn} disabled={actionDisabled||!micAvailable} data-testid="voice-autoturn"
              onChange={event=>setAutoTurn(event.target.checked)}/>
            <span><strong>Отправлять голосовую реплику после паузы</strong><small>Сначала включите запись сами. После паузы уверенно распознанная реплика отправится автоматически. Неуверенный результат потребует ручной проверки. Микрофон не включается снова автоматически.</small></span>
          </label>
        </div>
      </div>}
    </div>

    <div className="voice-service-line" aria-label="Состояние локальных сервисов">
      <div className="voice-service-item">
        <span className={'voice-mini-dot'+(backendReady?' ready':'')}/><span><strong>Диалог</strong><small>{backendReady?(activeModel||model.model||'Локальная модель'):checkingStatus?'Проверка':model.model?model.model+' · недоступно':'Недоступно'}</small></span>
      </div>
      <div className="voice-service-item">
        <span className={'voice-mini-dot'+(asrModel?.available&&micAvailable?' ready':'')}/><span><strong>Распознавание</strong><small>{asrModel?.available&&micAvailable?'Vosk · '+(asrModel.model??'доступно'):speechStatus?'Недоступно':'Проверка'}</small></span>
      </div>
      <div className="voice-service-item">
        <span className={'voice-mini-dot'+(canSpeak?' ready':'')}/><span><strong>Озвучивание</strong><small>{playbackSource&&isSpeaking?currentVoiceLabel+' · '+(playbackLocale??canonical)+(playbackVoice?' · '+playbackVoice:''):canSpeak?preferredVoiceLabel+' · '+(ttsLocale??canonical)+(ttsVoice?' · '+ttsVoice:''):speechStatus?'Без звука':'Проверка'}</small></span>
      </div>
    </div>
    {!backendReady&&!checkingStatus&&<div className="voice-alert" role="status">
      <AlertCircle size={18}/><div><strong>Разговор недоступен</strong><p>{!localeSupported?'Этот язык пока не поддерживается локальной моделью.':model.reason||'Не удалось подтвердить, что локальная модель готова к работе. Выберите другой профиль или проверьте состояние сервера.'}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={()=>void refreshStatus()} data-testid="voice-retry-status">Проверить модели снова</button></div>
    </div>}
    {voiceError&&<div className="voice-alert" role="status" data-testid="voice-audio-error"><AlertCircle size={18}/><div><strong>Проблема озвучивания</strong><p>{voiceError} Текст ответа доступен в диалоге.</p></div></div>}
    {notice&&<div className="voice-alert voice-notice" role="status" data-testid="voice-review-notice"><CircleHelp size={18}/><div><strong>Проверьте реплику</strong><p>{notice}</p></div></div>}
    {error&&<div className="voice-alert voice-error" role="alert" data-testid="voice-error"><AlertCircle size={18}/><div><strong>{refused?'Ответ не сформирован':'Ошибка разговора'}</strong><p>{error}</p></div></div>}

    <div className={'voice-session-status voice-phase-'+phase} data-testid="voice-status" role="status" aria-live="polite">
      <div className="voice-phase-icon" aria-hidden="true">
        {isRecording?<span className="voice-record-dot"/>:isSpeaking?<Volume2 size={20}/>:isPermission||isConnecting||isWarmup||isThinking||isTranscribing||checkingStatus?<Loader2 size={20} className="spin"/>:phase==='error'||!backendReady?<AlertCircle size={20}/>:<CheckCircle2 size={20}/>}
      </div>
      <div className="voice-phase-copy"><strong>{phaseLabel}</strong><p>{phaseDetail}</p></div>
      {isRecording&&<span className="voice-timer" aria-label={'Продолжительность записи '+timeLabel(elapsed)}>{timeLabel(elapsed)} / {timeLabel(maxRecord)}</span>}
    </div>
    {isRecording&&<div className="voice-record-meters" data-testid="voice-record-meter">
      <label>Уровень сигнала микрофона
        <span role="meter" aria-label="Амплитуда микрофона" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rmsPercent} className="voice-meter">
          <span style={{transform:'scaleX('+rms+')'}}/>
        </span>
      </label>
      <label>Длительность записи
        <span role="progressbar" aria-label="Длительность записи" aria-valuemin={0} aria-valuemax={maxRecord} aria-valuenow={elapsed} className="voice-meter voice-duration-meter">
          <span style={{transform:'scaleX('+(elapsed/maxRecord)+')'}}/>
        </span>
      </label>
    </div>}

    <div className="voice-transcript-header">
      <h3>Диалог <span className="voice-small">· {languageLabel}</span></h3>
      <button type="button" className="btn btn-ghost btn-sm" data-testid="voice-clear" ref={clearRef} disabled={!clearEnabled||confirmClear}
        onClick={()=>setConfirmClear(true)}><Trash2 size={15}/> Новый разговор</button>
    </div>
    {confirmClear&&<div className="voice-confirm" role="alert" data-testid="voice-clear-confirm">
      <strong>Начать новый разговор?</strong><p>Текущая история, черновик и незавершённое действие будут очищены. Восстановить реплики нельзя.</p>
      <div><button type="button" className="btn btn-secondary" ref={cancelClearRef} onClick={cancelReset}>Оставить диалог</button>
        <button type="button" className="btn btn-primary" data-testid="voice-confirm-clear" onClick={confirmReset}>Очистить и начать заново</button></div>
    </div>}
    <div className="voice-transcript-wrap">
      <div className="voice-turn-list" data-testid="voice-turn-list" ref={transcriptRef} role="log" tabIndex={0} aria-label="История диалога" aria-live="polite" aria-relevant="additions"
        onScroll={event=>{const el=event.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;if(nearBottom.current)setHasNew(false);}}>
        {!hasConversation&&<div className="voice-empty-state">
          <div className="voice-empty-icon"><Languages size={30}/></div>
          <strong>Одна беседа — одна ситуация</strong>
          <p>ИИ начнёт разговор на выбранном языке. Ответьте голосом или текстом; вы увидите настоящие реплики собеседника.</p>
          <div className="voice-empty-actions">
            <button type="button" className="btn btn-primary" data-testid="voice-start" disabled={!canStart} onClick={begin}><MessageCircle size={16}/> Начать диалог</button>
            {backendReady&&!model.loaded&&<button type="button" className="btn btn-secondary" disabled={actionDisabled} onClick={()=>void warmup()} data-testid="voice-warmup">
              <AudioLines size={16}/> Подготовить модель</button>}
          </div>
        </div>}
        {messages.map((message,index)=><article key={index+':'+message.role} className={'voice-turn voice-turn-'+message.role} data-message-role={message.role}>
          <div className="voice-turn-meta"><strong>{message.role==='assistant'?'ИИ-собеседник':'Вы'}</strong>
            {message.role==='assistant'&&<button className="btn btn-ghost voice-replay-btn" type="button" aria-label={'Прослушать ответ '+(index+1)}
              disabled={!canSpeak||busy||confirmClear} onClick={()=>void replay(message.content)}><Volume2 size={16}/><span>Прослушать</span></button>}</div>
          <p lang={actualLocale??canonical} dir="auto">{message.content}</p>
        </article>)}
        {pendingPartial&&<article className="voice-turn voice-turn-assistant voice-turn-partial" data-testid="voice-partial" aria-live="off"><div className="voice-turn-meta"><strong>ИИ-собеседник</strong><small>Формируется…</small></div>
          <p lang={actualLocale??canonical} dir="auto">{partial}</p></article>}
      </div>
      {hasNew&&<button className="btn btn-secondary voice-latest" type="button" onClick={scrollLatest}><ArrowDown size={15}/> К последней реплике</button>}
    </div>

    {!recap&&messages.some(m=>m.role==='user')&&messages.at(-1)?.role==='assistant'&&!busy&&!confirmClear&&<button type="button" className="btn btn-secondary btn-sm" data-testid="talk-finish" onClick={()=>setRecap(true)}>Завершить и разобрать разговор</button>}
    {recap?<ConversationRecap scope={learnerScope} locale={locale} messages={messages} onResume={()=>setRecap(false)}/>:<div className="voice-composer">
      <div className="voice-mic-controls">
        {isRecording?<><button type="button" className="btn btn-primary voice-record-stop" data-testid="voice-stop-recording" ref={stopRef} onClick={()=>void stopRecording()}><Square size={17}/> Завершить запись</button>
          <button type="button" className="btn btn-ghost" data-testid="voice-cancel-recording" ref={cancelMicRef} onClick={()=>void cancelRecording()}>Отменить запись</button></>:
          isPermission||isTranscribing?<button type="button" className="btn btn-secondary" data-testid="voice-cancel-recording" ref={cancelMicRef} onClick={()=>void cancelRecording()}><X size={16}/> Отменить запись</button>:
          <button type="button" className="btn btn-primary" data-testid="voice-record" ref={recordRef} disabled={!canRecord} onClick={record}><Mic size={18}/>{isSpeaking||isThinking||isConnecting?'Прервать и говорить':'Начать запись'}</button>}
        {(isThinking||isSpeaking||isWarmup||isConnecting)&&<button type="button" className="btn btn-secondary" data-testid="voice-interrupt" ref={interruptRef} onClick={()=>void interrupt()}><Square size={16}/> Прервать ответ</button>}
      </div>
      {!micAvailable&&!isPermission&&!checkingStatus&&<p className="voice-small voice-mic-note"><MicOff size={15}/> Микрофон или модель распознавания недоступны. Отвечайте текстом.</p>}
      {!busy&&draft.trim()&&micAvailable&&<p className="voice-small voice-mic-note">Отправьте или очистите черновик, чтобы записать новую реплику.</p>}
      <label htmlFor="voice-text-input">Ваша реплика {phase==='review'&&<span className="voice-label-note">· можно исправить текст перед отправкой</span>}</label>
      <div className="voice-composer-row">
        <textarea id="voice-text-input" ref={inputRef} value={draft} data-testid="voice-text" lang={actualLocale??canonical} dir="auto"
          maxLength={maxChars*2} rows={2} disabled={busy||confirmClear} placeholder="Напишите ответ на выбранном языке…"
          onChange={event=>setDraft(event.target.value)}
          onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing&&event.keyCode!==229){event.preventDefault();submit();}}}/>
        <button type="button" className="btn btn-primary voice-send-btn" data-testid="voice-send" aria-label="Отправить текстовую реплику" disabled={!canSend} onClick={submit}><Send size={18}/><span>Отправить</span></button>
      </div>
      <div className="voice-composer-foot"><span>Enter — отправить · Shift+Enter — новая строка</span><span>{draftCount}/{maxChars}</span></div>
      {draftCount>maxChars&&<p className="voice-small" role="alert">Сократите реплику до {maxChars} символов.</p>}
      {!busy&&draft.trim()&&<button type="button" className="btn btn-ghost btn-sm voice-clear-draft" data-testid="voice-clear-draft" onClick={()=>setDraft('')}><RotateCcw size={14}/> Очистить черновик</button>}
      <p className="voice-small voice-context-note">Контекст модели ограничен (до {maxHistory} последних реплик и {finite(limits?.maxHistoryChars,3500,1,3500)} символов). История только в текущем разговоре.</p>
      {!voiceEnabled&&<p className="voice-small voice-mic-note"><VolumeX size={15}/> Ответы в текстовом режиме. Озвучивание можно включить в настройках.</p>}
    </div>}
  </section>;
}
export default VoiceConversation;
