import type { PetProjectOption } from '../data/petProjectsCatalog';
import type { ProgLangId, ProgLanguage } from '../data/programmingCurriculum';
import {
  GUEST_SCOPE, isRecord, newProjectEntityId, readProjectRecord, storageKey, validProjectId, writeProjectRecord,
} from './projectStorageScope.ts';

export const MAX_CUSTOM_PET_PRESETS = 2;
const LEGACY_KEY = 'spriq_custom_pet_projects_v1';
const PREFIX = 'spriq_custom_pet_projects_v2';

export interface PetChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  quickReplies?: string[];
}

export interface PetFileBlueprint {
  path: string;
  role: string;
  starterSnippet: string;
}

export interface CustomPetSpec {
  problem: string;
  targetUsers: string;
  interfaceType: string;
  dataStorage: string;
  architecture: string;
  constraints: string;
  theoryFocus: string[];
  fileBlueprints: PetFileBlueprint[];
  codeGuidelines: string;
}

export interface CustomPetPreset extends PetProjectOption {
  isCustom: true;
  /** Explicitly chosen built-in verification template; absent means independent manual project. */
  baseRouteId?: string;
  langId: ProgLangId;
  slotIndex: 0 | 1;
  updatedAt: string;
  messages: PetChatMessage[];
  spec: CustomPetSpec;
}

export type StoredCustomPresetsMap = Partial<Record<ProgLangId, CustomPetPreset[]>>;
interface PresetsStore { active: StoredCustomPresetsMap; archived: StoredCustomPresetsMap; }
const LANG_IDS: ProgLangId[] = ['python', 'sql', 'typescript', 'go', 'rust', 'cpp', 'java'];
export const GOAL_MAX_TEXT = 800;
export const GOAL_MAX_TITLE = 100;
export const GOAL_MAX_MESSAGES = 80;
export const GOAL_MAX_CHAT_CHARS = 1000;

type GoalField = 'problem' | 'targetUsers' | 'interfaceType' | 'dataStorage' | 'architecture' | 'constraints';
const goalFields: GoalField[] = ['problem', 'targetUsers', 'interfaceType', 'dataStorage', 'architecture', 'constraints'];
const textValue = (x: unknown): x is string => typeof x === 'string';
const textArray = (x: unknown): x is string[] => Array.isArray(x) && x.every(textValue);

export function isStoredCustomPreset(value: unknown, langId: ProgLangId): value is CustomPetPreset {
  if (!isRecord(value) || !validProjectId(value.id) || !isCustomPetProjectId(value.id) ||
      value.isCustom !== true || (value.baseRouteId !== undefined && !validProjectId(value.baseRouteId)) || value.langId !== langId || ![0, 1].includes(Number(value.slotIndex)) ||
      !['Средний+', 'Продвинутый', 'Экспертный'].includes(String(value.level)) ||
      !['title', 'summary', 'domain', 'outcome', 'updatedAt'].every(key => textValue(value[key])) ||
      !textArray(value.features) || !textArray(value.recommendedAddonIds) || !Array.isArray(value.messages)) return false;
  const spec = value.spec;
  return isRecord(spec) && goalFields.every(key => textValue(spec[key])) &&
    textArray(spec.theoryFocus) && textValue(spec.codeGuidelines) &&
    Array.isArray(spec.fileBlueprints) && spec.fileBlueprints.every(bp => isRecord(bp) &&
      textValue(bp.path) && textValue(bp.role) && textValue(bp.starterSnippet)) &&
    value.messages.every(m => isRecord(m) && textValue(m.id) && ['user','assistant'].includes(String(m.role)) &&
      textValue(m.text) && textValue(m.timestamp) && (m.quickReplies === undefined || textArray(m.quickReplies)));
}

