import { getProjectRootSlug, resolveProjectTopicPaths } from '../data/petProjectTrees.ts';
import type { ProgLangId, ProgLanguage, ProgTopic } from '../data/programmingCurriculum';
import type { CustomPetPreset } from './customPetProjectsStore';
import { safeProjectPath, uniqueProjectPath, reserveProjectPath, projectPathSegment } from './projectPaths.ts';
import {
  GUEST_SCOPE, legacyProjectId, normalizeProjectScope, readProjectRecord, writeProjectRecord, storageKey, isRecord, newProjectEntityId,
  type ProjectScope,
} from './projectStorageScope.ts';
export type { ProjectScope } from './projectStorageScope';

const LEGACY_FILES = 'spriq_saved_project_files_v1';
const PREFIX = 'spriq_saved_project_files_v2';
export const PROJECT_FILES_CHANGED_EVENT = 'spriq:project-files-changed';
const MAX_CODE_CHARS = 500_000;
export type ProjectFileVerification = 'executed' | 'type-checked' | 'manual' | 'legacy';
export interface SaveProjectFileOptions {
  verification: 'executed' | 'type-checked' | 'manual';
  assisted?: boolean;
}
export interface SavedCodeFile {
  langId: string;
  topicId: string;
  filename: string;
  code: string;
  updatedAt: string;
  lineCount: number;
  charCount: number;
  projectId?: string;
  verification?: ProjectFileVerification;
  assisted?: boolean;
  kind?: 'workspace';
  workspacePath?: string;
}
export interface SavedWorkspaceFile extends SavedCodeFile {
  kind: 'workspace';
  workspacePath: string;
  projectId: string;
  verification: 'manual';
}
const MAX_WORKSPACE_FILES = 100;
const WORKSPACE_EXT = /\.(?:html?|css|js|mjs|ts|json|txt|md|csv|py|sql|go|rs|cpp|c|h|hpp|java|toml|yaml|yml|xml)$/i;
const LANG_IDS: ProgLangId[] = ['python','sql','typescript','go','rust','cpp','java'];
export function safeWorkspacePath(path: unknown): string {
  const clean = safeProjectPath(path);
  if (clean.length > 150 || !WORKSPACE_EXT.test(clean)) throw new Error('Используйте относительный путь к текстовому файлу с разрешённым расширением (например index.html, styles.css, main.ts, notes.md), до 150 символов.');
  return clean;
}
export function isWorkspaceFile(file: SavedCodeFile): file is SavedWorkspaceFile {
  if (file.kind !== 'workspace' || !/^manual:[0-9a-f]{32}$/.test(file.topicId) || !safeId(file.projectId) || file.verification !== 'manual') return false;
  try { return safeWorkspacePath(file.workspacePath) === file.workspacePath &&
    file.filename === `${getProjectRootSlug(file.langId as ProgLangId, undefined, file.projectId)}/workspace/${file.workspacePath}`; }
  catch { return false; }
}
type FileStoreMap = Record<string, SavedCodeFile>;

const makeKey = (langId: string, projectId: string, topicId: string) => JSON.stringify([langId, projectId, topicId]);
const safeId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/.test(id);
export function isSavedProjectFile(value: unknown): value is SavedCodeFile {
  return isRecord(value) && safeId(value.langId) && safeId(value.topicId) &&
    typeof value.filename === 'string' && typeof value.code === 'string' &&
    typeof value.updatedAt === 'string' && typeof value.lineCount === 'number' && typeof value.charCount === 'number' &&
    (value.kind === 'workspace' ? isWorkspaceFile(value as unknown as SavedCodeFile) : value.kind === undefined && !value.topicId.startsWith('manual:'));
}

function readV2(learnerScope: string, strict = false): FileStoreMap {
  const raw = readProjectRecord(storageKey(PREFIX, learnerScope), strict) ?? {};
  const out: FileStoreMap = Object.create(null) as FileStoreMap;
  for (const [key, val] of Object.entries(raw)) {
    if (!isSavedProjectFile(val) || !safeId(val.projectId) || key !== makeKey(val.langId, val.projectId, val.topicId)) {
      if (strict) throw new Error('Хранилище файлов проекта повреждено. Изменения не записаны.');
      continue;
    }
    out[key] = val;
  }
  return out;
}

