import type { FieldCase } from './fieldwork.ts';

export const cases: FieldCase[] = [
  {
    "level": "A0",
    "slug": "kursraum",
    "title": "Найти учебную аудиторию",
    "genre": "Табличка у входа",
    "grammar": {
      "title": "Wo и wohin: местонахождение",
      "formula": "Wo ist …? • Wo ist der Raum?",
      "explanation": "Чтобы узнать, где находится предмет или помещение, используйте wo. Wohin спрашивает о направлении движения. В вопросе с wo спрягаемый глагол стоит перед подлежащим.",
      "gap": "[Wo] ist Raum drei?",
      "gapRu": "Где аудитория номер три?",
      "order": [
        "Hier",
        "ist",
        "der",
        "Eingang."
      ],
      "orderRu": "Здесь вход."
    },
    "terms": [
      {
        "term": "der Eingang",
        "ru": "вход"
      },
      {
        "term": "links",
        "ru": "слева"
      },
      {
        "term": "der Kurs",
        "ru": "курс"
      }
    ],
    "lines": [
      {
        "text": "Hallo! Wo ist der Kurs?",
        "ru": "Здравствуйте! Где проходит курс?"
      },
      {
        "text": "Hier links, in Raum drei.",
        "ru": "Здесь слева, в третьей аудитории."
      },
      {
        "text": "Ist das der Eingang?",
        "ru": "Это вход?"
      },
      {
        "text": "Ja. Willkommen!",
        "ru": "Да. Добро пожаловать!"
      }
    ],
    "text": "Deutschkurs: Raum drei. Der Eingang ist links. Der Kurs beginnt um neun. Bitte hier warten.",
    "translation": "Курс немецкого: аудитория три. Вход слева. Курс начинается в девять. Пожалуйста, ждите здесь.",
    "questions": [
      {
        "prompt": "Где дверь в учебное помещение?",
        "right": "Слева",
        "alternative": "Справа",
        "other": "За зданием",
        "explanation": "Links означает «слева»; drei относится к номеру аудитории."
      },
      {
        "prompt": "Что делать до начала занятия?",
        "right": "Подождать здесь",
        "alternative": "Позвонить преподавателю",
        "other": "Идти домой",
        "explanation": "Bitte hier warten — просьба оставаться на месте."
      }
    ],
    "listen": {
      "line": 1,
      "prompt": "Как найти аудиторию по ответу?",
      "right": "Слева, номер три",
      "alternative": "Прямо, номер два",
      "other": "Справа, номер три",
      "explanation": "Слышны два ориентира: links и Raum drei."
    },
    "write": {
      "scenario": "Оставьте одногруппнику записку: укажите аудиторию и сторону.",
      "model": "Hallo Lea! Der Kurs ist in Raum drei. Der Eingang ist links.",
      "translation": "Привет, Леа! Курс в третьей аудитории. Вход слева.",
      "keywords": [
        "Raum",
        "links"
      ],
      "rubric": [
        "Есть номер аудитории",
        "Указана сторона"
      ]
    },
    "decision": {
      "prompt": "Как переспросить именно номер помещения?",
      "right": "Welche Raumnummer, bitte?",
      "alternative": "Wie spät ist es?",
      "other": "Was kostet der Kurs?",
      "explanation": "Raumnummer — номер аудитории; остальные вопросы о времени и цене."
    },
    "glossary": [
      {
        "term": "der Raum",
        "ru": "помещение, аудитория"
      },
      {
        "term": "warten",
        "ru": "ждать"
      }
    ]
  },
  {
    "level": "A1",
    "slug": "wochenmarkt",
    "title": "Покупка на рынке",
    "genre": "Ценник и объявление",
    "grammar": {
      "title": "Количество с möchten",
      "formula": "Ich möchte + количество + продукт.",
      "explanation": "После ein Kilo название продукта обычно стоит без артикля. Вежливое möchte выражает просьбу, а не утверждение о наличии товара.",
      "gap": "Ich [möchte] ein Kilo Äpfel, bitte.",
      "gapRu": "Я хочу килограмм яблок, пожалуйста.",
      "order": [
        "Was",
        "kostet",
        "ein",
        "Kilo?"
      ],
      "orderRu": "Сколько стоит килограмм?"
    },
    "terms": [
      {
        "term": "ein Kilo",
        "ru": "килограмм"
      },
      {
        "term": "bar",
        "ru": "наличными"
      },
      {
        "term": "eine Tüte",
        "ru": "пакет"
      }
    ],
    "lines": [
      {
        "text": "Was kostet ein Kilo Birnen?",
        "ru": "Сколько стоит килограмм груш?"
      },
      {
        "text": "Drei Euro. Brauchen Sie eine Tüte?",
        "ru": "Три евро. Вам нужен пакет?"
      },
      {
        "text": "Nein, danke. Kann ich bar bezahlen?",
        "ru": "Нет, спасибо. Можно заплатить наличными?"
      },
      {
        "text": "Ja, natürlich. Hier sind Ihre Birnen.",
        "ru": "Да, конечно. Вот ваши груши."
      }
    ],
    "text": "Heute am Markt: Äpfel zwei Euro pro Kilo, Birnen drei Euro pro Kilo. Wir haben keine Tüten mehr. Bringen Sie bitte eine Tasche mit.",
    "translation": "Сегодня на рынке: яблоки по два евро за килограмм, груши по три. Пакеты закончились. Возьмите с собой сумку.",
    "questions": [
      {
        "prompt": "Сколько стоят два килограмма груш?",
        "right": "Шесть евро",
        "alternative": "Четыре евро",
        "other": "Три евро",
        "explanation": "Груши стоят три евро за килограмм: дважды по три."
      },
      {
        "prompt": "Зачем покупателю сумка?",
        "right": "Пакеты закончились",
        "alternative": "Груши продают только сумками",
        "other": "Пакет стоит два евро",
        "explanation": "Keine Tüten mehr означает «пакетов больше нет»."
      }
    ],
    "listen": {
      "line": 1,
      "prompt": "Что продавец предлагает после объявления цены?",
      "right": "Пакет",
      "alternative": "Скидку",
      "other": "Сдачу",
      "explanation": "Eine Tüte — пакет, не деньги и не скидка."
    },
    "write": {
      "scenario": "Напишите, что купить на рынке и что взять с собой.",
      "model": "Bitte kauf ein Kilo Birnen. Nimm eine Tasche mit, wir haben zu Hause keine Birnen mehr.",
      "translation": "Купи, пожалуйста, килограмм груш. Возьми сумку: дома у нас больше нет груш.",
      "keywords": [
        "Kilo",
        "Tasche"
      ],
      "rubric": [
        "Названы товар и количество",
        "Есть просьба взять сумку"
      ]
    },
    "decision": {
      "prompt": "Как попросить только половину килограмма?",
      "right": "Ein halbes Kilo, bitte.",
      "alternative": "Einmal pro Woche, bitte.",
      "other": "Nur die Hälfte des Preises, bitte.",
      "explanation": "Ein halbes Kilo обозначает вес, не частоту и не скидку."
    },
    "glossary": [
      {
        "term": "pro Kilo",
        "ru": "за килограмм"
      },
      {
        "term": "eine Tasche",
        "ru": "сумка"
      }
    ]
  },
  {
    "level": "A2",
    "slug": "fundbuero",
    "title": "Описать потерянную вещь",
    "genre": "Уведомление бюро находок",
    "grammar": {
      "title": "Akkusativ после suchen",
      "formula": "Ich suche meinen / meine / mein …",
      "explanation": "Искомая вещь — прямое дополнение. У существительного мужского рода der Rucksack притяжательный артикль принимает форму meinen.",
      "gap": "Ich suche [meinen] Rucksack.",
      "gapRu": "Я ищу свой рюкзак.",
      "order": [
        "Gestern",
        "habe",
        "ich",
        "meinen",
        "Rucksack",
        "verloren."
      ],
      "orderRu": "Вчера я потерял свой рюкзак."
    },
    "terms": [
      {
        "term": "verloren",
        "ru": "потерял(а)"
      },
      {
        "term": "ein Schlüssel",
        "ru": "ключ"
      },
      {
        "term": "abholen",
        "ru": "забрать"
      }
    ],
    "lines": [
      {
        "text": "Ich habe gestern im Bus einen Rucksack verloren.",
        "ru": "Вчера я потеряла в автобусе рюкзак."
      },
      {
        "text": "Welche Farbe hat er? Was ist darin?",
        "ru": "Какого он цвета? Что внутри?"
      },
      {
        "text": "Er ist grün. Darin ist ein Schlüssel mit einem roten Band.",
        "ru": "Он зелёный. Внутри ключ с красной лентой."
      },
      {
        "text": "Dann können Sie ihn morgen abholen. Bringen Sie Ihren Ausweis mit.",
        "ru": "Тогда вы можете забрать его завтра. Возьмите удостоверение."
      }
    ],
    "text": "Im Fundbüro liegt ein grüner Rucksack aus dem Bus 14. Bitte nennen Sie am Telefon einen Gegenstand aus dem Rucksack. Die Abholung ist am Donnerstag zwischen zehn und zwölf Uhr möglich. Ein Foto allein reicht nicht: Zeigen Sie bitte Ihren Ausweis.",
    "translation": "В бюро находок зелёный рюкзак из автобуса № 14. По телефону назовите один предмет из рюкзака. Забрать его можно в четверг с десяти до двенадцати. Одной фотографии недостаточно: покажите удостоверение.",
    "questions": [
      {
        "prompt": "Как подтвердить по телефону, что рюкзак ваш?",
        "right": "Назвать вещь внутри",
        "alternative": "Назвать только цвет автобуса",
        "other": "Прислать любое фото",
        "explanation": "Требуется Gegenstand aus dem Rucksack, предмет из рюкзака."
      },
      {
        "prompt": "Что нужно иметь при получении?",
        "right": "Удостоверение личности",
        "alternative": "Автобусный билет",
        "other": "Письмо водителя",
        "explanation": "Фотографии недостаточно; Ausweis необходимо показать лично."
      }
    ],
    "listen": {
      "line": 2,
      "prompt": "Какой предмет помогает опознать рюкзак?",
      "right": "Ключ с красной лентой",
      "alternative": "Красный кошелёк",
      "other": "Зелёный билет",
      "explanation": "Grün описывает сам рюкзак, а mit einem roten Band — ключ."
    },
    "write": {
      "scenario": "Напишите в бюро находок: что пропало, как это опознать, когда вы придёте.",
      "model": "Guten Tag, ich habe im Bus meinen grünen Rucksack verloren. Darin ist ein Schlüssel mit einem roten Band. Ich kann am Donnerstag um elf Uhr kommen. Soll ich meinen Ausweis mitbringen?",
      "translation": "Здравствуйте, в автобусе я потеряла зелёный рюкзак. Внутри ключ с красной лентой. Я могу прийти в четверг в одиннадцать. Взять удостоверение?",
      "keywords": [
        "verloren",
        "Donnerstag"
      ],
      "rubric": [
        "У вещи есть отличительная черта",
        "Предложено время получения"
      ]
    },
    "decision": {
      "prompt": "Как сослаться на Rucksack, не повторяя существительного?",
      "right": "Ich habe ihn im Bus gesehen.",
      "alternative": "Ich habe sie im Bus gesehen.",
      "other": "Ich habe es im Bus gesehen.",
      "explanation": "Der Rucksack — мужской род; в винительном падеже местоимение ihn."
    },
    "glossary": [
      {
        "term": "der Gegenstand",
        "ru": "предмет"
      },
      {
        "term": "die Abholung",
        "ru": "получение"
      }
    ]
  },
  {
    "level": "B1",
    "slug": "reparatur",
    "title": "Договориться о ремонте",
    "genre": "Сообщение мастерской",
    "grammar": {
      "title": "Условие и альтернатива",
      "formula": "Falls + подлежащее + … + глагол",
      "explanation": "Falls вводит возможное, а не установленное условие. Если придаточное стоит первым, сразу после запятой ставят спрягаемый глагол главной части.",
      "gap": "[Falls] das Teil fehlt, rufen Sie mich bitte an.",
      "gapRu": "Если детали не окажется, пожалуйста, позвоните мне.",
      "order": [
        "Falls das Teil fehlt,",
        "verschiebt sich",
        "die Reparatur."
      ],
      "orderRu": "Если детали не окажется, ремонт отложат."
    },
    "terms": [
      {
        "term": "das Ersatzteil",
        "ru": "запасная деталь"
      },
      {
        "term": "spätestens",
        "ru": "не позднее"
      },
      {
        "term": "verschieben",
        "ru": "перенести"
      }
    ],
    "lines": [
      {
        "text": "Mein Fahrrad bremst schlecht. Wann wäre ein Termin frei?",
        "ru": "Мой велосипед плохо тормозит. Когда можно записаться?"
      },
      {
        "text": "Am Mittwoch. Das Ersatzteil kommt spätestens am Dienstag.",
        "ru": "В среду. Запасная деталь придёт не позднее вторника."
      },
      {
        "text": "Falls es später kommt, können wir den Termin verschieben?",
        "ru": "Если она придёт позже, можем перенести запись?"
      },
      {
        "text": "Natürlich. Wir melden uns, bevor Sie losfahren.",
        "ru": "Конечно. Мы свяжемся с вами до того, как вы отправитесь к нам."
      }
    ],
    "text": "Für Mittwoch ist die Reparatur reserviert. Den Kostenvoranschlag schicken wir noch heute. Bitte bestätigen Sie ihn bis Dienstagmittag. Ohne Bestätigung bestellen wir das Ersatzteil nicht. Falls der Lieferant mehr Zeit braucht, schlagen wir einen neuen Termin vor. Sie müssen deshalb nicht extra vorbeikommen.",
    "translation": "Ремонт зарезервирован на среду. Смету вышлют сегодня. Подтвердите её до полудня вторника. Без подтверждения деталь не закажут. Если поставщику потребуется больше времени, предложат новую дату. Лично приезжать для этого не нужно.",
    "questions": [
      {
        "prompt": "От чего зависит заказ детали?",
        "right": "От подтверждения сметы",
        "alternative": "От звонка поставщика в среду",
        "other": "От личного визита во вторник",
        "explanation": "Ohne Bestätigung … nicht прямо задаёт необходимое условие."
      },
      {
        "prompt": "Что мастерская обещает при задержке?",
        "right": "Предложить другую дату",
        "alternative": "Отремонтировать бесплатно",
        "other": "Потребовать личного визита",
        "explanation": "Условие о поставщике связано с новым Termin, не с ценой."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Когда клиенту обещают позвонить?",
      "right": "До того, как он отправится в путь",
      "alternative": "Уже после ремонта",
      "other": "Только во вторник утром",
      "explanation": "Bevor Sie losfahren относится к моменту отправления клиента."
    },
    "write": {
      "scenario": "Подтвердите смету, сохраните запись и объясните, как поступить при задержке.",
      "model": "Guten Tag, danke für den Kostenvoranschlag. Ich bestätige die Reparatur und bringe das Fahrrad am Mittwoch vorbei. Falls das Ersatzteil später kommt, rufen Sie mich bitte vorher an. Dann vereinbaren wir einen neuen Termin.",
      "translation": "Здравствуйте, спасибо за смету. Я подтверждаю ремонт и привезу велосипед в среду. Если деталь придёт позже, пожалуйста, позвоните заранее. Тогда мы согласуем новую дату.",
      "keywords": [
        "bestätige",
        "falls"
      ],
      "rubric": [
        "Ясно, принят ли расчёт стоимости",
        "При задержке есть конкретное действие"
      ]
    },
    "decision": {
      "prompt": "Что сообщает фраза spätestens am Dienstag?",
      "right": "Вторник — крайний срок",
      "alternative": "Обязательно только во вторник",
      "other": "Не раньше вторника",
      "explanation": "Spätestens задаёт верхнюю временную границу; поставка может прийти и раньше."
    },
    "glossary": [
      {
        "term": "der Kostenvoranschlag",
        "ru": "предварительная смета"
      },
      {
        "term": "der Lieferant",
        "ru": "поставщик"
      }
    ]
  },
  {
    "level": "B2",
    "slug": "werkstatt",
    "title": "Защитить план общего пространства",
    "genre": "Протокол собрания",
    "grammar": {
      "title": "Уступка с zwar … aber",
      "formula": "Zwar + глагол …, aber …",
      "explanation": "Первая часть признаёт справедливое возражение, вторая ограничивает его вес. Обе части сохраняют обычный порядок слов главного предложения.",
      "gap": "Der Umbau ist [zwar] teuer, aber die Räume werden täglich genutzt.",
      "gapRu": "Перестройка, правда, дорого стоит, зато помещениями пользуются ежедневно.",
      "order": [
        "Zwar fehlt uns noch Geld,",
        "aber",
        "die Planung",
        "kann beginnen."
      ],
      "orderRu": "Хотя денег пока не хватает, планирование может начаться."
    },
    "terms": [
      {
        "term": "der Zuschuss",
        "ru": "субсидия"
      },
      {
        "term": "befristet",
        "ru": "на ограниченный срок"
      },
      {
        "term": "die Auflage",
        "ru": "обязательное условие"
      }
    ],
    "lines": [
      {
        "text": "Wir könnten den leeren Laden als Werkstatt nutzen. Reicht der Zuschuss?",
        "ru": "Мы могли бы использовать пустующий магазин как мастерскую. Хватит ли субсидии?"
      },
      {
        "text": "Nur für die Einrichtung. Die Förderung ist auf ein Jahr befristet.",
        "ru": "Только на оснащение. Финансирование ограничено одним годом."
      },
      {
        "text": "Und die Auflage, nach acht leise zu sein?",
        "ru": "А как быть с требованием не шуметь после восьми?"
      },
      {
        "text": "Dann verlegen wir laute Arbeiten auf den Nachmittag.",
        "ru": "Тогда перенесём шумные работы на дневное время."
      }
    ],
    "text": "Der Ausschuss befürwortet die Werkstatt unter zwei Bedingungen: Laute Geräte dürfen nur bis 18 Uhr laufen, und nach sechs Monaten muss ein Nutzungsbericht vorliegen. Zwar deckt ein Zuschuss die Anschaffung der Werkzeuge, die laufenden Kosten trägt jedoch der Verein. Eine endgültige Zusage liegt noch nicht vor: Zunächst soll der Vorstand einen Finanzplan einreichen.",
    "translation": "Комитет поддерживает мастерскую при двух условиях: шумное оборудование работает лишь до 18 часов, а через полгода должен быть готов отчёт об использовании. Субсидия покрывает покупку инструментов, но текущие расходы несёт объединение. Окончательного согласия пока нет: сначала правление должно представить финансовый план.",
    "questions": [
      {
        "prompt": "За что объединение заплатит само?",
        "right": "За текущие расходы",
        "alternative": "За все инструменты",
        "other": "Только за отчёт",
        "explanation": "Anschaffung — покупка; laufende Kosten — регулярные траты."
      },
      {
        "prompt": "Почему ещё рано сообщать об окончательном решении?",
        "right": "Не представлен финансовый план",
        "alternative": "Комитет отверг проект",
        "other": "Истёк шестимесячный срок",
        "explanation": "Befürworten unter Bedingungen не равно окончательному одобрению."
      }
    ],
    "listen": {
      "line": 1,
      "prompt": "Что ограничено одним годом?",
      "right": "Финансирование",
      "alternative": "Аренда помещения",
      "other": "Срок работы инструментов",
      "explanation": "Befristet относится к Förderung; о сроке аренды речи нет."
    },
    "write": {
      "scenario": "Напишите правлению рекомендацию: признайте ограничение, разделите статьи расходов и предложите следующий шаг.",
      "model": "Die Werkstatt ist zwar sinnvoll, aber ein Zuschuss für Werkzeuge reicht nicht aus. Der Verein sollte vor der Zusage klären, wie er Miete und Strom dauerhaft bezahlt. Ich schlage vor, dem Ausschuss einen Finanzplan mit zwei Varianten vorzulegen und die Nutzung nach sechs Monaten auszuwerten.",
      "translation": "Мастерская полезна, но субсидии на инструменты недостаточно. До согласования объединению стоит решить, как постоянно оплачивать аренду и электричество. Предлагаю представить комитету два варианта финансового плана и оценить использование через полгода.",
      "keywords": [
        "zwar",
        "schlage vor"
      ],
      "rubric": [
        "Различены разовые и постоянные расходы",
        "Предложено проверяемое решение"
      ]
    },
    "decision": {
      "prompt": "Как зафиксировать обязательное, а не желательное условие?",
      "right": "Voraussetzung ist ein Nutzungsbericht.",
      "alternative": "Ein Nutzungsbericht wäre nett.",
      "other": "Vielleicht schreiben wir einen Bericht.",
      "explanation": "Voraussetzung обозначает необходимое условие, а wäre nett — только пожелание."
    },
    "glossary": [
      {
        "term": "die Anschaffung",
        "ru": "приобретение"
      },
      {
        "term": "die laufenden Kosten",
        "ru": "текущие расходы"
      }
    ]
  },
  {
    "level": "C1",
    "slug": "datenlage",
    "title": "Отделить результат наблюдения от вывода",
    "genre": "Выдержки из отчёта и рецензии",
    "grammar": {
      "title": "Чужой вывод в Konjunktiv I",
      "formula": "Die Autorin erklärt, der Effekt sei …",
      "explanation": "Sei отделяет пересказ от позиции автора. Чтобы показать предел обобщения, явно назовите, какой группы или периода касается вывод.",
      "gap": "Die Autorin betont, die Stichprobe [sei] klein.",
      "gapRu": "Автор подчёркивает, что выборка мала.",
      "order": [
        "Der Bericht legt nahe,",
        "dass",
        "der Zugang",
        "eine Rolle spielt."
      ],
      "orderRu": "Отчёт позволяет предположить, что доступ играет роль."
    },
    "terms": [
      {
        "term": "die Stichprobe",
        "ru": "выборка"
      },
      {
        "term": "der Rücklauf",
        "ru": "отклик на опрос"
      },
      {
        "term": "belastbar",
        "ru": "достаточно надёжный"
      }
    ],
    "lines": [
      {
        "text": "Die Stichprobe umfasst nur Personen mit Bibliotheksausweis.",
        "ru": "В выборку входят лишь обладатели читательского билета."
      },
      {
        "text": "Eben. Wie hoch war der Rücklauf unter den Angeschriebenen?",
        "ru": "Именно. Сколько из тех, кому написали, ответили?"
      },
      {
        "text": "Knapp die Hälfte. Für diese Gruppe ist der Befund interessant.",
        "ru": "Чуть меньше половины. Для этой группы результат интересен."
      },
      {
        "text": "Für die ganze Stadt wäre der Schluss aber kaum belastbar.",
        "ru": "Но вывод относительно всего города вряд ли был бы надёжным."
      }
    ],
    "text": "Im Bericht der Stadtbibliothek heißt es, seit Einführung der Abendöffnung sei die Zahl der Besuche gestiegen. Die Zählung unterscheidet allerdings nicht zwischen neuen Gästen und häufigeren Besuchen derselben Personen. Eine Befragung unter Karteninhabern ergibt zudem, dass Berufstätige die späten Stunden schätzen. Die unabhängige Begutachtung begrüßt die Öffnung, hält jedoch eine zweite Erhebung außerhalb der Bibliothek für nötig: Wer den Standort bislang meidet, konnte sich in der ersten Befragung kaum äußern.",
    "translation": "В отчёте городской библиотеки говорится, что с появлением вечерних часов число посещений выросло. Однако подсчёт не отличает новых гостей от повторных визитов тех же людей. Опрос читателей также показал, что работающие ценят поздние часы. Независимые рецензенты приветствуют изменение, но считают нужным провести второй опрос за пределами библиотеки: те, кто туда не ходит, едва ли могли высказаться.",
    "questions": [
      {
        "prompt": "Какой вывод подтверждён подсчётом?",
        "right": "Визитов стало больше",
        "alternative": "Горожан с билетами стало больше",
        "other": "Все стали читать чаще",
        "explanation": "Визиты подсчитаны, но число уникальных людей отдельно не фиксировалось."
      },
      {
        "prompt": "Какова функция предлагаемого второго опроса?",
        "right": "Включить ранее неохваченную группу",
        "alternative": "Отменить первый опрос как ложный",
        "other": "Измерить лишь одобрение работников",
        "explanation": "Внешняя выборка добавит голоса не посетивших библиотеку людей."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Какую границу вывода проводит последний собеседник?",
      "right": "Данные нельзя уверенно обобщить на весь город",
      "alternative": "Участникам нельзя доверять вообще",
      "other": "Размер города неизвестен",
      "explanation": "Kaum belastbar ограничивает обобщение и не обвиняет участников."
    },
    "write": {
      "scenario": "Подготовьте для редакции нейтральное резюме: атрибутируйте исходный вывод, поясните конкурирующую интерпретацию и предложите недостающие данные.",
      "model": "Dem Bericht zufolge sei die Zahl der Besuche nach der Einführung längerer Öffnungszeiten gestiegen. Daraus geht allerdings nicht hervor, ob die Bibliothek neue Bevölkerungsgruppen erreicht oder ob bisherige Gäste lediglich öfter kommen. Für das zweite Verständnis spricht, dass nur Karteninhaber befragt wurden; bewiesen ist es damit nicht. Eine ergänzende Befragung an anderen Orten sowie eine getrennte Erfassung von Personen und Besuchen könnten die beiden Erklärungen besser voneinander abgrenzen.",
      "translation": "Согласно отчёту, число посещений выросло после продления часов работы. Это, однако, не показывает, привлекает ли библиотека новые группы или прежние гости лишь ходят чаще. В пользу второго толкования говорит опрос только держателей билета, но он его не доказывает. Опрос в других местах и раздельный учёт людей и посещений помогли бы различить объяснения.",
      "keywords": [
        "allerdings",
        "Befragung"
      ],
      "rubric": [
        "Сохранена дистанция между данными и гипотезой",
        "Предложенный сбор данных различает версии"
      ]
    },
    "decision": {
      "prompt": "Как передать ограничение источника без обвинения в искажении?",
      "right": "Die Aussagekraft ist auf die Befragten beschränkt.",
      "alternative": "Die Zahlen sind frei erfunden.",
      "other": "Damit ist das Gegenteil bewiesen.",
      "explanation": "Ограничение области применимости не равно фабрикации или доказательству противоположного."
    },
    "glossary": [
      {
        "term": "die Zählung",
        "ru": "подсчёт"
      },
      {
        "term": "die Begutachtung",
        "ru": "экспертная оценка"
      }
    ]
  }
];
