import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, RotateCcw } from 'lucide-react';
import type { WorldLanguagePack, WorldLangId } from '../../data/languages/types';
import { GenericLanguagePage } from './GenericLanguagePage';
import './languageWorkspace.css';

type OtherId = Exclude<WorldLangId, 'en'>;
const loaders: Record<OtherId, () => Promise<WorldLanguagePack>> = {
  de: () => import('../../data/languages/germanPack').then(m => m.GERMAN_PACK),
  fr: () => import('../../data/languages/frenchPack').then(m => m.FRENCH_PACK),
  es: () => import('../../data/languages/spanishPack').then(m => m.SPANISH_PACK),
  zh: () => import('../../data/languages/chinesePack').then(m => m.CHINESE_PACK),
};
type Props = { review?:boolean; resumeLessonId?:string; onConsumeResume?:()=>void; learnerScope?: string; id: OtherId; onBack: () => void; onLessonSolved: (lessonId: string,xp:number)=>void; onToast?: (msg:string)=>void };
export default function OtherLanguageRoute({learnerScope='guest',review=false,resumeLessonId,onConsumeResume,id,onBack,onLessonSolved,onToast}:Props) {
  const [pack,setPack] = useState<WorldLanguagePack|null>(null);
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    let alive = true;
    loaders[id]().then(p=>{if(alive)setPack(p);}).catch(()=>{if(alive)setFailed(true);});
    return ()=>{alive=false;};
  },[id,retry]);
  if(pack?.meta.id===id)return <GenericLanguagePage review={review} resumeLessonId={resumeLessonId} onConsumeResume={onConsumeResume} key={id} learnerScope={learnerScope} pack={pack} onBack={onBack} onLessonSolved={onLessonSolved} onToast={onToast}/>;
  return <section className="language-workspace"><button type="button" className="btn btn-secondary btn-sm" onClick={onBack} style={{justifySelf:'start'}}><ArrowLeft size={15}/> Все языки</button><div className="card lang-empty" role="status">{failed?<><p>Не удалось загрузить учебный маршрут. Проверьте соединение и повторите попытку.</p><button className="btn btn-primary" type="button" onClick={()=>{setFailed(false);setRetry(v=>v+1);}}><RotateCcw size={16}/> Повторить</button></>:<><Loader2 className="spin" size={22}/> <p>Загружаем учебный маршрут…</p></>}</div></section>;
}
