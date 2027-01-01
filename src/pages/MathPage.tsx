import '../learningTools.css';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Calculator,
  CheckCircle2,
  Coins,
  Flag,
  Flame,
  Gamepad2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { GamesPage } from './GamesPage';
import { LogicSection } from '../components/LogicSection';
import { SprikiCourse } from '../components/SprikiCourse';
import { SprikiMathDemo } from '../components/SectionAmbientDemos';
import { BLITZ_BANK, FINANCE_BANK } from '../data/sprikiBanks';
import { submitFeedback } from '../services/api';
import type { MathDifficulty, MathProblem } from '../types';

interface MathPageProps {
  isPro: boolean;
  totalSolved: number;
  totalCorrect: number;
  bestStreak: number;
  gamesWon: number;
  gamesPlayed: number;
  onGameEnd: (won: boolean) => void;
  onAnswer: (correct: boolean, currentStreak: number) => void;
  onToast: (message: string) => void;
  resetSignal?: number;
  learnerScope?: string;
}

type SprikiSection = 'math' | 'logic' | 'finance' | 'blitz' | 'games';

const SPRIKI_SECTION_KEY = 'spriq_spriki_section_v1';

const sectionKey=(scope:string)=>scope==='guest'?SPRIKI_SECTION_KEY:'spriq_spriki_section_v2:'+encodeURIComponent(scope);
function loadSprikiSection(scope:string): SprikiSection | null {
  try {
    const raw = window.localStorage.getItem(sectionKey(scope));
    if (raw === 'math' || raw === 'logic' || raw === 'finance' || raw === 'blitz' || raw === 'games') {
      return raw;
    }
  } catch {
    // ignore
  }
  return null;
}



