// Brigada de incêndio: prédio com PPCI que prevê brigada, mínimo de treinados, brigadista sem treinamento ou vencendo,
// membros e saída, simulados (participantes da data, completo com tempo de abandono), anulação, plano de ação,
// "como estava em", semáforo, relatório, avisos, fechamento, travas e opções.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias, somarMeses } = require('../src/utils/datas');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const pdf = () => 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% ata do simulado\n%%EOF').toString('base64');
const pendencias = async (query = '') => (await api('GET', `/brigadas/pendencias?todas=true${query}`, { token: tk.admin })).body;
const doPredio = (p, id) => p.itens.filter((i) => i.predio_id === id).map((i) => i.situacao).sort();
const certificado = (funcionario, realizacao, vencimento) => amb.knex('certificados_treinamentos').insert({
  funcionario_id: funcionario, treinamento_id: ids.treino, data_realizacao: realizacao, data_vencimento: vencimento, status: 'Aprovado', origem: 'externo', carga_horaria: 16 });

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  ids.A = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade A', cnpj: '11222333000181', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  ids.B = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade B', cnpj: '11444777000161', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  for (const [nome, perfil, filiais] of [['tecA', 'tecnico', [ids.A]], ['gestorA', 'gestor', [ids.A]], ['tecB', 'tecnico', [ids.B]]]) {
    await api('POST', '/usuarios', { token: tk.admin, body: { nome, email: `${nome}@exemplo.com`, senha: 'senha1234', perfil, filiais } });
    tk[nome] = await amb.login(`${nome}@exemplo.com`, 'senha1234');
  }
  ids.p1 = (await api('POST', '/predios', { token: tk.admin, body: { filial_id: ids.A, nome: 'Prédio 1' } })).body.id;
  ids.p2 = (await api('POST', '/predios', { token: tk.admin, body: { filial_id: ids.A, nome: 'Prédio 2' } })).body.id;
  const ppci = await api('POST', '/ppcis', { token: tk.tecA, body: { predio_id: ids.p1, data_aprovacao: somarDias(HOJE, -500), arquivo: pdf(),
    medidas: [{ tipo: 'extintor', agente: 'pqs_abc', quantidade: 2 }, { tipo: 'brigada' }] } });
  assert.equal(ppci.status, 201, JSON.stringify(ppci.body));
  ids.treino = (await api('POST', '/treinamentos', { token: tk.admin, body: { nome_treinamento: 'Brigada de incêndio', carga_horaria: 16, validade_meses: 12 } })).body.id;
  const setorA = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids.A, nome: 'Produção' } })).body.id;
  const setorB = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids.B, nome: 'Produção' } })).body.id;
  const funcao = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Operador' } })).body.id;
  for (const [n, nome, cpf, filial, setor] of [['ana', 'Ana', '52998224725', ids.A, setorA], ['bruno', 'Bruno', '15350946056', ids.A, setorA], ['carla', 'Carla', '11144477735', ids.A, setorA], ['davi', 'Davi', '86288366757', ids.B, setorB]]) {
    const r = await api('POST', '/funcionarios', { token: tk.admin, body: { matricula: n, nome, cpf, data_nascimento: '1990-01-01', data_admissao: '2020-01-10', filial_id: filial, setor_id: setor, funcao_id: funcao } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    ids[n] = r.body.id;
  }
});

after(async () => { if (amb) await amb.encerrar(); });

