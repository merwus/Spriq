import { SOURCE_READINGS, SOURCE_WRITINGS } from '../englishSourceWorkshops.ts';
import { SCENARIO_DIALOGUES, SCENARIO_READINGS, SCENARIO_WRITINGS } from '../englishScenarios.ts';
import type { CefrLevel, EnglishGrammarRule, EnglishLesson } from '../englishTypes';
import type { WorldDialogue, WorldReadingPassage, WorldWritingPrompt } from './types';

// Core reference material and practice labs. The scenario collections add one connected case per level.

export const ENGLISH_EXTRA_GRAMMAR: Record<CefrLevel, EnglishGrammarRule[]> = {
  A0: [
    {
      title: 'Артикли a / an и указательные this / that / these / those',
      formula: 'a + согласный звук | an + гласный звук | this/these (рядом)',
      explanation: 'Выбор a/an зависит от первого ЗВУКА, а не буквы: an hour (читается /ˈaʊə/), a university (/ˌjuːnɪ…/).',
      examples: [
        { en: 'She waited an hour for a university bus.', ru: 'Она прождала час университетский автобус.' },
        { en: 'These keys are mine, those are yours.', ru: 'Эти ключи мои, а те — твои.' },
      ],
      commonMistake: { wrong: 'a hour', right: 'an hour', why: 'Буква h не произносится — слово начинается с гласного звука.' },
    },
    {
      title: 'Личные местоимения и притяжательные формы (my / mine)',
      formula: 'my book vs This book is mine',
      explanation: 'Перед существительным ставится притяжательное определение (my, your, his, her, our, their), а самостоятельно — абсолютная форма (mine, yours, hers, ours, theirs).',
      examples: [
        { en: 'That is our office, not theirs.', ru: 'Это наш офис, а не их.' },
      ],
      commonMistake: { wrong: 'It is my.', right: 'It is mine.', why: 'Без существительного после местоимения нужна форма mine.' },
    },
    {
      title: 'Оборот there is / there are для описания пространства',
      formula: 'There is + ед. ч. / неисч. | There are + мн. ч.',
      explanation: 'Используется, когда мы впервые сообщаем, что где-то что-то находится. Русский перевод часто начинается с обстоятельства места.',
      examples: [
        { en: 'There are two cafés near the station.', ru: 'Возле вокзала есть два кафе.' },
        { en: 'Is there any milk in the fridge?', ru: 'В холодильнике есть молоко?' },
      ],
    },
    {
      title: 'Числительные, время и даты (half past / quarter to)',
      formula: 'at 7:30 | on Monday | in May',
      explanation: 'Точное время → at, дни и даты → on, месяцы, годы и времена года → in.',
      examples: [
        { en: 'Our call is on Friday at quarter past ten.', ru: 'Наш звонок в пятницу в 10:15.' },
      ],
    },
  ],
  A1: [
    {
      title: 'Исчисляемые и неисчисляемые: much / many / a lot of',
      formula: 'many + исчисл. мн. ч. | much + неисчисл. | a lot of + оба',
      explanation: 'Information, advice, news, furniture, luggage, money в английском неисчисляемые — не добавляйте -s и не ставьте a/an.',
      examples: [
        { en: 'How much time do we have? Not many minutes.', ru: 'Сколько у нас времени? Не так много минут.' },
      ],
      commonMistake: { wrong: 'useful advices', right: 'useful advice / a piece of advice', why: 'advice — неисчисляемое существительное.' },
    },
    {
      title: 'Present Continuous vs Present Simple',
      formula: 'am/is/are + V-ing (сейчас) vs V(s) (регулярно)',
      explanation: 'Глаголы состояния (know, believe, want, like, understand, belong) обычно не ставятся в Continuous.',
      examples: [
        { en: 'I usually walk to work, but today I am taking a taxi.', ru: 'Обычно я хожу пешком, но сегодня еду на такси.' },
      ],
      commonMistake: { wrong: 'I am knowing him.', right: 'I know him.', why: 'know — глагол состояния.' },
    },
    {
      title: 'Модальные can / could / must / have to / should',
      formula: 'Modal + V1 (без to и без -s)',
      explanation: 'mustn’t означает строгий запрет, а don’t have to — отсутствие необходимости («не обязательно»).',
      examples: [
        { en: 'You don’t have to print the ticket.', ru: 'Тебе не обязательно распечатывать билет.' },
      ],
    },
    {
      title: 'Неправильные глаголы базового ядра (Top 30)',
      formula: 'go–went–gone | take–took–taken | write–wrote–written',
      explanation: 'В Past Simple (утверждение) нужна 2-я форма, в вопросах и отрицаниях после did/didn’t — снова базовая форма V1.',
      examples: [
        { en: 'I saw her yesterday, but I didn’t speak to her.', ru: 'Я видел её вчера, но не поговорил с ней.' },
      ],
    },
  ],
  A2: [
    {
      title: 'Future forms: will vs going to vs Present Continuous',
      formula: 'spontaneous → will | plan → going to | fixed slot → V-ing',
      explanation: 'Спонтанное решение в момент речи → will; намерение заранее → going to; согласованная встреча/билет → Present Continuous.',
      examples: [
        { en: 'We are flying to Madrid on Monday.', ru: 'Мы вылетаем в Мадрид в понедельник (билеты куплены).' },
      ],
    },
    {
      title: 'Степени сравнения прилагательных и as…as',
      formula: 'tall → taller → the tallest | interesting → more / the most',
      explanation: 'Осторожно с исключениями: good–better–best, bad–worse–worst, far–farther/further–farthest/furthest.',
      examples: [
        { en: 'The train is almost as fast as the plane for short trips.', ru: 'На коротких маршрутах поезд почти такой же быстрый, как самолёт.' },
      ],
    },
    {
      title: 'Present Perfect vs Past Simple',
      formula: 'have/has + V3 (связь с настоящим) vs V2 (закрытое прошлое)',
      explanation: 'Если указано конкретное время в прошлом (yesterday, in 2021, last week, ago) — только Past Simple!',
      examples: [
        { en: 'I have lost my key! (не могу открыть сейчас) vs I lost my key yesterday.', ru: 'Результат сейчас vs факт вчера.' },
      ],
      commonMistake: { wrong: 'I have seen him yesterday.', right: 'I saw him yesterday.', why: 'yesterday фиксирует завершённый момент в прошлом.' },
    },
    {
      title: 'Инфинитив цели (to + V) и герундий после предлогов',
      formula: 'in order to + V1 | good at / interested in / thank for + V-ing',
      explanation: 'После любого предлога (кроме частицы to в инфинитиве) глагол всегда получает окончание -ing.',
      examples: [
        { en: 'She is good at explaining complex ideas simply.', ru: 'Она хорошо умеет объяснять сложные идеи просто.' },
      ],
    },
  ],
  B1: [
    {
      title: 'Пассивный залог во всех базовых временах',
      formula: 'be (в нужном времени) + V3 (+ by agent)',
      explanation: 'Пассив фокусирует внимание на действии или объекте, когда исполнитель неизвестен, очевиден или неважен.',
      examples: [
        { en: 'The release has been delayed until Friday.', ru: 'Релиз перенесён на пятницу.' },
      ],
    },
    {
      title: 'Косвенная речь и согласование времён',
      formula: 'said (that) + шаг назад во времени | asked if/wh-',
      explanation: 'В косвенных вопросах порядок слов всегда прямой (как в утверждении): She asked where I lived.',
      examples: [
        { en: 'He told me he would send the report the next day.', ru: 'Он сказал мне, что отправит отчёт на следующий день.' },
      ],
      commonMistake: { wrong: 'She asked where do I live.', right: 'She asked where I lived.', why: 'В косвенном вопросе не ставится вспомогательный do/does.' },
    },
    {
      title: 'Герундий vs инфинитив (remember / stop / try / forget)',
      formula: 'stop smoking (бросить) vs stop to smoke (остановиться, чтобы)',
      explanation: 'У ряда глаголов выбор формы меняет смысл фразы на противоположный.',
      examples: [
        { en: 'I remember locking the door (помню сам факт) vs Remember to lock the door (не забудь).', ru: 'Разница между памятью о прошлом и задачей.' },
      ],
    },
    {
      title: 'Относительные придаточные (Defining vs Non-defining)',
      formula: 'who / which / that / whose (без that после запятой!)',
      explanation: 'Неопределяющее придаточное выделяется запятыми и НЕ допускает замены which на that.',
      examples: [
        { en: 'My laptop, which I bought in 2024, still runs smoothly.', ru: 'Мой ноутбук, который я купил в 2024, всё ещё работает отлично.' },
      ],
    },
  ],
  B2: [
    {
      title: '3rd и Mixed Conditionals (сожаления и смешанные условия)',
      formula: 'If + Past Perfect, would have + V3 | If + Past Perfect, would + V1 (сейчас)',
      explanation: 'Mixed Conditional связывает нереальное условие в прошлом с последствием в настоящем.',
      examples: [
        { en: 'If we had backed up the database, we wouldn’t be rebuilding it now.', ru: 'Если бы мы сделали бэкап, мы бы не восстанавливали базу сейчас.' },
      ],
    },
    {
      title: 'Модальная дедукция в настоящем и прошлом',
      formula: 'must / might / can’t + V1 (сейчас) или + have + V3 (прошлое)',
      explanation: 'Для отрицательного уверенного вывода о прошлом используется can’t have + V3, а НЕ mustn’t have!',
      examples: [
        { en: 'They can’t have missed the call — they were online.', ru: 'Не может быть, чтобы они пропустили звонок — они были в сети.' },
      ],
    },
    {
      title: 'Каузатив: have / get something done',
      formula: 'have + object + V3 (поручить услугу специалисту)',
      explanation: 'Конструкция подчёркивает, что действие выполнил другой человек по нашему заказу.',
      examples: [
        { en: 'We had our contract reviewed by a lawyer.', ru: 'Мы отдали договор на проверку юристу.' },
      ],
    },
    {
      title: 'Фразовые глаголы делового и академического регистра',
      formula: 'carry out / rule out / bring up / put off / come across',
      explanation: 'Для живой речи B2 естественны фразовые глаголы; в официальном отчёте часто предпочитают латинские синонимы (conduct, eliminate, postpone).',
      examples: [
        { en: 'We cannot rule out a hardware fault yet.', ru: 'Мы пока не можем исключить аппаратный сбой.' },
      ],
    },
  ],
  C1: [
    {
      title: 'Participle Clauses для плотного и точного стиля',
      formula: 'Having finished…, … | Exhausted by…, …',
      explanation: 'Причастные обороты заменяют громоздкие придаточные причины, времени и условия в эссе и аналитических отчётах.',
      examples: [
        { en: 'Having reviewed both drafts, the board approved the revised timeline.', ru: 'Рассмотрев оба варианта, правление утвердило новый график.' },
      ],
    },
    {
      title: 'Cleft Sentences (расщеплённые предложения для эмфазы)',
      formula: 'It was X that… | What matters most is…',
      explanation: 'Позволяет сместить логическое ударение в нужное место без повышения интонации — приём ораторской и деловой прозы.',
      examples: [
        { en: 'What truly distinguished the proposal was its clarity.', ru: 'Что действительно выделяло предложение, так это его ясность.' },
      ],
    },
    {
      title: 'Хеджирование (hedging) в академическом и экспертном письме',
      formula: 'arguably / tends to / appears to / to some extent',
      explanation: 'Вместо категоричного “This proves…” на уровне C1 формулируют выверенно: “The evidence strongly suggests…”.',
      examples: [
        { en: 'This approach appears to reduce latency under sustained load.', ru: 'Этот подход, по-видимому, снижает задержку под устойчивой нагрузкой.' },
      ],
    },
    {
      title: 'Сложные союзы уступки и следствия',
      formula: 'albeit / notwithstanding / insofar as / hence / whereby',
      explanation: 'Разграничивает точную логику аргумента в переговорах, публикациях и юридических документах.',
      examples: [
        { en: 'The rollout succeeded, albeit with minor regional delays.', ru: 'Запуск прошёл успешно, хотя и с небольшими задержками в регионах.' },
      ],
    },
  ],
  C2: [
    {
      title: 'Фронтинг и риторическая инверсия без отрицательных наречий',
      formula: 'So compelling was the evidence that… | Little did we realize…',
      explanation: 'Даёт выразительный ритм и литературный контраст при сохранении полной грамматической точности.',
      examples: [
        { en: 'So subtle was the flaw that it eluded three separate audits.', ru: 'Дефект был настолько тонким, что ускользнул от трёх проверок.' },
      ],
    },
    {
      title: 'Номинализация и управление плотностью текста',
      formula: 'verb-driven (живо) vs nominalized (строго/академически)',
      explanation: 'На уровне C2 важно осознанно выбирать баланс: слишком много существительных делает текст канцелярским, а уместная номинализация создаёт точную терминологию.',
      examples: [
        { en: 'The subsequent deterioration in liquidity prompted swift intervention.', ru: 'Последующее ухудшение ликвидности потребовало быстрого вмешательства.' },
      ],
    },
    {
      title: 'Тонкие различия синонимов и коллокаций (register & nuance)',
      formula: 'tacit approval | vested interest | unmitigated disaster',
      explanation: 'Точность C2 рождается из устойчивой сочетаемости (collocation), а не из редких слов, вставленных не к месту.',
      examples: [
        { en: 'Her remark drew a sharp yet measured rebuttal.', ru: 'Её замечание вызвало резкое, но выверенное опровержение.' },
      ],
    },
    {
      title: 'Ирония, эвфемизмы и британская сдержанность (understatement)',
      formula: '“Not entirely ideal” = серьёзная проблема',
      explanation: 'Понимание небуквального смысла критично для живых переговоров, прессы и художественной литературы.',
      examples: [
        { en: 'Calling the outage “a slight hiccup” struck everyone as dry understatement.', ru: 'Назвать сбой «лёгкой заминкой» все восприняли как сухую иронию.' },
      ],
    },
  ],
};

