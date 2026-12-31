import { getAddonById, getAddonsForLanguage } from '../data/langAddonsCatalog';
import type { ProgLangId, ProgLanguage } from '../data/programmingCurriculum';
import {
  getGoalCompletion, GOAL_MAX_CHAT_CHARS, GOAL_MAX_MESSAGES, GOAL_MAX_TEXT, GOAL_MAX_TITLE,
  validateCustomPreset, type CustomPetPreset, type CustomPetSpec, type PetFileBlueprint,
} from './customPetProjectsStore.ts';
import { newProjectEntityId } from './projectStorageScope.ts';

export interface PetChatTurnResult {
  reply: string;
  quickReplies: string[];
  updatedPreset: CustomPetPreset;
  completedQuestions: number;
  totalQuestions: number;
  readyToSave: boolean;
  engine: 'local-architect';
}

type EditableField = 'problem' | 'targetUsers' | 'interfaceType' | 'dataStorage' | 'architecture' | 'constraints';
const label: Record<EditableField, string> = {
  problem: 'Задача', targetUsers: 'Аудитория', interfaceType: 'Интерфейс',
  dataStorage: 'Данные', architecture: 'Архитектура', constraints: 'Ограничения',
};
const fieldAliases: Record<string, EditableField | 'title'> = {
  'название': 'title', 'цель': 'problem', 'задача': 'problem', 'аудитория': 'targetUsers',
  'пользователи': 'targetUsers', 'интерфейс': 'interfaceType', 'данные': 'dataStorage',
  'хранилище': 'dataStorage', 'архитектура': 'architecture', 'ограничения': 'constraints', 'требования': 'constraints',
};

const DOMAIN_HINTS: Array<{ rx: RegExp; domain: string; addons: Partial<Record<ProgLangId, string[]>> }> = [
  { rx: /игр|3d|2d|физик|рендер|шейдер/i, domain: 'Graphics / GameDev', addons: { cpp: ['cpp_cmake','cpp_opengl','cpp_gtest'] } },
  { rx: /api|rest|http|сервер|бэкенд|backend|эндпоинт/i, domain: 'Backend / REST API', addons: { python: ['py_fastapi','py_pytest'], typescript: ['ts_node','ts_nestjs','ts_zod'], go: ['go_gin'], rust: ['rust_axum','rust_tokio','rust_serde'], java: ['java_spring','java_junit'] } },
  { rx: /веб|сайт|браузер|spa|kanban|фронтенд|frontend|react/i, domain: 'Web-приложение', addons: { typescript: ['ts_react','ts_zod'], python: ['py_fastapi'], go: ['go_gin'], rust: ['rust_axum'], java: ['java_spring'] } },
  { rx: /аналит|отч[её]т|метрик|excel|csv|финанс|бюджет|расход|котиров/i, domain: 'Data / Аналитика', addons: { python: ['py_pandas','py_pytest'], sql: ['sql_dbt','sql_bi'], rust: ['rust_serde'], go: ['go_pg'] } },
  { rx: /база|\bsql\b|postgres|sqlite|хранил|транзакц|таблиц/i, domain: 'Данные / Хранилище', addons: { python: ['py_sqlalchemy'], sql: ['sql_dbt'], go: ['go_pg'], rust: ['rust_sqlx'], java: ['java_hibernate'] } },
  { rx: /очеред|бот|telegram|телеграм|уведомл|воркер|kafka|событи/i, domain: 'События / Автоматизация', addons: { python: ['py_celery'], go: ['go_grpc'], java: ['java_kafka'], rust: ['rust_tokio'] } },
  { rx: /тест|\bqa\b|линтер|\bcli\b|утилит|лог|парсер|консоль|терминал/i, domain: 'Developer Tools / CLI', addons: { python: ['py_pytest'], cpp: ['cpp_cmake','cpp_gtest'], rust: ['rust_serde'], java: ['java_junit'] } },
  { rx: /микросервис|grpc|сеть|tcp|прокси|высоконагруз|highload/i, domain: 'Системы / Highload', addons: { go: ['go_grpc','go_pg'], cpp: ['cpp_cmake','cpp_asio'], rust: ['rust_tokio','rust_axum'] } },
];

