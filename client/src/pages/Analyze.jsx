import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, post, useEvaluations } from '../api.js';
import { Button, Field, Notice, useToast } from '../components/ui.jsx';

export default function Analyze() {
  const nav = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState('url'); // url | browser | html
  const [url, setUrl] = useState('');
  const [html, setHtml] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState({ message: '', fields: {} });
  const [done, setDone] = useState(null);
  const [target, setTarget] = useState(''); // '' = evaluación nueva
  const evalList = useEvaluations();
  const evals = evalList.data || [];
  const [render, setRender] = useState(false);
  const [local, setLocal] = useState(false);
  const [maxScreens, setMaxScreens] = useState(12);
  const [onlyCurrent, setOnlyCurrent] = useState(false);
  const [sample, setSample] = useState(true); // participantes, resultados y SUS simulados para la demostración
  const [win, setWin] = useState({ open: false });

  const fail = (x, fallback) => setErr({ message: x instanceof ApiError ? x.message : fallback, fields: x.fields || {} });
  const reset = () => { setBusy(true); setErr({ message: '', fields: {} }); };

  const submit = async (e) => {
    e.preventDefault();
    reset();
    try {
      const body = mode === 'url' ? { url, name, render, allowLocal: local, sample: sample && !target } : { html, url, name, sample: sample && !target };
      const r = await post(target ? `/evaluations/${target}/screens` : '/analyze', body);
      const added = r.findings ?? r.added;
      toast(target ? `Pantalla añadida (${r.added} hallazgos nuevos, ${r.merged} repetidos agrupados).` : `Análisis listo: ${added} hallazgos.`);
      const res = { ...r, name: r.name || evals.find((x) => x.id === target)?.name || '', findings: added, stats: r.stats || { fields: 0, links: 0, buttons: 0 }, warnings: r.warnings || [] };
      if (res.warnings.length) setDone(res); else nav(`/evaluaciones/${r.evaluationId}/auditoria`);
    } catch (x) { fail(x, 'No se pudo analizar la página.'); } finally { setBusy(false); }
  };

  const openWin = async () => {
    reset();
    try { setWin(await post('/browser/open', { url })); } catch (x) { fail(x, 'No se pudo abrir el navegador.'); } finally { setBusy(false); }
  };
  const capture = async () => {
    reset();
    try {
      const r = await post('/browser/capture', { name, evaluationId: target || undefined, maxScreens: Number(maxScreens) || 12, onlyCurrent, sample: sample && !target });
      toast(r.screens.length === 1 ? `Se analizó la pantalla ${r.screens[0]}.` : `Se analizaron ${r.screens.length} pantallas en una sola evaluación.`);
      setWin({ open: false });
      nav(`/evaluaciones/${r.evaluationId}/auditoria`);
    } catch (x) { fail(x, 'No se pudo capturar las pantallas.'); } finally { setBusy(false); }
  };
  const closeWin = async () => { await post('/browser/close').catch(() => {}); setWin({ open: false }); };

  return (
    <div className="stack">
      <header>
        <h1>Analizar una página</h1>
        <p className="muted">Pega la dirección de una página (o su HTML) y la aplicación la revisa con WCAG 2.2 y las heurísticas de Nielsen, crea la evaluación con sus tareas, hallazgos y matrices, y luego puede proponer una interfaz mejorada con IA.</p>
      </header>

      {done ? (
        <section className="card" aria-labelledby="ar">
          <h2 id="ar">{done.added !== undefined ? 'Pantalla añadida' : 'Análisis creado'}: {done.name}</h2>
          <p>Se registraron <strong>{done.findings}</strong> hallazgos ({done.stats.fields} campos, {done.stats.links} enlaces, {done.stats.buttons} botones revisados).</p>
          {done.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
          <div className="row" style={{ marginTop: 12 }}><Button variant="primary" onClick={() => nav(`/evaluaciones/${done.evaluationId}/auditoria`)}>Ver auditoría y matrices</Button></div>
        </section>
      ) : (
        <form className="card" onSubmit={submit} noValidate aria-labelledby="af">
          <h2 id="af">Datos de la página</h2>
          <div className="row" role="group" aria-label="Origen del análisis" style={{ marginBottom: 12 }}>
            <Button variant={mode === 'url' ? 'primary' : ''} aria-pressed={mode === 'url'} onClick={() => setMode('url')}>Desde una dirección (URL)</Button>
            <Button variant={mode === 'browser' ? 'primary' : ''} aria-pressed={mode === 'browser'} onClick={() => setMode('browser')}>Con inicio de sesión (navegador)</Button>
            <Button variant={mode === 'html' ? 'primary' : ''} aria-pressed={mode === 'html'} onClick={() => setMode('html')}>Pegar HTML</Button>
          </div>
          {err.message && <Notice tone="warn" role="alert">{err.message}</Notice>}
          <div className="grid two">
            <Field label={mode === 'html' ? 'Dirección de origen (opcional)' : 'Dirección de la página'} error={err.fields.url}
              help={mode === 'browser' ? 'Pantalla de entrada, por ejemplo https://sitio.com/login. Se abre una ventana de Chrome en tu equipo.' : 'Ejemplo: https://sitio.com/login. Para páginas locales (localhost) marca la casilla de abajo.'}>
              {(p) => <input {...p} type="text" inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />}
            </Field>
            <Field label="Nombre de la evaluación (opcional)" help="Si lo dejas vacío se genera a partir de la dirección.">
              {(p) => <input {...p} type="text" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <Field label="Destino del análisis" help="Elige una evaluación existente para juntar varias pantallas en una sola; los hallazgos repetidos se agrupan.">
              {(p) => <select {...p} value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Crear una evaluación nueva</option>{evals.map((x) => <option key={x.id} value={x.id}>Añadir a: {x.name}</option>)}</select>}
            </Field>
          </div>
          {mode === 'url' && (
            <div className="stack" style={{ margin: '8px 0' }}>
              <label><input type="checkbox" checked={render} onChange={(e) => setRender(e.target.checked)} /> Renderizar con navegador (ejecuta el JavaScript y mide contraste y tamaño de controles; solo en tu equipo)</label>
              <label><input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} /> Permitir dirección local (localhost o red privada; solo en tu equipo)</label>
            </div>
          )}
          {mode === 'browser' && (
            <div className="stack" style={{ margin: '8px 0' }}>
              <Notice tone="info">1) Pulsa «Abrir navegador». 2) <strong>Inicia sesión tú mismo</strong> en la ventana que aparece: la aplicación no escribe ni guarda contraseñas. 3) Pulsa «Capturar pantallas»: se recorren los enlaces del mismo sitio (solo se navega; no se pulsan botones ni se envían formularios) y cada pantalla se analiza en una sola evaluación. Los datos de las tablas se reemplazan por «[dato]» antes de analizar.</Notice>
              <label><input type="checkbox" checked={onlyCurrent} onChange={(e) => setOnlyCurrent(e.target.checked)} /> Solo la pantalla que tengo abierta en la ventana (ideal para generar la propuesta de interfaz de <em>una</em> pantalla: antes de capturar, navega en esa ventana hasta la pantalla que quieres)</label>
              {!onlyCurrent && <Field label="Máximo de pantallas">{(p) => <input {...p} type="number" min={1} max={30} value={maxScreens} onChange={(e) => setMaxScreens(e.target.value)} />}</Field>}
              <div className="row">
                <Button onClick={openWin} loading={busy && !win.open}>{win.open ? 'Reabrir navegador' : 'Abrir navegador'}</Button>
                <Button variant="primary" icon="spark" onClick={capture} disabled={!win.open} loading={busy && win.open}>Capturar pantallas</Button>
                {win.open && <Button onClick={closeWin}>Cerrar navegador</Button>}
              </div>
              {win.open && <p className="muted">Ventana abierta en: {win.url}</p>}
            </div>
          )}
          {mode === 'html' && (
            <Field label="HTML de la página" error={err.fields.html} help="Para páginas que exigen iniciar sesión o se construyen con JavaScript: ábrela, pulsa F12 → Consola y ejecuta copy(document.documentElement.outerHTML); luego pega aquí. No pegues contraseñas ni datos personales." full>
              {(p) => <textarea {...p} rows={10} value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} />}
            </Field>
          )}
          <label style={{ display: 'block', margin: '8px 0' }}><input type="checkbox" checked={sample && !target} disabled={!!target} onChange={(e) => setSample(e.target.checked)} /> Agregar participantes, resultados y SUS de ejemplo para la demostración (<strong>simulados</strong>: la evaluación queda marcada DEMO y las pantallas y exportaciones avisan que son ficticios){target && ' — no aplica al añadir a una evaluación existente'}</label>
          <Notice tone="info">Sin navegador el análisis es <strong>estático</strong>: comprueba etiquetas, texto alternativo, idioma, título, encabezados, nombres accesibles, autocomplete y recuperación de contraseña. Con navegador además se mide el contraste y el tamaño de los controles. El recorrido con teclado y los principios de Gestalt quedan «no verificados» para completarlos a mano en la pestaña Auditoría.</Notice>
          {mode !== 'browser' && (
            <div className="row" style={{ marginTop: 16 }}>
              <Button type="submit" variant="primary" icon="spark" loading={busy}>{busy ? 'Analizando…' : target ? 'Añadir pantalla' : 'Analizar página'}</Button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
