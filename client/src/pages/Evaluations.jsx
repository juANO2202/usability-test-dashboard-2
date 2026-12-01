import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { del, post, useEvaluations } from '../api.js';
import { Button, ConfirmDialog, DemoBadge, Empty, ErrorState, Field, Loading, Notice, StatusBadge, fmt, useToast } from '../components/ui.jsx';

export default function Evaluations() {
  const list = useEvaluations();
  const [params, setParams] = useSearchParams();
  const showForm = params.get('nueva') === '1';
  const toast = useToast();
  const [confirm, setConfirm] = useState(null);

  const hasDemo = list.data?.some((e) => e.isDemo || e.preloaded);
  const seed = async () => { try { await post('/demo/seed'); toast('Ejemplo de AutoSolución cargado.'); list.reload(); } catch (e) { toast(e.message, 'error'); } };
  const remove = async () => {
    try {
      if (confirm.demo) await del('/demo'); else await del(`/evaluations/${confirm.id}`);
      toast(confirm.demo ? 'Datos de ejemplo eliminados.' : 'Evaluación eliminada.');
      setConfirm(null); list.reload();
    } catch (e) { toast(e.message, 'error'); setConfirm(null); }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Evaluaciones</h1><p>Cada evaluación agrupa su plan, tareas, participantes anónimos, registros, SUS y hallazgos.</p></div>
        <div className="actions">
          {hasDemo ? <Button variant="ghost" onClick={() => setConfirm({ demo: true })}>Quitar datos demo</Button> : <Button onClick={seed}>Cargar datos demo</Button>}
          <Button variant="primary" icon="plus" onClick={() => setParams(showForm ? {} : { nueva: '1' })} aria-expanded={showForm}>Nueva evaluación</Button>
        </div>
      </div>

      {showForm && <NewEvaluation evaluations={list.data || []} onDone={() => { setParams({}); list.reload(); }} />}

      {list.loading ? <Loading /> : list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data.length ? (
        <Empty title="No hay evaluaciones" action={<Button variant="primary" icon="plus" onClick={() => setParams({ nueva: '1' })}>Crear evaluación</Button>}>Empieza definiendo el objetivo y el alcance. Luego agrega tareas con su criterio de éxito.</Empty>
      ) : (
        <div className="grid two" style={{ marginTop: 16 }}>
          {list.data.map((e) => (
            <article key={e.id} className="card reveal" aria-labelledby={`h-${e.id}`}>
              <div className="row spread">
                <h2 id={`h-${e.id}`} style={{ margin: 0 }}><Link to={`/evaluaciones/${e.id}`}>{e.name}</Link></h2>
                <span className="row" style={{ gap: 6 }}>{e.isDemo && <DemoBadge />}<span className="badge neutral">{e.version === 'final' ? 'Versión final' : 'Versión inicial'}</span></span>
              </div>
              <p className="muted" style={{ margin: '8px 0 14px' }}>{e.objective}</p>
              <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 12, margin: 0 }}>
                {[['Tareas', e.counts.tasks], ['Participantes', e.counts.participants], ['Hallazgos', e.counts.findings], ['SUS', fmt(e.susMean)]].map(([k, v]) => <div key={k}><dt className="muted small">{k}</dt><dd style={{ margin: 0, fontWeight: 700, fontSize: '1.25rem' }}>{v}</dd></div>)}
              </dl>
              <div className="row spread" style={{ marginTop: 16 }}>
                <StatusBadge status={e.status} />
                <span className="actions"><Link className="btn sm" to={`/resultados?e=${e.id}`}>Resultados</Link><Link className="btn sm" to={`/evaluaciones/${e.id}`}>Abrir</Link>{!e.isDemo && !e.preloaded && <Button size="sm" variant="danger" onClick={() => setConfirm({ id: e.id, name: e.name })} aria-label={`Eliminar ${e.name}`} icon="trash" />}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog open={!!confirm} danger title={confirm?.demo ? 'Quitar datos demo' : 'Eliminar evaluación'} confirmLabel="Eliminar" onCancel={() => setConfirm(null)} onConfirm={remove}>
        {confirm?.demo ? 'Se eliminará el ejemplo precargado de AutoSolución (con los resultados que hayas registrado en él) y las evaluaciones DEMO. Tus demás evaluaciones no se tocan.' : `Se eliminará "${confirm?.name}" con todas sus tareas, participantes, resultados y hallazgos. No se puede deshacer.`}
      </ConfirmDialog>
    </>
  );
}

function NewEvaluation({ evaluations, onDone }) {
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ name: '', objective: '', scope: '', successCriteria: 'Éxito: la tarea se completa sin ayuda del moderador. Tiempo: mediana de todos los intentos. Errores: acciones incorrectas por intento.', version: 'inicial', baselineId: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try {
      const created = await post('/evaluations', f);
      toast('Evaluación creada. Ahora agrega tareas y participantes.'); onDone(); nav(`/evaluaciones/${created.id}/tareas`);
    } catch (err) {
      if (err instanceof ApiError && err.fields) { setErrors(err.fields); document.getElementById('form-nueva')?.querySelector('[aria-invalid="true"]')?.focus(); } else toast(err.message, 'error');
    } finally { setBusy(false); }
  };
  return (
    <form id="form-nueva" className="card reveal" onSubmit={submit} noValidate style={{ marginBottom: 16 }} aria-labelledby="nueva-t">
      <h2 id="nueva-t">Plan de la evaluación</h2>
      {Object.keys(errors).length > 0 && <Notice tone="bad" style={{ marginBottom: 12 }}>Hay {Object.keys(errors).length} campo(s) por corregir. Revisa los mensajes bajo cada campo.</Notice>}
      <div className="form-grid">
        <Field label="Nombre" error={errors.name}>{(p) => <input type="text" {...p} value={f.name} onChange={set('name')} placeholder="Ej.: Evaluación inicial del dashboard" required />}</Field>
        <Field label="Versión evaluada" help="Inicial = línea base. Final = tras aplicar mejoras.">{(p) => <select {...p} value={f.version} onChange={set('version')}><option value="inicial">Versión inicial</option><option value="final">Versión final</option></select>}</Field>
        <Field label="Objetivo" error={errors.objective} full>{(p) => <textarea {...p} value={f.objective} onChange={set('objective')} placeholder="¿Qué quieres averiguar y por qué?" required />}</Field>
        <Field label="Alcance" full help="Qué partes del aplicativo se evalúan.">{(p) => <textarea {...p} value={f.scope} onChange={set('scope')} />}</Field>
        <Field label="Criterios de éxito y medición" full error={errors.successCriteria}>{(p) => <textarea {...p} value={f.successCriteria} onChange={set('successCriteria')} />}</Field>
        {f.version === 'final' && <Field label="Evaluación base (para comparar)">{(p) => <select {...p} value={f.baselineId} onChange={set('baselineId')}><option value="">Ninguna</option>{evaluations.filter((e) => e.version === 'inicial').map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}</Field>}
      </div>
      <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit" loading={busy}>Crear evaluación</Button><Button onClick={onDone}>Cancelar</Button></div>
    </form>
  );
}
