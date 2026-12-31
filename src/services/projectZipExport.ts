import { safeProjectPath, reserveProjectPath } from './projectPaths.ts';

/**
 * Генератор ZIP-архива (без внешних зависимостей, метод STORE)
 * для выгрузки готового пет-проекта и автосгенерированного README.md.
 */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val & 0xffff, true);
}

function u32(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

export interface ZipEntry {
  path: string;
  content: string;
}

export function buildZipBlob(entries: ZipEntry[]): Blob {
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 10_000) throw new Error('В архиве должен быть хотя бы один файл и не более 10 000 файлов.');
  const enc = new TextEncoder();
  const names = new Set<string>();
  const MAX_ZIP_SIZE = 64 * 1024 * 1024;
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = reserveProjectPath(entry.path, names);
    if (typeof entry.content !== 'string') throw new Error(`Недопустимое содержимое файла: ${cleanPath}`);
    if (entry.content.length > MAX_ZIP_SIZE) throw new Error('Архив слишком большой (максимум 64 МБ).');
    const nameBytes = enc.encode(cleanPath);
    const dataBytes = enc.encode(entry.content);
    if (offset + dataBytes.length + nameBytes.length * 2 + 76 > MAX_ZIP_SIZE) throw new Error('Архив слишком большой (максимум 64 МБ).');
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50); // local header signature
    u16(lv, 4, 20); // version needed
    u16(lv, 6, 0x0800); // UTF-8
    u16(lv, 8, 0); // STORE
    u16(lv, 10, 0);
    u16(lv, 12, 0x21); // 1980-01-01 (valid DOS date)
    u32(lv, 14, crc);
    u32(lv, 18, dataBytes.length);
    u32(lv, 22, dataBytes.length);
    u16(lv, 26, nameBytes.length);
    u16(lv, 28, 0);
    local.set(nameBytes, 30);

    localParts.push(local, dataBytes);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50); // central header signature
    u16(cv, 4, 20);
    u16(cv, 6, 20);
    u16(cv, 8, 0x0800); // UTF-8
    u16(cv, 10, 0);
    u16(cv, 12, 0);
    u16(cv, 14, 0x21);
    u32(cv, 16, crc);
    u32(cv, 20, dataBytes.length);
    u32(cv, 24, dataBytes.length);
    u16(cv, 28, nameBytes.length);
    u16(cv, 30, 0);
    u16(cv, 32, 0);
    u16(cv, 34, 0);
    u16(cv, 36, 0);
    u32(cv, 38, 0);
    u32(cv, 42, offset);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  if (offset + centralSize + 22 > MAX_ZIP_SIZE) throw new Error('Архив слишком большой (максимум 64 МБ).');
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50);
  u16(ev, 4, 0);
  u16(ev, 6, 0);
  u16(ev, 8, entries.length);
  u16(ev, 10, entries.length);
  u32(ev, 12, centralSize);
  u32(ev, 16, offset);
  u16(ev, 20, 0);

  return new Blob([...localParts, ...centralParts, end] as BlobPart[], { type: 'application/zip' });
}

export function triggerDownloadZip(filename: string, entries: ZipEntry[]): void {
  const name = safeProjectPath(filename.toLowerCase().endsWith('.zip') ? filename : `${filename}.zip`);
  if (name.includes('/')) throw new Error('Недопустимое имя файла архива.');
  const blob = buildZipBlob(entries);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  try { a.click(); } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
