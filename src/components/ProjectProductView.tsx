import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Globe,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { ProgLanguage } from '../data/programmingCurriculum';
import { getLanguageFiles } from '../services/projectFilesStore';

interface ProjectProductViewProps {
  language: ProgLanguage;
  solvedIds: string[];
  onOpenLearning: () => void;
  onOpenTopicPractice: (topicId: string) => void;
}

const APP_URLS: Record<string, string> = {
  python: 'habit-tracker.local / terminal',
  sql: 'https://analytics.spriq.local/dashboard',
  typescript: 'https://todo.spriq.local/app',
  go: 'https://health.spriq.local/status',
  rust: 'https://notes.spriq.local/analyzer',
  cpp: 'https://leaderboard.spriq.local/ranks',
  java: 'https://edu.spriq.local/students',
};

export function ProjectProductView({
  language,
  solvedIds,
  onOpenLearning,
}: ProjectProductViewProps) {
  const filesMap = useMemo(
    () => getLanguageFiles(language.id),
    [language.id, solvedIds],
  );

  const lastCompletedIndex = useMemo(() => {
    let last = -1;
    language.topics.forEach((t, idx) => {
      if (solvedIds.includes(t.id) || Boolean(filesMap[t.id])) {
        last = idx;
      }
    });
    return last;
  }, [language.topics, solvedIds, filesMap]);

  // Python / TypeScript: Habits & Todos
  const [items, setItems] = useState<Array<{ id: number; text: string; done: boolean }>>([
    { id: 1, text: 'Разобрать базовый синтаксис', done: true },
    { id: 2, text: 'Написать первый рабочий модуль', done: false },
    { id: 3, text: 'Проверить крайние случаи', done: false },
  ]);
  const [newItem, setNewItem] = useState('');
  const [todoFilter, setTodoFilter] = useState<'all' | 'active' | 'done'>('all');

  // SQL: Module filter
  const [sqlModule, setSqlModule] = useState<'all' | 'math' | 'sql' | 'ege'>('all');

  // Go: URLs
  const [urls, setUrls] = useState<Array<{ url: string; ms: number; ok: boolean }>>([
    { url: 'https://fipi.ru', ms: 42, ok: true },
    { url: 'https://kompege.ru', ms: 68, ok: true },
    { url: 'https://docs.python.org', ms: 55, ok: true },
  ]);
  const [newUrl, setNewUrl] = useState('');

  // Rust: Text analyzer
  const [textInput, setTextInput] = useState(
    'Быстрый анализатор заметок на Rust читает текст, считает слова и находит частые термины. Rust гарантирует безопасность памяти.',
  );

  // C++: Leaderboard
  const [players, setPlayers] = useState<Array<{ name: string; score: number }>>([
    { name: 'alice', score: 960 },
    { name: 'bob', score: 890 },
    { name: 'charlie', score: 810 },
  ]);
  const [newPlayer, setNewPlayer] = useState('');
  const [newScore, setNewScore] = useState('920');

  // Java: Students
  const [students, setStudents] = useState<Array<{ name: string; age: number; course: string }>>([
    { name: 'Алексей', age: 20, course: 'Java 17+' },
    { name: 'Мария', age: 19, course: 'Spring Boot' },
  ]);
  const [newStudent, setNewStudent] = useState('');

  const sqlRows = [
    { id: 1, user_id: 101, module: 'math', score: 85 },
    { id: 2, user_id: 101, module: 'sql', score: 92 },
    { id: 3, user_id: 101, module: 'ege', score: 74 },
    { id: 4, user_id: 102, module: 'sql', score: 60 },
    { id: 5, user_id: 102, module: 'math', score: 82 },
    { id: 6, user_id: 103, module: 'sql', score: 95 },
    { id: 7, user_id: 103, module: 'ege', score: 91 },
  ];
  const filteredSqlRows = sqlModule === 'all' ? sqlRows : sqlRows.filter((r) => r.module === sqlModule);

  const visibleItems = items.filter((it) => {
    if (todoFilter === 'active') return !it.done;
    if (todoFilter === 'done') return it.done;
    return true;
  });

  // Rust text stats
  const tokens = textInput
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  const freqMap = new Map<string, number>();
  for (const w of tokens) freqMap.set(w, (freqMap.get(w) ?? 0) + 1);
  const topWords = Array.from(freqMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  if (lastCompletedIndex < 0) {
    return (
      <div
        className="card"
        style={{
          padding: 0,
          overflow: 'hidden',
          border: '1px solid var(--border-strong)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            background: 'var(--surface-subtle)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <span style={{ display: 'inline-flex', gap: 5 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }} />
          </span>
          <div
            className="mono"
            style={{
              flex: 1,
              fontSize: 12,
              padding: '4px 10px',
              borderRadius: 6,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            {APP_URLS[language.id] ?? 'localhost:3000'}
          </div>
        </div>
        <div style={{ padding: '48px 24px', textAlign: 'center' }}>
          <p style={{ fontSize: 15, color: 'var(--text-secondary)', margin: '0 0 16px' }}>
            Здесь появится рабочее приложение «{language.petProject.title}», как только вы выполните
            первый этап в разделе «Обучение».
          </p>
          <button type="button" className="btn btn-primary" onClick={onOpenLearning}>
            Открыть Обучение <ArrowRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="card"
      style={{
        padding: 0,
        overflow: 'hidden',
        border: '1px solid var(--border-strong)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {/* Шапка окна браузера / приложения */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 14px',
          background: 'var(--surface-subtle)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <span style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }} />
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }} />
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }} />
        </span>
        <div
          className="mono"
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            padding: '4px 10px',
            borderRadius: 6,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            color: 'var(--text-secondary)',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          }}
        >
          <Globe size={12} />
          {APP_URLS[language.id] ?? 'localhost:3000'}
        </div>
        <span className="badge badge-success mono">live • v0.{lastCompletedIndex + 1}</span>
      </div>

      {/* Тело самого приложения */}
      <div style={{ padding: 24, minHeight: 340, background: 'var(--surface)' }}>
        {/* Python — Трекер привычек */}
        {language.id === 'python' && (
          <div style={{ maxWidth: 560, margin: '0 auto' }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 14px' }}>
              Трекер привычек и учёбы
            </h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="input"
                placeholder="Новая привычка или цель…"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newItem.trim()) {
                    setItems((prev) => [...prev, { id: Date.now(), text: newItem.trim(), done: false }]);
                    setNewItem('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!newItem.trim()) return;
                  setItems((prev) => [...prev, { id: Date.now(), text: newItem.trim(), done: false }]);
                  setNewItem('');
                }}
              >
                <Plus size={15} /> Добавить
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {items.map((it) => (
                <div key={it.id} className="card-subtle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))
                    }
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      fontSize: 14,
                      textDecoration: it.done ? 'line-through' : 'none',
                      color: it.done ? 'var(--text-muted)' : 'var(--text)',
                    }}
                  >
                    <CheckCircle2 size={18} color={it.done ? 'var(--success)' : 'var(--border-strong)'} />
                    {it.text}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SQL — Дашборд аналитики */}
        {language.id === 'sql' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ fontSize: 19, fontWeight: 700, margin: 0 }}>
                Аналитика попыток студентов
              </h2>
              <div className="segmented">
                {(['all', 'math', 'sql', 'ege'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`segmented-btn ${sqlModule === m ? 'active' : ''}`}
                    onClick={() => setSqlModule(m)}
                  >
                    {m === 'all' ? 'Все' : m.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }} className="mono">
                <thead>
                  <tr style={{ background: 'var(--surface-subtle)' }}>
                    <th style={{ textAlign: 'left', padding: '10px 12px' }}>id</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px' }}>user_id</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px' }}>module</th>
                    <th style={{ textAlign: 'left', padding: '10px 12px' }}>score</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSqlRows.map((r) => (
                    <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '9px 12px' }}>{r.id}</td>
                      <td style={{ padding: '9px 12px' }}>{r.user_id}</td>
                      <td style={{ padding: '9px 12px' }}><span className="badge">{r.module}</span></td>
                      <td style={{ padding: '9px 12px', fontWeight: 700 }}>{r.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TypeScript — Todo Web App */}
        {language.id === 'typescript' && (
          <div style={{ maxWidth: 560, margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Todo App</h2>
              <div className="segmented">
                {(['all', 'active', 'done'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`segmented-btn ${todoFilter === f ? 'active' : ''}`}
                    onClick={() => setTodoFilter(f)}
                  >
                    {f === 'all' ? 'Все' : f === 'active' ? 'Активные' : 'Готовые'}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="input"
                placeholder="Добавить задачу…"
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!newItem.trim()) return;
                  setItems((prev) => [...prev, { id: Date.now(), text: newItem.trim(), done: false }]);
                  setNewItem('');
                }}
              >
                <Plus size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {visibleItems.map((it) => (
                <div key={it.id} className="card-subtle" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={it.done}
                    onChange={() =>
                      setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))
                    }
                  />
                  <span style={{ textDecoration: it.done ? 'line-through' : 'none', flex: 1 }}>
                    {it.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Go — URL Health Checker */}
        {language.id === 'go' && (
          <div style={{ maxWidth: 620, margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ fontSize: 19, fontWeight: 700, margin: 0 }}>URL Health Checker</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setUrls((prev) =>
                    prev.map((u) => ({ ...u, ms: 25 + Math.floor(Math.random() * 90) })),
                  )
                }
              >
                <RefreshCw size={13} /> Проверить все
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="input mono"
                placeholder="https://example.com"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!newUrl.trim()) return;
                  setUrls((prev) => [...prev, { url: newUrl.trim(), ms: 51, ok: true }]);
                  setNewUrl('');
                }}
              >
                Добавить
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {urls.map((u, idx) => (
                <div key={`${u.url}_${idx}`} className="card-subtle mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span>{u.url}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'var(--text-muted)' }}>{u.ms} ms</span>
                    <span className="badge badge-success">200 OK</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Rust — Анализатор текста */}
        {language.id === 'rust' && (
          <div>
            <h2 style={{ fontSize: 19, fontWeight: 700, margin: '0 0 12px' }}>
              Анализатор заметок
            </h2>
            <textarea
              className="textarea"
              style={{ minHeight: 110, marginBottom: 14 }}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span className="badge badge-accent">Слов: {tokens.length}</span>
              <span className="badge">Уникальных: {freqMap.size}</span>
              <span className="badge">Символов: {textInput.length}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {topWords.map(([word, count]) => (
                <span key={word} className="badge mono">
                  {word}: {count}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* C++ — Лидерборд */}
        {language.id === 'cpp' && (
          <div style={{ maxWidth: 560, margin: '0 auto' }}>
            <h2 style={{ fontSize: 19, fontWeight: 700, margin: '0 0 14px' }}>Лидерборд игроков</h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="input"
                placeholder="Ник игрока"
                value={newPlayer}
                onChange={(e) => setNewPlayer(e.target.value)}
              />
              <input
                className="input mono"
                style={{ maxWidth: 110 }}
                type="number"
                value={newScore}
                onChange={(e) => setNewScore(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!newPlayer.trim()) return;
                  setPlayers((prev) => [
                    ...prev,
                    { name: newPlayer.trim(), score: Number(newScore) || 0 },
                  ]);
                  setNewPlayer('');
                }}
              >
                Добавить
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sortedPlayers.map((p, i) => (
                <div key={`${p.name}_${i}`} className="card-subtle mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>#{i + 1} {p.name}</span>
                  <span className="badge badge-accent">{p.score} pts</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Java — Реестр студентов */}
        {language.id === 'java' && (
          <div style={{ maxWidth: 580, margin: '0 auto' }}>
            <h2 style={{ fontSize: 19, fontWeight: 700, margin: '0 0 14px' }}>
              Реестр студентов и курсов
            </h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="input"
                placeholder="Имя студента"
                value={newStudent}
                onChange={(e) => setNewStudent(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!newStudent.trim()) return;
                  setStudents((prev) => [
                    ...prev,
                    { name: newStudent.trim(), age: 19, course: 'Java 17+' },
                  ]);
                  setNewStudent('');
                }}
              >
                Записать
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {students.map((st, i) => (
                <div key={`${st.name}_${i}`} className="card-subtle" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{st.name} ({st.age})</strong>
                  <span className="badge badge-info">{st.course}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
