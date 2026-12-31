import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mic, Play, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { getSpeechStatus, transcribeSpeech, type SpeechStatus } from '../../services/speechApi';
import { getSpeechPlaybackState, subscribeSpeechPlayback, stopSpeechPlayback } from '../../services/speechPlayback';
import {
  assessPronunciation, baseSpeechLocale, emptyPracticeResult, pronunciationTokens,
  type PronunciationPracticeResult, type PronunciationOutcome,
} from '../../services/pronunciationFeedback';
import {
  beginPronunciationRecording, stopActivePronunciationCapture, MAX_PRONUNCIATION_SECONDS, MIN_PRONUNCIATION_SECONDS,
  type PronunciationRecorder, type RecordedPronunciation,
} from '../../services/pronunciationRecorder';
import './pronunciationPractice.css';

export type { PronunciationPracticeResult, PronunciationOutcome };
export interface PronunciationPracticeProps {
  target: string;
  locale: string;
  onResult?: (result: PronunciationPracticeResult) => void;
  onPlayModel?: (rate?: number) => void | Promise<void>;
  onStopModel?: () => void;
  modelPlaying?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onCancel?: () => void;
  disabled?: boolean;
  className?: string;
}
let activeTake: { owner: symbol; stop: ()=>void } | null = null;
type Phase='idle'|'requesting'|'recording'|'ready'|'transcribing'|'result'|'error';
const busyPhases=new Set<Phase>(['requesting','recording','ready','transcribing']);
const OUTCOME_LABEL:Record<PronunciationOutcome,string>={
  matched:'Распознанный текст совпал',
  different:'Распознанный текст отличается',
  uncertain:'Распознавание неуверенное',
  'no-speech':'Речь не распознана',
  skipped:'Пропущено без зачёта',
};

function micError(error:unknown):string{
  const name=error instanceof Error||error instanceof DOMException?error.name:'';
  if(name==='NotAllowedError'||name==='PermissionDeniedError'||name==='SecurityError')return 'Доступ к микрофону не предоставлен. Разрешите его в браузере или пропустите упражнение без зачёта.';
  if(name==='NotFoundError'||name==='DevicesNotFoundError')return 'Микрофон не найден. Подключите устройство и повторите попытку.';
  if(name==='NotReadableError'||name==='TrackStartError')return 'Не удалось включить микрофон. Проверьте устройство и другие приложения.';
  return error instanceof Error&&error.message?error.message:'Не удалось начать запись. Повторите попытку.';
}
function resultNote(result:PronunciationPracticeResult):string{
  if(result.reason==='short-recording')return 'Запись слишком короткая. Произнесите фразу целиком, затем остановите запись.';
  if(result.outcome==='matched')return 'Слова распознаны с достаточной уверенностью. Это проверка содержания фразы, а не произношения отдельных звуков, интонации или тонов.';
  if(result.outcome==='different')return 'Проверьте отличия ниже, прослушайте образец и повторите фразу. Распознавание речи тоже может ошибаться.';
  if(result.outcome==='uncertain')return 'Распознаватель не уверен в результате. Попробуйте ещё раз в тихом месте; попытка не засчитывается.';
  if(result.outcome==='no-speech')return 'Проверьте микрофон и произнесите фразу чуть чётче. Попытка не засчитывается.';
  return 'Можно вернуться к упражнению позже; пропуск не подтверждает произношение.';
}

