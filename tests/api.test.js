import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

process.env.UTD_DB_FILE = path.join(os.tmpdir(), `utd-test-${process.pid}.json`);

let server, base, fakeOllama, mode = 'good';
const { createApp } = await import('../server/app.js');
const { clearAiCache } = await import('../server/ai.js');

// Ollama simulado: permite probar la integración sin depender del modelo real.
function startFake() {
  return new Promise((resolve) => {
    fakeOllama = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        res.setHeader('content-type', 'application/json');
        if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'fake:1b' }] }));
        if (mode === 'down') { res.statusCode = 500; return res.end('{}'); }
        const user = JSON.parse(body).messages.at(-1).content;
        if (user.includes('"resumen"') || !user.includes('hallazgo')) return res.end(JSON.stringify({ message: { content: JSON.stringify({ resumen: 'Resumen de prueba sin cifras.' }) } }));
        const good = { categoria: 'Navegación', prioridad_sugerida: 'Alta', recomendacion: 'Mover la acción de exportar a la cabecera',  historia: { como: 'evaluador', quiero: 'ver la opción de exportar', para: 'compartir resultados' }, tareas: [{ titulo: 'Mover el botón', detalle: 'A la cabecera' }], criterios: ['Dado el dashboard, cuando se abre, entonces el botón es visible'], justificacion: 'Afectó a 2 de 3 participantes.' };
        const invented = { ...good, justificacion: 'El 97% de los usuarios abandonó la página.' };
        res.end(JSON.stringify({ message: { content: JSON.stringify(mode === 'invented' ? invented : mode === 'garbage' ? { foo: 1 } : good) } }));
      });
    }).listen(0, () => resolve(fakeOllama.address().port));
  });
}

before(async () => {
  const p = await startFake();
  process.env.OLLAMA_URL = `http://127.0.0.1:${p}`;
  process.env.OLLAMA_MODEL = 'fake:1b';
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fakeOllama.close(); });

const call = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* binario o texto */ }
  return { status: r.status, json, text, headers: r.headers };
};

let evId, taskId, partIds = [], findingId;

test('crear evaluación valida los campos', async () => {
  const bad = await call('POST', '/api/evaluations', { name: 'x' });
  assert.equal(bad.status, 400);
  assert.ok(bad.json.fields.name && bad.json.fields.objective);
  const ok = await call('POST', '/api/evaluations', { name: 'Prueba real', objective: 'Medir la usabilidad del dashboard' });
  assert.equal(ok.status, 201);
  evId = ok.json.id;
});

test('tareas y participantes: consentimiento y anonimato', async () => {
  const t = await call('POST', `/api/evaluations/${evId}/tasks`, { title: 'Exportar reporte', successCriteria: 'El archivo se descarga' });
  assert.equal(t.status, 201); assert.equal(t.json.code, 'T1'); taskId = t.json.id;
  const noConsent = await call('POST', `/api/evaluations/${evId}/participants`, { profile: 'Estudiante', experience: 'Baja', consent: false });
  assert.equal(noConsent.status, 400); assert.ok(noConsent.json.fields.consent);
  const pii = await call('POST', `/api/evaluations/${evId}/participants`, { profile: 'Ana ana@correo.com', experience: 'Baja', consent: true });
  assert.equal(pii.status, 400);
  for (let i = 0; i < 3; i++) {
    const p = await call('POST', `/api/evaluations/${evId}/participants`, { profile: 'Estudiante de prueba', experience: 'Media', consent: true });
    assert.equal(p.status, 201); partIds.push(p.json.id);
  }
});

