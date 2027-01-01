import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_NOTES, extractFlashcardsFromNote } from '../src/services/notesStore.ts';
import { INTERVIEW_TRACKS, IT_INTERVIEW_SPECIALIZATIONS } from '../src/data/interviewCatalog.ts';
import { FINANCE_BANK, BLITZ_BANK } from '../src/data/sprikiBanks.ts';

test('sample notes have unique IDs and substantive practice content', () => {
  assert.ok(STARTER_NOTES.length >= 8);
  assert.equal(new Set(STARTER_NOTES.map(n => n.id)).size, STARTER_NOTES.length);
  for (const note of STARTER_NOTES) {
    assert.ok(note.title.trim() && note.subject.trim() && note.content.length > 200);
    assert.ok(extractFlashcardsFromNote(note).length > 0, note.title);
  }
});

test('each interview track has balanced question count and structurally valid answers', () => {
  assert.equal(INTERVIEW_TRACKS.length, 6);
  const ids = new Set();
  assert.ok(IT_INTERVIEW_SPECIALIZATIONS.length >= 7);
  for (const track of [...INTERVIEW_TRACKS,...IT_INTERVIEW_SPECIALIZATIONS]) {
    assert.ok(track.questions.length >= 25, track.title);
    for (const question of track.questions) {
      assert.ok(!ids.has(question.id), question.id);
      ids.add(question.id);
      assert.ok(question.prompt && question.explanation, question.id);
      if (question.type === 'single') {
        assert.ok(question.correctIndex >= 0 && question.correctIndex < question.options.length, question.id);
      } else if (question.type === 'multi') {
        assert.ok(question.correctIndices.length > 0 && question.correctIndices.every(i => i >= 0 && i < question.options.length), question.id);
        assert.equal(new Set(question.correctIndices).size, question.correctIndices.length);
      } else if (question.type === 'ordering') {
        assert.ok(question.orderedItems.length > 1, question.id);
      } else if (question.type === 'matching') {
        assert.equal(new Set(question.pairs.map(p => p.left)).size, question.pairs.length, question.id);
        assert.equal(new Set(question.pairs.map(p => p.right)).size, question.pairs.length, question.id);
      } else if (question.type === 'code') {
        assert.ok(question.starterCode.trim() && question.hint.trim(), question.id);
      } else if (question.type === 'open') {
        assert.ok(question.rubric.length && question.modelAnswer.trim(), question.id);
      }
    }
  }
});

test('Spriki banks have unique IDs, distinct answer options and valid keys', () => {
  const all = [...FINANCE_BANK, ...BLITZ_BANK];
  assert.ok(FINANCE_BANK.length >= 31);
  assert.ok(BLITZ_BANK.length >= 56);
  assert.equal(new Set(all.map(q => q.id)).size, all.length);
  for (const q of all) {
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options).size, q.options.length, q.id);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length, q.id);
    assert.ok(q.explanation.trim(), q.id);
  }
});
