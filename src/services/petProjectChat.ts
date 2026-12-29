import { getAddonById, getAddonsForLanguage } from '../data/langAddonsCatalog';
import type { ProgLangId, ProgLanguage } from '../data/programmingCurriculum';
import type { CustomPetPreset, CustomPetSpec, PetFileBlueprint } from './customPetProjectsStore';

export interface PetChatTurnResult {
  reply: string;
  quickReplies: string[];
  updatedPreset: CustomPetPreset;
  completedQuestions: number;
  totalQuestions: number;
  readyToSave: boolean;
  engine: string;
}

const DOMAIN_HINTS: Array<{ rx: RegExp; domain: string; addons: Partial<Record<ProgLangId, string[]>> }> = [
  {
    rx: /api|rest|http|сервер|бэкенд|backend|эндпоинт|маршрут/i,
    domain: 'Backend / REST API',
    addons: {
      python: ['py_fastapi', 'py_pytest'],
      typescript: ['ts_node', 'ts_nestjs', 'ts_zod'],
      go: ['go_gin', 'go_docker'],
      rust: ['rust_axum', 'rust_tokio', 'rust_serde'],
      java: ['java_spring', 'java_junit'],
    },
  },
  {
    rx: /веб|сайт|ui|интерфейс|дашборд|spa|доск|kanban|фронтенд|frontend|react/i,
    domain: 'Web-приложение',
    addons: {
      typescript: ['ts_react', 'ts_zod'],
      python: ['py_fastapi'],
      go: ['go_gin'],
      rust: ['rust_axum', 'rust_serde'],
      java: ['java_spring'],
    },
  },
  {
    rx: /данн|аналит|отчёт|отчет|метрик|график|excel|csv|финанс|бюджет|котиров/i,
    domain: 'Data / Аналитика',
    addons: {
      python: ['py_pandas', 'py_pytest'],
      sql: ['sql_dbt', 'sql_bi'],
      rust: ['rust_serde'],
      go: ['go_pg'],
    },
  },
  {
    rx: /бд|база|sql|postgres|sqlite|хранил|транзакц|таблиц/i,
    domain: 'Данные / Хранилище',
    addons: {
      python: ['py_sqlalchemy'],
      sql: ['sql_dbt'],
      go: ['go_pg'],
      rust: ['rust_sqlx'],
      java: ['java_hibernate'],
    },
  },
  {
    rx: /очеред|бот|telegram|телеграм|уведомл|воркер|фон|kafka|событи/i,
    domain: 'События / Автоматизация',
    addons: {
      python: ['py_celery', 'py_fastapi'],
      go: ['go_grpc', 'go_docker'],
      java: ['java_kafka', 'java_spring'],
      rust: ['rust_tokio'],
    },
  },
  {
    rx: /тест|qa|автотест|проверк|линтер|cli|утилит|лог|парсер|консоль/i,
    domain: 'Developer Tools / CLI',
    addons: {
      python: ['py_pytest'],
      cpp: ['cpp_cmake', 'cpp_gtest'],
      rust: ['rust_serde'],
      java: ['java_junit'],
      go: ['go_docker'],
    },
  },
  {
    rx: /игр|график|3d|2d|физик|рендер|движок|шейдер|симуляц/i,
    domain: 'Graphics / GameDev',
    addons: {
      cpp: ['cpp_cmake', 'cpp_opengl', 'cpp_gtest'],
    },
  },
  {
    rx: /микросервис|grpc|сеть|tcp|прокси|высоконагруз|highload/i,
    domain: 'Системы / Highload',
    addons: {
      go: ['go_grpc', 'go_pg', 'go_docker'],
      cpp: ['cpp_cmake', 'cpp_asio'],
      rust: ['rust_tokio', 'rust_axum'],
    },
  },
];

function slugifyTitle(text: string): string {
  const cleaned = text
    .replace(/^(хочу|сделать|создать|написать|идея:?|проект:?|нужно|давай)\s+/i, '')
    .trim();
  const firstSentence = cleaned.split(/[.!?\n]/)[0]?.trim() || cleaned;
  if (firstSentence.length <= 58) return firstSentence;
  return `${firstSentence.slice(0, 55).trim()}…`;
}

