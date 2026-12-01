import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { generateBacklog, systemPrompt, ruleSummary, dataRationale } from '../server/ai.js';
import { hasEmail, maskEmails } from '../shared/privacy.js';
import { validateUrl } from '../server/analyzer.js';
import { withBaseStyles, validateHtml, BASE_CSS } from '../server/audit.js';

process.env.UTD_DB_FILE = path.join(os.tmpdir(), `utd-regresiones-${process.pid}.json`);
const { createApp } = await import('../server/app.js');
const { nextCode } = await import('../server/db.js'); // después de fijar UTD_DB_FILE: nunca tocar la base real
const json = { 'content-type': 'application/json' };

test('nextCode no repite códigos después de borrar y ordena T10 después de T2', () => {
  assert.equal(nextCode([{ code: 'T1' }, { code: 'T3' }], 'T', 1), 'T4');
  assert.equal(nextCode([{ code: 'H-02' }], 'H', 2, '-'), 'H-03');
  assert.equal(nextCode([], 'P'), 'P01');
});

test('privacidad: detecta y enmascara correos', () => {
  assert.ok(hasEmail('escríbeme a ana@correo.com'));
  assert.ok(!hasEmail('sin datos'));
  assert.equal(maskEmails('a@b.co y c@d.org'), '[correo] y [correo]');
});

test('IA: una evaluación de expertos no produce «null%» ni habla del dashboard', async () => {
  const bundle = {
    evaluation: { id: 'ev1', name: 'AutoSolución — Taller', scope: 'Login y pantallas internas', isDemo: false },
    tasks: [{ id: 't1', code: 'T1', title: 'Entrar', successCriteria: 'Entra sin ayuda' }], participants: [], results: [], sus: [],
    findings: [{ id: 'f1', code: 'H-01', title: 'Sin recuperación', description: 'No hay enlace de recuperación', evidence: '', heuristic: 'H3 Control y libertad del usuario', severity: 3, taskId: 't1', participantIds: [], status: 'abierto' }],
  };
  const bl = await generateBacklog(bundle, { useAI: false });
  assert.ok(!/null|NaN|undefined/.test(bl.summary), bl.summary);
  assert.match(bl.summary, /heurística de expertos/);
  assert.ok(!/null|NaN|undefined/.test(JSON.stringify(bl.items[0].rationale)));
  assert.equal(bl.items[0].story.como, 'usuario del sistema');
  assert.ok(!/Usability Test Dashboard/.test(systemPrompt(bundle.evaluation)));
  assert.match(systemPrompt(bundle.evaluation), /AutoSolución/);
  assert.match(systemPrompt({ name: 'Demo', isDemo: true }), /Usability Test Dashboard/);
  assert.ok(typeof ruleSummary === 'function' && typeof dataRationale === 'function');
});

test('validateUrl bloquea redes privadas, credenciales y protocolos raros', async () => {
  await assert.rejects(() => validateUrl('http://127.0.0.1:3000'), /locales/);
  await assert.rejects(() => validateUrl('ftp://ejemplo.com'), /http/);
  await assert.rejects(() => validateUrl('https://user:pw@ejemplo.com'), /credenciales|usuario/);
  assert.equal((await validateUrl('http://localhost:3000', { allowPrivate: true })).hostname, 'localhost');
});

