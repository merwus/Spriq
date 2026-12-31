import type { ProjectRouteMilestone, ProjectRoutePlan } from './types';
import {NATIVE_TOPIC_EXTENSIONS} from './nativeTopicExtensions';

export type NativeLang = 'go' | 'rust' | 'cpp' | 'java';
export interface NativeFixture {
  name: string;
  input: string;
  param: string;
  rows: number;
  valid: number;
  invalid: number;
  eligible: number;
  duplicates: number;
  rejected: number;
  result: [number, number, number];
  groups: [string, number, number, number][];
  decisions: string[];
}
export interface NativeSpec {
  projectId: string;
  title: string;
  summary: string;
  format: string;
  validation: string;
  rule: string;
  metrics: string;
  decision: string;
  outcome: string;
  extensions: string[];
  cases: NativeFixture[];
  eligibleCode: string;
  analyzeCode: string;
  decideCode: string;
}
export type NativeRenderer = (spec: NativeSpec, stage: number, solved: boolean) => string;
const metadata: Record<NativeLang, { path: string; commands: string[]; signatures: string[]; topics: string[][]; deep: string }> = {
  go: {path:'main.go', commands:['go run main.go','go run main.go < input.txt  # Linux/macOS','PowerShell: Get-Content input.txt | go run main.go','go build -o spriq-demo.exe main.go  # Windows'], signatures:['load() (string, []string, error)','parse(lines []string) ([]Row, int)','eligibleDomain(r Row, param string) bool; filterRows(rows []Row, param string) ([]Row, int, int)','analyze(rows []Row, param string) Report; group(rep *Report, key string) *Stat','groupLines(rep Report) []string','decide(rep Report, param string) []string','Analyzer, Engine.Analyze, runAsync(rows []Row, param string) Report; audit(rep Report, count int) string'], topics:[['go_vars','go_func','go_strings_unicode_v2','go_packages_modules'],['go_multi','go_struct','go_error','go_error_wrap'],['go_for','go_slice','go_map'],['go_pointer','go_embedding','go_iota_const'],['go_range','go_closures_variadic','go_generics','go_mem_gc'],['go_if','go_type_switch','go_select_chan','go_context'],['go_iface','go_method','go_defer','go_goroutine','go_chan','go_sync_primitives','go_worker_pool','go_testing_race','go_table_tests_intro_v2','go_http_graceful']], deep:'Генерики, профилирование памяти, HTTP graceful shutdown, полноценный worker pool, контекст отмены и race detector — отдельные инженерные расширения. В MVP одна горутина передаёт готовый отчёт через канал; внешние запросы не выполняются.'},
  rust: {path:'main.rs',commands:['rustc --edition=2021 main.rs -o spriq-demo','./spriq-demo < input.txt  # Linux/macOS','rustc --edition=2021 main.rs -o spriq-demo.exe  # Windows','PowerShell: Get-Content input.txt | .\u005cspriq-demo.exe'], signatures:['load() -> Result<(String, Vec<String>), io::Error>','parse(lines: &[String]) -> (Vec<Row>, usize)','eligible_domain(row: &Row, param: &str) -> bool; filter_rows(rows: Vec<Row>, param: &str) -> (Vec<Row>, usize, usize)','analyze(rows: &[Row], param: &str) -> Report','group_lines(report: &Report) -> Vec<String>','decide(report: &Report, param: &str) -> Vec<String>','Analyzer trait; Engine; run_async(rows: &[Row], param: &str) -> Report; audit(report: &Report, count: usize) -> &str'],topics:[['rs_let','rs_types','rs_fn','rs_strings_v2','rs_modules_crates'],['rs_own','rs_borrow','rs_result','rs_custom_errors','rs_slices_fat_ptr'],['rs_loop','rs_vec','rs_arrays_tuples_v2','rs_hashmap_entry'],['rs_struct','rs_enum','rs_match','rs_lifetimes','rs_interior_mut'],['rs_iter','rs_closure','rs_trait_bounds'],['rs_if'],['rs_trait','rs_impl','rs_smart_ptrs','rs_dyn_trait','rs_threads_send_sync','rs_async_pin','rs_testing_bench','rs_macros','rs_unsafe_ffi']],deep:'Unsafe/FFI, async/Pin, interior mutability, бенчмарки и макросы — теоретические углубления и отдельные расширения, не требования для запуска. MVP использует безопасные заимствования, trait, Box и scoped thread без сторонних crate.'},
  cpp: {path:'main.cpp',commands:['g++ -std=c++17 -O2 main.cpp -o spriq-demo','./spriq-demo < input.txt  # Linux/macOS','g++ -std=c++17 -O2 main.cpp -o spriq-demo.exe  # Windows','PowerShell: Get-Content input.txt | .\u005cspriq-demo.exe'],signatures:['std::pair<std::string,std::vector<std::string>> load()','std::pair<std::vector<Row>,int> parse(const std::vector<std::string>& lines)','bool eligibleDomain(const Row&, const std::string&); Filtered filterRows(const std::vector<Row>&, const std::string&)','Report analyze(const std::vector<Row>& rows, const std::string& param)','std::vector<std::string> groupLines(const Report&)','std::vector<std::string> decide(const Report&, const std::string&)','Analyzer/Engine; Report runAnalysis(...); std::string audit(const Report&, std::size_t)'],topics:[['cpp_io','cpp_auto','cpp_move','cpp_io_fs_chrono'],['cpp_vec','cpp_range_for','cpp_ref','cpp_pair','cpp_constexpr','cpp_string_view_span'],['cpp_map','cpp_set','cpp_opt','cpp_ptrs_arrays'],['cpp_struct','cpp_stack_heap_ub','cpp_cache_perf'],['cpp_sort','cpp_lambda','cpp_concepts_ranges'],['cpp_control_flow_v2','cpp_variant_visit','cpp_variadic_fold','cpp_forwarding'],['cpp_smart','cpp_template','cpp_raii_tests_v2','cpp_shared_weak','cpp_virtual_vtable','cpp_rule_of_5','cpp_concurrency','cpp_exceptions_noexcept']],deep:'Concepts/ranges C++20, weak_ptr, perfect forwarding, fold expressions, concurrency, memory layout и Rule of Five изучаются отдельно. Рабочее ядро использует стандарт C++17, STL, ссылки, optional, шаблон и владение unique_ptr; сетевой/графический стек не требуется.'},
  java: {path:'Main.java',commands:['javac -encoding UTF-8 Main.java','java Main','java Main < input.txt  # shell with stdin redirection; PowerShell: Get-Content input.txt | java Main'],signatures:['static Input load() throws IOException','static Parsed parse(List<String> lines)','static boolean eligibleDomain(Row row, String param); static Filtered filterRows(List<Row>, String)','static Report analyze(List<Row> rows, String param)','static List<String> groupLines(Report report)','static List<String> decide(Report report, String param)','Analyzer/Engine; static Report runAsync(...); static String audit(Report,int)'],topics:[['java_vars','java_main_methods_v2','java_loops','java_arrays_bounds_v2','java_nio_files'],['java_record','java_list','java_except'],['java_map','java_set','java_equals','java_collections_deep'],['java_oop_solid','java_security_clean','java_generics_pecs'],['java_stream','java_map_stream','java_collectors','java_func_interfaces'],['java_optional','java_if','java_sealed_pattern','java_reflection_annotations'],['java_iface','java_generics','java_cf','java_enum','java_abstract_iface','java_jvm_memory','java_jmm_gc','java_threads_sync','java_executors_vt']],deep:'Spring/Hibernate/Kafka, reflection, JVM/JMM/GC, virtual threads и production concurrency — отдельные расширения. MVP на Java 17+ использует record, коллекции, Optional, Stream API, интерфейс и CompletableFuture без внешних зависимостей.'},
};