export function decodeCustomPresetMap(raw: unknown, strict = false): StoredCustomPresetsMap {
  if (!isRecord(raw)) {
    if (strict) throw new Error('Хранилище целей повреждено. Изменения не записаны.');
    return {};
  }
  const map: StoredCustomPresetsMap = {};
  for (const langId of LANG_IDS) {
    if (raw[langId] === undefined) continue;
    const values = raw[langId];
    if (!Array.isArray(values)) {
      if (strict) throw new Error('Хранилище целей повреждено. Изменения не записаны.');
      continue;
    }
    const list = values.filter(x => isStoredCustomPreset(x, langId));
    if (strict && list.length !== values.length) throw new Error('Хранилище целей повреждено. Изменения не записаны.');
    const seen = new Set<string>();
    map[langId] = list.filter(p => {
      if (seen.has(p.id)) {
        if (strict) throw new Error('Повторяющийся ID цели. Изменения не записаны.');
        return false;
      }
      seen.add(p.id);
      return true;
    });
  }
  return map;
}

function read(scope = GUEST_SCOPE, strict = false): PresetsStore {
  const raw = readProjectRecord(storageKey(PREFIX, scope), strict);
  if (raw) {
    const active = decodeCustomPresetMap(raw.active, strict);
    const archived = decodeCustomPresetMap(raw.archived, strict);
    for (const lang of LANG_IDS) {
      const activeIds = new Set((active[lang] ?? []).map(p => p.id));
      if ((archived[lang] ?? []).some(p => activeIds.has(p.id))) {
        if (strict) throw new Error('ID цели одновременно активен и удалён. Изменения не записаны.');
        archived[lang] = (archived[lang] ?? []).filter(p => !activeIds.has(p.id));
      }
    }
    return { active, archived };
  }
  // Old goals stay in guest scope. Copy-on-first-write leaves original v1 intact.
  return {
    active: scope === GUEST_SCOPE ? decodeCustomPresetMap(readProjectRecord(LEGACY_KEY, strict) ?? {}, strict) : {},
    archived: {},
  };
}
function write(store: PresetsStore, scope = GUEST_SCOPE): void {
  writeProjectRecord(storageKey(PREFIX, scope), store);
}

export function getCustomPresetsForLang(langId: ProgLangId, learnerScope = GUEST_SCOPE): CustomPetPreset[] {
  return read(learnerScope).active[langId] ?? [];
}
export function getCustomPresetById(langId: ProgLangId, presetId: string, learnerScope = GUEST_SCOPE): CustomPetPreset | null {
  return getCustomPresetsForLang(langId, learnerScope).find(p => p.id === presetId) ?? null;
}
export function getAllCustomPresetsMap(learnerScope = GUEST_SCOPE): StoredCustomPresetsMap {
  return read(learnerScope).active;
}
export function getArchivedCustomPresetsForLang(langId: ProgLangId, learnerScope = GUEST_SCOPE): CustomPetPreset[] {
  return read(learnerScope).archived[langId] ?? [];
}

const validDetail = (value: string, min = 2) => {
  const text = value.trim();
  return text.length >= min && text.length <= GOAL_MAX_TEXT && /[\p{L}\p{N}]/u.test(text) &&
    !/^(?:не знаю|не определил(?:ся|ась)?|пока не знаю|да|нет|ок|хз|n\/a|\?+)\s*[.!?]*$/iu.test(text);
};

export function getGoalCompletion(spec: CustomPetSpec): { completed: number; total: number; missing: GoalField | null } {
  const list: Array<[GoalField, boolean]> = [
    ['problem', validDetail(spec.problem, 6)],
    ['targetUsers', validDetail(spec.targetUsers)],
    ['interfaceType', validDetail(spec.interfaceType)],
    ['dataStorage', validDetail(spec.dataStorage)],
    ['constraints', validDetail(spec.constraints) || validDetail(spec.architecture)],
  ];
  return { completed: list.filter(([, done]) => done).length, total: list.length, missing: list.find(([, done]) => !done)?.[0] ?? null };
}