export const ENGLISH_READINGS: WorldReadingPassage[] = [
  ...SCENARIO_READINGS,
  ...SOURCE_READINGS,
  {
    id: 'en_rd_a0',
    level: 'A0',
    title: 'My Morning Routine',
    genre: 'Повседневная история',
    text: 'Hello! My name is Tom. I wake up at seven o’clock every morning. I drink a cup of warm tea and eat toast with jam. At eight o’clock I walk to the bus stop. My office is not far, so the trip takes twenty minutes.',
    translationRu: 'Привет! Меня зовут Том. Я просыпаюсь в семь утра каждый день. Пью чашку тёплого чая и ем тост с джемом. В восемь я иду к остановке. Офис недалеко, поездка занимает двадцать минут.',
    glossary: [
      { term: 'wake up', ru: 'просыпаться' },
      { term: 'warm tea', ru: 'тёплый чай' },
      { term: 'bus stop', ru: 'автобусная остановка' },
    ],
    questions: [
      { prompt: 'When does Tom wake up?', options: ['At six', 'At seven', 'At eight', 'At nine'], correctIndex: 1, explanation: 'В тексте: “I wake up at seven o’clock”.' },
      { prompt: 'How long is his trip to the office?', options: ['10 minutes', '20 minutes', '30 minutes', '1 hour'], correctIndex: 1, explanation: '“…the trip takes twenty minutes.”' },
    ],
  },
  {
    id: 'en_rd_a1',
    level: 'A1',
    title: 'A Weekend Market Visit',
    genre: 'Короткий рассказ',
    text: 'Every Saturday Anna visits the small farmers market near the river. She usually buys fresh apples, bread, and local honey. Today it is sunny, so many families are sitting outside with coffee and listening to live guitar music.',
    translationRu: 'Каждую субботу Анна ходит на небольшой фермерский рынок у реки. Обычно она покупает свежие яблоки, хлеб и местный мёд. Сегодня солнечно, поэтому многие семьи сидят на улице с кофе и слушают живую гитару.',
    glossary: [
      { term: 'farmers market', ru: 'фермерский рынок' },
      { term: 'local honey', ru: 'местный мёд' },
      { term: 'live music', ru: 'живая музыка' },
    ],
    questions: [
      { prompt: 'When does Anna go to the market?', options: ['Every Monday', 'Every Saturday', 'Every Sunday evening', 'Once a month'], correctIndex: 1, explanation: '“Every Saturday Anna visits…”' },
      { prompt: 'Why are families sitting outside today?', options: ['It is raining', 'It is sunny', 'The café is closed', 'It is late'], correctIndex: 1, explanation: '“Today it is sunny, so many families are sitting outside…”' },
    ],
  },
  {
    id: 'en_rd_a2',
    level: 'A2',
    title: 'Changing Travel Plans',
    genre: 'Сообщение от друга',
    text: 'Hi Maria, our train from Lyon has been delayed by forty minutes because of heavy wind. We are going to miss the first bus to the hotel, so I have already booked a taxi for five o’clock. Please don’t wait for us at the station—meet us in the lobby!',
    translationRu: 'Привет, Мария, наш поезд из Лиона задержали на сорок минут из-за сильного ветра. Мы опоздаем на первый автобус до отеля, поэтому я уже заказал такси на пять. Пожалуйста, не жди нас на вокзале — встретимся в холле!',
    glossary: [
      { term: 'has been delayed', ru: 'задержан' },
      { term: 'miss the bus', ru: 'опоздать на автобус' },
      { term: 'lobby', ru: 'холл / вестибюль' },
    ],
    questions: [
      { prompt: 'Why was the train delayed?', options: ['No tickets', 'Heavy wind', 'Wrong platform', 'Late taxi'], correctIndex: 1, explanation: '“…delayed by forty minutes because of heavy wind.”' },
      { prompt: 'Where should Maria wait?', options: ['At the station', 'On the bus', 'In the hotel lobby', 'At the café'], correctIndex: 2, explanation: '“…meet us in the lobby!”' },
    ],
  },
  {
    id: 'en_rd_b1',
    level: 'B1',
    title: 'Why Small Daily Habits Beat Crash Cramming',
    genre: 'Запись в учебном дневнике',
    text: 'Last month I copied a long word list the night before a test. By Friday I could recognise the words, but I struggled to use them in a message. This week I worked for twenty minutes on three different days. I shut my notebook, wrote a message from memory, and checked the expressions I had forgotten. Short, spaced sessions suit me better than one long evening.',
    translationRu: 'В прошлом месяце я переписал большой список слов накануне теста. К пятнице я узнавал слова, но мне было трудно использовать их в сообщении. На этой неделе я занимался по двадцать минут в три разных дня. Я закрывал тетрадь, писал сообщение по памяти и проверял забытые выражения. Несколько коротких занятий с перерывами подходят мне лучше, чем одно долгое.',
    glossary: [
      { term: 'recognise', ru: 'узнавать' },
      { term: 'from memory', ru: 'по памяти' },
      { term: 'spaced sessions', ru: 'занятия с интервалами' },
    ],
    questions: [
      { prompt: 'What was hard for the writer on Friday?', options: ['Finding the notebook', 'Using the words in a message', 'Recognising any of the words', 'Copying the list'], correctIndex: 1, explanation: 'Узнавание сохранилось, но самостоятельное использование вызвало трудность.' },
      { prompt: 'What did the writer try the following week?', options: ['Skipping tests', 'Five hours once a month', '20 minutes of spaced active review', 'Reading silently only'], correctIndex: 2, explanation: 'Автор распределил занятия по двадцать минут на три дня и проверял себя после письма по памяти.' },
    ],
  },
  {
    id: 'en_rd_b2',
    level: 'B2',
    title: 'Hybrid Work and the Quiet Shift in Team Communication',
    genre: 'Деловая статья',
    text: 'When teams operate across offices and home desks, informal hallway updates vanish. Organizations that thrive in hybrid settings replace ad-hoc interruptions with concise written briefs, clear decision logs, and deliberate synchronous sessions reserved strictly for debate and creative alignment.',
    translationRu: 'Когда команды работают между офисом и домом, исчезают неформальные новости «в коридоре». Организации, успешные в гибриде, заменяют случайные прерывания краткими письменными сводками, журналами решений и продуманными созвонами строго для дискуссий и выравнивания идей.',
    glossary: [
      { term: 'ad-hoc interruptions', ru: 'спонтанные прерывания' },
      { term: 'decision log', ru: 'журнал решений' },
      { term: 'alignment', ru: 'согласованность / выравнивание' },
    ],
    questions: [
      { prompt: 'What should synchronous meetings mainly be used for?', options: ['Reading emails aloud', 'Debate and creative alignment', 'Replacing all docs', 'Status roll calls'], correctIndex: 1, explanation: '“…reserved strictly for debate and creative alignment.”' },
    ],
  },
  {
    id: 'en_rd_c1',
    level: 'C1',
    title: 'The Paradox of Frictionless Software',
    genre: 'Эссе',
    text: 'Interfaces engineered to eliminate every ounce of friction undeniably accelerate routine transactions. Yet friction is not uniformly detrimental: deliberate confirmation steps curb irreversible errors, while modest effort during study—what psychologists call “desirable difficulty”—deepens durable comprehension.',
    translationRu: 'Интерфейсы, устраняющие малейшее трение, бесспорно ускоряют рутинные операции. Однако трение не всегда вредно: осознанные шаги подтверждения снижают необратимые ошибки, а умеренное усилие в учёбе — «желаемая трудность» — углубляет прочное понимание.',
    glossary: [
      { term: 'detrimental', ru: 'вредный / пагубный' },
      { term: 'irreversible', ru: 'необратимый' },
      { term: 'desirable difficulty', ru: 'желаемая трудность' },
    ],
    questions: [
      { prompt: 'Why is some friction valuable in learning?', options: ['It wastes time', 'It deepens durable comprehension', 'It removes feedback', 'It speeds guessing'], correctIndex: 1, explanation: 'Умеренное усилие формирует более устойчивое понимание.' },
    ],
  },
  {
    id: 'en_rd_c2',
    level: 'C2',
    title: 'Precision, Cadence, and Restraint in Prose',
    genre: 'Литературная колонка',
    text: 'Novice writers often equate eloquence with ornament, piling polysyllabic adjectives upon hesitant verbs. Accomplished stylists reverse the ratio: much as a skilled editor prunes redundancy, they let lean syntax and exact collocation carry nuance—confident that understatement lingers far longer than hyperbole.',
    translationRu: 'Начинающие авторы часто приравнивают красноречие к украшательству, нагромождая длинные прилагательные поверх робких глаголов. Мастера меняют пропорцию: как опытный редактор убирает лишнее, они доверяют нюанс точному синтаксису и сочетаемости, зная, что сдержанность звучит в памяти дольше преувеличения.',
    glossary: [
      { term: 'eloquence', ru: 'красноречие' },
      { term: 'prunes redundancy', ru: 'отсекает избыточность' },
      { term: 'understatement', ru: 'сдержанное недоговаривание' },
    ],
    questions: [
      { prompt: 'What do accomplished stylists rely on to convey nuance?', options: ['Heavy ornament', 'Hyperbole', 'Lean syntax and exact collocation', 'Passive clichés'], correctIndex: 2, explanation: '“…let lean syntax and exact collocation carry nuance…”' },
    ],
  },
];

