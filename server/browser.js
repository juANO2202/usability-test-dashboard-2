// Modo navegador: abre la página con Chrome real (playwright-core, sin descargar un navegador aparte),
// ejecuta su JavaScript y mide lo que el análisis estático no puede: contraste y tamaño de controles.
// Para pantallas con login se abre una ventana VISIBLE: la persona inicia sesión ella misma y la sesión
// vive solo en memoria mientras la ventana siga abierta. La aplicación nunca escribe ni guarda contraseñas,
// solo navega (GET) por enlaces del mismo sitio y nunca pulsa botones ni envía formularios.
import { AnalyzeError } from './analyzer.js';

const SKIP_LINK = /logout|signout|salir|cerrar|eliminar|delete|borrar|remove|destroy/i;

async function launch(headless) {
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { throw new AnalyzeError('Falta la dependencia playwright-core. Ejecuta «npm install».', 501); }
  let lastErr;
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel, headless }); } catch (e) { lastErr = e; }
  }
  throw new AnalyzeError('No se encontró Google Chrome ni Microsoft Edge en este equipo para abrir el navegador.' + (lastErr ? ` (${String(lastErr.message).split('\n')[0]})` : ''), 501);
}

/** Se ejecuta DENTRO de la página: mide contraste y controles y devuelve el HTML sin datos de tablas ni valores de campos. */
function inPage() {
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const bgOf = (el) => { while (el) { const b = getComputedStyle(el).backgroundColor; const m = b.match(/[\d.]+/g); if (m && (m.length < 4 || Number(m[3]) > 0.5)) return b; el = el.parentElement; } return 'rgb(255,255,255)'; };
  const low = []; let checked = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue;
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none') continue;
    const a = lum(s.color), b = lum(bgOf(el)); const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const px = parseFloat(s.fontSize); const big = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
    checked++;
    if (ratio < (big ? 3 : 4.5)) low.push({ text: el.innerText.trim().slice(0, 30), ratio: Math.round(ratio * 100) / 100 });
  }
  // Se omiten los controles ocultos visualmente (1 px, p. ej. <input type=file> con botón propio): no son un blanco real.
  const ctrls = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; });
  const small = ctrls.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; })
    .map((e) => { const r = e.getBoundingClientRect(); return { name: (e.innerText || e.getAttribute('aria-label') || e.name || e.tagName).trim().slice(0, 25), w: Math.round(r.width), h: Math.round(r.height) }; });
  const c = document.documentElement.cloneNode(true);
  c.querySelectorAll('script,style,svg,noscript').forEach((e) => e.remove());
  c.querySelectorAll('tbody tr').forEach((tr, i) => { if (i > 1) tr.remove(); else tr.querySelectorAll('td').forEach((td) => { td.textContent = '[dato]'; }); });
  c.querySelectorAll('input,textarea').forEach((e) => e.removeAttribute('value'));
  c.querySelectorAll('[src]').forEach((e) => e.setAttribute('src', 'x'));
  const base = location.origin;
  const links = [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, text: (a.innerText || '').trim() }))
    .filter((l) => l.href.startsWith(base) && !l.href.includes('#') && !l.href.includes('?')).map((l) => ({ href: l.href, text: l.text }));
  return { html: '<!doctype html>' + c.outerHTML, measures: { contrast: { checked, low: low.slice(0, 50) }, targets: { checked: ctrls.length, small: small.slice(0, 50) } }, links, finalUrl: location.href };
}

const settle = async (page) => { await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500); };

/** Renderiza una dirección pública o local sin login (ventana oculta). */
export async function renderPage(url, { timeout = 20000 } = {}) {
  const browser = await launch(true);
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout }).catch((e) => { throw new AnalyzeError(`No se pudo abrir la página: ${String(e.message).split('\n')[0]}`, 502); });
    await settle(page);
    return await page.evaluate(inPage);
  } finally { await browser.close(); }
}

// ---------- Sesión con ventana visible (para pantallas con login) ----------
let session = null; // { browser, page }

export async function openSession(url) {
  await closeSession();
  const browser = await launch(false);
  const ctx = await browser.newContext({ viewport: null });
  const page = await ctx.newPage();
  browser.on('disconnected', () => { if (session?.browser === browser) session = null; });
  session = { browser, page };
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
  return sessionStatus();
}

export async function sessionStatus() {
  if (!session) return { open: false };
  try { return { open: true, url: session.page.url(), title: await session.page.title() }; } catch { session = null; return { open: false }; }
}

export async function closeSession() {
  if (!session) return;
  const b = session.browser; session = null;
  await b.close().catch(() => {});
}

/** Despliega los grupos del menú lateral (solo botones de menú que no navegan ni cierran sesión) para ver todos sus enlaces. */
async function expandMenus(page) {
  await page.evaluate((skip) => {
    for (const b of document.querySelectorAll('aside button, nav button')) {
      if (b.closest('a') || new RegExp(skip, 'i').test(`${b.innerText} ${b.getAttribute('aria-label') || ''}`)) continue;
      if (b.getAttribute('aria-expanded') === 'false') b.click();
    }
  }, SKIP_LINK.source + '|instalar|modo |zoom|%');
  await page.waitForTimeout(500);
}

/** Captura la pantalla actual y las pantallas enlazadas del mismo sitio (solo navegación GET, sin pulsar nada). */
export async function captureSession({ maxScreens = 12, onlyCurrent = false } = {}) {
  if (!session) throw new AnalyzeError('No hay una ventana abierta. Pulsa «Abrir navegador» primero.', 409);
  const { page } = session;
  await settle(page);
  await expandMenus(page);
  const first = await page.evaluate(inPage);
  const screens = [{ url: first.finalUrl, ...first }];
  if (!onlyCurrent) {
    const seen = new Set([new URL(first.finalUrl).pathname]);
    const queue = first.links.filter((l) => !SKIP_LINK.test(`${l.href} ${l.text}`)).filter((l) => { const p = new URL(l.href).pathname; if (seen.has(p)) return false; seen.add(p); return true; });
    for (const l of queue.slice(0, Math.max(0, maxScreens - 1))) {
      try {
        await page.goto(l.href, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await settle(page);
        await expandMenus(page);
        const r = await page.evaluate(inPage);
        if (/login|iniciar-sesion|signin/i.test(new URL(r.finalUrl).pathname) && !/login|iniciar-sesion|signin/i.test(new URL(first.finalUrl).pathname)) continue; // la sesión no llegó a esa pantalla
        screens.push({ url: r.finalUrl, ...r });
      } catch { /* pantalla inaccesible: se omite */ }
    }
    await page.goto(first.finalUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  return screens;
}