test('registro de resultados: validación y reemplazo', async () => {
  const bad = await call('POST', `/api/evaluations/${evId}/results`, { participantId: partIds[0], taskId, success: true, seconds: -1, errors: 0, satisfaction: 9 });
  assert.equal(bad.status, 400); assert.ok(bad.json.fields.seconds && bad.json.fields.satisfaction);
  const data = [[true, 20, 0, 5], [false, 90, 3, 2], [false, 80, 2, 2]];
  for (let i = 0; i < 3; i++) {
    const r = await call('POST', `/api/evaluations/${evId}/results`, { participantId: partIds[i], taskId, success: data[i][0], seconds: data[i][1], errors: data[i][2], satisfaction: data[i][3] });
    assert.equal(r.status, 201);
  }
  await call('POST', `/api/evaluations/${evId}/results`, { participantId: partIds[0], taskId, success: true, seconds: 25, errors: 0, satisfaction: 5 });
  const s = await call('GET', `/api/evaluations/${evId}/stats`);
  assert.equal(s.json.stats.attempts, 3, 'el mismo participante/tarea no se duplica');
  assert.equal(s.json.stats.successRate, 33.3);
});

test('SUS se calcula en el servidor', async () => {
  const r = await call('POST', `/api/evaluations/${evId}/sus`, { participantId: partIds[0], answers: [5, 1, 5, 1, 5, 1, 5, 1, 5, 1] });
  assert.equal(r.json.score, 100);
  const bad = await call('POST', `/api/evaluations/${evId}/sus`, { participantId: partIds[0], answers: [1, 2] });
  assert.equal(bad.status, 400);
});

test('hallazgos: no se puede marcar validado sin mejora ni validación', async () => {
  const body = { title: 'Botón de exportar oculto', description: 'Dos participantes no lo encontraron', heuristic: 'H6 Reconocimiento antes que recuerdo', severity: 4, taskId, participantIds: [partIds[1], partIds[2]] };
  const bad = await call('POST', `/api/evaluations/${evId}/findings`, { ...body, status: 'validado' });
  assert.equal(bad.status, 400); assert.ok(bad.json.fields.improvement && bad.json.fields.validation);
  const ok = await call('POST', `/api/evaluations/${evId}/findings`, body);
  assert.equal(ok.status, 201); assert.equal(ok.json.code, 'H-01'); findingId = ok.json.id;
});

test('hallazgos: tarea y participantes deben pertenecer a la evaluación', async () => {
  const other = await call('POST', '/api/evaluations', { name: 'Otra evaluación', objective: 'Evaluación auxiliar para pruebas' });
  const body = { title: 'Vínculo inválido', description: 'Referencia a datos ajenos', heuristic: 'H6 Reconocimiento antes que recuerdo', severity: 2 };
  const r1 = await call('POST', `/api/evaluations/${other.json.id}/findings`, { ...body, taskId, participantIds: [] });
  assert.equal(r1.status, 400); assert.ok(r1.json.fields.taskId);
  const r2 = await call('POST', `/api/evaluations/${other.json.id}/findings`, { ...body, participantIds: [partIds[0]] });
  assert.equal(r2.status, 400); assert.ok(r2.json.fields.participantIds);
  const r3 = await call('POST', `/api/evaluations/${evId}/findings`, { ...body, status: 'corregido', improvement: 'Se corrigió', validation: { evaluationId: 'ev_inexistente' } });
  assert.equal(r3.status, 400); assert.ok(r3.json.fields.validation);
  await call('DELETE', `/api/evaluations/${other.json.id}`);
});

test('backlog sin IA usa plantillas y lo declara', async () => {
  const g = await call('POST', `/api/evaluations/${evId}/backlog/generate`, { useAI: false });
  assert.equal(g.status, 202);
  let job;
  for (let i = 0; i < 50; i++) { job = (await call('GET', `/api/jobs/${g.json.jobId}`)).json; if (job.state !== 'running') break; await new Promise((r) => setTimeout(r, 50)); }
  assert.equal(job.state, 'done');
  const bl = (await call('GET', `/api/evaluations/${evId}/backlog`)).json;
  assert.equal(bl.items.length, 1);
  assert.equal(bl.items[0].source, 'reglas');
  assert.equal(bl.items[0].findingCode, 'H-01');
  assert.ok(bl.items[0].criteria.length >= 1 && bl.items[0].tasks.length >= 1);
});

