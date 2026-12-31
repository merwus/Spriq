import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { getSubjectsForExam, getVariantSummaries, buildFullVariantTasks } from '../src/data/examCatalog.ts';
import { ALL_INTERVIEW_QUESTIONS } from '../src/data/interviewCatalog.ts';

test('authored exam sets have real task counts, stable keys, answers and no external attribution', () => {
  const ids = new Set();
  for (const exam of ['ege', 'oge']) {
    const subjects = getSubjectsForExam(exam);
    assert.ok(subjects.length >= 10);
    for (const subject of subjects) {
      const sets = getVariantSummaries(exam, subject.id);
      assert.ok(sets.length > 0, subject.id);
      for (const set of sets) {
        const tasks = buildFullVariantTasks(exam, subject.id, set);
        assert.equal(tasks.length, set.totalTasks);
        assert.equal(tasks.reduce((sum, task) => sum + task.maxPoints, 0), set.maxPrimary);
        assert.deepEqual(tasks, buildFullVariantTasks(exam, subject.id, set));
        for (const [i, task] of tasks.entries()) {
          assert.equal(task.taskNumber, i + 1);
          assert.equal(task.sourceName, 'Авторские задания Spriq');
          assert.equal(task.sourceUrl, '');
          assert.ok(!ids.has(task.id), task.id);
          ids.add(task.id);
          assert.ok(task.prompt.length > 12 && task.solutionText.length > 12, task.id);
          if (task.part === 1) {
            assert.ok(task.correctAnswer, task.id);
            if (task.options) assert.ok(task.options.includes(task.correctAnswer));
          } else {
            assert.equal(task.maxPoints, 0, 'Self-review is not an official or automatic score');
            assert.equal(task.correctAnswer, null);
          }
        }
      }
    }
  }
});

test('each generated profile mathematics key agrees with the coefficients in its prompt', () => {
  for (const v of getVariantSummaries('ege', 'math_prof')) {
    const [derivative] = buildFullVariantTasks('ege', 'math_prof', v);
    const parsed = derivative.prompt.match(/x² \+ (\d+)x в точке x = (\d+)/u);
    assert.ok(parsed);
    assert.equal(Number(derivative.correctAnswer), Number(parsed[1]) + 2 * Number(parsed[2]));
  }
});

test('the SQL interview reference produces the ordered module averages in the sandbox database', () => {
  const question = ALL_INTERVIEW_QUESTIONS.find(q => q.id === 'da_3');
  const source = readFileSync(new URL('../src/services/sqlRunner.ts', import.meta.url), 'utf8');
  const fixture = source.match(/(?:export )?const SEED_SQL = `([\s\S]+?)`;/);
  assert.ok(fixture, 'Expected the SQLite practice fixture');
  const database = new DatabaseSync(':memory:');
  try {
    database.exec(fixture[1]);
    const rows = database.prepare(question.sqlSolution).all().map(row => Object.values(row));
    assert.deepEqual(rows, [['math', 86.3], ['sql', 81.5], ['ege', 77.7]]);
    assert.equal(rows.map(row => row.join(' | ')).join('\n'), question.expectedOutput);
  } finally { database.close(); }
});
