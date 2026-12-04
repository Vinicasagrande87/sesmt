// Inspeções configuráveis: modelos globais e da filial (com versão), rotinas com periodicidade, inspeção com
// todas as respostas, foto, código de verificação, não conformidade crítica sem ação, ligação com o plano de ação,
// anulação, "como estava em", semáforo, relatório, avisos, fechamento, travas e opções.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias } = require('../src/utils/datas');
const C = require('../src/services/checklists');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const foto = () => 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
const ITENS = [
  { texto: 'Extintores desobstruídos e sinalizados', critico: true },
  { texto: 'Rotas de fuga livres', critico: true, orientacao: 'Nada encostado nas portas de emergência' },
  { texto: 'Piso limpo e sem óleo' }
];
const todos = (resposta = 'conforme', extra = {}) => ['i1', 'i2', 'i3'].map((item_id) => ({ item_id, resposta, ...(extra[item_id] || {}) }));
const pendencias = async (query = '') => (await api('GET', `/inspecoes/pendencias?todas=true${query}`, { token: tk.admin })).body;
const daRotina = (p, id) => p.itens.filter((i) => i.rotina_id === id).map((i) => i.situacao).sort();

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  ids.A = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade A', cnpj: '11222333000181', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  ids.B = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade B', cnpj: '11444777000161', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  for (const [nome, perfil, filiais] of [['tecA', 'tecnico', [ids.A]], ['gestorA', 'gestor', [ids.A]], ['tecB', 'tecnico', [ids.B]], ['consultaA', 'consulta', [ids.A]]]) {
    const u = await api('POST', '/usuarios', { token: tk.admin, body: { nome, email: `${nome}@exemplo.com`, senha: 'senha1234', perfil, filiais } });
    ids[nome] = u.body.id;
    tk[nome] = await amb.login(`${nome}@exemplo.com`, 'senha1234');
  }
  ids.setor = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids.A, nome: 'Almoxarifado' } })).body.id;
});

after(async () => { if (amb) await amb.encerrar(); });

test('janela do "vencendo": no máximo 1/4 da periodicidade', () => {
  assert.equal(C.janela(7, 30), 1);
  assert.equal(C.janela(30, 30), 7);
  assert.equal(C.janela(365, 30), 30);
  assert.equal(C.janela(2, 30), 1);
});

test('modelos: global só a matriz; da filial pela gestão; versão sobe ao mudar os itens', async () => {
  assert.equal((await api('POST', '/inspecoes/modelos', { token: tk.gestorA, body: { nome: 'Global', itens: ITENS } })).status, 403);
  assert.equal((await api('POST', '/inspecoes/modelos', { token: tk.tecA, body: { filial_id: ids.A, nome: 'X', itens: ITENS } })).status, 403, 'técnico não cria modelo');
  assert.equal((await api('POST', '/inspecoes/modelos', { token: tk.admin, body: { nome: 'Vazio', itens: [] } })).status, 400);
  assert.equal((await api('POST', '/inspecoes/modelos', { token: tk.admin, body: { nome: 'Sem texto', itens: [{ critico: true }] } })).status, 400);
  const g = await api('POST', '/inspecoes/modelos', { token: tk.admin, body: { nome: 'Inspeção geral de segurança', itens: ITENS, periodicidade_dias: 7 } });
  assert.equal(g.status, 201);
  assert.deepEqual(g.body.itens.map((i) => i.id), ['i1', 'i2', 'i3']);
  assert.equal(g.body.itens[2].critico, false);
  ids.global = g.body.id;
  const f = await api('POST', '/inspecoes/modelos', { token: tk.gestorA, body: { filial_id: ids.A, nome: 'Empilhadeira (pré-uso)', itens: ITENS.slice(0, 2) } });
  assert.equal(f.status, 201);
  ids.modeloA = f.body.id;
  assert.equal((await api('PUT', `/inspecoes/modelos/${ids.global}`, { token: tk.gestorA, body: { nome: 'Outro' } })).status, 403, 'gestor não altera o global');
  assert.equal((await api('GET', `/inspecoes/modelos/${ids.modeloA}`, { token: tk.tecB })).status, 404, 'modelo de outra filial');
  const vistosB = (await api('GET', '/inspecoes/modelos', { token: tk.tecB })).body.map((m) => m.id);
  assert.deepEqual(vistosB, [ids.global]);
  const mesmo = await api('PUT', `/inspecoes/modelos/${ids.modeloA}`, { token: tk.gestorA, body: { itens: ITENS.slice(0, 2) } });
  assert.equal(mesmo.status, 400, 'itens iguais: nada para alterar (continua na versão 1)');
  const v2 = await api('PUT', `/inspecoes/modelos/${ids.modeloA}`, { token: tk.gestorA, body: { itens: [...ITENS.slice(0, 2), { texto: 'Buzina e luz de ré funcionando', critico: true }] } });
  assert.equal(v2.body.versao, 2);
});