test('API: códigos únicos tras borrar, limpieza de referencias y Host local obligatorio', async () => {
  const server = createApp().listen(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/api`;
  const send = (m, p, body) => fetch(`${base}${p}`, { method: m, headers: json, body: body ? JSON.stringify(body) : undefined });
  try {
    const ev = await (await send('POST', '/evaluations', { name: 'TEST regresiones', objective: 'Probar los códigos y referencias.' })).json();
    const mk = (title) => send('POST', `/evaluations/${ev.id}/tasks`, { title, successCriteria: 'Lo logra sin ayuda' }).then((r) => r.json());
    const [t1, t2, t3] = [await mk('Tarea uno'), await mk('Tarea dos'), await mk('Tarea tres')];
    assert.deepEqual([t1.code, t2.code, t3.code], ['T1', 'T2', 'T3']);
    await send('DELETE', `/evaluations/${ev.id}/tasks/${t2.id}`);
    assert.equal((await mk('Tarea cuatro')).code, 'T4', 'no repite T3');

    const fnd = await (await send('POST', `/evaluations/${ev.id}/findings`, { title: 'Hallazgo uno', description: 'Descripción suficientemente larga', heuristic: 'H1 Visibilidad del estado del sistema', severity: 2, taskId: t3.id })).json();
    await send('DELETE', `/evaluations/${ev.id}/tasks/${t3.id}`);
    const after = await (await fetch(`${base}/evaluations/${ev.id}`)).json();
    assert.equal(after.findings.find((f) => f.id === fnd.id).taskId, null, 'el hallazgo no queda apuntando a una tarea borrada');

    const base2 = await (await send('POST', '/evaluations', { name: 'TEST base 2', objective: 'Evaluación con línea base.', baselineId: ev.id })).json();
    await send('DELETE', `/evaluations/${ev.id}`);
    assert.equal((await (await fetch(`${base}/evaluations/${base2.id}`)).json()).evaluation.baselineId, null, 'la línea base borrada se limpia');
    await send('DELETE', `/evaluations/${base2.id}`);

    // Host de otra página (DNS rebinding): las rutas locales se rechazan aunque la IP de origen sea 127.0.0.1.
    const status = await new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port, path: '/api/browser/status', headers: { host: 'atacante.example.com' } }, (res) => { res.resume(); resolve(res.statusCode); });
    });
    assert.equal(status, 403);
    assert.equal((await fetch(`${base}/browser/status`)).status, 200);
  } finally { server.close(); }
});

test('propuesta con IA: siempre lleva estilos base y se rechaza el CSS de relleno', () => {
  const pobre = '<!doctype html><html lang="es"><head><title>x</title><style>/* Estilos personalizados aquí */</style></head><body><form><label for="a">A</label><input id="a"></form></body></html>';
  assert.ok(validateHtml(pobre + ' '.repeat(500)).problems.includes('CSS de relleno sin escribir'));
  const out = withBaseStyles(pobre);
  assert.ok(out.indexOf(BASE_CSS) < out.indexOf('Estilos personalizados'), 'los estilos base van antes que los del modelo');
  assert.ok(withBaseStyles('<html><body><p>x</p></body></html>').includes(BASE_CSS), 'también sin <head>');
});

test('propuesta rápida: los textos de la IA se validan y no pueden inyectar HTML ni scripts', async () => {
  const { validateCopy, ruleInterface } = await import('../server/audit.js');
  const v = validateCopy({ lead: 'Acceso al sistema del taller', ayuda: '<b>hola</b> mundo', errClave: 'Visita http://malo.example', errCorreoVacio: 'Escribe tu correo para continuar.', verificando: 'x' });
  assert.ok(validateCopy({ ayuda: 'Si no tienes cuenta, pídela en el taller o escribe a soporte@taller.com' }).problems.includes('ayuda'), 'no se aceptan correos inventados');
  assert.ok(validateCopy({ ayuda: '¿Olvidaste tu contraseña? o escribe a' }).problems.includes('ayuda'), 'el texto debe hablar de la cuenta');
  assert.deepEqual(Object.keys(v.copy), ['lead', 'errCorreoVacio']);
  assert.deepEqual(v.problems.sort(), ['ayuda', 'errClave', 'verificando']);
  const bundle = { evaluation: { name: 'AutoSolución — Login' }, findings: [{ code: 'H-01', key: 'sin-recuperacion', severity: 3, heuristic: 'H3 Control y libertad del usuario' }, { code: 'H-02', key: 'sin-ayuda-cuenta', severity: 2, heuristic: 'H10 Ayuda y documentación' }] };
  const out = ruleInterface(bundle, null, { errClave: 'Escribe "tu clave" </script><script>alert(1)</script>' });
  assert.ok(!/<script>alert/.test(out.html), 'no se rompe el <script> de la plantilla');
  assert.ok(!out.html.includes('${'), 'sin interpolaciones sin resolver');
  assert.ok(out.html.includes('\u003c/script'));
});

test('propuesta: los enlaces del menú avisan a la página en vez de navegar', async () => {
  const { withNavScript, NAV_SCRIPT } = await import('../server/audit.js');
  const out = withNavScript('<html><body><a href="#">Usuarios</a></body></html>');
  assert.ok(out.includes(NAV_SCRIPT) && out.indexOf('<script>') < out.indexOf('</body>'));
  assert.equal(withNavScript(out), out, 'no se inyecta dos veces');
  assert.ok(withNavScript('<p>x</p>').includes('postMessage'));
});

test('textos de la IA: se rechaza jerga técnica en lo que ve el usuario final', async () => {
  const { validateCopy } = await import('../server/audit.js');
  const v = validateCopy({ intro: 'Muestra tu agenda con la opción de cambiar el idioma.', ayudaCampo: 'Escribe el dato completo del campo.' }, ['intro', 'ayudaCampo']);
  assert.deepEqual(v.problems, ['intro']);
  assert.deepEqual(Object.keys(v.copy), ['ayudaCampo']);
});
