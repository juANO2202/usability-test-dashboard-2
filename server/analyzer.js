// Analizador estático de páginas: descarga una URL (o recibe el HTML pegado) y revisa lo que SÍ se puede
// comprobar sin renderizar: etiquetas, texto alternativo, idioma, título, viewport, encabezados, nombres
// accesibles, autocomplete, recuperación de contraseña, regiones de estado y puntos de referencia.
// Lo que NO puede medir (contraste real, foco por teclado, mensajes tras enviar) queda «no verificado»
// para completarlo a mano en la pestaña Auditoría. Nunca se inventan hallazgos: cada uno cita su evidencia.
import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_BYTES = 2 * 1024 * 1024;

// ---------- Descarga segura ----------
const isPrivateIp = (ip) => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const x = ip.toLowerCase();
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || x.startsWith('::ffff:');
};

export class AnalyzeError extends Error {
  constructor(message, status = 400, fields) { super(message); this.status = status; this.fields = fields; }
}

/** Comprueba protocolo, credenciales en la URL y (salvo allowPrivate) que no apunte a una red local o privada. Devuelve la URL ya analizada. */
export async function validateUrl(rawUrl, { allowPrivate = process.env.ALLOW_PRIVATE_URLS === 'true' } = {}) {
  let url;
  try { url = rawUrl instanceof URL ? rawUrl : new URL(rawUrl); } catch { throw new AnalyzeError('La dirección no es válida. Escribe una URL completa, por ejemplo https://ejemplo.com/login.', 400, { url: 'URL no válida.' }); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new AnalyzeError('Solo se aceptan direcciones http o https.', 400, { url: 'Usa http o https.' });
  if (url.username || url.password) throw new AnalyzeError('La dirección no debe incluir usuario ni contraseña.', 400, { url: 'Quita las credenciales de la URL.' });
  if (!allowPrivate) {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => { throw new AnalyzeError('No se pudo resolver el nombre del sitio. Revisa la dirección.', 502); });
    if (host === 'localhost' || addrs.some((a) => isPrivateIp(a.address))) throw new AnalyzeError('Por seguridad no se analizan direcciones locales o de red privada.', 400, { url: 'Dirección no permitida.' });
  }
  return url;
}

export async function fetchPage(rawUrl, { allowPrivate = process.env.ALLOW_PRIVATE_URLS === 'true', fetchImpl = fetch } = {}) {
  let url = await validateUrl(rawUrl, { allowPrivate });
  for (let hop = 0; hop < 4; hop++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    let res;
    try {
      res = await fetchImpl(url, { redirect: 'manual', signal: ctl.signal, headers: { 'user-agent': 'UsabilityTestDashboard/2.0 (analisis de accesibilidad)', accept: 'text/html,application/xhtml+xml' } });
    } catch (e) {
      throw new AnalyzeError(e.name === 'AbortError' ? 'El sitio tardó demasiado en responder (12 s).' : 'No se pudo conectar con el sitio. Verifica la dirección y tu conexión.', 502);
    } finally { clearTimeout(timer); }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = await validateUrl(new URL(res.headers.get('location'), url), { allowPrivate }); continue; }
    if (!res.ok) throw new AnalyzeError(`El sitio respondió con el código ${res.status}. Si la página exige iniciar sesión, copia su HTML y pégalo en la opción «Pegar HTML».`, 502);
    const type = res.headers.get('content-type') || '';
    if (!/html|xml/i.test(type)) throw new AnalyzeError('La dirección no devuelve una página HTML.', 422, { url: 'No es una página HTML.' });
    const buf = Buffer.from(await res.arrayBuffer());
    return { html: buf.subarray(0, MAX_BYTES).toString('utf8'), finalUrl: url.toString(), truncated: buf.length > MAX_BYTES };
  }
  throw new AnalyzeError('El sitio redirige demasiadas veces.', 502);
}

