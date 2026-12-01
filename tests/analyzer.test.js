import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHtml, fetchPage, defaultTasks, AnalyzeError } from '../server/analyzer.js';
import { ruleInterface } from '../server/audit.js';
import os from 'node:os';
import path from 'node:path';

// La base debe ser temporal ANTES de importar la app (db.js lee la ruta al cargarse).
process.env.UTD_DB_FILE = path.join(os.tmpdir(), `utd-analyzer-${process.pid}.json`);
const { createApp } = await import('../server/app.js');

const BAD = `<!doctype html><html><head><title>x</title><meta name="viewport" content="width=device-width, user-scalable=no"></head>
<body><div><img src="/a.png"><input type="email" placeholder="correo"><input type="password" placeholder="clave">
<button><svg></svg></button><button>Entrar</button></div><script>1</script></body></html>`;

const GOOD = `<!doctype html><html lang="es"><head><title>Acceso al sistema</title><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body><a href="#main">Saltar al contenido</a><main id="main"><h1>Acceso</h1><form>
<label for="c">Correo</label><input id="c" type="email" autocomplete="username">
<label>Clave <input type="password" autocomplete="current-password"></label><input type="checkbox" aria-label="Mantener sesión">
<button>Entrar</button><p role="status"></p></form><a href="/reset">¿Olvidaste tu contraseña?</a><p>¿Sin cuenta? Contacta a soporte.</p></main></body></html>`;

test('detecta problemas reales y los clasifica como login', () => {
  const a = analyzeHtml(BAD);
  assert.equal(a.pageType, 'login');
  const keys = a.findings.map((f) => f.key);
  for (const k of ['sin-etiquetas', 'imagenes-sin-alt', 'sin-lang', 'zoom-bloqueado', 'controles-sin-nombre', 'sin-h1', 'sin-recuperacion', 'sin-autocomplete', 'sin-estado']) assert.ok(keys.includes(k), k);
  assert.ok(a.findings.every((f) => f.evidence && f.severity >= 1));
  assert.equal(a.wcag.find((w) => w.criterion.startsWith('1.1.1')).status, 'no cumple');
  assert.equal(a.wcag.find((w) => w.criterion.startsWith('1.4.3')).status, 'no verificado');
  assert.ok(a.gestalt.every((g) => g.status === 'no verificado'));
});

test('una página correcta no genera hallazgos falsos', () => {
  const a = analyzeHtml(GOOD);
  assert.deepEqual(a.findings.map((f) => f.key), []);
  assert.equal(a.wcag.filter((w) => w.status === 'no cumple').length, 0);
});

test('avisa cuando la página parece construida con JavaScript', () => {
  const a = analyzeHtml('<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script src="/a.js"></script></body></html>');
  assert.match(a.warnings[0], /JavaScript/);
});

test('la interfaz genérica solo aplica cambios con hallazgo', () => {
  const a = analyzeHtml('<html><body><form><input type="text" placeholder="Nombre"><input type="email" placeholder="Correo"><input type="tel" placeholder="Teléfono"><button>Enviar</button></form></body></html>');
  assert.equal(a.pageType, 'formulario');
  const findings = a.findings.map((f, i) => ({ ...f, code: `H-0${i + 1}` }));
  const r = ruleInterface({ evaluation: { name: 'x' }, findings }, { snapshot: a.snapshot });
  assert.match(r.html, /<label for="c0">/);
  assert.ok(r.changes.length > 0 && r.changes.every((c) => c.findings.length));
  assert.doesNotMatch(r.html, /<script/);
});

test('fetchPage bloquea direcciones privadas y esquemas no web', async () => {
  for (const u of ['http://localhost:3001', 'http://127.0.0.1/x', 'http://192.168.1.5', 'ftp://x.com', 'http://user:pw@example.com', 'no es url']) {
    await assert.rejects(() => fetchPage(u), (e) => e instanceof AnalyzeError, u);
  }
});

test('fetchPage sigue redirecciones y rechaza contenido que no es HTML', async () => {
  const mk = (status, headers, body = '') => ({ status, ok: status < 300, headers: new Headers(headers), arrayBuffer: async () => Buffer.from(body) });
  const seq = [mk(302, { location: 'https://93.184.216.34/final' }), mk(200, { 'content-type': 'text/html' }, '<html>ok</html>')];
  const r = await fetchPage('https://93.184.216.34/', { fetchImpl: async () => seq.shift() });
  assert.equal(r.finalUrl, 'https://93.184.216.34/final');
  await assert.rejects(() => fetchPage('https://93.184.216.34/a.pdf', { fetchImpl: async () => mk(200, { 'content-type': 'application/pdf' }) }), /HTML/);
});

test('defaultTasks cubre los tres tipos de pantalla', () => {
  for (const t of ['login', 'formulario', 'generica']) assert.equal(defaultTasks(t).length, 3);
});

test('API: /api/analyze con HTML pegado crea evaluación, hallazgos y auditoría', async () => {
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const bad = await fetch(`${base}/analyze`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(bad.status, 400);
    const r = await fetch(`${base}/analyze`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ html: BAD, url: 'https://ejemplo.com/login', name: 'TEST analyzer' }) });
    assert.equal(r.status, 201);
    const j = await r.json();
    assert.ok(j.findings >= 5);
    const audit = await (await fetch(`${base}/evaluations/${j.evaluationId}/audit`)).json();
    assert.ok(audit.matrices.improvements.every((i) => i.effort && i.proposal));
    assert.equal(audit.audit.source.pageType, 'login');
    const put = await fetch(`${base}/evaluations/${j.evaluationId}/audit`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wcag: audit.audit.wcag, gestalt: audit.audit.gestalt.map((g) => ({ ...g, status: 'cumple' })), actions: audit.audit.actions }) });
    assert.equal(put.status, 200);
    const after = await (await fetch(`${base}/evaluations/${j.evaluationId}/audit`)).json();
    assert.equal(after.audit.snapshot.pageType, 'login', 'editar no borra la captura de la página');
    assert.equal(after.matrices.gestalt.summary.cumple, 5);
    await fetch(`${base}/evaluations/${j.evaluationId}`, { method: 'DELETE' });
  } finally { server.close(); }
});
