/** Original SPRIQ reading/debugging assessment. Questions are not execution or grades.
 * Each answer maps to an exact existing topic; all examples use small invented inputs.
 */
import type { ProgLangId } from './programmingCurriculum.ts';

export {DIAGNOSTIC_VERSION} from './programmingDiagnosticIdentity.ts';
export type DiagnosticArea='core'|'data'|'transfer';
export const DIAGNOSTIC_AREAS:Record<DiagnosticArea,string>={core:'Основы',data:'Данные и функции',transfer:'Применение и отладка'};
export interface DiagnosticQuestion {
  id:string; topicId:string; area:DiagnosticArea; prompt:string; code?:string;
  options:string[]; correctIndex:number; explanation:string;
}
type Seed=readonly [topicId:string,prompt:string,code:string,answer:string,wrong1:string,wrong2:string,wrong3:string,why:string];
function make(rows:readonly Seed[]):DiagnosticQuestion[]{
  return rows.map(([topicId,prompt,code,answer,w1,w2,w3,explanation],i)=>{
    const correctIndex=(i*3+1)%4;
    const options=[w1,w2,w3];options.splice(correctIndex,0,answer);
    return {id:topicId,topicId,area:i<4?'core':i<8?'data':'transfer',prompt,code:code||undefined,options,correctIndex,explanation};
  });
}
export const DIAGNOSTIC_SOURCES:Record<ProgLangId,readonly {title:string,url:string}[]>={
  python:[{title:'Python Tutorial',url:'https://docs.python.org/3/tutorial/'}],
  sql:[{title:'SQLite SELECT',url:'https://www.sqlite.org/lang_select.html'},{title:'Агрегаты SQLite',url:'https://www.sqlite.org/lang_aggfunc.html'},{title:'Оконные функции SQLite',url:'https://www.sqlite.org/windowfunctions.html'}],
  typescript:[{title:'TypeScript Handbook',url:'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html'},{title:'Narrowing',url:'https://www.typescriptlang.org/docs/handbook/2/narrowing.html'}],
  go:[{title:'Go Language Specification',url:'https://go.dev/ref/spec'}],
  rust:[{title:'The Rust Programming Language',url:'https://doc.rust-lang.org/book/'}],
  cpp:[{title:'Рабочий черновик стандарта C++ (N4950)',url:'https://timsong-cpp.github.io/cppwp/n4950/'}],
  java:[{title:'Java SE 21 Language Specification',url:'https://docs.oracle.com/javase/specs/jls/se21/html/index.html'},{title:'Java 21 List API',url:'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html'}],
};
export const PROG_DIAGNOSTICS:Record<ProgLangId,DiagnosticQuestion[]>={
  python:make([
    ['py_vars','Какой текст выведет программа?',`qty = 3
price = 8
print(f"{qty * price} ₽")`,'24 ₽','3 * 8 ₽','11 ₽','qty * price ₽','В фигурных скобках f-строки вычисляется выражение: 3 × 8 = 24.'],
    ['py_arithmetic_fundamentals_v2','Что выведет этот расчёт полных коробок и остатка?',`print(17 // 5, 17 % 5)`,'3 2','3 5','3.4 2','2 3','// даёт целую часть вниз для этих положительных чисел; 17 = 3 × 5 + 2.'],
    ['py_cond','Какой тариф выберет код при весе 10?',`weight = 10
if weight > 10:
    print("large")
elif weight >= 5:
    print("medium")
else:
    print("small")`,'medium','large','small','large и medium','10 не больше 10, но не меньше 5. Исполняется только одна подходящая ветка.'],
    ['py_for','Чему равна сумма после цикла?',`total = 0
for n in range(2, 7, 2):
    total += n
print(total)`,'12','18','20','9','range(2, 7, 2) даёт 2, 4, 6; сумма равна 12. Верхняя граница не включается.'],
    ['py_strings','Какой фрагмент кода товара будет выделен?',`sku = "AB-739-X"
print(sku[3:6])`,'739','-73','739-','73','Срез включает индексы 3, 4, 5, но не индекс 6.'],
    ['py_lists','Что напечатается после изменения второй переменной?',`a = [2, 5]
b = a
b.append(8)
print(a)`,'[2, 5, 8]','[2, 5]','[8]','Ошибка имени','Присваивание b = a не копирует список; обе переменные указывают на один изменяемый объект.'],
    ['py_dict','Какое значение счётчика попадёт в словарь?',`counts = {"tea": 2}
for item in ["tea", "juice", "tea"]:
    counts[item] = counts.get(item, 0) + 1
print(counts["tea"], counts["juice"])`,'4 1','3 0','2 1','KeyError','get возвращает текущее значение или 0 для отсутствующего ключа. Чай увеличен дважды, сок один раз.'],
    ['py_funcs','Что вернёт второй вызов функции?',`def add(v, items=[]):
    items.append(v)
    return items

add(4)
print(add(7))`,'[4, 7]','[7]','[4]','None','Значение параметра по умолчанию создаётся при определении функции. Для отдельного списка в каждом вызове используйте None и создавайте список внутри.'],
    ['py_unit_tests_v2','Какой тест первым выявит ошибку пустого ввода?',`def average(values):
    return sum(values) / len(values)

# По условию average([]) должна вернуть 0.`,'assert average([]) == 0','assert average([4]) == 4','assert average([2,4]) == 3','assert average([0,0]) == 0','Только пустой список создаёт знаменатель 0. Этот тест сейчас вызовет ZeroDivisionError и обнаружит нарушение контракта.'],
    ['py_except','Какой текст получится при неверном числовом вводе?',`try:
    n = int("2x")
    print(n)
except ValueError:
    print("bad")
finally:
    print("done")`,'bad, затем done','Только done','Только bad','2, затем done','int от этой строки вызывает ValueError; выполняется обработчик и затем finally.'],
    ['py_gen','Когда вычислится второе значение?',`def squares():
    for x in [2, 4, 6]:
        yield x*x

g = squares()
print(next(g))`,'При следующем next(g)','Все квадраты вычислены при squares()','Второй квадрат уже выведен','Генератор сразу остановится навсегда','При первом next вычисляется и выдаётся 4. Выполнение приостанавливается на yield и продолжится при новом запросе.'],
    ['py_files','Как гарантировать закрытие файла при исключении в обработке?','','Использовать with open(...) as f: и обработку внутри блока','Вызвать f.close() только после успешной обработки','Удалить ссылку на файл в except','Открывать каждый файл без закрытия','Контекстный менеджер файла закрывает его при выходе из блока, в том числе из-за исключения.'],
  ]),
  sql:make([
    ['sql_select','Какие строки результата вернёт SQLite?',`WITH item(id,price) AS (VALUES (7,20),(9,35))
SELECT id FROM item WHERE price > 20;`,'9','7','7 и 9','20 и 35','Фильтр price > 20 оставляет только строку с id=9. SELECT возвращает id, а не цену.'],
    ['sql_and_or','Какое id останется после фильтра?',`WITH t(id,paid,kind) AS
 (VALUES (1,1,'A'),(2,0,'A'),(3,1,'B'))
SELECT id FROM t
WHERE paid=1 AND (kind='A' OR kind='C');`,'1','1 и 2','1 и 3','2','Скобки ограничивают множество видов A/C, а paid=1 исключает неоплаченные строки.'],
    ['sql_in','Какая строка попадёт в результат?',`WITH t(n) AS (VALUES (2),(5),(7))
SELECT n FROM t WHERE n BETWEEN 3 AND 6;`,'5','2 и 5','5 и 7','Ни одной','BETWEEN включает обе границы 3 и 6. Из трёх значений подходит только 5.'],
    ['sql_order','Какие id вернутся в указанном порядке?',`WITH t(id,price) AS (VALUES (1,30),(2,20),(3,30))
SELECT id FROM t ORDER BY price DESC, id ASC LIMIT 2;`,'1, 3','3, 1','2, 1','1, 2','Сначала сортировка цены по убыванию, при равенстве — id по возрастанию. LIMIT берёт первые две строки.'],
    ['sql_distinct','Сколько строк вернёт запрос?',`WITH t(region) AS (VALUES ('N'),('N'),('S'),('N'))
SELECT DISTINCT region FROM t;`,'2','4','3','1','DISTINCT убирает повторы выбранного столбца. Остаются N и S.'],
    ['sql_agg','Какое единственное значение вернёт SQLite?',`WITH t(n) AS (VALUES (4),(NULL),(10))
SELECT SUM(n) FROM t;`,'14','NULL','7','3','SUM суммирует значения, отличные от NULL (4 и 10); NULL не превращает всю сумму в NULL.'],
    ['sql_groupby','Какие пары (группа, количество) вернутся по порядку?',`WITH t(g) AS (VALUES ('B'),('A'),('B'))
SELECT g, COUNT(*) FROM t GROUP BY g ORDER BY g;`,'(A,1), (B,2)','(B,2), (A,1)','(A,2), (B,1)','(A,3), (B,3)','GROUP BY образует две группы, COUNT(*) считает строки в каждой, ORDER BY g фиксирует порядок.'],
    ['sql_having','Какой код группы останется?',`WITH t(g,n) AS (VALUES ('A',4),('A',5),('B',8))
SELECT g FROM t GROUP BY g HAVING SUM(n) >= 9;`,'A','B','A и B','Ни одного','HAVING проверяет сумму сформированной группы: A = 9 проходит, B = 8 нет.'],
    ['sql_joins','Что окажется в столбце p.amount для id=2?',`WITH u(id) AS (VALUES(1),(2)),
p(uid,amount) AS (VALUES(1,40))
SELECT u.id,p.amount FROM u LEFT JOIN p ON u.id=p.uid
ORDER BY u.id;`,'NULL','0','40','Строки id=2 нет','LEFT JOIN сохраняет строку левой таблицы без пары и заполняет правые столбцы NULL.'],
    ['sql_case','Что выведет запрос для n=0?',`SELECT CASE WHEN 0 > 0 THEN 'in'
            WHEN 0 < 0 THEN 'out'
            ELSE 'none' END;`,'none','in','out','NULL','Оба сравнения ложны; CASE выбирает ветку ELSE.'],
    ['sql_rank','У трёх строк рейтинг 90, 90, 70. Что вернёт DENSE_RANK() OVER (ORDER BY score DESC) для последней?','','2','3','1','NULL','Две первые строки с равными баллами имеют ранги 1,1. DENSE_RANK нумерует следующую группу без пропуска, так что 70 получает 2.'],
    ['sql_transactions','Таблица пуста и транзакция успешно начата. Какое число покажет COUNT(*)?',`BEGIN;
INSERT INTO orders(id) VALUES (10);
ROLLBACK;
SELECT COUNT(*) FROM orders;`,'0','1','10','NULL','ROLLBACK отменяет INSERT в этой транзакции. Первоначально пустая таблица остаётся пустой.'],
  ]),
  typescript:make([
    ['ts_primitives','Что произойдёт при проверке TypeScript с обычной типизацией?',`let stock: number = 4;
stock = "4";`,'Ошибка типов: string нельзя присвоить number','stock становится числом 4 без проверки','Компилятор автоматически вызывает Number','Код объявит вторую переменную','Явная аннотация number запрещает string. TypeScript не выполняет неявное преобразование по аннотации.'],
    ['ts_nullish_runtime_v2','Какое число получит total?',`const saved: number | null = 0;
const total = saved ?? 8;`,'0','8','null','undefined','?? выбирает запасное значение только при null или undefined; ноль считается обычным значением.'],
    ['ts_arrays','Какое действие исправит именно ошибку типизации?',`const durations: number[] = [15, 20];
durations.push("25");`,'durations.push(25)','durations.push(true)','durations.push(["25"])','const durations: string[] = [15, 20]','Массив number[] принимает числа. Строка "25" отличается от числового литерала 25.'],
    ['ts_tuples','Какую строку можно присвоить переменной без ошибок типов?',`let point: [string, number];`,'point = ["east", 7]','point = [7, "east"]','point = ["east"]','point = ["east", 7, 8]','Кортеж описывает длину и тип на каждой позиции; нужны строка и затем число.'],
    ['ts_narrow','Что выведет вызов lengthOf(12)?',`function lengthOf(v: string | number) {
  return typeof v === "string" ? v.length : 0;
}
console.log(lengthOf(12));`,'0','2','12','TypeError','Проверка typeof сужает тип. Для числа выполняется ветка : 0, обращения к length нет.'],
    ['ts_funcs','Какой вызов допустим и вернёт 12?',`function scale(value: number, factor = 3): number {
  return value * factor;
}`,'scale(4)','scale("4")','scale(4, "3")','scale()','Первый числовой аргумент обязателен, второй по умолчанию равен 3. 4 × 3 = 12.'],
    ['ts_runtime_json_v2','Как безопасно работать с неизвестным результатом JSON?',`const raw: unknown = JSON.parse(input);`,'Проверить структуру и тип каждого нужного поля перед чтением','Написать raw as User и считать данные проверенными','Заменить unknown на any','Считать JSON.parse гарантией соответствия User','JSON.parse проверяет синтаксис JSON, но не контракт приложения. Утверждение типа не добавляет проверку в рантайме.'],
    ['ts_partial','Какое значение подходит к типу Draft?',`type Form = {name:string; age:number};
type Draft = Partial<Form>;`,'{ age: 20 }','{ age: "20" }','{ role: "guest" }','20','Partial делает свойства необязательными, но не меняет указанные типы и не добавляет неизвестные поля.'],
    ['ts_discriminated','Что напечатает функция для события fail?',`type ResultEvent = { kind:"ok"; count:number } |
             { kind:"fail"; reason:string };
function show(e:ResultEvent) {
  return e.kind === "ok" ? String(e.count) : e.reason;
}
console.log(show({kind:"fail",reason:"offline"}));`,'offline','0','fail','Ошибка типов из-за count','По дискриминатору kind компилятор выбирает вариант union; в ветке fail доступно reason.'],
    ['ts_pick','Какое поле останется доступно у PublicInfo?',`type User = {id:number; email:string; token:string};
type PublicInfo = Pick<User, "id" | "email">;`,'id и email','token','Все три поля','Только id','Pick описывает новый тип с указанными ключами. Это само по себе не удаляет поля из объекта в рантайме.'],
    ['ts_async','Что вернёт await getValue() внутри async-функции?',`async function getValue(): Promise<number> {
  return 9;
}`,'9','Promise<number> как значение','undefined','Строку "9"','async возвращает Promise, который успешно разрешается числом 9. await извлекает это значение.'],
    ['ts_event_loop','Каков порядок вывода в обычном JS event loop?',`console.log("A");
Promise.resolve().then(() => console.log("B"));
console.log("C");`,'A C B','A B C','B A C','C B A','Синхронный код печатает A и C. Обработчик then выполняется в очереди микрозадач после текущего стека.'],
  ]),
  go:make([
    ['go_vars','Что будет напечатано после выхода из внутреннего блока?',`x := 4
{
    x := 9
    _ = x
}
fmt.Println(x)`,'4','9','13','Ошибка повторного объявления','Короткое объявление во внутреннем блоке создаёт отдельную переменную x; внешняя остаётся равной 4.'],
    ['go_strings_unicode_v2','Чему равна len("ёж") в Go при UTF-8?',`fmt.Println(len("ёж"))`,'4','2','3','1','len строки считает байты. Каждая из этих двух кириллических букв занимает 2 байта UTF-8.'],
    ['go_func','Что выведется после вызова функции?',`func inc(n int) int { return n + 1 }

// в main:
x := 8
_ = inc(x)
fmt.Println(x)`,'8','9','0','Ошибка компиляции','int передаётся по значению. Возвращаемый результат не присвоен x, значит x остаётся 8.'],
    ['go_for','Какую сумму получим?',`s := 0
for i := 1; i < 4; i++ { s += i }
fmt.Println(s)`,'6','10','3','4','Цикл включает i=1,2,3. При i=4 условие ложно.'],
    ['go_slice','Что выведет второй доступ к исходному слайсу?',`a := []int{1, 2, 3}
b := a[1:]
b[0] = 9
fmt.Println(a[1])`,'9','2','1','Ошибка доступа','b разделяет базовый массив с a; b[0] и a[1] ссылаются на одну ячейку.'],
    ['go_map','Что напечатает чтение отсутствующего ключа?',`m := map[string]int{"x":5}
v, ok := m["y"]
fmt.Println(v,ok)`,'0 false','0 true','5 false','panic','Отсутствующий ключ возвращает нулевое значение типа int и ok=false.'],
    ['go_range','Каков результат изменения значения v в цикле?',`a := []int{2,4}
for _, v := range a { v *= 2; _ = v }
fmt.Println(a[0], a[1])`,'2 4','4 8','0 0','Ошибка компиляции','range над слайсом передаёт значения элементов в переменные цикла. Для изменения исходных ячеек нужен индекс.'],
    ['go_pointer','Какое значение выведет указатель после вызова?',`func bump(p *int) { *p += 2 }

// в main:
x := 3
bump(&x)
fmt.Println(x)`,'5','3','2','panic','&x передаёт адрес x, а *p разыменовывает адрес и изменяет исходное значение.'],
    ['go_error','Что делать после возвращённой ненулевой ошибки?',`value, err := parse(text)
// parse возвращает (int,error)`,'Проверить err != nil до использования value','Использовать value и всегда игнорировать err','Вызвать panic без условия','Считать ошибку строкой и сравнивать с ""','error — отдельный результат. Если он не nil, явно обработайте сбой; не считайте value успешным результатом.'],
    ['go_defer','Что напечатает эта функция?',`func f() {
    x := 1
    defer fmt.Println(x)
    x = 7
}`,'1','7','0','Ничего','Аргументы отложенного вызова вычисляются при defer. Печать выполнится при выходе, но со значением 1.'],
    ['go_chan','Что покажет чтение после закрытия и опустошения канала?',`ch := make(chan int)
close(ch)
v, ok := <-ch
fmt.Println(v,ok)`,'0 false','0 true','Блокировка навсегда','panic','Из закрытого и пустого канала немедленно читается нулевое значение; ok сообщает, что канал закрыт.'],
    ['go_context','Что гарантировано после cancel() для этого контекста?',`ctx, cancel := context.WithCancel(context.Background())
cancel()
<-ctx.Done()`,'Чтение Done завершается; работа должна сама учитывать отмену','Все горутины процесса принудительно убиваются','Done всегда остаётся nil','Отмена равна успешному результату любой операции','cancel закрывает канал Done контекста; код в горутинах должен проверять контекст и завершаться сам.'],
  ]),
  rust:make([
    ['rs_let','Как исправить ошибку присваивания?',`let n = 3;
n = 8;`,'let mut n = 3;','let n: i32 = 3;','let &n = 3;','Убрать точку с запятой у n = 8','Переменная let по умолчанию неизменяема. mut разрешает последующее присваивание.'],
    ['rs_types','Что напечатается при целочисленном делении?',`let n: i32 = 11;
println!("{}", n / 4);`,'2','2.75','3','Ошибка компиляции','Оба операнда имеют целочисленный тип; целочисленное деление отбрасывает дробную часть.'],
    ['rs_fn','Какое значение вернёт функция?',`fn triple(n: i32) -> i32 {
    n * 3
}
println!("{}", triple(4));`,'12','()','4','Ошибка: нет return','Последнее выражение блока без точки с запятой становится возвращаемым значением.'],
    ['rs_loop','Что выведет этот код?',`let mut sum = 0;
for n in 1..4 { sum += n; }
println!("{}", sum);`,'6','10','4','0','Диапазон 1..4 имеет элементы 1,2,3. Для включения 4 нужно ..=.'],
    ['rs_strings_v2','Какое число выведет len для строки UTF-8?',`let s = String::from("ёж");
println!("{}", s.len());`,'4','2','1','Ошибка','String::len считает байты UTF-8, не количество символов: две буквы по 2 байта.'],
    ['rs_own','Что произойдёт при попытке снова использовать s?',`let s = String::from("log");
let moved = s;
println!("{}", s);`,'Ошибка компиляции: s перемещена','Будет напечатано log из автоматически созданной копии','Печать пустой строки','Ошибка только во время выполнения','String не реализует Copy; присваивание переносит владение. s нельзя использовать после перемещения.'],
    ['rs_borrow','Можно ли выполнить это изменение?',`let mut n = 3;
let p = &mut n;
*p += 2;
println!("{}", n);`,'Да, выведет 5','Нет, mut запрещает заимствование','Да, но n останется 3','Сбой при разыменовании','p временно заимствует n изменяемо, меняет исходное значение; заимствование больше не используется перед println.'],
    ['rs_match','Какой результат сопоставления?',`let value: Option<i32> = None;
let n = match value { Some(x) => x, None => 7 };
println!("{}", n);`,'7','0','None','panic','Для None выполнится соответствующая ветка match. Она возвращает число 7.'],
    ['rs_vec','Что вернёт безопасная проверка индекса?',`let xs = vec![3,4];
let value = xs.get(2);`,'None','Some(&4)','0','panic','Индексы 0 и 1 существуют, индекс 2 нет. get возвращает Option, а не паникует при выходе за границу.'],
    ['rs_result','Что произойдёт при Err из parse?',`fn read(s: &str) -> Result<i32, std::num::ParseIntError> {
    let n: i32 = s.parse()?;
    Ok(n+1)
}`,'read вернёт исходную ошибку вместо вычисления n+1','n станет 0','panic неизбежна','? преобразует ошибку в Ok(0)','Оператор ? для Result завершает функцию с подходящей ошибкой, сохраняя успешное значение только для Ok.'],
    ['rs_iter','Какую сумму вычислит итератор?',`let a = [1,2,3,4];
let s: i32 = a.iter().copied().filter(|n| n%2==0).sum();
println!("{}",s);`,'6','10','4','2','filter оставляет 2 и 4, суммирование потребляет ленивый итератор; 2+4=6.'],
    ['rs_hashmap_entry','Что получится после третьего события?',`let mut counts = std::collections::HashMap::new();
for k in ["a","b","a"] {
    *counts.entry(k).or_insert(0) += 1;
}
println!("{}", counts["a"]);`,'2','1','3','panic','entry возвращает доступ к существующему значению или вставляет 0. Для ключа a выполняется два инкремента.'],
  ]),
  cpp:make([
    ['cpp_auto','Какое значение выведется?',`auto boxes = 11 / 4;
std::cout << boxes;`,'2','2.75','3','Ошибка вывода auto','Два целочисленных литерала дают целочисленное деление. auto выводит тип int.'],
    ['cpp_control_flow_v2','Что выведет цикл C++?',`int total = 0;
for (int i=1; i<=3; ++i) total += i*2;
std::cout << total;`,'12','6','8','20','Цикл включает 1,2,3. Сумма 2+4+6=12.'],
    ['cpp_range_for','Какой элемент будет выведен после цикла?',`std::vector<int> v{2,4};
for (auto x : v) { x += 3; }
std::cout << v[0];`,'2','5','3','Ошибка компиляции','auto x создаёт значение-копию. Для изменения элемента используйте auto& x.'],
    ['cpp_ref','Какой результат вызова?',`void add(int& n) { n += 3; }
// внутри main:
int x=4;
add(x);
std::cout << x;`,'7','4','3','0','Параметр int& — ссылка на исходную переменную, поэтому add изменяет x.'],
    ['cpp_vec','Что выведет программа?',`std::vector<int> v{3,5,7};
v.pop_back();
std::cout << v.size() << " " << v.back();`,'2 5','3 7','2 7','1 3','pop_back удаляет последний элемент 7. Остаются 3 и 5; размер 2.'],
    ['cpp_map','Что произойдёт при чтении отсутствующего ключа через []?',`std::unordered_map<std::string,int> m;
std::cout << m["tea"] << " " << m.size();`,'0 1','0 0','Ошибка поиска','1 1','Оператор [] для отсутствующего ключа вставляет элемент со значением int{}, то есть 0. Размер карты станет 1.'],
    ['cpp_sort','Что выведется после сортировки?',`std::vector<int> a{8,3,5};
std::sort(a.begin(),a.end());
std::cout << a[1];`,'5','3','8','1','После сортировки по умолчанию a = {3,5,8}; индекс 1 содержит 5.'],
    ['cpp_lambda','Какое значение захватила лямбда?',`int k=2;
auto f=[k](int n){return k*n;};
k=9;
std::cout << f(4);`,'8','36','6','Ошибка','Захват [k] по значению сохранил k=2 при создании лямбды. Последующее изменение внешнего k не меняет копию.'],
    ['cpp_smart','Что верно после переноса unique_ptr?',`auto p=std::make_unique<int>(6);
auto q=std::move(p);`,'q владеет числом 6, p пуст','Оба указателя совместно владеют числом','p удалён вместе с числом','Код вызывает копирование int','Перемещение unique_ptr передаёт владение q; исходный unique_ptr становится пустым.'],
    ['cpp_opt','Что вернёт value_or для пустого optional?',`std::optional<int> value;
std::cout << value.value_or(15);`,'15','0','std::nullopt как текст','Исключение bad_optional_access','value_or возвращает запасной аргумент, если значения нет; value() в отличие от него может выбросить исключение.'],
    ['cpp_stack_heap_ub','Почему нельзя пользоваться полученным указателем после возврата?',`int* f() {
    int local=4;
    return &local;
}`,'Время жизни local закончилось, разыменование недопустимо','Указатель всегда содержит nullptr','local автоматически переносится в кучу','Возврат указателя продлевает жизнь local','Локальный объект уничтожается при выходе из блока. Использование висячего указателя для доступа к объекту — неопределённое поведение.'],
    ['cpp_template','Что выведет функция при двух int?',`template<class T>
T first(T a,T b){ return a; }
// внутри main:
std::cout << first(7,3);`,'7','3','10','Тип T нельзя вывести','Из обоих аргументов выводится T=int, а функция возвращает первый аргумент.'],
  ]),
  java:make([
    ['java_vars','Что выведет целочисленное деление?',`var result = 11 / 4;
System.out.println(result);`,'2','2.75','3','Ошибка var','Операнды int, деление целочисленное. var выводит локальный тип int.'],
    ['java_if','Что выведет switch-выражение Java 21?',`int m = 2;
String msg = switch(m) {
  case 1 -> "red";
  case 2 -> "blue";
  default -> "gray";
};
System.out.println(msg);`,'blue','redblue','gray','red','Ветвь с -> для значения 2 возвращает blue без перехода в следующую ветвь.'],
    ['java_loops','Чему равна сумма?',`int sum=0;
for(int n : new int[]{2,4,6}) sum+=n;
System.out.println(sum);`,'12','8','6','3','Цикл for-each обходит элементы 2, 4, 6; сумма 12.'],
    ['java_arrays_bounds_v2','Какой индекс безопасно использовать для последнего элемента?',`int[] a={3,7,9};`,'a.length - 1','a.length','a.length + 1','-1','У массива длины 3 допустимы индексы 0,1,2. Последний индекс всегда length-1 у непустого массива.'],
    ['java_list','Что произойдёт при добавлении?',`var labels=java.util.List.of("a","b");
labels.add("c");`,'UnsupportedOperationException','Список станет [a,b,c]','Ошибка компиляции у любого List.add','Новый элемент проигнорируется','List.of даёт неизменяемый по структуре список; метод add доступен в интерфейсе, но выбрасывает исключение.'],
    ['java_map','Чему равен результат первого чтения отсутствующего ключа?',`var counts=new java.util.HashMap<String,Integer>();
System.out.println(counts.getOrDefault("a",0));`,'0','null','1','NoSuchElementException','Если ключа нет, getOrDefault возвращает заданный аргумент 0; вставки не происходит.'],
    ['java_set','Сколько элементов в множестве?',`var seen=new java.util.HashSet<Integer>();
seen.add(4); seen.add(8); seen.add(4);
System.out.println(seen.size());`,'2','3','1','4','HashSet хранит уникальные по equals/hashCode значения; дубликат 4 не добавляется.'],
    ['java_record','Что выведет обращение к компоненту record?',`record Point(int x,int y) {}
// внутри main:
Point p=new Point(2,5);
System.out.println(p.y());`,'5','2','Point','Ошибка: y() отсутствует','Для компонентов record генерируются открытые методы доступа с совпадающими именами. y() возвращает 5.'],
    ['java_stream','Что напечатает результат фильтра?',`long count=java.util.List.of(2,5,8)
    .stream().filter(n->n>4).count();
System.out.println(count);`,'2','13','3','5','Условию n>4 подходят 5 и 8. count считает элементы, не складывает их.'],
    ['java_optional','Какое значение получит код?',`var v=java.util.Optional.<String>empty();
System.out.println(v.orElse("guest"));`,'guest','null','Optional.empty','NoSuchElementException','orElse возвращает запасное значение для пустого Optional; get() без значения вызвал бы исключение.'],
    ['java_except','Каков порядок сообщений?',`try {
  Integer.parseInt("x");
} catch(NumberFormatException e) {
  System.out.println("bad");
} finally {
  System.out.println("done");
}`,'bad, затем done','Только bad','Только done','x, затем done','parseInt выбрасывает NumberFormatException; выполняется catch, затем finally.'],
    ['java_equals','Что покажет сравнение двух отдельных строк?',`String a=new String("cat");
String b=new String("cat");
System.out.println(a==b);
System.out.println(a.equals(b));`,'false, затем true','true, затем true','true, затем false','false, затем false','Новые строки — разные объекты; == сравнивает ссылки, equals сравнивает последовательность символов.'],
  ]),
};
