import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMatrices, ruleInterface, validateHtml, validateAudit } from '../server/audit.js';

const bundle = () => ({
  evaluation: { id: 'e', name: 'X — Login', scope: '/login' },
  tasks: [{ id: 't1', code: 'T1', title: 'Entrar' }], participants: [], results: [],
  findings: [
    { code: 'H-01', title: 'Sin recuperación', heuristic: 'H3 Control y libertad del usuario', severity: 3, taskId: 't1' },
    { code: 'H-02', title: 'Botón compite', heuristic: 'H8 Diseño estético y minimalista', severity: 2, taskId: 't1' },
  ],
});

test('matrices: heurísticas, impacto×esfuerzo y evaluación de expertos', () => {
  const m = buildMatrices(bundle(), { actions: { 'H-01': { effort: 'Bajo', proposal: 'Enlace' } }, wcag: [{ criterion: 'a', status: 'cumple' }, { criterion: 'b', status: 'no cumple' }] });
  assert.equal(m.expertEvaluation, true);
  assert.equal(m.heuristics.find((h) => h.heuristic.startsWith('H3')).bySeverity[2], 1);
  assert.deepEqual(m.priorityGrid[0].cells[0].codes, ['H-01']);
  assert.equal(m.improvements[0].quickWin, true);
  assert.equal(m.wcag.summary.compliancePct, 50);
  assert.equal(m.tasks[0].successRate, null);
});

test('interfaz de respaldo solo aplica cambios con hallazgo y es válida', () => {
  const r = ruleInterface(bundle());
  assert.deepEqual(r.changes.map((c) => c.findings[0]), ['H-01', 'H-02']);
  assert.match(r.html, /¿Olvidaste tu contraseña\?/);
  assert.doesNotMatch(r.html, /Mantener sesión/);
});

test('validateHtml rechaza scripts, handlers y URLs externas', () => {
  const ok = `<!doctype html><html><body><form><label>a</label><input></form>${'x'.repeat(400)}</body></html>`;
  assert.equal(validateHtml(ok).ok, true);
  assert.equal(validateHtml(ok.replace('<form>', '<script>1</script><form>')).ok, false);
  assert.equal(validateHtml(ok.replace('<input>', '<input onclick="x()">')).ok, false);
  assert.equal(validateHtml(ok.replace('<input>', '<img src="https://e.com/a.png">')).ok, false);
});

test('validateAudit normaliza estados y descarta códigos inválidos', () => {
  const { value } = validateAudit({ wcag: [{ criterion: 'x', status: 'raro' }], actions: { 'H-01': { effort: 'Alto' }, malo: { effort: 'Bajo' } } });
  assert.equal(value.wcag[0].status, 'no verificado');
  assert.deepEqual(Object.keys(value.actions), ['H-01']);
});
