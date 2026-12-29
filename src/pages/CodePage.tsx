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
  XCircle,
} from 'lucide-react';
import { ProjectProductView } from '../components/ProjectProductView';
import { ProjectSchemaView } from '../components/ProjectSchemaView';
import { ProjectTreeView } from '../components/ProjectTreeView';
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

  const language = useMemo(
    () => (langId ? PROGRAMMING_LANGUAGES.find((l) => l.id === langId) ?? null : null),
    [langId],
  );

  const topic = useMemo(
    () => (language && selectedTopicId ? language.topics.find((t) => t.id === selectedTopicId) ?? null : null),
    [language, selectedTopicId],
  );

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
    return language.topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) || t.level.toLowerCase().includes(q),
    );
  }, [language, search]);

  function openLanguage(nextLangId: ProgLangId) {
    setLangId(nextLangId);
    setLangSubTab(null);
    setSelectedTopicId(null);
    setViewingPetProject(false);
    setSearch('');
    setStatus('idle');
    setFeedback('');
    setSqlResult(null);
  }

  function openTopic(topicId: string, initialTab: TopicTab = 'theory') {
    if (!language) return;
    const idx = language.topics.findIndex((t) => t.id === topicId);
    if (idx === -1) return;
    const tObj = language.topics[idx];
    setViewingPetProject(false);
    setLangSubTab('learn');
    setSelectedTopicId(tObj.id);
    setTopicTab(initialTab);

    // Если файл для этой темы уже был сохранён — открываем его.
    // Иначе подгружаем рабочий код пользователя из предыдущего этапа (кроме SQL).
    const existing = getProjectFile(language.id, tObj.id);
    const prevFile =
      !existing && language.id !== 'sql' ? getPreviousWorkingFile(language, idx) : null;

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
      ? getExpandedTheory(language, topic, topicIndex + 1, language.topics.length)
      : null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Программирование</h1>
          <p className="page-subtitle">
            7 современных языков на базе открытых курсов ({TOTAL_PROG_TOPICS} тем). Каждый курс —
            единый сквозной проект, к которому ведёт каждое практическое задание.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {language?.id === 'sql' && (
            <span className="badge badge-info">
              <Database size={12} /> SQLite WASM
            </span>
          )}
          <span className="badge badge-accent tabular">
            Пройдено: {solvedIds.length} / {TOTAL_PROG_TOPICS}
          </span>
        </div>
      </div>

      {/* Шаг 1: Выбор языка (по умолчанию показаны только карточки языков!) */}
      {!language && (
        <div>
          <h2 className="section-title">Выберите язык программирования</h2>
          <div className="grid-3">
            {PROGRAMMING_LANGUAGES.map((lang) => {
              const done = lang.topics.filter((t) => solvedIds.includes(t.id)).length;
              return (
                <button
                  key={lang.id}
                  type="button"
                  className="card card-interactive"
                  onClick={() => openLanguage(lang.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ fontSize: 18 }}>{lang.name}</strong>
                    <span className="badge badge-accent mono">
                      {done}/{lang.topics.length}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.45 }}>
                    {lang.tagline}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      borderTop: '1px solid var(--border)',
                      paddingTop: 10,
                      marginBottom: 10,
                    }}
                  >
                    <Layers size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    {lang.capstoneTitle}
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.round((done / lang.topics.length) * 100)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Выбор действия после выбора языка: 2 крупные карточки как в Сприках */}
      {language && !langSubTab && !topic && !viewingPetProject && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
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

          <div style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 4px' }}>
              Курс: {language.name}
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: 0 }}>
              {language.tagline} • {language.petProject.title}
            </p>
          </div>

          <div className="grid-3">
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
                Пет-проект, список из {language.topics.length} тем, подробная теория и практика с
                пошаговыми подсказками.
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
                Проводник файлов, ER-схема в стиле БД и просмотр кода каждого этапа.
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
                Живая визуализация того, какой рабочий продукт уже получается по вашему последнему
                коду.
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Подвкладки выбранного языка: Продолжить обучение / Отслеживать прогресс */}
      {language && langSubTab && !topic && !viewingPetProject && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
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
              onOpenTopicPractice={(id) => openTopic(id, 'practice')}
            />
          ) : (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
              <div>
                <h2 className="section-title" style={{ margin: 0 }}>
                  {language.name} — список тем ({filteredTopics.length})
                </h2>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Прогресс: {solvedInLang} / {language.topics.length} тем • Источников: {language.sources.length}
                </div>
              </div>
              <input
                className="input"
                style={{ maxWidth: 260 }}
                placeholder="Поиск темы или уровня…"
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
                        Описание пет-проекта • каждую тему применяем для сборки этой задачи
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span className="badge badge-warning">Пет-проект</span>
                    <ArrowRight size={16} color="var(--warning)" />
                  </div>
                </button>
              )}

              {filteredTopics.map((t) => {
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
            </div>
          </div>
          )}
        </div>
      )}

      {/* Экран описания пет-проекта */}
      {language && viewingPetProject && !topic && (
        <div className="card" style={{ maxWidth: 860, borderColor: 'var(--warning-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setViewingPetProject(false)}
            >
              <ArrowLeft size={14} /> К списку тем
            </button>
            <span className="badge badge-warning">Стартовый пет-проект • {language.name}</span>
          </div>

          <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px' }}>
            {language.petProject.title}
          </h2>
          <p style={{ fontSize: 15, lineHeight: 1.65, color: 'var(--text-secondary)', margin: '0 0 18px' }}>
            {language.petProject.summary}
          </p>

          <div className="card-subtle" style={{ marginBottom: 16, background: 'var(--warning-soft)', borderColor: 'var(--warning-border)' }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--warning)', marginBottom: 8 }}>
              Что мы реализуем шаг за шагом
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
              {language.petProject.features.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>

          <div className="card-subtle" style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent)', marginBottom: 4 }}>
              Итог курса
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.55 }}>{language.petProject.outcome}</div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 8 }}>
              Структура файлов и папок пет-проекта
            </div>
            <ProjectTreeView
              language={language}
              solvedIds={solvedIds}
              onSelectTopic={(id) => openTopic(id)}
            />
          </div>

          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 8 }}>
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

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openTopic(language.topics[0].id)}
          >
            Начать с темы 1: {language.topics[0].title} <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* Шаг 3: Внутри темы — переключатель Теория / Практика */}
      {language && topic && expandedTheory && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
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
            <div className="card" style={{ maxWidth: 860 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <span className="badge badge-accent mono">
                  Этап {topicIndex + 1} / {language.topics.length}
                </span>
                <span className="badge">{language.name}</span>
                <span className="badge">{topic.level}</span>
                {solvedIds.includes(topic.id) && (
                  <span className="badge badge-success">Пройдено</span>
                )}
              </div>

              <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px' }}>{topic.title}</h2>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 16px', lineHeight: 1.55 }}>
                {expandedTheory.intro}
              </p>

              <div className="card-subtle" style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent)', marginBottom: 4 }}>
                  1. Подробное объяснение концепции
                </div>
                <p style={{ fontSize: 15, lineHeight: 1.7, margin: 0 }}>{expandedTheory.concept}</p>
              </div>

              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
                  2. Как это работает в реальной разработке
                </div>
                <p style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)', margin: 0 }}>
                  {expandedTheory.howItWorks}
                </p>
              </div>

              <div className="grid-2" style={{ gap: 10, marginBottom: 16 }}>
                <div className="card-subtle">
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
                    Подход новичка
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                    {expandedTheory.noviceVsPro.novice}
                  </div>
                </div>
                <div className="card-subtle" style={{ borderColor: 'var(--accent-border)', background: 'var(--accent-soft)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 4 }}>
                    Как пишут в продакшене
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                    {expandedTheory.noviceVsPro.pro}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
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
                }}
              >
                {topic.example}
              </pre>

              <div className="card-subtle" style={{ marginBottom: 16, borderColor: 'var(--warning-border)', background: 'var(--warning-soft)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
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
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                  {expandedTheory.checklist.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="card-subtle" style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>
                  <Layers size={14} /> Роль в пет-проекте
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {expandedTheory.capstoneConnection}
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setTopicTab('practice')}
                >
                  Перейти к практике этапа {topicIndex + 1} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {topicTab === 'practice' && (
            <div className="card" style={{ maxWidth: 880 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="badge badge-accent mono">
                    Этап {topicIndex + 1} / {language.topics.length}
                  </span>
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
                  <GitBranch size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--accent)' }} />
                  <strong>Продолжение вашего кода:</strong> в редактор подгружен рабочий файл{' '}
                  <span className="mono">{carriedFromFile}</span>. Дополните его новой логикой этапа{' '}
                  {topicIndex + 1}.
                </div>
              )}

              <div className="card-subtle" style={{ fontSize: 14.5, lineHeight: 1.6, marginBottom: 14 }}>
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
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <li>Сохраняйте рабочий код из предыдущих этапов (не ломая его структуру).</li>
                  <li>Реализуйте новую конструкцию темы «{topic.title}».</li>
                  <li>После нажатия «Проверить» файл сохранится по этому пути в схеме проекта.</li>
                </ul>
              </div>

              {/* Окошко редактора с шапочкой (название файла, куда пишем код) */}
              <div
                style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid #2a2f38',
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
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#4b5563' }} />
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
                        background: solvedIds.includes(topic.id) ? 'rgba(16,185,129,0.2)' : 'rgba(148,163,184,0.16)',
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

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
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
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 6 }}>
                    Результат SQLite ({sqlResult.rows.length} строк)
                  </div>
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }} className="mono">
                      <thead>
                        <tr style={{ background: 'var(--surface-subtle)' }}>
                          {sqlResult.columns.map((col) => (
                            <th key={col} style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid var(--border)' }}>
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sqlResult.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} style={{ padding: '7px 10px', borderBottom: rIdx === sqlResult.rows.length - 1 ? 'none' : '1px solid var(--border)' }}>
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
                      <GitBranch size={13} /> Схема проекта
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
                  <XCircle size={18} color="var(--danger)" style={{ flexShrink: 0, marginTop: 1 }} />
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
