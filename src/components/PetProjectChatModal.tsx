import '../learningTools.css';
import { useEffect, useRef, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { isReducedMotion } from '../services/motionPreference';
import {
  Bot,
  CheckCircle2,
  Code2,
  FileCode2,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getAddonById } from '../data/langAddonsCatalog';
import { getProjectRoutesForLanguage } from '../data/projectRoutes';
import type { ProgLanguage } from '../data/programmingCurriculum';
import {
  createNewCustomPresetDraft, getGoalCompletion, validateCustomPreset,
  GOAL_MAX_CHAT_CHARS, GOAL_MAX_TEXT, GOAL_MAX_TITLE,
  type CustomPetPreset, type CustomPetSpec,
} from '../services/customPetProjectsStore';
import { sendPetProjectChatTurn, refreshCustomPreset, getGoalNextPrompt, deriveGoalTitle } from '../services/petProjectChat';
import { GoalAdvisorPanel } from './code/StudyCoachPanel';

interface PetProjectChatModalProps {
  open: boolean;
  language: ProgLanguage;
  initialPreset: CustomPetPreset;
  isEditingExisting: boolean;
  onClose: () => void;
  onSave: (preset: CustomPetPreset) => void | Promise<void>;
  onDelete?: (presetId: string) => void | Promise<void>;
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export function PetProjectChatModal({
  open,
  language,
  initialPreset,
  isEditingExisting,
  onClose,
  onSave,
  onDelete,
}: PetProjectChatModalProps) {
  const [draft, setDraft] = useState<CustomPetPreset>(initialPreset);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [selectedBlueprintIdx, setSelectedBlueprintIdx] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'close' | 'restart' | 'archive' | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatGeneration = useRef(0);
  const changed = JSON.stringify(draft) !== JSON.stringify(initialPreset);
  function requestClose() {
    if (busy) return;
    if (confirmAction) { setConfirmAction(null); return; }
    if (changed || input.trim()) setConfirmAction('close');
    else onClose();
  }
  const dialogPanel = useDialogFocus(open, requestClose);

  useEffect(() => {
    chatGeneration.current++;
    setDraft(initialPreset);
    setInput('');
    setSelectedBlueprintIdx(0);
    setError('');
    setConfirmAction(null);
    setSending(false);
    setBusy(false);
    return () => { chatGeneration.current++; };
  }, [initialPreset, open]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: document.hidden || isReducedMotion() ? 'instant' : 'smooth', block: 'nearest' });
  }, [draft.messages.length, sending]);

  if (!open) return null;

  const quickReplies = getGoalNextPrompt(draft).quickReplies;
  const completion = getGoalCompletion(draft.spec);
  const errors = validateCustomPreset(draft);
  const filledFields = completion.completed;
  const totalFields = completion.total;

  async function handleSend(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content || sending || busy || confirmAction) return;
    const generation = chatGeneration.current;
    setError('');
    setSending(true);
    try {
      const res = await sendPetProjectChatTurn(draft, language, content);
      if (generation !== chatGeneration.current) return;
      setDraft(res.updatedPreset);
      setInput('');
    } catch (e) {
      if (generation === chatGeneration.current) setError(e instanceof Error ? e.message : 'Не удалось обработать сообщение.');
    } finally {
      if (generation === chatGeneration.current) setSending(false);
    }
  }

  function handleRestartDialog() {
    chatGeneration.current++;
    const fresh = createNewCustomPresetDraft(language, draft.slotIndex);
    setDraft({ ...fresh, id: draft.id, slotIndex: draft.slotIndex });
    setSelectedBlueprintIdx(0);
    setSending(false);
    setInput('');
    setError('');
    setConfirmAction(null);
  }

  type Field = 'problem' | 'targetUsers' | 'interfaceType' | 'dataStorage' | 'architecture' | 'constraints';
  const fields: Array<{ key: Field; name: string; id: string; placeholder: string }> = [
    { key: 'problem', name: 'Задача проекта', id: 'goal-problem', placeholder: 'Что делает проект и какой результат нужен?' },
    { key: 'targetUsers', name: 'Аудитория', id: 'goal-audience', placeholder: 'Для кого проект?' },
    { key: 'interfaceType', name: 'Интерфейс', id: 'goal-interface', placeholder: 'CLI, API, веб, библиотека…' },
    { key: 'dataStorage', name: 'Хранение данных', id: 'goal-storage', placeholder: 'SQLite, CSV, в памяти, без хранения…' },
    { key: 'architecture', name: 'Архитектура (или ограничения)', id: 'goal-architecture', placeholder: 'Модель, сервис и интерфейс отдельно' },
    { key: 'constraints', name: 'Ограничения / критерии MVP', id: 'goal-constraints', placeholder: 'Один сценарий, тесты ошибок, без внешнего API…' },
  ];
  function updateField(key: Field, value: string) {
    setError('');
    setDraft(prev => refreshCustomPreset({ ...prev, spec: { ...prev.spec, [key]: value } as CustomPetSpec }, language));
  }
  async function handleSave() {
    if (busy || sending) return;
    const prepared = refreshCustomPreset({
      ...draft, title: draft.title.startsWith('Свой проект #') ? deriveGoalTitle(draft.spec.problem) : draft.title.trim(),
    }, language);
    const issues = validateCustomPreset(prepared);
    if (issues.length) { setError(issues[0]); return; }
    setError('');
    setBusy(true);
    try { await onSave(prepared); }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось сохранить цель.'); }
    finally { setBusy(false); }
  }
  async function handleArchive() {
    if (!onDelete) return;
    setBusy(true);
    setError('');
    try { await onDelete(draft.id); setConfirmAction(null); }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось переместить цель в архив.'); }
    finally { setBusy(false); }
  }

  const activeBlueprint = draft.spec.fileBlueprints[selectedBlueprintIdx] ?? null;

  return (
    <div
      className="tools-dialog tools-pet-dialog"
      ref={dialogPanel}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Чат: свой целевой пет-проект"
      onClick={requestClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 135,
      }}
    >
      <div
        className="card tools-dialog-panel tools-pet-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 1080,
          maxHeight: '90vh',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        {/* Шапка модального окна */}
        <div className="tools-dialog-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--surface-hover)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className="icon-box icon-box-accent" style={{ width: 36, height: 36 }}>
              <Bot size={19} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 16 }}>
                  {isEditingExisting ? 'Корректировка целевого пет-проекта' : 'Новый целевой пет-проект'}
                </strong>
                <span className="badge badge-accent mono">
                  Пресет {draft.slotIndex + 1}/2 • {language.name}
                </span>
                <span className="badge">Пошаговые правила</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Уточнений заполнено: {filledFields}/{totalFields} • пошаговые вопросы или ручное редактирование
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmAction('restart')} disabled={busy || sending} title="Начать диалог заново">
              <RotateCcw size={14} /> Заново
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={requestClose} aria-label="Закрыть">
              <X size={19} />
            </button>
          </div>
        </div>

        {/* Тело: чат слева, живой паспорт проекта справа */}
        <div className="tools-pet-body"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
            flex: 1,
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          {/* ЛЕВАЯ ЧАСТЬ: ДЕТЕРМИНИРОВАННЫЕ ВОПРОСЫ */}
          <div className="tools-pet-chat"
            style={{
              display: 'flex',
              flexDirection: 'column',
              borderRight: '1px solid var(--border)',
              minHeight: 380,
              maxHeight: 'calc(90vh - 135px)',
            }}
          >
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              {draft.messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    style={{
                      display: 'flex',
                      justifyContent: isUser ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div className="tools-pet-bubble"
                      style={{
                        maxWidth: '88%',
                        padding: '10px 14px',
                        borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                        background: isUser ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: isUser ? 'var(--on-accent, #ffffff)' : 'var(--text)',
                        border: isUser ? 'none' : '1px solid var(--border)',
                        fontSize: 13.5,
                        lineHeight: 1.55,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {renderInlineBold(msg.text)}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: '14px 14px 14px 4px',
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Loader2 size={14} className="spin" /> Помощник обновляет паспорт цели…
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Быстрые ответы */}
            {quickReplies.length > 0 && !sending && (
              <div
                style={{
                  padding: '0 16px 10px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                {quickReplies.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11.5, padding: '4px 10px', borderRadius: 999 }}
                    disabled={busy || Boolean(confirmAction)} onClick={() => void handleSend(qr)}
                  >
                    <Sparkles size={11} /> {qr}
                  </button>
                ))}
              </div>
            )}

            {/* Поле ввода */}
            <div
              style={{
                padding: '12px 16px',
                borderTop: '1px solid var(--border)',
                background: 'var(--surface)',
                display: 'flex',
                gap: 8,
                alignItems: 'flex-end',
              }}
            >
              <textarea
                className="input"
                data-testid="goal-chat-input"
                aria-label="Сообщение архитектору проекта"
                maxLength={GOAL_MAX_CHAT_CHARS}
                disabled={sending || busy}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Опишите идею или ответьте на вопрос (Enter — отправить, Shift+Enter — перенос)…"
                style={{ resize: 'none', flex: 1, fontSize: 13.5 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                aria-label="Отправить сообщение" data-testid="goal-chat-send"
                disabled={!input.trim() || sending || busy || Boolean(confirmAction)}
                onClick={() => void handleSend()}
                style={{ height: 42 }}
              >
                <Send size={15} />
              </button>
            </div>
          </div>

          {/* ПРАВАЯ ЧАСТЬ: ЖИВОЙ ПАСПОРТ ЦЕЛИ */}
          <div
            style={{
              overflowY: 'auto',
              maxHeight: 'calc(90vh - 135px)',
              minWidth: 0,
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: 'var(--surface-hover)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                Живой паспорт цели
              </span>
              <span className={`badge ${filledFields >= totalFields ? 'badge-success' : 'badge-warning'} mono`}>
                {filledFields}/{totalFields} уточнений
              </span>
            </div>

            <div className="progress-track" role="progressbar" aria-label="Заполненность паспорта цели" aria-valuemin={0} aria-valuemax={totalFields} aria-valuenow={filledFields}>
              <div className="progress-fill" style={{ width: `${(filledFields / totalFields) * 100}%` }} />
            </div>

            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Название цели (можно править вручную)
              <input
                className="input"
                data-testid="goal-title" maxLength={GOAL_MAX_TITLE} disabled={sending || busy}
                style={{ marginTop: 4, fontWeight: 700 }}
                value={draft.title}
                onChange={(e) => setDraft((prev) => refreshCustomPreset({ ...prev, title: e.target.value }, language))}
              />
            </label>

            <label style={{ display:'grid',gap:5,fontSize:12,fontWeight:600,color:'var(--text-secondary)' }}>
              Проверяемый шаблон маршрута (необязательно)
              <select className="input" data-testid="goal-route-template" value={draft.baseRouteId??''} disabled={sending||busy}
                onChange={event=>setDraft(prev=>({...prev,baseRouteId:event.target.value||undefined}))}>
                <option value="">Независимый проект — ручные файлы и упражнения</option>
                {getProjectRoutesForLanguage(language.id).map(plan=><option key={plan.projectId} value={plan.projectId}>{plan.title} · {plan.milestones.length} этапов</option>)}
              </select>
              <span style={{fontWeight:400,lineHeight:1.55}}>{draft.baseRouteId?'Проверки относятся к выбранному учебному шаблону. Собственные требования и адаптация идеи проверяются отдельно. Файлы этой цели не смешиваются с исходным шаблоном.':'Паспорт и собственные файлы остаются независимыми; произвольная цель не получает выдуманные автоматические проверки.'}</span>
              {isEditingExisting&&draft.baseRouteId!==initialPreset.baseRouteId&&<span role="status" style={{fontWeight:400,color:'var(--text-secondary)'}}>При смене шаблона прежние снимки маршрута сохраняются в истории; для нового контракта этапы проверяются заново.</span>}
            </label>
            <div style={{ display: 'grid', gap: 10 }}>
              {fields.map(field => (
                <label key={field.key} style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {field.name}
                  <textarea className="input" rows={2} style={{ resize: 'vertical', minHeight: 54 }}
                    data-testid={field.id} value={draft.spec[field.key]} maxLength={GOAL_MAX_TEXT} disabled={sending || busy}
                    placeholder={field.placeholder} onChange={event => updateField(field.key, event.target.value)} />
                </label>
              ))}
            </div>
            <GoalAdvisorPanel key={language.id+':'+draft.id+':'+chatGeneration.current}
              identity={language.id+':'+draft.id+':'+chatGeneration.current} lang={language.id}
              currentTitle={draft.title} spec={draft.spec} disabled={sending||busy||Boolean(confirmAction)}/>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="badge badge-info">{draft.domain}</span>
              <span className="badge">{draft.level}</span>
            </div>

            <div className="card-subtle" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
              <strong style={{ display: 'block', marginBottom: 3 }}>Краткое описание</strong>
              {draft.summary}
            </div>

            {draft.recommendedAddonIds.length > 0 && (
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Рекомендованные ветки дополнений
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {draft.recommendedAddonIds.map((aid) => {
                    const addon = getAddonById(aid);
                    if (!addon) return null;
                    return (
                      <span
                        key={aid}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: addon.softBg,
                          border: `1px solid ${addon.border}`,
                          color: addon.color,
                        }}
                      >
                        {addon.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {draft.spec.theoryFocus.length > 0 && (
              <div className="card-subtle">
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)', marginBottom: 6 }}>
                  Фокус теории и практики
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.55 }}>
                  {draft.spec.theoryFocus.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {draft.spec.fileBlueprints.length > 0 && (
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Code2 size={13} /> Каркас TODO-файлов (не готовое приложение)
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {draft.spec.fileBlueprints.map((bp, idx) => (
                    <button
                      key={bp.path}
                      type="button"
                      className={`btn btn-sm mono ${selectedBlueprintIdx === idx ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: 11 }}
                      onClick={() => setSelectedBlueprintIdx(idx)}
                    >
                      <FileCode2 size={12} /> {bp.path}
                    </button>
                  ))}
                </div>
                {activeBlueprint && (
                  <div style={{ borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 11, padding: '5px 10px', background: 'var(--surface)', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>
                      {activeBlueprint.role}
                    </div>
                    <pre
                      className="mono"
                      style={{
                        margin: 0,
                        padding: '10px 12px',
                        fontSize: 11.5,
                        lineHeight: 1.5,
                        background: '#111315',
                        color: '#e5e7eb',
                        overflowX: 'auto',
                      }}
                    >
                      {activeBlueprint.starterSnippet}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {(error || errors.length > 0 || confirmAction) && (
          <div className="card-subtle" style={{ margin: '6px 12px 0', padding: '7px 10px', fontSize: 12, overflowWrap: 'anywhere' }}>
            {error && <div role="alert" style={{ color: 'var(--danger)' }}>{error}</div>}
            {!error && errors.length > 0 && !confirmAction && <div role="status">Для сохранения: {errors[0]}</div>}
            {confirmAction && (
              <div role="alert" style={{ display: 'grid', gap: 6 }}>
                <strong>{confirmAction === 'archive' ? 'Переместить цель в архив?' : confirmAction === 'restart' ? 'Начать паспорт заново?' : 'Закрыть без сохранения?'}</strong>
                <span>{confirmAction === 'archive' ? 'Файлы и история останутся на этом устройстве. Цель можно восстановить из списка архива.' : 'Несохранённые изменения этого сеанса будут потеряны. Сохранённые файлы проекта не удаляются.'}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmAction(null)}>Продолжить редактирование</button>
                  <button type="button" className="btn btn-primary btn-sm" data-testid="goal-confirm" disabled={busy} onClick={() => {
                    if (confirmAction === 'archive') void handleArchive();
                    else if (confirmAction === 'restart') handleRestartDialog();
                    else onClose();
                  }}>{confirmAction === 'archive' ? 'В архив' : confirmAction === 'restart' ? 'Начать заново' : 'Закрыть'}</button>
                </div>
              </div>
            )}
          </div>
        )}
        {/* Подвал действий */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            padding: '12px 20px',
            borderTop: '1px solid var(--border)',
            background: 'var(--surface)',
            flexWrap: 'wrap',
          }}
        >
          <div>
            {isEditingExisting && onDelete && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--danger)' }}
                disabled={busy || sending} onClick={() => setConfirmAction('archive')} data-testid="goal-archive"
              >
                <Trash2 size={14} /> В архив
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={requestClose}>
              Отмена
            </button>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="goal-save" disabled={errors.length > 0 || busy || sending || Boolean(confirmAction)}
              onClick={() => void handleSave()}
            >
              <CheckCircle2 size={15} /> Сохранить пресет и выбрать
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
