import {useMemo,useState} from 'react';
import {ArrowLeft,ArrowRight,ChartNoAxesColumn,CheckCircle2} from 'lucide-react';
import {getVariantSummaries,type ExamKind,type VariantSummary} from '../../data/examCatalog';
import {dayKey,observations,recordPractice,skillRows,type Attempt,type SkillRow,type StudyPlan} from '../../services/adaptiveExam';
import {choosePractice,legacyExposure,type PracticeItem} from '../../services/adaptivePractice';
import {scoreAnswer} from '../exams/examAttempt';
import {ExamMaterials,ExamResponse} from '../exams/ExamMaterials';
import {RequestReview} from '../teacher/RequestReview';
import {ContextTutor} from '../learning/ContextTutor';
import {useLearningState} from './useLearningState';
import type {ExamDestination} from './PlanCard';
import './adaptive.css';
const fmt=(n:number)=>new Date(n).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const dateLabel=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
const statusLabel={correct:'Верно',incorrect:'Не совпало с ключом',partial:'Частично верно',manual:'Нужна проверка',empty:'Без ответа'};
function Totals(a:Attempt){return a.items.reduce((z,x)=>({points:z.points+x.points,pending:z.pending+x.pending,answers:z.answers+(x.status==='empty'?0:1)}),{points:0,pending:a.sharedPending,answers:0});}
export function Passport({variant,number}:{variant:VariantSummary;number?:number}){
 const ref=variant.id+(number?'_t'+number:''),title='Проверить задание SPRIQ: '+ref;
 const report='https://github.com/merwus/Spriq/issues/new?'+new URLSearchParams({title,body:'Учебный материал: '+ref+'\nЧто следует проверить:\n'}).toString();
 return <details className="adaptive-passport exam-disclosure"><summary>Паспорт материала</summary><p>Авторская практика SPRIQ · структура {variant.year} · вариант {variant.number}{number?' · задание '+number:''}. Не официальный КИМ. Код: <code>{ref}</code>.</p>
 <div className="exam-actions"><a href={variant.sourceUrl} target="_blank" rel="noreferrer">Документы ФИПИ</a><a href={report} target="_blank" rel="noreferrer">Сообщить об ошибке (GitHub)</a></div><small>Публичная форма откроется без вашего ответа и личных данных. Не добавляйте их в сообщение.</small></details>;
}
function History({items}:{items:Attempt[]}){
 const last=items.slice(-8);
 return <details className="adaptive-history"><summary>История пробников · {items.length}</summary>
 {!items.length?<p>После сдачи пробного здесь сохраняется отдельная запись. Новая попытка не заменит прежний результат.</p>:<>
 {last.length>1&&<div><small>Последние {last.length} работ: подтверждённые баллы относительно максимума варианта</small><ol className="adaptive-trend" aria-label="Динамика баллов по ключам">{last.map((a,i)=>{const s=Totals(a);return <li key={a.id} aria-label={fmt(a.ended)+': '+s.points+' из '+a.possible}><i style={{height:Math.max(1,Math.round(34*s.points/Math.max(1,a.possible)))}}/><span>{i+1}</span></li>})}</ol></div>}
 {[...items].reverse().map(a=>{const s=Totals(a);return <details key={a.id}><summary>{fmt(a.ended)} · вариант {a.paper} · {s.points} б. подтверждено</summary><p>Заполнено {s.answers} из {a.items.length}. Диапазон по этой работе: {s.points}{s.pending?'–'+Math.min(a.possible,s.points+s.pending):''} из {a.possible}. {s.pending?'До '+s.pending+' б. требуют ручной проверки.':'Непроверенных баллов нет.'} Это не прогноз результата на экзамене.</p>
 <dl>{a.items.map(e=><div key={e.task} style={{display:'contents'}}><dt>№ {e.number} · {e.skill.label}</dt><dd>{statusLabel[e.status]} · {e.points} б.</dd></div>)}</dl>
 <details><summary>Мои сданные ответы</summary>{a.items.filter(e=>e.input).map(e=><p key={e.task} className="exam-pre"><b>№ {e.number}:</b> {e.input}</p>)}{s.answers===0&&<p>Ответов нет.</p>}</details></details>})}</>}</details>;
}
function SkillList({rows,onReview}:{rows:SkillRow[];onReview:(id:string)=>void}){
 const today=dayKey(new Date());
 return <div className="adaptive-history">{rows.map(r=><div className="adaptive-skill" key={r.tag.id}><strong>{r.tag.label}</strong><progress className="adaptive-skill-meter" max={r.correct+r.errors} value={r.correct} aria-label={'Доля точных ответов: '+r.tag.label} aria-valuetext={r.correct+' из '+(r.correct+r.errors)+' ответов по ключу'}/><small>По ключу: {r.correct} верно · {r.errors} с ошибкой. {r.transfer?'Есть самостоятельное решение в другой форме после перерыва.':r.errors?'Перенос навыка на другую форму пока не подтверждён.':'Это наблюдение, не оценка освоения.'}</small>
 {r.due&&<div className="adaptive-actions"><span className="badge">{r.due<=today?'К повторению':'Повтор '+dateLabel(r.due)}</span><button className="btn btn-secondary btn-sm" onClick={()=>onReview(r.tag.id)}>Отработать навык</button></div>}</div>)}</div>;
}
function PracticeSession({scope,items,view,skill,onDone,onAnswer,plan}:{scope:string;items:PracticeItem[];view:ExamDestination['view'];skill:SkillRow|null;onDone:()=>void;onAnswer:(b:boolean)=>void;plan:StudyPlan|null}){
 const [index,setIndex]=useState(0),[input,setInput]=useState(''),[checked,setChecked]=useState(false),[error,setError]=useState(''),[assist,setAssist]=useState(false),[sessionCorrect,setSessionCorrect]=useState(0);
 const current=items[index];if(!current)return <article className="card adaptive-card"><span className="learning-kicker">ПРАКТИКА</span><h2>{items.length?'Подборка завершена':'Нет новой задачи с ключом'}</h2><p>{items.length?'Проверено '+items.length+' · верно '+sessionCorrect+'. Ваши ответы сохранены отдельно от пробников.':view==='review'?'Все доступные вариации этого навыка уже были открыты. Задание с похожим номером не заменяет проверку по той же теме.':'Для этой подборки нет новых автоматически проверяемых задач. Развёрнутые ответы можно написать в пробнике и передать преподавателю.'}</p><button className="btn btn-primary" onClick={onDone}>Мои результаты</button></article>;
 const {task,variant,tag}=current;const s=scoreAnswer(task,input),same=skill?.families.has(tag.family),isReview=view==='review';
 const verify=()=>{if(!input.trim()||checked)return;try{if(!recordPractice(scope,variant,task,input,isReview?'review':'diagnosis',tag))throw Error();}catch{setError('Ответ не сохранён. Освободите место и повторите проверку, не закрывая страницу.');return;}
 setError('');setChecked(true);if(s.status==='correct')setSessionCorrect(x=>x+1);if(task.correctAnswer&&!s.pending&&s.status!=='partial')onAnswer(s.status==='correct');};
 const next=()=>{setIndex(i=>i+1);setInput('');setChecked(false);setAssist(false);setError('');};
 return <article className="card adaptive-card" aria-label="Персональная практика"><span className="learning-kicker">{isReview?'РАБОТА НАД ОШИБКОЙ':'ДИАГНОСТИКА'} · {index+1} ИЗ {items.length}</span><h2>{tag.label}</h2>{isReview&&<p>{same?'Свежие данные знакомого шаблона. Это тренировка, а не независимое подтверждение.':'Другая форма задачи на тот же навык. Ответьте самостоятельно.'}</p>}
 <div className="exam-pre">{task.prompt}</div><ExamMaterials task={task} review={checked}/><ExamResponse task={task} input={input} setInput={setInput} disabled={checked}/>
 {!checked?<button className="btn btn-primary" disabled={!input.trim()} onClick={verify}>{task.correctAnswer?'Проверить мой ответ':'Сверить с критериями'}</button>:<><div className="card-subtle exam-worked" role="status"><strong>{statusLabel[s.status]}{s.status==='correct'&&<CheckCircle2 size={16}/>}</strong>{task.correctAnswer?<p>Ключ: {task.correctAnswer}</p>:<p>Сравните ответ с ориентиром ниже. Самопроверка не даёт экзаменационных баллов.</p>}<p className="exam-pre">{task.solutionText}</p>{isReview&&<small>Очередь обновлена по ответу. Интервалы: {(plan?.intervals??[1,3,7]).join(' / ')} дн.</small>}</div>
 <ContextTutor key={task.id} identity={task.id} title={tag.label} prompt={task.prompt} hints={['Сравните требуемый формат и свой ответ.',task.solutionText]} learnerInput={input} feedback={task.solutionText} onHelp={()=>setAssist(true)} onSimilar={isReview&&index+1<items.length?next:undefined}/>
 {!task.correctAnswer&&<RequestReview accountId={/^account:[1-9]\d*$/.test(scope)?Number(scope.slice(8)):null} title={tag.label} workKey={'adaptive:'+task.id} answer={input} prompt={task.prompt} rubric={[task.manualReason||'Проверить полноту решения.',task.solutionText]}/>}
 {assist&&<small>Подсказка открыта после проверки; оценка уже данного ответа не меняется.</small>}
 <button className="btn btn-primary" onClick={next}>{index+1===items.length?'Завершить подборку':'Следующее задание'} <ArrowRight size={15}/></button></>}
 {error&&<p role="alert">{error}</p>}</article>;
}
export function ExamInsights({scope,exam,subject,view,skillId,onNavigate,onClose,onAnswer}:{scope:string;exam:ExamKind;subject:string;view:ExamDestination['view'];skillId?:string;onNavigate:(v:ExamDestination['view'],skill?:string)=>void;onClose:()=>void;onAnswer:(b:boolean)=>void}){
 const state=useLearningState(scope);
 const plan=state.plan?.exam===exam&&state.plan.subject===subject?state.plan:null; const attempts=state.attempts.filter(a=>a.exam===exam&&a.subject===subject),obs=observations(state,exam,subject),rows=skillRows(obs,plan?.intervals),focus=rows.find(r=>r.tag.id===skillId)??null;
 const freshKey=[scope,exam,subject,view,skillId].join('|');
 // Freeze unseen tasks when entering a session, not on every keystroke or evidence write.
 const session=useMemo(()=>{if(view==='overview'||view==='review'&&!focus)return [];const seen=legacyExposure(scope,exam,getVariantSummaries(exam,subject));const candidates=choosePractice(exam,subject,obs,focus,seen);return candidates.length||focus?candidates:choosePractice(exam,subject,obs,null,seen,Date.now(),true);},[freshKey]);
 const due=rows.filter(r=>r.due&&r.due<=dayKey(new Date())),recent=attempts.at(-1),summary=recent&&Totals(recent);
 return <section className="adaptive-card"><div className="adaptive-actions"><button className="btn btn-secondary btn-sm" onClick={view==='overview'?onClose:()=>onNavigate('overview')}><ArrowLeft size={14}/>{view==='overview'?'К предмету':'К готовности'}</button></div>
 {view!=='overview'?<PracticeSession key={freshKey} scope={scope} items={session} view={view} skill={focus} onDone={()=>onNavigate('overview')} onAnswer={onAnswer} plan={plan}/>:<article className="card adaptive-card"><span className="learning-kicker"><ChartNoAxesColumn size={15}/> Готовность к экзамену</span><h2>{due.length?'Что повторить':'Мои результаты'}</h2><p>{due.length?due[0].tag.label:summary?'Последний пробник: '+summary.points+' б. подтверждено по ключам'+(summary.pending?', до '+summary.pending+' б. ожидают ручной проверки.':'.'):'Здесь появятся результаты пробников и упражнений. Просмотры страниц не засчитываются как освоение.'}</p>
 <div className="adaptive-actions">{due.length>0?<button className="btn btn-primary" onClick={()=>onNavigate('review',due[0].tag.id)}>Исправить слабую тему <ArrowRight size={16}/></button>:<button className="btn btn-primary" onClick={()=>onNavigate('diagnosis')}>Короткая диагностика <ArrowRight size={16}/></button>}</div>
 <History items={attempts}/><details><summary>Мои ошибки и навыки · {rows.length}</summary>{rows.length?<SkillList rows={rows} onReview={id=>onNavigate('review',id)}/>:<p>Пока нет проверенных по ключам ответов. Развёрнутые ответы учитываются отдельно.</p>}</details>{rows.some(r=>!r.tag.curated)&&<small>Вне пилота по информатике повтор подбирается консервативно: по точному названию темы и позиции, без заявления о независимом освоении.</small>}</article>}</section>;
}
