import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { analyzeHtml } from '../server/analyzer.js';

process.env.UTD_DB_FILE = path.join(os.tmpdir(), `utd-screens-${process.pid}.json`);
const { createApp } = await import('../server/app.js');
const { mergeWcag } = await import('../server/screens.js'); // dinámico: la base de pruebas debe fijarse antes de cargar db.js

const PAGE = `<!doctype html><html lang="es"><head><title>Clientes</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main><h1>Clientes</h1><button>Nuevo</button><img src="/x.png"></main></body></html>`;
const PAGE2 = `<!doctype html><html><head><title>Citas</title></head><body><h2>Agenda</h2><button>Nueva cita</button><img src="/y.png"></body></html>`;
const json = { 'content-type': 'application/json' };

test('medidas del navegador: contraste y objetivos pequeños generan hallazgos y criterios', () => {
  const m = { contrast: { checked: 40, low: [{ text: 'Estado', ratio: 3.1 }] }, targets: { checked: 12, small: [{ name: 'x', w: 16, h: 16 }] } };
  const a = analyzeHtml(PAGE, { measures: m });
  assert.ok(a.measured);
  assert.deepEqual(a.findings.map((f) => f.key).filter((k) => ['contraste-bajo', 'objetivo-pequeno'].includes(k)).sort(), ['contraste-bajo', 'objetivo-pequeno']);
  assert.equal(a.wcag.find((w) => w.criterion.startsWith('1.4.3')).status, 'no cumple');
  const ok = analyzeHtml(PAGE, { measures: { contrast: { checked: 40, low: [] }, targets: { checked: 12, small: [] } } });
  assert.equal(ok.wcag.find((w) => w.criterion.startsWith('1.4.3')).status, 'cumple');
  assert.equal(analyzeHtml(PAGE).wcag.find((w) => w.criterion.startsWith('1.4.3')).status, 'no verificado');
});

test('mergeWcag: «no cumple» nunca se pierde y «cumple» gana a «no verificado»', () => {
  const base = [{ criterion: 'A', level: 'A', status: 'no cumple', note: 'x' }, { criterion: 'B', level: 'A', status: 'no verificado', note: 'y' }, { criterion: 'C', level: 'A', status: 'cumple', note: 'z' }];
  const add = [{ criterion: 'A', level: 'A', status: 'cumple', note: 'ok' }, { criterion: 'B', level: 'A', status: 'cumple', note: 'ok' }, { criterion: 'C', level: 'A', status: 'no cumple', note: 'mal' }];
  const r = mergeWcag(base, add, '/citas');
  assert.equal(r.find((x) => x.criterion === 'A').status, 'no cumple');
  assert.equal(r.find((x) => x.criterion === 'B').status, 'cumple');
  assert.equal(r.find((x) => x.criterion === 'C').status, 'no cumple');
});

test('API: añadir pantallas a una evaluación existente agrupa hallazgos repetidos', async () => {
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (p, body, headers = {}) => fetch(`${base}${p}`, { method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify(body) });
  try {
    const first = await (await post('/analyze', { html: PAGE, url: 'https://app.test/clientes', name: 'TEST multipantalla' })).json();
    const before = (await (await fetch(`${base}/evaluations/${first.evaluationId}`)).json()).findings.length;
    const r = await post(`/evaluations/${first.evaluationId}/screens`, { html: PAGE2, url: 'https://app.test/citas' });
    assert.equal(r.status, 201);
    const j = await r.json();
    assert.ok(j.merged >= 1, 'imágenes sin alt se agrupan');
    assert.ok(j.added >= 1, 'lang/h1 solo fallan en la segunda');
    const ev = await (await fetch(`${base}/evaluations/${first.evaluationId}`)).json();
    assert.equal(ev.findings.length, before + j.added);
    const alt = ev.findings.find((f) => f.key === 'imagenes-sin-alt');
    assert.ok(alt.evidence.includes('/citas'));
    const audit = await (await fetch(`${base}/evaluations/${first.evaluationId}/audit`)).json();
    assert.deepEqual(audit.audit.screens, ['https://app.test/clientes', 'https://app.test/citas']);
    assert.equal(audit.audit.source.screens.length, 2);
    assert.equal((await post('/evaluations/ev_nope/screens', { html: PAGE2 })).status, 404);
    await fetch(`${base}/evaluations/${first.evaluationId}`, { method: 'DELETE' });
  } finally { server.close(); }
});

