// Datos SIMULADOS para poder mostrar el flujo completo (resultados, SUS, backlog) sin hacer la prueba con personas.
// Se generan a partir de la evaluación real: las tareas que tienen hallazgos graves fallan más y tardan más.
// La evaluación queda marcada isDemo: pantallas y exportaciones avisan que los resultados son ficticios.
import { uid, now } from './db.js';
import { susScore } from '../shared/metrics.js';

const PROFILES = [['Estudiante de Software, 5.º semestre', 'Alta'], ['Estudiante de Software, 5.º semestre', 'Media'], ['Estudiante de Software, 5.º semestre', 'Media'], ['Estudiante de Software, 5.º semestre', 'Baja'], ['Estudiante de Software, 5.º semestre', 'Baja']];
const SIM = 'Dato simulado para la demostración.';
const FAIL_BY_SEVERITY = [0.05, 0.15, 0.35, 0.6, 0.8]; // probabilidad de no completar la tarea según el hallazgo más grave

// Generador pseudoaleatorio determinista: la misma evaluación produce siempre los mismos datos.
function rng(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

/** Agrega 5 participantes (P01–P05), un resultado por participante y tarea, 5 SUS y los afectados de cada hallazgo. */
export function addSampleData(db, evaluationId) {
  const ev = db.evaluations.find((e) => e.id === evaluationId);
  if (!ev) return null;
  const rand = rng(evaluationId);
  const tasks = db.tasks.filter((t) => t.evaluationId === evaluationId);
  const findings = db.findings.filter((f) => f.evaluationId === evaluationId);
  ev.isDemo = true;
  ev.status = 'en curso';

  const parts = PROFILES.map(([profile, experience], i) => ({
    id: uid('pa'), evaluationId, code: `P${String(i + 1).padStart(2, '0')}`, profile, experience, consent: false,
    notes: 'Participante simulado (datos de ejemplo). Consentimiento informado pendiente de firma el día de la prueba real.', createdAt: now(),
  }));
  db.participants.push(...parts);
  const skill = { Alta: 0.8, Media: 1, Baja: 1.25 }; // quien tiene menos experiencia tarda más y falla más

  const failed = {}; // taskId -> participantes que no la completaron
  let failures = 0, total = 0;
  for (const t of tasks) {
    const sev = findings.filter((f) => f.taskId === t.id).reduce((m, f) => Math.max(m, f.severity), 0);
    for (const p of parts) {
      const fail = rand() < clamp(FAIL_BY_SEVERITY[sev] * skill[p.experience], 0, 0.95);
      const base = t.targetSeconds || 40;
      const seconds = Math.round(clamp(base * skill[p.experience] * (fail ? 1.6 + rand() * 1.2 : 0.7 + rand() * 0.7), 5, 600));
      const errors = fail ? 2 + Math.floor(rand() * 4) : Math.floor(rand() * 2.4);
      const satisfaction = fail ? 1 + Math.floor(rand() * 2) : 3 + Math.floor(rand() * 3);
      db.results.push({ id: uid('re'), evaluationId, participantId: p.id, taskId: t.id, success: !fail, seconds, errors, satisfaction, notes: SIM, createdAt: now() });
      if (fail) (failed[t.id] ||= []).push(p.id);
      failures += fail ? 1 : 0; total++;
    }
  }

  // SUS: la calidad percibida baja cuando fallan más tareas (impares suman con respuestas altas, pares con respuestas bajas).
  const quality = total ? 1 - failures / total : 0.6;
  for (const p of parts) {
    const q = clamp(quality * 0.9 + 0.05 + (rand() - 0.5) * 0.3 + (p.experience === 'Alta' ? 0.08 : p.experience === 'Baja' ? -0.08 : 0), 0.05, 0.98);
    const answers = Array.from({ length: 10 }, (_, i) => clamp(Math.round((i % 2 === 0 ? 1 + 4 * q : 5 - 4 * q) + (rand() - 0.5) * 1.2), 1, 5));
    db.sus.push({ id: uid('su'), evaluationId, participantId: p.id, answers, score: susScore(answers), createdAt: now() });
  }

  // Afectados por hallazgo: quienes fallaron su tarea; si no tiene tarea o nadie falló, un grupo proporcional a la severidad.
  for (const f of findings) {
    const own = (failed[f.taskId] || []).slice();
    const n = clamp(Math.ceil((f.severity / 4) * parts.length), 1, parts.length);
    const extra = parts.map((p) => p.id).filter((id) => !own.includes(id));
    f.participantIds = f.severity > 0 ? [...own, ...extra].slice(0, Math.max(own.length, n)) : [];
  }
  return { participants: parts.length, results: tasks.length * parts.length, sus: parts.length };
}
