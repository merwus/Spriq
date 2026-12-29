import type { PetProjectOption } from '../data/petProjectsCatalog';
import type { ProgLangId, ProgLanguage } from '../data/programmingCurriculum';

export const MAX_CUSTOM_PET_PRESETS = 2;
const CUSTOM_PET_STORAGE_KEY = 'spriq_custom_pet_projects_v1';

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
  langId: ProgLangId;
  slotIndex: 0 | 1;
  updatedAt: string;
  messages: PetChatMessage[];
  spec: CustomPetSpec;
}

type StoredCustomPresetsMap = Partial<Record<ProgLangId, CustomPetPreset[]>>;

function readMap(): StoredCustomPresetsMap {
  try {
    const raw = window.localStorage.getItem(CUSTOM_PET_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredCustomPresetsMap;
  } catch {
    return {};
  }
}

function writeMap(map: StoredCustomPresetsMap): void {
  try {
    window.localStorage.setItem(CUSTOM_PET_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCustomPresetsForLang(langId: ProgLangId): CustomPetPreset[] {
  const list = readMap()[langId] ?? [];
  return list.slice(0, MAX_CUSTOM_PET_PRESETS);
}

export function getCustomPresetById(langId: ProgLangId, presetId: string): CustomPetPreset | null {
  return getCustomPresetsForLang(langId).find((p) => p.id === presetId) ?? null;
}

export function getAllCustomPresetsMap(): StoredCustomPresetsMap {
  return readMap();
}

export function saveCustomPreset(preset: CustomPetPreset): CustomPetPreset[] {
  const map = readMap();
  const current = [...(map[preset.langId] ?? [])];
  const idx = current.findIndex((p) => p.id === preset.id);

  if (idx >= 0) {
    current[idx] = { ...preset, updatedAt: new Date().toISOString() };
  } else {
    if (current.length >= MAX_CUSTOM_PET_PRESETS) {
      throw new Error(`Можно сохранить максимум ${MAX_CUSTOM_PET_PRESETS} пользовательских пресета цели.`);
    }
    const usedSlots = new Set(current.map((p) => p.slotIndex));
    const slotIndex: 0 | 1 = usedSlots.has(0) ? 1 : 0;
    current.push({ ...preset, slotIndex, updatedAt: new Date().toISOString() });
  }

  map[preset.langId] = current.slice(0, MAX_CUSTOM_PET_PRESETS);
  writeMap(map);
  return map[preset.langId]!;
}

export function deleteCustomPreset(langId: ProgLangId, presetId: string): CustomPetPreset[] {
  const map = readMap();
  const next = (map[langId] ?? []).filter((p) => p.id !== presetId);
  map[langId] = next;
  writeMap(map);
  return next;
}

export function isCustomPetProjectId(id: string | null | undefined): boolean {
  return Boolean(id && id.startsWith('custom_pet_'));
}

export function createNewCustomPresetDraft(lang: ProgLanguage, existingCount: number): CustomPetPreset {
  const id = `custom_pet_${lang.id}_${Date.now()}`;
  const slotIndex: 0 | 1 = existingCount === 0 ? 0 : 1;
  return {
    id,
    isCustom: true,
    langId: lang.id,
    slotIndex,
    domain: 'Свой проект',
    level: 'Продвинутый',
    title: `Свой проект #${slotIndex + 1} (${lang.name})`,
    summary:
      'Опишите идею в чате слева: ИИ задаст уточняющие вопросы, сформулирует архитектуру, выделит ключевые темы теории и подготовит каркас кода.',
    features: [
      'Сформулировать задачу и сценарии пользователя',
      'Определить интерфейс и модель хранения данных',
      'Разбить разработку на проверяемые этапы и файлы',
    ],
    outcome: `Собственный рабочий пет-проект на ${lang.name}, адаптированный под вашу цель.`,
    recommendedAddonIds: [],
    updatedAt: new Date().toISOString(),
    messages: [
      {
        id: `msg_init_${Date.now()}`,
        role: 'assistant',
        timestamp: new Date().toISOString(),
        text:
          `Привет! Помогу спроектировать ваш собственный пет-проект на **${lang.name}** — от идеи до адаптации теории и генерации каркаса кода.\n\n` +
          `Расскажите в 1–3 предложениях: какую задачу должен решать проект и для кого вы его делаете?`,
        quickReplies: [
          'Трекер личных финансов и бюджета',
          'REST API для планировщика задач команды',
          'CLI-утилита для анализа логов и файлов',
          'Мини-сервис бронирования и уведомлений',
        ],
      },
    ],
    spec: {
      problem: '',
      targetUsers: '',
      interfaceType: '',
      dataStorage: '',
      architecture: '',
      constraints: '',
      theoryFocus: [],
      fileBlueprints: [],
      codeGuidelines: '',
    },
  };
}

export function buildAdaptedTheoryNote(preset: CustomPetPreset, topicTitle: string): string {
  const parts: string[] = [];
  if (preset.spec.problem) {
    parts.push(`Применимо к цели «${preset.title}»: ${preset.spec.problem}.`);
  } else {
    parts.push(`Адаптация под ваш проект «${preset.title}».`);
  }
  if (preset.spec.architecture) {
    parts.push(`Архитектурный ориентир: ${preset.spec.architecture}.`);
  }
  if (preset.spec.dataStorage) {
    parts.push(`Хранение данных: ${preset.spec.dataStorage}.`);
  }
  parts.push(
    `В рамках темы «${topicTitle}» сфокусируйтесь на том, как эта конструкция упрощает ${preset.features[0]?.toLowerCase() ?? 'основной сценарий проекта'}.`,
  );
  return parts.join(' ');
}

export function buildGoalCodeSnippet(
  preset: CustomPetPreset,
  langId: ProgLangId,
  topicTitle: string,
): string {
  const comment = langId === 'python' ? '#' : langId === 'sql' ? '--' : '//';
  const blueprint = preset.spec.fileBlueprints[0];
  const lines = [
    `${comment} Цель: ${preset.title}`,
    `${comment} Тема этапа: ${topicTitle}`,
    preset.spec.interfaceType ? `${comment} Интерфейс: ${preset.spec.interfaceType}` : null,
    preset.spec.dataStorage ? `${comment} Данные: ${preset.spec.dataStorage}` : null,
    blueprint ? `${comment} Ориентир файла: ${blueprint.path} — ${blueprint.role}` : null,
    '',
    blueprint?.starterSnippet ?? `${comment} TODO: реализуйте логику темы для «${preset.title}»`,
  ].filter((x): x is string => x !== null);
  return lines.join('\n');
}
