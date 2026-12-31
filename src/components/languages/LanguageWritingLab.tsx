import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, PenLine, Volume2 } from 'lucide-react';
import type { WorldWritingPrompt } from '../../data/languages/types';
import { speakLangText } from '../../services/multiLangSpeech';

interface LanguageWritingLabProps {
  prompts: WorldWritingPrompt[];
  accentCode: string;
  completedIds: string[];
  accentColor: string;
  onComplete: (id: string) => void;
}

export function LanguageWritingLab({
  prompts,
  accentCode,
  completedIds,
  accentColor,
  onComplete,
}: LanguageWritingLabProps) {
  const [selectedId, setSelectedId] = useState(prompts[0]?.id ?? '');
  const [draft, setDraft] = useState('');
  const [checked, setChecked] = useState(false);
  const [showModel, setShowModel] = useState(false);

  const prompt = prompts.find((p) => p.id === selectedId) ?? prompts[0];
  if (!prompt) return <div className="card-subtle">Письменные задания готовятся.</div>;

  const isCjk = accentCode.startsWith('zh');
  const wordsCount = isCjk
    ? (draft.match(/\p{Script=Han}/gu) ?? []).length
    : draft.trim()
      ? draft.trim().split(/\s+/).length
      : 0;
  const lowDraft = draft.toLowerCase();
  const matchedKeywords = prompt.targetKeywords.filter((k) => lowDraft.includes(k.toLowerCase()));
  const enoughLength = wordsCount >= prompt.minWords;
  const passed = enoughLength && matchedKeywords.length >= Math.max(1, prompt.targetKeywords.length - 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {prompts.map((p) => {
          const active = p.id === prompt.id;
          const done = completedIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
              style={{whiteSpace: 'normal', maxWidth: '100%', height: 'auto', textAlign: 'left', ...(active ? {background: accentColor, borderColor: accentColor} : {})}}
              onClick={() => {
                setSelectedId(p.id);
                setDraft('');
                setChecked(false);
                setShowModel(false);
              }}
            >
              <span className="mono" style={{ opacity: 0.8 }}>{p.level}</span> {p.title} {done ? '✓' : ''}
            </button>
          );
        })}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="badge mono" style={{ background: accentColor, color: '#fff', borderColor: 'transparent' }}>
              {prompt.level}
            </span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Минимум: {prompt.minWords} {isCjk ? 'иероглифов' : 'слов'}
            </span>
          </div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{prompt.title}</h3>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            {prompt.scenario}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Опорные маркеры:</span>
          {prompt.targetKeywords.map((kw) => {
            const hit = lowDraft.includes(kw.toLowerCase());
            return (
              <span key={kw} className={`badge mono ${hit ? 'badge-success' : ''}`} style={{ fontSize: 11.5 }}>
                {hit ? '✓ ' : ''}{kw}
              </span>
            );
          })}
        </div>

        <textarea
          aria-label="Ваш письменный ответ"
          lang={accentCode}
          className="textarea"
          style={{ minHeight: 130, fontSize: 15, lineHeight: 1.6 }}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (checked) setChecked(false);
          }}
          placeholder="Напишите свой ответ здесь…"
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`badge mono ${enoughLength ? 'badge-success' : ''}`}>
            {wordsCount} / {prompt.minWords} {isCjk ? 'иероглифов' : 'слов'}
          </span>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowModel((v) => !v)}
            >
              {showModel ? <EyeOff size={14} /> : <Eye size={14} />}
              {showModel ? 'Скрыть образец' : 'Образец'}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ background: accentColor, borderColor: accentColor }}
              disabled={wordsCount === 0}
              onClick={() => {
                setChecked(true);
                if (passed && !completedIds.includes(prompt.id)) {
                  onComplete(prompt.id);
                }
              }}
            >
              <PenLine size={14} /> Проверить по рубрике
            </button>
          </div>
        </div>

        {checked && (
          <div
            className="card-subtle"
            style={{
              borderColor: passed ? 'var(--success-border)' : 'var(--warning-border)',
              background: passed ? 'var(--success-soft)' : 'var(--warning-soft)',
              fontSize: 13.5,
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={15} color={passed ? 'var(--success)' : 'var(--warning)'} />
              {passed
                ? 'Проверены длина и опорные слова. Смысл, стиль и точность оцените по критериям ниже.'
                : 'Не хватает объёма или опорных слов. Автопроверка не оценивает смысл ответа.'}
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
              {prompt.rubricChecklist.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {showModel && (
          <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 12.5 }}>Пример ответа</strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => speakLangText(prompt.modelAnswer, accentCode, 0.94)}
              >
                <Volume2 size={13} /> Озвучить
              </button>
            </div>
            <div style={{ fontSize: 15, lineHeight: 1.6 }}>{prompt.modelAnswer}</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{prompt.modelTranslationRu}</div>
          </div>
        )}
      </div>
    </div>
  );
}
