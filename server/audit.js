// Auditoría de una interfaz externa: matrices de evaluación + propuesta de interfaz generada con IA.
//
// Métodos usados (los mismos del curso, ver docs/04 y docs/05):
//  - Evaluación heurística de Nielsen (10 heurísticas) con severidad 0–4.
//  - Matriz Tareas × resultados (éxito, tiempo, errores) cuando hay participantes; si no, solo hallazgos por tarea.
//  - Lista de verificación WCAG 2.2 (criterios observables) y principios de Gestalt.
//  - Matriz Impacto × Esfuerzo para priorizar mejoras.
// La propuesta de interfaz NO inventa cambios: cada mejora aplicada cita el hallazgo que la origina.
import { HEURISTICS, SEVERITY, median } from '../shared/metrics.js';
import { AI_CONFIG, ollamaChat, ollamaStatus } from './ai.js';

export const WCAG_STATES = ['cumple', 'no cumple', 'no verificado'];
export const EFFORTS = ['Bajo', 'Medio', 'Alto'];

const impactOf = (sev) => (sev >= 3 ? 'Alto' : sev === 2 ? 'Medio' : 'Bajo');
const SEV_RANK = (f) => f.severity;

export function buildMatrices(bundle, audit = {}) {
  const { findings, tasks, results, participants } = bundle;
  const actions = audit.actions || {};

  const heuristics = HEURISTICS.map((h) => {
    const fs = findings.filter((f) => f.heuristic === h);
    const bySeverity = [1, 2, 3, 4].map((s) => fs.filter((f) => f.severity === s).length);
    return { heuristic: h, bySeverity, total: fs.length, max: fs.length ? Math.max(...fs.map((f) => f.severity)) : 0, codes: fs.map((f) => f.code) };
  });

  const tasksMatrix = tasks.map((t) => {
    const fs = findings.filter((f) => f.taskId === t.id);
    const rs = results.filter((r) => r.taskId === t.id);
    const ok = rs.filter((r) => r.success).length;
    return {
      code: t.code, title: t.title, targetSeconds: t.targetSeconds ?? null,
      findings: fs.map((f) => f.code), maxSeverity: fs.length ? Math.max(...fs.map(SEV_RANK)) : 0,
      attempts: rs.length, successRate: rs.length ? Math.round((ok / rs.length) * 1000) / 10 : null,
      medianSeconds: median(rs.map((r) => r.seconds)), meanErrors: rs.length ? Math.round((rs.reduce((s, r) => s + r.errors, 0) / rs.length) * 100) / 100 : null,
    };
  });

  const improvements = findings.filter((f) => f.severity > 0).map((f) => {
    const a = actions[f.code] || {};
    const effort = EFFORTS.includes(a.effort) ? a.effort : null;
    return { code: f.code, title: f.title, heuristic: f.heuristic, severity: f.severity, severityLabel: SEVERITY[f.severity], impact: impactOf(f.severity), effort, proposal: a.proposal || '', quickWin: !!effort && effort === 'Bajo' && f.severity >= 2 };
  }).sort((a, b) => b.severity - a.severity || EFFORTS.indexOf(a.effort ?? 'Alto') - EFFORTS.indexOf(b.effort ?? 'Alto'));

  const grid = ['Alto', 'Medio', 'Bajo'].map((impact) => ({ impact, cells: EFFORTS.map((effort) => ({ effort, codes: improvements.filter((i) => i.impact === impact && i.effort === effort).map((i) => i.code) })) }));

  const summarize = (list = []) => {
    const c = Object.fromEntries(WCAG_STATES.map((s) => [s, list.filter((x) => x.status === s).length]));
    const judged = c.cumple + c['no cumple'];
    return { ...c, total: list.length, compliancePct: judged ? Math.round((c.cumple / judged) * 100) : null };
  };

  return {
    expertEvaluation: participants.length === 0,
    heuristics, tasks: tasksMatrix, improvements, priorityGrid: grid,
    wcag: { items: audit.wcag || [], summary: summarize(audit.wcag) },
    gestalt: { items: audit.gestalt || [], summary: summarize(audit.gestalt) },
  };
}

