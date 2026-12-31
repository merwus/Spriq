export interface Contrast { title: string; gap: string; ru: string; order: string[]; orderRu: string; prompt: string; right: string; alternative: string; other: string; explanation: string }
export const contrasts: Record<string, Record<string, Contrast>> = {
  "de": {
    "A0": {
      "title": "Инверсия после обстоятельства",
      "gap": "Heute [bin] ich zu Hause.",
      "ru": "Сегодня я дома.",
      "order": [
        "Am Montag",
        "ist",
        "der Kurs",
        "in Berlin."
      ],
      "orderRu": "В понедельник курс проходит в Берлине.",
      "prompt": "Выберите продолжение: Heute …",
      "right": "lerne ich Deutsch.",
      "alternative": "ich lerne Deutsch.",
      "other": "ich Deutsch lerne.",
      "explanation": "В главном повествовательном предложении личная форма глагола занимает вторую позицию. Если начали со времени, подлежащее встаёт после глагола."
    },
    "A1": {
      "title": "Форма ein в прямом дополнении",
      "gap": "Ich nehme [einen] Saft.",
      "ru": "Я возьму сок.",
      "order": [
        "Ich",
        "bestelle",
        "eine Suppe",
        "und ein Brot."
      ],
      "orderRu": "Я заказываю суп и хлеб.",
      "prompt": "Как сказать «она покупает стол» (der Tisch)?",
      "right": "Sie kauft einen Tisch.",
      "alternative": "Sie kauft einem Tisch.",
      "other": "Sie kauft ein Tisch.",
      "explanation": "Прямое дополнение к kaufen стоит в Akkusativ; ein в мужском роде становится einen. Женская eine и средняя ein не меняются."
    },
    "A2": {
      "title": "Perfekt отделяемого глагола",
      "gap": "Ich habe Mia am Bahnhof [abgeholt].",
      "ru": "Я встретила Мию на вокзале.",
      "order": [
        "Gestern",
        "bin",
        "ich",
        "früh",
        "aufgestanden."
      ],
      "orderRu": "Вчера я рано встал.",
      "prompt": "Как сказать, что вы вчера позвонили Анне?",
      "right": "Ich habe Anna gestern angerufen.",
      "alternative": "Ich bin Anna gestern anrufen.",
      "other": "Ich habe gestern Anna gerufen an.",
      "explanation": "У ряда отделяемых глаголов ge стоит между приставкой и основой: abholen → abgeholt, anrufen → angerufen. Причастие замыкает рамку предложения."
    },
    "B1": {
      "title": "Место и направление с in",
      "gap": "Wir tanzen in [der] Küche.",
      "ru": "Мы танцуем на кухне.",
      "order": [
        "Danach",
        "gehen",
        "wir",
        "in die Küche."
      ],
      "orderRu": "После этого мы идём на кухню.",
      "prompt": "Почему в Wir laufen im Park используется Dativ?",
      "right": "Движение происходит внутри парка.",
      "alternative": "Laufen никогда не указывает направление.",
      "other": "Все предлоги места требуют Dativ.",
      "explanation": "Местонахождение внутри места отвечает на wo (Dativ); переход внутрь — на wohin (Akkusativ). Само наличие движения не решает вопрос."
    },
    "B2": {
      "title": "Действие и результат в пассиве",
      "gap": "Das Tor [wird] gerade von einem Techniker repariert.",
      "ru": "Ворота сейчас ремонтирует специалист.",
      "order": [
        "Nach der Reparatur",
        "ist",
        "das Tor",
        "geschlossen."
      ],
      "orderRu": "После ремонта ворота закрыты.",
      "prompt": "Как подчеркнуть процесс упаковки прямо сейчас?",
      "right": "Das Paket wird gerade verpackt.",
      "alternative": "Das Paket ist seit gestern verpackt.",
      "other": "Das Paket blieb verpackt.",
      "explanation": "Werden с причастием обозначает процесс; sein с причастием часто описывает состояние. Gerade и bereits помогают различать контексты."
    },
    "C1": {
      "title": "Глагольное и именное выражение причины",
      "gap": "[Durch] die Zusammenlegung der Termine sank der Aufwand.",
      "ru": "Благодаря объединению сроков объём работы сократился.",
      "order": [
        "Weil die Termine zusammengelegt wurden,",
        "sank",
        "der organisatorische Aufwand."
      ],
      "orderRu": "Поскольку сроки объединили, организационной работы стало меньше.",
      "prompt": "Как развернуть Nach Prüfung der Unterlagen без выдуманного проверяющего?",
      "right": "Nachdem die Unterlagen geprüft worden waren, …",
      "alternative": "Weil der Direktor widersprach, …",
      "other": "Damit die Kundin die Unterlagen kauft, …",
      "explanation": "При переходе от существительного к глаголу сохраняйте вид связи между событиями: nach задаёт время, durch может передавать причину. Пассив не добавляет неизвестного исполнителя."
    }
  },
  "fr": {
    "A0": {
      "title": "Отрицание в обычном письменном регистре",
      "gap": "Il n’est [pas] ici.",
      "ru": "Его здесь нет.",
      "order": [
        "Je",
        "ne",
        "suis",
        "pas",
        "professeur."
      ],
      "orderRu": "Я не преподаватель.",
      "prompt": "Как написать «она не говорит по-французски»?",
      "right": "Elle ne parle pas français.",
      "alternative": "Elle pas parle français.",
      "other": "Elle ne pas parle français.",
      "explanation": "В письменной речи вокруг спрягаемого глагола ставят ne и pas; перед гласным ne сокращается до n’. В неформальном разговоре ne часто не слышно."
    },
    "A1": {
      "title": "De после количества",
      "gap": "Je voudrais une tasse [de] thé.",
      "ru": "Я хотела бы чашку чая.",
      "order": [
        "Je",
        "bois",
        "de l’eau",
        "au déjeuner."
      ],
      "orderRu": "За обедом я пью воду.",
      "prompt": "Как заказать конкретное количество сахара?",
      "right": "Deux kilos de sucre, s’il vous plaît.",
      "alternative": "Deux kilos le sucre, s’il vous plaît.",
      "other": "Deux kilos des sucre, s’il vous plaît.",
      "explanation": "После меры перед названием продукта обычно требуется de (d’ перед гласным). Без указания меры возможен частичный артикль: de l’eau."
    },
    "A2": {
      "title": "Согласование с être",
      "gap": "Elles sont [arrivées] avant midi.",
      "ru": "Они приехали до полудня.",
      "order": [
        "Paul et Marc",
        "sont",
        "partis",
        "ensemble."
      ],
      "orderRu": "Поль и Марк уехали вместе.",
      "prompt": "Как написать «Нора уехала вчера»?",
      "right": "Nora est partie hier.",
      "alternative": "Nora a parti hier.",
      "other": "Nora est partir hier.",
      "explanation": "В passé composé глаголов partir и arriver с être причастие согласуется с подлежащим: parti → partie → parties, arrivé → arrivée → arrivées."
    },
    "B1": {
      "title": "Фон и отдельное событие",
      "gap": "Il pleuvait quand le bus est [arrivé].",
      "ru": "Шёл дождь, когда приехал автобус.",
      "order": [
        "Pendant que je lisais,",
        "mon téléphone",
        "a sonné."
      ],
      "orderRu": "Пока я читал, зазвонил мой телефон.",
      "prompt": "Какая часть описывает фон в Je marchais quand la lumière s’est éteinte ?",
      "right": "Je marchais.",
      "alternative": "La lumière s’est éteinte.",
      "other": "Обе обозначают только разовые события.",
      "explanation": "Imparfait описывает фоновую ситуацию; отдельное событие в passé composé продвигает рассказ. Выбор зависит от взгляда автора, не только от длительности."
    },
    "B2": {
      "title": "Условное следствие",
      "gap": "Si nous avions plus de temps, nous [pourrions] visiter le musée.",
      "ru": "Если бы у нас было больше времени, мы могли бы посетить музей.",
      "order": [
        "Je viendrais",
        "si",
        "je finissais",
        "plus tôt."
      ],
      "orderRu": "Я пришёл бы, если бы закончил раньше.",
      "prompt": "Как выразить гипотезу, а не утверждённый план?",
      "right": "Si elle habitait ici, elle viendrait à pied.",
      "alternative": "Si elle habiterait ici, elle vient à pied.",
      "other": "Si elle habitera ici, elle venait à pied.",
      "explanation": "Si + imparfait задаёт воображаемое условие. Conditionnel présent ставят в результате, а не сразу после si условия."
    },
    "C1": {
      "title": "Gérondif и носитель действия",
      "gap": "[En] relisant les notes, la rédactrice a repéré une omission.",
      "ru": "Перечитывая записи, редактор заметила упущение.",
      "order": [
        "En confrontant les témoignages,",
        "nous",
        "avons relevé",
        "une divergence."
      ],
      "orderRu": "Сопоставив свидетельства, мы обнаружили расхождение.",
      "prompt": "В каком варианте ясно, кто перечитывает письмо?",
      "right": "En relisant la lettre, j’ai repéré une erreur.",
      "alternative": "En relisant la lettre, une erreur m’est apparue.",
      "other": "En relisant la lettre, le délai était court.",
      "explanation": "В нейтральной письменной речи en + participe présent обычно имеет того же исполнителя, что и основной глагол. В правильном варианте je и читает, и замечает."
    }
  },
  "es": {
    "A0": {
      "title": "Ударение и вопросительное слово",
      "gap": "¿[Dónde] vives?",
      "ru": "Где ты живёшь?",
      "order": [
        "Vivo",
        "en",
        "una",
        "casa",
        "pequeña."
      ],
      "orderRu": "Я живу в небольшом доме.",
      "prompt": "Где вопрос о месте, а не об имени?",
      "right": "¿Dónde estudias?",
      "alternative": "¿Cómo te llamas?",
      "other": "¿Quién es?",
      "explanation": "В прямых и косвенных вопросах dónde пишется с ударением. Donde без него связывает части предложения: la casa donde vivo."
    },
    "A1": {
      "title": "Gustar: согласование с тем, что нравится",
      "gap": "Me [gustan] los mercados pequeños.",
      "ru": "Мне нравятся небольшие рынки.",
      "order": [
        "A Marta",
        "le",
        "gusta",
        "cocinar."
      ],
      "orderRu": "Марте нравится готовить.",
      "prompt": "Как сказать «нам нравится эта площадь»?",
      "right": "Nos gusta esta plaza.",
      "alternative": "Nos gustan esta plaza.",
      "other": "Somos gusta esta plaza.",
      "explanation": "У gustar форма зависит от предмета симпатии, а не от человека. Esta plaza — единственное число; nos показывает того, кому нравится."
    },
    "A2": {
      "title": "Привычное действие и разовое событие",
      "gap": "De niña, Ana [iba] al pueblo cada verano.",
      "ru": "В детстве Ана каждое лето ездила в деревню.",
      "order": [
        "Ayer",
        "Ana",
        "volvió",
        "al pueblo."
      ],
      "orderRu": "Вчера Ана вернулась в деревню.",
      "prompt": "Какая форма подчёркивает разовое событие вчера?",
      "right": "Ayer tomé el tren a las ocho.",
      "alternative": "De pequeño tomaba ese tren a menudo.",
      "other": "Mientras esperaba, leía.",
      "explanation": "Imperfecto подходит для привычного прошлого без обозначенных границ. Indefinido представляет отдельный завершённый эпизод."
    },
    "B1": {
      "title": "Por и para: маршрут и адресат",
      "gap": "Esta carta es [para] Julia.",
      "ru": "Это письмо для Хулии.",
      "order": [
        "Pasamos",
        "por el parque",
        "antes de llegar."
      ],
      "orderRu": "По дороге мы прошли через парк.",
      "prompt": "Как назвать маршрут вдоль побережья?",
      "right": "Viajamos por la costa.",
      "alternative": "Es un regalo para Julia.",
      "other": "Estamos para viajar mañana.",
      "explanation": "Por может описывать пространство, через которое проходит путь; para — адресата. Не сводите все значения этих предлогов к одному переводу."
    },
    "B2": {
      "title": "Искомый объект и subjuntivo",
      "gap": "Busco un piso que [tenga] ascensor; no sé si hay alguno.",
      "ru": "Ищу квартиру с лифтом; не знаю, есть ли такая.",
      "order": [
        "Conozco un piso",
        "que",
        "tiene",
        "ascensor."
      ],
      "orderRu": "Я знаю конкретную квартиру с лифтом.",
      "prompt": "Как попросить помощи, не предполагая, что специалист уже найден?",
      "right": "Necesitamos a alguien que sepa reparar esto.",
      "alternative": "Conozco a Marta, que sabe repararlo.",
      "other": "Marta repara esto todos los días.",
      "explanation": "Subjuntivo здесь показывает, что наличие подходящего объекта не утверждается. Indicativo описывает конкретный известный объект."
    },
    "C1": {
      "title": "Уступка с aunque: статус информации",
      "gap": "Aunque mañana [llueva], mantendremos la reunión por internet.",
      "ru": "Даже если завтра пойдёт дождь, мы не отменим онлайн-встречу.",
      "order": [
        "Aunque los datos son limitados,",
        "permiten",
        "formular",
        "una hipótesis."
      ],
      "orderRu": "Хотя данных мало, они позволяют выдвинуть гипотезу.",
      "prompt": "Как представить возражение как не меняющее решения?",
      "right": "Aunque fuera así, mantendríamos el criterio.",
      "alternative": "Por tanto, el criterio ya no sirve.",
      "other": "Como es un hecho indiscutible, abandonaremos el criterio.",
      "explanation": "Indicativo предъявляет обстоятельство как сообщаемый факт; subjuntivo может обозначать допущение или несущественность для вывода. Оно не всегда означает недостоверность."
    }
  },
  "zh": {
    "HSK 1": {
      "title": "Отрицание именного сказуемого с 不是",
      "gap": "我[不]是老师，我是学生。",
      "ru": "Я не учитель, я ученик.",
      "order": [
        "她",
        "是",
        "我",
        "的",
        "朋友。"
      ],
      "orderRu": "Она моя подруга.",
      "prompt": "Как сказать «он не мой одноклассник»?",
      "right": "他不是我的同学。",
      "alternative": "他没有我的同学。",
      "other": "他我的同学吗？",
      "explanation": "Связка 是 соединяет человека с названием его роли или категории. 不 перед 是 отрицает эту связь; для обладания используется 没有."
    },
    "HSK 2": {
      "title": "Счётное слово между числом и предметом",
      "gap": "我买了两[本]书。",
      "ru": "Я купил две книги.",
      "order": [
        "请",
        "给",
        "我",
        "一",
        "杯",
        "茶。"
      ],
      "orderRu": "Дайте мне, пожалуйста, чашку чая.",
      "prompt": "Как попросить три чашки чая?",
      "right": "请给我三杯茶。",
      "alternative": "请给我三本茶。",
      "other": "请给我茶三。",
      "explanation": "Количество книг оформляют через 本: 两本书. 杯 указывает на порцию напитка. Для двух перед счётным словом обычно говорят 两."
    },
    "HSK 3": {
      "title": "比 и величина разницы",
      "gap": "这个包[比]那个包轻两公斤。",
      "ru": "Этот рюкзак легче того на два килограмма.",
      "order": [
        "今天",
        "比",
        "昨天",
        "冷",
        "一点儿。"
      ],
      "orderRu": "Сегодня немного холоднее, чем вчера.",
      "prompt": "В предложении 小林比小王高五厘米 кто выше?",
      "right": "Сяолинь",
      "alternative": "Сяован",
      "other": "Они одного роста",
      "explanation": "В сравнении A 比 B + признак первый участник обладает большей степенью признака. После признака можно указать разницу: 五厘米."
    },
    "HSK 4": {
      "title": "Причина и результат",
      "gap": "[由于]道路维修，公交车今天改走东门。",
      "ru": "Из-за дорожных работ автобус сегодня идёт через восточные ворота.",
      "order": [
        "因为下雨，",
        "比赛",
        "推迟",
        "了。"
      ],
      "orderRu": "Из-за дождя соревнование перенесли.",
      "prompt": "Что обозначает 由于 в уведомлении 由于设备故障，电梯暂停使用 ?",
      "right": "Причину остановки лифта",
      "alternative": "Разрешение ехать в лифте",
      "other": "Срок завершения ремонта",
      "explanation": "由于 вводит причину, а 因此 — следствие. В короткой фразе часто хватает одного маркера; в развёрнутом объяснении они помогают разделить части."
    },
    "HSK 5": {
      "title": "Выражение 事半功倍 в контексте",
      "gap": "找对方法，往往能事半[功]倍。",
      "ru": "Если подобрать верный способ, часто можно добиться большего меньшими усилиями.",
      "order": [
        "先整理资料，",
        "再写报告，",
        "往往",
        "事半功倍。"
      ],
      "orderRu": "Если сначала привести в порядок материалы, а потом писать отчёт, работа часто идёт эффективнее.",
      "prompt": "Где 事半功倍 уместнее всего?",
      "right": "Новый указатель сократил число повторных вопросов при малых затратах.",
      "alternative": "Команда работала вдвое дольше с прежним результатом.",
      "other": "Срок перенесли, не меняя подхода.",
      "explanation": "事半功倍 характеризует эффективный способ: меньшие затраты дают лучший результат. Это не синоним любой удачной работы."
    },
    "HSK 6": {
      "title": "Ограничение основания через 仅凭…不足以…",
      "gap": "仅凭一次观察，[不足以]判断长期趋势。",
      "ru": "Одного наблюдения недостаточно, чтобы судить о долгосрочной тенденции.",
      "order": [
        "现有证据",
        "尚不足以",
        "支持",
        "这一推断。"
      ],
      "orderRu": "Имеющихся доказательств пока недостаточно, чтобы поддержать этот вывод.",
      "prompt": "Как ограничить обобщение, не объявляя данные ложными?",
      "right": "仅凭这组数据，还不能断定原因。",
      "alternative": "所有记录都是伪造的。",
      "other": "这个原因已得到充分证明。",
      "explanation": "仅凭 выделяет единственное приведённое основание, а 不足以 указывает, что его мало для вывода. Так можно критиковать аргумент, не отрицая сам результат."
    }
  }
};
