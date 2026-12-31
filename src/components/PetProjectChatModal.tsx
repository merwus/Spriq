import '../learningTools.css';
import { useEffect, useRef, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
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
import type { ProgLanguage } from '../data/programmingCurriculum';
import {
  createNewCustomPresetDraft,
  type CustomPetPreset,
} from '../services/customPetProjectsStore';
import { sendPetProjectChatTurn } from '../services/petProjectChat';

interface PetProjectChatModalProps {
  open: boolean;
  language: ProgLanguage;
  initialPreset: CustomPetPreset;
  isEditingExisting: boolean;
  onClose: () => void;
  onSave: (preset: CustomPetPreset) => void;
  onDelete?: (presetId: string) => void;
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
  const [engineLabel, setEngineLabel] = useState<string>('ИИ-архитектор');
  const [selectedBlueprintIdx, setSelectedBlueprintIdx] = useState(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const dialogPanel = useDialogFocus(open,onClose);

  useEffect(() => {
    setDraft(initialPreset);
    setInput('');
    setSelectedBlueprintIdx(0);
  }, [initialPreset, open]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
  }, [draft.messages.length, sending]);

  if (!open) return null;

  const lastAssistant = [...draft.messages].reverse().find((m) => m.role === 'assistant');
  const quickReplies = lastAssistant?.quickReplies ?? [];

  const filledFields = [
    draft.spec.problem,
    draft.spec.interfaceType,
    draft.spec.dataStorage,
    draft.spec.architecture || draft.spec.constraints,
  ].filter(Boolean).length;

  async function handleSend(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;
    setInput('');
    setSending(true);
    try {
      const res = await sendPetProjectChatTurn(draft, language, content);
      setDraft(res.updatedPreset);
      setEngineLabel(res.engine === 'transformers' ? 'Transformers AI' : 'ИИ-архитектор');
    } finally {
      setSending(false);
    }
  }

  function handleRestartDialog() {
    const fresh = createNewCustomPresetDraft(language, draft.slotIndex);
    setDraft({
      ...fresh,
      id: draft.id,
      slotIndex: draft.slotIndex,
    });
    setSelectedBlueprintIdx(0);
  }

  const activeBlueprint = draft.spec.fileBlueprints[selectedBlueprintIdx] ?? null;

  return (
    <div
      className="tools-dialog tools-pet-dialog"
      ref={dialogPanel}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Чат с ИИ: свой целевой пет-проект"
      onClick={onClose}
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
                  {isEditingExisting ? 'Корректировка целевого пет-проекта' : 'Новый целевой пет-проект с ИИ'}
                </strong>
                <span className="badge badge-accent mono">
                  Пресет {draft.slotIndex + 1}/2 • {language.name}
                </span>
                <span className="badge">{engineLabel}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Уточнений заполнено: {filledFields}/4 • можно сохранять и редактировать в любой момент
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleRestartDialog} title="Начать диалог заново">
              <RotateCcw size={14} /> Заново
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Закрыть">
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
          {/* ЛЕВАЯ ЧАСТЬ: ЧАТ С ИИ */}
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
                        color: isUser ? '#ffffff' : 'var(--text)',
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
                    <Loader2 size={14} className="spin" /> ИИ уточняет детали и обновляет паспорт цели…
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
                    onClick={() => void handleSend(qr)}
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
                aria-label="Сообщение архитектору проекта"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Опишите идею или ответьте на вопрос ИИ (Enter — отправить, Shift+Enter — перенос)…"
                style={{ resize: 'none', flex: 1, fontSize: 13.5 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={!input.trim() || sending}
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
              <span className={`badge ${filledFields >= 4 ? 'badge-success' : 'badge-warning'} mono`}>
                {filledFields}/4 уточнений
              </span>
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${Math.max(15, (filledFields / 4) * 100)}%` }} />
            </div>

            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Название цели (можно править вручную)
              <input
                className="input"
                style={{ marginTop: 4, fontWeight: 700 }}
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              />
            </label>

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
                  <Code2 size={13} /> Каркас файлов для генерации кода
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
                onClick={() => onDelete(draft.id)}
              >
                <Trash2 size={14} /> Удалить пресет
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Отмена
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!draft.title.trim()}
              onClick={() => onSave({ ...draft, updatedAt: new Date().toISOString() })}
            >
              <CheckCircle2 size={15} /> Сохранить пресет и выбрать
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
