import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ApiError, del, get, post, put, useAsync } from '../api.js';
import { Button, ConfirmDialog, DemoBadge, Empty, ErrorState, Field, Icon, Loading, Notice, SeverityBadge, StatusBadge, fmt, useToast } from '../components/ui.jsx';
import Audit from './Audit.jsx';
import { HEURISTICS, SEVERITY, SUS_QUESTIONS, susGrade, susScore } from '../../../shared/metrics.js';

export default function EvaluationDetail() {
  const { id } = useParams();
  const q = useAsync(() => get(`/evaluations/${id}`), [id]);
  if (q.loading && !q.data) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const d = q.data;
  const tabs = [['plan', 'Plan'], ['tareas', `Tareas (${d.tasks.length})`], ['participantes', `Participantes (${d.participants.length})`], ['registro', 'Registro'], ['sus', 'SUS'], ['hallazgos', `Hallazgos (${d.findings.length})`], ['auditoria', 'Auditoría y propuesta']];
  return (
    <>
      <div className="page-head">
        <div>
          <p className="small"><Link to="/evaluaciones">Evaluaciones</Link> / </p>
          <h1>{d.evaluation.name} {d.evaluation.isDemo && <DemoBadge />}</h1>
        </div>
        <div className="actions"><Link className="btn" to={`/resultados?e=${id}`}>Ver resultados</Link><Link className="btn primary" to={`/backlog?e=${id}`}>Backlog con IA</Link></div>
      </div>
      <nav className="tabs" aria-label="Secciones de la evaluación">
        {tabs.map(([to, label]) => <NavLink key={to} to={`/evaluaciones/${id}/${to}`}>{label}</NavLink>)}
      </nav>
      <Routes>
        <Route index element={<Navigate to="plan" replace />} />
        <Route path="plan" element={<Plan d={d} reload={q.reload} />} />
        <Route path="tareas" element={<Tasks d={d} reload={q.reload} />} />
        <Route path="participantes" element={<Participants d={d} reload={q.reload} />} />
        <Route path="registro" element={<Register d={d} reload={q.reload} />} />
        <Route path="sus" element={<Sus d={d} reload={q.reload} />} />
        <Route path="hallazgos" element={<Findings d={d} reload={q.reload} />} />
        <Route path="auditoria" element={<Audit d={d} />} />
      </Routes>
    </>
  );
}

/* Utilidad: formulario con errores por campo devueltos por la API. */
function useSubmit(fn, { onOk, okMessage }) {
  const toast = useToast();
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true); setErrors({});
    try { const r = await fn(); if (okMessage) toast(okMessage); onOk?.(r); }
    catch (err) {
      if (err instanceof ApiError && err.fields && Object.keys(err.fields).length) { setErrors(err.fields); setTimeout(() => document.querySelector('form [aria-invalid="true"]')?.focus(), 80); }
      else toast(err.message, 'error');
    } finally { setBusy(false); }
  };
  return { errors, busy, submit, setErrors };
}
const ErrSummary = ({ errors }) => Object.keys(errors).length ? <Notice tone="bad" style={{ marginBottom: 12 }}>Revisa {Object.keys(errors).length} campo(s): los mensajes están bajo cada campo.</Notice> : null;

/* ---------------- Plan ---------------- */
function Plan({ d, reload }) {
  const e = d.evaluation;
  const [f, setF] = useState({ name: e.name, objective: e.objective, scope: e.scope, successCriteria: e.successCriteria, method: e.method, status: e.status, version: e.version });
  const { errors, busy, submit } = useSubmit(() => put(`/evaluations/${e.id}`, f), { okMessage: 'Plan guardado.', onOk: reload });
  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value });
  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="plan-t">
      <h2 id="plan-t">Plan de evaluación</h2>
      <ErrSummary errors={errors} />
      <div className="form-grid">
        <Field label="Nombre" error={errors.name}>{(p) => <input type="text" {...p} value={f.name} onChange={set('name')} />}</Field>
        <Field label="Estado">{(p) => <select {...p} value={f.status} onChange={set('status')}><option>planificada</option><option>en curso</option><option>cerrada</option></select>}</Field>
        <Field label="Objetivo" error={errors.objective} full>{(p) => <textarea {...p} value={f.objective} onChange={set('objective')} />}</Field>
        <Field label="Alcance" full>{(p) => <textarea {...p} value={f.scope} onChange={set('scope')} />}</Field>
        <Field label="Método y condiciones" full help="Ej.: prueba moderada, pensamiento en voz alta, equipo, ubicación.">{(p) => <textarea {...p} value={f.method} onChange={set('method')} />}</Field>
        <Field label="Criterios de éxito y medición" full>{(p) => <textarea {...p} value={f.successCriteria} onChange={set('successCriteria')} />}</Field>
      </div>
      <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit" loading={busy}>Guardar plan</Button></div>
    </form>
  );
}

