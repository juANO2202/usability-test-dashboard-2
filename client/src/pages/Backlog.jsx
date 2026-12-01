import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, download, get, patch, post, useAsync, useEvaluations } from '../api.js';
import { CATEGORIES } from '../../../shared/metrics.js';
import { Button, ConfirmDialog, DemoBadge, Empty, ErrorState, Field, Icon, Loading, Notice, PriorityBadge, StatusBadge, useToast } from '../components/ui.jsx';

export default function Backlog() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const list = useEvaluations();
  const ai = useAsync(() => get('/ai/status'), []);
  const evId = params.get('e') || '';

  useEffect(() => {
    if (!list.data?.length || evId) return;
    const saved = localStorage.getItem('utd.eval');
    const pick = list.data.find((e) => e.id === saved && e.counts.findings) || [...list.data].reverse().find((e) => e.counts.findings) || list.data[list.data.length - 1];
    setParams({ e: pick.id }, { replace: true });
  }, [list.data, evId, setParams]);

  const bl = useAsync(() => (evId ? Promise.all([get(`/evaluations/${evId}`), get(`/evaluations/${evId}/backlog`)]) : Promise.resolve(null)), [evId]);
  const [job, setJob] = useState(null);
  const [useAI, setUseAI] = useState(true);
  const [detail, setDetail] = useState(false);
  const [needConfirm, setNeedConfirm] = useState(false);
  const [filter, setFilter] = useState('todos');
  const [includeAll, setIncludeAll] = useState(false);
  const [exporting, setExporting] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (!list.data.length) return <Empty title="Primero crea una evaluación" action={<Link className="btn primary" to="/evaluaciones?nueva=1">Crear evaluación</Link>}>El backlog se genera a partir de los hallazgos de una evaluación.</Empty>;

  const [full, backlog] = bl.data || [];
  const aiOk = ai.data?.available && ai.data?.modelInstalled;

  const generate = async (replace = false) => {
    setNeedConfirm(false);
    try {
      const { jobId } = await post(`/evaluations/${evId}/backlog/generate`, { useAI, detail, replace });
      setJob({ state: 'running', progress: { done: 0, total: 1, message: 'Iniciando…' } });
      const poll = async () => {
        try {
          const j = await get(`/jobs/${jobId}`);
          setJob(j);
          if (j.state === 'running') timer.current = setTimeout(poll, 700);
          else { if (j.state === 'done') toast('Borrador generado. Revísalo antes de exportar.'); else toast(j.error || 'La generación falló.', 'error'); setJob(null); bl.reload(); }
        } catch (e) { toast(e.message, 'error'); setJob(null); }
      };
      poll();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setNeedConfirm(true); else toast(e.message, 'error');
    }
  };

  const decide = async (item, body) => {
    try { await patch(`/evaluations/${evId}/backlog/items/${item.id}`, body); await bl.reload(); } catch (e) { toast(e.message, 'error'); throw e; }
  };

  const doExport = async (kind) => {
    setExporting(kind);
    try { const name = await download(`/evaluations/${evId}/backlog.${kind}${includeAll ? '?all=1' : ''}`, `sprint-backlog.${kind}`); toast(`Archivo ${name} descargado.`); } catch (e) { toast(e.message, 'error'); } finally { setExporting(''); }
  };

  const items = backlog?.items || [];
  const counts = { aceptado: items.filter((i) => i.status === 'aceptado').length, descartado: items.filter((i) => i.status === 'descartado').length, pendiente: items.filter((i) => i.status === 'pendiente').length };
  const shown = items.filter((i) => filter === 'todos' || i.status === filter);
  const canExport = counts.aceptado > 0 || (includeAll && items.some((i) => i.status !== 'descartado'));

  return (
    <>
      <div className="page-head">
        <div><h1>Sprint Backlog asistido por IA {full?.evaluation.isDemo && <DemoBadge />}</h1><p>La IA propone historias, tareas técnicas y criterios de aceptación a partir de los hallazgos reales. Tú decides qué se acepta.</p></div>
      </div>

      <section className="card" aria-labelledby="gen">
        <h2 id="gen">1 · Entrada y generación</h2>
        <div className="form-grid">
          <Field label="Evaluación">{(p) => <select {...p} value={evId} onChange={(e) => { localStorage.setItem('utd.eval', e.target.value); setParams({ e: e.target.value }); }}>{list.data.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
          <div className="field"><span className="lbl">Motor de IA</span>
            {ai.loading ? <span className="muted">Comprobando…</span> : aiOk ? <span className="badge good"><Icon name="check" />Ollama activo · {ai.data.model}</span> : <span className="badge warn"><Icon name="alert" />{ai.data?.available ? `Modelo ${ai.data.model} no instalado` : 'Ollama no disponible'}</span>}
            <span className="help">Modelo local, sin claves ni envío de datos a terceros.</span>
          </div>
        </div>
        {!aiOk && !ai.loading && <Notice tone="warn" style={{ marginTop: 12 }}>La IA no está disponible. Puedes generar el borrador con <strong>plantillas basadas en datos</strong>; quedará marcado como “Plantilla”, no como IA. Para activar la IA: <code>ollama serve</code> y <code>ollama pull {ai.data?.model || 'qwen2.5:3b'}</code>. <Button size="sm" icon="refresh" onClick={ai.reload}>Reintentar</Button></Notice>}
        {full && (
          <p className="muted" style={{ marginTop: 12 }}>Se enviarán al modelo, anonimizados: <strong>{full.findings.length}</strong> hallazgos, <strong>{full.tasks.length}</strong> tareas y las métricas de <strong>{full.participants.length}</strong> participantes (solo códigos).</p>
        )}
        <div className="row" style={{ marginTop: 16 }}>
          <label className="check" style={{ minHeight: 44, alignItems: 'center' }}><input type="checkbox" checked={useAI && aiOk} disabled={!aiOk} onChange={(e) => setUseAI(e.target.checked)} /><span>Usar IA local</span></label>
          <label className="check" style={{ minHeight: 44, alignItems: 'center' }} title="La IA también redacta las tareas y criterios (varios minutos). Sin marcar, solo redacta la historia y la recomendación y el resto sale de plantillas."><input type="checkbox" checked={detail && aiOk} disabled={!aiOk || !useAI} onChange={(e) => setDetail(e.target.checked)} /><span>Modo detallado (más lento)</span></label>
          <Button variant="primary" icon="spark" loading={!!job} onClick={() => generate(false)} disabled={!full || !full.findings.length}>{backlog ? 'Regenerar borrador' : 'Generar borrador'}</Button>
          {full && !full.findings.length && <span className="muted">Registra hallazgos en <Link to={`/evaluaciones/${evId}/hallazgos`}>la pestaña Hallazgos</Link> para generar.</span>}
        </div>
        {job && (
          <div role="status" aria-live="polite" style={{ marginTop: 16 }}>
            <div className="row spread small"><span>{job.progress.message}</span><span>{job.progress.done}/{job.progress.total}</span></div>
            <div className="progress" role="progressbar" aria-valuemin="0" aria-valuemax={job.progress.total} aria-valuenow={job.progress.done} aria-label="Progreso de generación"><div style={{ width: `${(job.progress.done / Math.max(1, job.progress.total)) * 100}%` }} /></div>
            <p className="muted small" style={{ marginTop: 6 }}>{detail ? 'Modo detallado: puede tardar varios minutos por hallazgo en un equipo sin GPU.' : 'Modo rápido: normalmente de 15 a 40 segundos por hallazgo.'}</p>
          </div>
        )}
      </section>

      {bl.loading && !backlog ? <div style={{ marginTop: 16 }}><Loading /></div> : bl.error ? <div style={{ marginTop: 16 }}><ErrorState error={bl.error} onRetry={bl.reload} /></div> : backlog ? (
        <div className="stack" style={{ marginTop: 16 }}>
          <section className="card" aria-labelledby="sum">
            <h2 id="sum">2 · Resumen del análisis</h2>
            <p>{backlog.summary}</p>
            <p className="muted small" style={{ marginTop: 8 }}>Resumen redactado por: <strong>{backlog.engine.summarySource === 'ia' ? `IA (${backlog.engine.model})` : 'plantilla con datos'}</strong> · Generado {new Date(backlog.generatedAt).toLocaleString('es-EC')}{backlog.engine.aiAvailable && ` · Modo ${backlog.engine.mode === 'detallado' ? 'detallado' : 'rápido'}`}</p>
            {backlog.log.length > 0 && <Notice tone="warn" style={{ marginTop: 12 }}><div><strong>Incidencias durante la generación</strong><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{backlog.log.map((l, i) => <li key={i}>{l}</li>)}</ul></div></Notice>}
          </section>

          <section className="card" aria-labelledby="rev">
            <div className="row spread"><h2 id="rev" style={{ margin: 0 }}>3 · Revisión humana</h2>
              <div className="row" role="group" aria-label="Filtrar por estado">
                {[['todos', `Todos (${items.length})`], ['pendiente', `Pendientes (${counts.pendiente})`], ['aceptado', `Aceptados (${counts.aceptado})`], ['descartado', `Descartados (${counts.descartado})`]].map(([k, l]) => <Button key={k} size="sm" variant={filter === k ? 'primary' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</Button>)}
              </div>
            </div>
            {counts.pendiente > 0 && <Notice style={{ marginTop: 12 }}>{counts.pendiente} ítem(s) esperan tu decisión. Revisa que cada historia esté respaldada por su hallazgo antes de aceptarla.</Notice>}
            <div className="stack" style={{ marginTop: 16 }}>
              {shown.length === 0 && <p className="muted">No hay ítems con este filtro.</p>}
              {shown.map((it) => <StoryCard key={it.id} item={it} onDecide={decide} />)}
            </div>
          </section>

          <section className="card" aria-labelledby="exp">
            <h2 id="exp">4 · Exportación</h2>
            <p className="muted">Se exportan los ítems <strong>aceptados</strong> con su hallazgo, tareas y criterios. El .md y el PDF salen del mismo contenido.</p>
            <label className="check" style={{ marginTop: 8, alignItems: 'center' }}><input type="checkbox" checked={includeAll} onChange={(e) => setIncludeAll(e.target.checked)} /><span>Incluir también los ítems pendientes (borrador)</span></label>
            <div className="actions" style={{ marginTop: 12 }}>
              <Button variant="primary" icon="download" disabled={!canExport} loading={exporting === 'md'} onClick={() => doExport('md')}>Descargar Markdown (.md)</Button>
              <Button variant="primary" icon="download" disabled={!canExport} loading={exporting === 'pdf'} onClick={() => doExport('pdf')}>Descargar PDF</Button>
            </div>
            {!canExport && <p className="muted small" style={{ marginTop: 8 }}>Acepta al menos un ítem para habilitar la exportación.</p>}
          </section>

          <section className="card" aria-labelledby="evid">
            <h2 id="evid">Evidencia de la integración de IA</h2>
            <dl className="small" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 16px' }}>
              <dt className="muted">Modelo</dt><dd style={{ margin: 0 }}>{backlog.engine.model || 'No utilizado (plantillas)'}</dd>
              <dt className="muted">Servicio</dt><dd style={{ margin: 0 }}>{backlog.engine.url || '—'}</dd>
              <dt className="muted">Llamadas al modelo</dt><dd style={{ margin: 0 }}>{backlog.evidence.calls.length} ({backlog.evidence.calls.filter((c) => c.ok).length} válidas)</dd>
              <dt className="muted">Decisiones humanas</dt><dd style={{ margin: 0 }}>{backlog.decisions.length}</dd>
            </dl>
            <details style={{ marginTop: 12 }}><summary>Instrucciones enviadas al modelo (prompt de sistema)</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, background: '#f4f5f3', padding: 12, borderRadius: 8 }}>{backlog.evidence.systemPrompt}</pre></details>
            <details style={{ marginTop: 8 }}><summary>Respuestas reales del modelo y datos de entrada ({backlog.evidence.calls.length})</summary>{backlog.evidence.calls.length ? backlog.evidence.calls.map((c, i) => <div key={i} style={{ marginTop: 8 }}><strong>{c.finding}</strong> {c.ok ? <span className="badge good">válida</span> : <span className="badge bad">descartada</span>} {c.problems.join('; ')}{c.input && <><span className="muted small">Entrada enviada (anonimizada):</span><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: '#f4f5f3', padding: 10, borderRadius: 8, overflowX: 'auto' }}>{c.input}</pre></>}<span className="muted small">Respuesta del modelo:</span><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: '#f4f5f3', padding: 10, borderRadius: 8, overflowX: 'auto' }}>{c.response || '(sin respuesta)'}</pre></div>) : <p className="muted">No hubo llamadas al modelo.</p>}</details>
            <details style={{ marginTop: 8 }}><summary>Registro de decisiones ({backlog.decisions.length})</summary>{backlog.decisions.length ? <ul>{backlog.decisions.map((d, i) => <li key={i}>{new Date(d.at).toLocaleString('es-EC')} · {d.itemId} · {d.action}</li>)}</ul> : <p className="muted">Aún no hay decisiones.</p>}</details>
          </section>
        </div>
      ) : full && full.findings.length ? (
        <div style={{ marginTop: 16 }}><Empty title="Aún no hay borrador">Pulsa “Generar borrador” para que la IA proponga historias, tareas y criterios a partir de los {full.findings.length} hallazgos.</Empty></div>
      ) : null}

      <ConfirmDialog open={needConfirm} danger title="Reemplazar el backlog existente" confirmLabel="Reemplazar" onCancel={() => setNeedConfirm(false)} onConfirm={() => generate(true)}>Ya hay decisiones de revisión (aceptados, descartados o editados). Al regenerar se perderán. ¿Continuar?</ConfirmDialog>
    </>
  );
}

