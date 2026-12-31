import type { ProjectRouteMilestone, ProjectRoutePlan } from './types';
const groups = [
 ['py_vars','py_input','py_arithmetic_fundamentals_v2','py_cond','py_strings'],
 ['py_for','py_lists','py_comp','py_tuples','py_sets','py_dict'],
 ['py_while','py_funcs','py_lambda','py_except'],
 ['py_files','py_gen'],
 ['py_oop','py_async','py_asyncio_deep'],
 ['py_unit_tests_v2'],
];
function step(id:string,n:number,title:string,path:string,prompt:string,starter:string,reference:string,testCode:string,hints:string[],acceptance:string[]):ProjectRouteMilestone {
  return {id,title,topicIds:groups[n-1],path,prompt,starter,reference,testCode,hints,acceptance};
}
function options(domain:string):Record<string,string>{
 return {
 py_closures_scope:'Создайте фабрику правила фильтрации '+domain+' с захваченным неизменяемым порогом и тестом двух независимых замыканий.',
 py_decorators:'Добавьте @timed с functools.wraps к вычислению '+domain+'; измерьте длительность и сохраните имя функции.',
 py_iter_protocol:'Реализуйте собственный итератор страниц '+domain+' с StopIteration и тестом пустого набора.',
 py_context_mgr:'Напишите @contextmanager для временного файла '+domain+' с удалением при ошибке.',
 py_dunder_model:'Добавьте __repr__ и __eq__ к модели '+domain+'; проверьте равенство и отображение.',
 py_inheritance_mro:'Вынесите общий интерфейс обработчика '+domain+' в ABC и реализуйте два разных адаптера.',
 py_descriptors:'Используйте @property для вычисляемого показателя '+domain+', проверив невозможность некорректной записи.',
 py_metaclasses:'Добавьте регистрацию подключаемых обработчиков '+domain+' через __init_subclass__ с запретом дублей.',
 py_typing_protocols:'Опишите Protocol источника '+domain+' с методом read() и адаптеры файла и фикстуры.',
 py_memory_slots:'Измерьте sys.getsizeof модели '+domain+' с dataclass(slots=True) и без slots.',
 py_gil_concurrency:'Сравните последовательный и ProcessPoolExecutor расчёт '+domain+' на синтетических объёмах локально.',
 py_packaging_profiling:'Соберите пакет '+domain+' с pyproject.toml и найдите горячую функцию через cProfile.',
 py_security_std:'Добавьте unittest на опасный путь/невалидный вход '+domain+'; не используйте eval/subprocess из входных данных.',
 };
}
const cmds=['python main.py','Откройте report.html в браузере (локальный отчёт).'];
export const PYTHON_PROJECT_ROUTES:ProjectRoutePlan[]=[
{
 projectId:'py_dag_orchestrator',langId:'python',mode:'workspace',title:'Локальный оркестратор DAG-задач',
 summary:'Граф из текстового файла, расписание, симуляция исполнения и повторов, JSON и HTML-отчёт. Без Airflow, удалённых воркеров и внешних ML-сервисов.',
 features:['Валидация DAG','Топологическое расписание и критический путь','Локальные статусы, retries и async-координация','JSON/HTML отчёт'],outcome:'Запустите собственный граф из tasks.txt, изучите зависимости и статусы.',
 entryPath:'main.py',runCommands:cmds,supportFiles:[{path:'tasks.txt',code:'extract|3|\nclean|2|extract\nreport|1|clean\n'}],extensions:['Airflow и Celery в отдельной среде'],topicExtensions:options('DAG-задач'),milestones:[
 step('dag-parse',1,'Разбор задачи','tasks.py','Разберите id|minutes|deps; id/deps с trim и lower, deps через запятую, minutes целое >=0. Запретите пустое id, self-link и дубли. format_minutes(125) → 2h 5m.',
 `def parse_task(line):
    # TODO: контракт строки
    raise NotImplementedError

def format_minutes(minutes):
    # TODO: часы и минуты
    raise NotImplementedError
`,`def parse_task(line):
    name, raw, links = [p.strip() for p in line.split("|")]
    name=name.lower()
    minutes=int(raw)
    deps=tuple(d.strip().lower() for d in links.split(",") if d.strip())
    if not name or minutes<0 or name in deps or len(set(deps))!=len(deps):
        raise ValueError("task")
    return name,minutes,deps

def format_minutes(minutes):
    h,m=divmod(minutes,60)
    return f"{h}h {m}m"
`,`def test_parse():
    assert parse_task(" LOAD | 15 | Fetch, clean ")==("load",15,("fetch","clean"))
    assert parse_task("start|0|")==("start",0,())
    assert format_minutes(125)=="2h 5m"
def test_invalid():
    for line in ("a|-1|","a|2|a","a|2|b,b","|2|"):
        try: parse_task(line)
        except ValueError: pass
        else: raise AssertionError(line)
`,['split и strip выделяют поля; set обнаруживает повтор.','divmod преобразует минуты.'],['Валидные формы и ноль приняты.','Неверные зависимости отклонены.']),
 step('dag-graph',2,'Граф зависимостей','graph.py','Постройте {id:(minutes,deps)} из parse_task; пропустите пустые строки, запретите дубли/неизвестные ссылки. ready_ids(graph,done) — отсортированные id, готовые к выполнению.',
 `from tasks import parse_task
def build_graph(lines):
    # TODO: создать индекс
    raise NotImplementedError
def ready_ids(graph,done):
    # TODO: готовность зависимостей
    raise NotImplementedError
`,`from tasks import parse_task
def build_graph(lines):
    graph={}
    for line in lines:
        if not line.strip(): continue
        name,minutes,deps=parse_task(line)
        if name in graph: raise ValueError("duplicate")
        graph[name]=(minutes,deps)
    for _,deps in graph.values():
        if not set(deps)<=set(graph): raise ValueError("unknown dependency")
    return graph
def ready_ids(graph,done):
    return sorted([n for n,(_,deps) in graph.items() if n not in done and set(deps)<=done])
`,`def test_graph():
    g=build_graph(["b|1|a","","a|2|","c|3|a"])
    assert g["b"]==(1,("a",)) and ready_ids(g,set())==["a"]
    assert ready_ids(g,{"a"})==["b","c"]
def test_unknown():
    for lines in (["a|1|b"],["a|1|","a|2|"]):
        try: build_graph(lines)
        except ValueError: pass
        else: raise AssertionError(lines)
`,['Проверяйте ссылки после создания индекса.','set(deps)<=done означает все зависимости выполнены.'],['Индекс использует parse_task.','Дубликаты и неизвестные имена отклонены.']),
 step('dag-schedule',3,'Расписание без циклов','scheduler.py','schedule(graph) возвращает (id,start,end) по (start,id). start=max(end зависимостей,0), end=start+minutes; использует ready_ids. Если нет готовых при незаконченных — ValueError.',
 `from graph import ready_ids
def schedule(graph):
    # TODO: топологические слои
    raise NotImplementedError
`,`from graph import ready_ids
def schedule(graph):
    ends={}
    slots=[]
    while len(ends)<len(graph):
        ready=ready_ids(graph,set(ends))
        if not ready: raise ValueError("cycle")
        for name in ready:
            minutes,deps=graph[name]
            start=max((ends[d] for d in deps),default=0)
            ends[name]=start+minutes
            slots.append((name,start,ends[name]))
    return sorted(slots,key=lambda x:(x[1],x[0]))
`,`from graph import build_graph
def test_parallel():
    assert schedule(build_graph(["a|3|","b|5|a","c|2|a","d|1|b,c"]))==[("a",0,3),("b",3,8),("c",3,5),("d",8,9)]
def test_cycle():
    assert schedule({})==[]
    try: schedule(build_graph(["a|1|b","b|1|a"]))
    except ValueError: pass
    else: raise AssertionError("cycle")
`,['Храните end в словаре; выбирайте только готовые.','При пустом ready и оставшихся задачах граф цикличен.'],['Слияние ждёт медленную ветвь.','Цикл не зависает.']),
 step('dag-files',4,'Чтение графа и JSON','storage.py','read_lines(path) лениво читает непустые строки; save_plan(path,graph) записывает JSON-список id,start,end через schedule.',
 `import json
from scheduler import schedule
def read_lines(path):
    # TODO: with + yield
    raise NotImplementedError
def save_plan(path,graph):
    # TODO: сериализация schedule
    raise NotImplementedError
`,`import json
from scheduler import schedule
def read_lines(path):
    with open(path,encoding="utf-8") as file:
        for line in file:
            if line.strip(): yield line.strip()
def save_plan(path,graph):
    with open(path,"w",encoding="utf-8") as file:
        json.dump([dict(id=n,start=s,end=e) for n,s,e in schedule(graph)],file,ensure_ascii=False)
`,`from pathlib import Path
from graph import build_graph
def test_io():
    Path("fixture.txt").write_text("a|3|\\n\\nb|2|a\\n",encoding="utf-8")
    rows=read_lines("fixture.txt")
    assert iter(rows) is rows
    save_plan("fixture.json",build_graph(rows))
    assert json.loads(Path("fixture.json").read_text())==[dict(id="a",start=0,end=3),dict(id="b",start=3,end=5)]
`,['Файл открывается во время обхода генератора.','JSON использует уже рассчитанные интервалы.'],['Чтение ленивое; JSON воспроизводит расписание.']),
 step('dag-run',5,'Статус и ограниченные ретраи','runner.py','Run(name,status,attempts). run_graph(graph,action,retries=1) вызывает синхронное action для каждой готовой задачи; failed после retries+1, blocked если зависимость не ok. async run_batch(graphs, action) координирует независимые симуляции через gather (не параллельный CPU).',
 `import asyncio
from dataclasses import dataclass
from graph import ready_ids
from scheduler import schedule
@dataclass(frozen=True)
class Run:
    name:str
    status:str
    attempts:int
def run_graph(graph,action,retries=1):
    # TODO: слои и повтор
    raise NotImplementedError
async def run_batch(graphs,action):
    # TODO: gather независимых графов
    raise NotImplementedError
`,`import asyncio
from dataclasses import dataclass
from graph import ready_ids
from scheduler import schedule
@dataclass(frozen=True)
class Run:
    name:str
    status:str
    attempts:int
def run_graph(graph,action,retries=1):
    schedule(graph)
    if retries<0: raise ValueError("retries")
    results={}
    while len(results)<len(graph):
        for name in ready_ids(graph,set(results)):
            if any(results[d].status!="ok" for d in graph[name][1]):
                results[name]=Run(name,"blocked",0); continue
            for n in range(1,retries+2):
                try:
                    action(name); results[name]=Run(name,"ok",n); break
                except Exception:
                    if n>retries: results[name]=Run(name,"failed",n)
    return results
async def run_batch(graphs,action):
    async def one(g):
        await asyncio.sleep(0)
        return run_graph(g,action)
    return await asyncio.gather(*(one(g) for g in graphs))
`,`from graph import build_graph
def test_fail_and_retry():
    calls={}
    def action(n):
        calls[n]=calls.get(n,0)+1
        if n=="a" or (n=="c" and calls[n]==1): raise RuntimeError("fixture")
    r=run_graph(build_graph(["a|1|","b|2|a","c|1|"]),action)
    assert (r["a"].status,r["a"].attempts)==("failed",2)
    assert r["b"].status=="blocked" and r["c"].attempts==2 and r["c"].status=="ok"
async def test_batch():
    r=await run_batch([build_graph(["a|1|"]),{}],lambda n:None)
    assert r[0]["a"].status=="ok" and r[1]=={}
`,['Проверяйте цикл через schedule, до action.','Число попыток retries+1; зависимые от failed блокируются.'],['Ошибка не останавливает независимую ветвь.','Async batch вызывает реально выполненные графы.']),
 step('dag-app',6,'Рабочий локальный отчёт','main.py','render(lines,action) создаёт HTML с интервалами и статусами, экранирует имена. main читает tasks.txt или demo, сохраняет report.html и plan.json, self_check проверяет цепочку.',
 `from pathlib import Path
from html import escape
from graph import build_graph
from scheduler import schedule
from runner import run_graph
from storage import read_lines,save_plan
DEMO=["extract|3|","clean|2|extract","report|1|clean"]
def render(lines,action):
    # TODO: граф → интервалы → статусы → HTML
    raise NotImplementedError
def self_check():
    # TODO: assert
    raise NotImplementedError
def main():
    # TODO: два артефакта
    raise NotImplementedError
`,`from pathlib import Path
from html import escape
from graph import build_graph
from scheduler import schedule
from runner import run_graph
from storage import read_lines,save_plan
DEMO=["extract|3|","clean|2|extract","report|1|clean"]
def render(lines,action):
    g=build_graph(lines)
    results=run_graph(g,action)
    rows="".join(f"<tr><td>{escape(n)}</td><td>{s}</td><td>{e}</td><td>{results[n].status}</td></tr>" for n,s,e in schedule(g))
    return "<!doctype html><meta charset=utf-8><title>DAG</title><h1>План задач</h1><table><tr><th>Задача</th><th>Начало</th><th>Конец</th><th>Статус</th></tr>"+rows+"</table>"
def self_check():
    assert schedule(build_graph(["a|2|","b|3|a"]))[-1]==("b",2,5)
def main():
    self_check()
    lines=list(read_lines("tasks.txt")) if Path("tasks.txt").exists() else DEMO
    save_plan("plan.json",build_graph(lines))
    Path("report.html").write_text(render(lines,lambda n:None),encoding="utf-8")
    print(Path("report.html").read_text(encoding="utf-8").encode("ascii","xmlcharrefreplace").decode("ascii"))
if __name__=="__main__": main()
`,`def test_render():
    assert "<td>b</td><td>2</td><td>5</td><td>ok</td>" in render(["a|2|","b|3|a"],lambda n:None)
def test_product():
    self_check()
    assert Path("report.html").exists() and Path("plan.json").exists()
`,['Используйте schedule и run_graph, не копируйте расчёт.','Экранируйте имя и сохраните UTF-8.'],['Два артефакта реально создаются.','Изменённый граф меняет HTML.']),
 ],
},

{
 projectId:'py_fastapi_market',langId:'python',mode:'workspace',title:'Локальный маркетплейс: каталог, корзина и заказ',
 summary:'Каталог, корзина, проверка остатков, скидка и JSON-чек. Локальная модель офлайн-магазина без реальных платежей или публичного API.',
 features:['Цены в копейках','Атомарная проверка заказа','Защита от повторного списания','HTML-чек'],outcome:'Измените catalog.txt и order.txt, оформите заказ, откройте чек.',
 entryPath:'main.py',runCommands:cmds,supportFiles:[{path:'catalog.txt',code:'notebook|Тетрадь|199|5\npen|Ручка|79|3\n'},{path:'order.txt',code:'notebook|1\npen|1\n'}],extensions:['FastAPI и SQLAlchemy как отдельная серверная версия'],topicExtensions:options('товаров и заказов'),milestones:[
 step('market-parse',1,'Разбор товара','catalog.py','parse_product: SKU|name|price_cents|stock, SKU uppercase, непустые имя/SKU, цена/остаток целые >=0. money(cents) форматирует рубли с 2 цифрами.',
 `def parse_product(line):
    # TODO: поля товара
    raise NotImplementedError
def money(cents):
    # TODO: рубли и копейки
    raise NotImplementedError
`,`def parse_product(line):
    sku,name,raw,quantity=[p.strip() for p in line.split("|")]
    price,stock=int(raw),int(quantity)
    if not sku or not name or price<0 or stock<0: raise ValueError("product")
    return sku.upper(),name,price,stock
def money(cents):
    rub,kopeks=divmod(cents,100)
    return f"{rub}.{kopeks:02d}"
`,`def test_parse():
    assert parse_product(" ab | Notebook |1250|3")==("AB","Notebook",1250,3)
    assert money(1250)=="12.50" and money(5)=="0.05"
def test_invalid():
    for line in ("A|X|-1|1","A|X|1|-1","|X|1|1","A||1|1"):
        try: parse_product(line)
        except ValueError: pass
        else: raise AssertionError(line)
`,['Целые минимальные денежные единицы исключают float.','Проверьте оба числовых поля.'],['Цена форматируется точно.','Неверные строки отклоняются.']),
 step('market-cart',2,'Индекс товаров и корзина','basket.py','build_catalog(lines) → {sku: {name,price,stock}}, запретите дубли. basket(items) суммирует (sku,qty), qty строго int>0, normalized SKU. available — упорядоченные SKU в наличии.',
 `from catalog import parse_product
def build_catalog(lines):
    # TODO: индекс
    raise NotImplementedError
def basket(items):
    # TODO: количества
    raise NotImplementedError
def available(catalog):
    # TODO: наличие
    raise NotImplementedError
`,`from catalog import parse_product
def build_catalog(lines):
    catalog={}
    for line in lines:
        if not line.strip(): continue
        sku,name,price,stock=parse_product(line)
        if sku in catalog: raise ValueError("duplicate")
        catalog[sku]=dict(name=name,price=price,stock=stock)
    return catalog
def basket(items):
    result={}
    for sku,qty in items:
        sku=sku.strip().upper()
        if not sku or type(qty) is not int or qty<=0: raise ValueError("quantity")
        result[sku]=result.get(sku,0)+qty
    return result
def available(catalog):
    return sorted([sku for sku,row in catalog.items() if row["stock"]>0])
`,`def test_cart():
    cat=build_catalog(["a|Book|200|3","b|Pen|30|0"])
    assert available(cat)==["A"] and cat["A"]["price"]==200
    assert basket([("a",1),(" A ",2)])=={"A":3}
def test_dup():
    try: build_catalog(["a|A|1|1","A|B|2|2"])
    except ValueError: pass
    else: raise AssertionError("duplicate")
    try: basket([("a",0)])
    except ValueError: pass
    else: raise AssertionError("quantity")
`,['Распакуйте кортеж parse_product.','Словарь корзины суммирует повтор.'],['Каталог не мутируется при формировании корзины.']),
 step('market-quote',3,'Расчёт цены и скидки','quote.py','quote(catalog,cart,discount=0) проверяет все SKU и остатки, discount — int 0..30. Верните (rows [(sku,qty,line_total)],subtotal,saved,total), скидку округляйте вниз. Пустую корзину отклоните.',
 `def quote(catalog,cart,discount=0):
    # TODO: строки заказа и общая сумма
    raise NotImplementedError
`,`def quote(catalog,cart,discount=0):
    if not cart or type(discount) is not int or not 0<=discount<=30: raise ValueError("order")
    rows=[]
    keys=sorted(cart); i=0
    while i<len(keys):
        sku=keys[i];qty=cart[sku]
        if sku not in catalog or type(qty) is not int or not 0<qty<=catalog[sku]["stock"]: raise ValueError("stock")
        rows.append((sku,qty,qty*catalog[sku]["price"])); i+=1
    subtotal=sum(r[2] for r in rows);saved=subtotal*discount//100
    return sorted(rows,key=lambda r:r[0]),subtotal,saved,subtotal-saved
`,`from basket import build_catalog,basket
def test_quote():
    cat=build_catalog(["a|Book|101|4","b|Pen|49|2"])
    assert quote(cat,basket([("b",1),("a",2)]),10)==([("A",2,202),("B",1,49)],251,25,226)
    assert cat["A"]["stock"]==4
def test_stock():
    cat=build_catalog(["a|Book|10|1"])
    for cart,discount in (({"A":2},0),({"B":1},0),({},0),({"A":1},31)):
        try: quote(cat,cart,discount)
        except ValueError: pass
        else: raise AssertionError(cart)
`,['Проверьте количество до умножения.','discount в копейках: subtotal*discount//100.'],['Точный денежный расчёт.','Неверный заказ не изменяет остатки.']),
 step('market-io',4,'Файлы каталога, заказа и чека','store.py','read_lines лениво отдаёт непустые строки; read_order(path) читает sku|qty через read_lines. save_receipt/load_receipt сохраняют JSON-словарь.',
 `import json
def read_lines(path):
    # TODO: with + yield
    raise NotImplementedError
def read_order(path):
    # TODO: пары sku/qty
    raise NotImplementedError
def save_receipt(path,value):
    # TODO: JSON
    raise NotImplementedError
def load_receipt(path):
    # TODO: JSON
    raise NotImplementedError
`,`import json
def read_lines(path):
    with open(path,encoding="utf-8") as file:
        for line in file:
            if line.strip(): yield line.strip()
def read_order(path):
    for line in read_lines(path):
        sku,qty=line.split("|")
        yield sku,int(qty)
def save_receipt(path,value):
    with open(path,"w",encoding="utf-8") as file: json.dump(value,file,ensure_ascii=False)
def load_receipt(path):
    with open(path,encoding="utf-8") as file: return json.load(file)
`,`from pathlib import Path
from basket import build_catalog,basket
def test_files():
    Path("cat.txt").write_text("a|Тетрадь|99|2\\n\\n",encoding="utf-8")
    rows=read_lines("cat.txt")
    assert iter(rows) is rows and build_catalog(rows)["A"]["name"]=="Тетрадь"
    Path("order.txt").write_text("a|2\\n",encoding="utf-8")
    assert basket(read_order("order.txt"))=={"A":2}
    value={"total":198,"items":[["A",2,198]]}
    save_receipt("receipt_fixture.json",value)
    assert load_receipt("receipt_fixture.json")==value
`,['Парсер заказа отдаёт пары в basket.','with закрывает файл при завершении.'],['Читаются пользовательские файлы и сохраняется JSON.']),
 step('market-checkout',5,'Оформление и защита остатка','checkout.py','Receipt — dataclass. Checkout.place под синхронным контролем id вызывает quote, только после успеха уменьшает stock. place_async использует asyncio.Lock, place_batch — gather; при конкурентном запросе последний товар получает один заказ.',
 `import asyncio
from dataclasses import dataclass
from quote import quote
@dataclass(frozen=True)
class Receipt:
    order_id:str
    rows:list
    subtotal:int
    saved:int
    total:int
class Checkout:
    def __init__(self,catalog):
        # TODO: состояние
        raise NotImplementedError
    def place(self,order_id,cart,discount=0):
        # TODO: проверить и списать
        raise NotImplementedError
    async def place_async(self,order_id,cart,discount=0):
        # TODO: lock
        raise NotImplementedError
    async def place_batch(self,orders):
        # TODO: gather
        raise NotImplementedError
`,`import asyncio
from dataclasses import dataclass
from quote import quote
@dataclass(frozen=True)
class Receipt:
    order_id:str
    rows:list
    subtotal:int
    saved:int
    total:int
class Checkout:
    def __init__(self,catalog):
        self.catalog=catalog;self.completed=set();self.lock=asyncio.Lock()
    def place(self,order_id,cart,discount=0):
        if not order_id or order_id in self.completed: raise ValueError("duplicate")
        rows,subtotal,saved,total=quote(self.catalog,cart,discount)
        for sku,qty,_ in rows: self.catalog[sku]["stock"]-=qty
        self.completed.add(order_id)
        return Receipt(order_id,rows,subtotal,saved,total)
    async def place_async(self,order_id,cart,discount=0):
        async with self.lock:
            return self.place(order_id,cart,discount)
    async def place_batch(self,orders):
        return await asyncio.gather(*(self.place_async(*o) for o in orders),return_exceptions=True)
`,`from basket import build_catalog
def test_duplicate():
    cat=build_catalog(["a|Book|101|2"]);shop=Checkout(cat)
    assert shop.place("one",{"A":1},10).total==91
    try: shop.place("one",{"A":1})
    except ValueError: pass
    else: raise AssertionError("duplicate")
    assert cat["A"]["stock"]==1
async def test_batch():
    cat=build_catalog(["a|Book|1|1"]);shop=Checkout(cat)
    results=await shop.place_batch([("x",{"A":1}),("y",{"A":1})])
    assert sum(isinstance(x,Receipt) for x in results)==1 and cat["A"]["stock"]==0
`,['quote проверяет весь заказ до списания.','Lock охватывает async-критическую секцию.'],['Повторный id не списывает товар.','Последний товар не продан дважды.']),
 step('market-app',6,'Локальный заказ и HTML-чек','main.py','render_receipt выводит реальные строки, скидку и итог, экранирует имена. main читает catalog.txt, order.txt (sku|qty), по умолчанию demo, вызывает Checkout, пишет JSON/HTML. self_check проверяет скидку.',
 `from pathlib import Path
from html import escape
from dataclasses import asdict
from basket import build_catalog,basket,available
from quote import quote
from checkout import Checkout
from catalog import money
from store import read_lines,read_order,save_receipt
DEMO=["notebook|Тетрадь|199|5","pen|Ручка|79|3"]
def render_receipt(catalog,receipt):
    # TODO: отчёт
    raise NotImplementedError
def self_check():
    # TODO: assert
    raise NotImplementedError
def main():
    # TODO: загрузка, заказ, экспорт
    raise NotImplementedError
`,`from pathlib import Path
from html import escape
from dataclasses import asdict
from basket import build_catalog,basket,available
from quote import quote
from checkout import Checkout
from catalog import money
from store import read_lines,read_order,save_receipt
DEMO=["notebook|Тетрадь|199|5","pen|Ручка|79|3"]
def render_receipt(catalog,receipt):
    rows="".join(f"<tr><td>{escape(catalog[s]['name'])}</td><td>{q}</td><td>{money(t)}</td></tr>" for s,q,t in receipt.rows)
    return "<!doctype html><meta charset=utf-8><title>Чек</title><h1>Заказ "+escape(receipt.order_id)+"</h1><table>"+rows+"</table><p>Скидка: "+money(receipt.saved)+"</p><p>Итого: "+money(receipt.total)+" ₽</p>"
def self_check():
    assert quote(build_catalog(["a|Book|101|1"]),{"A":1},10)[-1]==91
def main():
    self_check()
    cat=build_catalog(read_lines("catalog.txt") if Path("catalog.txt").exists() else DEMO)
    items=read_order("order.txt") if Path("order.txt").exists() else [(sku,1) for sku in available(cat)[:2]]
    receipt=Checkout(cat).place("local-1",basket(items),10)
    save_receipt("receipt.json",asdict(receipt))
    Path("report.html").write_text(render_receipt(cat,receipt),encoding="utf-8")
    print(Path("report.html").read_text(encoding="utf-8").encode("ascii","xmlcharrefreplace").decode("ascii"))
if __name__=="__main__": main()
`,`from store import load_receipt
def test_custom():
    cat=build_catalog(["x|<b>Book</b>|105|2"])
    r=Checkout(cat).place("test",{"X":2},10)
    html=render_receipt(cat,r)
    assert "&lt;b&gt;Book&lt;/b&gt;" in html and "1.89" in html
def test_files():
    self_check()
    assert Path("report.html").exists() and load_receipt("receipt.json")["total"]==251
`,['HTML использует рассчитанный Receipt, не пересчитывает цену.','Изменяемые входные файлы независимы от кода.'],['Отчёт/JSON создаются при запуске.','Данные пользователя меняют чек.']),
 ],
},
{
 projectId:'py_quant_analytics',langId:'python',mode:'workspace',title:'Учебный бэктест и аналитика портфеля',
 summary:'Цены из CSV, проверка временных рядов, MA-сигнал по прошлым данным, доходность/просадка и локальный отчёт. Учебная симуляция, не финансовый совет.',
 features:['Нормализация CSV','Группировка по тикеру','Бэктест без look-ahead','Таблица риска и curve.csv'],outcome:'Загрузите свой prices.csv и сравните стратегии на разных инструментах.',
 entryPath:'main.py',runCommands:cmds,supportFiles:[{path:'prices.csv',code:'date,symbol,close_cents\n2025-01-01,A,100\n2025-01-02,A,110\n2025-01-03,A,121\n2025-01-01,B,100\n2025-01-02,B,110\n2025-01-03,B,80\n'}],extensions:['Комиссии, walk-forward и Pandas'],topicExtensions:options('временных рядов'),milestones:[
 step('quant-parse',1,'Контракт котировки','prices.py','parse_price: date,symbol,close_cents; дата ISO через datetime, тикер uppercase, цена >0 целое. change_bps(old,new) — округлённая доходность в базисных пунктах.',
 `from datetime import date
def parse_price(line):
    # TODO: дата, тикер, цена
    raise NotImplementedError
def change_bps(old,new):
    # TODO: доходность
    raise NotImplementedError
`,`from datetime import date
def parse_price(line):
    day,symbol,raw=[s.strip() for s in line.split(",")]
    day=date.fromisoformat(day).isoformat();value=int(raw)
    if not symbol or value<=0: raise ValueError("quote")
    return day,symbol.upper(),value
def change_bps(old,new):
    if min(old,new)<=0: raise ValueError("price")
    return round((new-old)*10000/old)
`,`def test_price():
    assert parse_price("2025-01-02, abc, 1030")==("2025-01-02","ABC",1030)
    assert change_bps(100,105)==500 and change_bps(100,90)==-1000
def test_invalid():
    for line in ("2025-02-30,A,100","2025-01-01,A,0","2025-01-01,,9"):
        try: parse_price(line)
        except ValueError: pass
        else: raise AssertionError(line)
`,['date.fromisoformat проверяет календарь.','bps=(new-old)/old*10000.'],['Даты и положительность цены валидированы.']),
 step('quant-series',2,'Группировка временных рядов','series.py','build_series(lines) возвращает {symbol:[(day,cents)]}, сортирует по дате и запрещает повтор (day,symbol). symbols_with_history(data,n) — тикеры с >=n записей.',
 `from prices import parse_price
def build_series(lines):
    # TODO: группировать и сортировать
    raise NotImplementedError
def symbols_with_history(data,n):
    # TODO: фильтр
    raise NotImplementedError
`,`from prices import parse_price
def build_series(lines):
    data={};seen=set()
    for line in lines:
        if not line.strip(): continue
        day,symbol,price=parse_price(line);key=(day,symbol)
        if key in seen: raise ValueError("duplicate")
        seen.add(key);data.setdefault(symbol,[]).append((day,price))
    return {s:sorted(rows) for s,rows in data.items()}
def symbols_with_history(data,n):
    return sorted([s for s,r in data.items() if len(r)>=n])
`,`def test_group():
    d=build_series(["2025-01-03,A,120","2025-01-01,B,50","2025-01-01,A,100"])
    assert d["A"]==[("2025-01-01",100),("2025-01-03",120)] and symbols_with_history(d,2)==["A"]
def test_duplicate():
    try: build_series(["2025-01-01,a,100","2025-01-01,A,101"])
    except ValueError: pass
    else: raise AssertionError("duplicate")
`,['Ключ (date,symbol) уникален.','ISO-даты сортируются строково.'],['Порядок входа не влияет на ряд.']),
 step('quant-strategy',3,'Кривая капитала без look-ahead','strategy.py','backtest(rows,window=2,initial=10000) возвращает [(day,equity,invested)] и (return_bps, drawdown_bps). В i>=window позиция открыта если вчерашняя цена > MA предыдущих window цен; примените изменение вчера→сегодня, округлите капитал. Просадка от исторического пика, пустой ряд/окно<2/initial<=0 — ошибка.',
 `def backtest(rows,window=2,initial=10000):
    # TODO: сигнал по прошлому, кривая, риск
    raise NotImplementedError
`,`def backtest(rows,window=2,initial=10000):
    if not rows or window<2 or initial<=0: raise ValueError("inputs")
    equity=peak=initial;max_dd=0;curve=[];i=0
    while i<len(rows):
        day,current=rows[i];invested=False
        if i>=window:
            history=[p for _,p in rows[i-window:i]]
            invested=history[-1]>sum(history)/window
            if invested: equity=round(equity*current/history[-1])
        peak=max(peak,equity);max_dd=max(max_dd,round((peak-equity)*10000/peak))
        curve.append((day,equity,invested));i+=1
    return curve,(round((equity-initial)*10000/initial),max_dd)
`,`def test_backtest():
    rows=[("d1",100),("d2",120),("d3",132),("d4",66)]
    curve,metrics=backtest(rows)
    assert [r[1] for r in curve]==[10000,10000,11000,5500]
    assert [r[2] for r in curve]==[False,False,True,True] and metrics==(-4500,5000)
def test_no_future():
    curve,_=backtest([("a",100),("b",90),("c",200)])
    assert curve[-1]==("c",10000,False)
    try: backtest([])
    except ValueError: pass
    else: raise AssertionError("empty")
`,['Сигнал только rows[i-window:i].','Просадка относится к предыдущему пику капитала.'],['Нет заглядывания в будущее.','Точная просадка на контрольных данных.']),
 step('quant-io',4,'CSV и экспорт кривой','price_io.py','read_prices(path) читает CSV date,symbol,close_cents, отдаёт строки парсеру по одной. write_curve(path,curve) записывает CSV date,equity_cents,invested (0/1).',
 `import csv
def read_prices(path):
    # TODO: DictReader + yield
    raise NotImplementedError
def write_curve(path,curve):
    # TODO: writer
    raise NotImplementedError
`,`import csv
def read_prices(path):
    with open(path,encoding="utf-8",newline="") as file:
        for row in csv.DictReader(file):
            yield ",".join((row["date"],row["symbol"],row["close_cents"]))
def write_curve(path,curve):
    with open(path,"w",encoding="utf-8",newline="") as file:
        writer=csv.writer(file);writer.writerow(["date","equity_cents","invested"])
        for day,equity,invested in curve: writer.writerow([day,equity,int(invested)])
`,`from pathlib import Path
from series import build_series
from strategy import backtest
def test_cycle():
    Path("prices_fixture.csv").write_text("date,symbol,close_cents\\n2025-01-01,X,100\\n2025-01-02,X,110\\n2025-01-03,X,121\\n",encoding="utf-8")
    source=read_prices("prices_fixture.csv")
    assert iter(source) is source
    curve,_=backtest(build_series(source)["X"])
    write_curve("curve_fixture.csv",curve)
    with open("curve_fixture.csv",newline="") as file: rows=list(csv.DictReader(file))
    assert rows[-1]=={"date":"2025-01-03","equity_cents":"11000","invested":"1"}
`,['DictReader учитывает заголовки.','Экспортируйте результаты backtest.'],['CSV round-trip на фактическом файле.']),
 step('quant-compare',5,'Метрики и сравнение инструментов','analytics.py','Analysis dataclass(symbol,return_bps,drawdown_bps,curve). analyze(data,window=2) применяет backtest, сортирует по убыванию доходности и symbol. compare_batches(datasets) — async gather независимых расчётов, не параллельный CPU.',
 `import asyncio
from dataclasses import dataclass
from strategy import backtest
@dataclass(frozen=True)
class Analysis:
    symbol:str
    return_bps:int
    drawdown_bps:int
    curve:list
def analyze(data,window=2):
    # TODO: расчёт каждого ряда
    raise NotImplementedError
async def compare_batches(datasets):
    # TODO: координация
    raise NotImplementedError
`,`import asyncio
from dataclasses import dataclass
from strategy import backtest
@dataclass(frozen=True)
class Analysis:
    symbol:str
    return_bps:int
    drawdown_bps:int
    curve:list
def analyze(data,window=2):
    result=[]
    for symbol,rows in data.items():
        if not rows: continue
        curve,(gain,drawdown)=backtest(rows,window)
        result.append(Analysis(symbol,gain,drawdown,curve))
    return sorted(result,key=lambda r:(-r.return_bps,r.symbol))
async def compare_batches(datasets):
    async def one(data):
        await asyncio.sleep(0)
        return analyze(data)
    return await asyncio.gather(*(one(data) for data in datasets))
`,`def test_rank():
    data={"A":[("1",100),("2",110),("3",121)],"B":[("1",100),("2",110),("3",55)],"Z":[]}
    r=analyze(data)
    assert [(x.symbol,x.return_bps,x.drawdown_bps) for x in r]==[("A",1000,0),("B",-5000,5000)]
async def test_batch():
    r=await compare_batches([{},{"A":[("1",100)]}])
    assert r[0]==[] and r[1][0].return_bps==0
`,['Переиспользуйте backtest вместо дублирования формул.','Sort key=(-return_bps,symbol).'],['Отчёт сортируется по рассчитанному результату.']),
 step('quant-app',6,'Пользовательский CSV и отчёт','main.py','render(results) формирует HTML-таблицу тикеров, доходности/просадки в %. main читает prices.csv либо demo, вызывает analyze, сохраняет curve.csv лидера и report.html. self_check — тест без look-ahead.',
 `from pathlib import Path
from html import escape
from series import build_series
from strategy import backtest
from analytics import analyze
from price_io import read_prices,write_curve
DEMO=["2025-01-01,A,100","2025-01-02,A,110","2025-01-03,A,121","2025-01-01,B,100","2025-01-02,B,110","2025-01-03,B,80"]
def render(results):
    # TODO: HTML
    raise NotImplementedError
def self_check():
    # TODO: assert
    raise NotImplementedError
def main():
    # TODO: загрузка и два артефакта
    raise NotImplementedError
`,`from pathlib import Path
from html import escape
from series import build_series
from strategy import backtest
from analytics import analyze
from price_io import read_prices,write_curve
DEMO=["2025-01-01,A,100","2025-01-02,A,110","2025-01-03,A,121","2025-01-01,B,100","2025-01-02,B,110","2025-01-03,B,80"]
def render(results):
    rows="".join(f"<tr><td>{escape(r.symbol)}</td><td>{r.return_bps/100:.2f}%</td><td>{r.drawdown_bps/100:.2f}%</td></tr>" for r in results)
    return "<!doctype html><meta charset=utf-8><title>Бэктест</title><h1>Учебная стратегия</h1><p>Исторический результат не предсказывает будущий.</p><table><tr><th>Тикер</th><th>Доходность</th><th>Просадка</th></tr>"+rows+"</table>"
def self_check():
    curve,_=backtest([("a",100),("b",90),("c",200)])
    assert curve[-1][1]==10000
def main():
    self_check()
    data=build_series(read_prices("prices.csv") if Path("prices.csv").exists() else DEMO)
    results=analyze(data)
    write_curve("curve.csv",results[0].curve if results else [])
    Path("report.html").write_text(render(results),encoding="utf-8")
    print(Path("report.html").read_text(encoding="utf-8").encode("ascii","xmlcharrefreplace").decode("ascii"))
if __name__=="__main__": main()
`,`def test_report():
    html=render(analyze(build_series(DEMO)))
    assert "10.00%" in html and "27.27%" in html and html.index("<td>A</td>")<html.index("<td>B</td>")
    assert "0.00%" in render(analyze({"NEW":[("a",100)]}))
def test_artifacts():
    self_check()
    assert Path("curve.csv").exists() and Path("report.html").exists()
`,['Используйте analyze и write_curve.','bps/100 только при отображении.'],['Смена CSV изменяет результат.','Ограничение учебной симуляции явно указано.']),
 ],
},

{
 projectId:'py_celery_hub',langId:'python',mode:'workspace',title:'Локальный диспетчер вебхуков',
 summary:'Очередь событий с приоритетом, дедупликацией, HMAC, виртуальным backoff и dead-letter журналом. Доставка симулируется, HTTP/Celery не запускаются.',
 features:['Нормализация и дедупликация событий','HMAC-SHA256 и план повторов','Локальный транспорт с ошибками','JSONL и HTML-журнал'],outcome:'Загрузите events.txt и проверьте доставку через контролируемую симуляцию.',
 entryPath:'main.py',runCommands:cmds,supportFiles:[{path:'events.txt',code:'one|mail|3|ok\ntwo|push|2|retry\nthree|mail|1|fail\n'}],extensions:['Реальные очереди Celery, брокер и TLS-интеграции'],topicExtensions:options('событий доставки'),milestones:[
 step('hub-event',1,'Разбор события','events.py','parse_event: id|topic|priority|payload (payload может содержать |), id/topic непустые, тема lower, priority целое 0..3, payload не пустой. delay(base,attempt) возвращает base*2**(attempt-1), base>=0, attempt>=1.',
 `def parse_event(line):
    # TODO: контракт
    raise NotImplementedError
def delay(base,attempt):
    # TODO: экспоненциальная задержка
    raise NotImplementedError
`,`def parse_event(line):
    event,topic,raw,payload=[s.strip() for s in line.split("|",3)]
    p=int(raw)
    if not event or not topic or not payload or not 0<=p<=3: raise ValueError("event")
    return event,topic.lower(),p,payload
def delay(base,attempt):
    if base<0 or attempt<1: raise ValueError("delay")
    return base*2**(attempt-1)
`,`def test_event():
    assert parse_event(" a | MAIL | 2 | data|more ")==("a","mail",2,"data|more")
    assert [delay(3,n) for n in (1,2,3)]==[3,6,12]
def test_invalid():
    for line in ("a|mail|4|x","|mail|1|x","a||1|x","a|mail|1|"):
        try: parse_event(line)
        except ValueError: pass
        else: raise AssertionError(line)
`,['split("|",3) сохраняет payload.','Задержка растёт экспоненциально.'],['Приоритет и обязательные поля проверены.']),
 step('hub-queue',2,'Дедупликация и приоритет','event_queue.py','queue(lines) возвращает события, сортируя (-priority,id); одинаковый id+данные считается дубликатом и пропускается, конфликтующий id вызывает ValueError. counts(events) — частоты по topic.',
 `from events import parse_event
def queue(lines):
    # TODO: unique event, сортировка
    raise NotImplementedError
def counts(events):
    # TODO: частоты
    raise NotImplementedError
`,`from events import parse_event
def queue(lines):
    index={}
    for line in lines:
        if not line.strip(): continue
        row=parse_event(line);key=row[0]
        if key in index and index[key]!=row: raise ValueError("conflict")
        index[key]=row
    return sorted(list(index.values()),key=lambda r:(-r[2],r[0]))
def counts(events):
    topics={r[1] for r in events}
    return {t:len([r for r in events if r[1]==t]) for t in topics}
`,`def test_priority():
    rows=queue(["b|mail|1|x","a|mail|3|y","b|mail|1|x","c|push|1|q"])
    assert [r[0] for r in rows]==["a","b","c"] and counts(rows)=={"mail":2,"push":1}
def test_conflict():
    try: queue(["a|mail|1|x","a|mail|1|y"])
    except ValueError: pass
    else: raise AssertionError("conflict")
`,['Словарь id хранит единственный оригинал.','Высокий priority — первый.'],['Повтор не доставляется дважды.','Конфликт id не теряется молча.']),
 step('hub-policy',3,'Подпись и виртуальные повторы','policy.py','sign(event,secret) — HMAC-SHA256 hex для UTF-8 "id|topic|priority|payload"; verify использует compare_digest. retry_times(base,retries) — накопленное время повторов после t=0 (например [2,6,14]); retries 0..8.',
 `import hmac
from events import delay
def sign(event,secret):
    # TODO: подпись bytes
    raise NotImplementedError
def verify(event,secret,signature):
    # TODO: сравнение
    raise NotImplementedError
def retry_times(base,retries):
    # TODO: накопленное расписание
    raise NotImplementedError
`,`import hmac
from events import delay
def sign(event,secret):
    if not secret: raise ValueError("secret")
    message="|".join(map(str,event)).encode()
    return hmac.new(secret.encode(),message,"sha256").hexdigest()
def verify(event,secret,signature):
    return hmac.compare_digest(sign(event,secret),signature)
def retry_times(base,retries):
    if base<0 or not 0<=retries<=8: raise ValueError("retry")
    times=[];attempt=1;elapsed=0
    while attempt<=retries:
        elapsed+=delay(base,attempt);times.append(elapsed);attempt+=1
    return sorted(times,key=lambda t:t)
`,`import hashlib
def test_signature():
    row=("a","mail",1,"hello")
    expected=hmac.new(b"demo",b"a|mail|1|hello",hashlib.sha256).hexdigest()
    assert sign(row,"demo")==expected and verify(row,"demo",expected)
    assert not verify(("a","mail",1,"other"),"demo",expected)
def test_times():
    assert retry_times(2,3)==[2,6,14] and retry_times(3,0)==[]
    try: retry_times(2,9)
    except ValueError: pass
    else: raise AssertionError("limit")
`,['HMAC использует ключ и каноническое сообщение.','Задержки накапливаются, а не заменяют время.'],['Подмена payload обнаруживается.','Верхняя граница retries соблюдена.']),
 step('hub-log',4,'Файлы событий и журнал','journal.py','read_events(path) ленивый генератор строк. write_log(path,rows) пишет JSONL; read_log(path) лениво декодирует непустые JSON-строки.',
 `import json
def read_events(path):
    # TODO: with + yield
    raise NotImplementedError
def write_log(path,rows):
    # TODO: JSONL
    raise NotImplementedError
def read_log(path):
    # TODO: JSON decode
    raise NotImplementedError
`,`import json
def read_events(path):
    with open(path,encoding="utf-8") as file:
        for line in file:
            if line.strip(): yield line.strip()
def write_log(path,rows):
    with open(path,"w",encoding="utf-8") as file:
        for row in rows: file.write(json.dumps(row,ensure_ascii=False)+"\\n")
def read_log(path):
    with open(path,encoding="utf-8") as file:
        for line in file:
            if line.strip(): yield json.loads(line)
`,`from pathlib import Path
from event_queue import queue
def test_io():
    Path("events_fixture.txt").write_text("a|email|3|данные\\n\\n",encoding="utf-8")
    stream=read_events("events_fixture.txt")
    assert iter(stream) is stream and queue(stream)[0][3]=="данные"
    rows=[dict(id="a",status="dead"),dict(id="b",status="ok")]
    write_log("journal_fixture.jsonl",rows)
    assert list(read_log("journal_fixture.jsonl"))==rows
`,['Одна запись журнала — одна JSON-строка.','Не загружайте файл целиком ради чтения.'],['Ленивый round-trip UTF-8.']),
 step('hub-dispatch',5,'Диспетчер с retry/dead-letter','dispatcher.py','Delivery dataclass(id,status,attempts,elapsed). deliver(events,transport,secret,base=2,retries=2) вызывает transport(event,signature,attempt) → bool; при False/Exception повтор, elapsed из retry_times; после исчерпания dead. deliver_batches async gather независимых симуляций.',
 `import asyncio
from dataclasses import dataclass
from policy import sign,retry_times
@dataclass(frozen=True)
class Delivery:
    id:str
    status:str
    attempts:int
    elapsed:int
def deliver(events,transport,secret,base=2,retries=2):
    # TODO: retry, dead-letter
    raise NotImplementedError
async def deliver_batches(batches,transport,secret):
    # TODO: gather
    raise NotImplementedError
`,`import asyncio
from dataclasses import dataclass
from policy import sign,retry_times
@dataclass(frozen=True)
class Delivery:
    id:str
    status:str
    attempts:int
    elapsed:int
def deliver(events,transport,secret,base=2,retries=2):
    times=[0]+retry_times(base,retries);result=[]
    for event in events:
        status="dead"
        for attempt,elapsed in enumerate(times,1):
            try: ok=transport(event,sign(event,secret),attempt)
            except Exception: ok=False
            if ok: status="ok";break
        result.append(Delivery(event[0],status,attempt,elapsed))
    return result
async def deliver_batches(batches,transport,secret):
    async def one(events):
        await asyncio.sleep(0)
        return deliver(events,transport,secret)
    return await asyncio.gather(*(one(b) for b in batches))
`,`from event_queue import queue
from policy import verify
def test_retry_and_dead():
    def transport(event,sig,n):
        assert verify(event,"fixture",sig)
        return event[0]!="dead" and n>=2
    r=deliver(queue(["ok|mail|3|x","dead|push|2|y"]),transport,"fixture")
    assert [(x.id,x.status,x.attempts,x.elapsed) for x in r]==[("ok","ok",2,2),("dead","dead",3,6)]
async def test_batch():
    r=await deliver_batches([queue(["a|mail|1|x"]),[]],lambda *args:True,"secret")
    assert r[0][0].status=="ok" and r[1]==[]
`,['Времена [0]+retry_times задают попытки без реального ожидания.','Передавайте actual signature в контролируемый transport.'],['Retry и dead-letter отражают реальные исходы симуляции.']),
 step('hub-app',6,'Локальный журнал доставки','main.py','render(results) показывает id/status/attempts/elapsed. main читает events.txt или demo; транспорт симулирует успех, retry (payload retry) и dead (payload fail). Пишет deliveries.jsonl и HTML, не отправляет HTTP. self_check проверяет backoff.',
 `from pathlib import Path
from html import escape
from dataclasses import asdict
from event_queue import queue
from policy import retry_times
from dispatcher import deliver
from journal import read_events,write_log
DEMO=["one|mail|3|ok","two|push|2|retry","three|mail|1|fail"]
def simulate(event,signature,attempt):
    # TODO: локальные сценарии
    raise NotImplementedError
def render(results):
    # TODO: HTML
    raise NotImplementedError
def self_check():
    # TODO: assert
    raise NotImplementedError
def main():
    # TODO: загрузка и журнал
    raise NotImplementedError
`,`from pathlib import Path
from html import escape
from dataclasses import asdict
from event_queue import queue
from policy import retry_times
from dispatcher import deliver
from journal import read_events,write_log
DEMO=["one|mail|3|ok","two|push|2|retry","three|mail|1|fail"]
def simulate(event,signature,attempt):
    return event[3]!="fail" and (event[3]!="retry" or attempt>=2)
def render(results):
    rows="".join(f"<tr><td>{escape(r.id)}</td><td>{r.status}</td><td>{r.attempts}</td><td>{r.elapsed}</td></tr>" for r in results)
    return "<!doctype html><meta charset=utf-8><title>Доставки</title><h1>Симуляция очереди</h1><table><tr><th>id</th><th>Статус</th><th>Попытки</th><th>Время</th></tr>"+rows+"</table>"
def self_check():
    assert retry_times(2,2)==[2,6]
def main():
    self_check()
    rows=queue(read_events("events.txt") if Path("events.txt").exists() else DEMO)
    results=deliver(rows,simulate,"local-demo-key")
    write_log("deliveries.jsonl",[asdict(r) for r in results])
    Path("report.html").write_text(render(results),encoding="utf-8")
    print(Path("report.html").read_text(encoding="utf-8").encode("ascii","xmlcharrefreplace").decode("ascii"))
if __name__=="__main__": main()
`,`from journal import read_log
def test_report():
    rows=deliver(queue(["custom|email|1|retry","bad|push|2|fail"]),simulate,"fixture")
    html=render(rows)
    assert "<td>custom</td><td>ok</td><td>2</td><td>2</td>" in html
    assert "<td>bad</td><td>dead</td><td>3</td><td>6</td>" in html
def test_artifacts():
    self_check()
    assert len(list(read_log("deliveries.jsonl")))==3 and Path("report.html").exists()
`,['Используйте фактический deliver и JSONL.','Транспорт — строго локальная симуляция.'],['Два контрастных события дают разные статусы.','Отчёт запускается без брокера и внешнего сервиса.']),
 ],
},
{
 projectId:'py_qa_platform',langId:'python',mode:'workspace',title:'Локальный раннер контрактных API-тестов',
 summary:'Контракты и ответы из файлов, проверка HTTP-статуса, JSON-поля, SLA, сводка passed/failed, HTML/JSON. Без реальных сетевых запросов.',
 features:['Параметризованные контракты','Проверка статус/поле/задержка','Модель результата и async batch','Отчёт регрессии'],outcome:'Запустите contracts.txt и responses.jsonl на своих локальных фикстурах.',
 entryPath:'main.py',runCommands:cmds,supportFiles:[{path:'contracts.txt',code:'get|GET|/items|200|items\ncreate|POST|/items|201|id\n'},{path:'responses.jsonl',code:'{"id":"get","status":200,"body":{"items":[]},"ms":20}\n{"id":"create","status":500,"body":{},"ms":250}\n'}],extensions:['Pytest и интеграционные HTTP-тесты в отдельной среде'],topicExtensions:options('контрактов API'),milestones:[
 step('qa-contract',1,'Парсер API-контракта','contracts.py','parse_contract: id|method|path|expected_status|key; id/key непустые, method GET/POST/PUT/DELETE, path начинается / и не //; status целое 100..599. latency_bucket(ms,sla) → within/slow, отрицательные значения запрещены.',
 `def parse_contract(line):
    # TODO: контракт
    raise NotImplementedError
def latency_bucket(ms,sla):
    # TODO: классификация
    raise NotImplementedError
`,`def parse_contract(line):
    name,method,path,raw,key=[s.strip() for s in line.split("|")]
    method=method.upper();status=int(raw)
    if not name or not key or method not in {"GET","POST","PUT","DELETE"} or not path.startswith("/") or path.startswith("//") or not 100<=status<=599:
        raise ValueError("contract")
    return name,method,path,status,key
def latency_bucket(ms,sla):
    if min(ms,sla)<0: raise ValueError("latency")
    return "within" if ms<=sla else "slow"
`,`def test_parse():
    assert parse_contract("x|get|/api|200|id")==("x","GET","/api",200,"id")
    assert latency_bucket(100,100)=="within" and latency_bucket(101,100)=="slow"
def test_invalid():
    for line in ("a|FETCH|/x|200|id","a|GET|//host|200|id","a|GET|/x|600|id","a|GET|/x|200|"):
        try: parse_contract(line)
        except ValueError: pass
        else: raise AssertionError(line)
`,['Проверяйте method и границы статуса.','SLA включает равенство.'],['Неверный тип запроса не превращается в тест.']),
 step('qa-suite',2,'Набор и индекс фикстур','suite.py','suite(lines) — уникальные контракты по id, в исходном порядке; повтор id отклоните. response_index(rows) — словарь по id, дубли/пустой id отклоните. missing_cases возвращает id контрактов без ответа.',
 `from contracts import parse_contract
def suite(lines):
    # TODO: уникальные тесты
    raise NotImplementedError
def response_index(rows):
    # TODO: индекс фактических ответов
    raise NotImplementedError
def missing_cases(cases,index):
    # TODO: отсутствующие ответы
    raise NotImplementedError
`,`from contracts import parse_contract
def suite(lines):
    cases=[];seen=set()
    for line in lines:
        if not line.strip(): continue
        row=parse_contract(line)
        if row[0] in seen: raise ValueError("duplicate contract")
        seen.add(row[0]);cases.append(row)
    return cases
def response_index(rows):
    index={}
    for row in rows:
        key=row.get("id")
        if not key or key in index: raise ValueError("response id")
        index[key]=row
    return index
def missing_cases(cases,index):
    return [name for name,_,_,_,_ in cases if name not in index]
`,`def test_index():
    cases=suite(["a|GET|/a|200|id","","b|POST|/b|201|ok"])
    index=response_index([{"id":"a","status":200}])
    assert [c[0] for c in cases]==["a","b"] and missing_cases(cases,index)==["b"]
def test_duplicate():
    try: response_index([{"id":"a"},{"id":"a"}])
    except ValueError: pass
    else: raise AssertionError("duplicate")
`,['set отслеживает имена.','Индекс позволяет связать тест и фикстуру по id.'],['Отсутствующий ответ не игнорируется.']),
 step('qa-check',3,'Контракт, SLA и причины отказа','checks.py','check(case,response,sla=150) возвращает список причин в порядке missing/status/body/latency; response=None → [missing], status строго int совпадает, body dict содержит key даже если 0, ms число >=0 <=sla. rank(failures) — (reason,count) по убыванию count, затем name.',
 `from contracts import latency_bucket
def check(case,response,sla=150):
    # TODO: причины отказа
    raise NotImplementedError
def rank(failures):
    # TODO: частоты
    raise NotImplementedError
`,`from contracts import latency_bucket
def check(case,response,sla=150):
    if response is None: return ["missing"]
    _,_,_,expected,key=case
    result=[]
    status=response.get("status")
    if type(status) is not int or status!=expected: result.append("status")
    body=response.get("body")
    if not isinstance(body,dict) or key not in body: result.append("body")
    ms=response.get("ms")
    if type(ms) not in (int,float) or not 0<=ms or latency_bucket(ms,sla)=="slow": result.append("latency")
    return result
def rank(failures):
    counts={};i=0
    while i<len(failures):
        for reason in failures[i]: counts[reason]=counts.get(reason,0)+1
        i+=1
    return sorted(counts.items(),key=lambda x:(-x[1],x[0]))
`,`from contracts import parse_contract
def test_cases():
    c=parse_contract("a|GET|/x|200|n")
    assert check(c,{"status":200,"body":{"n":0},"ms":150})==[]
    assert check(c,None)==["missing"]
    assert check(c,{"status":"200","body":{},"ms":151})==["status","body","latency"]
def test_rank():
    assert rank([["body","status"],["body"],[]])==[("body",2),("status",1)]
`,['Проверяйте наличие поля, а не его truthy-значение.','Списки ошибок нужны для объяснения, не только boolean.'],['Корректный 0 проходит, missing/status/body/SLA различаются.']),
 step('qa-files',4,'Чтение контрактов и ответов','fixtures.py','read_contracts(path) отдаёт строки, read_responses(path) — JSONL объекты, без пустых строк. save_report(path,value) записывает JSON.',
 `import json
def read_contracts(path):
    # TODO: строки договора
    raise NotImplementedError
def read_responses(path):
    # TODO: JSONL
    raise NotImplementedError
def save_report(path,value):
    # TODO: JSON
    raise NotImplementedError
`,`import json
def read_contracts(path):
    with open(path,encoding="utf-8") as file:
        for line in file:
            if line.strip(): yield line.strip()
def read_responses(path):
    for line in read_contracts(path): yield json.loads(line)
def save_report(path,value):
    with open(path,"w",encoding="utf-8") as file: json.dump(value,file,ensure_ascii=False)
`,`from pathlib import Path
from suite import suite,response_index
def test_files():
    Path("c_fixture.txt").write_text("a|GET|/x|200|n\\n",encoding="utf-8")
    Path("r_fixture.jsonl").write_text('{"id":"a","status":200,"body":{"n":0},"ms":30}\\n',encoding="utf-8")
    source=read_contracts("c_fixture.txt")
    assert iter(source) is source and suite(source)[0][0]=="a"
    assert response_index(read_responses("r_fixture.jsonl"))["a"]["body"]=={"n":0}
    save_report("report_fixture.json",{"passed":1})
    assert json.loads(Path("report_fixture.json").read_text())=={"passed":1}
`,['Переиспользуйте read_contracts для строк JSONL.','Файл отчёта сохраняется независимо.'],['Фактические входные файлы доступны модулю проверки.']),
 step('qa-runner',5,'Раннер и сводка регрессии','test_runner.py','Result(id,passed,reasons). run(cases,index,sla) реально вызывает check на каждом контракте, summary возвращает counts passed/failed и rank. run_batches координирует наборы через asyncio.gather.',
 `import asyncio
from dataclasses import dataclass
from checks import check,rank
@dataclass(frozen=True)
class Result:
    id:str
    passed:bool
    reasons:list
def run(cases,index,sla=150):
    # TODO: выполнить набор
    raise NotImplementedError
def summary(results):
    # TODO: статистика
    raise NotImplementedError
async def run_batches(batches):
    # TODO: gather
    raise NotImplementedError
`,`import asyncio
from dataclasses import dataclass
from checks import check,rank
@dataclass(frozen=True)
class Result:
    id:str
    passed:bool
    reasons:list
def run(cases,index,sla=150):
    results=[]
    for case in cases:
        reasons=check(case,index.get(case[0]),sla)
        results.append(Result(case[0],not reasons,reasons))
    return results
def summary(results):
    passed=sum(r.passed for r in results)
    return {"passed":passed,"failed":len(results)-passed,"reasons":rank([r.reasons for r in results])}
async def run_batches(batches):
    async def one(cases,index):
        await asyncio.sleep(0)
        return run(cases,index)
    return await asyncio.gather(*(one(c,i) for c,i in batches))
`,`from suite import suite,response_index
def test_report():
    cases=suite(["a|GET|/x|200|id","b|GET|/y|200|id","c|GET|/z|200|id"])
    index=response_index([{"id":"a","status":200,"body":{"id":0},"ms":5},{"id":"b","status":500,"body":{},"ms":5}])
    assert summary(run(cases,index))=={"passed":1,"failed":2,"reasons":[("body",1),("missing",1),("status",1)]}
async def test_batch():
    c=suite(["a|GET|/x|200|id"])
    r=await run_batches([(c,{}),([], {})])
    assert r[0][0].reasons==["missing"] and r[1]==[]
`,['Missing передайте в check как None.','summary подсчитывает реальные Result.'],['Неуспешная регрессия не скрывается.']),
 step('qa-app',6,'Запускаемый отчёт контрактов','main.py','render(results) формирует HTML со статусом/причинами; main читает contracts.txt и responses.jsonl либо demo, вызывает run и summary, сохраняет report.html/report.json. self_check проверяет missing.',
 `from pathlib import Path
from html import escape
from dataclasses import asdict
from suite import suite,response_index
from fixtures import read_contracts,read_responses,save_report
from test_runner import run,summary
DEMO=["get|GET|/items|200|items","create|POST|/items|201|id"]
RESPONSES=[{"id":"get","status":200,"body":{"items":[]},"ms":20},{"id":"create","status":500,"body":{},"ms":250}]
def render(results):
    # TODO: HTML-сводка
    raise NotImplementedError
def self_check():
    # TODO: assert
    raise NotImplementedError
def main():
    # TODO: входные данные, отчёт
    raise NotImplementedError
`,`from pathlib import Path
from html import escape
from dataclasses import asdict
from suite import suite,response_index
from fixtures import read_contracts,read_responses,save_report
from test_runner import run,summary
DEMO=["get|GET|/items|200|items","create|POST|/items|201|id"]
RESPONSES=[{"id":"get","status":200,"body":{"items":[]},"ms":20},{"id":"create","status":500,"body":{},"ms":250}]
def render(results):
    s=summary(results)
    rows="".join(f"<tr><td>{escape(r.id)}</td><td>{'PASS' if r.passed else 'FAIL'}</td><td>{escape(', '.join(r.reasons))}</td></tr>" for r in results)
    return f"<!doctype html><meta charset=utf-8><title>QA</title><h1>Контрактная регрессия</h1><p>Passed: {s['passed']} | Failed: {s['failed']}</p><table>"+rows+"</table>"
def self_check():
    assert run(suite(["x|GET|/x|200|id"]),{})[0].reasons==["missing"]
def main():
    self_check()
    cases=suite(read_contracts("contracts.txt") if Path("contracts.txt").exists() else DEMO)
    index=response_index(read_responses("responses.jsonl") if Path("responses.jsonl").exists() else RESPONSES)
    results=run(cases,index)
    save_report("report.json",{"summary":summary(results),"results":[asdict(r) for r in results]})
    Path("report.html").write_text(render(results),encoding="utf-8")
    print(Path("report.html").read_text(encoding="utf-8").encode("ascii","xmlcharrefreplace").decode("ascii"))
if __name__=="__main__": main()
`,`import json
def test_report():
    out=render(run(suite(DEMO),response_index(RESPONSES)))
    assert "Passed: 1 | Failed: 1" in out and "status, body, latency" in out
    assert "missing" in render(run(suite(["x|GET|/x|200|id"]),{}))
def test_artifacts():
    self_check()
    assert json.loads(Path("report.json").read_text())["summary"]["failed"]==1 and Path("report.html").exists()
`,['Используйте run и summary.','HTML экранирует имена и сообщения.'],['Успешные и неуспешные тесты различаются.','Входные файлы меняют отчёт без сетевого доступа.']),
 ],
},
];
