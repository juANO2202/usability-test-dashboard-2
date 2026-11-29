import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { get, useAsync } from '../api.js';
import { BarChart, PALETTE } from '../components/charts.jsx';
import { DemoBadge, Empty, ErrorState, Field, Icon, Loading, Notice, fmt } from '../components/ui.jsx';

export default function Compare() {
  const list = useAsync(() => get('/evaluations'), []);
  const [params, setParams] = useSearchParams();
  const base = params.get('base') || '';
  const target = params.get('target') || '';

  useEffect(() => {
    if (!list.data || (base && target)) return;
    const fin = [...list.data].reverse().find((e) => e.version === 'final' && e.baselineId) || [...list.data].reverse().find((e) => e.version === 'final');
    const ini = (fin && list.data.find((e) => e.id === fin.baselineId)) || list.data.find((e) => e.version === 'inicial');
    if (fin && ini) setParams({ base: ini.id, target: fin.id }, { replace: true });
  }, [list.data, base, target, setParams]);

  const cmp = useAsync(() => (base && target ? get(`/compare?base=${base}&target=${target}`) : Promise.resolve(null)), [base, target]);

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (list.data.length < 2) return <Empty title="Se necesitan dos evaluaciones" action={<Link className="btn primary" to="/evaluaciones">Ir a Evaluaciones</Link>}>Para comparar crea una evaluación inicial y otra final (después de aplicar las mejoras), con tareas equivalentes.</Empty>;

  const c = cmp.data;
  const set = (k) => (e) => setParams({ base, target, [k]: e.target.value });
  return (
    <>
      <div className="page-head"><div><h1>Comparación inicial vs. final</h1><p>Mismas tareas, mismas métricas. Las diferencias se muestran con su contexto y sus limitaciones.</p></div></div>
      <section className="card"><h2 className="sr-only">Selección</h2>
        <div className="form-grid">
          <Field label="Evaluación inicial (línea base)">{(p) => <select {...p} value={base} onChange={set('base')}><option value="">Selecciona…</option>{list.data.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}</Field>
          <Field label="Evaluación final">{(p) => <select {...p} value={target} onChange={set('target')}><option value="">Selecciona…</option>{list.data.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}</Field>
        </div>
      </section>
      {cmp.loading && <div style={{ marginTop: 16 }}><Loading /></div>}
      {cmp.error && <div style={{ marginTop: 16 }}><ErrorState error={cmp.error} onRetry={cmp.reload} /></div>}
      {c && !cmp.loading && (
        <div className="stack" style={{ marginTop: 16 }}>
          {(c.base.isDemo || c.target.isDemo) && <Notice className="demo-banner">Comparación con <strong>datos de demostración ficticios</strong> <DemoBadge />. No es evidencia real de mejora.</Notice>}
          <section className="card" aria-labelledby="m">
            <h2 id="m">Métricas globales</h2>
            <div className="table-wrap"><table>
              <thead><tr><th scope="col">Indicador</th><th scope="col" className="num">Inicial (n={c.base.stats.participants})</th><th scope="col" className="num">Final (n={c.target.stats.participants})</th><th scope="col" className="num">Cambio</th><th scope="col">Resultado</th></tr></thead>
              <tbody>{c.metrics.map((m) => (
                <tr key={m.key}><th scope="row">{m.label}</th><td className="num">{fmt(m.from, m.unit)}</td><td className="num">{fmt(m.to, m.unit)}</td>
                  <td className="num">{m.delta == null ? '—' : `${m.delta > 0 ? '+' : ''}${String(m.delta).replace('.', ',')}${m.unit}${m.pct != null ? ` (${m.pct > 0 ? '+' : ''}${String(m.pct).replace('.', ',')} %)` : ''}`}</td>
                  <td>{m.improved == null ? '—' : m.improved ? <span className="badge good"><Icon name="check" />Mejora</span> : m.delta === 0 ? <span className="badge neutral">Sin cambio</span> : <span className="badge bad"><Icon name="alert" />Empeora</span>}</td></tr>
              ))}</tbody>
            </table></div>
            <p className="muted small" style={{ marginTop: 8 }}>SUS: escala 0–100 (no es un porcentaje). Tiempo: mediana de todos los intentos. Éxito: tarea completada sin ayuda.</p>
          </section>

          <div className="grid two">
            <section className="card" aria-labelledby="c1"><h2 id="c1">Éxito por tarea (%)</h2>
              <BarChart title="Tasa de éxito por tarea, inicial frente a final" max={100} unit="%" series={[{ name: 'Inicial', color: PALETTE.before }, { name: 'Final', color: PALETTE.after }]} rows={c.tasks.map((t) => ({ label: t.code, title: `${t.code} · ${t.title}`, values: [t.before?.successRate ?? null, t.after?.successRate ?? null] }))} />
            </section>
            <section className="card" aria-labelledby="c2"><h2 id="c2">Mediana de tiempo por tarea (s)</h2>
              <BarChart title="Mediana de tiempo por tarea, inicial frente a final" unit="s" series={[{ name: 'Inicial', color: PALETTE.before }, { name: 'Final', color: PALETTE.after }]} rows={c.tasks.map((t) => ({ label: t.code, title: `${t.code} · ${t.title}`, values: [t.before?.medianSeconds ?? null, t.after?.medianSeconds ?? null] }))} />
            </section>
          </div>

          <section className="card" aria-labelledby="lim">
            <h2 id="lim">Contexto y limitaciones</h2>
            {c.limitations.length ? <ul>{c.limitations.map((l) => <li key={l}>{l}</li>)}</ul> : <p>Mismo tamaño de muestra y tareas equivalentes.</p>}
            <p className="muted small">Una diferencia entre dos muestras pequeñas no prueba por sí sola que el rediseño la causó; acompáñala con la trazabilidad hallazgo → mejora → validación.</p>
            <Link className="btn sm" to="/trazabilidad" style={{ marginTop: 8 }}>Ver trazabilidad</Link>
          </section>
        </div>
      )}
    </>
  );
}