function readLegacy(langId: string, scope: ProjectScope): Record<string, SavedCodeFile> {
  const out: Record<string, SavedCodeFile> = Object.create(null) as Record<string, SavedCodeFile>;
  if (scope.learnerScope !== GUEST_SCOPE || scope.projectId !== legacyProjectId(langId)) return out;
  const raw = readProjectRecord(LEGACY_FILES) ?? {};
  for (const [key, value] of Object.entries(raw)) {
    if (!isSavedProjectFile(value) || value.kind === 'workspace' || value.langId !== langId || key !== `${langId}::${value.topicId}`) continue;
    out[value.topicId] = {
      ...value, projectId: scope.projectId, verification: 'legacy',
      lineCount: value.code.split('\n').length, charCount: value.code.length,
    };
  }
  return out;
}

export function getTopicFilename(lang: ProgLanguage, topic: ProgTopic, index: number, scope?: ProjectScope): string {
  const projectId = normalizeProjectScope(lang.id, scope).projectId;
  const topics = lang.topics.some(t => t.id === topic.id) ? lang.topics : [...lang.topics, topic];
  return resolveProjectTopicPaths(lang.id, topics, lang.petProject.title, projectId).get(topic.id) ??
    `${getProjectRootSlug(lang.id, lang.petProject.title, projectId)}/lesson-files/${projectPathSegment(topic.id, `topic_${index + 1}`)}.${projectPathSegment(lang.fileExt.replace(/^\./, ''), 'txt')}`;
}

export function saveProjectFile(
  lang: ProgLanguage,
  topic: ProgTopic,
  index: number,
  code: string,
  scope?: ProjectScope,
  options: SaveProjectFileOptions = { verification: 'manual' },
): SavedCodeFile {
  if (!safeId(lang.id) || !safeId(topic.id) || topic.id.startsWith('manual:') || !lang.topics.some(t => t.id === topic.id) || typeof code !== 'string') {
    throw new Error('Файл не относится к выбранному учебному проекту.');
  }
  if (code.length > MAX_CODE_CHARS) throw new Error('Файл слишком большой (максимум 500 000 символов). Сохраните локальную копию.');
  if (!['executed', 'type-checked', 'manual'].includes(options.verification)) throw new Error('Неизвестный способ проверки файла.');
  const resolved = normalizeProjectScope(lang.id, scope);
  const map = readV2(resolved.learnerScope, true);
  const entry: SavedCodeFile = {
    langId: lang.id, topicId: topic.id, projectId: resolved.projectId,
    filename: getTopicFilename(lang, topic, index, resolved),
    code, updatedAt: new Date().toISOString(), lineCount: code.split('\n').length, charCount: code.length,
    verification: options.verification, assisted: Boolean(options.assisted),
  };
  map[makeKey(lang.id, resolved.projectId, topic.id)] = entry;
  writeProjectRecord(storageKey(PREFIX, resolved.learnerScope), map);
  if (typeof window.dispatchEvent === 'function') window.dispatchEvent(new CustomEvent(PROJECT_FILES_CHANGED_EVENT, {
    detail: { ...resolved, langId: lang.id, topicId: topic.id },
  }));
  return entry;
}

