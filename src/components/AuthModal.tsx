import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, User, X } from 'lucide-react';
import { useDialogFocus } from './useDialogFocus';
import { BrandMark } from './BrandMark';
import { loginUser, registerUser, type AuthUser } from '../services/authApi';

interface AuthModalProps {
  open: boolean;
  closing?: boolean;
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

export function AuthModal({ open, closing = false, defaultColor, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [color, setColor] = useState(defaultColor || COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [showPassword,setShowPassword]=useState(false);
  const firstField=useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  const panel = useDialogFocus(open, () => { if (!loading) onClose(); });
  useEffect(()=>{if(open)firstField.current?.focus({preventScroll:true});},[open,mode]);
  if (!open && !closing) return null;

  const strength = passwordStrength(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if(loading)return;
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


  function switchMode(next:'login'|'register') {
    if(loading||next===mode)return;
    setMode(next);setError('');setPassword('');setPassword2('');setShowPassword(false);
  }

  return (
    <div className={`auth-overlay${closing?' is-closing':''}`} inert={closing} aria-hidden={closing?true:undefined} onMouseDown={e=>{if(open&&e.target===e.currentTarget&&!loading)onClose();}}>
      <div ref={panel} tabIndex={-1} role={open?'dialog':undefined} aria-modal={open?true:undefined} aria-labelledby="spriq-auth-title" aria-describedby="spriq-auth-description" className="card auth-panel" aria-busy={loading}>
        <header className="auth-heading">
          <div className="auth-heading-main"><BrandMark size={39}/><div><div className="eyebrow">Личный аккаунт</div><h2 id="spriq-auth-title">{mode==='login'?'Вход в Spriq':'Регистрация'}</h2></div></div>
          <button type="button" className="btn btn-ghost btn-sm" aria-label="Закрыть" onClick={onClose} disabled={loading}><X size={20}/></button>
        </header>
        <p id="spriq-auth-description" className="auth-intro">{mode==='login'?'Войдите, чтобы продолжить обучение и синхронизировать прогресс.':'Сохраняйте прогресс между устройствами и публикуйте свои курсы.'}</p>
        <div className="segmented" aria-label="Режим аккаунта" style={{width:'100%',display:'grid',gridTemplateColumns:'1fr 1fr',marginBottom:18}}>
          <button type="button" aria-pressed={mode==='login'} disabled={loading} className={`segmented-btn ${mode==='login'?'active':''}`} onClick={()=>switchMode('login')} style={{justifyContent:'center'}}>Вход</button>
          <button type="button" aria-pressed={mode==='register'} disabled={loading} className={`segmented-btn ${mode==='register'?'active':''}`} onClick={()=>switchMode('register')} style={{justifyContent:'center'}}>Регистрация</button>
        </div>
        <form className="auth-form motion-enter" key={mode} onSubmit={e=>void handleSubmit(e)}>
          {mode==='login'?<div className="auth-label">
            <label htmlFor="spriq-identifier">Логин или почта</label>
            <div className="auth-input-wrap"><User size={17} aria-hidden="true"/><input ref={firstField} id="spriq-identifier" className="input" required disabled={loading} value={identifier} onChange={e=>setIdentifier(e.target.value)} placeholder="username или you@example.com" autoComplete="username"/></div>
          </div>:<>
            <div className="auth-label">
              <label htmlFor="spriq-username">Логин (3–28 символов)</label>
              <div className="auth-input-wrap"><User size={17} aria-hidden="true"/><input ref={firstField} id="spriq-username" className="input" minLength={3} maxLength={28} required disabled={loading} value={username} onChange={e=>setUsername(e.target.value)} placeholder="alex_dev" autoComplete="username"/></div>
            </div>
            <div className="auth-label">
              <label htmlFor="spriq-email">Электронная почта</label>
              <div className="auth-input-wrap"><Mail size={17} aria-hidden="true"/><input id="spriq-email" type="email" className="input" required disabled={loading} value={email} onChange={e=>setEmail(e.target.value)} placeholder="alex@example.com" autoComplete="email"/></div>
            </div>
          </>}
          <div className="auth-label">
            <label htmlFor="spriq-password">Пароль</label>
            <div className="auth-input-wrap password">
              <Lock size={17} aria-hidden="true"/>
              <input id="spriq-password" className="input" type={showPassword?'text':'password'} required minLength={mode==='register'?8:1} disabled={loading} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==='login'?'Введите пароль':'Минимум 8 символов'} autoComplete={mode==='login'?'current-password':'new-password'} aria-describedby={mode==='register'?'password-guidance':undefined}/>
              <button type="button" className="btn btn-ghost auth-password-toggle" aria-pressed={showPassword} aria-label={showPassword?'Скрыть пароль':'Показать пароль'} onClick={()=>setShowPassword(v=>!v)} disabled={loading}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button>
            </div>
            {mode==='register'&&<small id="password-guidance" style={{fontWeight:400,color:'var(--text-muted)'}}>Не меньше 8 символов. Лучше использовать уникальный длинный пароль.</small>}
          </div>
          {mode==='register'&&password.length>0&&<div className="auth-strength" aria-live="polite">
            <div className="progress-track" role="meter" aria-label="Надёжность пароля" aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength.score} style={{flex:1,height:6}}><div className="progress-fill" style={{width:`${(strength.score/4)*100}%`,background:strength.color}}/></div><span style={{fontWeight:660,color:strength.color}}>{strength.label}</span>
          </div>}
          {mode==='register'&&<>
            <div className="auth-label"><label htmlFor="spriq-password-confirm">Повторите пароль</label><input id="spriq-password-confirm" className="input" type="password" required disabled={loading} value={password2} onChange={e=>setPassword2(e.target.value)} autoComplete="new-password"/></div>
            <div className="auth-label">
              <span>Цвет аватара</span>
              <div className="auth-avatars" role="group" aria-label="Цвет аватара">{COLORS.map((value,i)=><button key={value} type="button" aria-label={['Бирюзовый','Синий','Фиолетовый','Оранжевый','Красный','Зелёный'][i]} aria-pressed={color===value} style={{background:value}} onClick={()=>setColor(value)} disabled={loading}/>)}</div>
            </div>
          </>}
          {error&&<div className="auth-error motion-enter" role="alert">{error}</div>}
          <button type="submit" className="btn btn-primary btn-lg" disabled={loading} style={{width:'100%',marginTop:3}}>
            {loading&&<Loader2 size={17} className="spin" aria-hidden="true"/>}
            {loading?'Подождите…':mode==='login'?'Войти':'Создать аккаунт'}
          </button>
        </form>
        <p className="auth-footnote">Без аккаунта тоже можно учиться: данные сохраняются локально на этом устройстве.</p>
      </div>
    </div>
  );
}
