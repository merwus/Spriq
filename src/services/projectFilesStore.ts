import { getRealProjectPath } from '../data/petProjectTrees';
import type { ProgLanguage, ProgTopic } from '../data/programmingCurriculum';

const FILES_KEY = 'spriq_saved_project_files_v1';

export interface SavedCodeFile {
  langId: string;
  topicId: string;
  filename: string;
  code: string;
  updatedAt: string;
  lineCount: number;
  charCount: number;
}

type FileStoreMap = Record<string, SavedCodeFile>;

function makeKey(langId: string, topicId: string): string {
  return `${langId}::${topicId}`;
}

export function getTopicFilename(lang: ProgLanguage, topic: ProgTopic, index: number): string {
  return getRealProjectPath(lang.id, topic, index, lang.petProject.title);
}

function readAll(): FileStoreMap {
  try {
    const raw = window.localStorage.getItem(FILES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as FileStoreMap;
  } catch {
    return {};
  }
}

export function saveProjectFile(
  lang: ProgLanguage,
  topic: ProgTopic,
  index: number,
  code: string,
): SavedCodeFile {
  const map = readAll();
  const key = makeKey(lang.id, topic.id);
  const entry: SavedCodeFile = {
    langId: lang.id,
    topicId: topic.id,
    filename: getTopicFilename(lang, topic, index),
    code,
    updatedAt: new Date().toISOString(),
    lineCount: code.split('\n').length,
    charCount: code.length,
  };
  map[key] = entry;
  try {
    window.localStorage.setItem(FILES_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
  return entry;
}

export function getProjectFile(langId: string, topicId: string): SavedCodeFile | null {
  const map = readAll();
  return map[makeKey(langId, topicId)] ?? null;
}

export function getLanguageFiles(langId: string): Record<string, SavedCodeFile> {
  const map = readAll();
  const out: Record<string, SavedCodeFile> = {};
  for (const val of Object.values(map)) {
    if (val.langId === langId) out[val.topicId] = val;
  }
  return out;
}

/**
 * Возвращает рабочий код пользователя из предыдущего завершённого этапа,
 * чтобы в новом задании он мог ДОПИСЫВАТЬ свой собственный код.
 */
export function getPreviousWorkingFile(
  lang: ProgLanguage,
  currentIndex: number,
): SavedCodeFile | null {
  if (currentIndex <= 0) return null;
  // SQL-запросы обычно самодостаточны, но для остальных языков наследуем код
  for (let i = currentIndex - 1; i >= 0; i--) {
    const prevTopic = lang.topics[i];
    const saved = getProjectFile(lang.id, prevTopic.id);
    if (saved && saved.code.trim().length > 0) return saved;
  }
  return null;
}

export interface AssembledProjectFile {
  path: string;
  code: string;
  origin: 'user' | 'generated';
  topicIndex: number;
  topicTitle: string;
}

export function generateAdaptedCode(
  lang: ProgLanguage,
  topic: ProgTopic,
  idx: number,
  prevUserFile: SavedCodeFile | null,
): string {
  const comment = lang.id === 'python' ? '#' : lang.id === 'sql' ? '--' : '//';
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

/**
 * Собирает ВСЕ файлы пет-проекта до последнего пройденного урока включительно:
 * и созданные пользователем, и автоматически сгенерированные для пропущенных этапов.
 */
export function assembleProjectFiles(
  lang: ProgLanguage,
  solvedIds: string[],
): { lastCompletedIndex: number; files: AssembledProjectFile[] } {
  const filesMap = getLanguageFiles(lang.id);
  let last = -1;
  lang.topics.forEach((t, idx) => {
    if (solvedIds.includes(t.id) || Boolean(filesMap[t.id])) {
      last = idx;
    }
  });
  if (last < 0) return { lastCompletedIndex: -1, files: [] };

  const files: AssembledProjectFile[] = [];
  for (let i = 0; i <= last; i++) {
    const topic = lang.topics[i];
    const path = getTopicFilename(lang, topic, i);
    const saved = filesMap[topic.id];

    if (saved) {
      files.push({
        path,
        code: saved.code,
        origin: 'user',
        topicIndex: i,
        topicTitle: topic.title,
      });
    } else {
      let prevUserFile: SavedCodeFile | null = null;
      for (let j = i - 1; j >= 0; j--) {
        const candidate = filesMap[lang.topics[j].id];
        if (candidate) {
          prevUserFile = candidate;
          break;
        }
      }
      files.push({
        path,
        code: generateAdaptedCode(lang, topic, i, prevUserFile),
        origin: 'generated',
        topicIndex: i,
        topicTitle: topic.title,
      });
    }
  }

  return { lastCompletedIndex: last, files };
}
