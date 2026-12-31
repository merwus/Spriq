import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Code2, GraduationCap, Languages, Loader2, Target } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs';
import './learningWorkspace.css';
import { LearningPeopleShowcase } from '../components/LearningPeopleShowcase';
import { TOTAL_PROG_TOPICS } from '../data/programmingCurriculum';
import {
  loadLearningSection,
  saveLearningSection,
  type LearningSectionId,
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
  learnerScope = 'guest',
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
        desc: 'Теория по темам, разобранные примеры и авторские тренировочные задания.', progress: egeSolved > 0 ? `Проверено ответов: ${egeSolved}` : 'Начните со своего предмета' },
      { id: 'oge' as const, title: 'ОГЭ', eyebrow: '5–9 класс', count: '10 предметов', icon: BookOpen,
        desc: 'Подготовка от основных понятий до самостоятельной практики и разбора ошибок.', progress: ogeSolved > 0 ? `Проверено ответов: ${ogeSolved}` : 'Начните со своего предмета' },
      { id: 'code' as const, title: 'Программирование', eyebrow: 'Карьера и проекты', count: `${TOTAL_PROG_TOPICS} тем + CS`, icon: Code2,
        desc: 'Семь языков, алгоритмы, системный дизайн и реальные учебные проекты.', progress: allSolvedCode.length > 0 ? `Освоено глав: ${allSolvedCode.length}` : 'Выберите язык или инженерную тему' },
      { id: 'languages' as const, title: 'Языки', eyebrow: 'От основ к свободной речи', count: 'A0 → C2', icon: Languages,
        desc: 'Пять языков: лексика, грамматика, чтение, аудирование и практика общения.', progress: 'Выберите язык и уровень' },
    ];
    return (
      <div className="learning-hub learning-workspace">
        <Breadcrumbs items={[{ label: 'Обучение' }]} />
        <header className="learning-hero">
          <div className="learning-hero-copy">
            <span className="learning-kicker">УЧЕБНЫЙ ЦЕНТР</span>
            <h1 className="page-title">Обучение</h1>
            <p className="page-subtitle">Выберите направление и двигайтесь в своём темпе: изучайте, применяйте, повторяйте.</p>
            <div className="learning-hero-points" aria-label="Как устроено обучение">
              <span><BookOpen size={16}/> Теория</span><span><Target size={16}/> Практика</span><span><CheckCircle2 size={16}/> Прогресс</span>
            </div>
          </div>
          <div className="learning-hero-mark" aria-hidden="true"><BookOpen size={55} strokeWidth={1.3}/><span>4</span><small>направления</small></div>
        </header>
        <div className="learning-section-head"><h2 className="section-title">Выберите раздел</h2><span className="learning-muted">Ваши цели, ваш темп</span></div>
        <div className="learning-track-grid grid-2">
          {tracks.map(({ id, title, eyebrow, count, icon: Icon, desc, progress }) => (
            <button type="button" className="card card-interactive learning-track" data-track={id} key={id} onClick={() => openSection(id)}>
              <div className="learning-track-top"><div className="learning-track-icon"><Icon size={25} strokeWidth={1.8}/></div><span className="badge tabular">{count}</span></div>
              <div className="learning-track-copy"><span className="learning-kicker">{eyebrow}</span><strong>{title}</strong><p>{desc}</p></div>
              <div className="learning-track-foot"><span>{progress}</span><span className="learning-track-cta">Открыть <ArrowRight size={17}/></span></div>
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
            exam="ege"
            totalSolved={egeSolved}
            totalCorrect={egeCorrect}
            onAnswer={onEgeAnswer}
          />
        )}

        {section === 'oge' && (
          <ExamPage
            exam="oge"
            totalSolved={ogeSolved}
            totalCorrect={ogeCorrect}
            onAnswer={onOgeAnswer}
          />
        )}

        {section === 'code' && (
          <CodePage key={learnerScope} solvedIds={allSolvedCode} onSolve={onCodeSolve} learnerScope={learnerScope} />
        )}

        {section === 'languages' && (
          <ForeignLanguagesPage
            onLessonSolved={onForeignLangSolved}
            onToast={onToast}
          />
        )}
      </Suspense>
    </div>
  );
}
