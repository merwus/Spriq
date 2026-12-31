import type { CefrLevel, EnglishExercise, EnglishGrammarRule, EnglishLesson, EnglishVocabItem } from './englishTypes';
import type { WorldDialogue, WorldReadingPassage, WorldWritingPrompt } from './languages/types';

interface Scenario {
  level: CefrLevel; title: string; goal: string; genre: string; reading: string; ru: string;
  // English, IPA, part of speech, Russian, original example and translation.
  words: [string, string, string, string, string, string][];
  questions: [string, string[], number, string][];
  audio: [string, string, string[], number, string];
  grammar: [string, string, string, string, string, string, string, string];
  // Two people, starting with the first; each line has its own learner-facing translation.
  speakers: [string, string]; lines: [string, string][];
  writing: [string, string, number, string[], string[], string, string]; review: string;
}

export const ENGLISH_SCENARIOS: Scenario[] = [
  {
  "level": "A0",
  "title": "Бейдж и нужная дверь",
  "goal": "Представиться на первом занятии, спросить кабинет и понять короткий ответ.",
  "genre": "Бейдж и табличка",
  "reading": "Hello! I am Mina. My badge is green. My class is in room six. Tom is in room nine. His badge is blue. Room six: English with Kim.",
  "ru": "Привет! Я Мина. Мой бейдж зелёный. Моё занятие в шестом кабинете. Том в девятом. Его бейдж синий. Кабинет шесть: английский с Ким.",
  "words": [
    [
      "badge",
      "/bædʒ/",
      "noun",
      "бейдж",
      "My badge is blue.",
      "Мой бейдж синий."
    ],
    [
      "room",
      "/ruːm/",
      "noun",
      "комната; кабинет",
      "Is this room six?",
      "Это шестой кабинет?"
    ],
    [
      "green",
      "/ɡriːn/",
      "adjective",
      "зелёный",
      "It is a green bag.",
      "Это зелёная сумка."
    ]
  ],
  "questions": [
    [
      "Куда идёт Мина?",
      [
        "В кабинет 9",
        "В кабинет 6",
        "В кабинет 2"
      ],
      1,
      "Мина говорит My class is in room six. Кабинет Тома другой."
    ],
    [
      "Whose badge is blue?",
      [
        "Tom’s",
        "Mina’s",
        "Kim’s"
      ],
      0,
      "Сначала назван Tom, затем His badge. Цвет относится к его бейджу."
    ],
    [
      "Кто ведёт английский в шестом кабинете?",
      [
        "Мина",
        "Том",
        "Ким"
      ],
      2,
      "Надпись English with Kim указывает, с кем проходит занятие."
    ]
  ],
  "audio": [
    "Hi, I am Pat. My room is ten.",
    "Какой номер назвал новый ученик?",
    [
      "2",
      "10",
      "6"
    ],
    1,
    "Ten означает десять. Имя Pat не является номером."
  ],
  "grammar": [
    "Whose…? и принадлежность",
    "Whose + предмет + is this?",
    "Whose спрашивает о владельце. My используется перед предметом, mine заменяет сочетание my + предмет.",
    "Whose bag is this?",
    "Чья это сумка?",
    "It is mine bag.",
    "It is my bag.",
    "Перед bag нужно my; если предмет уже назван, можно ответить It is mine."
  ],
  "speakers": [
    "Lee",
    "Mina"
  ],
  "lines": [
    [
      "Hello. What is your name?",
      "Привет. Как тебя зовут?"
    ],
    [
      "I am Mina. Is this room six?",
      "Я Мина. Это шестой кабинет?"
    ],
    [
      "No. This is room nine.",
      "Нет. Это девятый кабинет."
    ],
    [
      "Room six? Here?",
      "Шестой кабинет? Здесь?"
    ],
    [
      "Yes. Here is your badge.",
      "Да. Вот твой бейдж."
    ],
    [
      "Thank you, Lee.",
      "Спасибо, Ли."
    ]
  ],
  "writing": [
    "Записка новому ученику",
    "Представьтесь, назовите цвет своего бейджа и номер своего кабинета. Используйте вымышленное имя.",
    10,
    [
      "i am",
      "my",
      "room"
    ],
    [
      "Читатель знает ваше имя",
      "Указаны цвет и номер",
      "Связка am/is не пропущена"
    ],
    "Hi! I am Bo. My badge is red. I am in room two.",
    "Привет! Я Бо. Мой бейдж красный. Я во втором кабинете."
  ],
  "review": "Не глядя в текст, назовите ваш кабинет и спросите, чей это бейдж. Завтра поменяйте цвет и номер."
},
  {
  "level": "A1",
  "title": "Встреча в библиотеке",
  "goal": "Узнать часы работы и договориться о встрече с учётом расписания.",
  "genre": "Объявление",
  "reading": "The Hill Library is open from ten to five on Saturdays. The reading group meets at eleven upstairs. You do not need a ticket. Please bring a pencil. The café next door opens at twelve. On Sundays the library is closed, but the café is open.",
  "ru": "По субботам библиотека Хилл работает с десяти до пяти. Кружок чтения собирается в одиннадцать этажом выше. Билет не нужен. Возьмите карандаш. Кафе по соседству открывается в двенадцать. В воскресенье библиотека закрыта, а кафе работает.",
  "words": [
    [
      "upstairs",
      "/ˌʌpˈsteəz/",
      "adverb",
      "наверху",
      "The club meets upstairs.",
      "Клуб собирается наверху."
    ],
    [
      "bring",
      "/brɪŋ/",
      "verb",
      "приносить",
      "Please bring a pencil.",
      "Пожалуйста, принесите карандаш."
    ],
    [
      "next door",
      "/ˌnekst ˈdɔː/",
      "phrase",
      "по соседству",
      "Our friends live next door.",
      "Наши друзья живут по соседству."
    ]
  ],
  "questions": [
    [
      "When does the group start?",
      [
        "At ten",
        "At twelve",
        "At eleven"
      ],
      2,
      "At eleven относится к reading group; десять и двенадцать — время открытия двух заведений."
    ],
    [
      "Какой предмет нужен?",
      [
        "A ticket",
        "A pencil",
        "A cup"
      ],
      1,
      "Билет не требуется, но читателя просят принести карандаш."
    ],
    [
      "It is Sunday. Where can you meet a friend?",
      [
        "In the café",
        "In the library",
        "In the reading group"
      ],
      0,
      "В воскресенье именно кафе остаётся открытым."
    ]
  ],
  "audio": [
    "Meet me outside the library at half past ten. We can go upstairs together.",
    "Когда подойти к библиотеке?",
    [
      "10:15",
      "11:30",
      "10:30"
    ],
    2,
    "Half past ten — половина одиннадцатого, то есть 10:30."
  ],
  "grammar": [
    "Время работы и момент встречи",
    "from … to … / at + время",
    "У отрезка времени есть начало и конец: from nine to one. Для отдельной встречи достаточно at.",
    "The shop is open from nine to one.",
    "Магазин открыт с девяти до часу.",
    "We meet from eleven.",
    "We meet at eleven.",
    "Назван момент начала встречи, а не диапазон."
  ],
  "speakers": [
    "Ravi",
    "June"
  ],
  "lines": [
    [
      "Is the reading group on Sunday?",
      "Кружок чтения в воскресенье?"
    ],
    [
      "No, it meets on Saturday.",
      "Нет, он собирается в субботу."
    ],
    [
      "What time does it start?",
      "Во сколько начало?"
    ],
    [
      "At eleven. Can you come at ten forty-five?",
      "В одиннадцать. Можешь подойти в десять сорок пять?"
    ],
    [
      "Yes. Outside the library?",
      "Да. У библиотеки?"
    ],
    [
      "Yes. I have two pencils.",
      "Да. У меня два карандаша."
    ]
  ],
  "writing": [
    "Приглашение в клуб",
    "Пригласите знакомого в клуб: укажите день, время и место. Спросите, сможет ли он прийти. Возьмите другой день и время, чем в объявлении.",
    16,
    [
      "on",
      "at",
      "can you"
    ],
    [
      "Понятно, куда прийти",
      "Есть и день, и время",
      "В конце есть вопрос адресату"
    ],
    "Hi Sam! Our art club meets on Tuesday at three in room four. Can you come with me?",
    "Привет, Сэм! Наш художественный клуб собирается во вторник в три в четвёртом кабинете. Пойдёшь со мной?"
  ],
  "review": "Закройте объявление. Спросите вслух о дне и времени встречи; ответьте с on и at. На следующий день перенесите её на пятницу."
},
  {
  "level": "A2",
  "title": "Потерянный рюкзак",
  "goal": "Описать вещь и отличить потерянное от уже найденного.",
  "genre": "Переписка с бюро находок",
  "reading": "Yesterday I left a dark red backpack on the bus to Mill Park. There was a yellow lunch box inside. This morning the bus office sent me a photo of a red bag. It looked like mine, but its zip was black. My zip is silver. The office will call me after the driver checks the last bus. I do not need to visit the station yet.",
  "ru": "Вчера я оставил тёмно-красный рюкзак в автобусе до Милл-парка. Внутри была жёлтая коробка для обеда. Сегодня утром из автобусного бюро прислали фото красной сумки. Она была похожа на мою, но молния у неё была чёрной. У моей серебристая. Из бюро мне позвонят, когда водитель проверит последний автобус. На вокзал пока ехать не нужно.",
  "words": [
    [
      "zip",
      "/zɪp/",
      "noun",
      "застёжка-молния",
      "The zip is silver.",
      "Молния серебристая."
    ],
    [
      "inside",
      "/ˌɪnˈsaɪd/",
      "adverb",
      "внутри",
      "My gloves were inside.",
      "Мои перчатки были внутри."
    ],
    [
      "leave behind",
      "/liːv bɪˈhaɪnd/",
      "verb",
      "забывать, оставлять",
      "I left my coat behind.",
      "Я забыл своё пальто."
    ]
  ],
  "questions": [
    [
      "Why does the first bag seem wrong?",
      [
        "The zip is a different colour.",
        "The bag is too small.",
        "It has no zip."
      ],
      0,
      "Цвет рюкзака похож, отличается цвет молнии."
    ],
    [
      "Which happened first?",
      [
        "The office sent a photo.",
        "The passenger left a backpack.",
        "The driver checked the last bus."
      ],
      1,
      "Yesterday предшествует this morning; проверка ещё впереди."
    ],
    [
      "What should the passenger do now?",
      [
        "Take another photo at the station.",
        "Buy a new lunch box.",
        "Wait for the office to call."
      ],
      2,
      "Бюро само позвонит после проверки."
    ]
  ],
  "audio": [
    "We have two bags. One is green; the other is dark red with a silver zip. Please bring a photo when you collect yours.",
    "Что просят принести, когда придёте за вещью?",
    [
      "A ticket",
      "A photo",
      "A key"
    ],
    1,
    "Bring a photo — просьба принести фотографию; цвета только описывают сумки."
  ],
  "grammar": [
    "It looked like mine: сходство, а не тождество",
    "look like + существительное или mine/yours",
    "Look like сообщает о внешнем сходстве; mine заменяет my bag. Не путайте look like a bag и look red, где прилагательное идёт без like.",
    "It looks like yours, but the zip is different.",
    "Она похожа на твою, но молния другая.",
    "It looks like my.",
    "It looks like mine.",
    "После my нужен предмет; mine употребляется самостоятельно."
  ],
  "speakers": [
    "Ari",
    "Clerk"
  ],
  "lines": [
    [
      "I think I left my bag on the number twelve bus.",
      "Кажется, я оставил сумку в двенадцатом автобусе."
    ],
    [
      "When did you get off?",
      "Когда вы вышли?"
    ],
    [
      "Yesterday at about six. It is red with a silver zip.",
      "Вчера около шести. Она красная с серебристой молнией."
    ],
    [
      "Was there anything inside?",
      "Что-нибудь было внутри?"
    ],
    [
      "Yes, a yellow lunch box.",
      "Да, жёлтая коробка для обеда."
    ],
    [
      "Thanks. I will check with the driver and call you back.",
      "Спасибо. Я спрошу у водителя и перезвоню."
    ]
  ],
  "writing": [
    "Заявка в бюро находок",
    "Напишите о другой потерянной вещи. Укажите где и когда потеряли её, приведите две приметы, спросите, как её забрать.",
    26,
    [
      "left",
      "yesterday",
      "could"
    ],
    [
      "Есть время и место",
      "Две детали позволяют отличить вещь от похожей",
      "В конце есть вежливый вопрос"
    ],
    "Hello, I left my umbrella on the bus yesterday evening. It is small and green with a white handle. Could you tell me where to collect it if you find it?",
    "Здравствуйте, вчера вечером я оставил зонтик в автобусе. Он маленький, зелёный, с белой ручкой. Подскажите, где его забрать, если он найдётся?"
  ],
  "review": "Перескажите без текста три шага: потеря, фотография, следующий звонок. Позже замените рюкзак пальто и укажите две новые приметы."
},
  {
  "level": "B1",
  "title": "Передача смены в мастерской",
  "goal": "Передать коллеге, что сделано, что осталось и что делать при задержке.",
  "genre": "Запись в журнале смены",
  "reading": "Mara, I have put the repaired lamps on the blue shelf, but I have not tested the green one yet. Its owner plans to come at four. If the test takes longer than expected, please ring her before she sets off. Yesterday two visitors came all the way across town for items that were not ready. I used to leave a note on the door, but a phone call saves people the journey. The number is on the repair slip, not on the lamp itself.",
  "ru": "Мара, я поставил отремонтированные лампы на синюю полку, но зелёную ещё не проверил. Хозяйка собирается прийти в четыре. Если проверка затянется, позвони ей до того, как она выйдет из дома. Вчера двое посетителей приехали через весь город за ещё не готовыми вещами. Раньше я оставлял записку на двери, но телефонный звонок избавляет людей от поездки. Номер на квитанции, не на самой лампе.",
  "words": [
    [
      "set off",
      "/set ˈɒf/",
      "verb",
      "отправляться в путь",
      "Call before you set off.",
      "Позвони до того, как отправишься."
    ],
    [
      "repair slip",
      "/rɪˈpeə slɪp/",
      "noun",
      "квитанция на ремонт",
      "Keep your repair slip.",
      "Сохраните квитанцию на ремонт."
    ],
    [
      "yet",
      "/jet/",
      "adverb",
      "пока ещё (в отрицании)",
      "We have not opened it yet.",
      "Мы его пока не открыли."
    ]
  ],
  "questions": [
    [
      "Which task is still open?",
      [
        "Putting lamps on the shelf",
        "Checking the green lamp",
        "Printing a repair slip"
      ],
      1,
      "Not … yet указывает на незавершённую проверку."
    ],
    [
      "Why did the writer change the way people are told?",
      [
        "Visitors could not read notes.",
        "Telephone calls cost less than paper.",
        "A note on the door comes too late for travellers."
      ],
      2,
      "Люди увидят записку только после поездки; звонок может её предотвратить."
    ],
    [
      "Что делать, если проверка закончится поздно?",
      [
        "Позвонить по номеру на квитанции до отъезда хозяйки.",
        "Оставить лампу у двери без проверки.",
        "Попросить хозяйку позвонить другим посетителям."
      ],
      0,
      "Условие if и слово before задают порядок: при задержке предупредить заранее."
    ]
  ],
  "audio": [
    "The green lamp is fine now, but its owner has already left home. Do not ring her again. Put it by the desk so she can collect it.",
    "Что изменилось после записи в журнале?",
    [
      "Теперь лампу можно выдавать.",
      "Приёмка закрылась раньше.",
      "Хозяйка отказалась от лампы."
    ],
    0,
    "Is fine now и collect it говорят о готовности. Причины отказываться от вещи нет."
  ],
  "grammar": [
    "Before и if о будущем",
    "if/before + Present Simple, главная часть с will или просьбой",
    "Будущее значение не требует will в обычном придаточном времени или условия. Просьба может быть в главной части.",
    "If the part arrives, call me before you close.",
    "Если деталь придёт, позвоните до закрытия.",
    "Call me before you will close.",
    "Call me before you close.",
    "Before вводит время будущего действия: close остаётся в Present Simple."
  ],
  "speakers": [
    "Mara",
    "Jo"
  ],
  "lines": [
    [
      "Which lamp did you say was ready?",
      "Ты сказал, какая лампа готова?"
    ],
    [
      "The white one. I have not tested the green one yet.",
      "Белая. Зелёную я ещё не проверил."
    ],
    [
      "Should I call its owner straight away?",
      "Сразу позвонить хозяйке?"
    ],
    [
      "Only if you need more time. She lives across town.",
      "Только если тебе понадобится больше времени. Она живёт на другом конце города."
    ],
    [
      "Got it. Where did she leave her number?",
      "Понятно. Где она оставила номер?"
    ],
    [
      "On the repair slip. I clipped it to the folder.",
      "На квитанции. Я прикрепил её к папке."
    ]
  ],
  "writing": [
    "Записка сменщику",
    "Вы дежурите в пункте проката. Один велосипед готов, у другого не проверили свет. Напишите сменщику, как предупредить посетителя в случае задержки и почему это важно.",
    42,
    [
      "yet",
      "if",
      "before"
    ],
    [
      "Сменщик отличит готовое от незавершённого",
      "Условие и действие связаны",
      "Понятно, почему нельзя ждать появления посетителя"
    ],
    "Hi Jo, the blue bike is ready for collection, but I have not checked the light on the grey one yet. If it needs a new battery, please text the customer before he leaves home. He has a long journey and came here for nothing last time. Thanks for taking over.",
    "Джо, синий велосипед готов к выдаче, а свет на сером я пока не проверил. Если нужна новая батарейка, напиши клиенту до его выхода из дома. Он живёт далеко и в прошлый раз приехал зря. Спасибо, что подменяешь."
  ],
  "review": "Не читая образец, дайте сменщику устную сводку: готово, осталось, если… Повторите позже от лица сменщика, изменив обстоятельства."
},
  {
  "level": "B2",
  "title": "Как читать отчёт о пробном расписании",
  "goal": "Отделить наблюдение от причины и предложить решение с оговоркой.",
  "genre": "Записка для транспортного совета",
  "reading": "For six weeks a neighbourhood bus left the market ten minutes later than usual. The operator points to the rise in evening passengers as evidence that the revised timetable works. Shopkeepers welcome the final departure because their staff can now finish closing up without rushing. Yet the trial coincided with a street fair, and morning services were unchanged. We know that the later bus carried more people; we do not know how many of them would have used it on an ordinary evening. Before making the change permanent, the council could extend the trial beyond the fair and ask passengers which service they would otherwise take.",
  "ru": "Шесть недель районный автобус уезжал от рынка на десять минут позже обычного. Перевозчик считает рост числа вечерних пассажиров свидетельством успеха нового расписания. Владельцам магазинов удобен последний рейс: сотрудники успевают спокойно закрыться. Но эксперимент совпал с ярмаркой, а утренние рейсы не менялись. Известно, что поздний автобус перевёз больше людей; неизвестно, сколько поехало бы на нём в обычный вечер. Прежде чем закреплять изменение, совет мог бы продлить испытание после ярмарки и спросить пассажиров, каким рейсом они иначе воспользовались бы.",
  "words": [
    [
      "coincide with",
      "/ˌkəʊɪnˈsaɪd wɪð/",
      "verb",
      "совпадать по времени с",
      "The trial may coincide with the fair.",
      "Эксперимент может совпасть с ярмаркой."
    ],
    [
      "otherwise",
      "/ˈʌðəwaɪz/",
      "adverb",
      "в противном случае; иначе",
      "Which bus would you otherwise take?",
      "Каким автобусом вы иначе воспользовались бы?"
    ],
    [
      "departure",
      "/dɪˈpɑːtʃə/",
      "noun",
      "отправление",
      "The later departure suits staff.",
      "Более позднее отправление удобно сотрудникам."
    ]
  ],
  "questions": [
    [
      "Which finding was directly observed?",
      [
        "The later service carried more passengers.",
        "The fair had no effect.",
        "Staff always took the previous bus."
      ],
      0,
      "Количество поездок наблюдали непосредственно; причины роста не отделены друг от друга."
    ],
    [
      "What would an extension beyond the fair help investigators do?",
      [
        "Calculate everyone’s income.",
        "See whether the pattern continues without that event.",
        "Show that mornings need fewer buses."
      ],
      1,
      "Продление меняет условие, которое сейчас мешает интерпретировать результат."
    ],
    [
      "Which summary best represents the shopkeepers?",
      [
        "They oppose any new route.",
        "They ran the survey themselves.",
        "They value a departure that fits closing time."
      ],
      2,
      "Владельцы говорят об удобстве для персонала, а не доказывают источник роста."
    ]
  ],
  "audio": [
    "I am in favour of keeping the service for another month, not of signing a permanent contract. Those are two separate decisions.",
    "Какое действие говорящий поддерживает сейчас?",
    [
      "A permanent contract",
      "An extra month of testing",
      "An immediate cancellation"
    ],
    1,
    "For another month обозначает ограниченный срок. Слово not исключает постоянный договор."
  ],
  "grammar": [
    "Прошлое условие и осторожный вывод",
    "might have + past participle",
    "Might have описывает возможное объяснение прошлого; must have выражает гораздо более сильную уверенность.",
    "The fair might have drawn extra passengers.",
    "Возможно, ярмарка привлекла дополнительных пассажиров.",
    "The fair might drew more people.",
    "The fair might have drawn more people.",
    "Для предположения о завершённом событии нужны have и форма drawn."
  ],
  "speakers": [
    "Nora",
    "Pavel"
  ],
  "lines": [
    [
      "So the new timetable has settled the question?",
      "Значит, новое расписание закрыло вопрос?"
    ],
    [
      "It has settled one question: people used the later bus during the fair.",
      "Один вопрос закрыт: во время ярмарки люди ездили на позднем автобусе."
    ],
    [
      "Shop staff say they can finish work without rushing.",
      "Работники магазинов говорят, что успевают спокойно закончить работу."
    ],
    [
      "That is a real benefit, but it does not explain the whole increase.",
      "Это реальное преимущество, но оно не объясняет весь рост."
    ],
    [
      "Would you keep the bus for a month after the fair?",
      "Ты бы оставил автобус на месяц после ярмарки?"
    ],
    [
      "Yes, provided we compare like evenings and record when shops close.",
      "Да, если мы сравним сходные вечера и запишем, когда закрываются магазины."
    ]
  ],
  "writing": [
    "Рекомендация по результатам пилота",
    "Сад открыл вечерний вход во время каникул, посещаемость выросла. Напишите организаторам: что известно, почему причина неясна, какой следующий шаг поможет принять решение.",
    60,
    [
      "during",
      "might",
      "compare"
    ],
    [
      "Наблюдение не названо доказанной причиной",
      "Названа альтернативная причина",
      "Следующий шаг позволит сравнить сопоставимые вечера"
    ],
    "The garden welcomed more evening visitors during the school holidays. That result is encouraging, especially for families who cannot arrive before six. However, the holidays themselves might explain part of the increase. I suggest keeping the gate open for four normal school weeks. We could then compare evenings with similar weather and ask first-time visitors whether the later opening influenced their decision.",
    "Во время каникул в сад по вечерам приходило больше посетителей. Это обнадёживает, особенно семьи, которые не успевают до шести. Однако часть роста могли дать сами каникулы. Предлагаю открывать вход и в течение четырёх обычных учебных недель. Тогда можно сравнить вечера с похожей погодой и спросить новых посетителей, повлияло ли на их решение время работы."
  ],
  "review": "Перескажите вывод перевозчику, потом человеку, сомневающемуся в пилоте. Сохраните одни и те же факты, но поменяйте порядок аргументов."
},
  {
  "level": "C1",
  "title": "Кому доступны материалы архива?",
  "goal": "Сопоставить две позиции и предложить компромисс, не приписав сторонам лишнего.",
  "genre": "Две записки редактору",
  "reading": "The archivist writes: “We can publish the catalogue this month, but a catalogue is a map, not the collection. Some letters still have no reliable date. Giving every entry the same polished description would make a guess look like a finding.” A teacher responds: “My students need a way in, not a verdict on each letter. If uncertainty keeps everything behind a closed door, they never learn what uncertainty looks like.” The two writers disagree less about accuracy than about where its limits should be visible. One fears that a tidy interface will conceal doubt; the other fears that an empty one will conceal the material. Neither argues that an undated letter should be assigned a date simply to complete a table.",
  "ru": "Архивист пишет: «В этом месяце мы можем опубликовать каталог, но каталог — это карта, а не само собрание. Для части писем надёжной датировки нет. Одинаково отточенные описания превратят догадку в подобие установленного факта». Преподаватель отвечает: «Моим ученикам нужен вход в материал, а не окончательный вердикт по каждому письму. Если из-за неопределённости всё останется за закрытой дверью, они не научатся её замечать». Авторы расходятся не столько в вопросе точности, сколько в том, где должны быть видны её пределы. Один боится, что аккуратный интерфейс скроет сомнения, другой — что пустой скроет сами материалы. Никто не предлагает присваивать письму дату только ради заполненной таблицы.",
  "words": [
    [
      "provisional",
      "/prəˈvɪʒənəl/",
      "adjective",
      "предварительный",
      "The date is provisional.",
      "Датировка предварительная."
    ],
    [
      "conceal",
      "/kənˈsiːl/",
      "verb",
      "скрывать",
      "Uniform labels can conceal uncertainty.",
      "Однообразные подписи могут скрывать неопределённость."
    ],
    [
      "attribute",
      "/əˈtrɪbjuːt/",
      "verb",
      "приписывать",
      "Do not attribute that view to both writers.",
      "Не приписывайте эту позицию обоим авторам."
    ]
  ],
  "questions": [
    [
      "Which claim would both writers reject?",
      [
        "A catalogue may help readers.",
        "Some dates are uncertain.",
        "A neat table justifies inventing a date."
      ],
      2,
      "Заключительная фраза явно ограничивает позиции обоих участников."
    ],
    [
      "What does “a map, not the collection” do in the archivist’s argument?",
      [
        "It separates guidance from the evidence itself.",
        "It implies that the catalogue should give directions.",
        "It accuses the teacher of losing material."
      ],
      0,
      "Метафора проводит различие между описанием и самим письмом, а не местоположением."
    ],
    [
      "Which pilot addresses both concerns most directly?",
      [
        "Hide all letters until every date is fixed.",
        "Release selected entries with visible uncertainty labels and reasons.",
        "Publish all dates without comment."
      ],
      1,
      "Открытые записи дают доступ, а объяснённые оговорки не маскируют неопределённость."
    ]
  ],
  "audio": [
    "I would not hold the catalogue back, exactly. What I would hold back is the claim that the entries are equally certain.",
    "What distinction is the speaker making?",
    [
      "Between teachers and pupils",
      "Between letters and photographs",
      "Between publication and a claim of equal certainty"
    ],
    2,
    "Повтор hold back с разными дополнениями переносит возражение с самой публикации на качество утверждения."
  ],
  "grammar": [
    "Фокус без ложной противоположности",
    "not so much X as Y / What … is …",
    "Not so much X as Y уточняет относительный акцент, а не обязательно полностью отрицает X. What … is … переносит ударение на новую информацию.",
    "The issue is not so much access as the terms of access.",
    "Дело не столько в доступе, сколько в его условиях.",
    "What concerns us are the lack of dates.",
    "What concerns us is the lack of dates.",
    "В этом примере фокус — единственное число the lack, а dates входит в зависимый оборот."
  ],
  "speakers": [
    "Inez",
    "Asha"
  ],
  "lines": [
    [
      "Am I right in hearing a request to postpone publication?",
      "Правильно ли я слышу в ваших словах просьбу отложить публикацию?"
    ],
    [
      "Not quite. What I want postponed is the promise of a definitive catalogue.",
      "Не совсем. Пока я бы отложила обещание исчерпывающего каталога."
    ],
    [
      "Then we could let readers see a sample, provided the labels explain our doubts.",
      "Тогда мы могли бы показать читателям часть материалов, если подписи объясняют наши сомнения."
    ],
    [
      "Yes, and give them a dated entry beside an undated one. The contrast matters.",
      "Да, и поставить рядом датированную запись и недатированную. Контраст важен."
    ],
    [
      "I can ask students what they believe each label commits us to.",
      "Я могу спросить студентов, что, по их мнению, мы утверждаем каждой подписью."
    ],
    [
      "That would tell us more than asking whether the page looks clear.",
      "Это скажет больше, чем вопрос о том, понятна ли страница на вид."
    ]
  ],
  "writing": [
    "Посредник на редакционной встрече",
    "Куратор хочет показать черновики выставки, редактор опасается, что публика сочтёт их окончательными. Напишите короткую записку обеим сторонам: точно передайте опасения, предложите проверяемый компромисс и условие пересмотра.",
    80,
    [
      "whereas",
      "provisional",
      "if"
    ],
    [
      "Позиции переданы без приписывания мотивов",
      "Форма компромисса отвечает обоим возражениям",
      "Критерий пересмотра можно наблюдать"
    ],
    "The curator wants visitors to see how an exhibition takes shape, whereas the editor worries that unfinished labels may be quoted as settled judgements. These concerns need not rule each other out. We could display two drafts alongside their revised versions, with a provisional status label and a short account of what changed. Before extending the display, ask a small group of readers to identify which statements still need checking. If readers repeatedly mistake a draft for a final claim, revise the labels rather than withdrawing the examples altogether.",
    "Куратор хочет показать, как создаётся выставка, а редактор опасается, что черновые подписи будут цитировать как окончательные суждения. Эти соображения совместимы. Можно показать два черновика рядом с исправленными версиями, пометив их как предварительные и кратко указав изменения. До расширения экспозиции стоит попросить читателей определить, какие утверждения требуют проверки. Если черновик систематически принимают за окончательное утверждение, лучше исправить подписи, чем убрать примеры целиком."
  ],
  "review": "Набросайте два отдельных тезиса по памяти. Объедините их в рекомендацию, не используя agree или disagree. Позже перескажите её человеку вне архива."
},
  {
  "level": "C2",
  "title": "Как передать подтекст, не исказив свидетельство",
  "goal": "Свести свидетельства разного регистра и сохранить границу между фактом, намёком и выводом.",
  "genre": "Стенограмма и полевые заметки",
  "reading": "In the minutes, the chair described the trial as “a remarkably economical use of conversation”. On the page the phrase looks like praise. In the room it followed a twenty-minute silence, during which three people had tried, unsuccessfully, to find the unmute button. A participant later wrote that the silence had at least spared the group its customary round of speeches. Neither account tells us whether a decision would have been better had everybody spoken. The minutes duly record unanimous approval, adding in smaller type that two members submitted comments the following day. An editor could call the vote unanimous without misquoting the minutes and still leave a reader with quite the wrong picture. The question is not whether to keep the word, but what a reader would reasonably take it to exclude.",
  "ru": "В протоколе председатель назвал эксперимент «на редкость экономным расходованием слов». На бумаге это похоже на похвалу. Но в зале реплика прозвучала после двадцати минут молчания, пока трое безуспешно искали кнопку включения микрофона. Позже один участник написал, что тишина хотя бы избавила всех от привычной череды речей. Ни один рассказ не показывает, стало бы решение лучше, выскажись все. Протокол исправно фиксирует единогласное одобрение и мелким шрифтом добавляет, что двое прислали комментарии на следующий день. Редактор может назвать голосование единогласным и, формально точно процитировав протокол, создать у читателя совершенно неверное впечатление. Вопрос не в том, оставить ли это слово, а в том, какие выводы читатель обоснованно сочтёт несовместимыми с ним.",
  "words": [
    [
      "unanimous",
      "/juːˈnænɪməs/",
      "adjective",
      "единогласный",
      "The recorded vote was unanimous.",
      "Зафиксированный в протоколе результат был единогласным."
    ],
    [
      "qualify",
      "/ˈkwɒlɪfaɪ/",
      "verb",
      "оговорить; ограничить утверждение",
      "A footnote qualifies the claim.",
      "Примечание уточняет пределы утверждения."
    ],
    [
      "implication",
      "/ˌɪmplɪˈkeɪʃən/",
      "noun",
      "подразумеваемый смысл",
      "A true sentence can carry a false implication.",
      "Истинная фраза может порождать ложное впечатление."
    ]
  ],
  "questions": [
    [
      "What makes the chair’s phrase pragmatically unstable?",
      [
        "Economical normally means inaccurate.",
        "The context supports irony, though the written phrase admits literal praise.",
        "The chair later withdrew the words."
      ],
      1,
      "Затянувшаяся вынужденная тишина позволяет услышать иронию; внутреннее намерение говорящего не доказано."
    ],
    [
      "Which inference goes beyond both sources?",
      [
        "Some participants had difficulty unmuting.",
        "Two members sent comments later.",
        "A fully aired discussion would have changed the vote."
      ],
      2,
      "Контрфактический результат прямо оставлен неизвестным; трудности и поздние комментарии описаны."
    ],
    [
      "Which headline is least likely to imply more than the evidence supports?",
      [
        "Minutes record unanimous vote; some comments followed later",
        "Silent opponents forced to approve trial",
        "Full debate produces unanimous endorsement"
      ],
      0,
      "Первый вариант приписывает сведения источнику и разводит голосование и последующее обсуждение."
    ]
  ],
  "audio": [
    "The chair called the silence productive. Well, nobody interrupted anybody; I can give it that. Whether anyone was heard is another matter.",
    "What does “I can give it that” concede here?",
    [
      "That everyone had a fair hearing.",
      "Only the narrow point that interruptions were absent.",
      "That the minutes were deliberately false."
    ],
    1,
    "Уступка ограничена отсутствием перебиваний. Следующая фраза намеренно отделяет это от возможности высказаться."
  ],
  "grammar": [
    "Контрфактическая инверсия и границы доказательства",
    "had + subject + past participle, … might have …",
    "Had everyone spoken заменяет if everyone had spoken, а сочетание might have оставляет результат открытым. Would have в таком выводе выражало бы более сильную уверенность.",
    "Had everyone spoken, the wording might have changed.",
    "Если бы все высказались, формулировка, возможно, изменилась бы.",
    "Had everyone spoke, the wording might have changed.",
    "Had everyone spoken, the wording might have changed.",
    "При инверсии сохраняется Past Perfect: had + подлежащее + причастие spoken."
  ],
  "speakers": [
    "Editor",
    "Reporter"
  ],
  "lines": [
    [
      "Can we say the proposal passed without dissent?",
      "Можем написать, что предложение приняли без возражений?"
    ],
    [
      "The minutes show no dissenting vote. That is a narrower claim.",
      "В протоколе нет голосов против. Это более узкое утверждение."
    ],
    [
      "Would a note about the microphones cast doubt on the count?",
      "Не поставит ли упоминание микрофонов под сомнение подсчёт?"
    ],
    [
      "Not if we distinguish the count from the chances people had to speak.",
      "Нет, если разделим подсчёт голосов и возможность выступить."
    ],
    [
      "Then I will keep the recorded outcome and qualify what preceded it.",
      "Тогда я оставлю зафиксированный исход и уточню, что ему предшествовало."
    ],
    [
      "Good. Leave the chair’s private intention where it belongs: outside our evidence.",
      "Хорошо. Не будем делать вид, будто располагаем сведениями о личном замысле председателя."
    ]
  ],
  "writing": [
    "Один факт для двух аудиторий",
    "Дано: жюри не вручило первый приз; из записки секретаря следует, что две работы не успели обсудить. Напишите сначала короткую газетную заметку, затем редакторский комментарий: какая двусмысленность возникла бы без оговорки? Не домысливайте намерения жюри.",
    95,
    [
      "according to",
      "does not",
      "suggest"
    ],
    [
      "Заметка сама по себе не вводит читателя в заблуждение",
      "Комментарий отделяет смысл формулировки от неподтверждённого мотива",
      "У двух частей заметно различаются адресат и регистр"
    ],
    "News brief: No first prize was awarded at the spring exhibition. According to a note from the secretary, the jury did not reach two entries before the session ended. The note does not say how either entry would have been rated. Editorial note: Saying that no work merited the prize would turn an outcome into a judgement of every entrant. Even the shorter phrase “the jury declined to award a prize” may suggest a deliberate verdict following a complete review. Keep the recorded outcome, name the limit on discussion, and resist the temptation to supply the jury with a more coherent intention than the evidence warrants.",
    "Новость: на весенней выставке первый приз не вручили. По записке секретаря жюри до конца заседания не дошло до двух работ. В записке не сказано, как их оценили бы. Редактору: фраза «ни одна работа не заслужила приза» превратит итог в оценку каждого участника. Даже «жюри отказалось вручать приз» может намекнуть на сознательный вердикт после полного рассмотрения. Сохраните зафиксированный результат, уточните предел обсуждения и не наделяйте жюри более последовательным намерением, чем позволяют имеющиеся сведения."
  ],
  "review": "Восстановите по памяти одну подтверждённую деталь, один подразумеваемый смысл и одну недоказуемую догадку. Завтра перефразируйте заголовок для двух разных аудиторий."
},
];

