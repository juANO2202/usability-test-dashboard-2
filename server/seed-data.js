// Datos de DEMOSTRACIÓN. Son ficticios, se generan con un generador pseudoaleatorio con semilla fija
// y siempre quedan marcados con isDemo=true (insignia "DEMO" en la interfaz y en las exportaciones).
// Sirven para que el docente pueda recorrer el flujo completo sin depender de pruebas reales.
// Los resultados reales del equipo se registran desde la interfaz y reemplazan a estos.
import { load, save, uid, now } from './db.js';
import { seedAutosolucion } from './seed-autosolucion.js';
import { susScore } from '../shared/metrics.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TASKS = [
  ['Crear una nueva evaluación de usabilidad', 'Crear una evaluación con nombre y objetivo.', 'La evaluación aparece en la lista sin ayuda.', 90],
  ['Registrar el resultado de un participante en una tarea', 'Ingresar tiempo, errores y satisfacción.', 'El registro queda guardado y visible.', 120],
  ['Encontrar la tarea con menor tasa de éxito', 'Usar el dashboard para identificar la tarea más difícil.', 'Nombra la tarea correcta.', 100],
  ['Filtrar el dashboard por una sola tarea', 'Ver las métricas de una única tarea.', 'Las métricas mostradas corresponden a esa tarea.', 90],
  ['Exportar el reporte de resultados', 'Descargar el reporte en un archivo.', 'El archivo se descarga.', 90],
  ['Identificar el hallazgo de mayor severidad', 'Localizar el hallazgo más grave registrado.', 'Indica el hallazgo con severidad 4.', 80],
];

// [probabilidad de éxito, mediana de segundos, errores promedio] por tarea
const V1 = [[0.75, 95, 0.8], [0.6, 125, 1.2], [0.5, 105, 1.4], [0.38, 115, 1.8], [0.25, 150, 2.1], [0.5, 90, 1.2]];
const V2 = [[0.95, 55, 0.2], [0.9, 72, 0.3], [0.9, 48, 0.3], [0.9, 42, 0.2], [0.85, 62, 0.3], [0.9, 38, 0.2]];

const PROFILES = [['Estudiante de 5.º semestre', 'Media'], ['Estudiante de 3.er semestre', 'Baja'], ['Docente de la carrera', 'Media'], ['Estudiante de 7.º semestre', 'Alta'], ['Egresado/a, desarrollador junior', 'Alta'], ['Estudiante de 2.º semestre', 'Baja'], ['Personal administrativo', 'Baja'], ['Estudiante de 6.º semestre', 'Media']];

