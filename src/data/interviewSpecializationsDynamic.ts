import type { InterviewTrack } from './interviewCatalog.ts';
import { python } from './interviewDynamic/python.ts';
import { sql } from './interviewDynamic/sql.ts';
import { typescript } from './interviewDynamic/typescript.ts';
import { javascript } from './interviewDynamic/javascript.ts';

function track(key: string, title: string, subtitle: string, questions: InterviewTrack['questions']): InterviewTrack {
  return { id:'it_'+key, title, subtitle, questions, accent:'#0b5d6b', softBg:'rgba(11,93,107,0.10)', border:'rgba(11,93,107,0.32)' };
}
export const IT_DYNAMIC_SPECIALIZATIONS: InterviewTrack[] = [
  track('python','Python','Структуры данных, итераторы, asyncio и надёжность сервисов',python),
  track('javascript','JavaScript','Язык в исполнении, асинхронность, браузер и отзывчивый интерфейс',javascript),
  track('typescript','TypeScript','Контракты, сужение типов, границы данных и публичные API',typescript),
  track('sql','SQL','Запросы и окна в SQLite, моделирование и транзакции PostgreSQL',sql),
];