/* ---------------- Tareas ---------------- */
function Tasks({ d, reload }) {
  const [f, setF] = useState({ title: '', description: '', successCriteria: '', targetSeconds: '' });
  const [rm, setRm] = useState(null);
  const { errors, busy, submit } = useSubmit(() => post(`/evaluations/${d.evaluation.id}/tasks`, { ...f, targetSeconds: f.targetSeconds === '' ? null : Number(f.targetSeconds) }), { okMessage: 'Tarea agregada.', onOk: () => { setF({ title: '', description: '', successCriteria: '', targetSeconds: '' }); reload(); } });
  const toast = useToast();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="stack">
      <section className="card" aria-labelledby="tl">
        <h2 id="tl">Guía de tareas</h2>
        {!d.tasks.length ? <p className="muted">Aún no hay tareas. Define al menos una con su criterio de éxito.</p> : (
          <div className="table-wrap"><table><thead><tr><th scope="col">Código</th><th scope="col">Tarea</th><th scope="col">Criterio de éxito</th><th scope="col" className="num">Objetivo</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>{d.tasks.map((t) => <tr key={t.id}><th scope="row">{t.code}</th><td><strong>{t.title}</strong><div className="muted small">{t.description}</div></td><td>{t.successCriteria}</td><td className="num">{t.targetSeconds ? `${t.targetSeconds} s` : '—'}</td><td><Button size="sm" variant="ghost" icon="trash" aria-label={`Eliminar tarea ${t.code}`} onClick={() => setRm(t)} /></td></tr>)}</tbody></table></div>
        )}
      </section>
      <form className="card" onSubmit={submit} noValidate aria-labelledby="nt">
        <h2 id="nt">Agregar tarea</h2><ErrSummary errors={errors} />
        <div className="form-grid">
          <Field label="Título de la tarea" error={errors.title}>{(p) => <input type="text" {...p} value={f.title} onChange={set('title')} placeholder="Ej.: Exportar el reporte de resultados" />}</Field>
          <Field label="Tiempo objetivo (segundos)" error={errors.targetSeconds} help="Opcional. Se dibuja como referencia en el dashboard.">{(p) => <input type="number" inputMode="numeric" min="1" {...p} value={f.targetSeconds} onChange={set('targetSeconds')} />}</Field>
          <Field label="Escenario / descripción" full>{(p) => <textarea {...p} value={f.description} onChange={set('description')} placeholder="Lo que se le dirá al participante, sin guiarlo." />}</Field>
          <Field label="Criterio de éxito" error={errors.successCriteria} full>{(p) => <input type="text" {...p} value={f.successCriteria} onChange={set('successCriteria')} placeholder="¿Cómo sabemos que la completó sin ayuda?" />}</Field>
        </div>
        <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit" icon="plus" loading={busy}>Agregar tarea</Button></div>
      </form>
      <ConfirmDialog open={!!rm} danger title="Eliminar tarea" confirmLabel="Eliminar" onCancel={() => setRm(null)} onConfirm={async () => { try { await del(`/evaluations/${d.evaluation.id}/tasks/${rm.id}`); toast('Tarea eliminada.'); } catch (e) { toast(e.message, 'error'); } setRm(null); reload(); }}>Se eliminará {rm?.code} y todos sus resultados registrados.</ConfirmDialog>
    </div>
  );
}