async function generate(m) {
  mode = m;
  clearAiCache(); // cada prueba simula un comportamiento distinto del modelo con los mismos datos
  const g = await call('POST', `/api/evaluations/${evId}/backlog/generate`, { replace: true });
  let job;
  for (let i = 0; i < 100; i++) { job = (await call('GET', `/api/jobs/${g.json.jobId}`)).json; if (job.state !== 'running') break; await new Promise((r) => setTimeout(r, 50)); }
  assert.equal(job.state, 'done');
  return (await call('GET', `/api/evaluations/${evId}/backlog`)).json;
}

test('IA: respuesta válida del modelo se marca como "ia"', async () => {
  const bl = await generate('good');
  assert.equal(bl.items[0].source, 'ia');
  assert.equal(bl.engine.model, 'fake:1b');
  assert.ok(bl.evidence.calls.length >= 1, 'se conserva la respuesta real como evidencia');
  assert.equal(bl.items[0].aiPriority, 'Alta');
  assert.ok(bl.items[0].recommendation);
  const sent = bl.evidence.calls[0].input;
  assert.match(sent, /Medir la usabilidad del dashboard/, 'el Plan (objetivo) viaja al modelo');
  assert.match(sent, /criterio_de_exito/, 'la Guía (criterio de éxito) viaja al modelo');
  assert.match(sent, /satisfaccion_1_a_5/, 'el Registro (satisfacción) viaja al modelo');
  assert.ok(!/@/.test(sent), 'la entrada enviada está anonimizada');
});

test('IA: cifras inventadas por el modelo se rechazan (mutación)', async () => {
  const bl = await generate('invented');
  assert.equal(bl.items[0].source, 'reglas');
  assert.ok(bl.log.some((l) => /cifras/.test(l)));
  assert.ok(!JSON.stringify(bl.items).includes('97%'));
});

test('IA: JSON inválido cae a plantillas sin romper', async () => {
  const bl = await generate('garbage');
  assert.equal(bl.items[0].source, 'reglas');
});

test('IA: servicio caído cae a plantillas', async () => {
  const bl = await generate('down');
  assert.equal(bl.items[0].source, 'reglas');
  assert.ok(bl.log.length >= 1);
});

test('revisión humana: aceptar, editar, descartar y registrar decisiones', async () => {
  await generate('good');
  const bl0 = (await call('GET', `/api/evaluations/${evId}/backlog`)).json;
  const id = bl0.items[0].id;
  const empty = await call('PATCH', `/api/evaluations/${evId}/backlog/items/${id}`, { criteria: [''] });
  assert.equal(empty.status, 400);
  const edit = await call('PATCH', `/api/evaluations/${evId}/backlog/items/${id}`, { story: { como: 'docente', quiero: 'exportar con un clic', para: 'compartir' }, status: 'aceptado' });
  assert.equal(edit.json.edited, true); assert.equal(edit.json.status, 'aceptado');
  const bl = (await call('GET', `/api/evaluations/${evId}/backlog`)).json;
  assert.deepEqual(bl.decisions.map((d) => d.action), ['editado', 'aceptado']);
  const regen = await call('POST', `/api/evaluations/${evId}/backlog/generate`, {});
  assert.equal(regen.status, 409, 'no reemplaza decisiones sin confirmación');
});