const questions: Record<EditableField, { prompt: string; choices: string[] }> = {
  problem: { prompt: 'Какую конкретную задачу должен решать проект? Назовите действие пользователя и ожидаемый результат.', choices: ['Учёт расходов и месячный отчёт','Каталог книг с поиском','CLI-анализатор журналов','Планировщик учебных задач'] },
  targetUsers: { prompt: 'Кто будет пользоваться этим проектом? Уточните одну основную аудиторию.', choices: ['Для себя','Небольшая команда','Ученики и преподаватели','Внешние клиенты'] },
  interfaceType: { prompt: 'Как пользователь будет взаимодействовать с проектом?', choices: ['CLI в терминале','Веб-интерфейс в браузере','REST API с JSON','Библиотека для других программ'] },
  dataStorage: { prompt: 'Где хранить данные? Если постоянное хранение не требуется, укажите это явно.', choices: ['В памяти в рамках одного запуска','JSON / CSV на диске','SQLite / PostgreSQL','Без хранения данных'] },
  architecture: { prompt: 'Какую архитектуру или границу MVP нужно соблюсти?', choices: ['Один небольшой модуль, затем разделение','Модель, сервис и интерфейс отдельно','Чистые функции и тестируемые зависимости'] },
  constraints: { prompt: 'Какие ограничения или критерии готовности важны для первого MVP?', choices: ['Один сценарий, валидация ввода и тест ошибок','Автотесты, стабильный порядок и понятные ошибки','Ограниченный объём данных, без внешних сервисов','Простой MVP с проверкой граничных случаев'] },
};

function compact(value: string, max: number): string {
  return value.trim().replace(/\s+/gu, ' ').slice(0, max);
}
export function deriveGoalTitle(problem: string): string {
  return compact(problem.replace(/^(?:хочу|сделать|создать|написать|идея|проект|нужно|давай)\s*[:—-]?\s+/iu, ''), GOAL_MAX_TITLE) || 'Свой проект';
}
function commentBlock(langId: ProgLangId, lines: string[]): string {
  const comment = langId === 'python' ? '#' : langId === 'sql' ? '--' : '//';
  return lines.flatMap(line => line.split(/\r?\n/)).map(line => `${comment} ${line.replace(/\u0000/g, '')}`).join('\n') + '\n';
}

/** Real project-specific TODO scaffolds, no generated reference implementation or grading promises. */
function buildBlueprintsForLang(langId: ProgLangId, title: string, spec: CustomPetSpec): PetFileBlueprint[] {
  if (!spec.problem.trim()) return [];
  const common = [`Цель: ${title}`, `Сценарий: ${spec.problem}`, `Аудитория: ${spec.targetUsers || 'уточнить'}`];
  const p = (path: string, role: string, tasks: string[]) => ({ path, role, starterSnippet: commentBlock(langId, [...common, ...tasks]) });
  if (langId === 'sql') return [
    p('sql/01_schema.sql', 'Схема предметной области', ['TODO: выделить сущности и ключи сценария.','Проверьте обязательные поля, уникальность и связи.']),
    p('sql/02_seed.sql', 'Фикстуры для самостоятельной проверки', ['TODO: добавьте 3–5 синтетических строк: обычный случай, пустое/невалидное значение и повтор.']),
    p('sql/03_queries.sql', 'Получение ожидаемого результата', [`TODO: запрос для интерфейса «${spec.interfaceType || 'SQL-клиент'}».`,'Проверьте фильтрацию, пустой набор и устойчивый порядок.']),
    p('sql/04_checks.sql', 'Проверка инвариантов данных', ['TODO: запросы, которые выявят дубли и отсутствующие обязательные значения.', `Ограничения: ${spec.constraints || spec.architecture || 'уточнить'}`]),
  ];
  const paths: Record<Exclude<ProgLangId,'sql'>, [string,string,string,string,string]> = {
    python: ['src/models.py','src/service.py','src/main.py','src/storage.py','tests/test_service.py'],
    typescript: ['src/types.ts','src/service.ts','src/index.ts','src/storage.ts','tests/service.test.ts'],
    go: ['internal/model/model.go','internal/service/service.go','cmd/app/main.go','internal/storage/repository.go','internal/service/service_test.go'],
    rust: ['src/domain.rs','src/service.rs','src/main.rs','src/storage.rs','tests/service.rs'],
    cpp: ['include/model.hpp','src/service.cpp','src/main.cpp','src/storage.cpp','tests/service_test.cpp'],
    java: ['src/main/java/app/Model.java','src/main/java/app/Service.java','src/main/java/app/Main.java','src/main/java/app/Repository.java','src/test/java/app/ServiceTest.java'],
  };
  const names = paths[langId];
  const files = [
    p(names[0], 'Предметная модель', ['TODO: определить поля, типы и инварианты для одного пользовательского действия.','Не используйте реальные персональные данные в примерах.']),
    p(names[1], 'Бизнес-правила', [`TODO: реализовать один сценарий «${spec.problem}» как функцию/метод с явным входом и результатом.`, 'Отделите ошибочный ввод от успешного результата.']),
    p(names[2], `Точка входа: ${spec.interfaceType || 'уточнить интерфейс'}`, ['TODO: принять данные через выбранный интерфейс, вызвать бизнес-правило и вывести/вернуть результат.', 'Не внедряйте сторонние сервисы до проверки локального сценария.']),
    p(names[4], 'Самостоятельные тесты', ['TODO: тест успешного сценария, пустого ввода и граничного значения.', `Критерии готовности: ${spec.constraints || spec.architecture || 'уточнить'}`]),
  ];
  if (!/без хранени|не хранить/i.test(spec.dataStorage)) {
    files.splice(3, 0, p(names[3], `Хранилище: ${spec.dataStorage || 'уточнить'}`, ['TODO: определить операции чтения/записи и обработку ошибки.','Проверьте отсутствие записи и повторную загрузку без утраты данных.']));
  }
  return files;
}

