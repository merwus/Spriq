# Учебные карты подготовки к вакансии

Обновление 2 января 2027 г. заменяет прежнюю схему из пяти этапов повторения интервью последовательным предметным обучением. 14 карт, 90 этапов: 73 базовых, 10 профильных и 7 продвинутых. Эти результаты относятся к учебной практике, а не гарантии трудоустройства.

## Как устроен путь

- База: знания → применение → проверяемый результат. На уровне роли навыки идут от исходных понятий и инструмента к самостоятельному артефакту.
- Дополнительная специализация: только при необходимости роли, указанной в вакансии или при самостоятельном осознанном выборе. На общей карте она видна как дополнительная. У каждого такого этапа есть явные триггеры навыка.
- Развёрнутый вопрос помогает проверить освоение, но не заменяет выполнение упражнения. Пользователь сохраняет собственную таблицу, SQL, код, прототип, модель или отчёт; вымышленное выполнение не считается доказательством.
- ID встроенных уроков, разделов CS, мастерских и курсов сверены со сгенерированным индексом. Если технология отсутствует в SPRIQ, практика прямо называется самостоятельной (например pandas/NumPy, scikit-learn, Power BI, React, Node, Spring Boot, FastAPI); внешние материалы открываются отдельно. Основы языка и соответствующий пет-проект остаются доступны через SPRIQ.
- Нативные упражнения Go/Rust/C++/Java требуют соответствующего локального компилятора или разрешённого изолированного рантайма. Сам факт наличия инструкции не свидетельствует, что проект пользователя уже собран.

## Путь аналитика данных

1. Таблицы/CSV, формулы, сводная, доли и ключи; проверенный табличный отчёт.
2. SQL: SELECT/WHERE/GROUP BY/CASE/NULL; запросы на контрольной базе.
3. SQL: JOIN/CTE/окна; аналитическая витрина с гарантией отсутствия размножённых строк.
4. Вероятность и статистика; описательные показатели, условная вероятность, выборка и ограничения вывода.
5. Python; скрипт импорта, очистки и агрегации, ошибки и тесты.
6. pandas/NumPy; самостоятельный воспроизводимый notebook, проверка данных, графики и сверка SQL.
7. Метрики и эксперимент; воронка, когорта, эффект, интервалы, мощность, проверка SRM.
8. Итоговый проект: аналитический отчёт, фильтры, обновление и рекомендация.
9. Дополнительно при требовании BI: Power Query, схема «звезда», DAX и проверяемые меры в Power BI (или аналог вакансии).
10. Дополнительно при требовании ML: baseline, классификация/регрессия, метрики, разбиение, предотвращение утечки, проверяемый notebook.

BI-инструмент не обязан быть Power BI для любой вакансии; ML не является обязательным для каждого аналитика данных.

## Проверенные источники

Проверка доступа выполнена через веб для официальных страниц (26 уникальных HTTPS URL). Формулировки и задания собственные.

- [Excel: PivotTable](https://support.microsoft.com/en-us/excel/get-started/create-a-pivottable-to-analyze-worksheet-data), [NIST/SEMATECH](https://www.itl.nist.gov/div898/handbook/), [Microsoft Research: SRM](https://www.microsoft.com/en-us/research/articles/diagnosing-sample-ratio-mismatch-in-a-b-testing/).
- [pandas](https://pandas.pydata.org/docs/getting_started/intro_tutorials/index.html), [NumPy](https://numpy.org/doc/stable/user/absolute_beginners.html), [Power BI](https://learn.microsoft.com/en-us/training/powerplatform/power-bi), [scikit-learn: типичные ошибки](https://scikit-learn.org/stable/common_pitfalls.html).
- [PostgreSQL](https://www.postgresql.org/docs/current/tutorial.html), [Python](https://docs.python.org/3/tutorial/), [TypeScript](https://www.typescriptlang.org/docs/handbook/intro.html), [Go](https://go.dev/doc/), [Rust](https://doc.rust-lang.org/book/), [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines), [Dev.java](https://dev.java/learn/).
- [MDN](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting), [React](https://react.dev/learn), [Node.js](https://nodejs.org/learn/getting-started/introduction-to-nodejs), [Spring](https://spring.io/guides/gs/rest-service/), [FastAPI](https://fastapi.tiangolo.com/tutorial/), [CMake](https://cmake.org/cmake/help/latest/guide/tutorial/index.html).
- [SEC: финансовая отчётность](https://www.sec.gov/about/reports-publications/beginners-guide-financial-statements), [Google Ads: конверсия](https://support.google.com/google-ads/answer/2684489), [Scrum Guide](https://scrumguides.org/scrum-guide.html), [WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/), [GOV.UK: usability testing](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing), [OPM: structured interviews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/).

## Техническая проверка

`node --test tests/interview-curriculum-data.test.mjs tests/interview-industry-expansion.test.mjs tests/interview-roadmap.test.mjs`: 13/13. Проверка 90 этапов, покрытия всех ролей, результатов практики, обязательности дополнительных технологий, каждого ID учебного материала независимо от лимита показываемых рекомендаций и последовательности аналитического пути. Проверены TypeScript и детерминированная сборка карты из описания вакансии. Реальный прогресс учащегося требует выполнения практики; перечисленные сторонние инженерные/аналитические проекты не были автоматически собраны и запущены за учащегося.
