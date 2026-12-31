import type { PetProjectSpec, ProgLangId, ProgLanguage, ProgTopic } from './programmingCurriculum';
import { getCustomPresetById, getArchivedCustomPresetsForLang, isCustomPetProjectId, type CustomPetPreset } from '../services/customPetProjectsStore.ts';
import { PROJECT_ROUTES, getProjectRoute, getCustomProjectRoute } from './projectRoutes/index.ts';
import type { ProjectRoutePlan } from './projectRoutes/types';
import { getLanguageFiles } from '../services/projectFilesStore.ts';
import { GUEST_SCOPE, readProjectRecord, storageKey, writeProjectRecord, validProjectId, defaultProjectId, legacyProjectId } from '../services/projectStorageScope.ts';

export interface PetProjectOption extends PetProjectSpec {
  id: string;
  domain: string;
  level: 'Средний+' | 'Продвинутый' | 'Экспертный';
  recommendedAddonIds: string[];
  route?: { milestoneCount: number; mode: ProjectRoutePlan['mode']; entryPath: string; extensions: string[] };
  routeExplanation?: string;
}

const PET_PROJECTS_KEY = 'spriq_selected_pet_project_v1';

/** Selection metadata only; deliverables and descriptions have a single source in the registry. */
const PET_PROJECT_METADATA: Record<ProgLangId, Array<Pick<PetProjectOption,'id'|'domain'|'level'|'recommendedAddonIds'>>> = {
  python: [
    {"id":"py_dag_orchestrator","domain":"Оркестрация / DAG","level":"Продвинутый","recommendedAddonIds":["py_celery","py_pytest"]},
    {"id":"py_fastapi_market","domain":"Локальный маркетплейс","level":"Продвинутый","recommendedAddonIds":["py_fastapi","py_sqlalchemy","py_pytest"]},
    {"id":"py_quant_analytics","domain":"Data / Финансы","level":"Продвинутый","recommendedAddonIds":["py_pandas","py_pytest"]},
    {"id":"py_celery_hub","domain":"Очереди / Webhooks","level":"Продвинутый","recommendedAddonIds":["py_fastapi","py_celery"]},
    {"id":"py_qa_platform","domain":"QA Automation","level":"Средний+","recommendedAddonIds":["py_pytest","py_fastapi","py_pandas"]},
  ],
  sql: [
    {"id":"sql_edtech_dwh","domain":"Product Analytics / DWH","level":"Продвинутый","recommendedAddonIds":["sql_dbt","sql_bi"]},
    {"id":"sql_ecom_clickhouse","domain":"Product Analytics / Clickstream","level":"Продвинутый","recommendedAddonIds":["sql_clickhouse","sql_bi"]},
    {"id":"sql_fintech_fraud","domain":"FinTech / Risk","level":"Продвинутый","recommendedAddonIds":["sql_dbt","sql_airflow"]},
    {"id":"sql_airflow_dbt","domain":"ELT / Качество данных","level":"Продвинутый","recommendedAddonIds":["sql_dbt","sql_airflow"]},
    {"id":"sql_saas_mrr","domain":"SaaS / Revenue Ops","level":"Средний+","recommendedAddonIds":["sql_bi","sql_clickhouse"]},
  ],
  typescript: [
    {"id":"ts_kanban_workspace","domain":"Frontend / SPA","level":"Продвинутый","recommendedAddonIds":["ts_react","ts_zod"]},
    {"id":"ts_saas_lms","domain":"Web / LMS","level":"Продвинутый","recommendedAddonIds":["ts_react","ts_nextjs","ts_zod"]},
    {"id":"ts_micro_crm","domain":"CRM / Сценарии продаж","level":"Продвинутый","recommendedAddonIds":["ts_node","ts_nestjs","ts_zod"]},
    {"id":"ts_design_studio","domain":"Developer Tools","level":"Продвинутый","recommendedAddonIds":["ts_react","ts_zod"]},
    {"id":"ts_api_gateway","domain":"API / Маршрутизация","level":"Продвинутый","recommendedAddonIds":["ts_node","ts_nestjs"]},
  ],
  go: [
    {"id":"go_health_mesh","domain":"SRE / Monitoring","level":"Продвинутый","recommendedAddonIds":["go_gin","go_docker"]},
    {"id":"go_grpc_orders","domain":"Заказы / Биллинг","level":"Продвинутый","recommendedAddonIds":["go_gin","go_grpc","go_pg"]},
    {"id":"go_api_gateway","domain":"Backend / Security","level":"Продвинутый","recommendedAddonIds":["go_gin","go_pg","go_docker"]},
    {"id":"go_log_aggregator","domain":"Observability","level":"Продвинутый","recommendedAddonIds":["go_grpc","go_pg","go_docker"]},
    {"id":"go_notify_hub","domain":"Realtime / Messaging","level":"Средний+","recommendedAddonIds":["go_gin","go_pg"]},
  ],
  rust: [
    {"id":"rust_search_engine","domain":"Systems / Search","level":"Продвинутый","recommendedAddonIds":["rust_serde","rust_tokio"]},
    {"id":"rust_axum_proxy","domain":"HTTP / Маршрутизация и метрики","level":"Продвинутый","recommendedAddonIds":["rust_tokio","rust_axum","rust_serde"]},
    {"id":"rust_cli_analyzer","domain":"Developer Tools","level":"Продвинутый","recommendedAddonIds":["rust_serde"]},
    {"id":"rust_event_store","domain":"Databases / Backend","level":"Продвинутый","recommendedAddonIds":["rust_tokio","rust_axum","rust_sqlx"]},
    {"id":"rust_telemetry","domain":"Observability / IoT","level":"Продвинутый","recommendedAddonIds":["rust_tokio","rust_sqlx","rust_serde"]},
  ],
  cpp: [
    {"id":"cpp_hft_leaderboard","domain":"Performance / Core","level":"Продвинутый","recommendedAddonIds":["cpp_cmake","cpp_gtest"]},
    {"id":"cpp_opengl_engine","domain":"Графика / Геометрия сцены","level":"Продвинутый","recommendedAddonIds":["cpp_cmake","cpp_opengl","cpp_gtest"]},
    {"id":"cpp_asio_server","domain":"Телеметрия / Сетевая модель","level":"Продвинутый","recommendedAddonIds":["cpp_cmake","cpp_asio"]},
    {"id":"cpp_cmake_bench","domain":"Systems / Tooling","level":"Продвинутый","recommendedAddonIds":["cpp_cmake","cpp_gtest"]},
    {"id":"cpp_physics_gtest","domain":"Simulation / Math","level":"Продвинутый","recommendedAddonIds":["cpp_cmake","cpp_opengl","cpp_gtest"]},
  ],
  java: [
    {"id":"java_spring_lms","domain":"LMS / Предметная модель","level":"Продвинутый","recommendedAddonIds":["java_spring","java_hibernate","java_junit"]},
    {"id":"java_kafka_billing","domain":"Биллинг / События","level":"Продвинутый","recommendedAddonIds":["java_spring","java_kafka","java_hibernate"]},
    {"id":"java_hibernate_booking","domain":"Бронирование / Ресурсы","level":"Продвинутый","recommendedAddonIds":["java_spring","java_hibernate","java_junit"]},
    {"id":"java_fraud_stream","domain":"Аналитика / Риск","level":"Продвинутый","recommendedAddonIds":["java_kafka","java_spring","java_junit"]},
    {"id":"java_junit_platform","domain":"Platform / Quality","level":"Средний+","recommendedAddonIds":["java_spring","java_junit"]},
  ],
};