const FINDINGS_V1 = [
  { t: 4, title: 'La opción de exportar no se encuentra', description: 'La acción de exportar está al final de la página, con un ícono sin texto. Varios participantes recorrieron el menú sin verla.', evidence: 'Observación: se abrieron 3 menús distintos antes de encontrarla.', heuristic: 'H6 Reconocimiento antes que recuerdo', severity: 4, fix: 'Botón "Exportar" con texto en la cabecera del dashboard, operable con teclado.', ft: 4 },
  { t: 3, title: 'No se puede filtrar el dashboard por tarea', description: 'El dashboard solo muestra el agregado general; para ver una tarea hay que revisar todas las filas de la tabla.', evidence: 'Cita: "¿Y cómo veo solo esta tarea?"', heuristic: 'H7 Flexibilidad y eficiencia de uso', severity: 3, fix: 'Filtros por evaluación y tarea con actualización inmediata de métricas y gráficos.', ft: 3 },
  { t: 2, title: 'El formulario de registro no valida ni explica los campos', description: 'Los campos de tiempo y errores aceptan texto y no tienen etiqueta visible; los errores aparecen al enviar sin indicar cuál campo falló.', evidence: 'Observación: dos participantes ingresaron "2 min" en el campo de segundos.', heuristic: 'H5 Prevención de errores', severity: 3, fix: 'Etiquetas visibles, validación en línea y mensajes de error junto a cada campo.', ft: 1 },
  { t: 2, title: 'Texto gris sobre fondo blanco con contraste insuficiente', description: 'Las métricas secundarias y las leyendas usan gris claro; son difíciles de leer, sobre todo en pantallas pequeñas.', evidence: 'Revisión con herramienta de contraste: relación menor a 4,5:1.', heuristic: 'H8 Diseño estético y minimalista', severity: 3, fix: 'Paleta con contraste mínimo 4,5:1 verificado y tamaño base de 16 px.', ft: 2 },
  { t: 3, title: 'No hay estado vacío ni mensaje cuando fallan los datos', description: 'Con una evaluación sin registros el dashboard muestra gráficos vacíos sin explicación.', evidence: 'Cita: "¿Está cargando o no hay nada?"', heuristic: 'H9 Ayuda a reconocer y recuperarse de errores', severity: 3, fix: 'Estados vacíos con instrucción y estados de error de carga con botón de reintento.', ft: 2 },
  { t: 1, title: 'Etiquetas técnicas poco comprensibles ("Run", "Case")', description: 'El menú usa términos en inglés y jerga que los participantes no asociaron con sus tareas.', evidence: 'Observación: dudas al elegir la opción para crear una evaluación.', heuristic: 'H2 Correspondencia entre el sistema y el mundo real', severity: 2, fix: 'Vocabulario del usuario: "Evaluaciones", "Participantes", "Hallazgos".', ft: 0 },
  { t: 2, title: 'No hay confirmación al guardar un registro', description: 'Tras guardar no cambia nada visible; los participantes volvieron a pulsar el botón.', evidence: 'Observación: guardados duplicados en 2 sesiones.', heuristic: 'H1 Visibilidad del estado del sistema', severity: 2, fix: 'Mensaje de confirmación anunciado a lectores de pantalla y registro resaltado.', ft: 1 },
  { t: 6, title: 'La severidad solo se distingue por color', description: 'Los hallazgos usan solo un punto de color para la severidad; no se entiende sin la leyenda y no es accesible para daltonismo.', evidence: 'Revisión de accesibilidad (WCAG 1.4.1).', heuristic: 'H4 Consistencia y estándares', severity: 2, fix: 'Insignias con texto e ícono de forma distinta por nivel.', ft: 5 },
];

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function build(db, { name, params, seed, susQ, objective, version }) {
  const r = rng(seed);
  const ev = { id: uid('ev'), name, version, objective, scope: 'Tareas principales del aplicativo: crear, registrar, analizar y exportar resultados de pruebas de usabilidad.', successCriteria: 'Éxito: la tarea se completa sin ayuda del moderador. Tiempo: mediana de todos los intentos. Errores: acciones incorrectas por intento.', method: 'Prueba moderada individual con pensamiento en voz alta (datos de demostración).', status: 'cerrada', baselineId: null, isDemo: true, createdAt: now() };
  db.evaluations.push(ev);
  const tasks = TASKS.map(([title, description, successCriteria, targetSeconds], i) => {
    const t = { id: uid('ta'), evaluationId: ev.id, code: `T${i + 1}`, title, description, successCriteria, targetSeconds };
    db.tasks.push(t); return t;
  });
  const parts = PROFILES.map(([profile, experience], i) => {
    const p = { id: uid('pa'), evaluationId: ev.id, code: `P${String(i + 1).padStart(2, '0')}`, profile, experience, consent: true, notes: '', createdAt: now() };
    db.participants.push(p); return p;
  });
  const fails = {};
  parts.forEach((p) => {
    const skill = { Baja: -0.12, Media: 0, Alta: 0.1 }[p.experience];
    tasks.forEach((t, i) => {
      const [ps, med, er] = params[i];
      const success = r() < clamp(ps + skill, 0.05, 0.99);
      const seconds = Math.round(med * (0.7 + r() * 0.7) * (success ? 1 : 1.25));
      const errors = Math.max(0, Math.round(er * (success ? 0.6 : 1.8) + (r() - 0.5) * 1.6));
      const satisfaction = clamp(Math.round((success ? 4 : 2) + (r() - 0.5) * 1.6 + (version === 'final' ? 0.4 : 0)), 1, 5);
      db.results.push({ id: uid('re'), evaluationId: ev.id, participantId: p.id, taskId: t.id, success, seconds, errors, satisfaction, notes: '', createdAt: now() });
      if (!success) (fails[t.code] ||= []).push(p.id);
    });
    const q = clamp(susQ + (r() - 0.5) * 0.3 + skill * 0.4, 0.2, 0.97);
    const answers = Array.from({ length: 10 }, (_, k) => clamp(Math.round(k % 2 === 0 ? 1 + 4 * q + (r() - 0.5) * 1.4 : 5 - 4 * q + (r() - 0.5) * 1.4), 1, 5));
    db.sus.push({ id: uid('su'), evaluationId: ev.id, participantId: p.id, answers, score: susScore(answers), createdAt: now() });
  });
  return { ev, tasks, parts, fails, r };
}

