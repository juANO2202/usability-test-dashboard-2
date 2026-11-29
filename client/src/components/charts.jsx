// Gráficos SVG propios (sin dependencias). Cada gráfico: título, etiquetas de valor directas
// (no depende solo del color), alternativa textual en tabla visualmente oculta y animación sutil.
import { useId } from 'react';

export const PALETTE = { before: '#8c938d', after: '#163a2c', single: '#163a2c', target: '#9b1c1c' };

/** Barras horizontales agrupadas. rows: [{label, title, values:[n|null, ...]}] */
export function BarChart({ title, rows, series, max, unit = '', decimals = 0, target, desc }) {
  const id = useId();
  const labelW = 44, right = 56, rowH = 18, gap = 6, groupGap = 14;
  const W = 560;
  const barArea = W - labelW - right;
  const groupH = series.length * rowH + (series.length - 1) * gap;
  const H = rows.length * (groupH + groupGap) + 28;
  const m = max ?? Math.max(1, ...rows.flatMap((r) => r.values.filter((v) => v != null)));
  const ticks = 4;
  const f = (v) => (v == null ? '—' : v.toFixed(decimals).replace('.', ',') + (unit ? ` ${unit}` : ''));
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t`} aria-describedby={desc ? `${id}-d` : undefined}>
        <title id={`${id}-t`}>{title}</title>
        {desc && <desc id={`${id}-d`}>{desc}</desc>}
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const x = labelW + (barArea * i) / ticks;
          return (
            <g key={i}>
              <line className="grid-line" x1={x} x2={x} y1={0} y2={H - 22} />
              <text x={x} y={H - 6} fontSize="11" textAnchor="middle">{Math.round((m * i) / ticks)}</text>
            </g>
          );
        })}
        {rows.map((r, ri) => {
          const y0 = ri * (groupH + groupGap) + 4;
          return (
            <g key={r.label}>
              <title>{r.title || r.label}</title>
              <text x={labelW - 8} y={y0 + groupH / 2 + 4} fontSize="12.5" fontWeight="650" textAnchor="end">{r.label}</text>
              {r.values.map((v, si) => {
                const y = y0 + si * (rowH + gap);
                const w = v == null ? 0 : Math.max(2, (v / m) * barArea);
                return (
                  <g key={si}>
                    <rect className="bar" x={labelW} y={y} width={w} height={rowH} rx="3" fill={series[si].color} />
                    <text x={labelW + w + 6} y={y + rowH - 5} fontSize="12" fontWeight="600">{f(v)}</text>
                  </g>
                );
              })}
              {target?.[ri] != null && (() => {
                const tx = labelW + (target[ri] / m) * barArea;
                return <line x1={tx} x2={tx} y1={y0 - 3} y2={y0 + groupH + 3} stroke={PALETTE.target} strokeWidth="2" strokeDasharray="3 2"><title>Objetivo: {target[ri]} {unit}</title></line>;
              })()}
            </g>
          );
        })}
        <line className="axis" x1={labelW} x2={labelW} y1={0} y2={H - 22} />
      </svg>
      {series.length > 1 || target ? (
        <div className="legend" aria-hidden="true">
          {series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}
          {target && <span><i style={{ background: PALETTE.target }} />Tiempo objetivo</span>}
        </div>
      ) : null}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Tarea</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label}><td>{r.title || r.label}</td>{r.values.map((v, i) => <td key={i}>{f(v)}</td>)}</tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Columnas verticales simples (distribución). rows: [{label, value, tone}] */
export function ColumnChart({ title, rows, desc }) {
  const id = useId();
  const W = 420, H = 190, pad = 28, bw = 44;
  const m = Math.max(1, ...rows.map((r) => r.value));
  const step = (W - pad * 2) / rows.length;
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t`}>
        <title id={`${id}-t`}>{title}</title>
        {desc && <desc>{desc}</desc>}
        <line className="axis" x1={pad} x2={W - pad} y1={H - 40} y2={H - 40} />
        {rows.map((r, i) => {
          const h = (r.value / m) * (H - 90);
          const x = pad + i * step + (step - bw) / 2;
          return (
            <g key={r.label}>
              <rect className="bar" x={x} y={H - 40 - h} width={bw} height={Math.max(h, r.value ? 3 : 0)} rx="4" fill={r.color || PALETTE.single} />
              <text x={x + bw / 2} y={H - 46 - h} fontSize="13" fontWeight="700" textAnchor="middle">{r.value}</text>
              <text x={x + bw / 2} y={H - 22} fontSize="11.5" textAnchor="middle">{r.label}</text>
              {r.sub && <text x={x + bw / 2} y={H - 8} fontSize="10" textAnchor="middle" style={{ fill: '#566058' }}>{r.sub}</text>}
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Categoría</th><th>Cantidad</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label}><td>{r.label} {r.sub || ''}</td><td>{r.value}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Medidor SUS 0–100 con referencias (68 = promedio). */
export function SusGauge({ value, label = 'SUS' }) {
  const id = useId();
  const W = 420, H = 64;
  const x = (v) => 10 + (v / 100) * (W - 20);
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${value == null ? 'sin datos' : value} de 100. El promedio de la industria es 68.`}>
        <rect x="10" y="20" width={W - 20} height="14" rx="7" fill="#e5e7e4" />
        {value != null && <rect className="bar" x="10" y="20" width={Math.max(4, x(value) - 10)} height="14" rx="7" fill={PALETTE.single} />}
        <line x1={x(68)} x2={x(68)} y1="12" y2="42" stroke={PALETTE.target} strokeWidth="2" />
        <text x={x(68)} y="56" fontSize="11" textAnchor="middle">Promedio 68</text>
        <text x="10" y="56" fontSize="11">0</text>
        <text x={W - 10} y="56" fontSize="11" textAnchor="end">100</text>
        {value != null && <text x={Math.min(Math.max(x(value), 22), W - 22)} y="14" fontSize="13" fontWeight="700" textAnchor="middle">{String(value).replace('.', ',')}</text>}
      </svg>
    </figure>
  );
}
