import { useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Megaphone,
  Printer,
  RotateCcw,
  ShieldCheck,
  Upload,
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
    label: 'Бизнес-план и архитектура Spriq',
    text: `Проект Spriq — кроссплатформенная веб-платформа интеллектуальных спринтов и подготовки к защите учебных и рабочих проектов на базе открытых моделей Hugging Face Transformers.
Целевая аудитория первого этапа — 260 000 активных пользователей в месяц (MAU) к третьему году работы и выручка 60 млн рублей в год.
Архитектура разделена на адаптивный фронтенд React + Vite и Python API FastAPI с ленивой загрузкой открытых моделей (SmolLM2, RuBERT-tiny-toxicity).
Для соблюдения 152-ФЗ загруженные файлы обрабатываются в оперативной памяти и удаляются сразу после извлечения текста.
Главные риски проекта: галлюцинации ИИ в расчётах, перерасход вычислительных ресурсов при пиковом трафике и негатив аудитории к рекламе. Риски компенсируются валидацией ответов кодом, лимитом бесплатного тарифа до 2 разборов в неделю и отключением рекламы в чувствительных разделах.`,
  },
  {
    name: 'ml_pipeline.py',
    label: 'Пример Python ML-пайплайна',
    text: `Модуль обучения классификатора оттока пользователей использует sklearn Pipeline, StandardScaler и LogisticRegression с регуляризацией C=0.5.
Данные делятся на train и validation в пропорции 80/20 с сохранением стратификации классов (stratify=y).
Целевая метрика качества — ROC-AUC не ниже 0.86 и Recall >= 0.78 для минимизации пропущенных клиентов в зоне риска.
Основное ограничение модели: сильный дисбаланс классов (доля оттока 12%) и чувствительность к пропускам в признаках активности за последние 14 дней.`,
  },
];

