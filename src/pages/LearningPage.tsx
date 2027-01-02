import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Clock3, Loader2 } from 'lucide-react';
import './learningWorkspace.css';
import { LearningTrackArtwork } from '../components/LearningTrackArtwork';
import {
  getLastLearningSpot,
  loadLearningSection,
  saveLearningSection,
  type LearningSectionId, type LastLearningSpot,
} from '../services/resumeTracker';

const DigitalSkillsPage = lazy(() => import('./DigitalSkillsPage').then(m=>({default:m.DigitalSkillsPage})));
const CodePage = lazy(() => import('./CodePage').then((m) => ({ default: m.CodePage })));
const ExamPage = lazy(() => import('./ExamPage').then((m) => ({ default: m.ExamPage })));
const ForeignLanguagesPage = lazy(() =>
  import('./ForeignLanguagesPage').then((m) => ({ default: m.ForeignLanguagesPage })),
);

import type { InterviewCourseTarget } from '../services/interviewRoadmap';
import type { CoursePosition } from '../services/interviewCourseNavigation';

interface LearningPageProps {
  recommendation?: Extract<InterviewCourseTarget, {kind:'learning'}>;
  onConsumeRecommendation?: () => void;
  onOpenInterview?: (position: CoursePosition) => void;
  returnToCode?: CoursePosition;
  onCodeReturnConsumed?: () => void;
  egeSolved: number;
  egeCorrect: number;
  ogeSolved: number;
  ogeCorrect: number;
  codeSolvedIds: string[];
  learnerScope?: string;
  languageResume?:LastLearningSpot['language'];
  onConsumeLanguageResume?:()=>void;
  csSolvedIds: string[];
  onEgeAnswer: (correct: boolean) => void;
  onOgeAnswer: (correct: boolean) => void;
  onCodeSolve: (taskId: string) => void;
  onForeignLangSolved: (lessonId: string, xp: number) => void;
  onToast?: (msg: string) => void;
  requestedSection?: LearningSectionId | null;
  onClearRequestedSection?: () => void;
  resetSignal?: number;
}

function SectionLoader() {
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 48, color: 'var(--text-secondary)' }}>
      <Loader2 size={20} className="spin" /> Загрузка модуля…
    </div>
  );
}

