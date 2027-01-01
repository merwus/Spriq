import {PrivateStudyControls} from '../components/PrivateStudyControls';
import type {PrivateStudySession} from '../services/privateStudySync';
import '../learningTools.css';
import { PortfolioPanel } from '../features/portfolio/PortfolioPanel';
import { useRef, useState } from 'react';
import {
  BookmarkX,
  CalendarClock,
  Cpu,
  Download,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Upload,
} from 'lucide-react';
import { ALL_CS_LESSONS } from '../data/cs/csHubCatalog';
import { TOTAL_PROG_TOPICS } from '../data/programmingCurriculum';
import { setMotionPreference, useMotionPreference, type MotionPreference } from '../services/motionPreference';
import type { SyncStatus } from '../services/progressSync';
import type { AuthUser } from '../services/authApi';
import { clearAllSpriqStorage, downloadFullBackup, restoreFullBackup } from '../services/backup';
import { daysUntilDefense, formatNextReview, isDueForReview } from '../services/srs';
import type { AppDataState, BackendHealth, ReviewQuality } from '../types';

interface ProfilePageProps {
  studySession?:PrivateStudySession|null;
  data: AppDataState;
  authUser: AuthUser | null;
  syncStatus: SyncStatus;
  onRetrySync: () => void;
  onResolveSync: (useRemote: boolean) => void;
  backendHealth: BackendHealth | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onUpdateIdentity: (username: string, avatarColor: string) => Promise<void>;
  onTogglePro: () => void;
  onToggleTheme: () => void;
  onSetDefenseDate: (date: string | null) => void;
  onReviewHardQuestion: (id: string, quality: ReviewQuality) => void;
  onRemoveHardQuestion: (id: string) => void;
  onResetProgress: () => void;
  onToast: (message: string) => void;
}

const AVATAR_COLORS = ['#0f766e', '#0284c7', '#7c3aed', '#ea580c', '#e11d48', '#16a34a'];

