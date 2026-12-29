import { useEffect, useState } from 'react';
import { ArrowLeft, Code2, GraduationCap } from 'lucide-react';
import { TOTAL_PROG_TOPICS } from '../data/programmingCurriculum';
import {
  loadLearningSection,
  saveLearningSection,
  type LearningSectionId,
} from '../services/resumeTracker';
import { CodePage } from './CodePage';
import { ExamPage } from './ExamPage';

interface LearningPageProps {
  egeSolved: number;
  egeCorrect: number;
  codeSolvedIds: string[];
  onEgeAnswer: (correct: boolean) => void;
  onCodeSolve: (taskId: string) => void;
  requestedSection?: LearningSectionId | null;
  onClearRequestedSection?: () => void;
}

export function LearningPage({
  egeSolved,
  egeCorrect,
  codeSolvedIds,
  onEgeAnswer,
  onCodeSolve,
  requestedSection,
  onClearRequestedSection,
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

  function openSection(next: LearningSectionId | null) {
    setSection(next);
    saveLearningSection(next);
  }

  if (!section) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">Обучение</h1>
            <p className="page-subtitle">
              Единый учебный центр: подготовка к ЕГЭ и ОГЭ с полными вариантами и курсы
              программирования от фундамента до системного дизайна.
            </p>
          </div>
        </div>

        <div className="grid-3" style={{ gap: 16 }}>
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
        </div>
      </div>
    );
  }

  return (
    <div>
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
        </div>
      </div>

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
          totalSolved={egeSolved}
          totalCorrect={egeCorrect}
          onAnswer={onEgeAnswer}
        />
      )}

      {section === 'code' && (
        <CodePage solvedIds={codeSolvedIds} onSolve={onCodeSolve} />
      )}
    </div>
  );
}
