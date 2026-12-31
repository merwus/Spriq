/** Reject any path that could escape the archive or alias another member on Windows/macOS. */
export function safeProjectPath(path: unknown): string {
  if (typeof path !== 'string' || path.length === 0 || path.length > 240 ||
      /[\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>:"|?*]/.test(path)) {
    throw new Error('Недопустимый путь файла проекта.');
  }
  const normalized = path.normalize('NFC');
  const parts = normalized.split('/');
  const enc = new TextEncoder();
  for (const part of parts) {
    if (!part || enc.encode(part).length > 255 || part === '.' || part === '..' || /^\s|[.\s]$/u.test(part) ||
        /^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(part)) {
      throw new Error('Недопустимый путь файла проекта.');
    }
  }
  return normalized;
}
export function projectPathKey(path: string): string {
  return safeProjectPath(path).toLowerCase();
}

/** Reserve an exact filename; refuse file/dir collisions even on case-insensitive systems. */
export function reserveProjectPath(path: string, names: Set<string>): string {
  const clean = safeProjectPath(path);
  const key = projectPathKey(clean);
  if (names.has(key)) throw new Error(`Повторяющийся путь в проекте: ${clean}`);
  const pieces = key.split('/');
  for (let i = 1; i < pieces.length; i++) {
    if (names.has(pieces.slice(0, i).join('/'))) throw new Error(`Файл совпадает с директорией: ${clean}`);
  }
  for (const other of names) if (other.startsWith(key + '/')) throw new Error(`Файл совпадает с директорией: ${clean}`);
  names.add(key);
  return clean;
}

export function projectPathSegment(value: string, fallback = 'item'): string {
  const cleaned = value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 100);
  if (!cleaned || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)) return fallback;
  return cleaned;
}

/** Deterministically deconflict a generated path. Never silently rename ZIP input from a user. */
export function uniqueProjectPath(preferred: string, stableId: string, names: Set<string>): string {
  const path = safeProjectPath(preferred);
  try { return reserveProjectPath(path, names); } catch { /* use own distinct folder */ }
  const root = path.split('/')[0];
  const ext = path.split('/').at(-1)?.match(/\.[a-z0-9]{1,10}$/i)?.[0] ?? '.txt';
  const base = projectPathSegment(stableId, 'topic');
  for (let i = 0; i < 1000; i++) {
    const suffix = i === 0 ? '' : `_${i + 1}`;
    try { return reserveProjectPath(`${root}/lesson-files/${base}${suffix}${ext}`, names); }
    catch { /* collision; next candidate */ }
  }
  throw new Error('Не удалось подобрать уникальный путь файла проекта.');
}
