// Validação nomeada dos tamanhos do cadastro de filial (sem banco): o erro
// de preenchimento tem que dizer qual campo estourou o limite.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizar } = require('../src/controllers/FilialController');

const erro400 = (msg) => (e) => e.status === 400 && msg.test(e.message);

test('tipo com 31 caracteres é recusado citando o Tipo', () => {
  assert.throws(() => normalizar({ tipo: 'x'.repeat(31) }), erro400(/Tipo: no máximo 30 caracteres/));
  assert.doesNotThrow(() => normalizar({ tipo: 'x'.repeat(30) }));
});

test('número com 21 caracteres é recusado citando o Número', () => {
  assert.throws(() => normalizar({ numero: '1'.repeat(21) }), erro400(/Número: no máximo 20 caracteres/));
});

test('código IBGE com 8 caracteres é recusado citando o Código IBGE', () => {
  assert.throws(() => normalizar({ codigo_ibge: '12345678' }), erro400(/Código IBGE: no máximo 7 caracteres/));
});

test('nome com 256 caracteres é recusado citando o Nome', () => {
  assert.throws(() => normalizar({ nome: 'x'.repeat(256) }), erro400(/Nome: no máximo 255 caracteres/));
});

test('campos dentro do limite passam pela validação de tamanho', () => {
  assert.doesNotThrow(() => normalizar({
    nome: 'Campus Guaíba', tipo: 'Campus', razao_social: 'Razão Social Ltda',
    cidade: 'Guaíba', bairro: 'Centro', logradouro: 'Rua A', numero: '123', complemento: 'Sala 1'
  }));
});
