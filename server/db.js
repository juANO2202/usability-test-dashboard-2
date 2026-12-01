// Persistencia en un archivo JSON con escritura atómica (sin dependencias nativas).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DB_FILE = process.env.UTD_DB_FILE || path.join(__dirname, '..', 'data', 'db.json');

const EMPTY = () => ({ evaluations: [], tasks: [], participants: [], results: [], sus: [], findings: [], backlogs: [], meta: { createdAt: new Date().toISOString() } });

let cache = null;
export function load() {
  if (cache) return cache;
  try {
    cache = { ...EMPTY(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
  } catch (e) {
    if (e.code !== 'ENOENT') {
      // Archivo ilegible: se conserva una copia antes de iniciar vacío, para que el próximo
      // guardado no destruya los datos originales.
      const backup = `${DB_FILE}.corrupt-${Date.now()}`;
      try { fs.copyFileSync(DB_FILE, backup); console.error(`[db] No se pudo leer la base (${e.message}). Copia conservada en ${backup}; se inicia vacía.`); }
      catch { console.error('[db] No se pudo leer la base ni respaldarla, se inicia vacía:', e.message); }
    }
    cache = EMPTY();
  }
  return cache;
}
export function save() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
export function replaceAll(data) {
  cache = { ...EMPTY(), ...data };
  save();
}
export const uid = (p = 'id') => `${p}_${crypto.randomBytes(5).toString('hex')}`;
export const now = () => new Date().toISOString();

/** Datos completos de una evaluación (para estadísticas, IA y exportación). */
export function evaluationBundle(id) {
  const db = load();
  const evaluation = db.evaluations.find((e) => e.id === id);
  if (!evaluation) return null;
  const of = (k) => db[k].filter((x) => x.evaluationId === id);
  return {
    evaluation,
    tasks: of('tasks').sort((a, b) => a.code.localeCompare(b.code)),
    participants: of('participants').sort((a, b) => a.code.localeCompare(b.code)),
    results: of('results'),
    sus: of('sus'),
    findings: of('findings').sort((a, b) => a.code.localeCompare(b.code)),
    backlog: db.backlogs.find((b) => b.evaluationId === id) || null,
  };
}
