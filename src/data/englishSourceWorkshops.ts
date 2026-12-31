import type { CefrLevel, EnglishExercise, EnglishLesson } from './englishTypes';
import type { WorldReadingPassage, WorldWritingPrompt } from './languages/types';

interface Dossier {
  level:CefrLevel; title:string; genre:string; text:string; translation:string;
  words:[string,string][]; qs:[string,string[],number,string][]; cloze:[string,string,string,string];
  out:[string,string,number,string[],string[],string,string]; follow:string;
}
const dossiers:Dossier[] = [
{
  "level": "A0",
  "title": "Какой поднос чей?",
  "genre": "Два заказа",
  "text": "Eva: Tea, milk and one egg, please. No bread.\n\nBen: Bread and two eggs, please. No milk. Thank you.",
  "translation": "Ева: Чай, молоко и одно яйцо, пожалуйста. Без хлеба.\n\nБен: Хлеб и два яйца, пожалуйста. Без молока. Спасибо.",
  "words": [
    [
      "egg",
      "яйцо"
    ],
    [
      "bread",
      "хлеб"
    ],
    [
      "no milk",
      "без молока"
    ]
  ],
  "qs": [
    [
      "Кому дать молоко?",
      [
        "Еве",
        "Бену",
        "Обоим"
      ],
      0,
      "Ева просит milk, Бен говорит no milk."
    ],
    [
      "How many eggs does Ben want?",
      [
        "One",
        "Two",
        "Three"
      ],
      1,
      "Two eggs относится к заказу Бена."
    ],
    [
      "Какой поднос подойдёт Еве?",
      [
        "Bread and milk",
        "Bread and two eggs",
        "Tea, milk and one egg"
      ],
      2,
      "Проверьте все три позиции и исключение no bread."
    ]
  ],
  "cloze": [
    "One egg for Eva. Two ___ for Ben.",
    "eggs",
    "Одно яйцо для Евы, два для Бена.",
    "После two нужно множественное число eggs."
  ],
  "out": [
    "Заказ для двоих",
    "Напишите две короткие строки для стойки кафе. У каждого человека должен быть свой напиток. Укажите хотя бы один продукт, который не нужен.",
    10,
    [
      "please",
      "no",
      "and"
    ],
    [
      "Есть два отдельных заказа",
      "Понятно, кому какой напиток",
      "Ясно, что не добавлять"
    ],
    "Mia: Tea and bread, please. No milk. Dan: Milk and one egg, please.",
    "Миа: чай и хлеб, пожалуйста. Без молока. Дэн: молоко и одно яйцо, пожалуйста."
  ],
  "follow": "Устно передайте заказ Евы, не глядя в текст. Затем закажите для себя другой напиток."
},
{
  "level": "A1",
  "title": "Кому кормить кота?",
  "genre": "Список дел и сообщение",
  "text": "Note on the fridge: Pip eats at eight in the morning and six in the evening. His food is in the small tin. The big tin is empty.\n\nMessage from Mo: I am at work until five. I can feed Pip in the evening. Can you come in the morning? His bowl is next to the window.",
  "translation": "Записка на холодильнике: Пип ест в восемь утра и в шесть вечера. Его корм в маленькой банке. Большая банка пустая.\n\nСообщение от Мо: я на работе до пяти. Вечером я могу покормить Пипа. Можешь зайти утром? Его миска у окна.",
  "words": [
    [
      "tin",
      "жестяная банка"
    ],
    [
      "empty",
      "пустой"
    ],
    [
      "bowl",
      "миска"
    ]
  ],
  "qs": [
    [
      "Кто предлагает взять вечернее кормление?",
      [
        "The pet owner in the fridge note",
        "Mo",
        "Nobody"
      ],
      1,
      "В сообщении от Мо: I can feed Pip in the evening."
    ],
    [
      "Куда положить корм?",
      [
        "Into the big tin",
        "By the door",
        "In the bowl next to the window"
      ],
      2,
      "Еда хранится в банке, а миска стоит у окна."
    ],
    [
      "What do you need to do at eight?",
      [
        "Give Pip food from the small tin.",
        "Open the empty tin.",
        "Meet Mo at work."
      ],
      0,
      "Время берётся из записки, свою роль узнаём из просьбы Мо."
    ]
  ],
  "cloze": [
    "The bowl is next ___ the window.",
    "to",
    "Миска рядом с окном.",
    "Рядом с чем-либо — next to + предмет."
  ],
  "out": [
    "Ответ соседу о питомце",
    "Предложите соседу разделить два дела: вы можете зайти утром, он — вечером. Уточните, где лежит корм. Не обязательно описывать реального питомца.",
    18,
    [
      "can",
      "morning",
      "where"
    ],
    [
      "Есть утренняя и вечерняя роли",
      "Есть вопрос о корме",
      "По тону это дружеское сообщение"
    ],
    "Hi Mo! I can come in the morning. Can you feed Pip in the evening? Where is the small tin of food?",
    "Привет, Мо! Я могу прийти утром. Ты можешь покормить Пипа вечером? Где маленькая банка с кормом?"
  ],
  "follow": "Договоритесь вслух о другом времени и проверьте, понимает ли собеседник, кто придёт утром."
},
{
  "level": "A2",
  "title": "Два билета и один перенос",
  "genre": "Квитанция и ответ кассы",
  "text": "Receipt: River Cinema, Friday, 7:00. Two seats, D4 and D5. Keep this email if you want to change a seat.\n\nBox office: You wrote that one friend cannot come. We can move one ticket to Sunday at four. The Friday ticket for D5 will not change. Please reply before Thursday evening and tell us whether Sunday is good for you.",
  "translation": "Квитанция: кинотеатр «Ривер», пятница, 19:00. Два места: D4 и D5. Сохраните письмо, если хотите поменять место.\n\nКасса: вы написали, что один друг не придёт. Мы можем перенести один билет на воскресенье в четыре. Пятничный билет на место D5 останется без изменений. Ответьте до вечера четверга и сообщите, удобно ли воскресенье.",
  "words": [
    [
      "receipt",
      "квитанция"
    ],
    [
      "seat",
      "место"
    ],
    [
      "move a ticket",
      "перенести билет"
    ]
  ],
  "qs": [
    [
      "Какой билет точно останется пятничным?",
      [
        "D4",
        "Оба",
        "D5"
      ],
      2,
      "Касса прямо подтверждает D5. Из предложения о переносе не следует, что оба билета меняются."
    ],
    [
      "Какой новый сеанс предлагают?",
      [
        "Sunday at four",
        "Thursday evening",
        "Friday at seven"
      ],
      0,
      "Четверг — срок для ответа, пятница — исходный сеанс."
    ],
    [
      "What still needs to happen?",
      [
        "The cinema must print the receipt.",
        "The customer needs to accept or decline the offer.",
        "Both friends must return both tickets."
      ],
      1,
      "Please reply и whether Sunday is good означают, что перенос пока не подтверждён."
    ]
  ],
  "cloze": [
    "Please reply ___ Thursday evening, not on Friday.",
    "before",
    "Пожалуйста, ответьте до вечера четверга, а не в пятницу.",
    "В письме стоит before: требуется ответ раньше указанного времени."
  ],
  "out": [
    "Подтверждение замены",
    "Кинотеатр предлагает заменить один из ваших двух субботних билетов на понедельник в шесть. Согласитесь, уточните, какой билет оставляете, и попросите подтверждение.",
    28,
    [
      "monday",
      "keep",
      "confirm"
    ],
    [
      "Указан новый день и время",
      "Из текста ясно, что меняется только один билет",
      "Есть просьба подтвердить изменение"
    ],
    "Hello, Monday at six is fine for me. Please move one ticket to that show and keep the other ticket for Saturday. Could you confirm the change by email? Thank you for your help.",
    "Здравствуйте, понедельник в шесть мне подходит. Пожалуйста, перенесите один билет на этот сеанс, а второй оставьте на субботу. Подтвердите изменение по почте. Спасибо за помощь."
  ],
  "follow": "Без квитанции объясните другу разницу между предложенной заменой и подтверждённым билетом."
},
{
  "level": "B1",
  "title": "Что брать на воркшоп?",
  "genre": "Объявление и уточнение организатора",
  "text": "Poster: Draw the Old Town, Saturday morning. Beginners welcome. Paper and pencils supplied. Meet outside the city museum at ten. There is no charge for the walk.\n\nUpdate from the organiser: Last time several people brought large bags because they expected to work indoors. We will be sketching outside for about an hour. Travel light. If the museum gate is closed, wait beside the fountain rather than at the back entrance. You only need money if you choose to join us for lunch afterwards.",
  "translation": "Афиша: рисуем старый город в субботу утром. Ждём и начинающих. Бумагу и карандаши предоставим. Сбор перед городским музеем в десять. Прогулка бесплатная.\n\nУточнение организатора: в прошлый раз некоторые пришли с большими сумками, думая, что будем рисовать внутри. Около часа мы проведём за зарисовками на улице. Возьмите минимум вещей. Если ворота музея закрыты, ждите у фонтана, а не у заднего входа. Деньги понадобятся только тем, кто захочет пойти после занятий на обед.",
  "words": [
    [
      "supplied",
      "предоставляются"
    ],
    [
      "travel light",
      "брать минимум вещей"
    ],
    [
      "afterwards",
      "потом, после этого"
    ]
  ],
  "qs": [
    [
      "Which idea from the poster might a first-time visitor misunderstand?",
      [
        "The museum is the meeting point, not the drawing room.",
        "The walk is only for experts.",
        "Saturday was changed to Sunday."
      ],
      0,
      "Афиша указывает точку сбора; уточнение объясняет, что рисовать будут снаружи."
    ],
    [
      "When would you need money?",
      [
        "To buy the required paper",
        "If you have lunch with the group",
        "Whenever the gate is closed"
      ],
      1,
      "Материалы предоставляют, участие бесплатно. Оплачивается только необязательный обед."
    ],
    [
      "You find the gate closed at ten. What now?",
      [
        "Try the back entrance.",
        "Go straight to lunch.",
        "Wait beside the fountain."
      ],
      2,
      "В уточнении противопоставлены фонтан и задний вход; выбран фонтан."
    ]
  ],
  "cloze": [
    "If the gate ___ closed, wait by the fountain.",
    "is",
    "Если ворота закрыты, ждите у фонтана.",
    "Условие о реальной возможности строится через if + Present Simple, не will be."
  ],
  "out": [
    "Сообщение участнику прогулки",
    "Друг считает, что нужно купить материалы и провести день в музее. Перескажите ему актуальный план: что взять, где собраться и куда идти при закрытых воротах. Разделите обязательное и необязательное.",
    42,
    [
      "outside",
      "if",
      "lunch"
    ],
    [
      "Исправлены оба неверных ожидания",
      "Указаны основной и запасной ориентиры",
      "Обед необязателен"
    ],
    "Hi Dan, the drawing walk starts outside the city museum at ten. You do not need to buy paper or pencils because the organiser will bring them. If the gate is closed, wait beside the fountain. Bring money only if you would like to stay for lunch afterwards.",
    "Привет, Дэн! Встречаемся в десять перед музеем. Бумагу и карандаши покупать не нужно, их принесёт организатор. Если ворота закрыты, жди у фонтана. Деньги возьми только если захочешь остаться на обед."
  ],
  "follow": "Сверните оба сообщения в голосовое для новичка: место, материалы, запасной ориентир."
},
{
  "level": "B2",
  "title": "Одна репетиция глазами двоих",
  "genre": "Дневники участников",
  "text": "From the conductor: We repeated the opening four times. By the fourth attempt the players were listening to one another rather than staring at my hands. I stopped there, although the final chord was still uneven. I wanted them to take that change home, not my correction.\n\nFrom the cellist: When she put down the baton, I thought she had given up on the chord. Only on the bus did I notice that I could hum the flute part as clearly as my own. Perhaps we had been rehearsing something that was not on the page.",
  "translation": "Дирижёр: мы повторили начало четыре раза. К четвёртой попытке музыканты слушали друг друга, а не следили за моими руками. На этом я остановилась, хотя последний аккорд всё ещё звучал неровно. Мне хотелось, чтобы они унесли с собой эту перемену, а не мою поправку.\n\nВиолончелист: когда она положила палочку, я решил, что она махнула рукой на аккорд. Лишь в автобусе я понял, что могу напеть партию флейты не хуже собственной. Возможно, мы репетировали то, чего не было на странице.",
  "words": [
    [
      "uneven",
      "неровный"
    ],
    [
      "put down",
      "положить"
    ],
    [
      "give up on",
      "перестать верить в возможность исправить"
    ]
  ],
  "qs": [
    [
      "Why did the conductor stop?",
      [
        "The concert had begun.",
        "A listening habit had begun to change.",
        "The final chord was already perfect."
      ],
      1,
      "Дирижёр ставит изменившийся способ слушания выше немедленного исправления единственного аккорда."
    ],
    [
      "What changes between the cellist’s two interpretations?",
      [
        "The printed music",
        "The identity of the conductor",
        "What the pause might have meant"
      ],
      2,
      "Сначала пауза кажется отказом от работы, позже — частью другого замысла."
    ],
    [
      "Which sentence could both writers endorse without changing their evidence?",
      [
        "The chord was not fixed, but the players heard more of one another.",
        "The conductor said everyone had played perfectly.",
        "The flute player had caused the problem."
      ],
      0,
      "Синтез сохраняет неровность аккорда и новое внимание к другим партиям; вины флейтиста никто не устанавливал."
    ]
  ],
  "cloze": [
    "At first I thought she had given ___ on the chord.",
    "up",
    "Сначала я решил, что она махнула рукой на аккорд.",
    "Give up on something — прекратить попытки или потерять веру, что что-то получится."
  ],
  "out": [
    "Пересказать эпизод без чтения мыслей",
    "Напишите короткий отзыв о репетиции от лица наблюдателя. Отделите то, что было видно, от объяснений дирижёра и виолончелиста. В конце укажите один вопрос, который вы бы задали участникам.",
    62,
    [
      "although",
      "perhaps",
      "would"
    ],
    [
      "Действие описано отдельно от его интерпретации",
      "Обеим позициям отдано место",
      "Вопрос не подсказывает желаемый ответ"
    ],
    "The conductor lowered the baton although the last chord still sounded uneven. One player took the gesture as a sign that further work was pointless. The conductor described a different purpose: she wanted the group to remember the moment they started listening across the room. Perhaps both accounts capture part of the rehearsal. I would ask the players what, if anything, they noticed in the next piece.",
    "Дирижёр опустила палочку, хотя последний аккорд ещё звучал неровно. Один музыкант принял жест за знак бессмысленности дальнейшей работы. Дирижёр описала иную цель: ей хотелось сохранить момент, когда музыканты начали слушать друг друга. Возможно, оба рассказа отражают часть события. Я бы спросил участников, заметили ли они что-то в следующем произведении."
  ],
  "follow": "Опишите репетицию сначала только наблюдаемыми действиями, затем добавьте две авторские интерпретации."
},
{
  "level": "C1",
  "title": "Сохранить голос автора в переводе",
  "genre": "Мемуарный фрагмент и заметка переводчика",
  "text": "The memoir: My aunt never said that a meal had gone wrong. When the pie collapsed on the plate, she called it “a pudding with independent ideas”. Nobody at the table was required to laugh. We ate it with spoons, and the conversation moved on. I cannot now describe the taste, but I can still hear the small pause she left before “independent”.\n\nThe translator: A literal version makes the pie sound like an unusually political dessert. An outright joke would be worse: it would make the aunt beg for a laugh she never asked for. My draft gives the pudding “a mind of its own”. That loses the formal ring of “independent”, yet it leaves the reader room to smile without being told to.",
  "translation": "Мемуары: тётя никогда не говорила, что блюдо не удалось. Когда пирог развалился на тарелке, она назвала его «пудингом с независимыми взглядами». За столом никто не обязан был смеяться. Мы взяли ложки и продолжили разговор. Вкуса я уже не опишу, но до сих пор слышу короткую паузу перед словом «независимыми».\n\nПереводчик: буквальный вариант делает пирог подозрительно политизированным десертом. Откровенная шутка была бы ещё хуже: тётя будто выпрашивала бы смех, которого она не требовала. В моём черновике пудинг «себе на уме». Официальный оттенок слова «независимыми» исчезает, зато читатель может улыбнуться без подсказки.",
  "words": [
    [
      "outright",
      "явный, откровенный"
    ],
    [
      "a mind of its own",
      "свой характер, собственная воля"
    ],
    [
      "formal ring",
      "официальное звучание"
    ]
  ],
  "qs": [
    [
      "What aspect of the aunt’s manner does the translator value most?",
      [
        "An interest in politics at dinner",
        "A demand for everyone’s approval",
        "Restraint that leaves a response optional"
      ],
      2,
      "Nobody … was required to laugh и room to smile показывают невынужденность реакции."
    ],
    [
      "Which cost does the translator acknowledge?",
      [
        "The proposed wording is less formal.",
        "The meal is no longer recognisable.",
        "The scene is moved to another country."
      ],
      0,
      "Утрата formal ring названа прямо. События сцены не заменены."
    ],
    [
      "Why does the memory of the pause matter?",
      [
        "It establishes that the pudding was sweet.",
        "It shows how delivery, not only vocabulary, carried the aunt’s voice.",
        "It proves the aunt had rehearsed the line."
      ],
      1,
      "Пауза показывает связь интонации с характером, но не доказывает заранее подготовленную реплику."
    ]
  ],
  "cloze": [
    "The translator says the phrase loses its formal ___. Copy the one word used in the note.",
    "ring",
    "Переводчик говорит, что фраза теряет официальное звучание. Вставьте слово из заметки.",
    "В сочетании formal ring слово ring передаёт звучание или впечатление, а не буквальный звон."
  ],
  "out": [
    "Комментарий переводчика к интонации",
    "Восстановите сцену для редактора. Предложите по-английски другую реплику тёти, защищающую достоинство хозяйки, и объясните, какой оттенок оригинала вы потеряете. Не добавляйте мотивы, которых нет в воспоминании.",
    80,
    [
      "rather than",
      "might",
      "reader"
    ],
    [
      "Есть новая реплика, а не только описание",
      "Объяснено, что она сохраняет и чего лишается",
      "Тон комментария не преувеличивает уверенность в мотивах тёти"
    ],
    "I would try “We seem to have made something for spoons.” The line treats the collapse as a change of category rather than an occasion for apology. Its quiet plural might also let the guests join the aunt in accepting what is on the plate. A reader would not need to be told that the scene is funny. The cost is that the pudding no longer appears to possess a character of its own, and the aunt’s unexpectedly formal choice of adjective disappears entirely.",
    "Я бы попробовал «Похоже, у нас получилось кое-что для ложек». Развалившийся пирог становится другой категорией блюда, а не поводом извиняться. Ненавязчивое множественное число, возможно, позволяет и гостям принять случившееся. Читателю не надо объяснять, что сцена смешна. Но сам пудинг лишается собственного характера, а неожиданно официальный эпитет тёти полностью исчезает."
  ],
  "follow": "Прочитайте одну и ту же реплику как извинение и как спокойную констатацию. Что изменилось, хотя слова те же?"
},
{
  "level": "C2",
  "title": "Улица, которая сменила не только имя",
  "genre": "Устное свидетельство и карта",
  "text": "In a recorded interview, a former resident says: “We still called it Orchard Lane when the last tree came down. What else were we to call it? The trees had gone before their name had anywhere else to live.” A surveyor’s map, issued the same year, labels the road Factory Approach. Its key explains that names follow the destination served by each freight route. Nothing on the sheet identifies the name used by residents, and nothing in the interview establishes the date of an official renaming.\n\nAn editor proposes: “When the factory arrived, the town forgot its orchard.” It is an economical sentence. It also turns a naming convention into a collective lapse of memory, precisely where the witness remembers the persistence of a name. Rejecting that sentence need not mean taking the interview as the final authority on the map. One source preserves how a place was addressed; the other organises where goods were going. They may disagree, but they have not yet been shown to answer the same question.",
  "translation": "В интервью бывший житель говорит: «Когда срубили последнее дерево, мы всё ещё называли переулок Садовым. А как ещё? Деревья исчезли раньше, чем их имени нашлось, где поселиться». На карте землемера, изданной в том же году, дорога отмечена как Фабричный проезд. В легенде сказано, что названия соответствуют пункту назначения грузовых маршрутов. На карте не указано название жителей, а интервью не датирует официального переименования.\n\nРедактор предлагает: «С появлением фабрики город забыл свой сад». Фраза лаконична, но превращает правило обозначения дорог в коллективную потерю памяти, хотя свидетель как раз помнит живучесть имени. Отвергнуть её — не значит признать интервью окончательным авторитетом относительно карты. Одно свидетельство хранит бытовое обращение к месту, другое упорядочивает движение грузов. Источники могут расходиться, но пока не доказано, что они отвечают на один вопрос.",
  "words": [
    [
      "naming convention",
      "принцип присвоения обозначений"
    ],
    [
      "lapse of memory",
      "провал в памяти"
    ],
    [
      "persistence",
      "сохранение, устойчивость"
    ]
  ],
  "qs": [
    [
      "Why is the proposed sentence vulnerable even if its chronology happens to be right?",
      [
        "It misspells the street name.",
        "It treats a cartographic decision as evidence of shared forgetting.",
        "It acknowledges two competing speakers."
      ],
      1,
      "Даже правильная последовательность событий не подтверждает, что жители что-либо забыли."
    ],
    [
      "Which question is left open by both sources?",
      [
        "Whether the interviewee used the old name",
        "Whether the map names freight destinations",
        "Whether or when the municipality formally renamed the street"
      ],
      2,
      "Карта объясняет принцип обозначения, свидетель — употребление, но официальный акт не приведён."
    ],
    [
      "Which paraphrase best preserves the force of “anywhere else to live”?",
      [
        "The name survived the physical feature that first gave it meaning.",
        "The trees were replanted outside town.",
        "Residents had legally adopted an alternative address."
      ],
      0,
      "Метафора переносит на имя способность жить; пересадка деревьев и юридическая процедура не подразумеваются."
    ]
  ],
  "cloze": [
    "Turning a naming convention into a collective ___ of memory attributes a mental state to the whole town. Supply the noun from the editor’s discussion.",
    "lapse",
    "Превращение принципа наименования в коллективный провал памяти приписывает состояние сознания целому городу. Вставьте существительное из разбора.",
    "Lapse of memory — провал в памяти. Здесь критикуется необоснованный переход от выбора названия к коллективному забыванию."
  ],
  "out": [
    "Редакторская правка к историческому очерку",
    "Напишите замену эффектной фразе о «забытом саде», затем короткую записку автору. Сохраните образную силу свидетельства, различие функций карты и памяти, и укажите документ, который помог бы проверить формальное переименование. Не выдумывайте его содержание.",
    100,
    [
      "map",
      "witness",
      "would"
    ],
    [
      "Замена фразы читается как очерк, а не как методичка",
      "Каждая атрибуция соотнесена с подходящим источником",
      "Предложена проверка, результат которой не предрешён"
    ],
    "Suggested line: The orchard disappeared from the street before it disappeared from the address one resident carried in speech. On the freight map, meanwhile, the road led elsewhere in name as well as purpose. Note to the author: The witness recalls what neighbours said; the map records where a route took its loads. Neither source, on its own, dates a municipal decision. I would look for a dated street register or a council resolution before describing the labels as successive official names. There is no need to surrender the image of a name outliving its trees, only to resist making an entire town the subject of one person’s memory.",
    "Вариант: сад исчез с улицы прежде, чем из адреса, который один житель ещё носил в своей речи. Тем временем на грузовой карте дорога вела в другое место и по названию, и по назначению. Автору: свидетель вспоминает, что говорили соседи; карта показывает, куда шли грузы. Ни один источник сам по себе не датирует муниципальное решение. Я бы поискал датированный реестр улиц или решение совета, прежде чем представлять их последовательными официальными названиями. Образ имени, пережившего деревья, можно сохранить, но не стоит приписывать воспоминание одного человека целому городу."
  ],
  "follow": "Расскажите о двух названиях сначала посетителю выставки, затем каталогизатору. В обеих версиях не утверждайте официальную дату."
},
];

