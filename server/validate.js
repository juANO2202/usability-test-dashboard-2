// Validadores de entrada. Devuelven { value, fields } donde fields es un mapa campo -> mensaje claro.
import { HEURISTICS } from '../shared/metrics.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const int = (v) => (v === '' || v == null ? NaN : Number(v));

export function evaluation(b, { partial = false } = {}) {
  const f = {};
  const v = {};
  v.name = str(b.name); if (!partial || 'name' in b) { if (v.name.length < 3) f.name = 'Escribe un nombre de al menos 3 caracteres.'; if (v.name.length > 120) f.name = 'El nombre no puede superar 120 caracteres.'; }
  v.version = b.version === 'final' ? 'final' : 'inicial';
  v.objective = str(b.objective); if (!partial || 'objective' in b) if (v.objective.length < 10) f.objective = 'Describe el objetivo en al menos 10 caracteres.';
  v.scope = str(b.scope);
  v.successCriteria = str(b.successCriteria);
  v.method = str(b.method);
  v.status = ['planificada', 'en curso', 'cerrada'].includes(b.status) ? b.status : 'planificada';
  v.baselineId = str(b.baselineId) || null;
  return { value: v, fields: f };
}

export function task(b) {
  const f = {};
  const v = { title: str(b.title), description: str(b.description), successCriteria: str(b.successCriteria), targetSeconds: b.targetSeconds === '' || b.targetSeconds == null ? null : int(b.targetSeconds) };
  if (v.title.length < 3) f.title = 'El título de la tarea necesita al menos 3 caracteres.';
  if (v.successCriteria.length < 5) f.successCriteria = 'Define qué significa completar la tarea con éxito (mínimo 5 caracteres).';
  if (v.targetSeconds != null && (!Number.isFinite(v.targetSeconds) || v.targetSeconds <= 0 || v.targetSeconds > 3600)) f.targetSeconds = 'El tiempo objetivo debe estar entre 1 y 3600 segundos.';
  return { value: v, fields: f };
}

export function participant(b) {
  const f = {};
  const v = { profile: str(b.profile), experience: ['Baja', 'Media', 'Alta'].includes(b.experience) ? b.experience : null, consent: b.consent === true, notes: str(b.notes) };
  if (v.profile.length < 3) f.profile = 'Describe el perfil (por ejemplo, "Estudiante de 5.º semestre").';
  if (!v.experience) f.experience = 'Selecciona el nivel de experiencia.';
  if (!v.consent) f.consent = 'Se requiere el consentimiento informado antes de registrar al participante.';
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(`${v.profile} ${v.notes}`)) f.profile = 'No escribas correos ni nombres: el registro debe ser anónimo.';
  return { value: v, fields: f };
}

export function result(b) {
  const f = {};
  const v = { participantId: str(b.participantId), taskId: str(b.taskId), success: b.success === true, seconds: int(b.seconds), errors: int(b.errors), satisfaction: int(b.satisfaction), notes: str(b.notes) };
  if (!v.participantId) f.participantId = 'Selecciona un participante.';
  if (!v.taskId) f.taskId = 'Selecciona una tarea.';
  if (!Number.isFinite(v.seconds) || v.seconds < 0 || v.seconds > 7200) f.seconds = 'Ingresa el tiempo en segundos (0 a 7200).';
  if (!Number.isInteger(v.errors) || v.errors < 0 || v.errors > 99) f.errors = 'Ingresa el número de errores (entero de 0 a 99).';
  if (!Number.isInteger(v.satisfaction) || v.satisfaction < 1 || v.satisfaction > 5) f.satisfaction = 'La satisfacción va de 1 a 5.';
  return { value: v, fields: f };
}

export function sus(b) {
  const f = {};
  const answers = Array.isArray(b.answers) ? b.answers.map(Number) : [];
  const v = { participantId: str(b.participantId), answers };
  if (!v.participantId) f.participantId = 'Selecciona un participante.';
  if (answers.length !== 10 || !answers.every((a) => Number.isInteger(a) && a >= 1 && a <= 5)) f.answers = 'Responde las 10 preguntas con valores de 1 a 5.';
  return { value: v, fields: f };
}

export function finding(b) {
  const f = {};
  const sev = int(b.severity);
  const v = {
    title: str(b.title), description: str(b.description), evidence: str(b.evidence), taskId: str(b.taskId) || null,
    heuristic: str(b.heuristic), severity: sev, participantIds: Array.isArray(b.participantIds) ? b.participantIds : [],
    status: ['abierto', 'en progreso', 'corregido', 'validado'].includes(b.status) ? b.status : 'abierto',
    improvement: str(b.improvement), reference: str(b.reference), validation: b.validation && b.validation.evaluationId ? { evaluationId: str(b.validation.evaluationId), taskId: str(b.validation.taskId) || null } : null,
  };
  if (v.title.length < 5) f.title = 'El título del hallazgo necesita al menos 5 caracteres.';
  if (v.description.length < 10) f.description = 'Describe el problema observado (mínimo 10 caracteres).';
  if (!HEURISTICS.includes(v.heuristic)) f.heuristic = 'Selecciona la heurística de Nielsen que se vulnera.';
  if (!Number.isInteger(sev) || sev < 0 || sev > 4) f.severity = 'La severidad va de 0 a 4.';
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(`${v.description} ${v.evidence}`)) f.description = 'Quita correos o datos personales: la evidencia debe ser anónima.';
  if (['corregido', 'validado'].includes(v.status) && v.improvement.length < 5) f.improvement = 'Describe la mejora implementada para marcar el hallazgo como corregido.';
  if (v.status === 'validado' && !v.validation) f.validation = 'Indica la evaluación final que valida la corrección.';
  return { value: v, fields: f };
}
