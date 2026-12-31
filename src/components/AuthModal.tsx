import { useState } from 'react';
import { Loader2, Lock, Mail, User, X } from 'lucide-react';
import { useDialogFocus } from './useDialogFocus';
import { BrandMark } from './BrandMark';
import { loginUser, registerUser, type AuthUser } from '../services/authApi';

interface AuthModalProps {
  open: boolean;
  defaultColor: string;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

const COLORS = ['#0f766e', '#0284c7', '#7c3aed', '#ea580c', '#e11d48', '#16a34a'];

function passwordStrength(pwd: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[A-ZА-ЯЁ]/.test(pwd) && /[a-zа-яё]/.test(pwd)) score += 1;
  if (/\d/.test(pwd)) score += 1;
  if (/[^A-Za-zА-Яа-яЁё0-9]/.test(pwd) || pwd.length >= 12) score += 1;
  if (score <= 1) return { score, label: 'Слабый', color: 'var(--danger)' };
  if (score <= 2) return { score, label: 'Средний', color: 'var(--warning)' };
  if (score === 3) return { score, label: 'Хороший', color: '#0284c7' };
  return { score, label: 'Надёжный', color: 'var(--success)' };
}

export function AuthModal({ open, defaultColor, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [color, setColor] = useState(defaultColor || COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const panel = useDialogFocus(open, () => { if (!loading) onClose(); });
  if (!open) return null;

  const strength = passwordStrength(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (password !== password2) {
        setError('Пароли не совпадают.');
        return;
      }
      if (password.length < 8) {
        setError('Пароль должен содержать минимум 8 символов.');
        return;
      }
    }

    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await loginUser(identifier, password)
          : await registerUser(username, email, password, color);
      onSuccess(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка аутентификации.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Вход и регистрация"
      onClick={loading ? undefined : onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 120,
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 430, padding: 24, boxShadow: 'var(--shadow-md)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandMark size={28} />
            <strong style={{ fontSize: 18 }}>
              {mode === 'login' ? 'Вход в Spriq' : 'Регистрация'}
            </strong>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={loading} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        <div className="segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', marginBottom: 16 }}>
          <button
            type="button"
            className={`segmented-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Вход
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mode === 'login' ? (
            <label style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Логин или почта
              <div style={{ position: 'relative', marginTop: 4 }}>
                <User size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 34 }}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username или you@example.com"
                  autoComplete="username"
                />
              </div>
            </label>
          ) : (
            <>
              <label style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Логин (3–28 символов)
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <User size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 34 }}
                    required
                    minLength={3}
                    maxLength={28}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="alex_dev"
                    autoComplete="username"
                  />
                </div>
              </label>

              <label style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Электронная почта
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <Mail size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 34 }}
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com"
                    autoComplete="email"
                  />
                </div>
              </label>
            </>
          )}

          <label style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Пароль
            <div style={{ position: 'relative', marginTop: 4 }}>
              <Lock size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="input"
                style={{ paddingLeft: 34 }}
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Введите пароль' : 'Минимум 8 символов'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </div>
          </label>

          {mode === 'register' && password.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
              <div className="progress-track" style={{ flex: 1, height: 5 }}>
                <div
                  className="progress-fill"
                  style={{ width: `${(strength.score / 4) * 100}%`, background: strength.color }}
                />
              </div>
              <span style={{ color: strength.color, fontWeight: 600 }}>{strength.label}</span>
            </div>
          )}

          {mode === 'register' && (
            <>
              <label style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Повторите пароль
                <input
                  className="input"
                  style={{ marginTop: 4 }}
                  type="password"
                  required
                  value={password2}
                  onChange={(e) => setPassword2(e.target.value)}
                  autoComplete="new-password"
                />
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>Цвет аватара:</span>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: c,
                      border: color === c ? '3px solid var(--text)' : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {error && (
            <div role="alert"
              style={{
                padding: '9px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--danger-soft)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger)',
                fontSize: 12.5,
              }}
            >
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg" disabled={loading} style={{ width: '100%', marginTop: 4 }}>
            {loading && <Loader2 size={15} className="spin" />}
            {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>

          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
            Аккаунт синхронизирует учебную статистику. Без входа можно заниматься в локальном режиме. Для входа нужен работающий сервер Spriq.
          </p>
        </form>
      </div>
    </div>
  );
}
