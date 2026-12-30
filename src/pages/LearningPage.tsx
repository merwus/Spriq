import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Code2, GraduationCap, Languages, Loader2 } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs';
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
    return (
      <div>
        <Breadcrumbs items={[{ label: 'Обучение' }]} />
        <div className="page-header" style={{ marginBottom: 10 }}>
          <div>
            <h1 className="page-title" style={{ fontSize: 24 }}>Обучение</h1>
            <p className="page-subtitle" style={{ fontSize: 13.5, marginTop: 4 }}>
              Единый учебный центр: подготовка к ЕГЭ и ОГЭ, программирование от фундамента до
              системного дизайна и интерактивные курсы иностранных языков.
            </p>
          </div>
        </div>

        <LearningPeopleShowcase />

        <div className="grid-2" style={{ gap: 12 }}>
          <button
            type="button"
            className="card card-interactive"
            onClick={() => openSection('ege')}
            style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="icon-box icon-box-accent">
                <GraduationCap size={22} />
              </div>
              <span className="badge mono">12 предметов</span>
            </div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>ЕГЭ</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              По 100 полных вариантов на каждый предмет (ФИПИ, Кабанов, Школково, NeoFamily,
              Яндекс Учебник) и проверка по критериям.
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive"
            onClick={() => openSection('oge')}
            style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="icon-box icon-box-accent">
                <GraduationCap size={22} />
              </div>
              <span className="badge mono">10 предметов</span>
            </div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>ОГЭ</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Полные варианты 9 класса с фильтрацией по источникам, новизне и разбором каждого
              задания.
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive"
            onClick={() => openSection('code')}
            style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="icon-box icon-box-accent">
                <Code2 size={22} />
              </div>
              <span className="badge badge-accent mono">{TOTAL_PROG_TOPICS} тем + CS</span>
            </div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>Программирование</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              7 языков с целевыми пет-проектами, дерево дополнений, алгоритмы, ООП/SOLID, паттерны
              и системный дизайн.
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive"
            onClick={() => openSection('languages')}
            style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="icon-box icon-box-accent">
                <Languages size={22} />
              </div>
              <span className="badge badge-accent mono">A0 → C2</span>
            </div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>Языки</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Английский язык с нуля до совершенства: короткие интерактивные уроки, озвучка US/UK,
              словарь, тест уровня и разбор грамматики.
            </div>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: 'Обучение', onClick: () => openSection(null) },
          {
            label:
              section === 'ege'
                ? 'ЕГЭ'
                : section === 'oge'
                  ? 'ОГЭ'
                  : section === 'languages'
                    ? 'Языки'
                    : 'Программирование',
          },
        ]}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 14,
        }}
      >
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => openSection(null)}
        >
          <ArrowLeft size={14} /> Все разделы обучения
        </button>

        <div className="segmented">
          <button
            type="button"
            className={`segmented-btn ${section === 'ege' ? 'active' : ''}`}
            onClick={() => openSection('ege')}
          >
            ЕГЭ
          </button>
          <button
            type="button"
            className={`segmented-btn ${section === 'oge' ? 'active' : ''}`}
            onClick={() => openSection('oge')}
          >
            ОГЭ
          </button>
          <button
            type="button"
            className={`segmented-btn ${section === 'code' ? 'active' : ''}`}
            onClick={() => openSection('code')}
          >
            Программирование
          </button>
          <button
            type="button"
            className={`segmented-btn ${section === 'languages' ? 'active' : ''}`}
            onClick={() => openSection('languages')}
          >
            Языки
          </button>
        </div>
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
          <CodePage solvedIds={allSolvedCode} onSolve={onCodeSolve} />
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
