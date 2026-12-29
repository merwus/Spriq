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
  const num = String(index + 1).padStart(2, '0');
  const slug = topic.id.replace(/^[a-z]+_/, '');
  if (lang.id === 'sql') return `queries/${num}_${slug}.sql`;
  if (lang.id === 'typescript') return `src/${num}_${slug}.ts`;
  if (lang.id === 'go') return `internal/${num}_${slug}.go`;
  if (lang.id === 'rust') return `src/${num}_${slug}.rs`;
  if (lang.id === 'cpp') return `src/${num}_${slug}.cpp`;
  if (lang.id === 'java') return `src/main/${num}_${slug}.java`;
  return `app/${num}_${slug}.py`;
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
