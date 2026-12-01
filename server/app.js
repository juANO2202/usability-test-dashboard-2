import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load, save, uid, now, evaluationBundle } from './db.js';
import * as V from './validate.js';
import { computeStats, priorityOf, round, pctChange, susScore, CATEGORIES } from '../shared/metrics.js';
import { generateBacklog, ollamaStatus, AI_CONFIG } from './ai.js';
import { toMarkdown, toPdf } from './exporters.js';
import { seedDemo, removeDemo } from './seed-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' });
    next();
  });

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
    for (const k of ['tasks', 'participants', 'results', 'sus', 'findings', 'backlogs']) db[k] = db[k].filter((x) => x.evaluationId !== id);
    save();
    res.status(204).end();
  });

  const needEval = (req, res) => {
    const e = load().evaluations.find((x) => x.id === req.params.id);
    if (!e) notFound(res, 'Evaluación');
    return e;
  };
  const nextCode = (list, prefix, pad = 2, sep = '') => `${prefix}${sep}${String(list.length + 1).padStart(pad, '0')}`;

  // ---------- Tareas ----------
  app.post('/api/evaluations/:id/tasks', (req, res) => {
    const e = needEval(req, res); if (!e) return;
    const { value, fields } = V.task(req.body || {});
    if (Object.keys(fields).length) return bad(res, fields);
    const db = load();
    const mine = db.tasks.filter((t) => t.evaluationId === e.id);
    const t = { id: uid('ta'), evaluationId: e.id, code: `T${mine.length + 1}`, ...value };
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
    db.findings = db.findings.filter((x) => x.id !== req.params.fid); save(); res.status(204).end();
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
    generateBacklog(b, { useAI: req.body?.useAI !== false, onProgress: (p) => { job.progress = p; } })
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

  // ---------- Datos de demostración ----------
  app.post('/api/demo/seed', (req, res) => { res.status(201).json(seedDemo()); });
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
