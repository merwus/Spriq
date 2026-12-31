import { withFieldwork } from './fieldwork.ts';
import { cases } from './frFieldwork.ts';
import { WORLD_LANGS_META, type WorldLanguagePack } from './types.ts';

const meta = WORLD_LANGS_META.find((m) => m.id === 'fr')!;

export const FRENCH_PACK: WorldLanguagePack = withFieldwork({
  meta,
  vocabUrl: '/data/vocab/fr_vocab.json',
  units: [
    {
      id: 'fr_a0',
      level: 'A0',
      title: 'Произношение и первые фразы',
      subtitle: 'Артикли le/la, связывание liaison и глагол être',
      color: '#1d4ed8',
      softBg: 'rgba(29,78,216,0.10)',
      border: 'rgba(29,78,216,0.30)',
      grammarGuide: [
        {
          title: 'Определённые и неопределённые артикли',
          formula: 'м.р.: le / un | ж.р.: la / une | мн.ч.: les / des | перед гласной: l’',
          explanation: 'Перед гласной или немой h артикли le и la сокращаются: l’ami, l’école.',
          examples: [{ target: 'un café, une baguette, l’eau minérale', ru: 'кофе, багет, минеральная вода' }],
        },
        {
          title: 'Связывание (liaison) и непроизносимые конечные согласные',
          formula: 'vous avez → /vu.z‿a.ve/ | les amis → /le.z‿a.mi/',
          explanation: 'Liaison происходит в определённых сочетаниях, а не при каждой встрече слов: les amis и vous avez произносятся со [z], а после et связывания нет.',
          examples: [{ target: 'C’est un petit appartement.', ru: 'Это маленькая квартира.' }],
        },
      ],
      lessons: [
        {
          id: 'fr_a0_l1',
          title: 'Знакомство и глагол être',
          desc: 'Базовые фразы, артикли и отрицание ne…pas',
          xp: 25,
          exercises: [
            { id: 'fr_a0_1', type: 'match', prompt: 'Сопоставьте фразы с переводом', pairs: [{ target: 'Bonjour', ru: 'Здравствуйте / Добрый день' }, { target: 'Merci beaucoup', ru: 'Большое спасибо' }, { target: 'S’il vous plaît', ru: 'Пожалуйста (вежливо)' }, { target: 'À bientôt', ru: 'До скорого' }], explanation: 'Различайте s’il vous plaît (на Вы) и s’il te plaît (на ты).' },
            { id: 'fr_a0_2', type: 'fill', prompt: 'Вставьте форму être', sentence: 'Je ___ étudiant.', answer: 'suis', translationRu: 'Я студент.', explanation: 'je suis, tu es, il/elle est, nous sommes, vous êtes, ils sont.' },
            { id: 'fr_a0_3', type: 'order', prompt: 'Соберите отрицание с ne…pas', translationRu: 'Я не говорю быстро.', tokens: ['Je', 'ne', 'parle', 'pas', 'vite'], explanation: 'Частицы ne и pas «обнимают» спрягаемый глагол.' },
            { id: 'fr_a0_4', type: 'speak', prompt: 'Произнесите приветствие вслух', phrase: 'Bonjour, je m’appelle Claire. Enchantée !', translationRu: 'Добрый день, меня зовут Клер. Приятно познакомиться!', explanation: 'Слова с гласным звуком плавно связываются в одну мелодическую группу.' },
          ],
        },
      ],
    },
    {
      id: 'fr_a1',
      level: 'A1',
      title: 'Повседневная жизнь и частичный артикль',
      subtitle: 'avoir, aller, Futur Proche и du / de la',
      color: '#2563eb',
      softBg: 'rgba(37,99,235,0.10)',
      border: 'rgba(37,99,235,0.30)',
      grammarGuide: [
        {
          title: 'Частичный артикль (du, de la, de l’)',
          formula: 'Je bois du thé. Je mange de la salade. (Обычно в отрицании: pas de.)',
          explanation: 'Обозначает неисчисляемое количество («немного чая, хлеба»). В большинстве отрицаний с pas и после beaucoup или un peu используется de. После être артикль обычно сохраняется: ce n’est pas du thé.',
          examples: [{ target: 'Je ne bois pas de café.', ru: 'Я не пью кофе.' }],
          commonMistake: { wrong: 'Je n’ai pas du temps.', right: 'Je n’ai pas de temps.', why: 'В отрицании частичный и неопределённый артикли заменяются на de.' },
        },
      ],
      lessons: [
        {
          id: 'fr_a1_l1',
          title: 'В кафе и планы на вечер',
          desc: 'du/de la и ближайшее будущее aller + Infinitif',
          xp: 30,
          exercises: [
            { id: 'fr_a1_1', type: 'choice', prompt: 'Выберите верную форму после pas', targetText: 'Je ne mange pas ___ sucre.', options: ['du', 'de', 'le', 'un'], correctIndex: 1, explanation: 'После отрицания ставится предлог de.' },
            { id: 'fr_a1_2', type: 'listen', prompt: 'Прослушайте фразу', targetText: 'L’addition, s’il vous plaît.', options: ['Счёт, пожалуйста', 'Меню, пожалуйста', 'Где выход?', 'Я опоздал'], correctIndex: 0, explanation: 'l’addition — счёт в ресторане.' },
            { id: 'fr_a1_3', type: 'speak', prompt: 'Произнесите заказ вслух', phrase: 'Je vais prendre un croissant et du thé.', translationRu: 'Я возьму круассан и чай.', explanation: 'aller + infinitif выражает ближайшее намерение (Futur Proche).' },
          ],
        },
      ],
    },
    {
      id: 'fr_a2',
      level: 'A2',
      title: 'Прошедшее время: Passé Composé',
      subtitle: 'avoir vs être (DR MRS VANDERTRAMP) и согласование',
      color: '#4338ca',
      softBg: 'rgba(67,56,202,0.10)',
      border: 'rgba(67,56,202,0.30)',
      grammarGuide: [
        {
          title: 'Passé Composé с глаголами движения и возвратными',
          formula: 'avoir/être + participe passé (с être — согласование в роде и числе!)',
          explanation: 'С глаголами aller, venir, partir, arriver, rester, naître, mourir и всеми возвратными (se lever) используется être.',
          examples: [{ target: 'Elle est allée à Paris hier.', ru: 'Она ездила в Париж вчера.' }],
        },
      ],
      lessons: [
        {
          id: 'fr_a2_l1',
          title: 'Истории о поездках',
          desc: 'Выбор avoir vs être в Passé Composé',
          xp: 35,
          exercises: [
            { id: 'fr_a2_1', type: 'choice', prompt: 'Выберите верную форму', targetText: 'Marie ___ partie à huit heures.', options: ['a', 'est', 'suis', 'va'], correctIndex: 1, explanation: 'partir спрягается с être → Marie est partie.' },
            { id: 'fr_a2_2', type: 'fill', prompt: 'Вставьте причастие от faire', sentence: 'Nous avons ___ un bon voyage.', answer: 'fait', translationRu: 'Мы совершили отличное путешествие.', explanation: 'faire → fait.' },
          ],
        },
      ],
    },
    {
      id: 'fr_b1',
      level: 'B1',
      title: 'Imparfait vs Passé Composé и местоимения',
      subtitle: 'Фон и событие, местоимения y / en / lui / leur',
      color: '#0f766e',
      softBg: 'rgba(15,118,110,0.10)',
      border: 'rgba(15,118,110,0.30)',
      grammarGuide: [
        {
          title: 'Контраст Imparfait и Passé Composé',
          formula: 'Imparfait (фон, привычка) vs Passé Composé (разовое завершённое действие)',
          explanation: '«Шёл дождь (il pleuvait), когда он вошёл (il est entré).»',
          examples: [{ target: 'Il pleuvait quand je suis sorti.', ru: 'Шёл дождь, когда я вышел.' }],
        },
      ],
      lessons: [
        {
          id: 'fr_b1_l1',
          title: 'Живой рассказ и местоимения en / y',
          desc: 'Избегайте повторов, как носители',
          xp: 40,
          exercises: [
            { id: 'fr_b1_1', type: 'choice', prompt: 'Замените «à Lyon» местоимением', targetText: 'Tu vas à Lyon ? — Oui, j’___ vais demain.', options: ['en', 'y', 'lui', 'le'], correctIndex: 1, explanation: 'Местоимение y заменяет место или конструкцию с предлогом à.' },
            { id: 'fr_b1_2', type: 'speak', prompt: 'Повторите контраст времён', phrase: 'Quand j’étais enfant, j’habitais près de la mer.', translationRu: 'Когда я был ребёнком, я жил возле моря.', explanation: 'Описание детства и привычек требует Imparfait.' },
          ],
        },
      ],
    },
    {
      id: 'fr_b2',
      level: 'B2',
      title: 'Subjonctif и условное наклонение',
      subtitle: 'il faut que, bien que, гипотезы с si',
      color: '#6d28d9',
      softBg: 'rgba(109,40,217,0.10)',
      border: 'rgba(109,40,217,0.30)',
      grammarGuide: [
        {
          title: 'Subjonctif présent после воли, сомнения и уступки',
          formula: 'il faut que / bien que / je veux que + Subjonctif',
          explanation: 'Запомните ключевые неправильные основы: que je sois, j’aie, je fasse, j’aille.',
          examples: [{ target: 'Il faut que nous finissions ce projet avant vendredi.', ru: 'Нужно, чтобы мы закончили проект до пятницы.' }],
        },
      ],
      lessons: [
        {
          id: 'fr_b2_l1',
          title: 'Выражение позиции и вежливые гипотезы',
          desc: 'Subjonctif и Conditionnel',
          xp: 45,
          exercises: [
            { id: 'fr_b2_1', type: 'choice', prompt: 'Выберите форму Subjonctif после bien que', targetText: 'Bien qu’il ___ tard, il travaille encore.', options: ['est', 'soit', 'sera', 'était'], correctIndex: 1, explanation: 'После bien que всегда требуется Subjonctif → soit.' },
          ],
        },
      ],
    },
    {
      id: 'fr_c1',
      level: 'C1',
      title: 'Элегантный стиль и нюансы',
      subtitle: 'Логические связки, Gérondif и регистр soutenu',
      color: '#334155',
      softBg: 'rgba(51,65,85,0.10)',
      border: 'rgba(51,65,85,0.30)',
      grammarGuide: [
        {
          title: 'Дискурсивные связки C1',
          formula: 'en revanche | néanmoins | force est de constater | quoique',
          explanation: 'Умение переключаться между familier, courant и soutenu — главный маркер C1.',
          examples: [{ target: 'Néanmoins, cette hypothèse mérite d’être nuancée.', ru: 'Тем не менее эту гипотезу стоит уточнить.' }],
        },
      ],
      lessons: [
        {
          id: 'fr_c1_l1',
          title: 'Аргументация высокого регистра',
          desc: 'Тонкие связки и перефразирование',
          xp: 55,
          exercises: [
            { id: 'fr_c1_1', type: 'speak', prompt: 'Произнесите тезис C1', phrase: 'Force est de constater que cette réforme porte ses fruits.', translationRu: 'Приходится признать, что эта реформа приносит плоды.', explanation: 'Устойчивый формальный оборот французской аналитической речи.' },
          ],
        },
      ],
    },
  ],
  dialogues: [
    {
      id: 'fr_dlg_a1',
      level: 'A1',
      title: 'В булочной в Париже',
      situation: 'Заказ багета и круассанов с правильным артиклем',
      keyPhrases: [{ text: 'Je voudrais…', ru: 'Я бы хотел…' }],
      lines: [
        { speaker: 'A', name: 'Boulanger', text: 'Bonjour ! Qu’est-ce qui vous ferait plaisir ?', ru: 'Добрый день! Что бы вам хотелось?' },
        { speaker: 'B', name: 'Sophie', text: 'Bonjour, je voudrais une baguette bien cuite et deux croissants.', ru: 'Добрый день, мне хорошо пропечённый багет и два круассана.' },
        { speaker: 'A', name: 'Boulanger', text: 'Et avec ceci ? Ça fera trois euros quarante.', ru: 'Что-нибудь ещё? С вас три евро сорок.' },
      ],
    },
  ],
  readings: [
    {
      id: 'fr_rd_a1',
      level: 'A1',
      title: 'Un dimanche au parc',
      genre: 'Короткий рассказ',
      text: 'Le dimanche, Camille aime se promener au jardin du Luxembourg. Elle apporte un livre et achète du café chaud. Il y a souvent des enfants qui jouent près de la fontaine.',
      translationRu: 'По воскресеньям Камиль любит гулять в Люксембургском саду. Она берёт книгу и покупает горячий кофе. Возле фонтана часто играют дети.',
      glossary: [{ term: 'se promener', ru: 'гулять' }, { term: 'apporter', ru: 'приносить с собой' }],
      questions: [
        { prompt: 'Qu’achète Camille au parc ?', options: ['Du pain', 'Du café chaud', 'Des fleurs', 'Un journal'], correctIndex: 1, explanation: '“…achète du café chaud.”' },
      ],
    },
  ],
  writings: [
    {
      id: 'fr_wr_a1',
      level: 'A1',
      title: 'Короткое письмо другу о выходных',
      scenario: 'Напишите, куда вы пойдёте в субботу и что будете делать (минимум 20 слов).',
      minWords: 20,
      targetKeywords: ['samedi', 'je vais', 'merci'],
      rubricChecklist: ['Есть Futur Proche (je vais + infinitif)', 'Указано время/день недели', 'Вежливое завершение'],
      modelAnswer: 'Salut Paul ! Samedi, je vais visiter le musée avec ma sœur. Ensuite, nous allons manger dans un petit bistrot. Merci pour ton message et à bientôt !',
      modelTranslationRu: 'Привет, Поль! В субботу я пойду в музей с сестрой. Потом мы поедим в маленьком бистро. Спасибо за сообщение и до скорого!',
    },
  ],
  placement: [
    { id: 'fr_p1', level: 'A0', prompt: 'Выберите форму être', sentence: 'Nous ___ à Lyon.', options: ['suis', 'es', 'sommes', 'sont'], correctIndex: 2, explanation: 'nous sommes.' },
    { id: 'fr_p2', level: 'A1', prompt: 'Отрицание с частичным артиклем', sentence: 'Il ne boit pas ___ lait.', options: ['du', 'de', 'le', 'un'], correctIndex: 1, explanation: 'После pas всегда de.' },
    { id: 'fr_p3', level: 'A2', prompt: 'Passé Composé с être', sentence: 'Elles ___ arrivées tôt.', options: ['ont', 'sont', 'étaient', 'vont'], correctIndex: 1, explanation: 'arriver → être (sont arrivées).' },
    { id: 'fr_p4', level: 'B1', prompt: 'Местоимение y / en', sentence: 'Tu as du pain ? — Oui, j’___ ai.', options: ['y', 'en', 'lui', 'la'], correctIndex: 1, explanation: 'en заменяет конструкцию с de / количеством.' },
    { id: 'fr_p5', level: 'B2', prompt: 'Subjonctif после il faut que', sentence: 'Il faut que tu ___ patient.', options: ['es', 'sois', 'seras', 'étais'], correctIndex: 1, explanation: 'être в Subjonctif: que tu sois.' },
  ],
  specialDrill: [
    { id: 'fr_g1', prompt: 'Выберите артикль', word: 'liberté', ru: 'свобода', options: ['le', 'la'], correctIndex: 1, explanation: 'Окончание -té почти всегда женского рода (la).' },
    { id: 'fr_g2', prompt: 'Выберите артикль', word: 'problème', ru: 'проблема', options: ['le', 'la'], correctIndex: 0, explanation: 'Исключение: слова на -ème обычно мужского рода (le problème).' },
    { id: 'fr_g3', prompt: 'Выберите артикль', word: 'solution', ru: 'решение', options: ['le', 'la'], correctIndex: 1, explanation: 'Окончание -tion всегда женского рода (la).' },
    { id: 'fr_g4', prompt: 'Выберите артикль', word: 'bureau', ru: 'офис / стол', options: ['le', 'la'], correctIndex: 0, explanation: 'Окончание -eau мужского рода (le).' },
    { id: 'fr_g5', prompt: 'Выберите артикль', word: 'voiture', ru: 'машина', options: ['le', 'la'], correctIndex: 1, explanation: 'Окончание -ure почти всегда женского рода (la).' },
    { id: 'fr_g6', prompt: 'Нужно ли связывание (liaison)?', word: 'les amis', reading: '/le.z‿a.mi/', ru: 'друзья', options: ['Да (/z/)', 'Нет'], correctIndex: 0, explanation: 'Между артиклем les и гласным звуком amis связывание обязательно.' },
  ],
}, cases);
