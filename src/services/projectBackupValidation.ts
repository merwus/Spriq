import { validateProjectRouteBackup, PROJECT_ROUTE_STORE_PREFIX } from './projectRouteStore.ts';
import { isRecord, validProjectId } from './projectStorageScope.ts';
import { decodeCustomPresetMap } from './customPetProjectsStore.ts';
import { reserveProjectPath } from './projectPaths.ts';
import { isSavedProjectFile, isWorkspaceFile } from './projectFilesStore.ts';

const LANGS = ['python', 'sql', 'typescript', 'go', 'rust', 'cpp', 'java'];
export function validateProjectBackupValue(prefix: string, value: unknown): boolean {
  if (!isRecord(value)) return false;
  try {
    if (prefix === PROJECT_ROUTE_STORE_PREFIX) return validateProjectRouteBackup(value);
    if (prefix === 'spriq_saved_project_files_v2') {
      const workspaces = new Map<string, Set<string>>();
      return Object.entries(value).every(([key, file]) => {
        if (!isSavedProjectFile(file) || !validProjectId(file.projectId) || !LANGS.includes(file.langId) ||
            file.code.length > 500_000 ||
            !['executed', 'type-checked', 'manual', 'legacy', undefined].includes(file.verification) ||
            (file.assisted !== undefined && typeof file.assisted !== 'boolean')) return false;
        if (isWorkspaceFile(file)) {
          const group=JSON.stringify([file.langId,file.projectId]);
          const names=workspaces.get(group) ?? new Set<string>();
          if (names.size >= 100) return false;
          reserveProjectPath(file.workspacePath,names);
          workspaces.set(group,names);
        }
        return key === JSON.stringify([file.langId,file.projectId,file.topicId]);
      });
    }
    if (prefix === 'spriq_custom_pet_projects_v2') {
      const active = decodeCustomPresetMap(value.active, true);
      const archived = decodeCustomPresetMap(value.archived, true);
      if (!isRecord(value.active) || !isRecord(value.archived)) return false;
      if ([...Object.keys(value.active), ...Object.keys(value.archived)].some(k => !LANGS.includes(k))) return false;
      return LANGS.every(key => {
        const lang = key as keyof typeof active;
        const ids = [...(active[lang] ?? []), ...(archived[lang] ?? [])].map(p => p.id);
        return new Set(ids).size === ids.length;
      });
    }
    if (prefix === 'spriq_selected_pet_project_v2') {
      return Object.entries(value).every(([langId,id]) => LANGS.includes(langId) && validProjectId(id));
    }
  } catch { return false; }
  return false;
}
