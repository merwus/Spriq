import { Bug, Code2, FileCode2, Sparkles } from 'lucide-react';
import type { PracticeMode } from '../../data/programmingPracticeModes';

interface CodePracticeModeBarProps {
  mode: PracticeMode;
  onChangeMode: (next: PracticeMode) => void;
  dueSrsCount: number;
  engineLabel?: string;
  onReviewDue?: () => void;
}

const MODES: Array<{ id: PracticeMode; label: string; icon: typeof Code2 }> = [
  { id: 'build', label: 'Задача', icon: Code2 },
  { id: 'debug', label: 'Отладка', icon: Bug },
  { id: 'refactor', label: 'Рефакторинг', icon: Sparkles },
  { id: 'blank', label: 'Чистый лист', icon: FileCode2 },
];

export function CodePracticeModeBar({
  mode,
  onChangeMode,
  dueSrsCount,
  engineLabel,
  onReviewDue,
}: CodePracticeModeBarProps) {
  const modeName=MODES.find(item=>item.id===mode)?.label??'Задача';
  return (
    <div className="code-practice-mode"
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        marginBottom: 10,
      }}
    >
      <details className="code-mode-picker">
        <summary>Режим: {modeName}</summary>
        <div className="segmented code-mode-segment" aria-label="Режим практики">
        {MODES.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              className={`segmented-btn ${mode === m.id ? 'active' : ''}`}
              aria-pressed={mode===m.id} data-testid={`code-practice-mode-${m.id}`} onClick={event => {const panel=event.currentTarget.closest("details");onChangeMode(m.id);panel?.removeAttribute("open");panel?.querySelector("summary")?.focus();}}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Icon size={13} /> {m.label}
            </button>
          );
        })}
      </div></details>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {dueSrsCount > 0 && (
          onReviewDue?<button type="button" className="btn btn-secondary btn-sm" onClick={onReviewDue}>К повтору: {dueSrsCount}</button>:<span className="badge badge-warning tabular">К повтору: {dueSrsCount}</span>
        )}
        {engineLabel && (
          <span className="badge mono" style={{ fontSize: 11 }}>
            {engineLabel}
          </span>
        )}
      </div>
    </div>
  );
}
