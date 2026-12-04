// NR-13: categoria de caldeiras e vasos (Tabela 1), prazos da Tabela 2 com e sem SPIE, caldeira A com teste de válvulas,
// tubulação pelo equipamento interligado, tanque pelo programa, operador treinado, inapto, reativação com extraordinária,
// anulação, "como estava em", semáforo, relatório, avisos e travas.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias, somarMeses } = require('../src/utils/datas');
const N = require('../src/services/nr13');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const pdf = () => 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% relatorio de inspecao\n%%EOF').toString('base64');

const equipamento = (body, token = tk.tecA) => api('POST', '/nr13/equipamentos', { token, body: { filial_id: ids.A, ...body } });
const inspecao = (id, body, token = tk.tecA) => api('POST', `/nr13/equipamentos/${id}/inspecoes`, { token, body: {
  tipo: 'periodica', resultado: 'apto', plh_nome: 'Eng. Exemplo', plh_registro: 'CREA-RS 000000', arquivo: pdf(), exame_externo: true, exame_interno: true, ...body } });
const pendencias = async (query = '') => (await api('GET', `/nr13/pendencias?todas=true${query}`, { token: tk.admin })).body;
const doEquip = (p, id) => p.itens.filter((i) => i.equipamento_id === id).map((i) => i.situacao).sort();

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  ids.A = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade A', cnpj: '11222333000181', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  ids.B = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade B', cnpj: '11444777000161', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro', possui_spie: true } })).body.id;
  for (const [nome, perfil, filiais] of [['tecA', 'tecnico', [ids.A]], ['gestorA', 'gestor', [ids.A]], ['tecB', 'tecnico', [ids.B]]]) {
    await api('POST', '/usuarios', { token: tk.admin, body: { nome, email: `${nome}@exemplo.com`, senha: 'senha1234', perfil, filiais } });
    tk[nome] = await amb.login(`${nome}@exemplo.com`, 'senha1234');
  }
  const setor = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids.A, nome: 'Utilidades' } })).body.id;
  const funcao = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Operador de caldeira' } })).body.id;
  ids.operador = (await api('POST', '/funcionarios', { token: tk.admin, body: { matricula: '100', nome: 'Ana', cpf: '52998224725', data_nascimento: '1990-01-01',
    data_admissao: '2022-01-10', filial_id: ids.A, setor_id: setor, funcao_id: funcao } })).body.id;
  ids.treino = (await api('POST', '/treinamentos', { token: tk.admin, body: { nome_treinamento: 'Segurança na operação de caldeiras', nr_referencia: 'NR-13', carga_horaria: 40 } })).body.id;
});

after(async () => { if (amb) await amb.encerrar(); });

test('categorias: caldeira pela pressão (13.4.1.1) e vaso pela Tabela 1', () => {
  assert.equal(N.categoriaCaldeira(60), null, 'até 60 kPa não é caldeira da NR-13');
  assert.equal(N.categoriaCaldeira(61), 'B');
  assert.equal(N.categoriaCaldeira(1959.9), 'B');
  assert.equal(N.categoriaCaldeira(1960), 'A');
  assert.equal(N.grupoDeRisco(1000, 100), 1, 'P.V = 100');
  assert.equal(N.grupoDeRisco(1000, 29.9), 3);
  assert.equal(N.grupoDeRisco(1000, 0.99), 5);
  assert.equal(N.categoriaVaso('A', 1000, 100), 'I');
  assert.equal(N.categoriaVaso('A', 1000, 3), 'II');
  assert.equal(N.categoriaVaso('C', 800, 0.5), 'V', 'compressor de ar pequeno');
  assert.equal(N.categoriaVaso('D', 1000, 200), 'II');
  // Tabela 2 em meses: sem SPIE e com SPIE (V com SPIE: interno a critério do PLH)
  assert.deepEqual(N.prazosMeses({ tipo: 'vaso_pressao', categoria: 'III' }), { externo: 36, interno: 72 });
  assert.deepEqual(N.prazosMeses({ tipo: 'vaso_pressao', categoria: 'III' }, { spie: true }), { externo: 60, interno: 120 });
  assert.deepEqual(N.prazosMeses({ tipo: 'vaso_pressao', categoria: 'V' }, { spie: true }), { externo: 84, interno: null });
  assert.equal(N.prazosMeses({ tipo: 'caldeira', categoria: 'B', possui_sgc: true }).interno, 30);
  assert.equal(N.prazosMeses({ tipo: 'caldeira', categoria: 'A', possui_sis: true }, { spie: true }).interno, 48);
  assert.equal(N.prazosMeses({ tipo: 'caldeira', categoria: 'A', recuperacao_alcalis: true }).interno, 18);
});

