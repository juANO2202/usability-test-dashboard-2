import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load, save, uid, now, nextCode, evaluationBundle } from './db.js';
import * as V from './validate.js';
import { computeStats, round, pctChange, susScore, CATEGORIES } from '../shared/metrics.js';
import { generateBacklog, ollamaStatus } from './ai.js';
import { toMarkdown, toPdf } from './exporters.js';
import { buildMatrices, generatePrototype, screenView, validateAudit } from './audit.js';
import { analyzeHtml, fetchPage, validateUrl, AnalyzeError } from './analyzer.js';
import { createEvaluation, addScreen } from './screens.js';
import { addSampleData } from './sample.js';
import { renderPage, openSession, sessionStatus, closeSession, captureSession } from './browser.js';
import { seedDemo, seedDashboardDemo, removeDemo } from './seed-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '3mb' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' });
    next();
  });

  // Registro de operaciones que cambian datos (útil para saber quién creó o borró algo): método, ruta y origen.
  if (process.env.NODE_ENV !== 'test' && !process.env.UTD_DB_FILE?.includes('utd-')) app.use('/api', (req, res, next) => { if (req.method !== 'GET') console.log(`[api] ${new Date().toISOString()} ${req.method} ${req.originalUrl} desde ${req.socket.remoteAddress} (${req.headers['user-agent']?.slice(0, 40) || '-'})`); next(); });

  const bad = (res, fields, msg = 'Revisa los campos marcados.') => res.status(400).json({ error: msg, fields });
  const notFound = (res, what = 'Recurso') => res.status(404).json({ error: `${what} no encontrado.` });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  app.get('/api/health', (req, res) => res.json({ ok: true, time: now() }));
  app.get('/api/ai/status', wrap(async (req, res) => res.json(await ollamaStatus())));

  // ---------- Evaluaciones ----------
  app.get('/api/evaluations', (req, res) => {
    const db = load();
    res.json(db.evaluations.map((e) => {
      const b = evaluationBundle(e.id);
      const s = computeStats(b);
      return { ...e, counts: { tasks: b.tasks.length, participants: b.participants.length, findings: b.findings.length }, successRate: s.successRate, susMean: s.sus.mean, hasBacklog: !!b.backlog };
    }));
  });

  app.post('/api/evaluations', (req, res) => {
    const { value, fields } = V.evaluation(req.body || {});
    if (Object.keys(fields).length) return bad(res, fields);
    const db = load();
    const e = { id: uid('ev'), ...value, isDemo: false, createdAt: now() };
    db.evaluations.push(e); save();
    res.status(201).json(e);
  });

  app.get('/api/evaluations/:id', (req, res) => {
    const b = evaluationBundle(req.params.id);
    if (!b) return notFound(res, 'Evaluación');
    res.json({ ...b, stats: computeStats(b) });
  });

  app.put('/api/evaluations/:id', (req, res) => {
    const db = load();
    const e = db.evaluations.find((x) => x.id === req.params.id);
    if (!e) return notFound(res, 'Evaluación');
    const { value, fields } = V.evaluation({ ...e, ...req.body });
    if (Object.keys(fields).length) return bad(res, fields);
    Object.assign(e, value); save();
    res.json(e);
  });

  app.delete('/api/evaluations/:id', (req, res) => {
    const db = load();
    if (!db.evaluations.some((e) => e.id === req.params.id)) return notFound(res, 'Evaluación');
    const id = req.params.id;
    db.evaluations = db.evaluations.filter((e) => e.id !== id);
    for (const k of ['tasks', 'participants', 'results', 'sus', 'findings', 'backlogs', 'audits', 'prototypes']) db[k] = db[k].filter((x) => x.evaluationId !== id);
    // Referencias que apuntaban a la evaluación borrada: línea base y validaciones de hallazgos de otras evaluaciones.
    db.evaluations.forEach((e) => { if (e.baselineId === id) e.baselineId = null; });
    db.findings.forEach((f) => { if (f.validation?.evaluationId === id) { f.validation = null; if (f.status === 'validado') f.status = 'corregido'; } });
    save();
    res.status(204).end();
  });

  const needEval = (req, res) => {
    const e = load().evaluations.find((x) => x.id === req.params.id);
    if (!e) notFound(res, 'Evaluación');
    return e;
  };

  // ---------- Tareas ----------
  app.post('/api/evaluations/:id/tasks', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = V.task(req.body || {});
    if (Object.keys(fields).length) return bad(res, fields);
    const db = load();
    const mine = db.tasks.filter((t) => t.evaluationId === e.id);
    const t = { id: uid('ta'), evaluationId: e.id, code: nextCode(mine, 'T', 1), ...value };
    db.tasks.push(t); save(); res.status(201).json(t);
  });
  app.put('/api/evaluations/:id/tasks/:tid', (req, res) => {
    const db = load();
    const t = db.tasks.find((x) => x.id === req.params.tid && x.evaluationId === req.params.id);
    if (!t) return notFound(res, 'Tarea');
    const { value, fields } = V.task({ ...t, ...req.body });
    if (Object.keys(fields).length) return bad(res, fields);
    Object.assign(t, value); save(); res.json(t);
  });
  app.delete('/api/evaluations/:id/tasks/:tid', (req, res) => {
    const db = load();
    if (!db.tasks.some((x) => x.id === req.params.tid && x.evaluationId === req.params.id)) return notFound(res, 'Tarea');
    db.tasks = db.tasks.filter((x) => x.id !== req.params.tid);
    db.results = db.results.filter((r) => r.taskId !== req.params.tid);
    db.findings.forEach((f) => { if (f.taskId === req.params.tid) f.taskId = null; });
    save(); res.status(204).end();
  });

  // ---------- Participantes ----------
  app.post('/api/evaluations/:id/participants', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = V.participant(req.body || {});
    if (Object.keys(fields).length) return bad(res, fields);
    const db = load();
    const mine = db.participants.filter((p) => p.evaluationId === e.id);
    const p = { id: uid('pa'), evaluationId: e.id, code: nextCode(mine, 'P'), ...value, createdAt: now() };
    db.participants.push(p); save(); res.status(201).json(p);
  });
  app.delete('/api/evaluations/:id/participants/:pid', (req, res) => {
    const db = load();
    if (!db.participants.some((x) => x.id === req.params.pid && x.evaluationId === req.params.id)) return notFound(res, 'Participante');
    const pid = req.params.pid;
    db.participants = db.participants.filter((x) => x.id !== pid);
    db.results = db.results.filter((r) => r.participantId !== pid);
    db.sus = db.sus.filter((r) => r.participantId !== pid);
    db.findings.forEach((f) => { f.participantIds = (f.participantIds || []).filter((x) => x !== pid); });
    save(); res.status(204).end();
  });

  // ---------- Registro (resultado por participante y tarea) ----------
  app.post('/api/evaluations/:id/results', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = V.result(req.body || {});
    const db = load();
    if (!fields.participantId && !db.participants.some((p) => p.id === value.participantId && p.evaluationId === e.id)) fields.participantId = 'El participante no pertenece a esta evaluación.';
    if (!fields.taskId && !db.tasks.some((t) => t.id === value.taskId && t.evaluationId === e.id)) fields.taskId = 'La tarea no pertenece a esta evaluación.';
    if (Object.keys(fields).length) return bad(res, fields);
    let r = db.results.find((x) => x.participantId === value.participantId && x.taskId === value.taskId);
    if (r) Object.assign(r, value, { updatedAt: now() });
    else { r = { id: uid('re'), evaluationId: e.id, ...value, createdAt: now() }; db.results.push(r); }
    save(); res.status(201).json(r);
  });
  app.delete('/api/evaluations/:id/results/:rid', (req, res) => {
    const db = load();
    if (!db.results.some((x) => x.id === req.params.rid && x.evaluationId === req.params.id)) return notFound(res, 'Registro');
    db.results = db.results.filter((x) => x.id !== req.params.rid); save(); res.status(204).end();
  });

  // ---------- SUS ----------
  app.post('/api/evaluations/:id/sus', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = V.sus(req.body || {});
    const db = load();
    if (!fields.participantId && !db.participants.some((p) => p.id === value.participantId && p.evaluationId === e.id)) fields.participantId = 'El participante no pertenece a esta evaluación.';
    if (Object.keys(fields).length) return bad(res, fields);
    const score = susScore(value.answers);
    let r = db.sus.find((x) => x.participantId === value.participantId);
    if (r) Object.assign(r, value, { score, updatedAt: now() });
    else { r = { id: uid('su'), evaluationId: e.id, ...value, score, createdAt: now() }; db.sus.push(r); }
    save(); res.status(201).json(r);
  });

  // ---------- Hallazgos ----------
  // Los vínculos de un hallazgo (tarea, participantes, evaluación que valida) deben existir y pertenecer a la evaluación.
  const checkFindingLinks = (db, evaluationId, value, fields) => {
    if (value.taskId && !db.tasks.some((t) => t.id === value.taskId && t.evaluationId === evaluationId)) fields.taskId = 'La tarea no pertenece a esta evaluación.';
    const own = new Set(db.participants.filter((p) => p.evaluationId === evaluationId).map((p) => p.id));
    if (value.participantIds.some((p) => !own.has(p))) fields.participantIds = 'Algún participante no pertenece a esta evaluación.';
    if (value.validation) {
      const vev = db.evaluations.find((x) => x.id === value.validation.evaluationId);
      if (!vev) fields.validation = 'La evaluación que valida la corrección no existe.';
      else if (value.validation.taskId && !db.tasks.some((t) => t.id === value.validation.taskId && t.evaluationId === vev.id)) fields.validation = 'La tarea de validación no pertenece a esa evaluación.';
    }
  };
  app.post('/api/evaluations/:id/findings', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = V.finding(req.body || {});
    const db = load();
    checkFindingLinks(db, e.id, value, fields);
    if (Object.keys(fields).length) return bad(res, fields);
    const mine = db.findings.filter((f) => f.evaluationId === e.id);
    const f = { id: uid('fi'), evaluationId: e.id, code: nextCode(mine, 'H', 2, '-'), ...value, createdAt: now() };
    db.findings.push(f); save(); res.status(201).json(f);
  });
  app.put('/api/evaluations/:id/findings/:fid', (req, res) => {
    const db = load();
    const f = db.findings.find((x) => x.id === req.params.fid && x.evaluationId === req.params.id);
    if (!f) return notFound(res, 'Hallazgo');
    const { value, fields } = V.finding({ ...f, ...req.body });
    checkFindingLinks(db, f.evaluationId, value, fields);
    if (Object.keys(fields).length) return bad(res, fields);
    Object.assign(f, value, { updatedAt: now() }); save(); res.json(f);
  });
  app.delete('/api/evaluations/:id/findings/:fid', (req, res) => {
    const db = load();
    if (!db.findings.some((x) => x.id === req.params.fid && x.evaluationId === req.params.id)) return notFound(res, 'Hallazgo');
    const gone = db.findings.find((x) => x.id === req.params.fid);
    db.findings = db.findings.filter((x) => x !== gone);
    const audit = db.audits.find((a) => a.evaluationId === gone.evaluationId);
    if (audit?.actions) delete audit.actions[gone.code]; // para que un hallazgo futuro no herede su propuesta
    save(); res.status(204).end();
  });

  // ---------- Dashboard / comparación / trazabilidad ----------
  app.get('/api/evaluations/:id/stats', (req, res) => {
    const b = evaluationBundle(req.params.id);
    if (!b) return notFound(res, 'Evaluación');
    let { tasks, results } = b;
    const only = req.query.task;
    if (only) { tasks = tasks.filter((t) => t.id === only); results = results.filter((r) => r.taskId === only); }
    res.json({ evaluation: b.evaluation, stats: computeStats({ ...b, tasks, results }), filteredTask: only || null });
  });

  app.get('/api/compare', (req, res) => {
    const a = evaluationBundle(String(req.query.base || ''));
    const b = evaluationBundle(String(req.query.target || ''));
    if (!a || !b) return notFound(res, 'Evaluación a comparar');
    const sa = computeStats(a), sb = computeStats(b);
    const metric = (key, label, unit, better) => {
      const from = key === 'sus' ? sa.sus.mean : sa[key], to = key === 'sus' ? sb.sus.mean : sb[key];
      const delta = from != null && to != null ? round(to - from, 1) : null;
      return { key, label, unit, better, from, to, delta, pct: pctChange(from, to), improved: delta == null ? null : better === 'up' ? delta > 0 : delta < 0 };
    };
    const tasks = a.tasks.map((t) => {
      const other = b.tasks.find((x) => x.code === t.code);
      const x = sa.byTask.find((s) => s.taskId === t.id);
      const y = other ? sb.byTask.find((s) => s.taskId === other.id) : null;
      return { code: t.code, title: other?.title || t.title, equivalent: !!other && other.title === t.title, before: x, after: y };
    });
    const limitations = [];
    if (sa.participants !== sb.participants) limitations.push(`Tamaños de muestra distintos (${sa.participants} frente a ${sb.participants} participantes).`);
    if (sa.smallSample || sb.smallSample) limitations.push('Muestra menor a 5 participantes: los resultados son indicativos, no estadísticamente concluyentes.');
    if (a.evaluation.isDemo || b.evaluation.isDemo) limitations.push('Al menos una de las evaluaciones contiene datos de demostración (ficticios).');
    if (tasks.some((t) => !t.equivalent)) limitations.push('Algunas tareas no tienen el mismo enunciado en ambas versiones.');
    res.json({ base: { id: a.evaluation.id, name: a.evaluation.name, isDemo: !!a.evaluation.isDemo, stats: sa }, target: { id: b.evaluation.id, name: b.evaluation.name, isDemo: !!b.evaluation.isDemo, stats: sb }, metrics: [metric('successRate', 'Éxito de tareas', '%', 'up'), metric('medianSeconds', 'Mediana de tiempo', 's', 'down'), metric('meanErrors', 'Errores por intento', '', 'down'), metric('meanSatisfaction', 'Satisfacción por tarea (1–5)', '', 'up'), metric('sus', 'SUS (0–100)', '', 'up')], tasks, limitations });
  });

  app.get('/api/traceability', (req, res) => {
    const db = load();
    const rows = db.findings.map((f) => {
      const ev = db.evaluations.find((e) => e.id === f.evaluationId);
      const bl = db.backlogs.find((x) => x.evaluationId === f.evaluationId);
      const item = bl?.items.find((i) => i.findingId === f.id);
      let validation = null;
      if (f.validation) {
        const vev = db.evaluations.find((e) => e.id === f.validation.evaluationId);
        const before = f.taskId ? computeStats(evaluationBundle(f.evaluationId)).byTask.find((t) => t.taskId === f.taskId) : null;
        const after = f.validation.taskId ? computeStats(evaluationBundle(f.validation.evaluationId)).byTask.find((t) => t.taskId === f.validation.taskId) : null;
        validation = { evaluation: vev?.name, isDemo: !!vev?.isDemo, before, after };
      }
      return { id: f.id, evaluationId: f.evaluationId, evaluation: ev?.name, isDemo: !!ev?.isDemo, code: f.code, title: f.title, severity: f.severity, heuristic: f.heuristic, status: f.status, backlog: item ? { id: item.id, status: item.status, priority: item.priority } : null, improvement: f.improvement, reference: f.reference, validation };
    });
    res.json(rows);
  });

  // ---------- Backlog con IA ----------
  const jobs = new Map();
  const JOB_TTL_MS = 60 * 60 * 1000;
  const pruneJobs = () => { const limit = Date.now() - JOB_TTL_MS; for (const [id, j] of jobs) if (j.state !== 'running' && j.finishedAt < limit) jobs.delete(id); };
  app.post('/api/evaluations/:id/backlog/generate', (req, res) => {
    const b = evaluationBundle(req.params.id);
    if (!b) return notFound(res, 'Evaluación');
    if (!b.findings.length) return res.status(422).json({ error: 'La evaluación no tiene hallazgos registrados. Registra al menos uno en la pestaña Hallazgos.' });
    if (b.backlog && !req.body?.replace && b.backlog.items.some((i) => i.status !== 'pendiente')) return res.status(409).json({ error: 'Ya existe un backlog con decisiones de revisión. Confirma que deseas reemplazarlo.', needsConfirm: true });
    pruneJobs();
    if ([...jobs.values()].some((j) => j.state === 'running' && j.evaluationId === b.evaluation.id)) return res.status(409).json({ error: 'Ya hay una generación en curso para esta evaluación. Espera a que termine.' });
    const jobId = uid('job');
    const job = { id: jobId, evaluationId: b.evaluation.id, state: 'running', progress: { done: 0, total: b.findings.length + 1, message: 'Iniciando…' } };
    jobs.set(jobId, job);
    generateBacklog(b, { useAI: req.body?.useAI !== false, detail: req.body?.detail === true, onProgress: (p) => { job.progress = p; } })
      .then((bl) => {
        const db = load();
        db.backlogs = db.backlogs.filter((x) => x.evaluationId !== b.evaluation.id);
        db.backlogs.push(bl); save();
        job.state = 'done'; job.finishedAt = Date.now();
      })
      .catch((e) => { job.state = 'error'; job.error = e.message; job.finishedAt = Date.now(); });
    res.status(202).json({ jobId });
  });
  app.get('/api/jobs/:jid', (req, res) => {
    const j = jobs.get(req.params.jid);
    if (!j) return notFound(res, 'Tarea');
    res.json(j);
  });
  app.get('/api/evaluations/:id/backlog', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    res.json(load().backlogs.find((b) => b.evaluationId === e.id) || null);
  });
  // Revisión humana: aceptar, descartar, editar. Cada cambio queda en el registro de decisiones.
  app.patch('/api/evaluations/:id/backlog/items/:iid', (req, res) => {
    const db = load();
    const bl = db.backlogs.find((b) => b.evaluationId === req.params.id);
    const item = bl?.items.find((i) => i.id === req.params.iid);
    if (!item) return notFound(res, 'Ítem del backlog');
    const body = req.body || {};
    const fields = {};
    if ('status' in body && !['pendiente', 'aceptado', 'descartado'].includes(body.status)) fields.status = 'Estado no válido.';
    if (body.story) for (const k of ['como', 'quiero', 'para']) if (!String(body.story[k] ?? item.story[k]).trim()) fields[`story.${k}`] = 'Este campo no puede quedar vacío.';
    if ('category' in body && !CATEGORIES.includes(body.category)) fields.category = 'Categoría no válida.';
    if (body.tasks && (!Array.isArray(body.tasks) || !body.tasks.length || body.tasks.some((t) => !String(t.title || '').trim()))) fields.tasks = 'Cada tarea necesita un título y debe haber al menos una.';
    if (body.criteria && (!Array.isArray(body.criteria) || !body.criteria.length || body.criteria.some((c) => !String(c).trim()))) fields.criteria = 'Cada criterio necesita texto y debe haber al menos uno.';
    if (Object.keys(fields).length) return bad(res, fields);
    const log = (action) => bl.decisions.push({ at: now(), itemId: item.id, action });
    if (body.story || body.tasks || body.criteria || body.category) {
      if (body.category) item.category = body.category;
      if (body.story) item.story = { como: body.story.como.trim(), quiero: body.story.quiero.trim(), para: body.story.para.trim() };
      if (body.tasks) item.tasks = body.tasks.map((t, i) => ({ code: t.code || `${item.id.replace('HU', 'T')}.${i + 1}`, title: String(t.title).trim(), detail: String(t.detail || '').trim() }));
      if (body.criteria) item.criteria = body.criteria.map((c) => String(c).trim());
      item.edited = true; log('editado');
    }
    if (body.status && body.status !== item.status) { item.status = body.status; log(body.status); }
    save(); res.json(item);
  });

  const exportBundle = (req, res) => {
    const b = evaluationBundle(req.params.id);
    if (!b) { notFound(res, 'Evaluación'); return null; }
    if (!b.backlog) { res.status(404).json({ error: 'Aún no hay un backlog generado para esta evaluación.' }); return null; }
    return b;
  };
  const safeName = (b) => b.evaluation.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'backlog';
  app.get('/api/evaluations/:id/backlog.md', (req, res) => {
    const b = exportBundle(req, res); if (!b) return;
    res.set({ 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Disposition': `attachment; filename="sprint-backlog-${safeName(b)}.md"` });
    res.send(toMarkdown(b, b.backlog, { all: req.query.all === '1' }));
  });
  app.get('/api/evaluations/:id/backlog.pdf', wrap(async (req, res) => {
    const b = exportBundle(req, res); if (!b) return;
    const buf = await toPdf(b, b.backlog, { all: req.query.all === '1' });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="sprint-backlog-${safeName(b)}.pdf"` });
    res.send(buf);
  }));

  // ---------- Analizar una página (URL, HTML pegado o navegador) y crear la evaluación ----------
  // Las direcciones locales y el modo navegador solo se aceptan desde el mismo equipo (o con ALLOW_PRIVATE_URLS=true),
  // para que un servidor desplegado no sirva para escanear redes internas ni abrir navegadores.
  // Además de la IP de origen se exige un Host local, para que una página externa no pueda usar DNS rebinding contra estas rutas.
  const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
  const isLocalRequest = (req) => process.env.ALLOW_PRIVATE_URLS === 'true' || (!req.headers['x-forwarded-for'] && LOCAL_HOST.test(req.headers.host || '') && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress));
  const needLocal = (req, res) => { if (isLocalRequest(req)) return true; res.status(403).json({ error: 'Esta opción solo está disponible al usar la aplicación en el mismo equipo (o con ALLOW_PRIVATE_URLS=true).' }); return false; };
  const fail = (res, e) => { if (e instanceof AnalyzeError) { res.status(e.status).json({ error: e.message, fields: e.fields }); return true; } return false; };

  /** Obtiene {html, finalUrl, measures, truncated} según el modo pedido. */
  const loadSource = async (req, res) => {
    const { url, html, render, allowLocal } = req.body || {};
    const wantsLocal = allowLocal === true;
    if ((wantsLocal || render === true) && !needLocal(req, res)) return null;
    const src = typeof html === 'string' ? html.trim() : '';
    if (src) {
      if (src.length < 30 || !/<[a-z][\s\S]*>/i.test(src)) { bad(res, { html: 'El texto pegado no parece HTML.' }); return null; }
      return { html: src, finalUrl: String(url || '').trim() || null, measures: null, truncated: false, mode: 'html' };
    }
    if (!String(url || '').trim()) { bad(res, { url: 'Escribe la dirección de la página o pega su HTML.' }); return null; }
    try {
      if (render === true) {
        await validateUrl(String(url).trim(), { allowPrivate: wantsLocal });
        const r = await renderPage(String(url).trim());
        return { html: r.html, finalUrl: r.finalUrl, measures: r.measures, truncated: false, mode: 'browser' };
      }
      const p = await fetchPage(String(url).trim(), { allowPrivate: wantsLocal || undefined });
      return { ...p, measures: null, mode: 'url' };
    } catch (e) { if (fail(res, e)) return null; throw e; }
  };

  app.post('/api/analyze', wrap(async (req, res) => {
    const s = await loadSource(req, res); if (!s) return;
    const a = analyzeHtml(s.html, { url: s.finalUrl, measures: s.measures });
    const db = load();
    const { ev, findings } = createEvaluation(db, a, { url: s.finalUrl, name: req.body?.name, mode: s.mode, truncated: s.truncated });
    const sample = req.body?.sample === true ? addSampleData(db, ev.id) : null; // participantes, resultados y SUS simulados (evaluación marcada DEMO)
    save();
    res.status(201).json({ evaluationId: ev.id, name: ev.name, pageType: a.pageType, findings, sample, warnings: [...a.warnings, ...(s.truncated ? ['La página superó 2 MB y se analizó solo el inicio.'] : [])], stats: a.stats });
  }));

  // Añade una pantalla (URL, HTML pegado o navegador) a una evaluación que ya existe.
  app.post('/api/evaluations/:id/screens', wrap(async (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const s = await loadSource(req, res); if (!s) return;
    const a = analyzeHtml(s.html, { url: s.finalUrl, measures: s.measures });
    const db = load();
    let r;
    try { r = addScreen(db, e.id, a, s.finalUrl); } catch (x) { if (x.status) return res.status(x.status).json({ error: x.message }); throw x; }
    save();
    res.status(201).json({ evaluationId: e.id, ...r, warnings: a.warnings });
  }));

  // ---------- Navegador con ventana visible (pantallas con login) ----------
  app.post('/api/browser/open', wrap(async (req, res) => {
    if (!needLocal(req, res)) return;
    const url = String(req.body?.url || '').trim();
    try { await validateUrl(url, { allowPrivate: true }); res.json(await openSession(url)); } catch (e) { if (fail(res, e)) return; throw e; }
  }));
  app.get('/api/browser/status', wrap(async (req, res) => { if (!needLocal(req, res)) return; res.json(await sessionStatus()); }));
  app.post('/api/browser/close', wrap(async (req, res) => { if (!needLocal(req, res)) return; await closeSession(); res.json({ open: false }); }));
  // Recorre la sesión abierta y crea UNA evaluación con todas las pantallas (o las añade a la evaluación indicada).
  app.post('/api/browser/capture', wrap(async (req, res) => {
    if (!needLocal(req, res)) return;
    const { name, evaluationId, onlyCurrent, sample } = req.body || {};
    const max = Math.min(Math.max(Number(req.body?.maxScreens) || 12, 1), 30);
    if (evaluationId && !load().evaluations.some((x) => x.id === evaluationId)) return notFound(res, 'Evaluación');
    let screens;
    try { screens = await captureSession({ maxScreens: max, onlyCurrent: onlyCurrent === true }); } catch (e) { if (fail(res, e)) return; throw e; }
    const db = load();
    let evId = evaluationId, added = 0, merged = 0, evName = '';
    const todo = [...screens];
    if (!evId) {
      const f = todo.shift();
      const a0 = analyzeHtml(f.html, { url: f.url, measures: f.measures });
      const r0 = createEvaluation(db, a0, { url: f.url, name, mode: 'browser' });
      evId = r0.ev.id; evName = r0.ev.name; added = r0.findings;
    } else evName = db.evaluations.find((x) => x.id === evId).name;
    for (const sc of todo) {
      const r = addScreen(db, evId, analyzeHtml(sc.html, { url: sc.url, measures: sc.measures }), sc.url);
      added += r.added; merged += r.merged;
    }
    const simulated = !evaluationId && sample === true ? addSampleData(db, evId) : null; // solo al crear la evaluación, con todas las pantallas ya analizadas
    save();
    res.status(201).json({ evaluationId: evId, name: evName, sample: simulated, screens: screens.map((s) => new URL(s.url).pathname), findingsAdded: added, findingsMerged: merged });
  }));

  // ---------- Auditoría de interfaz (matrices) y propuesta de interfaz con IA ----------
  app.get('/api/evaluations/:id/audit', (req, res) => {
    const b = evaluationBundle(req.params.id);
    if (!b) return notFound(res, 'Evaluación');
    res.json({ audit: b.audit, matrices: buildMatrices(b, b.audit || {}) });
  });
  app.put('/api/evaluations/:id/audit', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = validateAudit(req.body || {});
    if (Object.keys(fields).length) return bad(res, fields);
    const db = load();
    const prev = db.audits.find((a) => a.evaluationId === e.id) || {};
    db.audits = db.audits.filter((a) => a.evaluationId !== e.id);
    db.audits.push({ evaluationId: e.id, snapshot: prev.snapshot, source: prev.source, ...value, updatedAt: now() });
    save();
    res.json(buildMatrices(evaluationBundle(e.id), db.audits.at(-1)));
  });
  // Una propuesta por pantalla capturada. «screen» es una de audit.screens; vacío = la primera.
  const protoOf = (db, evId, screen) => {
    const audit = db.audits.find((a) => a.evaluationId === evId);
    const first = audit?.screens?.[0] || null;
    const want = screen || first;
    return db.prototypes.find((p) => p.evaluationId === evId && (p.screen || first) === want) || null;
  };
  const screenOf = (req, res, b) => {
    const screen = String(req.body?.screen ?? req.query.screen ?? '');
    if (screen && !(b?.audit?.screens || []).includes(screen)) { bad(res, { screen: 'Esa pantalla no pertenece a la evaluación.' }); return null; }
    return screen;
  };
  app.post('/api/evaluations/:id/prototype/generate', wrap(async (req, res) => {
    const b = evaluationBundle(req.params.id);
    if (!b) return notFound(res, 'Evaluación');
    const screen = screenOf(req, res, b); if (screen === null) return;
    if (!b.findings.some((f) => f.severity > 0)) return res.status(422).json({ error: 'Registra al menos un hallazgo con severidad mayor que 0 antes de generar la interfaz.' });
    const p = await generatePrototype(b, b.audit, { useAI: req.body?.useAI !== false, full: req.body?.full === true, screen });
    const db = load();
    const old = protoOf(db, b.evaluation.id, screen);
    db.prototypes = db.prototypes.filter((x) => x !== old);
    db.prototypes.push(p); save();
    res.status(201).json(p);
  }));
  app.get('/api/evaluations/:id/prototype', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    res.json(protoOf(load(), e.id, String(req.query.screen || '')));
  });
  // Qué pantallas ya tienen propuesta (para marcarlas en la lista).
  app.get('/api/evaluations/:id/prototypes', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const db = load();
    const first = db.audits.find((a) => a.evaluationId === e.id)?.screens?.[0] || null;
    res.json(db.prototypes.filter((p) => p.evaluationId === e.id).map((p) => ({ screen: p.screen || first, source: p.source, mode: p.mode, generatedAt: p.generatedAt })));
  });
  app.get('/api/evaluations/:id/prototype.html', (req, res) => {
    const p = protoOf(load(), req.params.id, String(req.query.screen || ''));
    if (!p) return notFound(res, 'Propuesta de interfaz');
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'", 'Content-Disposition': 'attachment; filename="propuesta-interfaz.html"' });
    res.send(p.html);
  });

  // ---------- Datos de demostración ----------
  app.post('/api/demo/seed', (req, res) => { res.status(201).json(req.body?.set === 'dashboard' ? seedDashboardDemo() : seedDemo()); });
  app.delete('/api/demo', (req, res) => { res.json(removeDemo()); });

  // ---------- Archivos estáticos (build de producción) ----------
  const dist = path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido.' });
    console.error('[error]', err);
    res.status(500).json({ error: 'Error interno del servidor.' });
  });
  return app;
}