/** Recompute derived fields from the current passport, so changing a field removes stale advice. */
export function refreshCustomPreset(preset: CustomPetPreset, lang: ProgLanguage): CustomPetPreset {
  const spec = { ...preset.spec };
  const context = [spec.problem, spec.interfaceType, spec.dataStorage, spec.architecture, spec.constraints].join(' ');
  const primary = DOMAIN_HINTS.find(hint => hint.rx.test(spec.problem + ' ' + spec.interfaceType));
  const available = new Set(getAddonsForLanguage(lang.id).map(a => a.id));
  const addons = new Set<string>();
  for (const hint of DOMAIN_HINTS) if (hint.rx.test(context)) {
    for (const id of hint.addons[lang.id] ?? []) if (available.has(id)) addons.add(id);
  }
  const theory = ['Типы данных, декомпозиция, валидация входа', 'Тестирование обычного и ошибочного сценария'];
  if (/sql|храни|sqlite|postgres|файл|json|csv/i.test(context)) theory.push('Контракты хранения и обработка отсутствующих данных');
  if (/api|rest|http|сеть|веб/i.test(context)) theory.push('Контракты интерфейса, запросы и ошибки');
  if (/async|асинхр|поток|очеред|конкурент/i.test(context)) theory.push('Асинхронность, границы ответственности и гонки');
  if (/скорост|производ|памят|кэш|алгоритм/i.test(context)) theory.push('Сложность алгоритмов, измерения и граничные случаи');
  const features = (Object.keys(label) as EditableField[]).filter(key => spec[key].trim()).map(key => `${label[key]}: ${compact(spec[key], 150)}`);
  spec.theoryFocus = theory;
  spec.fileBlueprints = buildBlueprintsForLang(lang.id, preset.title, spec);
  spec.codeGuidelines = 'Сначала реализуйте один сценарий, затем обработайте ошибочный ввод и добавьте собственные проверки. Каркас содержит только TODO; решения учебных задач не подменяются.';
  return {
    ...preset, spec,
    domain: primary?.domain ?? 'Свой проект',
    level: /(микросервис|grpc|kafka|распредел|кластер|высоконагруз)/i.test(context) ? 'Экспертный' : 'Средний+',
    summary: features.length ? features.join('. ') + '.' : preset.summary,
    features,
    outcome: `Проверяемый MVP «${preset.title}» на ${lang.name}: один реализованный сценарий, собственные файлы и тесты. Каркас не является готовым приложением.`,
    recommendedAddonIds: Array.from(addons).slice(0, 4),
    updatedAt: new Date().toISOString(),
  };
}

