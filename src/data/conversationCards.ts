/** Original, deliberately narrow phrase patterns. A match is evidence for one construction, not fluency. */
export type TalkLanguage='en'|'de'|'fr'|'es'|'zh';
export type PromptPair=readonly [prompt:string,keys:string];
export interface TalkCard {id:string;language:TalkLanguage;label:string;pattern:RegExp;form:string;tip:string;error:boolean;practice:readonly [PromptPair,PromptPair,PromptPair]}
type Rules=readonly [id:string,label:string,pattern:RegExp,form:string,tip:string,practice:readonly [PromptPair,PromptPair,PromptPair]][];
const en:Rules=[
 ['agree','Выразить согласие',/^i am agree(?: with you)?$/iu,'I agree','Agree уже глагол: форма am перед ним не нужна.',[['На совещании: I ___ with your idea.','agree'],['При обсуждении маршрута: We ___ with our guide.','agree'],['В классе: She ___ with the teacher.','agrees']]],
 ['age','Сказать, сколько лет',/^i have (\d{1,2}) years(?: old)?$/iu,'I am $1 years old','О возрасте в английском говорят с be, а не с have.',[['При записи в клуб: I ___ eighteen years old.','am'],['О брате: He ___ ten years old.','is'],['О двух друзьях: They ___ twenty years old.','are']]],
 ['third','Третье лицо',/^(?:she|he) go to (?:school|work)$/iu,'$&','В Present Simple при he/she форма глагола go — goes.',[['О сотруднице: She ___ to work at nine. (go)','goes'],['О соседе: He ___ to school by bus. (go)','goes'],['О нас двоих: We ___ there on Fridays. (go)','go']]],
 ['want','Инфинитив после want',/^i want learn (?:english|german|french|spanish|chinese)$/iu,'$&','Когда после want идёт другой глагол, нужен to + глагол.',[['В магазине: I want ___ try this on.','to'],['В аэропорту: We want ___ change our seats.','to'],['В школе: She wants ___ ask a question.','to']]],
 ['request','Вежливо попросить',/^(?:i would|i['’]d) like (?:some |a |an )?[\p{L} -]{1,30}(?:,? please)?$/iu,'','I would like… — вежливое начало просьбы; остальную грамматику эта проверка не оценивает.',[['В отеле: I ___ like a quiet room.','would'],['В кассе: We would ___ two tickets.','like'],['В библиотеке: I would like ___ borrow this book.','to']]],
 ['intro','Представиться',/^my name is [\p{L}\p{M} -]{1,35}$/iu,'','My name is… подходит, чтобы представиться.',[['На встрече: My ___ is Sam.','name'],['В письме: My name ___ Ana.','is'],['Познакомьте коллегу: His ___ is Ben.','name']]],
];
const enExtra:Rules=[
 ['past','Говорить о прошлом',/^i goed (?:home|to work|to school|there) yesterday$/iu,'$&','В Past Simple глагол go имеет форму went.',[['После поездки: We ___ home yesterday. (go)','went'],['На работе: He ___ to school last year. (go)','went'],['В дневнике: I ___ there on Monday. (go, прошедшее)','went']]],
 ['student','Назвать профессию или роль',/^i am (?:student|teacher|doctor|engineer)$/iu,'$&','Перед исчисляемым названием роли в единственном числе нужен артикль: a teacher, an engineer.',[['На конференции: I am ___ engineer. (a / an)','an'],['В университете: She is ___ teacher. (a / an)','a'],['На работе: He is ___ architect. (a / an)','an']]],
 ['clarify','Попросить повторить',/^(?:could|can) you (?:please )?(?:repeat that|say that again)(?:,? please)?$/iu,'','Could you say that again? помогает переспросить, когда вы не расслышали собеседника.',[['На экскурсии: Could you ___ that again? (say / tell)','say'],['На встрече: Could ___ repeat the date? (you / your)','you'],['В кассе: Can you ___ the price? (repeat / again)','repeat']]],
];
const de:Rules=[
 ['age','Сказать, сколько лет',/^ich habe (\d{1,2}) jahre(?: alt)?$/iu,'Ich bin $1 Jahre alt','Для возраста по-немецки используют sein, а не haben.',[['В спортклубе: Ich ___ zwanzig Jahre alt.','bin'],['О сестре: Sie ___ zwölf Jahre alt.','ist'],['О друзьях: Wir ___ gleich alt.','sind']]],
 ['agree','Выразить согласие',/^ich bin stimme zu$/iu,'Ich stimme zu','Zustimmen — отделяемый глагол, отдельный bin здесь не нужен.',[['На встрече: Ich stimme dem Vorschlag ___.','zu'],['В команде: Wir ___ dem Plan zu. (zustimmen)','stimmen'],['Коллега говорит: Er ___ dir zu. (zustimmen)','stimmt']]],
 ['request','Вежливо попросить',/^ich möchte (?:bitte )?.{1,45}$/iu,'','Ich möchte… — подходящее вежливое начало просьбы.',[['В гостинице: Ich ___ ein Zimmer buchen. (mögen, вежливая просьба)','möchte'],['В кафе: Wir ___ bitte bezahlen. (mögen, вежливая просьба)','möchten'],['У кассы: Ich möchte ___ Fahrkarte. (eine)','eine']]],
 ['intro','Представиться',/^ich hei(?:ß|ss)e [\p{L}\p{M} -]{1,35}$/iu,'','Ich heiße… — естественный способ назвать своё имя.',[['Новая группа: Ich ___ Mia. (heißen)','heiße|heisse'],['Знакомство: Wie ___ du? (heißen)','heißt|heisst'],['В офисе: Er ___ Max. (heißen)','heißt|heisst']]],
 ['motion','Глагол после модального',/^ich kann (?:deutsch|englisch) spreche$/iu,'$&','После kann смысловой глагол остаётся в инфинитиве: sprechen.',[['В школе: Ich kann Deutsch ___. (sprechen)','sprechen'],['В поездке: Wir können heute ___. (kommen)','kommen'],['В офисе: Sie kann gut ___. (schreiben)','schreiben']]],
];
const deExtra:Rules=[
 ['place','Положение в пространстве',/^ich wohne in berlin seit ein jahr$/iu,'Ich wohne seit einem Jahr in Berlin','Seit с промежутком времени требует Dativ: seit einem Jahr.',[['На собеседовании: seit ___ Monat (ein, Dativ)','einem'],['О курсах: seit ___ Woche (eine, Dativ)','einer'],['О переезде: seit zwei ___. (Jahr, Dativ Plural)','Jahren']]],
 ['clarify','Попросить повторить',/^können sie das (?:bitte )?wiederholen$/iu,'','Können Sie das bitte wiederholen? — вежливая просьба повторить.',[['На уроке: Können Sie die Frage bitte ___? (wiederholen)','wiederholen'],['На вокзале: ___ Sie das bitte wiederholen? (können)','Können'],['Дружеская просьба: ___ du das wiederholen? (können)','Kannst']]],
];
const fr:Rules=[
 ['age','Сказать, сколько лет',/^je suis (\d{1,2}) ans$/iu,"J’ai $1 ans",'Во французском возраст выражают через avoir.',[['В анкете: J’___ vingt ans.','ai'],['О сестре: Elle ___ quinze ans.','a'],['О группе: Nous ___ dix-huit ans.','avons']]],
 ['need','Выразить потребность',/^je suis besoin de .{1,40}$/iu,'$&','Конструкция — avoir besoin de, не être besoin de.',[['На вокзале: J’___ besoin d’un billet.','ai'],['В аудитории: Nous ___ besoin de papier.','avons'],['В дороге: Il ___ besoin d’un plan.','a']]],
 ['request','Вежливо попросить',/^je voudrais .{1,55}$/iu,'','Je voudrais… — вежливая просьба в условном наклонении.',[['В гостинице: Je ___ une chambre. (vouloir, conditionnel)','voudrais'],['В кассе: Nous ___ deux places. (vouloir, conditionnel)','voudrions'],['В библиотеке: Elle ___ un livre. (vouloir, conditionnel)','voudrait']]],
 ['intro','Представиться',/^je m['’]appelle [\p{L}\p{M} -]{1,35}$/iu,'','Je m’appelle… — обычная форма знакомства.',[['В группе: Je m’___ Lina. (s’appeler)','appelle'],['О коллеге: Il s’___ Marc. (s’appeler)','appelle'],['Знакомство на «ты»: Tu t’___ comment ? (s’appeler)','appelles']]],
 ['agree','Выразить согласие',/^(?:j['’]ai|je ai) d['’ ]accord$/iu,"Je suis d’accord",'Устойчивое выражение — être d’accord; d’ пишется с апострофом.',[['На семинаре: Nous ___ d’accord.','sommes'],['В споре: Tu ___ d’accord ?','es'],['В письме: Je ___ d’accord avec vous.','suis']]],
];
const frExtra:Rules=[
 ['plural','Подлежащее и число',/^nous est (?:ici|prêts|ensemble)$/iu,'$&','При nous глагол être принимает форму sommes.',[['На встрече: Nous ___ prêts. (être)','sommes'],['На вокзале: Ils ___ ici. (être)','sont'],['В гостинице: Vous ___ ensemble. (être)','êtes']]],
 ['clarify','Попросить повторить',/^(?:pouvez-vous répéter|vous pouvez répéter)(?:,? s['’]il vous plaît)?$/iu,'','Pouvez-vous répéter ? — вежливая просьба повторить.',[['На экскурсии: Pouvez-___ répéter ?','vous'],['В аэропорту: Pourriez-vous ___ la porte ? (répéter)','répéter'],['Другу: ___-tu répéter ? (pouvoir, présent)','Peux']]],
];
const es:Rules=[
 ['age','Сказать, сколько лет',/^soy (\d{1,2}) años$/iu,'Tengo $1 años','Возраст по-испански выражают с tener.',[['В лагере: Yo ___ dieciséis años.','tengo'],['О сестре: Ella ___ diez años.','tiene'],['О группе: Nosotros ___ veinte años.','tenemos']]],
 ['like','Согласование с gustar',/^me gusta (?:los libros|las películas|los deportes)$/iu,'$&','При названии нескольких предметов gustar принимает форму gustan.',[['В магазине: Me ___ estos zapatos. (gustar)','gustan'],['О фильме: Me ___ esta película. (gustar)','gusta'],['О досуге: Nos ___ los juegos. (gustar)','gustan']]],
 ['need','Инфинитив после poder',/^puedo hablo (?:español|inglés)$/iu,'$&','После puedo ставят инфинитив hablar.',[['На работе: Puedo ___ mañana. (venir)','venir'],['В банке: Podemos ___ aquí. (pagar)','pagar'],['На экскурсии: Ella puede ___ español. (hablar)','hablar']]],
 ['request','Вежливо попросить',/^(?:yo )?quisiera .{1,55}$/iu,'','Quisiera… — вежливое начало просьбы.',[['В отеле: ___ una habitación. (querer, форма на -iera, yo)','quisiera'],['На вокзале: Quisiera ___ billete. (неопределённый артикль)','un'],['В ресторане: Quisiera ___ mesa. (неопределённый артикль)','una']]],
 ['intro','Представиться',/^me llamo [\p{L}\p{M} -]{1,35}$/iu,'','Me llamo… — подходящая формула знакомства.',[['В группе: Me ___ Ana. (llamarse)','llamo'],['О коллеге: Se ___ Luis. (llamarse)','llama'],['На встрече: ¿Cómo te ___? (llamarse)','llamas']]],
];
const esExtra:Rules=[
 ['origin','Назвать происхождение',/^estoy de (?:madrid|españa|méxico|chile)$/iu,'$&','Для происхождения используют ser de: Soy de Madrid.',[['В новой школе: Ellas ___ de Lima. (ser)','son'],['В группе: Nosotros ___ de Chile. (ser)','somos'],['При встрече: ¿De dónde ___ tú? (ser)','eres']]],
 ['clarify','Попросить повторить',/^¿?(?:puede|puedes) repetir(?:lo)?(?:,? por favor)?$/iu,'','¿Puede repetirlo, por favor? помогает вежливо переспросить.',[['На экскурсии: ¿Puede ___ la hora? (repetir)','repetir'],['В офисе: ¿___ usted repetirlo? (poder, presente)','Puede'],['Другу: ¿___ tú repetirlo? (poder, presente)','Puedes']]],
];
const zh:Rules=[
 ['age','Сказать, сколько лет',/^我是([一二三四五六七八九十两兩零〇\d]{1,4})[岁歲]$/u,'我$1岁','В обычной фразе о возрасте достаточно числа и 岁, связка 是 не нужна.',[['О сестре: 她十五___。(единица возраста)','岁|歲'],['О друзьях: 他们二十___。','岁|歲'],['На занятии: 你几___？','岁|歲']]],
 ['neg','Отрицание прошедшего действия',/^我不去了学校了$/u,'我没去学校','Если вы имеете в виду «я не пошёл в школу», используют 没(有)去; значение исходной фразы лучше уточнить.',[['Вчера не пришёл: 我昨天___来。 (没 / 不)','没|沒|没有|沒有'],['Вчера не купили: 我们昨天___买票。 (没 / 不)','没|沒|没有|沒有'],['О привычке: 我通常___喝咖啡。 (没 / 不)','不']]],
 ['like','Назвать предпочтение',/^我喜[欢歡].{1,12}$/u,'','我喜欢… вводит то, что вам нравится; это разбор конструкции, а не произношения.',[['О досуге: 我喜___看书。 (дополните 喜欢)','欢|歡'],['О спорте: 她___欢游泳。','喜'],['О музыке: 我们喜___音乐。','欢|歡']]],
 ['request','Я хотел бы…',/^我想(?:要|买|買|去|喝|吃|学|學).{1,16}$/u,'','我想… подходит для выражения желания или намерения.',[['В кафе: 我___喝茶。 (хочу, 想 / 在)','想'],['В магазине: 她___买一本书。 (хочет, 想 / 是)','想'],['В поездке: 我们___去车站。 (хотим, 想 / 从)','想']]],
 ['intro','Представиться',/^我叫[\p{Script=Han}\p{Script=Latin} ·]{1,12}$/u,'','我叫… используется, чтобы назвать своё имя.',[['Знакомство: 我___小李。 («меня зовут», 叫 / 看)','叫'],['Новый коллега: 他___王明。 («его зовут», 叫 / 有)','叫'],['На уроке: 你___什么名字？','叫']]],
];
const zhExtra:Rules=[
 ['time','Сказать, когда произошло действие',/^我去学校昨天了$/u,'我昨天去学校了','Указание времени часто ставят перед сказуемым: 我昨天去学校了。', [['Во фразе 我___去了北京 вставьте «вчера».','昨天'],['Во фразе 我___去学校 вставьте «завтра».','明天'],['Во фразе 她___在家 вставьте «сегодня».','今天']]],
 ['clarify','Попросить повторить',/^(?:请|請)?(?:你|您)?再[说說]一遍(?:好[吗嗎])?$/u,'','再说一遍 означает «сказать ещё раз».', [['На уроке: 请___说一遍。 (ещё раз, 再 / 在)','再'],['В разговоре: 请再说一___。 (счётное слово для полного повторения)','遍'],['На встрече: 请___一遍。 (скажите, 说 / 做)','说|說']]],
];
const raw:Record<TalkLanguage,Rules>={en:[...en,...enExtra],de:[...de,...deExtra],fr:[...fr,...frExtra],es:[...es,...esExtra],zh:[...zh,...zhExtra]};
export const TALK_CARDS:TalkCard[]=Object.entries(raw).flatMap(([lang,rules])=>rules.map(([id,label,pattern,form,tip,practice])=>({id:lang+':'+id,language:lang as TalkLanguage,label,pattern,form,tip,error:!!form,practice})));
export function correction(card:TalkCard,text:string):string{
  if(!card.error)return '';
  if(card.id==='en:agree')return text.replace(/^i am agree/i,'I agree');
  if(card.id==='en:third')return text.replace(/\bgo\b/i,'goes');
  if(card.id==='en:want')return text.replace(/want learn/i,'want to learn');
  if(card.id==='de:motion')return text.replace(/spreche$/i,'sprechen');
  if(card.id==='fr:need')return text.replace(/^je suis/i,'J’ai');
  if(card.id==='es:like')return text.replace(/gusta/i,'gustan');
  if(card.id==='es:need')return text.replace(/hablo/i,'hablar');
  if(card.id==='en:past')return text.replace(/goed/i,'went');
  if(card.id==='en:student')return text.replace(/^i am (.+)$/i,(_,role:string)=>'I am '+(/^[aeiou]/i.test(role)?'an ':'a ')+role);
  if(card.id==='fr:plural')return text.replace(/^nous est/i,'Nous sommes');
  if(card.id==='es:origin')return text.replace(/^estoy/i,'Soy');
  const value=text.replace(card.pattern,card.form);
  if(card.id==='en:age')return value.replace(/\b1 years old$/, '1 year old');
  if(card.id==='fr:age')return value.replace(/\b1 ans$/, '1 an');
  if(card.id==='es:age')return value.replace(/\b1 años$/, '1 año');
  return value;
}