/** Stable catalog IDs remain unchanged; public promises come from the implemented runnable MVP. */
export const PET_PROJECTS_CATALOG = Object.fromEntries(
  (Object.keys(PET_PROJECT_METADATA) as ProgLangId[]).map(langId => [
    langId,
    PET_PROJECT_METADATA[langId].map(option => {
      const plan=getProjectRoute(langId,option.id);
      if(!plan)return {
        ...option,title:option.domain+' — учебный проект',
        summary:'Учебный проект: независимые упражнения и собственные файлы.',
        features:['Практика по темам языка','Ручная сборка проекта'],
        outcome:'Собственные сохранённые файлы; автоматический маршрут пока недоступен.',
      };
      return {
        ...option,title:plan.title,summary:plan.summary,features:[...plan.features],outcome:plan.outcome,
        level:option.level==='Экспертный'?'Продвинутый':option.level,
        route:{milestoneCount:plan.milestones.length,mode:plan.mode,entryPath:plan.entryPath,extensions:[...plan.extensions]},
        routeExplanation:'Последовательный учебный MVP: каждый этап меняет реальные файлы. Дополнения и расширения необязательны.',
      };
    }),
  ]),
) as Record<ProgLangId,PetProjectOption[]>;

const SELECTED_PREFIX = 'spriq_selected_pet_project_v2';
function readPetProjectMap(learnerScope = GUEST_SCOPE, strict = false): Record<string, string> {
  const raw = readProjectRecord(storageKey(SELECTED_PREFIX, learnerScope), strict) ??
    (learnerScope === GUEST_SCOPE ? readProjectRecord(PET_PROJECTS_KEY, strict) : null) ?? {};
  const out: Record<string, string> = {};
  for (const langId of Object.keys(PET_PROJECTS_CATALOG)) {
    const value = raw[langId];
    if (validProjectId(value)) out[langId] = value;
    else if (strict && value !== undefined && value !== '') throw new Error('Сохранённый выбор цели повреждён.');
  }
  return out;
}

