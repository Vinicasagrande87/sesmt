// Preparação da API para o front (React): prefixo /api, paginação opcional com X-Total-Count,
// listas fixas dos formulários (/opcoes), cabeçalhos expostos no CORS e a lista de rotas (docs/API.md) em dia.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');

const ORIGEM_DO_FRONT = 'http://localhost:5173';
process.env.CORS_ORIGINS = ORIGEM_DO_FRONT; // antes de carregar o app
const { iniciarAmbiente } = require('./ambiente');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  const filial = async (nome, cnpj) => (await api('POST', '/filiais', { token: tk.admin, body: { nome, cnpj, uf: 'RS', cidade: 'Guaíba', bairro: 'Centro' } })).body.id;
  ids.A = await filial('Campus Exemplo', '11222333000181');
  ids.B = await filial('Colégio Exemplo', '11444777000161');
  const setor = async (f) => (await api('POST', '/setores', { token: tk.admin, body: { filial_id: f, nome: 'Manutenção' } })).body.id;
  ids.setorA = await setor(ids.A);
  ids.setorB = await setor(ids.B);
  ids.funcao = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Auxiliar' } })).body.id;
  await api('POST', '/usuarios', { token: tk.admin, body: { nome: 'Técnico A', email: 'teca@exemplo.com', senha: 'senha1234', perfil: 'tecnico', filiais: [ids.A] } });
  tk.tecA = await amb.login('teca@exemplo.com', 'senha1234');

  const pessoas = [['Ana', ids.A, ids.setorA, '52998224725'], ['Bruno', ids.A, ids.setorA, '12345678909'], ['Caio', ids.A, ids.setorA, '11144477735'],
    ['Dora', ids.A, ids.setorA, '39053344705'], ['Eva', ids.A, ids.setorA, '15350946056'], ['Fred', ids.B, ids.setorB, '86288366757']];
  for (const [i, [nome, f, s, cpf]] of pessoas.entries()) {
    const r = await api('POST', '/funcionarios', { token: tk.admin, body: { matricula: String(7000 + i), nome, cpf, data_nascimento: '1990-01-01',
      data_admissao: '2022-01-10', filial_id: f, setor_id: s, funcao_id: ids.funcao } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
  }
});

after(async () => { if (amb) await amb.encerrar(); });

test('prefixo /api: as mesmas rotas, com e sem o prefixo', async () => {
  assert.deepEqual((await api('GET', '/api/ping')).body, { message: 'pong' });
  const login = await api('POST', '/api/auth/login', { body: { email: 'admin@exemplo.com', senha: 'senha-admin' } });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);

  const me = await api('GET', '/api/auth/me', { token: login.body.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.perfil, 'admin');
  assert.equal(me.body.filiais.length, 2);

  const comQuery = await api('GET', `/api/funcionarios?filial_id=${ids.B}`, { token: tk.admin });
  assert.deepEqual(comQuery.body.map((f) => f.nome), ['Fred']);
  assert.equal((await api('GET', '/api/funcionarios')).status, 401, 'o prefixo não pula o login');
  assert.notEqual((await api('GET', '/apiping')).status, 200, 'só /api/ é prefixo');
  assert.equal((await api('GET', '/funcionarios', { token: tk.admin })).body.length, 6, 'sem o prefixo continua valendo');
});

test('paginação opcional: X-Total-Count, páginas e limite', async () => {
  const p1 = await api('GET', '/api/funcionarios?pagina=1&por_pagina=2', { token: tk.admin });
  assert.equal(p1.status, 200);
  assert.deepEqual(p1.body.map((f) => f.nome), ['Ana', 'Bruno']);
  assert.equal(p1.headers.get('x-total-count'), '6');
  assert.equal(p1.headers.get('x-pagina'), '1');
  assert.equal(p1.headers.get('x-por-pagina'), '2');

  const p3 = await api('GET', '/api/funcionarios?pagina=3&por_pagina=2', { token: tk.admin });
  assert.deepEqual(p3.body.map((f) => f.nome), ['Eva', 'Fred']);
  const alem = await api('GET', '/api/funcionarios?pagina=9&por_pagina=2', { token: tk.admin });
  assert.deepEqual(alem.body, []);
  assert.equal(alem.headers.get('x-total-count'), '6');

  // O total respeita os filtros e as filiais do usuário
  const filtrado = await api('GET', '/api/funcionarios?pagina=1&busca=a', { token: tk.tecA });
  assert.equal(filtrado.headers.get('x-total-count'), String(filtrado.body.length));
  assert.ok(filtrado.body.every((f) => f.filial_id === ids.A));
  const doTecnico = await api('GET', '/api/funcionarios?pagina=1', { token: tk.tecA });
  assert.equal(doTecnico.headers.get('x-total-count'), '5', 'o técnico não conta os funcionários da outra filial');

  // Valores estranhos caem no padrão (página 1, 50 por página, no máximo 500)
  const estranho = await api('GET', '/api/funcionarios?pagina=abc&por_pagina=99999', { token: tk.admin });
  assert.equal(estranho.headers.get('x-pagina'), '1');
  assert.equal(estranho.headers.get('x-por-pagina'), '500');

  // Sem ?pagina= a resposta é a de sempre, sem os cabeçalhos
  const semPagina = await api('GET', '/api/funcionarios', { token: tk.admin });
  assert.equal(semPagina.body.length, 6);
  assert.equal(semPagina.headers.get('x-total-count'), null);
});

