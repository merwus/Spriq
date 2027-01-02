import '../learningTools.css';
import './assistantWorkspace.css';
import type { InterviewCourseTarget } from '../services/interviewRoadmap';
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
  learnerScope?:string;
  data: AppDataState;
  onCompleteDefense: (res: DefenseResult) => void;
  onToggleHard: (q: DefenseQuestion) => void;
  onNotesActivity: () => void;
  initialSpecialization?: string | null;
  onConsumeSpecialization?: () => void;
  courseTitle?: string;
  onOpenRecommendedCourse?: (target: InterviewCourseTarget) => void;
  onReturnToCourse?: () => void;
  onInterviewComplete: (scorePct: number | null, trackTitle: string) => void;
  onToast: (msg: string) => void;
  onOpenPro: () => void;
  requestedSection?: StudyAssistantSectionId | null;
  onClearRequestedSection?: () => void;
  resetSignal?: number;
  initialNotesTab?:'notes'|'cards'|'print';
}

export function StudyAssistantPage({
  learnerScope='guest',
  data,
  onCompleteDefense,
  onToggleHard,
  onNotesActivity,
  onInterviewComplete, initialSpecialization, onConsumeSpecialization,
  courseTitle, onReturnToCourse, onOpenRecommendedCourse,
  onToast,
  onOpenPro,
  requestedSection = null,
  onClearRequestedSection,
  resetSignal = 0,
  initialNotesTab,
}: StudyAssistantPageProps) {
  const [section, setSection] = useState<StudyAssistantSectionId | null>(() =>
    requestedSection ?? loadSavedSection(),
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
    const entries=[
      {id:'defense' as const,icon:ShieldCheck,title:'Спринт-защита',description:'Подготовьте ответы на вопросы по своей работе.'},
      {id:'notes' as const,icon:FileText,title:'Конспекты',description:'Соберите конспект и карточки из текста, фото или записи.'},
      {id:'interview' as const,icon:Briefcase,title:'Тренажёр собеседований',description:'Отрепетируйте интервью и решите задачу по своему направлению.'},
    ];
    return <div className="tools-page assistant-home">
      <header className="page-header"><h1 className="page-title">Помощник в учёбе</h1></header>
      <div className="tools-entry-grid assistant-entry-grid tools-panel-enter">{entries.map(({id,icon:Icon,title,description})=>
        <button type="button" key={id} className="card card-interactive tools-entry-card assistant-choice" onClick={()=>setSection(id)}>
          <span className="assistant-choice-top"><span className="icon-box"><Icon size={22} aria-hidden="true"/></span><ArrowRight size={17} aria-hidden="true"/></span>
          <strong>{title}</strong><span>{description}</span>
          {id==='defense'&&data.hardQuestions.length>0&&<small>Сложных вопросов: {data.hardQuestions.length}</small>}
        </button>)}</div>
    </div>;
  }
  return (
    <div key={section} className="tools-page assistant-inner tools-panel-enter">
      <div className="no-print tools-backbar" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          data-testid={section === 'interview' && courseTitle ? 'interview-return-to-course' : undefined}
          onClick={section === 'interview' && courseTitle ? onReturnToCourse : () => setSection(null)}
        >
          <ArrowLeft size={14} aria-hidden="true" /> {section === 'interview' && courseTitle ? `В курс ${courseTitle}` : 'Помощник в учёбе'}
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
          <NotesPage key={learnerScope} learnerScope={learnerScope} initialTab={initialNotesTab} onActivity={onNotesActivity} onToast={onToast} />
        )}
        {section === 'interview' && (
          <InterviewPage
            learnerScope={learnerScope} initialSpecialization={initialSpecialization}
            onConsumeSpecialization={onConsumeSpecialization}
            onOpenRecommendedCourse={onOpenRecommendedCourse}
            onComplete={onInterviewComplete}
            onToast={onToast}
          />
        )}
      </Suspense>
    </div>
  );
}