function StoryCard({ item, onDecide }) {
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState('');
  const act = async (body, label) => { setBusy(label); try { await onDecide(item, body); } catch { /* el toast ya se mostró */ } finally { setBusy(''); } };
  if (edit) return <EditStory item={item} onCancel={() => setEdit(false)} onSave={async (body) => { await act(body, 'save'); setEdit(false); }} />;
  return (
    <article className="story reveal" data-status={item.status} aria-labelledby={`s-${item.id}`}>
      <header>
        <h3 id={`s-${item.id}`} style={{ marginRight: 4 }}>{item.id}</h3>
        <PriorityBadge level={item.priority} /><StatusBadge status={item.status} />
        <span className={`badge ${item.source === 'ia' ? 'ok' : 'neutral'}`}>{item.source === 'ia' ? 'Redactado por IA' : 'Plantilla'}</span>
        {item.edited && <span className="badge neutral">Editado</span>}
        <span className="badge neutral">{item.category}</span>
      </header>
      <p className="muted small">Hallazgo <strong>{item.findingCode}</strong>: {item.findingTitle} · Prioridad: {item.priorityBasis}</p>
      {item.recommendation && <p style={{ marginTop: 8 }}><strong>Recomendación:</strong> {item.recommendation}</p>}
      {item.aiPriority && <p className="muted small" style={{ marginTop: 4 }}>Prioridad sugerida por la IA: <strong>{item.aiPriority}</strong>{item.aiPriority !== item.priority ? ` · difiere de la calculada (${item.priority}); se mantiene la calculada con datos, revísala.` : ' · coincide con la calculada.'}</p>}
      <p className="as" style={{ marginTop: 8 }}>Como <strong>{item.story.como}</strong>, quiero <strong>{item.story.quiero}</strong>, para <strong>{item.story.para}</strong>.</p>
      <h4 style={{ margin: '12px 0 0', fontSize: '0.9rem' }}>Tareas técnicas</h4>
      <ul>{item.tasks.map((t) => <li key={t.code}><strong>{t.code}</strong> {t.title}{t.detail && <span className="muted"> — {t.detail}</span>}</li>)}</ul>
      <h4 style={{ margin: '8px 0 0', fontSize: '0.9rem' }}>Criterios de aceptación</h4>
      <ol>{item.criteria.map((c, i) => <li key={i}>{c}</li>)}</ol>
      <p className="muted small"><strong>Sustento:</strong> {item.rationale}</p>
      <div className="actions" style={{ marginTop: 12 }}>
        <Button size="sm" variant={item.status === 'aceptado' ? '' : 'primary'} icon="check" loading={busy === 'a'} disabled={item.status === 'aceptado'} onClick={() => act({ status: 'aceptado' }, 'a')}>Aceptar</Button>
        <Button size="sm" icon="edit" onClick={() => setEdit(true)}>Editar</Button>
        <Button size="sm" variant="danger" icon="x" loading={busy === 'd'} disabled={item.status === 'descartado'} onClick={() => act({ status: 'descartado' }, 'd')}>Descartar</Button>
        {item.status !== 'pendiente' && <Button size="sm" variant="ghost" icon="refresh" onClick={() => act({ status: 'pendiente' }, 'p')}>Volver a pendiente</Button>}
      </div>
    </article>
  );
}