test('API: direcciones locales y modo navegador solo desde el mismo equipo', async () => {
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (p, body, headers = {}) => fetch(`${base}${p}`, { method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify(body) });
  try {
    const proxied = { 'x-forwarded-for': '203.0.113.9' };
    assert.equal((await post('/analyze', { url: 'http://localhost:3000', allowLocal: true }, proxied)).status, 403);
    assert.equal((await post('/analyze', { url: 'https://ejemplo.com', render: true }, proxied)).status, 403);
    assert.equal((await post('/browser/open', { url: 'https://ejemplo.com' }, proxied)).status, 403);
    assert.equal((await fetch(`${base}/browser/status`, { headers: proxied })).status, 403);
    assert.equal((await post('/browser/capture', {})).status, 409, 'sin ventana abierta no captura');
    // sin la casilla, localhost sigue bloqueado aunque la petición sea local
    assert.equal((await post('/analyze', { url: 'http://localhost:3000' })).status, 400);
  } finally { server.close(); }
});

const FORM = `<!doctype html><html><head><title>Servicios</title></head><body><h2>Registro de servicios</h2><form><input placeholder="Placa"><input type="email" placeholder="Correo"><button>Guardar</button></form></body></html>`;

test('API: una propuesta distinta por cada pantalla de la evaluación, sin mezclar hallazgos', async () => {
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (p, body) => fetch(`${base}${p}`, { method: 'POST', headers: json, body: JSON.stringify(body) });
  try {
    const first = await (await post('/analyze', { html: PAGE, url: 'https://app.test/clientes', name: 'TEST propuestas por pantalla' })).json();
    const id = first.evaluationId;
    await post(`/evaluations/${id}/screens`, { html: FORM, url: 'https://app.test/servicios' });
    const audit = (await (await fetch(`${base}/evaluations/${id}/audit`)).json()).audit;
    assert.deepEqual(audit.screens, ['https://app.test/clientes', 'https://app.test/servicios']);
    assert.ok(audit.source.screens.every((s) => s.snapshot), 'cada pantalla guarda su captura');

    const gen = (screen) => post(`/evaluations/${id}/prototype/generate`, { useAI: false, screen });
    const a = await (await gen('https://app.test/clientes')).json();
    const b = await (await gen('https://app.test/servicios')).json();
    assert.notEqual(a.html, b.html);
    assert.match(b.html, /Registro de servicios/, 'la segunda parte de SU captura');
    assert.match(a.html, /Clientes/);
    assert.equal(b.screen, 'https://app.test/servicios');
    const only = (p) => p.changes.flatMap((c) => c.findings).join();
    assert.ok(only(a) !== only(b), 'cada propuesta cita solo los hallazgos de su pantalla');

    const list = await (await fetch(`${base}/evaluations/${id}/prototypes`)).json();
    assert.deepEqual(list.map((x) => x.screen).sort(), ['https://app.test/clientes', 'https://app.test/servicios']);
    const got = await (await fetch(`${base}/evaluations/${id}/prototype?screen=${encodeURIComponent('https://app.test/servicios')}`)).json();
    assert.equal(got.screen, 'https://app.test/servicios');
    assert.equal((await fetch(`${base}/evaluations/${id}/prototype.html?screen=${encodeURIComponent('https://app.test/servicios')}`)).status, 200);
    assert.equal((await gen('https://otra.test/x')).status, 400, 'pantalla que no pertenece a la evaluación');
    // regenerar reemplaza, no duplica
    await gen('https://app.test/servicios');
    assert.equal((await (await fetch(`${base}/evaluations/${id}/prototypes`)).json()).length, 2);
    await fetch(`${base}/evaluations/${id}`, { method: 'DELETE' });
  } finally { server.close(); }
});

