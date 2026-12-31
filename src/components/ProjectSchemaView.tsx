import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  FileCode2,
  Layers,
  Sparkles,
} from 'lucide-react';
import type { LangAddon } from '../data/langAddonsCatalog';
import type { ProgLanguage } from '../data/programmingCurriculum';
import type { ProjectRoutePlan } from '../data/projectRoutes/types';
import { ProjectRouteSchemaView } from './ProjectRouteSchemaView';
import {
  assembleProjectFiles,
  getLanguageFiles,
  getTopicFilename,
  type ProjectScope,
} from '../services/projectFilesStore';
import { ProjectTreeView } from './ProjectTreeView';
import { SkillTreeView } from './SkillTreeView';
import type { CustomPetPreset } from '../services/customPetProjectsStore';
import { normalizeProjectScope } from '../services/projectStorageScope';

interface ProjectSchemaViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  scope?: ProjectScope;
  customPreset?: CustomPetPreset | null;
  route?: ProjectRoutePlan;
  onOpenRouteCheckpoint?: (checkpointId: string) => void;
  addons: LangAddon[];
  selectedAddonIds: string[];
  recommendedAddonIds?: string[];
  addonByTopicId: Record<string, LangAddon>;
  onToggleAddon: (addonId: string) => void;
  onOpenTopicPractice: (topicId: string) => void;
}