export function LearningPage({
  egeSolved,
  egeCorrect,
  ogeSolved,
  ogeCorrect,
  codeSolvedIds,
  onOpenInterview, returnToCode, onCodeReturnConsumed, recommendation, onConsumeRecommendation,
  learnerScope = 'guest',languageResume,onConsumeLanguageResume,
  csSolvedIds,
  onEgeAnswer,
  onOgeAnswer,
  onCodeSolve,
  onForeignLangSolved,
  onToast,
  requestedSection,
  onClearRequestedSection,
  resetSignal = 0,
}: LearningPageProps) {
  const [section, setSection] = useState<LearningSectionId | null>(() =>
    requestedSection ?? loadLearningSection(),
  );

  const [hubLanguageResume, setHubLanguageResume] = useState<LastLearningSpot['language']>();

  useEffect(() => {
    if (requestedSection) {
      setHubLanguageResume(undefined);
      setSection(requestedSection);
      saveLearningSection(requestedSection);
      onClearRequestedSection?.();
    }
  }, [requestedSection, onClearRequestedSection]);

  useEffect(() => {
    if (!resetSignal) return;
    setHubLanguageResume(undefined);
    setSection(null);
    saveLearningSection(null);
  }, [resetSignal]);

  function openSection(next: LearningSectionId | null) {
    setSection(next);
    saveLearningSection(next);
  }

  const allSolvedCode = [...codeSolvedIds, ...csSolvedIds];

  if (!section) {
    const spot = getLastLearningSpot(learnerScope);
    const previous = spot?.route === 'learning' ? spot : null;
    const tracks = [
      { id: 'ege' as const, title: 'ЕГЭ', eyebrow: '10–11 класс', count: '',
        desc: 'Теория, задания по номерам и полные пробные варианты.', progress: egeSolved > 0 ? `Ответов проверено: ${egeSolved}` : '' },
      { id: 'oge' as const, title: 'ОГЭ', eyebrow: '9 класс', count: '',
        desc: 'Тренировка по темам и варианты целиком.', progress: ogeSolved > 0 ? `Ответов проверено: ${ogeSolved}` : '' },
      { id: 'code' as const, title: 'Программирование', eyebrow: 'Карьера и проекты', count: '7 языков',
        desc: 'От первой строки кода до своего рабочего проекта.', progress: allSolvedCode.length > 0 ? `Освоено тем: ${new Set(allSolvedCode).size}` : '' },
      { id: 'languages' as const, title: 'Языки', eyebrow: 'Иностранные языки', count: '5 языков',
        desc: 'Словарь, произношение и разговорная речь.', progress: '' },
      { id: 'digital' as const, title: 'Цифровые навыки', eyebrow: 'Прикладная мастерская', count: '2 маршрута',
        desc: 'Таблицы, анализ данных и проверка ответов ИИ.', progress: '' },
    ];
    return (
      <div className="learning-hub learning-workspace">
        <header className="learning-hub-heading"><h1 className="page-title">Обучение</h1>
          <p className="page-subtitle">Какой навык хотите развить?</p>
        </header>
        {previous?.learningSection && <button className="learning-hub-resume" type="button" onClick={()=>{
          setHubLanguageResume(previous.language); openSection(previous.learningSection!);
        }}>
          <span className="learning-resume-icon"><Clock3 size={20} aria-hidden="true"/></span>
          <span className="learning-resume-copy"><small>Продолжить обучение</small><strong>{previous.label}</strong><span>{previous.subtitle}</span></span>
          <span className="learning-resume-arrow"><ArrowRight size={20} aria-hidden="true"/></span>
        </button>}
        <div className="learning-track-grid grid-2">
          {tracks.map(({ id, title, eyebrow, count, desc, progress }) => (
            <button type="button" className="card card-interactive learning-track" data-track={id} key={id}
              onClick={() => {setHubLanguageResume(undefined); openSection(id);}}>
              <span className="learning-track-top"><LearningTrackArtwork track={id}/></span>
              <span className="learning-track-copy"><span className="learning-kicker">{eyebrow}</span><strong>{title}</strong><span className="learning-track-description">{desc}</span>
                {(count||progress)&&<span className="learning-track-meta">{count&&<span>{count}</span>}{progress && <span className="learning-track-state">{progress}</span>}</span>}
              </span>
              <span className="learning-track-cta"><ArrowRight size={19} aria-hidden="true"/></span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="learning-section">
      <div className="learning-back">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => openSection(null)}
        >
          <ArrowLeft size={14} /> Все разделы обучения
        </button>
      </div>

      <Suspense fallback={<SectionLoader />}>
        {section === 'ege' && (
          <ExamPage
            exam="ege" learnerScope={learnerScope}
            totalSolved={egeSolved}
            totalCorrect={egeCorrect}
            onAnswer={onEgeAnswer}
          />
        )}

        {section === 'oge' && (
          <ExamPage
            exam="oge" learnerScope={learnerScope}
            totalSolved={ogeSolved}
            totalCorrect={ogeCorrect}
            onAnswer={onOgeAnswer}
          />
        )}

        {section === 'code' && (
          <CodePage key={learnerScope} solvedIds={allSolvedCode} onSolve={onCodeSolve} learnerScope={learnerScope}
            recommendation={recommendation?.section === 'code' ? recommendation : undefined}
            onConsumeRecommendation={onConsumeRecommendation} onOpenInterview={onOpenInterview} returnToCode={returnToCode} onCodeReturnConsumed={onCodeReturnConsumed} />
        )}

        {section === 'digital' && <DigitalSkillsPage key={learnerScope} scope={learnerScope} initialCourse={recommendation?.section === 'digital' ? recommendation.digitalCourse : undefined} onConsumeInitialCourse={onConsumeRecommendation}/>}
        {section === 'languages' && (
          <ForeignLanguagesPage learnerScope={learnerScope} resume={languageResume ?? hubLanguageResume} onConsumeResume={()=>{setHubLanguageResume(undefined);onConsumeLanguageResume?.();}}
            onLessonSolved={onForeignLangSolved}
            onToast={onToast}
          />
        )}
      </Suspense>
    </div>
  );
}
