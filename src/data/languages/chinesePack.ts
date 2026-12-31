import { withFieldwork } from './fieldwork.ts';
import { cases } from './zhFieldwork.ts';
import { WORLD_LANGS_META, type WorldLanguagePack } from './types.ts';

const meta = WORLD_LANGS_META.find((m) => m.id === 'zh')!;

export const CHINESE_PACK: WorldLanguagePack = withFieldwork({
  meta,
  vocabUrl: '/data/vocab/zh_vocab.json',
  units: [
    {
      id: 'zh_hsk1',
      level: 'HSK 1',
      title: 'Тоны, пиньинь и первые иероглифы',
      subtitle: '4 тона, местоимения, 是 (быть) и счётное слово 个',
      color: '#0f766e',
      softBg: 'rgba(15,118,110,0.10)',
      border: 'rgba(15,118,110,0.30)',
      grammarGuide: [
        {
          title: 'Четыре тона и нейтральный тон',
          formula: '1-й: mā (ровный) • 2-й: má (вверх) • 3-й: mǎ (вниз-вверх) • 4-й: mà (резко вниз)',
          explanation: 'Тон меняет смысл слова так же сильно, как буква в русском: 妈 mā (мама), 马 mǎ (лошадь).',
          examples: [{ target: '你好！', reading: 'nǐ hǎo!', ru: 'Привет!' }],
        },
        {
          title: 'Порядок слов SVO и связка 是 (shì)',
          formula: 'Subjekt + 是 + Nomen | 否定: 不是 (bú shì)',
          explanation: 'В китайском нет спряжений и падежей — грамматический смысл задают порядок слов и служебные частицы (吗, 不, 的, 了).',
          examples: [{ target: '我是学生。', reading: 'Wǒ shì xuésheng.', ru: 'Я студент.' }],
        },
      ],
      lessons: [
        {
          id: 'zh_1_l1',
          title: 'Приветствия и знакомство',
          desc: '你好, 谢谢, 是 и частица вопроса 吗',
          xp: 25,
          exercises: [
            { id: 'zh_1_1', type: 'match', prompt: 'Соедините иероглифы с переводом', pairs: [{ target: '你好', reading: 'nǐ hǎo', ru: 'Привет' }, { target: '谢谢', reading: 'xièxie', ru: 'Спасибо' }, { target: '不客气', reading: 'bú kèqi', ru: 'Пожалуйста (в ответ)' }, { target: '再见', reading: 'zàijiàn', ru: 'До свидания' }], explanation: 'Привыкайте узнавать форму иероглифа — переключатель «Пиньинь» можно скрывать для тренировки чтения!' },
            { id: 'zh_1_2', type: 'fill', prompt: 'Вставьте частицу общего вопроса', sentence: '你是老师___？', answer: '吗', accept: ['ma'], translationRu: 'Вы учитель?', explanation: 'Частица 吗 (ma) в конце превращает любое утверждение в вопрос.' },
            { id: 'zh_1_3', type: 'order', prompt: 'Соберите фразу «Я не китаец»', translationRu: 'Я не китаец.', tokens: ['我', '不', '是', '中国人'], explanation: 'Отрицание 不 ставится перед связкой 是 (bú shì).' },
            { id: 'zh_1_4', type: 'speak', prompt: 'Произнесите приветствие вслух', phrase: '你好，我叫安娜。', reading: 'Nǐ hǎo, wǒ jiào Ānnà.', translationRu: 'Привет, меня зовут Анна.', explanation: 'Следите за сменой тонов: два 3-х тона подряд читаются как 2-й + 3-й (ní hǎo).' },
          ],
        },
      ],
    },
    {
      id: 'zh_hsk2',
      level: 'HSK 2',
      title: 'Время, движение и счётные слова',
      subtitle: 'Числительные, 在 (находиться), счётные 本/杯/张',
      color: '#0284c7',
      softBg: 'rgba(2,132,199,0.10)',
      border: 'rgba(2,132,199,0.30)',
      grammarGuide: [
        {
          title: 'Счётные слова обязательны между числом и предметом',
          formula: 'Число + Счётное слово + Существительное',
          explanation: '一个人 (один человек), 一本书 (одна книга), 一杯茶 (чашка чая), 一张票 (один билет).',
          examples: [{ target: '我想买两本书。', reading: 'Wǒ xiǎng mǎi liǎng běn shū.', ru: 'Я хочу купить две книги.' }],
        },
      ],
      lessons: [
        {
          id: 'zh_2_l1',
          title: 'Время и покупки',
          desc: 'Порядок времени (от большого к малому) и счётные слова',
          xp: 30,
          exercises: [
            { id: 'zh_2_1', type: 'choice', prompt: 'Выберите счётное слово для книги (书)', targetText: '两 ___ 书', reading: 'liǎng ___ shū', options: ['个 (gè)', '本 (běn)', '杯 (bēi)', '张 (zhāng)'], correctIndex: 1, explanation: 'Для книг и журналов используется счётное слово 本 (běn).' },
            { id: 'zh_2_2', type: 'speak', prompt: 'Закажите чашку чая', phrase: '我要一杯热茶，谢谢。', reading: 'Wǒ yào yì bēi rè chá, xièxie.', translationRu: 'Мне одну чашку горячего чая, спасибо.', explanation: 'Для напитков — 杯 (bēi).' },
          ],
        },
      ],
    },
    {
      id: 'zh_hsk3',
      level: 'HSK 3',
      title: 'Завершённость 了 и сравнения 比',
      subtitle: 'Опыт 过, конструкция 因为…所以…',
      color: '#059669',
      softBg: 'rgba(5,150,105,0.10)',
      border: 'rgba(5,150,105,0.30)',
      grammarGuide: [
        {
          title: 'Сравнение с 比 (bǐ)',
          formula: 'A + 比 + B + Прилагательное (без 很!)',
          explanation: 'Сегодня холоднее, чем вчера: 今天比昨天冷。Никогда не добавляйте 很 после 比!',
          examples: [{ target: '北京比上海冷。', reading: 'Běijīng bǐ Shànghǎi lěng.', ru: 'В Пекине холоднее, чем в Шанхае.' }],
        },
      ],
      lessons: [
        {
          id: 'zh_3_l1',
          title: 'Сравнения и причины',
          desc: '比 и парные союзы 因为…所以…',
          xp: 35,
          exercises: [
            { id: 'zh_3_1', type: 'choice', prompt: 'Как сказать «Сегодня теплее, чем вчера»?', options: ['今天比昨天很热。', '今天比昨天热。', '今天热比昨天。'], correctIndex: 1, explanation: 'В конструкции A 比 B + adj. наречие степени 很 опускается.' },
          ],
        },
      ],
    },
    {
      id: 'zh_hsk4',
      level: 'HSK 4',
      title: 'Конструкция 把 и результативные глаголы',
      subtitle: '虽然…但是…, 不仅…而且…',
      color: '#7c3aed',
      softBg: 'rgba(124,58,237,0.10)',
      border: 'rgba(124,58,237,0.30)',
      grammarGuide: [
        {
          title: 'Парный союз уступки 虽然…但是…',
          formula: '虽然 + A, 但是 + B (в отличие от русского, ОБА союза ставятся вместе!)',
          explanation: 'Очень частая ошибка: в китайском хотя + но обычно присутствуют оба.',
          examples: [{ target: '虽然下雨了，但是我们还是去跑步。', reading: 'Suīrán xiàyǔ le, dànshì wǒmen háishì qù pǎobù.', ru: 'Хотя пошёл дождь, мы всё равно пошли бегать.' }],
        },
      ],
      lessons: [
        {
          id: 'zh_4_l1',
          title: 'Выражение сложных связей',
          desc: '虽然…但是… и 把',
          xp: 40,
          exercises: [
            { id: 'zh_4_1', type: 'fill', prompt: 'Допишите вторую часть союза', sentence: '虽然有点难，___我会坚持。', answer: '但是', accept: ['dànshì', '可是'], translationRu: 'Хотя немного трудно, я всё равно продолжу.', explanation: 'В паре с 虽然 обычно идёт 但是.' },
          ],
        },
      ],
    },
    {
      id: 'zh_hsk5',
      level: 'HSK 5',
      title: 'Письменный стиль и чэнъюй',
      subtitle: 'Четырёхсложные идиомы (成语) и абстрактная лексика',
      color: '#b45309',
      softBg: 'rgba(180,83,9,0.10)',
      border: 'rgba(180,83,9,0.30)',
      grammarGuide: [
        {
          title: 'Роль чэнъюй (成语) в грамотной речи',
          formula: '坚持不懈 (упорно не сдаваться) • 一举两得 (двух зайцев одним выстрелом)',
          explanation: 'Знание базовых идиом из 4 иероглифов сразу поднимает речь с бытового уровня на профессиональный.',
          examples: [{ target: '每天学习十分钟，一举两得。', reading: 'Měitiān xuéxí shí fēnzhōng, yì jǔ liǎng dé.', ru: 'Десять минут учёбы в день приносят двойную пользу.' }],
        },
      ],
      lessons: [
        {
          id: 'zh_5_l1',
          title: 'Идиомы и точные формулировки',
          desc: 'Чтение новостей и деловых заметок',
          xp: 50,
          exercises: [
            { id: 'zh_5_1', type: 'choice', prompt: 'Что означает 一举两得 (yì jǔ liǎng dé)?', options: ['Потратить время впустую', 'Одним действием достичь двух целей', 'Начать всё сначала'], correctIndex: 1, explanation: 'Дословно: «одним поднятием — две выгоды».' },
          ],
        },
      ],
    },
    {
      id: 'zh_hsk6',
      level: 'HSK 6',
      title: 'Беглая аналитика и нюанс',
      subtitle: 'Классические элементы 文言文 и риторическая точность',
      color: '#334155',
      softBg: 'rgba(51,65,85,0.10)',
      border: 'rgba(51,65,85,0.30)',
      grammarGuide: [
        {
          title: 'Лаконичность письменного регистра (书面语)',
          formula: '因此 (поэтому) • 尽管 (несмотря на) • 务必 (непременно)',
          explanation: 'В статьях и переговорах разговорные 所以/虽然 часто заменяют более строгими синонимами.',
          examples: [{ target: '尽管面临挑战，项目仍稳步推进。', reading: 'Jǐnguǎn miànlín tiǎozhàn, xiàngmù réng wěnbù tuījìn.', ru: 'Несмотря на вызовы, проект стабильно продвигается.' }],
        },
      ],
      lessons: [
        {
          id: 'zh_6_l1',
          title: 'Высокий регистр HSK 6',
          desc: 'Стилевое соответствие и точность формулировок',
          xp: 60,
          exercises: [
            { id: 'zh_6_1', type: 'speak', prompt: 'Произнесите аналитическую фразу', phrase: '因此，我们需要从长远角度审视这个问题。', reading: 'Yīncǐ, wǒmen xūyào cóng chángyuǎn jiǎodù shěnshì zhège wèntí.', translationRu: 'Поэтому нам нужно рассмотреть этот вопрос с долгосрочной перспективы.', explanation: 'Выверенный деловой и академический тон.' },
          ],
        },
      ],
    },
  ],
  dialogues: [
    {
      id: 'zh_dlg_1',
      level: 'HSK 1',
      title: 'Знакомство в чайной',
      situation: 'Приветствие, заказ зелёного чая и вежливые ответы',
      keyPhrases: [{ text: '一杯绿茶', reading: 'yì bēi lǜchá', ru: 'чашка зелёного чая' }],
      lines: [
        { speaker: 'A', name: '服务员', text: '你好！请问你要喝什么？', reading: 'Nǐ hǎo! Qǐngwèn nǐ yào hē shénme?', ru: 'Здравствуйте! Что вы будете пить?' },
        { speaker: 'B', name: '李明', text: '我要一杯热绿茶，谢谢。', reading: 'Wǒ yào yì bēi rè lǜchá, xièxie.', ru: 'Мне чашку горячего зелёного чая, спасибо.' },
        { speaker: 'A', name: '服务员', text: '好的，请稍等。', reading: 'Hǎo de, qǐng shāoděng.', ru: 'Хорошо, подождите немного.' },
      ],
    },
  ],
  readings: [
    {
      id: 'zh_rd_1',
      level: 'HSK 1',
      title: '我的早晨 (Моё утро)',
      genre: 'Короткий текст',
      text: '我每天七点起床。我喝一杯茶，吃一点面包。八点我去学校学习中文。我很喜欢中文。',
      reading: 'Wǒ měitiān qī diǎn qǐchuáng. Wǒ hē yì bēi chá, chī yìdiǎn miànbāo. Bā diǎn wǒ qù xuéxiào xuéxí Zhōngwén. Wǒ hěn xǐhuan Zhōngwén.',
      translationRu: 'Каждый день я встаю в семь утра. Пью чашку чая и ем немного хлеба. В восемь я иду в школу учить китайский. Мне очень нравится китайский язык.',
      glossary: [{ term: '起床 (qǐchuáng)', ru: 'вставать с постели' }, { term: '学习 (xuéxí)', ru: 'учиться' }, { term: '喜欢 (xǐhuan)', ru: 'нравиться' }],
      questions: [
        { prompt: '几点去学校？ (В котором часу идёт в школу?)', options: ['七点 (7:00)', '八点 (8:00)', '九点 (9:00)'], correctIndex: 1, explanation: '八点我去学校学习中文。' },
      ],
    },
  ],
  writings: [
    {
      id: 'zh_wr_1',
      level: 'HSK 1',
      title: 'Представьтесь по-китайски',
      scenario: 'Напишите 3 коротких предложения: имя, страна/город и что вы учите (можно использовать иероглифы или пиньинь).',
      minWords: 4,
      targetKeywords: ['我'],
      rubricChecklist: ['Использована конструкция 我叫…', 'Использовано 是 или 在', 'Указана цель изучения 中文'],
      modelAnswer: '你好！我叫马克。我是学生，我每天学习中文。',
      modelTranslationRu: 'Привет! Меня зовут Марк. Я студент, каждый день учу китайский.',
    },
  ],
  placement: [
    { id: 'zh_p1', level: 'HSK 1', prompt: 'Частица общего вопроса', sentence: '你是学生___？', options: ['吗', '的', '了'], correctIndex: 0, explanation: '吗 ставится в конце общего вопроса.' },
    { id: 'zh_p2', level: 'HSK 2', prompt: 'Счётное слово для книги', sentence: '两___书', options: ['个', '本', '杯'], correctIndex: 1, explanation: '本 — счётное слово для книг.' },
    { id: 'zh_p3', level: 'HSK 3', prompt: 'Конструкция сравнения', sentence: '今天比昨天___。', options: ['冷', '很冷', '冷吗'], correctIndex: 0, explanation: 'После 比 не ставится 很.' },
    { id: 'zh_p4', level: 'HSK 4', prompt: 'Пара к 虽然', sentence: '虽然很累，___我很高兴。', options: ['但是', '因为', '所以'], correctIndex: 0, explanation: '虽然…但是…' },
  ],
  specialDrill: [
    { id: 'zh_t1', prompt: 'Какой тон у слога mā (мама)?', word: '妈', reading: 'mā', ru: 'мама', options: ['1-й (ровный)', '2-й (вверх)', '3-й (вниз-вверх)', '4-й (резко вниз)'], correctIndex: 0, explanation: 'mā — высокий ровный 1-й тон.', badgeColor: '#dc2626' },
    { id: 'zh_t2', prompt: 'Какой тон у слога mǎ (лошадь)?', word: '马', reading: 'mǎ', ru: 'лошадь', options: ['1-й', '2-й', '3-й', '4-й'], correctIndex: 2, explanation: 'mǎ — нисходяще-восходящий 3-й тон.', badgeColor: '#059669' },
    { id: 'zh_t3', prompt: 'Выберите счётное слово', word: '茶', reading: 'chá', ru: 'чашка чая', options: ['本 (книги)', '杯 (чашки/напитки)', '张 (плоские листы)'], correctIndex: 1, explanation: '一杯茶 — одна чашка чая.' },
    { id: 'zh_t4', prompt: 'Выберите счётное слово', word: '票', reading: 'piào', ru: 'билет', options: ['张 (плоские предметы)', '杯 (напитки)', '辆 (машины)'], correctIndex: 0, explanation: '一张票 — один билет (плоский предмет).' },
    { id: 'zh_t5', prompt: 'Выберите счётное слово', word: '书', reading: 'shū', ru: 'книга', options: ['个', '本', '杯'], correctIndex: 1, explanation: '一本书 — одна книга.' },
    { id: 'zh_t6', prompt: 'Выберите счётное слово', word: '车', reading: 'chē', ru: 'автомобиль', options: ['辆 (транспорт)', '张 (билеты)', '本 (книги)'], correctIndex: 0, explanation: '一辆车 — один автомобиль.' },
  ],
}, cases);