/* ---------------- Participantes ---------------- */
function Participants({ d, reload }) {
  const blank = { profile: '', experience: '', consent: false, notes: '' };
  const [f, setF] = useState(blank);
  const [rm, setRm] = useState(null);
  const toast = useToast();
  const { errors, busy, submit } = useSubmit(() => post(`/evaluations/${d.evaluation.id}/participants`, f), { okMessage: 'Participante registrado.', onOk: () => { setF(blank); reload(); } });
  return (
    <div className="stack">
      <Notice>Los participantes se registran <strong>solo con un código</strong> (P01, P02…). No guardes nombres, correos ni datos de contacto.</Notice>
      <section className="card" aria-labelledby="pl">
        <h2 id="pl">Participantes</h2>
        {!d.participants.length ? <p className="muted">Aún no hay participantes. Se recomienda un mínimo de 5 por versión.</p> : (
          <div className="table-wrap"><table><thead><tr><th scope="col">Código</th><th scope="col">Perfil</th><th scope="col">Experiencia</th><th scope="col">Consentimiento</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>{d.participants.map((p) => <tr key={p.id}><th scope="row">{p.code}</th><td>{p.profile}</td><td>{p.experience}</td><td><span className="badge good"><Icon name="check" />Firmado</span></td><td><Button size="sm" variant="ghost" icon="trash" aria-label={`Eliminar participante ${p.code}`} onClick={() => setRm(p)} /></td></tr>)}</tbody></table></div>
        )}
      </section>
      <form className="card" onSubmit={submit} noValidate aria-labelledby="np">
        <h2 id="np">Registrar participante</h2><ErrSummary errors={errors} />
        <div className="form-grid">
          <Field label="Perfil (sin datos personales)" error={errors.profile}>{(p) => <input type="text" {...p} value={f.profile} onChange={(e) => setF({ ...f, profile: e.target.value })} placeholder="Ej.: Estudiante de 5.º semestre" />}</Field>
          <Field label="Experiencia con herramientas similares" error={errors.experience}>{(p) => <select {...p} value={f.experience} onChange={(e) => setF({ ...f, experience: e.target.value })}><option value="">Selecciona…</option><option>Baja</option><option>Media</option><option>Alta</option></select>}</Field>
          <div className="full field">
            <label className="check"><input type="checkbox" checked={f.consent} aria-invalid={errors.consent ? 'true' : undefined} aria-describedby={errors.consent ? 'consent-e' : undefined} onChange={(e) => setF({ ...f, consent: e.target.checked })} /><span>El participante leyó y firmó el consentimiento informado y aceptó que su sesión se registre de forma anónima.</span></label>
            {errors.consent && <span className="err" id="consent-e" role="alert"><Icon name="alert" width="16" height="16" />{errors.consent}</span>}
          </div>
        </div>
        <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit" icon="plus" loading={busy}>Registrar</Button></div>
      </form>
      <ConfirmDialog open={!!rm} danger title="Eliminar participante" confirmLabel="Eliminar" onCancel={() => setRm(null)} onConfirm={async () => { try { await del(`/evaluations/${d.evaluation.id}/participants/${rm.id}`); toast('Participante eliminado.'); } catch (e) { toast(e.message, 'error'); } setRm(null); reload(); }}>Se eliminarán {rm?.code}, sus resultados y su SUS.</ConfirmDialog>
    </div>
  );
}

/* ---------------- Registro ---------------- */
const Scale = ({ name, value, onChange, from = 1, to = 5, labelFor, invalid }) => (
  <div className="segmented" role="radiogroup" aria-label={labelFor}>
    {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
      <label key={n}><input type="radio" name={name} value={n} aria-invalid={invalid && n === from ? 'true' : undefined} checked={Number(value) === n} onChange={() => onChange(n)} /><span>{n}</span></label>
    ))}
  </div>
);