function buildOptions(correct: number, step: number): number[] {
  const set = new Set<number>([correct]);
  const deltas = [-step, step, -step * 2, step * 2, -2, 3, 5, -4, 6, 1, -1];
  for (const d of deltas) {
    if (set.size >= 4) break;
    const candidate = Number((correct + d).toFixed(2));
    if (candidate !== correct && candidate >= -50) set.add(candidate);
  }
  const options = Array.from(set);
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

function generateMathProblem(difficulty: MathDifficulty, allowPartner: boolean): MathProblem {
  const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (allowPartner && Math.random() < 0.16 && difficulty !== 'university') {
    const amount = (10 + Math.floor(Math.random() * 11)) * 100;
    const pct = [10, 15, 20][Math.floor(Math.random() * 3)];
    const ans = (amount * pct) / 100;
    return {
      id,
      category: 'Практический пример: кэшбэк',
      question: `Заказ в условном магазине составил ${amount} руб. По карте действует кэшбэк ${pct}%. Сколько рублей вернётся?`,
      correctAnswer: ans,
      options: buildOptions(ans, 25),
      explanation: `${amount} × ${pct / 100} = ${ans} руб.`,
      isPartnerExample: false,
    };
  }

  // Уровень 1: Начальная школа
  if (difficulty === 'elementary') {
    const mode = Math.floor(Math.random() * 3);
    if (mode === 0) {
      const a = 5 + Math.floor(Math.random() * 40);
      const b = 4 + Math.floor(Math.random() * 30);
      return {
        id,
        category: 'Сложение',
        question: `${a} + ${b} = ?`,
        correctAnswer: a + b,
        options: buildOptions(a + b, 3),
        explanation: `${a} + ${b} = ${a + b}.`,
      };
    }
    if (mode === 1) {
      const b = 5 + Math.floor(Math.random() * 25);
      const ans = 4 + Math.floor(Math.random() * 35);
      const a = b + ans;
      return {
        id,
        category: 'Вычитание',
        question: `${a} − ${b} = ?`,
        correctAnswer: ans,
        options: buildOptions(ans, 4),
        explanation: `${a} − ${b} = ${ans}.`,
      };
    }
    const d = 2 + Math.floor(Math.random() * 8);
    const ans = 3 + Math.floor(Math.random() * 10);
    return {
      id,
      category: 'Деление',
      question: `${d * ans} : ${d} = ?`,
      correctAnswer: ans,
      options: buildOptions(ans, 2),
      explanation: `${d} × ${ans} = ${d * ans}, значит результат равен ${ans}.`,
    };
  }

  // Уровень 2: Умножение и степени
  if (difficulty === 'powers') {
    const mode = Math.floor(Math.random() * 3);
    if (mode === 0) {
      const a = 11 + Math.floor(Math.random() * 14);
      const b = 6 + Math.floor(Math.random() * 9);
      return {
        id,
        category: 'Умножение',
        question: `${a} × ${b} = ?`,
        correctAnswer: a * b,
        options: buildOptions(a * b, b),
        explanation: `${a} × ${b} = 10·${b} + ${a - 10}·${b} = ${a * b}.`,
      };
    }
    if (mode === 1) {
      const base = 3 + Math.floor(Math.random() * 10);
      return {
        id,
        category: 'Квадраты',
        question: `Вычислите: ${base}²`,
        correctAnswer: base * base,
        options: buildOptions(base * base, base),
        explanation: `${base}² = ${base} × ${base} = ${base * base}.`,
      };
    }
    const exp = 3 + Math.floor(Math.random() * 7);
    const ans = 2 ** exp;
    return {
      id,
      category: 'Степени двойки',
      question: `Чему равно 2^${exp}?`,
      correctAnswer: ans,
      options: buildOptions(ans, Math.max(4, Math.floor(ans / 4))),
      explanation: `Последовательное удвоение ${exp} раз даёт ${ans}.`,
    };
  }

  // Уровень 3: Старшая школа (логарифмы, пределы, производные, дискриминант)
  if (difficulty === 'highschool') {
    const mode = Math.floor(Math.random() * 4);
    if (mode === 0) {
      const exp = 2 + Math.floor(Math.random() * 5);
      const base = Math.random() < 0.6 ? 2 : 3;
      const val = base ** (base === 3 ? Math.min(exp, 4) : exp);
      const ans = base === 3 ? Math.min(exp, 4) : exp;
      return {
        id,
        category: 'Логарифмы',
        question: `Найдите значение: log_${base}(${val})`,
        correctAnswer: ans,
        options: buildOptions(ans, 1),
        explanation: `Так как ${base}^${ans} = ${val}, то log_${base}(${val}) = ${ans}.`,
      };
    }
    if (mode === 1) {
      const a = 2 + Math.floor(Math.random() * 5);
      const c = 1 + Math.floor(Math.random() * 6);
      const x = 1 + Math.floor(Math.random() * 4);
      const ans = a * x + c;
      return {
        id,
        category: 'Производная',
        question: `f(x) = ${(a / 2).toFixed(1).replace('.0', '')}x² + ${c}x − 5. Найдите f'(${x})`,
        correctAnswer: ans,
        options: buildOptions(ans, 2),
        explanation: `f'(x) = ${a}x + ${c}. При x = ${x}: ${a}·${x} + ${c} = ${ans}.`,
      };
    }
    if (mode === 2) {
      const k = 2 + Math.floor(Math.random() * 7);
      const b = 1 + Math.floor(Math.random() * 5);
      return {
        id,
        category: 'Предел дроби',
        question: `Вычислите lim (x → ∞) (${k}x² + ${b}x) / (x² + 1)`,
        correctAnswer: k,
        options: buildOptions(k, 1),
        explanation: `Степени числителя и знаменателя равны (2), поэтому предел равен отношению старших коэффициентов: ${k}/1 = ${k}.`,
      };
    }
    const r = 2 + Math.floor(Math.random() * 5);
    const ans = r * r;
    return {
      id,
      category: 'Уравнения и корни',
      question: `Если √x = ${r}, чему равен x?`,
      correctAnswer: ans,
      options: buildOptions(ans, r),
      explanation: `Возводим обе части в квадрат: x = ${r}² = ${ans}.`,
    };
  }

  // Уровень 4: Университет (10 разновидностей математического анализа, линейной алгебры, дифференциальных уравнений, рядов и ТФКП)
  const uniKind = Math.floor(Math.random() * 10);
  if (uniKind === 0) {
    const k = 2 + Math.floor(Math.random() * 7);
    return {
      id,
      category: 'Правило Лопиталя',
      question: `Вычислите lim (x → 0) sin(${k}x) / x`,
      correctAnswer: k,
      options: buildOptions(k, 1),
      explanation: `Неопределённость 0/0. По правилу Лопиталя: lim (${k}·cos(${k}x)) / 1 = ${k}.`,
    };
  }
  if (uniKind === 1) {
    const k = 2 + Math.floor(Math.random() * 6);
    return {
      id,
      category: 'Правило Лопиталя (exp)',
      question: `Вычислите lim (x → 0) (e^(${k}x) − 1) / x`,
      correctAnswer: k,
      options: buildOptions(k, 1),
      explanation: `Неопределённость 0/0. Производная числителя: ${k}·e^(${k}x), знаменателя: 1. При x → 0 ответ: ${k}.`,
    };
  }
  if (uniKind === 2) {
    const k = 2 + Math.floor(Math.random() * 5);
    const ans = k * k;
    return {
      id,
      category: 'Правило Лопиталя (0/0, 2-й порядок)',
      question: `Вычислите lim (x → 0) 2·(1 − cos(${k}x)) / x²`,
      correctAnswer: ans,
      options: buildOptions(ans, k),
      explanation: `Дважды применяя Лопиталя (или эквивалентность 1 − cos(${k}x) ~ ${k * k}x²/2): 2·(${k * k}/2) = ${ans}.`,
    };
  }
  if (uniKind === 3) {
    const k = 1 + Math.floor(Math.random() * 5);
    return {
      id,
      category: '2-й замечательный предел',
      question: `Если lim (x → ∞) (1 + ${k}/x)^x = e^α, найдите α`,
      correctAnswer: k,
      options: buildOptions(k, 1),
      explanation: `По второму замечательному пределу (1 + k/x)^x → e^k, значит α = ${k}.`,
    };
  }
  if (uniKind === 4) {
    const k = 2 + Math.floor(Math.random() * 5);
    const b = 2 + Math.floor(Math.random() * 3);
    const ans = k * b * b;
    return {
      id,
      category: 'Определённый интеграл',
      question: `Вычислите ∫₀^${b} ${2 * k}x dx`,
      correctAnswer: ans,
      options: buildOptions(ans, k),
      explanation: `Первообразная: ${k}x². По формуле Ньютона–Лейбница: ${k}·${b}² − 0 = ${ans}.`,
    };
  }
  if (uniKind === 5) {
    const a = 1 + Math.floor(Math.random() * 5);
    const d = 2 + Math.floor(Math.random() * 5);
    const b = 1 + Math.floor(Math.random() * 4);
    const c = 1 + Math.floor(Math.random() * 3);
    const det = a * d - b * c;
    return {
      id,
      category: 'Линейная алгебра (det)',
      question: `Найдите определитель матрицы [[${a}, ${b}], [${c}, ${d}]]`,
      correctAnswer: det,
      options: buildOptions(det, 2),
      explanation: `det(A) = ${a}·${d} − ${b}·${c} = ${a * d} − ${b * c} = ${det}.`,
    };
  }
  if (uniKind === 6) {
    const a1 = 1 + Math.floor(Math.random() * 4);
    const a2 = 2 + Math.floor(Math.random() * 4);
    const b1 = 2 + Math.floor(Math.random() * 4);
    const b2 = 1 + Math.floor(Math.random() * 3);
    const dot = a1 * b1 + a2 * b2;
    return {
      id,
      category: 'Скалярное произведение',
      question: `Найдите скалярное произведение векторов a = (${a1}, ${a2}) и b = (${b1}, ${b2})`,
      correctAnswer: dot,
      options: buildOptions(dot, 3),
      explanation: `a · b = ${a1}·${b1} + ${a2}·${b2} = ${a1 * b1} + ${a2 * b2} = ${dot}.`,
    };
  }
  if (uniKind === 7) {
    const k = 2 + Math.floor(Math.random() * 5);
    const x = 1 + Math.floor(Math.random() * 3);
    const y = 2 + Math.floor(Math.random() * 3);
    const ans = 2 * k * x * y;
    return {
      id,
      category: 'Частная производная',
      question: `f(x, y) = ${k}x²y. Найдите ∂f/∂x в точке (${x}, ${y})`,
      correctAnswer: ans,
      options: buildOptions(ans, 4),
      explanation: `∂f/∂x = ${2 * k}xy. В точке (${x}, ${y}): ${2 * k}·${x}·${y} = ${ans}.`,
    };
  }
  if (uniKind === 8) {
    const a = 2 + Math.floor(Math.random() * 6);
    const ans = a * 2;
    return {
      id,
      category: 'Геометрический ряд',
      question: `Найдите сумму сходящегося ряда ∑ (n=0..∞) ${a} · (1/2)^n`,
      correctAnswer: ans,
      options: buildOptions(ans, 2),
      explanation: `S = a₁ / (1 − q) = ${a} / (1 − 0.5) = ${ans}.`,
    };
  }
  const triples: Array<[number, number, number]> = [
    [3, 4, 5],
    [6, 8, 10],
    [5, 12, 13],
    [8, 15, 17],
  ];
  const [re, im, mod] = triples[Math.floor(Math.random() * triples.length)];
  return {
    id,
    category: 'Комплексные числа',
    question: `Найдите модуль комплексного числа |${re} + ${im}i|`,
    correctAnswer: mod,
    options: buildOptions(mod, 2),
    explanation: `|z| = √(${re}² + ${im}²) = √${re * re + im * im} = ${mod}.`,
  };
}



const DIFFICULTY_META: Array<{ id: MathDifficulty; label: string; desc: string }> = [
  { id: 'elementary', label: '1. Начальная школа', desc: 'Сложение, вычитание, деление' },
  { id: 'powers', label: '2. Умножение и степени', desc: 'Умножение, квадраты, 2ⁿ' },
  { id: 'highschool', label: '3. Старшая школа', desc: 'Логарифмы, пределы, производные' },
  { id: 'university', label: '4. Университет', desc: 'Лопиталь, интегралы, det, ряды (10 типов)' },
];

export function MathPage({
  isPro,
  totalSolved,
  totalCorrect,
  bestStreak,
  gamesWon,
  gamesPlayed,
  onGameEnd,
  onAnswer,
  onToast,
  resetSignal = 0,
  learnerScope = 'guest',
}: MathPageProps) {
  const [section, setSection] = useState<SprikiSection | null>(() => loadSprikiSection(learnerScope));
  const [courseOpen, setCourseOpen] = useState(false);

  useEffect(() => {
    try {
      if (section === null) window.localStorage.removeItem(sectionKey(learnerScope));
      else window.localStorage.setItem(sectionKey(learnerScope), section);
    } catch {
      // ignore
    }
    if (!section) {
      document.documentElement.setAttribute('data-no-scroll', '1');
    } else {
      document.documentElement.removeAttribute('data-no-scroll');
    }
    return () => {
      document.documentElement.removeAttribute('data-no-scroll');
    };
  }, [section,learnerScope]);
  const [difficulty, setDifficulty] = useState<MathDifficulty | null>(null);
  const [problem, setProblem] = useState<MathProblem>(() =>
    generateMathProblem('elementary', !isPro),
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [textIdx, setTextIdx] = useState(0);
  const [textSelected, setTextSelected] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [reporting,setReporting]=useState(false),[reportedId,setReportedId]=useState<string|null>(null);

  useEffect(() => {
    if (!resetSignal) return;
    setSection(null);
    setCourseOpen(false);
    setDifficulty(null);
    setSelected(null);
    setTextSelected(null);
    try {
      window.localStorage.removeItem(sectionKey(learnerScope));
    } catch {
      // ignore
    }
  }, [resetSignal,learnerScope]);

  const nextMath = useCallback(
    (diff: MathDifficulty = difficulty ?? 'elementary') => {
      setSelected(null);
      setProblem(generateMathProblem(diff, !isPro));
    },
    [difficulty, isPro],
  );

  const pickMath = useCallback(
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
      if (courseOpen || section !== 'math' || !difficulty || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLElement && e.target.isContentEditable)) return;
      if (selected === null && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = problem.options[Number(e.key) - 1];
        if (opt !== undefined) { e.preventDefault(); pickMath(opt); }
      } else if (selected !== null && e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        nextMath();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextMath, pickMath, problem.options, section, selected, difficulty, courseOpen]);

  const textBank = section === 'finance' ? FINANCE_BANK : BLITZ_BANK;
  const currentText = textBank[textIdx % textBank.length];

  const accuracy = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const answered = selected !== null;
  const isCorrect = selected === problem.correctAnswer;

  if (section && courseOpen) return <div className="tools-page spriki-learning-page" style={{ maxWidth: 900, margin: '0 auto' }}><SprikiCourse learnerScope={learnerScope} area={section} onBack={()=>setCourseOpen(false)} onResult={(ok)=>{const next=ok?streak+1:0;setStreak(next);onAnswer(ok,next);}} /></div>;

  return (
    <div className="tools-page spriki-page" style={{ maxWidth: 780 }}>
      <div className="page-header" style={{ marginBottom: 10 }}>
        <div>
          <span className="tools-eyebrow">Тренировка мышления</span>
          <h1 className="page-title">Сприки</h1>
          <p className="page-subtitle" style={{ fontSize: 13.5, marginTop: 4 }}>
            Учебные курсы и интеллектуальные тренировки: математика от начальной школы до университета, логика, финансовая и общая грамотность, стратегии мини-игр.
          </p>
        </div>
        <span className="badge badge-warning tabular">
          <Flame size={12} /> Серия: {streak} (лучшая: {bestStreak})
        </span>
      </div>

      {/* По умолчанию показываем только выбор подраздела */}
      {!section && (
        <>
        <SprikiMathDemo />
        <div className="grid-2 tools-entry-grid spriki-entry-grid" style={{ gap: 12 }}>
          <button type="button" className="card card-interactive tools-entry-card" style={{ padding: '14px 16px' }} onClick={() => { setSection('math'); setDifficulty(null); }}>
            <div className="icon-box icon-box-accent" style={{ marginBottom: 8, width: 34, height: 34 }}><Calculator size={18} /></div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 3 }}>Математика</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>4 уровня сложности: от начальной школы до правила Лопиталя и линейной алгебры.</div>
          </button>
          <button type="button" className="card card-interactive tools-entry-card" style={{ padding: '14px 16px' }} onClick={() => setSection('logic')}>
            <div className="icon-box icon-box-accent" style={{ marginBottom: 8, width: 34, height: 34 }}><Brain size={18} /></div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 3 }}>Логика</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>10 видов задач: Судоку, спички, рыцари и лжецы, силлогизмы и др.</div>
          </button>
          <button type="button" className="card card-interactive tools-entry-card" style={{ padding: '14px 16px' }} onClick={() => { setSection('finance'); setTextIdx(0); setTextSelected(null); }}>
            <div className="icon-box icon-box-accent" style={{ marginBottom: 8, width: 34, height: 34 }}><Coins size={18} /></div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 3 }}>Финансы</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Сложный процент, скидки, кэшбэк и оценка выгоды.</div>
          </button>
          <button type="button" className="card card-interactive tools-entry-card" style={{ padding: '14px 16px' }} onClick={() => { setSection('blitz'); setTextIdx(0); setTextSelected(null); }}>
            <div className="icon-box icon-box-accent" style={{ marginBottom: 8, width: 34, height: 34 }}><Sparkles size={18} /></div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 3 }}>Блиц</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Короткие вопросы по информатике и общей эрудиции.</div>
          </button>
          <button type="button" className="card card-interactive tools-entry-card" style={{ padding: '14px 16px' }} onClick={() => setSection('games')}>
            <div className="icon-box icon-box-accent" style={{ marginBottom: 8, width: 34, height: 34 }}><Gamepad2 size={18} /></div>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 3 }}>Мини-игры</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>Шахматы с реальными правилами и морской бой против бота.</div>
          </button>
        </div>
        </>
      )}

      {/* Кнопка возврата к списку разделов Сприков */}
      {section && (
        <div style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSection(null);
              setCourseOpen(false);
              setDifficulty(null);
            }}
          >
            <ArrowLeft size={14} /> Все разделы
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={()=>{setCourseOpen(true);window.scrollTo({top:0,behavior:'instant'});}}><Sparkles size={14}/> Учебный курс · теория и практика</button>
        </div>
      )}

      {/* Подраздел: Математика (4 уровня сложности) */}
      {section === 'math' && !difficulty && (
        <div className="grid-2 tools-panel-enter">
          {DIFFICULTY_META.map((d) => (
            <button
              key={d.id}
              type="button"
              className="card card-interactive tools-entry-card"
              onClick={() => {
                setDifficulty(d.id);
                nextMath(d.id);
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{d.label}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{d.desc}</div>
            </button>
          ))}
        </div>
      )}

      {section === 'math' && difficulty && (
        <>
          <div className="grid-4" style={{ gap: 8, marginBottom: 16 }}>
            {DIFFICULTY_META.map((d) => {
              const active = difficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDifficulty(d.id);
                    nextMath(d.id);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    background: active ? 'var(--accent-soft)' : 'var(--surface)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
                    {d.label}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {d.desc}
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Клавиши: 1–4 для ответа, Enter — дальше
            </span>
            <span className="badge tabular">
              Решено: {totalSolved} • Точность: {accuracy}%
            </span>
          </div>

          <div key={problem.id} className="card tools-panel-enter" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <span className={`badge ${problem.isPartnerExample ? 'badge-info' : 'badge-accent'}`}>
                {problem.isPartnerExample ? problem.partnerBrand : problem.category}
              </span>
              {problem.erid && (
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {problem.erid}
                </span>
              )}
            </div>

            <div className="mono" style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.4, marginBottom: 20 }}>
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
                    className="tools-answer-motion"
                    data-answer-state={answered?(opt===selected?(isCorrect?'correct':'incorrect'):(opt===problem.correctAnswer?'reference':'idle')):'idle'}
                    aria-pressed={opt===selected}
                    onClick={() => pickMath(opt)}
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
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </span>
                      <span className="tabular">{opt}</span>
                    </span>
                    {answered && opt === problem.correctAnswer && (
                      <CheckCircle2 className="tools-answer-icon" size={18} color="var(--success)" />
                    )}
                    {answered && opt === selected && opt !== problem.correctAnswer && (
                      <XCircle className="tools-answer-icon" size={18} color="var(--danger)" />
                    )}
                  </button>
                );
              })}
            </div>

            {answered && (
              <div className="tools-feedback" data-feedback={isCorrect?'correct':'incorrect'}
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
                  <div style={{ fontSize: 13.5, marginTop: 2 }}>{problem.explanation}</div>
                </div>
                <button type="button" className="btn btn-ink btn-sm" onClick={() => nextMath()}>
                  Дальше <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={reporting||reportedId===problem.id}
            onClick={async () => {
              if(reporting||reportedId===problem.id)return;
              const id=problem.id;setReporting(true);
              try{
                if(await submitFeedback('spriki_math',id,problem.question)){setReportedId(id);onToast('Спасибо, сообщение об ошибке сохранено');}
                else onToast('Не удалось отправить сообщение об ошибке. Попробуйте позже.');
              }finally{setReporting(false);}
            }}
          >
            <Flag size={14} /> {reporting?'Отправка…':reportedId===problem.id?'Сообщение отправлено':'Сообщить об ошибке в задаче'}
          </button>
        </>
      )}

      {/* Подраздел: Логика (10 видов заданий + Судоку + спички, 3 уровня) */}
      {section === 'logic' && (
        <LogicSection
          onResult={(ok) => {
            const nextStreak = ok ? streak + 1 : 0;
            setStreak(nextStreak);
            onAnswer(ok, nextStreak);
          }}
        />
      )}

      {/* Подраздел: Мини-игры */}
      {section === 'games' && (
        <GamesPage
          learnerScope={learnerScope}
          gamesWon={gamesWon}
          gamesPlayed={gamesPlayed}
          onGameEnd={onGameEnd}
        />
      )}

      {/* Подразделы: Финансы / Блиц */}
      {section !== null && section !== 'math' && section !== 'logic' && section !== 'games' && currentText && (
        <div key={currentText.id} className="card tools-panel-enter">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <span className={`badge ${currentText.isPartnerExample ? 'badge-info' : 'badge-accent'}`}>
              {currentText.isPartnerExample ? currentText.partnerBrand : currentText.category}
            </span>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {(textIdx % textBank.length) + 1} / {textBank.length}
            </span>
          </div>

          <h2 style={{ fontSize: 19, fontWeight: 600, margin: '0 0 18px', lineHeight: 1.45 }}>
            {currentText.question}
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {currentText.options.map((opt, idx) => {
              const done = textSelected !== null;
              let borderColor = 'var(--border)';
              let bg = 'var(--surface)';
              if (done) {
                if (idx === currentText.correctIndex) {
                  borderColor = 'var(--success)';
                  bg = 'var(--success-soft)';
                } else if (idx === textSelected) {
                  borderColor = 'var(--danger)';
                  bg = 'var(--danger-soft)';
                }
              }
              return (
                <button
                  key={`${currentText.id}_${idx}`}
                  type="button"
                  className="tools-answer-motion"
                  data-answer-state={done?(idx===textSelected?(idx===currentText.correctIndex?'correct':'incorrect'):(idx===currentText.correctIndex?'reference':'idle')):'idle'}
                  aria-pressed={idx===textSelected}
                  disabled={done}
                  onClick={() => {
                    const ok = idx === currentText.correctIndex;
                    setTextSelected(idx);
                    const nextStreak = ok ? streak + 1 : 0;
                    setStreak(nextStreak);
                    onAnswer(ok, nextStreak);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                    padding: '13px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: `1.5px solid ${borderColor}`,
                    background: bg,
                    fontSize: 15,
                    cursor: done ? 'default' : 'pointer',
                  }}
                >
                  <span>{opt}</span>
                  {done && idx === currentText.correctIndex && <CheckCircle2 className="tools-answer-icon" size={18} color="var(--success)" />}
                  {done && idx === textSelected && idx !== currentText.correctIndex && <XCircle className="tools-answer-icon" size={18} color="var(--danger)" />}
                </button>
              );
            })}
          </div>

          {textSelected !== null && (
            <div className="tools-feedback" data-feedback={textSelected===currentText.correctIndex?'correct':'incorrect'}
              style={{
                marginTop: 16,
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: textSelected === currentText.correctIndex ? 'var(--success-soft)' : 'var(--danger-soft)',
                border: `1px solid ${textSelected === currentText.correctIndex ? 'var(--success-border)' : 'var(--danger-border)'}`,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                {textSelected === currentText.correctIndex ? 'Верно' : 'Неверно'}
              </div>
              <div style={{ fontSize: 13.5, marginBottom: 12 }}>{currentText.explanation}</div>
              <button
                type="button"
                className="btn btn-ink btn-sm"
                onClick={() => {
                  setTextSelected(null);
                  setTextIdx((i) => (i + 1) % textBank.length);
                }}
              >
                Дальше <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
