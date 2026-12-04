// Laudos: LTCAT, insalubridade e periculosidade com PDF e conclusões por setor + função, vigência (o mais recente),
// anulação, adicionais do funcionário (sem acumular), pendências, "como estava em", semáforo, relatório, avisos e travas.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias } = require('../src/utils/datas');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const pdf = () => 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% laudo de exemplo\n%%EOF').toString('base64');

const laudo = (body, token = tk.tecA) => api('POST', '/laudos', { token, body: {
  filial_id: ids.A, data_emissao: somarDias(HOJE, -100), arquivo: pdf(), responsavel_nome: 'Eng. Exemplo', responsavel_registro: 'CREA-RS 000000', ...body } });
const pendencias = async (query = '', token = tk.admin) => (await api('GET', `/laudos/pendencias?todas=true${query}`, { token })).body;
const situacoes = (p, filial = ids.A) => p.itens.filter((i) => i.filial_id === filial).map((i) => i.situacao).sort();

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  const filial = async (nome, cnpj) => (await api('POST', '/filiais', { token: tk.admin, body: { nome, cnpj, uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  ids.A = await filial('Unidade A', '11222333000181');
  ids.B = await filial('Unidade B', '11444777000161');
  const setor = async (f, nome) => (await api('POST', '/setores', { token: tk.admin, body: { filial_id: f, nome } })).body.id;
  ids.manut = await setor(ids.A, 'Manutenção');
  ids.adm = await setor(ids.A, 'Administrativo');
  ids.setorB = await setor(ids.B, 'Geral');
  ids.eletricista = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Eletricista' } })).body.id;
  ids.soldador = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Soldador' } })).body.id;
  ids.assistente = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Assistente' } })).body.id;
  for (const [nome, perfil, filiais] of [['tecA', 'tecnico', [ids.A]], ['gestorA', 'gestor', [ids.A]], ['tecB', 'tecnico', [ids.B]]]) {
    await api('POST', '/usuarios', { token: tk.admin, body: { nome, email: `${nome}@exemplo.com`, senha: 'senha1234', perfil, filiais } });
    tk[nome] = await amb.login(`${nome}@exemplo.com`, 'senha1234');
  }
  const pessoa = async (nome, cpf, setorId, funcaoId, filialId = ids.A) => (await api('POST', '/funcionarios', { token: tk.admin, body: {
    matricula: cpf.slice(0, 5), nome, cpf, data_nascimento: '1990-01-01', data_admissao: '2022-01-10', filial_id: filialId, setor_id: setorId, funcao_id: funcaoId } })).body.id;
  ids.ana = await pessoa('Ana', '52998224725', ids.manut, ids.eletricista);
  ids.bruno = await pessoa('Bruno', '12345678909', ids.manut, ids.soldador);
  ids.caio = await pessoa('Caio', '11144477735', ids.adm, ids.assistente);
  ids.fred = await pessoa('Fred', '86288366757', ids.setorB, ids.assistente, ids.B);
});

after(async () => { if (amb) await amb.encerrar(); });

test('validações: PDF, responsável, setor da filial e campos de cada tipo de laudo', async () => {
  const base = { tipo: 'ltcat', conclusoes: [{ setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Ruído', aposentadoria_especial: 25 }] };
  assert.equal((await laudo({ ...base, arquivo: undefined })).status, 400);
  assert.equal((await laudo({ ...base, responsavel_registro: '' })).status, 400);
  assert.equal((await laudo({ ...base, data_emissao: somarDias(HOJE, 1) })).status, 400, 'emissão no futuro');
  assert.equal((await laudo({ ...base, conclusoes: [{ setor_id: ids.setorB, funcao_id: ids.eletricista, agente: 'Ruído' }] })).status, 400, 'setor de outra filial');
  const insal = await laudo({ ...base, conclusoes: [{ setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Ruído', insalubridade: 'medio', nr15_anexo: 1 }] });
  assert.equal(insal.status, 400);
  assert.match(insal.body.error, /não se aplica a LTCAT/);
  const semAnexo = await laudo({ tipo: 'insalubridade', conclusoes: [{ setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Fumos metálicos', insalubridade: 'maximo' }] });
  assert.match(semAnexo.body.error, /anexo da NR-15/);
  const codigo = await laudo({ ...base, conclusoes: [{ setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Ruído', codigo_agente: '2.1' }] });
  assert.match(codigo.body.error, /tabela 24/);
  const semExposicao = await laudo({ ...base, conclusoes: [{ setor_id: ids.adm, funcao_id: ids.assistente, sem_exposicao: true, agente: 'Ruído' }] });
  assert.equal(semExposicao.status, 400);
  assert.equal((await laudo(base, tk.tecB)).status, 404, 'filial de outro técnico');
  assert.equal((await api('GET', '/laudos', { token: tk.admin })).body.length, 0, 'nada ficou gravado');
});

test('sem LTCAT: pendência; LTCAT parcial: setor/função fora da avaliação', async () => {
  assert.deepEqual(situacoes(await pendencias()), ['sem_ltcat']);
  const r = await laudo({ tipo: 'ltcat', revisar_ate: somarDias(HOJE, 300), conclusoes: [
    { setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Eletricidade', codigo_agente: '05.01.001', epi_eficaz: false },
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Ruído contínuo 88 dB(A)', codigo_agente: '02.01.001', aposentadoria_especial: 25, epi_eficaz: false }
  ] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  ids.ltcat1 = r.body.id;
  assert.equal(r.body.conclusoes.length, 2);
  const p = await pendencias();
  assert.deepEqual(situacoes(p), ['funcao_sem_avaliacao']);
  assert.equal(p.itens.find((i) => i.filial_id === ids.A).detalhe, 'Administrativo / Assistente: 1 empregado(s)');
  assert.deepEqual(situacoes(p, ids.B), ['sem_ltcat']);
});

test('LTCAT novo substitui o anterior; anulação devolve o anterior', async () => {
  const r = await laudo({ tipo: 'ltcat', data_emissao: somarDias(HOJE, -10), revisar_ate: somarDias(HOJE, 20), conclusoes: [
    { setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Eletricidade', codigo_agente: '05.01.001' },
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Ruído contínuo 88 dB(A)', codigo_agente: '02.01.001', aposentadoria_especial: 25, epi_eficaz: false },
    { setor_id: ids.adm, funcao_id: ids.assistente, sem_exposicao: true }
  ] });
  assert.equal(r.status, 201);
  ids.ltcat2 = r.body.id;
  const lista = (await api('GET', '/laudos?tipo=ltcat', { token: tk.tecA })).body;
  assert.deepEqual(lista.map((l) => [l.id, l.vigente]), [[ids.ltcat2, true], [ids.ltcat1, false]]);
  assert.deepEqual(situacoes(await pendencias()), ['revisao_vencendo'], 'a revisão vence em 20 dias');

  assert.equal((await api('POST', `/laudos/${ids.ltcat2}/anular`, { token: tk.tecA, body: { motivo: 'Lançado na filial errada' } })).status, 403, 'anular é da gestão');
  assert.equal((await api('POST', `/laudos/${ids.ltcat2}/anular`, { token: tk.gestorA, body: { motivo: 'Faltou a revisão do engenheiro' } })).status, 201);
  assert.equal((await api('POST', `/laudos/${ids.ltcat2}/anular`, { token: tk.gestorA, body: { motivo: 'De novo, por engano' } })).status, 409);
  const show = (await api('GET', `/laudos/${ids.ltcat1}`, { token: tk.tecA })).body;
  assert.equal(show.vigente, true, 'o anterior volta a valer');
  assert.deepEqual(situacoes(await pendencias()), ['funcao_sem_avaliacao']);
  assert.equal((await api('GET', '/laudos', { token: tk.tecA })).body.some((l) => l.id === ids.ltcat2), false, 'anulado sai da lista');
  assert.equal((await api('GET', '/laudos?incluir_anulados=true', { token: tk.tecA })).body.find((l) => l.id === ids.ltcat2).anulado, true);

  // Lança de novo, agora completo e com revisão longe
  const ok = await laudo({ tipo: 'ltcat', data_emissao: somarDias(HOJE, -5), revisar_ate: somarDias(HOJE, 400), conclusoes: [
    { setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Eletricidade', codigo_agente: '05.01.001' },
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Ruído contínuo 88 dB(A)', codigo_agente: '02.01.001', aposentadoria_especial: 25, epi_eficaz: false },
    { setor_id: ids.adm, funcao_id: ids.assistente, sem_exposicao: true }
  ] });
  ids.ltcat3 = ok.body.id;
  assert.deepEqual(situacoes(await pendencias()), ['em_dia']);
});

test('adicionais: insalubridade pelo maior grau, periculosidade e opção entre os dois (CLT 193, § 2º)', async () => {
  assert.equal((await laudo({ tipo: 'insalubridade', conclusoes: [
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Fumos metálicos', nr15_anexo: 11, insalubridade: 'medio' },
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Ruído contínuo 88 dB(A)', nr15_anexo: 1, insalubridade: 'medio' },
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Radiação não ionizante (arco de solda)', nr15_anexo: 7, insalubridade: 'maximo' },
    { setor_id: ids.manut, funcao_id: ids.eletricista, sem_exposicao: true }
  ] })).status, 201);
  assert.equal((await laudo({ tipo: 'periculosidade', conclusoes: [
    { setor_id: ids.manut, funcao_id: ids.eletricista, agente: 'Sistema elétrico de potência', periculosidade: 'energia_eletrica' },
    { setor_id: ids.manut, funcao_id: ids.soldador, agente: 'Inflamáveis no almoxarifado', periculosidade: 'inflamaveis' }
  ] })).status, 201);

  const bruno = (await api('GET', `/funcionarios/${ids.bruno}/adicionais`, { token: tk.tecA })).body;
  assert.equal(bruno.insalubridade.grau, 'maximo');
  assert.equal(bruno.insalubridade.percentual, 40);
  assert.equal(bruno.insalubridade.agentes.length, 3);
  assert.equal(bruno.periculosidade.percentual, 30);
  assert.equal(bruno.opcao_entre_adicionais, true, 'não acumula: o empregado escolhe');
  assert.equal(bruno.aposentadoria_especial.anos, 25);
  assert.deepEqual(bruno.agentes_ltcat.map((a) => a.codigo_agente), ['02.01.001']);

  const ana = (await api('GET', `/funcionarios/${ids.ana}/adicionais`, { token: tk.tecA })).body;
  assert.equal(ana.insalubridade, null);
  assert.deepEqual(ana.periculosidade.anexos, ['Anexo 4 — Energia elétrica']);
  assert.equal(ana.opcao_entre_adicionais, false);
  assert.equal(ana.aposentadoria_especial, null);

  const caio = (await api('GET', `/funcionarios/${ids.caio}/adicionais`, { token: tk.tecA })).body;
  assert.equal(caio.avaliado_no_ltcat, true);
  assert.deepEqual(caio.agentes_ltcat, [], 'avaliado sem exposição');
  assert.equal((await api('GET', `/funcionarios/${ids.fred}/adicionais`, { token: tk.tecA })).status, 404, 'funcionário de outra filial');

  const folha = (await api('GET', `/laudos/adicionais?filial_id=${ids.A}`, { token: tk.tecA })).body;
  assert.deepEqual(folha.map((f) => f.nome), ['Ana', 'Bruno']);
});

test('como estava em: antes do primeiro LTCAT a filial estava sem', async () => {
  const p = await pendencias(`&data_base=${somarDias(HOJE, -150)}`);
  assert.deepEqual(situacoes(p), ['sem_ltcat']);
  const depois = await pendencias(`&data_base=${somarDias(HOJE, -50)}`);
  assert.deepEqual(situacoes(depois), ['funcao_sem_avaliacao'], 'só o primeiro LTCAT (parcial) valia');
});

test('travas: laudo e conclusões só aceitam inclusão; arquivo e auditoria', async () => {
  await assert.rejects(amb.knex('laudos').where({ id: ids.ltcat1 }).update({ responsavel_nome: 'Outro' }), /só aceita inclusão/);
  await assert.rejects(amb.knex('laudo_conclusoes').where({ laudo_id: ids.ltcat1 }).del(), /só aceita inclusão/);
  const arq = await api('GET', `/laudos/${ids.ltcat3}/arquivo`, { token: tk.tecA });
  assert.equal(arq.status, 200);
  assert.equal(arq.headers.get('content-type'), 'application/pdf');
  assert.ok(arq.headers.get('x-arquivo-sha256'));
  const log = (await api('GET', `/auditoria?tabela=laudos&registro_id=${ids.ltcat3}`, { token: tk.admin })).body;
  assert.deepEqual(log.map((l) => l.acao).sort(), ['baixar_laudo', 'registrar_laudo']);
});

test('semáforo, relatório, avisos, fechamento e opções', async () => {
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.B}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.laudos.cor, 'vermelho', 'B continua sem LTCAT');
  const pdfRel = await api('GET', '/relatorios/laudos?formato=pdf', { token: tk.admin });
  assert.equal(pdfRel.status, 200);
  // Revisão chegando entra nos avisos de 1 mês
  await laudo({ tipo: 'insalubridade', filial_id: ids.B, revisar_ate: somarDias(HOJE, 10), conclusoes: [{ setor_id: ids.setorB, funcao_id: ids.assistente, sem_exposicao: true }] }, tk.tecB);
  const previa = (await api('GET', '/avisos/previa', { token: tk.admin })).body;
  const itens = previa.itens || previa;
  assert.ok(JSON.stringify(itens).includes('revisar o Laudo de insalubridade (NR-15)'));
  // O fechamento do mês guarda a impressão digital dos laudos, conclusões e anulações lançados
  const { impressoesDoMes } = require('../src/services/fechamento');
  const imp = await impressoesDoMes(amb.knex, ids.A, HOJE.slice(0, 7));
  assert.ok(imp.laudos.length >= 3 && imp.laudo_conclusoes.length >= 8 && imp.laudo_anulacoes.length === 1);
  const opcoes = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(opcoes.laudos.insalubridade.maximo, 'Grau máximo (40%)');
  assert.equal(opcoes.laudos.periculosidade.energia_eletrica, 'Anexo 4 — Energia elétrica');
});