/** Manually authored workspace files are separate from course completion and lesson paths. */
export function getWorkspaceFiles(langId: string, scope?: ProjectScope): SavedWorkspaceFile[] {
  return Object.values(getLanguageFiles(langId, scope)).filter(isWorkspaceFile)
    .sort((a,b) => a.workspacePath.localeCompare(b.workspacePath, 'en'));
}
export function saveWorkspaceFile(
  langId: ProgLangId,
  scope: ProjectScope,
  path: string,
  code: string,
  existingId?: string,
): SavedWorkspaceFile {
  if (!scope || !LANG_IDS.includes(langId) || typeof code !== 'string') throw new Error('Выберите проект и допустимое содержимое файла.');
  const resolved = normalizeProjectScope(langId, scope);
  const workspacePath = safeWorkspacePath(path);
  if (code.length > MAX_CODE_CHARS) throw new Error('Файл слишком большой (максимум 500 000 символов). Сохраните локальную копию.');
  const map = readV2(resolved.learnerScope, true);
  const files = Object.values(map).filter((file): file is SavedWorkspaceFile => file.langId === langId && file.projectId === resolved.projectId && isWorkspaceFile(file));
  const existing = existingId ? files.find(file => file.topicId === existingId) : undefined;
  if (existingId && !existing) throw new Error('Собственный файл не найден в выбранном проекте.');
  if (!existing && files.length >= MAX_WORKSPACE_FILES) throw new Error('В рабочей области не более 100 собственных файлов.');
  const names = new Set<string>();
  for (const file of files) if (file.topicId !== existing?.topicId) reserveProjectPath(file.workspacePath, names);
  // A new file never silently overwrites another; editing/renaming requires the existing ID.
  reserveProjectPath(workspacePath, names);
  const root = getProjectRootSlug(langId, undefined, resolved.projectId);
  const filename = safeProjectPath(`${root}/workspace/${workspacePath}`);
  const entry: SavedWorkspaceFile = {
    langId, projectId: resolved.projectId,
    topicId: existing?.topicId ?? newProjectEntityId('manual').replace(/^manual_/, 'manual:'),
    kind:'workspace', workspacePath, filename, code,
    updatedAt:new Date().toISOString(), lineCount:code.split('\n').length, charCount:code.length,
    verification:'manual', assisted:false,
  };
  map[makeKey(langId,resolved.projectId,entry.topicId)] = entry;
  writeProjectRecord(storageKey(PREFIX,resolved.learnerScope),map);
  if (typeof window.dispatchEvent === 'function') window.dispatchEvent(new CustomEvent(PROJECT_FILES_CHANGED_EVENT,{
    detail:{ ...resolved, langId, topicId:entry.topicId },
  }));
  return entry;
}
export function removeWorkspaceFile(langId: ProgLangId, scope: ProjectScope, fileId: string): void {
  if (!scope || !LANG_IDS.includes(langId)) throw new Error('Выберите проект.');
  const resolved = normalizeProjectScope(langId, scope);
  const map = readV2(resolved.learnerScope,true);
  const key = makeKey(langId,resolved.projectId,fileId);
  const file = map[key];
  if (!file || !isWorkspaceFile(file)) throw new Error('Собственный файл не найден в выбранном проекте.');
  delete map[key];
  writeProjectRecord(storageKey(PREFIX,resolved.learnerScope),map);
  if (typeof window.dispatchEvent === 'function') window.dispatchEvent(new CustomEvent(PROJECT_FILES_CHANGED_EVENT,{
    detail:{...resolved,langId,topicId:fileId},
  }));
}

export function getProjectFile(langId: string, topicId: string, scope?: ProjectScope): SavedCodeFile | null {
  return getLanguageFiles(langId, scope)[topicId] ?? null;
}

export function getLanguageFiles(langId: string, scope?: ProjectScope): Record<string, SavedCodeFile> {
  const resolved = normalizeProjectScope(langId, scope);
  const out = readLegacy(langId, resolved);
  for (const val of Object.values(readV2(resolved.learnerScope))) {
    if (val.langId === langId && val.projectId === resolved.projectId) out[val.topicId] = val;
  }
  return out;
}

export function getPreviousWorkingFile(lang: ProgLanguage, currentIndex: number, scope?: ProjectScope): SavedCodeFile | null {
  const files = getLanguageFiles(lang.id, scope);
  for (let i = Math.min(currentIndex - 1, lang.topics.length - 1); i >= 0; i--) {
    const saved = files[lang.topics[i].id];
    if (saved && saved.code.trim()) return saved;
  }
  return null;
}

export interface AssembledProjectFile {
  path: string;
  code: string;
  origin: 'user' | 'generated';
  topicIndex: number;
  topicTitle: string;
  verification?: ProjectFileVerification;
  assisted?: boolean;
  workspacePath?: string;
  workspaceId?: string;
}

/** Missing files are explicit TODOs, never hidden reference answers or copied user code. */
export function generateAdaptedCode(
  lang: ProgLanguage, topic: ProgTopic, idx: number, prevUserFile: SavedCodeFile | null,
  customPreset?: CustomPetPreset | null,
): string {
  const comment = lang.id === 'python' ? '#' : lang.id === 'sql' ? '--' : '//';
  const lines = [
    `SPRIQ: заготовка (не выполненная работа), этап ${idx + 1}: ${topic.title}.`,
    customPreset?.spec.problem ? `Сценарий цели: ${customPreset.spec.problem}` : `Цель: ${lang.petProject.title}`,
    prevUserFile ? `Ранее сохранённый этап: ${prevUserFile.topicId}. Не копируется автоматически.` : '',
    `TODO: ${topic.taskPrompt}`,
    'Реализуйте собственное решение и проверьте его. Этот файл не проверялся и не готов к запуску.',
  ].filter(Boolean);
  return lines.flatMap(line => line.split(/\r?\n/)).map(line => `${comment} ${line.replace(/\u0000/g, '')}`).join('\n') + '\n';
}