export function validateCustomPreset(preset: CustomPetPreset): string[] {
  const errors: string[] = [];
  if (!isStoredCustomPreset(preset, preset.langId) || !LANG_IDS.includes(preset.langId)) return ['Некорректный формат цели.'];
  if (!validDetail(preset.title, 3) || preset.title.trim().length > GOAL_MAX_TITLE) errors.push('Укажите название от 3 до 100 символов.');
  const fields: Array<[GoalField, string, number]> = [
    ['problem', 'Опишите задачу проекта (не менее 6 символов).', 6],
    ['targetUsers', 'Укажите, кто будет пользоваться проектом.', 2],
    ['interfaceType', 'Выберите основной способ взаимодействия.', 2],
    ['dataStorage', 'Укажите, где хранятся данные (можно «без хранения»).', 2],
  ];
  for (const [field, message, min] of fields) if (!validDetail(preset.spec[field], min)) errors.push(message);
  if (!validDetail(preset.spec.architecture) && !validDetail(preset.spec.constraints)) errors.push('Добавьте архитектурное решение или ограничение MVP.');
  if (goalFields.some(key => preset.spec[key].length > GOAL_MAX_TEXT)) errors.push('Каждое уточнение должно содержать не более 800 символов.');
  return errors;
}

function nextSlot(active: CustomPetPreset[]): 0 | 1 {
  return active.some(p => p.slotIndex === 0) ? 1 : 0;
}
export function saveCustomPreset(preset: CustomPetPreset, learnerScope = GUEST_SCOPE): CustomPetPreset[] {
  const errors = validateCustomPreset(preset);
  if (errors.length) throw new Error(errors[0]);
  const store = read(learnerScope, true);
  const current = [...(store.active[preset.langId] ?? [])];
  const idx = current.findIndex(p => p.id === preset.id);
  if (idx >= 0) {
    current[idx] = { ...preset, slotIndex: current[idx].slotIndex, updatedAt: new Date().toISOString() };
  } else {
    if (current.length >= MAX_CUSTOM_PET_PRESETS) throw new Error('Для языка можно выбрать не более двух активных собственных целей. Архивируйте одну, чтобы создать новую.');
    if ((store.archived[preset.langId] ?? []).some(p => p.id === preset.id)) throw new Error('Цель находится в архиве. Сначала восстановите её.');
    current.push({ ...preset, slotIndex: nextSlot(current), updatedAt: new Date().toISOString() });
  }
  store.active[preset.langId] = current;
  write(store, learnerScope);
  return current;
}

/** Deleting is reversible: the stable project ID, chat and files are untouched. */
export function deleteCustomPreset(langId: ProgLangId, presetId: string, learnerScope = GUEST_SCOPE): CustomPetPreset[] {
  const store = read(learnerScope, true);
  const list = store.active[langId] ?? [];
  const preset = list.find(p => p.id === presetId);
  if (!preset) return list;
  store.active[langId] = list.filter(p => p.id !== presetId);
  store.archived[langId] = [preset, ...(store.archived[langId] ?? []).filter(p => p.id !== presetId)];
  write(store, learnerScope);
  return store.active[langId]!;
}

export function restoreCustomPreset(langId: ProgLangId, presetId: string, learnerScope = GUEST_SCOPE): CustomPetPreset[] {
  const store = read(learnerScope, true);
  const current = [...(store.active[langId] ?? [])];
  const archived = store.archived[langId] ?? [];
  const preset = archived.find(p => p.id === presetId);
  if (!preset) throw new Error('Цель не найдена в архиве.');
  if (current.length >= MAX_CUSTOM_PET_PRESETS) throw new Error('Освободите одно из двух мест для активных целей.');
  current.push({ ...preset, slotIndex: nextSlot(current), updatedAt: new Date().toISOString() });
  store.active[langId] = current;
  store.archived[langId] = archived.filter(p => p.id !== presetId);
  write(store, learnerScope);
  return current;
}

export function isCustomPetProjectId(id: string | null | undefined): boolean {
  return Boolean(id && id.startsWith('custom_pet_'));
}

