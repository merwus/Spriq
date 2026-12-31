# Встроенные курсы SPRIQ: методическая карта

## Цель доработки

Каждый встроенный маршрут должен давать ученику понятный порядок самостоятельной работы: объяснить понятие и уметь использовать его на новом примере, а не только выбрать знакомый ответ. Педагогически полноценным здесь считается покрытие заявленных ступеней и тем приложения, а не обещание заменить многолетнее школьное или университетское образование, официальный экзамен или сертификацию. Пользовательские программы не были предметом этой фазы.

## Общий формат

1. **Цель и предпосылки.** Ученик понимает, зачем изучать тему и что потребуется.
2. **Объяснение и разобранный пример.** Материал связывает понятия с конкретным их применением.
3. **Самостоятельная практика.** Ученик решает задачу без видимого готового ответа.
4. **Разбор ошибки и обратная связь.** Автоматическая проверка допустима только при проверяемом результате. Письменные и проектные ответы сопровождаются образцом и критериями.
5. **Перенос и повторение.** Новый контекст, промежуточный итог и возвращение к сложным темам после задержки.

Материалы оригинальные: внешние программы использованы как ориентир по последовательности, методике и охвату, но их защищённые уроки и банки не копировались. Авторские экзаменационные вопросы не выдаются за официальные КИМ.

## Карта содержания

| Раздел | Содержание |
| --- | --- |
| Программирование | Семь языков: Python, SQL, TypeScript, Go, Rust, C++, Java. 226 основных уроков (14 новых), 180 уроков расширений — 406 позиций. 128 разборов ядра, 98 кейсов mastery; 108 универсальных шаблонов заменены предметными лабораториями, 72 дополнительных практических проверки API. |
| Computer Science | 5 курсов, 34 главы: 29 прежних и 5 итоговых практикумов; 69 вопросов выбора, 34 проверяемых коротких задания, 34 открытых кейса. |
| ЕГЭ и ОГЭ | 22 маршрута, 129 уникальных авторских тематических уроков (221 позиция с повторным использованием общей базы), 387 уникальных заданий и 663 позиции с повтором базы. Прежние 67 подборок, ID и история попыток сохранены. |
| Английский | 7 ступеней A0–C2: 50 уроков (+14), 271 оценочное упражнение (+113), 56 грамматических разделов, 21 текст, 53 вопроса чтения, 21 письменное задание и 17 диалогов. 8 519 словарных карточек; 3 722 некорректные механические подстановки исключены из упражнений. См. ENGLISH_CURRICULUM.md. |
| Немецкий, испанский, французский, китайский | 24 ступени: 72 урока, 267 упражнений, 80 правил, 29 текстов, 29 письменных заданий, 29 диалогов, 44 входных вопроса, 498 словарных карточек. См. WORLD_LANGUAGE_CURRICULUM.md. |
| Помощник | 8 учебных маршрутов, 32 урока с примерами, 32 самостоятельные задачи, 32 формирующие проверки, 8 итоговых кейсов, 24 критерия; 60 вопросов собеседований в 6 отраслях. |
| Сприки | 5 встроенных курсов (математика 27, логика 10, финансовая грамотность 8, научная и общая грамотность 6, стратегия игр 6). 57 уроков, 114 проверяемых вопросов, 57 решённых примеров и 57 задач на самостоятельный перенос. |

## Первичные методические и предметные ориентиры