export function seedDashboardDemo() {
  const db = load();
  if (db.evaluations.some((e) => e.isDemo)) return { created: false, message: 'Los datos de demostración ya existen.' };
  const v1 = build(db, { name: 'Usability Test Dashboard – evaluación inicial (DEMO)', params: V1, seed: 20260526, susQ: 0.52, objective: 'Medir la usabilidad de la versión inicial del aplicativo e identificar problemas prioritarios.', version: 'inicial' });
  const v2 = build(db, { name: 'Usability Test Dashboard 2.0 – evaluación final (DEMO)', params: V2, seed: 20261120, susQ: 0.8, objective: 'Verificar si las mejoras implementadas resuelven los problemas encontrados en la evaluación inicial.', version: 'final' });
  v2.ev.baselineId = v1.ev.id;
  FINDINGS_V1.forEach((f, i) => {
    const task = v1.tasks[f.ft];
    const affected = (v1.fails[task.code] || []).slice(0, Math.max(2, Math.min(7, Math.round(v1.parts.length * (f.severity / 5)))));
    const solved = [0, 1, 2, 5].includes(i); // el resto queda abierto: alimenta el backlog
    db.findings.push({
      id: uid('fi'), evaluationId: v1.ev.id, code: `H-${String(i + 1).padStart(2, '0')}`, title: f.title, description: f.description, evidence: f.evidence, taskId: task.id,
      heuristic: f.heuristic, severity: f.severity, participantIds: affected,
      status: solved ? 'validado' : 'abierto', improvement: solved ? f.fix : '', reference: '',
      validation: solved ? { evaluationId: v2.ev.id, taskId: v2.tasks[f.ft].id } : null, createdAt: now(),
    });
  });
  save();
  return { created: true, evaluations: [v1.ev.id, v2.ev.id] };
}

/** Lo que carga «Cargar datos demo»: el ejemplo precargado de AutoSolución. (El conjunto ficticio del propio dashboard sigue en seedDashboardDemo.) */
export const seedDemo = () => seedAutosolucion();

/** Quita los datos de ejemplo: evaluaciones DEMO ficticias y el ejemplo precargado de AutoSolución. */
export function removeDemo() {
  const db = load();
  const ids = new Set(db.evaluations.filter((e) => e.isDemo || e.preloaded).map((e) => e.id));
  db.evaluations = db.evaluations.filter((e) => !ids.has(e.id));
  for (const k of ['tasks', 'participants', 'results', 'sus', 'findings', 'backlogs', 'audits', 'prototypes']) db[k] = db[k].filter((x) => !ids.has(x.evaluationId));
  save();
  return { removed: ids.size };
}
