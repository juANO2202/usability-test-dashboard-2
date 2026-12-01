import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'utd-db-'));
process.env.UTD_DB_FILE = path.join(dir, 'db.json');
fs.writeFileSync(process.env.UTD_DB_FILE, '{ esto no es json');
const { load, save } = await import('../server/db.js');

test('una base corrupta se respalda antes de iniciar vacía', () => {
  const db = load();
  assert.equal(db.evaluations.length, 0);
  save(); // el guardado ya no destruye el archivo original
  const backups = fs.readdirSync(dir).filter((f) => f.startsWith('db.json.corrupt-'));
  assert.equal(backups.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), '{ esto no es json');
});