test('cadastro: validações por tipo, categoria calculada e operador da filial', async () => {
  assert.equal((await equipamento({ tipo: 'caldeira', identificacao: 'CAL-01', pressao_operacao_kpa: 50 })).status, 400);
  assert.equal((await equipamento({ tipo: 'vaso_pressao', identificacao: 'VP-01', classe_fluido: 'C' })).status, 400, 'falta pressão e volume');
  assert.equal((await equipamento({ tipo: 'tanque', identificacao: 'TQ-01' })).status, 400, 'tanque sem prazo do programa');
  assert.equal((await equipamento({ tipo: 'tubulacao', identificacao: 'TB-01' })).status, 400, 'tubulação sem vínculo nem prazo');
  assert.equal((await equipamento({ tipo: 'caldeira', identificacao: 'CAL-01', pressao_operacao_kpa: 1000, operadores: [999] })).status, 400);

  const cal = await equipamento({ tipo: 'caldeira', identificacao: 'CAL-01', pressao_operacao_kpa: 2100, pmta_kpa: 2400, ano_fabricacao: 1995, operadores: [ids.operador] });
  assert.equal(cal.status, 201, JSON.stringify(cal.body));
  assert.equal(cal.body.categoria, 'A');
  ids.caldeira = cal.body.id;
  const vaso = await equipamento({ tipo: 'vaso_pressao', identificacao: 'VP-01', classe_fluido: 'C', pressao_operacao_kpa: 1000, volume_m3: 5, pmta_kpa: 1200 });
  assert.equal(vaso.body.categoria, 'III');
  ids.vaso = vaso.body.id;
  const tub = await equipamento({ tipo: 'tubulacao', identificacao: 'TB-01', ligada_a: [ids.vaso, ids.caldeira] });
  assert.equal(tub.status, 201);
  assert.deepEqual(tub.body.prazos_meses, { externo: 12, interno: 12 }, 'o mais crítico: a caldeira (12 meses)');
  ids.tubulacao = tub.body.id;
  assert.equal((await equipamento({ tipo: 'caldeira', identificacao: 'CAL-01', pressao_operacao_kpa: 1000 })).status, 409, 'TAG repetida na filial');
  assert.equal((await equipamento({ tipo: 'caldeira', identificacao: 'X', pressao_operacao_kpa: 1000 }, tk.tecB)).status, 404);
});

test('sem inspeção inicial; inicial exige exame interno e externo; inapto tira de operação', async () => {
  let p = await pendencias();
  assert.deepEqual(doEquip(p, ids.caldeira), ['avaliacao_integridade_pendente', 'sem_inspecao_inicial', 'sem_operador_treinado']);
  assert.deepEqual(doEquip(p, ids.vaso), ['sem_inspecao_inicial']);
  assert.equal((await inspecao(ids.vaso, { tipo: 'inicial', exame_interno: false, data_inspecao: somarDias(HOJE, -400) })).status, 400);
  assert.equal((await inspecao(ids.vaso, { tipo: 'inicial', data_inspecao: somarDias(HOJE, -400), arquivo: undefined })).status, 400, 'sem relatório');
  assert.equal((await inspecao(ids.vaso, { tipo: 'inicial', data_inspecao: somarDias(HOJE, 1) })).status, 400, 'no futuro');
  const ini = await inspecao(ids.vaso, { tipo: 'inicial', data_inspecao: somarDias(HOJE, -400), teste_hidrostatico: true });
  assert.equal(ini.status, 201, JSON.stringify(ini.body));
  p = await pendencias();
  assert.deepEqual(doEquip(p, ids.vaso), ['em_dia'], 'categoria III: externo em 3 anos, interno em 6');

  const inapta = await inspecao(ids.vaso, { tipo: 'extraordinaria', data_inspecao: somarDias(HOJE, -2), resultado: 'inapto', exame_interno: false, recomendacoes: 'Corrosão no costado' });
  assert.equal(inapta.status, 201);
  ids.inspecaoInapta = inapta.body.inspecoes[0].id;
  assert.deepEqual(doEquip(await pendencias(), ids.vaso), ['inapto']);
  // Anulação (gestão) devolve a situação anterior
  assert.equal((await api('POST', `/nr13-inspecoes/${ids.inspecaoInapta}/anular`, { token: tk.tecA, body: { motivo: 'Lançada no vaso errado' } })).status, 403);
  assert.equal((await api('POST', `/nr13-inspecoes/${ids.inspecaoInapta}/anular`, { token: tk.gestorA, body: { motivo: 'Lançada no vaso errado' } })).status, 201);
  assert.deepEqual(doEquip(await pendencias(), ids.vaso), ['em_dia']);
});

