import { useState } from 'react';
import { BookOpen, Check, Copy, Loader2, ShieldAlert, Sparkles } from 'lucide-react';
import { PHILOSOPHY_PROMPTS } from '../data/philosophyPrompts';
import { analyzePhilosophyReflection } from '../services/api';
import type { PhilosophyAnalysis, PhilosophyEntry } from '../types';

interface PhilosophyPageProps {
  entries: PhilosophyEntry[];
  onSaveEntry: (entry: PhilosophyEntry) => void;
  onToast: (message: string) => void;
}

export function PhilosophyPage({ entries, onSaveEntry, onToast }: PhilosophyPageProps) {
  const [promptIndex, setPromptIndex] = useState(0);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<PhilosophyAnalysis | null>(null);
  const [copied, setCopied] = useState(false);

  const prompt = PHILOSOPHY_PROMPTS[promptIndex];
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  async function handleAnalyze() {
    if (text.trim().length < 20) {
      onToast('Напишите хотя бы 2–3 коротких предложения для разбора.');
      return;
    }
    setLoading(true);
    const result = await analyzePhilosophyReflection(prompt.question, text);
    setAnalysis(result);
    setLoading(false);
    if (result.safe) {
      onSaveEntry({
        id: `ph_${Date.now()}`,
        date: new Date().toLocaleDateString('ru-RU'),
        promptTitle: prompt.theme,
        text: text.trim(),
        school: result.school,
        depthScore: result.depthScore,
      });
    }
  }

  async function copyShareCard() {
    if (!analysis) return;
    const summary = `Spriq • Философия дня\nТема: ${prompt.theme}\nБлизкая традиция: ${analysis.school} (${analysis.thinkers})\nИндекс аргументации: ${analysis.depthScore}/100`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      onToast('Карточка размышлений скопирована');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Не удалось скопировать');
    }
  }

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Философия дня</h1>
          <p className="page-subtitle">
            Спокойное пространство для размышлений и проверки аргументов. В этом разделе реклама
            принципиально отключена.
          </p>
        </div>
        <span className="badge badge-success">
          <BookOpen size={12} /> Без рекламы
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {PHILOSOPHY_PROMPTS.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            className={`btn btn-sm ${idx === promptIndex ? 'btn-ink' : 'btn-secondary'}`}
            onClick={() => {
              setPromptIndex(idx);
              setAnalysis(null);
            }}
          >
            {p.period}: {p.theme}
          </button>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <span className="badge badge-accent">{prompt.period}</span>
          <span className="badge">{prompt.theme}</span>
        </div>
        <h2 style={{ fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em', margin: '0 0 8px', lineHeight: 1.35 }}>
          {prompt.question}
        </h2>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 18px', lineHeight: 1.55 }}>
          {prompt.context}
        </p>

        <textarea
          className="textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          style={{ minHeight: 160 }}
          placeholder="Запишите свои рассуждения. Постарайтесь привести личный пример или контраргумент…"
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Слов: {wordCount}
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleAnalyze}
            disabled={loading}
          >
            {loading ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            Разобрать мысль
          </button>
        </div>
      </div>

      {analysis && (
        <div
          className="card"
          style={{
            marginBottom: 20,
            borderColor: analysis.safe ? 'var(--accent-border)' : 'var(--danger-border)',
            background: analysis.safe ? 'var(--accent-soft)' : 'var(--danger-soft)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                {!analysis.safe && <ShieldAlert size={16} color="var(--danger)" />}
                <span style={{ fontSize: 17, fontWeight: 700 }}>{analysis.school}</span>
              </div>
              {analysis.thinkers && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Близкие авторы: {analysis.thinkers}
                </div>
              )}
            </div>
            {analysis.safe && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge badge-accent tabular">
                  Глубина: {analysis.depthScore}/100
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={copyShareCard}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Скопировано' : 'Поделиться'}
                </button>
              </div>
            )}
          </div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{analysis.comment}</p>
        </div>
      )}

      {entries.length > 0 && (
        <div>
          <h3 className="section-title">Сохранённые размышления</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {entries.slice(0, 5).map((entry) => (
              <div key={entry.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="badge">{entry.date}</span>
                    <span className="badge badge-accent">{entry.school}</span>
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {entry.depthScore}/100
                  </span>
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {entry.text}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
