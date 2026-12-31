// The imported legacy dictionary keeps its stable IDs. Avoid training on known
// part-of-speech slot templates: they produced nonsense such as a “concrete armful example”.
const templates = [
  "The article gives a clear definition of _ in modern practice.",
  "In context, the word \"_\" carries a subtle shade of meaning.",
  "The mentor used a concrete _ example to clarify the rule.",
  "Understanding _ helps you read academic texts with confidence.",
  "In formal writing, a more _ tone is usually expected.",
  "Her explanation sounded remarkably _ to the whole audience.",
  "Choosing a _ strategy saved the team several weeks.",
  "The report highlighted a _ trend across the region.",
  "Teams often _ this step when reviewing complex projects.",
  "It takes regular practice to _ accurately under pressure.",
  "She tried to _ the main idea clearly during the briefing.",
  "We should _ our assumptions before releasing the update.",
  "Choosing an _ strategy saved the team several weeks.",
  "The policy changed _ after the committee published its review.",
  "Listeners could _ follow every point in the lecture.",
  "The engineers handled the unexpected outage _.",
  "The report highlighted an _ trend across the region.",
  "The team spent the morning _ the final presentation.",
  "By _ every step carefully, students avoid common mistakes.",
  "The course tracks _ core milestones from start to finish.",
  "Notice how these _ connect across different chapters.",
  "The documents arrived _ the scheduled review session.",
  "The researchers examined several _ during the study.",
  "Reliable _ play a key role in long-term planning."
].map(x => x.toLowerCase());
const rewritten: Record<string, [string,string,string?]> = {
  "a0_0027": [
    "I was at home on Monday.",
    "В понедельник я был дома."
  ],
  "a0_0049": [
    "You may sit here.",
    "Можете сесть здесь."
  ],
  "a0_0065": [
    "I have two keys.",
    "У меня два ключа."
  ],
  "a0_0089": [
    "Those bags are ours.",
    "Те сумки наши."
  ],
  "a0_0103": [
    "We need three cups.",
    "Нам нужны три чашки."
  ],
  "a0_0971": [
    "My classmate is here.",
    "Мой одноклассник здесь."
  ],
  "a0_0973": [
    "I like your new haircut.",
    "Мне нравится твоя новая стрижка."
  ],
  "a1_0092": [
    "The garden needs hours of hard labor.",
    "Работа в саду требует много часов тяжёлого труда."
  ],
  "a1_0100": [
    "The library is in the town center.",
    "Библиотека находится в центре города."
  ],
  "a1_0132": [
    "Walk toward the bridge.",
    "Идите к мосту."
  ],
  "a1_0209": [
    "Her kind behavior made me feel welcome.",
    "Благодаря её доброжелательности я почувствовал себя желанным гостем."
  ],
  "a1_1098": [
    "Take your raincoat. The sky is very dark.",
    "Возьми плащ. Небо совсем тёмное."
  ],
  "a1_1099": [
    "The young singer became a superstar.",
    "Молодая певица стала суперзвездой."
  ],
  "a1_1100": [
    "She wore blue tights with her skirt.",
    "Она надела под юбку синие колготки."
  ],
  "a2_0021": [
    "We had a brainstorm: why not meet on the train?",
    "Нас осенила идея: почему бы не встретиться в поезде?",
    "внезапная идея (амер. разг.)"
  ],
  "a2_0022": [
    "I heard a short chirp outside the window.",
    "За окном я услышал короткое щебетание."
  ],
  "a2_0023": [
    "I found one earring under the chair.",
    "Я нашёл под стулом одну серьгу."
  ],
  "a2_0024": [
    "May I have a cheese omelet?",
    "Можно мне омлет с сыром?"
  ],
  "a2_1246": [
    "The candle left wax on the table.",
    "После свечи на столе остался воск."
  ],
  "a2_1247": [
    "Can you pass me the hammer?",
    "Можешь передать мне молоток?"
  ],
  "a2_1249": [
    "We sat by the fire for warmth.",
    "Мы сели у огня, чтобы согреться."
  ],
  "b1_0021": [
    "For someone who loves birds, the marsh is a paradise.",
    "Для любителя птиц это болото — рай."
  ],
  "b1_0022": [
    "We ate first and washed the dishes afterward.",
    "Сначала мы поели, а потом помыли посуду."
  ],
  "b1_0023": [
    "The label lists the amount of each nutrient.",
    "На этикетке указано количество каждого питательного вещества."
  ],
  "b1_0025": [
    "I nearly lost my temper when the ticket machine froze.",
    "Когда билетный автомат завис, я чуть не вышел из себя.",
    "нрав; самообладание"
  ],
  "b1_0029": [
    "Our neighbours prepared a feast for the whole street.",
    "Соседи устроили пир для всей улицы.",
    "пир; праздничное угощение"
  ],
  "b1_1444": [
    "Fold the paper in half to make a triangle.",
    "Сложите лист пополам, чтобы получился треугольник."
  ],
  "b1_1445": [
    "Her laughter was infectious.",
    "Её смех был заразительным."
  ],
  "b2_0024": [
    "Restoring old maps is her specialty.",
    "Её специализация — реставрация старых карт."
  ],
  "b2_0029": [
    "The machines stood idle throughout the winter.",
    "Всю зиму станки простаивали."
  ],
  "b2_0031": [
    "Several offshore wind farms are visible from the coast.",
    "С берега видны несколько морских ветроэлектростанций.",
    "расположенный в море, у берега"
  ],
  "b2_0036": [
    "The tour is optional; the briefing is not.",
    "Экскурсия по желанию, а инструктаж обязателен.",
    "необязательный"
  ],
  "b2_0037": [
    "A small chip was missing from the rim of the cup.",
    "На краю чашки был небольшой скол."
  ],
  "b2_1430": [
    "Try not to blurt out the surprise.",
    "Постарайся не проболтаться о сюрпризе."
  ],
  "b2_1431": [
    "She carried an armful of folded towels upstairs.",
    "Она отнесла наверх охапку сложенных полотенец.",
    "охапка"
  ],
  "c1_0022": [
    "Keeping the gallery open during repairs proved a trying experience.",
    "Работа открытой галереи во время ремонта оказалась тяжёлым испытанием.",
    "тяжёлый, изматывающий"
  ],
  "c1_0030": [
    "The routes were numbered in accordance with the new map.",
    "Маршруты пронумеровали в соответствии с новой картой."
  ],
  "c1_0047": [
    "The carrier agreed to collect the crate on Friday.",
    "Перевозчик согласился забрать ящик в пятницу."
  ],
  "c1_0093": [
    "Her role is advisory; the final decision is ours.",
    "Её роль консультативная; окончательное решение за нами."
  ],
  "c1_1148": [
    "The incorporation of oral accounts changed the exhibition.",
    "Включение устных свидетельств изменило выставку."
  ],
  "c1_1149": [
    "A thin layer of sediment lined the bottom of the jar.",
    "Дно банки покрывал тонкий слой осадка."
  ],
  "c1_1150": [
    "The consolidation of two archives made the collection easier to search.",
    "Объединение двух архивов облегчило поиск по собранию."
  ],
  "c2_0022": [
    "The museum sought the opinion of independent counsel.",
    "Музей запросил мнение независимого юриста."
  ],
  "c2_0024": [
    "Moving the ore cost more than extracting it.",
    "Перевозка руды обошлась дороже её добычи."
  ],
  "c2_0026": [
    "One late delivery upset the delicate equilibrium between the two workshops.",
    "Одна опоздавшая поставка нарушила хрупкое равновесие между двумя мастерскими.",
    "равновесие"
  ],
  "c2_0033": [
    "The survey measured room utilization, not the quality of the sessions.",
    "Исследование измеряло использование помещений, а не качество занятий."
  ],
  "c2_0040": [
    "The map depicts several footpaths in the vicinity of the mill.",
    "На карте изображено несколько тропинок в окрестностях мельницы.",
    "окрестность; близость"
  ],
  "c2_0041": [
    "Residual uncertainty remains even after the second review.",
    "Даже после второй проверки сохраняется остаточная неопределённость."
  ],
  "c2_1100": [
    "The drawings record changes in the pigmentation of the leaves.",
    "Рисунки фиксируют изменения окраски листьев."
  ]
};
export function englishLexicalContext(row: {id:string;w:string;t:string;e?:string;er?:string}) {
  const fix = rewritten[row.id];
  if (fix) return {translation:fix[2] ?? row.t, example:fix[0], exampleRu:fix[1]};
  const line = (row.e ?? '').trim().toLowerCase();
  const word = row.w.toLowerCase();
  if (templates.some(template => template.replace('_', word) === line)) {
    return {translation:row.t, example:'', exampleRu:''}; // translation, recall and spelling still work
  }
  return {translation:row.t, example:row.e ?? '', exampleRu:row.er ?? ''};
}
