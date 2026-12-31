import type { CefrLevel } from './englishTypes';
import { ENGLISH_EXTRA_DIALOGUES } from './languages/englishExtraContent.ts';

export interface DialogueLine {
  speaker: 'A' | 'B';
  name: string;
  en: string;
  ru: string;
}

export interface EnglishDialogue {
  id: string;
  cefr: CefrLevel;
  title: string;
  situation: string;
  keyPhrases: Array<{ en: string; ru: string }>;
  lines: DialogueLine[];
}

export const ENGLISH_DIALOGUES: EnglishDialogue[] = [
  {
    id: 'dlg_a0',
    cefr: 'A0',
    title: 'Заказ в кофейне',
    situation: 'Первое знакомство с живой речью, вежливыми просьбами и счётом',
    keyPhrases: [
      { en: 'Can I have…?', ru: 'Можно мне…?' },
      { en: 'Here you are.', ru: 'Вот, пожалуйста.' },
      { en: 'Keep the change.', ru: 'Сдачи не нужно.' },
    ],
    lines: [
      { speaker: 'A', name: 'Barista', en: 'Good morning! What can I get for you?', ru: 'Доброе утро! Что вам приготовить?' },
      { speaker: 'B', name: 'Alex', en: 'Hello! Can I have one medium latte, please?', ru: 'Привет! Можно один средний латте, пожалуйста?' },
      { speaker: 'A', name: 'Barista', en: 'Sure. Would you like it hot or iced?', ru: 'Конечно. Горячий или со льдом?' },
      { speaker: 'B', name: 'Alex', en: 'Hot, please. How much is it?', ru: 'Горячий, пожалуйста. Сколько с меня?' },
      { speaker: 'A', name: 'Barista', en: 'That is four dollars. Card or cash?', ru: 'Четыре доллара. Картой или наличными?' },
      { speaker: 'B', name: 'Alex', en: 'By card, please. Thank you!', ru: 'Картой, пожалуйста. Спасибо!' },
    ],
  },
  {
    id: 'dlg_a1',
    cefr: 'A1',
    title: 'Как пройти к вокзалу',
    situation: 'Ориентирование в городе, предлоги места и указатели',
    keyPhrases: [
      { en: 'Turn left at the corner', ru: 'Поверните налево на углу' },
      { en: 'Across from the park', ru: 'Напротив парка' },
      { en: 'Takes about ten minutes', ru: 'Занимает около десяти минут' },
    ],
    lines: [
      { speaker: 'A', name: 'Guest', en: 'Excuse me, is there a train station near here?', ru: 'Извините, рядом есть вокзал?' },
      { speaker: 'B', name: 'Local', en: 'Yes, go straight down this street for two blocks.', ru: 'Да, идите прямо по этой улице два квартала.' },
      { speaker: 'A', name: 'Guest', en: 'Do I turn left after the bridge?', ru: 'Мне повернуть налево после моста?' },
      { speaker: 'B', name: 'Local', en: 'No, turn right at the traffic lights. It is across from the bank.', ru: 'Нет, поверните направо у светофора. Он напротив банка.' },
      { speaker: 'A', name: 'Guest', en: 'How long does it take on foot?', ru: 'Сколько времени идти пешком?' },
      { speaker: 'B', name: 'Local', en: 'It usually takes about ten minutes.', ru: 'Обычно около десяти минут.' },
    ],
  },
  {
    id: 'dlg_a2',
    cefr: 'A2',
    title: 'Регистрация на рейс',
    situation: 'Общение в аэропорту, багаж, время вылета и посадочный талон',
    keyPhrases: [
      { en: 'Window or aisle seat?', ru: 'У окна или у прохода?' },
      { en: 'Your flight is delayed', ru: 'Ваш рейс задерживается' },
      { en: 'Boarding starts at…', ru: 'Посадка начинается в…' },
    ],
    lines: [
      { speaker: 'A', name: 'Agent', en: 'May I see your passport and booking number?', ru: 'Можно ваш паспорт и номер бронирования?' },
      { speaker: 'B', name: 'Mia', en: 'Here you are. I have one suitcase to check in.', ru: 'Вот, пожалуйста. У меня один чемодан в багаж.' },
      { speaker: 'A', name: 'Agent', en: 'Great. Do you prefer a window or an aisle seat?', ru: 'Отлично. Предпочитаете место у окна или у прохода?' },
      { speaker: 'B', name: 'Mia', en: 'A window seat, please, if there is one available.', ru: 'У окна, пожалуйста, если есть свободное.' },
      { speaker: 'A', name: 'Agent', en: 'Here is your boarding pass. Gate twelve, boarding starts at nine thirty.', ru: 'Вот посадочный талон. Выход 12, посадка в 9:30.' },
    ],
  },
  {
    id: 'dlg_b1',
    cefr: 'B1',
    title: 'Собеседование о прошлом опыте',
    situation: 'Present Perfect, достижения и планы в естественном темпе',
    keyPhrases: [
      { en: 'I have worked on…', ru: 'Я работал над…' },
      { en: 'Managed to solve', ru: 'Удалось решить' },
      { en: 'Looking forward to', ru: 'С нетерпением жду' },
    ],
    lines: [
      { speaker: 'A', name: 'Lead', en: 'Could you tell me about a challenge you overcame recently?', ru: 'Расскажите о задаче, с которой вы недавно справились?' },
      { speaker: 'B', name: 'Sam', en: 'Sure. Last quarter our team ran out of time before a major release.', ru: 'Конечно. В прошлом квартале команде не хватало времени перед крупным релизом.' },
      { speaker: 'A', name: 'Lead', en: 'How did you manage to handle the pressure?', ru: 'Как вам удалось справиться с нагрузкой?' },
      { speaker: 'B', name: 'Sam', en: 'I figured out which tasks mattered most and postponed two minor features.', ru: 'Я определил главные задачи и отложил две второстепенные функции.' },
      { speaker: 'A', name: 'Lead', en: 'That sounds pragmatic. How long have you been leading sprints?', ru: 'Звучит прагматично. Как давно вы ведёте спринты?' },
      { speaker: 'B', name: 'Sam', en: 'I have been doing that for nearly two years now.', ru: 'Этим я занимаюсь уже почти два года.' },
    ],
  },
  {
    id: 'dlg_b2',
    cefr: 'B2',
    title: 'Обсуждение компромисса по продукту',
    situation: 'Дедукция, аргументация плюсов/минусов и связки контраста',
    keyPhrases: [
      { en: 'The only drawback is…', ru: 'Единственный минус — это…' },
      { en: 'We should have tested…', ru: 'Нам следовало проверить…' },
      { en: 'Reach a compromise', ru: 'Прийти к компромиссу' },
    ],
    lines: [
      { speaker: 'A', name: 'PM', en: 'The analytics report shows a slight drop in retention this week.', ru: 'Отчёт аналитики показывает небольшое падение удержания на этой неделе.' },
      { speaker: 'B', name: 'Dev', en: 'We must have introduced extra friction during onboarding.', ru: 'Мы, должно быть, добавили лишний барьер на этапе знакомства.' },
      { speaker: 'A', name: 'PM', en: 'Agreed. We should have validated that flow with real users first.', ru: 'Согласен. Нам следовало сначала проверить сценарий на реальных пользователях.' },
      { speaker: 'B', name: 'Dev', en: 'If we had kept the shorter checklist, conversion would be higher now.', ru: 'Если бы мы оставили короткий чек-лист, конверсия сейчас была бы выше.' },
      { speaker: 'A', name: 'PM', en: 'Let us compromise: simplify step two today and monitor the outcome for five days.', ru: 'Давайте найдём компромисс: упростим второй шаг сегодня и оценим итог через пять дней.' },
    ],
  },
  {
    id: 'dlg_c1',
    cefr: 'C1',
    title: 'Дипломатичный разбор стратегии',
    situation: 'Hedging, точная академическая лексика и сбалансированный тон',
    keyPhrases: [
      { en: 'While compelling on paper…', ru: 'Хотя на бумаге звучит убедительно…' },
      { en: 'Mitigate the risk', ru: 'Смягчить риск' },
      { en: 'In hindsight', ru: 'Оглядываясь назад' },
    ],
    lines: [
      { speaker: 'A', name: 'Director', en: 'What is your candid take on expanding into three markets at once?', ru: 'Какова ваша честная оценка одновременного выхода на три рынка?' },
      { speaker: 'B', name: 'Advisor', en: 'While compelling on paper, that timeline appears overly ambitious given our staffing.', ru: 'Хотя на бумаге идея убедительна, сроки кажутся излишне смелыми с учётом команды.' },
      { speaker: 'A', name: 'Director', en: 'So you suggest that we stagger the rollout?', ru: 'То есть вы предлагаете запускаться поэтапно?' },
      { speaker: 'B', name: 'Advisor', en: 'Precisely. Launching sequentially would mitigate execution risks and let us scrutinize early feedback.', ru: 'Именно. Последовательный запуск снизит риски и позволит тщательно разобрать первый отклик.' },
      { speaker: 'A', name: 'Director', en: 'In hindsight, rushing our last expansion did undermine quality.', ru: 'Оглядываясь назад, спешка в прошлом расширении действительно подорвала качество.' },
    ],
  },
  {
    id: 'dlg_c2',
    cefr: 'C2',
    title: 'Экспертная дискуссия о технологиях',
    situation: 'Стилистическая компрессия, идиомы, точные коннотации и understatement',
    keyPhrases: [
      { en: 'All things considered', ru: 'С учётом всех факторов' },
      { en: 'Rarely a panacea', ru: 'Редко бывает панацеей' },
      { en: 'An astute observation', ru: 'Проницательное замечание' },
    ],
    lines: [
      { speaker: 'A', name: 'Host', en: 'Strange though it may seem, several teams are reverting to simpler tools.', ru: 'Как бы странно это ни казалось, многие команды возвращаются к простым инструментам.' },
      { speaker: 'B', name: 'Guest', en: 'That is an astute observation. Automation is rarely a panacea when the underlying process is murky.', ru: 'Проницательное замечание. Автоматизация редко служит панацеей, если сам процесс размыт.' },
      { speaker: 'A', name: 'Host', en: 'Yet advocates argue that manual workflows remain untenable at scale.', ru: 'Однако сторонники утверждают, что ручные процессы несостоятельны на масштабе.' },
      { speaker: 'B', name: 'Guest', en: 'Much as I admire their ambition, the salient lesson is pragmatic restraint: automate only what withstands scrutiny.', ru: 'Как бы я ни уважал их амбиции, главный урок — прагматичная сдержанность: автоматизировать лишь то, что выдерживает проверку.' },
    ],
  },
  ...ENGLISH_EXTRA_DIALOGUES.map((d) => ({
    id: d.id,
    cefr: d.level as CefrLevel,
    title: d.title,
    situation: d.situation,
    keyPhrases: d.keyPhrases.map((k) => ({ en: k.text, ru: k.ru })),
    lines: d.lines.map((l) => ({ speaker: l.speaker, name: l.name, en: l.text, ru: l.ru })),
  })),
];
