import { ArrowRight, BookOpen, Headphones, PenLine } from 'lucide-react';
import { WORLD_LANGS_META, type WorldLangId } from '../../data/languages/types';
import './languageWorkspace.css';

interface LanguageHubProps {
  onSelect: (langId: WorldLangId) => void;
  enLessonsDone: number;
  enLessonsTotal: number;
  otherStats: Record<Exclude<WorldLangId, 'en'>, { done: number; total: number }>;
}

const descriptions: Record<WorldLangId, string> = {
  en: 'Повседневная речь, академический английский и рабочее общение. От первых фраз до свободной аргументации.',
  de: 'Знакомство, жизнь в Германии, грамматика падежей и точный деловой язык.',
  fr: 'Живые ситуации, связная речь и письмо. От приветствий до анализа нескольких источников.',
  es: 'Общение в путешествиях, бытовых и рабочих ситуациях; аргументация и нюансы речи.',
  zh: 'Путунхуа: тоны, пиньинь, иероглифы, счётные слова и практические ситуации HSK.',
};

export function LanguageHub({
  onSelect, enLessonsDone, enLessonsTotal, otherStats,
}: LanguageHubProps) {
  const started = (enLessonsDone > 0 ? 1 : 0) + Object.values(otherStats).filter(s => s.done > 0).length;
  return (
    <section className="language-workspace lang-hub" aria-label="Каталог иностранных языков">
      <header className="lang-hub-hero">
        <span className="lang-kicker">Учебная студия · языки</span>
        <h1 className="lang-display">Иностранные языки</h1>
        <p>Пять самостоятельных маршрутов: короткие уроки, лексика в контексте, чтение, письмо и речевая практика.</p>
        <div className="lang-hub-meta" aria-label="Что доступно в языковой студии">
          <span><BookOpen size={15}/> Грамматика и словарь</span>
          <span><Headphones size={15}/> Диалоги и аудирование</span>
          <span><PenLine size={15}/> Самостоятельная практика</span>
        </div>
      </header>

      <div className="lang-section-intro">
        <h2>Выберите язык</h2>
        <p>{started > 0 ? `Начато маршрутов: ${started} из 5. Продолжайте с сохранённого результата или откройте новый курс.` : 'Начните с вводной ступени или определите стартовый уровень в курсе.'}</p>
      </div>
      <div className="lang-hub-grid">
        {WORLD_LANGS_META.map(lang => {
          const stats = lang.id === 'en' ? { done: enLessonsDone, total: enLessonsTotal } : otherStats[lang.id];
          const pct = stats.total > 0 ? Math.min(100, Math.round(stats.done / stats.total * 100)) : 0;
          return (
            <button type="button" className="card card-interactive lang-catalog-card" key={lang.id} onClick={() => onSelect(lang.id)}
              aria-label={`${lang.name}, ${lang.frameworkLabel}, ${stats.done} из ${stats.total} уроков завершено`}>
              <div className="lang-catalog-top">
                <span className="lang-code" aria-hidden="true">{lang.codeBadge}</span>
                <span className="badge lang-level mono">{lang.frameworkLabel}</span>
              </div>
              <div>
                <div className="lang-native" lang={lang.id}>{lang.nativeName}</div>
                <div className="lang-catalog-ru">{lang.name}</div>
              </div>
              <p className="lang-catalog-desc">{descriptions[lang.id]}</p>
              <div className="lang-catalog-bottom">
                <div className="progress-track" role="progressbar" aria-label={`Прогресс — ${lang.name}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="progress-fill" style={{width: pct+'%'}}/>
                </div>
                <div className="lang-catalog-foot">
                  <span>{stats.done > 0 ? `${stats.done}/${stats.total} уроков · ${pct}%` : `${stats.total} уроков · готов к старту`}</span>
                  <span className="lang-catalog-link">{stats.done > 0 ? 'Продолжить' : 'Начать'} <ArrowRight size={15}/></span>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  );
}
