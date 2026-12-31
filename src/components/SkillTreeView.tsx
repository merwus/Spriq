import { useMemo } from 'react';
import { Check, GitBranch, Plus, Sparkles } from 'lucide-react';
import type { LangAddon } from '../data/langAddonsCatalog';
import type { ProgLanguage } from '../data/programmingCurriculum';

interface SkillTreeViewProps {
  language: ProgLanguage;
  addons: LangAddon[];
  selectedAddonIds: string[];
  recommendedAddonIds?: string[];
  solvedIds: string[];
  onToggleAddon: (addonId: string) => void;
}

const ROOT_W = 166;
const ROOT_H = 74;
const NODE_W = 216;
const NODE_H = 88;
const COL_GAP = 72;
const ROW_GAP = 22;
const PAD_X = 24;
const PAD_Y = 24;

interface TreeNodePos {
  id: string;
  addon: LangAddon;
  x: number;
  y: number;
  col: 1 | 2;
}

interface TreeEdge {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
  color: string;
}

export function SkillTreeView({
  language,
  addons,
  selectedAddonIds,
  recommendedAddonIds = [],
  solvedIds,
  onToggleAddon,
}: SkillTreeViewProps) {
  const selectedSet = useMemo(() => new Set(selectedAddonIds), [selectedAddonIds]);
  const recommendedSet = useMemo(() => new Set(recommendedAddonIds), [recommendedAddonIds]);

  const layout = useMemo(() => {
    const col1 = addons.filter((a) => !a.parentId);
    const childrenByParent = new Map<string, LangAddon[]>();
    for (const a of addons) {
      if (!a.parentId) continue;
      const list = childrenByParent.get(a.parentId) ?? [];
      list.push(a);
      childrenByParent.set(a.parentId, list);
    }

    const col1X = PAD_X + ROOT_W + COL_GAP;
    const col2X = col1X + NODE_W + COL_GAP;
    const hasCol2 = addons.some((a) => Boolean(a.parentId));

    const nodes: TreeNodePos[] = [];
    let cursorY = PAD_Y;

    for (const parent of col1) {
      const children = childrenByParent.get(parent.id) ?? [];
      const rowSpan = Math.max(1, children.length);
      const blockHeight = rowSpan * NODE_H + (rowSpan - 1) * ROW_GAP;
      const parentY = cursorY + (blockHeight - NODE_H) / 2;

      nodes.push({
        id: parent.id,
        addon: parent,
        x: col1X,
        y: parentY,
        col: 1,
      });

      children.forEach((child, idx) => {
        nodes.push({
          id: child.id,
          addon: child,
          x: col2X,
          y: cursorY + idx * (NODE_H + ROW_GAP),
          col: 2,
        });
      });

      cursorY += blockHeight + ROW_GAP;
    }

    const totalHeight = Math.max(PAD_Y * 2 + ROOT_H, cursorY - ROW_GAP + PAD_Y);
    const rootX = PAD_X;
    const rootY = (totalHeight - ROOT_H) / 2;
    const width = hasCol2
      ? col2X + NODE_W + PAD_X
      : col1X + NODE_W + PAD_X;

    const posById = new Map(nodes.map((n) => [n.id, n]));
    const edges: TreeEdge[] = [];

    for (const node of nodes) {
      const active = selectedSet.has(node.id);
      if (!node.addon.parentId) {
        edges.push({
          key: `root_${node.id}`,
          x1: rootX + ROOT_W,
          y1: rootY + ROOT_H / 2,
          x2: node.x,
          y2: node.y + NODE_H / 2,
          active,
          color: node.addon.color,
        });
      } else {
        const parentPos = posById.get(node.addon.parentId);
        if (parentPos) {
          edges.push({
            key: `${parentPos.id}_${node.id}`,
            x1: parentPos.x + NODE_W,
            y1: parentPos.y + NODE_H / 2,
            x2: node.x,
            y2: node.y + NODE_H / 2,
            active: active && selectedSet.has(parentPos.id),
            color: node.addon.color,
          });
        }
      }
    }

    return { nodes, edges, rootX, rootY, width, height: totalHeight, hasCol2 };
  }, [addons, selectedSet]);

  const activeAddons = addons.filter((a) => selectedSet.has(a.id));

  return (
    <div className="skill-tree" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        className="card skill-tree-panel"
        style={{
          padding: 0,
          overflowX: 'auto',
          background:
            'radial-gradient(var(--border-strong) 1px, transparent 1px) 0 0 / 20px 20px var(--surface-subtle)',
        }}
      >
        <div className="skill-tree-canvas"
          style={{
            position: 'relative',
            width: layout.width,
            height: layout.height,
            minWidth: layout.width,
          }}
        >
          {/* Горизонтальные Bezier-связи слева направо */}
          <svg aria-hidden="true" className="skill-tree-edges"
            width={layout.width}
            height={layout.height}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
          >
            {layout.edges.map((edge) => {
              const dx = Math.max(28, (edge.x2 - edge.x1) * 0.55);
              const d = `M ${edge.x1} ${edge.y1} C ${edge.x1 + dx} ${edge.y1}, ${edge.x2 - dx} ${edge.y2}, ${edge.x2} ${edge.y2}`;
              return (
                <g key={edge.key}>
                  <path
                    d={d}
                    fill="none"
                    stroke={edge.active ? edge.color : 'var(--border-strong)'}
                    strokeWidth={edge.active ? 2.6 : 1.6}
                    strokeDasharray={edge.active ? undefined : '5 4'}
                    strokeLinecap="round"
                    style={{ transition: 'stroke var(--motion-state) ease, stroke-width var(--motion-state) ease' }}
                  />
                  <circle
                    cx={edge.x1}
                    cy={edge.y1}
                    r={edge.active ? 4 : 3}
                    fill={edge.active ? edge.color : 'var(--surface)'}
                    stroke={edge.active ? edge.color : 'var(--border-strong)'}
                    strokeWidth={1.6}
                  />
                  <circle
                    cx={edge.x2}
                    cy={edge.y2}
                    r={edge.active ? 4.5 : 3.2}
                    fill={edge.active ? edge.color : 'var(--border-strong)'}
                  />
                </g>
              );
            })}
          </svg>

          {/* Корневой узел слева (сам язык) */}
          <div className="skill-tree-root"
            style={{
              position: 'absolute',
              left: layout.rootX,
              top: layout.rootY,
              width: ROOT_W,
              height: ROOT_H,
              borderRadius: 'var(--radius-md)',
              background: '#181b21',
              color: '#f9fafb',
              border: '1.5px solid #2a2f38',
              boxShadow: 'var(--shadow-sm)',
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 3,
            }}
          >
            <span
              className="mono"
              style={{
                fontSize: 9.5,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                color: '#9ca3af',
              }}
            >
              Базовый курс
            </span>
            <strong style={{ fontSize: 16, lineHeight: 1.15 }}>{language.name}</strong>
            <span style={{ fontSize: 11, color: '#cbd5e1' }}>
              {language.topics.filter((t) => !t.addonId).length} осн. тем
            </span>
          </div>

          {/* Кликабельные ветки дополнений справа */}
          {layout.nodes.map((node) => {
            const { addon } = node;
            const isSelected = selectedSet.has(addon.id);
            const isRecommended = recommendedSet.has(addon.id);
            const isOptional = recommendedAddonIds.length > 0 && !isRecommended;
            const doneCount = addon.topics.filter((t) => solvedIds.includes(t.id)).length;

            return (
              <button
                key={node.id}
                type="button"
                className={`skill-tree-node ${isOptional && !isSelected ? 'optional-dim' : ''}`} data-depth={node.col} aria-pressed={isSelected} aria-label={`${addon.name}${addon.parentId?' — дочерняя ветка':''}, ${isSelected?'добавлено':'не добавлено'}`}
                onClick={() => onToggleAddon(addon.id)}
                title={
                  isSelected
                    ? `Убрать дополнение «${addon.name}» из программы`
                    : `Добавить дополнение «${addon.name}» (+${addon.topics.length} тем)${
                        isOptional ? ' — необязательно для текущего проекта' : ''
                      }`
                }
                style={{
                  position: 'absolute',
                  left: node.x,
                  top: node.y,
                  width: NODE_W,
                  height: NODE_H,
                  padding: '11px 13px',
                  borderRadius: 'var(--radius-md)',
                  border: `1.8px ${isSelected ? 'solid' : 'dashed'} ${
                    isSelected ? addon.color : 'var(--border-strong)'
                  }`,
                  background: isSelected ? 'var(--accent-soft)' : 'var(--surface)',
                  boxShadow: isSelected
                    ? `0 0 0 2px ${addon.border}, var(--shadow-xs)`
                    : 'var(--shadow-xs)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'border-color var(--motion-feedback) ease, background-color var(--motion-feedback) ease, box-shadow var(--motion-feedback) ease, transform var(--motion-feedback) var(--motion-ease)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: addon.color,
                        flexShrink: 0,
                        opacity: isSelected ? 1 : 0.55,
                      }}
                    />
                    <strong
                      style={{
                        fontSize: 14,
                        color: 'var(--text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {addon.name}
                    </strong>
                  </div>

                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isSelected ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                      color: isSelected ? 'var(--accent)' : 'var(--text-secondary)',
                      border: isSelected ? 'none' : '1px solid var(--border)',
                      flexShrink: 0,
                    }}
                  >
                    {isSelected ? <Check size={12} strokeWidth={2.6} /> : <Plus size={12} />}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: 11.5,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.3,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {addon.tagline}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span
                    className="mono"
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: isSelected ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {isSelected
                      ? `${doneCount}/${addon.topics.length} тем`
                      : `+${addon.topics.length} темы`}
                  </span>

                  {isRecommended ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: isSelected ? 'var(--accent-soft)' : 'var(--warning-soft)',
                        border: `1px solid ${isSelected ? addon.border : 'var(--warning-border)'}`,
                        color: isSelected ? 'var(--accent)' : 'var(--warning)',
                      }}
                    >
                      <Sparkles size={9} /> для проекта
                    </span>
                  ) : isOptional ? (
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 600,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: 'var(--surface-subtle)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      необязательно
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Подпись и активные ветки */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          fontSize: 12,
          color: 'var(--text-secondary)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <GitBranch size={13} color="var(--accent)" />
          Нажмите на любую ветку, чтобы добавить или убрать дополнение (теория появится после базовых тем).
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {activeAddons.length === 0 ? (
            <span className="badge">Дополнения не выбраны</span>
          ) : (
            activeAddons.map((addon) => (
              <span
                key={addon.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '2px 9px',
                  borderRadius: 999,
                  fontSize: 11.5,
                  fontWeight: 600,
                  background: 'var(--surface-subtle)',
                  border: `1px solid ${addon.border}`,
                  color: 'var(--text)',
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: addon.color,
                  }}
                />
                {addon.name}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