const key = (s: Scenario) => 'en_studio_' + s.level.toLowerCase();
export const SCENARIO_READINGS: WorldReadingPassage[] = ENGLISH_SCENARIOS.map(s => ({
  id: key(s) + '_read', level: s.level, title: s.title, genre: s.genre, text: s.reading,
  translationRu: s.ru, glossary: s.words.map(([term, , , ru]) => ({term, ru})),
  questions: s.questions.map(([prompt, options, correctIndex, explanation]) => ({prompt, options, correctIndex, explanation})),
}));
export const SCENARIO_WRITINGS: WorldWritingPrompt[] = ENGLISH_SCENARIOS.map(s => {
  const [title, scenario, minWords, targetKeywords, rubricChecklist, modelAnswer, modelTranslationRu] = s.writing;
  return {id: key(s) + '_write', level: s.level, title, scenario: scenario + ' После черновика перечитайте ответ глазами адресата и исправьте одну неточную формулировку.', minWords, targetKeywords, rubricChecklist, modelAnswer, modelTranslationRu};
});
export const SCENARIO_DIALOGUES: WorldDialogue[] = ENGLISH_SCENARIOS.map(s => ({
  id: key(s) + '_talk', level: s.level, title: s.title, situation: s.goal + ' Поменяйтесь ролями; затем разыграйте похожий случай со своими деталями.',
  keyPhrases: [s.lines[2], s.lines[4]].map(([text, ru]) => ({text, ru})),
  lines: s.lines.map(([text, ru], i) => ({speaker: i % 2 ? 'B' : 'A', name: s.speakers[i % 2], text, ru})),
}));
export function scenarioMaterials(level: CefrLevel) {
  const s = ENGLISH_SCENARIOS.find(x => x.level === level)!;
  const id = key(s);
  const [title, formula, explanation, en, ru, wrong, right, why] = s.grammar;
  const grammar: EnglishGrammarRule = {title, formula, explanation, examples: [{en, ru}], commonMistake:{wrong, right, why}};
  const vocab: EnglishVocabItem[] = s.words.map(([word, transcription, partOfSpeech, translation, example, exampleRu], i) => ({
    id: id + '_word' + (i + 1), cefr: level, word, transcription, partOfSpeech, translation, example, exampleRu,
  }));
  const [audioText, prompt, options, correctIndex, audioExplanation] = s.audio;
  const listening: EnglishExercise = {id:id + '_listen', type:'listen', skill:'listening', cefr:level, audioText, prompt, options, correctIndex, explanation:audioExplanation};
  const [phrase, translationRu] = s.lines[3];
  const spoken: EnglishExercise = {id:id + '_speak', type:'speak', skill:'speaking', phrase, translationRu, prompt:'Возьмите роль ' + s.speakers[1] + '. Ответьте собеседнику: «' + s.lines[2][0] + '»', explanation: s.goal + ' Образец: ' + phrase + ' Теперь дайте свой ответ с другой деталью.'};
  const lesson: EnglishLesson = {
    id: id + '_case', title: 'Практикум: ' + s.title, desc: s.goal, xp: 40 + ENGLISH_SCENARIOS.indexOf(s) * 5,
    exercises: [
      ...s.questions.map(([prompt, options, correctIndex, explanation], i): EnglishExercise => ({id:id + '_read' + i, type:'multiple_choice', prompt, sentence:s.reading, options, correctIndex, explanation, skill:'vocab'})),
      listening,
      {id:id + '_match',type:'match_pairs',prompt:'Восстановите значение трёх выражений из ситуации',skill:'vocab',pairs:vocab.map(v=>({en:v.word,ru:v.translation})),explanation:vocab.map(v=>v.example + ' — ' + v.exampleRu).join(' ') + ' ' + s.review},
    ],
  };
  return {grammar, vocab, lesson, spoken};
}
