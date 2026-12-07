// Período De/Até dos relatórios: validação sem banco (função pura).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lerPeriodo } = require('../src/services/historico');

const erro400 = (msg) => (e) => e.status === 400 && msg.test(e.message);

test('sem datas: sem filtro de período', () => {
  assert.deepEqual(lerPeriodo({}), { dataInicio: null, dataFim: null });
  assert.deepEqual(lerPeriodo({ data_inicio: '', data_fim: '' }), { dataInicio: null, dataFim: null });
});

test('período válido, inclusive com fim no futuro', () => {
  assert.deepEqual(lerPeriodo({ data_inicio: '2026-12-10', data_fim: '2027-01-01' }), { dataInicio: '2026-12-10', dataFim: '2027-01-01' });
  assert.deepEqual(lerPeriodo({ data_inicio: '2026-12-10', data_fim: '2026-12-10' }), { dataInicio: '2026-12-10', dataFim: '2026-12-10' });
});

test('só uma das datas: erro 400', () => {
  assert.throws(() => lerPeriodo({ data_inicio: '2026-12-10' }), erro400(/data_inicio e data_fim/));
  assert.throws(() => lerPeriodo({ data_fim: '2027-01-01' }), erro400(/data_inicio e data_fim/));
});

test('formato inválido ou data inexistente: erro 400', () => {
  assert.throws(() => lerPeriodo({ data_inicio: '10/12/2026', data_fim: '2027-01-01' }), erro400(/formato AAAA-MM-DD/));
  assert.throws(() => lerPeriodo({ data_inicio: '2026-02-31', data_fim: '2027-01-01' }), erro400(/formato AAAA-MM-DD/));
});

test('início depois do fim: erro 400', () => {
  assert.throws(() => lerPeriodo({ data_inicio: '2027-01-02', data_fim: '2027-01-01' }), erro400(/não pode ser depois/));
});
