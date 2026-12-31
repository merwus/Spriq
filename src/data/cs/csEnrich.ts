import { casebook } from './casebook.ts';
import type { CsLesson, CsWorkshop, TaughtCsLesson } from './csTypes';
import { workshops as algo } from './algoWorkshops.ts';
import { workshops as prin } from './prinWorkshops.ts';
import { workshops as pat } from './patWorkshops.ts';
import { workshops as sys } from './sysWorkshops.ts';
import { workshops as eng } from './engWorkshops.ts';
import { workshops as capstone } from './capstoneWorkshops.ts';

const all = [...algo, ...prin, ...pat, ...sys, ...eng, ...capstone];
const byId = new Map<string, CsWorkshop>(all.map(w => [w.id, w]));
if (byId.size !== all.length) throw new Error('В практикумах CS повторяется ID');

export function enrichCsLessons(lessons: CsLesson[]): TaughtCsLesson[] {
  return lessons.map(lesson => {
    const workshop = byId.get(lesson.id);
    if (!workshop) throw new Error('Нет самостоятельной работы для ' + lesson.id);
    const extension = casebook[lesson.id];
    if (!extension) throw new Error('Нет задачи на перенос для ' + lesson.id);
    return { ...lesson, workshop, extension, quiz: [...lesson.quiz, workshop.transfer] };
  });
}

// В вводе могут встречаться полноширинные буквы, разный регистр и пробелы по краям.
// Не отбрасываем знаки, порядок букв и внутренние пробелы: они могут менять ответ.
export function acceptsCsAnswer(drill: CsWorkshop['drill'], input: string): boolean {
  const norm = (v: string) => v.normalize('NFKC').trim().toLowerCase().replace(/\u2212/g, '-');
  const value = norm(input);
  return value !== '' && drill.accepted.some(answer => norm(answer) === value);
}
