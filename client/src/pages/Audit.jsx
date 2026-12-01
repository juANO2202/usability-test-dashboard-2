import { useEffect, useRef, useState } from 'react';
import { ApiError, download, get, post, put, useAsync } from '../api.js';
import { withNavScript } from '../../../shared/navscript.js';
import { Button, Empty, ErrorState, Icon, Loading, Notice, useToast } from '../components/ui.jsx';

// Une una opción del menú de la propuesta («Usuarios», «Agenda») con la pantalla capturada que le corresponde.
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim();
const toks = (s) => norm(s).split(/\s+/).filter(Boolean);
function bestScreen(label, screens, entries = []) {
  const lt = new Set(toks(label));
  let best = null, top = 0;
  for (const u of screens) {
    const path = String(u).replace(/^https?:\/\/[^/]+/, '').split('/').filter(Boolean).pop() || '';
    const h1 = entries.find((e) => e.url === u)?.snapshot?.headings?.[0];
    const pt = toks(path.replace(/[-_]/g, ' '));
    const score = norm(label) === norm(path.replace(/[-_]/g, ' ')) || (h1 && norm(label) === norm(h1)) ? 100 : pt.length && pt.every((t) => lt.has(t)) ? 50 + pt.length : 0;
    if (score > top) { top = score; best = u; }
  }
  return best;
}
const shortUrl = (u) => String(u).replace(/^https?:\/\/[^/]+/, '') || '/';
const SEV_TONE = { 0: 'neutral', 1: 'neutral', 2: 'ok', 3: 'warn', 4: 'bad' };
const STATE_TONE = { cumple: 'good', 'no cumple': 'bad', 'no verificado': 'neutral' };
const STATE_ICON = { cumple: 'check', 'no cumple': 'x', 'no verificado': 'info' };
const Code = ({ codes }) => (codes.length ? <span className="small">{codes.join(', ')}</span> : <span className="muted">—</span>);