test('caldeira A: 12 meses, ou 24 se as válvulas forem testadas aos 12; operador treinado', async () => {
  await inspecao(ids.caldeira, { tipo: 'inicial', data_inspecao: somarMeses(HOJE, -13), avaliacao_integridade: true });
  let p = await pendencias();
  assert.deepEqual(doEquip(p, ids.caldeira), ['inspecao_vencida', 'sem_operador_treinado']);
  assert.equal(p.itens.find((i) => i.equipamento_id === ids.caldeira && i.situacao === 'inspecao_vencida').vencimento, somarMeses(somarMeses(HOJE, -13), 12));
  // Teste das válvulas aos 11 meses: o prazo passa a 24 meses (13.4.4.4, "c")
  assert.equal((await inspecao(ids.caldeira, { tipo: 'teste_valvulas', exame_externo: false, exame_interno: false, data_inspecao: somarMeses(HOJE, -2) })).status, 201);
  p = await pendencias();
  assert.deepEqual(doEquip(p, ids.caldeira), ['sem_operador_treinado']);
  // Tubulação ligada à caldeira segue o prazo de 12 meses (o da caldeira sem teste de válvulas não muda a tubulação)
  await inspecao(ids.tubulacao, { tipo: 'inicial', data_inspecao: somarDias(HOJE, -340) });
  assert.deepEqual(doEquip(await pendencias(), ids.tubulacao), ['inspecao_vencendo']);

  await amb.knex('certificados_treinamentos').insert({ funcionario_id: ids.operador, treinamento_id: ids.treino, data_realizacao: '2024-05-10', status: 'Aprovado', origem: 'externo', carga_horaria: 40 });
  assert.deepEqual(doEquip(await pendencias(), ids.caldeira), ['em_dia']);
});

test('SPIE estende os prazos; vaso V com SPIE: interno a critério do PLH', async () => {
  const v = await equipamento({ filial_id: ids.B, tipo: 'vaso_pressao', identificacao: 'VP-B', classe_fluido: 'C', pressao_operacao_kpa: 800, volume_m3: 0.5 }, tk.tecB);
  assert.equal(v.body.categoria, 'V');
  assert.deepEqual(v.body.prazos_meses, { externo: 84, interno: null });
  await inspecao(v.body.id, { tipo: 'inicial', data_inspecao: somarMeses(HOJE, -70), proxima_interna: somarDias(HOJE, 10) }, tk.tecB);
  const p = await pendencias();
  assert.deepEqual(doEquip(p, v.body.id), ['inspecao_vencendo'], 'externo em 7 anos; o interno vence na data do PLH');
  assert.equal(p.itens.find((i) => i.equipamento_id === v.body.id).detalhe, 'exame interno');
});

test('desativar e reativar depois do limite exige inspeção extraordinária', async () => {
  assert.equal((await api('PUT', `/nr13/equipamentos/${ids.vaso}`, { token: tk.tecA, body: { ativo: false } })).status, 200);
  assert.ok(!(await pendencias()).itens.some((i) => i.equipamento_id === ids.vaso), 'inativo sai das pendências');
  assert.equal((await inspecao(ids.vaso, { data_inspecao: HOJE })).status, 409, 'inativo não recebe inspeção');
  // Simula 13 meses parado
  await amb.knex('nr13_equipamentos').where({ id: ids.vaso }).update({ inativo_desde: somarMeses(HOJE, -13) });
  const r = await api('PUT', `/nr13/equipamentos/${ids.vaso}`, { token: tk.tecA, body: { ativo: true } });
  assert.equal(r.body.requer_extraordinaria, true);
  assert.deepEqual(doEquip(await pendencias(), ids.vaso), ['extraordinaria_pendente']);
  await inspecao(ids.vaso, { tipo: 'extraordinaria', data_inspecao: HOJE });
  assert.deepEqual(doEquip(await pendencias(), ids.vaso), ['em_dia']);
});

test('como estava em, semáforo, relatório, avisos, fechamento, travas e opções', async () => {
  const antes = await pendencias(`&data_base=${somarMeses(HOJE, -14)}`);
  // Há 14 meses ainda não havia inspeção; o operador já tinha o certificado (de 2024)
  assert.deepEqual(doEquip(antes, ids.caldeira), ['avaliacao_integridade_pendente', 'sem_inspecao_inicial']);
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.ok(painel.filiais[0].modulos.nr13.total >= 3);
  assert.equal((await api('GET', '/relatorios/nr13?formato=pdf&todas=true', { token: tk.admin })).status, 200);
  const previa = JSON.stringify((await api('GET', '/avisos/previa', { token: tk.admin })).body);
  assert.ok(previa.includes('Tubulação TB-01'), 'a tubulação vencendo entra nos avisos');
  const { impressoesDoMes } = require('../src/services/fechamento');
  const imp = await impressoesDoMes(amb.knex, ids.A, HOJE.slice(0, 7));
  assert.ok(imp.nr13_inspecoes.length >= 5 && imp.nr13_inspecao_anulacoes.length === 1);
  await assert.rejects(amb.knex('nr13_inspecoes').where({ equipamento_id: ids.vaso }).update({ resultado: 'apto' }), /só aceita inclusão/);
  const arq = await api('GET', `/nr13-inspecoes/${ids.inspecaoInapta}/arquivo`, { token: tk.tecA });
  assert.equal(arq.headers.get('content-type'), 'application/pdf');
  const o = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(o.nr13.tipos.vaso_pressao, 'Vaso de pressão');
  assert.equal(o.nr13.situacoes.sem_operador_treinado, 'Sem operador treinado');
});
