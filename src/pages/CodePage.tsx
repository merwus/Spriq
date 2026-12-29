import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  Lightbulb,
  Loader2,
  Play,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { ProjectProductView } from '../components/ProjectProductView';
import { ProjectSchemaView } from '../components/ProjectSchemaView';
import { ProjectTreeView } from '../components/ProjectTreeView';
import {
  getAddonById,
  getAddonsForLanguage,
  getAllSelectedAddonsMap,
  mergeLanguageWithAddons,
  toggleAddonId,
} from '../data/langAddonsCatalog';
import {
  getActivePetProject,
  getAllSavedPetProjectIds,
  PET_PROJECTS_CATALOG,
  saveSelectedPetProjectId,
} from '../data/petProjectsCatalog';
import {
  PROGRAMMING_LANGUAGES,
  TOTAL_PROG_TOPICS,
  type ProgLangId,
} from '../data/programmingCurriculum';
import { getExpandedTheory } from '../data/theoryExpander';
import { checkCodeWithAi, requestIncrementalHint } from '../services/codeApi';
import {
  getPreviousWorkingFile,
  getProjectFile,
  getTopicFilename,
  saveProjectFile,
} from '../services/projectFilesStore';
import { runSqlTask, type SqlRunResult } from '../services/sqlRunner';

interface CodePageProps {
  solvedIds: string[];
  onSolve: (taskId: string) => void;
}

type TopicTab = 'theory' | 'practice';
type LangSubTab = 'learn' | 'progress' | 'product';

const CODE_NAV_KEY = 'spriq_code_nav_v1';

interface SavedCodeNav {
  langId: ProgLangId | null;
  langSubTab: LangSubTab | null;
  selectedTopicId: string | null;
  viewingPetProject: boolean;
  topicTab: TopicTab;
}

