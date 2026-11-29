import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { get, post, useAsync } from '../api.js';
import { BarChart, ColumnChart, SusGauge, PALETTE } from '../components/charts.jsx';
import { Button, DemoBadge, Empty, ErrorState, Field, Loading, Notice, SeverityBadge, fmt, fmtTime, useToast } from '../components/ui.jsx';
import { SEVERITY } from '../../../shared/metrics.js';

export function useEvaluationList() {
  return useAsync(() => get('/evaluations'), []);
}

export default function Dashboard() {
  const list = useEvaluationList();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const [seeding, setSeeding] = useState(false);
  const evId = params.get('e') || '';
  const taskId = params.get('t') || '';

  // Selección por defecto: la última evaluación (o la recordada).
  useEffect(() => {
    if (!list.data?.length || evId) return;
    const saved = localStorage.getItem('utd.eval');
    const pick = list.data.find((e) => e.id === saved) || list.data[list.data.length - 1];
    setParams({ e: pick.id }, { replace: true });
  }, [list.data, evId, setParams]);

  const detail = useAsync(() => (evId ? Promise.all([get(`/evaluations/${evId}`), get(`/evaluations/${evId}/stats${taskId ? `?task=${taskId}` : ''}`)]) : Promise.resolve(null)), [evId, taskId]);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    if (k === 'e') { next.delete('t'); localStorage.setItem('utd.eval', v); }
    setParams(next);
  };

  const seed = async () => {
    setSeeding(true);
    try { await post('/demo/seed'); toast('Datos de demostración cargados. Recuerda: son ficticios.'); await list.reload(); } catch (e) { toast(e.message, 'error'); } finally { setSeeding(false); }
  };

  if (list.loading) return <Loading label="Cargando evaluaciones" />;
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;

  if (!list.data.length) {
    return (
      <>
        <div className="page-head"><div><h1>Dashboard</h1></div></div>
        <Empty title="Aún no hay evaluaciones" action={<div className="actions" style={{ justifyContent: 'center' }}><Link className="btn primary" to="/evaluaciones?nueva=1">Crear mi primera evaluación</Link><Button loading={seeding} onClick={seed}>Cargar datos de demostración</Button></div>}>
          Crea una evaluación de usabilidad con sus tareas y participantes para ver métricas aquí, o carga datos ficticios de demostración para recorrer el flujo completo.
        </Empty>
      </>
    );
  }

  const [full, filtered] = detail.data || [];
  const ev = full?.evaluation;
  const s = filtered?.stats;
  const tasks = full?.tasks || [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard {ev?.isDemo && <DemoBadge />}</h1>
          <p>Resultados de la evaluación seleccionada: éxito, tiempos, errores, satisfacción y hallazgos.</p>
        </div>
        <div className="actions">
          {ev && <Link className="btn" to={`/evaluaciones/${ev.id}/registro`}>Registrar resultados</Link>}
          {ev && <Link className="btn primary" to={`/backlog?e=${ev.id}`}>Generar backlog con IA</Link>}
        </div>
      </div>

      <section className="card" aria-labelledby="filtros">
        <h2 id="filtros" className="sr-only">Filtros</h2>
        <div className="form-grid">
          <Field label="Evaluación">{(p) => <select {...p} value={evId} onChange={(e) => setParam('e', e.target.value)}>{list.data.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
          <Field label="Tarea" help="Filtra métricas y gráficos por una sola tarea.">{(p) => <select {...p} value={taskId} onChange={(e) => setParam('t', e.target.value)}><option value="">Todas las tareas</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.code} · {t.title}</option>)}</select>}</Field>
        </div>
      </section>

      {detail.loading && <div style={{ marginTop: 16 }}><Loading label="Calculando métricas" /></div>}
      {detail.error && <div style={{ marginTop: 16 }}><ErrorState error={detail.error} onRetry={detail.reload} /></div>}

      {s && !detail.loading && (
        <div className="stack" style={{ marginTop: 16 }}>
          {ev.isDemo && <Notice className="demo-banner">Esta evaluación contiene <strong>datos de demostración ficticios</strong>. No los cites como resultados reales.</Notice>}
          {s.smallSample && s.participants > 0 && <Notice tone="warn">Muestra pequeña ({s.participants} participantes): interpreta los resultados como indicativos.</Notice>}

          {s.attempts === 0 ? (
            <Empty title="Esta evaluación todavía no tiene resultados" action={<Link className="btn primary" to={`/evaluaciones/${ev.id}/registro`}>Registrar el primer resultado</Link>}>
              Agrega tareas y participantes, y luego registra el resultado de cada tarea para ver los indicadores.
            </Empty>
          ) : (
            <>
              <section className="grid kpis" aria-label="Indicadores principales">
                <Kpi label="Éxito de tareas" value={fmt(s.successRate, '%')} hint="Completadas / intentadas" />
                <Kpi label="Mediana de tiempo" value={fmtTime(s.medianSeconds)} hint="Todos los intentos" />
                <Kpi label="Errores por intento" value={fmt(s.meanErrors)} hint={`${s.totalErrors} errores en total`} />
                <Kpi label="Satisfacción (1–5)" value={fmt(s.meanSatisfaction)} hint="Promedio por tarea" />
                <Kpi label="SUS (0–100)" value={fmt(s.sus.mean)} hint={s.sus.n ? `${s.sus.grade.label} · n=${s.sus.n}` : 'Sin cuestionarios'} />
              </section>

              <div className="grid two">
                <section className="card reveal" aria-labelledby="g1">
                  <h2 id="g1">Tasa de éxito por tarea (%)</h2>
                  <BarChart title="Tasa de éxito por tarea" rows={s.byTask.map((t) => ({ label: t.code, title: `${t.code} · ${t.title}`, values: [t.successRate] }))} series={[{ name: 'Éxito', color: PALETTE.single }]} max={100} unit="%" />
                </section>
                <section className="card reveal" aria-labelledby="g2">
                  <h2 id="g2">Mediana de tiempo por tarea (s)</h2>
                  <BarChart title="Mediana de tiempo por tarea en segundos" rows={s.byTask.map((t) => ({ label: t.code, title: `${t.code} · ${t.title}`, values: [t.medianSeconds] }))} series={[{ name: 'Mediana', color: PALETTE.single }]} unit="s" target={s.byTask.map((t) => t.targetSeconds)} />
                </section>
                <section className="card reveal" aria-labelledby="g3">
                  <h2 id="g3">Hallazgos por severidad</h2>
                  {s.findings.total ? <ColumnChart title="Hallazgos por severidad" rows={s.findings.severityDist.map((d) => ({ label: String(d.severity), sub: d.label, value: d.count, color: ['#8c938d', '#8c938d', '#274b7a', '#8a4b00', '#9b1c1c'][d.severity] }))} /> : <p className="muted">Aún no hay hallazgos registrados.</p>}
                </section>
                <section className="card reveal" aria-labelledby="g4">
                  <h2 id="g4">Satisfacción SUS</h2>
                  <SusGauge value={s.sus.mean} />
                  <p className="muted small" style={{ marginTop: 8 }}>{s.sus.n ? `Rango individual: ${fmt(s.sus.min)} a ${fmt(s.sus.max)}. Es una escala de 0 a 100, no un porcentaje.` : 'Registra el cuestionario SUS de los participantes para ver este indicador.'}</p>
                </section>
              </div>

              <section className="card" aria-labelledby="t1">
                <div className="table-wrap">
                  <table>
                    <caption id="t1">Detalle por tarea</caption>
                    <thead><tr><th scope="col">Tarea</th><th scope="col" className="num">Intentos</th><th scope="col" className="num">Éxito</th><th scope="col" className="num">Mediana</th><th scope="col" className="num">Errores (prom.)</th><th scope="col" className="num">Satisfacción</th></tr></thead>
                    <tbody>{s.byTask.map((t) => <tr key={t.taskId}><th scope="row"><strong>{t.code}</strong> · {t.title}</th><td className="num">{t.attempts}</td><td className="num">{fmt(t.successRate, '%')}</td><td className="num">{fmtTime(t.medianSeconds)}</td><td className="num">{fmt(t.meanErrors)}</td><td className="num">{fmt(t.meanSatisfaction)}</td></tr>)}</tbody>
                  </table>
                </div>
              </section>

              <section className="card" aria-labelledby="h1">
                <div className="row spread"><h2 id="h1">Hallazgos principales</h2><Link className="btn sm" to={`/evaluaciones/${ev.id}/hallazgos`}>Ver todos</Link></div>
                {full.findings.length ? (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {[...full.findings].sort((a, b) => b.severity - a.severity).slice(0, 5).map((f) => (
                      <li key={f.id} className="row" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                        <strong>{f.code}</strong><SeverityBadge level={f.severity} /><span>{f.title}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="muted">Todavía no hay hallazgos. Se registran en la pestaña Hallazgos.</p>}
              </section>
            </>
          )}
        </div>
      )}
    </>
  );
}

const Kpi = ({ label, value, hint }) => (
  <div className="card kpi reveal"><span className="label">{label}</span><span className="value">{value}</span><span className="hint">{hint}</span></div>
);
