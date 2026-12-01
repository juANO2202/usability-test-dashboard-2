// Crea una evaluación a partir de un análisis y permite AÑADIR más pantallas a una evaluación existente.
// Los hallazgos se agrupan por regla (key): si varias pantallas fallan igual, hay un solo hallazgo con la evidencia de cada una.
import { defaultTasks } from './analyzer.js';
import { uid, now } from './db.js';

const RANK = { 'no cumple': 3, cumple: 2, 'no verificado': 1 };
const MAX_SCREENS = 30;

const label = (a) => ({ login: 'Inicio de sesión', formulario: 'Formulario', generica: 'Página' }[a.pageType]);

/** Combina el estado de un criterio: «no cumple» manda; «cumple» gana a «no verificado». Nunca baja un «no cumple». */
export function mergeWcag(base = [], add = [], where = '') {
  const out = base.map((x) => ({ ...x }));
  for (const n of add) {
    const cur = out.find((x) => x.criterion === n.criterion);
    if (!cur) { out.push({ ...n, note: where ? `${where}: ${n.note}` : n.note }); continue; }
    if (RANK[n.status] > RANK[cur.status]) { cur.status = n.status; cur.note = where ? `${where}: ${n.note}` : n.note; }
    else if (n.status === 'no cumple' && cur.status === 'no cumple' && where && !cur.note.includes(where)) cur.note = `${cur.note} También en ${where}.`.slice(0, 400);
  }
  return out;
}

const compact = (a, url) => ({ url, pageType: a.pageType, stats: a.stats, measured: !!a.measured, keys: a.findings.map((f) => f.key) });

function newFinding(ev, tasks, f, n, where) {
  return { id: uid('fi'), evaluationId: ev.id, code: `H-${String(n).padStart(2, '0')}`, key: f.key, title: f.title, description: f.description, evidence: where ? `${where}: ${f.evidence}` : f.evidence,
    taskId: (tasks.find((t) => t.code === f.taskCode) || tasks[0])?.id, heuristic: f.heuristic, severity: f.severity, participantIds: [], status: 'abierto', improvement: '', reference: '', validation: null, createdAt: now() };
}

/** Crea la evaluación con la primera pantalla. Devuelve la evaluación. */
export function createEvaluation(db, a, { url = null, name = '', mode = 'url', truncated = false } = {}) {
  let host = 'Página pegada';
  try { if (url) { const u = new URL(url); host = u.hostname + (u.pathname !== '/' ? u.pathname : ''); } } catch { /* sin URL válida */ }
  const ev = { id: uid('ev'), name: String(name || '').trim().slice(0, 120) || `${host} — ${label(a)} (análisis automático)`, version: 'inicial', status: 'en curso', isDemo: false, createdAt: now(),
    objective: `Evaluar la usabilidad y accesibilidad de ${url || 'la página analizada'} y proponer mejoras priorizadas.`, scope: url || 'HTML pegado por el equipo', successCriteria: 'Los usuarios completan las tareas sin errores ni ayuda.',
    method: a.measured ? 'Análisis con navegador (HTML renderizado, contraste y tamaño de controles medidos), WCAG 2.2 y heurísticas de Nielsen, más revisión manual del equipo.' : 'Análisis automático del HTML (WCAG 2.2, heurísticas de Nielsen) más revisión manual del equipo.', baselineId: null };
  db.evaluations.push(ev);
  const tasks = defaultTasks(a.pageType).map((t, i) => ({ id: uid('ta'), evaluationId: ev.id, code: `T${i + 1}`, ...t }));
  db.tasks.push(...tasks);
  const findings = a.findings.map((f, i) => newFinding(ev, tasks, f, i + 1));
  db.findings.push(...findings);
  const actions = Object.fromEntries(a.findings.map((f, i) => [findings[i].code, { effort: f.effort, proposal: f.proposal }]));
  db.audits.push({ evaluationId: ev.id, updatedAt: now(), screens: [url || 'HTML pegado'], wcag: a.wcag, gestalt: a.gestalt, actions, snapshot: a.snapshot,
    source: { mode, url, pageType: a.pageType, stats: a.stats, truncated, screens: [compact(a, url || 'HTML pegado')] } });
  return { ev, findings: findings.length };
}

/** Añade una pantalla a una evaluación existente. Devuelve { added, merged } (hallazgos nuevos y repetidos). */
export function addScreen(db, evaluationId, a, url) {
  const ev = db.evaluations.find((e) => e.id === evaluationId);
  if (!ev) return null;
  const where = url || 'HTML pegado';
  let audit = db.audits.find((x) => x.evaluationId === evaluationId);
  if (!audit) { audit = { evaluationId, updatedAt: now(), screens: [], wcag: [], gestalt: [], actions: {} }; db.audits.push(audit); }
  if ((audit.screens || []).length >= MAX_SCREENS) throw Object.assign(new Error(`Una evaluación admite hasta ${MAX_SCREENS} pantallas.`), { status: 422 });
  const tasks = db.tasks.filter((t) => t.evaluationId === evaluationId);
  const mine = db.findings.filter((f) => f.evaluationId === evaluationId);
  let n = mine.reduce((m, f) => Math.max(m, Number(String(f.code).slice(2)) || 0), 0);
  let added = 0, merged = 0;
  for (const f of a.findings) {
    const same = mine.find((x) => x.key === f.key);
    if (same) {
      merged++;
      if (!same.evidence.includes(where)) same.evidence = `${same.evidence} · ${where}: ${f.evidence}`.slice(0, 900);
      same.severity = Math.max(same.severity, f.severity);
    } else {
      added++;
      const nf = newFinding(ev, tasks, f, ++n, where);
      db.findings.push(nf); mine.push(nf);
      audit.actions = { ...(audit.actions || {}), [nf.code]: { effort: f.effort, proposal: f.proposal } };
    }
  }
  audit.wcag = mergeWcag(audit.wcag, a.wcag, where);
  if (!(audit.gestalt || []).length) audit.gestalt = a.gestalt;
  audit.screens = [...new Set([...(audit.screens || []), where])];
  audit.source = { ...(audit.source || {}), screens: [...(audit.source?.screens || []), compact(a, where)] };
  if (!audit.snapshot) audit.snapshot = a.snapshot;
  audit.updatedAt = now();
  return { added, merged, screens: audit.screens.length };
}