test('rotinas: periodicidade do modelo, vínculos da filial, responsável com acesso', async () => {
  const base = { filial_id: ids.A, modelo_id: ids.global, local_descricao: 'Almoxarifado central' };
  assert.equal((await api('POST', '/inspecoes/rotinas', { token: tk.tecA, body: base })).status, 403);
  assert.equal((await api('POST', '/inspecoes/rotinas', { token: tk.gestorA, body: { ...base, responsavel_id: ids.tecB } })).status, 400, 'responsável sem acesso à filial');
  assert.equal((await api('POST', '/inspecoes/rotinas', { token: tk.gestorA, body: { ...base, filial_id: ids.B } })).status, 404);
  assert.equal((await api('POST', '/inspecoes/rotinas', { token: tk.admin, body: { ...base, filial_id: ids.B, modelo_id: ids.modeloA } })).status, 400, 'modelo de outra filial');
  assert.equal((await api('POST', '/inspecoes/rotinas', { token: tk.admin, body: { ...base, modelo_id: ids.modeloA } })).status, 400, 'modelo sem periodicidade sugerida');
  const r1 = await api('POST', '/inspecoes/rotinas', { token: tk.gestorA, body: { ...base, setor_id: ids.setor, responsavel_id: ids.tecA, inicio: somarDias(HOJE, -10) } });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.periodicidade_dias, 7, 'herda a do modelo');
  ids.r1 = r1.body.id;
  ids.r2 = (await api('POST', '/inspecoes/rotinas', { token: tk.gestorA, body: { ...base, modelo_id: ids.modeloA, local_descricao: 'Empilhadeira E-01', periodicidade_dias: 30, inicio: somarDias(HOJE, -25) } })).body.id;
  ids.r3 = (await api('POST', '/inspecoes/rotinas', { token: tk.gestorA, body: { ...base, local_descricao: 'Pátio', periodicidade_dias: 90 } })).body.id;
  const p = await pendencias();
  assert.deepEqual(daRotina(p, ids.r1), ['atrasada'], 'semanal sem inspeção desde 10 dias atrás');
  assert.deepEqual(daRotina(p, ids.r2), ['vencendo'], 'vence em 5 dias, janela de 7');
  assert.deepEqual(daRotina(p, ids.r3), ['em_dia']);
  assert.equal(p.itens.find((i) => i.rotina_id === ids.r1).responsavel, 'tecA');
});

test('inspeção: todas as respostas, observação na não conformidade, foto, verificação, um por dia', async () => {
  const fazer = (body, token = tk.tecA) => api('POST', '/inspecoes', { token, body });
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: todos() }, tk.consultaA)).status, 403);
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: todos() }, tk.tecB)).status, 404);
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: todos().slice(0, 2) })).status, 400, 'falta item');
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: [...todos(), { item_id: 'i9', resposta: 'conforme' }] })).status, 400, 'item desconhecido');
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: todos('talvez') })).status, 400);
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: todos('conforme', { i2: { resposta: 'nao_conforme' } }) })).status, 400, 'não conforme sem observação');
  assert.equal((await fazer({ rotina_id: ids.r1, data: somarDias(HOJE, 1), respostas: todos() })).status, 400, 'futura');
  assert.equal((await fazer({ rotina_id: ids.r1, data: somarDias(HOJE, -40), respostas: todos() })).status, 400, 'muito antiga');
  const ok = await fazer({ rotina_id: ids.r1, respostas: todos('conforme', { i2: { resposta: 'nao_conforme', observacao: 'Paletes na frente da saída de emergência', foto: foto() }, i3: { resposta: 'na' } }) });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.nao_conformidades, 1);
  assert.equal(ok.body.criticas, 1);
  assert.equal(ok.body.modelo_versao, 1);
  assert.equal(ok.body.itens[1].orientacao, 'Nada encostado nas portas de emergência', 'guarda a cópia do checklist');
  assert.match(ok.body.hash_conteudo, /^[0-9a-f]{64}$/);
  ids.i1 = ok.body.id;
  assert.equal((await fazer({ rotina_id: ids.r1, respostas: todos() })).status, 409, 'uma por dia por rotina');
  const f = await api('GET', `/inspecoes/${ids.i1}/fotos/i2`, { token: tk.tecA });
  assert.equal(f.status, 200);
  assert.equal(f.headers.get('content-type'), 'image/png');
  assert.equal((await api('GET', `/inspecoes/${ids.i1}/fotos/i1`, { token: tk.tecA })).status, 404);
  const v = await api('GET', `/verificar/${ok.body.codigo_verificacao}`);
  assert.equal(v.body.tipo, 'inspecao_checklist');
  assert.equal(v.body.criticas, 1);
  assert.equal(v.body.inspetor, 'T.', 'só as iniciais');
  // Modelo na versão 2: o item novo precisa ser respondido
  assert.equal((await fazer({ rotina_id: ids.r2, respostas: todos().slice(0, 2) })).status, 400);
  assert.equal((await fazer({ rotina_id: ids.r2, respostas: todos() })).status, 201);
  // Avulsa: modelo + local, sem rotina
  assert.equal((await fazer({ filial_id: ids.A, modelo_id: ids.global, respostas: todos() })).status, 400, 'avulsa sem local');
  const av = await fazer({ filial_id: ids.A, modelo_id: ids.global, local_descricao: 'Refeitório', respostas: todos('conforme', { i3: { resposta: 'nao_conforme', observacao: 'Piso molhado sem placa' } }) });
  assert.equal(av.status, 201);
  ids.avulsa = av.body.id;
  const lista = await api('GET', `/inspecoes?filial_id=${ids.A}&com_nc=true&pagina=1`, { token: tk.tecA });
  assert.equal(lista.headers.get('x-total-count'), '2');
});