function Register({ d, reload }) {
  const toast = useToast();
  const [f, setF] = useState({ participantId: '', taskId: '', success: null, seconds: '', errors: '0', satisfaction: 0, notes: '' });
  const existing = useMemo(() => d.results.find((r) => r.participantId === f.participantId && r.taskId === f.taskId), [d.results, f.participantId, f.taskId]);
  useEffect(() => { if (existing) setF((x) => ({ ...x, success: existing.success, seconds: String(existing.seconds), errors: String(existing.errors), satisfaction: existing.satisfaction, notes: existing.notes || '' })); }, [existing]);
  const { errors, busy, submit } = useSubmit(() => {
    const local = {};
    if (!f.participantId) local.participantId = 'Selecciona un participante.';
    if (!f.taskId) local.taskId = 'Selecciona una tarea.';
    if (f.success === null) local.success = 'Indica si la tarea fue completada con éxito.';
    if (f.seconds === '') local.seconds = 'Ingresa el tiempo en segundos (0 a 7200).';
    if (!f.satisfaction) local.satisfaction = 'Elige la satisfacción de 1 a 5.';
    if (Object.keys(local).length) throw new ApiError('Revisa los campos.', 400, local);
    return post(`/evaluations/${d.evaluation.id}/results`, { ...f, seconds: f.seconds, errors: f.errors, satisfaction: f.satisfaction || '' });
  }, {
    okMessage: 'Resultado guardado.',
    onOk: () => {
      const idx = d.tasks.findIndex((t) => t.id === f.taskId);
      const next = d.tasks[idx + 1];
      setF({ participantId: f.participantId, taskId: next ? next.id : '', success: null, seconds: '', errors: '0', satisfaction: 0, notes: '' });
      reload();
    },
  });
  if (!d.tasks.length || !d.participants.length) {
    return <Empty title="Falta información para registrar" action={<div className="actions" style={{ justifyContent: 'center' }}>{!d.tasks.length && <Link className="btn" to="../tareas">Agregar tareas</Link>}{!d.participants.length && <Link className="btn" to="../participantes">Agregar participantes</Link>}</div>}>Necesitas al menos una tarea y un participante para registrar resultados.</Empty>;
  }
  const cell = (p, t) => d.results.find((r) => r.participantId === p.id && r.taskId === t.id);
  return (
    <div className="stack">
      <form className="card" onSubmit={submit} noValidate aria-labelledby="rg">
        <h2 id="rg">Registrar resultado de una tarea</h2><ErrSummary errors={errors} />
        <div className="form-grid">
          <Field label="Participante" error={errors.participantId}>{(p) => <select {...p} value={f.participantId} onChange={(e) => setF({ ...f, participantId: e.target.value })}><option value="">Selecciona…</option>{d.participants.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.profile}</option>)}</select>}</Field>
          <Field label="Tarea" error={errors.taskId}>{(p) => <select {...p} value={f.taskId} onChange={(e) => setF({ ...f, taskId: e.target.value })}><option value="">Selecciona…</option>{d.tasks.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.title}</option>)}</select>}</Field>
          <div className="field"><span className="lbl" id="succ-l">¿Completó la tarea sin ayuda?</span>
            <div className="segmented" role="radiogroup" aria-labelledby="succ-l"><label><input type="radio" name="succ" aria-invalid={errors.success ? 'true' : undefined} checked={f.success === true} onChange={() => setF({ ...f, success: true })} /><span>Sí</span></label><label><input type="radio" name="succ" checked={f.success === false} onChange={() => setF({ ...f, success: false })} /><span>No</span></label></div>
            {errors.success && <span className="err" role="alert"><Icon name="alert" width="16" height="16" />{errors.success}</span>}
          </div>
          <Field label="Tiempo (segundos)" error={errors.seconds}>{(p) => <input type="number" inputMode="numeric" min="0" {...p} value={f.seconds} onChange={(e) => setF({ ...f, seconds: e.target.value })} />}</Field>
          <Field label="Errores cometidos" error={errors.errors} help="Acciones incorrectas o desvíos.">{(p) => <input type="number" inputMode="numeric" min="0" {...p} value={f.errors} onChange={(e) => setF({ ...f, errors: e.target.value })} />}</Field>
          <div className="field"><span className="lbl" id="sat-l">Satisfacción con la tarea (1 muy difícil – 5 muy fácil)</span>
            <Scale name="sat" invalid={!!errors.satisfaction} value={f.satisfaction} onChange={(n) => setF({ ...f, satisfaction: n })} labelFor="Satisfacción de 1 a 5" />
            {errors.satisfaction && <span className="err" role="alert"><Icon name="alert" width="16" height="16" />{errors.satisfaction}</span>}
          </div>
          <Field label="Observaciones (anónimas)" full>{(p) => <textarea {...p} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Citas textuales, dudas, desvíos. Sin nombres." />}</Field>
        </div>
        {existing && <Notice tone="info" style={{ marginTop: 12 }}>Ya existe un resultado para esta combinación; al guardar se reemplaza.</Notice>}
        <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit" loading={busy}>Guardar resultado</Button></div>
      </form>

      <section className="card" aria-labelledby="mx">
        <h2 id="mx">Matriz de registro</h2>
        <p className="muted small" style={{ marginBottom: 8 }}>Éxito (Sí/No), tiempo en segundos y errores por participante y tarea.</p>
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Participante</th>{d.tasks.map((t) => <th scope="col" key={t.id} title={t.title}>{t.code}</th>)}</tr></thead>
          <tbody>{d.participants.map((p) => <tr key={p.id}><th scope="row">{p.code}</th>{d.tasks.map((t) => { const r = cell(p, t); return <td key={t.id}>{r ? <span><span className={`badge ${r.success ? 'good' : 'bad'}`}>{r.success ? 'Sí' : 'No'}</span><span className="muted small"> {r.seconds}s · {r.errors} err.</span></span> : <span className="muted">—</span>}</td>; })}</tr>)}</tbody>
        </table></div>
      </section>
    </div>
  );
}