test('paginação nas outras listas e o limite antigo sem paginação', async () => {
  const auditoria = await api('GET', '/api/auditoria?limite=3', { token: tk.admin });
  assert.equal(auditoria.body.length, 3, 'sem ?pagina= o ?limite antigo continua valendo');
  const pagina = await api('GET', '/api/auditoria?pagina=2&por_pagina=4', { token: tk.admin });
  assert.equal(pagina.body.length, 4);
  assert.ok(Number(pagina.headers.get('x-total-count')) > 8);
  const primeira = await api('GET', '/api/auditoria?pagina=1&por_pagina=4', { token: tk.admin });
  assert.ok(primeira.body[3].id > pagina.body[0].id, 'a página 2 continua de onde a 1 parou');

  for (const rota of ['/entregas', '/estoque/movimentacoes', '/ocorrencias', '/acoes', '/permissoes-trabalho', '/dds', '/relatorios-emitidos']) {
    const r = await api('GET', `/api${rota}?pagina=1&por_pagina=10`, { token: tk.admin });
    assert.equal(r.status, 200, `${rota}: ${JSON.stringify(r.body)}`);
    assert.ok(Array.isArray(r.body), rota);
    assert.equal(r.headers.get('x-total-count'), String(r.body.length), rota);
  }
});

test('/opcoes: listas dos formulários com rótulos, só com login', async () => {
  assert.equal((await api('GET', '/api/opcoes')).status, 401);
  const r = await api('GET', '/api/opcoes', { token: tk.tecA });
  assert.equal(r.status, 200);
  const o = r.body;
  assert.equal(o.perfis.saude, 'Saúde ocupacional');
  assert.equal(o.ufs.length, 27);
  assert.deepEqual(Object.keys(o.funcionarios.status), ['Ativo', 'Afastado', 'Desligado']);
  assert.equal(o.entregas.motivos.troca_periodica, 'Troca periódica');
  assert.equal(o.asos.resultados.apto_restricao, 'Apto com restrição');
  assert.equal(o.asos.situacoes.demissional_pendente, 'Demissional pendente');
  assert.equal(o.ocorrencias.tipos.acidente_trajeto, 'Acidente de trajeto');
  assert.equal(o.permissoes_trabalho.tipos.altura, 'Trabalho em altura');
  assert.equal(o.permissoes_trabalho.validade_max_horas, 12);
  assert.equal(o.ppci.equipamentos.extintor, 'Extintor');
  assert.equal(o.dds.frequencias.semanal, 'Semanal');
  assert.equal(o.relatorios.asos, 'ASOs (NR-7)');
  assert.equal(o.conformidade.cores.vermelho, 'Vermelho');
  // Toda situação usada pelos módulos tem um rótulo em português
  for (const grupo of [o.asos.situacoes]) for (const [codigo, rotulo] of Object.entries(grupo)) assert.notEqual(rotulo, codigo, codigo);
});

test('CORS: o front de desenvolvimento lê os cabeçalhos de paginação e de download', async () => {
  const r = await fetch(`${amb.base}/api/funcionarios?pagina=1`, { headers: { Origin: ORIGEM_DO_FRONT, Authorization: `Bearer ${tk.admin}` } });
  assert.equal(r.headers.get('access-control-allow-origin'), ORIGEM_DO_FRONT);
  const expostos = r.headers.get('access-control-expose-headers').split(',');
  for (const h of ['X-Total-Count', 'Content-Disposition', 'Retry-After']) assert.ok(expostos.includes(h), h);
  const outro = await fetch(`${amb.base}/api/ping`, { headers: { Origin: 'https://site-qualquer.exemplo' } });
  assert.equal(outro.headers.get('access-control-allow-origin'), null);
});

test('docs/API.md está em dia com as rotas', () => {
  const saida = execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'listar-rotas.js'), '--checar'], { encoding: 'utf8' });
  assert.match(saida, /em dia/);
});

test('/relatorios/:tipo/dados: o conteúdo do relatório em JSON para as telas, sem registrar emissão', async () => {
  const antes = (await amb.knex('relatorios_emitidos').count('* as n').first()).n;
  const r = await api('GET', `/api/relatorios/treinamentos/dados?filial_id=${ids.A}&todas=true`, { token: tk.tecA });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.tipo, 'treinamentos');
  assert.ok(r.body.colunas.length > 0 && r.body.colunas.every((c) => c.titulo && c.tipo));
  assert.ok(r.body.linhas.every((l) => l.celulas.length === r.body.colunas.length && ['verde', 'amarelo', 'vermelho'].includes(l.cor)));
  assert.equal((await amb.knex('relatorios_emitidos').count('* as n').first()).n, antes, 'consulta na tela não vira relatório emitido');
  assert.equal((await api('GET', `/api/relatorios/treinamentos/dados?filial_id=${ids.B}`, { token: tk.tecA })).status, 404, 'filial de fora');
  assert.equal((await api('GET', '/api/relatorios/xyz/dados', { token: tk.tecA })).status, 404);
  const c = await api('GET', '/api/relatorios/conformidade/dados', { token: tk.admin });
  assert.ok(c.body.linhas.length > 0);
});
