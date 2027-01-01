import test from 'node:test';
import assert from 'node:assert/strict';
import { uploadDefenseDocument } from '../src/services/api.ts';

const upload = (bytes, filename='Реферат.txt') => uploadDefenseDocument(new File([bytes], filename));

test('local defense documents preserve UTF-8/BOM, Windows-1251 and UTF-16 Russian text offline', async () => {
  const expected = 'Привет';
  const le = Buffer.from(expected, 'utf16le');
  const encodings = [
    expected,
    Buffer.from('\uFEFF' + expected),
    Buffer.concat([Buffer.from([255,254]),le]),
    Buffer.concat([Buffer.from([254,255]),Buffer.from(le).swap16()]),
    Uint8Array.from([207,240,232,226,229,242]),
  ];
  for (const bytes of encodings) assert.deepEqual(await upload(bytes), {
    documentName: 'Реферат.txt', text: expected, charCount: expected.length,
  });
});

test('local defense validation rejects blank, binary and oversized inputs before expensive work', async () => {
  await assert.rejects(upload(''), /Файл пуст/);
  await assert.rejects(upload(' \r\n'), /нет текста/);
  await assert.rejects(upload('текст\0'), /UTF-8/);
  const clipped = await upload('🌍'.repeat(99_999) + 'Яabc');
  assert.equal(clipped.text, '🌍'.repeat(99_999) + 'Я');
  assert.equal(clipped.truncated, true);
  assert.equal(clipped.charCount, 100_000);
  await assert.rejects(uploadDefenseDocument({size:10*1024*1024+1}), /10 МБ/);
  const result = await upload('🌍'.repeat(100_000));
  assert.equal(result.charCount,100_000);
  assert.equal(Array.from(result.text).length,100_000);
});
