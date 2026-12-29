import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Flag, Flame, XCircle } from 'lucide-react';
import { submitFeedback } from '../services/api';
import type { MathDifficulty, MathProblem } from '../types';

interface MathPageProps {
  isPro: boolean;
  totalSolved: number;
  totalCorrect: number;
  bestStreak: number;
  onAnswer: (correct: boolean, currentStreak: number) => void;
  onToast: (message: string) => void;
}

function buildOptions(correct: number, step: number): number[] {
  const set = new Set<number>([correct]);
  const deltas = [-step, step, -step * 2, step * 2, -2, 3, 5, -4, 6];
  for (const d of deltas) {
    if (set.size >= 4) break;
    const candidate = correct + d;
    if (candidate > 0) set.add(candidate);
  }
  return Array.from(set).sort(() => Math.random() - 0.5);
}

function generateProblem(difficulty: MathDifficulty, allowPartner: boolean): MathProblem {
  const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (allowPartner && Math.random() < 0.22) {
    const amount = (10 + Math.floor(Math.random() * 11)) * 100;
    const pct = [10, 15, 20][Math.floor(Math.random() * 3)];
    const ans = (amount * pct) / 100;
    return {
      id,
      category: 'Проценты',
      question: `Заказ в сервисе доставки «БыстроМаркет» составил ${amount} руб. По карте начисляется кэшбэк ${pct}%. Сколько рублей вернётся?`,
      correctAnswer: ans,
      options: buildOptions(ans, 25),
      explanation: `${amount} × ${pct}% = ${amount} × ${pct / 100} = ${ans} руб.`,
      isPartnerExample: true,
      partnerBrand: 'Партнёрский пример • БыстроМаркет',
      erid: 'erid: 2VtzquSpriqMath01',
    };
  }

  if (difficulty === 'basic') {
    const mode = Math.floor(Math.random() * 3);
    if (mode === 0) {
      const a = 17 + Math.floor(Math.random() * 48);
      const b = 13 + Math.floor(Math.random() * 36);
      return {
        id,
        category: 'Устный счёт',
        question: `${a} + ${b} = ?`,
        correctAnswer: a + b,
        options: buildOptions(a + b, 4),
        explanation: `${a} + ${b} = ${a + b}.`,
      };
    }
    if (mode === 1) {
      const a = 11 + Math.floor(Math.random() * 9);
      const b = 6 + Math.floor(Math.random() * 7);
      return {
        id,
        category: 'Умножение',
        question: `${a} × ${b} = ?`,
        correctAnswer: a * b,
        options: buildOptions(a * b, b),
        explanation: `${a} × ${b} = 10 × ${b} + ${a - 10} × ${b} = ${a * b}.`,
      };
    }
    const base = (4 + Math.floor(Math.random() * 9)) * 100;
    const ans = base / 10;
    return {
      id,
      category: 'Проценты',
      question: `Найдите 10% от ${base}`,
      correctAnswer: ans,
      options: buildOptions(ans, 10),
      explanation: `10% — это десятая часть: ${base} / 10 = ${ans}.`,
    };
  }

  if (difficulty === 'medium') {
    const x = 4 + Math.floor(Math.random() * 9);
    const k = 2 + Math.floor(Math.random() * 4);
    const b = 5 + Math.floor(Math.random() * 14);
    const rhs = k * x + b;
    return {
      id,
      category: 'Уравнение',
      question: `Решите уравнение: ${k}x + ${b} = ${rhs}`,
      correctAnswer: x,
      options: buildOptions(x, 1),
      explanation: `${k}x = ${rhs} − ${b} = ${rhs - b}, откуда x = ${rhs - b} / ${k} = ${x}.`,
    };
  }

  const base = 4 + Math.floor(Math.random() * 8);
  const add = 7 + Math.floor(Math.random() * 18);
  const ans = base * base - add;
  return {
    id,
    category: 'Степени',
    question: `Вычислите: ${base}² − ${add}`,
    correctAnswer: ans,
    options: buildOptions(ans, 4),
    explanation: `${base}² = ${base * base}, затем ${base * base} − ${add} = ${ans}.`,
  };
}

