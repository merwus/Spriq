import '../learningTools.css';
import {isAiRefusalError} from '../services/aiRefusal';
import { StudyPlaybook } from '../components/StudyPlaybook';
import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Loader2,
  Megaphone,
  Printer,
  RotateCcw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  BUBBLE_SORT_CODE,
  BUBBLE_SORT_FILENAME,
  DefenseBubbleDemo,
} from '../components/DefenseBubbleDemo';
import { generateDefenseQuestions, uploadDefenseDocument } from '../services/api';
import type {
  AppDataState,
  DefenseQuestion,
  DefenseResult,
  DefenseStrictness,
} from '../types';

interface DefensePageProps {
  data: AppDataState;
  onCompleteDefense: (result: DefenseResult) => void;
  onToggleHard: (question: DefenseQuestion) => void;
  onToast: (message: string) => void;
  onOpenPro: () => void;
  resetSignal?: number;
}

const MODE_OPTIONS: Array<{
  id: DefenseStrictness;
  title: string;
  desc: string;
}> = [
  {
    id: 'standard',
    title: 'Стандарт',
    desc: 'Структурное объяснение разделов и уверенная проверка базового понимания работы.',
  },
  {
    id: 'commission',
    title: 'Комиссия',
    desc: 'Жёсткий формат защиты: фокус на обоснованиях, метриках, альтернативах и рисках.',
  },
  {
    id: 'custom',
    title: 'Свой вариант',
    desc: 'Вы сами указываете, к какому формату защиты или собеседования готовитесь.',
  },
];