export function ProfilePage({
  data,
  authUser,
  syncStatus, studySession,
  onRetrySync,
  onResolveSync,
  backendHealth,
  onOpenAuth,
  onLogout,
  onUpdateIdentity,
  onTogglePro,
  onToggleTheme,
  onSetDefenseDate,
  onReviewHardQuestion,
  onRemoveHardQuestion,
  onResetProgress,
  onToast,
}: ProfilePageProps) {
  const [identityDraft,setIdentityDraft]=useState<{username:string;avatarColor:string}|null>(null);
  const [savingIdentity,setSavingIdentity]=useState(false);
  const identityLock=useRef(false);
  const [identityMessage,setIdentityMessage]=useState('');
  const chosen=identityDraft??data;
  const dirty=chosen.username!==data.username||chosen.avatarColor!==data.avatarColor;
  function editIdentity(next:{username:string;avatarColor:string}){
    setIdentityDraft(next);setIdentityMessage('');
  }
  async function submitIdentity(){
    if(!dirty||identityLock.current)return;
    const name=chosen.username.trim(),old=data.username;
    if(name!==old&&(!name||name.length>28||(authUser&&name.length<3))){
      setIdentityMessage(authUser?'Введите имя от 3 до 28 символов.':'Введите имя от 1 до 28 символов.');return;
    }
    identityLock.current=true;setSavingIdentity(true);setIdentityMessage('');
    try{
      await onUpdateIdentity(name,chosen.avatarColor);
      setIdentityDraft(null);setIdentityMessage(authUser?'Профиль сохранён.':'Профиль сохранён на устройстве.');
    }catch(error){setIdentityMessage(error instanceof Error?error.message:'Не удалось сохранить профиль.');}
    finally{identityLock.current=false;setSavingIdentity(false);}
  }
  const motion = useMotionPreference();
  const backupRef = useRef<HTMLInputElement | null>(null);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const initials = (data.username || 'У').trim().slice(0, 2).toUpperCase();

  const mathAcc =
    data.mathSolved > 0 ? Math.round((data.mathCorrect / data.mathSolved) * 100) : 0;
  const egeAcc =
    data.egeSolved > 0 ? Math.round((data.egeCorrect / data.egeSolved) * 100) : 0;
  const ogeAcc =
    data.ogeSolved > 0 ? Math.round((data.ogeCorrect / data.ogeSolved) * 100) : 0;

  const daysLeft = daysUntilDefense(data.defenseDate);
  const dueCount = data.hardQuestions.filter(isDueForReview).length;

  function toggleReveal(id: string) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (!window.confirm('Импорт заменит совпадающие локальные записи данными из файла. Продолжить?')) return;
      const restored = restoreFullBackup(await file.text(), authUser?.id);
      onToast(`Восстановлено ключей: ${restored}. Перезагрузка…`);
      window.setTimeout(() => window.location.reload(), 650);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Ошибка чтения файла резервной копии');
    } finally {
      if (backupRef.current) backupRef.current.value = '';
    }
  }

  async function handleFullWipe() {
    if (!window.confirm('Сбросить учебный прогресс и материалы Spriq? Конспекты, карточки и файлы проектов будут удалены. Для аккаунта будут удалены серверные копии синхронизируемых материалов и статистики. Портфолио, опубликованные программы, приглашения и отзывы управляются отдельно в своих разделах. Сначала экспортируйте JSON, если нужна копия.')) return;
    if(authUser){
      if(!studySession){onToast('Дождитесь загрузки аккаунта.');return;}
      try{await studySession.erase();}catch{onToast('Сервер не подтвердил удаление. Обновите копию и повторите.');return;}
    }
    const deleted = clearAllSpriqStorage(authUser?.id);
    onResetProgress();
    onToast(`Полный сброс выполнен (очищено записей: ${deleted})`);
  }

  return (
    <div className="tools-page profile-page" style={{ maxWidth: 880 }}>
      <div className="page-header">
        <div>
          <span className="tools-eyebrow">Личное пространство</span>
          <h1 className="page-title">Профиль и настройки</h1>
          <p className="page-subtitle">
            Аккаунт и синхронизация с БД, раздельные счётчики успехов, резервное копирование и
            интервальное повторение SM-2.
          </p>
        </div>
      </div>

      {/* Аккаунт (авторизация / регистрация) и профиль */}
      <div className="card profile-identity" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1, minWidth: 0 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: data.avatarColor || '#0f766e',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`badge ${authUser ? 'badge-success' : 'badge-info'}`}>
                  {authUser ? `Вход: ${authUser.email}` : 'Локальный режим (без входа)'}
                </span>
              </div>
              <form className="profile-identity-editor" onSubmit={e=>{e.preventDefault();void submitIdentity();}}>
              <label style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                Имя пользователя
                <input
                  className="input"
                  style={{ maxWidth: 280 }}
                  value={chosen.username} disabled={savingIdentity} autoComplete="nickname"
                  maxLength={28}
                  onChange={(e)=>editIdentity({username:e.target.value,avatarColor:chosen.avatarColor})}
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Цвет:</span>
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={savingIdentity}
                    onClick={()=>editIdentity({username:chosen.username,avatarColor:c})}
                    className="profile-color-swatch"
                    aria-label={'Цвет аватара: '+c}
                    aria-pressed={chosen.avatarColor === c}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      background: c,
                      border: chosen.avatarColor === c ? '3px solid var(--text)' : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
              {dirty&&<div className="profile-identity-actions">
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingIdentity}>{savingIdentity?'Сохраняем…':'Сохранить профиль'}</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={savingIdentity} onClick={()=>{setIdentityDraft(null);setIdentityMessage('');}}>Отменить</button>
              </div>}
              <span role="status" className="profile-identity-message">{identityMessage}</span>
              </form>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {authUser ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
                <LogOut size={14} /> Выйти из аккаунта
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
                <LogIn size={14} /> Войти / Регистрация
              </button>
            )}
          </div>
        </div>
      </div>

      {authUser && <section className="card" style={{ marginBottom: 16 }} aria-label="Синхронизация статистики">
        <h2 className="section-title">Синхронизация прогресса</h2>
        <p key={syncStatus} role="status" className="tools-reveal">{({
          loading: 'Проверяем серверную версию…', ready: 'Серверная версия проверена.',
          pending: 'Изменения ожидают отправки.', offline: 'Сервер не подтвердил синхронизацию. Локальная версия сохранена, если доступно хранилище браузера.',
          conflict: 'Серверная и локальная версии изменились независимо. Автозапись остановлена: выберите, какую оставить.',
          'storage-full': 'Не удалось сохранить локальную копию. Экспортируйте важные данные и проверьте свободное место браузера.',
        })[syncStatus]}</p>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>В аккаунт сохраняются статистика обучения, настройки и сложные вопросы. Синхронизация личных материалов включается отдельно. Локальный режим без входа имеет отдельную статистику.</p>
        {(syncStatus === 'offline' || syncStatus === 'storage-full') && <button className="btn btn-secondary" onClick={onRetrySync}>Повторить синхронизацию</button>}
        {syncStatus === 'conflict' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={() => { if (window.confirm('Заменить локальную статистику данными аккаунта? Сначала экспортируйте JSON, если нужна локальная копия.')) onResolveSync(true); }}>Загрузить с сервера</button>
          <button className="btn btn-secondary" onClick={() => { if (window.confirm('Заменить ранее прочитанную серверную версию прогрессом этого устройства?')) onResolveSync(false); }}>Оставить данные устройства</button>
        </div>}
        {studySession&&<PrivateStudyControls session={studySession}/>}
      </section>}

      {/* Раздельная сводная статистика */}
      <h2 className="section-title">Раздельная статистика</h2>
      <div className="grid-3 profile-stat-grid" style={{ gap: 12, marginBottom: 20 }}>
        <div className="card">
          <div className="stat-value">{data.egeSolved > 0 ? `${egeAcc}%` : '—'}</div>
          <div className="stat-label">ЕГЭ ({data.egeSolved} заданий)</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.ogeSolved > 0 ? `${ogeAcc}%` : '—'}</div>
          <div className="stat-label">ОГЭ ({data.ogeSolved} заданий)</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.codeSolvedIds.length}/{TOTAL_PROG_TOPICS}</div>
          <div className="stat-label">Языки программирования (тем)</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.csSolvedIds.length}/{ALL_CS_LESSONS.length}</div>
          <div className="stat-label">CS, алгоритмы и принципы</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.customStepSolvedIds.length}</div>
          <div className="stat-label">Пользовательские курсы (шагов)</div>
        </div>
        <div className="card">
          <div className="stat-value">{data.foreignLangSolved}</div>
          <div className="stat-label">Иностранные языки (уроков)</div>
        </div>
        <div
          className="card"
          style={{
            gridColumn: '1 / -1',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 16,
          }}
        >
          <div>
            <div className="stat-value">{data.mathSolved > 0 ? `${mathAcc}%` : '—'}</div>
            <div className="stat-label">Сприки: математика, логика и блиц ({data.mathSolved} задач)</div>
          </div>
          <div>
            <div className="stat-value">{data.gamesPlayed > 0 ? `${data.gamesWon}/${data.gamesPlayed}` : '—'}</div>
            <div className="stat-label">Мини-игры: победы в шахматах и морском бое</div>
          </div>
        </div>
      </div>

      <PortfolioPanel key={authUser?.id??'guest'} owner={authUser?.id??null}/>

      {/* Резервное копирование и полный сброс */}
      <div className="card profile-backup" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 15 }}>Резервная копия и сброс данных</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Включает прогресс, файлы пет-проектов, ответы ЕГЭ/ОГЭ, дерево дополнений и ваши курсы.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                downloadFullBackup(authUser?.id);
                onToast('Резервная копия Spriq скачана');
              }}
            >
              <Download size={14} /> Экспорт JSON
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => backupRef.current?.click()}
            >
              <Upload size={14} /> Импорт JSON
            </button>
            <input ref={backupRef} type="file" accept=".json" hidden onChange={handleImportBackup} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--danger)' }}
              onClick={handleFullWipe}
            >
              <RotateCcw size={13} /> Полный сброс
            </button>
          </div>
        </div>
      </div>

      {/* Дата защиты и планировщик SM-2 */}
      <div className="card profile-date" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 16, marginBottom: 4 }}>
              <CalendarClock size={18} color="var(--accent)" />
              Дата защиты и интервальное повторение (SM-2)
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Укажите дату экзамена или защиты диплома для оптимального расписания повторов.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="date"
              aria-label="Дата защиты или экзамена"
              className="input"
              style={{ width: 170 }}
              value={data.defenseDate ?? ''}
              onChange={(e) => onSetDefenseDate(e.target.value || null)}
            />
            {data.defenseDate && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSetDefenseDate(null)}>
                Очистить
              </button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {daysLeft !== null && (
            <span className={`badge ${daysLeft <= 3 ? 'badge-warning' : 'badge-accent'} tabular`}>
              {daysLeft > 0 ? `До защиты: ${daysLeft} дн.` : daysLeft === 0 ? 'Защита сегодня' : 'Дата прошла'}
            </span>
          )}
          <span className={`badge ${dueCount > 0 ? 'badge-info' : 'badge-success'} tabular`}>
            {dueCount > 0 ? `К повторению сегодня: ${dueCount}` : 'Все карточки повторены'}
          </span>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              Тариф {data.isPro ? 'Spriq Pro' : 'Spriq Free'}
            </div>
            <span className={`badge ${data.isPro ? 'badge-accent' : ''}`}>
              {data.isPro ? '299 ₽/мес • демо' : '0 ₽/мес'}
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 14px', lineHeight: 1.5 }}>
            {data.isPro
              ? 'Реклама ожидания отключена. Безлимитные разборы в «Спринт-защите» и экспорт .md.'
              : `Лимит в «Спринт-защите»: ${data.weeklyDefenseUsed}/${data.weeklyDefenseLimit} на неделе.`}
          </p>
          <button type="button" className={`btn btn-sm ${data.isPro ? 'btn-secondary' : 'btn-primary'}`} onClick={onTogglePro}>
            <ShieldCheck size={14} />
            {data.isPro ? 'Переключить на Free' : 'Протестировать Spriq Pro'}
          </button>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Тема оформления</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {data.theme === 'dark' ? 'Тёмная' : 'Светлая'}
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleTheme}>
              {data.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {data.theme === 'dark' ? 'Светлая' : 'Тёмная'}
            </button>
          </div>
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Анимации</div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 9px' }}>
              Настройте плавность переходов и реакций на наведение только в SPRIQ. Настройки Windows или браузера не изменятся.
            </p>
            <div className="segmented" role="group" aria-label="Режим анимаций" style={{ width: '100%' }}>
              {([['system','Автоматически'],['full','Плавные'],['reduced','Минимум']] as [MotionPreference,string][]).map(([key,label]) => (
                <button key={key} type="button" data-testid={`motion-preference-${key}`} aria-pressed={motion.preference === key}
                  className={`segmented-btn${motion.preference === key ? ' active' : ''}`} style={{ flex: '1 1 92px', minHeight: 42, padding: '7px 8px' }}
                  onClick={() => setMotionPreference(key)}>{label}</button>
              ))}
            </div>
            <div data-testid="motion-preference-status" aria-live="polite" style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, marginTop: 9 }}>
              {motion.preference === 'full'
                ? 'Плавные переходы, живые карточки и водная карта включены.'
                : motion.preference === 'reduced'
                  ? 'Движение сведено к минимуму; подсветка, фокус и результаты действий остаются видимыми.'
                  : motion.systemReduced
                    ? 'Система сейчас просит уменьшить движение. Выберите «Плавные», чтобы включить анимации только на этом сайте.'
                    : 'SPRIQ использует системную настройку: плавные анимации включены.'}
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
              <Cpu size={14} /> Локальные вычисления и база данных
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {backendHealth
                ? `Backend активен • учебные проверки по критериям. Готовность локальных ИИ и речевых моделей отображается в соответствующих тренажёрах.`
                : 'Backend не запущен — работает автономный режим. Для входа в аккаунт и серверных курсов запустите uvicorn main:app --port 8000.'}
            </div>
          </div>
        </div>
      </div>

      {/* Сложные вопросы SM-2 */}
      <h2 className="section-title">Сложные вопросы к защите ({data.hardQuestions.length})</h2>
      {data.hardQuestions.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
          Пока нет отмеченных вопросов. В «Спринт-защите» нажимайте «Сложный», чтобы добавить
          карточку в расписание SM-2.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {data.hardQuestions.map((q) => {
            const revealed = revealedIds.has(q.id);
            const due = isDueForReview(q);
            return (
              <div key={q.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                      {q.documentName && <span className="badge badge-accent">{q.documentName}</span>}
                      <span className="badge">{q.category}</span>
                      <span className={`badge ${due ? 'badge-warning' : 'badge-success'}`}>
                        Повтор: {formatNextReview(q.srs?.nextReviewDate)}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 10 }}>{q.question}</div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleReveal(q.id)}>
                      {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                      {revealed ? 'Скрыть ответ' : 'Показать ответ'}
                    </button>
                    {revealed && (
                      <div className="tools-reveal" style={{ marginTop: 10 }}>
                        <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--success-soft)', border: '1px solid var(--success-border)', fontSize: 13.5, lineHeight: 1.5, marginBottom: 10 }}>
                          {q.referenceAnswer}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          {([['again', 'Не помню'], ['hard', 'Сложно'], ['good', 'Нормально'], ['easy', 'Легко']] as Array<[ReviewQuality, string]>).map(([quality, label]) => (
                            <button
                              key={quality}
                              type="button"
                              className={`btn btn-sm ${quality === 'good' ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => {
                                onReviewHardQuestion(q.id, quality);
                                setRevealedIds((prev) => {
                                  const next = new Set(prev);
                                  next.delete(q.id);
                                  return next;
                                });
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRemoveHardQuestion(q.id)} aria-label="Удалить">
                    <BookmarkX size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
