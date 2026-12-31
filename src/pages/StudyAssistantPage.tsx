import '../learningTools.css';
import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  FileText,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type {
  AppDataState,
  DefenseQuestion,
  DefenseResult,
  StudyAssistantSectionId,
} from '../types';

const DefensePage = lazy(() =>
  import('./DefensePage').then((m) => ({ default: m.DefensePage })),
);
const NotesPage = lazy(() =>
  import('./NotesPage').then((m) => ({ default: m.NotesPage })),
);
const InterviewPage = lazy(() =>
  import('./InterviewPage').then((m) => ({ default: m.InterviewPage })),
);

const SECTION_KEY = 'spriq_study_assistant_section_v1';

function loadSavedSection(): StudyAssistantSectionId | null {
  try {
    const raw = window.localStorage.getItem(SECTION_KEY);
    if (raw === 'defense' || raw === 'notes' || raw === 'interview') return raw;
  } catch {
    // ignore
  }
  return null;
}

function SectionLoader() {
  return (
    <div
      className="card"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 48,
        color: 'var(--text-secondary)',
      }}
    >
      <Loader2 size={20} className="spin" /> Загрузка раздела…
    </div>
  );
}

interface StudyAssistantPageProps {
  data: AppDataState;
  onCompleteDefense: (res: DefenseResult) => void;
  onToggleHard: (q: DefenseQuestion) => void;
  onNotesActivity: () => void;
  onInterviewComplete: (scorePct: number, trackTitle: string) => void;
  onToast: (msg: string) => void;
  onOpenPro: () => void;
  requestedSection?: StudyAssistantSectionId | null;
  onClearRequestedSection?: () => void;
  resetSignal?: number;
}

export function StudyAssistantPage({
  data,
  onCompleteDefense,
  onToggleHard,
  onNotesActivity,
  onInterviewComplete,
  onToast,
  onOpenPro,
  requestedSection = null,
  onClearRequestedSection,
  resetSignal = 0,
}: StudyAssistantPageProps) {
  const [section, setSection] = useState<StudyAssistantSectionId | null>(() =>
    loadSavedSection(),
  );

  useEffect(() => {
    try {
      if (section === null) window.localStorage.removeItem(SECTION_KEY);
      else window.localStorage.setItem(SECTION_KEY, section);
    } catch {
      // ignore
    }
  }, [section]);

  useEffect(() => {
    if (requestedSection) {
      setSection(requestedSection);
      onClearRequestedSection?.();
    }
  }, [requestedSection, onClearRequestedSection]);

  useEffect(() => {
    if (resetSignal > 0) setSection(null);
  }, [resetSignal]);

  if (!section) {
    return (
      <div className="tools-page assistant-home" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <span className="tools-eyebrow">Учебные инструменты</span>
            <h1 className="page-title">Помощник в учёбе</h1>
            <p className="page-subtitle">
              Инструменты для понимания сложных тем, оформления конспектов, подготовки к защите работ и прохождения собеседований.
            </p>
          </div>
        </div>

        <div className="tools-entry-grid assistant-entry-grid tools-panel-enter"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
            gap: 16,
          }}
        >
          <button
            type="button"
            className="card card-interactive tools-entry-card"
            onClick={() => setSection('defense')}
            style={{
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              padding: '20px 22px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="icon-box icon-box-accent">
                <ShieldCheck size={22} />
              </div>
              {data.hardQuestions.length > 0 && (
                <span className="badge badge-warning mono">{data.hardQuestions.length} сложных</span>
              )}
            </div>
            <div>
              <div style={{ fontSize: 19, fontWeight: 760, marginBottom: 5 }}>Спринт-защита</div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Загрузите отчёт, курсовую или код — получите простое объяснение разделов и тренировку с вопросами комиссии.
              </div>
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
              Открыть <ArrowRight size={14} />
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive tools-entry-card"
            onClick={() => setSection('notes')}
            style={{
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              padding: '20px 22px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div
                className="icon-box"
                style={{
                  background: 'rgba(2,132,199,0.11)',
                  border: '1px solid rgba(2,132,199,0.32)',
                  color: 'var(--accent)',
                }}
              >
                <FileText size={22} />
              </div>
              <span className="badge badge-info mono">Текст · Документы · Фото</span>
            </div>
            <div>
              <div style={{ fontSize: 19, fontWeight: 760, marginBottom: 5 }}>Конспекты</div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Структурируйте текст и документы, фото (при доступном OCR) или расшифровку записи. Создавайте карточки и печатные шпаргалки.
              </div>
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
              Открыть <ArrowRight size={14} />
            </div>
          </button>

          <button
            type="button"
            className="card card-interactive tools-entry-card"
            onClick={() => setSection('interview')}
            style={{
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              padding: '20px 22px',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div
                className="icon-box"
                style={{
                  background: 'rgba(124,58,237,0.11)',
                  border: '1px solid rgba(124,58,237,0.32)',
                  color: 'var(--accent)',
                }}
              >
                <Briefcase size={22} />
              </div>
              <span className="badge mono" style={{ background: 'rgba(124,58,237,0.11)', color: 'var(--accent)', borderColor: 'rgba(124,58,237,0.32)' }}>
                6 отраслей + Live Code
              </span>
            </div>
            <div>
              <div style={{ fontSize: 19, fontWeight: 760, marginBottom: 5 }}>Тренажёр собеседований</div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Тренируйтесь по шести направлениям: выбор, пары, порядок, STAR и задачи с кодом. Получите ориентиры по описанию вакансии.
              </div>
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
              Открыть <ArrowRight size={14} />
            </div>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div key={section} className="tools-page assistant-inner tools-panel-enter">
      <div className="no-print tools-backbar" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setSection(null)}
        >
          <ArrowLeft size={14} /> Помощник в учёбе
        </button>
      </div>

      <Suspense fallback={<SectionLoader />}>
        {section === 'defense' && (
          <DefensePage
            data={data}
            onCompleteDefense={onCompleteDefense}
            onToggleHard={onToggleHard}
            onToast={onToast}
            onOpenPro={onOpenPro}
          />
        )}
        {section === 'notes' && (
          <NotesPage onActivity={onNotesActivity} onToast={onToast} />
        )}
        {section === 'interview' && (
          <InterviewPage
            onComplete={onInterviewComplete}
            onToast={onToast}
          />
        )}
      </Suspense>
    </div>
  );
}
