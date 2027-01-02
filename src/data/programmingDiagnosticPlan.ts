import type { ProgLangId } from './programmingCurriculum.ts';
import { PROGRAMMING_LANGUAGES } from './programmingCurriculum.ts';
import { getProjectRoute } from './projectRoutes/index.ts';
import { DIAGNOSTIC_AREAS, PROG_DIAGNOSTICS, type DiagnosticArea } from './programmingDiagnostics.ts';
export {validDiagnosticGoal} from './programmingDiagnosticIdentity.ts';

type Goal={id:string;label:string;projectId:string;reason:string};
const goal=(id:string,label:string,projectId:string,reason:string):Goal=>({id,label,projectId,reason});
export const DIAGNOSTIC_GOALS:Record<ProgLangId,readonly Goal[]>={
  python:[
    goal('explore','Пока выбираю направление','py_qa_platform','Небольшие проверяемые функции и отчёт позволяют применить базовые конструкции без внешнего API.'),
    goal('data','Анализировать данные и показатели','py_quant_analytics','Обработка записей, расчёт метрик и аналитический отчёт.'),
    goal('apps','Создать прикладной сервис','py_fastapi_market','Каталог, корзина, проверка правил заказа и локальный интерфейс.'),
    goal('automation','Автоматизировать процессы','py_dag_orchestrator','Связанные задачи, зависимости, расписание и фактический отчёт.'),
  ],
  sql:[
    goal('explore','Пока выбираю направление','sql_saas_mrr','Практичный набор запросов: выручка, удержание клиентов и отчёт.'),
    goal('data','Изучать поведение пользователей','sql_ecom_clickhouse','События, объединение данных, группировки и когортный анализ.'),
    goal('reporting','Строить отчёты и витрины','sql_edtech_dwh','Таблицы, соединения и аналитические метрики учебной платформы.'),
    goal('quality','Следить за качеством данных','sql_airflow_dbt','Последовательное преобразование, проверка и итоговая витрина на учебной базе.'),
  ],
  typescript:[
    goal('explore','Пока выбираю направление','ts_kanban_workspace','Данные, проверка типов и итоговая Kanban-доска с видимым результатом.'),
    goal('interface','Создавать интерфейсы','ts_design_studio','Типизация дизайн-токенов, правила контраста и итоговый HTML.'),
    goal('apps','Создавать образовательные веб-приложения','ts_saas_lms','Связанные модели курса, каталог, прогресс и итоговое представление.'),
    goal('backend','Работать с API и серверной логикой','ts_api_gateway','Маршрутизация, квоты и проверяемые контрактные сценарии без внешних API.'),
  ],
  go:[
    goal('explore','Пока выбираю направление','go_notify_hub','Очередь сообщений, простые структуры и локальная обработка ошибок.'),
    goal('backend','Создавать сервисы и заказы','go_grpc_orders','Моделирование заказов и проверяемые расчёты биллинга.'),
    goal('observability','Следить за работой сервисов','go_health_mesh','Проверки состояния, обработка результатов и локальные алерты.'),
    goal('automation','Обрабатывать журналы событий','go_log_aggregator','Разбор строк, агрегаты и счётчик всплесков ошибок.'),
  ],
  rust:[
    goal('explore','Пока выбираю направление','rust_cli_analyzer','Простой CLI с типами, Result и обработкой числового ввода.'),
    goal('data','Искать и обрабатывать коллекции','rust_search_engine','Разбор заметок, ранжирование и проверяемый поиск.'),
    goal('backend','Работать с событиями и хранением','rust_event_store','Модель событий и воспроизводимый баланс с проверками.'),
    goal('systems','Изучать телеметрию и обработку событий','rust_telemetry','Агрегация наблюдений и локальная пакетная сводка.'),
  ],
  cpp:[
    goal('explore','Пока выбираю направление','cpp_hft_leaderboard','Контейнеры, функции, сортировка и проверяемая таблица рейтинга.'),
    goal('graphics','Изучать графику и геометрию','cpp_opengl_engine','Двумерная сцена, координаты, границы и алгоритмы видимости.'),
    goal('performance','Изучать алгоритмы и производительность','cpp_cmake_bench','Сравнение алгоритмов поиска по воспроизводимому числу сравнений.'),
    goal('simulation','Писать учебные симуляции','cpp_physics_gtest','Локальная одномерная симуляция частиц и проверки числовых результатов.'),
  ],
  java:[
    goal('explore','Пока выбираю направление','java_junit_platform','Работа со списками результатов, правилами и итоговой сводкой тестов.'),
    goal('apps','Создавать деловые приложения','java_spring_lms','Предметная модель курсов и локальный реестр результатов.'),
    goal('backend','Решать задачи бронирования и ресурсов','java_hibernate_booking','Модели ресурсов, проверка пересечений и реестр.'),
    goal('data','Обрабатывать события и вычислять метрики','java_fraud_stream','Локальный аудитор событий и учебные флаги аномалий.'),
  ],
};
export type DiagnosticAnswers=Record<string,number>;
export interface DiagnosticRecommendation{topicId:string;title:string;reason:string;missed:boolean}
export function diagnosticReport(lang:ProgLangId,answers:DiagnosticAnswers,goalId:string) {
  const language=PROGRAMMING_LANGUAGES.find(l=>l.id===lang)!;
  const questions=PROG_DIAGNOSTICS[lang];
  const checked=questions.map(question=>({question,answer:answers[question.id],correct:answers[question.id]===question.correctIndex}));
  const score=checked.filter(v=>v.correct).length;
  const area=(Object.keys(DIAGNOSTIC_AREAS) as DiagnosticArea[]).map(id=>{
    const rows=checked.filter(row=>row.question.area===id);
    return {id,label:DIAGNOSTIC_AREAS[id],correct:rows.filter(row=>row.correct).length,total:rows.length};
  });
  const missed=checked.filter(row=>!row.correct);
  const recs:DiagnosticRecommendation[]=[];
  // Foundational misses always precede transfer; choose one per area first
  // so multiple errors in one dimension do not hide another actual gap.
  const sorted=[...missed].sort((a,b)=>language.topics.findIndex(t=>t.id===a.question.topicId)-language.topics.findIndex(t=>t.id===b.question.topicId));
  const distinct=area.flatMap(g=>sorted.filter(r=>r.question.area===g.id).slice(0,1));
  for(const row of [...distinct,...sorted]){
    const topic=language.topics.find(t=>t.id===row.question.topicId);
    if(!topic||recs.some(r=>r.topicId===topic.id))continue;
    recs.push({topicId:topic.id,title:topic.title,reason:row.answer===-1?'Вы отметили, что пока не знаете ответ.':'В соответствующем вопросе был неверный ответ.',missed:true});
    if(recs.length===3)break;
  }
  // With zero/one missed topic, offer practice beyond the assessed sample, not
  // an invented weak skill or a blanket “skip the first N lessons”.
  if(recs.length<3){
    const sample=new Set(questions.map(q=>q.topicId));
    for(const topic of language.topics){
      if(sample.has(topic.id)||recs.some(r=>r.topicId===topic.id))continue;
      recs.push({topicId:topic.id,title:topic.title,reason:'Эта тема не проверялась: закрепите знания отдельной практикой.',missed:false});
      if(recs.length===3)break;
    }
  }
  const goal=DIAGNOSTIC_GOALS[lang].find(g=>g.id===goalId)??DIAGNOSTIC_GOALS[lang][0];
  const project=getProjectRoute(lang,goal.projectId);
  return {score,total:questions.length,area,checked,recs,project:project?{id:project.projectId,title:project.title,reason:goal.reason,outcome:project.outcome,stageCount:project.milestones.length}:null};
}