export function validateAudit(b = {}) {
  const f = {};
  const list = (key, extra) => {
    const arr = Array.isArray(b[key]) ? b[key] : [];
    const out = arr.map((x) => ({ ...extra(x), status: WCAG_STATES.includes(x.status) ? x.status : 'no verificado', note: String(x.note || '').trim().slice(0, 400) }));
    if (out.some((x) => !(x.criterion || x.principle))) f[key] = 'Cada elemento necesita un nombre.';
    return out;
  };
  const wcag = list('wcag', (x) => ({ criterion: String(x.criterion || '').trim().slice(0, 120), level: ['A', 'AA', 'AAA'].includes(x.level) ? x.level : 'AA' }));
  const gestalt = list('gestalt', (x) => ({ principle: String(x.principle || '').trim().slice(0, 120) }));
  const actions = {};
  for (const [code, a] of Object.entries(b.actions || {})) {
    if (!/^H-\d{2,3}$/.test(code)) continue;
    actions[code] = { effort: EFFORTS.includes(a?.effort) ? a.effort : null, proposal: String(a?.proposal || '').trim().slice(0, 500) };
  }
  return { value: { wcag, gestalt, actions, screens: Array.isArray(b.screens) ? b.screens.map((s) => String(s).slice(0, 200)).slice(0, 20) : [] }, fields: f };
}

// ---------- Propuesta de interfaz ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = (bundle, keys, h) => bundle.findings.filter((f) => f.severity > 0 && (keys.includes(f.key) || (!f.key && h && f.heuristic.startsWith(h + ' '))));
const codesOf = (fs) => fs.map((f) => f.code);

/** Pantalla de inicio de sesión mejorada, construida solo con los hallazgos registrados (respaldo sin IA). */
export const DEFAULT_COPY = {
  lead: '', ayuda: '¿No tienes cuenta? Solicítala en el taller o escribe a', errCorreoVacio: 'Escribe tu correo electrónico.',
  errCorreoFormato: 'Escribe un correo completo, por ejemplo nombre@dominio.com.', errClave: 'Escribe tu contraseña.', verificando: 'Verificando tus datos…',
};
const jsStr = (s) => JSON.stringify(String(s)).replace(/</g, '\\u003c'); // cadena segura dentro de <script>

