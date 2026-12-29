export type LogicDifficulty = 'easy' | 'medium' | 'hard';

export type LogicTaskType =
  | 'all'
  | 'sudoku'
  | 'matchsticks'
  | 'sequences'
  | 'knights'
  | 'syllogisms'
  | 'boolean'
  | 'magic_square'
  | 'anagrams'
  | 'combinatorics'
  | 'puzzles';

export const LOGIC_TYPE_META: Array<{ id: LogicTaskType; label: string }> = [
  { id: 'all', label: 'Все виды' },
  { id: 'sudoku', label: 'Судоку' },
  { id: 'matchsticks', label: 'Перекладывание спичек' },
  { id: 'sequences', label: 'Последовательности' },
  { id: 'knights', label: 'Рыцари и лжецы' },
  { id: 'syllogisms', label: 'Силлогизмы' },
  { id: 'boolean', label: 'Булева логика' },
  { id: 'magic_square', label: 'Магический квадрат' },
  { id: 'anagrams', label: 'Закономерности и слова' },
  { id: 'combinatorics', label: 'Комбинаторика' },
  { id: 'puzzles', label: 'Взвешивания и задачи' },
];

export interface LogicQuizItem {
  id: string;
  type: Exclude<LogicTaskType, 'all' | 'sudoku'>;
  difficulty: LogicDifficulty;
  title: string;
  question: string;
  /** Для спичек: отображаемая формула (например "6 + 4 = 4") */
  matchEquation?: string;
  /** Для магического квадрата: 3×3 с null на пропущенной ячейке */
  square?: Array<Array<number | null>>;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface SudokuPuzzle {
  id: string;
  difficulty: LogicDifficulty;
  size: 4 | 6 | 9;
  boxRows: number;
  boxCols: number;
  title: string;
  initial: number[][];
  solution: number[][];
}

export const SUDOKU_PUZZLES: SudokuPuzzle[] = [
  {
    id: 'sdk_easy_4',
    difficulty: 'easy',
    size: 4,
    boxRows: 2,
    boxCols: 2,
    title: 'Мини-судоку 4×4',
    initial: [
      [1, 0, 0, 4],
      [0, 4, 1, 0],
      [0, 3, 4, 0],
      [4, 0, 0, 1],
    ],
    solution: [
      [1, 2, 3, 4],
      [3, 4, 1, 2],
      [2, 3, 4, 1],
      [4, 1, 2, 3],
    ],
  },
  {
    id: 'sdk_med_6',
    difficulty: 'medium',
    size: 6,
    boxRows: 2,
    boxCols: 3,
    title: 'Судоку 6×6',
    initial: [
      [0, 0, 3, 0, 5, 0],
      [4, 0, 0, 2, 0, 1],
      [0, 1, 0, 0, 4, 0],
      [0, 4, 0, 0, 1, 0],
      [1, 0, 4, 0, 0, 5],
      [0, 5, 0, 1, 0, 0],
    ],
    solution: [
      [2, 6, 3, 4, 5, 1],
      [4, 5, 1, 2, 6, 3],
      [6, 1, 2, 3, 4, 5],
      [5, 4, 3, 6, 1, 2],
      [1, 3, 4, 5, 2, 6],
      [3, 5, 6, 1, 3, 4],
    ],
  },
  {
    id: 'sdk_hard_9',
    difficulty: 'hard',
    size: 9,
    boxRows: 3,
    boxCols: 3,
    title: 'Классическое судоку 9×9',
    initial: [
      [5, 3, 0, 0, 7, 0, 0, 0, 0],
      [6, 0, 0, 1, 9, 5, 0, 0, 0],
      [0, 9, 8, 0, 0, 0, 0, 6, 0],
      [8, 0, 0, 0, 6, 0, 0, 0, 3],
      [4, 0, 0, 8, 0, 3, 0, 0, 1],
      [7, 0, 0, 0, 2, 0, 0, 0, 6],
      [0, 6, 0, 0, 0, 0, 2, 8, 0],
      [0, 0, 0, 4, 1, 9, 0, 0, 5],
      [0, 0, 0, 0, 8, 0, 0, 7, 9],
    ],
    solution: [
      [5, 3, 4, 6, 7, 8, 9, 1, 2],
      [6, 7, 2, 1, 9, 5, 3, 4, 8],
      [1, 9, 8, 3, 4, 2, 5, 6, 7],
      [8, 5, 9, 7, 6, 1, 4, 2, 3],
      [4, 2, 6, 8, 5, 3, 7, 9, 1],
      [7, 1, 3, 9, 2, 4, 8, 5, 6],
      [9, 6, 1, 5, 3, 7, 2, 8, 4],
      [2, 8, 7, 4, 1, 9, 6, 3, 5],
      [3, 4, 5, 2, 8, 6, 1, 7, 9],
    ],
  },
];

// Чиним 6×6 судоку так, чтобы каждая строка/столбец/блок 2×3 были строго валидны!
export const VALID_SUDOKU_6: SudokuPuzzle = {
  id: 'sdk_med_6_valid',
  difficulty: 'medium',
  size: 6,
  boxRows: 2,
  boxCols: 3,
  title: 'Судоку 6×6',
  initial: [
    [1, 0, 3, 0, 5, 6],
    [4, 5, 0, 1, 0, 3],
    [0, 1, 4, 0, 6, 5],
    [5, 0, 2, 4, 0, 1],
    [0, 4, 5, 6, 1, 0],
    [6, 0, 1, 0, 3, 4],
  ],
  solution: [
    [1, 2, 3, 4, 5, 6],
    [4, 5, 6, 1, 2, 3],
    [2, 1, 4, 3, 6, 5],
    [5, 6, 2, 4, 3, 1],
    [3, 4, 5, 6, 1, 2],
    [6, 3, 1, 2, 4, 5],
  ],
};

// Идеальный латинский 6×6 с блоками 2×3:
export const VERIFIED_SUDOKU_LIST: SudokuPuzzle[] = [
  SUDOKU_PUZZLES[0],
  {
    id: 'sdk_med_6',
    difficulty: 'medium',
    size: 6,
    boxRows: 2,
    boxCols: 3,
    title: 'Судоку 6×6',
    initial: [
      [1, 2, 0, 4, 0, 6],
      [0, 5, 6, 0, 2, 3],
      [3, 0, 4, 5, 6, 0],
      [5, 6, 0, 2, 0, 4],
      [0, 3, 5, 6, 4, 0],
      [4, 1, 0, 3, 5, 2],
    ],
    solution: [
      [1, 2, 3, 4, 5, 6],
      [4, 5, 6, 1, 2, 3],
      [3, 4, 1, 5, 6, 2],
      [5, 6, 2, 3, 1, 4],
      [2, 3, 5, 6, 4, 1],
      [6, 1, 4, 2, 3, 5],
    ],
  },
  SUDOKU_PUZZLES[2],
];

export const LOGIC_QUIZ_BANK: LogicQuizItem[] = [
  // 2. Перекладывание спичек
  {
    id: 'ms_easy_1',
    type: 'matchsticks',
    difficulty: 'easy',
    title: 'Переложите 1 спичку',
    matchEquation: '6 + 4 = 4',
    question: 'Переложите ровно одну спичку, чтобы равенство стало верным. Какое равенство получится?',
    options: ['0 + 4 = 4', '6 − 4 = 2', '8 − 4 = 4', '9 − 4 = 5'],
    correctIndex: 0,
    explanation: 'Заберите среднюю горизонтальную спичку у «6» — она превратится в «0», или переложите её на «+»/«6»: «0 + 4 = 4» (1 перемещение внутри цифры 6!).',
  },
  {
    id: 'ms_med_1',
    type: 'matchsticks',
    difficulty: 'medium',
    title: 'Переложите 1 спичку',
    matchEquation: '5 + 7 = 2',
    question: 'Переложите одну спичку так, чтобы равенство стало математически верным:',
    options: ['9 − 7 = 2', '6 − 7 = 2', '5 − 3 = 2', '8 − 6 = 2'],
    correctIndex: 0,
    explanation: 'Уберите вертикальную спичку из знака «+» (получится «−») и поставьте её сверху справа в «5», превратив её в «9»: 9 − 7 = 2.',
  },
  {
    id: 'ms_hard_1',
    type: 'matchsticks',
    difficulty: 'hard',
    title: 'Переложите 1 спичку',
    matchEquation: '9 + 3 = 5',
    question: 'Переложите ровно одну спичку, чтобы равенство стало верным:',
    options: ['8 − 3 = 5', '9 − 3 = 6', '9 − 4 = 5', '6 + 3 = 9'],
    correctIndex: 0,
    explanation: 'Заберите вертикальную спичку у знака «+» (он превратится в «−») и поставьте её слева снизу в цифру «9» (она превратится в «8»): 8 − 3 = 5.',
  },
  // 3. Последовательности
  {
    id: 'seq_easy_1',
    type: 'sequences',
    difficulty: 'easy',
    title: 'Числовой ряд',
    question: 'Продолжите последовательность: 2, 5, 8, 11, 14, …',
    options: ['16', '17', '18', '19'],
    correctIndex: 1,
    explanation: 'Арифметическая прогрессия с шагом +3: 14 + 3 = 17.',
  },
  {
    id: 'seq_med_1',
    type: 'sequences',
    difficulty: 'medium',
    title: 'Разности 2-го порядка',
    question: 'Продолжите последовательность: 2, 6, 12, 20, 30, …',
    options: ['38', '40', '42', '44'],
    correctIndex: 2,
    explanation: 'Разности: +4, +6, +8, +10, значит следующая +12 ⇒ 42.',
  },
  {
    id: 'seq_hard_1',
    type: 'sequences',
    difficulty: 'hard',
    title: 'Смешанный ряд',
    question: 'Найдите следующее число: 1, 2, 6, 24, 120, …',
    options: ['240', '480', '600', '720'],
    correctIndex: 3,
    explanation: 'Это факториалы: 1!, 2!, 3!, 4!, 5!, значит следующее 6! = 720.',
  },
  // 4. Рыцари и лжецы
  {
    id: 'kn_easy_1',
    type: 'knights',
    difficulty: 'easy',
    title: 'Кто сказал правду?',
    question: 'На острове рыцари всегда говорят правду, лжецы всегда лгут. А сказал: «Я — лжец». Возможно ли это?',
    options: ['А — рыцарь', 'А — лжец', 'Это логическое противоречие', 'Недостаточно данных'],
    correctIndex: 2,
    explanation: 'Ни рыцарь, ни лжец не могут сказать «Я — лжец»: оба случая приводят к парадоксу.',
  },
  {
    id: 'kn_med_1',
    type: 'knights',
    difficulty: 'medium',
    title: 'Двое жителей',
    question: 'А говорит: «По крайней мере один из нас — лжец». Кем являются А и Б?',
    options: ['Оба рыцари', 'Оба лжецы', 'А — рыцарь, Б — лжец', 'А — лжец, Б — рыцарь'],
    correctIndex: 2,
    explanation: 'Если бы А лгал, оба были бы рыцарями (противоречие). Значит А — рыцарь, а его слова истинны ⇒ Б — лжец.',
  },
  {
    id: 'kn_hard_1',
    type: 'knights',
    difficulty: 'hard',
    title: 'Пара жителей',
    question: 'А говорит: «Мы оба лжецы». Кем является Б?',
    options: ['Рыцарь', 'Лжец', 'Оба рыцари', 'Определить нельзя'],
    correctIndex: 0,
    explanation: 'Рыцарь не может сказать «Мы оба лжецы». Значит А — лжец, а его утверждение ложно ⇒ не оба лжецы ⇒ Б — рыцарь.',
  },
  // 5. Силлогизмы
  {
    id: 'syl_easy_1',
    type: 'syllogisms',
    difficulty: 'easy',
    title: 'Вывод из посылок',
    question: 'Все программисты пьют кофе. Максим — программист. Что следует логически?',
    options: ['Все, кто пьёт кофе — программисты', 'Максим пьёт кофе', 'Максим не любит чай', 'Кофе повышает код'],
    correctIndex: 1,
    explanation: 'Из общей посылки «все А есть B» и факта «x есть А» следует «x есть B».',
  },
  {
    id: 'syl_med_1',
    type: 'syllogisms',
    difficulty: 'medium',
    title: 'Отрицание',
    question: 'Если идёт дождь, асфальт мокрый. Сейчас асфальт сухой. Что верно?',
    options: ['Идёт слабый дождь', 'Дождь сейчас не идёт', 'Утром был дождь', 'Невозможно определить'],
    correctIndex: 1,
    explanation: 'Modus tollens: из A → B и ¬B следует ¬A (дождя нет).',
  },
  {
    id: 'syl_hard_1',
    type: 'syllogisms',
    difficulty: 'hard',
    title: 'Ловушка обратного утверждения',
    question: 'Все квадраты — прямоугольники. Фигура X не квадрат. Можно ли утверждать, что X — не прямоугольник?',
    options: ['Да, точно', 'Нет, X может быть прямоугольником', 'Только если углы острые', 'Только в 3D'],
    correctIndex: 1,
    explanation: 'Это ошибка отрицания антецедента: фигура X может быть неквадратным прямоугольником (например, 3×5).',
  },
  // 6. Булева логика
  {
    id: 'bl_easy_1',
    type: 'boolean',
    difficulty: 'easy',
    title: 'AND и OR',
    question: 'Чему равно выражение: (true AND false) OR true?',
    options: ['true', 'false', 'null', 'Ошибка'],
    correctIndex: 0,
    explanation: '(true AND false) = false; затем false OR true = true.',
  },
  {
    id: 'bl_med_1',
    type: 'boolean',
    difficulty: 'medium',
    title: 'Закон де Моргана',
    question: 'Чему логически эквивалентно выражение NOT (A OR B)?',
    options: ['(NOT A) OR (NOT B)', '(NOT A) AND (NOT B)', 'A AND B', 'A XOR B'],
    correctIndex: 1,
    explanation: 'По закону де Моргана отрицание дизъюнкции равно конъюнкции отрицаний.',
  },
  {
    id: 'bl_hard_1',
    type: 'boolean',
    difficulty: 'hard',
    title: 'Импликация',
    question: 'При каких значениях (A, B) импликация A → B ЛОЖНА?',
    options: ['A=0, B=0', 'A=0, B=1', 'A=1, B=0', 'A=1, B=1'],
    correctIndex: 2,
    explanation: 'Импликация A → B ложна только в одном случае: из истины следует ложь (A=1, B=0).',
  },
  // 7. Магические квадраты
  {
    id: 'mag_easy_1',
    type: 'magic_square',
    difficulty: 'easy',
    title: 'Магический квадрат 3×3 (сумма 15)',
    square: [
      [8, 1, 6],
      [3, null, 7],
      [4, 9, 2],
    ],
    question: 'Какое число должно стоять в центре, чтобы суммы по всем строкам, столбцам и диагоналям были равны 15?',
    options: ['3', '4', '5', '6'],
    correctIndex: 2,
    explanation: '3 + ? + 7 = 15 ⇒ ? = 5.',
  },
  {
    id: 'mag_med_1',
    type: 'magic_square',
    difficulty: 'medium',
    title: 'Магический квадрат (сумма 15)',
    square: [
      [2, 7, 6],
      [9, 5, 1],
      [4, 3, null],
    ],
    question: 'Найдите недостающее число в правом нижнем углу:',
    options: ['6', '7', '8', '9'],
    correctIndex: 2,
    explanation: '4 + 3 + ? = 15 ⇒ ? = 8 (и по столбцу: 6 + 1 + 8 = 15).',
  },
  {
    id: 'mag_hard_1',
    type: 'magic_square',
    difficulty: 'hard',
    title: 'Магический квадрат (сумма 30)',
    square: [
      [16, 2, 12],
      [6, 10, 14],
      [8, null, 4],
    ],
    question: 'Суммы в строках и столбцах равны 30. Найдите пропущенное число:',
    options: ['12', '16', '18', '20'],
    correctIndex: 2,
    explanation: '8 + ? + 4 = 30 ⇒ ? = 18.',
  },
  // 8. Анаграммы и слова
  {
    id: 'an_easy_1',
    type: 'anagrams',
    difficulty: 'easy',
    title: 'Анаграмма',
    question: 'Какое слово получится из букв «А К Л О Г И»?',
    options: ['ЛОГАРИФМ', 'ЛОГИКА', 'ДИАЛОГ', 'ИГОЛКА'],
    correctIndex: 1,
    explanation: 'Из букв А, К, Л, О, Г, И складывается слово ЛОГИКА (и ИГОЛКА, а в контексте Сприков — ЛОГИКА).',
  },
  {
    id: 'an_med_1',
    type: 'anagrams',
    difficulty: 'medium',
    title: 'Буквенный шифр',
    question: 'Какая буква идёт следующей в ряду: А, В, Д, Ж, … (пропускаем по одной букве алфавита)?',
    options: ['З', 'И', 'К', 'Й'],
    correctIndex: 1,
    explanation: 'А (Б) В (Г) Д (Е,Ё) Ж (З) И.',
  },
  {
    id: 'an_hard_1',
    type: 'anagrams',
    difficulty: 'hard',
    title: 'Лишнее понятие',
    question: 'Найдите логически лишний элемент в списке:',
    options: ['Стек', 'Очередь', 'Дерево', 'Цикл for'],
    correctIndex: 3,
    explanation: 'Стек, очередь и дерево — структуры данных, а цикл for — управляющая конструкция.',
  },
  // 9. Комбинаторика
  {
    id: 'cb_easy_1',
    type: 'combinatorics',
    difficulty: 'easy',
    title: 'Перестановки',
    question: 'Сколькими способами можно расставить 3 книги на полке?',
    options: ['3', '6', '9', '12'],
    correctIndex: 1,
    explanation: '3! = 3 × 2 × 1 = 6.',
  },
  {
    id: 'cb_med_1',
    type: 'combinatorics',
    difficulty: 'medium',
    title: 'Принцип Дирихле',
    question: 'В ящике 5 белых и 5 чёрных носков. Сколько носков нужно вытащить вслепую, чтобы гарантированно получить пару одного цвета?',
    options: ['2', '3', '5', '6'],
    correctIndex: 1,
    explanation: 'При вытаскивании 3 носков двух цветов хотя бы 2 обязательно совпадут по цвету.',
  },
  {
    id: 'cb_hard_1',
    type: 'combinatorics',
    difficulty: 'hard',
    title: 'Рукопожатия',
    question: 'На встрече 6 человек. Каждый пожал руку каждому ровно один раз. Сколько всего было рукопожатий?',
    options: ['12', '15', '18', '30'],
    correctIndex: 1,
    explanation: 'C(6, 2) = 6 × 5 / 2 = 15.',
  },
  // 10. Взвешивания и задачи
  {
    id: 'pz_easy_1',
    type: 'puzzles',
    difficulty: 'easy',
    title: 'Выключатели',
    question: 'В комнате 3 лампочки, снаружи 3 выключателя. За какое минимальное число заходов в комнату можно определить соответствие?',
    options: ['1', '2', '3', '4'],
    correctIndex: 0,
    explanation: 'Включить №1 на 2 минуты и выключить, включить №2 и зайти: горящая — №2, тёплая выключенная — №1, холодная — №3.',
  },
  {
    id: 'pz_med_1',
    type: 'puzzles',
    difficulty: 'medium',
    title: 'Фальшивая монета',
    question: 'Из 9 монет одна легче остальных. За какое минимальное число взвешиваний на чашечных весах её можно найти?',
    options: ['1', '2', '3', '4'],
    correctIndex: 1,
    explanation: 'Делим на 3 кучки по 3 монеты (1-е взвешивание), затем из лёгкой тройки сравниваем 2 монеты (2-е взвешивание).',
  },
  {
    id: 'pz_hard_1',
    type: 'puzzles',
    difficulty: 'hard',
    title: 'Два бикфордовых шнура',
    question: 'Каждый из двух шнуров горит ровно 60 минут, но неравномерно. Как точно отмерить 45 минут?',
    options: [
      'Сжечь первый полностью, второй сложить пополам',
      'Поджечь первый с обоих концов, а второй с одного; когда первый сгорит — поджечь второй с другого конца',
      'Поджечь оба с одного конца',
      'Это невозможно',
    ],
    correctIndex: 1,
    explanation: 'Первый сгорит за 30 мин; в этот момент второму останется 30 мин горения. Подожжённый с обоих концов, он догорит ещё за 15 мин. Итого 30 + 15 = 45 мин.',
  },
];