function Practice(props:PronunciationPracticeProps){
  const {target,locale,disabled=false,className='',modelPlaying=false}=props;
  const callbackRef=useRef(props);
  useEffect(()=>{callbackRef.current=props;},[props]);
  const playback=useSyncExternalStore(subscribeSpeechPlayback,getSpeechPlaybackState,getSpeechPlaybackState);
  const externalPlaying=modelPlaying||playback.phase==='loading'||playback.phase==='playing';
  const base=baseSpeechLocale(locale);
  const [status,setStatus]=useState<SpeechStatus|null>(null);
  const [statusMessage,setStatusMessage]=useState(base?'':'Распознавание для этого языка не поддерживается.');
  const [statusRetry,setStatusRetry]=useState(0);
  const [phase,setPhaseState]=useState<Phase>('idle');
  const [elapsed,setElapsed]=useState(0);
  const [clipSeconds,setClipSeconds]=useState(0);
  const [message,setMessage]=useState('');
  const [result,setResult]=useState<PronunciationPracticeResult|null>(null);
  const [playingTake,setPlayingTake]=useState(false);
  const [modelBusy,setModelBusy]=useState(false);
  const mounted=useRef(true);
  const phaseRef=useRef<Phase>('idle');
  const busyRef=useRef(false);
  const generation=useRef(0);
  const abortRef=useRef<AbortController|null>(null);
  const recorderRef=useRef<PronunciationRecorder|null>(null);
  const clipRef=useRef<RecordedPronunciation|null>(null);
  const urlRef=useRef<string|null>(null);
  const audioRef=useRef<HTMLAudioElement|null>(null);
  const ownedModel=useRef(false);
  const takeOwner=useRef(Symbol('pronunciation-take'));
  const maxSeconds=Math.min(MAX_PRONUNCIATION_SECONDS,Math.max(MIN_PRONUNCIATION_SECONDS,status?.maxRecordingSeconds??MAX_PRONUNCIATION_SECONDS));
  const available=!!base&&status?.asr[base]?.available===true;
  const targetValid=pronunciationTokens(target,locale).length>0&&target.length<=(status?.maxTextChars??500);
  const micSupported=typeof navigator!=='undefined'&&!!navigator.mediaDevices?.getUserMedia&&typeof AudioContext!=='undefined';
  const busy=busyPhases.has(phase);

  function setPhase(next:Phase){
    phaseRef.current=next;
    if(mounted.current)setPhaseState(next);
    const nextBusy=busyPhases.has(next);
    if(busyRef.current!==nextBusy){busyRef.current=nextBusy;callbackRef.current.onBusyChange?.(nextBusy);}
  }
  function stopTake(update=true){
    const audio=audioRef.current;
    if(audio){audio.onended=null;audio.onerror=null;try{audio.pause();audio.removeAttribute('src');audio.load();}catch{/* clear reference even if media is unavailable */}audioRef.current=null;}
    if(activeTake?.owner===takeOwner.current)activeTake=null;
    if(update&&mounted.current)setPlayingTake(false);
  }
  function clearClip(update=true){
    stopTake(update);if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}
    clipRef.current=null;
    if(update&&mounted.current)setClipSeconds(0);
  }
  function stopModel(){
    stopSpeechPlayback();callbackRef.current.onStopModel?.();ownedModel.current=false;
  }
  function invalidate(){
    generation.current++;abortRef.current?.abort();abortRef.current=null;
    recorderRef.current?.cancel();recorderRef.current=null;
  }
  function cancelAttempt(note='',explicit=false){
    invalidate();clearClip();setResult(null);setElapsed(0);setMessage(note);setPhase('idle');
    if(explicit)callbackRef.current.onCancel?.();
  }
  function emit(value:PronunciationPracticeResult){
    if(!mounted.current)return;
    setResult(value);setMessage('');setPhase('result');callbackRef.current.onResult?.(value);
  }
  function storeClip(recording:RecordedPronunciation){
    clearClip();clipRef.current=recording;urlRef.current=URL.createObjectURL(recording.wav);setClipSeconds(recording.seconds);
  }
  useEffect(()=>{
    mounted.current=true;
    return ()=>{
      // Cancel the latest active request/recorder, not the initial empty refs.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      mounted.current=false;generation.current++;abortRef.current?.abort();recorderRef.current?.cancel();
      abortRef.current=null;recorderRef.current=null;clearClip(false);
      if(ownedModel.current)stopModel();
      if(busyRef.current){busyRef.current=false;
        // Latest callback is intentional; this ref is not a DOM node.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        callbackRef.current.onBusyChange?.(false);
      }
    };
    // clean up the resources of this keyed instance, not a new target's callbacks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    if(!base)return ()=>controller.abort();
    void getSpeechStatus(controller.signal).then(data=>{
      if(!controller.signal.aborted){setStatus(data);if(!data.asr[base]?.available)setStatusMessage('Локальная модель распознавания для этого языка пока не установлена.');}
    }).catch(error=>{
      if(!controller.signal.aborted){setStatus(null);setStatusMessage(error instanceof Error?error.message:'Речевой сервис недоступен.');}
    });
    return()=>controller.abort();
  },[base,statusRetry]);
  useEffect(()=>{
    if(phase!=='recording')return;
    const tick=()=>setElapsed(recorderRef.current?.elapsed()??0);tick();
    const timer=window.setInterval(tick,150);return()=>window.clearInterval(timer);
  },[phase]);
  useEffect(()=>{
    // If playback is started elsewhere or the app goes to the background,
    // release the mic rather than capturing the model or unattended audio.
    if(externalPlaying){
      stopTake();
      if(phaseRef.current==='requesting'||phaseRef.current==='recording')cancelAttempt('Запись остановлена: началось воспроизведение другого материала.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[externalPlaying]);
  useEffect(()=>{
    function visibility(){
      if(document.hidden&&(phaseRef.current==='requesting'||phaseRef.current==='recording'))cancelAttempt('Запись отменена: вкладка была скрыта.');
      if(document.hidden)stopTake();
    }
    document.addEventListener('visibilitychange',visibility);
    return()=>document.removeEventListener('visibilitychange',visibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  useEffect(()=>{
    if(disabled&&busyRef.current)cancelAttempt('Запись отменена.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[disabled]);
  async function sendClip(){
    const recording=clipRef.current;
    if(!recording||phaseRef.current==='transcribing')return;
    stopTake();setMessage('');setPhase('transcribing');
    const controller=new AbortController();abortRef.current=controller;const ticket=++generation.current;
    try{
      const data=await transcribeSpeech(locale,recording.wav,controller.signal);
      if(!mounted.current||generation.current!==ticket||controller.signal.aborted)return;
      abortRef.current=null;
      emit(assessPronunciation(target,locale,data));
    }catch(error){
      if(!mounted.current||generation.current!==ticket||controller.signal.aborted)return;
      abortRef.current=null;setMessage(error instanceof Error?error.message:'Не удалось проверить запись. Можно повторить запрос или записать заново.');setPhase('error');
    }
  }
  function finishCapture(send:boolean){
    const recorder=recorderRef.current;
    if(!recorder||phaseRef.current!=='recording')return;
    recorderRef.current=null;
    let recording:RecordedPronunciation;
    try{recording=recorder.finish();}catch{cancelAttempt('Не удалось завершить запись. Повторите попытку.');return;}
    abortRef.current=null;
    storeClip(recording);
    if(recording.seconds<MIN_PRONUNCIATION_SECONDS){
      emit(emptyPracticeResult(target,locale,'uncertain','short-recording'));return;
    }
    if(recording.rms<0.002){
      emit(emptyPracticeResult(target,locale,'no-speech','no-speech'));return;
    }
    if(send){void sendClip();}
    else{setMessage('Достигнут предел записи. Микрофон выключен; отправьте запись на проверку или отмените.');setPhase('ready');}
  }
  async function startRecording(){
    if(!available||!targetValid||!micSupported||disabled||busyRef.current||externalPlaying||modelBusy)return;
    activeTake?.stop();invalidate();clearClip();stopModel();setElapsed(0);setResult(null);setMessage('');setPhase('requesting');
    const ticket=++generation.current,controller=new AbortController();abortRef.current=controller;
    try{
      const recorder=await beginPronunciationRecording({maxSeconds,signal:controller.signal,
        onLimit:()=>{if(generation.current===ticket)finishCapture(false);},
        onInterrupted:()=>{if(generation.current===ticket&&mounted.current)cancelAttempt('Запись остановлена: микрофон отключён или началось другое действие. Повторите попытку.');}});
      if(!mounted.current||generation.current!==ticket||controller.signal.aborted){recorder.cancel();return;}
      recorderRef.current=recorder;setPhase('recording');
    }catch(error){
      if(!mounted.current||generation.current!==ticket||controller.signal.aborted)return;
      recorderRef.current=null;abortRef.current=null;setMessage(micError(error));setPhase('error');
    }
  }
  async function playModel(rate:number){
    const play=callbackRef.current.onPlayModel;
    if(!play||busyRef.current||disabled||modelBusy)return;
    activeTake?.stop();stopActivePronunciationCapture();stopTake();stopModel();ownedModel.current=true;setModelBusy(true);
    try{await play(rate);}catch(error){if(mounted.current)setMessage(error instanceof Error?error.message:'Не удалось воспроизвести образец.');}
    finally{if(mounted.current)setModelBusy(false);}
  }
  async function replay(){
    if(phaseRef.current==='requesting'||phaseRef.current==='recording'||phaseRef.current==='transcribing'||!urlRef.current)return;
    if(playingTake){stopTake();return;}
    activeTake?.stop();stopActivePronunciationCapture();stopTake();stopModel();const audio=new Audio(urlRef.current);
    audioRef.current=audio;activeTake={owner:takeOwner.current,stop:()=>stopTake()};
    audio.onended=()=>{if(audioRef.current===audio)stopTake();};
    audio.onerror=()=>{if(audioRef.current===audio){stopTake();setMessage('Не удалось прослушать свою запись.');}};
    try{await audio.play();if(mounted.current&&audioRef.current===audio)setPlayingTake(true);}
    catch{if(audioRef.current===audio){stopTake();if(mounted.current)setMessage('Браузер не смог воспроизвести запись.');}}
  }
  function skip(){
    if(busyRef.current||disabled)return;
    invalidate();clearClip();stopModel();
    emit(emptyPracticeResult(target,locale,'skipped','manual-skip'));
  }
  function retry(){
    cancelAttempt();stopModel();
  }

  return <section className={'pronunciation-practice '+className} aria-label="Тренировка произношения">
    <div className="pron-head"><span className="pron-icon"><Mic size={20} aria-hidden="true"/></span><div><h3>Произношение</h3><span>Проверка распознанной фразы · Vosk</span></div></div>
    <p className="pron-target" lang={locale}>{target}</p>
    <p className="pron-note">Микрофон включается только по вашему действию. Запись обрабатывается локальной моделью на сервере SPRIQ после команды проверки, без стороннего распознавания и без сохранения записи в истории.</p>
    {props.onPlayModel && <div className="pron-actions">
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy||disabled||externalPlaying||modelBusy} onClick={()=>void playModel(1)}><Volume2 size={16}/> Образец</button>
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy||disabled||externalPlaying||modelBusy} onClick={()=>void playModel(.72)}><Volume2 size={16}/> Медленно</button>
    </div>}
    {!status&&!statusMessage?<p className="pron-note" role="status"><Loader2 size={14} className="spin"/> Проверяем доступность распознавания…</p>:statusMessage?<div className="pron-alert" role="status"><AlertCircle size={16}/><div>{statusMessage} <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={()=>{setStatusMessage(base?'':'Распознавание для этого языка не поддерживается.');setStatusRetry(v=>v+1);}}>Проверить снова</button></div></div>:<p className="pron-note">Распознавание доступно · Vosk{base&&status?.asr[base]?.model?` · ${status.asr[base].model}`:''} · запись до {maxSeconds} сек.</p>}
    {!micSupported&&<p className="pron-alert" role="status">Браузер не предоставляет доступ к микрофону. Используйте защищённое соединение с SPRIQ или пропустите упражнение.</p>}
    {!targetValid&&<p className="pron-alert" role="status">Эту фразу нельзя проверить целиком: требуется непустой текст в пределах {status?.maxTextChars??500} символов.</p>}
    {phase==='requesting'&&<div className="pron-alert" role="status"><Loader2 size={16} className="spin"/> Ожидаем разрешение на микрофон…</div>}
    {phase==='recording'&&<div className="pron-recording"><p role="status"><span className="pron-live-dot"/> Идёт запись — произнесите фразу</p><div className="pron-timer"><div className="pron-progress" role="progressbar" aria-label="Длительность записи" aria-valuemin={0} aria-valuemax={maxSeconds} aria-valuenow={Number(Math.min(maxSeconds,elapsed).toFixed(1))}><span style={{transform:`scaleX(${Math.min(1,elapsed/maxSeconds)})`}}/></div><span aria-hidden="true">{elapsed.toFixed(1)} / {maxSeconds} с</span></div></div>}
    {phase==='transcribing'&&<div className="pron-alert" role="status"><Loader2 size={16} className="spin"/> Микрофон выключен. Проверяем запись на сервере SPRIQ…</div>}
    {message&&<div className="pron-alert" role="status"><AlertCircle size={16}/>{message}</div>}
    <div className="pron-actions">
      {(phase==='idle'||phase==='error')&&<button type="button" data-testid="pronunciation-record" className="btn btn-primary" disabled={!available||!targetValid||disabled||!micSupported||externalPlaying||modelBusy} onClick={()=>void startRecording()}><Mic size={16}/> Начать запись</button>}
      {phase==='recording'&&<button type="button" data-testid="pronunciation-stop" className="btn btn-primary" onClick={()=>finishCapture(true)}><Square size={15}/> Остановить и проверить</button>}
      {(phase==='ready'||phase==='error'&&clipSeconds>=MIN_PRONUNCIATION_SECONDS)&&<button type="button" className="btn btn-primary" disabled={disabled||!available} onClick={()=>void sendClip()}>Проверить запись</button>}
      {busy&&<button type="button" data-testid="pronunciation-cancel" className="btn btn-secondary" onClick={()=>cancelAttempt('Попытка отменена. Запись удалена.',true)}><X size={15}/> Отменить запись</button>}
      {clipSeconds>0&&phase!=='recording'&&phase!=='requesting'&&phase!=='transcribing'&&<button type="button" data-testid="pronunciation-replay" className="btn btn-secondary" onClick={()=>void replay()}>{playingTake?<Square size={15}/>:<Play size={15}/>} {playingTake?'Остановить прослушивание':'Прослушать свою запись'}</button>}
      {phase==='result'&&<button type="button" data-testid="pronunciation-retry" className="btn btn-secondary" onClick={retry}><RotateCcw size={15}/> Повторить попытку</button>}
      {!busy&&result?.outcome!=='matched'&&result?.outcome!=='skipped'&&<button type="button" data-testid="pronunciation-skip" className="btn btn-secondary" disabled={disabled} onClick={skip}>Пропустить (без зачёта)</button>}
    </div>
    {result&&<div className={'pron-result pron-result-'+result.outcome} data-testid="pronunciation-result" data-outcome={result.outcome} role="status">
      <h4>{result.outcome==='matched'?<CheckCircle2 size={18}/>:<AlertCircle size={18}/>} {OUTCOME_LABEL[result.outcome]}</h4>
      <p>{resultNote(result)}</p>
      {result.engine&&<p className="pron-note">{result.engine==='vosk'?'Vosk':result.engine} · модель языка {result.locale}{result.locale.toLowerCase().replace('_','-')!==locale.toLowerCase().replace('_','-')?` (выбран ${locale})`:''}{result.confidence!==null?` · уверенность распознавания ${Math.round(result.confidence*100)}% (не оценка произношения)`:' · уверенность не определена'}</p>}
      {result.transcript&&<div className="pron-transcript"><strong>Распознано:</strong><span lang={locale}>{result.transcript}</span></div>}
      {result.transcript&&<div className="pron-comparison"><div><b>Совпало</b><span lang={locale}>{result.comparison.matched.join(base==='zh'?'':' · ')||'—'}</span></div><div><b>Пропущено или не распознано</b><span lang={locale}>{result.comparison.missing.join(base==='zh'?'':' · ')||'—'}</span></div><div><b>Лишние фрагменты</b><span lang={locale}>{result.comparison.extra.join(base==='zh'?'':' · ')||'—'}</span></div></div>}
      <p className="pron-note">Результат учебный. Распознавание может ошибаться; точное совпадение текста не гарантирует качество произношения.</p>
    </div>}
  </section>;
}
export function PronunciationPractice(props:PronunciationPracticeProps){
  return <Practice key={JSON.stringify([props.locale,props.target])} {...props}/>;
}
