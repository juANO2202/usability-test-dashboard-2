import test from 'node:test';
import assert from 'node:assert/strict';
import { susScore, susGrade, median, computeStats, priorityOf } from '../shared/metrics.js';

test('SUS: respuestas todo 3 da 50', () => assert.equal(susScore(Array(10).fill(3)), 50));
test('SUS: mejor caso posible da 100', () => assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100));
test('SUS: peor caso posible da 0', () => assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0));
test('SUS: rechaza respuestas incompletas o fuera de rango', () => {
  assert.equal(susScore([1, 2, 3]), null);
  assert.equal(susScore([1, 2, 3, 4, 5, 1, 2, 3, 4, 6]), null);
  assert.equal(susScore([1.5, 2, 3, 4, 5, 1, 2, 3, 4, 5]), null);
});
test('SUS: interpretación por rangos', () => {
  assert.equal(susGrade(90).label, 'Excelente');
  assert.equal(susGrade(68).label, 'Aceptable (promedio)');
  assert.equal(susGrade(40).label, 'Mala');
});
test('mediana de cantidad par e impar', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});
test('estadísticas: éxito, mediana y errores', () => {
  const tasks = [{ id: 't1', code: 'T1', title: 'A' }];
  const participants = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }];
  const results = [
    { taskId: 't1', success: true, seconds: 10, errors: 0, satisfaction: 5 },
    { taskId: 't1', success: true, seconds: 20, errors: 1, satisfaction: 4 },
    { taskId: 't1', success: false, seconds: 60, errors: 3, satisfaction: 2 },
    { taskId: 't1', success: true, seconds: 30, errors: 0, satisfaction: 4 },
  ];
  const s = computeStats({ tasks, participants, results });
  assert.equal(s.successRate, 75);
  assert.equal(s.medianSeconds, 25);
  assert.equal(s.totalErrors, 4);
  assert.equal(s.smallSample, true);
});
test('estadísticas vacías no producen NaN', () => {
  const s = computeStats({});
  assert.equal(s.successRate, null);
  assert.equal(s.sus.mean, null);
});
test('prioridad: severidad × participantes afectados', () => {
  assert.deepEqual(priorityOf({ severity: 3, participantIds: ['a', 'b', 'c', 'd'] }, 8), { score: 1.5, level: 'Media', affected: 4, ratio: 0.5 });
  assert.equal(priorityOf({ severity: 4, participantIds: ['a'] }, 8).level, 'Alta');
  assert.equal(priorityOf({ severity: 1, participantIds: ['a'] }, 8).level, 'Baja');
});
