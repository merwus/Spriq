import { Headphones, Square } from 'lucide-react';
import { useEnglishPlayback } from './useEnglishPlayback';
import { stopEnglishSpeech } from '../data/englishTypes';

// A separate hook keeps React Fast Refresh boundaries stable.

export function EnglishSpeechStatus({accent,compact=false,onStop=stopEnglishSpeech}:{accent:'en-US'|'en-GB';compact?:boolean;onStop?:()=>void}) {
  const playback=useEnglishPlayback();
  const actual=playback.isEnglish?playback.locale:null;
  const source=playback.isEnglish?playback.source:null;
  const loading=playback.isEnglish&&playback.phase==='loading';
  const failed=playback.isEnglish&&playback.phase==='error';
  const label=source==='piper'?'Нейронная озвучка Piper (сервер SPRIQ)':source==='browser'?'Резервный голос устройства (браузер)':null;
  const localeDiff=actual&&playback.requestedLocale&&actual.toLowerCase()!==playback.requestedLocale.toLowerCase();
  return <div className="card-subtle" data-testid="english-speech-status" data-phase={playback.isEnglish?playback.phase:'idle'} data-source={source??'none'} data-locale={actual??''} style={{padding:compact?'8px 10px':'10px 12px',minWidth:0,gap:9,display:'flex',flexWrap:'wrap',alignItems:'center',fontSize:12.5}}>
    <Headphones size={16} aria-hidden="true" style={{color:'var(--accent)',flexShrink:0}}/>
    <div role="status" aria-live="polite" style={{flex:'1 1 190px',minWidth:0,overflowWrap:'anywhere'}}>
      <strong>{failed?'Озвучка недоступна':loading?'Готовим озвучку…':label??'Озвучка английского'}</strong>
      <span style={{color:'var(--text-secondary)'}}> · {actual??(loading?(playback.requestedLocale??accent):accent)}</span>
      {localeDiff&&<span style={{color:'var(--text-secondary)'}}> (выбран {playback.requestedLocale})</span>}
      {playback.isEnglish&&playback.voice&&<span style={{color:'var(--text-secondary)'}}> · {playback.voice}</span>}
      <div style={{marginTop:3,color:'var(--text-secondary)',fontSize:12,lineHeight:1.45}}>
        {failed?(playback.error??'Можно продолжить в текстовом режиме.'):label?(source==='piper'?'Текст образца передаётся серверу SPRIQ для синтеза.':'Используется голос самого устройства; он может отличаться от модели Piper.'):'Сначала используется Piper на сервере SPRIQ. При недоступности — локальный голос устройства, если он имеется.'}
        {' '}<a href="/speech-credits.html" target="_blank" rel="noopener noreferrer" style={{textDecoration:'underline',color:'var(--accent)'}}>Голоса и лицензии</a>
      </div>
    </div>
    {playback.busy&&<button type="button" className="btn btn-secondary btn-sm" aria-label="Остановить озвучку"
      onClick={onStop}><Square size={13}/> Остановить</button>}
  </div>;
}