function output(f:NativeFixture, stage:number):string {
  const lines=[`PARAM ${f.param}`,`ROWS ${f.rows}`];
  if(stage>=2)lines.push(`VALID ${f.valid} INVALID ${f.invalid}`);
  if(stage>=3)lines.push(`ELIGIBLE ${f.eligible} DUPLICATES ${f.duplicates} REJECTED ${f.rejected}`);
  if(stage>=4)lines.push(`RESULT ${f.result.join(' ')}`);
  if(stage>=5)for(const g of f.groups)lines.push(`GROUP ${g.join(' ')}`);
  if(stage>=6){lines.push(`DECISIONS ${f.decisions.length}`);for(const d of f.decisions)lines.push(`DECISION ${d}`);}
  if(stage>=7)lines.push('AUDIT ok');
  return lines.join('\n');
}

export function makeNativePlan(lang:NativeLang,spec:NativeSpec,render:NativeRenderer):ProjectRoutePlan {
  const m=metadata[lang];
  const topicExtensions=Object.fromEntries(Object.entries(NATIVE_TOPIC_EXTENSIONS[lang]).map(([id,detail])=>[id,`${spec.title}: ${detail}`]));
  const stages=[
    {title:'Ввод и первый запуск',prompt:`Реализуйте загрузку stdin. Первая строка — параметр, последующие непустые строки — записи. Формат проекта: ${spec.format} Если stdin пуст, используйте учебный набор из starter. Выведите PARAM и ROWS. Не фиксируйте ответ: второй набор имеет другой параметр и число записей.`,hints:['Сохраните параметр отдельно от строк данных.','Удалите пустые строки и пробелы по краям, не меняя порядок записей.','Проверьте ввод обоих примеров в терминале.'],acceptance:['Читает stdin до конца и выбирает пример только при пустом вводе.','PARAM и ROWS вычислены из текущих данных.']},
    {title:'Типизированная модель и парсер',prompt:`Добавьте Row и разбор каждой строки. ${spec.format} Разделитель |, ровно четыре поля, первые два непустые, числа целые в диапазоне -1000000..1000000. Некорректная запись увеличивает INVALID, остальные сохраняются. Сохраните PARAM/ROWS.`,hints:['Разделяйте строки по |, затем обрезайте пробелы каждого поля.','Не делайте приведение без обработки ошибки; отрицательные числа пока допустимы.','Посчитайте VALID и INVALID независимо; их сумма должна быть ROWS.'],acceptance:['Модель хранит ID, группу и два целых значения.','Некорректная строка не останавливает всё приложение.','VALID + INVALID = ROWS.']},
    {title:'Правила предметной области и повторы',prompt:`Добавьте проверку допустимости: ${spec.validation} После доменной проверки исключите повторные ID (остаётся первая допустимая запись). Выведите ELIGIBLE, DUPLICATES, REJECTED; предыдущая статистика сохраняется.`,hints:['Сначала проверьте доменное правило, потом добавляйте ID в множество.','Одинаковый ID не должен создавать вторую операцию.','Порядок важен: первая допустимая запись остаётся в потоке.'],acceptance:['Некорректные по предметной области записи не входят в расчёт.','Повторные ID учитываются ровно один раз.','ELIGIBLE + DUPLICATES + REJECTED = VALID.']},
    {title:'Рабочее ядро проекта',prompt:`Реализуйте доменную обработку всех допустимых уникальных записей в порядке ввода. ${spec.rule} Возвращайте Report с accepted, rejected, total и группами Stat. ${spec.metrics} Выведите RESULT accepted rejected total.`,hints:['Обновляйте состояние по мере чтения уникальных записей.','Не смешивайте ошибки парсинга с отказами бизнес-правил.','Проверяйте accepted + rejected = ELIGIBLE.'],acceptance:['Реализовано именно заявленное правило проекта, а не произвольное число.','Каждая допустимая запись обработана один раз; отказ не повреждает состояние.','RESULT соответствует обоим наборам.']},
    {title:'Группировка и детерминированный отчёт',prompt:`Добавьте отчёт GROUP: ключ группы и три целых метрики из Report. ${spec.metrics} Отсортируйте ключи лексикографически. Не выводите внутренние map/hashmap в случайном порядке.`,hints:['Сначала получите список ключей и отсортируйте его.','Не пересчитывайте предыдущие правила с нуля для каждой строки отчёта.','Проверьте порядок групп на обоих входах.'],acceptance:['GROUP соответствует вычисленному состоянию ядра.','Повторный запуск тех же данных даёт идентичный вывод.','Предыдущие строки отчёта сохранены.']},
    {title:'Решение на основе отчёта',prompt:`Добавьте отдельную функцию выбора решений. ${spec.decision} Выведите DECISIONS количество и по одной строке DECISION для каждого результата. Порядок лексикографический, если правило проекта явно не задаёт рейтинг.`,hints:['Держите правила выбора отдельно от парсинга и вывода.','Проверьте случай, когда решений нет.','Не кодируйте названия решений из конкретного примера.'],acceptance:['Решения получены из текущего состояния и параметра, а не захардкожены.','Количество DECISIONS равно числу следующих строк.','Два входных набора дают корректно различающиеся решения.']},
    {title:'Завершение MVP: контракт и самопроверка',prompt:`Соберите полный проект: вынесите ядро за языковой контракт, используйте предусмотренный способ безопасной передачи результата/владения и добавьте AUDIT ok, только если accepted + rejected = ELIGIBLE. Сохраните все предыдущие строки и запустите оба независимых набора. ${m.deep}`,hints:['Рабочие функции пополняйте собственными решениями предыдущих этапов; не копируйте эталон целиком.','Сверьте инвариант ровно одной обработки каждой уникальной допустимой записи.','Загрузите второй набор через stdin и сравните весь итоговый отчёт, а не последние строки.'],acceptance:['Полная программа компилируется стандартным компилятором и работает без сети/сторонних библиотек.','Оба входных набора проходят полное сравнение stdout, включая аудит.','Использован контракт обработки, а ресурсы/владение/потоки завершены корректно.']},
  ];
  const milestones:ProjectRouteMilestone[]=stages.map((s,i)=>{
    const stage=i+1;
    return {id:`${spec.projectId}_m${stage}`,title:s.title,topicIds:m.topics[i].filter(id=>!Object.hasOwn(topicExtensions,id)),path:m.path,
      prompt:`${s.prompt}\n\nДобавьте/обновите в своём предыдущем файле: ${m.signatures[i]}. Starter — пустой каркас текущего этапа с TODO; ранее написанный код переносите из своего рабочего файла.`,
      starter:render(spec,stage,false),reference:render(spec,stage,true),hints:s.hints,acceptance:s.acceptance,
      expectedOutput:output(spec.cases[0],stage),inputCases:spec.cases.map(f=>({name:f.name,input:f.input,expectedOutput:output(f,stage)}))};
  });
  return {projectId:spec.projectId,langId:lang,title:spec.title,summary:spec.summary,
    features:['Чтение собственного набора из stdin; структурированный детерминированный stdout.',spec.rule,spec.metrics,spec.decision],
    outcome:spec.outcome,topicExtensions,mode:'workspace',milestones,entryPath:m.path,runCommands:m.commands,extensions:[...spec.extensions,m.deep]};
}