export function createNewCustomPresetDraft(lang: ProgLanguage, existingCount: number): CustomPetPreset {
  const id = newProjectEntityId(`custom_pet_${lang.id}`);
  const slotIndex: 0 | 1 = existingCount === 0 ? 0 : 1;
  return {
    id, isCustom: true, langId: lang.id, slotIndex,
    domain: 'Свой проект', level: 'Средний+',
    title: `Свой проект #${slotIndex + 1} (${lang.name})`,
    summary: 'Заполните паспорт цели: задача, аудитория, интерфейс, данные и ограничения MVP. Можно отвечать в чате или редактировать поля напрямую.',
    features: [],
    outcome: `Учебный проект на ${lang.name}, с вашим сценарием и самостоятельной реализацией.`,
    recommendedAddonIds: [], updatedAt: new Date().toISOString(),
    messages: [{
      id: newProjectEntityId('msg'), role: 'assistant', timestamp: new Date().toISOString(),
      text: `Помогу спланировать учебный проект на **${lang.name}**. Это локальный помощник с правилами, не генератор готового приложения.\n\n**Какую конкретную задачу должен решать проект?** Назовите действие пользователя и ожидаемый результат.`,
      quickReplies: ['Учёт расходов и месячный отчёт', 'Каталог книг с поиском', 'CLI-анализатор журналов', 'Планировщик учебных задач'],
    }],
    spec: { problem: '', targetUsers: '', interfaceType: '', dataStorage: '', architecture: '', constraints: '', theoryFocus: [], fileBlueprints: [], codeGuidelines: '' },
  };
}

/** Adapt a concept to a second, ungraded project exercise; core lesson/tests stay unchanged. */
export function buildGoalPracticePrompt(preset: CustomPetPreset, topicTitle: string): { task: string; checks: string[] } {
  const title = topicTitle.toLowerCase();
  const scenario = preset.spec.problem || preset.title;
  let task = 'Выделите один пользовательский сценарий. Выберите изученный механизм и реализуйте его на маленьком наборе синтетических данных.';
  let checks = ['Обычный вход даёт ожидаемый результат.', 'Пустой или ошибочный ввод обрабатывается явно.'];
  if (/тип|переменн|констант|literal|type|variable|значени|числ|строк/.test(title)) {
    task = 'Определите 3–4 значения и их типы для входа и результата сценария. Преобразуйте один пользовательский ввод, не теряя исходное значение.';
    checks = ['Корректный ввод преобразуется без потери точности.', 'Неверный тип или пустая строка не становится допустимым значением.', 'Выведите/верните результат в ожидаемом типе.'];
  } else if (/услов|ветв|switch|match|case|if |if$|контрол.*поток/.test(title)) {
    task = 'Определите два допустимых исхода сценария и одно исключение. Выразите правило ветвлением, а не дублированием обработчика.';
    checks = ['Каждая ветвь достигается отдельным тестом.', 'На самой границе выбран правильный исход.', 'Неизвестный ввод не проходит как успешный.'];
  } else if (/цикл|итер|range|loop|for |while|урсив/.test(title)) {
    task = 'Обработайте коллекцию небольших записей проекта, последовательно вычисляя итог или преобразование. Укажите условие остановки.';
    checks = ['Пустой набор даёт нейтральный результат.', 'Одна и несколько записей обработаны ровно по одному разу.', 'Неверное значение не вызывает бесконечный цикл.'];
  } else if (/массив|спис|коллекц|set|map|hash|tuple|слов|срез|slice|vector|list|хеш|множеств/.test(title)) {
    task = 'Создайте 4 синтетические записи проекта. Выберите структуру для поиска, удаления повторов или сохранения порядка; реализуйте одну операцию.';
    checks = ['Повторная запись обрабатывается согласно выбранному правилу.', 'Поиск отсутствующего ключа безопасен.', 'Порядок/уникальность соответствуют контракту.'];
  } else if (/sql|select|join|cte|агрег|group|window|rank|транзакц|таблиц|индекс|схем|dml|нормализац/.test(title) || preset.langId === 'sql') {
    task = 'Составьте небольшой набор связанных синтетических строк под сценарий проекта. Напишите запрос с изученным механизмом и объясните ожидаемые строки результата.';
    checks = ['Результат сверяется с известными вручную 3–5 строками.', 'NULL, дубликат или отсутствие совпадений обработаны явно.', 'При необходимости порядок зафиксирован ORDER BY.'];
  } else if (/функц|метод|замыкан|lambda|closure|декорат|function|generic|обобщ/.test(title)) {
    task = 'Выделите чистую функцию/метод из сценария. Определите вход, выход, предусловие и границу побочных эффектов.';
    checks = ['Одинаковый вход даёт одинаковый результат.', 'Побочные эффекты тестируются отдельно.', 'Неизвестный/пустой вход обработан согласно контракту.'];
  } else if (/ошиб|exception|result|optional|panic|error|try|валидац|безопас/.test(title)) {
    task = 'Спроектируйте нормальный путь и два ожидаемых сбоя проекта. Преобразуйте техническую ошибку в понятный итог, не скрывая причину.';
    checks = ['Ошибка не выглядит успешным результатом.', 'Обычный путь продолжает работать.', 'Объект/данные не остаются частично изменёнными при сбое.'];
  } else if (/класс|интерфейс|trait|struct|ооп|solid|инкапс|объект|наслед|record|паттерн|архитект/.test(title)) {
    task = 'Разделите предметную модель, бизнес-правило и интерфейс проекта. Реализуйте один контракт между компонентами, не привязываясь к реальному хранилищу.';
    checks = ['Доменное правило проверяется независимо от UI/БД.', 'Недопустимое состояние нельзя создать через публичный контракт.', 'Зависимость можно заменить тестовой.'];
  } else if (/асинхр|async|поток|thread|goroutine|канал|channel|очеред|concurr|parallel|future|event.loop|mutex|race|sync/.test(title)) {
    task = 'Выделите две независимые учебные операции проекта. Определите порядок завершения, отмену и обработку ошибки; не добавляйте реальную сеть.';
    checks = ['Неопределённый порядок завершения не меняет итог.', 'Ошибка одной операции явно обработана.', 'Нет бесконечного ожидания или неограниченного числа задач.'];
  } else if (/файл|json|csv|io|storage|сериал|памят|ресурс|borrow|ownership|умн.*указат|указат|ссылк/.test(title)) {
    task = 'Сохраните или передайте одну синтетическую запись по контракту проекта. Определите владельца данных и действия при недоступном ресурсе.';
    checks = ['Круговое чтение/запись сохраняют важные данные.', 'Отсутствующий ресурс обработан безопасно.', 'Ресурс закрывается, а изменения не теряются при ошибке.'];
  } else if (/тест|benchmark|профил|сложност|оптим|производ|test|perf|cache|кэш/.test(title)) {
    task = 'Создайте воспроизводимую проверку одного сценария до оптимизации. Используйте фиксированные фикстуры, выделите метрику и объясните критерий сравнения.';
    checks = ['Проверка воспроизводима без реальных данных.', 'Покрыт граничный случай.', 'Оптимизация не меняет правильный результат.'];
  }
  return { task: `Сценарий «${scenario}». ${task}`, checks };
}