export const ENGLISH_WRITINGS: WorldWritingPrompt[] = [
  ...SCENARIO_WRITINGS,
  ...SOURCE_WRITINGS,
{
  "id": "en_wr_library_note_a1",
  "level": "A1",
  "title": "Объявление о найденной книге",
  "scenario": "Вы нашли чужую книгу в клубе. Напишите объявление, назовите цвет обложки и место, где её можно забрать. В конце спросите, чья она.",
  "minWords": 16,
  "targetKeywords": [
    "book",
    "at",
    "is it"
  ],
  "rubricChecklist": [
    "Владелец узнает предмет по цвету",
    "Названо место выдачи",
    "Есть вопрос владельцу"
  ],
  "modelAnswer": "Hello! I have a blue book from the club. It is at the front desk now. Is it yours?",
  "modelTranslationRu": "Привет! У меня синяя книга из клуба. Теперь она на стойке у входа. Она твоя?"
},
{
  "id": "en_wr_gallery_c2",
  "level": "C2",
  "title": "Две этикетки к одному экспонату",
  "scenario": "Исходные данные: на снимке виден пустой зал и один стул; дата неизвестна. Семейный альбом называет зал театром, музейный каталог этого не подтверждает. Напишите подпись для посетителя и примечание для каталога. Не превращайте отсутствие подтверждения в опровержение.",
  "minWords": 90,
  "targetKeywords": [
    "album",
    "catalogue",
    "does not"
  ],
  "rubricChecklist": [
    "Посетитель понимает, что действительно видно",
    "Обе версии атрибутированы, неопределённость сохранена",
    "Каталожное примечание точнее и суше публичной подписи"
  ],
  "modelAnswer": "For visitors: A single chair stands in an otherwise empty hall. A family album calls the building a theatre; the surviving photograph gives us no date and no reliable way of confirming that description. The chair may invite us to imagine an audience, but none is visible. Catalogue note: Undated interior, location unconfirmed. The identification as a theatre derives from a caption in the family album, not from an inscription on the print. The existing museum catalogue does not independently establish the building’s function. Its silence should not be read as evidence that the identification is wrong.",
  "modelTranslationRu": "Посетителю: в пустом зале стоит единственный стул. Семейный альбом называет здание театром; из снимка нельзя установить ни дату, ни достоверность этого описания. Стул располагает представить зрителей, но их не видно. Для каталога: недатированный интерьер, место не подтверждено. Указание на театр взято из подписи в семейном альбоме, а не с отпечатка. Имеющийся каталог музея независимо не подтверждает назначение здания. Его молчание не опровергает атрибуцию."
},
  {
    id: 'en_wr_a0',
    level: 'A0',
    title: 'Расскажите о себе (4–5 предложений)',
    scenario: 'Представьтесь новому коллеге: имя, город, чем занимаетесь и что любите делать вечером.',
    minWords: 20,
    targetKeywords: ['my name is', 'i live', 'i like'],
    rubricChecklist: ['Указано имя и город', 'Есть глагол to be в правильной форме', 'Использован Present Simple'],
    modelAnswer: 'Hello! My name is Alex. I live in Kazan and I am a student. In the evening I like reading books and listening to music.',
    modelTranslationRu: 'Привет! Меня зовут Алекс. Я живу в Казани, я студент. Вечером я люблю читать книги и слушать музыку.',
  },
  {
    id: 'en_wr_a2',
    level: 'A2',
    title: 'Сообщение об опоздании',
    scenario: 'Напишите другу короткое сообщение: извинитесь, объясните причину задержки и предложите новое время встречи.',
    minWords: 28,
    targetKeywords: ['sorry', 'because', 'meet'],
    rubricChecklist: ['Есть вежливое извинение', 'Названа причина через because', 'Предложен конкретный план встречи'],
    modelAnswer: 'Hi Nina, I am really sorry I am late! The bus stopped because of heavy traffic. Can we meet at the café at 18:30 instead? I will buy your coffee.',
    modelTranslationRu: 'Привет, Нина, извини, что опаздываю! Автобус встал из-за пробок. Можем встретиться в кафе в 18:30? Я угощу тебя кофе.',
  },
  {
    id: 'en_wr_b1',
    level: 'B1',
    title: 'Отзыв о курсе или книге',
    scenario: 'Опишите, что вам понравилось, какой совет вы бы дали новичкам и почему порекомендуете материал.',
    minWords: 40,
    targetKeywords: ['although', 'recommend', 'useful'],
    rubricChecklist: ['Использована связка контраста (although / however)', 'Приведён конкретный пример пользы', 'Сделан чёткий вывод'],
    modelAnswer: 'Although the first two chapters felt challenging, this guide turned out to be extremely useful. The short daily exercises helped me remember new expressions effortlessly. I would definitely recommend it to anyone preparing for an international exam. Try the short review at the end of each chapter before moving on.',
    modelTranslationRu: 'Хотя первые две главы показались сложными, пособие оказалось крайне полезным. Короткие ежедневные упражнения помогли без труда запоминать выражения. Определённо рекомендую его всем, кто готовится к экзамену. Перед переходом к следующей главе попробуйте короткое повторение в конце каждой.',
  },
  {
    id: 'en_wr_b2',
    level: 'B2',
    title: 'Аргументация гибридного графика',
    scenario: 'Подготовьте краткое деловое обоснование руководителю: 2 преимущества, 1 риск и способ его снизить.',
    minWords: 55,
    targetKeywords: ['however', 'therefore', 'productivity'],
    rubricChecklist: ['Указаны оба аргумента за', 'Честно обозначен риск', 'Предложена конкретная мера снижения риска'],
    modelAnswer: 'A hybrid schedule could improve productivity by giving writers longer periods of quiet work. It could also save travel time for colleagues who live outside the city. However, informal advice is harder to find when the team rarely meets. Therefore, I propose two shared office days, a written handover each Friday, and a review after six weeks to see whether new staff still get timely help.',
    modelTranslationRu: 'Гибридный график может улучшить продуктивность, обеспечив авторам периоды тихой работы, и сэкономить время тем, кто живёт за городом. Однако при редких встречах сложнее обратиться за неформальным советом. Поэтому предлагаю два общих дня в офисе, письменную передачу дел по пятницам и проверку через шесть недель: получают ли новые сотрудники помощь вовремя.',
  },
  {
    id: 'en_wr_c1',
    level: 'C1',
    title: 'Аналитический абзац с хеджированием',
    scenario: 'Оцените внедрение ИИ-ассистентов в образовании сдержанно и взвешенно, избегая абсолютных утверждений.',
    minWords: 60,
    targetKeywords: ['appears to', 'whereas', 'nevertheless'],
    rubricChecklist: ['Выдержан академический регистр', 'Использовано хеджирование', 'Противопоставлены две стороны вопроса'],
    modelAnswer: 'Automated feedback appears to shorten the wait between an attempt and a response. That may be helpful when a learner is testing a familiar pattern rather than asking whether an argument is sound. Whereas a ready-made answer can remove the need to think, a well-timed question can prompt a second attempt. Nevertheless, neither speed nor the number of attempts establishes that a learner can transfer the skill to a new task.',
    modelTranslationRu: 'Автоматическая обратная связь, по-видимому, сокращает ожидание между попыткой и ответом. Это может помогать при отработке знакомой модели, а не при оценке аргумента. Готовый ответ способен снять необходимость думать; своевременный вопрос может побудить попробовать ещё раз. Тем не менее ни скорость, ни число попыток не доказывают, что ученик перенесёт навык на новую задачу.',
  },
];

