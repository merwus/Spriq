import type { FieldCase } from './fieldwork.ts';

export const cases: FieldCase[] = [
  {
    "level": "A0",
    "slug": "mesa",
    "title": "Найти своё место на занятии",
    "genre": "Карточка рассадки",
    "grammar": {
      "title": "Aquí и allí",
      "formula": "Aquí está … • Allí está …",
      "explanation": "Aquí указывает на место рядом с говорящим, allí — более отдалённое. Для положения конкретного предмета используйте estar.",
      "gap": "Mi silla [está] aquí.",
      "gapRu": "Мой стул здесь.",
      "order": [
        "Aquí",
        "está",
        "tu",
        "mesa."
      ],
      "orderRu": "Вот твой стол."
    },
    "terms": [
      {
        "term": "la silla",
        "ru": "стул"
      },
      {
        "term": "la mesa",
        "ru": "стол"
      },
      {
        "term": "aquí",
        "ru": "здесь"
      }
    ],
    "lines": [
      {
        "text": "Hola, ¿esta silla está libre?",
        "ru": "Здравствуйте, этот стул свободен?"
      },
      {
        "text": "Sí. Tu mesa está aquí.",
        "ru": "Да. Твой стол здесь."
      },
      {
        "text": "¿Y la mesa de Ana?",
        "ru": "А стол Аны?"
      },
      {
        "text": "Está allí, junto a la puerta.",
        "ru": "Он там, рядом с дверью."
      }
    ],
    "text": "Clase de español. Mesa uno: Ana. Mesa dos: Leo. La mesa de Ana está junto a la puerta. Bienvenidos.",
    "translation": "Занятие по испанскому. Стол один: Ана. Стол два: Лео. Стол Аны рядом с дверью. Добро пожаловать.",
    "questions": [
      {
        "prompt": "Кто сидит за вторым столом?",
        "right": "Лео",
        "alternative": "Ана",
        "other": "Преподаватель",
        "explanation": "Mesa dos: Leo напрямую связывает имя и номер."
      },
      {
        "prompt": "Где сидит Ана?",
        "right": "У двери",
        "alternative": "У окна",
        "other": "У доски",
        "explanation": "Junto a la puerta означает «рядом с дверью»."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Где находится стол Аны?",
      "right": "Там, у двери",
      "alternative": "Здесь, у окна",
      "other": "За дверью класса",
      "explanation": "Allí указывает на расстояние, junto a — на соседство."
    },
    "write": {
      "scenario": "Оставьте новичку короткую записку: поздоровайтесь и покажите его место.",
      "model": "Hola, Leo. Tu mesa está aquí. Esta silla está libre.",
      "translation": "Привет, Лео. Твой стол здесь. Этот стул свободен.",
      "keywords": [
        "mesa",
        "aquí"
      ],
      "rubric": [
        "Назван предмет",
        "Есть указание места"
      ]
    },
    "decision": {
      "prompt": "Как с места спросить, свободен ли стул рядом?",
      "right": "¿Esta silla está libre?",
      "alternative": "¿Qué hora es?",
      "other": "¿Cómo te llamas?",
      "explanation": "Esta указывает на близкий стул, libre — на возможность занять его."
    },
    "glossary": [
      {
        "term": "junto a",
        "ru": "рядом с"
      },
      {
        "term": "la puerta",
        "ru": "дверь"
      }
    ]
  },
  {
    "level": "A1",
    "slug": "panaderia",
    "title": "Заказать покупку и уточнить цену",
    "genre": "Объявление пекарни",
    "grammar": {
      "title": "Согласование числа в вопросе о цене",
      "formula": "¿Cuánto cuesta …? • ¿Cuánto cuestan …?",
      "explanation": "Форма cuesta или cuestan согласуется с товаром, а не с количеством денег. Одна буханка — cuesta; несколько булочек — cuestan.",
      "gap": "¿Cuánto [cuestan] dos barras de pan?",
      "gapRu": "Сколько стоят две буханки хлеба?",
      "order": [
        "Quiero",
        "dos",
        "panecillos,",
        "por favor."
      ],
      "orderRu": "Мне две булочки, пожалуйста."
    },
    "terms": [
      {
        "term": "una barra",
        "ru": "буханка"
      },
      {
        "term": "sin sal",
        "ru": "без соли"
      },
      {
        "term": "el cambio",
        "ru": "сдача"
      }
    ],
    "lines": [
      {
        "text": "Buenos días, ¿tiene pan sin sal?",
        "ru": "Доброе утро, у вас есть хлеб без соли?"
      },
      {
        "text": "Sí, una barra cuesta dos euros.",
        "ru": "Да, буханка стоит два евро."
      },
      {
        "text": "Me llevo una. Aquí tiene cinco euros.",
        "ru": "Беру одну. Вот пять евро."
      },
      {
        "text": "Gracias, aquí tiene el cambio.",
        "ru": "Спасибо, вот сдача."
      }
    ],
    "text": "Panadería Sol. Una barra normal cuesta un euro. La barra sin sal cuesta dos. Hoy los panecillos cuestan tres euros por cuatro unidades. Abrimos a las ocho y cerramos a las dos de la tarde.",
    "translation": "Пекарня «Соль». Обычная буханка стоит один евро, буханка без соли — два. Сегодня четыре булочки стоят три евро. Открываемся в восемь и закрываемся в два часа дня.",
    "questions": [
      {
        "prompt": "Сколько стоят буханка без соли и обычная вместе?",
        "right": "Три евро",
        "alternative": "Два евро",
        "other": "Четыре евро",
        "explanation": "Цена равна двум евро плюс один."
      },
      {
        "prompt": "Что здесь продают по четыре штуки за три евро?",
        "right": "Булочки",
        "alternative": "Буханки без соли",
        "other": "Пакеты",
        "explanation": "Por cuatro unidades относится к panecillos."
      }
    ],
    "listen": {
      "line": 2,
      "prompt": "Какую сумму покупатель передаёт продавцу?",
      "right": "Пять евро",
      "alternative": "Два евро",
      "other": "Один евро",
      "explanation": "Cinco euros — переданная купюра; это не цена покупки."
    },
    "write": {
      "scenario": "Попросите купить два вида хлеба и сообщите, до какого часа открыта пекарня.",
      "model": "Compra una barra normal y otra sin sal, por favor. La panadería cierra a las dos de la tarde.",
      "translation": "Купи обычную буханку и ещё одну без соли, пожалуйста. Пекарня закрывается в два часа дня.",
      "keywords": [
        "barra",
        "sin sal"
      ],
      "rubric": [
        "Различены два товара",
        "Названо время закрытия"
      ]
    },
    "decision": {
      "prompt": "Как спросить цену одной обычной буханки?",
      "right": "¿Cuánto cuesta una barra normal?",
      "alternative": "¿Cuándo cuesta una barra normal?",
      "other": "¿Dónde están las barras normales?",
      "explanation": "Cuánto запрашивает сумму; cuándo — время, dónde — место."
    },
    "glossary": [
      {
        "term": "un panecillo",
        "ru": "булочка"
      },
      {
        "term": "una unidad",
        "ru": "одна штука"
      }
    ]
  },
  {
    "level": "A2",
    "slug": "andén",
    "title": "Разобраться в смене платформы",
    "genre": "Объявление на вокзале",
    "grammar": {
      "title": "Ir a + инфинитив для ближайшего действия",
      "formula": "va a salir • vamos a cambiar",
      "explanation": "Спрягается только ir; смысловой глагол после a остаётся инфинитивом. Не путайте конструкцию с ir a + место назначения.",
      "gap": "El tren va a [salir] más tarde.",
      "gapRu": "Поезд отправится позже.",
      "order": [
        "Vamos",
        "a",
        "cambiar",
        "de",
        "andén."
      ],
      "orderRu": "Мы перейдём на другую платформу."
    },
    "terms": [
      {
        "term": "el andén",
        "ru": "платформа"
      },
      {
        "term": "el billete",
        "ru": "билет"
      },
      {
        "term": "la salida",
        "ru": "отправление"
      }
    ],
    "lines": [
      {
        "text": "¿Es este el andén para el tren a León?",
        "ru": "Это платформа для поезда в Леон?"
      },
      {
        "text": "Hoy no. La salida es desde el andén cuatro.",
        "ru": "Сегодня нет. Отправление с четвёртой платформы."
      },
      {
        "text": "¿Tengo que cambiar el billete?",
        "ru": "Мне надо менять билет?"
      },
      {
        "text": "No, el billete sirve. Solo cambia el andén.",
        "ru": "Нет, билет действителен. Меняется только платформа."
      }
    ],
    "text": "Atención: el tren de las 16:10 con destino a León va a salir a las 16:25 del andén cuatro y no del dos. Los billetes siguen siendo válidos. Para llegar al andén cuatro, pasen por el túnel. La taquilla cierra a las 16:00.",
    "translation": "Внимание: поезд до Леона в 16:10 отправится в 16:25 с четвёртой, а не второй платформы. Билеты остаются действительными. Чтобы попасть на четвёртую платформу, пройдите через тоннель. Касса закрывается в 16:00.",
    "questions": [
      {
        "prompt": "Сколько составляет задержка?",
        "right": "Пятнадцать минут",
        "alternative": "Двадцать пять минут",
        "other": "Десять минут",
        "explanation": "Между 16:10 и 16:25 проходит пятнадцать минут."
      },
      {
        "prompt": "Нужно ли идти в кассу ради замены?",
        "right": "Нет, билет продолжает действовать",
        "alternative": "Да, до четырёх",
        "other": "Да, только после отправления",
        "explanation": "Siguen siendo válidos означает, что заменять билеты не нужно."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Что остаётся без изменений?",
      "right": "Действительность билета",
      "alternative": "Номер платформы",
      "other": "Место отправления",
      "explanation": "El billete sirve подтверждает, что билет подходит."
    },
    "write": {
      "scenario": "Сообщите попутчику новую платформу, новый час и что делать с билетом.",
      "model": "Hola, el tren a León va a salir a las cuatro y veinticinco del andén cuatro. No cambies el billete: todavía sirve. Te espero junto al túnel.",
      "translation": "Привет, поезд в Леон отправится в 16:25 с четвёртой платформы. Не меняй билет: он ещё действителен. Жду тебя у тоннеля.",
      "keywords": [
        "andén",
        "billete"
      ],
      "rubric": [
        "Время и платформа точны",
        "Ясно, что билет менять не надо"
      ]
    },
    "decision": {
      "prompt": "Как обозначено направление поезда?",
      "right": "con destino a León",
      "alternative": "procedente de León",
      "other": "frente a León",
      "explanation": "Con destino a называет пункт назначения, procedente de — пункт отправления."
    },
    "glossary": [
      {
        "term": "el túnel",
        "ru": "тоннель"
      },
      {
        "term": "la taquilla",
        "ru": "билетная касса"
      }
    ]
  },
  {
    "level": "B1",
    "slug": "intercambio",
    "title": "Организовать обмен книгами",
    "genre": "Правила районного обмена",
    "grammar": {
      "title": "Относительное que",
      "formula": "el libro que traje • la persona que organiza",
      "explanation": "Que связывает существительное с уточняющей частью и не меняется по роду и числу. Если que заменяет прямое дополнение, не дублируйте его вторым местоимением.",
      "gap": "El libro [que] traje está casi nuevo.",
      "gapRu": "Книга, которую я принёс, почти новая.",
      "order": [
        "La persona que organiza el intercambio",
        "llega",
        "a las diez."
      ],
      "orderRu": "Организатор обмена приходит в десять."
    },
    "terms": [
      {
        "term": "la portada",
        "ru": "обложка"
      },
      {
        "term": "el intercambio",
        "ru": "обмен"
      },
      {
        "term": "reservar",
        "ru": "бронировать"
      }
    ],
    "lines": [
      {
        "text": "El libro que quiero llevar tiene una marca en la portada.",
        "ru": "У книги, которую я хочу принести, след на обложке."
      },
      {
        "text": "No pasa nada si se puede leer. El intercambio empieza a las once.",
        "ru": "Ничего страшного, если её можно читать. Обмен начинается в одиннадцать."
      },
      {
        "text": "¿Puedo reservar una novela para mi hermana?",
        "ru": "Можно забронировать роман для моей сестры?"
      },
      {
        "text": "Hoy no hacemos reservas; cada persona elige al llegar.",
        "ru": "Сегодня не бронируем; каждый выбирает на месте."
      }
    ],
    "text": "Para participar en el intercambio trae hasta tres libros que ya hayas leído. Aceptamos libros con señales de uso, siempre que no falten páginas. Por cada libro aceptado recibirás una ficha que podrás cambiar por otro título. Las fichas solo valen durante esta jornada. Si no encuentras nada que te guste, puedes dejar el libro como donación, pero no es obligatorio.",
    "translation": "Для участия принесите до трёх уже прочитанных книг. Подходят книги со следами использования, если нет пропущенных страниц. За каждую принятую книгу вы получите жетон для обмена на другую. Жетоны действуют только сегодня. Если ничего не понравится, можно оставить книгу в дар, но это необязательно.",
    "questions": [
      {
        "prompt": "Какая книга подходит для обмена?",
        "right": "С потёртой обложкой и всеми страницами",
        "alternative": "Без последней страницы",
        "other": "С отсутствующей главой",
        "explanation": "Следы использования допустимы; отсутствие страниц — нет."
      },
      {
        "prompt": "Можно ли потратить жетон на следующей встрече?",
        "right": "Нет, он действителен только сегодня",
        "alternative": "Да, если остался роман",
        "other": "Да, если вы ничего не выбрали",
        "explanation": "Solo durante esta jornada ограничивает срок одним мероприятием."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Почему сестре не отложат роман?",
      "right": "Выбор происходит на месте без брони",
      "alternative": "Нужны три жетона",
      "other": "Пропущена страница",
      "explanation": "No hacemos reservas — действующее правило, а не проблема конкретной книги."
    },
    "write": {
      "scenario": "Ответьте организатору: опишите состояние своей книги, уточните правило и предложите время.",
      "model": "Hola, quiero llevar una novela que tiene la portada un poco gastada, pero no le falta ninguna página. ¿Puedo cambiarla por un libro infantil? Llegaré a las once para elegir un título antes de que termine el intercambio.",
      "translation": "Привет, хочу принести роман с немного потёртой обложкой, но все страницы на месте. Можно обменять его на детскую книгу? Приду в одиннадцать, чтобы выбрать книгу до конца встречи.",
      "keywords": [
        "que",
        "portada"
      ],
      "rubric": [
        "Книга описана через относительное предложение",
        "Есть конкретный вопрос организатору"
      ]
    },
    "decision": {
      "prompt": "Как отличить возможность от обязанности отдать книгу?",
      "right": "Puedes donarla, pero no tienes que hacerlo.",
      "alternative": "Tienes que donarla antes de salir.",
      "other": "Está prohibido conservarla.",
      "explanation": "Puedes выражает разрешение; no tienes que снимает обязанность."
    },
    "glossary": [
      {
        "term": "una ficha",
        "ru": "жетон"
      },
      {
        "term": "una donación",
        "ru": "пожертвование"
      }
    ]
  },
  {
    "level": "B2",
    "slug": "huerto",
    "title": "Согласовать правила общественного огорода",
    "genre": "Проект соглашения",
    "grammar": {
      "title": "Условия с siempre que",
      "formula": "aceptaremos … siempre que + subjuntivo",
      "explanation": "В значении «при условии что» siempre que вводит ещё не выполненное условие и требует subjuntivo. Для повторяющегося реального действия в значении «всякий раз» возможен indicativo.",
      "gap": "Aceptaremos el plan siempre que se [respete] el turno de riego.",
      "gapRu": "Мы примем план при условии соблюдения очередности полива.",
      "order": [
        "La parcela seguirá abierta",
        "siempre que",
        "se cuide",
        "el acceso común."
      ],
      "orderRu": "Участок останется открытым при условии ухода за общим проходом."
    },
    "terms": [
      {
        "term": "la parcela",
        "ru": "участок"
      },
      {
        "term": "el turno",
        "ru": "очередь, смена"
      },
      {
        "term": "la cuota",
        "ru": "взнос"
      }
    ],
    "lines": [
      {
        "text": "La parcela junto a la entrada necesita más agua en verano.",
        "ru": "Участку у входа летом нужно больше воды."
      },
      {
        "text": "Podemos cambiar el turno sin aumentar el consumo total.",
        "ru": "Можно изменить очередь, не повышая общий расход."
      },
      {
        "text": "¿Y si la cuota no alcanza para reparar la manguera?",
        "ru": "А если взноса не хватит на ремонт шланга?"
      },
      {
        "text": "Antes de subirla, pidamos dos presupuestos.",
        "ru": "Прежде чем повышать его, запросим две сметы."
      }
    ],
    "text": "El grupo acepta ampliar los turnos de verano siempre que cada familia anote el agua utilizada. El depósito es compartido con un pequeño vivero, por lo que regar más tiempo no da derecho a consumir más litros. La propuesta de subir la cuota queda aplazada hasta comparar dos presupuestos para reparar la manguera. Dentro de un mes se revisarán tanto el consumo como las incidencias.",
    "translation": "Группа согласна продлить летние смены при условии, что семьи запишут расход воды. Резервуар общий с небольшим питомником, поэтому более продолжительный полив не даёт права тратить больше литров. Повышение взноса отложено до сравнения двух смет ремонта шланга. Через месяц рассмотрят расход и возникшие проблемы.",
    "questions": [
      {
        "prompt": "Что даёт новый график?",
        "right": "Больше времени, но не больше литров",
        "alternative": "Неограниченный расход воды",
        "other": "Скидку на воду из питомника",
        "explanation": "La propuesta разделяет длительность доступа и разрешённый объём."
      },
      {
        "prompt": "Что ещё не решено?",
        "right": "Повышать ли взнос",
        "alternative": "Делиться ли резервуаром",
        "other": "Нужно ли вести учёт",
        "explanation": "Queda aplazada означает «отложено», не «утверждено»."
      }
    ],
    "listen": {
      "line": 3,
      "prompt": "Что предлагают сделать до повышения взноса?",
      "right": "Сравнить две сметы ремонта",
      "alternative": "Купить новый резервуар",
      "other": "Отменить летние смены",
      "explanation": "Pedir dos presupuestos — запросить два расчёта стоимости."
    },
    "write": {
      "scenario": "Напишите участникам компромиссное предложение: сформулируйте условие, различите воду и время, назначьте пересмотр.",
      "model": "Podemos aceptar turnos más largos siempre que cada familia registre los litros que utiliza. Así no confundiremos el tiempo disponible con el derecho a consumir más agua. En cuanto a la cuota, propongo esperar a que lleguen los dos presupuestos de reparación. Dentro de un mes revisaremos los registros y decidiremos si hace falta ajustar las normas.",
      "translation": "Мы можем согласиться на более длинные смены при условии регистрации расхода каждой семьёй. Так мы не перепутаем время доступа и право расходовать больше воды. По поводу взноса предлагаю дождаться двух смет. Через месяц проверим записи и решим, нужны ли изменения.",
      "keywords": [
        "siempre que",
        "cuota"
      ],
      "rubric": [
        "Условие выражено через subjuntivo",
        "Есть критерий и срок пересмотра"
      ]
    },
    "decision": {
      "prompt": "Как в протоколе отличить отложенное решение от отказа?",
      "right": "Se aplaza la decisión hasta recibir los presupuestos.",
      "alternative": "Se descarta definitivamente cualquier reparación.",
      "other": "Se aprueba el aumento desde hoy.",
      "explanation": "Aplazar — отложить, а descartar — отказаться от варианта."
    },
    "glossary": [
      {
        "term": "el depósito",
        "ru": "резервуар"
      },
      {
        "term": "el vivero",
        "ru": "питомник растений"
      }
    ]
  },
  {
    "level": "C1",
    "slug": "indicadores",
    "title": "Проверить смысл показателя, не споря с цифрой",
    "genre": "Справка и комментарий аналитика",
    "grammar": {
      "title": "Ограничение вывода: de ahí no se desprende que",
      "formula": "de ahí no se desprende que + subjuntivo",
      "explanation": "Отрицание относится к правомерности вывода, а не обязательно к самому событию. Subjuntivo маркирует положение как не утверждаемое автором.",
      "gap": "De ahí no se desprende que el servicio [haya] mejorado para todos.",
      "gapRu": "Из этого не следует, что сервис улучшился для всех.",
      "order": [
        "Que aumente la media",
        "no significa",
        "que disminuya",
        "la desigualdad."
      ],
      "orderRu": "Рост среднего не означает снижения неравенства."
    },
    "terms": [
      {
        "term": "el promedio",
        "ru": "среднее значение"
      },
      {
        "term": "el desglose",
        "ru": "разбивка данных"
      },
      {
        "term": "el alcance",
        "ru": "охват, масштаб"
      }
    ],
    "lines": [
      {
        "text": "El promedio de espera ha bajado, pero falta el desglose por barrios.",
        "ru": "Среднее ожидание сократилось, но не хватает разбивки по районам."
      },
      {
        "text": "¿Pondrías en duda la medición o el alcance de la conclusión?",
        "ru": "Ты сомневаешься в измерении или в масштабе вывода?"
      },
      {
        "text": "Lo segundo: el dato global puede ser correcto sin describir cada zona.",
        "ru": "Во втором: общее значение может быть верным и при этом не описывать каждый район."
      },
      {
        "text": "Entonces pidamos las distribuciones, no solo otra media.",
        "ru": "Тогда запросим распределения, а не просто ещё одно среднее."
      }
    ],
    "text": "La oficina informa de que el tiempo medio de espera en los centros de atención bajó de veinte a quince minutos. Su boletín atribuye el cambio a las citas por internet. Una asociación vecinal observa que dos centros recibieron casi todas las nuevas citas y que el boletín no distingue entre visitas con cita y sin ella. No cuestiona las cifras publicadas; pide conocer la distribución por centro y modalidad antes de extender la explicación a toda la ciudad.",
    "translation": "Управление сообщает, что среднее время ожидания снизилось с двадцати до пятнадцати минут. Бюллетень связывает это с онлайн-записью. Объединение жителей отмечает, что почти все новые записи пришлись на два центра, а в бюллетене не разделены посетители с записью и без. Оно не оспаривает цифры; прежде чем распространять объяснение на весь город, просит показать данные по центрам и формам приёма.",
    "questions": [
      {
        "prompt": "Что принимает объединение как исходный факт?",
        "right": "Опубликованное снижение среднего",
        "alternative": "Равный выигрыш всех районов",
        "other": "Доказанность причинной связи",
        "explanation": "No cuestiona las cifras отделяет принятие измерения от согласия с интерпретацией."
      },
      {
        "prompt": "Какие сведения помогут проверить объяснение?",
        "right": "Распределение по центрам и способу приёма",
        "alternative": "Лишь ещё одно среднее для всего города",
        "other": "Только число страниц бюллетеня",
        "explanation": "Нужна детализация двух факторов, смешанных в общем значении."
      }
    ],
    "listen": {
      "line": 2,
      "prompt": "В чём собеседник видит ограничение?",
      "right": "В переносе общего результата на каждую зону",
      "alternative": "В подделке всех измерений",
      "other": "В ошибке вычисления времени",
      "explanation": "Lo segundo отвечает на вторую альтернативу: alcance de la conclusión."
    },
    "write": {
      "scenario": "Составьте редакторскую справку: укажите подтверждённое изменение, отделите причинную гипотезу и опишите полезное сравнение.",
      "model": "El boletín registra una reducción de cinco minutos en la espera media y la atribuye a las citas por internet. De ahí no se desprende que el efecto haya sido uniforme ni que la nueva modalidad sea su única causa. La asociación no impugna la medición: limita el alcance de la interpretación. Un desglose por centro y tipo de visita, antes y después del cambio, permitiría comprobar si el descenso se concentra en ciertos grupos y formular una conclusión más precisa.",
      "translation": "Бюллетень фиксирует снижение среднего ожидания на пять минут и связывает его с онлайн-записью. Отсюда не следует, что эффект одинаков или что новая форма — единственная причина. Объединение не оспаривает измерение, а ограничивает интерпретацию. Разбивка по центру и типу приёма до и после изменения позволила бы проверить, сосредоточено ли снижение в отдельных группах, и уточнить вывод.",
      "keywords": [
        "desprende",
        "desglose"
      ],
      "rubric": [
        "Данные не подменены объяснением причины",
        "Сравнение учитывает и центр, и форму приёма"
      ]
    },
    "decision": {
      "prompt": "Как корректно смягчить категоричное La medida causó el descenso ?",
      "right": "El descenso coincide con la medida, pero no basta para atribuírselo.",
      "alternative": "La medida no pudo tener ningún efecto.",
      "other": "Los números demuestran que todos esperaron menos.",
      "explanation": "Совпадение по времени не устанавливает причину и не исключает влияния меры."
    },
    "glossary": [
      {
        "term": "la cita",
        "ru": "предварительная запись"
      },
      {
        "term": "la espera",
        "ru": "ожидание"
      }
    ]
  }
];
