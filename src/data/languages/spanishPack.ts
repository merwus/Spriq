import { withFieldwork } from './fieldwork.ts';
import { cases } from './esFieldwork.ts';
import { WORLD_LANGS_META, type WorldLanguagePack } from './types.ts';

const meta = WORLD_LANGS_META.find((m) => m.id === 'es')!;

export const SPANISH_PACK: WorldLanguagePack = withFieldwork({
  meta,
  vocabUrl: '/data/vocab/es_vocab.json',
  units: [
    {
      id: 'es_a0',
      level: 'A0',
      title: 'Первые шаги и звуки',
      subtitle: 'Фонетика, род el/la, ударения и приветствия',
      color: '#be123c',
      softBg: 'rgba(190,18,60,0.10)',
      border: 'rgba(190,18,60,0.30)',
      grammarGuide: [
        {
          title: 'Чтение и правила ударения',
          formula: 'Окончание гласная / n / s → предпоследний слог | остальные → последний',
          explanation: 'Знак ударения (tilde: café, música, canción) ставится, если слово нарушает базовое правило. Вопросы начинаются с ¿ и кончаются ?.',
          examples: [{ target: '¿Cómo te llamas? — Me llamo Sofía.', ru: 'Как тебя зовут? — Меня зовут София.' }],
        },
        {
          title: 'Определённые артикли el / la / los / las',
          formula: 'el (-o, -ma) | la (-a, -ción, -dad)',
          explanation: 'Осторожно с греческими словами на -ma: el problema, el idioma, el sistema — мужского рода!',
          examples: [{ target: 'el problema, la ciudad, la canción', ru: 'проблема, город, песня' }],
        },
      ],
      lessons: [
        {
          id: 'es_a0_l1',
          title: 'Знакомство и базовые слова',
          desc: 'Приветствия, род и первый диалог',
          xp: 25,
          exercises: [
            { id: 'es_a0_1', type: 'match', prompt: 'Соедините испанские фразы с переводом', pairs: [{ target: 'Buenos días', ru: 'Доброе утро' }, { target: 'Muchas gracias', ru: 'Большое спасибо' }, { target: 'Lo siento', ru: 'Извините / мне жаль' }, { target: 'Hasta luego', ru: 'До скорого' }], explanation: 'В испанском буква h никогда не произносится: hola → /ола/.' },
            { id: 'es_a0_2', type: 'choice', prompt: 'Выберите правильный артикль', targetText: '___ problema', options: ['el', 'la', 'las'], correctIndex: 0, explanation: 'Греческое заимствование на -ma мужского рода: el problema.' },
            { id: 'es_a0_3', type: 'speak', prompt: 'Произнесите фразу вслух', phrase: '¡Hola! Mucho gusto, soy Elena.', translationRu: 'Привет! Очень приятно, я Елена.', explanation: 'Держите чёткие и открытые гласные a, e, i, o, u.' },
          ],
        },
      ],
    },
    {
      id: 'es_a1',
      level: 'A1',
      title: 'Главный дуэт: ser vs estar',
      subtitle: 'Сущность и состояние, расположение, gustar',
      color: '#e11d48',
      softBg: 'rgba(225,29,72,0.10)',
      border: 'rgba(225,29,72,0.30)',
      grammarGuide: [
        {
          title: 'ser vs estar — фундамент испанского',
          formula: 'ser (DOCTOR: дата, профессия, черта, происхождение) | estar (PLACE: место, состояние, эмоция)',
          explanation: 'Madrid está en España (местоположение — ВСЕГДА estar!). Soy profesor (профессия — ser).',
          examples: [
            { target: 'La sopa está fría (сейчас остыла). El hielo es frío (по природе).', ru: 'Суп холодный vs Лёд холодный.' },
          ],
          commonMistake: { wrong: 'Madrid es en España.', right: 'Madrid está en España.', why: 'Местоположение предметов, людей и городов — только estar.' },
        },
      ],
      lessons: [
        {
          id: 'es_a1_l1',
          title: 'ser, estar и глагол gustar',
          desc: 'Правильный выбор глагола «быть» и симпатий',
          xp: 30,
          exercises: [
            { id: 'es_a1_1', type: 'fill', prompt: 'Вставьте форму estar для местоположения', sentence: 'La estación ___ cerca del parque.', answer: 'está', translationRu: 'Вокзал находится рядом с парком.', explanation: 'Для местоположения используется только estar.' },
            { id: 'es_a1_2', type: 'choice', prompt: 'Как сказать «Мне нравятся книги»?', options: ['Me gusta los libros.', 'Me gustan los libros.', 'Yo gusto libros.', 'Me gusto los libros.'], correctIndex: 1, explanation: 'Со множественным числом (los libros) глагол согласуется: gustan.' },
          ],
        },
      ],
    },
    {
      id: 'es_a2',
      level: 'A2',
      title: 'Два прошедших: Indefinido и Imperfecto',
      subtitle: 'События vs фон, ir a + Infinitivo',
      color: '#ea580c',
      softBg: 'rgba(234,88,12,0.10)',
      border: 'rgba(234,88,12,0.30)',
      grammarGuide: [
        {
          title: 'Pretérito Indefinido vs Imperfecto',
          formula: 'Indefinido (факт, завершённое действие) | Imperfecto (привычка, описание)',
          explanation: 'Ayer comí paella (вчера поел — точка). De niño comía pasta (в детстве ел регулярно).',
          examples: [{ target: 'Cuando llovía, decidimos tomar un taxi.', ru: 'Когда шёл дождь, мы решили взять такси.' }],
        },
      ],
      lessons: [
        {
          id: 'es_a2_l1',
          title: 'Путешествия и воспоминания',
          desc: 'Выбор между Indefinido и Imperfecto',
          xp: 35,
          exercises: [
            { id: 'es_a2_1', type: 'choice', prompt: 'Выберите верную форму для ayer', targetText: 'Ayer yo ___ al museo del Prado.', options: ['iba', 'fui', 'voy', 'iré'], correctIndex: 1, explanation: 'Завершённое вчерашнее событие требует Pretérito Indefinido: fui.' },
            { id: 'es_a2_2', type: 'speak', prompt: 'Опишите вчерашний день', phrase: 'Ayer visité a mis amigos y cenamos juntos.', translationRu: 'Вчера я навестил друзей, и мы поужинали вместе.', explanation: 'Ударение в visité и вместе с ним Indefinido всегда чёткое на последнем слоге.' },
          ],
        },
      ],
    },
    {
      id: 'es_b1',
      level: 'B1',
      title: 'Предлоги por vs para и будущее время',
      subtitle: 'Причина и цель, Futuro Simple и местоимения',
      color: '#0f766e',
      softBg: 'rgba(15,118,110,0.10)',
      border: 'rgba(15,118,110,0.30)',
      grammarGuide: [
        {
          title: 'por vs para',
          formula: 'por (причина, обмен, «через/по», благодарность) | para (цель, получатель, дедлайн, направление)',
          explanation: 'Gracias por tu ayuda (за помощь — причина). Este regalo es para ti (для тебя — получатель).',
          examples: [{ target: 'Estudio español para viajar por América Latina.', ru: 'Я учу испанский, чтобы путешествовать по Латинской Америке.' }],
        },
      ],
      lessons: [
        {
          id: 'es_b1_l1',
          title: 'Точный выбор por и para',
          desc: 'Практика частых речевых связок',
          xp: 40,
          exercises: [
            { id: 'es_b1_1', type: 'fill', prompt: 'Вставьте por или para', sentence: 'El informe es ___ el lunes.', answer: 'para', translationRu: 'Отчёт должен быть готов к понедельнику.', explanation: 'Срок (дедлайн) всегда выражается предлогом para.' },
          ],
        },
      ],
    },
    {
      id: 'es_b2',
      level: 'B2',
      title: 'Presente de Subjuntivo',
      subtitle: 'Желания, эмоции, сомнение и придаточные времени',
      color: '#1d4ed8',
      softBg: 'rgba(29,78,216,0.10)',
      border: 'rgba(29,78,216,0.30)',
      grammarGuide: [
        {
          title: 'Quando + Subjuntivo для будущего',
          formula: 'Espero que tengas suerte | Cuando llegues, llámame.',
          explanation: 'После cuando о будущем событии в испанском используется Subjuntivo, а НЕ Futuro!',
          examples: [{ target: 'Cuando termines el curso, te sentirás muy seguro.', ru: 'Когда закончишь курс, почувствуешь себя уверенно.' }],
        },
      ],
      lessons: [
        {
          id: 'es_b2_l1',
          title: 'Пожелания и планы на будущее',
          desc: 'Subjuntivo после espero que и cuando',
          xp: 45,
          exercises: [
            { id: 'es_b2_1', type: 'choice', prompt: 'Выберите верную форму глагола', targetText: 'Espero que ___ un buen viaje.', options: ['tienes', 'tengas', 'tendrás', 'tuviste'], correctIndex: 1, explanation: 'После espero que обязательно требуется Presente de Subjuntivo: tengas.' },
          ],
        },
      ],
    },
    {
      id: 'es_c1',
      level: 'C1',
      title: 'Идиомы, нюансы и регистр',
      subtitle: 'Si-предложения, Impersonal se и разница Испании / LatAm',
      color: '#6d28d9',
      softBg: 'rgba(109,40,217,0.10)',
      border: 'rgba(109,40,217,0.30)',
      grammarGuide: [
        {
          title: 'Вариации ES vs LatAm',
          formula: 'vosotros (Испания) vs ustedes (Латинская Америка) | coche / carro | ordenador / computadora',
          explanation: 'На уровне C1 важно свободно понимать оба варианта нормы и не смешивать регистры в одном тексте.',
          examples: [{ target: 'No obstante, la propuesta requiere mayor análisis.', ru: 'Тем не менее предложение требует более глубокого анализа.' }],
        },
      ],
      lessons: [
        {
          id: 'es_c1_l1',
          title: 'Деловая аргументация C1',
          desc: 'Уступка и сложные связки',
          xp: 55,
          exercises: [
            { id: 'es_c1_1', type: 'speak', prompt: 'Произнесите формулировку C1', phrase: 'Sin embargo, conviene evaluar las consecuencias a largo plazo.', translationRu: 'Однако стоит оценить долгосрочные последствия.', explanation: 'Уверенная академическая связка sin embargo.' },
          ],
        },
      ],
    },
  ],
  dialogues: [
    {
      id: 'es_dlg_a1',
      level: 'A1',
      title: 'Заказ тапас в Мадриде',
      situation: 'Вежливый заказ и счёт',
      keyPhrases: [{ text: '¿Me pone…?', ru: 'Можно мне…?' }, { text: 'La cuenta, por favor', ru: 'Счёт, пожалуйста' }],
      lines: [
        { speaker: 'A', name: 'Camarero', text: '¡Buenas tardes! ¿Qué va a tomar?', ru: 'Добрый день! Что будете заказывать?' },
        { speaker: 'B', name: 'Carlos', text: 'Un café con leche y una tostada con tomate, por favor.', ru: 'Кофе с молоком и тост с томатом, пожалуйста.' },
        { speaker: 'A', name: 'Camarero', text: 'Muy bien, en un momento se lo traigo.', ru: 'Отлично, сейчас принесу.' },
      ],
    },
  ],
  readings: [
    {
      id: 'es_rd_a1',
      level: 'A1',
      title: 'Un día en Barcelona',
      genre: 'Путевая заметка',
      text: 'Por la mañana paseo cerca del mar y escucho el ruido tranquilo de las olas. Después visito el barrio gótico y tomo un zumo de naranja en una pequeña plaza soleada.',
      translationRu: 'Утром я гуляю у моря и слушаю спокойный шум волн. Потом посещаю Готический квартал и пью апельсиновый сок на маленькой солнечной площади.',
      glossary: [{ term: 'las olas', ru: 'волны' }, { term: 'zumo de naranja', ru: 'апельсиновый сок' }],
      questions: [
        { prompt: '¿Qué toma el autor en la plaza?', options: ['Té verde', 'Zumo de naranja', 'Agua fría', 'Leche'], correctIndex: 1, explanation: '“…tomo un zumo de naranja…”' },
      ],
    },
  ],
  writings: [
    {
      id: 'es_wr_a1',
      level: 'A1',
      title: 'Расскажите о своём городе',
      scenario: 'Используйте глаголы ser и estar, чтобы описать свой город и его расположение.',
      minWords: 20,
      targetKeywords: ['es', 'está', 'me gusta'],
      rubricChecklist: ['Верно разграничены ser (характеристика) и estar (местоположение)', 'Использован me gusta / me gustan'],
      modelAnswer: 'Mi ciudad es grande y moderna. Está cerca de un río tranquilo. Me gusta caminar por el centro histórico los fines de semana.',
      modelTranslationRu: 'Мой город большой и современный. Он находится у спокойной реки. Мне нравится гулять по историческому центру на выходных.',
    },
  ],
  placement: [
    { id: 'es_p1', level: 'A0', prompt: 'Артикль для problema', sentence: '___ problema es sencillo.', options: ['El', 'La', 'Las'], correctIndex: 0, explanation: 'el problema.' },
    { id: 'es_p2', level: 'A1', prompt: 'Местоположение', sentence: 'Lima ___ en Perú.', options: ['es', 'está', 'son'], correctIndex: 1, explanation: 'Местоположение — только estar.' },
    { id: 'es_p3', level: 'A2', prompt: 'Прошедшее событие', sentence: 'Ayer ___ una película excelente.', options: ['vi', 'veía', 'veo'], correctIndex: 0, explanation: 'Indefinido: vi.' },
    { id: 'es_p4', level: 'B1', prompt: 'Цель и дедлайн', sentence: 'Esta carta es ___ ti.', options: ['por', 'para', 'de'], correctIndex: 1, explanation: 'Получатель — para.' },
    { id: 'es_p5', level: 'B2', prompt: 'После cuando о будущем', sentence: 'Cuando ___ a casa, escríbeme.', options: ['llegas', 'llegues', 'llegarás'], correctIndex: 1, explanation: 'Subjuntivo: llegues.' },
  ],
  specialDrill: [
    { id: 'es_s1', prompt: 'ser или estar?', word: 'El museo ___ cerrado hoy.', ru: 'Музей сегодня закрыт (временное состояние).', options: ['es', 'está'], correctIndex: 1, explanation: 'Временное состояние требует estar.' },
    { id: 'es_s2', prompt: 'ser или estar?', word: 'Ana ___ ingeniera.', ru: 'Ана — инженер.', options: ['es', 'está'], correctIndex: 0, explanation: 'Профессия — только ser.' },
    { id: 'es_s3', prompt: 'ser или estar?', word: '¿Dónde ___ el baño?', ru: 'Где находится уборная?', options: ['es', 'está'], correctIndex: 1, explanation: 'Местоположение всегда estar.' },
    { id: 'es_s4', prompt: 'por или para?', word: 'Gracias ___ tu paciencia.', ru: 'Спасибо за твоё терпение.', options: ['por', 'para'], correctIndex: 0, explanation: 'Причина / благодарность — por.' },
    { id: 'es_s5', prompt: 'por или para?', word: 'Trabajo ___ aprender.', ru: 'Я работаю, чтобы учиться (цель).', options: ['por', 'para'], correctIndex: 1, explanation: 'Цель — para + инфинитив.' },
    { id: 'es_s6', prompt: 'por или para?', word: 'La tarea es ___ mañana.', ru: 'Задание к завтрашнему дню.', options: ['por', 'para'], correctIndex: 1, explanation: 'Срок (дедлайн) — para.' },
  ],
}, cases);