- [IES What Works Clearinghouse: организация самостоятельного обучения](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) — распределённое повторение, чередование разобранных примеров и самостоятельных задач, извлечение из памяти и объяснения.
- [OpenStax Prealgebra](https://openstax.org/books/prealgebra-2e/pages/preface), [Algebra and Trigonometry](https://openstax.org/books/algebra-and-trigonometry-2e/pages/preface), [Calculus Volume 1](https://openstax.org/books/calculus-volume-1/pages/preface), [Contemporary Mathematics: Logic](https://openstax.org/books/contemporary-mathematics/pages/2-introduction) — последовательность от арифметики и абстракций к математическому анализу и рассуждению.
- [CFPB финансовое образование](https://www.consumerfinance.gov/consumer-tools/educator-tools/youth-financial-education/teach/activities/) и [Your Money, Your Goals](https://www.consumerfinance.gov/consumer-tools/educator-tools/your-money-your-goals/toolkit/) — практические ситуации, составление бюджетов, сравнение расходов и финансовые решения. Учебные расчёты нейтральны по юрисдикции и не являются индивидуальной финансовой рекомендацией.
- [FIDE Laws of Chess](https://handbook.fide.com/chapter/e012023) — проверка базовых правил шахмат и различий между матом/патом.
- [Harvard CS50P](https://cs50.harvard.edu/python/), [Python Tutorial](https://docs.python.org/3/tutorial/), [PostgreSQL Tutorial](https://www.postgresql.org/docs/current/tutorial.html), [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html), [Go Tour](https://go.dev/tour/), [The Rust Book](https://doc.rust-lang.org/book/), [dev.java Learn](https://dev.java/learn/), [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — тематическая последовательность, механизмы языка, контракты и проверяемые задачи.
- [MIT 6.006](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/syllabus/) — инварианты, оценка и аргументация алгоритмов; [MIT 6.031](https://web.mit.edu/6.031/www/sp20/classes/19-programming-with-adts/) — контракт и тест; [MIT 6.5840](https://pdos.csail.mit.edu/6.824/) — архитектурные кейсы; [Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs) — применимость паттернов; [Google SRE Workbook](https://sre.google/workbook/implementing-slos/) — наблюдаемая надёжность.
- [CEFR Council of Europe](https://www.coe.int/en/web/common-european-framework-reference-languages/mediation), [British Council: чтение](https://learnenglish.britishcouncil.org/free-resources/reading), [British Council: письмо](https://learnenglish.britishcouncil.org/free-resources/writing), [Cambridge English C1: контроль письма](https://www.cambridgeenglish.org/images/286979-improve-your-english-checklist-c1.pdf) — речевые действия, посредничество, жанры и рубрики самопроверки.
- [Goethe-Institut](https://www.goethe.de/prj/dfd/de/home.cfm), [Instituto Cervantes](https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/plan.htm), [France Éducation international](https://www.france-education-international.fr/diplome/delf-tout-public/niveau-a1), [Chinese Testing International](https://www.chinesetest.cn/HSK?lang=en) — коммуникативные ситуации, чтение, письмо, слух, речь и последовательность форм. Подробнее в WORLD_LANGUAGE_CURRICULUM.md.
- [ФИПИ ЕГЭ](https://fipi.ru/ege/demoversii-specifikacii-kodifikatory), [ФИПИ ОГЭ](https://fipi.ru/oge/demoversii-specifikacii-kodifikatory), [навигатор ЕГЭ](https://fipi.ru/navigator-podgotovki/navigator-ege), [навигатор ОГЭ](https://fipi.ru/navigator-podgotovki/navigator-oge) — документы на 2027 год, отдельно от авторских упражнений. Точное соответствие каждого урока всем пунктам кодификатора не заявлено.

В интерфейсе новых маршрутов доступны методические ссылки, критерии самопроверки и пояснение действительных ограничений. Прогресс старых уроков и попыток сохраняется; новые курсы используют собственные стабильные идентификаторы.

## Ограничения

- Автоматический зачёт не означает полную оценку коммуникативной или профессиональной компетенции. Проекты, сочинения и открытые ответы требуют самопроверки по рубрике или проверки преподавателем.
- Реальные микрофоны, системные голоса, внешние модели OCR/ASR и все среды выполнения кода не гарантируются локальной сборкой; интерфейс должен честно сообщать о недоступной проверке.
- Новые учебные показатели некоторых разделов сохраняются в браузере; облачную синхронизацию каждой отдельной модели прогресса не следует считать автоматически реализованной.
- Авторские программы охватывают заявленные уровни и темы продукта, но не заменяют многолетние программы и официальные квалификационные форматы.