const slug=(d:Dossier)=>'en_sources_'+d.level.toLowerCase();
export const SOURCE_READINGS:WorldReadingPassage[] = dossiers.map(d=>({
  id:slug(d)+'_read', level:d.level, title:d.title, genre:d.genre, text:d.text, translationRu:d.translation,
  glossary:d.words.map(([term,ru])=>({term,ru})),
  questions:d.qs.map(([prompt,options,correctIndex,explanation])=>({prompt,options,correctIndex,explanation})),
}));
export const SOURCE_WRITINGS:WorldWritingPrompt[] = dossiers.map(d=>{
  const [title,scenario,minWords,targetKeywords,rubricChecklist,modelAnswer,modelTranslationRu]=d.out;
  return {id:slug(d)+'_write',level:d.level,title,scenario,minWords,targetKeywords,rubricChecklist,modelAnswer,modelTranslationRu};
});
export function sourceLesson(level:CefrLevel):EnglishLesson {
  const d=dossiers.find(v=>v.level===level)!;
  const [sentence,answer,translationRu,explanation]=d.cloze;
  const exercises:EnglishExercise[]=d.qs.map(([prompt,options,correctIndex,explanation],i)=>({
    id:slug(d)+'_q'+(i+1),type:'multiple_choice',skill:'vocab',prompt,sentence:d.text,options,correctIndex,explanation,
  }));
  return {id:slug(d)+'_lesson',title:'Два источника: '+d.title,desc:d.follow,xp:40+5*dossiers.indexOf(d),
    exercises:[...exercises,{id:slug(d)+'_recall',type:'fill_blank',skill:'grammar',prompt:'Восстановите точную форму в контексте',sentence,translationRu,answer,explanation:explanation+' '+d.follow}]};
}
