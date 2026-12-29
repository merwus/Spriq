import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Layers,
} from 'lucide-react';
import { ProjectTreeView } from './ProjectTreeView';
import type { ProgLanguage } from '../data/programmingCurriculum';
import {
  getLanguageFiles,
  getTopicFilename,
} from '../services/projectFilesStore';

interface ProjectSchemaViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  onOpenTopicPractice: (topicId: string) => void;
}

const NODE_W = 224;
const NODE_H = 122;
const GAP_X = 48;
const GAP_Y = 54;
const COLS = 3;
const PAD = 24;

export function ProjectSchemaView({
  language,
  solvedIds,
  onOpenTopicPractice,
}: ProjectSchemaViewProps) {
  const filesMap = useMemo(
    () => getLanguageFiles(language.id),
    [language.id, solvedIds],
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    language.topics[0]?.id ?? '',
  );
  const [copied, setCopied] = useState(false);

  const layout = useMemo(() => {
    const nodes = language.topics.map((topic, idx) => {
      const row = Math.floor(idx / COLS);
      const colInRow = idx % COLS;
      // Змейка (snake layout) как на ER-диаграммах DBeaver — стрелки не пересекаются!
      const col = row % 2 === 0 ? colInRow : COLS - 1 - colInRow;
      const x = PAD + col * (NODE_W + GAP_X);
      const y = PAD + row * (NODE_H + GAP_Y);
      const saved = filesMap[topic.id] ?? null;
      const solved = solvedIds.includes(topic.id) || Boolean(saved);
      return {
        topic,
        idx,
        x,
        y,
        filename: getTopicFilename(language, topic, idx),
        saved,
        solved,
      };
    });

    const totalRows = Math.ceil(language.topics.length / COLS);
    const width = PAD * 2 + COLS * NODE_W + (COLS - 1) * GAP_X;
    const height = PAD * 2 + totalRows * NODE_H + (totalRows - 1) * GAP_Y;
    return { nodes, width, height };
  }, [language, filesMap, solvedIds]);

  const activeNode =
    layout.nodes.find((n) => n.topic.id === selectedTopicId) ?? layout.nodes[0];

  const savedCount = layout.nodes.filter((n) => n.solved).length;
  const totalLines = layout.nodes.reduce(
    (sum, n) => sum + (n.saved?.lineCount ?? 0),
    0,
  );

  async function copyCode() {
    if (!activeNode?.saved?.code) return;
    try {
      await navigator.clipboard.writeText(activeNode.saved.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Верхняя сводка по проекту */}
      <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Layers size={16} color="var(--accent)" />
          <strong style={{ fontSize: 14 }}>
            Схема файлов пет-проекта: {language.petProject.title}
          </strong>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent tabular">
            Файлов написано: {savedCount} / {language.topics.length}
          </span>
          <span className="badge mono tabular">
            Всего строк: {totalLines}
          </span>
        </div>
      </div>

      {/* Дерево папок и файлов пет-проекта */}
      <div>
        <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
          Файловая структура пет-проекта (нажмите на любой файл этапа, чтобы открыть код)
        </div>
        <ProjectTreeView
          language={language}
          solvedIds={solvedIds}
          onSelectTopic={(id) => setSelectedTopicId(id)}
        />
      </div>

      {/* Интерактивная ER-подобная схема в стиле DBeaver */}
      <div
        className="card"
        style={{
          padding: 0,
          overflowX: 'auto',
          background:
            'radial-gradient(var(--border) 1px, transparent 1px) 0 0 / 20px 20px var(--surface-subtle)',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: layout.width,
            height: layout.height,
            minWidth: layout.width,
          }}
        >
          {/* SVG-стрелки связей между файлами */}
          <svg
            width={layout.width}
            height={layout.height}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
          >
            <defs>
              <marker
                id="spriq-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,0 L8,4 L0,8 Z" fill="var(--text-muted)" />
              </marker>
              <marker
                id="spriq-arrow-done"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,0 L8,4 L0,8 Z" fill="var(--accent)" />
              </marker>
            </defs>

            {layout.nodes.slice(0, -1).map((from, i) => {
              const to = layout.nodes[i + 1];
              const sameRow = Math.abs(from.y - to.y) < 10;
              const goingRight = to.x > from.x;

              let x1: number;
              let y1: number;
              let x2: number;
              let y2: number;

              if (sameRow) {
                y1 = from.y + NODE_H / 2;
                y2 = to.y + NODE_H / 2;
                if (goingRight) {
                  x1 = from.x + NODE_W;
                  x2 = to.x;
                } else {
                  x1 = from.x;
                  x2 = to.x + NODE_W;
                }
              } else {
                x1 = from.x + NODE_W / 2;
                y1 = from.y + NODE_H;
                x2 = to.x + NODE_W / 2;
                y2 = to.y;
              }

              const activeEdge = from.solved;
              return (
                <line
                  key={`${from.topic.id}_${to.topic.id}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={activeEdge ? 'var(--accent)' : 'var(--border-strong)'}
                  strokeWidth={activeEdge ? 2.2 : 1.5}
                  strokeDasharray={activeEdge ? undefined : '5 4'}
                  markerEnd={activeEdge ? 'url(#spriq-arrow-done)' : 'url(#spriq-arrow)'}
                />
              );
            })}
          </svg>

          {/* Узлы-таблицы файлов (в стиле DBeaver) */}
          {layout.nodes.map((node) => {
            const isSelected = activeNode?.topic.id === node.topic.id;
            return (
              <button
                key={node.topic.id}
                type="button"
                onClick={() => setSelectedTopicId(node.topic.id)}
                style={{
                  position: 'absolute',
                  left: node.x,
                  top: node.y,
                  width: NODE_W,
                  height: NODE_H,
                  padding: 0,
                  border: `1.5px solid ${
                    isSelected
                      ? 'var(--accent)'
                      : node.solved
                        ? 'var(--success-border)'
                        : 'var(--border-strong)'
                  }`,
                  borderRadius: 10,
                  background: 'var(--surface)',
                  boxShadow: isSelected ? 'var(--shadow-sm)' : 'var(--shadow-xs)',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {/* Заголовок таблицы-файла */}
                <div
                  style={{
                    padding: '7px 10px',
                    background: node.solved
                      ? 'var(--accent)'
                      : 'var(--surface-subtle)',
                    color: node.solved ? '#ffffff' : 'var(--text)',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <span
                    className="mono"
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {node.filename}
                  </span>
                  {node.solved && <CheckCircle2 size={13} />}
                </div>

                {/* Строки «полей» файла как в DBeaver */}
                <div style={{ padding: '7px 10px', fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {node.topic.title}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Этап</span>
                    <span className="mono">{node.idx + 1} / {language.topics.length}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Уровень</span>
                    <span>{node.topic.level}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Строк кода</span>
                    <span className="mono">{node.saved ? node.saved.lineCount : 0}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Вкладка просмотра выбранного сохранённого файла */}
      {activeNode && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <FileCode2 size={18} color="var(--accent)" />
              <strong className="mono" style={{ fontSize: 14 }}>
                {activeNode.filename}
              </strong>
              <span className={`badge ${activeNode.solved ? 'badge-success' : ''}`}>
                {activeNode.solved ? 'Файл сохранён' : 'Ещё не написан'}
              </span>
              {activeNode.saved && (
                <span className="badge mono">
                  {activeNode.saved.lineCount} строк • {activeNode.saved.charCount} симв.
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {activeNode.saved && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyCode()}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Скопировано' : 'Копировать код'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenTopicPractice(activeNode.topic.id)}
              >
                {activeNode.solved ? 'Редактировать' : 'Написать код'} <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <pre
            className="mono"
            style={{
              margin: 0,
              padding: '16px 18px',
              borderRadius: 'var(--radius-md)',
              background: '#111315',
              color: '#f3f4f6',
              fontSize: 13,
              lineHeight: 1.65,
              overflowX: 'auto',
              minHeight: 120,
            }}
          >
            {activeNode.saved
              ? activeNode.saved.code
              : `// Файл ещё не создан. Нажмите «Написать код», чтобы выполнить этап ${activeNode.idx + 1}: ${activeNode.topic.title}.`}
          </pre>
        </div>
      )}
    </div>
  );
}
