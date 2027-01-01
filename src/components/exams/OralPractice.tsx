import {useEffect,useRef,useState} from 'react';
import {Mic,Square,Download} from 'lucide-react';
import {stopSpeechPlayback} from '../../services/speechPlayback';
/** Optional private scratch recording. Nothing is transmitted or stored automatically. */
export function OralPractice({taskNumber,onDone}:{taskNumber:number;onDone:()=>void}){
  const [phase,setPhase]=useState<'idle'|'asking'|'recording'>('idle'),[error,setError]=useState(''),[clip,setClip]=useState('');
  const rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),epoch=useRef(0),limit=useRef(0),url=useRef(''),ext=useRef('webm');
  function stop(){if(rec.current?.state==='recording')rec.current.stop();stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;clearTimeout(limit.current);}
  useEffect(()=>()=>{epoch.current++;stop();if(url.current)URL.revokeObjectURL(url.current)},[]);
  async function begin(){
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){setError('Запись недоступна. Можно произнести ответ вслух и отметить выполнение.');return;}
    setError('');setPhase('asking');const seq=++epoch.current;
    try{stopSpeechPlayback();const media=await navigator.mediaDevices.getUserMedia({audio:true});if(seq!==epoch.current){media.getTracks().forEach(t=>t.stop());return;}
      stream.current=media;const recorder=new MediaRecorder(media);rec.current=recorder;const parts:Blob[]=[];
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};recorder.onerror=()=>{if(seq===epoch.current){stop();setPhase('idle');setError('Не удалось записать ответ.')}};
      recorder.onstop=()=>{media.getTracks().forEach(t=>t.stop());clearTimeout(limit.current);if(seq!==epoch.current)return;setPhase('idle');if(!parts.length){setError('Получилась пустая запись.');return;}
        if(url.current)URL.revokeObjectURL(url.current);const mime=recorder.mimeType||parts[0].type;ext.current=/mp4/.test(mime)?'m4a':/ogg/.test(mime)?'ogg':'webm';url.current=URL.createObjectURL(new Blob(parts,{type:mime}));setClip(url.current);
      };recorder.start(500);setPhase('recording');limit.current=window.setTimeout(stop,180000);
    }catch{if(seq===epoch.current){stop();setPhase('idle');setError('Нет доступа к микрофону. Можно ответить вслух без записи.');}}
  }
  return <details className="exam-disclosure"><summary>Устный ответ и запись</summary><p>Произнесите ответ вслух. Запись необязательна, остаётся в браузере и исчезнет при смене задания, если её не скачать.</p><div className="exam-actions">
    {phase==='recording'?<button className="btn btn-secondary btn-sm" type="button" onClick={stop}><Square size={14}/> Остановить запись</button>:<button className="btn btn-secondary btn-sm" type="button" disabled={phase==='asking'} onClick={()=>void begin()}><Mic size={15}/>{phase==='asking'?'Запрос микрофона…':clip?'Перезаписать':'Записать ответ'}</button>}
    {clip&&<a className="btn btn-secondary btn-sm" href={clip} download={'spriq-ustnyj-otvet-'+taskNumber+'.'+ext.current}><Download size={15}/> Скачать запись</a>}
    <button className="btn btn-secondary btn-sm" type="button" onClick={onDone}>Отметить устный ответ</button></div>{clip&&<audio controls src={clip} aria-label="Моя запись"/>}{error&&<p role="status">{error}</p>}</details>;
}
