// Fórmulas de usabilidad compartidas por el servidor y la interfaz.
// Única fuente de verdad: lo que se calcula en pantalla es lo mismo que se exporta.

export const SUS_QUESTIONS = [
  'Creo que me gustaría usar este sistema con frecuencia.',
  'Encontré el sistema innecesariamente complejo.',
  'Pensé que el sistema era fácil de usar.',
  'Creo que necesitaría el apoyo de un técnico para poder usar este sistema.',
  'Encontré que las diversas funciones del sistema estaban bien integradas.',
  'Pensé que había demasiada inconsistencia en este sistema.',
  'Imagino que la mayoría de las personas aprendería a usar este sistema muy rápidamente.',
  'Encontré el sistema muy incómodo de usar.',
  'Me sentí muy seguro/a usando el sistema.',
  'Necesité aprender muchas cosas antes de poder manejar el sistema.',
];

/** Puntaje SUS (0–100, no es un porcentaje). Impares: r-1. Pares: 5-r. Suma × 2,5. */
export function susScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) return null;
  if (!answers.every((a) => Number.isInteger(a) && a >= 1 && a <= 5)) return null;
  const sum = answers.reduce((acc, a, i) => acc + (i % 2 === 0 ? a - 1 : 5 - a), 0);
  return sum * 2.5;
}

/** Interpretación cualitativa (Bangor, Kortum y Miller, 2009; promedio de la industria ≈ 68). */
export function susGrade(score) {
  if (score == null) return { label: 'Sin datos', tone: 'neutral' };
  if (score >= 85) return { label: 'Excelente', tone: 'good' };
  if (score >= 73) return { label: 'Buena', tone: 'good' };
  if (score >= 68) return { label: 'Aceptable (promedio)', tone: 'ok' };
  if (score >= 51) return { label: 'Pobre', tone: 'warn' };
  return { label: 'Mala', tone: 'bad' };
}

export const median = (nums) => {
  const a = nums.filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
export const mean = (nums) => {
  const a = nums.filter((n) => Number.isFinite(n));
  return a.length ? a.reduce((s, n) => s + n, 0) / a.length : null;
};
export const round = (n, d = 1) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

export const SEVERITY = {
  0: 'No es un problema',
  1: 'Cosmético',
  2: 'Menor',
  3: 'Mayor',
  4: 'Catastrófico',
};

export const HEURISTICS = [
  'H1 Visibilidad del estado del sistema',
  'H2 Correspondencia entre el sistema y el mundo real',
  'H3 Control y libertad del usuario',
  'H4 Consistencia y estándares',
  'H5 Prevención de errores',
  'H6 Reconocimiento antes que recuerdo',
  'H7 Flexibilidad y eficiencia de uso',
  'H8 Diseño estético y minimalista',
  'H9 Ayuda a reconocer y recuperarse de errores',
  'H10 Ayuda y documentación',
];

export const CATEGORIES = ['Navegación', 'Retroalimentación', 'Accesibilidad', 'Etiquetado y contenido', 'Formularios', 'Visualización de datos', 'Rendimiento'];

/**
 * Estadísticas de una evaluación. Criterios (constantes y documentados):
 *  - Éxito: tarea completada sin ayuda del moderador. Tasa = completadas / intentadas × 100.
 *  - Tiempo: mediana de todos los intentos (segundos).
 *  - Errores: promedio de errores por intento y total.
 *  - Satisfacción por tarea (SEQ): escala 1–5, promedio.
 */
export function computeStats({ tasks = [], participants = [], results = [], sus = [], findings = [] }) {
  const byTask = tasks.map((t) => {
    const rs = results.filter((r) => r.taskId === t.id);
    const ok = rs.filter((r) => r.success).length;
    return {
      taskId: t.id,
      code: t.code,
      title: t.title,
      attempts: rs.length,
      successes: ok,
      successRate: rs.length ? round((ok / rs.length) * 100) : null,
      medianSeconds: round(median(rs.map((r) => r.seconds))),
      meanErrors: round(mean(rs.map((r) => r.errors)), 2),
      totalErrors: rs.reduce((s, r) => s + (r.errors || 0), 0),
      meanSatisfaction: round(mean(rs.map((r) => r.satisfaction)), 2),
      targetSeconds: t.targetSeconds ?? null,
    };
  });
  const attempts = results.length;
  const successes = results.filter((r) => r.success).length;
  const susScores = sus.map((s) => susScore(s.answers)).filter((s) => s != null);
  const susMean = mean(susScores);
  const severityDist = [0, 1, 2, 3, 4].map((sev) => ({ severity: sev, label: SEVERITY[sev], count: findings.filter((f) => f.severity === sev).length }));
  const byHeuristic = HEURISTICS.map((h) => ({ heuristic: h, count: findings.filter((f) => f.heuristic === h).length })).filter((h) => h.count);
  return {
    participants: participants.length,
    tasks: tasks.length,
    attempts,
    successRate: attempts ? round((successes / attempts) * 100) : null,
    medianSeconds: round(median(results.map((r) => r.seconds))),
    totalErrors: results.reduce((s, r) => s + (r.errors || 0), 0),
    meanErrors: round(mean(results.map((r) => r.errors)), 2),
    meanSatisfaction: round(mean(results.map((r) => r.satisfaction)), 2),
    sus: { n: susScores.length, mean: round(susMean), min: susScores.length ? Math.min(...susScores) : null, max: susScores.length ? Math.max(...susScores) : null, grade: susGrade(susMean), scores: susScores },
    byTask,
    findings: { total: findings.length, severityDist, byHeuristic },
    smallSample: participants.length < 5,
  };
}

/** Prioridad explicable: severidad (1–4) × proporción de participantes afectados. */
export function priorityOf(finding, participantCount) {
  const affected = (finding.participantIds || []).length;
  // Sin participantes (evaluación heurística de expertos) el hallazgo cuenta como observado por completo.
  const ratio = participantCount ? Math.min(1, affected / participantCount) : 1;
  const score = round(finding.severity * ratio, 2);
  const level = participantCount === 0 ? (finding.severity >= 3 ? 'Alta' : finding.severity === 2 ? 'Media' : 'Baja') : finding.severity >= 4 || score >= 2 ? 'Alta' : score >= 1 ? 'Media' : 'Baja';
  return { score, level, affected, ratio: round(ratio, 2) };
}

export const pctChange = (from, to) => (from == null || to == null || from === 0 ? null : round(((to - from) / Math.abs(from)) * 100));
