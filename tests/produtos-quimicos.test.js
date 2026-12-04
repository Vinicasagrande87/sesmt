// Produtos químicos (NR-26): CAS e frases H, classificação GHS, catálogo só pela gestão, FDS versionada com anulação,
// locais por filial, consulta pública pelo QR, "como estava em", semáforo, relatório, avisos, fechamento, travas e opções.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias, somarMeses } = require('../src/utils/datas');
const P = require('../src/services/produtosQuimicos');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const pdf = () => 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% ficha de dados de seguranca\n%%EOF').toString('base64');
const pendencias = async (query = '') => (await api('GET', `/produtos-quimicos/pendencias?todas=true${query}`, { token: tk.admin })).body;
const doLocal = (p, id) => p.itens.filter((i) => i.local_id === id).map((i) => i.situacao).sort();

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
  ids.setor = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids.A, nome: 'Limpeza' } })).body.id;
});

after(async () => { if (amb) await amb.encerrar(); });

test('CAS com dígito verificador e frases H', () => {
  for (const c of ['7732-18-5', '64-17-5', '67-64-1', '1310-73-2']) assert.ok(P.casValido(c), c);
  for (const c of ['64-17-6', '6417-5', 'abc', '']) assert.ok(!P.casValido(c), c);
  for (const h of ['H225', 'H314', 'H302+H312', 'H360Fd', 'EUH066']) assert.ok(P.fraseHValida(h), h);
  for (const h of ['225', 'H22', 'P280']) assert.ok(!P.fraseHValida(h), h);
  assert.ok(P.classificacaoCompleta({ perigoso: false }));
  assert.ok(!P.classificacaoCompleta({ perigoso: true, pictogramas: ['GHS02'], palavra_advertencia: 'perigo', frases_h: [] }));
});

test('catálogo: gestão cadastra, valida a classificação, não repete', async () => {
  const alcool = { nome: 'Álcool 70%', fabricante: 'Fabricante Exemplo', estado_fisico: 'liquido', pictogramas: ['GHS02', 'GHS07'], palavra_advertencia: 'perigo',
    frases_h: ['H225', 'H319'], componentes: [{ nome: 'Etanol', cas: '64-17-5' }] };
  assert.equal((await api('POST', '/produtos-quimicos', { token: tk.tecA, body: alcool })).status, 403);
  assert.equal((await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { ...alcool, componentes: [{ nome: 'Etanol', cas: '64-17-6' }] } })).status, 400, 'CAS inválido');
  assert.equal((await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { ...alcool, pictogramas: ['GHS10'] } })).status, 400);
  assert.equal((await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { ...alcool, frases_h: ['P280'] } })).status, 400);
  const r = await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: alcool });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.classificacao_completa, true);
  ids.alcool = r.body.id;
  assert.equal((await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { ...alcool, nome: 'álcool 70%' } })).status, 409, 'mesmo nome e fabricante');
  assert.equal((await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { nome: 'Detergente neutro', perigoso: false, palavra_advertencia: 'atencao' } })).status, 400);
  ids.detergente = (await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { nome: 'Detergente neutro', perigoso: false } })).body.id;
  ids.soda = (await api('POST', '/produtos-quimicos', { token: tk.gestorA, body: { nome: 'Soda cáustica', componentes: [{ nome: 'Hidróxido de sódio', cas: '1310-73-2' }] } })).body.id;
  const lista = (await api('GET', '/produtos-quimicos?busca=soda', { token: tk.tecB })).body;
  assert.deepEqual(lista.map((p) => p.id), [ids.soda], 'catálogo do grupo: todas as filiais enxergam');
});

test('locais por filial e pendências: sem FDS e classificação incompleta', async () => {
  const local = (body, token = tk.tecA) => api('POST', '/produtos-quimicos/locais', { token, body: { filial_id: ids.A, ...body } });
  assert.equal((await local({ produto_id: ids.alcool, local_descricao: 'Almoxarifado' }, tk.tecB)).status, 404);
  assert.equal((await local({ produto_id: ids.alcool, local_descricao: 'Almoxarifado', unidade: 'barril' })).status, 400);
  const l1 = await local({ produto_id: ids.alcool, local_descricao: 'Armário de inflamáveis', setor_id: ids.setor, quantidade_maxima: 20, unidade: 'L', inicio: somarDias(HOJE, -300) });
  assert.equal(l1.status, 201, JSON.stringify(l1.body));
  assert.match(l1.body.codigo_acesso, /^[A-Z0-9]{8}$/);
  ids.l1 = l1.body.id;
  ids.codigo = l1.body.codigo_acesso;
  ids.l2 = (await local({ produto_id: ids.detergente, local_descricao: 'Copa', inicio: somarDias(HOJE, -300) })).body.id;
  ids.l3 = (await local({ produto_id: ids.soda, local_descricao: 'Estação de tratamento', inicio: somarDias(HOJE, -300) })).body.id;
  const p = await pendencias();
  assert.deepEqual(doLocal(p, ids.l1), ['sem_fds']);
  assert.deepEqual(doLocal(p, ids.l2), ['sem_fds']);
  assert.deepEqual(doLocal(p, ids.l3), ['classificacao_incompleta', 'sem_fds']);
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.produtos_quimicos.cor, 'vermelho', 'produto perigoso sem FDS');
});

