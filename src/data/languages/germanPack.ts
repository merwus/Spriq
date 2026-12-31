import { withFieldwork } from './fieldwork.ts';
import { cases } from './deFieldwork.ts';
import { WORLD_LANGS_META, type WorldLanguagePack } from './types.ts';

const meta = WORLD_LANGS_META.find((m) => m.id === 'de')!;

export const GERMAN_PACK: WorldLanguagePack = withFieldwork({
  meta,
  vocabUrl: '/data/vocab/de_vocab.json',
  units: [
    {
      id: 'de_a0',
      level: 'A0',
      title: 'Первые шаги и звуки',
      subtitle: 'Алфавит, умлауты ä ö ü ß, приветствия и sein / haben',
      color: '#b45309',
      softBg: 'rgba(180,83,9,0.10)',
      border: 'rgba(180,83,9,0.30)',
      grammarGuide: [
        {
          title: 'Порядок слов V2 (глагол всегда на 2-м месте)',
          formula: 'Subjekt + Verb + Rest | Zeit + Verb + Subjekt',
          explanation: 'В немецком повествовательном предложении спрягаемый глагол жёстко занимает вторую смысловую позицию.',
          examples: [
            { target: 'Ich lerne heute Deutsch.', ru: 'Я учу сегодня немецкий.' },
            { target: 'Heute lerne ich Deutsch.', ru: 'Сегодня я учу немецкий.' },
          ],
          commonMistake: { wrong: 'Heute ich lerne Deutsch.', right: 'Heute lerne ich Deutsch.', why: 'После обстоятельства времени глагол ставится перед подлежащим.' },
        },
        {
          title: 'Базовый глагол sein (быть) в настоящем времени',
          formula: 'ich bin • du bist • er/sie/es ist • wir sind • ihr seid • sie/Sie sind',
          explanation: 'Уважительная форма «Вы» (Sie) всегда пишется с заглавной буквы и требует формы множественного числа.',
          examples: [
            { target: 'Wie heißen Sie? — Ich bin Anna.', ru: 'Как вас зовут? — Я Анна.' },
          ],
        },
      ],
      lessons: [
        {
          id: 'de_a0_l1',
          title: 'Приветствия и знакомство',
          desc: 'Вежливые фразы, sein и порядок V2',
          xp: 25,
          exercises: [
            { id: 'de_a0_1', type: 'match', prompt: 'Соедините немецкие фразы с переводом', pairs: [{ target: 'Guten Morgen', ru: 'Доброе утро' }, { target: 'Danke schön', ru: 'Большое спасибо' }, { target: 'Entschuldigung', ru: 'Извините' }, { target: 'Auf Wiedersehen', ru: 'До свидания' }], explanation: 'В Германии существительные всегда пишутся с заглавной буквы.' },
            { id: 'de_a0_2', type: 'fill', prompt: 'Вставьте форму глагола sein', sentence: 'Ich ___ aus Kasachstan.', answer: 'bin', translationRu: 'Я из Казахстана.', explanation: 'С местоимением ich используется форма bin.' },
            { id: 'de_a0_3', type: 'order', prompt: 'Соберите предложение по правилу V2', translationRu: 'Сегодня я учу немецкий.', tokens: ['Heute', 'lerne', 'ich', 'Deutsch'], explanation: 'Глагол lerne стоит строго на 2-й позиции.' },
            { id: 'de_a0_4', type: 'speak', prompt: 'Произнесите приветствие вслух', phrase: 'Guten Tag, ich heiße Alex.', translationRu: 'Добрый день, меня зовут Алекс.', explanation: 'Буква ß читается как глухое долгое «с».' },
          ],
        },
      ],
    },
    {
      id: 'de_a1',
      level: 'A1',
      title: 'Род и винительный падеж',
      subtitle: 'der / die / das, Akkusativ и повседневные дела',
      color: '#c2410c',
      softBg: 'rgba(194,65,12,0.10)',
      border: 'rgba(194,65,12,0.30)',
      grammarGuide: [
        {
          title: 'Три рода и главные суффиксы существительных',
          formula: 'der: -er, -ling, -ig | die: -ung, -heit, -keit, -schaft, -ion | das: -chen, -lein, -ment',
          explanation: 'Всегда учите существительное вместе с артиклем: der Tisch, die Lampe, das Buch.',
          examples: [
            { target: 'die Zeitung (ж.р.), das Mädchen (ср.р.), der Lehrer (м.р.)', ru: 'газета, девочка, учитель' },
          ],
        },
        {
          title: 'Akkusativ меняет только мужской род',
          formula: 'der → den | ein → einen | kein → keinen (die/das без изменений)',
          explanation: 'После глаголов haben, kaufen, suchen, brauchen прямое дополнение стоит в Akkusativ.',
          examples: [
            { target: 'Ich habe einen Bruder und eine Schwester.', ru: 'У меня есть брат и сестра.' },
          ],
          commonMistake: { wrong: 'Ich trinke ein Kaffee.', right: 'Ich trinke einen Kaffee.', why: 'Kaffee — мужского рода (der Kaffee), в Akkusativ: einen.' },
        },
      ],
      lessons: [
        {
          id: 'de_a1_l1',
          title: 'Покупки, еда и Akkusativ',
          desc: 'Заказ в кафе и правильные артикли',
          xp: 30,
          exercises: [
            { id: 'de_a1_1', type: 'choice', prompt: 'Выберите верный артикль в Akkusativ', targetText: 'Ich kaufe ___ Apfel.', options: ['ein', 'einen', 'eine', 'einem'], correctIndex: 1, explanation: 'der Apfel → Akkusativ → einen Apfel.' },
            { id: 'de_a1_2', type: 'listen', prompt: 'Прослушайте и выберите перевод', targetText: 'Ich möchte einen Kaffee, bitte.', options: ['Я бы хотел кофе, пожалуйста', 'Я плачу картой', 'Счёт, пожалуйста', 'Где вокзал?'], correctIndex: 0, explanation: 'Ich möchte… — вежливая форма «я хотел бы…».' },
            { id: 'de_a1_3', type: 'fill', prompt: 'Вставьте отрицание nicht или kein', sentence: 'Ich habe ___ Zeit.', answer: 'keine', translationRu: 'У меня нет времени.', explanation: 'Существительное die Zeit без артикля отрицается через keine.' },
            { id: 'de_a1_4', type: 'speak', prompt: 'Сделайте заказ вслух', phrase: 'Ich hätte gern ein Wasser, bitte.', translationRu: 'Мне бы воды, пожалуйста.', explanation: 'Очень естественная формула в кафе и ресторанах Германии.' },
          ],
        },
      ],
    },
    {
      id: 'de_a2',
      level: 'A2',
      title: 'Прошлое и отделяемые приставки',
      subtitle: 'Perfekt (haben/sein), рамка предложения и модальные глаголы',
      color: '#a16207',
      softBg: 'rgba(161,98,7,0.10)',
      border: 'rgba(161,98,7,0.30)',
      grammarGuide: [
        {
          title: 'Perfekt: рамочная конструкция разговорного прошлого',
          formula: 'haben/sein (позиция 2) + … + Partizip II (в самом конце!)',
          explanation: 'Глаголы движения/смены состояния (gehen, fahren, fliegen, aufstehen) и sein/bleiben образуют Perfekt с sein.',
          examples: [
            { target: 'Ich bin gestern nach Berlin gefahren.', ru: 'Вчера я поехал в Берлин.' },
          ],
        },
        {
          title: 'Отделяемые приставки (aufstehen, einkaufen, anrufen)',
          formula: 'Ich stehe jeden Tag um 7 Uhr auf.',
          explanation: 'Ударная приставка уходит в самый конец простого предложения.',
          examples: [
            { target: 'Rufst du mich heute Abend an?', ru: 'Ты позвонишь мне сегодня вечером?' },
          ],
        },
      ],
      lessons: [
        {
          id: 'de_a2_l1',
          title: 'Рассказ о вчерашнем дне',
          desc: 'Perfekt с haben и sein',
          xp: 35,
          exercises: [
            { id: 'de_a2_1', type: 'choice', prompt: 'Выберите вспомогательный глагол', targetText: 'Wir ___ spät nach Hause gekommen.', options: ['haben', 'sind', 'werden', 'hatten'], correctIndex: 1, explanation: 'kommen обозначает движение → Perfekt с sein (wir sind).' },
            { id: 'de_a2_2', type: 'order', prompt: 'Постройте рамочную конструкцию', translationRu: 'Я встаю в семь утра.', tokens: ['Ich', 'stehe', 'um', 'sieben', 'Uhr', 'auf'], explanation: 'Отделяемая приставка auf уходит в конец.' },
            { id: 'de_a2_3', type: 'speak', prompt: 'Произнесите фразу о поездке', phrase: 'Letzte Woche bin ich mit dem Zug gefahren.', translationRu: 'На прошлой неделе я ездил на поезде.', explanation: 'mit dem Zug — Dativ мужского/среднего рода.' },
          ],
        },
      ],
    },
    {
      id: 'de_b1',
      level: 'B1',
      title: 'Придаточные и падежи',
      subtitle: 'weil / dass / wenn, Dativ, предлоги с двойным управлением',
      color: '#0f766e',
      softBg: 'rgba(15,118,110,0.10)',
      border: 'rgba(15,118,110,0.30)',
      grammarGuide: [
        {
          title: 'Nebensatz: в придаточном глагол уходит в конец',
          formula: '…, weil/dass/wenn + Subjekt + … + Verb (в конце!)',
          explanation: 'Перед союзами weil, dass, wenn, obwohl в немецком всегда ставится запятая.',
          examples: [
            { target: 'Ich lerne Deutsch, weil ich in Berlin arbeiten möchte.', ru: 'Я учу немецкий, потому что хочу работать в Берлине.' },
          ],
        },
        {
          title: 'Wechselpräpositionen (in, an, auf, unter…): Wo? vs Wohin?',
          formula: 'Wo? (где) → Dativ | Wohin? (куда) → Akkusativ',
          explanation: 'Состояние покоя требует Dativ (dem/der/den+n), направление — Akkusativ (den/die/das).',
          examples: [
            { target: 'Das Buch liegt auf dem Tisch. Ich lege es auf den Tisch.', ru: 'Книга лежит на столе (Dativ). Я кладу её на стол (Akkusativ).' },
          ],
        },
      ],
      lessons: [
        {
          id: 'de_b1_l1',
          title: 'Причины, планы и Wechselpräpositionen',
          desc: 'Порядок слов в придаточных weil и dass',
          xp: 40,
          exercises: [
            { id: 'de_b1_1', type: 'choice', prompt: 'Выберите верный порядок с weil', options: ['…, weil ich habe keine Zeit.', '…, weil ich keine Zeit habe.', '…, weil habe ich keine Zeit.', '…, weil Zeit ich keine habe.'], correctIndex: 1, explanation: 'В придаточном с weil спрягаемый глагол ставится строго в конец.' },
            { id: 'de_b1_2', type: 'fill', prompt: 'Поставьте артикль в Dativ (Wo?)', sentence: 'Die Tasche steht unter ___ Tisch.', answer: 'dem', translationRu: 'Сумка стоит под столом.', explanation: 'Вопрос «где?» → Dativ от der Tisch → dem.' },
            { id: 'de_b1_3', type: 'speak', prompt: 'Произнесите аргумент вслух', phrase: 'Obwohl es regnet, gehen wir spazieren.', translationRu: 'Хотя идёт дождь, мы идём гулять.', explanation: 'Запомните инверсию глагола gehen сразу после запятой!' },
          ],
        },
      ],
    },
    {
      id: 'de_b2',
      level: 'B2',
      title: 'Konjunktiv II, Passiv и Genitiv',
      subtitle: 'Гипотезы, деловой стиль, пассивный залог и связки',
      color: '#1d4ed8',
      softBg: 'rgba(29,78,216,0.10)',
      border: 'rgba(29,78,216,0.30)',
      grammarGuide: [
        {
          title: 'Vorgangspassiv (werden + Partizip II)',
          formula: 'Der Vertrag wird morgen unterschrieben.',
          explanation: 'В прошедшем Präteritum: wurde + Partizip II. Часто используется в отчётах и новостях.',
          examples: [
            { target: 'Das Gebäude wurde im Jahr 1905 gebaut.', ru: 'Здание было построено в 1905 году.' },
          ],
        },
        {
          title: 'Konjunktiv II для вежливости и нереальных условий',
          formula: 'würde + Infinitiv | hätte / wäre / könnte',
          explanation: 'Если бы я имел больше времени: Wenn ich mehr Zeit hätte, würde ich mehr lesen.',
          examples: [
            { target: 'Könnten Sie mir bitte weiterhelfen?', ru: 'Не могли бы вы мне помочь?' },
          ],
        },
      ],
      lessons: [
        {
          id: 'de_b2_l1',
          title: 'Деловое общение и гипотезы',
          desc: 'Вежливый Konjunktiv II и пассив',
          xp: 45,
          exercises: [
            { id: 'de_b2_1', type: 'fill', prompt: 'Вставьте форму глагола werden в Passiv', sentence: 'Die E-Mail ___ sofort beantwortet.', answer: 'wird', translationRu: 'На письмо отвечают сразу.', explanation: 'Настоящее время Vorgangspassiv: wird + Partizip II.' },
            { id: 'de_b2_2', type: 'choice', prompt: 'Выберите верную пару Konjunktiv II', targetText: 'Wenn ich du ___, ___ ich das Angebot annehmen.', options: ['bin / werde', 'wäre / würde', 'war / habe', 'sei / hätte'], correctIndex: 1, explanation: 'Нереальное условие требует wäre и würde + Infinitiv.' },
          ],
        },
      ],
    },
    {
      id: 'de_c1',
      level: 'C1',
      title: 'Академический и точный стиль',
      subtitle: 'Nominalstil, Konjunktiv I, сложные союзы и оттенки модальных частиц',
      color: '#6d28d9',
      softBg: 'rgba(109,40,217,0.10)',
      border: 'rgba(109,40,217,0.30)',
      grammarGuide: [
        {
          title: 'Nominalstil в деловых и научных текстах',
          formula: 'aufgrund + Genitiv | trotz + Genitiv | zwecks + Genitiv',
          explanation: 'Официальные тексты заменяют придаточные плотными именными группами с родительным падежом.',
          examples: [
            { target: 'Aufgrund des starken Regens wurde das Spiel verschoben.', ru: 'Из-за сильного дождя матч перенесли.' },
          ],
        },
      ],
      lessons: [
        {
          id: 'de_c1_l1',
          title: 'Аналитический немецкий C1',
          desc: 'Союзы, косвенная речь и модальные частицы',
          xp: 55,
          exercises: [
            { id: 'de_c1_1', type: 'choice', prompt: 'Выберите предлог, требующий Genitiv', targetText: '___ der hohen Kosten investierte die Firma weiter.', options: ['Weil', 'Trotz', 'Obwohl', 'Sondern'], correctIndex: 1, explanation: 'trotz в литературном языке управляет Genitiv.' },
            { id: 'de_c1_2', type: 'speak', prompt: 'Произнесите формулировку C1', phrase: 'Meines Erachtens bedarf dieser Vorschlag einer gründlichen Prüfung.', translationRu: 'По моему мнению, это предложение требует тщательной проверки.', explanation: 'Классический академический оборот с Genitiv.' },
          ],
        },
      ],
    },
  ],
  dialogues: [
    {
      id: 'de_dlg_a1',
      level: 'A1',
      title: 'В пекарне в Мюнхене',
      situation: 'Заказ выпечки и кофе, вежливые формулы',
      keyPhrases: [{ text: 'Ich hätte gern…', ru: 'Я бы хотел…' }, { text: 'Sonst noch etwas?', ru: 'Что-нибудь ещё?' }],
      lines: [
        { speaker: 'A', name: 'Verkäuferin', text: 'Guten Morgen! Was darf es sein?', ru: 'Доброе утро! Что вам подать?' },
        { speaker: 'B', name: 'Lukas', text: 'Guten Morgen! Ich hätte gern eine Brezel und einen Kaffee.', ru: 'Доброе утро! Мне, пожалуйста, брецель и кофе.' },
        { speaker: 'A', name: 'Verkäuferin', text: 'Zum Mitnehmen oder zum Hieressen?', ru: 'С собой или здесь?' },
        { speaker: 'B', name: 'Lukas', text: 'Zum Mitnehmen, bitte. Wie viel macht das?', ru: 'С собой, пожалуйста. Сколько с меня?' },
      ],
    },
    {
      id: 'de_dlg_b1',
      level: 'B1',
      title: 'Аренда квартиры в Берлине',
      situation: 'Уточнение цены (Kaltmiete vs Warmmiete) и сроков',
      keyPhrases: [{ text: 'inklusive Nebenkosten', ru: 'включая коммунальные платежи' }],
      lines: [
        { speaker: 'A', name: 'Mieter', text: 'Guten Tag, ist die Zweizimmerwohnung noch frei?', ru: 'Добрый день, двухкомнатная квартира ещё свободна?' },
        { speaker: 'B', name: 'Vermieter', text: 'Ja, die Warmmiete beträgt 980 Euro inklusive Nebenkosten.', ru: 'Да, полная аренда составляет 980 евро с учётом коммунальных.' },
        { speaker: 'A', name: 'Mieter', text: 'Kann ich die Wohnung am Samstag besichtigen?', ru: 'Можно посмотреть квартиру в субботу?' },
      ],
    },
  ],
  readings: [
    {
      id: 'de_rd_a1',
      level: 'A1',
      title: 'Ein Tag in Hamburg',
      genre: 'Путевая заметка',
      text: 'Heute besuche ich Hamburg. Morgens fahre ich mit der U-Bahn zum Hafen. Das Wetter ist windig, aber die Sonne scheint. Am Mittag esse ich ein Fischbrötchen und trinke einen heißen Tee.',
      translationRu: 'Сегодня я посещаю Гамбург. Утром еду на метро в порт. Погода ветреная, но светит солнце. Днём я ем булочку с рыбой и пью горячий чай.',
      glossary: [{ term: 'der Hafen', ru: 'порт / гавань' }, { term: 'die U-Bahn', ru: 'метро' }, { term: 'windig', ru: 'ветреный' }],
      questions: [
        { prompt: 'Wie fährt der Autor zum Hafen?', options: ['Mit dem Taxi', 'Mit der U-Bahn', 'Zu Fuß', 'Mit dem Fahrrad'], correctIndex: 1, explanation: '“Morgens fahre ich mit der U-Bahn zum Hafen.”' },
      ],
    },
    {
      id: 'de_rd_b1',
      level: 'B1',
      title: 'Warum Pünktlichkeit in Deutschland wichtig ist',
      genre: 'Культурная заметка',
      text: 'In Deutschland gilt Pünktlichkeit als Zeichen von Respekt. Wer sich um mehr als zehn Minuten verspätet, ruft normalerweise kurz an oder schreibt eine Nachricht. So können alle Beteiligten ihre Zeit zuverlässig planen.',
      translationRu: 'В Германии пунктуальность считается знаком уважения. Тот, кто опаздывает больше чем на десять минут, обычно звонит или пишет сообщение, чтобы все могли надёжно планировать время.',
      glossary: [{ term: 'die Pünktlichkeit', ru: 'пунктуальность' }, { term: 'sich verspäten', ru: 'опаздывать' }],
      questions: [
        { prompt: 'Was macht man üblicherweise bei 15 Minuten Verspätung?', options: ['Nichts sagen', 'Kurz anrufen oder schreiben', 'Den Termin vergessen', 'Sofort abreisen'], correctIndex: 1, explanation: 'Нужно предупредить звонком или сообщением.' },
      ],
    },
  ],
  writings: [
    {
      id: 'de_wr_a1',
      level: 'A1',
      title: 'Представьтесь по-немецки',
      scenario: 'Напишите 4 предложения: имя, откуда вы, где живёте и что любите делать.',
      minWords: 18,
      targetKeywords: ['ich heiße', 'ich wohne', 'ich'],
      rubricChecklist: ['Соблюдено правило V2 (глагол на 2-м месте)', 'Все существительные с заглавной буквы', 'Есть связка и хобби'],
      modelAnswer: 'Hallo! Ich heiße Timur und ich komme aus Moskau. Ich wohne jetzt in München. In meiner Freizeit lerne ich Deutsch und spiele Schach.',
      modelTranslationRu: 'Привет! Меня зовут Тимур, я из Москвы. Сейчас я живу в Мюнхене. В свободное время учу немецкий и играю в шахматы.',
    },
    {
      id: 'de_wr_b1',
      level: 'B1',
      title: 'Письмо с переносом встречи',
      scenario: 'Вежливо перенесите рабочую встречу: объясните причину с weil и предложите новый день.',
      minWords: 25,
      targetKeywords: ['weil', 'können', 'leider'],
      rubricChecklist: ['В придаточном с weil глагол в самом конце', 'Вежливое обращение Sie', 'Предложена конкретная альтернатива'],
      modelAnswer: 'Guten Tag Frau Weber, leider muss ich unseren Termin verschieben, weil mein Zug Verspätung hat. Können wir uns stattdessen am Donnerstag um 14 Uhr treffen?',
      modelTranslationRu: 'Добрый день, госпожа Вебер, к сожалению, я должен перенести нашу встречу, потому что поезд опаздывает. Можем встретиться в четверг в 14:00?',
    },
  ],
  placement: [
    { id: 'de_p1', level: 'A0', prompt: 'Выберите верную форму sein', sentence: 'Wir ___ Freunde.', options: ['bin', 'bist', 'ist', 'sind'], correctIndex: 3, explanation: 'wir sind.' },
    { id: 'de_p2', level: 'A1', prompt: 'Артикль в Akkusativ', sentence: 'Ich trinke ___ Tee.', options: ['ein', 'einen', 'eine', 'einem'], correctIndex: 1, explanation: 'der Tee → einen Tee.' },
    { id: 'de_p3', level: 'A2', prompt: 'Perfekt глагола fahren', sentence: 'Er ___ nach Köln gefahren.', options: ['hat', 'ist', 'wird', 'war'], correctIndex: 1, explanation: 'fahren — глагол движения → sein (ist).' },
    { id: 'de_p4', level: 'B1', prompt: 'Порядок с союзом weil', options: ['weil ich müde bin', 'weil bin ich müde', 'weil ich bin müde', 'weil müde bin ich'], correctIndex: 0, explanation: 'В Nebensatz глагол уходит в конец.' },
    { id: 'de_p5', level: 'B2', prompt: 'Выберите форму Vorgangspassiv', sentence: 'Der Bericht ___ gerade geschrieben.', options: ['ist', 'wird', 'hat', 'sein'], correctIndex: 1, explanation: 'wird + Partizip II.' },
    { id: 'de_p6', level: 'C1', prompt: 'Предлог Genitiv', sentence: '___ des Regens fand das Konzert statt.', options: ['Trotz', 'Weil', 'Aber', 'Wenn'], correctIndex: 0, explanation: 'trotz + Genitiv.' },
  ],
  specialDrill: [
    { id: 'de_g1', prompt: 'Выберите род', word: 'Zeitung', ru: 'газета', options: ['der', 'die', 'das'], correctIndex: 1, explanation: 'Суффикс -ung ВСЕГДА женского рода (die).' },
    { id: 'de_g2', prompt: 'Выберите род', word: 'Mädchen', ru: 'девочка', options: ['der', 'die', 'das'], correctIndex: 2, explanation: 'Уменьшительный суффикс -chen ВСЕГДА среднего рода (das).' },
    { id: 'de_g3', prompt: 'Выберите род', word: 'Freiheit', ru: 'свобода', options: ['der', 'die', 'das'], correctIndex: 1, explanation: 'Суффиксы -heit / -keit ВСЕГДА женского рода (die).' },
    { id: 'de_g4', prompt: 'Выберите род', word: 'Lehrer', ru: 'учитель', options: ['der', 'die', 'das'], correctIndex: 0, explanation: 'Профессии на -er мужского рода (der).' },
    { id: 'de_g5', prompt: 'Выберите род', word: 'Dokument', ru: 'документ', options: ['der', 'die', 'das'], correctIndex: 2, explanation: 'Заимствования на -ment почти всегда среднего рода (das).' },
    { id: 'de_g6', prompt: 'Выберите род', word: 'Bahnhof', ru: 'вокзал', options: ['der', 'die', 'das'], correctIndex: 0, explanation: 'Род сложного слова определяет последнее слово: der Hof → der Bahnhof.' },
    { id: 'de_g7', prompt: 'Выберите род', word: 'Wissenschaft', ru: 'наука', options: ['der', 'die', 'das'], correctIndex: 1, explanation: 'Суффикс -schaft ВСЕГДА женского рода (die).' },
    { id: 'de_g8', prompt: 'Выберите род', word: 'Information', ru: 'информация', options: ['der', 'die', 'das'], correctIndex: 1, explanation: 'Суффикс -ion ВСЕГДА женского рода (die).' },
  ],
}, cases);