/**
 * Course completion is learner skill progress, not evidence that a different goal has code.
 * Only actual snapshots identify this project's completed files. Keep disabled add-on/retired
 * topic files and report them separately. Generated gaps and optional blueprints are labelled.
 */
export function assembleProjectFiles(
  lang: ProgLanguage,
  _solvedIds: string[],
  scope?: ProjectScope,
  customPreset?: CustomPetPreset | null,
): { lastCompletedIndex: number; files: AssembledProjectFile[] } {
  const resolved = normalizeProjectScope(lang.id, scope);
  const filesMap = getLanguageFiles(lang.id, resolved);
  const paths = resolveProjectTopicPaths(lang.id, lang.topics, lang.petProject.title, resolved.projectId);
  let last = -1;
  lang.topics.forEach((topic, idx) => { if (filesMap[topic.id]) last = idx; });
  const result: AssembledProjectFile[] = [];
  const names = new Set<string>();
  const root = getProjectRootSlug(lang.id, lang.petProject.title, resolved.projectId);
  for (const reserved of ['README.md','SPRIQ_MANIFEST.json','pyproject.toml','package.json','tsconfig.json','go.mod','Cargo.toml','CMakeLists.txt','pom.xml','schema/00_attempts.sql','config/db.env.example','tests/test_smoke.py','configs/app.yaml','samples/input.txt','tests/smoke.cpp','src/main/resources/application.properties']) {
    reserveProjectPath(`${root}/${reserved}`, names);
  }
  let previous: SavedCodeFile | null = null;
  for (let i = 0; i <= last; i++) {
    const topic = lang.topics[i];
    const saved = filesMap[topic.id];
    const path = uniqueProjectPath(paths.get(topic.id)!, topic.id, names);
    if (saved) {
      result.push({ path, code: saved.code, origin: 'user', topicIndex: i, topicTitle: topic.title, verification: saved.verification ?? 'legacy', assisted: saved.assisted });
      previous = saved;
    } else {
      result.push({ path, code: generateAdaptedCode(lang, topic, i, previous, customPreset), origin: 'generated', topicIndex: i, topicTitle: topic.title });
    }
  }
  for (const file of Object.values(filesMap).filter(isWorkspaceFile).sort((a,b)=>a.workspacePath.localeCompare(b.workspacePath,'en'))) {
    const path = reserveProjectPath(file.filename,names);
    result.push({ path, code:file.code, origin:'user', topicIndex:-1, topicTitle:`Собственный файл: ${file.workspacePath}`, verification:'manual', assisted:false, workspacePath:file.workspacePath, workspaceId:file.topicId });
  }
  const known = new Set(lang.topics.map(t => t.id));
  for (const saved of Object.values(filesMap).filter(file => !known.has(file.topicId) && !isWorkspaceFile(file)).sort((a,b) => a.topicId.localeCompare(b.topicId, 'en'))) {
    let ext = projectPathSegment(lang.fileExt.replace(/^\./, ''), 'txt');
    try {
      const match = safeProjectPath(saved.filename).match(/\.([A-Za-z0-9]{1,10})$/);
      if (match) ext = match[1];
    } catch { /* never export unsafe legacy paths */ }
    const path = uniqueProjectPath(`${root}/retained/${projectPathSegment(saved.topicId,'topic')}.${ext}`, saved.topicId, names);
    result.push({ path, code: saved.code, origin: 'user', topicIndex: -1, topicTitle: `Сохранённый этап: ${saved.topicId}`, verification: saved.verification ?? 'legacy', assisted: saved.assisted });
  }
  if (customPreset && customPreset.id === resolved.projectId && customPreset.langId === lang.id) {
    for (const bp of customPreset.spec.fileBlueprints) {
      try {
        const path = uniqueProjectPath(`${root}/scaffold/${safeProjectPath(bp.path)}`, bp.path, names);
        result.push({ path, code: bp.starterSnippet, origin: 'generated', topicIndex: -1, topicTitle: `Каркас: ${bp.role}` });
      } catch { /* damaged imported blueprint paths never escape the archive */ }
    }
  }
  return { lastCompletedIndex: last, files: result };
}