// ---------- Mini analizador de HTML ----------
const VOID = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);
const attrsOf = (s) => {
  const a = {};
  for (const m of s.matchAll(/([^\s=\/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) a[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return a;
};
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

export function parseHtml(source) {
  const scripts = (source.match(/<script\b/gi) || []).length;
  const html = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, '');
  const els = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    els.push({ tag: m[2].toLowerCase(), close: m[1] === '/', attrs: m[1] ? {} : attrsOf(m[3]), start: m.index, end: m.index + m[0].length });
  }
  const opens = els.filter((e) => !e.close);
  const inner = (el) => {
    if (VOID.has(el.tag)) return { text: '', alt: '' };
    const close = els.find((c) => c.close && c.tag === el.tag && c.start >= el.end);
    const chunk = html.slice(el.end, close ? close.start : el.end);
    const alt = [...chunk.matchAll(/<img\b[^>]*\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((x) => x[1] ?? x[2]).join(' ');
    return { text: decode(chunk.replace(/<[^>]*>/g, ' ')), alt: decode(alt), start: el.end, end: close ? close.start : el.end };
  };
  const body = (html.match(/<body\b[\s\S]*<\/body>/i) || [html])[0];
  const visibleText = decode(body.replace(/<[^>]*>/g, ' '));
  return { html, els, opens, inner, scripts, visibleText, all: (tag) => opens.filter((e) => e.tag === tag) };
}

// ---------- Reglas ----------
const WCAG = [
  ['1.1.1 Contenido no textual', 'A'], ['1.3.1 Información y relaciones', 'A'], ['1.4.3 Contraste mínimo', 'AA'], ['1.4.4 Cambio de tamaño del texto', 'AA'],
  ['1.4.10 Reflujo', 'AA'], ['2.1.1 Teclado', 'A'], ['2.4.1 Evitar bloques', 'A'], ['2.4.2 Página titulada', 'A'], ['2.4.3 Orden del foco', 'A'], ['2.4.6 Encabezados y etiquetas', 'AA'], ['2.5.8 Tamaño del objetivo (mínimo)', 'AA'],
  ['3.1.1 Idioma de la página', 'A'], ['3.3.1 Identificación de errores', 'A'], ['3.3.2 Etiquetas o instrucciones', 'A'], ['3.3.8 Autenticación accesible', 'AA'],
  ['4.1.2 Nombre, función, valor', 'A'], ['4.1.3 Mensajes de estado', 'AA'],
];
const GESTALT = ['Proximidad', 'Similitud', 'Figura–fondo', 'Continuidad / alineación', 'Jerarquía visual'];

// key -> [tarea sugerida, esfuerzo, propuesta]
export const ACTIONS = {
  'sin-etiquetas': ['T1', 'Bajo', 'Asociar un <label for> visible a cada campo (no usar solo el placeholder).'],
  'imagenes-sin-alt': ['T1', 'Bajo', 'Agregar alt descriptivo a cada imagen informativa y alt="" a las decorativas.'],
  'sin-lang': ['T1', 'Bajo', 'Declarar <html lang="es"> para lectores de pantalla.'],
  'sin-titulo': ['T1', 'Bajo', 'Añadir un <title> único que describa la pantalla.'],
  'sin-viewport': ['T1', 'Bajo', 'Incluir <meta name="viewport" content="width=device-width, initial-scale=1">.'],
  'zoom-bloqueado': ['T1', 'Bajo', 'Quitar user-scalable=no y maximum-scale para permitir ampliar el texto.'],
  'controles-sin-nombre': ['T1', 'Bajo', 'Dar texto visible o aria-label a cada botón y enlace.'],
  'sin-h1': ['T1', 'Bajo', 'Agregar un <h1> con el propósito de la pantalla y no saltar niveles.'],
  'sin-main': ['T1', 'Bajo', 'Envolver el contenido en <main> y ofrecer un enlace «Saltar al contenido».'],
  'sin-autocomplete': ['T1', 'Bajo', 'Agregar autocomplete="username" y "current-password" (u otros tokens) a los campos.'],
  'sin-estado': ['T1', 'Medio', 'Incluir una región role="status" o aria-live="polite" para mensajes de carga y resultado.'],
  'foco-positivo': ['T1', 'Bajo', 'Eliminar tabindex positivos y respetar el orden natural del DOM.'],
  'sin-recuperacion': ['T2', 'Bajo', 'Agregar el enlace «¿Olvidaste tu contraseña?» junto al campo de contraseña.'],
  'sin-ayuda-cuenta': ['T3', 'Bajo', 'Añadir texto «¿No tienes cuenta? Solicítala…» con un contacto.'],
  'sin-recordar': ['T1', 'Medio', 'Ofrecer «Mantener sesión iniciada» con una duración limitada.'],
  'sin-ayuda': ['T3', 'Medio', 'Incluir ayuda breve junto a los campos complejos o un enlace a ayuda.'],
  'contraste-bajo': ['T1', 'Bajo', 'Oscurecer el texto (o aclarar el fondo) hasta un contraste mínimo de 4,5:1 (3:1 en texto grande).'],
  'objetivo-pequeno': ['T1', 'Bajo', 'Ampliar los controles a al menos 24 × 24 px o separarlos más.'],
};
const RULES = {
  'sin-etiquetas': { h: 'H6 Reconocimiento antes que recuerdo', sev: 3, wcag: '1.3.1 Información y relaciones' },
  'imagenes-sin-alt': { h: 'H4 Consistencia y estándares', sev: 3, wcag: '1.1.1 Contenido no textual' },
  'sin-lang': { h: 'H4 Consistencia y estándares', sev: 2, wcag: '3.1.1 Idioma de la página' },
  'sin-titulo': { h: 'H1 Visibilidad del estado del sistema', sev: 2, wcag: '2.4.2 Página titulada' },
  'sin-viewport': { h: 'H4 Consistencia y estándares', sev: 2, wcag: '1.4.10 Reflujo' },
  'zoom-bloqueado': { h: 'H3 Control y libertad del usuario', sev: 3, wcag: '1.4.4 Cambio de tamaño del texto' },
  'controles-sin-nombre': { h: 'H6 Reconocimiento antes que recuerdo', sev: 3, wcag: '4.1.2 Nombre, función, valor' },
  'sin-h1': { h: 'H8 Diseño estético y minimalista', sev: 2, wcag: '2.4.6 Encabezados y etiquetas' },
  'sin-main': { h: 'H7 Flexibilidad y eficiencia de uso', sev: 1, wcag: '2.4.1 Evitar bloques' },
  'sin-autocomplete': { h: 'H7 Flexibilidad y eficiencia de uso', sev: 2, wcag: '3.3.8 Autenticación accesible' },
  'sin-estado': { h: 'H1 Visibilidad del estado del sistema', sev: 2, wcag: '4.1.3 Mensajes de estado' },
  'foco-positivo': { h: 'H4 Consistencia y estándares', sev: 2, wcag: '2.4.3 Orden del foco' },
  'sin-recuperacion': { h: 'H3 Control y libertad del usuario', sev: 3 },
  'sin-ayuda-cuenta': { h: 'H10 Ayuda y documentación', sev: 2 },
  'sin-recordar': { h: 'H7 Flexibilidad y eficiencia de uso', sev: 1 },
  'sin-ayuda': { h: 'H10 Ayuda y documentación', sev: 1 },
  'contraste-bajo': { h: 'H4 Consistencia y estándares', sev: 2, wcag: '1.4.3 Contraste mínimo' },
  'objetivo-pequeno': { h: 'H7 Flexibilidad y eficiencia de uso', sev: 2, wcag: '2.5.8 Tamaño del objetivo (mínimo)' },
};

const names = {
  input: (p, el) => {
    const a = el.attrs;
    if (a['aria-label']?.trim() || a['aria-labelledby'] || a.title?.trim()) return true;
    if (a.id && p.all('label').some((l) => l.attrs.for === a.id && (p.inner(l).text || p.inner(l).alt))) return true;
    return p.all('label').some((l) => { const i = p.inner(l); return i.start != null && el.start >= i.start && el.end <= i.end && (i.text || i.alt); });
  },
};

export function analyzeHtml(source, { url = null, measures = null } = {}) {
  const p = parseHtml(source);
  const head = p.opens.find((e) => e.tag === 'html');
  const title = decode(p.inner(p.opens.find((e) => e.tag === 'title') || { tag: 'x', end: 0 }).text || '');
  const forms = p.all('form');
  const fields = p.all('input').filter((e) => !['hidden', 'submit', 'button', 'image', 'reset'].includes((e.attrs.type || 'text').toLowerCase())).concat(p.all('select'), p.all('textarea'));
  const password = fields.some((e) => (e.attrs.type || '').toLowerCase() === 'password');
  const pageType = password ? 'login' : fields.length >= 3 ? 'formulario' : 'generica';
  const buttons = p.all('button').map((b) => ({ el: b, ...p.inner(b) }));
  const links = p.all('a').map((a) => ({ el: a, ...p.inner(a) }));
  const headings = p.opens.filter((e) => /^h[1-6]$/.test(e.tag)).map((e) => ({ level: Number(e.tag[1]), text: p.inner(e).text }));
  const viewport = p.opens.find((e) => e.tag === 'meta' && (e.attrs.name || '').toLowerCase() === 'viewport')?.attrs.content || '';
  const spa = p.scripts > 0 && p.visibleText.length < 150 && !forms.length && !fields.length;

  const found = {}; // key -> {description, evidence}
  const ok = {}; // criterio -> nota
  const bad = (key, description, evidence) => { found[key] = { description, evidence }; };

  const unlabeled = fields.filter((e) => !names.input(p, e));
  if (unlabeled.length) bad('sin-etiquetas', `${unlabeled.length} de ${fields.length} campos no tienen etiqueta asociada (label, aria-label o aria-labelledby).`, `Campos sin nombre: ${unlabeled.slice(0, 3).map((e) => e.attrs.placeholder || e.attrs.name || e.attrs.type || e.tag).join(', ')}.`);
  else if (fields.length) ok['1.3.1 Información y relaciones'] = `Los ${fields.length} campos tienen etiqueta asociada.`;

  const imgs = p.all('img');
  const noAlt = imgs.filter((e) => e.attrs.alt === undefined);
  if (noAlt.length) bad('imagenes-sin-alt', `${noAlt.length} de ${imgs.length} imágenes no tienen atributo alt.`, `Ejemplo: ${(noAlt[0].attrs.src || '').slice(0, 80) || 'imagen sin src'}.`);
  else ok['1.1.1 Contenido no textual'] = imgs.length ? `Las ${imgs.length} imágenes tienen alt.` : 'No hay imágenes en el HTML descargado.';

  if (!head?.attrs.lang) bad('sin-lang', 'El elemento <html> no declara el idioma.', 'Sin atributo lang.'); else ok['3.1.1 Idioma de la página'] = `html lang="${head.attrs.lang}".`;
  if (!title || title.length < 3) bad('sin-titulo', 'La página no tiene un título descriptivo.', title ? `Título: «${title}».` : 'Sin elemento <title>.'); else ok['2.4.2 Página titulada'] = `Título: «${title.slice(0, 60)}».`;
  if (!viewport) bad('sin-viewport', 'No hay meta viewport: en móviles la página no se adapta al ancho.', 'Sin <meta name="viewport">.'); else ok['1.4.10 Reflujo'] = `Meta viewport: ${viewport}.`;
  if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(viewport)) bad('zoom-bloqueado', 'La página impide ampliar el texto con el zoom.', `viewport: ${viewport}.`); else if (viewport) ok['1.4.4 Cambio de tamaño del texto'] = 'El viewport permite ampliar.';

  const nameless = [...buttons, ...links].filter((x) => !(x.text || x.alt || x.el.attrs['aria-label']?.trim() || x.el.attrs['aria-labelledby'] || x.el.attrs.title?.trim()));
  const hrefLess = links.filter((x) => x.el.attrs.href === undefined).length; // anclas sin destino no cuentan como enlaces
  const nl = nameless.filter((x) => !(x.el.tag === 'a' && x.el.attrs.href === undefined));
  if (nl.length) bad('controles-sin-nombre', `${nl.length} botones o enlaces no tienen nombre accesible (solo ícono, sin texto ni aria-label).`, `Ejemplo: <${nl[0].el.tag}${nl[0].el.attrs.class ? ` class="${nl[0].el.attrs.class.slice(0, 40)}"` : ''}>.`);
  else if (buttons.length + links.length - hrefLess) ok['4.1.2 Nombre, función, valor'] = 'Todos los botones y enlaces tienen nombre accesible.';

  if (!headings.some((h) => h.level === 1)) bad('sin-h1', 'La página no tiene un encabezado principal <h1>.', headings.length ? `Encabezados: ${headings.map((h) => 'h' + h.level).join(', ')}.` : 'Sin encabezados.');
  else if (headings.some((h, i) => i && h.level - headings[i - 1].level > 1)) bad('sin-h1', 'La jerarquía de encabezados salta niveles.', `Orden: ${headings.map((h) => 'h' + h.level).join(', ')}.`); else ok['2.4.6 Encabezados y etiquetas'] = 'Hay <h1> y no se saltan niveles.';

  const landmark = p.opens.some((e) => e.tag === 'main' || e.attrs.role === 'main');
  const skip = links.some((l) => /^#/.test(l.el.attrs.href || '') && /saltar|skip|contenido/i.test(l.text));
  if (!landmark && !skip) bad('sin-main', 'No hay región <main> ni enlace para saltar al contenido.', 'Sin <main> ni «Saltar al contenido».'); else ok['2.4.1 Evitar bloques'] = landmark ? 'Existe una región <main>.' : 'Hay enlace para saltar al contenido.';

  const live = p.opens.some((e) => e.attrs['aria-live'] || ['status', 'alert'].includes(e.attrs.role));
  if (fields.length && !live) bad('sin-estado', 'Hay un formulario pero ninguna región aria-live/status que anuncie carga o resultado.', 'Sin role="status", role="alert" ni aria-live.'); else if (live) ok['4.1.3 Mensajes de estado'] = 'Existe una región aria-live/status/alert.';

  const posTab = p.opens.filter((e) => Number(e.attrs.tabindex) > 0);
  if (posTab.length) bad('foco-positivo', `${posTab.length} elementos usan tabindex positivo y alteran el orden natural del foco.`, `Ejemplo: tabindex="${posTab[0].attrs.tabindex}" en <${posTab[0].tag}>.`); else ok['2.4.3 Orden del foco'] = 'No hay tabindex positivos.';

  if (password) {
    const user = fields.filter((e) => ['email', 'text'].includes((e.attrs.type || 'text').toLowerCase()) && !/search|buscar/i.test(e.attrs.name || ''));
    const missing = [...user.slice(0, 1), ...fields.filter((e) => (e.attrs.type || '').toLowerCase() === 'password')].filter((e) => !e.attrs.autocomplete || e.attrs.autocomplete === 'off');
    if (missing.length) bad('sin-autocomplete', 'Los campos de usuario o contraseña no declaran autocomplete, lo que dificulta usar gestores de contraseñas.', 'autocomplete ausente u «off».'); else ok['3.3.8 Autenticación accesible'] = 'Los campos declaran autocomplete.';
    if (!links.some((l) => /olvid|forgot|recuper|restablec|reset/i.test(`${l.text} ${l.el.attrs.href || ''}`)) && !buttons.some((b) => /olvid|forgot|recuper|restablec|reset/i.test(b.text))) bad('sin-recuperacion', 'No hay forma de recuperar la contraseña desde la pantalla de acceso.', `Enlaces encontrados: ${links.filter((l) => l.text).length}.`);
    if (!/cuenta|solicit|contact|soporte|ayuda|registr|administrador/i.test(p.visibleText)) bad('sin-ayuda-cuenta', 'No se indica cómo obtener una cuenta ni a quién contactar.', 'El texto visible no menciona cuenta, registro, soporte ni ayuda.');
    if (!p.all('input').some((e) => (e.attrs.type || '').toLowerCase() === 'checkbox')) bad('sin-recordar', 'No se ofrece «Mantener sesión iniciada» para usuarios frecuentes.', 'Sin casillas de verificación en el formulario.');
  } else if (fields.length >= 3 && !/ayuda|ejemplo|formato|obligatorio|help/i.test(p.visibleText)) bad('sin-ayuda', 'El formulario no ofrece ayuda ni ejemplos de formato junto a los campos.', 'El texto no incluye ayudas.');

  // Medidas tomadas con el navegador (solo en modo renderizado): contraste real y tamaño de los controles.
  if (measures?.contrast?.checked) {
    const { low, checked } = measures.contrast;
    if (low.length) bad('contraste-bajo', `${low.length} de ${checked} textos no alcanzan el contraste mínimo de WCAG 1.4.3.`, `Ejemplos: ${low.slice(0, 3).map((x) => `«${x.text}» ${String(x.ratio).replace('.', ',')}:1`).join('; ')}.`);
    else ok['1.4.3 Contraste mínimo'] = `Los ${checked} textos medidos cumplen el contraste mínimo.`;
  }
  if (measures?.targets?.checked) {
    const { small, checked } = measures.targets;
    if (small.length) bad('objetivo-pequeno', `${small.length} de ${checked} controles miden menos de 24 × 24 px.`, `Ejemplos: ${small.slice(0, 3).map((x) => `${x.name} ${x.w}×${x.h} px`).join('; ')}.`);
    else ok['2.5.8 Tamaño del objetivo (mínimo)'] = `Los ${checked} controles miden al menos 24 × 24 px.`;
  }

  // ---------- Resultados ----------
  const wcag = WCAG.map(([criterion, level]) => {
    const key = Object.entries(RULES).find(([k, r]) => r.wcag === criterion && found[k])?.[0];
    if (key) return { criterion, level, status: 'no cumple', note: `${found[key].description}` };
    if (ok[criterion]) return { criterion, level, status: 'cumple', note: ok[criterion] };
    const manual = { '1.4.3 Contraste mínimo': 'Medir con la página renderizada (usa «Renderizar con navegador» o una extensión de contraste).', '2.5.8 Tamaño del objetivo (mínimo)': 'Medir el tamaño de los controles en la página renderizada.', '2.1.1 Teclado': 'Probar el recorrido completo con Tab, Shift+Tab y Enter.', '3.3.1 Identificación de errores': 'Enviar el formulario vacío y revisar los mensajes.', '3.3.2 Etiquetas o instrucciones': 'Revisar instrucciones y formato esperado.' }[criterion];
    return { criterion, level, status: 'no verificado', note: manual || 'No aplica o no se puede comprobar de forma automática.' };
  });
  const gestalt = GESTALT.map((principle) => ({ principle, status: 'no verificado', note: 'Requiere revisión visual de la pantalla renderizada.' }));

  const findings = Object.entries(found).map(([key, f]) => ({ key, heuristic: RULES[key].h, severity: RULES[key].sev, title: findingTitle(key), description: f.description, evidence: f.evidence, taskCode: ACTIONS[key][0], effort: ACTIONS[key][1], proposal: ACTIONS[key][2] }))
    .sort((a, b) => b.severity - a.severity);

  // El menú lateral/superior (nav, aside) se separa del contenido: así la propuesta no mezcla el menú con la pantalla.
  const navRanges = p.opens.filter((e) => e.tag === 'nav' || e.tag === 'aside' || e.attrs.role === 'navigation').map((e) => p.inner(e)).filter((i) => i.start != null);
  const inNav = (el) => navRanges.some((i) => el.start >= i.start && el.end <= i.end);
  const labelOf = (x) => x.text || x.alt || x.el.attrs['aria-label'] || '';
  const tables = p.all('table').slice(0, 3).map((t) => {
    const i = p.inner(t);
    return { headers: p.all('th').filter((h) => h.start >= i.start && h.end <= i.end).map((h) => p.inner(h).text).filter(Boolean).slice(0, 8) };
  }).filter((t) => t.headers.length);
  const snapshot = {
    url, pageType, title,
    headings: headings.slice(0, 8).map((h) => h.text).filter(Boolean),
    fields: fields.slice(0, 12).map((e) => ({ type: (e.attrs.type || e.tag).toLowerCase(), name: e.attrs.name || '', label: (e.attrs['aria-label'] || e.attrs.placeholder || e.attrs.name || '').slice(0, 60) })),
    buttons: buttons.filter((b) => !inNav(b.el)).map(labelOf).filter(Boolean).slice(0, 8),
    links: links.filter((l) => !inNav(l.el)).map((l) => l.text).filter(Boolean).slice(0, 10),
    menu: links.filter((l) => inNav(l.el) && l.el.attrs.href !== undefined).map((l) => l.text).filter(Boolean).slice(0, 12),
    tables,
  };
  const warnings = [];
  if (spa && !measures) warnings.push('La página parece construirse con JavaScript: el HTML descargado casi no tiene contenido. Activa «Renderizar con navegador» (en tu equipo) o pega su HTML renderizado con «Pegar HTML».');
  if (!p.els.length) warnings.push('El texto recibido no parece contener etiquetas HTML.');
  return { pageType, snapshot, findings, wcag, gestalt, warnings, measured: !!(measures?.contrast?.checked || measures?.targets?.checked), stats: { fields: fields.length, images: imgs.length, links: links.length, buttons: buttons.length, headings: headings.length, forms: forms.length } };
}

function findingTitle(key) {
  return {
    'sin-etiquetas': 'Campos de formulario sin etiqueta asociada', 'imagenes-sin-alt': 'Imágenes sin texto alternativo', 'sin-lang': 'Idioma de la página no declarado', 'sin-titulo': 'La página no tiene un título descriptivo',
    'sin-viewport': 'Falta la meta viewport para móviles', 'zoom-bloqueado': 'La página bloquea el zoom', 'controles-sin-nombre': 'Botones o enlaces sin nombre accesible', 'sin-h1': 'Jerarquía de encabezados incorrecta',
    'sin-main': 'Sin región principal ni enlace para saltar al contenido', 'sin-autocomplete': 'Campos de acceso sin autocomplete', 'sin-estado': 'Sin región de mensajes de estado', 'foco-positivo': 'tabindex positivo altera el orden del foco',
    'sin-recuperacion': 'No existe recuperación de contraseña', 'sin-ayuda-cuenta': 'Sin ayuda para quien no tiene cuenta', 'sin-recordar': 'No hay opción de mantener la sesión iniciada', 'sin-ayuda': 'Formulario sin ayuda ni ejemplos de formato', 'contraste-bajo': 'Texto con contraste insuficiente', 'objetivo-pequeno': 'Controles demasiado pequeños',
  }[key];
}

/** Tareas por defecto según el tipo de pantalla (editables luego en la pestaña Tareas). */
export function defaultTasks(pageType) {
  const T = (title, description, successCriteria, targetSeconds) => ({ title, description, successCriteria, targetSeconds });
  if (pageType === 'login') return [T('Iniciar sesión con credenciales válidas', 'Ingresar correo y contraseña y llegar al sistema.', 'Accede sin errores ni ayuda.', 30), T('Recuperar el acceso tras olvidar la contraseña', 'Encontrar cómo restablecer la contraseña desde el acceso.', 'Encuentra la opción en menos de 20 s.', 20), T('Solicitar una cuenta nueva o ayuda', 'Descubrir cómo obtener acceso si no se tiene cuenta.', 'Identifica a quién o dónde pedir acceso.', 30)];
  if (pageType === 'formulario') return [T('Completar y enviar el formulario', 'Llenar todos los campos obligatorios y enviar.', 'Envía sin errores en menos de 90 s.', 90), T('Corregir un error de validación', 'Provocar un error y corregirlo usando el mensaje.', 'Corrige el error sin ayuda.', 30), T('Encontrar ayuda sobre un campo', 'Averiguar el formato esperado de un campo.', 'Encuentra la ayuda en menos de 20 s.', 20)];
  return [T('Encontrar la acción principal', 'Identificar qué se puede hacer en la pantalla.', 'Señala la acción principal en menos de 10 s.', 10), T('Recorrer el contenido solo con teclado', 'Llegar a todos los controles con Tab.', 'Alcanza todos los controles en orden lógico.', 60), T('Volver o salir de la pantalla', 'Regresar a la pantalla anterior o al inicio.', 'Sale sin perder información.', 20)];
}
