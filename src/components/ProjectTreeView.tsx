import { useMemo } from 'react';
import {
  CheckCircle2,
  FileCode2,
  FileJson,
  FileText,
  FolderOpen,
  Settings2,
} from 'lucide-react';
import { buildProjectTree, type ProjectTreeNode } from '../data/petProjectTrees';
import type { LangAddon } from '../data/langAddonsCatalog';
import type { ProgLanguage } from '../data/programmingCurriculum';

interface ProjectTreeViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  addonByTopicId?: Record<string, LangAddon>;
  onSelectTopic?: (topicId: string) => void;
  selectedTopicId?: string;
}

function FileIcon({
  fileType,
  accentColor,
}: {
  fileType?: ProjectTreeNode['fileType'];
  accentColor?: string;
}) {
  if (fileType === 'config') return <Settings2 size={14} color="var(--warning)" />;
  if (fileType === 'data') return <FileJson size={14} color="var(--info)" />;
  if (fileType === 'doc') return <FileText size={14} color="var(--text-muted)" />;
  return <FileCode2 size={14} color={accentColor ?? 'var(--accent)'} />;
}

export function ProjectTreeView({
  language,
  solvedIds,
  addonByTopicId,
  onSelectTopic,
  selectedTopicId,
}: ProjectTreeViewProps) {
  const tree = useMemo(
    () => buildProjectTree(language.id, language.topics, language.petProject.title),
    [language.id, language.topics, language.petProject.title],
  );

  function renderNode(node: ProjectTreeNode, depth: number) {
    if (node.kind === 'folder') {
      return (
        <div key={node.path}>
          <div
            className="mono project-folder"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 8px',
              paddingLeft: 8 + Math.min(depth,5) * 12,
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--text)',
            }}
          >
            <FolderOpen size={14} color="var(--warning)" />
            {node.name}/
          </div>
          {node.children?.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const topic =
      node.topicIndex !== undefined ? language.topics[node.topicIndex] : undefined;
    const isSolved = topic ? solvedIds.includes(topic.id) : false;
    const addon = topic && addonByTopicId ? addonByTopicId[topic.id] : undefined;

    return (
      <div
        key={node.path}
        onClick={() => topic && onSelectTopic?.(topic.id)}
        role={topic && onSelectTopic ? 'button' : undefined}
        tabIndex={topic && onSelectTopic ? 0 : undefined}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && topic && onSelectTopic) {e.preventDefault();onSelectTopic(topic.id);}
        }}
        className="mono project-file-row" aria-current={topic && topic.id===selectedTopicId ? 'true' : undefined} aria-label={topic?`${node.name}, этап ${(node.topicIndex ?? 0) + 1}${isSolved?', готово':''}`:undefined} title={node.path}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '4px 8px',
          paddingLeft: 8 + Math.min(depth,5) * 12,
          fontSize: 12.5,
          borderRadius: 6,
          cursor: topic && onSelectTopic ? 'pointer' : 'default',
          color: topic
            ? isSolved
              ? 'var(--success)'
              : addon
                ? 'var(--text)'
                : 'var(--text)'
            : 'var(--text-muted)',
          background: isSolved
            ? 'var(--success-soft)'
            : addon
              ? 'var(--surface-subtle)'
              : 'transparent',
          borderLeft: addon ? `3px solid ${addon.color}` : '3px solid transparent',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <FileIcon fileType={node.fileType} accentColor={addon?.color} />
          <span style={{ overflowWrap: 'anywhere', whiteSpace: 'normal' }}>
            {node.name}
          </span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, fontSize: 10.5 }}>
          {addon && (
            <span
              style={{
                padding: '1px 6px',
                borderRadius: 999,
                fontSize: 9.5,
                fontWeight: 700,
                background: 'var(--surface-subtle)',
                border: `1px solid ${addon.border}`,
                color: 'var(--text)',
              }}
            >
              {addon.name}
            </span>
          )}
          {topic && (
            <span style={{ color: isSolved ? 'var(--success)' : 'var(--text-muted)' }}>
              этап {(node.topicIndex ?? 0) + 1}
            </span>
          )}
          {isSolved && <CheckCircle2 size={13} color="var(--success)" />}
          {!topic && (
            <span style={{ color: 'var(--text-muted)' }}>
              {node.fileType === 'config'
                ? 'конфиг'
                : node.fileType === 'data'
                  ? 'данные'
                  : 'документация'}
            </span>
          )}
        </span>
      </div>
    );
  }

  return (
    <div
      className="card-subtle project-tree"
      style={{
        padding: '10px 8px',
        maxHeight: 360,
        overflowY: 'auto',
      }}
    >
      {tree.map((node) => renderNode(node, 0))}
    </div>
  );
}