function loadCodeNav(): SavedCodeNav {
  try {
    const raw = window.localStorage.getItem(CODE_NAV_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedCodeNav>;
      return {
        langId: parsed.langId ?? null,
        langSubTab: parsed.langSubTab ?? null,
        selectedTopicId: parsed.selectedTopicId ?? null,
        viewingPetProject: Boolean(parsed.viewingPetProject),
        topicTab: parsed.topicTab === 'practice' ? 'practice' : 'theory',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    langId: null,
    langSubTab: null,
    selectedTopicId: null,
    viewingPetProject: false,
    topicTab: 'theory',
  };
}

export function CodePage({ solvedIds, onSolve }: CodePageProps) {
  const initialNav = useMemo(() => loadCodeNav(), []);
  // Восстанавливаем последнее открытое окошко внутри Программирования
  const [langId, setLangId] = useState<ProgLangId | null>(initialNav.langId);
  const [langSubTab, setLangSubTab] = useState<LangSubTab | null>(initialNav.langSubTab);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(initialNav.selectedTopicId);
  const [viewingPetProject, setViewingPetProject] = useState(initialNav.viewingPetProject);
  const [topicTab, setTopicTab] = useState<TopicTab>(initialNav.topicTab);
  const [carriedFromFile, setCarriedFromFile] = useState<string | null>(null);
  const [savedFilename, setSavedFilename] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Сохраняемый выбор целевого пет-проекта и дополнений из дерева развития
  const [selectedPetMap, setSelectedPetMap] = useState<Record<string, string>>(() =>
    getAllSavedPetProjectIds(),
  );
  const [selectedAddonsMap, setSelectedAddonsMap] = useState<Record<string, string[]>>(() =>
    getAllSelectedAddonsMap(),
  );
  const [choosingPetProject, setChoosingPetProject] = useState(false);

  // Автосохранение позиции навигации в Программировании
  useEffect(() => {
    try {
      const payload: SavedCodeNav = {
        langId,
        langSubTab,
        selectedTopicId,
        viewingPetProject,
        topicTab,
      };
      window.localStorage.setItem(CODE_NAV_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [langId, langSubTab, selectedTopicId, viewingPetProject, topicTab]);

  const baseLanguage = useMemo(
    () => (langId ? PROGRAMMING_LANGUAGES.find((l) => l.id === langId) ?? null : null),
    [langId],
  );

  const savedPetIdForLang = baseLanguage ? selectedPetMap[baseLanguage.id] ?? null : null;
  const activePetProject = useMemo(
    () => (baseLanguage ? getActivePetProject(baseLanguage, savedPetIdForLang) : null),
    [baseLanguage, savedPetIdForLang],
  );

  const langAddons = useMemo(
    () => (baseLanguage ? getAddonsForLanguage(baseLanguage.id) : []),
    [baseLanguage],
  );

  const selectedAddonIds = useMemo(
    () => (baseLanguage ? selectedAddonsMap[baseLanguage.id] ?? [] : []),
    [baseLanguage, selectedAddonsMap],
  );

  const merged = useMemo(() => {
    if (!baseLanguage) return null;
    return mergeLanguageWithAddons(baseLanguage, selectedAddonIds, activePetProject);
  }, [baseLanguage, selectedAddonIds, activePetProject]);

  const language = merged?.mergedLanguage ?? null;
  const addonByTopicId = merged?.addonByTopicId ?? {};
  const selectedAddons = merged?.selectedAddons ?? [];

  const topic = useMemo(
    () =>
      language && selectedTopicId
        ? language.topics.find((t) => t.id === selectedTopicId) ?? null
        : null,
    [language, selectedTopicId],
  );

  const activeTopicAddon = topic ? addonByTopicId[topic.id] ?? null : null;

  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'idle' | 'pass' | 'fail'>('idle');
  const [feedback, setFeedback] = useState('');
  const [sqlResult, setSqlResult] = useState<SqlRunResult | null>(null);
  const [running, setRunning] = useState(false);

  // Пошаговая подсказка ИИ
  const [hintStep, setHintStep] = useState(0);
  const [hintTotal, setHintTotal] = useState<number | null>(null);
  const [hintNote, setHintNote] = useState('');
  const [hintLoading, setHintLoading] = useState(false);

  const filteredTopics = useMemo(() => {
    if (!language) return [];
    if (!search.trim()) return language.topics;
    const q = search.trim().toLowerCase();
    return language.topics.filter((t) => {
      const addon = addonByTopicId[t.id];
      return (
        t.title.toLowerCase().includes(q) ||
        t.level.toLowerCase().includes(q) ||
        Boolean(addon && addon.name.toLowerCase().includes(q))
      );
    });
  }, [language, search, addonByTopicId]);

  const coreFilteredTopics = useMemo(
    () => filteredTopics.filter((t) => !t.addonId),
    [filteredTopics],
  );
  const addonFilteredTopics = useMemo(
    () => filteredTopics.filter((t) => Boolean(t.addonId)),
    [filteredTopics],
  );

  // Общее количество тем по всем языкам (база + выбранные дополнения)
  const totalVisibleTopics = useMemo(() => {
    return PROGRAMMING_LANGUAGES.reduce((sum, lang) => {
      const ids = selectedAddonsMap[lang.id] ?? [];
      const extraCount = getAddonsForLanguage(lang.id)
        .filter((a) => ids.includes(a.id))
        .reduce((s, a) => s + a.topics.length, 0);
      return sum + lang.topics.length + extraCount;
    }, 0);
  }, [selectedAddonsMap]);

  function openLanguage(nextLangId: ProgLangId) {
    setLangId(nextLangId);
    setLangSubTab(null);
    setSelectedTopicId(null);
    setViewingPetProject(false);
    setSearch('');
    setStatus('idle');
    setFeedback('');
    setSqlResult(null);
    // Если целевой пет-проект для языка ещё не выбран — сразу открываем выбор из 5 целей
    setChoosingPetProject(!selectedPetMap[nextLangId]);
  }

  function handleSelectPetProject(projectId: string) {
    if (!baseLanguage) return;
    saveSelectedPetProjectId(baseLanguage.id, projectId);
    setSelectedPetMap((prev) => ({ ...prev, [baseLanguage.id]: projectId }));
    setChoosingPetProject(false);
    setLangSubTab(null);
    setSelectedTopicId(null);
    setViewingPetProject(false);
  }

  function handleToggleAddon(addonId: string) {
    if (!baseLanguage) return;
    const nextIds = toggleAddonId(baseLanguage.id, addonId);
    setSelectedAddonsMap((prev) => ({ ...prev, [baseLanguage.id]: nextIds }));
  }

  function openTopic(topicId: string, initialTab: TopicTab = 'theory') {
    if (!language) return;
    const idx = language.topics.findIndex((t) => t.id === topicId);
    if (idx === -1) return;
    const tObj = language.topics[idx];
    setViewingPetProject(false);
    setChoosingPetProject(false);
    setLangSubTab('learn');
    setSelectedTopicId(tObj.id);
    setTopicTab(initialTab);

    // Если файл для этой темы уже был сохранён — открываем его.
    // Иначе подгружаем рабочий код пользователя из предыдущего этапа (кроме SQL).
    const existing = getProjectFile(language.id, tObj.id);
    const prevFile =
      !existing && language.id !== 'sql' && !tObj.addonId
        ? getPreviousWorkingFile(language, idx)
        : null;

    if (existing) {
      setCode(existing.code);
      setCarriedFromFile(null);
      setSavedFilename(existing.filename);
    } else if (prevFile) {
      const comment = language.id === 'python' ? '#' : '//';
      setCode(
        `${prevFile.code}\n\n${comment} --- Этап ${idx + 1}: ${tObj.title} ---\n${tObj.starterCode}`,
      );
      setCarriedFromFile(prevFile.filename);
      setSavedFilename(null);
    } else {
      setCode(tObj.starterCode);
      setCarriedFromFile(null);
      setSavedFilename(null);
    }

    setStatus('idle');
    setFeedback('');
    setSqlResult(null);
    setHintStep(0);
    setHintTotal(null);
    setHintNote('');
  }

  async function handleIncrementalHint() {
    if (!language || !topic) return;
    setHintLoading(true);
    const res = await requestIncrementalHint(language.name, code, topic, hintStep);
    setCode(res.nextCode);
    setHintStep(res.step);
    setHintTotal(res.totalSteps);
    setHintNote(res.note);
    setStatus('idle');
    setHintLoading(false);
  }

  async function handleCheck() {
    if (!language || !topic) return;
    setRunning(true);
    setSqlResult(null);

    if (language.id === 'sql') {
      const sqlRes = await runSqlTask(code, topic.solutionCode);
      setSqlResult(sqlRes);
      setRunning(false);
      const passed = Boolean(sqlRes.ok && sqlRes.matchesExpected);
      setStatus(passed ? 'pass' : 'fail');
      setFeedback(
        passed
          ? `Отлично! Этап сквозного проекта выполнен. ${topic.expectedSummary}`
          : sqlRes.ok
            ? 'Запрос выполнился, но строки не совпадают с эталонным результатом. Нажмите «Подсказка» для следующего шага.'
            : `Ошибка SQL: ${sqlRes.error}`,
      );
      if (passed) {
        const saved = saveProjectFile(language, topic, Math.max(0, topicIndex), code);
        setSavedFilename(saved.filename);
        onSolve(topic.id);
      }
      return;
    }

    const res = await checkCodeWithAi(language.name, code, topic);
    setRunning(false);
    setStatus(res.passed ? 'pass' : 'fail');
    setFeedback(res.feedback);
    if (res.passed) {
      const saved = saveProjectFile(language, topic, Math.max(0, topicIndex), code);
      setSavedFilename(saved.filename);
      onSolve(topic.id);
    }
  }

  const solvedInLang = language
    ? language.topics.filter((t) => solvedIds.includes(t.id)).length
    : 0;
  const topicIndex =
    language && topic ? language.topics.findIndex((t) => t.id === topic.id) : -1;
  const expandedTheory =
    language && topic
      ? getExpandedTheory(
          language,
          topic,
          topicIndex + 1,
          language.topics.length,
          activeTopicAddon
            ? { name: activeTopicAddon.name, sources: activeTopicAddon.sources }
            : undefined,
        )
      : null;

  // Если у пользователя нет сохранённого пет-проекта при восстановлении после F5
  const needsPetSelection = Boolean(baseLanguage && (choosingPetProject || !savedPetIdForLang));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Программирование</h1>
          <p className="page-subtitle">
            7 современных языков на базе открытых курсов ({TOTAL_PROG_TOPICS} базовых тем + ветки
            дополнений из дерева развития). Каждый курс ведёт к выбранному целевому пет-проекту.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {language?.id === 'sql' && (
            <span className="badge badge-info">
              <Database size={12} /> SQLite WASM
            </span>
          )}
          <span className="badge badge-accent tabular">
            Пройдено: {solvedIds.length} / {totalVisibleTopics}
          </span>
        </div>
      </div>

      {/* Шаг 1: Выбор языка (показываем цвет выбранных веток дополнений!) */}
      {!baseLanguage && (
        <div>
          <h2 className="section-title">Выберите язык программирования</h2>
          <div className="grid-3">
            {PROGRAMMING_LANGUAGES.map((lang) => {
              const langAddonList = getAddonsForLanguage(lang.id);
              const activeIds = selectedAddonsMap[lang.id] ?? [];
              const activeForLang = langAddonList.filter((a) => activeIds.includes(a.id));
              const extraTopicIds = activeForLang.flatMap((a) => a.topics.map((t) => t.id));
              const totalInLang = lang.topics.length + extraTopicIds.length;
              const done =
                lang.topics.filter((t) => solvedIds.includes(t.id)).length +
                extraTopicIds.filter((id) => solvedIds.includes(id)).length;
              const savedPet = getActivePetProject(lang, selectedPetMap[lang.id] ?? null);

              // Сохраняем цвет выбранных веток в карточке курса (полоса сверху + цветные метки)
              const topStripe =
                activeForLang.length === 1
                  ? activeForLang[0].color
                  : activeForLang.length > 1
                    ? `linear-gradient(90deg, ${activeForLang.map((a) => a.color).join(', ')})`
                    : undefined;

              return (
                <button
                  key={lang.id}
                  type="button"
                  className="card card-interactive"
                  onClick={() => openLanguage(lang.id)}
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    borderColor:
                      activeForLang.length > 0 ? activeForLang[0].border : undefined,
                  }}
                >
                  {topStripe && (
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 4,
                        background: topStripe,
                      }}
                    />
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                    }}
                  >
                    <strong style={{ fontSize: 18 }}>{lang.name}</strong>
                    <span className="badge badge-accent mono">
                      {done}/{totalInLang}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      marginBottom: 10,
                      lineHeight: 1.45,
                    }}
                  >
                    {lang.tagline}
                  </div>

                  {activeForLang.length > 0 && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                      {activeForLang.map((addon) => (
                        <span
                          key={addon.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: addon.softBg,
                            border: `1px solid ${addon.border}`,
                            color: addon.color,
                          }}
                        >
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: addon.color,
                            }}
                          />
                          {addon.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      borderTop: '1px solid var(--border)',
                      paddingTop: 10,
                      marginBottom: 10,
                    }}
                  >
                    <Target size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {savedPet ? savedPet.title : lang.capstoneTitle}
                  </div>

                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.round((done / Math.max(1, totalInLang)) * 100)}%`,
                        background:
                          activeForLang.length > 0 ? activeForLang[0].color : undefined,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Выбор целевого пет-проекта (при первом входе или по кнопке «Изменить целевой продукт») */}
      {baseLanguage && needsPetSelection && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 16,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (savedPetIdForLang) {
                  setChoosingPetProject(false);
                } else {
                  setLangId(null);
                  setChoosingPetProject(false);
                }
              }}
            >
              <ArrowLeft size={14} />{' '}
              {savedPetIdForLang ? `Назад к ${baseLanguage.name}` : 'Все языки'}
            </button>
            <span className="badge badge-warning">
              <Target size={12} /> 5 вариантов цели • {baseLanguage.name}
            </span>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div
              className="mono"
              style={{
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--text-muted)',
                marginBottom: 4,
              }}
            >
              Программирование / {baseLanguage.name}
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 6px' }}>
              Выберите целевой пет-проект для курса {baseLanguage.name}
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0, maxWidth: 720 }}>
              Выбор сохраняется автоматически. Его можно изменить в любой момент кнопкой
              «Изменить целевой продукт» в меню языка.
            </p>
          </div>

          <div className="grid-2" style={{ gap: 14 }}>
            {(PET_PROJECTS_CATALOG[baseLanguage.id] ?? []).map((proj) => {
              const isCurrent = savedPetIdForLang === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => handleSelectPetProject(proj.id)}
                  className="card card-interactive"
                  style={{
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    borderColor: isCurrent ? 'var(--accent)' : undefined,
                    background: isCurrent ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span className="badge badge-info">{proj.domain}</span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge">{proj.level}</span>
                      {isCurrent && (
                        <span className="badge badge-success">
                          <CheckCircle2 size={11} /> Выбран
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3 }}>
                    {proj.title}
                  </div>

                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {proj.summary}
                  </div>

                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: 18,
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.55,
                    }}
                  >
                    {proj.features.slice(0, 3).map((feat, i) => (
                      <li key={i}>{feat}</li>
                    ))}
                  </ul>

                  {proj.recommendedAddonIds.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Рекомендуемые дополнения:
                      </span>
                      {proj.recommendedAddonIds.map((aid) => {
                        const addon = getAddonById(aid);
                        if (!addon) return null;
                        return (
                          <span
                            key={aid}
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '1px 7px',
                              borderRadius: 999,
                              background: addon.softBg,
                              border: `1px solid ${addon.border}`,
                              color: addon.color,
                            }}
                          >
                            {addon.name}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'var(--accent)',
                    }}
                  >
                    <span>{isCurrent ? 'Оставить этот проект' : 'Выбрать этот проект'}</span>
                    <ArrowRight size={15} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Меню выбранного языка: <Язык> → <Целевой проект> → 4 кнопки */}
      {language && !needsPetSelection && !langSubTab && !topic && !viewingPetProject && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 16,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setLangId(null)}
            >
              <ArrowLeft size={14} /> Все языки
            </button>
            <span className="badge badge-accent tabular">
              {solvedInLang} / {language.topics.length} тем
            </span>
          </div>

          <div style={{ marginBottom: 20 }}>
            <div
              className="mono"
              style={{
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--text-muted)',
                marginBottom: 4,
              }}
            >
              Вкладка «Программирование» → {language.name}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <h2 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', margin: 0 }}>
                {language.name}
              </h2>
              {selectedAddons.map((addon) => (
                <span
                  key={addon.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: '2px 9px',
                    borderRadius: 999,
                    background: addon.softBg,
                    border: `1px solid ${addon.border}`,
                    color: addon.color,
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: addon.color,
                    }}
                  />
                  {addon.name}
                </span>
              ))}
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--warning-soft)',
                border: '1px solid var(--warning-border)',
                fontSize: 14,
                fontWeight: 600,
                color: 'var(--text)',
              }}
            >
              <Target size={15} color="var(--warning)" />
              {language.petProject.title}
            </div>
          </div>

          <div className="grid-2" style={{ gap: 14 }}>
            <button
              type="button"
              className="card card-interactive"
              onClick={() => setLangSubTab('learn')}
            >
              <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
                <BookOpen size={22} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                Обучение
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Пет-проект, {language.topics.length} тем
                {selectedAddons.length > 0 ? ` (включая ${selectedAddons.length} доп. веток)` : ''},
                подробная теория и практика с пошаговыми подсказками.
              </div>
            </button>

            <button
              type="button"
              className="card card-interactive"
              onClick={() => setLangSubTab('progress')}
            >
              <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
                <GitBranch size={22} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                Прогресс
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Дерево развития технологий слева направо, проводник файлов и просмотр кода каждого
                этапа.
              </div>
            </button>

            <button
              type="button"
              className="card card-interactive"
              onClick={() => setLangSubTab('product')}
            >
              <div className="icon-box icon-box-accent" style={{ marginBottom: 12 }}>
                <Rocket size={22} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                Продукт
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Сборка и визуализация того, какой рабочий продукт уже получается по вашему последнему
                коду.
              </div>
            </button>

            <button
              type="button"
              className="card card-interactive"
              onClick={() => setChoosingPetProject(true)}
            >
              <div
                className="icon-box"
                style={{
                  marginBottom: 12,
                  background: 'var(--warning-soft)',
                  border: '1px solid var(--warning-border)',
                  color: 'var(--warning)',
                }}
              >
                <Target size={22} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                Изменить целевой продукт
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Выбрать другую цель пет-проекта из 5 доступных вариантов для {language.name}.
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Подвкладки выбранного языка: Обучение / Прогресс / Продукт */}
      {language && !needsPetSelection && langSubTab && !topic && !viewingPetProject && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLangSubTab(null)}
              >
                <ArrowLeft size={14} /> К выбору ({language.name})
              </button>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${langSubTab === 'learn' ? 'active' : ''}`}
                  onClick={() => setLangSubTab('learn')}
                >
                  <BookOpen size={14} /> Обучение
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${langSubTab === 'progress' ? 'active' : ''}`}
                  onClick={() => setLangSubTab('progress')}
                >
                  <GitBranch size={14} /> Прогресс
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${langSubTab === 'product' ? 'active' : ''}`}
                  onClick={() => setLangSubTab('product')}
                >
                  <Rocket size={14} /> Продукт
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {language.sources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="badge badge-info"
                  style={{ textDecoration: 'none' }}
                >
                  {src.name} <ExternalLink size={10} />
                </a>
              ))}
            </div>
          </div>

          {langSubTab === 'product' ? (
            <ProjectProductView
              language={language}
              solvedIds={solvedIds}
              onOpenLearning={() => setLangSubTab('learn')}
              onOpenTopicPractice={(id) => openTopic(id, 'practice')}
            />
          ) : langSubTab === 'progress' ? (
            <ProjectSchemaView
              language={language}
              solvedIds={solvedIds}
              addons={langAddons}
              selectedAddonIds={selectedAddonIds}
              recommendedAddonIds={activePetProject?.recommendedAddonIds ?? []}
              addonByTopicId={addonByTopicId}
              onToggleAddon={handleToggleAddon}
              onOpenTopicPractice={(id) => openTopic(id, 'practice')}
            />
          ) : (
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 14,
                }}
              >
                <div>
                  <h2 className="section-title" style={{ margin: 0 }}>
                    {language.name} — список тем ({filteredTopics.length})
                  </h2>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Прогресс: {solvedInLang} / {language.topics.length} тем • Источников:{' '}
                    {language.sources.length}
                  </div>
                </div>
                <input
                  className="input"
                  style={{ maxWidth: 260 }}
                  placeholder="Поиск темы, уровня или ветки…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Выделенный цветом пункт ПЕРЕД первой темой: описание пет-проекта */}
                {!search.trim() && (
                  <button
                    type="button"
                    onClick={() => setViewingPetProject(true)}
                    className="card-interactive"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '14px 16px',
                      borderRadius: 'var(--radius-md)',
                      border: '1.5px solid var(--warning-border)',
                      background: 'var(--warning-soft)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <span
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 8,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'var(--warning)',
                          color: '#ffffff',
                          flexShrink: 0,
                        }}
                      >
                        <Layers size={15} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--text)' }}>
                          {language.petProject.title}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          Описание целевого пет-проекта • каждую тему применяем для сборки этой задачи
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <span className="badge badge-warning">Пет-проект</span>
                      <ArrowRight size={16} color="var(--warning)" />
                    </div>
                  </button>
                )}

                {coreFilteredTopics.map((t) => {
                  const globalIdx = language.topics.findIndex((x) => x.id === t.id) + 1;
                  const isSolved = solvedIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openTopic(t.id)}
                      className="card-interactive"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '13px 16px',
                        borderRadius: 'var(--radius-md)',
                        border: `1px solid ${isSolved ? 'var(--success-border)' : 'var(--border)'}`,
                        background: isSolved ? 'var(--success-soft)' : 'var(--surface)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <span
                          className="mono"
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'var(--surface-subtle)',
                            fontSize: 12,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {globalIdx}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--text)' }}>
                            {t.title}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            Этап {globalIdx} проекта • Теория + практика • {t.level}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {isSolved ? (
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> Пройдено
                          </span>
                        ) : (
                          <span className="badge">{t.level}</span>
                        )}
                        <ArrowRight size={16} color="var(--text-muted)" />
                      </div>
                    </button>
                  );
                })}

                {/* Дополнения, добавленные из дерева развития — цветные, идут ПОСЛЕ основных тем */}
                {addonFilteredTopics.length > 0 && (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginTop: 12,
                        marginBottom: 2,
                        paddingTop: 12,
                        borderTop: '1px dashed var(--border-strong)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Sparkles size={13} color="var(--accent)" /> Дополнения из дерева развития
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setLangSubTab('progress')}
                      >
                        <GitBranch size={13} /> Настроить ветки
                      </button>
                    </div>

                    {addonFilteredTopics.map((t) => {
                      const globalIdx = language.topics.findIndex((x) => x.id === t.id) + 1;
                      const isSolved = solvedIds.includes(t.id);
                      const addon = addonByTopicId[t.id];
                      if (!addon) return null;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => openTopic(t.id)}
                          className="card-interactive"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '13px 16px',
                            borderRadius: 'var(--radius-md)',
                            border: `1.5px solid ${addon.border}`,
                            borderLeft: `4px solid ${addon.color}`,
                            background: addon.softBg,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                            <span
                              className="mono"
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 8,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: addon.color,
                                color: '#ffffff',
                                fontSize: 12,
                                fontWeight: 700,
                                flexShrink: 0,
                              }}
                            >
                              {globalIdx}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--text)' }}>
                                {t.title}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                Дополнение «{addon.name}» • Этап {globalIdx} • {t.level}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: 'var(--surface)',
                                border: `1px solid ${addon.border}`,
                                color: addon.color,
                              }}
                            >
                              {addon.name}
                            </span>
                            {isSolved && (
                              <span className="badge badge-success">
                                <CheckCircle2 size={12} /> Пройдено
                              </span>
                            )}
                            <ArrowRight size={16} color={addon.color} />
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}

                {!search.trim() && addonFilteredTopics.length === 0 && (
                  <div
                    className="card-subtle"
                    style={{
                      marginTop: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      Нужен фреймворк или библиотека под ваш пет-проект? Откройте дерево развития во
                      вкладке «Прогресс».
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setLangSubTab('progress')}
                    >
                      <GitBranch size={13} /> Открыть дерево развития
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Экран описания пет-проекта */}
      {language && !needsPetSelection && viewingPetProject && !topic && (
        <div className="card" style={{ maxWidth: 860, borderColor: 'var(--warning-border)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setViewingPetProject(false)}
            >
              <ArrowLeft size={14} /> К списку тем
            </button>
            <span className="badge badge-warning">Целевой пет-проект • {language.name}</span>
          </div>

          <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px' }}>
            {language.petProject.title}
          </h2>
          <p
            style={{
              fontSize: 15,
              lineHeight: 1.65,
              color: 'var(--text-secondary)',
              margin: '0 0 18px',
            }}
          >
            {language.petProject.summary}
          </p>

          <div
            className="card-subtle"
            style={{
              marginBottom: 16,
              background: 'var(--warning-soft)',
              borderColor: 'var(--warning-border)',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--warning)',
                marginBottom: 8,
              }}
            >
              Что мы реализуем шаг за шагом
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
              {language.petProject.features.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>

          <div className="card-subtle" style={{ marginBottom: 18 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--accent)',
                marginBottom: 4,
              }}
            >
              Итог курса
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.55 }}>{language.petProject.outcome}</div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-muted)',
                marginBottom: 8,
              }}
            >
              Структура файлов и папок пет-проекта
            </div>
            <ProjectTreeView
              language={language}
              solvedIds={solvedIds}
              addonByTopicId={addonByTopicId}
              onSelectTopic={(id) => openTopic(id)}
            />
          </div>

          <div style={{ marginBottom: 20 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-muted)',
                marginBottom: 8,
              }}
            >
              Источники, на которых построен курс ({language.sources.length})
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {language.sources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="badge badge-info"
                  style={{ textDecoration: 'none' }}
                >
                  {src.name} ({src.kind}) <ExternalLink size={10} />
                </a>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openTopic(language.topics[0].id)}
            >
              Начать с темы 1: {language.topics[0].title} <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setViewingPetProject(false);
                setChoosingPetProject(true);
              }}
            >
              <Target size={14} /> Изменить целевой продукт
            </button>
          </div>
        </div>
      )}

      {/* Шаг 3: Внутри темы — переключатель Теория / Практика */}
      {language && !needsPetSelection && topic && expandedTheory && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedTopicId(null)}
            >
              <ArrowLeft size={14} /> К списку тем
            </button>

            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${topicTab === 'theory' ? 'active' : ''}`}
                onClick={() => setTopicTab('theory')}
              >
                <BookOpen size={14} /> Теория
              </button>
              <button
                type="button"
                className={`segmented-btn ${topicTab === 'practice' ? 'active' : ''}`}
                onClick={() => setTopicTab('practice')}
              >
                <Code2 size={14} /> Практика
              </button>
            </div>
          </div>

          {topicTab === 'theory' && (
            <div
              className="card"
              style={{
                maxWidth: 860,
                borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                borderTop: activeTopicAddon
                  ? `4px solid ${activeTopicAddon.color}`
                  : undefined,
              }}
            >
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <span
                  className="badge mono"
                  style={
                    activeTopicAddon
                      ? {
                          background: activeTopicAddon.softBg,
                          borderColor: activeTopicAddon.border,
                          color: activeTopicAddon.color,
                        }
                      : undefined
                  }
                >
                  Этап {topicIndex + 1} / {language.topics.length}
                </span>
                {activeTopicAddon && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '2px 9px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                      background: activeTopicAddon.color,
                      color: '#ffffff',
                    }}
                  >
                    <Sparkles size={11} /> Дополнение: {activeTopicAddon.name}
                  </span>
                )}
                <span className="badge">{language.name}</span>
                <span className="badge">{topic.level}</span>
                {solvedIds.includes(topic.id) && (
                  <span className="badge badge-success">Пройдено</span>
                )}
              </div>

              <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px' }}>{topic.title}</h2>
              <p
                style={{
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                  margin: '0 0 16px',
                  lineHeight: 1.55,
                }}
              >
                {expandedTheory.intro}
              </p>

              <div
                className="card-subtle"
                style={{
                  marginBottom: 16,
                  borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                  background: activeTopicAddon ? activeTopicAddon.softBg : undefined,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: activeTopicAddon ? activeTopicAddon.color : 'var(--accent)',
                    marginBottom: 4,
                  }}
                >
                  1. Подробное объяснение концепции
                </div>
                <p style={{ fontSize: 15, lineHeight: 1.7, margin: 0 }}>{expandedTheory.concept}</p>
              </div>

              <div style={{ marginBottom: 16 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text-muted)',
                    marginBottom: 4,
                  }}
                >
                  2. Как это работает в реальной разработке
                </div>
                <p
                  style={{
                    fontSize: 14.5,
                    lineHeight: 1.7,
                    color: 'var(--text-secondary)',
                    margin: 0,
                  }}
                >
                  {expandedTheory.howItWorks}
                </p>
              </div>

              <div className="grid-2" style={{ gap: 10, marginBottom: 16 }}>
                <div className="card-subtle">
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: 'var(--text-muted)',
                      marginBottom: 4,
                    }}
                  >
                    Подход новичка
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                    {expandedTheory.noviceVsPro.novice}
                  </div>
                </div>
                <div
                  className="card-subtle"
                  style={{
                    borderColor: activeTopicAddon ? activeTopicAddon.border : 'var(--accent-border)',
                    background: activeTopicAddon ? activeTopicAddon.softBg : 'var(--accent-soft)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: activeTopicAddon ? activeTopicAddon.color : 'var(--accent)',
                      marginBottom: 4,
                    }}
                  >
                    Как пишут в продакшене
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                    {expandedTheory.noviceVsPro.pro}
                  </div>
                </div>
              </div>

              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--text-muted)',
                  marginBottom: 6,
                }}
              >
                3. Разбор примера кода
              </div>
              <pre
                className="mono"
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.65,
                  overflowX: 'auto',
                  margin: '0 0 18px',
                  padding: '16px 18px',
                  borderRadius: 'var(--radius-md)',
                  background: '#111315',
                  color: '#f3f4f6',
                  borderLeft: activeTopicAddon ? `3px solid ${activeTopicAddon.color}` : undefined,
                }}
              >
                {topic.example}
              </pre>

              <div
                className="card-subtle"
                style={{
                  marginBottom: 16,
                  borderColor: 'var(--warning-border)',
                  background: 'var(--warning-soft)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    marginBottom: 6,
                  }}
                >
                  <AlertCircle size={14} /> 4. Частые ошибки и на что обратить внимание
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
                  {expandedTheory.pitfalls.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>

              <div className="card-subtle" style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                  5. Чек-лист перед практикой
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {expandedTheory.checklist.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="card-subtle" style={{ marginBottom: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    color: activeTopicAddon ? activeTopicAddon.color : 'var(--accent)',
                    marginBottom: 4,
                  }}
                >
                  <Layers size={14} /> Роль в пет-проекте
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {expandedTheory.capstoneConnection}
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--text-muted)',
                    marginBottom: 6,
                  }}
                >
                  Источники темы ({expandedTheory.sources.length})
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {expandedTheory.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="badge badge-info"
                      style={{ textDecoration: 'none' }}
                    >
                      {src.name} <ExternalLink size={10} />
                    </a>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  className="btn btn-primary"
                  style={
                    activeTopicAddon
                      ? { background: activeTopicAddon.color, borderColor: activeTopicAddon.color }
                      : undefined
                  }
                  onClick={() => setTopicTab('practice')}
                >
                  Перейти к практике этапа {topicIndex + 1} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {topicTab === 'practice' && (
            <div
              className="card"
              style={{
                maxWidth: 880,
                borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                borderTop: activeTopicAddon
                  ? `4px solid ${activeTopicAddon.color}`
                  : undefined,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span
                    className="badge mono"
                    style={
                      activeTopicAddon
                        ? {
                            background: activeTopicAddon.color,
                            color: '#ffffff',
                            borderColor: activeTopicAddon.color,
                          }
                        : undefined
                    }
                  >
                    Этап {topicIndex + 1} / {language.topics.length}
                  </span>
                  {activeTopicAddon && (
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: activeTopicAddon.softBg,
                        border: `1px solid ${activeTopicAddon.border}`,
                        color: activeTopicAddon.color,
                      }}
                    >
                      {activeTopicAddon.name}
                    </span>
                  )}
                  <strong>{topic.title}</strong>
                </div>
                <span className="badge">{language.capstoneTitle}</span>
              </div>

              {carriedFromFile && (
                <div
                  className="card-subtle"
                  style={{
                    marginBottom: 12,
                    borderColor: 'var(--accent-border)',
                    background: 'var(--accent-soft)',
                    fontSize: 13,
                  }}
                >
                  <GitBranch
                    size={14}
                    style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--accent)' }}
                  />
                  <strong>Продолжение вашего кода:</strong> в редактор подгружен рабочий файл{' '}
                  <span className="mono">{carriedFromFile}</span>. Дополните его новой логикой этапа{' '}
                  {topicIndex + 1}.
                </div>
              )}

              <div
                className="card-subtle"
                style={{
                  fontSize: 14.5,
                  lineHeight: 1.6,
                  marginBottom: 14,
                  borderColor: activeTopicAddon ? activeTopicAddon.border : undefined,
                  background: activeTopicAddon ? activeTopicAddon.softBg : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                  <span className="badge badge-warning">Создайте файл</span>
                  <code
                    className="mono"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {getTopicFilename(language, topic, topicIndex)}
                  </code>
                </div>
                <strong>Техническое задание этапа {topicIndex + 1}:</strong> {topic.taskPrompt}
                <ul
                  style={{
                    margin: '8px 0 0',
                    paddingLeft: 18,
                    fontSize: 13,
                    color: 'var(--text-secondary)',
                    lineHeight: 1.6,
                  }}
                >
                  <li>Сохраняйте рабочий код из предыдущих этапов (не ломая его структуру).</li>
                  <li>Реализуйте новую конструкцию темы «{topic.title}».</li>
                  <li>После нажатия «Проверить» файл сохранится по этому пути в проекте.</li>
                </ul>
              </div>

              {/* Окошко редактора с шапочкой */}
              <div
                style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: `1.5px solid ${activeTopicAddon ? activeTopicAddon.border : '#2a2f38'}`,
                  background: '#111315',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 14px',
                    background: '#1a1d23',
                    borderBottom: '1px solid #2a2f38',
                    color: '#e5e7eb',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span style={{ display: 'inline-flex', gap: 5, flexShrink: 0 }} aria-hidden="true">
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: activeTopicAddon ? activeTopicAddon.color : '#4b5563',
                        }}
                      />
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#4b5563' }} />
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#4b5563' }} />
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#f3f4f6',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {getTopicFilename(language, topic, topicIndex)}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: solvedIds.includes(topic.id)
                          ? 'rgba(16,185,129,0.2)'
                          : 'rgba(148,163,184,0.16)',
                        color: solvedIds.includes(topic.id) ? '#34d399' : '#9ca3af',
                        flexShrink: 0,
                      }}
                    >
                      {solvedIds.includes(topic.id) ? 'сохранён' : 'новый файл'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: '#9ca3af', padding: '4px 8px' }}
                    onClick={() => {
                      setCode(topic.starterCode);
                      setStatus('idle');
                      setFeedback('');
                      setSqlResult(null);
                      setHintStep(0);
                      setHintTotal(null);
                      setHintNote('');
                    }}
                  >
                    <RotateCcw size={13} /> Сбросить
                  </button>
                </div>

                <textarea
                  className="mono"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (status !== 'idle') setStatus('idle');
                  }}
                  spellCheck={false}
                  style={{
                    width: '100%',
                    display: 'block',
                    minHeight: 240,
                    padding: '14px 16px',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    background: '#111315',
                    color: '#f3f4f6',
                    border: 'none',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 12,
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleIncrementalHint()}
                  disabled={hintLoading || status === 'pass'}
                >
                  {hintLoading ? <Loader2 size={14} className="spin" /> : <Lightbulb size={14} />}
                  Подсказка{hintTotal ? ` (${hintStep}/${hintTotal})` : ''}
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleCheck()}
                  disabled={running}
                >
                  {running ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  Проверить
                </button>
              </div>

              {hintNote && (
                <div
                  className="card-subtle"
                  style={{
                    marginTop: 12,
                    fontSize: 13,
                    borderColor: 'var(--warning-border)',
                    background: 'var(--warning-soft)',
                  }}
                >
                  <strong>Шаг {hintStep}:</strong> {hintNote}
                </div>
              )}

              {sqlResult && sqlResult.ok && sqlResult.columns.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--text-muted)',
                      marginBottom: 6,
                    }}
                  >
                    Результат SQLite ({sqlResult.rows.length} строк)
                  </div>
                  <div
                    style={{
                      overflowX: 'auto',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <table
                      style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}
                      className="mono"
                    >
                      <thead>
                        <tr style={{ background: 'var(--surface-subtle)' }}>
                          {sqlResult.columns.map((col) => (
                            <th
                              key={col}
                              style={{
                                textAlign: 'left',
                                padding: '8px 10px',
                                borderBottom: '1px solid var(--border)',
                              }}
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sqlResult.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                style={{
                                  padding: '7px 10px',
                                  borderBottom:
                                    rIdx === sqlResult.rows.length - 1
                                      ? 'none'
                                      : '1px solid var(--border)',
                                }}
                              >
                                {cell === null ? 'NULL' : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {status === 'pass' && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--success-soft)',
                    border: '1px solid var(--success-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    fontSize: 13.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={18} color="var(--success)" />
                    <span>
                      {feedback}
                      {savedFilename && (
                        <span className="mono" style={{ marginLeft: 6, fontSize: 12 }}>
                          (сохранено в {savedFilename})
                        </span>
                      )}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSelectedTopicId(null);
                        setLangSubTab('progress');
                      }}
                    >
                      <GitBranch size={13} /> Прогресс и дерево
                    </button>
                    {topicIndex + 1 < language.topics.length && (
                      <button
                        type="button"
                        className="btn btn-ink btn-sm"
                        onClick={() => openTopic(language.topics[topicIndex + 1].id)}
                      >
                        К этапу {topicIndex + 2} <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {status === 'fail' && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--danger-soft)',
                    border: '1px solid var(--danger-border)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    fontSize: 13.5,
                  }}
                >
                  <XCircle
                    size={18}
                    color="var(--danger)"
                    style={{ flexShrink: 0, marginTop: 1 }}
                  />
                  <div>{feedback}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
