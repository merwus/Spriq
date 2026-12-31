import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  generateNoteFromMediaFile,
  generateNoteFromText,
  type GeneratedNoteResult,
  type NoteStyle,
} from '../../services/notesAiService';
import { useDialogFocus } from '../useDialogFocus';
import type { NoteSourceKind } from '../../services/notesStore';

interface NotesGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  onGenerated: (result: GeneratedNoteResult, subject: string, customPrompt: string) => void;
  onToast?: (msg: string) => void;
}

const SOURCE_TABS: Array<{ id: NoteSourceKind; label: string; icon: typeof FileText }> = [
  { id: 'image', label: 'Фото доски / тетради', icon: Camera },
  { id: 'audio', label: 'Диктофон / аудио', icon: Mic },
  { id: 'video', label: 'Видео лекции', icon: Video },
  { id: 'text', label: 'Текст / документ', icon: FileText },
];

const STYLE_OPTIONS: Array<{ id: NoteStyle; label: string }> = [
  { id: 'concise', label: 'Краткий конспект' },
  { id: 'tickets', label: 'По билетам' },
  { id: 'formulas', label: 'Акцент на формулах' },
  { id: 'qa', label: 'С вопросами к себе' },
];

export function NotesGeneratorModal({
  open,
  onClose,
  onGenerated,
  onToast,
}: NotesGeneratorModalProps) {
  const [sourceKind, setSourceKind] = useState<NoteSourceKind>('text');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Общее');
  const [rawText, setRawText] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [style, setStyle] = useState<NoteStyle>('concise');
  const [file, setFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Живая диктовка лекции в браузере (Web Speech API)
  const [dictating, setDictating] = useState(false);
  const [speechLang, setSpeechLang] = useState<'ru-RU' | 'en-US'>('ru-RU');
  const recRef = useRef<{ stop: () => void } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      recRef.current?.stop();
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const panel = useDialogFocus(open, () => { if (!busy) onClose(); });
  if (!open) return null;

  function pickFile(next: File | null) {
    if (next && next.size > 25 * 1024 * 1024) { onToast?.('Файл превышает лимит 25 МБ. Выберите меньший файл.'); return; }
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setFile(next);
    if (next && next.type.startsWith('image/')) {
      setImagePreviewUrl(URL.createObjectURL(next));
    } else {
      setImagePreviewUrl(null);
    }
    if (next && !title.trim()) {
      setTitle(next.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  }

  function toggleDictation() {
    if (dictating) {
      recRef.current?.stop();
      recRef.current = null;
      setDictating(false);
      return;
    }
    const w = window as unknown as Record<
      string,
      new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      }
    >;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      onToast?.('Браузер не поддерживает живую расшифровку речи — загрузите текст или файл.');
      return;
    }
    const rec = new Ctor();
    rec.lang = speechLang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      let chunk = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i]?.isFinal && e.results[i]?.[0]?.transcript) {
          chunk += `${e.results[i][0].transcript}\n`;
        }
      }
      if (chunk.trim()) setRawText((prev) => [prev.trimEnd(), chunk.trim()].filter(Boolean).join('\n'));
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    try {
      rec.start();
      recRef.current = rec;
      setDictating(true);
    } catch {
      setDictating(false);
    }
  }

  async function handleSubmit() {
    setError('');
    if (dictating) { recRef.current?.stop(); setDictating(false); }
    setBusy(true);
    try {
      let result: GeneratedNoteResult;
      if (file) {
        result = await generateNoteFromMediaFile({
          file,
          subject,
          customPrompt,
          style,
          transcript: rawText,
          sourceKind,
        });
        if (title.trim()) result.title = title.trim();
      } else {
        result = await generateNoteFromText({
          title: title.trim() || 'Новый конспект',
          subject,
          rawText:
            rawText.trim(),
          customPrompt,
          style,
          sourceKind,
        });
      }
      onGenerated(result, subject, customPrompt);
      if (result.warnings.length > 0) {
        onToast?.(result.warnings[0]);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать конспект. Проверьте материал и повторите.');
    } finally {
      setBusy(false);
    }
  }

  const acceptMap: Record<NoteSourceKind, string> = {
    image: 'image/*',
    audio: 'audio/*,.mp3,.wav,.m4a,.ogg,.webm',
    video: 'video/*,.mp4,.webm,.mov,.mkv',
    text: '.txt,.md,.pdf,.docx,.csv',
    document: '.txt,.md,.pdf,.docx,.csv',
  };

  return (
    <div
      ref={panel}
      className="tools-dialog tools-notes-dialog"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Создать конспект с помощью ИИ"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.56)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 1200,
      }}
      onClick={busy ? undefined : onClose}
    >
      <div
        className="card tools-dialog-panel"
        style={{ width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color="var(--accent)" />
            <strong style={{ fontSize: 16.5 }}>Создать конспект из материала</strong>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        {/* Выбор источника */}
        <div className="segmented" style={{ width: '100%', flexWrap: 'wrap' }}>
          {SOURCE_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                disabled={busy}
                type="button"
                className={`segmented-btn ${sourceKind === t.id ? 'active' : ''}`}
                aria-pressed={sourceKind === t.id}
                style={{ flex: '1 1 130px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                onClick={() => {
                  recRef.current?.stop(); recRef.current = null; setDictating(false);
                  setSourceKind(t.id);
                  setError('');
                  pickFile(null);
                }}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="grid-2" style={{ gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Название конспекта
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: Лекция 5 — Графы и BFS" />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Предмет / тег
            <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Математика, Информатика…" />
          </label>
        </div>

        {/* Загрузка файла (фото / аудио / видео / документ) */}
        <div
          className="card-subtle"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            borderStyle: 'dashed',
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept={acceptMap[sourceKind]}
            hidden
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {imagePreviewUrl ? (
              <img src={imagePreviewUrl} alt="Превью фото" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
            ) : (
              <div className="icon-box icon-box-accent" style={{ width: 42, height: 42 }}>
                <Upload size={18} />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {file ? file.name : `Загрузите файл (${sourceKind === 'image' ? 'PNG, JPG, WEBP' : sourceKind === 'audio' ? 'MP3, WAV, M4A, OGG' : sourceKind === 'video' ? 'MP4, WEBM, MOV' : 'TXT, MD, PDF, DOCX'})`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                До 25 МБ. Документы и фото могут обрабатываться локальным backend.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {sourceKind === 'audio' && (
              <>
                <button
                  type="button"
                  className={`btn btn-sm ${dictating ? 'btn-primary' : 'btn-secondary'}`}
                  style={dictating ? { background: 'var(--danger)', borderColor: 'var(--danger)' } : undefined}
                  onClick={toggleDictation}
                >
                  {dictating ? <MicOff size={13} /> : <Mic size={13} />}
                  {dictating ? 'Стоп запись' : 'Записать с диктофона'}
                </button>
                <select
                  className="input"
                  style={{ width: 'auto', height: 34, fontSize: 12, padding: '0 8px' }}
                  value={speechLang}
                  onChange={(e) => setSpeechLang(e.target.value as 'ru-RU' | 'en-US')}
                >
                  <option value="ru-RU">RU</option>
                  <option value="en-US">EN</option>
                </select>
              </>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
              Выбрать файл
            </button>
          </div>
        </div>

        {/* Текст / расшифровка */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
          {sourceKind === 'audio'
            ? 'Расшифровка диктофона или тезисы аудио'
            : sourceKind === 'video'
              ? 'Субтитры или ключевые моменты видео'
              : sourceKind === 'image'
                ? 'Дополнительные формулы/пояснения с фото (по желанию)'
                : 'Текст лекции, параграфа или заметок'}
          <textarea
            className="textarea"
            style={{ minHeight: 105 }}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Пример: Бинарный поиск — алгоритм поиска в отсортированном массиве за O(log N)..."
          />
        </label>

        {/* Стиль конспекта + Окошко уточнительного промпта ИИ */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm ${style === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setStyle(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Дополнительные пожелания к формату и акцентам
            <textarea
              className="textarea"
              style={{ minHeight: 68 }}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Например: «Сделай акцент на формулах и примерах применения, выдели определения жирным и добавь 5 вопросов для самопроверки к экзамену»"
            />
          </label>
        </div>

        {error && <div role="alert" className="card-subtle" style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)' }}>{error}</div>}
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>Распознавание фото требует Tesseract на сервере. Аудио и видео без расшифровки не анализируются. Диктовка использует распознавание речи браузера и может зависеть от его онлайн-сервисов.</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Карточки повторения SM-2 создаются автоматически вместе с конспектом.
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={busy}>
              Отмена
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || (!file && !rawText.trim())}
              onClick={() => void handleSubmit()}
            >
              {busy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              Сформировать конспект
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
