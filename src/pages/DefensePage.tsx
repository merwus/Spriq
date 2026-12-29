import { useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  FileText,
  Loader2,
  Megaphone,
  Printer,
  RotateCcw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { generateDefenseQuestions, uploadDefenseDocument } from '../services/api';
import type {
  AppDataState,
  DefenseQuestion,
  DefenseResult,
  DefenseStrictness,
} from '../types';

interface DefensePageProps {
  data: AppDataState;
  onCompleteDefense: (result: DefenseResult) => void;
  onToggleHard: (question: DefenseQuestion) => void;
  onToast: (message: string) => void;
  onOpenPro: () => void;
}

const SAMPLES: Array<{ name: string; label: string; text: string }> = [
  {
    name: 'Архитектура_Spriq.md',
    label: 'Архитектура Spriq',
    text: `1. Цель и аудитория
Проект Spriq — кроссплатформенная веб-платформа интеллектуальных спринтов и подготовки к защите учебных и рабочих проектов на базе открытых моделей Hugging Face Transformers.
Целевая аудитория первого этапа — 260 000 активных пользователей в месяц (MAU) к третьему году работы и выручка 60 млн рублей в год.

2. Техническая архитектура
Архитектура разделена на адаптивный фронтенд React + Vite и Python API FastAPI с ленивой загрузкой открытых моделей (SmolLM2, RuBERT-tiny-toxicity).
Для соблюдения 152-ФЗ загруженные файлы обрабатываются в оперативной памяти и удаляются сразу после извлечения текста.

3. Риски и устойчивость
Главные риски проекта: галлюцинации ИИ в расчётах, перерасход вычислительных ресурсов при пиковом трафике и негатив аудитории к рекламе. Риски компенсируются валидацией ответов кодом, лимитом бесплатного тарифа до 2 разборов в неделю и отключением рекламы в чувствительных разделах.`,
  },
  {
    name: 'ml_pipeline.py',
    label: 'Python ML-пайплайн',
    text: `1. Подготовка данных и обучение
Модуль обучения классификатора оттока пользователей использует sklearn Pipeline, StandardScaler и LogisticRegression с регуляризацией C=0.5.
Данные делятся на train и validation в пропорции 80/20 с сохранением стратификации классов (stratify=y).

2. Метрики качества и ограничения
Целевая метрика качества — ROC-AUC не ниже 0.86 и Recall >= 0.78 для минимизации пропущенных клиентов в зоне риска.
Основное ограничение модели: сильный дисбаланс классов (доля оттока 12%) и чувствительность к пропускам в признаках активности за последние 14 дней.`,
  },
];

const MODE_OPTIONS: Array<{
  id: DefenseStrictness;
  title: string;
  desc: string;
}> = [
  {
    id: 'standard',
    title: 'Стандарт',
    desc: 'Структурное объяснение разделов и уверенная проверка базового понимания работы.',
  },
  {
    id: 'commission',
    title: 'Комиссия',
    desc: 'Жёсткий формат защиты: фокус на обоснованиях, метриках, альтернативах и рисках.',
  },
  {
    id: 'custom',
    title: 'Свой вариант',
    desc: 'Вы сами указываете, к какому формату защиты или собеседования готовитесь.',
  },
];

export function DefensePage({
  data,
  onCompleteDefense,
  onToggleHard,
  onToast,
  onOpenPro,
}: DefensePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docName, setDocName] = useState(SAMPLES[0].name);
  const [text, setText] = useState(SAMPLES[0].text);
  const [mode, setMode] = useState<DefenseStrictness>('standard');
  const [customPrompt, setCustomPrompt] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<DefenseResult | null>(null);

  // Правый переключатель/бегунок: Объяснение <-> Защита
  const [viewMode, setViewMode] = useState<'explanation' | 'defense'>('explanation');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [checkedAll, setCheckedAll] = useState(false);
  const [copied, setCopied] = useState(false);

  const canStart = data.isPro || data.weeklyDefenseUsed < data.weeklyDefenseLimit;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const parsed = await uploadDefenseDocument(file);
      setDocName(parsed.documentName);
      setText(parsed.text);
      onToast(`Загружен «${parsed.documentName}» (${parsed.charCount} симв.)`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Ошибка загрузки файла');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleGenerate() {
    if (!canStart) {
      onToast('Лимит бесплатного тарифа исчерпан (2/2 на неделе).');
      return;
    }
    if (text.trim().length < 25) {
      onToast('Добавьте хотя бы несколько предложений текста работы или кода.');
      return;
    }
    if (mode === 'custom' && customPrompt.trim().length < 5) {
      onToast('Опишите, какой вид подготовки вам нужен в поле «Свой вариант».');
      return;
    }

    setAnalyzing(true);
    setResult(null);
    setSelectedAnswers({});
    setCheckedAll(false);
    setViewMode('explanation');

    const res = await generateDefenseQuestions(docName, text, mode, customPrompt.trim());
    setResult(res);
    setAnalyzing(false);
    onCompleteDefense(res);
  }

  function buildMarkdown(): string {
    if (!result) return '';
    const lines = [
      `# Спринт-защита: ${docName}`,
      `Режим: ${mode === 'standard' ? 'Стандарт' : mode === 'commission' ? 'Комиссия' : `Свой вариант (${result.customPrompt ?? ''})`}`,
      '',
      '## Объяснение работы по разделам',
    ];
    result.explanationSections.forEach((sec, i) => {
      lines.push(`### ${i + 1}. ${sec.title}`);
      lines.push(sec.summary);
      lines.push('');
    });
    lines.push('## Вопросы для защиты');
    result.quizSections.forEach((sec) => {
      lines.push(`### ${sec.sectionTitle}`);
      sec.questions.forEach((q, qi) => {
        lines.push(`${qi + 1}. **${q.question}**`);
        lines.push(`   Ответ: ${q.options[q.correctIndex]} — ${q.explanation}`);
      });
      lines.push('');
    });
    return lines.join('\n');
  }

  async function handleCopyMarkdown() {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      onToast('Конспект скопирован в Markdown');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Не удалось скопировать текст');
    }
  }

  function handleDownloadMarkdown() {
    if (!data.isPro) {
      onToast('Экспорт .md доступен на тарифе Spriq Pro');
      return;
    }
    const blob = new Blob([buildMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spriq-defense-${docName.replace(/\.[^.]+$/, '')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const hardSet = new Set(data.hardQuestions.map((q) => q.id));
  const totalMcq = result
    ? result.quizSections.reduce((s, sec) => s + sec.questions.length, 0)
    : 0;
  const correctMcq = result
    ? result.quizSections.reduce(
        (s, sec) =>
          s +
          sec.questions.filter((q) => selectedAnswers[q.id] === q.correctIndex).length,
        0,
      )
    : 0;

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Спринт-защита</h1>
          <p className="page-subtitle">
            Загрузите отчёт, курсовую или код. ИИ разберёт каждый раздел и подготовит два режима:
            ясное «Объяснение» выполненной работы и тест-тренажёр «Защита» с вопросами по разделам.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={`badge ${canStart ? 'badge-accent' : 'badge-warning'}`}>
            <ShieldCheck size={12} />
            {data.isPro
              ? 'Безлимит • Pro'
              : `Free: ${data.weeklyDefenseUsed}/${data.weeklyDefenseLimit} на неделе`}
          </span>
          {result && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setResult(null)}
            >
              <RotateCcw size={14} /> Новый разбор
            </button>
          )}
        </div>
      </div>

      {/* Ввод работы и выбор режима */}
      {!analyzing && !result && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
              <h2 className="section-title" style={{ margin: 0 }}>
                1. Материал работы
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                Загрузить файл
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.py,.js,.ts,.tsx,.sql,.json,.csv,.pdf,.docx"
                onChange={handleFileChange}
                hidden
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {SAMPLES.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className={`btn btn-sm ${docName === s.name ? 'btn-ink' : 'btn-secondary'}`}
                  onClick={() => {
                    setDocName(s.name);
                    setText(s.text);
                  }}
                >
                  <FileText size={13} /> {s.label}
                </button>
              ))}
            </div>

            <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Название документа
            </label>
            <input
              className="input"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              style={{ marginBottom: 12 }}
              placeholder="Например: Диплом_2026.pdf"
            />

            <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Текст отчёта, разделов или исходный код ({text.length} симв.)
            </label>
            <textarea
              className="textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              style={{ minHeight: 230 }}
              placeholder="Вставьте тезисы, разделы отчёта или код проекта…"
            />
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '8px 0 0' }}>
              TXT, MD и код читаются прямо в браузере; PDF и DOCX — через Python backend. Файлы не
              сохраняются на диск (152-ФЗ).
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <h2 className="section-title">2. Формат принятия работы</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {MODE_OPTIONS.map((opt) => {
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMode(opt.id)}
                      style={{
                        textAlign: 'left',
                        padding: '13px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        background: active ? 'var(--accent-soft)' : 'var(--surface)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--text)' }}>
                        {opt.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {mode === 'custom' && (
                <div style={{ marginTop: 12 }}>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Уточните, какой вид подготовки вам нужен
                  </label>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 82 }}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="Например: Техническое интервью backend-разработчика, фокус на отказоустойчивость и цифры..."
                  />
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: '100%', marginTop: 18 }}
                onClick={() => void handleGenerate()}
                disabled={!canStart}
              >
                Разобрать работу
              </button>

              {!canStart && (
                <div className="card-subtle" style={{ marginTop: 12, fontSize: 13 }}>
                  Бесплатный лимит недели (2 разбора) исчерпан.{' '}
                  <button
                    type="button"
                    onClick={onOpenPro}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--accent)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Переключить на Spriq Pro
                  </button>
                </div>
              )}
            </div>

            <div className="card-subtle" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                <Cpu size={14} /> Открытые модели Transformers
              </div>
              Используются открытые модели Hugging Face Transformers (без Qwen API) с автоматическим
              разделением отчёта на смысловые разделы и генерацией вопросов с вариантами ответа.
            </div>
          </div>
        </div>
      )}

      {/* Экран ожидания */}
      {analyzing && (
        <div className="card" style={{ maxWidth: 620, margin: '24px auto', textAlign: 'center', padding: '40px 24px' }}>
          <Loader2 size={32} color="var(--accent)" className="spin" style={{ margin: '0 auto 16px' }} />
          <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Разбираем «{docName}»…</h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            Определяем разделы работы, готовим понятное объяснение и вопросы с вариантами ответа.
          </p>

          {!data.isPro && (
            <div className="ad-slot" style={{ marginTop: 28, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
                  <Megaphone size={13} /> Рекламный блок ожидания (Free)
                </span>
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  erid: 2VtzquSpriqDemo01
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>
                Здесь показывается карточка РСЯ во время естественной генерации
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                На тарифе Spriq Pro этот блок полностью отключён.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Результат обработки: справа переключатель/бегунок «Объяснение» <-> «Защита» */}
      {result && !analyzing && (
        <div>
          <div
            className="card no-print"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 14,
              flexWrap: 'wrap',
              marginBottom: 16,
              padding: '14px 18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-accent">{docName}</span>
              <span className="badge">
                {result.mode === 'standard'
                  ? 'Стандарт'
                  : result.mode === 'commission'
                    ? 'Комиссия'
                    : 'Свой вариант'}
              </span>
              <span className="badge mono">{result.explanationSections.length} разд.</span>
              <span className="badge mono">{totalMcq} вопр.</span>
            </div>

            {/* Переключатель/бегунок справа: Объяснение <-> Защита */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div
                className="defense-slider"
                role="tablist"
                aria-label="Режим просмотра результата"
              >
                <span
                  className="defense-slider-thumb"
                  style={{
                    transform:
                      viewMode === 'defense' ? 'translateX(100%)' : 'translateX(0%)',
                  }}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'explanation'}
                  className={`defense-slider-btn ${viewMode === 'explanation' ? 'active' : ''}`}
                  onClick={() => setViewMode('explanation')}
                >
                  <BookOpen size={14} /> Объяснение
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'defense'}
                  className={`defense-slider-btn ${viewMode === 'defense' ? 'active' : ''}`}
                  onClick={() => setViewMode('defense')}
                >
                  <ShieldCheck size={14} /> Защита
                </button>
              </div>
            </div>
          </div>

          <div className="no-print" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginBottom: 14, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleCopyMarkdown()}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Скопировано' : 'Копировать MD'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadMarkdown}>
              <Download size={14} /> {data.isPro ? 'Скачать .md' : '.md (Pro)'}
            </button>
            <button type="button" className="btn btn-ink btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Печать / PDF
            </button>
          </div>

          {/* Режим: ОБЪЯСНЕНИЕ */}
          {viewMode === 'explanation' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-subtle" style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Ниже — структурированное объяснение того, что было сделано в работе «{docName}».
                Когда будете готовы проверить себя, переключите бегунок справа на{' '}
                <strong style={{ color: 'var(--text)' }}>«Защита»</strong>.
              </div>

              {result.explanationSections.map((sec, idx) => (
                <article key={sec.id} className="card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span className="badge badge-accent mono">Раздел {idx + 1}</span>
                    <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{sec.title}</h3>
                  </div>
                  <p style={{ fontSize: 14.5, lineHeight: 1.72, margin: '0 0 10px' }}>
                    {sec.summary}
                  </p>
                  {sec.keyPoints.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
                      {sec.keyPoints.map((pt, pIdx) => (
                        <li key={pIdx}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}

          {/* Режим: ЗАЩИТА (несколько вопросов с вариантами ответа на каждый раздел) */}
          {viewMode === 'defense' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {checkedAll && (
                <div
                  className="card"
                  style={{
                    borderColor: correctMcq === totalMcq ? 'var(--success-border)' : 'var(--accent-border)',
                    background: correctMcq === totalMcq ? 'var(--success-soft)' : 'var(--accent-soft)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <strong style={{ fontSize: 15 }}>
                    Результат защиты: {correctMcq} из {totalMcq} правильных ответов (
                    {totalMcq > 0 ? Math.round((correctMcq / totalMcq) * 100) : 0}%)
                  </strong>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSelectedAnswers({});
                      setCheckedAll(false);
                    }}
                  >
                    Пройти заново
                  </button>
                </div>
              )}

              {result.quizSections.map((sec, sIdx) => (
                <section key={sec.sectionId} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge badge-accent mono">Раздел {sIdx + 1}</span>
                      <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{sec.sectionTitle}</h3>
                    </div>
                    <span className="badge mono">{sec.questions.length} вопр.</span>
                  </div>

                  {sec.questions.map((q, qIdx) => {
                    const picked = selectedAnswers[q.id];
                    const bookmarkObj: DefenseQuestion = {
                      id: q.id,
                      question: q.question,
                      referenceAnswer: q.explanation,
                      sourceLocation: sec.sectionTitle,
                      category: 'Защита',
                      documentName: docName,
                    };
                    const isHard = hardSet.has(q.id);

                    return (
                      <div key={q.id} style={{ paddingBottom: qIdx < sec.questions.length - 1 ? 14 : 0, borderBottom: qIdx < sec.questions.length - 1 ? '1px dashed var(--border)' : 'none' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                          <div style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.45 }}>
                            {sIdx + 1}.{qIdx + 1}. {q.question}
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm no-print ${isHard ? 'btn-ink' : 'btn-ghost'}`}
                            onClick={() => onToggleHard(bookmarkObj)}
                          >
                            <Bookmark size={13} fill={isHard ? 'currentColor' : 'none'} />
                            {isHard ? 'На повторе' : 'Сложный'}
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {q.options.map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isRight = optIdx === q.correctIndex;
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() => {
                                  setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                                  setCheckedAll(false);
                                }}
                                style={{
                                  textAlign: 'left',
                                  padding: '10px 12px',
                                  borderRadius: 'var(--radius-sm)',
                                  fontSize: 13.5,
                                  cursor: 'pointer',
                                  border: `1.5px solid ${
                                    checkedAll
                                      ? isRight
                                        ? 'var(--success)'
                                        : isPicked
                                          ? 'var(--danger)'
                                          : 'var(--border)'
                                      : isPicked
                                        ? 'var(--accent)'
                                        : 'var(--border)'
                                  }`,
                                  background: checkedAll
                                    ? isRight
                                      ? 'var(--success-soft)'
                                      : isPicked
                                        ? 'var(--danger-soft)'
                                        : 'var(--surface)'
                                    : isPicked
                                      ? 'var(--accent-soft)'
                                      : 'var(--surface)',
                                }}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>

                        {checkedAll && (
                          <div style={{ marginTop: 8, fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'flex-start', color: picked === q.correctIndex ? 'var(--success)' : 'var(--danger)' }}>
                            {picked === q.correctIndex ? <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} /> : <XCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />}
                            <span>{q.explanation}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              ))}

              <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => setCheckedAll(true)}
                >
                  Проверить ответы защиты
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
