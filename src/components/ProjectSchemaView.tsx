import { useMemo, useState } from 'react';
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
import {
  generateAdaptedCode,
  getLanguageFiles,
  getTopicFilename,
  type SavedCodeFile,
} from '../services/projectFilesStore';
import { ProjectTreeView } from './ProjectTreeView';
import { SkillTreeView } from './SkillTreeView';

interface ProjectSchemaViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  addons: LangAddon[];
  selectedAddonIds: string[];
  recommendedAddonIds?: string[];
  addonByTopicId: Record<string, LangAddon>;
  onToggleAddon: (addonId: string) => void;
  onOpenTopicPractice: (topicId: string) => void;
}

export function ProjectSchemaView({
  language,
  solvedIds,
  addons,
  selectedAddonIds,
  recommendedAddonIds = [],
  addonByTopicId,
  onToggleAddon,
  onOpenTopicPractice,
}: ProjectSchemaViewProps) {
  const filesMap = useMemo(
    () => getLanguageFiles(language.id),
    [language.id, solvedIds],
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Последний пройденный урок по объединённому списку (база + выбранные дополнения)
  const lastCompletedIndex = useMemo(() => {
    let last = -1;
    language.topics.forEach((t, idx) => {
      if (solvedIds.includes(t.id) || Boolean(filesMap[t.id])) {
        last = idx;
      }
    });
    return last;
  }, [language.topics, solvedIds, filesMap]);

  const fileEntries = useMemo(() => {
    return language.topics.map((topic, idx) => {
      const saved = filesMap[topic.id] ?? null;
      const isUserCreated = solvedIds.includes(topic.id) || Boolean(saved);
      const isSkipped = !isUserCreated && idx < lastCompletedIndex;
      const filename = getTopicFilename(language, topic, idx);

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
        filename,
        saved,
        isUserCreated,
        isSkipped,
        generatedCode,
        addon: addonByTopicId[topic.id] ?? null,
      };
    });
  }, [language, filesMap, solvedIds, lastCompletedIndex, addonByTopicId]);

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

  const reachedEntries =
    lastCompletedIndex >= 0 ? fileEntries.slice(0, lastCompletedIndex + 1) : [];
  const userCreatedCount = reachedEntries.filter((n) => n.isUserCreated).length;
  const skippedCount = reachedEntries.filter((n) => n.isSkipped).length;
  const addonTopicsCount = language.topics.filter((t) => Boolean(t.addonId)).length;
  const totalLines = reachedEntries.reduce(
    (sum, n) => sum + (n.saved?.lineCount ?? n.generatedCode?.split('\n').length ?? 0),
    0,
  );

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
            Создано пользователем: {userCreatedCount}
          </span>
          {skippedCount > 0 && (
            <span className="badge badge-warning tabular">
              <Sparkles size={11} /> Сгенерировано: {skippedCount}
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
          onSelectTopic={(id) => setSelectedTopicId(id)}
          selectedTopicId={selectedViewer?.topic.id}
        />
      </div>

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