test('PPCI prevê brigada: pendente até cadastrar; cadastro só da gestão, um por prédio', async () => {
  let p = await pendencias();
  assert.deepEqual(doPredio(p, ids.p1), ['sem_brigada']);
  assert.deepEqual(doPredio(p, ids.p2), [], 'sem PPCI com brigada: nada a cobrar');
  const corpo = { predio_id: ids.p1, minimo_brigadistas: 2, treinamento_id: ids.treino, inicio: somarDias(HOJE, -400), plano_emergencia: pdf() };
  assert.equal((await api('POST', '/brigadas', { token: tk.tecA, body: corpo })).status, 403);
  assert.equal((await api('POST', '/brigadas', { token: tk.admin, body: { ...corpo, minimo_brigadistas: 0 } })).status, 400);
  assert.equal((await api('POST', '/brigadas', { token: tk.admin, body: { ...corpo, treinamento_id: 999 } })).status, 400);
  const r = await api('POST', '/brigadas', { token: tk.gestorA, body: corpo });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.simulado_meses, 12);
  ids.brigada = r.body.id;
  assert.equal((await api('POST', '/brigadas', { token: tk.gestorA, body: corpo })).status, 409);
  assert.equal((await api('GET', `/brigadas/${ids.brigada}`, { token: tk.tecB })).status, 404);
  assert.equal((await api('GET', `/brigadas/${ids.brigada}/plano`, { token: tk.tecA })).headers.get('content-type'), 'application/pdf');
  p = await pendencias();
  assert.deepEqual(doPredio(p, ids.p1), ['brigada_insuficiente', 'simulado_atrasado'], 'sem membros e sem simulado há mais de 12 meses');
});

test('membros: da filial, sem repetir; treinados contam para o mínimo; vencido e vencendo', async () => {
  const incluir = (body, token = tk.gestorA) => api('POST', `/brigadas/${ids.brigada}/membros`, { token, body });
  assert.equal((await incluir({ funcionario_id: ids.ana, funcao: 'brigadista' }, tk.tecA)).status, 403);
  assert.equal((await incluir({ funcionario_id: ids.davi, funcao: 'brigadista' })).status, 400, 'funcionário de outra filial');
  assert.equal((await incluir({ funcionario_id: ids.ana, funcao: 'bombeiro' })).status, 400);
  const ana = await incluir({ funcionario_id: ids.ana, funcao: 'lider', inicio: somarDias(HOJE, -300) });
  assert.equal(ana.status, 201);
  ids.mAna = ana.body.id;
  ids.mBruno = (await incluir({ funcionario_id: ids.bruno, funcao: 'brigadista', inicio: somarDias(HOJE, -300) })).body.id;
  ids.mCarla = (await incluir({ funcionario_id: ids.carla, funcao: 'brigadista' })).body.id;
  assert.equal((await incluir({ funcionario_id: ids.ana, funcao: 'brigadista' })).status, 409);
  await certificado(ids.ana, somarDias(HOJE, -100), somarMeses(somarDias(HOJE, -100), 12));
  await certificado(ids.bruno, somarDias(HOJE, -355), somarDias(HOJE, 10));
  await certificado(ids.carla, somarDias(HOJE, -500), somarDias(HOJE, -135));
  const p = await pendencias();
  assert.deepEqual(doPredio(p, ids.p1), ['brigadista_sem_treinamento', 'simulado_atrasado', 'treinamento_vencendo'], 'Ana e Bruno treinados: mínimo de 2 atendido');
  assert.equal(p.itens.find((i) => i.situacao === 'brigadista_sem_treinamento').funcionario, 'Carla');
});