function EditStory({ item, onSave, onCancel }) {
  const [story, setStory] = useState({ ...item.story });
  const [tasks, setTasks] = useState(item.tasks.map((t) => ({ ...t })));
  const [criteria, setCriteria] = useState([...item.criteria]);
  const [category, setCategory] = useState(item.category);
  const [err, setErr] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const problems = [];
    if (!story.como.trim() || !story.quiero.trim() || !story.para.trim()) problems.push('La historia necesita “como”, “quiero” y “para”.');
    if (!tasks.length || tasks.some((t) => !t.title.trim())) problems.push('Cada tarea necesita un título y debe haber al menos una.');
    if (!criteria.length || criteria.some((c) => !c.trim())) problems.push('Cada criterio necesita texto y debe haber al menos uno.');
    if (problems.length) { setErr(problems); return; }
    setErr(null);
    await onSave({ story, tasks, criteria, category });
  };
  return (
    <form className="story" onSubmit={save} noValidate aria-label={`Editar ${item.id}`}>
      <h3>Editar {item.id}</h3>
      {err && <Notice tone="bad" style={{ margin: '8px 0' }}><ul style={{ margin: 0, paddingLeft: 18 }}>{err.map((x) => <li key={x}>{x}</li>)}</ul></Notice>}
      <div className="form-grid" style={{ marginTop: 8 }}>
        <Field label="Como…">{(p) => <input type="text" {...p} value={story.como} onChange={(e) => setStory({ ...story, como: e.target.value })} />}</Field>
        <Field label="Quiero…">{(p) => <input type="text" {...p} value={story.quiero} onChange={(e) => setStory({ ...story, quiero: e.target.value })} />}</Field>
        <Field label="Categoría">{(p) => <select {...p} value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        <Field label="Para…" full>{(p) => <input type="text" {...p} value={story.para} onChange={(e) => setStory({ ...story, para: e.target.value })} />}</Field>
      </div>
      <fieldset style={{ marginTop: 12 }}><legend>Tareas técnicas</legend>
        {tasks.map((t, i) => (
          <div key={i} className="row" style={{ alignItems: 'flex-end', marginBottom: 8 }}>
            <div style={{ flex: '1 1 180px' }}><Field label={`Tarea ${i + 1}`}>{(p) => <input type="text" {...p} value={t.title} onChange={(e) => setTasks(tasks.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />}</Field></div>
            <div style={{ flex: '2 1 240px' }}><Field label="Detalle">{(p) => <input type="text" {...p} value={t.detail} onChange={(e) => setTasks(tasks.map((x, k) => (k === i ? { ...x, detail: e.target.value } : x)))} />}</Field></div>
            <Button size="sm" variant="ghost" icon="trash" aria-label={`Quitar tarea ${i + 1}`} onClick={() => setTasks(tasks.filter((_, k) => k !== i))} />
          </div>
        ))}
        <Button size="sm" icon="plus" onClick={() => setTasks([...tasks, { code: '', title: '', detail: '' }])}>Agregar tarea</Button>
      </fieldset>
      <fieldset style={{ marginTop: 12 }}><legend>Criterios de aceptación</legend>
        {criteria.map((c, i) => (
          <div key={i} className="row" style={{ alignItems: 'flex-end', marginBottom: 8 }}>
            <div style={{ flex: '1 1 300px' }}><Field label={`Criterio ${i + 1}`}>{(p) => <input type="text" {...p} value={c} onChange={(e) => setCriteria(criteria.map((x, k) => (k === i ? e.target.value : x)))} />}</Field></div>
            <Button size="sm" variant="ghost" icon="trash" aria-label={`Quitar criterio ${i + 1}`} onClick={() => setCriteria(criteria.filter((_, k) => k !== i))} />
          </div>
        ))}
        <Button size="sm" icon="plus" onClick={() => setCriteria([...criteria, ''])}>Agregar criterio</Button>
      </fieldset>
      <div className="actions" style={{ marginTop: 16 }}><Button variant="primary" type="submit">Guardar edición</Button><Button onClick={onCancel}>Cancelar</Button></div>
    </form>
  );
}