export function DefensePage({
  data,
  onCompleteDefense,
  onToggleHard,
  onToast,
  onOpenPro,
  resetSignal = 0,
}: DefensePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docName, setDocName] = useState(BUBBLE_SORT_FILENAME);
  const [text, setText] = useState(BUBBLE_SORT_CODE);
  const [mode, setMode] = useState<DefenseStrictness>('standard');
  const [customPrompt, setCustomPrompt] = useState('');
  const [generationIssue,setGenerationIssue]=useState('');
  useEffect(()=>setGenerationIssue(''),[mode,text,customPrompt,resetSignal]);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<DefenseResult | null>(null);
  const generateController=useRef<AbortController|null>(null);
  const uploadController=useRef<AbortController|null>(null);
  useEffect(()=>()=>{generateController.current?.abort();generateController.current=null;uploadController.current?.abort();uploadController.current=null;},[]);
  function cancelGenerate(){
    generateController.current?.abort();generateController.current=null;
    setAnalyzing(false);
  }

  // Правый переключатель/бегунок: Объяснение <-> Защита
  const [viewMode, setViewMode] = useState<'explanation' | 'defense'>('explanation');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [checkedAll, setCheckedAll] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!analyzing && !result) {
      document.documentElement.setAttribute('data-no-scroll', '1');
    } else {
      document.documentElement.removeAttribute('data-no-scroll');
    }
    return () => {
      document.documentElement.removeAttribute('data-no-scroll');
    };
  }, [analyzing, result]);

  useEffect(() => {
    if (!resetSignal) return;
    generateController.current?.abort();generateController.current=null;uploadController.current?.abort();uploadController.current=null;setUploading(false);
    setResult(null);
    setDocName(BUBBLE_SORT_FILENAME);
    setText(BUBBLE_SORT_CODE);
    setMode('standard');
    setCustomPrompt('');
    setViewMode('explanation');
    setSelectedAnswers({});
    setCheckedAll(false);
    setCopied(false);
    setAnalyzing(false);
  }, [resetSignal]);

  const canStart = data.isPro || data.weeklyDefenseUsed < data.weeklyDefenseLimit;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if(!file||generateController.current)return;
    uploadController.current?.abort();const controller=new AbortController();uploadController.current=controller;
    setGenerationIssue('');setUploading(true);
    try {
      const parsed = await uploadDefenseDocument(file,controller.signal);
      if(controller.signal.aborted||uploadController.current!==controller)return;
      setDocName(parsed.documentName);
      setText(parsed.text);
      onToast(parsed.truncated
        ? `Загружена только часть «${parsed.documentName}». Разделите документ, чтобы подготовиться по всему тексту.`
        : `Загружен «${parsed.documentName}» (${parsed.charCount} симв.)`);
    } catch (err) {
      if(!controller.signal.aborted&&uploadController.current===controller)setGenerationIssue((err instanceof Error?err.message:'Ошибка загрузки файла')+' Предыдущий документ не изменён.');
    } finally {
      if(uploadController.current===controller){uploadController.current=null;setUploading(false);if(fileInputRef.current)fileInputRef.current.value='';}
    }
  }

  async function handleGenerate() {
    if(uploadController.current)return;
    if (!canStart) {
      onToast('Лимит бесплатного тарифа исчерпан (2/2 на неделе).');
      return;
    }
    if (text.trim().length < 25) {
      onToast('Добавьте хотя бы несколько предложений текста работы или кода.');
      return;
    }
    if (mode === 'custom' && customPrompt.trim().length < 5) {
      onToast('Опишите, какой вид подготовки вам нужен в поле «Свой вариант».');
      return;
    }

    if(generateController.current)return;
    setGenerationIssue('');
    const controller=new AbortController();generateController.current=controller;
    setAnalyzing(true);
    setResult(null);
    setSelectedAnswers({});
    setCheckedAll(false);
    setViewMode('explanation');
    try{
      const res = await generateDefenseQuestions(docName, text, mode, customPrompt.trim(),controller.signal);
      if(controller.signal.aborted||generateController.current!==controller)return;
      setResult(res);
      onCompleteDefense(res);
    }catch(error){
      if(!controller.signal.aborted&&generateController.current===controller){
        const detail=error instanceof Error?error.message:'Не удалось разобрать материал.';
        setGenerationIssue((isAiRefusalError(error)?'Запрос не выполнен. ':'')+detail);
      }
    }finally{
      if(generateController.current===controller){generateController.current=null;setAnalyzing(false);}
    }
  }

  function buildMarkdown(): string {
    if (!result) return '';
    const lines = [
      `# Спринт-защита: ${docName}`,
      `Режим: ${mode === 'standard' ? 'Стандарт' : mode === 'commission' ? 'Комиссия' : `Свой вариант (${result.customPrompt ?? ''})`}`,
      '',
      '## Объяснение работы по разделам',
    ];
    result.explanationSections.forEach((sec, i) => {
      lines.push(`### ${i + 1}. ${sec.title}`);
      lines.push(sec.summary);
      lines.push('');
    });
    lines.push('## Оцениваемые вопросы защиты (локальные правила)');
    result.quizSections.forEach((sec) => {
      lines.push(`### ${sec.sectionTitle}`);
      sec.questions.forEach((q, qi) => {
        lines.push(`${qi + 1}. **${q.question}**`);
        lines.push(`   Ответ: ${q.options[q.correctIndex]} — ${q.explanation}`);
      });
      lines.push('');
    });
    if(result.aiEngine&&result.aiQuestions?.length){
      lines.push('## Дополнительные открытые вопросы локального ИИ (без оценки)');
      if(result.aiModel)lines.push('Модель: '+result.aiModel);
      result.aiQuestions.forEach((question,index)=>{
        lines.push((index+1)+'. '+question.question);
        lines.push('Фрагмент материала: '+question.referenceAnswer);
        lines.push('Источник: '+question.sourceLocation);
        lines.push('');
      });
    }
    return lines.join('\n');
  }

  async function handleCopyMarkdown() {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      onToast('Конспект скопирован в Markdown');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Не удалось скопировать текст');
    }
  }

  function handleDownloadMarkdown() {
    if (!data.isPro) {
      onToast('Экспорт .md доступен на тарифе Spriq Pro');
      return;
    }
    const blob = new Blob([buildMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spriq-defense-${docName.replace(/\.[^.]+$/, '')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const hardSet = new Set(data.hardQuestions.map((q) => q.id));
  const totalMcq = result
    ? result.quizSections.reduce((s, sec) => s + sec.questions.length, 0)
    : 0;
  const correctMcq = result
    ? result.quizSections.reduce(
        (s, sec) =>
          s +
          sec.questions.filter((q) => selectedAnswers[q.id] === q.correctIndex).length,
        0,
      )
    : 0;

  return (
    <div className="tools-page defense-page">
      <div className="page-header no-print" style={{ marginBottom: 14 }}>
        <div>
          <span className="tools-eyebrow">Подготовка к защите</span>
          <h1 className="page-title">Спринт-защита</h1>
          <p className="page-subtitle" style={{ fontSize: 13 }}>
            Загрузите отчёт, курсовую или код — получите понятное «Объяснение» и тест-тренажёр «Защита».
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            className="badge"
            title="Объяснения и оцениваемые тесты создаются по правилам. При наличии локальной модели добавляются отдельные открытые вопросы."
          >
            Локальные правила + необязательные вопросы ИИ
          </span>
          <span className={`badge ${canStart ? 'badge-accent' : 'badge-warning'}`}>
            <ShieldCheck size={12} />
            {data.isPro
              ? 'Безлимит • Pro'
              : `Free: ${data.weeklyDefenseUsed}/${data.weeklyDefenseLimit} на неделе`}
          </span>
          {result && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setResult(null)}
            >
              <RotateCcw size={14} /> Новый разбор
            </button>
          )}
        </div>
      </div>

      {!analyzing && !result && <StudyPlaybook courseId="defense" />}

      {/* Ввод работы: слева — компактный пример bubble_sort.py + визуализация + демо Q&A (только показ, без скролла на десктопе) */}
      {!analyzing && !result && (
        <div className="defense-entry-grid tools-defense-grid tools-panel-enter">
          <DefenseBubbleDemo
            docName={docName}
            text={text}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Спокойная фирменная кнопка загрузки документа НАД выбором формата */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.py,.js,.ts,.tsx,.sql,.json,.csv,.pdf,.docx"
                onChange={handleFileChange}
                hidden
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  padding: '14px 18px',
                  borderRadius: 'var(--radius-lg)',
                  border: '1.5px solid var(--accent-border)',
                  cursor: uploading ? 'wait' : 'pointer',
                  background: 'var(--accent-soft)',
                  color: 'var(--text)',
                  boxShadow: 'var(--shadow-xs)',
                  transition: 'background-color 160ms ease, border-color 160ms ease',
                  textAlign: 'left',
                }}
              >
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'var(--accent)',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {uploading ? <Loader2 size={20} className="spin" /> : <Upload size={20} />}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15.5, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--accent)' }}>
                    {uploading ? 'Загружаем документ…' : 'Загрузить свой документ'}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    PDF, DOCX, TXT, MD или код • {docName}
                  </span>
                </span>
              </button>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '5px 4px 0' }}>
                TXT, MD и код читаются в браузере; PDF и DOCX — на сервере SPRIQ. При разборе туда отправятся текст работы и ваш запрос.
              </p>
            </div>

            <div className="card" style={{ padding: '14px 16px' }}>
              <h2 className="section-title" style={{ marginBottom: 8 }}>Формат принятия работы</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {MODE_OPTIONS.map((opt) => {
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMode(opt.id)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        background: active ? 'var(--accent-soft)' : 'var(--surface)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>
                        {opt.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {mode === 'custom' && (
                <div style={{ marginTop: 10 }}>
                  <label htmlFor="defense-custom-prompt" style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 5 }}>
                    Уточните, какой вид подготовки вам нужен
                  </label>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 68 }}
                    id="defense-custom-prompt"
                    maxLength={1200}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="Например: Техническое интервью backend-разработчика, фокус на отказоустойчивость и цифры..."
                  />
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: '100%', marginTop: 12, padding: '10px 18px', fontSize: 14.5 }}
                data-testid="defense-generate" onClick={() => void handleGenerate()}
                disabled={!canStart||uploading}
              >
                Разобрать работу
              </button>

              {uploading&&<button type="button" className="btn btn-secondary btn-sm" onClick={()=>{uploadController.current?.abort();uploadController.current=null;setUploading(false);if(fileInputRef.current)fileInputRef.current.value='';setGenerationIssue('Загрузка отменена. Предыдущий документ остаётся выбранным.');}}>Отменить загрузку</button>}
              {generationIssue&&<p role="alert" data-testid="defense-request-issue">{generationIssue}</p>}
              {!canStart && (
                <div className="card-subtle" style={{ marginTop: 12, fontSize: 13 }}>
                  Бесплатный лимит недели (2 разбора) исчерпан.{' '}
                  <button
                    type="button"
                    onClick={onOpenPro}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--accent)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Переключить на Spriq Pro
                  </button>
                </div>
              )}
            </div>

            <div className="card-subtle" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                <Cpu size={14} /> Структурный разбор материала
              </div>
              Разделы, объяснения и тесты с вариантами ответа создаются по локальным правилам. Если доступна локальная ИИ-модель SPRIQ, добавляются открытые вопросы по фактическим фрагментам материала. Они не влияют на баллы.
            </div>
          </div>
        </div>
      )}

      {/* Экран ожидания */}
      {analyzing && (
        <div className="card" style={{ maxWidth: 620, margin: '24px auto', textAlign: 'center', padding: '40px 24px' }}>
          <Loader2 size={32} color="var(--accent)" className="spin" style={{ margin: '0 auto 16px' }} />
          <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Разбираем «{docName}»…</h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            Готовим объяснение и тесты по правилам. Если локальная модель доступна, запрашиваем дополнительные вопросы с указанием источника.
          </p>

          <button type="button" className="btn btn-secondary btn-sm" style={{marginTop:14}} data-testid="defense-cancel" onClick={cancelGenerate}>Отменить разбор</button>
          {!data.isPro && (
            <div className="ad-slot" style={{ marginTop: 28, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
                  <Megaphone size={13} /> Рекламный блок ожидания (Free)
                </span>
                <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  erid: 2VtzquSpriqDemo01
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>
                Блок ожидания во время подготовки материала
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                На тарифе Spriq Pro этот блок полностью отключён.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Результат обработки: справа переключатель/бегунок «Объяснение» <-> «Защита» */}
      {result && !analyzing && (
        <div>
          <div
            className="card no-print"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 14,
              flexWrap: 'wrap',
              marginBottom: 16,
              padding: '14px 18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-accent">{docName}</span>
              <span className="badge">
                {result.mode === 'standard'
                  ? 'Стандарт'
                  : result.mode === 'commission'
                    ? 'Комиссия'
                    : 'Свой вариант'}
              </span>
              <span className="badge mono">{result.explanationSections.length} разд.</span>
              <span className="badge mono">{totalMcq} вопр. с оценкой</span><span className="badge" data-testid="defense-analysis-kind">Объяснения и тесты: правила</span>
            </div>

            {/* Переключатель/бегунок справа: Объяснение <-> Защита */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div
                className="defense-slider"
                role="tablist"
                aria-label="Режим просмотра результата"
              >
                <span
                  className="defense-slider-thumb"
                  style={{
                    transform:
                      viewMode === 'defense' ? 'translateX(100%)' : 'translateX(0%)',
                  }}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'explanation'}
                  className={`defense-slider-btn ${viewMode === 'explanation' ? 'active' : ''}`}
                  onClick={() => setViewMode('explanation')}
                >
                  <BookOpen size={14} /> Объяснение
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'defense'}
                  className={`defense-slider-btn ${viewMode === 'defense' ? 'active' : ''}`}
                  onClick={() => setViewMode('defense')}
                >
                  <ShieldCheck size={14} /> Защита
                </button>
              </div>
            </div>
          </div>

          <div className="no-print" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginBottom: 14, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleCopyMarkdown()}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Скопировано' : 'Копировать MD'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadMarkdown}>
              <Download size={14} /> {data.isPro ? 'Скачать .md' : '.md (Pro)'}
            </button>
            <button type="button" className="btn btn-ink btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Печать / PDF
            </button>
          </div>

          {result.aiEngine&&result.aiQuestions?.length?(<section className="card" data-testid="defense-ai-questions" style={{marginBottom:14,display:'grid',gap:10,minWidth:0}}>
            <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap',alignItems:'center'}}>
              <strong>Дополнительные открытые вопросы · локальный ИИ</strong>
              {result.aiModel&&<span className="badge" data-testid="defense-ai-model" style={{overflowWrap:'anywhere'}}>{result.aiModel}</span>}
            </div>
            <p style={{fontSize:12.5,lineHeight:1.55,margin:0,color:'var(--text-secondary)'}}>Вопросы связаны с проверенными фрагментами вашего материала. Попробуйте ответить своими словами, затем откройте исходный фрагмент. Эти вопросы не входят в оцениваемый тест.</p>
            {result.aiQuestions.map((question,index)=><article className="card-subtle" key={question.id+':'+index} data-testid="defense-ai-question" style={{minWidth:0,overflowWrap:'anywhere'}}>
              <strong style={{fontSize:14}}>{index+1}. {question.question}</strong>
              <details style={{marginTop:7}}><summary style={{cursor:'pointer',fontSize:13,fontWeight:600}}>Показать фрагмент материала</summary>
                <p style={{fontSize:13,lineHeight:1.6,whiteSpace:'pre-wrap',margin:'7px 0'}}>{question.referenceAnswer}</p>
                <small style={{color:'var(--text-secondary)'}}>Источник: {question.sourceLocation}</small>
              </details>
            </article>)}
          </section>):<p className="learning-muted" data-testid="defense-ai-unavailable" style={{fontSize:12,margin:'0 0 12px'}}>Дополнительные вопросы ИИ не получены. Объяснения и тесты по правилам доступны.{result.aiReason?' '+result.aiReason:''}</p>}

          {/* Режим: ОБЪЯСНЕНИЕ */}
          {viewMode === 'explanation' && (
            <div key="explanation" className="tools-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card-subtle" style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Ниже — структурированное объяснение того, что было сделано в работе «{docName}».
                Когда будете готовы проверить себя, переключите бегунок справа на{' '}
                <strong style={{ color: 'var(--text)' }}>«Защита»</strong>.
              </div>

              {result.explanationSections.map((sec, idx) => (
                <article key={sec.id} className="card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span className="badge badge-accent mono">Раздел {idx + 1}</span>
                    <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{sec.title}</h3>
                  </div>
                  <p style={{ fontSize: 14.5, lineHeight: 1.72, margin: '0 0 10px' }}>
                    {sec.summary}
                  </p>
                  {sec.keyPoints.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
                      {sec.keyPoints.map((pt, pIdx) => (
                        <li key={pIdx}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}

          {/* Режим: ЗАЩИТА (несколько вопросов с вариантами ответа на каждый раздел) */}
          {viewMode === 'defense' && (
            <div key="defense" className="tools-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {checkedAll && (
                <div
                  className="card tools-feedback"
                  data-feedback={correctMcq === totalMcq?'correct':'incorrect'}
                  style={{
                    borderColor: correctMcq === totalMcq ? 'var(--success-border)' : 'var(--accent-border)',
                    background: correctMcq === totalMcq ? 'var(--success-soft)' : 'var(--accent-soft)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <strong style={{ fontSize: 15 }}>
                    Результат защиты: {correctMcq} из {totalMcq} правильных ответов (
                    {totalMcq > 0 ? Math.round((correctMcq / totalMcq) * 100) : 0}%)
                  </strong>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSelectedAnswers({});
                      setCheckedAll(false);
                    }}
                  >
                    Пройти заново
                  </button>
                </div>
              )}

              {result.quizSections.map((sec, sIdx) => (
                <section key={sec.sectionId} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge badge-accent mono">Раздел {sIdx + 1}</span>
                      <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{sec.sectionTitle}</h3>
                    </div>
                    <span className="badge mono">{sec.questions.length} вопр.</span>
                  </div>

                  {sec.questions.map((q, qIdx) => {
                    const picked = selectedAnswers[q.id];
                    const bookmarkObj: DefenseQuestion = {
                      id: q.id,
                      question: q.question,
                      referenceAnswer: q.explanation,
                      sourceLocation: sec.sectionTitle,
                      category: 'Защита',
                      documentName: docName,
                    };
                    const isHard = hardSet.has(q.id);

                    return (
                      <div key={q.id} style={{ paddingBottom: qIdx < sec.questions.length - 1 ? 14 : 0, borderBottom: qIdx < sec.questions.length - 1 ? '1px dashed var(--border)' : 'none' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                          <div style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.45 }}>
                            {sIdx + 1}.{qIdx + 1}. {q.question}
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm no-print ${isHard ? 'btn-ink' : 'btn-ghost'}`}
                            onClick={() => onToggleHard(bookmarkObj)}
                          >
                            <Bookmark size={13} fill={isHard ? 'currentColor' : 'none'} />
                            {isHard ? 'На повторе' : 'Сложный'}
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {q.options.map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isRight = optIdx === q.correctIndex;
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                className="tools-answer-motion"
                                data-answer-state={checkedAll?(isPicked?(isRight?'correct':'incorrect'):(isRight?'reference':'idle')):'idle'}
                                aria-pressed={isPicked}
                                onClick={() => {
                                  setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                                  setCheckedAll(false);
                                }}
                                style={{
                                  textAlign: 'left',
                                  padding: '10px 12px',
                                  borderRadius: 'var(--radius-sm)',
                                  fontSize: 13.5,
                                  cursor: 'pointer',
                                  border: `1.5px solid ${
                                    checkedAll
                                      ? isRight
                                        ? 'var(--success)'
                                        : isPicked
                                          ? 'var(--danger)'
                                          : 'var(--border)'
                                      : isPicked
                                        ? 'var(--accent)'
                                        : 'var(--border)'
                                  }`,
                                  background: checkedAll
                                    ? isRight
                                      ? 'var(--success-soft)'
                                      : isPicked
                                        ? 'var(--danger-soft)'
                                        : 'var(--surface)'
                                    : isPicked
                                      ? 'var(--accent-soft)'
                                      : 'var(--surface)',
                                }}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>

                        {checkedAll && (
                          <div style={{ marginTop: 8, fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'flex-start', color: picked === q.correctIndex ? 'var(--success)' : 'var(--danger)' }}>
                            {picked === q.correctIndex ? <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} /> : <XCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />}
                            <span>{q.explanation}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              ))}

              <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => setCheckedAll(true)}
                >
                  Проверить ответы защиты
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
