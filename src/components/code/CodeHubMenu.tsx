import {
  Boxes,
  Code2,
  Cpu,
  Gauge,
  Layers,
  Wrench,
} from 'lucide-react';
import {
  CS_HUB_SECTIONS,
  getLessonsForSection,
} from '../../data/cs/csHubCatalog';
import type { ProgrammingHubTab } from '../../data/cs/csTypes';
import { TOTAL_PROG_TOPICS } from '../../data/programmingCurriculum';

interface CodeHubMenuProps {
  langSolvedCount: number;
  totalVisibleLangTopics: number;
  solvedIds: string[];
  onOpenLanguages: () => void;
  onOpenCsSection: (id: Exclude<ProgrammingHubTab, 'languages'>) => void;
}

function HubIcon({
  id,
  color,
}: {
  id: Exclude<ProgrammingHubTab, 'languages'>;
  color: string;
}) {
  if (id === 'algorithms') return <Cpu size={22} color={color} />;
  if (id === 'principles') return <Layers size={22} color={color} />;
  if (id === 'patterns') return <Boxes size={22} color={color} />;
  if (id === 'system_design') return <Gauge size={22} color={color} />;
  return <Wrench size={22} color={color} />;
}

export function CodeHubMenu({
  langSolvedCount,
  totalVisibleLangTopics,
  solvedIds,
  onOpenLanguages,
  onOpenCsSection,
}: CodeHubMenuProps) {
  return (
    <div>
      <h2 className="section-title">Выберите раздел</h2>
      <div className="grid-3" style={{ gap: 14 }}>
        <button
          type="button"
          className="card card-interactive"
          onClick={onOpenLanguages}
          style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="icon-box icon-box-accent">
              <Code2 size={22} />
            </div>
            <span className="badge badge-accent mono">{TOTAL_PROG_TOPICS} тем + доп.</span>
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
              Языки программирования
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Python, SQL, TypeScript, Go, Rust, C++ и Java: от фундамента до internals, 35 целевых
              пет-проектов, дерево дополнений (по 6 глав), диагностика, 4 режима практики и Pyodide.
            </div>
          </div>
          <div style={{ marginTop: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>
            Пройдено: {langSolvedCount} / {totalVisibleLangTopics}
          </div>
        </button>

        {CS_HUB_SECTIONS.map((sec) => {
          const secLessons = getLessonsForSection(sec.id);
          const done = secLessons.filter((l) => solvedIds.includes(l.id)).length;
          return (
            <button
              key={sec.id}
              type="button"
              className="card card-interactive"
              onClick={() => onOpenCsSection(sec.id)}
              style={{
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                borderColor: sec.border,
                borderTop: `3px solid ${sec.color}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div
                  className="icon-box"
                  style={{
                    background: sec.softBg,
                    border: `1px solid ${sec.border}`,
                  }}
                >
                  <HubIcon id={sec.id} color={sec.color} />
                </div>
                <span
                  className="badge mono"
                  style={{
                    background: sec.softBg,
                    borderColor: sec.border,
                    color: sec.color,
                  }}
                >
                  {sec.badge}
                </span>
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
                  {sec.title}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {sec.description}
                </div>
              </div>
              <div style={{ marginTop: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>
                Освоено: {done} / {secLessons.length} глав
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
