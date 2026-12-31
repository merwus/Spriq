import { useCallback, useEffect, useRef, useState } from 'react';
import { beginPronunciationRecording, MIN_PRONUNCIATION_SECONDS, type PronunciationRecorder } from '../../services/pronunciationRecorder';
import { stopSpeechPlayback } from '../../services/speechPlayback';
import {
  getNotesDictationStatus,transcribeNotesDictation,
  type NotesDictationLocale,type NotesDictationStatus,type NotesDictationTranscript,
} from '../../services/notesDictation';

export type NotesDictationPhase='idle'|'requesting'|'recording'|'transcribing';
function micMessage(error:unknown) {
  const name=error instanceof Error||error instanceof DOMException?error.name:'';
  if(name==='NotAllowedError'||name==='PermissionDeniedError'||name==='SecurityError')return 'Доступ к микрофону не предоставлен. Вы можете вставить расшифровку вручную или разрешить доступ в браузере.';
  if(name==='NotFoundError'||name==='DevicesNotFoundError')return 'Микрофон не найден. Подключите устройство или введите текст вручную.';
  if(name==='NotReadableError'||name==='TrackStartError')return 'Не удалось включить микрофон. Проверьте устройство.';
  return error instanceof Error&&error.message?error.message:'Не удалось запустить локальную диктовку.';
}

/** Every clip lives only inside an abortable recording operation. The caller
 * receives validated transcript text, never a persistent Blob or media URL. */
export function useLocalNotesDictation(enabled:boolean,onTranscript:(result:NotesDictationTranscript)=>boolean) {
  const [locale,setLocaleState]=useState<NotesDictationLocale>('ru-RU');
  const [status,setStatus]=useState<NotesDictationStatus|null>(null);
  const [statusLoading,setStatusLoading]=useState(false);
  const [statusError,setStatusError]=useState('');
  const [statusRetry,setStatusRetry]=useState(0);
  const [phase,setPhaseState]=useState<NotesDictationPhase>('idle');
  const [elapsed,setElapsed]=useState(0);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const mounted=useRef(true);
  const enabledRef=useRef(enabled);
  const phaseRef=useRef<NotesDictationPhase>('idle');
  const latestTranscript=useRef(onTranscript);
  const generation=useRef(0);
  const op=useRef<AbortController|null>(null);
  const recorder=useRef<PronunciationRecorder|null>(null);
  enabledRef.current=enabled;
  latestTranscript.current=onTranscript;
  const setPhase=useCallback((next:NotesDictationPhase)=>{
    phaseRef.current=next;
    if(mounted.current)setPhaseState(next);
  },[]);
  const invalidate=useCallback(()=>{
    generation.current++;
    op.current?.abort();
    op.current=null;
    recorder.current?.cancel();
    recorder.current=null;
  },[]);
  const cancel=useCallback((reason='')=>{
    invalidate();
    setPhase('idle');
    if(mounted.current){setElapsed(0);setMessage(reason);setError('');}
  },[invalidate,setPhase]);

  useEffect(()=>{
    mounted.current=true;
    return()=>{mounted.current=false;invalidate();};
  },[invalidate]);
  useEffect(()=>{
    if(!enabled){cancel();setStatusLoading(false);return;}
    const controller=new AbortController();
    setStatusLoading(true);setStatusError('');setStatus(null);
    void getNotesDictationStatus(controller.signal).then(value=>{
      if(!controller.signal.aborted&&mounted.current){setStatus(value);setStatusLoading(false);}
    }).catch(error=>{
      if(!controller.signal.aborted&&mounted.current){setStatus(null);setStatusLoading(false);setStatusError(error instanceof Error?error.message:'Локальный речевой сервис недоступен.');}
    });
    return()=>controller.abort();
  },[enabled,statusRetry,cancel]);
  useEffect(()=>{
    if(phase!=='recording')return;
    const tick=()=>setElapsed(recorder.current?.elapsed()??0);
    tick();
    const timer=window.setInterval(tick,150);
    return()=>window.clearInterval(timer);
  },[phase]);
  useEffect(()=>{
    function visibility(){
      if(document.hidden&&phaseRef.current!=='idle')cancel('Диктовка отменена: вкладка была скрыта.');
    }
    function pagehide(){if(phaseRef.current!=='idle')cancel();}
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',pagehide);
    return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pagehide);};
  },[cancel]);

  const maxSeconds=status?.maxRecordingSeconds??15;
  const micSupported=typeof navigator!=='undefined'&&Boolean(navigator.mediaDevices?.getUserMedia)&&typeof AudioContext!=='undefined';
  const available=Boolean(enabled&&status?.models[locale].available&&micSupported&&!statusLoading);
  const live=(ticket:number,controller:AbortController)=>mounted.current&&enabledRef.current&&ticket===generation.current&&!controller.signal.aborted;

  async function finish() {
    const current=recorder.current,controller=op.current,ticket=generation.current;
    if(!current||!controller||phaseRef.current!=='recording'||!live(ticket,controller))return;
    recorder.current=null;
    setPhase('transcribing');setMessage('');setError('');
    try {
      // finish() always releases physical mic before any network request.
      const clip=current.finish();
      setElapsed(clip.seconds);
      if(clip.seconds<MIN_PRONUNCIATION_SECONDS||clip.rms<0.002)throw new Error('Речь не обнаружена или запись слишком короткая. Попробуйте ещё раз или введите текст.');
      const result=await transcribeNotesDictation(locale,clip.wav,controller.signal);
      if(!live(ticket,controller))return;
      if(!result.transcript.trim())throw new Error('Речь не распознана. Попробуйте ещё раз или введите текст.');
      op.current=null;
      const appended=latestTranscript.current(result);
      setMessage(appended?'Добавлена расшифровка · Vosk · '+result.locale+'. Проверьте и при необходимости исправьте текст.':'Расшифровка не добавлена: достигнут лимит текста.');
      setPhase('idle');
    }catch(error){
      if(live(ticket,controller)){
        op.current=null;setPhase('idle');
        setError(error instanceof Error?error.message:'Не удалось распознать речь. Введите текст вручную.');
      }
    }
  }

  async function start() {
    if(!available||phaseRef.current!=='idle'||document.hidden)return;
    invalidate();
    stopSpeechPlayback();
    setElapsed(0);setMessage('');setError('');
    const controller=new AbortController();
    op.current=controller;
    const ticket=++generation.current;
    setPhase('requesting');
    try {
      const current=await beginPronunciationRecording({
        maxSeconds,signal:controller.signal,
        onLimit:()=>{if(live(ticket,controller))void finish();},
        onInterrupted:()=>{if(live(ticket,controller))cancel('Запись остановлена. Микрофон отключён; можно повторить или ввести текст.');},
      });
      if(!live(ticket,controller)){current.cancel();return;}
      recorder.current=current;
      setPhase('recording');
    }catch(error){
      if(live(ticket,controller)){
        op.current=null;recorder.current=null;setPhase('idle');setError(micMessage(error));
      }
    }
  }
  function setLocale(next:NotesDictationLocale){if(locale===next)return;cancel();setLocaleState(next);}
  return {
    locale,setLocale,status,statusLoading,statusError,refreshStatus:()=>setStatusRetry(value=>value+1),
    phase,elapsed,maxSeconds,available,micSupported,busy:phase!=='idle',message,error,
    start,finish,cancel,
  };
}