/** A v1 selection may outlive a previously hard-deleted goal. Expose its bytes locally only. */
function hasLegacyOrphan(langId: ProgLangId, id: string, learnerScope: string): boolean {
  return learnerScope === GUEST_SCOPE && id === legacyProjectId(langId) &&
    id !== defaultProjectId(langId) && !(PET_PROJECTS_CATALOG[langId] ?? []).some(p => p.id === id) &&
    !getCustomPresetById(langId, id, learnerScope) &&
    !getArchivedCustomPresetsForLang(langId, learnerScope).some(p => p.id === id) &&
    Object.keys(getLanguageFiles(langId, { learnerScope, projectId: id })).length > 0;
}
export function getLegacyOrphanPetProject(lang: ProgLanguage, learnerScope = GUEST_SCOPE): PetProjectOption | null {
  const id = legacyProjectId(lang.id);
  if (!hasLegacyOrphan(lang.id, id, learnerScope)) return null;
  return {
    ...lang.petProject, id, title: 'Восстановленные файлы прежней цели', domain: 'Локальные данные v1',
    level: 'Средний+', recommendedAddonIds: [],
    summary: 'До раздельного хранения файлы относились только к языку. Старая цель больше недоступна; сохранённые снимки оставлены в исходном локальном профиле и не переносятся в другую цель или аккаунт.',
  };
}

export function getAllSavedPetProjectIds(learnerScope = GUEST_SCOPE): Record<string, string> {
  return readPetProjectMap(learnerScope);
}

export function getSavedPetProjectId(langId: ProgLangId, learnerScope = GUEST_SCOPE): string | null {
  return readPetProjectMap(learnerScope)[langId] ?? null;
}

export function saveSelectedPetProjectId(langId: ProgLangId, projectId: string, learnerScope = GUEST_SCOPE): void {
  const map = readPetProjectMap(learnerScope, true);
  if (!projectId) delete map[langId];
  else {
    if (!validProjectId(projectId) || !(projectId === defaultProjectId(langId) || hasLegacyOrphan(langId, projectId, learnerScope) || (PET_PROJECTS_CATALOG[langId] ?? []).some(p => p.id === projectId) ||
      getCustomPresetById(langId, projectId, learnerScope))) throw new Error('Выберите существующую активную цель.');
    map[langId] = projectId;
  }
  writeProjectRecord(storageKey(SELECTED_PREFIX, learnerScope), map);
}

export function getActivePetProject(
  lang: ProgLanguage,
  overrideId?: string | null,
  learnerScope = GUEST_SCOPE,
): PetProjectOption | null {
  const id = overrideId !== undefined ? overrideId : getSavedPetProjectId(lang.id, learnerScope);
  if (!id) return null;
  if (isCustomPetProjectId(id)) return getCustomPresetById(lang.id, id, learnerScope) ?? (id === legacyProjectId(lang.id) ? getLegacyOrphanPetProject(lang, learnerScope) : null);
  return (PET_PROJECTS_CATALOG[lang.id] ?? []).find(p => p.id === id) ?? (id === legacyProjectId(lang.id) ? getLegacyOrphanPetProject(lang, learnerScope) : null);
}

/**
 * Темы, которые НЕ обязательны для сборки конкретного целевого пет-проекта,
 * но нужны для полного владения языком. В списке тем они отображаются
 * частично прозрачными, чтобы можно было легко сфокусироваться на ядре проекта.
 */
export const OPTIONAL_TOPICS_BY_PROJECT: Record<string,string[]> = Object.fromEntries(PROJECT_ROUTES.map(plan=>[
  plan.projectId,
  Object.keys(plan.topicExtensions??{}).filter(id=>!plan.milestones.some(m=>m.topicIds.includes(id))),
]));

export function isTopicOptionalForProject(
  topic: ProgTopic,
  activeProject: PetProjectOption | null,
): boolean {
  if (!activeProject) return false;
  if (topic.addonId) {
    return !activeProject.recommendedAddonIds.includes(topic.addonId);
  }
  const route=('isCustom' in activeProject ? getCustomProjectRoute(activeProject as CustomPetPreset) : null) ?? getProjectRoute(activeProject.id);
  if(route)return !route.milestones.some(m=>m.topicIds.includes(topic.id));
  const optionalList = OPTIONAL_TOPICS_BY_PROJECT[activeProject.id] ?? [];
  return optionalList.includes(topic.id);
}

export function isAddonOptionalForProject(
  addonId: string,
  activeProject: PetProjectOption | null,
): boolean {
  if (!activeProject) return false;
  return !activeProject.recommendedAddonIds.includes(addonId);
}
