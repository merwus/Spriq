import type { EnglishExercise } from './englishTypes';

// One independent transfer question per original non-pronunciation lesson. Keys are stable lesson IDs.
const items: Record<string, [string, string[], number, string]> = {
  "a0_l1": [
    "Утро. Вы входите в класс. Как поздороваться, не прощаясь?",
    [
      "Good night!",
      "Good morning!",
      "Goodbye!"
    ],
    1,
    "Good morning открывает встречу утром. Good night обычно говорят при расставании перед сном."
  ],
  "a0_l2": [
    "Знакомите соседа с двумя однокурсниками: “This is Jin and this is Kai. ___ in my class.”",
    [
      "They are",
      "He is",
      "We is"
    ],
    0,
    "Заменяем два имени множественным they; сказуемое are. We включало бы говорящего."
  ],
  "a0_l3": [
    "Показываете на две чашки далеко от вас. Что сказать?",
    [
      "This is my cup.",
      "These are my cups.",
      "Those are my cups."
    ],
    2,
    "Во множественном числе those указывает на удалённые предметы; these — на близкие."
  ],
  "a0_l4": [
    "Сверьте карточку “Eva • 12”. В какой подписи указаны имя и возраст?",
    [
      "Eva is twenty.",
      "Eva is twelve.",
      "Eva is two."
    ],
    1,
    "Twelve — двенадцать, twenty — двадцать. В английском возраст передаёт to be."
  ],
  "a1_l1": [
    "Лу работает по пятницам. Узнайте, работает ли по пятницам и её брат.",
    [
      "Does her brother work on Fridays?",
      "Is her brother work on Fridays?",
      "Does her brother works on Fridays?"
    ],
    0,
    "Один человек: does, а смысловой work без окончания -s."
  ],
  "a1_l2": [
    "На схеме одна аптека рядом с двумя банками. Выберите точное описание.",
    [
      "There are two pharmacies opposite a bank.",
      "There is a bank inside a pharmacy.",
      "There is a pharmacy next to two banks."
    ],
    2,
    "Единственное число согласуется с there is. Next to — рядом, а не напротив или внутри."
  ],
  "a1_l3": [
    "Официант предлагает чай. Закажите чай без сахара.",
    [
      "Can I have tea without sugar, please?",
      "Can I pay for the sugar, please?",
      "Can I have sugar instead of tea?"
    ],
    0,
    "Without исключает сахар, instead of заменил бы сам чай."
  ],
  "a1_l4": [
    "На афише: SAT / 14:00 / JULY. Что точно передаёт время?",
    [
      "In Saturday, on two, at July.",
      "On Saturday at two in July.",
      "At Saturday in two on July."
    ],
    1,
    "День — on, точное время — at, месяц — in."
  ],
  "a1_l5": [
    "Ben usually cycles. Today his bike is broken. Что описывает именно сегодняшний путь?",
    [
      "He always walks to work.",
      "He walks to work every day.",
      "He is walking to work today."
    ],
    2,
    "Сегодня временное исключение, а не новая привычка: is walking."
  ],
  "a2_l1": [
    "Вчера вы не застали хозяина дома. Уточните, когда он ушёл.",
    [
      "When did he leave?",
      "When did he left?",
      "When does he leave every day?"
    ],
    0,
    "Период вчера завершён: did + leave. Последний вопрос о привычке."
  ],
  "a2_l2": [
    "Три билета стоят £8, £12 и £18. Какая подпись верна для билета за £12?",
    [
      "It is the cheapest ticket.",
      "It is cheaper than the £18 ticket.",
      "It is more expensive than the £18 ticket."
    ],
    1,
    "Сравниваем два билета через cheaper than; превосходная форма относится к £8."
  ],
  "a2_l3": [
    "“I cannot lift this box.” Вы только что решили помочь. Что сказать?",
    [
      "I helped yesterday.",
      "I am meeting a box tomorrow.",
      "I will give you a hand."
    ],
    2,
    "Will подходит для предложения помощи в момент решения; give you a hand — помочь."
  ],
  "a2_l4": [
    "Нужно спросить о жизненном опыте без даты поездки.",
    [
      "Have you ever taken a night train?",
      "Did you take a night train last Friday?",
      "Are you taking the night train now?"
    ],
    0,
    "Ever и Present Perfect спрашивают о любом случае до настоящего момента."
  ],
  "a2_l5": [
    "На кухне остались немного риса и три морковки. Как это описать?",
    [
      "There is a few rice and a little carrots.",
      "There is a little rice and there are a few carrots.",
      "There are many rice and much carrots."
    ],
    1,
    "Rice здесь неисчисляемое, carrots — отдельные предметы во множественном числе."
  ],
  "b1_l1": [
    "“The door is still wet. I started painting at noon.” Какая фраза подчёркивает процесс с полудня?",
    [
      "I painted it tomorrow.",
      "I have painted it for noon.",
      "I have been painting since noon."
    ],
    2,
    "Since задаёт начальную точку, а длительная форма подчёркивает процесс с видимым результатом."
  ],
  "b1_l2": [
    "Говорящий живёт далеко и не собирается переезжать. Закончите мысль: “If I lived nearby, …”",
    [
      "I would cycle there.",
      "I cycled there yesterday.",
      "I will have cycled there yesterday."
    ],
    0,
    "Lived в if-части выражает не факт прошлого, а нереальное настоящее. Результат — would cycle."
  ],
  "b1_l3": [
    "Объявление описывает регулярное обслуживание, а не исполнителя: “The lift ___ every month.”",
    [
      "has checking",
      "is checked",
      "checked itself"
    ],
    1,
    "С лифтом выполняют действие регулярно: Present Simple Passive, is checked."
  ],
  "b1_l4": [
    "Mia walked to school as a child. Now she takes the bus. Что передаст утрачённую привычку?",
    [
      "Mia is used to walk to school.",
      "Mia uses to walk to school.",
      "Mia used to walk to school."
    ],
    2,
    "Used to + начальная форма описывает прежнюю привычку. Be used to имеет другое значение и сочетается с -ing или существительным."
  ],
  "b2_l1": [
    "You missed a course last year; you lack a skill today. Which sentence keeps the two time frames?",
    [
      "If I had taken that course, I would know how to do this now.",
      "If I take that course, I knew how to do this.",
      "If I had taken that course, I will know yesterday."
    ],
    0,
    "Had taken описывает несостоявшийся выбор в прошлом, would know — предполагаемый навык сейчас."
  ],
  "b2_l2": [
    "You have no firm evidence where Lee went. Which wording treats the station as one possibility?",
    [
      "Lee must have gone to the station.",
      "Lee might have gone to the station.",
      "Lee cannot have gone to the station."
    ],
    1,
    "Might have сохраняет возможность; must и cannot выражают гораздо более уверенные выводы."
  ],
  "b2_l3": [
    "“Sales rose in May. ___, returns rose too.” Вы подчёркиваете оговорку к хорошей новости.",
    [
      "For instance",
      "Therefore",
      "However"
    ],
    2,
    "However вводит ограничение положительного вывода. Therefore утверждало бы следствие."
  ],
  "b2_l4": [
    "“The current timetable is on the wall.” Какой перевод нужен посетителю?",
    [
      "Действующее расписание висит на стене.",
      "Электрический ток указан на стене.",
      "Предыдущее расписание висит на стене."
    ],
    0,
    "В сочетании current timetable слово current значит «действующее сейчас», а не электрический ток."
  ],
  "c1_l1": [
    "Редактор хочет подчеркнуть, что оговорка появилась только после публикации.",
    [
      "Only after publication the editor did add a caveat.",
      "Only after publication did the editor add a caveat.",
      "Only after publication added the editor did a caveat."
    ],
    1,
    "Ограничительное Only after… в начале вызывает инверсию в главном предложении: did + subject + add."
  ],
  "c1_l2": [
    "Собеседник обвиняет переводчика, но ошибку внесла редактор. Как перенести акцент именно на исполнителя?",
    [
      "It was the footnote that the editor removed.",
      "What the editor changed was the date.",
      "It was the editor, not the translator, who introduced the error."
    ],
    2,
    "Фокус cleft-конструкции — the editor, противопоставленная the translator; другие варианты выделяют объект."
  ],
  "c1_l3": [
    "Три интервью указывают на тенденцию. Какая фраза подходит для отчёта, не объявляя вывод доказанным?",
    [
      "The interviews suggest a pattern worth testing in a larger sample.",
      "The interviews prove what every resident thinks.",
      "The participants were wrong unless everyone agrees."
    ],
    0,
    "Suggest и worth testing точно показывают статус малого набора наблюдений и предлагают проверку."
  ],
  "c1_l4": [
    "“Will the draft be ready on Monday?” — “I expect so.” Что заменяет so?",
    [
      "The reason for the delay.",
      "The proposition that the draft will be ready on Monday.",
      "A promise to finish it personally."
    ],
    1,
    "So замещает целое утверждение из вопроса. I expect указывает на ожидание, не на обязательство."
  ],
  "c2_l1": [
    "Вы уступаете, что доклад остроумен, но оспариваете его вывод. Выберите конструкцию с нужной логикой.",
    [
      "Since the report is witty, the conclusion is secure.",
      "Witty because it is, the report proves the conclusion.",
      "Witty though the report is, its conclusion rests on a guess."
    ],
    2,
    "Witty though… признаёт достоинство без принятия вывода; since ввело бы причинную связь."
  ],
  "c2_l2": [
    "A reviewer calls an opaque, twenty-page form “not entirely effortless”. What does that phrasing most plausibly do?",
    [
      "Softens a criticism through deliberate understatement.",
      "Certifies that the form is accessible.",
      "Claims that completion is literally impossible."
    ],
    0,
    "Отрицание положительного effortless преуменьшает трудность. Это не абсолютное утверждение о невозможности."
  ],
  "c2_l3": [
    "One diary mentions empty seats; a ledger records all tickets sold. Which sentence synthesises rather than forces a contradiction?",
    [
      "The ledger disproves everything in the diary.",
      "A sell-out need not mean that every ticket holder attended.",
      "The diarist must have counted tickets rather than seats."
    ],
    1,
    "Два источника измеряют разное: продажи и присутствие. Синтез сохраняет оба свидетельства без недоказанного мотива."
  ]
};
export function englishTransfer(lessonId: string): EnglishExercise[] {
  const item = items[lessonId];
  if (!item) return [];
  const [prompt, options, correctIndex, explanation] = item;
  return [{id: lessonId + '_transfer', type:'multiple_choice', prompt, options, correctIndex, explanation, skill:'grammar'}];
}