const STRICTNESS_OPTIONS: Array<{
  id: DefenseStrictness;
  title: string;
  desc: string;
}> = [
  {
    id: 'calm',
    title: 'Спокойный',
    desc: 'Доброжелательная проверка базового понимания работы',
  },
  {
    id: 'strict',
    title: 'Строгий рецензент',
    desc: 'Фокус на слабых местах, альтернативах и проверке цифр',
  },
  {
    id: 'diploma',
    title: 'Комиссия ГЭК',
    desc: 'Формат защиты диплома: актуальность, методика, риски',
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
  const [strictness, setStrictness] = useState<DefenseStrictness>('strict');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<DefenseResult | null>(null);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [filterHard, setFilterHard] = useState(false);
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

    setAnalyzing(true);
    setResult(null);
    setRevealedIds(new Set());
    setFilterHard(false);

    const res = await generateDefenseQuestions(docName, text, strictness, 5);
    setResult(res);
    setAnalyzing(false);
    onCompleteDefense(res);
  }

  function toggleReveal(id: string) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function buildMarkdown(): string {
    if (!result) return '';
    const lines = [
      `# Шпаргалка «Спринт-защита»: ${docName}`,
      `Движок: ${result.model}`,
      '',
    ];
    result.questions.forEach((q, idx) => {
      lines.push(`## ${idx + 1}. ${q.question}`);
      lines.push(`*Источник:* ${q.sourceLocation}`);
      lines.push('');
      lines.push(`**Эталонный ответ:** ${q.referenceAnswer}`);
      lines.push('');
    });
    return lines.join('\n');
  }

  async function handleCopyMarkdown() {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      onToast('Шпаргалка скопирована в Markdown');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Не удалось скопировать текст');
    }
  }

  function handleDownloadMarkdown() {
    if (!data.isPro) {
      onToast('Экспорт шпаргалки доступен на тарифе Spriq Pro');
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
  const visibleQuestions = result
    ? filterHard
      ? result.questions.filter((q) => hardSet.has(q.id))
      : result.questions
    : [];

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">Спринт-защита</h1>
          <p className="page-subtitle">
            Загрузите отчёт, курсовую, код или вставьте текст. Модель выделит уязвимые места и
            подготовит колоду вопросов со скрытыми эталонными ответами.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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

      {/* Режим загрузки и настройки */}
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
              style={{ minHeight: 210 }}
              placeholder="Вставьте тезисы, фрагмент отчёта или код проекта…"
            />
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '8px 0 0' }}>
              Поддерживаются TXT, MD, код прямо в браузере; PDF и DOCX — при запущенном Python
              backend. Файлы не сохраняются на диск (152-ФЗ).
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <h2 className="section-title">2. Характер проверяющего</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {STRICTNESS_OPTIONS.map((opt) => {
                  const active = strictness === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStrictness(opt.id)}
                      style={{
                        textAlign: 'left',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        background: active ? 'var(--accent-soft)' : 'var(--surface)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>
                        {opt.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: '100%', marginTop: 18 }}
                onClick={handleGenerate}
                disabled={!canStart}
              >
                Сгенерировать вопросы к защите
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
                    Переключить на Spriq Pro в Профиле
                  </button>
                </div>
              )}
            </div>

            <div className="card-subtle" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                <Cpu size={14} /> Открытые модели Transformers
              </div>
              Модуль не использует Qwen API: при запущенном Python-сервере подключаются открытые
              веса <span className="mono">HuggingFaceTB/SmolLM2-1.7B-Instruct</span> (или любая
              другая модель из <span className="mono">backend/.env</span>). Без сервера работает
              встроенный NLP-экстрактор.
            </div>
          </div>
        </div>
      )}

      {/* Экран ожидания */}
      {analyzing && (
        <div className="card" style={{ maxWidth: 620, margin: '24px auto', textAlign: 'center', padding: '40px 24px' }}>
          <Loader2 size={32} color="var(--accent)" className="spin" style={{ margin: '0 auto 16px' }} />
          <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Анализируем «{docName}»…</h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            Выделяем ключевые тезисы, числовые показатели и формируем эталонные ответы.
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
                Без искусственных задержек. На тарифе Spriq Pro этот блок полностью отключён.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Колода карточек */}
      {result && !analyzing && (
        <div>
          <div
            className="card no-print"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 16,
              padding: '14px 18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="badge badge-accent">{docName}</span>
              <span className="badge mono">{result.engine}</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${!filterHard ? 'active' : ''}`}
                  onClick={() => setFilterHard(false)}
                >
                  Все ({result.questions.length})
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${filterHard ? 'active' : ''}`}
                  onClick={() => setFilterHard(true)}
                >
                  Сложные ({result.questions.filter((q) => hardSet.has(q.id)).length})
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyMarkdown}>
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
          </div>

          <div style={{ marginBottom: 12 }}>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${
                    result.questions.length > 0
                      ? Math.round((revealedIds.size / result.questions.length) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
              Разобрано карточек: {revealedIds.size} из {result.questions.length}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {visibleQuestions.map((q, idx) => {
              const revealed = revealedIds.has(q.id);
              const isHard = hardSet.has(q.id);
              return (
                <article key={q.id} className="card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge mono">#{idx + 1}</span>
                      <span className="badge badge-info">{q.category}</span>
                      <span className="badge">{q.sourceLocation}</span>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm no-print ${isHard ? 'btn-ink' : 'btn-ghost'}`}
                      onClick={() => onToggleHard(q)}
                      aria-label="Отметить сложным"
                    >
                      <Bookmark size={14} fill={isHard ? 'currentColor' : 'none'} />
                      {isHard ? 'На повторе' : 'Сложный'}
                    </button>
                  </div>

                  <h3 style={{ fontSize: 16, fontWeight: 600, margin: '0 0 14px', lineHeight: 1.45 }}>
                    {q.question}
                  </h3>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm no-print"
                    onClick={() => toggleReveal(q.id)}
                  >
                    {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                    {revealed ? 'Скрыть ответ' : 'Показать эталонный ответ'}
                  </button>

                  {revealed && (
                    <div
                      style={{
                        marginTop: 12,
                        padding: '14px 16px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--success-soft)',
                        border: '1px solid var(--success-border)',
                        fontSize: 14,
                        lineHeight: 1.55,
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--success)', marginBottom: 4 }}>
                        Эталонный ответ
                      </div>
                      {q.referenceAnswer}
                    </div>
                  )}
                </article>
              );
            })}

            {visibleQuestions.length === 0 && (
              <div className="card" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                Пока нет отмеченных сложных вопросов в этой колоде.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
