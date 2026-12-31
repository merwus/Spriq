import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './languages/languageWorkspace.css';
import { Eye, EyeOff, Mic, Play, Square, Volume2, X } from 'lucide-react';
import type { EnglishDialogue } from '../data/englishDialogues';
import { speakEnglish, stopEnglishSpeech } from '../data/englishTypes';
import { EnglishSpeechStatus } from './EnglishSpeechStatus';
import { useEnglishPlayback } from './useEnglishPlayback';
import { PronunciationPractice, type PronunciationPracticeResult } from './languages/PronunciationPractice';

interface EnglishDialoguesLabProps {
  dialogues: EnglishDialogue[];
  accent: 'en-US' | 'en-GB';
  onSpeakingReward: (xp: number) => void;
  suspended?: boolean;
  onToast?: (msg: string) => void;
}
export function EnglishDialoguesLab({dialogues,accent,onSpeakingReward,onToast,suspended=false}:EnglishDialoguesLabProps) {
  const [selectedId,setSelectedId]=useState(dialogues[0]?.id??'');
  const [hideEnglish,setHideEnglish]=useState(false);
  const [hideRu,setHideRu]=useState(false);
  const [slow,setSlow]=useState(false);
  const [playingLineIdx,setPlayingLineIdx]=useState<number|null>(null);
  const [practiceLineIdx,setPracticeLineIdx]=useState<number|null>(null);
  const [matches,setMatches]=useState<string[]>([]);
  const rewarded=useRef(new Set<string>());
  const generation=useRef(0);
  const nextTimer=useRef<number|null>(null);
  const playback=useEnglishPlayback();
  const dialogue=dialogues.find(d=>d.id===selectedId)??dialogues[0];

  useEffect(()=>()=>{generation.current++;if(nextTimer.current!==null)window.clearTimeout(nextTimer.current);stopEnglishSpeech();},[]);
  useLayoutEffect(()=>{
    if(!suspended)return;
    generation.current++;
    if(nextTimer.current!==null){window.clearTimeout(nextTimer.current);nextTimer.current=null;}
    setPlayingLineIdx(null);
    stopEnglishSpeech();
  },[suspended]);
  if(!dialogue)return <div className="lang-empty">На этой ступени нет диалогов.</div>;
  const currentDialogue=dialogue;
  function cancelPlayback(stopAudio=true){
    generation.current++;
    if(nextTimer.current!==null){window.clearTimeout(nextTimer.current);nextTimer.current=null;}
    setPlayingLineIdx(null);
    if(stopAudio)stopEnglishSpeech();
  }
  function launchLine(index:number,token:number,continueSequence:boolean) {
    if(generation.current!==token)return;
    const line=currentDialogue.lines[index];
    if(!line){setPlayingLineIdx(null);return;}
    setPlayingLineIdx(index);
    let terminal=false;
    const onError=(reason:string)=>{
      if(terminal||generation.current!==token)return;
      terminal=true;cancelPlayback(false);onToast?.(reason||'Не удалось озвучить реплику. Продолжите в текстовом режиме.');
    };
    const accepted=speakEnglish(line.en,slow?0.72:1,accent,()=>{
      if(terminal||generation.current!==token)return;
      terminal=true;
      if(continueSequence&&index+1<currentDialogue.lines.length){
        // Cancellable inter-line gap. Never advance on failure or cancellation.
        nextTimer.current=window.setTimeout(()=>{nextTimer.current=null;launchLine(index+1,token,true);},250);
      }else setPlayingLineIdx(null);
    },onError);
    if(!accepted)onError('Озвучка этой реплики недоступна.');
  }
  function playSingle(index:number) {
    if(practiceLineIdx!==null)return;
    cancelPlayback();const token=generation.current;
    launchLine(index,token,false);
  }
  function playFull(){
    if(practiceLineIdx!==null)return;
    if(playingLineIdx!==null){cancelPlayback();return;}
    cancelPlayback();const token=generation.current;
    launchLine(0,token,true);
  }
  function togglePractice(index:number) {
    cancelPlayback();
    setPracticeLineIdx(prev=>prev===index?null:index);
  }
  function onPracticeResult(index:number,result:PronunciationPracticeResult) {
    if(suspended||result.outcome!=='matched')return;
    const key=currentDialogue.id+'_'+index;
    if(rewarded.current.has(key))return;
    rewarded.current.add(key);
    setMatches([...rewarded.current]);
    onSpeakingReward(5);
    onToast?.('Слова распознаны с достаточной уверенностью (+5 XP). Это не фонетическая оценка.');
  }

  return <div className="lang-lab">
    <div className="lang-section-intro"><h2>Диалоги и речь</h2><p>Прослушайте реплики, затем произнесите их сами. Проверка речи сравнивает распознанные слова, а не акцент или качество фонем.</p></div>
    <div className="lang-index" role="group" aria-label="Выбор диалога">
      {dialogues.map(d=><button key={d.id} type="button" className={'btn btn-sm '+(d.id===currentDialogue.id?'btn-primary':'btn-secondary')}
        aria-pressed={d.id===currentDialogue.id}
        onClick={()=>{cancelPlayback();setPracticeLineIdx(null);setSelectedId(d.id);}}>
        <span className="mono">{d.cefr}</span> {d.title}
      </button>)}
    </div>
    <div key={currentDialogue.id} className="card lang-content-card" style={{display:'grid',gap:12,minWidth:0}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap'}}>
        <div style={{minWidth:0,flex:'1 1 190px'}}>
          <div style={{display:'flex',gap:7,alignItems:'center',flexWrap:'wrap'}}>
            <span className="badge lang-level mono">{currentDialogue.cefr}</span><h3 style={{margin:0}}>{currentDialogue.title}</h3>
          </div>
          <div style={{fontSize:13,color:'var(--text-secondary)',lineHeight:1.55,marginTop:4}}>{currentDialogue.situation}</div>
        </div>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          <button type="button" className="btn btn-primary btn-sm" disabled={practiceLineIdx!==null} onClick={playFull}>
            {playingLineIdx!==null?<Square size={13}/>:<Play size={13}/>}
            {playingLineIdx!==null?'Остановить диалог':'Весь диалог'}
          </button>
          <button type="button" className={'btn btn-sm '+(slow?'btn-primary':'btn-secondary')} aria-label="Медленный темп озвучки диалога"
            aria-pressed={slow} disabled={playingLineIdx!==null||practiceLineIdx!==null} onClick={()=>setSlow(v=>!v)}>{slow?'0.72×':'1.0×'}</button>
          <button type="button" className="btn btn-secondary btn-sm" aria-label={hideEnglish?'Показать английский текст':'Скрыть английский текст'}
            aria-pressed={hideEnglish} onClick={()=>setHideEnglish(v=>!v)}>{hideEnglish?<Eye size={13}/>:<EyeOff size={13}/>} EN</button>
          <button type="button" className="btn btn-secondary btn-sm" aria-label={hideRu?'Показать перевод':'Скрыть перевод'}
            aria-pressed={hideRu} onClick={()=>setHideRu(v=>!v)}>{hideRu?<Eye size={13}/>:<EyeOff size={13}/>} RU</button>
        </div>
      </div>
      <EnglishSpeechStatus accent={accent} compact onStop={()=>cancelPlayback()}/>
      <div className="card-subtle lang-glossary">
        <strong>Ключевые обороты:</strong>
        {currentDialogue.keyPhrases.map(kp=><span key={kp.en} className="badge">{kp.en} — {kp.ru}</span>)}
      </div>
      <div className="lang-dialogue-list">
        {currentDialogue.lines.map((line,index)=>{
          const active=playingLineIdx===index;
          const practicing=practiceLineIdx===index;
          const matched=matches.includes(currentDialogue.id+'_'+index);
          return <div key={currentDialogue.id+'_'+index} style={{display:'flex',justifyContent:line.speaker==='B'?'flex-end':'flex-start',minWidth:0}}>
            <div className="card-subtle lang-dialogue-turn" data-speaker={line.speaker} data-active={active}
              style={{width:'100%',maxWidth:620,display:'grid',gap:8,minWidth:0}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <span className="lang-role">{line.name}{active&&<span key={playback.phase} className="lang-play-mark" style={{marginInlineStart:8}}> · {playback.phase==='loading'?'Загрузка':playback.phase==='playing'?'Звучит':'Переход к следующей'}</span>}</span>
                <div className="lang-control-row" style={{display:'flex',gap:5,flexWrap:'wrap'}}>
                  {matched&&<span className="badge badge-success" title="Распознанные слова совпали; это не оценка произношения">Слова совпали</span>}
                  <button type="button" className="btn btn-ghost btn-sm" disabled={practiceLineIdx!==null}
                    onClick={()=>playSingle(index)} aria-label={'Слушать реплику '+(index+1)}><Volume2 size={14}/> Слушать</button>
                  <button type="button" className={'btn btn-sm '+(practicing?'btn-primary':'btn-secondary')} aria-expanded={practicing}
                    onClick={()=>togglePractice(index)} aria-label={practicing?'Закрыть проверку реплики '+(index+1):'Повторить реплику '+(index+1)}>
                    {practicing?<X size={14}/>:<Mic size={14}/>} {practicing?'Закрыть проверку':'Повторить'}
                  </button>
                </div>
              </div>
              <div key={hideEnglish?'hidden':'visible'} className="lang-reply" lang={hideEnglish?'ru':'en'}>{hideEnglish?'Английский текст скрыт':line.en}</div>
              <div style={{fontSize:13,color:'var(--text-secondary)'}}>{hideRu?'Перевод скрыт':line.ru}</div>
              {practicing&&!suspended&&<PronunciationPractice key={currentDialogue.id+':'+index+':'+accent}
                target={line.en} locale={accent}
                onPlayModel={rate=>{const accepted=speakEnglish(line.en,rate??1,accent,undefined,reason=>onToast?.(reason));if(!accepted)onToast?.('Озвучка недоступна.');}}
                onStopModel={()=>cancelPlayback()} modelPlaying={playback.busy}
                onResult={result=>onPracticeResult(index,result)}
              />}
            </div>
          </div>;
        })}
      </div>
    </div>
  </div>;
}
