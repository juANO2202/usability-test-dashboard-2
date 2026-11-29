// Genera evidence/Informe_Tecnico_Final.pdf desde evidence/informe-final.md
// (portada institucional, secciones numeradas, tablas con leyenda «Tabla N.» y referencias).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'evidence', 'informe-final.md'), 'utf8').split(/\r?\n/);
const out = path.join(root, 'evidence', 'Informe_Tecnico_Final.pdf');

const clean = (s) => String(s).replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/→/g, '->').replace(/≥/g, '>=').replace(/[–—]/g, '-').replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ•]/g, '');
const ACC = '#163A2C', INK = '#111111', MUTED = '#555555';

const doc = new PDFDocument({ size: 'A4', margins: { top: 72, bottom: 72, left: 72, right: 72 }, bufferPages: true, info: { Title: 'Informe tecnico final - Usability Test Dashboard 2.0' } });
doc.pipe(fs.createWriteStream(out));
const W = doc.page.width - 144;

// Portada (logos institucionales)
const LOGO_UTA = path.join(root, 'evidence', 'assets', 'uta.png');
const LOGO_FISEI = path.join(root, 'evidence', 'assets', 'fisei.png');
const hasLogos = fs.existsSync(LOGO_UTA) && fs.existsSync(LOGO_FISEI);
if (hasLogos) {
  doc.image(LOGO_UTA, 72, 60, { height: 70 });
  doc.image(LOGO_FISEI, doc.page.width - 72 - 70, 60, { height: 70 });
  doc.y = 150;
}
doc.font('Helvetica-Bold').fontSize(13).fillColor(ACC).text('UNIVERSIDAD TECNICA DE AMBATO', { align: 'center' });
doc.font('Helvetica').fontSize(11).fillColor(INK).text('Facultad de Ingenieria en Sistemas, Electronica e Industrial', { align: 'center' });
doc.text('Carrera de Software', { align: 'center' });
doc.moveDown(4);
doc.font('Helvetica-Bold').fontSize(24).fillColor(INK).text('Usability Test Dashboard 2.0', { align: 'center' });
doc.moveDown(0.5);
doc.font('Helvetica').fontSize(13).fillColor(MUTED).text('Redisenio UX/UI, evaluacion de usabilidad, inteligencia artificial y SCRUM', { align: 'center' });
doc.moveDown(2);
doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text('Informe tecnico final', { align: 'center' });
doc.font('Helvetica').fontSize(11).text('Proyecto integrador · Interaccion Humano-Computador · Quinto semestre · Periodo academico 2026', { align: 'center' });
doc.moveDown(3);
doc.font('Helvetica-Bold').fontSize(11).text('Integrantes', { align: 'center' });
doc.font('Helvetica').text('Sandro Fernandez · Shantall Aguirre · Korayma Pico · Juan [COMPLETAR apellidos]', { align: 'center' });
doc.moveDown(1);
doc.text('Repositorio: [COMPLETAR]   ·   Prototipo: [COMPLETAR]', { align: 'center' });
doc.moveDown(1);
doc.fillColor(MUTED).text('Ambato, Ecuador · [COMPLETAR fecha]', { align: 'center' });
doc.addPage();

let tableNo = 0;
let caption = null;
const ensure = (h) => { if (doc.y + h > doc.page.height - 72) doc.addPage(); };
const para = (t, o = {}) => { doc.font(o.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(o.size || 10.5).fillColor(o.color || INK).text(clean(t), { width: W, align: 'justify', lineGap: 2.5, ...o.opts }); };

function table(rows) {
  const cols = rows[0].length;
  const weights = rows[0].map((_, c) => Math.max(8, ...rows.map((r) => clean(r[c] || '').length)));
  const capped = weights.map((w) => Math.min(w, 46));
  const total = capped.reduce((a, b) => a + b, 0);
  const widths = capped.map((w) => Math.max(48, (w / total) * W));
  const scale = W / widths.reduce((a, b) => a + b, 0);
  const ws = widths.map((w) => w * scale);
  tableNo++;
  ensure(60);
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(clean(`Tabla ${tableNo}. ${caption || ''}`), { width: W });
  doc.moveDown(0.3);
  rows.forEach((r, ri) => {
    const heights = r.map((c, i) => doc.font(ri ? 'Helvetica' : 'Helvetica-Bold').fontSize(9).heightOfString(clean(c), { width: ws[i] - 10 }));
    const h = Math.max(...heights) + 10;
    ensure(h);
    let x = 72;
    const y = doc.y;
    r.forEach((c, i) => {
      if (ri === 0) doc.rect(x, y, ws[i], h).fill('#E7EFE9');
      doc.rect(x, y, ws[i], h).lineWidth(0.5).strokeColor('#999999').stroke();
      doc.fillColor(INK).font(ri ? 'Helvetica' : 'Helvetica-Bold').fontSize(9).text(clean(c), x + 5, y + 5, { width: ws[i] - 10 });
      x += ws[i];
    });
    doc.y = y + h;
  });
  doc.moveDown(0.8);
  caption = null;
}

let i = 0;
while (i < src.length) {
  const line = src[i];
  if (/^# /.test(line)) { ensure(80); doc.moveDown(0.8); doc.font('Helvetica-Bold').fontSize(15).fillColor(ACC).text(clean(line.slice(2)), { width: W }); doc.moveDown(0.4); i++; continue; }
  if (/^## /.test(line)) { ensure(50); doc.moveDown(0.4); doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text(clean(line.slice(3)), { width: W }); doc.moveDown(0.3); i++; continue; }
  if (/^Tabla:/.test(line)) { caption = line.slice(6).trim(); i++; continue; }
  if (/^\|/.test(line)) {
    const rows = [];
    while (i < src.length && /^\|/.test(src[i])) { if (!/^\|\s*-/.test(src[i])) rows.push(src[i].split('|').slice(1, -1).map((c) => c.trim())); i++; }
    table(rows); continue;
  }
  if (/^- /.test(line)) { para('•  ' + line.slice(2), { opts: { indent: 10, align: 'left' } }); i++; continue; }
  if (line.trim() === '') { doc.moveDown(0.3); i++; continue; }
  para(line); i++;
}

const range = doc.bufferedPageRange();
for (let p = 1; p < range.count; p++) {
  doc.switchToPage(p);
  if (hasLogos) { doc.image(LOGO_UTA, 72, 24, { height: 28 }); doc.image(LOGO_FISEI, 108, 24, { height: 28 }); }
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Carrera de Software · Usability Test Dashboard 2.0', 72, 34, { width: W, align: 'right', lineBreak: false });
  doc.moveTo(72, 56).lineTo(72 + W, 56).lineWidth(0.5).strokeColor('#999999').stroke();
  doc.text(`Pagina ${p + 1} de ${range.count}`, 72, doc.page.height - 50, { width: W, align: 'center', lineBreak: false });
}
doc.end();
console.log('Generado', out);