test('pendências: não conformidade sem ação até abrir a ação; anulação; como estava em', async () => {
  let p = await pendencias();
  assert.deepEqual(daRotina(p, ids.r1), ['nao_conformidade_sem_acao'], 'em dia, mas com NC crítica sem ação');
  assert.deepEqual(daRotina(p, ids.r2), ['em_dia']);
  const avulsa = p.itens.find((i) => i.inspecao_id === ids.avulsa);
  assert.equal(avulsa.situacao, 'nao_conformidade_sem_acao');
  assert.equal(avulsa.criticas, 0);
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.checklists.cor, 'vermelho');

  const acao = await api('POST', '/acoes', { token: tk.tecA, body: { filial_id: ids.A, titulo: 'Liberar a rota de fuga do almoxarifado', prazo: somarDias(HOJE, 3),
    origem_tipo: 'inspecao', origem_id: ids.i1, prioridade: 'urgente', responsavel_id: ids.tecA } });
  assert.equal(acao.status, 201);
  assert.match(acao.body.origem_descricao, /Inspeção "Inspeção geral de segurança" em Almoxarifado central/);
  assert.equal((await api('POST', '/acoes', { token: tk.tecB, body: { filial_id: ids.B, titulo: 'x', prazo: HOJE, origem_tipo: 'inspecao', origem_id: ids.i1, prioridade: 'baixa', responsavel_nome: 'Fulano' } })).status, 400, 'origem de outra filial');
  const det = (await api('GET', `/inspecoes/${ids.i1}`, { token: tk.tecA })).body;
  assert.equal(det.acoes.length, 1);
  p = await pendencias();
  assert.deepEqual(daRotina(p, ids.r1), ['em_dia']);

  // Como estava há 5 dias: a rotina semanal ainda não tinha vencido (vence em HOJE-3)
  const antes = await pendencias(`&data_base=${somarDias(HOJE, -5)}`);
  assert.deepEqual(daRotina(antes, ids.r1), ['em_dia']);
  assert.deepEqual(daRotina(antes, ids.r3), [], 'a rotina do pátio começou hoje');

  assert.equal((await api('POST', `/inspecoes/${ids.i1}/anular`, { token: tk.tecA, body: { motivo: 'Lançada na rotina errada' } })).status, 403);
  assert.equal((await api('POST', `/inspecoes/${ids.i1}/anular`, { token: tk.gestorA, body: { motivo: 'Lançada na rotina errada' } })).status, 201);
  assert.equal((await api('POST', `/inspecoes/${ids.i1}/anular`, { token: tk.gestorA, body: { motivo: 'De novo, por engano' } })).status, 409);
  p = await pendencias();
  assert.deepEqual(daRotina(p, ids.r1), ['atrasada'], 'anulada não conta');
  assert.equal((await api('GET', `/verificar/${det.codigo_verificacao}`)).body.anulada, true);
});

test('semáforo, relatório, avisos, fechamento, travas, rotina inativa e opções', async () => {
  assert.equal((await api('GET', '/relatorios/checklists?formato=pdf&todas=true', { token: tk.admin })).status, 200);
  const previa = JSON.stringify((await api('GET', '/avisos/previa', { token: tk.admin })).body);
  assert.ok(previa.includes('Inspeção geral de segurança — Almoxarifado central'), 'rotina atrasada entra nos avisos');
  const { impressoesDoMes } = require('../src/services/fechamento');
  const imp = await impressoesDoMes(amb.knex, ids.A, HOJE.slice(0, 7));
  assert.ok(imp.checklist_inspecoes.length === 3 && imp.checklist_inspecao_anulacoes.length === 1);
  await assert.rejects(amb.knex('checklist_inspecoes').where({ id: ids.avulsa }).update({ criticas: 0 }), /só aceita inclusão/);
  assert.equal((await api('PUT', `/inspecoes/rotinas/${ids.r1}`, { token: tk.gestorA, body: { ativo: false } })).status, 200);
  assert.equal((await api('POST', '/inspecoes', { token: tk.tecA, body: { rotina_id: ids.r1, respostas: todos() } })).status, 409, 'rotina inativa');
  assert.deepEqual(daRotina(await pendencias(), ids.r1), [], 'inativa sai das pendências');
  const o = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(o.checklists.respostas.na, 'Não se aplica');
  assert.equal(o.checklists.situacoes.nao_conformidade_sem_acao, 'Não conformidade sem ação');
  assert.ok(o.conformidade.modulos.checklists);
});