export function MathPage({
  isPro,
  totalSolved,
  totalCorrect,
  bestStreak,
  onAnswer,
  onToast,
}: MathPageProps) {
  const [difficulty, setDifficulty] = useState<MathDifficulty>('basic');
  const [problem, setProblem] = useState<MathProblem>(() => generateProblem('basic', !isPro));
  const [selected, setSelected] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);

  const nextProblem = useCallback(
    (diff: MathDifficulty = difficulty) => {
      setSelected(null);
      setProblem(generateProblem(diff, !isPro));
    },
    [difficulty, isPro],
  );

  const pickOption = useCallback(
    (value: number) => {
      if (selected !== null) return;
      const correct = value === problem.correctAnswer;
      const newStreak = correct ? streak + 1 : 0;
      setSelected(value);
      setStreak(newStreak);
      onAnswer(correct, newStreak);
    },
    [onAnswer, problem.correctAnswer, selected, streak],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (selected === null && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = problem.options[Number(e.key) - 1];
        if (opt !== undefined) pickOption(opt);
      } else if (selected !== null && e.key === 'Enter') {
        nextProblem();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextProblem, pickOption, problem.options, selected]);

  const accuracy = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const answered = selected !== null;
  const isCorrect = selected === problem.correctAnswer;

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Быстрая математика</h1>
          <p className="page-subtitle">
            Тренировка устного счёта, процентов и уравнений с точной проверкой ответа. Горячие
            клавиши: <span className="mono">1–4</span> и <span className="mono">Enter</span>.
          </p>
        </div>
        <span className="badge badge-warning tabular">
          <Flame size={12} /> Серия: {streak} (лучшая: {bestStreak})
        </span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div className="segmented">
          {([
            ['basic', 'Базовый'],
            ['medium', 'Средний'],
            ['advanced', 'Продвинутый'],
          ] as Array<[MathDifficulty, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`segmented-btn ${difficulty === id ? 'active' : ''}`}
              onClick={() => {
                setDifficulty(id);
                nextProblem(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="badge tabular">
          Решено: {totalSolved} • Точность: {accuracy}%
        </span>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <span className={`badge ${problem.isPartnerExample ? 'badge-info' : ''}`}>
            {problem.isPartnerExample ? problem.partnerBrand : problem.category}
          </span>
          {problem.erid && (
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              {problem.erid}
            </span>
          )}
        </div>

        <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.35, marginBottom: 20 }}>
          {problem.question}
        </div>

        <div className="grid-2">
          {problem.options.map((opt, idx) => {
            let borderColor = 'var(--border)';
            let bg = 'var(--surface)';
            if (answered) {
              if (opt === problem.correctAnswer) {
                borderColor = 'var(--success)';
                bg = 'var(--success-soft)';
              } else if (opt === selected) {
                borderColor = 'var(--danger)';
                bg = 'var(--danger-soft)';
              }
            }
            return (
              <button
                key={`${opt}_${idx}`}
                type="button"
                onClick={() => pickOption(opt)}
                disabled={answered}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '15px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: `1.5px solid ${borderColor}`,
                  background: bg,
                  fontSize: 17,
                  fontWeight: 600,
                  cursor: answered ? 'default' : 'pointer',
                  transition: 'all 0.14s ease',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {idx + 1}
                  </span>
                  <span className="tabular">{opt}</span>
                </span>
                {answered && opt === problem.correctAnswer && (
                  <CheckCircle2 size={18} color="var(--success)" />
                )}
                {answered && opt === selected && opt !== problem.correctAnswer && (
                  <XCircle size={18} color="var(--danger)" />
                )}
              </button>
            );
          })}
        </div>

        {answered && (
          <div
            style={{
              marginTop: 18,
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: isCorrect ? 'var(--success-soft)' : 'var(--danger-soft)',
              border: `1px solid ${isCorrect ? 'var(--success-border)' : 'var(--danger-border)'}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: isCorrect ? 'var(--success)' : 'var(--danger)' }}>
                {isCorrect ? 'Верно' : 'Неверно'}
              </div>
              <div style={{ fontSize: 13, marginTop: 2 }}>{problem.explanation}</div>
            </div>
            <button type="button" className="btn btn-ink btn-sm" onClick={() => nextProblem()}>
              Дальше <ArrowRight size={14} />
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => {
          void submitFeedback('math', problem.id, problem.question);
          onToast('Спасибо, сообщение об ошибке зафиксировано');
        }}
      >
        <Flag size={14} /> Сообщить об ошибке в задаче
      </button>
    </div>
  );
}
