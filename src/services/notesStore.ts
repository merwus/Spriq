import {accountOrLegacy,editedStudy} from './privateStudyKey.ts';
export type NoteSourceKind = 'text' | 'image' | 'audio' | 'video' | 'document';

export interface StudyNote {
  id: string;
  title: string;
  subject: string;
  tags: string[];
  content: string;
  sourceKind: NoteSourceKind;
  sourceName?: string;
  customPrompt?: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteFlashcard {
  id: string;
  noteId: string | null;
  subject: string;
  front: string;
  back: string;
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: number;
}

const NOTES_KEY = 'spriq_study_notes_v1';
const CARDS_KEY = 'spriq_note_flashcards_v1';
export const noteKeys=(scope='guest')=>[accountOrLegacy(scope,NOTES_KEY,'notes','all'),accountOrLegacy(scope,CARDS_KEY,'flashcards','all')];
const DAY_MS = 86_400_000;

export const STARTER_NOTES: StudyNote[] = [
  {
    id: 'note_starter_algo',
    title: 'Алгоритмы: асимптотика и базовые структуры',
    subject: 'Информатика',
    tags: ['алгоритмы', 'собеседование', 'big-o'],
    sourceKind: 'text',
    pinned: true,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    content: `# Алгоритмы и сложность (шпаргалка)

## Определения и термины
- **Big-O (O-большое)** — верхняя асимптотическая оценка роста времени или памяти при увеличении входа N.
- **Бинарный поиск** — поиск в отсортированном массиве делением интервала пополам за \`O(log N)\`.
- **Хеш-таблица** — структура «ключ → значение» с поиском и вставкой в среднем за \`O(1)\`.
- **Стек (LIFO)** — структура «последним пришёл — первым ушёл» (вызовы функций, обход DFS).
- **Очередь (FIFO)** — структура «первым пришёл — первым ушёл» (обход BFS, буферы).

## Сравнение сортировок
- Merge Sort — стабильная сортировка \`O(N log N)\` по времени и \`O(N)\` по памяти.
- Quick Sort — средняя \`O(N log N)\`, худшая \`O(N²)\`, работает на месте \`O(log N)\` стека.`,
  },
  {
    id: 'note_starter_math',
    title: 'Производные и формулы анализа',
    subject: 'Математика',
    tags: ['егэ', 'формулы', 'анализ'],
    sourceKind: 'text',
    pinned: false,
    createdAt: '2026-12-22T12:00:00.000Z',
    updatedAt: '2026-12-22T12:00:00.000Z',
    content: `# Таблица производных и правила

## Ключевые формулы
- \`(xⁿ)' = n · xⁿ⁻¹\`
- \`(eˣ)' = eˣ\`
- \`(ln x)' = 1 / x\`
- \`(sin x)' = cos x\`
- \`(cos x)' = −sin x\`
- Правило произведения — \`(u · v)' = u'v + uv'\`.
- Правило сложной функции — \`(f(g(x)))' = f'(g(x)) · g'(x)\`.

## Вопросы для самопроверки
1. Когда производная равна нулю, но экстремума нет? (Точка перегиба: \`x³\` в нуле.)
2. Как найти касательную к графику в точке \`x₀\`? (\`y = f(x₀) + f'(x₀)(x − x₀)\`.)`,
  },
  {
  "id": "note_sample_sql",
  "title": "SQL: связи, JOIN и агрегаты",
  "subject": "Информатика",
  "tags": [
    "sql",
    "базы данных",
    "практика"
  ],
  "content": "# SQL: как извлекать данные из нескольких таблиц\n\n## Основные понятия\n- **Первичный ключ** — уникальный идентификатор строки таблицы, не допускающий NULL.\n- **Внешний ключ** — ссылка на существующую запись другой таблицы (или этой же), поддерживающая ссылочную целостность.\n- **INNER JOIN** — возвращает строки, для которых условие соединения выполняется с обеих сторон.\n- **LEFT JOIN** — возвращает все строки левой таблицы; при отсутствии пары справа её поля содержат NULL.\n- **GROUP BY** — собирает строки в группы для вычисления агрегатов COUNT, SUM, AVG и других.\n- **HAVING** — фильтр по результатам группировки; WHERE применяется до группировки.\n\n## Практический пример\nЕсть таблицы customers(id, name) и orders(id, customer_id, amount). Нужно узнать число заказов каждого клиента, включая тех, у кого их нет.\n- SELECT c.name, COUNT(o.id)\n- FROM customers c LEFT JOIN orders o ON o.customer_id = c.id\n- GROUP BY c.id, c.name;\n- COUNT(o.id) не считает NULL, поэтому у клиента без заказов результат 0. COUNT(*) дал бы 1 из-за строки, сохранённой LEFT JOIN.\n\n## Частые ошибки\n- Фильтр по полю правой таблицы в WHERE может исключить клиентов без заказов. Если нужно сохранить их, поместите соответствующее условие в ON.\n- Не заменяйте отсутствующие значения нулями без понимания смысла данных.\n\n## Самопроверка\n1. Почему LEFT JOIN подходит для поиска клиентов без заказов?\n2. Как выбрать только клиентов с тремя и более заказами? Добавьте HAVING COUNT(o.id) >= 3.\n3. Что изменится, если вместо COUNT(o.id) написать COUNT(*)?",
  "sourceKind": "text",
  "pinned": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
},
  {
  "id": "note_sample_http",
  "title": "HTTP и REST: запросы, ответы, ошибки",
  "subject": "Программирование",
  "tags": [
    "http",
    "api",
    "web"
  ],
  "content": "# HTTP и REST: основы веб-API\n\n## Термины\n- **HTTP** — протокол обмена запросами и ответами между клиентом и сервером.\n- **Ресурс** — сущность приложения, доступная по идентификатору, например /api/notes/42.\n- **Идемпотентность** — повторение одинакового запроса имеет тот же предполагаемый эффект на сервере, что и однократное выполнение.\n- **GET** — получить представление ресурса; не должен менять его состояние по намерению клиента.\n- **POST** — передать данные на обработку, часто создать ресурс.\n- **PUT** — создать или заменить представление ресурса по известному URI; идемпотентный метод.\n- **PATCH** — частично изменить ресурс; идемпотентность зависит от операции.\n\n## Коды ответа\n- 200 — успешно; 201 — создан ресурс; 204 — успех без тела ответа.\n- 400 — некорректный запрос; 401 — требуется аутентификация; 403 — доступ запрещён; 404 — ресурс не найден.\n- 409 — конфликт состояния; 429 — превышен лимит запросов; 500 — ошибка сервера.\n\n## Практика\nВ условном учебном API при добавлении конспекта клиент отправляет POST /api/notes с названием и содержимым. Сервер проверяет данные и возвращает 201 с созданной записью. Если поля неверны, показывает понятную ошибку, а введённый текст на клиенте сохраняется.\n\n## Самопроверка\n1. Чем 401 отличается от 403?\n2. Почему повторная отправка POST может создавать дубли?\n3. Как интерфейс должен вести себя при недоступности сервера?",
  "sourceKind": "text",
  "pinned": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
},
  {
  "id": "note_sample_git",
  "title": "Git: безопасная работа с изменениями",
  "subject": "Программирование",
  "tags": [
    "git",
    "работа в команде",
    "проект"
  ],
  "content": "# Git: рабочий цикл разработчика\n\n## Основные термины\n- **Рабочая директория** — файлы проекта, которые редактирует разработчик.\n- **Индекс (staging area)** — точный набор изменений, подготовленных к следующему коммиту.\n- **Коммит** — сохранённый снимок состояния в истории репозитория.\n- **Ветка** — ссылка на коммит, позволяющая вести отдельную линию разработки.\n- **Конфликт слияния** — ситуация, когда Git не может самостоятельно объединить изменения.\n\n## Безопасный порядок работы\n1. git status — проверьте текущую ветку и незакоммиченные изменения.\n2. git diff — изучите изменения рабочего дерева; git diff --staged — подготовленные изменения.\n3. git add <путь> — выберите только относящиеся к задаче файлы.\n4. git commit -m \"Кратко описать изменение\" — сохраните логически цельный результат.\n5. Перед отправкой в удалённый репозиторий прогоните тесты и проверьте дифф.\n\n## Практический пример\nВ проекте изменены README и компонент формы. Вы исправили валидацию формы, а README редактировал коллега. Подготовьте только файл формы и не включайте чужие изменения в коммит.\n\n## Самопроверка\n1. Как посмотреть, что именно попадёт в коммит?\n2. Зачем разделять независимые задачи на несколько коммитов?\n3. Почему нельзя вслепую выполнять команды, которые сбрасывают рабочие изменения?",
  "sourceKind": "text",
  "pinned": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
},
  {
  "id": "note_sample_probability",
  "title": "Вероятность: события и условная вероятность",
  "subject": "Математика",
  "tags": [
    "егэ",
    "вероятность",
    "формулы"
  ],
  "content": "# Вероятность: от простых задач к условной вероятности\n\n## Термины\n- **Случайное событие** — набор исходов эксперимента, для которых выполняется условие.\n- **Противоположное событие** — событие, при котором исходное не происходит.\n- **Несовместные события** — события, которые не могут произойти одновременно.\n- **Независимые события** — наступление одного не меняет вероятность другого.\n\n## Формулы\n- P(не A) = 1 − P(A).\n- P(A ∪ B) = P(A) + P(B) − P(A ∩ B).\n- P(A | B) = P(A ∩ B) / P(B), если P(B) > 0.\n- Для независимых событий P(A ∩ B) = P(A) · P(B).\n\n## Разобранный пример\nВ коробке 3 красных и 2 синих шара. Вынимают два шара без возвращения. Вероятность двух красных: (3/5) · (2/4) = 3/10. После первого красного шара состав коробки изменился, поэтому события зависимы.\n\n## Самопроверка\n1. Найдите вероятность хотя бы одного синего шара в примере. Ответ: 1 − 3/10 = 7/10.\n2. Почему P(A ∩ B) не всегда равно P(A) · P(B)?\n3. Чем несовместность отличается от независимости?",
  "sourceKind": "text",
  "pinned": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
},
  {
  "id": "note_sample_english",
  "title": "Английский: Present Simple и Present Continuous",
  "subject": "Английский язык",
  "tags": [
    "english",
    "грамматика",
    "a2"
  ],
  "content": "# Present Simple и Present Continuous\n\n## Правила\n- **Present Simple** — привычки, регулярные действия, факты: I study every day.\n- **Present Continuous** — процесс сейчас или временная ситуация: I am studying now.\n- **Вопрос в Present Simple** — Do/Does + подлежащее + начальная форма глагола: Does she study here?\n- **Вопрос в Present Continuous** — Am/Is/Are + подлежащее + глагол с -ing: Is she studying now?\n\n## Сравнение\n- She works in a library. — Она работает в библиотеке (обычно).\n- She is working from home this week. — На этой неделе она работает дома (временно).\n- I know the answer. — Я знаю ответ. Глаголы состояния вроде know обычно не употребляют в Continuous.\n\n## Практика\n1. He usually ___ (go) to school by bus. Ответ: goes.\n2. Listen! Someone ___ (sing). Ответ: is singing.\n3. ___ you ___ (understand) the rule? Ответ: Do you understand.\n4. We ___ (prepare) for an exam this week. Ответ: are preparing.\n\n## Самопроверка\nСоставьте два предложения о своём обычном расписании и два о том, что делаете сейчас.",
  "sourceKind": "text",
  "pinned": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
},
  {
  "id": "note_sample_learning",
  "title": "Как учиться: активное вспоминание и интервальные повторы",
  "subject": "Навыки обучения",
  "tags": [
    "учёба",
    "самопроверка",
    "планирование"
  ],
  "content": "# Как выстроить самостоятельное обучение\n\n## Термины\n- **Активное вспоминание** — попытка воспроизвести ответ без подсказки, прежде чем сверяться с источником.\n- **Интервальное повторение** — возвращение к материалу через увеличивающиеся промежутки вместо одного длинного занятия.\n- **Обратная связь** — сравнение своего ответа с эталоном и разбор причины ошибки.\n- **Чередование задач** — практика нескольких близких типов задач, чтобы учиться выбирать метод решения.\n\n## Пример занятия на 30 минут\n1. 5 минут: вспомните прошлую тему без конспекта.\n2. 10 минут: изучите один новый пример и объясните его своими словами.\n3. 10 минут: решите два задания без подсказки.\n4. 5 минут: разберите ошибки, создайте карточки только для сложных моментов и запланируйте повтор.\n\n## Как писать карточки\n- Одна карточка — один вопрос или одно понятие.\n- Ответ должен быть коротким, однозначным и проверяемым.\n- Вместо «Расскажи всю тему SQL» спросите «Чем WHERE отличается от HAVING?».\n\n## Самопроверка\n1. Почему перечитывание без проверки памяти может создавать ложное ощущение знания?\n2. Как понять, что карточка слишком сложна?\n3. Назовите одну конкретную тему и запланируйте ближайшее повторение.",
  "sourceKind": "text",
  "pinned": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
},
];

export function loadNotes(scope='guest'): StudyNote[] {
  try {
    const raw = window.localStorage.getItem(noteKeys(scope)[0]);
    if (!raw) return STARTER_NOTES;
    const parsed = JSON.parse(raw) as StudyNote[];
    return Array.isArray(parsed) ? parsed : STARTER_NOTES;
  } catch {
    return STARTER_NOTES;
  }
}

export function saveNotes(notes: StudyNote[],scope='guest'): void {
  window.localStorage.setItem(noteKeys(scope)[0], JSON.stringify(notes)); editedStudy();
}

export function loadFlashcards(scope='guest'): NoteFlashcard[] {
  try {
    const raw = window.localStorage.getItem(noteKeys(scope)[1]);
    if (!raw) return extractFlashcardsFromNote(STARTER_NOTES[0]);
    const parsed = JSON.parse(raw) as NoteFlashcard[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFlashcards(cards: NoteFlashcard[],scope='guest'): void {
  window.localStorage.setItem(noteKeys(scope)[1], JSON.stringify(cards)); editedStudy();
}

/** Preserve parallel edits to different notes and retain divergent content as an independent local copy. */
export function mergeNoteEdits<T extends {id:string}>(base:T[],edited:T[],stored:T[]):T[]{
  const before=new Map(base.map(v=>[v.id,v])), after=new Map(edited.map(v=>[v.id,v]));
  const live=new Map(stored.map(v=>[v.id,v])), eq=(a:T|undefined,b:T|undefined)=>JSON.stringify(a)===JSON.stringify(b);
  for(const id of new Set([...before.keys(),...after.keys()])){
    const old=before.get(id),next=after.get(id),cur=live.get(id);
    if(eq(old,next)||eq(next,cur))continue;
    if(eq(old,cur)){if(next)live.set(id,next);else live.delete(id);continue;}
    if(next){const copy={...next,id:id+'_'+crypto.randomUUID().slice(0,8),...('title' in next?{title:String(next.title)+' (параллельная копия)'}:{})};live.set(copy.id,copy);}
  }
  // Keep the latest intended insertion order (new notes/cards are inserted
  // first). Concurrent items and divergent copies remain accessible.
  const ordered=[...new Set([...edited.map(item=>item.id),...stored.map(item=>item.id),...live.keys()])];
  return ordered.flatMap(id=>live.has(id)?[live.get(id)!]:[]);
}

export function makeFlashcard(
  front: string,
  back: string,
  noteId: string | null = null,
  subject = 'Общее',
): NoteFlashcard {
  return {
    id: `nfc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    noteId,
    subject,
    front: front.trim(),
    back: back.trim(),
    reps: 0,
    intervalDays: 1,
    ease: 2.5,
    dueAt: Date.now(),
  };
}

/**
 * Автоматически извлекает карточки повторения из Markdown-конспекта:
 * 1) **Термин** — определение
 * 2) Формулы вида `выражение = результат`
 * 3) Пары «Вопрос — Ответ» / буллиты с тире
 */
export function extractFlashcardsFromNote(note: StudyNote): NoteFlashcard[] {
  const out: NoteFlashcard[] = [];
  const seen = new Set<string>();
  const lines = note.content.split('\n');

  for (const raw of lines) {
    const ln = raw.trim();
    if (!ln || ln.startsWith('#') || ln.startsWith('>')) continue;

    // 1. **Термин** — описание
    const boldDef = ln.match(/^[-*•]?\s*\*\*(.+?)\*\*\s*[—–-]\s*(.+)$/);
    if (boldDef) {
      const term = boldDef[1].trim();
      const desc = boldDef[2].trim();
      const key = term.toLowerCase();
      if (!seen.has(key) && desc.length >= 4) {
        seen.add(key);
        out.push(makeFlashcard(`Что такое «${term}»?`, desc, note.id, note.subject));
        continue;
      }
    }

    // 2. Термин — определение (обычное тире)
    const plainDef = ln.match(/^[-*•]\s*([^—–`]{2,48}?)\s+[—–]\s+(.{6,240})$/);
    if (plainDef) {
      const term = plainDef[1].replace(/\*/g, '').trim();
      const desc = plainDef[2].trim();
      const key = term.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(makeFlashcard(term, desc, note.id, note.subject));
        continue;
      }
    }

    // 3. Формула `lhs = rhs`
    const formula = ln.match(/`([^`]{2,40}?)\s*=\s*([^`]{1,60})`/);
    if (formula) {
      const lhs = formula[1].trim();
      const rhs = formula[2].trim();
      const key = `f:${lhs.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(makeFlashcard(`Чему равно: ${lhs}?`, `${lhs} = ${rhs}`, note.id, note.subject));
      }
    }
  }

  // Fallback: если структурных определений не нашлось, делаем карточки из содержательных абзацев
  if (out.length === 0) {
    for (const raw of lines) {
      const ln = raw.replace(/^[-*•\d.]+\s*/, '').trim();
      if (ln.length >= 24 && !ln.startsWith('#') && !ln.startsWith('>')) {
        const words = ln.split(' ');
        if (words.length >= 5) {
          out.push(
            makeFlashcard(
              `Продолжите тезис из «${note.title}»: ${words.slice(0, 4).join(' ')}…`,
              ln,
              note.id,
              note.subject,
            ),
          );
          if (out.length >= 5) break;
        }
      }
    }
  }

  return out;
}

export function gradeFlashcardSm2(
  card: NoteFlashcard,
  quality: 1 | 2 | 3 | 4,
): NoteFlashcard {
  let { reps, intervalDays, ease } = card;
  if (quality === 1) {
    reps = 0;
    intervalDays = 1;
    ease = Math.max(1.3, ease - 0.2);
  } else if (quality === 2) {
    reps = Math.max(1, reps);
    intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(1.3, ease - 0.12);
  } else {
    reps += 1;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 3;
    else if (reps === 3) intervalDays = 7;
    else intervalDays = Math.min(180, Math.round(intervalDays * ease));
    ease = Math.min(3.2, ease + (quality === 4 ? 0.15 : 0.02));
  }
  return {
    ...card,
    reps,
    intervalDays,
    ease: Number(ease.toFixed(2)),
    dueAt: Date.now() + intervalDays * DAY_MS,
  };
}

export function exportCardsToTsv(cards: NoteFlashcard[]): string {
  return cards
    .map((c) => `${c.front.replace(/\t|\n/g, ' ')}\t${c.back.replace(/\t|\n/g, ' ')}\t${c.subject}`)
    .join('\n');
}