export const ENGLISH_EXTRA_DIALOGUES: WorldDialogue[] = [
  ...SCENARIO_DIALOGUES,
  {
    id: 'en_dlg_med',
    level: 'A2',
    title: 'У врача в поездке',
    situation: 'Описание симптомов, уточнение дозировки и страховка',
    keyPhrases: [
      { text: 'I have had a sore throat since yesterday', ru: 'У меня болит горло со вчерашнего дня' },
      { text: 'Twice a day after meals', ru: 'Два раза в день после еды' },
    ],
    lines: [
      { speaker: 'A', name: 'Doctor', text: 'What seems to be the trouble today?', ru: 'На что вы жалуетесь сегодня?' },
      { speaker: 'B', name: 'Leo', text: 'I have had a sore throat and a mild fever since yesterday evening.', ru: 'У меня болит горло и небольшая температура со вчерашнего вечера.' },
      { speaker: 'A', name: 'Doctor', text: 'Any allergies to medication?', ru: 'Есть аллергия на лекарства?' },
      { speaker: 'B', name: 'Leo', text: 'No, none at all. Could you also give me a receipt for insurance?', ru: 'Нет, никакой. Можете также дать чек для страховки?' },
    ],
  },
  {
    id: 'en_dlg_neg',
    level: 'B2',
    title: 'Переговоры о сроках проекта',
    situation: 'Вежливый перенос дедлайна с сохранением доверия клиента',
    keyPhrases: [
      { text: 'If we prioritize stability…', ru: 'Если мы поставим стабильность в приоритет…' },
      { text: 'Here is what we can commit to', ru: 'Вот что мы точно можем гарантировать' },
    ],
    lines: [
      { speaker: 'A', name: 'Client', text: 'Are we still on track to launch the full feature set on Friday?', ru: 'Мы всё ещё успеваем запустить весь функционал в пятницу?' },
      { speaker: 'B', name: 'Elena', text: 'If we prioritize stability, shipping the payment module on Friday and analytics on Tuesday is far safer.', ru: 'Если приоритет — стабильность, безопаснее выпустить оплату в пятницу, а аналитику во вторник.' },
      { speaker: 'A', name: 'Client', text: 'That sounds reasonable, provided the core checkout is thoroughly tested.', ru: 'Звучит разумно, при условии что основной чекаут тщательно протестирован.' },
    ],
  },
  {
    id: 'en_dlg_acad',
    level: 'C1',
    title: 'Дискуссия на семинаре',
    situation: 'Контраргумент в уважительном академическом стиле',
    keyPhrases: [
      { text: 'While I take your point…', ru: 'Хотя я понимаю ваш аргумент…' },
      { text: 'The data tells a more nuanced story', ru: 'Данные показывают более тонкую картину' },
    ],
    lines: [
      { speaker: 'A', name: 'Panelist', text: 'Surely remote exams solve logistical bottlenecks completely?', ru: 'Разве дистанционные экзамены не решают логистику полностью?' },
      { speaker: 'B', name: 'Daria', text: 'While I take your point regarding scale, the data tells a more nuanced story when it comes to equitable access.', ru: 'Понимаю ваш аргумент про масштаб, но данные показывают более сложную картину с точки зрения равного доступа.' },
    ],
  },
];