test('exportación .md y PDF contienen solo ítems aceptados y datos consistentes', async () => {
  const md = await call('GET', `/api/evaluations/${evId}/backlog.md`);
  assert.equal(md.status, 200);
  assert.match(md.text, /# Sprint Backlog – Prueba real/);
  assert.match(md.text, /exportar con un clic/);
  assert.match(md.text, /H-01/);
  const pdf = await fetch(`${base}/api/evaluations/${evId}/backlog.pdf`);
  const buf = Buffer.from(await pdf.arrayBuffer());
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(buf.length > 1500);
});

test('exportar sin backlog devuelve un error claro', async () => {
  const e = await call('POST', '/api/evaluations', { name: 'Vacía', objective: 'Evaluación sin datos' });
  const r = await call('GET', `/api/evaluations/${e.json.id}/backlog.md`);
  assert.equal(r.status, 404); assert.match(r.json.error, /backlog/);
  const g = await call('POST', `/api/evaluations/${e.json.id}/backlog/generate`, {});
  assert.equal(g.status, 422);
});

test('datos demo: se siembran marcados y se pueden quitar sin tocar los reales', async () => {
  const s = await call('POST', '/api/demo/seed', { set: 'dashboard' });
  assert.equal(s.json.created, true);
  const list = (await call('GET', '/api/evaluations')).json;
  assert.equal(list.filter((e) => e.isDemo).length, 2);
  const [a, b] = s.json.evaluations;
  const cmp = (await call('GET', `/api/compare?base=${a}&target=${b}`)).json;
  assert.ok(cmp.limitations.some((l) => /demostración/.test(l)));
  const sus = cmp.metrics.find((m) => m.key === 'sus');
  assert.ok(sus.to > sus.from, 'el SUS demo mejora entre v1 y v2');
  const tr = (await call('GET', '/api/traceability')).json;
  assert.ok(tr.some((t) => t.validation?.after));
  await call('DELETE', '/api/demo');
  const after = (await call('GET', '/api/evaluations')).json;
  assert.equal(after.filter((e) => e.isDemo).length, 0);
  assert.ok(after.some((e) => e.id === evId));
});

test('rutas inexistentes y JSON roto responden con errores claros', async () => {
  assert.equal((await call('GET', '/api/nada')).status, 404);
  assert.equal((await call('GET', '/api/evaluations/zzz')).status, 404);
  const r = await fetch(`${base}/api/evaluations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{roto' });
  assert.equal(r.status, 400);
});

test('Cargar datos demo: precarga AutoSolución con resultados simulados marcados DEMO, sin duplicarse, y se quita', async () => {
  const a = await call('POST', '/api/demo/seed');
  assert.equal(a.status, 201);
  assert.equal(a.json.created, true);
  assert.equal((await call('POST', '/api/demo/seed')).json.created, false, 'no se duplica ni pisa lo registrado');
  const ev = (await call('GET', '/api/evaluations')).json.find((e) => e.preloaded);
  assert.ok(/AutoSoluci/.test(ev.name));
  assert.equal(ev.isDemo, true, 'los resultados son simulados: queda marcada como DEMO');
  assert.deepEqual([ev.counts.tasks, ev.counts.participants, ev.counts.findings], [4, 5, 5]);
  const d = (await call('GET', `/api/evaluations/${ev.id}`)).json;
  assert.equal(d.results.length, 20);
  assert.equal(d.sus.length, 5);
  assert.equal(d.stats.byTask.find((t) => t.code === 'T2').successRate, 0, 'T2 coincide con el hallazgo: no hay recuperación de contraseña');
  assert.ok(d.stats.sus.mean > 40 && d.stats.sus.mean < 51, `SUS ${d.stats.sus.mean}`);
  assert.ok(d.findings.every((f) => f.participantIds.length > 0));
  assert.ok(d.results.every((r) => /simulado/i.test(r.notes)));
  assert.equal((await call('DELETE', '/api/demo')).json.removed, 1);
  assert.ok(!(await call('GET', '/api/evaluations')).json.some((e) => e.preloaded));
});

test('IA: segunda generación sin cambios reutiliza las respuestas validadas (instantánea)', async () => {
  const first = await generate('good');
  assert.ok(first.items.length > 0);
  mode = 'down'; // si se volviera a llamar al modelo caería a plantillas; la caché lo evita
  const g = await call('POST', `/api/evaluations/${evId}/backlog/generate`, { replace: true });
  let job; for (let i = 0; i < 100; i++) { job = (await call('GET', `/api/jobs/${g.json.jobId}`)).json; if (job.state !== 'running') break; await new Promise((r) => setTimeout(r, 50)); }
  const second = (await call('GET', `/api/evaluations/${evId}/backlog`)).json;
  assert.deepEqual(second.items.map((i) => i.source), first.items.map((i) => i.source));
  assert.ok(second.log.some((l) => /reutilizada/.test(l)));
});