/* ---------------- SUS ---------------- */
function Sus({ d, reload }) {
  const [pid, setPid] = useState('');
  const [ans, setAns] = useState(Array(10).fill(0));
  const prev = d.sus.find((s) => s.participantId === pid);
  useEffect(() => { setAns(prev ? [...prev.answers] : Array(10).fill(0)); }, [pid, prev?.id]); // eslint-disable-line
  const complete = ans.every((a) => a > 0);
  const score = complete ? susScore(ans) : null;
  const { errors, busy, submit } = useSubmit(() => post(`/evaluations/${d.evaluation.id}/sus`, { participantId: pid, answers: ans }), { okMessage: 'Cuestionario SUS guardado.', onOk: () => { setPid(''); reload(); } });
  if (!d.participants.length) return <Empty title="No hay participantes" action={<Link className="btn" to="../participantes">Agregar participantes</Link>}>Registra participantes para capturar su cuestionario SUS.</Empty>;
  const codeOf = (id) => d.participants.find((p) => p.id === id)?.code;
  return (
    <div className="stack">
      <form className="card" onSubmit={submit} noValidate aria-labelledby="sus-t">
        <h2 id="sus-t">Cuestionario SUS</h2>
        <p className="muted" style={{ marginBottom: 12 }}>Escala de 1 (totalmente en desacuerdo) a 5 (totalmente de acuerdo). Se aplica una vez, al terminar todas las tareas.</p>
        <ErrSummary errors={errors} />
        <Field label="Participante" error={errors.participantId}>{(p) => <select {...p} value={pid} onChange={(e) => setPid(e.target.value)}><option value="">Selecciona…</option>{d.participants.map((x) => <option key={x.id} value={x.id}>{x.code} {d.sus.some((s) => s.participantId === x.id) ? '(ya respondió)' : ''}</option>)}</select>}</Field>
        <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          {SUS_QUESTIONS.map((q, i) => (
            <fieldset key={i} disabled={!pid}><legend>{i + 1}. {q}</legend>
              <div className="row spread"><span className="muted small">1 = en desacuerdo</span><Scale name={`q${i}`} value={ans[i]} onChange={(n) => setAns(ans.map((a, k) => (k === i ? n : a)))} labelFor={`Pregunta ${i + 1}, de 1 a 5`} /><span className="muted small">5 = de acuerdo</span></div>
            </fieldset>
          ))}
        </div>
        {errors.answers && <Notice tone="bad" style={{ marginTop: 12 }}>{errors.answers}</Notice>}
        <div className="row spread" style={{ marginTop: 16 }}>
          <div aria-live="polite"><strong>Puntaje SUS: {score != null ? fmt(score) : '—'}</strong>{score != null && <span className="muted"> · {susGrade(score).label}</span>}</div>
          <Button variant="primary" type="submit" loading={busy} disabled={!pid || !complete}>Guardar SUS</Button>
        </div>
      </form>
      <section className="card" aria-labelledby="sus-r">
        <h2 id="sus-r">Resultados SUS</h2>
        {d.sus.length ? <div className="table-wrap"><table><thead><tr><th scope="col">Participante</th><th scope="col" className="num">Puntaje (0–100)</th><th scope="col">Interpretación</th></tr></thead><tbody>{d.sus.map((s) => <tr key={s.id}><th scope="row">{codeOf(s.participantId)}</th><td className="num">{fmt(s.score)}</td><td>{susGrade(s.score).label}</td></tr>)}</tbody></table></div> : <p className="muted">Todavía no hay cuestionarios.</p>}
        <p className="muted small" style={{ marginTop: 8 }}>Fórmula: impares (respuesta − 1), pares (5 − respuesta), suma × 2,5. Es una escala de 0 a 100, no un porcentaje.</p>
      </section>
    </div>
  );
}

