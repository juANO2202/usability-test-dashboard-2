import { useState } from 'react';
import { get, useAsync } from '../api.js';
import { DemoBadge, Empty, ErrorState, Field, Loading, SeverityBadge, StatusBadge, fmt } from '../components/ui.jsx';

export default function Traceability() {
  const q = useAsync(() => get('/traceability'), []);
  const [status, setStatus] = useState('');
  if (q.loading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const rows = q.data.filter((r) => !status || r.status === status);
  return (
    <>
      <div className="page-head"><div><h1>Matriz de trazabilidad</h1><p>Hallazgo → historia del backlog → mejora implementada → validación con datos. Una mejora solo cuenta como validada si hay una evaluación final que la respalda.</p></div></div>
      {!q.data.length ? <Empty title="Aún no hay hallazgos">Registra hallazgos en una evaluación para ver cómo se conectan con el backlog y las mejoras.</Empty> : (
        <section className="card">
          <div style={{ maxWidth: 260, marginBottom: 12 }}><Field label="Filtrar por estado">{(p) => <select {...p} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option><option>abierto</option><option>en progreso</option><option>corregido</option><option>validado</option></select>}</Field></div>
          <div className="table-wrap"><table>
            <caption className="sr-only">Trazabilidad entre hallazgos, backlog, mejoras y validación</caption>
            <thead><tr><th scope="col">Hallazgo</th><th scope="col">Severidad</th><th scope="col">Historia (backlog)</th><th scope="col">Mejora y referencia</th><th scope="col">Validación (éxito de la tarea)</th><th scope="col">Estado</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" style={{ minWidth: 220 }}>{r.code} {r.isDemo && <DemoBadge />}<div style={{ fontWeight: 500 }}>{r.title}</div><div className="muted small">{r.heuristic}</div></th>
                <td><SeverityBadge level={r.severity} /></td>
                <td>{r.backlog ? <span>{r.backlog.id} <span className="muted small">({r.backlog.status})</span></span> : <span className="muted">Sin generar</span>}</td>
                <td style={{ minWidth: 220 }}>{r.improvement || <span className="muted">Pendiente</span>}<div className="small muted">{r.reference ? (/^https?:/.test(r.reference) ? <a href={r.reference} target="_blank" rel="noreferrer">{r.reference}</a> : r.reference) : 'Sin referencia a issue/commit'}</div></td>
                <td>{r.validation?.before && r.validation?.after ? <span>{fmt(r.validation.before.successRate, '%')} → <strong>{fmt(r.validation.after.successRate, '%')}</strong><div className="muted small">{r.validation.before.code}; {r.validation.evaluation}</div></span> : <span className="muted">Sin validar</span>}</td>
                <td><StatusBadge status={r.status} /></td>
              </tr>))}</tbody>
          </table></div>
        </section>
      )}
    </>
  );
}
