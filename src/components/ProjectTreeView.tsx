import { useMemo, useEffect, useState } from 'react';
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
import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import { RouteFileGraph, RouteMilestones, useProjectRouteState } from './ProjectRouteProgress';
import { getLanguageFiles, isWorkspaceFile, PROJECT_FILES_CHANGED_EVENT, type ProjectScope } from '../services/projectFilesStore';
import { normalizeProjectScope } from '../services/projectStorageScope';
import type { CustomPetPreset } from '../services/customPetProjectsStore';

interface ProjectTreeViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  addonByTopicId?: Record<string, LangAddon>;
  onSelectTopic?: (topicId: string) => void;
  selectedTopicId?: string;
  scope?: ProjectScope;
  customPreset?: CustomPetPreset | null;
  route?: ProjectRoutePlan;
  onOpenRouteCheckpoint?: (checkpointId: string) => void;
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

export function ProjectTreeView(props:ProjectTreeViewProps) {
  const resolved=normalizeProjectScope(props.language.id,props.scope);
  if(props.route){
    if(props.route.langId!==props.language.id||props.route.projectId!==resolved.projectId)
      return <div className="card-subtle" role="alert">Маршрут не соответствует выбранному проекту.</div>;
    return <ProjectRouteTree key={JSON.stringify([resolved.learnerScope,resolved.projectId,props.language.id])}
      {...props} route={props.route} scope={resolved}/>;
  }
  return <LegacyProjectTreeView {...props}/>;
}
function ProjectRouteTree({route,scope,onOpenRouteCheckpoint,onSelectTopic,selectedTopicId}:ProjectTreeViewProps&{route:ProjectRoutePlan;scope:ProjectScope}){
  const state=useProjectRouteState(route,scope);
  const onOpen=onOpenRouteCheckpoint??(onSelectTopic?(id:string)=>{const topic=route.milestones.find(m=>m.id===id)?.topicIds[0];if(topic)onSelectTopic(topic);}:undefined);
  const selectedPath=route.milestones.find(stage=>stage.topicIds.includes(selectedTopicId??''))?.path;
  return <div className="card-subtle project-tree route-project-tree" data-testid="route-project-tree">
    <RouteFileGraph plan={route} state={state} selectedPath={selectedPath} onOpen={onOpen}/>
    <details><summary>Контрольные этапы</summary><RouteMilestones plan={route} state={state} onOpen={onOpen} compact/></details>
  </div>;
}
function LegacyProjectTreeView({
  language,
  solvedIds,
  addonByTopicId,
  onSelectTopic,
  selectedTopicId,
  scope,
  customPreset,
}: ProjectTreeViewProps) {
  const resolved = normalizeProjectScope(language.id, scope);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener(PROJECT_FILES_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(PROJECT_FILES_CHANGED_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, []);
  const tree = useMemo(
    () => buildProjectTree(language.id, language.topics, language.petProject.title, resolved.projectId),
    [language.id, language.topics, language.petProject.title, resolved.projectId],
  );
  const files = useMemo(() => getLanguageFiles(language.id, { learnerScope: resolved.learnerScope, projectId: resolved.projectId }), [language.id, resolved.learnerScope, resolved.projectId, revision, solvedIds]);
  const knownIds = new Set(language.topics.map(topic => topic.id));
  const retained = Object.values(files).filter(file => !knownIds.has(file.topicId) && !isWorkspaceFile(file));
  const workspace = Object.values(files).filter(isWorkspaceFile).sort((a,b)=>a.workspacePath.localeCompare(b.workspacePath,'en'));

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
    const isSolved = topic ? Boolean(files[topic.id]) : false;
    const skillCompleted = topic ? solvedIds.includes(topic.id) : false;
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
        className="mono project-file-row" aria-current={topic && topic.id===selectedTopicId ? 'true' : undefined} aria-label={topic?`${node.name}, этап ${(node.topicIndex ?? 0) + 1}${isSolved?', файл сохранён':skillCompleted?', тема изучена, файл не сохранён':''}`:undefined} title={node.path}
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
              этап {(node.topicIndex ?? 0) + 1}{isSolved ? ' · файл' : skillCompleted ? ' · изучено' : ''}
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
      <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '0 4px 8px' }}>План структуры. Галочка означает сохранённый файл именно этой цели; изучённая тема сама по себе файл не создаёт.</p>
      {tree.map((node) => renderNode(node, 0))}
      {workspace.length > 0 && <div style={{ padding: 8 }}><strong style={{ fontSize: 12 }}>Собственные файлы ({workspace.length})</strong>{workspace.map(file => <div key={file.topicId} className="mono" style={{ fontSize: 11, overflowWrap: 'anywhere' }}>workspace/{file.workspacePath} · сохранён</div>)}</div>}
      {retained.length > 0 && <div style={{ padding: 8 }}><strong style={{ fontSize: 12 }}>Сохранённые этапы отключённых дополнений ({retained.length})</strong>{retained.map(file => <div key={file.topicId} className="mono" style={{ fontSize: 11, overflowWrap: 'anywhere' }}>{file.topicId} · сохранён</div>)}</div>}
      {customPreset?.id === resolved.projectId && customPreset.spec.fileBlueprints.length > 0 && <div style={{ padding: 8 }}><strong style={{ fontSize: 12 }}>Каркас цели (TODO)</strong>{customPreset.spec.fileBlueprints.map(bp => <div className="mono" key={bp.path} style={{ fontSize: 11, overflowWrap: 'anywhere' }}>scaffold/{bp.path}</div>)}</div>}
    </div>
  );
}
