import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { Camera, FileText, Loader2, Mic, Sparkles, Square, Upload, Video, X } from 'lucide-react';
import { addNoteProvenance, generateNoteFromMediaFile, generateNoteFromText, type GeneratedNoteResult, type NoteStyle } from '../../services/notesAiService';
import {
  extractNoteMediaText,getNotesMediaStatus,noteFileFormats,noteFileIssue,noteFileMaxBytes,notesEngineLabel,
  supportsNotesMediaLanguage,NOTES_TEXT_MAX_CHARS,NOTES_TITLE_MAX_CHARS,NOTES_PROMPT_MAX_CHARS,
  type NotesMediaLanguage,type NotesMediaStatus,type NotesMediaExtraction,
} from '../../services/notesMediaApi';
import type { NotesDictationTranscript, NotesDictationLocale } from '../../services/notesDictation';
import { useLocalNotesDictation } from './useLocalNotesDictation';
import { useDialogFocus } from '../useDialogFocus';
import type { NoteSourceKind } from '../../services/notesStore';
import './notesLocalMedia.css';

interface NotesGeneratorModalProps {
  open:boolean;
  onClose:()=>void;
  onGenerated:(result:GeneratedNoteResult,subject:string,customPrompt:string)=>void;
  onToast?:(msg:string)=>void;
}
const SOURCE_TABS:Array<{id:NoteSourceKind;label:string;icon:typeof FileText}>=[
  {id:'image',label:'Фото доски / тетради',icon:Camera},
  {id:'audio',label:'Диктофон / аудио',icon:Mic},
  {id:'video',label:'Видео лекции',icon:Video},
  {id:'text',label:'Текст / документ',icon:FileText},
];
const MEDIA_LANGUAGES:Array<{id:NotesMediaLanguage;label:string}>=[
 {id:'auto',label:'Автоопределение'},{id:'ru',label:'Русский'},{id:'en',label:'English'},
 {id:'de',label:'Deutsch'},{id:'fr',label:'Français'},{id:'es',label:'Español'},{id:'zh',label:'中文'},
];
const STYLE_OPTIONS:Array<{id:NoteStyle;label:string}>=[
  {id:'concise',label:'Краткий конспект'},
  {id:'tickets',label:'По билетам'},
  {id:'formulas',label:'Акцент на формулах'},
  {id:'qa',label:'С вопросами к себе'},
];
type Operation='extracting'|'generating';
const sizeLabel=(bytes:number)=>bytes<1024*1024?Math.max(1,Math.round(bytes/1024))+' КБ':(bytes/1024/1024).toLocaleString('ru-RU',{maximumFractionDigits:1})+' МБ';
const durationLabel=(seconds:number)=>seconds>=60?Math.round(seconds/60)+' мин.':Math.round(seconds)+' с';
function titleFromFile(file:File){return file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,NOTES_TITLE_MAX_CHARS);}

