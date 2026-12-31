import type { FieldCase } from './fieldwork.ts';

export const cases: FieldCase[] = [
  {
    "level": "A0",
    "slug": "badge",
    "title": "Получить именной бейдж",
    "genre": "Надпись на стойке",
    "grammar": {
      "title": "Как назвать себя",
      "formula": "Je m’appelle … • Et vous ?",
      "explanation": "При представлении местоимение m’ относится к говорящему. Для вежливого встречного вопроса достаточно Et vous ? без повторения глагола.",
      "gap": "Je [m’appelle] Lina.",
      "gapRu": "Меня зовут Лина.",
      "order": [
        "Voici",
        "mon",
        "badge."
      ],
      "orderRu": "Вот мой бейдж."
    },
    "terms": [
      {
        "term": "le prénom",
        "ru": "имя"
      },
      {
        "term": "le nom",
        "ru": "фамилия"
      },
      {
        "term": "voici",
        "ru": "вот"
      }
    ],
    "lines": [
      {
        "text": "Bonjour, votre prénom, s’il vous plaît ?",
        "ru": "Здравствуйте, как ваше имя?"
      },
      {
        "text": "Lina. Et mon nom de famille, c’est Martin.",
        "ru": "Лина. А моя фамилия Мартен."
      },
      {
        "text": "Merci. Voici votre badge, Lina.",
        "ru": "Спасибо. Вот ваш бейдж, Лина."
      },
      {
        "text": "Merci beaucoup !",
        "ru": "Большое спасибо!"
      }
    ],
    "text": "Bienvenue ! Écrivez votre prénom sur le badge blanc. Le badge bleu est pour les professeurs. Entrez, s’il vous plaît.",
    "translation": "Добро пожаловать! Напишите своё имя на белом бейдже. Синий бейдж для преподавателей. Входите, пожалуйста.",
    "questions": [
      {
        "prompt": "Какого цвета бейдж берёт ученик?",
        "right": "Белого",
        "alternative": "Синего",
        "other": "Чёрного",
        "explanation": "Blanc — белый; bleu здесь указан для преподавателей."
      },
      {
        "prompt": "Что надо написать?",
        "right": "Имя",
        "alternative": "Полный адрес",
        "other": "Телефон",
        "explanation": "Prénom — имя человека, не контактные данные."
      }
    ],
    "listen": {
      "line": 2,
      "prompt": "Что передаёт сотрудник?",
      "right": "Бейдж",
      "alternative": "Ключ",
      "other": "Список",
      "explanation": "Voici votre badge сопровождает передачу предмета."
    },
    "write": {
      "scenario": "Представьтесь соседу: поздоровайтесь, назовите имя и спросите, как зовут его.",
      "model": "Bonjour ! Je m’appelle Lina. Et vous ?",
      "translation": "Здравствуйте! Меня зовут Лина. А вас?",
      "keywords": [
        "Bonjour",
        "vous"
      ],
      "rubric": [
        "Есть приветствие",
        "Есть встречный вопрос"
      ]
    },
    "decision": {
      "prompt": "Что отвечать на вопрос Votre prénom ?",
      "right": "Lina.",
      "alternative": "Martin, mon nom de famille.",
      "other": "À Lyon.",
      "explanation": "Спрашивают имя, не фамилию и не город."
    },
    "glossary": [
      {
        "term": "le badge",
        "ru": "бейдж"
      },
      {
        "term": "blanc",
        "ru": "белый"
      }
    ]
  },
  {
    "level": "A1",
    "slug": "piscine",
    "title": "Узнать расписание бассейна",
    "genre": "Табличка с часами работы",
    "grammar": {
      "title": "Часы работы: de … à …",
      "formula": "de neuf heures à midi • à dix heures",
      "explanation": "De … à … задаёт интервал; à перед одним временем указывает момент. Midi означает полдень, minuit — полночь.",
      "gap": "La piscine ouvre [à] dix heures.",
      "gapRu": "Бассейн открывается в десять часов.",
      "order": [
        "Le dimanche,",
        "la piscine",
        "ferme",
        "à midi."
      ],
      "orderRu": "По воскресеньям бассейн закрывается в полдень."
    },
    "terms": [
      {
        "term": "le dimanche",
        "ru": "по воскресеньям"
      },
      {
        "term": "à midi",
        "ru": "в полдень"
      },
      {
        "term": "le matin",
        "ru": "утром"
      }
    ],
    "lines": [
      {
        "text": "La piscine est ouverte le dimanche ?",
        "ru": "Бассейн открыт по воскресеньям?"
      },
      {
        "text": "Oui, le matin seulement, de neuf heures à midi.",
        "ru": "Да, только утром, с девяти до полудня."
      },
      {
        "text": "Et le samedi après-midi ?",
        "ru": "А в субботу после обеда?"
      },
      {
        "text": "Nous fermons à cinq heures le samedi.",
        "ru": "В субботу мы закрываемся в пять."
      }
    ],
    "text": "Piscine du parc. Samedi : de 10 h à 17 h. Dimanche : de 9 h à midi. Le lundi, la piscine est fermée. Les enfants entrent avec un adulte.",
    "translation": "Бассейн в парке. Суббота: с 10 до 17 часов. Воскресенье: с 9 часов до полудня. В понедельник бассейн закрыт. Дети входят со взрослым.",
    "questions": [
      {
        "prompt": "Когда можно поплавать после обеда?",
        "right": "В субботу",
        "alternative": "В воскресенье",
        "other": "В понедельник",
        "explanation": "Субботнее расписание длится до 17 часов; в воскресенье работают до полудня."
      },
      {
        "prompt": "С кем входит ребёнок?",
        "right": "Со взрослым",
        "alternative": "Только с тренером",
        "other": "Только со вторым ребёнком",
        "explanation": "Un adulte — любой сопровождающий взрослый; профессия не указана."
      }
    ],
    "listen": {
      "line": 1,
      "prompt": "Когда бассейн открыт в воскресенье?",
      "right": "С девяти до полудня",
      "alternative": "С двенадцати до девяти",
      "other": "Весь день",
      "explanation": "Le matin seulement исключает вторую половину дня."
    },
    "write": {
      "scenario": "Предложите другу день и время и предупредите, когда бассейн закрывается.",
      "model": "Salut Hugo ! On va à la piscine dimanche à dix heures ? Elle ferme à midi, alors viens le matin.",
      "translation": "Привет, Юго! Пойдём в бассейн в воскресенье в десять? Он закрывается в полдень, так что приходи утром.",
      "keywords": [
        "dimanche",
        "midi"
      ],
      "rubric": [
        "Указано время встречи",
        "Названо время закрытия"
      ]
    },
    "decision": {
      "prompt": "Как спросить время закрытия?",
      "right": "À quelle heure est-ce que la piscine ferme ?",
      "alternative": "Combien coûte la piscine ?",
      "other": "Où est la piscine ?",
      "explanation": "À quelle heure запрашивает время, а не цену или место."
    },
    "glossary": [
      {
        "term": "fermé",
        "ru": "закрытый"
      },
      {
        "term": "un adulte",
        "ru": "взрослый"
      }
    ]
  },
  {
    "level": "A2",
    "slug": "objets",
    "title": "Вернуть одолженную вещь",
    "genre": "Записка соседу",
    "grammar": {
      "title": "Pronoms objets directs: le, la, les",
      "formula": "Je la rapporte. • Je vais la rapporter.",
      "explanation": "Местоимение прямого дополнения согласуется с заменяемым предметом. В futur proche оно ставится перед инфинитивом, действие которого направлено на предмет.",
      "gap": "La lampe ? Je vais [la] rapporter demain.",
      "gapRu": "Лампу? Я верну её завтра.",
      "order": [
        "Je",
        "vais",
        "la",
        "laisser",
        "chez Paul."
      ],
      "orderRu": "Я оставлю её у Поля."
    },
    "terms": [
      {
        "term": "la lampe",
        "ru": "лампа"
      },
      {
        "term": "rapporter",
        "ru": "принести обратно"
      },
      {
        "term": "chez Paul",
        "ru": "у Поля"
      }
    ],
    "lines": [
      {
        "text": "Tu as encore ma lampe ? J’en ai besoin samedi.",
        "ru": "У тебя ещё моя лампа? Она нужна мне в субботу."
      },
      {
        "text": "Oui, je vais la rapporter vendredi soir.",
        "ru": "Да, я верну её в пятницу вечером."
      },
      {
        "text": "Je ne serai pas là. Tu peux la laisser chez Paul ?",
        "ru": "Меня не будет. Можешь оставить её у Поля?"
      },
      {
        "text": "D’accord, je lui envoie un message.",
        "ru": "Хорошо, я отправлю ему сообщение."
      }
    ],
    "text": "Salut Nora, j’ai bien reçu ton message. Je rends la lampe vendredi. Paul travaille jusqu’à sept heures, alors je passe chez lui après le dîner. Si tu en as besoin plus tôt, envoie-moi un message avant midi. Je peux aussi la déposer à ton bureau.",
    "translation": "Привет, Нора, я получила твоё сообщение. Верну лампу в пятницу. Поль работает до семи, поэтому зайду к нему после ужина. Если она нужна тебе раньше, напиши до полудня. Могу также занести её к тебе на работу.",
    "questions": [
      {
        "prompt": "Куда по умолчанию отнесут лампу?",
        "right": "К Полю домой",
        "alternative": "Норе на работу",
        "other": "На почту",
        "explanation": "Bureau — запасной вариант; сначала запланирован визит chez lui."
      },
      {
        "prompt": "До какого момента можно попросить о другом варианте?",
        "right": "До полудня",
        "alternative": "До семи вечера",
        "other": "До субботы",
        "explanation": "Avant midi — срок для сообщения, а не время визита."
      }
    ],
    "listen": {
      "line": 2,
      "prompt": "Почему Нора предлагает другого получателя?",
      "right": "Её не будет дома",
      "alternative": "Поль покупает лампу",
      "other": "Она работает до обеда",
      "explanation": "Je ne serai pas là объясняет предложение оставить предмет у Поля."
    },
    "write": {
      "scenario": "Ответьте соседу о книге: предложите время возврата и место, если его не окажется дома.",
      "model": "Salut ! Merci pour le livre. Je vais le rapporter vendredi après le travail. Si tu n’es pas chez toi, je peux le laisser chez Paul. Envoie-moi un message !",
      "translation": "Привет! Спасибо за книгу. Верну её в пятницу после работы. Если тебя не будет дома, могу оставить её у Поля. Напиши мне!",
      "keywords": [
        "vendredi",
        "chez"
      ],
      "rubric": [
        "Для livre использовано местоимение мужского рода",
        "Есть план на случай отсутствия"
      ]
    },
    "decision": {
      "prompt": "Как заменить les clés в Je vais rendre les clés ?",
      "right": "Je vais les rendre.",
      "alternative": "Je vais leur rendre.",
      "other": "Je vais y rendre.",
      "explanation": "Les clés — прямое дополнение во множественном числе, поэтому les."
    },
    "glossary": [
      {
        "term": "déposer",
        "ru": "занести, оставить"
      },
      {
        "term": "avant midi",
        "ru": "до полудня"
      }
    ]
  },
  {
    "level": "B1",
    "slug": "covoiturage",
    "title": "Согласовать совместную поездку",
    "genre": "Объявление попутчика",
    "grammar": {
      "title": "Условие и будущее",
      "formula": "si + présent, futur simple",
      "explanation": "Будущее после si условия выражают настоящим временем; результат можно поставить в futur simple. Не путайте с si в значении «ли».",
      "gap": "Si tu [arrives] en retard, je t’attendrai devant la gare.",
      "gapRu": "Если ты опоздаешь, я подожду тебя у вокзала.",
      "order": [
        "Si la route est fermée,",
        "nous passerons",
        "par le village."
      ],
      "orderRu": "Если дорога закрыта, мы проедем через деревню."
    },
    "terms": [
      {
        "term": "un détour",
        "ru": "объезд"
      },
      {
        "term": "le départ",
        "ru": "отправление"
      },
      {
        "term": "prévenir",
        "ru": "предупредить"
      }
    ],
    "lines": [
      {
        "text": "Le départ est toujours prévu devant la gare ?",
        "ru": "Отправление по-прежнему от вокзала?"
      },
      {
        "text": "Oui, à sept heures. Un détour est prévu à cause des travaux.",
        "ru": "Да, в семь. Из-за дорожных работ запланирован объезд."
      },
      {
        "text": "Si le train a du retard, je peux vous prévenir par téléphone ?",
        "ru": "Если поезд задержится, могу предупредить вас по телефону?"
      },
      {
        "text": "Bien sûr. Je pourrai attendre dix minutes, pas davantage.",
        "ru": "Конечно. Я смогу подождать десять минут, не дольше."
      }
    ],
    "text": "Vendredi, je propose deux places pour Lille. Rendez-vous à 7 h devant la gare, côté pharmacie. Le trajet dure normalement une heure mais, en raison de travaux, il faut prévoir vingt minutes de plus. Merci de préciser si vous avez une grande valise : le coffre est petit. Je ne pourrai pas changer de lieu de départ.",
    "translation": "В пятницу есть два места до Лилля. Встреча в 7 утра у вокзала со стороны аптеки. Обычно дорога занимает час, но из-за работ нужно добавить двадцать минут. Сообщите, если у вас большой чемодан: багажник небольшой. Место отправления изменить не получится.",
    "questions": [
      {
        "prompt": "Когда ожидается прибытие, если выезд вовремя?",
        "right": "Около 8:20",
        "alternative": "Около 7:20",
        "other": "Ровно в 8:00",
        "explanation": "К семи прибавляем обычный час и дополнительные двадцать минут."
      },
      {
        "prompt": "Какой запрос соответствует объявлению?",
        "right": "Уточнить, поместится ли чемодан",
        "alternative": "Попросить заехать домой как условие поездки",
        "other": "Забронировать три места",
        "explanation": "Лимит мест — два, место отправления неизменно, а размер багажа обсуждается."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Как долго водитель готов ждать?",
      "right": "Не больше десяти минут",
      "alternative": "Не меньше двадцати минут",
      "other": "До следующего поезда",
      "explanation": "Pas davantage значит «не больше»."
    },
    "write": {
      "scenario": "Забронируйте одно место, опишите багаж и предложите способ связи при задержке.",
      "model": "Bonjour, je voudrais réserver une place pour Lille vendredi. J’aurai une petite valise qui devrait tenir dans le coffre. Si mon train arrive en retard, je vous appellerai tout de suite. Pouvez-vous me confirmer le rendez-vous devant la pharmacie ?",
      "translation": "Здравствуйте, хочу забронировать место до Лилля на пятницу. У меня будет небольшой чемодан, который должен поместиться в багажнике. Если поезд опоздает, я сразу позвоню. Подтвердите встречу у аптеки?",
      "keywords": [
        "valise",
        "si"
      ],
      "rubric": [
        "Указаны направление и багаж",
        "После si условия употреблено настоящее время"
      ]
    },
    "decision": {
      "prompt": "Что означает il faut prévoir vingt minutes de plus ?",
      "right": "Нужно заложить дополнительные двадцать минут.",
      "alternative": "Поездка займёт всего двадцать минут.",
      "other": "Отправление перенесено на двадцать минут.",
      "explanation": "De plus добавляет длительность к обычной, но не меняет момент отправления."
    },
    "glossary": [
      {
        "term": "le coffre",
        "ru": "багажник"
      },
      {
        "term": "les travaux",
        "ru": "работы, ремонт"
      }
    ]
  },
  {
    "level": "B2",
    "slug": "cantine",
    "title": "Предложить изменение работы столовой",
    "genre": "Письмо совета учащихся",
    "grammar": {
      "title": "Выразить цель с pour que",
      "formula": "pour que + подлежащее + subjonctif",
      "explanation": "Когда у действий разные исполнители, цель можно выразить через pour que. При одном исполнителе часто удобнее pour + infinitif.",
      "gap": "Nous proposons un second service pour que chacun [puisse] déjeuner.",
      "gapRu": "Мы предлагаем вторую смену, чтобы каждый мог пообедать.",
      "order": [
        "Pour réduire la file,",
        "la cantine",
        "ouvrira",
        "plus tôt."
      ],
      "orderRu": "Чтобы уменьшить очередь, столовая откроется раньше."
    },
    "terms": [
      {
        "term": "la file d’attente",
        "ru": "очередь"
      },
      {
        "term": "un créneau",
        "ru": "временной интервал"
      },
      {
        "term": "un essai",
        "ru": "пробный период"
      }
    ],
    "lines": [
      {
        "text": "La file d’attente décourage surtout les élèves qui reprennent tôt.",
        "ru": "Очередь особенно отпугивает тех, у кого рано начинаются следующие занятия."
      },
      {
        "text": "Ouvrir un créneau supplémentaire demanderait plus de personnel.",
        "ru": "Дополнительный интервал работы потребовал бы больше сотрудников."
      },
      {
        "text": "Et si on faisait un essai uniquement le mardi ?",
        "ru": "А если проводить пробу только по вторникам?"
      },
      {
        "text": "D’accord, à condition de mesurer aussi le temps d’attente réel.",
        "ru": "Хорошо, при условии что мы измерим также действительное время ожидания."
      }
    ],
    "text": "Le conseil suggère de décaler d’un quart d’heure la pause de deux classes pour que la cantine puisse absorber la demande sans prolonger les horaires. La direction accepte un essai de trois semaines, mais refuse de le généraliser avant d’en connaître les effets sur les cours. Les élèves noteront leur heure d’arrivée et celle du passage en caisse ; ils pourront aussi signaler les correspondances de bus manquées.",
    "translation": "Совет предлагает сдвинуть перемену двух классов на четверть часа, чтобы столовая справилась со спросом без продления рабочего дня. Руководство согласно на трёхнедельную пробу, но не хочет расширять её до оценки влияния на занятия. Ученики запишут время прихода и оплаты, а также смогут сообщить о пропущенных пересадках.",
    "questions": [
      {
        "prompt": "Что изменится во время пилота?",
        "right": "Время перемены двух классов",
        "alternative": "Часы работы всей столовой",
        "other": "Продолжительность всех уроков",
        "explanation": "Сдвигают pause de deux classes, а часы работы продлевать не хотят."
      },
      {
        "prompt": "Зачем записывать два момента времени?",
        "right": "Для измерения длительности ожидания",
        "alternative": "Для определения цены обеда",
        "other": "Для изменения автобусного тарифа",
        "explanation": "Разница между прибытием и оплатой показывает время в очереди."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "При каком условии участник принимает предложение?",
      "right": "Если измерят реальное ожидание",
      "alternative": "Если сразу наймут работников",
      "other": "Если отменят занятия во вторник",
      "explanation": "À condition de выражает условие согласия, а не уже выполненное решение."
    },
    "write": {
      "scenario": "Напишите директору: предложите пилот, учтите возражение и назовите показатель для решения.",
      "model": "Madame la Directrice, nous proposons de tester un créneau décalé dans deux classes pour que les élèves puissent déjeuner sans courir. Nous comprenons que les horaires des cours limitent les changements possibles. Pendant trois semaines, nous noterons les temps d’attente et les retards en classe. Ce bilan permettra de décider si l’essai mérite d’être prolongé.",
      "translation": "Госпожа директор, предлагаем испытать смещённый интервал в двух классах, чтобы ученики обедали без спешки. Мы понимаем ограничения расписания. Три недели будем записывать время ожидания и опоздания. Итоги помогут решить, стоит ли продолжать опыт.",
      "keywords": [
        "pour que",
        "essai"
      ],
      "rubric": [
        "Признано ограничение расписания",
        "Для оценки указан измеримый показатель"
      ]
    },
    "decision": {
      "prompt": "Какая реплика признаёт возражение и сохраняет предложение?",
      "right": "Je comprends cette réserve ; essayons d’abord à petite échelle.",
      "alternative": "Personne ne peut contester notre solution.",
      "other": "Il n’existe aucun problème d’horaires.",
      "explanation": "Réserve признаёт оговорку; à petite échelle ограничивает риск."
    },
    "glossary": [
      {
        "term": "décaler",
        "ru": "сдвигать по времени"
      },
      {
        "term": "une correspondance",
        "ru": "пересадка"
      }
    ]
  },
  {
    "level": "C1",
    "slug": "archives",
    "title": "Синтезировать позиции без подмены авторов",
    "genre": "Две позиции об архиве",
    "grammar": {
      "title": "Разграничение источников и уступка",
      "formula": "Si A souligne …, B n’en estime pas moins que …",
      "explanation": "Здесь si не описывает будущее условие: автор сопоставляет признанный факт с другой позицией. N’en … pas moins сохраняет силу второго тезиса.",
      "gap": "Le délai est long ; il n’en reste pas [moins] nécessaire.",
      "gapRu": "Срок велик, но всё же необходим.",
      "order": [
        "Si l’accès s’élargit,",
        "la consultation",
        "n’en reste pas moins",
        "inégale."
      ],
      "orderRu": "Хотя доступ расширяется, возможности использования остаются неравными."
    },
    "terms": [
      {
        "term": "la mise en ligne",
        "ru": "публикация в интернете"
      },
      {
        "term": "le fonds",
        "ru": "архивный фонд"
      },
      {
        "term": "une lacune",
        "ru": "пробел"
      }
    ],
    "lines": [
      {
        "text": "La mise en ligne permettra de consulter les cartes à distance.",
        "ru": "Публикация в интернете позволит изучать карты дистанционно."
      },
      {
        "text": "À condition que le fonds soit décrit : une carte sans date peut prêter à confusion.",
        "ru": "При условии, что фонд описан: карта без даты может ввести в заблуждение."
      },
      {
        "text": "Faut-il attendre de combler chaque lacune ?",
        "ru": "Нужно ли ждать, пока заполнят каждый пробел?"
      },
      {
        "text": "Non. Publions par lots, en signalant ce qui reste à vérifier.",
        "ru": "Нет. Публикуем партиями, отмечая, что ещё предстоит проверить."
      }
    ],
    "text": "Note du service : les cartes numérisées se dégradent moins vite si les lecteurs consultent une copie. Les mettre en ligne rapidement faciliterait aussi le travail à distance. Réponse de l’association : une image isolée ne dit ni qui a tracé les limites ni à quelle époque elles correspondaient. L’association ne réclame pas de retarder toute publication ; elle souhaite que chaque lot soit accompagné d’une notice, même provisoire, qui distingue les faits établis des datations encore discutées.",
    "translation": "Служебная записка: оригиналы карт меньше изнашиваются, когда читатели пользуются цифровыми копиями. Быстрая публикация облегчит и удалённую работу. Ответ объединения: по отдельному изображению не понять, кто провёл границы и к какому периоду они относились. Объединение не призывает отложить всю публикацию; оно хочет, чтобы каждую партию сопровождало хотя бы предварительное описание, отличающее установленные факты от спорных датировок.",
    "questions": [
      {
        "prompt": "Чего объединение не предлагает?",
        "right": "Заблокировать публикацию до полного изучения",
        "alternative": "Приложить описание к каждой партии",
        "other": "Помечать спорные датировки",
        "explanation": "Ne réclame pas de retarder toute publication исключает полную отсрочку."
      },
      {
        "prompt": "Каков общий предмет спора?",
        "right": "Условия публикации полезных копий",
        "alternative": "Нужно ли уничтожать оригиналы",
        "other": "Кому принадлежат карты",
        "explanation": "Обе стороны допускают публикацию; расходятся в требованиях к сопровождению."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Какое решение звучит в последней реплике?",
      "right": "Публиковать частями, маркируя неопределённость",
      "alternative": "Ждать абсолютной точности",
      "other": "Убрать все датировки",
      "explanation": "Par lots и en signalant вместе задают порядок и условие."
    },
    "write": {
      "scenario": "Подготовьте нейтральную записку по двум источникам: объедините совпадающие цели, сохраните различие позиций и не приписывайте авторам свою оценку.",
      "model": "Les deux textes envisagent la diffusion numérique du fonds sans remettre en cause la conservation des originaux. Si le service insiste sur les gains immédiats pour les lecteurs éloignés et sur la réduction des manipulations, l’association attire l’attention sur le risque de contresens historique. Elle ne s’oppose donc pas à la mise en ligne : elle demande que les notices indiquent ce qui est établi et ce qui demeure incertain. La divergence concerne les conditions de publication, plutôt que son principe.",
      "translation": "Оба текста рассматривают цифровое распространение фонда, не ставя под сомнение сохранение оригиналов. Служба подчёркивает немедленную пользу для удалённых читателей и сокращение обращения с оригиналами; объединение обращает внимание на риск исторической ошибки. Оно не против публикации, а просит разграничить установленное и неизвестное в описаниях. Расхождение касается условий публикации, а не её принципа.",
      "keywords": [
        "si",
        "association"
      ],
      "rubric": [
        "Позиции объединены по общему вопросу",
        "Нет выдуманного противостояния за и против публикации"
      ]
    },
    "decision": {
      "prompt": "Как нейтрально передать позицию объединения?",
      "right": "L’association assortit son accord d’une demande de contextualisation.",
      "alternative": "L’association sabote la mise en ligne.",
      "other": "L’association garantit la date de chaque carte.",
      "explanation": "Assortir son accord d’une demande передаёт условную поддержку, не приписывая намерений и гарантий."
    },
    "glossary": [
      {
        "term": "une notice",
        "ru": "пояснительное описание"
      },
      {
        "term": "une datation",
        "ru": "датировка"
      }
    ]
  }
];