/** Дополнительные уроки с обязательным говорением (speak) — восполняет пробел 0 speak-упражнений! */
export const ENGLISH_SPEAKING_LESSONS: Array<{ cefr: CefrLevel; lesson: EnglishLesson }> = [
  {
    cefr: 'A0',
    lesson: {
      id: 'en_spk_a0',
      title: 'Живое произношение: знакомство',
      desc: 'Первые фразы вслух с проверкой микрофоном',
      xp: 30,
      exercises: [
        { id: 'es_a0_1', type: 'speak', skill: 'speaking', prompt: 'Произнесите приветствие вслух', phrase: 'Hello, nice to meet you!', transcription: '/həˈləʊ naɪs tuː miːt juː/', translationRu: 'Привет, приятно познакомиться!', explanation: 'Сделайте лёгкое ударение на nice и meet.' },
        { id: 'es_a0_2', type: 'speak', skill: 'speaking', prompt: 'Повторите вопрос', phrase: 'Where are you from?', transcription: '/weər ɑː juː frɒm/', translationRu: 'Откуда вы?', explanation: 'Интонация в специальном вопросе (с where) плавно опускается в конце.' },
        { id: 'es_a0_3', type: 'listen', skill: 'listening', prompt: 'Что вы услышали?', audioText: 'Could I have a glass of water, please?', options: ['Стакан воды, пожалуйста', 'Чашку чая, пожалуйста', 'Счёт, пожалуйста', 'Меню, пожалуйста'], correctIndex: 0, explanation: 'a glass of water — стакан воды.' },
      ],
    },
  },
  {
    cefr: 'A1',
    lesson: {
      id: 'en_spk_a1',
      title: 'Произношение: заказы и просьбы',
      desc: 'Вежливая интонация и ритм речи',
      xp: 35,
      exercises: [
        { id: 'es_a1_1', type: 'speak', skill: 'speaking', prompt: 'Произнесите вежливую просьбу', phrase: 'Excuse me, could you repeat that slowly?', transcription: '/ɪkˈskjuːz miː kʊd juː rɪˈpiːt ðæt ˈsləʊli/', translationRu: 'Извините, не могли бы вы повторить медленнее?', explanation: 'Связывайте could you как /kʊdʒuː/ для естественного темпа.' },
        { id: 'es_a1_2', type: 'speak', skill: 'speaking', prompt: 'Спросите дорогу', phrase: 'How long does it take to get there?', transcription: '/haʊ lɒŋ dʌz ɪt teɪk tuː ɡet ðeə/', translationRu: 'Сколько времени займёт дорога туда?', explanation: 'Ударение падает на long, take и there.' },
        { id: 'es_a1_3', type: 'fill_blank', skill: 'grammar', prompt: 'Вставьте нужный предлог времени', sentence: 'The train leaves ___ half past eight.', answer: 'at', translationRu: 'Поезд отправляется в половину девятого.', explanation: 'Точное время требует предлога at.' },
      ],
    },
  },
  {
    cefr: 'A2',
    lesson: {
      id: 'en_spk_a2',
      title: 'Речь и истории о прошлом',
      desc: 'Окончания -ed и плавное чтение',
      xp: 40,
      exercises: [
        { id: 'es_a2_1', type: 'speak', skill: 'speaking', prompt: 'Опишите вчерашний вечер', phrase: 'We decided to walk home after dinner.', transcription: '/wiː dɪˈsaɪdɪd tuː wɔːk həʊm ˈɑːftə ˈdɪnə/', translationRu: 'Мы решили пойти домой пешком после ужина.', explanation: 'В слове decided слышится /ɪd/, а l в walk не произносится.' },
        { id: 'es_a2_2', type: 'speak', skill: 'speaking', prompt: 'Повторите фразу с Present Perfect', phrase: 'I have already finished my homework.', transcription: '/aɪ hæv ɔːlˈredi ˈfɪnɪʃt maɪ ˈhəʊmwɜːk/', translationRu: 'Я уже закончил домашнее задание.', explanation: 'Окончание -ed в finished звучит глухо как /t/.' },
      ],
    },
  },
  {
    cefr: 'B1',
    lesson: {
      id: 'en_spk_b1',
      title: 'Уверенная речь: мнение и аргументы',
      desc: 'Произношение связок и логических пауз',
      xp: 45,
      exercises: [
        { id: 'es_b1_1', type: 'speak', skill: 'speaking', prompt: 'Выскажите взвешенное мнение', phrase: 'On the whole, I agree with your main point.', transcription: '/ɒn ðə həʊl aɪ əˈɡriː wɪð jɔː meɪn pɔɪnt/', translationRu: 'В целом я согласен с вашей главной мыслью.', explanation: 'Сделайте короткую паузу после On the whole.' },
        { id: 'es_b1_2', type: 'speak', skill: 'speaking', prompt: 'Сформулируйте условие', phrase: 'If I had more time, I would practice every morning.', transcription: '/ɪf aɪ hæd mɔː taɪm aɪ wʊd ˈpræktɪs ˈevri ˈmɔːnɪŋ/', translationRu: 'Если бы у меня было больше времени, я бы практиковался каждое утро.', explanation: 'Классический ритм 2nd Conditional.' },
      ],
    },
  },
  {
    cefr: 'B2',
    lesson: {
      id: 'en_spk_b2',
      title: 'Деловая речь и возражения',
      desc: 'Вежливая дипломатия и фразовое ударение',
      xp: 50,
      exercises: [
        { id: 'es_b2_1', type: 'speak', skill: 'speaking', prompt: 'Вежливо скорректируйте план', phrase: 'I see your point. However, we need reliable data first.', translationRu: 'Понимаю ваше опасение, однако сначала нам нужны надёжные данные.', explanation: 'Лёгкое усиление на reliable data смещает фокус на решение.' },
      ],
    },
  },
  {
    cefr: 'C1',
    lesson: {
      id: 'en_spk_c1',
      title: 'Интонация эмфазы и презентации',
      desc: 'Инверсия и расщеплённые конструкции вслух',
      xp: 55,
      exercises: [
        { id: 'es_c1_1', type: 'speak', skill: 'speaking', prompt: 'Произнесите расщеплённую фразу', phrase: 'What truly matters is consistent execution over time.', translationRu: 'Что действительно важно, так это последовательное исполнение со временем.', explanation: 'Выделите слово truly и сделайте микропаузу после matters.' },
      ],
    },
  },
  {
    cefr: 'C2',
    lesson: {
      id: 'en_spk_c2',
      title: 'Нюансы тона и риторическая пауза',
      desc: 'Убедительная и сдержанная речь высокого регистра',
      xp: 60,
      exercises: [
        { id: 'es_c2_1', type: 'speak', skill: 'speaking', prompt: 'Произнесите уступку C2', phrase: 'Much as I appreciate the ambition, the evidence remains inconclusive.', translationRu: 'Как бы я ни ценил амбициозность, доказательства остаются неубедительными.', explanation: 'Спокойный нисходящий тон подчёркивает объективность.' },
      ],
    },
  },
];
