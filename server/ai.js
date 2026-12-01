// Módulo de IA: convierte datos reales de una evaluación en un borrador de Sprint Backlog.
//
// Flujo (guía del docente, sección 5):
//  1 Entrada      -> datos de la evaluación, anonimizados (solo códigos P01, nunca nombres).
//  2 Procesamiento-> el modelo local (Ollama) clasifica, resume y redacta; la PRIORIDAD la calcula
//                    el código con una fórmula explicable (severidad × participantes afectados).
//  3 Borrador     -> historia de usuario + tareas técnicas + criterios de aceptación + hallazgo vinculado.
//  4 Revisión     -> el equipo acepta, edita o descarta (rutas en app.js).
//  5 Exportación  -> .md y PDF (exporters.js).
//
// Protecciones contra recomendaciones sin sustento:
//  - Cada ítem nace de UN hallazgo real; el modelo no puede inventar hallazgos nuevos.
//  - Toda cifra citada por el modelo debe existir en los datos enviados; si no, se descarta su texto
//    y se usa una justificación generada solo con los datos.
//  - Si Ollama no responde o devuelve JSON inválido, ese ítem se genera con plantillas (source: "reglas")
//    y queda marcado, de modo que nunca se presenta como salida del modelo.
import { CATEGORIES, computeStats, priorityOf } from '../shared/metrics.js';
import { maskEmails } from '../shared/privacy.js';

export const AI_CONFIG = () => ({
  url: process.env.OLLAMA_URL || 'http://127.0.0.1:11434',
  model: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
  timeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS) || 240000,
});

export async function ollamaStatus() {
  const cfg = AI_CONFIG();
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(`${cfg.url}/api/tags`, { signal: ctl.signal });
    clearTimeout(t);
    const j = await r.json();
    const models = (j.models || []).map((m) => m.name);
    return { available: true, url: cfg.url, model: cfg.model, modelInstalled: models.some((m) => m === cfg.model || m.startsWith(cfg.model + ':')), models };
  } catch (e) {
    return { available: false, url: cfg.url, model: cfg.model, modelInstalled: false, models: [], error: e.name === 'AbortError' ? 'Tiempo de espera agotado' : e.message };
  }
}

