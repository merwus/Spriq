import type { InterviewCodeQ, InterviewQuestion } from './interviewCatalog.ts';

type Workspace = {entryPath:string;starterFiles:Array<{path:string;code:string}>;requiredPaths:string[]};
type Lang='python'|'javascript'|'typescript';
type Level='Junior'|'Middle'|'Senior';
type File={path:string;code:string};
function task(lang:Lang,key:string,level:Level,competency:string,prompt:string,starterFiles:File[],requiredPaths:string[],expectedOutput:string,testCode:string,hint:string,explanation:string):InterviewCodeQ & {workspace:Workspace}{
 const entryPath=starterFiles[0].path;
 return {
  id:'it_'+lang+'_project_'+key,type:'code',level,competency,lang,prompt,
  tags:[lang,'Лайвкодинг','Многофайловый проект',competency],
  starterCode:starterFiles[0].code,expectedOutput,testCode,hint,explanation,
  workspace:{entryPath,starterFiles,requiredPaths:[entryPath,...requiredPaths]}
 };
}

const python=[
 task('python','shipping','Junior','Коллекции',
  'Мини-проект «Расчёт доставки». В main.py уже есть точка входа; создайте billing/rates.py и реализуйте shipping(total, remote) → целое число в копейках: доставка 350, при сумме от 5000 — бесплатно, за удалённый район независимо добавляются 200. total — неотрицательное целое; remote — bool. main.py возвращает строку из label. При запуске ожидается «Доставка: 200». Не печатайте внутри модуля.',
  [{path:'main.py',code:"from billing.rates import shipping\n\ndef label(total, remote):\n    return f'Доставка: {shipping(total, remote)}'\n\nprint(label(5000, True))"}],
  ['billing/rates.py'],'Доставка: 200',
  "from billing.rates import shipping\ndef test_boundary():\n    assert shipping(4999,False)==350 and shipping(5000,False)==0\ndef test_remote():\n    assert shipping(0,True)==550 and shipping(8000,True)==200\ndef test_entry():\n    assert label(4999,False)=='Доставка: 350' and label(5000,True)=='Доставка: 200'",
  'Формулу тарифа храните в отдельном модуле; удалённый район добавляет надбавку после базового тарифа.',
  'Общая функция расчёта тарифа вызывается из интерфейсного адаптера. Тесты проверяют и границу скидки, и независимую надбавку, и подпись точки входа.'),
 task('python','delivery','Middle','Контракты',
  'Мини-проект «Очередь рассылки». Создайте delivery/policy.py с can_send(row) и delivery/queue.py с pending_ids(rows). Запись — dict с id (int), status (str), consent (bool). Разрешены только status="pending" и consent=True. queue импортирует policy и возвращает список уникальных разрешённых ID в порядке первой разрешённой записи, не меняя вход; rows может быть однопроходным итератором. В main.py функция plan форматирует список. Пример должен вывести «2,7».',
  [{path:'main.py',code:"from delivery.queue import pending_ids\n\ndef plan(rows):\n    return ','.join(map(str,pending_ids(rows)))\n\nprint(plan([{'id':2,'status':'pending','consent':True},{'id':5,'status':'done','consent':True},{'id':7,'status':'pending','consent':True}]))"}],
  ['delivery/policy.py','delivery/queue.py'],'2,7',
  "from delivery.policy import can_send\nfrom delivery.queue import pending_ids\ndef test_policy():\n    assert can_send({'id':1,'status':'pending','consent':True}) is True\n    assert can_send({'id':1,'status':'pending','consent':False}) is False\n    assert can_send({'id':1,'status':'done','consent':True}) is False\ndef test_queue():\n    xs=[{'id':3,'status':'done','consent':True},{'id':8,'status':'pending','consent':True},{'id':3,'status':'pending','consent':True},{'id':8,'status':'pending','consent':True}]\n    before=[r.copy() for r in xs]\n    assert pending_ids(iter(xs))==[8,3] and xs==before\ndef test_entry():\n    assert plan([])=='' and plan([{'id':9,'status':'pending','consent':True}])=='9'",
  'Проверяйте разрешение до дедупликации, иначе поздняя разрешённая запись после запрещённой будет потеряна.',
  'Отдельная политика даёт одну точку изменения предметного правила. Очередь сохраняет порядок, а адаптер не повторяет фильтрацию.'),
 task('python','stock','Senior','Надёжность',
  'Мини-проект «Резервирование склада». Создайте inventory/rules.py с next_stock(stock, op, qty), возвращающей (новый остаток, принято: bool). qty — положительное целое, stock — неотрицательное целое; reserve уменьшает остаток только при достаточном количестве, supply увеличивает, остальные операции отклоняются. Создайте inventory/service.py с replay(initial, events): events — iterable кортежей (event_id: str, op: str, qty: int). Первый результат любого event_id, в том числе отказ, фиксируется: повтор полностью пропускается. Верните (остаток, число отказов среди уникальных событий). service импортирует rules. Точка входа main.py должна показать «Остаток: 3; отказы: 1».',
  [{path:'main.py',code:"from inventory.service import replay\n\ndef report(initial, events):\n    balance, refused = replay(initial,events)\n    return f'Остаток: {balance}; отказы: {refused}'\n\nprint(report(5,[('a','reserve',2),('b','reserve',4),('a','reserve',2)]))"}],
  ['inventory/rules.py','inventory/service.py'],'Остаток: 3; отказы: 1',
  "from inventory.rules import next_stock\nfrom inventory.service import replay\ndef test_rules():\n    assert next_stock(4,'reserve',4)==(0,True) and next_stock(4,'reserve',5)==(4,False)\n    assert next_stock(4,'supply',3)==(7,True) and next_stock(4,'other',1)==(4,False)\ndef test_idempotence():\n    events=[('x','reserve',5),('y','supply',8),('x','reserve',5),('z','reserve',1)]\n    assert replay(2,iter(events))==(9,1) and len(events)==4\ndef test_entry():\n    assert report(0,[])=='Остаток: 0; отказы: 0' and report(5,[('a','reserve',5)])=='Остаток: 0; отказы: 0'",
  'Сохраняйте ID после первой проверки, даже когда операция отклонена. Если журнал может быть бесконечным, обсудите вынесение идентификаторов в постоянное хранилище.',
  'Чистая функция правила предотвращает отрицательный баланс. Восстановление истории отдельно реализует идемпотентность и счётчик отказов. Проверка на нескольких входах не моделирует конкурентную запись в БД.'),
];

