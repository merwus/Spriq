import {PrivateStudyControls} from '../components/PrivateStudyControls';
import type {PrivateStudySession} from '../services/privateStudySync';
import '../learningTools.css';
import './profileUx.css';
import { PortfolioPanel } from '../features/portfolio/PortfolioPanel';
import { useEffect, useRef, useState } from 'react';
import {
  BookmarkX,
  CalendarClock,
  Cpu,
  ChevronDown,
  Database,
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
  reviewFirst?: boolean;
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
  syncStatus, studySession, reviewFirst=false,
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
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(reviewFirst){reviewHeading.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}},[reviewFirst]);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const initials = (data.username || 'У').trim().slice(0, 2).toUpperCase() || 'У';
  const avatarBackground=/^#[\da-f]{6}$/i.test(data.avatarColor||'')?data.avatarColor:'#075b59';
  const rgb=avatarBackground.slice(1).match(/.{2}/g)?.map(x=>parseInt(x,16)/255)??[0,0,0];
  const lin=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const avatarInk=(.2126*lin[0]+.7152*lin[1]+.0722*lin[2])>.179?'#000000':'#ffffff';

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

  const hardQuestionSection = (
      <section className="profile-review-section" aria-labelledby="profile-review-title">
      <h2 className="section-title" id="profile-review-title" tabIndex={-1} ref={reviewHeading}>Сложные вопросы к защите ({data.hardQuestions.length})</h2>
      {data.hardQuestions.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
          Добавьте сложный вопрос в «Спринт-защите», чтобы вернуться к нему позже.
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
      </section>
  );

  return (
    <div className="tools-page profile-page" style={{ maxWidth: 880 }}>
      <header className="page-header profile-heading">
        <h1 className="page-title">Профиль и настройки</h1>
      </header>
      {reviewFirst&&hardQuestionSection}

      <section className="card profile-identity" aria-label="Аккаунт">
        <div className="profile-account-heading">
          <div className="profile-account-avatar" style={{background:avatarBackground,color:avatarInk}} aria-hidden="true">{initials}</div>
          <div className="profile-account-description">
            <h2>{data.username || 'Студент'}</h2>
            <p>{authUser ? authUser.email : 'Без входа · на этом устройстве'}</p>
          </div>
          {authUser ? (
            <button type="button" className="btn btn-secondary btn-sm profile-account-action" onClick={onLogout}><LogOut size={15}/> Выйти из аккаунта</button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm profile-account-action" onClick={onOpenAuth}><LogIn size={15}/> Войти / Регистрация</button>
          )}
        </div>
        <form className="profile-identity-editor" onSubmit={e=>{e.preventDefault();void submitIdentity();}}>
          <label className="profile-identity-field">Имя пользователя
            <input className="input" value={chosen.username} disabled={savingIdentity} autoComplete="nickname" maxLength={28}
              onChange={e=>editIdentity({username:e.target.value,avatarColor:chosen.avatarColor})}/>
          </label>
          <fieldset className="profile-identity-colors">
            <legend>Цвет аватара</legend>
            <div className="profile-color-row">{AVATAR_COLORS.map(c=>(
              <button key={c} type="button" disabled={savingIdentity} className="profile-color-swatch"
                aria-label={'Цвет аватара: '+c} aria-pressed={chosen.avatarColor===c} style={{background:c}}
                onClick={()=>editIdentity({username:chosen.username,avatarColor:c})}/>
            ))}</div>
          </fieldset>
          {dirty&&<div className="profile-identity-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingIdentity}>{savingIdentity?'Сохраняем…':'Сохранить профиль'}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={savingIdentity} onClick={()=>{setIdentityDraft(null);setIdentityMessage('');}}>Отменить</button>
          </div>}
          <span role="status" className="profile-identity-message">{identityMessage}</span>
        </form>
      </section>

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

      <section className="card profile-appearance" aria-labelledby="profile-appearance-title">
        <h2 className="section-title" id="profile-appearance-title">Оформление</h2>
        <div className="profile-setting-row">
          <div><strong>Тема</strong><small>{data.theme==='dark'?'Тёмная':'Светлая'}</small></div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleTheme}>
            {data.theme==='dark'?<Sun size={15}/>:<Moon size={15}/>}
            {data.theme==='dark'?'Светлая':'Тёмная'}
          </button>
        </div>
        <div className="profile-motion-setting">
          <strong>Анимации</strong>
          <div className="segmented profile-motion-options" role="group" aria-label="Режим анимаций">
            {([['system','Автоматически'],['full','Плавные'],['reduced','Минимум']] as [MotionPreference,string][]).map(([key,label])=>(
              <button key={key} type="button" data-testid={'motion-preference-'+key} aria-label={label} aria-pressed={motion.preference===key}
                className={'segmented-btn'+(motion.preference===key?' active':'')} onClick={()=>setMotionPreference(key)}>{key==='system'?<><span className="profile-motion-long">{label}</span><span className="profile-motion-short" aria-hidden="true">Авто</span></>:label}</button>
            ))}
          </div>
          <p data-testid="motion-preference-status" aria-live="polite">
            {motion.preference==='full'?'Плавные переходы и водная карта включены.'
              :motion.preference==='reduced'?'Минимум движения, подсветка и фокус сохранены.'
              :motion.systemReduced?'Система уменьшает движение. «Плавные» изменит это только в Spriq.'
              :'По настройкам системы: плавное движение включено.'}
          </p>
        </div>
      </section>

      {/* Раздельная сводная статистика */}
      <section className="card profile-statistics" aria-labelledby="profile-stat-title">
        <h2 className="section-title" id="profile-stat-title">Раздельная статистика</h2>
        <div className="profile-stat-grid">
        <div className="profile-stat-item">
          <div className="stat-value">{data.egeSolved > 0 ? `${egeAcc}%` : '—'}</div>
          <div className="stat-label">ЕГЭ ({data.egeSolved} заданий)</div>
        </div>
        <div className="profile-stat-item">
          <div className="stat-value">{data.ogeSolved > 0 ? `${ogeAcc}%` : '—'}</div>
          <div className="stat-label">ОГЭ ({data.ogeSolved} заданий)</div>
        </div>
        <div className="profile-stat-item">
          <div className="stat-value">{data.codeSolvedIds.length}/{TOTAL_PROG_TOPICS}</div>
          <div className="stat-label">Языки программирования (тем)</div>
        </div>
        <div className="profile-stat-item">
          <div className="stat-value">{data.csSolvedIds.length}/{ALL_CS_LESSONS.length}</div>
          <div className="stat-label">CS, алгоритмы и принципы</div>
        </div>
        <div className="profile-stat-item">
          <div className="stat-value">{data.customStepSolvedIds.length}</div>
          <div className="stat-label">Пользовательские курсы (шагов)</div>
        </div>
        <div className="profile-stat-item">
          <div className="stat-value">{data.foreignLangSolved}</div>
          <div className="stat-label">Иностранные языки (уроков)</div>
        </div>
          <div className="profile-stat-item">
            <div className="stat-value">{data.mathSolved > 0 ? `${mathAcc}%` : '—'}</div>
            <div className="stat-label">Сприки: математика, логика и блиц ({data.mathSolved} задач)</div>
          </div>
          <div className="profile-stat-item">
            <div className="stat-value">{data.gamesPlayed > 0 ? `${data.gamesWon}/${data.gamesPlayed}` : '—'}</div>
            <div className="stat-label">Мини-игры: победы в шахматах и морском бое</div>
          </div>
        </div>
      </section>

      <PortfolioPanel key={authUser?.id??'guest'} owner={authUser?.id??null}/>

      {/* Резервное копирование и полный сброс */}
      <details className="card profile-data">
        <summary className="profile-data-summary"><Database size={19} aria-hidden="true"/><strong>Данные и резервная копия</strong><ChevronDown size={18} aria-hidden="true"/></summary>
        <div className="profile-backup">
          <p>Локальный прогресс, учебные файлы и черновики. Сохраните копию перед переносом на другое устройство.</p>
          <div className="profile-data-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={()=>{
              downloadFullBackup(authUser?.id);onToast('Резервная копия Spriq скачана');
            }}><Download size={15}/> Экспорт JSON</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={()=>backupRef.current?.click()}><Upload size={15}/> Импорт JSON</button>
            <input ref={backupRef} type="file" accept=".json" hidden onChange={handleImportBackup}/>
          </div>
          <div className="profile-danger-row"><span>Удалить учебный прогресс и материалы</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleFullWipe}><RotateCcw size={14}/> Полный сброс</button>
          </div>
        </div>
      </details>

      {/* Дата защиты и планировщик SM-2 */}
      <div className="card profile-date" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 16, marginBottom: 4 }}>
              <CalendarClock size={18} color="var(--accent)" />
              Дата экзамена или защиты
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
              Дата поможет запланировать повторы.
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

      <details className="card profile-data">
        <summary className="profile-data-summary"><ShieldCheck size={19} aria-hidden="true"/><strong>Тариф и состояние сервиса</strong><ChevronDown size={18} aria-hidden="true"/></summary>
        <div className="profile-service">
          <div className="profile-setting-row">
            <div><strong>{data.isPro?'Spriq Pro · демо':'Spriq Free'}</strong>
              <small>{data.isPro?'Безлимитные разборы и экспорт .md.':`Спринт-защита: ${data.weeklyDefenseUsed}/${data.weeklyDefenseLimit} на неделе.`}</small></div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onTogglePro}>
              {data.isPro?'Переключить на Free':'Протестировать Spriq Pro'}
            </button>
          </div>
          <p>Тестовое переключение, без оплаты.</p>
          <div className="profile-setting-row"><div><strong><Cpu size={15} aria-hidden="true"/> Сервис</strong>
            <small>{backendHealth?'Доступен. Готовность ИИ и речи показана в соответствующих тренажёрах.':'Сервис недоступен. Можно продолжать сохранённые занятия на устройстве; вход и серверные функции потребуют соединения.'}</small></div>
          </div>
        </div>
      </details>

      {!reviewFirst&&hardQuestionSection}
    </div>
  );
}
