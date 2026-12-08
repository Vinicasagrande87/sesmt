// Remoção dos módulos NR-13 e Permissões de trabalho: as rotas, as opções, o painel e os relatórios não existem mais,
// e a migration só remove as tabelas se estiverem vazias (com registro, para com erro e não apaga nada).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const MIGRATION = '20261218100000_remove_nr13_e_permissoes.js';
const existe = (tabela) => amb.knex.schema.hasTable(tabela);

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  ids.A = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade A', cnpj: '11222333000181', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
});

after(async () => { if (amb) await amb.encerrar(); });

test('rotas, opções, painel e relatórios dos módulos removidos não existem mais', async () => {
  for (const rota of ['/nr13/equipamentos', '/nr13/pendencias', '/permissoes-trabalho', '/permissoes-trabalho/exigencias']) {
    assert.equal((await api('GET', rota, { token: tk.admin })).status, 404, rota);
  }
  assert.equal((await api('POST', '/permissoes-trabalho', { token: tk.admin, body: {} })).status, 404);

  const o = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(o.nr13, undefined);
  assert.equal(o.permissoes_trabalho, undefined);
  assert.equal(o.relatorios.nr13, undefined);
  assert.equal(o.relatorios.permissoes, undefined);

  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body.filiais[0];
  assert.equal(painel.modulos.nr13, undefined);
  assert.equal(painel.modulos.permissoes, undefined);
  assert.equal((await api('GET', '/relatorios/nr13', { token: tk.admin })).status, 404);

  // Filial não tem mais o campo SPIE (era só da NR-13)
  const filial = (await api('GET', `/filiais/${ids.A}`, { token: tk.admin })).body;
  assert.equal('possui_spie' in filial, false);
  for (const t of ['nr13_equipamentos', 'permissoes_trabalho', 'pt_participantes']) assert.equal(await existe(t), false, t);
});

test('migration: com registro numa tabela, para com erro e não apaga nada; vazia, remove', async () => {
  // Volta a migration: as tabelas são recriadas vazias (down)
  await amb.knex.migrate.down({ name: MIGRATION });
  for (const t of ['nr13_equipamentos', 'nr13_inspecoes', 'permissoes_trabalho', 'pt_participantes', 'pt_exigencias']) assert.equal(await existe(t), true, t);
  assert.equal(await amb.knex.schema.hasColumn('filiais', 'possui_spie'), true);

  // Um equipamento cadastrado: a remoção é recusada e tudo continua lá
  const [eq] = await amb.knex('nr13_equipamentos').insert({ filial_id: ids.A, tipo: 'caldeira', identificacao: 'CAL-01' }).returning('id');
  await assert.rejects(amb.knex.migrate.up({ name: MIGRATION }), /há registros em nr13_equipamentos \(1\).*Nada foi apagado/);
  assert.equal(await existe('nr13_equipamentos'), true);
  assert.equal(await existe('permissoes_trabalho'), true, 'nenhuma tabela foi removida');
  assert.equal(Number((await amb.knex('nr13_equipamentos').count('* as n').first()).n), 1);

  // Filial marcada com SPIE também segura a remoção
  await amb.knex('nr13_equipamentos').where({ id: eq.id }).del();
  await amb.knex('filiais').where({ id: ids.A }).update({ possui_spie: true });
  await assert.rejects(amb.knex.migrate.up({ name: MIGRATION }), /possui_spie marcado \(1\)/);
  assert.equal(await existe('nr13_equipamentos'), true);

  // Sem registros: remove as tabelas e a coluna
  await amb.knex('filiais').where({ id: ids.A }).update({ possui_spie: false });
  await amb.knex.migrate.up({ name: MIGRATION });
  for (const t of ['nr13_equipamentos', 'nr13_inspecoes', 'nr13_inspecao_anulacoes', 'permissoes_trabalho', 'pt_participantes', 'pt_assinaturas', 'pt_medicoes', 'pt_exigencias']) {
    assert.equal(await existe(t), false, t);
  }
  assert.equal(await amb.knex.schema.hasColumn('filiais', 'possui_spie'), false);
});
