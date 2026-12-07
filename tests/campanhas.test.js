// Campanhas da página inicial: quem publica, para quem aparece, período de exibição e imagem.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias } = require('../src/utils/datas');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
// PNG 1x1
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  const filial = async (nome, cnpj) => (await api('POST', '/filiais', { token: tk.admin, body: { nome, cnpj, uf: 'RS', cidade: 'Guaíba', bairro: 'Centro' } })).body.id;
  ids.A = await filial('Campus Exemplo', '11222333000181');
  ids.B = await filial('Colégio Exemplo', '11444777000161');
  for (const [nome, perfil, filiais] of [['gestorA', 'gestor', [ids.A]], ['tecA', 'tecnico', [ids.A]], ['tecB', 'tecnico', [ids.B]]]) {
    await api('POST', '/usuarios', { token: tk.admin, body: { nome: `Usuário ${nome}`, email: `${nome}@exemplo.com`, senha: 'senha1234', perfil, filiais } });
    tk[nome] = await amb.login(`${nome}@exemplo.com`, 'senha1234');
  }
});

after(async () => { if (amb) await amb.encerrar(); });

const nova = (token, body) => api('POST', '/campanhas', { token, body });
const vigentes = async (token, q = '') => (await api('GET', `/campanhas/vigentes${q}`, { token })).body.map((c) => c.titulo).sort();

test('quem publica', async () => {
  assert.equal((await nova(tk.tecA, { titulo: 'X', filial_id: ids.A })).status, 403, 'técnico não publica');
  assert.equal((await nova(tk.gestorA, { titulo: 'Geral' })).status, 403, 'geral é só do admin');
  assert.equal((await nova(tk.gestorA, { titulo: 'X', filial_id: ids.B })).status, 403, 'filial de outro');
  assert.equal((await nova(tk.gestorA, { filial_id: ids.A })).status, 400, 'sem título');
  assert.equal((await nova(tk.gestorA, { titulo: 'X', filial_id: ids.A, link: 'javascript:alert(1)' })).status, 400, 'link inválido');
  assert.equal((await nova(tk.gestorA, { titulo: 'X', filial_id: ids.A, inicio: HOJE, fim: somarDias(HOJE, -1) })).status, 400, 'fim antes do início');

  const sipat = await nova(tk.gestorA, { titulo: 'SIPAT 2026', texto: 'Semana interna de prevenção', filial_id: ids.A, imagem: PNG, link: 'https://exemplo.com/sipat' });
  assert.equal(sipat.status, 201);
  ids.sipat = sipat.body.id;
  ids.imagemA = sipat.body.imagem_id;
  const geral = await nova(tk.admin, { titulo: 'Vacinação', imagem: PNG });
  assert.equal(geral.status, 201);
  ids.imagemGeral = geral.body.imagem_id;
  assert.equal((await nova(tk.admin, { titulo: 'Futura', inicio: somarDias(HOJE, 5) })).status, 201);
  assert.equal((await nova(tk.admin, { titulo: 'Encerrada', inicio: somarDias(HOJE, -10), fim: somarDias(HOJE, -1) })).status, 201);
});

test('para quem aparece', async () => {
  assert.deepEqual(await vigentes(tk.tecA), ['SIPAT 2026', 'Vacinação']);
  assert.deepEqual(await vigentes(tk.tecB), ['Vacinação'], 'a da outra filial não aparece');
  assert.deepEqual(await vigentes(tk.admin, `?filial_id=${ids.B}`), ['Vacinação']);
  assert.deepEqual(await vigentes(tk.admin), ['SIPAT 2026', 'Vacinação']);

  // imagem: a geral todos veem; a da filial só quem é dela
  assert.equal((await api('GET', `/arquivos/${ids.imagemGeral}`, { token: tk.tecB })).status, 200);
  assert.equal((await api('GET', `/arquivos/${ids.imagemA}`, { token: tk.tecA })).status, 200);
  assert.equal((await api('GET', `/arquivos/${ids.imagemA}`, { token: tk.tecB })).status, 404);

  assert.equal((await api('GET', '/campanhas', { token: tk.tecA })).status, 403, 'lista completa é da gestão');
  assert.equal((await api('GET', '/campanhas', { token: tk.admin })).body.length, 4);
});

test('alterar e desativar', async () => {
  const put = (token, id, body) => api('PUT', `/campanhas/${id}`, { token, body });
  assert.equal((await put(tk.tecB, ids.sipat, { ativa: false })).status, 403);
  assert.equal((await put(tk.gestorA, ids.sipat, { fim: somarDias(HOJE, -30) })).status, 400, 'fim antes do início');
  assert.equal((await put(tk.gestorA, ids.sipat, { titulo: 'SIPAT 2026 — inscrições abertas', remover_imagem: true })).status, 200);
  assert.deepEqual(await vigentes(tk.tecA), ['SIPAT 2026 — inscrições abertas', 'Vacinação']);
  assert.equal((await put(tk.gestorA, ids.sipat, { ativa: false })).status, 200);
  assert.deepEqual(await vigentes(tk.tecA), ['Vacinação']);
  const aud = await amb.knex('auditoria').where({ tabela: 'campanhas' }).count('* as n').first();
  assert.ok(Number(aud.n) >= 6);
});

test('foto do usuário', async () => {
  assert.equal((await api('PUT', '/auth/foto', { token: tk.tecA, body: {} })).status, 400);
  assert.equal((await api('PUT', '/auth/foto', { token: tk.tecA, body: { imagem: 'data:application/pdf;base64,JVBERi0xLjQK' } })).status, 400, 'só imagem');
  const r = await api('PUT', '/auth/foto', { token: tk.tecA, body: { imagem: PNG } });
  assert.equal(r.status, 200);
  const me = (await api('GET', '/auth/me', { token: tk.tecA })).body;
  assert.equal(me.foto_id, r.body.foto_id);
  assert.equal((await api('GET', `/arquivos/${me.foto_id}`, { token: tk.tecA })).status, 200, 'a própria');
  assert.equal((await api('GET', `/arquivos/${me.foto_id}`, { token: tk.gestorA })).status, 404, 'de outro usuário não');
  assert.equal((await api('DELETE', '/auth/foto', { token: tk.tecA })).status, 200);
  assert.equal((await api('GET', '/auth/me', { token: tk.tecA })).body.foto_id, null);
});

test('favoritos da barra lateral', async () => {
  assert.deepEqual((await api('GET', '/auth/me', { token: tk.tecA })).body.favoritos, ['epi'], 'começa com EPI');
  assert.equal((await api('PUT', '/auth/favoritos', { token: tk.tecA, body: { favoritos: 'epi' } })).status, 400);
  assert.equal((await api('PUT', '/auth/favoritos', { token: tk.tecA, body: { favoritos: ['<script>'] } })).status, 400);
  const r = await api('PUT', '/auth/favoritos', { token: tk.tecA, body: { favoritos: ['asos', 'epi', 'asos'] } });
  assert.deepEqual(r.body.favoritos, ['asos', 'epi'], 'sem repetidos, na ordem');
  assert.deepEqual((await api('GET', '/auth/me', { token: tk.tecA })).body.favoritos, ['asos', 'epi']);
  assert.deepEqual((await api('GET', '/auth/me', { token: tk.tecB })).body.favoritos, ['epi'], 'cada um tem os seus');
});
