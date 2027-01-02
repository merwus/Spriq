import {useState} from 'react';
import {answerPilot,fipiPacket,getPilot,names,pilotLanguages,type ExamLanguage,type ExamLevel} from '../../data/examLanguagePilots';
export function ExamLanguagePilots({exam}:{exam:ExamLevel}){
 const [lang,setLang]=useState<ExamLanguage>('de'),[attempt,setAttempt]=useState<string[]>(['','','','']),[show,setShow]=useState(false);
 const pilot=getPilot(exam,lang);if(!pilot)return null;
 function choose(v:ExamLanguage){setLang(v);setAttempt(['','','','']);setShow(false);}
 function edit(i:number,v:string){setShow(false);setAttempt(a=>a.map((x,j)=>i===j?v:x));}
 return <details className="card exam-resources" data-testid="exam-language-pilot"><summary>Короткие вводные практикумы по языкам</summary>
 <p>Короткая авторская разминка на чтение и письмо. Полные варианты SPRIQ доступны по выбранному языку в каталоге выше. Официальный формат — в комплекте ФИПИ.</p>
 <label className="exam-field">Язык практикума<select className="select" value={lang} onChange={e=>choose(e.target.value as ExamLanguage)}>{pilotLanguages(exam).map(l=><option key={l} value={l}>{names[l]}</option>)}</select></label>
 <p><a href={fipiPacket(exam,lang)!} target="_blank" rel="noreferrer">ФИПИ: {names[lang]} язык, {exam==='ege'?'ЕГЭ':'ОГЭ'} 2027 · ZIP</a></p>
 <p lang={lang} className="card-subtle">{pilot.passage}</p>
 {pilot.checks.map(([q,answer,aliases],i)=><label className="exam-field" key={q}>{q}<input className="input" value={attempt[i]} maxLength={300} onChange={e=>edit(i,e.target.value)}/>{show&&<span>{answerPilot(attempt[i],answer,aliases)?'Верно.':'Сверьте с текстом: '+answer+'.'}</span>}</label>)}
 <label className="exam-field">{pilot.write}<textarea className="input" lang={lang} maxLength={3000} value={attempt[3]} onChange={e=>edit(3,e.target.value)}/></label>
 <button type="button" className="btn btn-secondary btn-sm" onClick={()=>setShow(true)}>Проверить практикум</button>
 {show&&<div role="status" className="card-subtle"><p>По ключу: {pilot.checks.filter(([,a,alts],i)=>answerPilot(attempt[i],a,alts)).length} из 3. Письмо не оценивается по совпадению слов.</p><p>Пример для самопроверки: {pilot.model}</p></div>}
 </details>;
}
