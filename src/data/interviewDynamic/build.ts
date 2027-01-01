import type { InterviewQuestion } from '../interviewCatalog.ts';

type Level = 'Junior' | 'Middle' | 'Senior';
type Lang = 'python' | 'javascript' | 'typescript';
export const J: Level = 'Junior', M: Level = 'Middle', S: Level = 'Senior';
// Only authored numeric fixtures are allowed here; module labels are fixed literals.
type Attempt = [id:number, user:number, module:'sql'|'math'|'ege', score:number];
const sqlFixtures: Record<string, Array<[string, Attempt[]]>> = {
  passed: [
    ['Порог включительно и две попытки одного участника',[[8,7,'sql',85],[1,7,'math',100],[3,12,'sql',84],[9,17,'ege',85]]],
    ['Никто не достиг порога',[[11,42,'sql',0],[2,1,'ege',84]]],
  ],
  latest: [
    ['Последний балл ниже максимального',[[6,1,'sql',10],[2,1,'sql',97],[3,2,'sql',44],[1,1,'ege',4],[7,2,'ege',99]]],
    ['Одинаковые баллы разных пользователей и модулей',[[1,8,'sql',55],[9,7,'sql',55],[2,8,'math',55],[10,7,'sql',55]]],
  ],
  improvement: [
    ['Рост после снижения и одинаковые соседние оценки',[[6,9,'sql',99],[1,9,'sql',90],[3,9,'sql',20],[7,9,'sql',99],[4,2,'sql',7],[5,9,'math',10]]],
    ['Две серии: нет улучшений',[[1,2,'sql',90],[7,2,'sql',90],[2,3,'sql',50],[8,3,'sql',10]]],
  ],
};
function fixtures(key:string) {
  return sqlFixtures[key].map(([name,rows])=>({name,seed:
    'DELETE FROM attempts; INSERT INTO attempts (id,user_id,module,score) VALUES '+
    rows.map(([id,user,module,score]) => `(${id},${user},'${module}',${score})`).join(',')+';'
  }));
}
type SqlWithFixtures = Extract<InterviewQuestion,{type:'code'}> & {sqlCases:Array<{name:string;seed:string}>};
export function bank(id: string) {
  function base(key: string, level: Level, competency: string, prompt: string, explanation: string) {
    return { id: id + '_' + key, level, competency, prompt, explanation, tags: [id.replace('it_', ''), competency] };
  }
  return {
    one(k: string, l: Level, c: string, p: string, choices: string[], correctIndex: number, why: string): InterviewQuestion {
      return { ...base(k, l, c, p, why), type: 'single', options: choices, correctIndex };
    },
    many(k: string, l: Level, c: string, p: string, choices: string[], correctIndices: number[], why: string): InterviewQuestion {
      return { ...base(k, l, c, p, why), type: 'multi', options: choices, correctIndices };
    },
    pair(k: string, l: Level, c: string, p: string, pairs: [string, string][], why: string): InterviewQuestion {
      return { ...base(k, l, c, p, why), type: 'matching', pairs: pairs.map(([left,right]) => ({left,right})) };
    },
    open(k: string, l: Level, c: string, p: string, rubric: string[], modelAnswer: string, why: string): InterviewQuestion {
      return { ...base(k, l, c, p, why), type: 'open', minWords: 12, keywords: [], rubric, modelAnswer };
    },
    code(k: string, l: Level, c: string, p: string, lang: Lang, starterCode: string, testCode: string, hint: string, why: string): InterviewQuestion {
      return { ...base(k, l, c, p, why), type: 'code', lang, starterCode, testCode, expectedOutput: '', hint };
    },
    sql(k: string, l: Level, c: string, p: string, sqlSolution: string, hint: string, why: string): SqlWithFixtures {
      return { ...base(k, l, c, 'Таблица attempts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, module TEXT NOT NULL, score INTEGER NOT NULL). '+p, why),
        type: 'code', lang: 'sql', expectedOutput: '', starterCode: '-- Напишите один запрос SELECT или WITH … SELECT\n', sqlSolution, sqlCases:fixtures(k), hint };
    },
  };
}