function Checklist({ title, items, summary, nameKey }) {
  return (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      <p className="muted small">Cumplimiento sobre lo verificado: <strong>{summary.compliancePct == null ? '—' : `${summary.compliancePct}%`}</strong> · {summary.cumple} cumplen, {summary['no cumple']} no cumplen, {summary['no verificado']} sin verificar.</p>
      {items.length ? (
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">{nameKey === 'criterion' ? 'Criterio' : 'Principio'}</th>{nameKey === 'criterion' && <th scope="col">Nivel</th>}<th scope="col">Estado</th><th scope="col">Evidencia</th></tr></thead>
          <tbody>{items.map((x) => (
            <tr key={x[nameKey]}><th scope="row">{x[nameKey]}</th>{nameKey === 'criterion' && <td>{x.level}</td>}
              <td><span className={`badge ${STATE_TONE[x.status]}`}><Icon name={STATE_ICON[x.status]} />{x.status}</span></td><td>{x.note}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <p className="muted">Sin elementos registrados.</p>}
    </section>
  );
}


const STATES = ['cumple', 'no cumple', 'no verificado'];
function AuditEditor({ id, audit, improvements, onSaved, onCancel }) {
  const toast = useToast();
  const [wcag, setWcag] = useState(() => (audit?.wcag || []).map((x) => ({ ...x })));
  const [gestalt, setGestalt] = useState(() => (audit?.gestalt || []).map((x) => ({ ...x })));
  const [actions, setActions] = useState(() => Object.fromEntries(improvements.map((i) => [i.code, { effort: i.effort || '', proposal: i.proposal || '' }])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upd = (set, list, i, patch) => set(list.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const rows = (list, set, key, extra) => list.map((x, i) => (
    <tr key={i}>
      <th scope="row">{x.isNew ? <input type="text" aria-label="Nombre" value={x[key]} onChange={(e) => upd(set, list, i, { [key]: e.target.value })} /> : x[key]}</th>
      <td><select aria-label={`Estado de ${x[key] || 'nuevo elemento'}`} value={x.status} onChange={(e) => upd(set, list, i, { status: e.target.value })}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></td>
      <td><input type="text" aria-label={`Evidencia de ${x[key] || 'nuevo elemento'}`} maxLength={400} value={x.note || ''} onChange={(e) => upd(set, list, i, { note: e.target.value })} /></td>
      <td><Button size="sm" variant="ghost" icon="trash" aria-label={`Quitar ${x[key] || 'elemento'}`} onClick={() => set(list.filter((_, k) => k !== i))} /></td>
      {extra}
    </tr>
  ));
  const save = async () => {
    setBusy(true); setError('');
    try {
      const clean = (a) => a.filter((x) => (x.criterion || x.principle || '').trim());
      await put(`/evaluations/${id}/audit`, { wcag: clean(wcag), gestalt: clean(gestalt), actions: Object.fromEntries(Object.entries(actions).map(([c, a]) => [c, { effort: a.effort || null, proposal: a.proposal }])), screens: audit?.screens || [] });
      toast('Auditoría guardada.'); onSaved();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'No se pudo guardar.'); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="ed">
      <h2 id="ed">Editar auditoría</h2>
      <p className="muted small">Completa lo que el análisis automático no puede medir (contraste, teclado, Gestalt) y ajusta esfuerzo y mejoras.</p>
      {error && <Notice tone="warn" role="alert">{error}</Notice>}
      <h3>Criterios WCAG</h3>
      <div className="table-wrap"><table><thead><tr><th scope="col">Criterio</th><th scope="col">Estado</th><th scope="col">Evidencia</th><th scope="col"><span className="sr-only">Quitar</span></th></tr></thead><tbody>{rows(wcag, setWcag, 'criterion')}</tbody></table></div>
      <Button size="sm" icon="plus" onClick={() => setWcag([...wcag, { criterion: '', level: 'AA', status: 'no verificado', note: '', isNew: true }])}>Agregar criterio</Button>
      <h3 style={{ marginTop: 16 }}>Principios de Gestalt</h3>
      <div className="table-wrap"><table><thead><tr><th scope="col">Principio</th><th scope="col">Estado</th><th scope="col">Evidencia</th><th scope="col"><span className="sr-only">Quitar</span></th></tr></thead><tbody>{rows(gestalt, setGestalt, 'principle')}</tbody></table></div>
      <Button size="sm" icon="plus" onClick={() => setGestalt([...gestalt, { principle: '', status: 'no verificado', note: '', isNew: true }])}>Agregar principio</Button>
      <h3 style={{ marginTop: 16 }}>Esfuerzo y mejora por hallazgo</h3>
      {improvements.length ? (
        <div className="table-wrap"><table><thead><tr><th scope="col">Hallazgo</th><th scope="col">Esfuerzo</th><th scope="col">Mejora propuesta</th></tr></thead><tbody>{improvements.map((i) => (
          <tr key={i.code}><th scope="row">{i.code} · {i.title}</th>
            <td><select aria-label={`Esfuerzo de ${i.code}`} value={actions[i.code]?.effort || ''} onChange={(e) => setActions({ ...actions, [i.code]: { ...actions[i.code], effort: e.target.value } })}><option value="">Sin definir</option>{['Bajo', 'Medio', 'Alto'].map((x) => <option key={x}>{x}</option>)}</select></td>
            <td><input type="text" aria-label={`Mejora de ${i.code}`} maxLength={500} value={actions[i.code]?.proposal || ''} onChange={(e) => setActions({ ...actions, [i.code]: { ...actions[i.code], proposal: e.target.value } })} /></td></tr>
        ))}</tbody></table></div>
      ) : <p className="muted">Registra hallazgos con severidad mayor que 0 para definir mejoras.</p>}
      <div className="row" style={{ marginTop: 16 }}><Button variant="primary" icon="check" loading={busy} onClick={save}>Guardar auditoría</Button><Button onClick={onCancel}>Cancelar</Button></div>
    </section>
  );
}

export default function Audit({ d }) {
  const id = d.evaluation.id;
  const toast = useToast();
  // Se recarga cuando cambia cualquier hallazgo (no solo su cantidad): las matrices dependen de severidad, tarea y heurística.
  const sig = d.findings.map((f) => `${f.id}${f.severity}${f.taskId}${f.heuristic}${f.title}`).join('|');
  const q = useAsync(() => get(`/evaluations/${id}/audit`), [id, sig]);
  const [screen, setScreen] = useState(''); // pantalla de la propuesta ('' = la primera)
  const [progress, setProgress] = useState('');
  const [summary, setSummary] = useState(null);
  const nav = useRef(null);
  // El menú de la vista previa avisa con un mensaje; aquí se cambia a la pantalla pedida (solo se acepta lo que viene del marco).
  const frame = useRef(null);
  useEffect(() => {
    const onMsg = (e) => { if (e.source === frame.current?.contentWindow && e.data?.utd === 'nav') nav.current?.(String(e.data.label || '')); };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);
  const pq = useAsync(() => get(`/evaluations/${id}/prototype${screen ? `?screen=${encodeURIComponent(screen)}` : ''}`), [id, screen]);
  const lst = useAsync(() => get(`/evaluations/${id}/prototypes`), [id]);
  const [busy, setBusy] = useState(false);
  const [useAI, setUseAI] = useState(true);
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState(false);

  if (q.loading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  const m = q.data.matrices;
  const proto = pq.loading ? null : pq.data;

  const screens = q.data.audit?.screens || [];
  const done = new Set((lst.data || []).map((x) => x.screen));
  const current = screen || screens[0] || '';
  // Clic en el menú de la vista previa: muestra la propuesta de esa pantalla (y la genera si todavía no existe).
  nav.current = async (label) => {
    const target = bestScreen(label, screens, q.data.audit?.source?.screens);
    if (!target) { toast(`«${label}» no es una de las pantallas capturadas de esta evaluación.`, 'error'); return; }
    if (target === current || busy) return;
    if (!done.has(target)) {
      setBusy(true); setProgress(`Generando ${shortUrl(target)}…`);
      try { await post(`/evaluations/${id}/prototype/generate`, { useAI, full, screen: target }); await lst.reload(); }
      catch (e) { toast(e instanceof ApiError ? e.message : 'No se pudo generar esa pantalla.', 'error'); setBusy(false); setProgress(''); return; }
      setBusy(false); setProgress('');
    }
    setScreen(target);
  };
  const generateAll = async () => {
    setBusy(true); let ok = 0; const skipped = [];
    for (let i = 0; i < screens.length; i++) {
      setProgress(`Generando ${i + 1} de ${screens.length}: ${shortUrl(screens[i])}`);
      try { await post(`/evaluations/${id}/prototype/generate`, { useAI, full, screen: screens[i] }); ok++; } catch (e) { skipped.push(shortUrl(screens[i])); }
    }
    setProgress(''); await Promise.all([lst.reload(), pq.reload()]);
    setSummary({ ok, total: screens.length, skipped });
    toast(`Propuestas generadas: ${ok} de ${screens.length}.`);
    setBusy(false);
  };
  const generate = async () => {
    setBusy(true);
    try { const p = await post(`/evaluations/${id}/prototype/generate`, { useAI, full, screen: current }); lst.reload(); pq.setData(p); toast(p.source === 'ia' ? (p.mode === 'textos' ? 'Interfaz generada: estructura por hallazgos y textos redactados por la IA.' : 'Interfaz generada con IA.') : 'Interfaz generada con plantilla basada en los hallazgos.'); }
    catch (e) { toast(e instanceof ApiError ? e.message : 'No se pudo generar la interfaz.', 'error'); }
    finally { setBusy(false); }
  };

  return (
    <div className="stack">
      {m.expertEvaluation && <Notice tone="info">Esta es una <strong>evaluación heurística de expertos</strong>: no tiene participantes, así que la severidad se asigna por el criterio del evaluador y no hay métricas de éxito ni tiempo. Al registrar sesiones con usuarios, las matrices se completan solas.</Notice>}

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="muted small" style={{ margin: 0 }}>{(q.data.audit?.screens?.length || 0) > 1 ? `Fuente: ${q.data.audit.screens.length} pantallas analizadas (${q.data.audit.screens.map((u) => u.replace(/^https?:\/\/[^/]+/, '') || '/').join(', ')})` : q.data.audit?.source?.url ? `Fuente: ${q.data.audit.source.url}` : 'Fuente: registro manual'}</p>
        {!editing && <Button icon="edit" onClick={() => setEditing(true)}>Editar auditoría</Button>}
      </div>
      {editing && <AuditEditor id={id} audit={q.data.audit} improvements={m.improvements} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); q.reload(); }} />}

      <section className="card" aria-labelledby="mh">
        <h2 id="mh">Matriz 1 · Heurísticas de Nielsen × severidad</h2>
        <p className="muted small">Cada celda cuenta los hallazgos de esa heurística con esa severidad (1 cosmético · 4 catastrófico).</p>
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Heurística</th>{['1', '2', '3', '4'].map((s) => <th key={s} scope="col" className="num">Sev. {s}</th>)}<th scope="col" className="num">Total</th><th scope="col">Hallazgos</th></tr></thead>
          <tbody>{m.heuristics.map((h) => (
            <tr key={h.heuristic}><th scope="row">{h.heuristic}</th>
              {h.bySeverity.map((n, i) => <td key={i} className="num">{n ? <span className={`badge ${SEV_TONE[i + 1]}`}>{n}</span> : <span className="muted">0</span>}</td>)}
              <td className="num"><strong>{h.total}</strong></td><td><Code codes={h.codes} /></td></tr>
          ))}</tbody>
        </table></div>
      </section>

      <section className="card" aria-labelledby="mt">
        <h2 id="mt">Matriz 2 · Tareas × resultados y problemas</h2>
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Tarea</th><th scope="col">Hallazgos</th><th scope="col" className="num">Sev. máx.</th><th scope="col" className="num">Éxito</th><th scope="col" className="num">Mediana</th><th scope="col" className="num">Errores</th></tr></thead>
          <tbody>{m.tasks.map((t) => (
            <tr key={t.code}><th scope="row">{t.code} · {t.title}</th><td><Code codes={t.findings} /></td>
              <td className="num">{t.maxSeverity ? <span className={`badge ${SEV_TONE[t.maxSeverity]}`}>{t.maxSeverity}</span> : '—'}</td>
              <td className="num">{t.successRate == null ? 'sin datos' : `${t.successRate}%`}</td><td className="num">{t.medianSeconds == null ? 'sin datos' : `${t.medianSeconds} s`}</td><td className="num">{t.meanErrors ?? 'sin datos'}</td></tr>
          ))}</tbody>
        </table></div>
      </section>

      <div className="grid two">
        <Checklist title="Matriz 3 · Lista de verificación WCAG 2.2" items={m.wcag.items} summary={m.wcag.summary} nameKey="criterion" />
        <Checklist title="Matriz 4 · Principios de Gestalt" items={m.gestalt.items} summary={m.gestalt.summary} nameKey="principle" />
      </div>

      <section className="card" aria-labelledby="mi">
        <h2 id="mi">Matriz 5 · Impacto × esfuerzo</h2>
        <p className="muted small">Las mejoras de impacto alto o medio y esfuerzo bajo son las que conviene hacer primero («victorias rápidas»).</p>
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Impacto \ Esfuerzo</th>{['Bajo', 'Medio', 'Alto'].map((e) => <th key={e} scope="col">{e}</th>)}</tr></thead>
          <tbody>{m.priorityGrid.map((r) => <tr key={r.impact}><th scope="row">{r.impact}</th>{r.cells.map((c) => <td key={c.effort}><Code codes={c.codes} /></td>)}</tr>)}</tbody>
        </table></div>
        <h3 style={{ marginTop: 16 }}>Mejoras propuestas</h3>
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">Hallazgo</th><th scope="col">Heurística</th><th scope="col">Impacto</th><th scope="col">Esfuerzo</th><th scope="col">Mejora</th></tr></thead>
          <tbody>{m.improvements.map((i) => (
            <tr key={i.code}><th scope="row">{i.code} · {i.title}</th><td className="small">{i.heuristic}</td><td><span className={`badge ${SEV_TONE[i.severity]}`}>{i.impact}</span></td>
              <td>{i.effort || '—'}{i.quickWin && <> <span className="badge good">Victoria rápida</span></>}</td><td>{i.proposal || <span className="muted">Sin propuesta</span>}</td></tr>
          ))}</tbody>
        </table></div>
      </section>

      <section className="card" aria-labelledby="mp">
        <h2 id="mp">Propuesta de interfaz generada con IA</h2>
        <p className="muted">Parte de los hallazgos y de los criterios WCAG que fallan. Cada cambio aplicado cita el hallazgo que lo origina. La vista previa corre aislada (sin acceso a la aplicación).</p>
        {screens.length > 1 && (
          <div className="row" style={{ margin: '12px 0' }}>
            <label className="row small" style={{ gap: 8 }}>Pantalla:
              <select value={current} onChange={(e) => setScreen(e.target.value)} aria-label="Pantalla de la propuesta">
                {screens.map((u) => <option key={u} value={u}>{shortUrl(u)}{done.has(u) ? ' ✓' : ''}</option>)}
              </select>
            </label>
            <Button variant="primary" icon="spark" loading={busy} onClick={generateAll}>{done.size ? `Regenerar las ${screens.length} pantallas` : `Generar las ${screens.length} pantallas`}</Button>
            {progress && <span className="muted small" role="status">{progress}</span>}
          </div>
        )}
        {summary && (
          <Notice tone={summary.ok === summary.total ? 'good' : 'warn'} role="status">
            Se generaron <strong>{summary.ok} de {summary.total}</strong> propuestas. {summary.ok > 0 && 'Elige la pantalla en el selector (las que tienen ✓ ya tienen propuesta) para verla.'}{summary.skipped.length > 0 && ` No se pudieron generar: ${summary.skipped.join(', ')}.`}
          </Notice>
        )}
        <div className="row">
          {screens.length <= 1 && <Button variant="primary" icon="spark" loading={busy} onClick={generate}>{proto ? 'Regenerar interfaz' : 'Generar interfaz'}</Button>}
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} /> Usar IA local (Ollama); si no está disponible se usa plantilla</label>
          <label className="row small" style={{ gap: 6 }} title="La IA escribe toda la página: varios minutos en un equipo sin GPU y el resultado suele ser peor que la plantilla."><input type="checkbox" checked={full && useAI} disabled={!useAI} onChange={(e) => setFull(e.target.checked)} /> Rediseño completo con IA (lento)</label>
          {busy && <span className="muted small" role="status">{full && useAI ? 'La IA escribe toda la página: puede tardar varios minutos…' : 'Generando (unos segundos)…'}</span>}
          {proto && <Button icon="download" onClick={() => download(`/evaluations/${id}/prototype.html${current ? `?screen=${encodeURIComponent(current)}` : ''}`, 'propuesta-interfaz.html').catch((e) => toast(e.message, 'error'))}>Descargar HTML</Button>}
        </div>
        {!proto ? <Empty title="Aún no hay propuesta">{screens.length > 1 ? `Pulsa «Generar las ${screens.length} pantallas» para crear todos los rediseños; luego cambia de pantalla con el selector o con el menú de la vista previa.` : 'Pulsa «Generar interfaz» para crear la pantalla rediseñada.'}</Empty> : (
          <div className="stack" style={{ marginTop: 16 }}>
            <p><span className={`badge ${proto.source === 'ia' ? 'good' : 'warn'}`}>{proto.source === 'ia' ? (proto.mode === 'textos' ? `IA redactó los textos · ${proto.model}` : `IA · ${proto.model}`) : 'Plantilla basada en hallazgos'}</span> <span className="muted small">Generada {new Date(proto.generatedAt).toLocaleString('es-EC')}</span></p>
            {proto.log.map((l, i) => <Notice key={i} tone="warn">{l}</Notice>)}
            <iframe ref={frame} title="Vista previa de la interfaz propuesta" sandbox="allow-scripts" srcDoc={withNavScript(proto.html)} style={{ width: '100%', height: 620, border: '1px solid var(--line)', borderRadius: 12, background: '#fff' }} />
            <div className="table-wrap"><table>
              <thead><tr><th scope="col">Hallazgo</th><th scope="col">Cambio aplicado en la interfaz</th></tr></thead>
              <tbody>{proto.changes.map((c, i) => <tr key={i}><th scope="row">{c.findings.join(', ')}</th><td>{c.change}</td></tr>)}</tbody>
            </table></div>
          </div>
        )}
      </section>
    </div>
  );
}