export function NotesGeneratorModal({open,onClose,onGenerated,onToast}:NotesGeneratorModalProps) {
  const [sourceKind,setSourceKind]=useState<NoteSourceKind>('text');
  const [title,setTitle]=useState('');
  const [subject,setSubject]=useState('Общее');
  const [rawText,setRawText]=useState('');
  const [customPrompt,setCustomPrompt]=useState('');
  const [style,setStyle]=useState<NoteStyle>('concise');
  const [file,setFile]=useState<File|null>(null);
  const [imagePreviewUrl,setImagePreviewUrl]=useState<string|null>(null);
  const [operation,setOperation]=useState<Operation|null>(null);
  const [error,setError]=useState('');
  const [mediaStatus,setMediaStatus]=useState<NotesMediaStatus|null>(null);
  const [mediaLoading,setMediaLoading]=useState(false);
  const [mediaError,setMediaError]=useState('');
  const [statusRetry,setStatusRetry]=useState(0);
  const [language,setLanguage]=useState<NotesMediaLanguage>('auto');
  const [ocrLanguage,setOcrLanguage]=useState<'auto'|'ru'|'en'>('auto');
  const [sourceProvenance,setSourceProvenance]=useState<string[]>([]);
  const [extraction,setExtraction]=useState<NotesMediaExtraction|null>(null);

  const rawRef=useRef('');
  const fileRef=useRef<HTMLInputElement|null>(null);
  const pendingRef=useRef<AbortController|null>(null);
  const mounted=useRef(true);
  const openRef=useRef(open);
  openRef.current=open;
  const isAV=sourceKind==='audio'||sourceKind==='video';
  const checkMedia=isAV||sourceKind==='image';
  const busy=operation!==null;
  const generating=operation==='generating';

  function changeRawText(value:string){rawRef.current=value;setRawText(value);if(!value.trim()){setSourceProvenance([]);setExtraction(null);}}
  function recordSource(detail:string){setSourceProvenance(previous=>[...new Set([...previous,detail])].slice(-10));}
  function appendRawText(value:string):boolean{
    const chunk=value.trim();
    if(!chunk)return false;
    const previous=rawRef.current;
    const combined=previous+(previous&&!previous.endsWith('\n')?'\n':'')+chunk;
    if(Array.from(combined).length>NOTES_TEXT_MAX_CHARS){
      setError('Достигнут лимит исходного текста. Удалите часть текста и повторите расшифровку; введённый текст сохранён.');
      return false;
    }
    changeRawText(combined);
    return true;
  }
  const dictation=useLocalNotesDictation(open&&sourceKind==='audio',(result:NotesDictationTranscript)=>{
    const appended=appendRawText(result.transcript);
    if(appended)recordSource('Диктовка: '+notesEngineLabel(result.engine)+' · '+result.locale+'.');
    return appended;
  });

  function cancelOperation(){
    const controller=pendingRef.current;
    pendingRef.current=null;
    controller?.abort();
    if(mounted.current)setOperation(null);
  }
  function close(){
    dictation.cancel();
    cancelOperation();
    onClose();
  }
  const panel=useDialogFocus(open,close);
  // The Record/Stop controls replace each other as permission and capture
  // change. Preserve keyboard focus on the next actionable control rather
  // than letting it fall back to the page while the microphone is active.
  const dictationFocus=useRef<HTMLButtonElement|null>(null);
  function holdDictationFocus(event:MouseEvent<HTMLButtonElement>){
    if(document.activeElement===event.currentTarget)dictationFocus.current=event.currentTarget;
  }
  useLayoutEffect(()=>{
    const previous=dictationFocus.current;
    if(!open||!previous){dictationFocus.current=null;return;}
    const active=document.activeElement;
    // Never pull focus back from a source field or other chosen control.
    if(active!==previous&&active!==document.body&&active!==document.documentElement){dictationFocus.current=null;return;}
    const nextId=dictation.phase==='recording'?'notes-dictation-stop':dictation.phase==='idle'?'notes-dictation-record':'notes-dictation-cancel';
    const next=panel.current?.querySelector<HTMLButtonElement>(`[data-testid="${nextId}"]:not(:disabled)`);
    if(next){next.focus({preventScroll:true});dictationFocus.current=next;}
  },[open,dictation.phase,panel]);
  // A browser permission prompt, removed focus target, or assistive device
  // may leave focus outside the panel. Escape still closes this open modal
  // immediately and cancels pending capture/recognition; no animation delay.
  const closeRef=useRef(close);closeRef.current=close;
  useEffect(()=>{
    if(!open)return;
    function escapeOutside(event:KeyboardEvent){
      if(event.key==='Escape'&&!event.defaultPrevented&&!panel.current?.contains(document.activeElement)){
        event.preventDefault();closeRef.current();
      }
    }
    document.addEventListener('keydown',escapeOutside);
    return()=>document.removeEventListener('keydown',escapeOutside);
  },[open,panel]);
  useEffect(()=>{
    mounted.current=true;
    return()=>{mounted.current=false;pendingRef.current?.abort();pendingRef.current=null;};
  },[]);
  useEffect(()=>{
    if(!open){pendingRef.current?.abort();pendingRef.current=null;setOperation(null);}
  },[open]);
  useEffect(()=>{
    if(!file||sourceKind!=='image'){setImagePreviewUrl(null);return;}
    const url=URL.createObjectURL(file);
    setImagePreviewUrl(url);
    return()=>URL.revokeObjectURL(url);
  },[file,sourceKind]);
  useEffect(()=>{
    if(!open||!checkMedia){setMediaLoading(false);return;}
    const controller=new AbortController();
    setMediaLoading(true);setMediaStatus(null);setMediaError('');
    void getNotesMediaStatus(controller.signal).then(status=>{
      if(!controller.signal.aborted&&mounted.current){setMediaStatus(status);setMediaLoading(false);}
    }).catch(err=>{
      if(!controller.signal.aborted&&mounted.current){
        setMediaStatus(null);setMediaLoading(false);
        setMediaError(err instanceof Error?err.message:'Не получен статус локальных моделей.');
      }
    });
    return()=>controller.abort();
  },[open,checkMedia,statusRetry]);

  if(!open)return null;

  const mediaAvailable=Boolean(mediaStatus?.transcription.available&&supportsNotesMediaLanguage(mediaStatus.transcription,language));
  const ocrAvailable=Boolean(mediaStatus?.ocr.available);
  const fileLimit=noteFileMaxBytes(sourceKind,mediaStatus);
  const formats=noteFileFormats(sourceKind,mediaStatus);
  const mediaLanguageOptions=MEDIA_LANGUAGES.filter(option=>option.id===language||(mediaStatus?.transcription.supportedLocales.length?supportsNotesMediaLanguage(mediaStatus.transcription,option.id):['auto','ru','en'].includes(option.id)));
  const hasText=Boolean(rawText.trim());
  const canUseFile=Boolean(file&&(isAV?mediaAvailable:sourceKind==='image'?ocrAvailable:true));
  const canSubmit=!busy&&!dictation.busy&&(hasText||canUseFile);
  const directFile=Boolean(file&&!hasText&&canUseFile);
  const reviewedMedia=isAV&&hasText;
  // A selected but unprocessed file isn't the source of the manually entered text.
  const currentSourceName=extraction?.sourceName;
  function pickFile(next:File|null){
    setError('');
    if(next){
      const issue=noteFileIssue(next,sourceKind,mediaStatus);
      if(issue){setError(issue);if(fileRef.current)fileRef.current.value='';return;}
    }
    setFile(next);setExtraction(null);
    if(!next&&fileRef.current)fileRef.current.value='';
    if(next&&!title.trim())setTitle(titleFromFile(next));
  }
  function selectSource(kind:NoteSourceKind){
    if(kind===sourceKind)return;
    dictation.cancel();
    setSourceKind(kind);setError('');setFile(null);setExtraction(null);
    if(fileRef.current)fileRef.current.value='';
  }
  function begin(next:Operation){
    if(pendingRef.current||dictation.busy)return null;
    const controller=new AbortController();
    pendingRef.current=controller;setOperation(next);setError('');
    return controller;
  }
  function live(controller:AbortController){return mounted.current&&openRef.current&&pendingRef.current===controller&&!controller.signal.aborted;}
  function finish(controller:AbortController){if(live(controller)){pendingRef.current=null;setOperation(null);}}

  async function handleExtract(){
    if(!file||!isAV||!mediaAvailable||busy||dictation.busy||extraction)return;
    const issue=noteFileIssue(file,sourceKind,mediaStatus);
    if(issue){setError(issue);return;}
    const controller=begin('extracting');if(!controller)return;
    try{
      const result=await extractNoteMediaText({file,sourceKind,language,signal:controller.signal});
      if(!live(controller))return;
      if(appendRawText(result.extractedText)){
        setExtraction(result);
        recordSource('Расшифровка файла '+result.sourceName+': '+notesEngineLabel(result.engine,result.model)+(result.locale?' · '+result.locale:'')+'.');
      }
    }catch(err){
      if(live(controller))setError(err instanceof Error?err.message:'Не удалось расшифровать файл. Введите текст вручную.');
    }finally{finish(controller);}
  }

  async function handleSubmit(){
    if(!canSubmit)return;
    const controller=begin('generating');if(!controller)return;
    const noteTitle=title.trim()||'Новый конспект';
    // Audio/video with a supplied/reviewed transcript uses only that visible
    // text, not a second upload. Explicit direct generation remains possible.
    const manualOnly=isAV&&hasText||sourceKind==='image'&&hasText&&!ocrAvailable;
    try{
      const result=file&&!manualOnly
        ?await generateNoteFromMediaFile({file,title:noteTitle,subject,customPrompt,style,transcript:rawText,sourceKind,language:sourceKind==='image'?ocrLanguage:language,signal:controller.signal})
        :await generateNoteFromText({title:noteTitle,subject,rawText,customPrompt,style,sourceKind,sourceName:currentSourceName,signal:controller.signal});
      if(!live(controller))return;
      if(file&&manualOnly&&!extraction)result.warnings.unshift('Файл не распознан: конспект составлен по тексту, который вы ввели.');
      const extractionLabel=extraction?' · '+notesEngineLabel(extraction.engine,extraction.model):result.extractionEngine?' · '+notesEngineLabel(result.extractionEngine,result.extractionModel):'';
      const warning=result.warnings[0];
      // Mark completed before close to prevent an abort from racing a committed
      // note. The page still writes only StudyNote/flashcards, never raw media.
      pendingRef.current=null;
      setOperation(null);
      onGenerated(addNoteProvenance(result,[...sourceProvenance,...(file&&manualOnly&&!extraction?['Файл '+file.name+' не распознан: использован введённый текст.']:[])]),subject,customPrompt);
      onToast?.('Конспект готов: '+notesEngineLabel(result.engine,result.model)+extractionLabel+(warning?'. '+warning:''));
      onClose();
    }catch(err){
      if(live(controller))setError(err instanceof Error?err.message:'Не удалось создать конспект. Исходный текст сохранён.');
    }finally{finish(controller);}
  }

  const model=dictation.status?.models[dictation.locale];
  const sourceTextField=(<label className="notes-local-field">
          {sourceKind==='audio'?'Расшифровка диктофона или тезисы аудио':sourceKind==='video'?'Субтитры или ключевые моменты видео':sourceKind==='image'?'Дополнительные формулы / пояснения с фото':'Текст лекции, параграфа или заметок'}
          <textarea className="textarea" data-testid="notes-source-input" style={{minHeight:140}} value={rawText}
            maxLength={NOTES_TEXT_MAX_CHARS} disabled={generating} onChange={e=>changeRawText(e.target.value)}
            placeholder={isAV?'Распознанный текст появится здесь. Можно вставить свою расшифровку и исправить ошибки.':'Пример: Бинарный поиск — алгоритм поиска в отсортированном массиве за O(log N)...'}/>
          <small>{Array.from(rawText).length.toLocaleString('ru-RU')} / {NOTES_TEXT_MAX_CHARS.toLocaleString('ru-RU')} символов</small>
        </label>);

  return (
    <div ref={panel} className="tools-dialog tools-notes-dialog" tabIndex={-1} role="dialog" aria-modal="true"
      aria-label="Создать конспект из материала" data-testid="notes-generator"
      style={{position:'fixed',inset:0,background:'rgba(15,23,42,.56)',display:'flex',alignItems:'center',justifyContent:'center',padding:12,zIndex:1200}}
      onClick={close}>
      <div className="card tools-dialog-panel notes-local-panel" onClick={event=>event.stopPropagation()}>
        <header className="notes-local-head">
          <div className="notes-local-title"><Sparkles size={18} color="var(--accent)" aria-hidden="true"/><strong>Создать конспект из материала</strong></div>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть" data-testid="notes-generator-close" onClick={close}><X size={17}/></button>
        </header>
        <div className="segmented notes-source-tabs" role="group" aria-label="Источник конспекта">
          {SOURCE_TABS.map(tab=>{const Icon=tab.icon;return <button key={tab.id} data-testid={'notes-source-'+tab.id} type="button" disabled={busy}
            aria-pressed={sourceKind===tab.id} className={'segmented-btn '+(sourceKind===tab.id?'active':'')} onClick={()=>selectSource(tab.id)}><Icon size={14} aria-hidden="true"/>{tab.label}</button>;})}
        </div>
        {sourceKind==='text'&&sourceTextField}
        <section className="card-subtle notes-file-card" aria-label="Загрузка материала">
          <input ref={fileRef} data-testid="notes-source-file" type="file" accept={formats.map(item=>'.'+item).join(',')} hidden onChange={e=>pickFile(e.target.files?.[0]??null)}/>
          <div className="notes-file-details">
            {imagePreviewUrl?<img src={imagePreviewUrl} alt="Превью фотографии" className="notes-image-preview"/>:<div className="icon-box icon-box-accent"><Upload size={19}/></div>}
            <div className="notes-file-copy"><strong>{file?file.name:sourceKind==='text'?'Файл вместо текста (необязательно)':'Выберите файл'}</strong>
              <small>{file?sizeLabel(file.size)+' · ':''}{formats.map(v=>v.toUpperCase()).join(', ')} · до {sizeLabel(fileLimit)}</small>
            </div>
          </div>
          <div className="notes-local-actions">
            {file&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>pickFile(null)} disabled={busy||dictation.busy} aria-label="Удалить выбранный файл" data-testid="notes-file-remove"><X size={15}/> Убрать файл</button>}
            <button type="button" className="btn btn-secondary btn-sm" onClick={()=>fileRef.current?.click()} disabled={busy||dictation.busy}><Upload size={14}/> Выбрать файл</button>
          </div>
        </section>

        {isAV&&<section className="card-subtle notes-media-controls" aria-label="Локальная расшифровка файла">
          <div className="notes-local-title"><Video size={16} aria-hidden="true"/><strong>Расшифровка файла</strong></div>
          <div data-testid="notes-media-status" role="status" className="notes-local-status">
            {mediaLoading?'Проверяем локальную модель…':mediaAvailable?
              notesEngineLabel(mediaStatus!.transcription.engine,mediaStatus!.transcription.model)+' · до '+durationLabel(mediaStatus!.transcription.maxDurationSeconds)+' · '+sizeLabel(mediaStatus!.transcription.maxBytes):
              'Локальная расшифровка недоступна. '+(mediaError||mediaStatus?.transcription.reason||(mediaStatus?.transcription.available?'Модель не поддерживает выбранный язык.':'Можно ввести текст вручную.'))}
          </div>
          <label className="notes-inline-field">Язык файла<select className="input" data-testid="notes-media-language" value={language} disabled={busy||dictation.busy} onChange={e=>{setLanguage(e.target.value as NotesMediaLanguage);setExtraction(null);}}>
            {mediaLanguageOptions.map(option=><option key={option.id} value={option.id} disabled={Boolean(mediaStatus?.transcription.available&&!supportsNotesMediaLanguage(mediaStatus.transcription,option.id))}>{option.label}</option>)}
          </select></label>
          <p>Расшифровка обрабатывается локальной моделью SPRIQ без облачного распознавания. Полученный текст добавится к введённому; его можно исправить перед созданием конспекта.</p>
          <div className="notes-local-actions">
            {!mediaAvailable&&!mediaLoading&&<button type="button" className="btn btn-secondary btn-sm" data-testid="notes-media-retry" disabled={busy||dictation.busy} onClick={()=>setStatusRetry(v=>v+1)}>Проверить модель</button>}
            <button type="button" className="btn btn-primary btn-sm" data-testid="notes-media-extract" disabled={!file||!mediaAvailable||busy||dictation.busy||Boolean(extraction)}
              onClick={()=>void handleExtract()}>{operation==='extracting'?<Loader2 size={14} className="spin"/>:<FileText size={14}/>}
              {operation==='extracting'?'Расшифровка…':extraction?'Файл расшифрован':'Расшифровать файл'}</button>
            {operation==='extracting'&&<button type="button" className="btn btn-secondary btn-sm" data-testid="notes-media-cancel" onClick={cancelOperation}>Отменить расшифровку</button>}
          </div>
          {extraction&&<div data-testid="notes-media-extraction" role="status" className="notes-local-result">
            <strong>{notesEngineLabel(extraction.engine,extraction.model)}</strong>
            <span>Текст добавлен в поле ниже. {extraction.durationSeconds!==undefined?'Длительность: '+durationLabel(extraction.durationSeconds)+'. ':''}{extraction.locale?'Язык: '+extraction.locale+'. ':''}</span>
            {extraction.warnings.map((warning,index)=><span key={index}>{warning}</span>)}
          </div>}
        </section>}

        {sourceKind==='image'&&<div className="notes-local-status" role="status">
          {mediaLoading?'Проверяем OCR…':ocrAvailable?'Локальное OCR: '+notesEngineLabel(mediaStatus!.ocr.engine,mediaStatus!.ocr.model)+(mediaStatus!.ocr.maxPixels?' · до '+(mediaStatus!.ocr.maxPixels/1_000_000).toLocaleString('ru-RU',{maximumFractionDigits:1})+' Мп':''):'OCR не подтверждено; '+(mediaStatus?.ocr.reason||'вставьте пояснения с фотографии вручную.')}
          {!ocrAvailable&&!mediaLoading&&<button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>setStatusRetry(v=>v+1)}>Проверить</button>}
          {ocrAvailable&&<label className="notes-inline-field">Язык фото<select className="input" data-testid="notes-ocr-language" value={ocrLanguage} disabled={busy} onChange={event=>setOcrLanguage(event.target.value as 'auto'|'ru'|'en')}><option value="auto">Авто</option><option value="ru">Русский</option><option value="en">English</option></select></label>}
        </div>}

        {sourceKind==='audio'&&<section className="card-subtle notes-dictation" aria-label="Локальная диктовка">
          <div className="notes-local-title"><Mic size={17}/><strong>Локальная диктовка</strong></div>
          <p>Короткие фразы до {dictation.maxSeconds} с. Микрофон включается только по кнопке. При завершении записи или достижении лимита WAV обрабатывается Vosk на сервере SPRIQ; аудио не сохраняется в заметках.</p>
          <div data-testid="notes-dictation-status" role="status" className="notes-local-status">
            {dictation.statusLoading?'Проверяем модель Vosk…':dictation.available?'Vosk · '+(model?.model||dictation.locale):
              !dictation.micSupported?'Запись недоступна в этом браузере.':dictation.statusError||'Локальная модель '+dictation.locale+' недоступна. Введите текст вручную.'}
          </div>
          <label className="notes-inline-field">Язык диктовки<select className="input" data-testid="notes-dictation-language" value={dictation.locale}
            disabled={busy||dictation.busy} onChange={e=>dictation.setLocale(e.target.value as NotesDictationLocale)}>
            <option value="ru-RU">Русский · RU</option><option value="en-US">English · US</option>
          </select></label>
          <div className="notes-local-actions">
            {dictation.phase==='recording'?
              <button type="button" className="btn btn-primary btn-sm" data-testid="notes-dictation-stop" onClick={event=>{holdDictationFocus(event);void dictation.finish();}}><Square size={14}/> Завершить запись</button>:
              <button type="button" className="btn btn-secondary btn-sm" data-testid="notes-dictation-record" disabled={busy||dictation.busy||!dictation.available} onClick={event=>{holdDictationFocus(event);void dictation.start();}}>
                {dictation.busy?<Loader2 size={14} className="spin"/>:<Mic size={14}/>}
                {dictation.phase==='requesting'?'Запрашиваем микрофон…':dictation.phase==='transcribing'?'Распознаём…':'Записать с диктофона'}</button>}
            {dictation.busy&&<button type="button" className="btn btn-secondary btn-sm" data-testid="notes-dictation-cancel" onClick={event=>{holdDictationFocus(event);dictation.cancel('Диктовка отменена. Текст сохранён.');}}>Отменить</button>}
            {!dictation.available&&!dictation.busy&&!dictation.statusLoading&&<button type="button" className="btn btn-ghost btn-sm" disabled={busy} data-testid="notes-dictation-retry" onClick={dictation.refreshStatus}>Проверить модель</button>}
            {dictation.phase==='recording'&&<span className="badge mono" role="status">{dictation.elapsed.toFixed(1)} / {dictation.maxSeconds} с</span>}
          </div>
          {dictation.message&&<div className="notes-local-result" data-testid="notes-dictation-result" role="status">{dictation.message}</div>}
          {dictation.error&&<div role="alert" data-testid="notes-dictation-error" className="notes-local-error">{dictation.error}</div>}
        </section>}

        {sourceKind!=='text'&&sourceTextField}
        {file&&reviewedMedia&&<p className="notes-local-status">Конспект будет создан по тексту в поле выше. {extraction?'Файл уже расшифрован; повторная отправка файла не нужна.':'Чтобы добавить содержимое файла, сначала нажмите «Расшифровать файл».'}</p>}

        <div className="notes-local-grid">
          <label>Название конспекта<input className="input" value={title} maxLength={NOTES_TITLE_MAX_CHARS} disabled={generating} onChange={e=>setTitle(e.target.value)} placeholder="Например: Лекция 5 — Графы и BFS"/></label>
          <label>Предмет / тег<input className="input" value={subject} disabled={generating} onChange={e=>setSubject(e.target.value)} placeholder="Математика, информатика…"/></label>
        </div>

        <details className="notes-optional"><summary>Формат и дополнительные пожелания</summary>
        <div className="notes-local-field">
          <div className="notes-local-actions" role="group" aria-label="Стиль конспекта">
            {STYLE_OPTIONS.map(option=><button key={option.id} type="button" className={'btn btn-sm '+(style===option.id?'btn-primary':'btn-secondary')}
              disabled={generating} aria-pressed={style===option.id} onClick={()=>setStyle(option.id)}>{option.label}</button>)}
          </div>
          <label>Дополнительные пожелания к формату и акцентам<textarea className="textarea" value={customPrompt} maxLength={NOTES_PROMPT_MAX_CHARS}
            disabled={generating} onChange={e=>setCustomPrompt(e.target.value)} style={{minHeight:68}}
            placeholder="Например: выдели определения и добавь вопросы для самопроверки"/></label>
        </div>
        </details>

        {error&&<div role="alert" data-testid="notes-generator-error" className="notes-local-error">{error}</div>}
        <p className="notes-privacy-note">Распознавание выполняется на сервере SPRIQ. Если модель недоступна, можно ввести текст вручную; результат по правилам будет отмечен отдельно.</p>
        <footer className="notes-local-footer">
          <div className="notes-local-actions">
            {busy&&<button type="button" className="btn btn-secondary btn-sm" data-testid="notes-operation-cancel" onClick={cancelOperation}>Отменить операцию</button>}
            <button type="button" className="btn btn-secondary btn-sm" onClick={close}>Закрыть</button>
            <button type="button" className="btn btn-primary btn-sm" data-testid="notes-generate" disabled={!canSubmit} onClick={()=>void handleSubmit()}>
              {generating?<Loader2 size={14} className="spin"/>:<Sparkles size={14}/>}
              {generating?'Создаём конспект…':directFile&&isAV?'Создать из файла':'Сформировать конспект'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