export function getGoalNextPrompt(preset: CustomPetPreset): { reply: string; quickReplies: string[] } {
  const progress = getGoalCompletion(preset.spec);
  if (progress.missing) {
    const q = questions[progress.missing];
    return { reply: `Заполнено ${progress.completed}/${progress.total}.\n\n**${q.prompt}**`, quickReplies: q.choices };
  }
  const names = preset.recommendedAddonIds.map(id => getAddonById(id)?.name).filter(Boolean);
  return {
    reply: `Паспорт «${preset.title}» заполнен.\n\n**Следующий шаг:** начните с одного сценария, добавьте тест ошибочного ввода и сохраните собственные файлы. Подготовлено ${preset.spec.fileBlueprints.length} TODO-заготовок, не готовое приложение.${names.length ? ` Дополнительные ветки: ${names.join(', ')}.` : ''}\n\nМожно сохранить цель. Для изменения используйте поля справа или напишите «Данные: SQLite», «Название: …».`,
    quickReplies: [],
  };
}

export async function sendPetProjectChatTurn(
  preset: CustomPetPreset, lang: ProgLanguage, userMessage: string,
): Promise<PetChatTurnResult> {
  const message = userMessage.trim();
  if (!message || message.length > GOAL_MAX_CHAT_CHARS) throw new Error('Сообщение должно содержать от 1 до 1000 символов.');
  if (preset.messages.length + 2 > GOAL_MAX_MESSAGES) throw new Error('Чат достиг лимита сообщений. История сохранена; изменения цели можно внести в поля паспорта.');
  const progress = getGoalCompletion(preset.spec);
  const match = message.match(/^([^:\n]{2,30})\s*:\s*([\s\S]*)$/u);
  const explicit = match ? fieldAliases[match[1].trim().toLowerCase()] : undefined;
  const field = explicit ?? (progress.missing || null);
  let updated = preset;
  let acknowledgement = '';
  if (field && field !== 'title') {
    const rawValue = explicit && match ? match[2] : message;
    if (rawValue.trim().length > GOAL_MAX_TEXT) throw new Error('Уточнение слишком длинное: максимум 800 символов.');
    const value = compact(rawValue, GOAL_MAX_TEXT);
    if (!value) acknowledgement = 'Поле не изменено: укажите значение.\n\n';
    else {
      updated = { ...preset, spec: { ...preset.spec, [field]: value },
        ...(field === 'problem' && preset.title.startsWith('Свой проект #') && value.length >= 6 ? { title: deriveGoalTitle(value) } : {}), };
      acknowledgement = `Записал: ${label[field]} — ${value}.\n\n`;
      if (value.length < (field === 'problem' ? 6 : 2) || /^(да|нет|ок|хз|не знаю|пока не знаю)$/iu.test(value)) acknowledgement = 'Ответ пока слишком общий. Уточните конкретный вариант.\n\n';
    }
  } else if (field === 'title' && match) {
    if (match[2].trim().length > GOAL_MAX_TITLE) throw new Error('Название слишком длинное: максимум 100 символов.');
    const value = compact(match[2], GOAL_MAX_TITLE);
    if (value.length >= 3) { updated = { ...preset, title: value }; acknowledgement = 'Название обновлено.\n\n'; }
    else acknowledgement = 'Название не изменено: минимум три символа.\n\n';
  } else {
    acknowledgement = 'Паспорт не изменён. Чтобы исправить конкретное поле, используйте его название: «Задача: …», «Аудитория: …», «Интерфейс: …», «Данные: …», «Архитектура: …», «Ограничения: …».\n\n';
  }
  updated = refreshCustomPreset(updated, lang);
  const next = getGoalNextPrompt(updated);
  const reply = acknowledgement + next.reply;
  const after = getGoalCompletion(updated.spec);
  const timestamp = new Date().toISOString();
  updated.messages = [
    ...preset.messages,
    { id: newProjectEntityId('msg'), role: 'user', text: message, timestamp },
    { id: newProjectEntityId('msg'), role: 'assistant', text: reply, timestamp, quickReplies: next.quickReplies },
  ] as CustomPetPreset['messages'];
  return {
    reply, quickReplies: next.quickReplies, updatedPreset: updated,
    completedQuestions: after.completed, totalQuestions: after.total,
    readyToSave: validateCustomPreset(updated).length === 0, engine: 'local-architect',
  };
}
