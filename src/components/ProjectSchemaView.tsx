import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  FileCode2,
  KeyRound,
  Layers,
  Link2,
  Sparkles,
  Table2,
} from 'lucide-react';
import type { ProgLanguage, ProgTopic } from '../data/programmingCurriculum';
import {
  getLanguageFiles,
  getTopicFilename,
  type SavedCodeFile,
} from '../services/projectFilesStore';
import { ProjectTreeView } from './ProjectTreeView';

interface ProjectSchemaViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  onOpenTopicPractice: (topicId: string) => void;
}

const NODE_W = 248;
const NODE_H = 148;
const GAP_X = 56;
const GAP_Y = 48;
const COLS = 3;
const PAD = 24;

function generateAdaptedCode(
  language: ProgLanguage,
  topic: ProgTopic,
  idx: number,
  prevUserFile: SavedCodeFile | null,
): string {
  const comment = language.id === 'python' ? '#' : language.id === 'sql' ? '--' : '//';
  const prevNote = prevUserFile
    ? `${comment} Интеграция с вашим файлом: ${prevUserFile.filename} (${prevUserFile.lineCount} строк)`
    : `${comment} Автогенерация для этапа ${idx + 1}: ${topic.title}`;

  return [
    `${comment} [сгенерировано] Этап ${idx + 1} был пропущен`,
    prevNote,
    `${comment} Код адаптирован для совместимости с остальной частью проекта.`,
    '',
    topic.solutionCode,
  ].join('\n');
}

interface SchemaNode {
  topic: ProgTopic;
  idx: number;
  x: number;
  y: number;
  filename: string;
  shortName: string;
  dependsOn: string | null;
  saved: SavedCodeFile | null;
  isUserCreated: boolean;
  isSkipped: boolean;
  generatedCode: string | null;
  prevUserFile: SavedCodeFile | null;
}

