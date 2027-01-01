import { getAuthHeaders, observeAuthSessionResponse } from './authApi';

export interface CourseAsset {
  id: string;
  courseId: string;
  url: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
}
export const COURSE_ASSET_LIMIT = 25 * 1024 * 1024;
export const COURSE_ASSET_ACCEPT = '.pdf,.txt,.md,.png,.jpg,.jpeg,.webp,.mp3,.wav,.ogg,.mp4,.webm';
export function isInternalCourseAsset(url: string): boolean {
  return /^\/api\/course-assets\/[a-f0-9]{32}$/.test(url);
}

async function parseResponse<T>(response: Response): Promise<T> {
  await observeAuthSessionResponse(response);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Не удалось сохранить файл. Проверьте подключение к серверу.');
  return data as T;
}

export async function uploadCourseAsset(courseId: string, file: File): Promise<CourseAsset> {
  if (!file.size || file.size > COURSE_ASSET_LIMIT) throw new Error('Файл должен быть ненулевым и не больше 25 МБ.');
  const form = new FormData();
  form.set('course_id', courseId);
  form.set('file', file);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch('/api/course-assets', {
      method: 'POST', credentials: 'include', headers: getAuthHeaders(), body: form, signal: controller.signal,
    });
    const result = await parseResponse<CourseAsset>(response);
    if (!result || typeof result.url !== 'string' || !isInternalCourseAsset(result.url) || result.courseId !== courseId) throw new Error('Сервер вернул недоступный адрес файла.');
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Ответ хранилища не получен вовремя. Перед повтором проверьте список файлов курса.');
    throw error;
  } finally { window.clearTimeout(timeout); }
}
export async function listCourseAssets(courseId: string): Promise<CourseAsset[]> {
  const response = await fetch('/api/course-assets?course_id='+encodeURIComponent(courseId), {
    credentials: 'include', headers: getAuthHeaders(),
  });
  const data = await parseResponse<{assets: CourseAsset[]}>(response);
  if (!Array.isArray(data?.assets)) throw new Error('Не удалось получить список файлов курса.');
  return data.assets.filter(a => a && a.courseId === courseId && typeof a.url === 'string' && isInternalCourseAsset(a.url));
}
