// Exportación del Sprint Backlog revisado a Markdown y PDF con el mismo contenido.
import PDFDocument from 'pdfkit';
import { computeStats } from '../shared/metrics.js';

const ORDER = { Alta: 0, Media: 1, Baja: 2 };

export function exportableItems(backlog, { all = false } = {}) {
  const items = backlog.items.filter((i) => (all ? i.status !== 'descartado' : i.status === 'aceptado'));
  return items.sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || b.priorityScore - a.priorityScore);
}

const fmtDate = (iso) => new Date(iso).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });

function header(bundle, backlog) {
  const demo = bundle.evaluation.isDemo;
  return {
    title: `Sprint Backlog – ${bundle.evaluation.name}`,
    demo,
    meta: [
      ['Evaluación', bundle.evaluation.name],
      ['Generado', fmtDate(backlog.generatedAt)],
      ['Motor', backlog.engine.aiAvailable ? `IA local (${backlog.engine.model})` : 'Plantillas basadas en datos (IA no disponible)'],
      ['Datos', demo ? 'DEMOSTRACIÓN (ficticios, no son resultados reales)' : 'Reales (anonimizados)'],
    ],
  };
}

export function toMarkdown(bundle, backlog, opts = {}) {
  const items = exportableItems(backlog, opts);
  const stats = computeStats(bundle);
  const h = header(bundle, backlog);
  const L = [];
  L.push(`# ${h.title}`, '');
  if (h.demo) L.push('> **DATOS DE DEMOSTRACIÓN.** Los resultados de esta evaluación son ficticios y no deben citarse como evidencia real.', '');
  h.meta.forEach(([k, v]) => L.push(`- **${k}:** ${v}`));
  L.push('', '## Resumen', '', backlog.summary, '');
  L.push('## Métricas de la evaluación', '', '| Indicador | Valor |', '|---|---|');
  L.push(`| Participantes | ${stats.participants} |`, `| Intentos de tarea | ${stats.attempts} |`, `| Éxito de tareas | ${stats.successRate ?? '—'} % |`, `| Mediana de tiempo | ${stats.medianSeconds ?? '—'} s |`, `| Errores totales | ${stats.totalErrors} |`, `| SUS promedio (0–100) | ${stats.sus.mean ?? '—'} (${stats.sus.grade.label}) |`, '');
  L.push('## Resumen del backlog', '', '| ID | Prioridad | Hallazgo | Categoría | Origen |', '|---|---|---|---|---|');
  items.forEach((i) => L.push(`| ${i.id} | ${i.priority} | ${i.findingCode} | ${i.category} | ${i.source === 'ia' ? 'IA' : 'Plantilla'}${i.edited ? ' + edición' : ''} |`));
  if (!items.length) L.push('| — | — | — | — | No hay ítems aceptados |');
  L.push('');
  items.forEach((i) => {
    L.push(`## ${i.id} · ${i.story.quiero.split(' (hallazgo')[0]}`, '');
    L.push(`- **Prioridad:** ${i.priority} (${i.priorityBasis})`, `- **Hallazgo vinculado:** ${i.findingCode} – ${i.findingTitle}`, `- **Categoría:** ${i.category}`, '');
    if (i.recommendation) L.push(`- **Recomendación:** ${i.recommendation}`);
    if (i.aiPriority) L.push(`- **Prioridad sugerida por la IA:** ${i.aiPriority}${i.aiPriority !== i.priority ? ' (difiere de la calculada; se mantiene la calculada con datos)' : ''}`);
    L.push('', '**Historia de usuario**', '', `Como ${i.story.como}, quiero ${i.story.quiero}, para ${i.story.para}.`, '');
    L.push('**Tareas técnicas**', '');
    i.tasks.forEach((t) => L.push(`- [ ] **${t.code}** ${t.title}${t.detail ? ` — ${t.detail}` : ''}`));
    L.push('', '**Criterios de aceptación**', '');
    i.criteria.forEach((c, k) => L.push(`${k + 1}. ${c}`));
    L.push('', `**Justificación (datos):** ${i.rationale}`, '');
  });
  const decided = backlog.items.filter((i) => i.status !== 'pendiente').length;
  L.push('## Revisión humana', '', `${decided} de ${backlog.items.length} ítems revisados: ${backlog.items.filter((i) => i.status === 'aceptado').length} aceptados, ${backlog.items.filter((i) => i.status === 'descartado').length} descartados, ${backlog.items.filter((i) => i.edited).length} editados.`, '');
  if (backlog.decisions.length) {
    L.push('| Fecha | Ítem | Decisión |', '|---|---|---|');
    backlog.decisions.forEach((d) => L.push(`| ${fmtDate(d.at)} | ${d.itemId} | ${d.action} |`));
    L.push('');
  }
  return L.join('\n');
}