export function buildAdaptedTheoryNote(preset: CustomPetPreset, topicTitle: string): string {
  const spec = preset.spec;
  const exercise = buildGoalPracticePrompt(preset, topicTitle);
  return `В своей цели «${preset.title}»: ${exercise.task} ${spec.interfaceType ? `Интерфейс: ${spec.interfaceType}. ` : ''}${spec.dataStorage ? `Данные: ${spec.dataStorage}. ` : ''}Самопроверка: ${exercise.checks.join(' ')} Это отдельная практика, а не автоматическое изменение проверяемого задания курса.`;
}

export function buildGoalCodeSnippet(preset: CustomPetPreset, langId: ProgLangId, topicTitle: string): string {
  const comment = langId === 'python' ? '#' : langId === 'sql' ? '--' : '//';
  const lines = [
    'План, не готовое решение.',
    `Цель: ${preset.title}`,
    `Тема: ${topicTitle}`,
    `Сценарий: ${preset.spec.problem}`,
    `Аудитория: ${preset.spec.targetUsers}`,
    `Данные: ${preset.spec.dataStorage}`,
    'TODO: ' + buildGoalPracticePrompt(preset, topicTitle).task,
    ...buildGoalPracticePrompt(preset, topicTitle).checks.map(check => 'Проверка: ' + check),
  ];
  return lines.flatMap(line => line.split(/\r?\n/)).map(line => `${comment} ${line.replace(/\u0000/g, '')}`).join('\n');
}