test('FDS: a revisão mais recente vale; anulação volta à anterior; revisão antiga e chegando a 5 anos', async () => {
  const fds = (id, body, token = tk.tecA) => api('POST', `/produtos-quimicos/${id}/fds`, { token, body: { arquivo: pdf(), ...body } });
  assert.equal((await fds(ids.alcool, { data_revisao: somarDias(HOJE, 1) })).status, 400);
  assert.equal((await fds(ids.alcool, { data_revisao: HOJE, arquivo: undefined })).status, 400);
  assert.equal((await fds(ids.alcool, { data_revisao: somarDias(HOJE, -100), revisao: '3' })).status, 201);
  const nova = await fds(ids.alcool, { data_revisao: somarDias(HOJE, -5), revisao: '4' });
  const rev4 = nova.body.fds.find((d) => d.revisao === '4').id;
  assert.equal(nova.body.fds_vigente_id, rev4);
  assert.equal((await api('POST', `/produto-fds/${rev4}/anular`, { token: tk.tecA, body: { motivo: 'FDS de outro produto' } })).status, 403);
  assert.equal((await api('POST', `/produto-fds/${rev4}/anular`, { token: tk.gestorA, body: { motivo: 'FDS de outro produto' } })).status, 201);
  const det = (await api('GET', `/produtos-quimicos/${ids.alcool}`, { token: tk.tecA })).body;
  assert.equal(det.fds.find((d) => d.id === det.fds_vigente_id).revisao, '3');
  assert.equal(det.locais.length, 1);
  await fds(ids.detergente, { data_revisao: somarDias(somarMeses(HOJE, -60), 10) });
  await fds(ids.soda, { data_revisao: somarMeses(HOJE, -72) });
  await api('PUT', `/produtos-quimicos/${ids.soda}`, { token: tk.gestorA, body: { pictogramas: ['GHS05'], palavra_advertencia: 'perigo', frases_h: ['H290', 'H314'] } });
  const p = await pendencias();
  assert.deepEqual(doLocal(p, ids.l1), ['em_dia']);
  assert.deepEqual(doLocal(p, ids.l2), ['fds_revisao_chegando']);
  assert.deepEqual(doLocal(p, ids.l3), ['fds_revisao_antiga']);
  // Como estava há 200 dias: a FDS do álcool é de 100 dias atrás
  assert.deepEqual(doLocal(await pendencias(`&data_base=${somarDias(HOJE, -200)}`), ids.l1), ['sem_fds']);
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.produtos_quimicos.cor, 'amarelo');
});

test('QR do local: classificação e FDS sem login; local encerrado sai', async () => {
  const r = await api('GET', `/fds/${ids.codigo.toLowerCase()}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.produto, 'Álcool 70%');
  assert.deepEqual(r.body.pictogramas.map((g) => g.nome), ['Inflamável', 'Irritante / nocivo']);
  assert.equal(r.body.palavra_advertencia, 'Perigo');
  assert.equal(r.body.fds.revisao, '3');
  const arq = await api('GET', `/fds/${ids.codigo}/pdf`);
  assert.equal(arq.headers.get('content-type'), 'application/pdf');
  assert.equal((await api('GET', '/fds/ZZZZZZZZ')).status, 404);
  assert.equal((await api('PUT', `/produtos-quimicos/locais/${ids.l1}`, { token: tk.tecB, body: { encerrar: true } })).status, 404);
  const tmp = await api('POST', '/produtos-quimicos/locais', { token: tk.tecA, body: { filial_id: ids.A, produto_id: ids.alcool, local_descricao: 'Depósito temporário' } });
  assert.equal((await api('PUT', `/produtos-quimicos/locais/${tmp.body.id}`, { token: tk.tecA, body: { encerrar: true } })).status, 200);
  assert.equal((await api('GET', `/fds/${tmp.body.codigo_acesso}`)).status, 404);
  assert.deepEqual(doLocal(await pendencias(), tmp.body.id), [], 'encerrado sai das pendências');
});

test('relatório, avisos, fechamento, travas e opções', async () => {
  assert.equal((await api('GET', '/relatorios/produtos_quimicos?formato=pdf&todas=true', { token: tk.admin })).status, 200);
  const previa = JSON.stringify((await api('GET', '/avisos/previa', { token: tk.admin })).body);
  assert.ok(previa.includes('Detergente neutro'), 'FDS chegando a 5 anos entra nos avisos');
  const { impressoesDoMes } = require('../src/services/fechamento');
  const imp = await impressoesDoMes(amb.knex, ids.A, HOJE.slice(0, 7));
  assert.ok(imp.produto_fds.length === 4 && imp.produto_fds_anulacoes.length === 1);
  assert.equal((await impressoesDoMes(amb.knex, ids.B, HOJE.slice(0, 7))).produto_fds.length, 0, 'a filial B não usa os produtos');
  await assert.rejects(amb.knex('produto_fds').where({ produto_id: ids.soda }).update({ data_revisao: HOJE }), /só aceita inclusão/);
  const o = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(o.produtos_quimicos.pictogramas.GHS05, 'Corrosivo');
  assert.equal(o.produtos_quimicos.situacoes.sem_fds, 'Sem FDS');
});