function buildBlueprintsForLang(langId: ProgLangId, title: string, spec: CustomPetSpec): PetFileBlueprint[] {
  const shortDesc = spec.problem || title;
  if (langId === 'python') {
    return [
      {
        path: 'src/models.py',
        role: 'Доменные модели и валидация данных',
        starterSnippet: `from dataclasses import dataclass, field\nfrom typing import List\n\n@dataclass\nclass ProjectItem:\n    id: int\n    title: str\n    tags: List[str] = field(default_factory=list)\n    # ${shortDesc.slice(0, 60)}`,
      },
      {
        path: 'src/service.py',
        role: 'Бизнес-логика и ключевые сценарии',
        starterSnippet: `from .models import ProjectItem\n\nclass AppService:\n    def __init__(self) -> None:\n        self._items: list[ProjectItem] = []\n\n    def add_item(self, title: str) -> ProjectItem:\n        item = ProjectItem(id=len(self._items) + 1, title=title)\n        self._items.append(item)\n        return item`,
      },
      {
        path: 'src/main.py',
        role: `Точка входа (${spec.interfaceType || 'CLI / API'})`,
        starterSnippet: `from .service import AppService\n\ndef main() -> None:\n    svc = AppService()\n    print("Готово:", svc.add_item("Первый элемент"))\n\nif __name__ == "__main__":\n    main()`,
      },
      {
        path: 'tests/test_service.py',
        role: 'Модульные тесты бизнес-правил',
        starterSnippet: `from src.service import AppService\n\ndef test_add_item():\n    svc = AppService()\n    assert svc.add_item("Демо").id == 1`,
      },
    ];
  }
  if (langId === 'sql') {
    return [
      {
        path: 'sql/01_schema.sql',
        role: 'Схема таблиц, ключи и ограничения',
        starterSnippet: `CREATE TABLE items (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  created_at TEXT DEFAULT CURRENT_TIMESTAMP\n);`,
      },
      {
        path: 'sql/02_seed.sql',
        role: 'Тестовые данные под сценарий проекта',
        starterSnippet: `INSERT INTO items (id, title) VALUES (1, 'Стартовая запись');`,
      },
      {
        path: 'sql/03_marts.sql',
        role: 'Аналитические витрины и агрегаты',
        starterSnippet: `SELECT COUNT(*) AS total_items\nFROM items;`,
      },
    ];
  }
  if (langId === 'typescript') {
    return [
      {
        path: 'src/types.ts',
        role: 'Контракты и строгие типы домена',
        starterSnippet: `export interface ProjectItem {\n  id: string;\n  title: string;\n  status: 'todo' | 'in_progress' | 'done';\n}`,
      },
      {
        path: 'src/service.ts',
        role: 'Состояние и операции приложения',
        starterSnippet: `import type { ProjectItem } from './types';\n\nexport function createItem(title: string): ProjectItem {\n  return { id: crypto.randomUUID(), title, status: 'todo' };\n}`,
      },
      {
        path: 'src/index.ts',
        role: `Интерфейс / точка входа (${spec.interfaceType || 'Web / API'})`,
        starterSnippet: `import { createItem } from './service';\n\nconsole.log(createItem('Первый шаг'));`,
      },
    ];
  }
  if (langId === 'go') {
    return [
      {
        path: 'internal/model/item.go',
        role: 'Структуры предметной области',
        starterSnippet: `package model\n\ntype Item struct {\n\tID    int    \`json:"id"\`\n\tTitle string \`json:"title"\`\n}`,
      },
      {
        path: 'internal/service/service.go',
        role: 'Сервисный слой и обработка ошибок',
        starterSnippet: `package service\n\nimport "errors"\n\nfunc ValidateTitle(title string) error {\n\tif title == "" {\n\t\treturn errors.New("пустое название")\n\t}\n\treturn nil\n}`,
      },
      {
        path: 'cmd/app/main.go',
        role: `Точка входа (${spec.interfaceType || 'HTTP / CLI'})`,
        starterSnippet: `package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Проект запущен")\n}`,
      },
    ];
  }
  if (langId === 'rust') {
    return [
      {
        path: 'src/domain.rs',
        role: 'Типы домена и ошибки',
        starterSnippet: `#[derive(Debug, Clone)]\npub struct Item {\n    pub id: u64,\n    pub title: String,\n}`,
      },
      {
        path: 'src/service.rs',
        role: 'Безопасная логика без panic!',
        starterSnippet: `use crate::domain::Item;\n\npub fn make_item(id: u64, title: &str) -> Result<Item, &'static str> {\n    if title.trim().is_empty() { return Err("empty title"); }\n    Ok(Item { id, title: title.to_string() })\n}`,
      },
      {
        path: 'src/main.rs',
        role: 'Точка входа приложения',
        starterSnippet: `mod domain;\nmod service;\n\nfn main() {\n    println!("{:?}", service::make_item(1, "Start"));\n}`,
      },
    ];
  }
  if (langId === 'cpp') {
    return [
      {
        path: 'include/model.hpp',
        role: 'Заголовочный файл структур и интерфейсов',
        starterSnippet: `#pragma once\n#include <string>\n\nstruct ProjectItem {\n  int id{};\n  std::string title;\n};`,
      },
      {
        path: 'src/main.cpp',
        role: 'Точка входа и сценарий запуска',
        starterSnippet: `#include <iostream>\n#include "model.hpp"\n\nint main() {\n  ProjectItem item{1, "Start"};\n  std::cout << item.title << "\\n";\n  return 0;\n}`,
      },
    ];
  }
  return [
    {
      path: 'src/main/java/app/Item.java',
      role: 'Неизменяемая доменная модель (record)',
      starterSnippet: `package app;\n\npublic record Item(long id, String title) {}`,
    },
    {
      path: 'src/main/java/app/Main.java',
      role: 'Точка входа и запуск сервиса',
      starterSnippet: `package app;\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println(new Item(1L, "Start"));\n    }\n}`,
    },
  ];
}

