import { useState } from 'react';
import { Calculator } from 'lucide-react';

export function SystemDesignCalculator() {
  const [dauM, setDauM] = useState(5); // миллионов DAU
  const [reqPerUser, setReqPerUser] = useState(25); // запросов в день
  const [writePercent, setWritePercent] = useState(15); // % записей
  const [payloadKb, setPayloadKb] = useState(4); // средний размер JSON/события (КБ)
  const [years, setYears] = useState(5);

  const totalReqPerDay = dauM * 1_000_000 * reqPerUser;
  const avgQps = totalReqPerDay / 86_400;
  const peakQps = avgQps * 3;
  const writeQps = avgQps * (writePercent / 100);
  const readQps = avgQps - writeQps;
  const bandwidthMbps = (peakQps * payloadKb * 8) / 1024;
  const storagePerDayGb = (totalReqPerDay * (writePercent / 100) * payloadKb) / (1024 * 1024);
  const storageTotalTb = (storagePerDayGb * 365 * years) / 1024;

  const fmt = (n: number, digits = 0) =>
    n.toLocaleString('ru-RU', { maximumFractionDigits: digits });

  return (
    <div className="card learning-widget load-calculator">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <span className="learning-track-icon"><Calculator size={23}/></span>
        <div>
          <span className="learning-kicker">ИНТЕРАКТИВНЫЙ РАСЧЁТ</span><strong className="learning-widget-title">Калькулятор оценок нагрузки (Back-of-the-Envelope)</strong>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Быстрый расчёт QPS, полосы пропускания и объёма диска для собеседований и архитектуры
          </div>
        </div>
      </div>

      <div className="grid-3 load-calculator-inputs" style={{ gap: 10, marginBottom: 14 }}>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          DAU (млн пользователей)
          <input className="input mono" type="number" min={0.1} step={0.5} value={dauM} onChange={(e) => setDauM(Math.max(0.1, Number(e.target.value) || 0.1))} style={{ marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          Запросов на пользователя / день
          <input className="input mono" type="number" min={1} value={reqPerUser} onChange={(e) => setReqPerUser(Math.max(1, Number(e.target.value) || 1))} style={{ marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          Доля записей (Writes, %)
          <input className="input mono" type="number" min={1} max={100} value={writePercent} onChange={(e) => setWritePercent(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} style={{ marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          Средний payload (КБ)
          <input className="input mono" type="number" min={0.5} step={0.5} value={payloadKb} onChange={(e) => setPayloadKb(Math.max(0.5, Number(e.target.value) || 0.5))} style={{ marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          Срок хранения (лет)
          <input className="input mono" type="number" min={1} max={20} value={years} onChange={(e) => setYears(Math.max(1, Number(e.target.value) || 1))} style={{ marginTop: 4 }} />
        </label>
      </div>

      <div className="grid-4 load-calculator-results" aria-live="polite" aria-label="Результаты расчёта" style={{ gap: 10 }}>
        <div className="card-subtle">
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Avg QPS</div>
          <strong key={avgQps} className="mono learning-value-change" style={{ fontSize: 18, color: 'var(--accent)' }}>{fmt(avgQps)}</strong>
        </div>
        <div className="card-subtle">
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Peak QPS (×3)</div>
          <strong key={peakQps} className="mono learning-value-change" style={{ fontSize: 18 }}>{fmt(peakQps)}</strong>
        </div>
        <div className="card-subtle">
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Read / Write QPS</div>
          <strong key={`${readQps}:${writeQps}`} className="mono learning-value-change" style={{ fontSize: 14.5 }}>{fmt(readQps)} / {fmt(writeQps)}</strong>
        </div>
        <div className="card-subtle">
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Трафик пик / Диск ({years} г.)</div>
          <strong key={`${bandwidthMbps}:${storageTotalTb}`} className="mono learning-value-change" style={{ fontSize: 14.5 }}>{fmt(bandwidthMbps, 1)} Мбит/с • {fmt(storageTotalTb, 1)} ТБ</strong>
        </div>
      </div>
    </div>
  );
}