// pdfkit usa fuentes WinAnsi: se reemplazan símbolos fuera de ese conjunto.
const clean = (s) => String(s ?? '').replace(/→/g, '->').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/×/g, 'x').replace(/[–—]/g, '-').replace(/≈/g, '~').replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ•‘’“”…]/g, '');

export function toPdf(bundle, backlog, opts = {}) {
  const items = exportableItems(backlog, opts);
  const stats = computeStats(bundle);
  const h = header(bundle, backlog);
  const doc = new PDFDocument({ size: 'A4', margin: 54, bufferPages: true, info: { Title: clean(h.title), Author: 'Usability Test Dashboard 2.0' } });
  const INK = '#111111', MUTED = '#555555', ACC = '#163A2C';
  const W = doc.page.width - 108;
  const para = (text, o = {}) => doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10).fillColor(o.color || INK).text(clean(text), { width: W, lineGap: 2, ...o.opts });
  const space = (n = 6) => doc.moveDown(n / 10);
  const ensure = (h2) => { if (doc.y + h2 > doc.page.height - 70) doc.addPage(); };

  doc.font('Helvetica-Bold').fontSize(20).fillColor(ACC).text(clean(h.title), { width: W });
  space(4);
  if (h.demo) {
    doc.rect(54, doc.y, W, 24).fill('#fdecea');
    doc.fillColor('#8a1c14').font('Helvetica-Bold').fontSize(9).text('DATOS DE DEMOSTRACION: los resultados son ficticios y no constituyen evidencia real.', 62, doc.y + 8, { width: W - 16 });
    doc.y += 22; doc.x = 54; space(6);
  }
  h.meta.forEach(([k, v]) => { doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text(clean(k) + ': ', { continued: true }).font('Helvetica').fillColor(INK).text(clean(v)); });
  space(10);
  para('Resumen', { bold: true, size: 13, color: ACC }); space(3);
  para(backlog.summary); space(8);
  para('Metricas de la evaluacion', { bold: true, size: 13, color: ACC }); space(3);
  [['Participantes', stats.participants], ['Intentos de tarea', stats.attempts], ['Exito de tareas', `${stats.successRate ?? '-'} %`], ['Mediana de tiempo', `${stats.medianSeconds ?? '-'} s`], ['Errores totales', stats.totalErrors], ['SUS promedio (0-100)', `${stats.sus.mean ?? '-'} (${stats.sus.grade.label})`]].forEach(([k, v]) => {
    doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(clean(k) + ': ', { continued: true }).fillColor(INK).font('Helvetica-Bold').text(clean(v));
  });
  space(10);

  if (!items.length) { para('No hay items aceptados para exportar.', { color: MUTED }); }
  items.forEach((i) => {
    ensure(150);
    doc.moveTo(54, doc.y).lineTo(54 + W, doc.y).strokeColor('#cccccc').lineWidth(0.5).stroke(); space(5);
    para(`${i.id}  -  Prioridad ${i.priority}`, { bold: true, size: 12, color: ACC });
    para(`Hallazgo ${i.findingCode}: ${i.findingTitle}`, { size: 9, color: MUTED });
    para(`Origen: ${i.source === 'ia' ? 'IA' : 'Plantilla'}${i.edited ? ' + edicion humana' : ''}  |  Categoria: ${i.category}  |  Base: ${i.priorityBasis}`, { size: 8.5, color: MUTED });
    space(4);
    if (i.recommendation) para(`Recomendacion: ${i.recommendation}`, { size: 9 });
    if (i.aiPriority) para(`Prioridad sugerida por la IA: ${i.aiPriority}${i.aiPriority !== i.priority ? ' (difiere de la calculada)' : ''}`, { size: 9, color: MUTED });
    para('Historia de usuario', { bold: true });
    para(`Como ${i.story.como}, quiero ${i.story.quiero}, para ${i.story.para}.`);
    space(3);
    para('Tareas tecnicas', { bold: true });
    i.tasks.forEach((t) => para(`•  ${t.code}  ${t.title}${t.detail ? ' - ' + t.detail : ''}`, { opts: { indent: 8 } }));
    space(3);
    para('Criterios de aceptacion', { bold: true });
    i.criteria.forEach((c, k) => para(`${k + 1}. ${c}`, { opts: { indent: 8 } }));
    space(3);
    para(`Justificacion (datos): ${i.rationale}`, { size: 9, color: MUTED });
    space(8);
  });
  ensure(80);
  para('Revision humana', { bold: true, size: 13, color: ACC });
  para(`${backlog.items.filter((i) => i.status !== 'pendiente').length} de ${backlog.items.length} items revisados; ${backlog.items.filter((i) => i.status === 'aceptado').length} aceptados, ${backlog.items.filter((i) => i.status === 'descartado').length} descartados, ${backlog.items.filter((i) => i.edited).length} editados.`);

  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(`Usability Test Dashboard 2.0  -  pagina ${p + 1} de ${range.count}`, 54, doc.page.height - 40, { width: W, align: 'center', lineBreak: false });
  }
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  return new Promise((resolve) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.end(); });
}