test('simulados: participantes da data, completo com tempo de abandono, anulação e ação', async () => {
  const simular = (body, token = tk.tecA) => api('POST', `/brigadas/${ids.brigada}/simulados`, { token, body: {
    data: somarDias(HOJE, -10), tipo: 'completo', cenario: 'Princípio de incêndio no depósito', participantes: [ids.mAna, ids.mBruno], tempo_abandono_seg: 240, populacao_envolvida: 80, ...body } });
  assert.equal((await simular({ participantes: [ids.mAna, ids.mCarla] })).status, 400, 'Carla entrou hoje: não estava na brigada no dia');
  assert.equal((await simular({ tempo_abandono_seg: undefined })).status, 400, 'completo sem tempo de abandono');
  assert.equal((await simular({ data: somarDias(HOJE, 1) })).status, 400);
  assert.equal((await simular({}, tk.tecB)).status, 404);
  const s = await simular({ arquivo: pdf(), pontos_melhoria: 'Rota pelo corredor B ficou obstruída' });
  assert.equal(s.status, 201, JSON.stringify(s.body));
  ids.simulado = s.body.id;
  let p = await pendencias();
  assert.deepEqual(doPredio(p, ids.p1), ['brigadista_sem_treinamento', 'treinamento_vencendo']);
  assert.equal((await api('GET', `/brigada-simulados/${ids.simulado}/arquivo`, { token: tk.tecA })).headers.get('content-type'), 'application/pdf');
  const acao = await api('POST', '/acoes', { token: tk.tecA, body: { filial_id: ids.A, titulo: 'Desobstruir o corredor B', prazo: somarDias(HOJE, 5),
    origem_tipo: 'simulado', origem_id: ids.simulado, prioridade: 'alta', responsavel_nome: 'Manutenção' } });
  assert.equal(acao.status, 201, JSON.stringify(acao.body));
  assert.match(acao.body.origem_descricao, /Simulado de .* no prédio Prédio 1/);

  // Um segundo simulado, para anular
  const s2 = await simular({ data: somarDias(HOJE, -2), tipo: 'parcial', tempo_abandono_seg: undefined });
  assert.equal(s2.status, 201);
  assert.equal((await api('POST', `/brigada-simulados/${s2.body.id}/anular`, { token: tk.tecA, body: { motivo: 'Lançado em duplicidade' } })).status, 403);
  assert.equal((await api('POST', `/brigada-simulados/${s2.body.id}/anular`, { token: tk.gestorA, body: { motivo: 'Lançado em duplicidade' } })).status, 201);
  assert.equal((await api('POST', `/brigada-simulados/${s2.body.id}/anular`, { token: tk.gestorA, body: { motivo: 'De novo por engano' } })).status, 409);
  const det = (await api('GET', `/brigadas/${ids.brigada}`, { token: tk.tecA })).body;
  assert.equal(det.simulados.length, 2);
  assert.equal(det.simulados.filter((x) => x.anulado).length, 1);
  assert.equal(det.membros.length, 3);

  // Saída do Bruno: fica só a Ana treinada, abaixo do mínimo de 2
  assert.equal((await api('POST', `/brigada-membros/${ids.mBruno}/saida`, { token: tk.gestorA, body: {} })).status, 400, 'sem motivo');
  assert.equal((await api('POST', `/brigada-membros/${ids.mBruno}/saida`, { token: tk.gestorA, body: { motivo: 'Mudou de turno' } })).status, 200);
  assert.equal((await api('POST', `/brigada-membros/${ids.mBruno}/saida`, { token: tk.gestorA, body: { motivo: 'De novo' } })).status, 409);
  p = await pendencias();
  assert.deepEqual(doPredio(p, ids.p1), ['brigada_insuficiente', 'brigadista_sem_treinamento']);
});

test('como estava em, semáforo, relatório, avisos, fechamento, travas e opções', async () => {
  // Há 200 dias: Ana e Bruno já eram membros; só o certificado do Bruno existia; o simulado vencia só depois
  const antes = await pendencias(`&data_base=${somarDias(HOJE, -200)}`);
  assert.deepEqual(doPredio(antes, ids.p1), ['brigada_insuficiente', 'brigadista_sem_treinamento']);
  assert.equal(antes.itens.find((i) => i.situacao === 'brigadista_sem_treinamento').funcionario, 'Ana');
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.brigada.cor, 'vermelho');
  assert.equal((await api('GET', '/relatorios/brigada?formato=pdf&todas=true', { token: tk.admin })).status, 200);
  const previa = JSON.stringify((await api('GET', '/avisos/previa', { token: tk.admin })).body);
  assert.ok(previa.includes('Prédio Prédio 1 — brigadista Carla'), 'treinamento vencido do brigadista entra nos avisos');
  const { impressoesDoMes } = require('../src/services/fechamento');
  const imp = await impressoesDoMes(amb.knex, ids.A, HOJE.slice(0, 7));
  assert.ok(imp.brigada_simulados.length === 2 && imp.brigada_simulado_anulacoes.length === 1);
  await assert.rejects(amb.knex('brigada_simulados').where({ id: ids.simulado }).update({ tempo_abandono_seg: 60 }), /só aceita inclusão/);
  const o = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(o.brigada.funcoes.lider, 'Líder');
  assert.equal(o.brigada.situacoes.sem_brigada, 'PPCI prevê brigada e não há');
});