/** Una llamada al modelo local; devuelve el texto de la respuesta. Compartida con la propuesta de interfaz (audit.js). */
export async function ollamaChat(messages, { json = false, temperature = 0.2, numCtx = 4096, numPredict, timeoutMs } = {}) {
  const cfg = AI_CONFIG();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs || cfg.timeoutMs);
  try {
    const r = await fetch(`${cfg.url}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // keep_alive: el modelo queda cargado 30 min (cargarlo cuesta varios segundos); num_predict acota la respuesta.
      body: JSON.stringify({ model: cfg.model, messages, stream: false, keep_alive: '30m', ...(json ? { format: 'json' } : {}), options: { temperature, num_ctx: numCtx, ...(numPredict ? { num_predict: numPredict } : {}) } }),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`Ollama respondió ${r.status}`);
    return (await r.json())?.message?.content ?? '';
  } finally {
    clearTimeout(timer);
  }
}

async function chatJSON(messages, opts = {}) {
  const raw = await ollamaChat(messages, { json: true, ...opts });
  return { raw, parsed: JSON.parse(raw) };
}

// Respuestas ya VALIDADAS (mismo modelo, modo y datos): regenerar un borrador sin cambios es instantáneo.
// Las respuestas rechazadas nunca se guardan.
const cache = new Map();
const cacheKey = (messages, opts) => `${AI_CONFIG().model}|${JSON.stringify([messages, opts])}`;
export const clearAiCache = () => cache.clear();
function remember(key, value) {
  cache.set(key, value);
  if (cache.size > 200) cache.delete(cache.keys().next().value);
}

// ---------- Anonimización ----------
const PHONE = /\b\d{7,}\b/g;
export const anonymize = (text = '') => maskEmails(text).replace(PHONE, '[número]');

// ---------- Contexto enviado al modelo ----------
export function buildFindingContext(bundle, finding, stats) {
  const task = bundle.tasks.find((t) => t.id === finding.taskId);
  const ts = task ? stats.byTask.find((x) => x.taskId === task.id) : null;
  const prio = priorityOf(finding, bundle.participants.length);
  const ev = bundle.evaluation;
  return {
    plan: { objetivo: anonymize(ev.objective), alcance: anonymize(ev.scope || ''), criterios_de_exito: anonymize(ev.successCriteria || '') },
    resultados_globales: { tasa_exito_pct: stats.successRate, mediana_segundos: stats.medianSeconds, sus_0_a_100: stats.sus.mean },
    hallazgo: { codigo: finding.code, titulo: anonymize(finding.title), descripcion: anonymize(finding.description), evidencia: anonymize(finding.evidence || ''), heuristica: finding.heuristic, severidad: finding.severity, participantes_afectados: prio.affected, participantes_total: bundle.participants.length },
    tarea: task ? { codigo: task.code, titulo: task.title, criterio_de_exito: task.successCriteria, tasa_exito_pct: ts.successRate, mediana_segundos: ts.medianSeconds, errores_promedio: ts.meanErrors, satisfaccion_1_a_5: ts.meanSatisfaction } : null,
    prioridad_calculada: prio.level,
  };
}

const allowedNumbers = (ctx, extra = []) => {
  const set = new Set(extra.map(String));
  const walk = (v) => {
    if (typeof v === 'number') set.add(String(v));
    else if (typeof v === 'string') (v.match(/\d+(?:[.,]\d+)?/g) || []).forEach((n) => set.add(n.replace(',', '.')));
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(ctx);
  return set;
};

/** Verdadero si todas las cifras del texto aparecen en los datos de entrada (o son ordinales triviales 1–3). */
export function numbersGrounded(text, ctx) {
  const ok = allowedNumbers(ctx, ['1', '2', '3']);
  const nums = (String(text).match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(',', '.'));
  return nums.every((n) => ok.has(n) || ok.has(String(Number(n))));
}

/** ¿La evaluación es sobre este mismo dashboard (datos DEMO o de uso propio)? Cambia el rol de usuario y la descripción de la app. */
const isSelfEval = (ev) => !!ev.isDemo || /usability test dashboard/i.test(`${ev.name} ${ev.scope || ''}`);
const roleOf = (ev) => (isSelfEval(ev) ? 'evaluador de usabilidad' : 'usuario del sistema');

export const systemPrompt = (ev, { fast = false } = {}) => `Eres un analista de usabilidad que ayuda a un equipo SCRUM de una universidad.
${isSelfEval(ev)
    ? 'La aplicación evaluada es "Usability Test Dashboard": una herramienta web para registrar pruebas de usabilidad (evaluaciones, tareas, participantes, resultados, hallazgos), ver un dashboard y exportar reportes. Sus usuarios son evaluadores, moderadores e investigadores de usabilidad. NO es un sistema de enseñanza ni de otro dominio.'
    : `La aplicación evaluada es «${anonymize(ev.name)}»${ev.scope ? ` (alcance: ${anonymize(ev.scope).slice(0, 300)})` : ''}. Sus usuarios son las personas que la usan en su trabajo; no asumas que es una herramienta de usabilidad ni de otro dominio distinto al descrito.`}
Recibes UN hallazgo real de una evaluación de usabilidad con sus métricas. Propón la corrección más directa y concreta del problema descrito.
Reglas estrictas:
- En "historia", "como" es un rol de usuario de la aplicación (por ejemplo: ${roleOf(ev)}); "quiero" y "para" NO deben empezar con las palabras "que" ni "para".
${fast ? '' : '- Los criterios deben ser verificables y distintos entre sí; no repitas la misma condición.\n'}- Responde SOLO con un objeto JSON válido, en español.
- Usa únicamente los datos recibidos. No inventes cifras, participantes ni funciones que no se mencionen.
- No cites números que no estén en los datos.
- "categoria" debe ser exactamente una de: ${CATEGORIES.join(' | ')}.
- "prioridad_sugerida" debe ser Alta, Media o Baja, según severidad, participantes afectados y métricas de la tarea; explica en "justificacion".
${fast ? 'Responde de forma breve: cada campo de texto en una sola frase corta.\n' : ''}Formato:
${fast
    ? '{"categoria":"...","prioridad_sugerida":"Alta|Media|Baja","recomendacion":"una frase con la acción recomendada","historia":{"como":"...","quiero":"...","para":"..."},"justificacion":"una frase basada en los datos"}'
    : '{"categoria":"...","prioridad_sugerida":"Alta|Media|Baja","recomendacion":"una frase con la acción recomendada","historia":{"como":"...","quiero":"...","para":"..."},"tareas":[{"titulo":"...","detalle":"..."}],"criterios":["Dado ... cuando ... entonces ..."],"justificacion":"una o dos frases basadas en los datos"}'}
${fast ? '' : 'Entre 2 y 4 tareas técnicas y entre 2 y 4 criterios de aceptación verificables.'}`;

export const userPrompt = (ctx, { fast = false } = {}) => `Datos del hallazgo y sus métricas (JSON):\n${JSON.stringify(ctx)}\n\n${fast ? 'Genera la historia de usuario y la recomendación para corregirlo.' : 'Genera la historia de usuario, las tareas técnicas y los criterios de aceptación para corregirlo.'}`;

// ---------- Validación de la salida del modelo ----------
const isStr = (s, min = 3) => typeof s === 'string' && s.trim().length >= min;
export function validateDraft(d, ctx, { needLists = true } = {}) {
  const problems = [];
  if (!d || typeof d !== 'object') return { ok: false, problems: ['No es un objeto'] };
  const cat = CATEGORIES.find((c) => c.toLowerCase() === String(d.categoria || '').toLowerCase());
  if (!cat) problems.push('categoría fuera de la lista');
  const h = d.historia || {};
  if (!isStr(h.como) || !isStr(h.quiero) || !isStr(h.para)) problems.push('historia incompleta');
  const prio = ['Alta', 'Media', 'Baja'].find((x) => x.toLowerCase() === String(d.prioridad_sugerida || '').toLowerCase());
  if (!prio) problems.push('prioridad sugerida no válida');
  const tareas = Array.isArray(d.tareas) ? d.tareas.filter((t) => t && isStr(t.titulo)) : [];
  if (needLists && tareas.length < 1) problems.push('sin tareas técnicas');
  const criterios = Array.isArray(d.criterios) ? d.criterios.filter((c) => isStr(c, 8)) : [];
  if (needLists && criterios.length < 1) problems.push('sin criterios de aceptación');
  if (problems.length) return { ok: false, problems };
  let justificacion = isStr(d.justificacion, 8) ? d.justificacion.trim() : '';
  const recomendacion = isStr(d.recomendacion, 8) ? d.recomendacion.trim() : '';
  const joined = [h.como, h.quiero, h.para, justificacion, recomendacion, ...tareas.map((t) => `${t.titulo} ${t.detalle || ''}`), ...criterios].join(' ');
  if (!numbersGrounded(joined, ctx)) {
    // Cifras que no están en los datos: se rechaza el borrador completo del modelo.
    return { ok: false, problems: ['contiene cifras que no existen en los datos de la evaluación'] };
  }
  return {
    ok: true,
    value: {
      category: cat,
      aiPriority: prio,
      recommendation: recomendacion,
      story: { como: h.como.trim().replace(/^(un|una)\s+/i, '').replace(/[.]$/, ''), quiero: h.quiero.trim().replace(/^que\s+/i, '').replace(/[.]$/, ''), para: h.para.trim().replace(/^para\s+(que\s+)?/i, '').replace(/[.]$/, '') },
      tasks: tareas.slice(0, 4).map((t) => ({ title: t.titulo.trim(), detail: String(t.detalle || '').trim() })),
      criteria: criterios.slice(0, 4).map((c) => c.trim()),
      rationale: justificacion,
    },
  };
}

// ---------- Plantillas (respaldo sin IA) ----------
const RULES = {
  H1: { cat: 'Retroalimentación', quiero: 'ver siempre qué está pasando (cargando, guardado, error)', tasks: [['Agregar indicador de estado', 'Mostrar carga, éxito y error con texto y no solo con color.'], ['Anunciar cambios a lectores de pantalla', 'Usar una región aria-live para mensajes de estado.']], crit: ['Dado una acción en curso, cuando el sistema procesa, entonces se muestra un indicador con texto.', 'Dado que la acción termina, entonces aparece una confirmación visible y anunciada por lector de pantalla.'] },
  H2: { cat: 'Etiquetado y contenido', quiero: 'entender las etiquetas sin conocer jerga técnica', tasks: [['Revisar y renombrar etiquetas', 'Sustituir términos técnicos por vocabulario del usuario.'], ['Validar etiquetas con participantes', 'Prueba rápida de comprensión con el glosario nuevo.']], crit: ['Dado el menú principal, cuando un usuario nuevo lo lee, entonces identifica cada opción sin ayuda.', 'Las etiquetas usan el mismo término en toda la aplicación.'] },
  H3: { cat: 'Navegación', quiero: 'poder deshacer o salir de una acción sin perder mi trabajo', tasks: [['Agregar cancelar/deshacer', 'Incluir salida clara en formularios y diálogos.'], ['Conservar el borrador', 'Guardar el estado del formulario al navegar.']], crit: ['Dado un formulario a medias, cuando el usuario cancela, entonces regresa a la pantalla anterior sin errores.', 'Los datos digitados se conservan al volver.'] },
  H4: { cat: 'Etiquetado y contenido', quiero: 'que los elementos iguales se vean y funcionen igual', tasks: [['Unificar componentes', 'Definir un solo estilo de botón, tabla y formulario.'], ['Documentar el sistema de diseño', 'Tokens de color, tipografía y espaciado.']], crit: ['Dado cualquier pantalla, cuando se comparan acciones equivalentes, entonces usan el mismo componente.', 'Los tokens de diseño se aplican sin valores sueltos.'] },
  H5: { cat: 'Formularios', quiero: 'que el sistema me impida o me advierta de errores antes de cometerlos', tasks: [['Validar campos en línea', 'Mensaje junto al campo, con ejemplo del formato esperado.'], ['Confirmar acciones destructivas', 'Diálogo de confirmación con la consecuencia explicada.']], crit: ['Dado un campo inválido, cuando el usuario sale del campo, entonces ve el error junto al campo.', 'Las acciones destructivas piden confirmación explícita.'] },
  H6: { cat: 'Navegación', quiero: 'reconocer las opciones en pantalla sin tener que recordarlas', tasks: [['Hacer visibles las acciones clave', 'Mostrar la acción principal en la cabecera con etiqueta de texto.'], ['Agregar etiquetas a los íconos', 'Texto visible o accesible en cada ícono.']], crit: ['Dado la pantalla principal, cuando el usuario busca la acción, entonces la ve sin abrir menús.', 'Cada ícono tiene etiqueta accesible.'] },
  H7: { cat: 'Navegación', quiero: 'acceder más rápido a lo que uso con frecuencia', tasks: [['Agregar filtros y búsqueda', 'Filtrar por evaluación y tarea.'], ['Atajos de teclado', 'Documentar y mostrar los atajos principales.']], crit: ['Dado una lista larga, cuando el usuario filtra, entonces la lista se actualiza sin recargar.', 'Las acciones frecuentes son operables con teclado.'] },
  H8: { cat: 'Visualización de datos', quiero: 'ver solo la información relevante, bien jerarquizada', tasks: [['Reducir ruido visual', 'Eliminar elementos que no aportan a la tarea.'], ['Aplicar jerarquía y proximidad', 'Agrupar datos relacionados.']], crit: ['Dado el dashboard, cuando se abre, entonces los indicadores clave se distinguen en menos de cinco segundos.', 'Los gráficos tienen título, unidades y leyenda.'] },
  H9: { cat: 'Retroalimentación', quiero: 'entender qué falló y cómo corregirlo', tasks: [['Reescribir mensajes de error', 'Lenguaje claro, causa y siguiente paso.'], ['Estado vacío y de error de carga', 'Pantallas con explicación y acción de reintento.']], crit: ['Dado un error, cuando se muestra, entonces explica la causa y propone una acción.', 'Si fallan los datos, aparece un estado de error con botón de reintento.'] },
  H10: { cat: 'Etiquetado y contenido', quiero: 'encontrar ayuda breve cuando la necesito', tasks: [['Ayuda contextual', 'Textos de apoyo junto a campos complejos.'], ['Página de ayuda', 'Guía de tareas frecuentes.']], crit: ['Dado un campo complejo, cuando el usuario lo enfoca, entonces ve una ayuda breve.', 'La ayuda es accesible por teclado.'] },
};

export function ruleDraft(finding, ctx, ev = {}) {
  const key = (finding.heuristic || '').split(' ')[0];
  const r = RULES[key] || RULES.H1;
  const f = ctx.hallazgo;
  const a11y = /contraste|teclado|foco|lector|etiqueta accesible|aria/i.test(`${finding.title} ${finding.description}`);
  return {
    category: a11y ? 'Accesibilidad' : r.cat,
    story: { como: roleOf(ev), quiero: `${r.quiero} (hallazgo ${f.codigo}: ${f.titulo})`, para: 'completar mis tareas con menos errores y en menos tiempo' },
    tasks: r.tasks.map(([title, detail]) => ({ title, detail })),
    criteria: r.crit,
    rationale: dataRationale(ctx),
  };
}

/** Justificación construida únicamente con datos (sin IA). */
export function dataRationale(ctx) {
  const f = ctx.hallazgo;
  const t = ctx.tarea;
  let s = f.participantes_total ? `El hallazgo ${f.codigo} (severidad ${f.severidad}) afectó a ${f.participantes_afectados} de ${f.participantes_total} participantes` : `El hallazgo ${f.codigo} (severidad ${f.severidad}) se observó en una evaluación heurística de expertos`;
  if (t?.tasa_exito_pct != null) s += `; en la tarea ${t.codigo} la tasa de éxito fue ${t.tasa_exito_pct}%${t.mediana_segundos != null ? ` y la mediana de tiempo ${t.mediana_segundos} s` : ''}`;
  return s + '.';
}

export function ruleSummary(bundle, stats, items) {
  const alta = items.filter((i) => i.priority === 'Alta').length;
  const worst = [...stats.byTask].filter((t) => t.successRate != null).sort((a, b) => a.successRate - b.successRate)[0];
  const head = stats.attempts
    ? `La evaluación "${bundle.evaluation.name}" reunió ${stats.participants} participantes y ${stats.attempts} intentos de tarea, con tasa de éxito de ${stats.successRate}% y mediana de ${stats.medianSeconds} s. `
    : `La evaluación "${bundle.evaluation.name}" es una evaluación heurística de expertos: no tiene participantes ni intentos de tarea, por lo que no hay métricas de éxito ni de tiempo. `;
  return head +
    (stats.sus.n ? `El SUS promedio fue ${stats.sus.mean} (${stats.sus.grade.label}). ` : '') +
    `Se registraron ${bundle.findings.length} hallazgos, ${alta} de prioridad alta. ` +
    (worst ? `La tarea con menor éxito fue ${worst.code} (${worst.successRate}%).` : '');
}

// ---------- Orquestación ----------
/**
 * Genera el borrador. onProgress({done,total,message}) permite mostrar avance en la interfaz.
 * useAI=false fuerza el modo de plantillas (útil sin Ollama).
 */
export async function generateBacklog(bundle, { useAI = true, detail = false, onProgress = () => {} } = {}) {
  const stats = computeStats(bundle);
  const cfg = AI_CONFIG();
  const status = useAI ? await ollamaStatus() : { available: false, error: 'IA desactivada por el usuario' };
  const aiUp = useAI && status.available && status.modelInstalled;
  const log = [];
  const fast = !detail; // modo rápido: la IA redacta historia, recomendación y justificación; tareas y criterios salen de plantillas
  const system = systemPrompt(bundle.evaluation, { fast });
  if (useAI && !aiUp) log.push(`IA no disponible (${status.error || `modelo ${cfg.model} no instalado`}); se usan plantillas basadas en datos.`);

  const open = bundle.findings.filter((f) => f.severity > 0 && f.status !== 'validado');
  const ranked = open
    .map((f) => ({ f, p: priorityOf(f, bundle.participants.length) }))
    .sort((a, b) => b.p.score - a.p.score || b.f.severity - a.f.severity);

  const total = ranked.length + 1;
  const items = [];
  const calls = [];
  let n = 0;
  for (const { f, p } of ranked) {
    n++;
    onProgress({ done: n - 1, total, message: `Procesando ${f.code}…` });
    const ctx = buildFindingContext(bundle, f, stats);
    let draft = null;
    let source = 'reglas';
    let note = null;
    if (aiUp) {
      try {
        const messages = [{ role: 'system', content: system }, { role: 'user', content: userPrompt(ctx, { fast }) }];
        const opts = fast ? { numCtx: 2048, numPredict: 320 } : {};
        const key = cacheKey(messages, opts);
        const cached = cache.get(key);
        const { raw, parsed } = cached || await chatJSON(messages, opts);
        const v = validateDraft(parsed, ctx, { needLists: !fast });
        if (v.ok && !cached) remember(key, { raw, parsed });
        calls.push({ finding: f.code, ok: v.ok, problems: v.problems || [], input: messages[1].content, response: raw });
        if (v.ok) {
          draft = v.value; source = 'ia';
          if (!draft.rationale) draft.rationale = dataRationale(ctx);
          if (fast) { const base = ruleDraft(f, ctx, bundle.evaluation); draft.tasks = base.tasks; draft.criteria = base.criteria; }
          if (cached) log.push(`${f.code}: respuesta reutilizada (sin cambios desde la última generación).`);
        }
        else note = `Salida del modelo descartada: ${v.problems.join('; ')}`;
      } catch (e) {
        note = `Error con el modelo: ${e.name === 'AbortError' ? 'tiempo de espera agotado' : e.message}`;
        calls.push({ finding: f.code, ok: false, problems: [note], input: null, response: null });
      }
      if (note) log.push(`${f.code}: ${note}. Se usó plantilla.`);
    }
    if (!draft) draft = ruleDraft(f, ctx, bundle.evaluation);
    items.push({
      id: `HU-${String(n).padStart(2, '0')}`,
      findingId: f.id,
      findingCode: f.code,
      findingTitle: f.title,
      priority: p.level,
      priorityScore: p.score,
      aiPriority: draft.aiPriority || null,
      recommendation: draft.recommendation || '',
      priorityBasis: bundle.participants.length ? `severidad ${f.severity} × ${p.affected}/${bundle.participants.length} participantes afectados = ${p.score}` : `severidad ${f.severity} (evaluación de expertos, sin participantes) = ${p.score}`,
      category: draft.category,
      story: draft.story,
      tasks: draft.tasks.map((t, i) => ({ code: `T-${String(n).padStart(2, '0')}.${i + 1}`, ...t })),
      criteria: draft.criteria,
      rationale: draft.rationale,
      source,
      status: 'pendiente',
      edited: false,
    });
  }

  // Resumen ejecutivo
  onProgress({ done: ranked.length, total, message: 'Redactando resumen…' });
  let summary = ruleSummary(bundle, stats, items);
  let summarySource = 'reglas';
  if (aiUp && items.length && !fast) { // en modo rápido el resumen se arma solo con datos (sin otra llamada al modelo)
    try {
      // La IA solo interpreta las métricas (sin códigos de hallazgo): la lista de hallazgos
      // priorizados la agrega el código con datos exactos, para que nunca se mezclen.
      const sctx = { evaluacion: bundle.evaluation.name, participantes: stats.participants, intentos_de_tarea: stats.attempts, tasa_de_exito_porcentaje: stats.successRate, mediana_de_tiempo_segundos: stats.medianSeconds, puntaje_SUS_de_0_a_100: stats.sus.mean, interpretacion_del_SUS: stats.sus.grade.label, hallazgos_total: items.length, hallazgos_prioridad_alta: items.filter((i) => i.priority === 'Alta').length };
      const { raw, parsed } = await chatJSON([
        { role: 'system', content: 'Eres analista de usabilidad. Responde SOLO con JSON {"resumen":"..."} en español: 2 o 3 frases que interpreten los resultados recibidos. El puntaje SUS va de 0 a 100 y NO es satisfacción. Usa cada cifra con su nombre exacto, respeta la interpretacion_del_SUS recibida (no la contradigas), no inventes cifras, no menciones códigos de hallazgo y no comentes qué falta en los datos.' },
        { role: 'user', content: JSON.stringify(sctx) },
      ]);
      const ok = isStr(parsed?.resumen, 20) && numbersGrounded(parsed.resumen, sctx) && !/H-?\d+/i.test(parsed.resumen);
      calls.push({ finding: 'resumen', ok, input: JSON.stringify(sctx), problems: ok ? [] : ['resumen descartado (vacío, con cifras ausentes de los datos o con códigos de hallazgo)'], response: raw });
      if (ok) {
        const top = items.slice(0, 3).map((i) => `${i.findingCode} (${i.findingTitle})`).join('; ');
        summary = `${parsed.resumen.trim()} Hallazgos priorizados: ${top}.`; summarySource = 'ia';
      } else log.push('Resumen del modelo descartado; se usó el resumen generado con datos.');
    } catch (e) {
      log.push(`Resumen: ${e.message}; se usó el resumen generado con datos.`);
    }
  }
  onProgress({ done: total, total, message: 'Listo' });

  return {
    evaluationId: bundle.evaluation.id,
    generatedAt: new Date().toISOString(),
    engine: { model: aiUp ? cfg.model : null, url: aiUp ? cfg.url : null, aiAvailable: aiUp, summarySource, mode: fast ? 'rapido' : 'detallado' },
    summary,
    items,
    decisions: [],
    log,
    evidence: { systemPrompt: system, calls },
  };
}
