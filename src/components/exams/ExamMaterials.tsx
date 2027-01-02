import {useEffect,useRef,useState} from 'react';
import {OralPractice} from './OralPractice';
import {languageExamLocale} from '../../data/languageExamFormat';
import {Download,Headphones,Square} from 'lucide-react';
import {getSpeechPlaybackState,startSpeechPlayback,stopSpeechPlayback,subscribeSpeechPlayback} from '../../services/speechPlayback';
import type {EgeFullTask} from '../../data/egeCatalog';
export type ExamTask=EgeFullTask&{answerAliases?:string[];scoring?:'positional'|'pair'|'exact';audioText?:string;audioLocale?:string;audioUrl?:string;illustrationSvg?:string;attachments?:{name:string;content:string;mimeType?:string;encoding?:string}[];manualReason?:string};
function AudioText({text,locale}:{text:string;locale:string}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[segment,setSegment]=useState(0);
  const sections=text.split(/\n\s*\n/u).map(s=>s.trim()).filter(Boolean);
  const owner=useRef(Symbol('Exam audio')),epoch=useRef(0);
  function stop(){epoch.current++;stopSpeechPlayback(owner.current);}
  useEffect(()=>()=>{stop()},[]);
  async function play(){
    if(busy){stop();setBusy(false);setMessage('Остановлено');return;}
    const seq=++epoch.current;setBusy(true);setMessage('Подготовка аудио…');
    const end=()=>{if(epoch.current===seq){setBusy(false);setMessage('Прослушивание завершено');}};
    const fail=(msg:string)=>{if(epoch.current===seq){setBusy(false);setMessage(msg);}};
    const clean=subscribeSpeechPlayback(()=>{if(epoch.current!==seq){clean();return;}const s=getSpeechPlaybackState();if(s.phase==='playing')setMessage(s.source==='piper'?'Локальная озвучка Piper':'Системный голос');});
    const accepted=startSpeechPlayback(segment?sections[segment-1]:text,locale,.95,()=>{clean();end()},(r)=>{clean();fail(r)}, {owner:owner.current,onCancel:()=>{clean();if(epoch.current===seq){setBusy(false);setMessage('Остановлено')}}});
    if(!accepted){clean();fail('Озвучка недоступна на этом устройстве.');}
  }
  return <div className="exam-audio">{sections.length>1&&<label className="exam-field">Аудиофрагмент<select className="select" value={segment} disabled={busy} onChange={e=>setSegment(+e.target.value)}><option value={0}>Вся запись</option>{sections.map((_,i)=><option key={i} value={i+1}>Фрагмент {i+1}</option>)}</select></label>}<button className="btn btn-secondary btn-sm" type="button" onClick={()=>void play()}>{busy?<Square size={15}/>:<Headphones size={16}/>} {busy?'Остановить':'Прослушать аудио'}</button><small role="status">{message}</small></div>;
}
function download(a:NonNullable<ExamTask['attachments']>[number]){
  // This route only downloads data; never render uploaded HTML/SVG as active documents.
  const bytes=a.encoding==='base64'?Uint8Array.from(atob(a.content),c=>c.charCodeAt(0)):a.content;
  const url=URL.createObjectURL(new Blob([bytes],{type:a.mimeType||'application/octet-stream'}));
  const link=document.createElement('a');link.href=url;link.download=a.name.replace(/[/\\]/g,'_');link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export function ExamMaterials({task,review=false}:{task:ExamTask;review?:boolean}){
  const expected=languageExamLocale(task.subject);const locale=task.audioLocale??expected;
  const validLocale=locale&&(!expected||locale.split('-')[0].toLowerCase()===expected.split('-')[0].toLowerCase());
  const url=task.audioUrl?.startsWith('/')&&!task.audioUrl.startsWith('//')&&!task.audioUrl.includes('\\')?task.audioUrl:null;
  return <>{task.illustrationSvg&&<figure className="exam-figure"><img src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(task.illustrationSvg)} alt={'Рисунок к заданию '+task.taskNumber+': '+task.topic}/></figure>}
    {url?<audio key={url} controls preload="none" src={url} aria-label="Аудиоматериал задания"/>:task.audioText&&(validLocale?<AudioText key={task.id} text={task.audioText} locale={locale!}/>:<p role="status">Учебная озвучка для языка задания недоступна.</p>)}
    {task.attachments?.length?<div className="exam-files">{task.attachments.map((a,i)=><button type="button" key={i} className="btn btn-secondary btn-sm" onClick={()=>download(a)}><Download size={15}/> {a.name}</button>)}</div>:null}
    {review&&task.audioText&&<details className="exam-disclosure"><summary>Расшифровка аудио</summary><p className="exam-pre">{task.audioText}</p></details>}</>;
}
export function ExamResponse({task,input,setInput,disabled=false}:{task:ExamTask;input:string;setInput:(s:string)=>void;disabled?:boolean}){
  if(task.options?.length){
    const indexed=!task.options.includes(task.correctAnswer??'')&&/^\d+$/.test(task.correctAnswer??'')&&Number(task.correctAnswer)<=task.options.length;
    return <fieldset className="exam-options" disabled={disabled}><legend>Ваш ответ</legend>{task.options.map((o,i)=>{
      const value=indexed?String(i+1):o;return <label key={i} data-selected={input===value}><input type="radio" name={'answer-'+task.id} checked={input===value} value={value} onChange={()=>setInput(value)}/><span>{o}</span></label>})}</fieldset>;
  }
  const locale=languageExamLocale(task.subject),oral=!task.correctAnswer&&((locale&&task.part===2)||/устн[а-яё]* (?:часть|ответ|речь)|устная ·/iu.test(task.topic+' '+task.prompt)||/^(?:ege_english_.+_t(?:39|40|41|42)|oge_english_.+_t(?:36|37|38))$/.test(task.id));
  return <>{oral&&!disabled&&<OralPractice taskNumber={task.taskNumber} onDone={()=>setInput(input.trim()||'Устный ответ выполнен отдельно.')}/>}<label className="exam-field">{task.correctAnswer?'Ваш ответ':'Ваше решение'}{task.correctAnswer?<input className="input" lang={locale} spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off" maxLength={30000} value={input} disabled={disabled} onChange={e=>setInput(e.target.value)}/>:<textarea className="textarea" lang={locale} spellCheck={false} rows={6} maxLength={30000} value={input} disabled={disabled} onChange={e=>setInput(e.target.value)} placeholder={oral?'Необязательно: тезисы устного ответа.':'Запишите ответ и ход решения.'}/>}</label></>;
}
