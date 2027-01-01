import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Code2, GraduationCap, Languages, Loader2 } from 'lucide-react';
import './learningWorkspace.css';
import { LearningPeopleShowcase } from '../components/LearningPeopleShowcase';
import {
  loadLearningSection,
  saveLearningSection,
  type LearningSectionId, type LastLearningSpot,
} from '../services/resumeTracker';

const CodePage = lazy(() => import('./CodePage').then((m) => ({ default: m.CodePage })));
const ExamPage = lazy(() => import('./ExamPage').then((m) => ({ default: m.ExamPage })));
const ForeignLanguagesPage = lazy(() =>
  import('./ForeignLanguagesPage').then((m) => ({ default: m.ForeignLanguagesPage })),
);

interface LearningPageProps {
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
    loadLearningSection(),
  );

  useEffect(() => {
    if (requestedSection) {
      setSection(requestedSection);
      saveLearningSection(requestedSection);
      onClearRequestedSection?.();
    }
  }, [requestedSection, onClearRequestedSection]);

  useEffect(() => {
    if (!resetSignal) return;
    setSection(null);
    saveLearningSection(null);
  }, [resetSignal]);

  useEffect(() => {
    if (!section) {
      document.documentElement.setAttribute('data-no-scroll', '1');
    } else {
      document.documentElement.removeAttribute('data-no-scroll');
    }
    return () => {
      document.documentElement.removeAttribute('data-no-scroll');
    };
  }, [section]);

  function openSection(next: LearningSectionId | null) {
    setSection(next);
    saveLearningSection(next);
  }

  const allSolvedCode = [...codeSolvedIds, ...csSolvedIds];

  if (!section) {
    const tracks = [
      { id: 'ege' as const, title: 'ЕГЭ', eyebrow: '10–11 класс', count: '12 предметов', icon: GraduationCap,
        desc: 'Теория по темам, разобранные примеры и авторские тренировочные задания.', progress: egeSolved > 0 ? `Проверено ответов: ${egeSolved}` : '' },
      { id: 'oge' as const, title: 'ОГЭ', eyebrow: '9 класс', count: '10 предметов', icon: BookOpen,
        desc: 'Подготовка от основных понятий до самостоятельной практики и разбора ошибок.', progress: ogeSolved > 0 ? `Проверено ответов: ${ogeSolved}` : '' },
      { id: 'code' as const, title: 'Программирование', eyebrow: 'Карьера и проекты', count: '7 языков', icon: Code2,
        desc: 'Изучайте теорию и собирайте свой работающий проект.', progress: allSolvedCode.length > 0 ? `Освоено глав: ${allSolvedCode.length}` : '' },
      { id: 'languages' as const, title: 'Языки', eyebrow: 'Иностранные языки', count: '5 языков', icon: Languages,
        desc: 'Тренируйте словарь, произношение и разговорную речь.', progress: '' },
    ];
    return (
      <div className="learning-hub learning-workspace">
        <header className="learning-hub-heading"><h1 className="page-title">Обучение</h1>
          <p className="page-subtitle">Какой навык хотите развить?</p>
        </header>
        <div className="learning-track-grid grid-2">
          {tracks.map(({ id, title, eyebrow, count, icon: Icon, desc, progress }) => (
            <button type="button" className="card card-interactive learning-track" data-track={id} key={id} onClick={() => openSection(id)}>
              <div className="learning-track-top"><div className="learning-track-icon"><Icon size={25} strokeWidth={1.8}/></div><span className="badge tabular">{count}</span></div>
              <div className="learning-track-copy"><span className="learning-kicker">{eyebrow}</span><strong>{title}</strong><p>{desc}</p></div>
              <div className="learning-track-foot"><span>{progress}</span><span className="learning-track-cta"><ArrowRight size={17} aria-hidden="true"/></span></div>
            </button>
          ))}
        </div>
        <div className="learning-showcase"><LearningPeopleShowcase /></div>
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
          <CodePage key={learnerScope} solvedIds={allSolvedCode} onSolve={onCodeSolve} learnerScope={learnerScope} />
        )}

        {section === 'languages' && (
          <ForeignLanguagesPage learnerScope={learnerScope} resume={languageResume} onConsumeResume={onConsumeLanguageResume}
            onLessonSolved={onForeignLangSolved}
            onToast={onToast}
          />
        )}
      </Suspense>
    </div>
  );
}