function analyzeAndUpdatePreset(
  preset: CustomPetPreset,
  lang: ProgLanguage,
  userMessage: string,
): {
  updated: CustomPetPreset;
  reply: string;
  quickReplies: string[];
  completedQuestions: number;
  totalQuestions: number;
} {
  const text = userMessage.trim();
  const nextSpec: CustomPetSpec = {
    ...preset.spec,
    theoryFocus: [...preset.spec.theoryFocus],
    fileBlueprints: [...preset.spec.fileBlueprints],
  };
  let nextTitle = preset.title;
  let nextDomain = preset.domain;
  let nextLevel = preset.level;
  const addonSet = new Set(preset.recommendedAddonIds);
  const availableAddonIds = new Set(getAddonsForLanguage(lang.id).map((a) => a.id));

  for (const hint of DOMAIN_HINTS) {
    if (hint.rx.test(text)) {
      if (nextDomain === 'Свой проект') nextDomain = hint.domain;
      for (const aid of hint.addons[lang.id] ?? []) {
        if (availableAddonIds.has(aid)) addonSet.add(aid);
      }
    }
  }

  // Явный запрос корректировки названия
  const renameMatch = text.match(/(?:назов|назван|переимен)\w*\s*[:—-]?\s*[«"]?([^»"\n]{3,60})[»"]?/i);
  if (renameMatch) {
    nextTitle = renameMatch[1].trim();
  } else if (!nextSpec.problem) {
    nextSpec.problem = text;
    if (preset.title.startsWith('Свой проект #')) {
      nextTitle = slugifyTitle(text);
    }
  }

  if (!nextSpec.interfaceType && /(api|rest|http|веб|сайт|ui|cli|консол|бот|telegram|телеграм|десктоп|библиотек|дашборд)/i.test(text)) {
    nextSpec.interfaceType = text.slice(0, 110);
  }
  if (!nextSpec.dataStorage && /(sqlite|postgres|postgresql|mysql|redis|json|csv|файл|памят|in-memory|mongodb|баз|бд|храни)/i.test(text)) {
    nextSpec.dataStorage = text.slice(0, 110);
  }
  if (!nextSpec.targetUsers && /(для себя|лично|команд|студент|ученик|клиент|пользовател|админ|аналитик|разработчик|бизнес)/i.test(text)) {
    nextSpec.targetUsers = text.slice(0, 100);
  }
  if (!nextSpec.architecture && /(слои|mvc|гексагон|модул|микросервис|монолит|чист|ооп|функц|async|асинхр|поток|горутин|очеред)/i.test(text)) {
    nextSpec.architecture = text.slice(0, 140);
  }
  if (!nextSpec.constraints && /(тест|безопасн|jwt|auth|авторизац|docker|скорост|производ|кэш|валидац|прост|mvp|минимум)/i.test(text)) {
    nextSpec.constraints = text.slice(0, 140);
  }

  // Если пользователь отвечает последовательно на текущий уточняющий вопрос — записываем прямо в незаполненное поле!
  const stepCountBefore = preset.messages.filter((m) => m.role === 'user').length;
  if (stepCountBefore === 1 && !nextSpec.interfaceType) {
    nextSpec.interfaceType = text.slice(0, 120);
  } else if (stepCountBefore === 2 && !nextSpec.dataStorage) {
    nextSpec.dataStorage = text.slice(0, 120);
  } else if (stepCountBefore === 3 && !nextSpec.architecture) {
    nextSpec.architecture = text.slice(0, 150);
  } else if (stepCountBefore === 4 && !nextSpec.constraints) {
    nextSpec.constraints = text.slice(0, 150);
  }

  // Выявляем уровень сложности
  if (/(высоконагруз|микросервис|grpc|kafka|распредел|кластер|антифрод|движок)/i.test(text)) {
    nextLevel = 'Экспертный';
  } else if (/(прост|базов|новичок|mvp|небольш)/i.test(text)) {
    nextLevel = 'Средний+';
  }

  // Собираем фокус теории из тем языка + деталей цели
  const focusSet = new Set(nextSpec.theoryFocus);
  if (/(async|асинхр|конкурент|горутин|поток)/i.test(text)) focusSet.add('Асинхронность и конкурентность');
  if (/(бд|sql|храни|транзакц|sqlite|postgres)/i.test(text)) focusSet.add('Моделирование данных и транзакции');
  if (/(api|rest|http|сеть|вебхук)/i.test(text)) focusSet.add('Сетевой слой, DTO и обработка ошибок');
  if (/(тест|qa|надежн|валидац)/i.test(text)) focusSet.add('Тестирование и валидация контрактов');
  if (/(архитектур|модул|ооп|солид|solid|паттерн)/i.test(text)) focusSet.add('Модульная архитектура и чистые интерфейсы');
  if (/(производ|скорост|память|кэш|алгоритм)/i.test(text)) focusSet.add('Профилирование, кэш и алгоритмы');
  if (focusSet.size === 0) focusSet.add('Базовые типы, функции и декомпозиция');
  nextSpec.theoryFocus = Array.from(focusSet).slice(0, 6);

  // Обновляем список фич и саммари
  const featureSet = new Set<string>();
  if (nextSpec.problem) featureSet.add(`Ключевая задача: ${nextSpec.problem.slice(0, 90)}`);
  if (nextSpec.interfaceType) featureSet.add(`Интерфейс взаимодействия: ${nextSpec.interfaceType.slice(0, 80)}`);
  if (nextSpec.dataStorage) featureSet.add(`Хранилище и работа с данными: ${nextSpec.dataStorage.slice(0, 80)}`);
  if (nextSpec.architecture) featureSet.add(`Архитектурный подход: ${nextSpec.architecture.slice(0, 80)}`);
  if (nextSpec.constraints) featureSet.add(`Качество, тесты и ограничения: ${nextSpec.constraints.slice(0, 80)}`);
  const features = featureSet.size > 0 ? Array.from(featureSet) : preset.features;

  const summaryParts = [
    nextSpec.problem ? `Цель: ${nextSpec.problem}.` : preset.summary,
    nextSpec.interfaceType ? `Формат: ${nextSpec.interfaceType}.` : '',
    nextSpec.dataStorage ? `Данные: ${nextSpec.dataStorage}.` : '',
    nextSpec.architecture ? `Архитектура: ${nextSpec.architecture}.` : '',
  ].filter(Boolean);

  nextSpec.fileBlueprints = buildBlueprintsForLang(lang.id, nextTitle, nextSpec);
  nextSpec.codeGuidelines = `Разбивать реализацию на слои (${nextSpec.fileBlueprints.map((b) => b.path).join(', ')}), проверять входные данные и добавлять комментарии к решениям под цель «${nextTitle}».`;

  const updated: CustomPetPreset = {
    ...preset,
    title: nextTitle,
    domain: nextDomain,
    level: nextLevel,
    summary: summaryParts.join(' '),
    features,
    outcome: `Рабочий проект «${nextTitle}» на ${lang.name} с адаптированной теорией (${nextSpec.theoryFocus.length} приоритетов) и готовым каркасом файлов.`,
    recommendedAddonIds: Array.from(addonSet).slice(0, 4),
    spec: nextSpec,
    updatedAt: new Date().toISOString(),
  };

  // Определяем следующий уточняющий вопрос
  const totalQuestions = 4;
  let completed = 0;
  if (nextSpec.problem) completed += 1;
  if (nextSpec.interfaceType) completed += 1;
  if (nextSpec.dataStorage) completed += 1;
  if (nextSpec.constraints || nextSpec.architecture) completed += 1;

  let reply = '';
  let quickReplies: string[] = [];

  if (!nextSpec.interfaceType) {
    reply =
      `Отличная идея! Я зафиксировал основу проекта **«${nextTitle}»** (${nextDomain}).\n\n` +
      `Уточню для архитектуры и теории: **каким будет основной интерфейс?** Это повлияет на выбор веток дополнений и структуру файлов.`;
    quickReplies = [
      'REST API (JSON-сервер)',
      'Веб-интерфейс в браузере',
      'CLI-утилита в терминале',
      'Telegram-бот с фоновыми задачами',
    ];
  } else if (!nextSpec.dataStorage) {
    reply =
      `Принято! Формат «${nextSpec.interfaceType}» добавлен в паспорт цели.\n\n` +
      `**Где и как вы хотите хранить данные?** Это подскажет, какие темы БД, сериализации или файлового ввода-вывода сделать приоритетными.`;
    quickReplies = [
      'SQLite или PostgreSQL',
      'Файлы JSON / CSV на диске',
      'В памяти (in-memory) для MVP',
      'PostgreSQL + кэш Redis',
    ];
  } else if (!nextSpec.architecture && !nextSpec.constraints) {
    reply =
      `Отлично, модель данных понятна!\n\n` +
      `Последнее уточнение перед генерацией каркаса: **какие инженерные требования важнее всего** (авторизация, тесты, Docker, высокая скорость, простота MVP) и какие темы ${lang.name} хотите разобрать глубже?`;
    quickReplies = [
      'Максимум автотестов и чистая модульная архитектура',
      'Асинхронность, очереди и высокая скорость',
      'Простой надёжный MVP с валидацией ошибок',
      'Авторизация и запуск в Docker',
    ];
  } else {
    const addonNames = updated.recommendedAddonIds
      .map((id) => getAddonById(id)?.name ?? id)
      .join(', ');
    reply =
      `Супер! Паспорт цели **«${nextTitle}»** полностью собран и готов к сохранению.\n\n` +
      `• Дополнения: ${addonNames || 'достаточно базового курса'}\n` +
      `• Приоритеты теории: ${updated.spec.theoryFocus.join(', ')}\n` +
      `• Файловый каркас: ${updated.spec.fileBlueprints.length} модулей\n\n` +
      `Нажмите **«Сохранить пресет и выбрать»** справа или напишите, что хотите скорректировать (название, функции, стек, ограничения).`;
    quickReplies = [
      'Сделай проще (уровень MVP)',
      'Добавь упор на автотесты и документацию',
      'Усиль фокус на производительность и кэш',
    ];
  }

  return {
    updated,
    reply,
    quickReplies,
    completedQuestions: completed,
    totalQuestions,
  };
}

export async function sendPetProjectChatTurn(
  preset: CustomPetPreset,
  lang: ProgLanguage,
  userMessage: string,
): Promise<PetChatTurnResult> {
  const userMsg = {
    id: `u_${Date.now()}`,
    role: 'user' as const,
    text: userMessage.trim(),
    timestamp: new Date().toISOString(),
  };

  const local = analyzeAndUpdatePreset(
    { ...preset, messages: [...preset.messages, userMsg] },
    lang,
    userMessage,
  );

  // Если доступен backend с Hugging Face Transformers — обогащаем формулировку ответа
  let finalReply = local.reply;
  let engineName = 'local-architect';
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/code/pet-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: lang.name,
        userMessage: userMessage.trim(),
        currentTitle: local.updated.title,
        spec: local.updated.spec,
        history: preset.messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { reply?: string; engine?: string };
      if (data.reply && data.reply.trim().length > 12) {
        finalReply = data.reply.trim();
        engineName = data.engine ?? 'transformers';
      }
    }
  } catch {
    // Остаёмся на умном локальном архитекторе
  }

  const assistantMsg = {
    id: `a_${Date.now() + 1}`,
    role: 'assistant' as const,
    text: finalReply,
    timestamp: new Date().toISOString(),
    quickReplies: local.quickReplies,
  };

  return {
    reply: finalReply,
    quickReplies: local.quickReplies,
    updatedPreset: {
      ...local.updated,
      messages: [...preset.messages, userMsg, assistantMsg],
    },
    completedQuestions: local.completedQuestions,
    totalQuestions: local.totalQuestions,
    readyToSave: local.completedQuestions >= 2 || local.updated.spec.problem.length >= 6,
    engine: engineName,
  };
}
