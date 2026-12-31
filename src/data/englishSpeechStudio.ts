import type { CefrLevel, EnglishExercise } from './englishTypes';
type RoleDrill = [string,string,string[],number,string,string,string,string,string];
const drills:Record<CefrLevel,RoleDrill> = {
  "A0": [
    "My name is Mei. That is M, E, I.",
    "Как записать имя?",
    [
      "May",
      "Mei",
      "Mia"
    ],
    1,
    "Говорящая не просто называет себя, а произносит буквы M–E–I.",
    "Ваше имя записали как May. Поправьте ошибку.",
    "Mei, not May. M, E, I.",
    "Мэй, пишется не May, а Mei: M, E, I.",
    "Разделите буквы короткими паузами; сначала назовите имя целиком."
  ],
  "A1": [
    "We have apple juice, but no orange juice today.",
    "Что можно заказать прямо сейчас?",
    [
      "Apple juice",
      "Orange juice",
      "Both drinks"
    ],
    0,
    "Союз but противопоставляет то, что есть, тому, что закончилось.",
    "Вы не расслышали название сока. Уточните.",
    "Sorry, did you say apple juice?",
    "Извините, вы сказали «яблочный сок»?",
    "Выделите apple: именно вкус вы хотите уточнить."
  ],
  "A2": [
    "I planned to take the bus, but it never came, so I walked home.",
    "Что произошло на самом деле?",
    [
      "The speaker caught a bus.",
      "The speaker stayed at the stop all night.",
      "The speaker walked home."
    ],
    2,
    "Planned to описывает намерение. После so назван результат.",
    "Объясните, почему не поехали на автобусе.",
    "I waited for the bus, but it did not come.",
    "Я ждал автобуса, но он не пришёл.",
    "В waited есть отдельный слог /ɪd/. Сделайте паузу перед but, чтобы обозначить смену плана."
  ],
  "B1": [
    "I know the evening class is cheaper. Even so, I would choose the morning one because I finish work late.",
    "Какое обстоятельство определяет выбор?",
    [
      "The morning fee is lower.",
      "The evening class conflicts with work.",
      "The teacher only works in the morning."
    ],
    1,
    "Even so признаёт плюс вечерней группы, но because вводит решающий аргумент.",
    "Признайте преимущество первого варианта и назовите свой выбор.",
    "The late class costs less, but the early one fits my week.",
    "Вечернее занятие дешевле, но утреннее удобнее по расписанию.",
    "Подчеркните late и early контрастным ударением."
  ],
  "B2": [
    "I would not rule out Friday. I would rather wait until the tests are finished before we promise a date.",
    "Что просит сделать говорящий?",
    [
      "Cancel the Friday option.",
      "Guarantee Friday immediately.",
      "Keep Friday possible without committing yet."
    ],
    2,
    "Not rule out оставляет пятницу возможной; wait before we promise откладывает обязательство.",
    "Сохраните возможность пятницы, не обещая её.",
    "Friday is still possible, but I cannot confirm it today.",
    "Пятница всё ещё возможна, но сегодня я не могу её подтвердить.",
    "Усильте possible и confirm по разные стороны паузы: возможность не равна обещанию."
  ],
  "C1": [
    "The figure itself is not in dispute. What concerns us is the comparison on which the recommendation rests.",
    "Что именно оспаривают собеседники?",
    [
      "The basis of the comparison.",
      "The numerical value itself.",
      "The right to make any recommendation."
    ],
    0,
    "What concerns us фокусирует вторую часть, а not in dispute исключает возражение к самой цифре.",
    "Сузьте возражение до способа сравнения.",
    "It is the comparison, not the figure, that needs a second look.",
    "Перепроверить стоит именно сравнение, а не цифру.",
    "Дайте comparison более сильное ударение, а not the figure произнесите как уточнение."
  ],
  "C2": [
    "If elegance were our only test, I would sign this off today. I should hate to mistake a neat explanation for a sufficient one.",
    "Which reading best fits the speaker’s stance?",
    [
      "They reject elegance as a virtue.",
      "They are withholding endorsement because elegance is not sufficient.",
      "They have approved the explanation subject to proofreading."
    ],
    1,
    "Контрфактическая предпосылка ограничивает похвалу. Вежливое I should hate to вводит содержательное сомнение.",
    "Не отвергая достоинства гипотезы, откажитесь считать его доказательством.",
    "Its neatness is a reason to test it, not a reason to trust it.",
    "Изящность гипотезы даёт повод проверить её, а не поверить в неё.",
    "Одинаковый ритм двух частей подчёркивает разницу между test и trust."
  ]
};
export function englishRoleDrills(level:CefrLevel):EnglishExercise[] {
  const [audioText,question,options,correctIndex,feedback,prompt,phrase,translationRu,explanation]=drills[level];
  const id='en_role_'+level.toLowerCase();
  return [
    {id:id+'_hear',type:'listen',skill:'listening',cefr:level,audioText,prompt:question,options,correctIndex,explanation:feedback},
    {id:id+'_reply',type:'speak',skill:'speaking',cefr:level,prompt,phrase,translationRu,explanation},
  ];
}