/** copy: textos opcionales (los redacta la IA); lo que falte o sea inválido usa DEFAULT_COPY. La estructura nunca cambia. */
export function ruleInterface(bundle, audit = null, copy = {}) {
  if (audit?.snapshot && audit.snapshot.pageType !== 'login') return genericInterface(bundle, audit.snapshot, copy);
  const T = { ...DEFAULT_COPY, ...copy };
  const ev = bundle.evaluation;
  const changes = [];
  const add = (fs, text) => { if (fs.length) changes.push({ findings: codesOf(fs), change: text }); return fs.length > 0; };
  const f3 = pick(bundle, ['sin-recuperacion'], 'H3'), f10 = pick(bundle, ['sin-ayuda-cuenta'], 'H10'), f8 = pick(bundle, ['boton-compite'], 'H8'), f4 = pick(bundle, ['contraste'], 'H4'), f7 = pick(bundle, ['sin-recordar'], 'H7');
  const f5 = pick(bundle, ['validacion-en-linea'], 'H5'), f9 = pick(bundle, [], 'H9'), f1 = pick(bundle, ['sin-estado'], 'H1');
  const forgot = add(f3, 'Enlace «¿Olvidaste tu contraseña?» junto al campo de contraseña.');
  const help = add(f10, 'Texto de ayuda con la forma de obtener una cuenta y el contacto del taller.');
  const install = add(f8, 'Botón «Instalar aplicación» pasa a estilo secundario (contorno) para no competir con la acción principal.');
  const contrast = add(f4, 'Placeholders y textos de ayuda con contraste de al menos 4,5:1 (WCAG 1.4.3).');
  const remember = add(f7, 'Casilla «Mantener sesión iniciada en este equipo».');
  const inline = add([...f5, ...f9], 'Validación en línea con mensaje que dice qué falta y cómo corregirlo, vinculado al campo con aria-describedby.');
  const live = add(f1, 'Estado «Verificando…» anunciado con aria-live al enviar el formulario.');
  const name = esc(ev.name.replace(/^.*?—\s*/, '') || 'Sistema');

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Iniciar sesión · ${name}</title>
<style>
:root{--azul:#175a91;--texto:#14212b;--suave:#4a5a66;--borde:#8a99a6;--error:#a31515;--fondo:#eef2f4}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,Segoe UI,sans-serif;background:var(--fondo);color:var(--texto);min-height:100vh;display:grid;place-items:center;padding:16px}
main{width:100%;max-width:420px;background:#fff;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.1);padding:28px}
h1{font-size:1.4rem;margin:0 0 4px;color:var(--azul)}p.lead{margin:0 0 20px;color:var(--suave)}
label{display:block;font-weight:600;margin:14px 0 4px}
input[type=email],input[type=password],input[type=text]{width:100%;min-height:46px;padding:10px 12px;border:1px solid var(--borde);border-radius:8px;font:inherit}
input::placeholder{color:#59666f}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid #f5a300;outline-offset:2px}
.err{color:var(--error);font-size:.9rem;margin:4px 0 0;min-height:1.2em}
.row{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;font-size:.95rem}
a{color:var(--azul)}
.primary{width:100%;min-height:48px;margin-top:18px;border:0;border-radius:8px;background:var(--azul);color:#fff;font-weight:600;font-size:1rem;font-family:inherit;cursor:pointer}
.secondary{min-height:40px;padding:0 16px;border:2px solid var(--azul);border-radius:8px;background:#fff;color:var(--azul);font-weight:600;font-size:.9rem;font-family:inherit;cursor:pointer}
.aside{margin-top:22px;padding-top:16px;border-top:1px solid #dde3e8;text-align:center;font-size:.9rem;color:var(--suave)}
.aside .secondary{margin-top:10px}
</style></head>
<body><main>
<h1>Iniciar sesión</h1><p class="lead">${T.lead ? esc(T.lead) : name}</p>
<form id="f" novalidate>
<label for="correo">Correo electrónico</label>
<input id="correo" type="email" autocomplete="username" placeholder="correo@ejemplo.com"${inline ? ' aria-describedby="e1"' : ''}>
<p class="err" id="e1" ${inline ? '' : 'hidden'}></p>
<label for="clave">Contraseña</label>
<input id="clave" type="password" autocomplete="current-password" placeholder="Tu contraseña"${inline ? ' aria-describedby="e2"' : ''}>
<p class="err" id="e2" ${inline ? '' : 'hidden'}></p>
<div class="row">${remember ? '<label style="margin:0;font-weight:400"><input type="checkbox"> Mantener sesión iniciada</label>' : '<span></span>'}${forgot ? '<a href="#recuperar">¿Olvidaste tu contraseña?</a>' : ''}</div>
<button class="primary" type="submit">Iniciar sesión</button>
<p role="status" aria-live="polite" id="estado" class="err" style="color:var(--suave)"></p>
</form>
${help ? `<p class="aside">${esc(T.ayuda)} <a href="#contacto">soporte del taller</a>.</p>` : ''}
<div class="${help ? '' : 'aside'}" style="text-align:center">${install ? '<button class="secondary" type="button">Instalar aplicación</button>' : '<button class="primary" type="button" style="width:auto;padding:0 16px;min-height:38px;margin-top:18px">Instalar aplicación</button>'}</div>
</main>
<script>
document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();
var c=document.getElementById('correo'),p=document.getElementById('clave'),e1=document.getElementById('e1'),e2=document.getElementById('e2'),s=document.getElementById('estado');var bad=false;
e1.textContent='';e2.textContent='';
if(!c.value||c.value.indexOf('@')<1){e1.textContent=c.value?${jsStr(T.errCorreoFormato)}:${jsStr(T.errCorreoVacio)};bad=true}
if(!p.value){e2.textContent=${jsStr(T.errClave)};bad=true}
if(bad){(e1.textContent?c:p).focus();s.textContent='';return}
s.textContent=${jsStr(T.verificando)}});
</script>
</body></html>`;
  return { html, changes, usedContrast: contrast, usedLive: live };
}

// Estilos base que garantizan una página legible aunque el modelo escriba un CSS pobre o vacío.
export const BASE_CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,Segoe UI,sans-serif;color:#14212b;background:#eef2f4}
.skip{position:absolute;left:-999px;top:8px;background:#fff;padding:8px 12px;border-radius:6px}.skip:focus{left:8px;z-index:9}
main{max-width:640px;margin:32px auto;background:#fff;padding:28px;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.1)}
h1{margin:0 0 16px;font-size:1.5rem;color:#175a91}label{display:block;font-weight:600;margin-top:16px}
input,select,textarea{width:100%;min-height:46px;padding:10px 12px;border:1px solid #8a99a6;border-radius:8px;font:inherit}
.ayuda{margin:4px 0 0;color:#4a5a66;font-size:.9rem}
button{margin-top:22px;min-height:48px;padding:0 24px;border:0;border-radius:8px;background:#175a91;color:#fff;font:inherit;font-weight:600;cursor:pointer}
:focus-visible{outline:3px solid #f5a300;outline-offset:2px}a{color:#175a91}nav ul{padding-left:20px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{padding:10px 12px;border-bottom:1px solid #dde3e8;text-align:left}th{background:#eef2f4;font-size:.9rem}.vacio{color:#4a5a66;text-align:center}.acciones{display:flex;flex-wrap:wrap;gap:10px}.acciones button{margin-top:16px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}`;

const AUTOC = { email: 'email', password: 'current-password', tel: 'tel', name: 'name', username: 'username' };
/** Página genérica rediseñada a partir de la captura (snapshot) de la original; aplica solo lo que los hallazgos piden. */
// Diseño de las propuestas de pantallas internas: barra lateral, tarjetas, tabla y formulario, con buen contraste y foco visible.
export const GENERIC_CSS = `:root{--azul:#175a91;--oscuro:#0f3a5f;--texto:#14212b;--suave:#4a5a66;--borde:#d5dde3;--fondo:#f1f5f8}
*{box-sizing:border-box}
body{margin:0;font:16px/1.55 system-ui,"Segoe UI",sans-serif;color:var(--texto);background:var(--fondo)}
.skip{position:absolute;left:-999px;top:8px;background:#fff;padding:8px 12px;border-radius:6px}.skip:focus{left:8px;z-index:9}
.app{display:grid;grid-template-columns:250px 1fr;min-height:100vh}
.side{background:var(--oscuro);color:#fff;padding:24px 14px;position:sticky;top:0;align-self:start;height:100vh;overflow:auto}
.marca{font-weight:700;font-size:1.1rem;padding:0 10px 18px;border-bottom:1px solid rgba(255,255,255,.2);margin-bottom:14px}
.menu ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.menu a{display:block;padding:10px 12px;border-radius:10px;color:#e8f1f8;text-decoration:none;font-weight:500}
.menu a:hover{background:rgba(255,255,255,.14)}
.menu a[aria-current=page]{background:#fff;color:var(--oscuro);font-weight:700}
.contenido{padding:28px clamp(16px,4vw,40px);min-width:0}
.top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:22px}
h1{margin:0;font-size:1.75rem;color:var(--oscuro)}.lead{margin:6px 0 0;color:var(--suave);max-width:60ch}
.card{background:#fff;border:1px solid var(--borde);border-radius:14px;padding:22px;box-shadow:0 4px 18px rgba(15,58,95,.07);margin-bottom:20px}
h2{margin:0 0 14px;font-size:1.15rem;color:var(--oscuro)}
.campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
label{display:block;font-weight:600;margin-bottom:6px}
input,select,textarea{width:100%;min-height:46px;padding:10px 12px;border:1px solid #8a99a6;border-radius:10px;font:inherit;background:#fff}
.ayuda{margin:6px 0 0;color:var(--suave);font-size:.88rem}
.acciones{display:flex;flex-wrap:wrap;gap:10px}
button{min-height:46px;padding:0 22px;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;border:2px solid var(--azul)}
.primario,button[type=submit]{background:var(--azul);color:#fff}
.secundario{background:#fff;color:var(--azul)}
button:hover{filter:brightness(1.08)}
.tabla{overflow-x:auto}table{width:100%;border-collapse:collapse}
th{background:#e9f0f6;color:var(--oscuro);text-align:left;font-size:.88rem;padding:12px}
td{padding:14px 12px;border-bottom:1px solid var(--borde)}
tbody tr:nth-child(even){background:#f8fafc}
.sk{display:block;height:12px;border-radius:6px;background:linear-gradient(90deg,#e3eaf0,#f2f6f9,#e3eaf0)}
.nota{margin:10px 0 0;color:var(--suave);font-size:.88rem}
a{color:var(--azul)}
:focus-visible{outline:3px solid #f5a300;outline-offset:2px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media (max-width:860px){.app{grid-template-columns:1fr}.side{position:static;height:auto;padding:14px}.menu ul{grid-auto-flow:column;grid-auto-columns:max-content;overflow-x:auto}}`;

export const DEFAULT_GENERIC_COPY = { intro: '', ayudaCampo: 'Escribe el dato completo.' };
export function genericInterface(bundle, snap, copy = {}) {
  const G = { ...DEFAULT_GENERIC_COPY, ...copy };
  const changes = [];
  const add = (keys, text) => { const fs = pick(bundle, keys); if (fs.length) changes.push({ findings: codesOf(fs), change: text }); return fs.length > 0; };
  add(['sin-lang'], 'Idioma declarado con <html lang="es">.');
  add(['sin-titulo'], 'Título de página descriptivo en <title> y <h1>.');
  add(['sin-viewport', 'zoom-bloqueado'], 'Meta viewport adaptable que permite ampliar el texto.');
  add(['sin-h1'], 'Un solo <h1> y jerarquía de encabezados sin saltos.');
  add(['sin-main'], 'Región <main> y enlace «Saltar al contenido».');
  add(['sin-etiquetas'], 'Cada campo con <label> visible asociada.');
  add(['sin-autocomplete'], 'Atributos autocomplete en los campos que lo admiten.');
  add(['controles-sin-nombre'], 'Todos los botones y enlaces con texto visible.');
  add(['imagenes-sin-alt'], 'La propuesta no depende de imágenes sin alternativa.');
  add(['sin-estado'], 'Región role="status" para anunciar el resultado del envío.');
  add(['sin-ayuda'], 'Texto de ayuda con ejemplo de formato junto a cada campo.');
  add(['foco-positivo'], 'Orden de tabulación natural, sin tabindex positivos.');
  const title = esc(snap.title || bundle.evaluation.name);
  const h1 = esc(snap.headings?.[0] || snap.title || 'Pantalla');
  const fields = (snap.fields || []).map((f, i) => {
    const label = esc((f.label || f.name || `Campo ${i + 1}`).replace(/^./, (c) => c.toUpperCase()));
    const type = ['email', 'password', 'tel', 'number', 'date', 'url'].includes(f.type) ? f.type : 'text';
    const ac = AUTOC[type] || AUTOC[f.name] || '';
    const tag = f.type === 'textarea' ? `<textarea id="c${i}" rows="4"${ac ? ` autocomplete="${ac}"` : ''} aria-describedby="a${i}"></textarea>` : f.type === 'select' ? `<select id="c${i}" aria-describedby="a${i}"><option value="">Selecciona…</option></select>` : `<input id="c${i}" type="${type}"${ac ? ` autocomplete="${ac}"` : ''} aria-describedby="a${i}">`;
    return `<div class="campo"><label for="c${i}">${label}</label>${tag}<p class="ayuda" id="a${i}">${type === 'email' ? 'Ejemplo: nombre@dominio.com' : type === 'tel' ? 'Solo números, con código de área' : esc(G.ayudaCampo)}</p></div>`;
  }).join('\n');
  const btns = (snap.buttons || []).map(esc);
  const btn = btns[0] || 'Enviar';
  const menuItems = snap.menu?.length ? snap.menu : snap.links || [];
  const norm = (x) => String(x).trim().toLowerCase();
  const activeIdx = menuItems.findIndex((l) => norm(l) === norm(snap.headings?.[0] || ''));
  const brand = esc(snap.title || bundle.evaluation.name);
  const nav = menuItems.length ? `<nav class="menu" aria-label="${snap.menu?.length ? 'Menú principal' : 'Enlaces de la página'}"><ul>${menuItems.map((l, i) => `<li><a href="#"${i === activeIdx ? ' aria-current="page"' : ''}>${esc(l)}</a></li>`).join('')}</ul></nav>` : '';
  const headBtns = !fields && btns.length ? `<div class="acciones">${btns.slice(0, 4).map((x, i) => `<button type="button" class="${i === 0 ? 'primario' : 'secundario'}">${x}</button>`).join('')}</div>` : '';
  const extra = btns.slice(1, 4).map((x) => `<button type="button" class="secundario">${x}</button>`).join('');
  const formCard = fields ? `<section class="card" aria-label="Formulario"><form novalidate>\n<div class="campos">\n${fields}\n</div>\n<div class="acciones" style="margin-top:18px"><button type="submit">${btn}</button>${extra}</div>\n<p role="status" aria-live="polite" class="ayuda"></p>\n</form></section>` : '';
  // Cada tabla con el título de sección que le corresponde; los títulos sobrantes quedan como tarjetas con líneas de relleno.
  const heads = (snap.headings || []).slice(1, 5);
  const skel = (n) => Array.from({ length: n }, () => '<span class="sk" style="margin:12px 0"></span>').join('');
  const tableCards = (snap.tables || []).map((t, i) => `<section class="card">${heads[i] ? `<h2>${esc(heads[i])}</h2>` : ''}<div class="tabla"><table><caption class="sr-only">Tabla ${i + 1}</caption><thead><tr>${t.headers.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${[0, 1, 2].map(() => `<tr aria-hidden="true">${t.headers.map(() => '<td><span class="sk"></span></td>').join('')}</tr>`).join('')}</tbody></table></div><p class="nota">Los datos de esta tabla aparecen aquí.</p></section>`).join('\n');
  const restCards = heads.slice((snap.tables || []).length).map((h) => `<section class="card"><h2>${esc(h)}</h2><div aria-hidden="true">${skel(3)}</div></section>`).join('\n');
  const contentLinks = snap.menu?.length && (snap.links || []).length ? `<section class="card"><p class="nota" style="margin:0">${snap.links.map((l) => `<a href="#">${esc(l)}</a>`).join(' · ')}</p></section>` : '';
  const empty = !fields && !(snap.tables || []).length && !heads.length && !btns.length ? '<section class="card"><p>Contenido principal de la pantalla.</p></section>' : '';
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
${GENERIC_CSS}
</style></head>
<body><a class="skip" href="#main">Saltar al contenido</a>
<div class="app">
<aside class="side"><div class="marca">${brand}</div>${nav}</aside>
<div class="contenido">
<header class="top"><div><h1>${h1}</h1>${G.intro ? `<p class="lead">${esc(G.intro)}</p>` : ''}</div>${headBtns}</header>
<main id="main">
${formCard}
${tableCards}
${restCards}
${contentLinks}
${empty}
</main>
</div>
</div></body></html>`;
  return { html, changes };
}

const SYSTEM_UI = `Eres un diseñador de interfaces y experto en usabilidad y accesibilidad (WCAG 2.2, heurísticas de Nielsen, Gestalt).
Recibes los hallazgos reales de una evaluación de usabilidad y la pantalla original. Debes devolver UNA sola página HTML completa, autocontenida y en español, que corrija esos hallazgos.
Reglas estrictas:
- Solo HTML y CSS dentro de <style>. Sin JavaScript, sin <script>, sin atributos on*, sin recursos externos ni URLs http(s), sin imágenes.
- Etiquetas <label> asociadas a cada campo, contraste mínimo 4,5:1, objetivos táctiles de al menos 44 px, foco visible, lang="es".
- Mantén la misma finalidad de la pantalla; no agregues funciones que ningún hallazgo justifique.
- Responde únicamente con el HTML, sin explicaciones ni bloques de código.`;

// Los enlaces del menú de la propuesta no navegan (evitan el error de abrir «#» dentro del marco): avisan a la página
// que la muestra, que cambia a la propuesta de esa pantalla. Los enlaces internos (#main) siguen funcionando.
export const NAV_SCRIPT = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;var id=a.getAttribute('href').slice(1);if(id&&document.getElementById(id))return;e.preventDefault();var t=(a.textContent||'').trim();if(t&&window.parent!==window)parent.postMessage({utd:'nav',label:t},'*');});`;
export function withNavScript(html) {
  if (html.includes("utd:'nav'")) return html;
  const tag = `<script>${NAV_SCRIPT}</script>`;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${tag}</body>`) : html + tag;
}

/** Antepone BASE_CSS al <head>: lo que escriba el modelo se aplica después y puede sobrescribirlo. */
export function withBaseStyles(html) {
  const tag = `<style>/* base */${BASE_CSS}</style>`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + tag);
  return html.replace(/<html[^>]*>/i, (m) => `${m}<head><meta charset="utf-8">${tag}</head>`);
}

export function validateHtml(raw) {
  let h = String(raw || '').trim().replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
  const problems = [];
  if (!/<!doctype html>/i.test(h) && !/<html[\s>]/i.test(h)) problems.push('no es un documento HTML');
  if (!/<form[\s>]/i.test(h)) problems.push('sin formulario');
  if (!/<label[\s>]/i.test(h)) problems.push('sin etiquetas label');
  if (/<script[\s>]/i.test(h)) problems.push('contiene script');
  if (/\son\w+\s*=/i.test(h)) problems.push('contiene atributos on*');
  if (/https?:\/\//i.test(h)) problems.push('contiene URLs externas');
  if (/estilos personalizados aqu[ií]/i.test(h)) problems.push('CSS de relleno sin escribir');
  if (h.length < 400 || h.length > 30000) problems.push('longitud fuera de rango');
  return { ok: !problems.length, html: h, problems };
}

const SYSTEM_COPY = `Eres redactor UX en español. Recibes los hallazgos de una pantalla de inicio de sesión y devuelves SOLO un JSON con los textos de la pantalla corregida.
Reglas: frases cortas y claras (máximo 110 caracteres), sin HTML, sin enlaces, sin correos ni teléfonos, sin cifras, sin inventar datos de contacto ni funciones.
Formato: {"lead":"subtítulo breve de la pantalla","ayuda":"frase que explica cómo obtener una cuenta y termina en 'o escribe a'","errCorreoVacio":"...","errCorreoFormato":"...","errClave":"...","verificando":"mensaje de estado al enviar"}`;
const SYSTEM_COPY_GENERIC = `Eres redactor UX en español. Recibes la descripción de una pantalla de un sistema y los hallazgos que se le encontraron, y devuelves SOLO un JSON con dos textos para la pantalla corregida.
Reglas: frases cortas y claras (máximo 110 caracteres), sin HTML, sin enlaces, sin correos ni teléfonos, sin cifras, sin inventar funciones ni datos. El texto es para el usuario final: describe para qué sirve la pantalla y NO menciones los hallazgos ni términos técnicos (idioma, viewport, accesibilidad, WCAG).
Formato: {"intro":"una frase que explica para qué sirve la pantalla","ayudaCampo":"una frase de ayuda común para los campos, por ejemplo cómo escribir el dato completo"}`;

/** Acepta solo textos cortos, sin etiquetas ni URLs; lo demás se descarta y queda el texto por defecto. */
export function validateCopy(parsed, keys = Object.keys(DEFAULT_COPY)) {
  const out = {}, problems = [];
  for (const k of keys) {
    const v = parsed?.[k];
    if (v == null || v === '') continue;
    if (typeof v !== 'string' || v.trim().length < 4 || v.length > 140 || /[<>@]|\d|https?:|www\./i.test(v) || /idioma|viewport|accesibilidad|wcag|hallazgo|lang/i.test(v) || (k === 'ayuda' && !/cuenta/i.test(v))) { problems.push(k); continue; }
    out[k] = v.trim();
  }
  return { copy: out, problems };
}

/** Pantalla (de las capturadas) a la que se refiere una propuesta: su captura y solo los hallazgos que le corresponden. */
export function screenView(bundle, audit, screen) {
  const screens = audit?.screens || [];
  const first = screens[0] || null;
  const want = screen || first;
  const entry = (audit?.source?.screens || []).find((s) => s.url === want) || null;
  const snapshot = entry?.snapshot || (want === first ? audit?.snapshot : null) || null;
  const findings = entry ? bundle.findings.filter((f) => !f.key || entry.keys.includes(f.key)) : bundle.findings;
  return { screen: want, bundle: { ...bundle, findings }, audit: audit ? { ...audit, snapshot } : audit };
}

/**
 * Propuesta de interfaz de UNA pantalla. Por defecto es RÁPIDA: la estructura sale de la plantilla basada en los hallazgos
 * (instantánea) y la IA solo redacta unos textos (segundos). Con full: true la IA escribe toda la página (varios minutos en CPU).
 */
export async function generatePrototype(bundle, audit, { useAI = true, full = false, screen = '' } = {}) {
  const view = screenView(bundle, audit, screen);
  bundle = view.bundle; audit = view.audit;
  const log = [];
  if (!bundle.findings.some((f) => f.severity > 0)) log.push('Esta pantalla no tiene hallazgos que corregir: la propuesta es una versión base de lo detectado en ella, sin cambios por hallazgos.');
  const st = useAI ? await ollamaStatus() : { available: false, error: 'IA desactivada por el usuario' };
  const aiUp = useAI && st.available && st.modelInstalled;
  const generic = !!audit?.snapshot && audit.snapshot.pageType !== 'login';
  let base = ruleInterface(bundle, audit);
  let html = base.html, source = 'reglas', mode = 'plantilla', raw = null, input = null, system = null;
  const findings = bundle.findings.filter((f) => f.severity > 0).map((f) => ({ codigo: f.code, titulo: f.title, mejora_propuesta: audit?.actions?.[f.code]?.proposal || '' }));
  if (aiUp && !full) {
    system = generic ? SYSTEM_COPY_GENERIC : SYSTEM_COPY;
    const snap = audit?.snapshot;
    input = JSON.stringify({ pantalla: generic ? { titulo: snap.headings?.[0] || snap.title, campos: (snap.fields || []).map((f) => f.label).filter(Boolean), botones: snap.buttons } : (bundle.evaluation.scope || bundle.evaluation.name), hallazgos: findings });
    try {
      raw = await ollamaChat([{ role: 'system', content: system }, { role: 'user', content: input }], { json: true, temperature: 0.3, numCtx: 2048, numPredict: 260, timeoutMs: 90000 });
      const v = validateCopy(JSON.parse(raw), generic ? Object.keys(DEFAULT_GENERIC_COPY) : undefined);
      if (Object.keys(v.copy).length) { base = ruleInterface(bundle, audit, v.copy); html = base.html; source = 'ia'; mode = 'textos'; }
      else log.push('La IA no devolvió textos válidos; se usaron los textos de la plantilla.');
      if (v.problems.length) log.push(`Textos de la IA descartados por no cumplir las reglas: ${v.problems.join(', ')}.`);
    } catch (e) { log.push(`Error con el modelo: ${e.name === 'AbortError' ? 'tiempo de espera agotado' : e.message}. Se usó la plantilla basada en hallazgos.`); }
  } else if (aiUp && full) {
    system = SYSTEM_UI;
    const ctx = {
      pantalla: bundle.evaluation.scope || bundle.evaluation.name,
      hallazgos: bundle.findings.filter((f) => f.severity > 0).map((f) => ({ codigo: f.code, titulo: f.title, descripcion: f.description, heuristica: f.heuristic, severidad: f.severity, mejora_propuesta: audit?.actions?.[f.code]?.proposal || '' })),
      criterios_wcag_que_fallan: (audit?.wcag || []).filter((w) => w.status === 'no cumple').map((w) => `${w.criterion}: ${w.note}`),
      pantalla_original: audit?.snapshot || null,
      pantalla_base_html: base.html.replace(/<style>[\s\S]*<\/style>/, '<style>/* … */</style>').slice(0, 2500),
    };
    input = JSON.stringify(ctx, null, 1);
    try {
      raw = await ollamaChat([{ role: 'system', content: system }, { role: 'user', content: `Datos de la evaluación (JSON):\n${input}\n\nGenera la pantalla rediseñada.` }], { temperature: 0.3, numCtx: 8192 });
      const v = validateHtml(raw);
      if (v.ok) { html = withBaseStyles(v.html); source = 'ia'; mode = 'completo'; } else log.push(`Salida del modelo descartada: ${v.problems.join('; ')}. Se usó la plantilla basada en hallazgos.`);
    } catch (e) { log.push(`Error con el modelo: ${e.name === 'AbortError' ? 'tiempo de espera agotado' : e.message}. Se usó la plantilla basada en hallazgos.`); }
  } else if (useAI) log.push(`IA no disponible (${st.error || `modelo ${AI_CONFIG().model} no instalado`}); se usó la plantilla basada en hallazgos.`);
  return { evaluationId: bundle.evaluation.id, screen: view.screen, generatedAt: new Date().toISOString(), source, mode, model: source === 'ia' ? AI_CONFIG().model : null, html: withNavScript(html), changes: base.changes, log, evidence: { systemPrompt: system || SYSTEM_COPY, input, response: raw } };
}
