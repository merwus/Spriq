import { ArrowRight, Boxes, Code2, Cpu, Gauge, Layers, Wrench } from 'lucide-react';
import { CS_HUB_SECTIONS, getLessonsForSection } from '../../data/cs/csHubCatalog';
import type { ProgrammingHubTab } from '../../data/cs/csTypes';
import { TOTAL_PROG_TOPICS } from '../../data/programmingCurriculum';
import { LearningProgress } from '../LearningProgress';

interface CodeHubMenuProps {
  langSolvedCount: number;
  totalVisibleLangTopics: number;
  solvedIds: string[];
  onOpenLanguages: () => void;
  onOpenCsSection: (id: Exclude<ProgrammingHubTab, 'languages'>) => void;
}
const IK = {algorithms:Cpu, principles:Layers, patterns:Boxes, system_design:Gauge, engineering:Wrench};
function HubIcon({id}:{id:Exclude<ProgrammingHubTab, 'languages'>}) {
  const Icon=IK[id as keyof typeof IK]??Wrench;
  return <Icon size={24} strokeWidth={1.8}/>;
}

export function CodeHubMenu({langSolvedCount,totalVisibleLangTopics,solvedIds,onOpenLanguages,onOpenCsSection}:CodeHubMenuProps) {
  return (
    <section className="code-hub" aria-label="Разделы программирования">
      <div className="learning-section-head"><h2 className="section-title">Выберите раздел</h2><span className="learning-muted">Практика с постепенным усложнением</span></div>
      <button type="button" className="card card-interactive code-hub-feature" onClick={onOpenLanguages}>
        <div className="learning-track-icon"><Code2 size={29} strokeWidth={1.8}/></div>
        <div className="code-hub-feature-copy">
          <span className="learning-kicker">ОСНОВНОЙ МАРШРУТ · {TOTAL_PROG_TOPICS} тем + дополнения</span>
          <strong>Языки программирования</strong>
          <p>Python, SQL, TypeScript, Go, Rust, C++ и Java. Выберите язык, изучайте темы и собирайте собственный пет-проект.</p>
          <LearningProgress aria-label="Прогресс по языкам программирования" max={Math.max(1,totalVisibleLangTopics)} value={langSolvedCount}/>
          <span className="learning-muted">Пройдено: {langSolvedCount} / {totalVisibleLangTopics}</span>
        </div>
        <span className="learning-track-cta">Выбрать язык <ArrowRight size={19}/></span>
      </button>
      <div className="learning-section-head code-hub-subhead"><h2 className="section-title">Инженерные направления</h2></div>
      <div className="grid-3 code-hub-grid">
        {CS_HUB_SECTIONS.map(sec=>{
          const lessons=getLessonsForSection(sec.id);
          const done=lessons.filter(l=>solvedIds.includes(l.id)).length;
          return <button key={sec.id} type="button" className="card card-interactive code-hub-card" onClick={()=>onOpenCsSection(sec.id)}>
            <div className="learning-track-top"><span className="learning-track-icon" style={{borderColor:sec.color}}><HubIcon id={sec.id}/></span><span className="badge tabular">{sec.badge}</span></div>
            <strong>{sec.title}</strong><p>{sec.description}</p>
            <LearningProgress aria-label={`Прогресс: ${sec.title}`} max={Math.max(1,lessons.length)} value={done}/>
            <div className="exam-topic-foot"><span>Освоено: {done} / {lessons.length} глав</span><ArrowRight size={17}/></div>
          </button>;
        })}
      </div>
    </section>
  );
}