const javascript=[
 task('javascript','search','Junior','Коллекции',
  'Мини-проект «Поиск по каталогу». Создайте catalog/search.js и экспортируйте search(items, term, limit). items — массив строк; term — строка; limit — неотрицательное целое. Найдите строки, начинающиеся после trim().toLowerCase() с нормализованного term. Пустой term даёт []; ограничение после фильтра; сохраняйте исходное написание и порядок строк. В main.js функция view соединяет результат через « | ». Пример должен вывести «Java | JavaScript».',
  [{path:'main.js',code:"import { search } from './catalog/search.js';\nexport function view(items,term,limit){ return search(items,term,limit).join(' | '); }\nconsole.log(view(['Rust','Java','JavaScript','JavaFX'],'  jA ',2));"}],
  ['catalog/search.js'],'Java | JavaScript',
  "import { search as searchUnderTest } from './catalog/search.js';\nfunction test_match(){assert(JSON.stringify(searchUnderTest([' beta ','Alpha','Alpine','alphabet'],' AL ',2))==='[\"Alpha\",\"Alpine\"]')}\nfunction test_edge(){assert(searchUnderTest(['a'],' ',4).length===0 && searchUnderTest(['a'],'a',0).length===0)}\nfunction test_view(){const x=Object.freeze([' abc','AX','Q']);assert(view(x,'a',5)===' abc | AX' && x.length===3)}",
  'Один раз вычислите нормализованный запрос, отфильтруйте элементы и ограничьте выдачу.',
  'Поиск работает независимо от UI, а адаптер формирования строки использует его публичный экспорт. Пробелы в исходных названиях не потеряны.'),
 task('javascript','retry','Middle','Асинхронность',
  'Мини-проект «Повтор запроса». Создайте lib/recovery.js, экспортируйте isRetryable(error) (истина только для ненулевого объекта с code="TEMP"), и lib/retry.js, экспортируйте async retry(operation, maxAttempts), где operation — функция без аргументов, возвращающая Promise или значение, maxAttempts — положительное целое. retry импортирует recovery; при временной ошибке повторите не больше maxAttempts всего, при другой ошибке сразу выбросите её, после исчерпания выбросите последнюю ошибку. Не используйте сеть или таймеры. main.js содержит адаптер load. Пример: «loaded:3».',
  [{path:'main.js',code:"import { retry } from './lib/retry.js';\nexport async function load(operation, maxAttempts){ return 'loaded:'+(await retry(operation,maxAttempts)); }\nlet attempt=0;\nconsole.log(await load(()=>{ if(++attempt<3)throw {code:'TEMP'};return attempt; },3));"}],
  ['lib/recovery.js','lib/retry.js'],'loaded:3',
  "import { retry as retryUnderTest } from './lib/retry.js';\nimport { isRetryable } from './lib/recovery.js';\nfunction test_policy(){assert(isRetryable({code:'TEMP'})===true && isRetryable({code:'PERM'})===false && isRetryable(null)===false)}\nasync function test_success(){let n=0;assert(await load(async()=>{if(++n<2)throw {code:'TEMP'};return 9},4)==='loaded:9' && n===2)}\nasync function test_failure(){for(const [code,limit,calls] of [['TEMP',2,2],['PERM',4,1]]){let n=0;const error={code};let seen=false;try{await retryUnderTest(()=>{n++;throw error},limit)}catch(e){seen=e===error}assert(seen && n===calls)}}",
  'Применяйте await внутри try. Счётчик — число попыток, включая первую; сохраняйте исходный объект исключения.',
  'Классификация ошибки отделена от повторов. Заглушки в тестах проверяют успех, предел повторов, немедленный отказ и идентичность ошибки.'),
 task('javascript','inflight','Senior','Архитектура',
  'Мини-проект «Объединение активных загрузок». Создайте data/key.js с экспортом requestKey(user, resource), возвращающим JSON.stringify([user,resource]) для двух строк. Создайте data/inflight.js с экспортом createLoader(fetcher): возвращает функцию load(user,resource) → Promise. loader импортирует key; пока запрос по ключу не завершён, параллельные вызовы используют одну операцию fetcher(user,resource); после успеха или ошибки запись удаляется. Разные ключи и разные экземпляры createLoader независимы. fetcher может синхронно выбросить ошибку. Реальных сетевых запросов нет. main.js должен вывести «1:two,two».',
  [{path:'main.js',code:"import { createLoader } from './data/inflight.js';\nexport async function demo(fetcher,user,resource){const load=createLoader(fetcher);return Promise.all([load(user,resource),load(user,resource)]);}\nlet calls=0;const values=await demo(async()=>{calls++;return 'two'},'u','r');\nconsole.log(calls+':'+values.join(','));"}],
  ['data/key.js','data/inflight.js'],'1:two,two',
  "import {requestKey} from './data/key.js';\nimport {createLoader as newLoader} from './data/inflight.js';\nfunction test_keys(){assert(requestKey('a:b','c')!==requestKey('a','b:c') && requestKey('a','b')==='[\"a\",\"b\"]')}\nasync function test_shared(){let calls=0;const result=await demo(async(u,r)=>{calls++;return u+r},'A','B');assert(calls===1&&result.join(',')==='AB,AB');const load=newLoader(async(u)=>u);assert((await Promise.all([load('A','x'),load('B','x')])).join(',')==='A,B')}\nasync function test_retry(){let n=0;const load=newLoader(()=>{if(++n===1)throw Error('once');return n});let failed=false;try{await load('u','r')}catch{failed=true}assert(failed);assert(await load('u','r')===2);assert(await load('u','r')===3)}\nasync function test_instances(){let n=0;const f=async()=>++n;const a=newLoader(f),b=newLoader(f);assert((await Promise.all([a('u','r'),b('u','r')])).join(',')==='1,2')}",
  'Map принадлежит экземпляру загрузчика. Преобразуйте синхронный throw в отклонение Promise; удаляйте запись на обоих исходах.',
  'Задача отделяет безопасный составной ключ от управления жизненным циклом Promise. Она не реализует сохранение готовых данных, сетевую отмену или полноценный серверный кэш.'),
];