const DASH = `<!doctype html><html lang="es"><head><title>Panel</title></head><body>
<aside><nav><button type="button">Tablero</button><a href="/inicio">Inicio</a><a href="/clientes">Clientes</a></nav></aside>
<main><h1>Inicio</h1><h2>Clientes registrados</h2><button>Registrar cliente</button>
<table><thead><tr><th>Cédula</th><th>Cliente</th><th>Celular</th></tr></thead><tbody><tr><td>[dato]</td><td>[dato]</td><td>[dato]</td></tr></tbody></table></main></body></html>`;

test('captura: el menú se separa del contenido y la propuesta reproduce encabezados, botones y columnas', async () => {
  const { genericInterface } = await import('../server/audit.js');
  const a = analyzeHtml(DASH);
  assert.deepEqual(a.snapshot.menu, ['Inicio', 'Clientes']);
  assert.ok(!a.snapshot.buttons.includes('Tablero'), 'el botón del menú no cuenta como botón de la pantalla');
  assert.deepEqual(a.snapshot.buttons, ['Registrar cliente']);
  assert.deepEqual(a.snapshot.tables, [{ headers: ['Cédula', 'Cliente', 'Celular'] }]);
  const { html } = genericInterface({ evaluation: { name: 'x' }, findings: [] }, a.snapshot);
  assert.match(html, /<th scope="col">Cédula<\/th>/);
  assert.match(html, /<h2>Clientes registrados<\/h2>/);
  assert.match(html, /<button type="button"[^>]*>Registrar cliente<\/button>/);
  assert.match(html, /class="side"/, 'barra lateral');
  assert.ok(!html.includes('${'), 'sin interpolaciones sin resolver');
  assert.ok(!/Tablero/.test(html), 'el menú no se mezcla con los botones');
  assert.match(html, /aria-label="Menú principal"/);
});

test('Analizar con «datos de ejemplo»: participantes, resultados y SUS simulados, coherentes y marcados DEMO', async () => {
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (p, body) => fetch(`${base}${p}`, { method: 'POST', headers: json, body: JSON.stringify(body) });
  try {
    const plain = await (await post('/analyze', { html: PAGE, url: 'https://app.test/a', name: 'TEST sin ejemplo' })).json();
    const p0 = await (await fetch(`${base}/evaluations/${plain.evaluationId}`)).json();
    assert.equal(p0.participants.length, 0);
    assert.equal(p0.evaluation.isDemo, false);

    const r = await (await post('/analyze', { html: PAGE, url: 'https://app.test/b', name: 'TEST con ejemplo', sample: true })).json();
    assert.equal(r.sample.participants, 5);
    const d = await (await fetch(`${base}/evaluations/${r.evaluationId}`)).json();
    assert.equal(d.evaluation.isDemo, true, 'marcada DEMO: los datos son ficticios');
    assert.deepEqual(d.participants.map((p) => p.code), ['P01', 'P02', 'P03', 'P04', 'P05']);
    assert.equal(d.results.length, 5 * d.tasks.length);
    assert.equal(d.sus.length, 5);
    assert.ok(d.sus.every((s) => s.score >= 0 && s.score <= 100));
    assert.ok(d.results.every((x) => /simulado/i.test(x.notes)));
    assert.ok(d.findings.filter((f) => f.severity > 0).every((f) => f.participantIds.length > 0), 'cada hallazgo tiene afectados');
    const again = await (await post('/analyze', { html: PAGE, url: 'https://app.test/b', name: 'TEST con ejemplo', sample: true })).json();
    const d2 = await (await fetch(`${base}/evaluations/${again.evaluationId}`)).json();
    assert.equal(d2.stats.sus.mean != null, true, 'el dashboard puede calcular el SUS');
    for (const id of [plain.evaluationId, r.evaluationId, again.evaluationId]) await fetch(`${base}/evaluations/${id}`, { method: 'DELETE' });
  } finally { server.close(); }
});