export function ProjectSchemaView({
  language,
  solvedIds,
  onOpenTopicPractice,
}: ProjectSchemaViewProps) {
  const filesMap = useMemo(
    () => getLanguageFiles(language.id),
    [language.id, solvedIds],
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Последний пройденный урок
  const lastCompletedIndex = useMemo(() => {
    let last = -1;
    language.topics.forEach((t, idx) => {
      if (solvedIds.includes(t.id) || Boolean(filesMap[t.id])) {
        last = idx;
      }
    });
    return last;
  }, [language.topics, solvedIds, filesMap]);

  // Все узлы схемы (только до последнего пройденного урока включительно)
  const layout = useMemo(() => {
    if (lastCompletedIndex < 0) return { nodes: [] as SchemaNode[], width: 0, height: 0 };

    const slice = language.topics.slice(0, lastCompletedIndex + 1);
    const nodes: SchemaNode[] = slice.map((topic, idx) => {
      const row = Math.floor(idx / COLS);
      const colInRow = idx % COLS;
      const col = row % 2 === 0 ? colInRow : COLS - 1 - colInRow;
      const x = PAD + col * (NODE_W + GAP_X);
      const y = PAD + row * (NODE_H + GAP_Y);
      const saved = filesMap[topic.id] ?? null;
      const isUserCreated = solvedIds.includes(topic.id) || Boolean(saved);
      const isSkipped = !isUserCreated && idx < lastCompletedIndex;
      const filename = getTopicFilename(language, topic, idx);
      const dependsOn =
        idx > 0
          ? getTopicFilename(language, language.topics[idx - 1], idx - 1)
              .split('/')
              .pop() ?? null
          : null;

      let prevUserFile: SavedCodeFile | null = null;
      for (let j = idx - 1; j >= 0; j--) {
        const candidate = filesMap[language.topics[j].id];
        if (candidate) {
          prevUserFile = candidate;
          break;
        }
      }

      const generatedCode = isSkipped
        ? generateAdaptedCode(language, topic, idx, prevUserFile)
        : null;

      return {
        topic,
        idx,
        x,
        y,
        filename,
        shortName: filename.split('/').pop() ?? filename,
        dependsOn,
        saved,
        isUserCreated,
        isSkipped,
        generatedCode,
        prevUserFile,
      };
    });

    const totalRows = Math.ceil(slice.length / COLS);
    const width = PAD * 2 + COLS * NODE_W + (COLS - 1) * GAP_X;
    const height = PAD * 2 + totalRows * NODE_H + (totalRows - 1) * GAP_Y;
    return { nodes, width, height };
  }, [language, filesMap, solvedIds, lastCompletedIndex]);

  // Выбор файла из проводника (может быть и ещё не пройденным) OR из схемы
  const selectedViewer = useMemo(() => {
    const idToUse = selectedTopicId ?? layout.nodes[layout.nodes.length - 1]?.topic.id ?? null;
    if (!idToUse) return null;

    const fromGraph = layout.nodes.find((n) => n.topic.id === idToUse);
    if (fromGraph) {
      return {
        topic: fromGraph.topic,
        idx: fromGraph.idx,
        filename: fromGraph.filename,
        isUserCreated: fromGraph.isUserCreated,
        isSkipped: fromGraph.isSkipped,
        code: fromGraph.saved?.code ?? fromGraph.generatedCode ?? fromGraph.topic.starterCode,
        prevUserFile: fromGraph.prevUserFile,
        inGraph: true,
      };
    }

    const idx = language.topics.findIndex((t) => t.id === idToUse);
    if (idx === -1) return null;
    const topic = language.topics[idx];
    const saved = filesMap[topic.id] ?? null;
    return {
      topic,
      idx,
      filename: getTopicFilename(language, topic, idx),
      isUserCreated: Boolean(saved),
      isSkipped: false,
      code: saved?.code ?? topic.starterCode,
      prevUserFile: null,
      inGraph: false,
    };
  }, [selectedTopicId, layout.nodes, language, filesMap]);

  const userCreatedCount = layout.nodes.filter((n) => n.isUserCreated).length;
  const skippedCount = layout.nodes.filter((n) => n.isSkipped).length;
  const totalLines = layout.nodes.reduce(
    (sum, n) => sum + (n.saved?.lineCount ?? n.generatedCode?.split('\n').length ?? 0),
    0,
  );

  async function copyCode() {
    if (!selectedViewer?.code) return;
    try {
      await navigator.clipboard.writeText(selectedViewer.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Сводка */}
      <div className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Layers size={16} color="var(--accent)" />
          <strong style={{ fontSize: 14 }}>
            Проект: {language.petProject.title}
          </strong>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent tabular">
            Создано пользователем: {userCreatedCount}
          </span>
          {skippedCount > 0 && (
            <span className="badge badge-warning tabular">
              <Sparkles size={11} /> Сгенерировано: {skippedCount}
            </span>
          )}
          <span className="badge mono tabular">Строк: {totalLines}</span>
        </div>
      </div>

      {/* Проводник файлов */}
      <div>
        <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
          Проводник файлов пет-проекта (нажмите на любой файл, чтобы открыть код ниже)
        </div>
        <ProjectTreeView
          language={language}
          solvedIds={solvedIds}
          onSelectTopic={(id) => setSelectedTopicId(id)}
        />
      </div>

      {/* ER-схема взаимосвязей файлов (в стиле схемы БД) */}
      <div>
        <div className="section-title" style={{ fontSize: 13, marginBottom: 8 }}>
          Схема взаимосвязей файлов (до этапа {Math.max(1, lastCompletedIndex + 1)})
        </div>

        {lastCompletedIndex < 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 14px' }}>
              Пройдите хотя бы один урок курса, чтобы появилась схема взаимосвязей созданных файлов.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onOpenTopicPractice(language.topics[0].id)}
            >
              Перейти к этапу 1 <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div
            className="card"
            style={{
              padding: 0,
              overflowX: 'auto',
              background:
                'radial-gradient(var(--border-strong) 1px, transparent 1px) 0 0 / 18px 18px var(--surface-subtle)',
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
              {/* Ортогональные связи ER-диаграммы */}
              <svg
                width={layout.width}
                height={layout.height}
                style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
              >
                {layout.nodes.slice(0, -1).map((from, i) => {
                  const to = layout.nodes[i + 1];
                  const sameRow = Math.abs(from.y - to.y) < 10;
                  const goingRight = to.x > from.x;
                  const isSkippedEdge = from.isSkipped || to.isSkipped;
                  const stroke = isSkippedEdge ? 'var(--warning)' : 'var(--accent)';

                  let d = '';
                  let sx = 0;
                  let sy = 0;
                  let ex = 0;
                  let ey = 0;

                  if (sameRow) {
                    sy = from.y + 52;
                    ey = to.y + 74;
                    sx = goingRight ? from.x + NODE_W : from.x;
                    ex = goingRight ? to.x : to.x + NODE_W;
                    const midX = (sx + ex) / 2;
                    d = `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ey} L ${ex} ${ey}`;
                  } else {
                    sx = from.x + NODE_W / 2;
                    sy = from.y + NODE_H;
                    ex = to.x + NODE_W / 2;
                    ey = to.y;
                    const midY = (sy + ey) / 2;
                    d = `M ${sx} ${sy} L ${sx} ${midY} L ${ex} ${midY} L ${ex} ${ey}`;
                  }

                  return (
                    <g key={`${from.topic.id}_${to.topic.id}`} opacity={isSkippedEdge ? 0.65 : 1}>
                      <path
                        d={d}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.8}
                        strokeDasharray={isSkippedEdge ? '5 4' : undefined}
                      />
                      {/* Маркеры связи 1 -> N как в схеме БД */}
                      <circle cx={sx} cy={sy} r={3.5} fill="var(--surface)" stroke={stroke} strokeWidth={1.8} />
                      <circle cx={ex} cy={ey} r={4} fill={stroke} />
                    </g>
                  );
                })}
              </svg>

              {/* Таблицы-сущности файлов (стиль DBeaver / ER-диаграммы) */}
              {layout.nodes.map((node) => {
                const isSelected = selectedViewer?.topic.id === node.topic.id;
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
                      opacity: node.isSkipped ? 0.62 : 1,
                      border: `1.5px ${node.isSkipped ? 'dashed' : 'solid'} ${
                        isSelected
                          ? 'var(--accent)'
                          : node.isSkipped
                            ? 'var(--warning-border)'
                            : 'var(--border-strong)'
                      }`,
                      borderRadius: 6,
                      background: 'var(--surface)',
                      boxShadow: isSelected ? 'var(--shadow-sm)' : 'var(--shadow-xs)',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    {/* Шапка таблицы */}
                    <div
                      style={{
                        padding: '6px 9px',
                        background: node.isSkipped ? 'var(--warning-soft)' : '#1e293b',
                        color: node.isSkipped ? 'var(--warning)' : '#f8fafc',
                        borderBottom: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Table2 size={13} />
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                        }}
                      >
                        {node.shortName}
                      </span>
                      <span
                        className="mono"
                        style={{ fontSize: 9.5, opacity: 0.85 }}
                      >
                        #{node.idx + 1}
                      </span>
                    </div>

                    {/* Строки «полей таблицы» с разделителями */}
                    <div className="mono" style={{ fontSize: 11, display: 'flex', flexDirection: 'column', flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 9px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text)' }}>
                          <KeyRound size={11} color="var(--warning)" /> pk_stage
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>int ({node.idx + 1})</span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 9px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <Link2 size={11} color="var(--accent)" /> fk_prev
                        </span>
                        <span style={{ color: 'var(--text-muted)', maxWidth: 115, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {node.dependsOn ?? 'null'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 9px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>loc</span>
                        <span style={{ color: 'var(--text)' }}>
                          {node.saved?.lineCount ?? node.generatedCode?.split('\n').length ?? 0} lines
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 9px', background: 'var(--surface-subtle)', flex: 1 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>source</span>
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 10.5,
                            color: node.isSkipped ? 'var(--warning)' : 'var(--success)',
                          }}
                        >
                          {node.isSkipped ? 'сгенерировано' : 'создано пользователем'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Окно с кодом выбранного файла (из проводника или из схемы) */}
      {selectedViewer && (
        <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid #2a2f38' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              padding: '10px 14px',
              background: '#1a1d23',
              borderBottom: '1px solid #2a2f38',
              color: '#f3f4f6',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <FileCode2 size={16} color={selectedViewer.isSkipped ? '#fbbf24' : '#2dd4bf'} />
              <strong className="mono" style={{ fontSize: 13 }}>
                {selectedViewer.filename}
              </strong>
              <span
                className="mono"
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: selectedViewer.isSkipped
                    ? 'rgba(251,191,36,0.18)'
                    : selectedViewer.isUserCreated
                      ? 'rgba(45,212,191,0.18)'
                      : 'rgba(148,163,184,0.2)',
                  color: selectedViewer.isSkipped
                    ? '#fbbf24'
                    : selectedViewer.isUserCreated
                      ? '#2dd4bf'
                      : '#cbd5e1',
                }}
              >
                {selectedViewer.isSkipped
                  ? 'сгенерировано'
                  : selectedViewer.isUserCreated
                    ? 'создано пользователем'
                    : 'шаблон'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#e5e7eb' }}
                onClick={() => void copyCode()}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenTopicPractice(selectedViewer.topic.id)}
              >
                {selectedViewer.isUserCreated ? 'Редактировать' : 'Написать код'} <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <pre
            className="mono"
            style={{
              margin: 0,
              padding: '16px 18px',
              background: '#111315',
              color: '#f3f4f6',
              fontSize: 13,
              lineHeight: 1.65,
              overflowX: 'auto',
              minHeight: 120,
              opacity: selectedViewer.isSkipped ? 0.88 : 1,
            }}
          >
            {selectedViewer.code}
          </pre>
        </div>
      )}
    </div>
  );
}
