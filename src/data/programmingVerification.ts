/**
 * Original executable acceptance contracts for the built-in course tasks.
 * Runtime tests exercise the requested bindings/APIs, not reference text.
 * Type-only contracts are checked by the real TypeScript compiler and never
 * mistaken for executed JS. All supporting files/values are synthetic fixtures.
 */
export interface ProgrammingVerification {
  testCode?: string;
  expectedOutput?: string;
  setup?: string;
  files?: Array<{path:string;code:string}>;
  typeTestCode?: string;
  typeEntryPath?: string;
  separateTypeProbe?: boolean;
  manualReason?: string;
  fixtureDescription?: string;
}
const py=(body:string,extra:Partial<ProgrammingVerification>={}):ProgrammingVerification=>({testCode:'def test_contract():\n'+body.split('\n').map(line=>'    '+line).join('\n'),...extra});
const ts=(body:string,extra:Partial<ProgrammingVerification>={}):ProgrammingVerification=>({testCode:'test("Поведенческий контракт", async () => {\nconst assert = (condition:unknown) => { if (!condition) throw new Error("Условие проверяемого контракта не выполнено."); };\n'+body+'\n});',...extra});
const equalTypes=`type __SpriqEqual<A,B> = (<T>()=>T extends A?1:2) extends (<T>()=>T extends B?1:2) ? true : false;
type __SpriqRequire<T extends true> = T;`;
const typeContract=(body:string,extra:Partial<ProgrammingVerification>={}):ProgrammingVerification=>({typeTestCode:equalTypes+'\n'+body,...extra});
const userFixture='interface User { id: number; name: string; email?: string; }';
export const PROGRAMMING_VERIFICATION: Record<string,ProgrammingVerification> = {
  py_vars:py('assert lang == "Python" and isinstance(lang, str)\nassert year == 2026 and type(year) is int',{expectedOutput:'Python 2026'}),
  py_input:py('assert raw == "42"\nassert type(num) is int and num == 42'),
  py_cond:py('assert is_adult(0) is False\nassert is_adult(17) is False\nassert is_adult(18) is True\nassert is_adult(91) is True'),
  py_for:py('import ast\nwith open(__file__, encoding="utf-8") as f:\n    assert any(isinstance(n, ast.For) for n in ast.walk(ast.parse(f.read())))',{expectedOutput:'0\n1\n2\n3\n4'}),
  py_while:py('import ast\nassert n == 0\nwith open(__file__, encoding="utf-8") as f:\n    assert any(isinstance(node, ast.While) for node in ast.walk(ast.parse(f.read())))'),
  py_strings:py('assert s == "spriq"\nassert rev == "qirps" and isinstance(rev, str)'),
  py_lists:py('assert nums == [1, 2, 3, 4] and isinstance(nums, list)'),
  py_comp:py('assert squares == [4, 16, 36]\nimport ast\nwith open(__file__, encoding="utf-8") as f:\n    assert any(isinstance(x, ast.ListComp) for x in ast.walk(ast.parse(f.read())))'),
  py_tuples:py('assert coords == (3, 7)\nassert x == 3 and y == 7'),
  py_sets:py('assert unique == {1, 2, 3} and isinstance(unique, set)'),
  py_dict:py('assert counts == {"sql": 2, "py": 1} and isinstance(counts, dict)'),
  py_funcs:py('assert greet() == "Привет, гость"\nassert greet("Лена") == "Привет, Лена"\nassert greet("") == "Привет, "'),
  py_lambda:py('assert res == ["go", "rust", "python"]\nimport ast\nwith open(__file__, encoding="utf-8") as f:\n    assert any(isinstance(x, ast.Lambda) for x in ast.walk(ast.parse(f.read())))'),
  py_except:py('assert num == 0\nimport ast\nwith open(__file__, encoding="utf-8") as f:\n    assert any(isinstance(x, ast.Try) for x in ast.walk(ast.parse(f.read())))'),
  py_files:py('assert data == "Учебная заметка\\nИзолированный тестовый файл."',{files:[{path:'notes.txt',code:'Учебная заметка\nИзолированный тестовый файл.'}],fixtureDescription:'В песочнице уже существует notes.txt с двумя учебными строками. Реальные файлы устройства не используются.'}),
  py_gen:py('import inspect\nassert inspect.isgenerator(gen(3))\nassert list(gen(0)) == []\nassert list(gen(4)) == [0, 2, 4, 6]'),
  py_oop:py('import dataclasses\nassert dataclasses.is_dataclass(Task)\nassert Task("A").title == "A" and Task("A").done is False\nassert Task("B", True).done is True'),
  py_async:{testCode:'async def test_contract():\n    import inspect\n    assert inspect.iscoroutinefunction(load)\n    assert await load() == "done"'},
  py_closures_scope:py('one = make_counter()\ntwo = make_counter(9)\nassert [one(), one(), two(), one(), two()] == [1,2,10,3,11]'),
  py_decorators:py('calls=[]\ndef flaky(x, *, y):\n    calls.append((x,y))\n    if len(calls)==1: raise ValueError("first")\n    return x+y\nwrapped=retry_once(flaky)\nassert wrapped.__name__ == "flaky"\nassert wrapped(2,y=3)==5 and calls==[(2,3),(2,3)]\ncount=[]\ndef always_bad():\n    count.append(1)\n    raise RuntimeError("fail")\ntry:\n    retry_once(always_bad)()\nexcept RuntimeError:\n    pass\nelse:\n    raise AssertionError("Ошибка должна выйти наружу")\nassert len(count)==2'),
  py_iter_protocol:py('obj=RangeStep(3)\nassert iter(obj) is obj\nassert list(obj)==[0,1,2]\nassert list(obj)==[]\nassert list(RangeStep(0))==[]'),
  py_context_mgr:py('with timed_block():\n    assert True\ntry:\n    with timed_block():\n        raise ValueError("sentinel")\nexcept ValueError:\n    pass\nelse:\n    raise AssertionError("Исключение нельзя скрывать")\nimport ast\nwith open(__file__, encoding="utf-8") as f:\n    assert any(isinstance(x,ast.Try) and x.finalbody for x in ast.walk(ast.parse(f.read())))'),
  py_dunder_model:py('assert Score(5)==Score(5) and Score(5)!=Score(6)\nassert repr(Score(5))=="Score(5)"\nassert Score(5)!=5'),
  py_inheritance_mro:py('import inspect\nassert inspect.isabstract(Storage)\nclass ExampleStorage(Storage):\n    def save(self,payload): self.payload=payload\nobj=ExampleStorage()\nobj.save("sample")\nassert obj.payload=="sample"'),
  py_descriptors:py('obj=Account(10)\nassert obj.balance==10\nobj.balance=0\nassert obj.balance==0\ntry:\n    obj.balance=-1\nexcept ValueError:\n    pass\nelse:\n    raise AssertionError("Отрицательный баланс запрещён")\nassert obj.balance==0'),
  py_metaclasses:py('class First(Handler): pass\nclass Second(Handler): pass\nassert First in Handler.subclasses and Second in Handler.subclasses\nassert Handler.subclasses.count(First)==1 and Handler.subclasses.count(Second)==1'),
  py_typing_protocols:py('from typing import get_type_hints\nassert getattr(Repository,"_is_protocol",False)\nassert get_type_hints(Repository.get)["item_id"] is int\nassert get_type_hints(Repository.get)["return"] == dict | None'),
  py_memory_slots:py('obj=Entry("A",7)\nassert obj.key=="A" and obj.score==7\nassert not hasattr(obj,"__dict__")\ntry:\n    obj.extra=1\nexcept AttributeError:\n    pass\nelse:\n    raise AssertionError("Необъявленный атрибут разрешён")'),
  py_gil_concurrency:{manualReason:'Потоковый ThreadPoolExecutor требует настоящих потоков CPython. Изолированная WASM-среда их не предоставляет. Запустите пример в локальном CPython и убедитесь, что results == [2, 4, 6].'},
  py_asyncio_deep:{testCode:'async def test_contract():\n    import inspect\n    assert inspect.iscoroutinefunction(run_all)\n    assert await run_all([])==[]\n    assert await run_all([3,1,8,2])==[3,1,8,2]'},
  py_packaging_profiling:py('import pstats\nassert isinstance(stats,pstats.Stats) and bool(stats.stats)',{setup:'def work():\n    return sum(range(20))\n',fixtureDescription:'Функция work() предоставлена тестовой средой: возвращает sum(range(20)).'}),
  py_security_std:py('assert isinstance(token,str) and len(token)>=43\nassert valid is True\nimport ast\nwith open(__file__, encoding="utf-8") as f:\n    tree=ast.parse(f.read())\nassert any(isinstance(n,ast.Call) and getattr(n.func,"attr","")=="token_urlsafe" for n in ast.walk(tree))\nassert any(isinstance(n,ast.Call) and getattr(n.func,"attr","")=="compare_digest" for n in ast.walk(tree))',{setup:'a = "demo-signature"\nb = "demo-signature"\n',fixtureDescription:'Тестовые a и b — одинаковые синтетические строки demo-signature, не реальные токены.'}),

  ts_primitives:ts('assert(app==="Spriq" && typeof app==="string"); assert(version===1 && typeof version==="number");',{typeTestCode:equalTypes+'\ntype __SpriqA=__SpriqRequire<__SpriqEqual<typeof app,string>>;type __SpriqB=__SpriqRequire<__SpriqEqual<typeof version,number>>;'}),
  ts_nullish_runtime_v2:ts('assert(points(0)===0);assert(points(null)===5);assert(points(undefined)===5);assert(points(7)===7);assert(points(-3)===-3);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof points,(v:number|null|undefined)=>number>>;'}),
  ts_arrays:ts('assert(Array.isArray(tags) && tags.length===2);assert(tags[0]==="ts"&&tags[1]==="react");',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof tags,string[]>>;'}),
  ts_tuples:ts('assert(point.length===2 && point[0]===10 && point[1]===20);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof point,[number,number]>>;'}),
  ts_types:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<User,{id:number;name:string;email?:string}>>;'),
  ts_runtime_json_v2:ts('assert(readScore({score:0})===0);assert(readScore({score:100})===100);assert(readScore({score:42})===42);assert(readScore({score:"0"})===null);assert(readScore({score:101})===null);assert(readScore({score:-1})===null);assert(readScore({score:2.5})===null);assert(readScore({})===null);assert(readScore(null)===null);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof readScore,(v:unknown)=>number|null>>;'}),
  ts_readonly:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<Config,{readonly port:number}>>;'),
  ts_union:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<Role,"student"|"mentor"|"admin">>;'),
  ts_funcs:ts('assert(sum(2,3)===5);assert(sum(-4,1)===-3);assert(sum(0,0)===0);assert(sum(1.5,2.5)===4);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof sum,(a:number,b:number)=>number>>;'}),
  ts_narrow:ts('assert(size("abc")===3);assert(size("")===0);assert(size(7)===7);assert(size(-2)===-2);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof size,(v:string|number)=>number>>;'}),
  ts_generics:ts('assert(first([2,4])===2);assert(first(["a","b"])==="a");assert(first([])===undefined);',{typeTestCode:equalTypes+'\nconst __s=first(["a","b"]);const __n=first([1,2]);type __SpriqA=__SpriqRequire<__SpriqEqual<typeof __s,string|undefined>>;type __SpriqB=__SpriqRequire<__SpriqEqual<typeof __n,number|undefined>>;'}),
  ts_partial:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<UserDraft,Partial<User>>>;',{setup:userFixture,fixtureDescription:'Тестовая среда предоставляет interface User { id: number; name: string; email?: string; }.'}),
  ts_pick:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<UserPreview,{id:number;name:string}>>;',{setup:userFixture,fixtureDescription:'Тестовая среда предоставляет interface User { id: number; name: string; email?: string; }.'}),
  ts_record:ts('assert(typeof counts==="object"&&!Array.isArray(counts)&&Object.keys(counts).length===0);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof counts,Record<string,number>>>;'}),
  ts_discriminated:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<State,{ok:true}|{ok:false;error:string}>>;'),
  ts_async:ts('const value=getCount();assert(value instanceof Promise);assert(await value===42);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof getCount,()=>Promise<number>>>;'}),
  ts_guard:ts('assert(isStr("x")===true);assert(isStr("")===true);assert(isStr(3)===false);assert(isStr(null)===false);',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof isStr,(x:unknown)=>x is string>>;'}),
  ts_const:ts('assert(Array.isArray(TABS)&&TABS.length===2&&TABS[0]==="ege"&&TABS[1]==="oge");',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof TABS,readonly ["ege","oge"]>>;'}),
  ts_structural:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<OrderId,string & {readonly __brand:"OrderId"}>>;'),
  ts_classes:ts('const a=new Logger("API");const b=new Logger("worker");assert(a.log("ready")==="[API] ready");assert(b.log("ok")==="[worker] ok");',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<InstanceType<typeof Logger>["log"],(msg:string)=>string>>;\ndeclare const __spriqLogger:Logger;\n// @ts-expect-error приватное поле не часть публичного API\n__spriqLogger.prefix;'}),
  ts_unknown_never:ts('let threw=false;try{(assertNever as unknown as (v:unknown)=>unknown)("bad");}catch(e){threw=e instanceof Error;}assert(threw);',{typeTestCode:equalTypes+'\ndeclare const __spriqNever:never;const __spriqResult:never=assertNever(__spriqNever);\n// @ts-expect-error значение не типа never\nassertNever("bad");'}),
  ts_overloads:ts('assert(format(0)==="0");assert(format(-12)==="-12");assert(format("hi")==="hi");',{typeTestCode:equalTypes+'\nconst __s=format("hi");const __n=format(1);type __SpriqA=__SpriqRequire<__SpriqEqual<typeof __s,string>>;type __SpriqB=__SpriqRequire<__SpriqEqual<typeof __n,string>>;'}),
  ts_generic_constraints:ts('const obj={name:"Ana",score:7};assert(getProp(obj,"name")==="Ana");assert(getProp(obj,"score")===7);',{typeTestCode:equalTypes+'\nconst __record={name:"Ana",score:7};const __v=getProp(__record,"score");type __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof __v,number>>;\n// @ts-expect-error ключ отсутствует\ngetProp(__record,"missing");'}),
  ts_indexed_typeof:typeContract('type __SpriqA=__SpriqRequire<__SpriqEqual<typeof STATES,readonly ["idle","loading","done"]>>;type __SpriqB=__SpriqRequire<__SpriqEqual<StateName,"idle"|"loading"|"done">>;'),
  ts_conditional_infer:typeContract('type __SpriqA=__SpriqRequire<__SpriqEqual<ArrayItem<string[]>,string>>;type __SpriqB=__SpriqRequire<__SpriqEqual<ArrayItem<number>,number>>;type __SpriqC=__SpriqRequire<__SpriqEqual<ArrayItem<number[][]>,number[]>>;'),
  ts_mapped_types:typeContract('type __SpriqA=__SpriqRequire<__SpriqEqual<Nullable<{x:number;y:string}>,{x:number|null;y:string|null}>>;type __SpriqB=__SpriqRequire<__SpriqEqual<Nullable<{readonly x?:boolean}>,{readonly x?:boolean|null}>>;'),
  ts_template_literals:typeContract('type __SpriqCheck=__SpriqRequire<__SpriqEqual<EventKey,"onClick"|"onHover">>;'),
  ts_utility_deep:ts('const result=fn(5,true);assert(result.id===5&&result.active===true);',{typeTestCode:equalTypes+'\ntype __SpriqA=__SpriqRequire<__SpriqEqual<FnRes,{id:number;active:boolean}>>;type __SpriqB=__SpriqRequire<__SpriqEqual<FnArgs,[number,boolean]>>;'}),
  ts_ambient_dts:typeContract('import {run} from "legacy-lib";type __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof run,(code:string)=>number>>;',{typeEntryPath:'legacy-lib.d.ts',separateTypeProbe:true,fixtureDescription:'Проверяется настоящий файл деклараций .d.ts и тип импортируемой функции. Код библиотеки не исполняется.'}),
  ts_modules_tsconfig:ts('assert(safeAt([1,2],0)===1);assert(safeAt(["x"],0)==="x");assert(safeAt([],0)===undefined);assert(safeAt([1],8)===undefined);',{files:[{path:'server.ts',code:'export interface Config { port: number }'}],typeTestCode:equalTypes+'\nconst __r=safeAt([1,2],0);type __SpriqCheck=__SpriqRequire<__SpriqEqual<typeof __r,number|undefined>>;',fixtureDescription:'В тестовом проекте есть server.ts с экспортом interface Config { port: number }.'}),
  ts_event_loop:{manualReason:'Встроенная среда не отправляет сетевые запросы. Проверьте функцию с локальным mock fetch и убедитесь, что передан signal от AbortController. Автоматический зачёт здесь не выдаётся.'},
  ts_perf_errors:ts('const value=ok(5);assert(value.ok===true&&value.value===5);const text=ok("x");assert(text.ok===true&&text.value==="x");',{typeTestCode:equalTypes+'\ntype __SpriqCheck=__SpriqRequire<__SpriqEqual<Result<number,string>,{ok:true;value:number}|{ok:false;error:string}>>;'}),
};
export function getProgrammingVerification(topicId:string):ProgrammingVerification|undefined { return PROGRAMMING_VERIFICATION[topicId]; }