/* ---------------- Hallazgos ---------------- */
function Findings({ d, reload }) {
  const blank = { title: '', description: '', evidence: '', taskId: '', heuristic: '', severity: '', participantIds: [], status: 'abierto', improvement: '', reference: '', validation: { evaluationId: '', taskId: '' } };
  const [f, setF] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [rm, setRm] = useState(null);
  const toast = useToast();
  const evals = useAsync(() => get('/evaluations'), []);
  const target = useAsync(() => (f.validation.evaluationId ? get(`/evaluations/${f.validation.evaluationId}`) : Promise.resolve(null)), [f.validation.evaluationId]);
  const payload = () => ({ ...f, severity: f.severity === '' ? '' : Number(f.severity), taskId: f.taskId || null, validation: f.validation.evaluationId ? f.validation : null });
  const { errors, busy, submit } = useSubmit(() => (editing ? put(`/evaluations/${d.evaluation.id}/findings/${editing}`, payload()) : post(`/evaluations/${d.evaluation.id}/findings`, payload())), {
    okMessage: editing ? 'Hallazgo actualizado.' : 'Hallazgo registrado.', onOk: () => { setF(blank); setEditing(null); reload(); },
  });
  const edit = (x) => { setEditing(x.id); setF({ ...blank, ...x, taskId: x.taskId || '', validation: x.validation || { evaluationId: '', taskId: '' } }); setTimeout(() => document.getElementById('hf')?.scrollIntoView({ behavior: 'smooth' }), 30); };
  const toggleP = (pid) => setF({ ...f, participantIds: f.participantIds.includes(pid) ? f.participantIds.filter((x) => x !== pid) : [...f.participantIds, pid] });
  const codeOf = (id) => d.participants.find((p) => p.id === id)?.code;
  const taskOf = (id) => d.tasks.find((t) => t.id === id)?.code;
  return (
    <div className="stack">
      <section className="card" aria-labelledby="fl">
        <h2 id="fl">Síntesis de hallazgos</h2>
        {!d.findings.length ? <p className="muted">Aún no hay hallazgos. Regístralos a partir de las observaciones y los errores de las sesiones.</p> : (
          <div className="table-wrap"><table><thead><tr><th scope="col">ID</th><th scope="col">Hallazgo</th><th scope="col">Severidad</th><th scope="col">Tarea</th><th scope="col">Afectados</th><th scope="col">Estado</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>{d.findings.map((x) => (
              <tr key={x.id}><th scope="row">{x.code}</th>
                <td style={{ minWidth: 260 }}><strong>{x.title}</strong><div className="muted small">{x.heuristic}</div>{x.improvement && <div className="small" style={{ marginTop: 4 }}><strong>Mejora:</strong> {x.improvement}</div>}</td>
                <td><SeverityBadge level={x.severity} /></td><td>{taskOf(x.taskId) || '—'}</td>
                <td className="small">{x.participantIds.map(codeOf).filter(Boolean).join(', ') || '—'}</td><td><StatusBadge status={x.status} /></td>
                <td><div className="actions" style={{ flexWrap: 'nowrap' }}><Button size="sm" variant="ghost" icon="edit" aria-label={`Editar ${x.code}`} onClick={() => edit(x)} /><Button size="sm" variant="ghost" icon="trash" aria-label={`Eliminar ${x.code}`} onClick={() => setRm(x)} /></div></td></tr>
            ))}</tbody></table></div>
        )}
      </section>

      <form id="hf" className="card" onSubmit={submit} noValidate aria-labelledby="hf-t">
        <h2 id="hf-t">{editing ? 'Editar hallazgo' : 'Registrar hallazgo'}</h2><ErrSummary errors={errors} />
        <div className="form-grid">
          <Field label="Título" error={errors.title} full>{(p) => <input type="text" {...p} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej.: La opción de exportar no se encuentra" />}</Field>
          <Field label="Descripción del problema observado" error={errors.description} full>{(p) => <textarea {...p} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
          <Field label="Evidencia" full help="Cita textual, captura (nombre de archivo) u observación. Anónima.">{(p) => <input type="text" {...p} value={f.evidence} onChange={(e) => setF({ ...f, evidence: e.target.value })} />}</Field>
          <Field label="Heurística de Nielsen" error={errors.heuristic}>{(p) => <select {...p} value={f.heuristic} onChange={(e) => setF({ ...f, heuristic: e.target.value })}><option value="">Selecciona…</option>{HEURISTICS.map((h) => <option key={h}>{h}</option>)}</select>}</Field>
          <Field label="Severidad (0–4)" error={errors.severity}>{(p) => <select {...p} value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}><option value="">Selecciona…</option>{Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}</select>}</Field>
          <Field label="Tarea relacionada">{(p) => <select {...p} value={f.taskId} onChange={(e) => setF({ ...f, taskId: e.target.value })}><option value="">Ninguna</option>{d.tasks.map((t) => <option key={t.id} value={t.id}>{t.code} · {t.title}</option>)}</select>}</Field>
          <Field label="Estado">{(p) => <select {...p} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option>abierto</option><option>en progreso</option><option>corregido</option><option>validado</option></select>}</Field>
          <fieldset className="full"><legend>Participantes afectados</legend>
            {d.participants.length ? <div className="row">{d.participants.map((p) => <label key={p.id} className="check" style={{ minHeight: 44, alignItems: 'center' }}><input type="checkbox" checked={f.participantIds.includes(p.id)} onChange={() => toggleP(p.id)} /><span>{p.code}</span></label>)}</div> : <span className="muted">Sin participantes.</span>}
          </fieldset>
          <Field label="Mejora implementada" error={errors.improvement} full help="Obligatoria si el estado es corregido o validado.">{(p) => <textarea {...p} value={f.improvement} onChange={(e) => setF({ ...f, improvement: e.target.value })} />}</Field>
          <Field label="Referencia (issue, commit o PR)" full help="Pega el enlace real. No inventes referencias.">{(p) => <input type="text" {...p} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="https://github.com/…/issues/12" />}</Field>
          {['corregido', 'validado'].includes(f.status) && (
            <fieldset className="full"><legend>Validación (evaluación final)</legend>
              {errors.validation && <span className="err" role="alert"><Icon name="alert" width="16" height="16" />{errors.validation}</span>}
              <div className="form-grid">
                <Field label="Evaluación que valida">{(p) => <select {...p} value={f.validation.evaluationId} onChange={(e) => setF({ ...f, validation: { evaluationId: e.target.value, taskId: '' } })}><option value="">Selecciona…</option>{evals.data?.filter((e) => e.id !== d.evaluation.id).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}</Field>
                <Field label="Tarea equivalente en esa evaluación">{(p) => <select {...p} value={f.validation.taskId} onChange={(e) => setF({ ...f, validation: { ...f.validation, taskId: e.target.value } })}><option value="">Selecciona…</option>{target.data?.tasks.map((t) => <option key={t.id} value={t.id}>{t.code} · {t.title}</option>)}</select>}</Field>
              </div>
            </fieldset>
          )}
        </div>
        <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit" loading={busy}>{editing ? 'Guardar cambios' : 'Registrar hallazgo'}</Button>{editing && <Button onClick={() => { setEditing(null); setF(blank); }}>Cancelar edición</Button>}</div>
      </form>
      <ConfirmDialog open={!!rm} danger title="Eliminar hallazgo" confirmLabel="Eliminar" onCancel={() => setRm(null)} onConfirm={async () => { try { await del(`/evaluations/${d.evaluation.id}/findings/${rm.id}`); toast('Hallazgo eliminado.'); } catch (e) { toast(e.message, 'error'); } setRm(null); reload(); }}>Se eliminará {rm?.code}: {rm?.title}.</ConfirmDialog>
    </div>
  );
}