const typescript=[
 task('typescript','status','Junior','Сужение типов',
  'Мини-проект «Состояние заказа». В src/order.ts определён Order. Создайте src/format.ts с экспортом formatStatus(order: Order): string; импортируйте Order как тип. Для paid верните «Оплачен: {amount}», для waiting — «Ожидание», для failed — «Ошибка: {reason}». main.ts — точка входа и адаптер show. Ожидается «Оплачен: 120». Используйте сужение по status и не меняйте тип Order.',
  [{path:'src/main.ts',code:"import type { Order } from './order';\nimport { formatStatus } from './format';\nexport function show(order:Order): string {return formatStatus(order);}\nconsole.log(show({status:'paid',amount:120}));"},{path:'src/order.ts',code:"export type Order = {status:'paid';amount:number} | {status:'waiting'} | {status:'failed';reason:string};"}],
  ['src/order.ts','src/format.ts'],'Оплачен: 120',
  "import {formatStatus as formatUnderTest} from './format';\nfunction test_branches(){assert(formatUnderTest({status:'waiting'})==='Ожидание' && formatUnderTest({status:'failed',reason:'timeout'})==='Ошибка: timeout')}\nfunction test_amount(){assert(formatUnderTest({status:'paid',amount:0})==='Оплачен: 0' && formatUnderTest({status:'paid',amount:45})==='Оплачен: 45')}\nfunction test_entry(){assert(show({status:'failed',reason:'x'})==='Ошибка: x')}",
  'В switch по order.status компилятор знает, какие поля доступны внутри каждой ветки.',
  'Раздельный тип модели и функция представления позволяют тестировать ветви независимо от вывода. Проверки поля amount имеют смысл только в paid.'),
 task('typescript','decode','Middle','Граница данных',
  'Мини-проект «Разбор записи каталога». src/model.ts определяет Item. Создайте src/validation.ts с type guard isItem(value: unknown): value is Item: непустой объект, id — целое число > 0, name — непустая после trim строка; поле active — boolean; лишние поля допустимы. Создайте src/service.ts с export function activeNames(values: readonly unknown[]): string[], импортируйте guard, верните обрезанные имена только активных валидных объектов в исходном порядке, не меняя данные. main.ts должен вывести «Moon,Sun».',
  [{path:'src/main.ts',code:"import { activeNames } from './service';\nexport function summary(data:readonly unknown[]):string{return activeNames(data).join(',');}\nconsole.log(summary([{id:1,name:'Moon',active:true},{id:2,name:' Sun ',active:true},{id:3,name:'Cloud',active:false}]));"},{path:'src/model.ts',code:"export type Item={id:number;name:string;active:boolean};"}],
  ['src/model.ts','src/validation.ts','src/service.ts'],'Moon,Sun',
  "import {isItem} from './validation';\nimport {activeNames as namesUnderTest} from './service';\nfunction test_invalid(){for(const x of [null,2,{id:'1',name:'A',active:true},{id:0,name:'A',active:true},{id:1.2,name:'A',active:true},{id:1,name:' ',active:true},{id:1,name:'A',active:'true'}])assert(!isItem(x))}\nfunction test_valid(){assert(isItem({id:4,name:'A',active:false,extra:1})===true);const r=Object.freeze({id:5,name:' B ',active:true});assert(JSON.stringify(namesUnderTest([r,{id:5,name:'C',active:false},null]))==='[\"B\"]' && r.name===' B ')}\nfunction test_entry(){assert(summary([])===''&&summary([{id:7,name:' x ',active:true},{id:8,name:'y',active:true}])==='x,y')}",
  'После typeof value === "object" и value !== null проверяйте поля как unknown, затем конкретные типы и ограничения значений.',
  'Тесты атакуют именно границу данных: аннотация Item или утверждение типа не может заменить проверку значения из внешнего источника. Нормализация не меняет вход.'),
 task('typescript','requests','Senior','Проектирование API',
  'Мини-проект «Редуктор загрузки». src/model.ts определяет State и Action. Создайте src/reducer.ts с экспортом reduce(state: State, action: Action): State. start всегда создаёт loading с action.id; done и error меняют только loading с совпадающим id, соответственно на ready/value или failed/message; устаревшие ответы и любые ответы без активного запроса возвращают тот же объект state. Создайте src/history.ts с экспортом replay(actions: readonly Action[]): State, начиная с idle и используя reduce. Не меняйте model.ts и входные данные. Точка входа должна вывести «ready:ok».',
  [{path:'src/main.ts',code:"import {replay} from './history';\nimport type {Action} from './model';\nexport function report(actions:readonly Action[]):string{const s=replay(actions);return s.kind==='ready'?'ready:'+s.value:s.kind;}\nconsole.log(report([{type:'start',id:1},{type:'start',id:2},{type:'error',id:1,message:'old'},{type:'done',id:2,value:'ok'}]));"},{path:'src/model.ts',code:"export type State={kind:'idle'}|{kind:'loading';id:number}|{kind:'ready';value:string}|{kind:'failed';message:string};\nexport type Action={type:'start';id:number}|{type:'done';id:number;value:string}|{type:'error';id:number;message:string};"}],
  ['src/model.ts','src/reducer.ts','src/history.ts'],'ready:ok',
  "import {reduce as reduceUnderTest} from './reducer';\nimport {replay as replayUnderTest} from './history';\nfunction test_stale(){const s=Object.freeze({kind:'loading',id:7});assert(reduceUnderTest(s,{type:'done',id:6,value:'old'})===s);assert(reduceUnderTest(s,{type:'error',id:4,message:'old'})===s);const idle={kind:'idle'};assert(reduceUnderTest(idle,{type:'error',id:1,message:'x'})===idle)}\nfunction test_current(){assert(JSON.stringify(reduceUnderTest({kind:'loading',id:4},{type:'error',id:4,message:'x'}))===JSON.stringify({kind:'failed',message:'x'}));assert(JSON.stringify(reduceUnderTest({kind:'loading',id:4},{type:'start',id:5}))===JSON.stringify({kind:'loading',id:5}))}\nfunction test_history(){assert(replayUnderTest([]).kind==='idle');assert(report([{type:'start',id:3},{type:'done',id:3,value:'x'},{type:'error',id:3,message:'late'}])==='ready:x');assert(report([{type:'start',id:3},{type:'start',id:4},{type:'done',id:3,value:'old'}])==='loading')}",
  'Сначала обработайте start; затем проверьте discriminant состояния и идентификатор. replay сворачивает список действий с idle.',
  'Такая модель устраняет перезапись нового ответа старым и делает недопустимые состояния видимыми в типах. Тесты проверяют устойчивость к обратному порядку ответов, а не реальные сетевые задержки.'),
];

export const INTERVIEW_WORKSPACE_QUESTIONS: Record<string,InterviewQuestion[]> = {
 it_python:python, it_javascript:javascript, it_typescript:typescript,
};