export function ProjectSchemaView(props: ProjectSchemaViewProps) {
  const scope = normalizeProjectScope(props.language.id, props.scope);
  if(props.route){
    if(props.route.langId!==props.language.id||props.route.projectId!==scope.projectId)
      return <section className="card" role="alert">Маршрут не соответствует выбранному проекту.</section>;
    return <ProjectRouteSchemaView key={JSON.stringify([scope.learnerScope, scope.projectId, props.language.id])}
      language={props.language} solvedIds={props.solvedIds} route={props.route} scope={scope}
      addons={props.addons} selectedAddonIds={props.selectedAddonIds} recommendedAddonIds={props.recommendedAddonIds}
      onToggleAddon={props.onToggleAddon} onOpenRouteCheckpoint={props.onOpenRouteCheckpoint}/>;
  }
  return <ProjectSchemaInner key={JSON.stringify([scope.learnerScope, scope.projectId, props.language.id])} {...props} scope={scope}/>;
}
function ProjectSchemaInner({
  language,
  solvedIds,
  scope,
  customPreset,
  addons,
  selectedAddonIds,
  recommendedAddonIds = [],
  addonByTopicId,
  onToggleAddon,
  onOpenTopicPractice,
}: ProjectSchemaViewProps & { scope: ProjectScope }) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = (event: Event) => {
      if (event.type === 'spriq:project-files-changed') {
        const detail = (event as CustomEvent<Partial<ProjectScope> & {langId?: string}>).detail;
        if (detail && (detail.learnerScope !== scope.learnerScope || detail.projectId !== scope.projectId || detail.langId !== language.id)) return;
      }
      setRevision(r => r + 1);
    };
    window.addEventListener('spriq:project-files-changed', refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('spriq:project-files-changed', refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [scope.learnerScope, scope.projectId, language.id]);
  const filesMap = useMemo(() => getLanguageFiles(language.id, scope),
    [language.id, scope.learnerScope, scope.projectId, solvedIds, revision]);
  const assembled = useMemo(() => assembleProjectFiles(language, solvedIds, scope, customPreset),
    [language, solvedIds, scope.learnerScope, scope.projectId, customPreset, revision]);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const lastCompletedIndex = assembled.lastCompletedIndex;
  const fileEntries = useMemo(() => language.topics.map((topic, idx) => {
    const saved = filesMap[topic.id] ?? null;
    const assembledFile = assembled.files.find(file => file.topicIndex === idx);
    return {
      topic, idx, saved,
      filename: assembledFile?.path ?? getTopicFilename(language, topic, idx, scope),
      isUserCreated: Boolean(saved),
      isSkipped: assembledFile?.origin === 'generated',
      generatedCode: assembledFile?.origin === 'generated' ? assembledFile.code : null,
      addon: addonByTopicId[topic.id] ?? null,
    };
  }), [language, filesMap, assembled, scope.learnerScope, scope.projectId, addonByTopicId]);

  const selectedViewer = useMemo(() => {
    if (fileEntries.length === 0) return null;
    if (selectedTopicId) {
      const found = fileEntries.find((e) => e.topic.id === selectedTopicId);
      if (found) return found;
    }
    if (lastCompletedIndex >= 0 && fileEntries[lastCompletedIndex]) {
      return fileEntries[lastCompletedIndex];
    }
    return null;
  }, [selectedTopicId, fileEntries, lastCompletedIndex]);

  const userCreatedCount = assembled.files.filter(file => file.origin === 'user').length;
  const skippedCount = assembled.files.filter(file => file.origin === 'generated').length;
  const addonTopicsCount = language.topics.filter((t) => Boolean(t.addonId)).length;
  const totalLines = assembled.files.reduce((sum, file) => sum + file.code.split('\n').length, 0);

  async function copyCode() {
    const codeText =
      selectedViewer?.saved?.code ??
      selectedViewer?.generatedCode ??
      selectedViewer?.topic.starterCode;
    if (!codeText) return;
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  const viewerCode =
    selectedViewer?.saved?.code ??
    selectedViewer?.generatedCode ??
    selectedViewer?.topic.starterCode ??
    '';

  return (
    <div className="project-schema" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Сводка */}
      <div
        className="card-subtle"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Layers size={16} color="var(--accent)" />
          <strong style={{ fontSize: 14 }}>
            Целевой проект: {language.petProject.title}
          </strong>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-accent tabular">
            Сохранено вами: {userCreatedCount}
          </span>
          {skippedCount > 0 && (
            <span className="badge badge-warning tabular">
              <Sparkles size={11} /> Каркасы: {skippedCount}
            </span>
          )}
          {addonTopicsCount > 0 && (
            <span className="badge badge-info tabular">
              Тем из дополнений: {addonTopicsCount}
            </span>
          )}
          <span className="badge mono tabular">Строк: {totalLines}</span>
        </div>
      </div>

      {/* Горизонтальное дерево развития слева направо (ВЫШЕ проводника) */}
      <div>
        <h3 className="section-title" style={{ marginBottom: 8 }}>
          Дерево развития технологий ({language.name} → дополнения курса)
        </h3>
        <SkillTreeView
          language={language}
          addons={addons}
          selectedAddonIds={selectedAddonIds}
          recommendedAddonIds={recommendedAddonIds}
          solvedIds={solvedIds}
          onToggleAddon={onToggleAddon}
        />
      </div>

      {/* Проводник файлов */}
      <div>
        <h3 className="section-title" style={{ marginBottom: 8 }}>Проводник файлов пет-проекта</h3><p className="learning-muted">Выберите файл, чтобы увидеть его код и продолжить работу.</p>
        <ProjectTreeView
          language={language}
          solvedIds={solvedIds}
          addonByTopicId={addonByTopicId}
          scope={scope}
          customPreset={customPreset}
          onSelectTopic={(id) => setSelectedTopicId(id)}
          selectedTopicId={selectedViewer?.topic.id}
        />
      </div>

      {assembled.files.some(file => file.topicIndex < 0 && file.origin === 'generated') && (
        <details className="card-subtle">
          <summary>Дополнительные каркасы плана проекта (ещё не реализованы)</summary>
          {assembled.files.filter(file => file.topicIndex < 0 && file.origin === 'generated').map(file => (
            <details key={file.path} style={{ marginTop: 10, overflowWrap: 'anywhere' }}>
              <summary><code>{file.path}</code> · каркас</summary>
              <pre className="mono" style={{ maxWidth: '100%', overflow: 'auto', whiteSpace: 'pre-wrap' }}>{file.code}</pre>
            </details>
          ))}
        </details>
      )}

      {assembled.files.some(file => file.topicIndex < 0 && file.origin === 'user' && !file.workspaceId) && (
        <details className="card-subtle">
          <summary>Сохранённые файлы прежних / отключённых этапов</summary>
          {assembled.files.filter(file => file.topicIndex < 0 && file.origin === 'user' && !file.workspaceId).map(file => (
            <details key={file.path} style={{ marginTop: 10, overflowWrap: 'anywhere' }}>
              <summary><code>{file.path}</code> · сохранённый код</summary>
              <pre className="mono" style={{ maxWidth: '100%', overflow: 'auto', whiteSpace: 'pre-wrap' }}>{file.code}</pre>
            </details>
          ))}
        </details>
      )}

      {assembled.files.some(file => file.origin === 'user' && file.workspaceId) && (
        <details className="card-subtle">
          <summary>Файлы рабочей области продукта</summary>
          {assembled.files.filter(file => file.origin === 'user' && file.workspaceId).map(file => (
            <details key={file.path} style={{ marginTop: 10, overflowWrap: 'anywhere' }}>
              <summary><code>{file.path}</code> · сохранённый код</summary>
              <pre className="mono" style={{ maxWidth: '100%', overflow: 'auto', whiteSpace: 'pre-wrap' }}>{file.code}</pre>
            </details>
          ))}
        </details>
      )}

      {/* Окно с кодом выбранного файла */}
      {selectedViewer ? (
        <div
          className="card project-file-preview learning-state-enter" key={selectedViewer.topic.id}
          style={{
            padding: 0,
            overflow: 'hidden',
            border: `1.5px solid ${selectedViewer.addon ? selectedViewer.addon.border : '#2a2f38'}`,
          }}
        >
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
              <FileCode2
                size={16}
                color={
                  selectedViewer.addon
                    ? selectedViewer.addon.color
                    : selectedViewer.isSkipped
                      ? '#fbbf24'
                      : '#2dd4bf'
                }
              />
              <strong className="mono" style={{ fontSize: 13 }}>
                {selectedViewer.filename}
              </strong>
              {selectedViewer.addon && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#263840',
                    border: `1px solid ${selectedViewer.addon.border}`,
                    color: '#e5f1f0',
                  }}
                >
                  {selectedViewer.addon.name}
                </span>
              )}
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
                  ? 'каркас · не выполнено'
                  : selectedViewer.isUserCreated
                    ? selectedViewer.saved?.verification === 'executed' ? 'сохранено · проверено в задаче' : selectedViewer.saved?.verification === 'type-checked' ? 'сохранено · компилятор, без запуска' : selectedViewer.saved?.verification === 'manual' ? 'сохранено · ручная отметка' : 'сохранено · без подтверждения'
                    : 'шаблон · не сохранён'}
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
            {viewerCode}
          </pre>
        </div>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: '26px 20px' }}>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 12px' }}>
            Нажмите на любой файл в проводнике выше или начните этап 1, чтобы увидеть код проекта.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onOpenTopicPractice(language.topics[0].id)}
          >
            Перейти к этапу 1 <ArrowRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
