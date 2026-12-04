// SESMT (NR-4): Anexo II, terceirizados no dimensionamento, metade de ME/EPP, modalidade por UF, serviço regionalizado,
// carga horária, coordenador, registro no gov.br, "como estava em", semáforo, relatório e permissões.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias } = require('../src/utils/datas');
const S = require('../src/services/sesmt');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const INICIO = somarDias(HOJE, -30);
let seq = 0;

async function empregados(filialId, setorId, n) {
  const linhas = [];
  for (let i = 0; i < n; i++) {
    seq++;
    linhas.push({ matricula: `M${seq}`, nome: `Pessoa ${String(seq).padStart(4, '0')}`, cpf: String(90000000000 + seq), data_nascimento: '1990-01-01',
      data_admissao: '2022-01-10', filial_id: filialId, setor_id: setorId, funcao_id: ids.funcao, status: 'Ativo', qr_token: crypto.randomUUID() });
  }
  const criados = await amb.knex('funcionarios').insert(linhas).returning(['id', 'filial_id', 'setor_id', 'funcao_id']);
  await amb.knex('funcionario_lotacoes').insert(criados.map((f) => ({ funcionario_id: f.id, filial_id: f.filial_id, setor_id: f.setor_id, funcao_id: f.funcao_id, inicio: '2022-01-10' })));
}

async function terceirizados(filialId, n, extra) {
  const empresa = ids.empresa || (ids.empresa = (await api('POST', '/terceiros/empresas', { token: tk.admin, body: { cnpj: '11444777000161', razao_social: 'Limpeza Exemplo Ltda' } })).body.id);
  const c = await api('POST', '/terceiros/contratos', { token: tk.admin, body: { empresa_id: empresa, filial_id: filialId, objeto: 'Serviço contínuo', inicio: '2025-01-01', ...extra } });
  assert.equal(c.status, 201, JSON.stringify(c.body));
  for (let i = 0; i < n; i++) {
    seq++;
    const t = await api('POST', '/terceiros/trabalhadores', { token: tk.admin, body: { empresa_id: empresa, nome: `Terceiro ${seq}`, cpf: cpfValido(seq) } });
    assert.equal(t.status, 201, JSON.stringify(t.body));
    const a = await api('POST', `/terceiros/contratos/${c.body.id}/alocacoes`, { token: tk.admin, body: { trabalhador_id: t.body.id, inicio: '2025-01-01' } });
    assert.equal(a.status, 201, JSON.stringify(a.body));
  }
  return c.body.id;
}

// CPF com dígitos verificadores corretos, a partir de um número
function cpfValido(n) {
  const base = String(100000000 + n).slice(-9);
  const dv = (s) => { let soma = 0; for (let i = 0; i < s.length; i++) soma += Number(s[i]) * (s.length + 1 - i); const r = (soma * 10) % 11; return r === 10 ? 0 : r; };
  const d1 = dv(base);
  return base + d1 + dv(base + d1);
}

const pendencias = async (token = tk.admin, query = '') => (await api('GET', `/sesmt/pendencias?todas=true${query}`, { token })).body;
const situacoesDa = (p, filialId) => p.itens.filter((i) => i.filial_id === filialId).map((i) => i.situacao).sort();

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  const filial = async (nome, cnpj, uf, grau, porte) => (await api('POST', '/filiais', { token: tk.admin, body: { nome, cnpj, uf, cidade: 'Exemplo', bairro: 'Centro', grau_risco: grau, porte } })).body.id;
  ids.A = await filial('Unidade A', '11222333000181', 'RS', 3, 'demais');
  ids.B = await filial('Unidade B', '11222333000262', 'RS', 2, 'epp');
  ids.C = await filial('Unidade C', '11222333000343', 'SC', 1);
  ids.funcao = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Auxiliar' } })).body.id;
  for (const f of ['A', 'B', 'C']) ids[`setor${f}`] = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids[f], nome: 'Geral' } })).body.id;
  await empregados(ids.A, ids.setorA, 120);
  await empregados(ids.B, ids.setorB, 30);
  await empregados(ids.C, ids.setorC, 40);
  ids.contratoB = await terceirizados(ids.B, 5);
  await terceirizados(ids.A, 3, { trabalho_eventual: true }); // eventual: não conta (4.5.2.1)
  await api('POST', '/usuarios', { token: tk.admin, body: { nome: 'Técnico B', email: 'tecb@exemplo.com', senha: 'senha1234', perfil: 'tecnico', filiais: [ids.B] } });
  tk.tecB = await amb.login('tecb@exemplo.com', 'senha1234');
});

after(async () => { if (amb) await amb.encerrar(); });

test('Anexo II: faixas, tempo parcial, substituição por enfermeiro e grupos acima de 5.000', () => {
  const resumo = (g, n) => Object.fromEntries(Object.entries(S.dimensionar(g, n).exigido).filter(([, e]) => e.integral || e.parcial).map(([f, e]) => [f, `${e.integral}/${e.parcial}`]));
  assert.deepEqual(resumo(4, 49), {}, 'abaixo de 50 ninguém se enquadra');
  assert.deepEqual(resumo(4, 50), { tecnico_seguranca: '1/0' });
  assert.deepEqual(resumo(1, 500), {}, 'grau 1 só a partir de 501');
  assert.deepEqual(resumo(1, 501), { tecnico_seguranca: '1/0' });
  assert.deepEqual(resumo(3, 101), { tecnico_seguranca: '1/0' });
  assert.deepEqual(resumo(2, 1500), { tecnico_seguranca: '1/0', engenheiro_seguranca: '0/1', aux_tec_enfermagem: '1/0', medico: '0/1' });
  assert.equal(S.dimensionar(2, 1500).exigido.aux_tec_enfermagem.substituivel, true);
  assert.deepEqual(resumo(4, 3600), { tecnico_seguranca: '10/0', engenheiro_seguranca: '3/0', aux_tec_enfermagem: '1/0', enfermeiro: '1/0', medico: '3/0' });
  // Acima de 5.000: faixa 3.501–5.000 + um grupo a cada 4.000 (ou fração acima de 2.000)
  assert.equal(S.gruposAcima(7000), 0);
  assert.equal(S.gruposAcima(7001), 1);
  assert.equal(S.gruposAcima(13000), 2);
  assert.deepEqual(resumo(3, 9000), { tecnico_seguranca: '11/0', engenheiro_seguranca: '3/0', aux_tec_enfermagem: '2/0', enfermeiro: '1/0', medico: '3/0' });
  assert.deepEqual(resumo(1, 9001), { tecnico_seguranca: '3/0', engenheiro_seguranca: '1/1', aux_tec_enfermagem: '2/0', enfermeiro: '0/1', medico: '1/1' });
  assert.equal(S.dimensionar(null, 300).enquadra, null, 'sem grau de risco não dá para dimensionar');

  // Carga horária: integral do médico dividido entre dois de 15 h (4.3.7.1); auxiliar *** trocado por enfermeiro parcial
  const exigido = S.dimensionar(2, 1500).exigido;
  const equipe = [{ funcao: 'tecnico_seguranca', horas_semanais: 44 }, { funcao: 'engenheiro_seguranca', horas_semanais: 15 },
    { funcao: 'medico', horas_semanais: 15 }, { funcao: 'enfermeiro', horas_semanais: 15 }];
  const r = S.conferirEquipe(exigido, equipe);
  assert.deepEqual(r.faltas, []);
  assert.equal(r.cobertura.aux_tec_enfermagem.substituido_por_enfermeiro, true);
  const integral = S.conferirEquipe(S.dimensionar(3, 1500).exigido, [{ funcao: 'tecnico_seguranca', horas_semanais: 44 }, { funcao: 'tecnico_seguranca', horas_semanais: 44 },
    { funcao: 'tecnico_seguranca', horas_semanais: 44 }, { funcao: 'tecnico_seguranca', horas_semanais: 44 }, { funcao: 'engenheiro_seguranca', horas_semanais: 15 },
    { funcao: 'engenheiro_seguranca', horas_semanais: 15 }, { funcao: 'medico', horas_semanais: 20 }, { funcao: 'aux_tec_enfermagem', horas_semanais: 44 }]);
  assert.deepEqual(integral.faltas, ['Médico do trabalho: 1 em tempo integral (30 h por semana; há 20 h)']);
});

test('dimensionamento por UF: terceirizados contam, eventual não, e a UF define a modalidade', async () => {
  const r = await api('GET', '/sesmt/dimensionamento', { token: tk.admin });
  assert.equal(r.status, 200);
  const rs = r.body.find((u) => u.uf === 'RS');
  const a = rs.filiais.find((f) => f.filial_id === ids.A);
  const b = rs.filiais.find((f) => f.filial_id === ids.B);
  assert.equal(a.trabalhadores, 120, 'os 3 terceirizados eventuais não entram');
  assert.equal(b.empregados, 30);
  assert.equal(b.terceirizados, 5);
  assert.equal(a.enquadra, true);
  assert.equal(b.enquadra, false);
  assert.equal(rs.modalidade_exigida, 'regionalizado', 'A se enquadra e B não: o SESMT de A atende B (4.4.3)');
  assert.equal(rs.trabalhadores_somados, 138, '120 + metade de 35 (EPP grau 2), arredondado para cima');
  assert.equal(r.body.find((u) => u.uf === 'SC').modalidade_exigida, 'nenhuma');

  const p = await pendencias();
  assert.deepEqual(situacoesDa(p, ids.A), ['sem_sesmt']);
  assert.deepEqual(situacoesDa(p, ids.B), ['filial_nao_atendida']);
  assert.deepEqual(situacoesDa(p, ids.C), ['nao_obrigado']);

  // Contrato atendido pelo SESMT da contratada sai da conta (4.5.2.2)
  assert.equal((await api('PUT', `/terceiros/contratos/${ids.contratoB}`, { token: tk.admin, body: { atendido_sesmt_contratada: true } })).status, 200);
  const sem = (await api('GET', '/sesmt/dimensionamento?uf=RS', { token: tk.admin })).body[0];
  assert.equal(sem.filiais.find((f) => f.filial_id === ids.B).terceirizados, 0);
  await api('PUT', `/terceiros/contratos/${ids.contratoB}`, { token: tk.admin, body: { atendido_sesmt_contratada: false } });
});

test('serviço regionalizado: UF, modalidade, carga horária, coordenador e registro no gov.br', async () => {
  const individual = await api('POST', '/sesmt/servicos', { token: tk.admin, body: { nome: 'SESMT A', modalidade: 'individual', filial_sede_id: ids.A, inicio: INICIO, filiais_atendidas: [ids.B] } });
  assert.equal(individual.status, 400);
  const outraUf = await api('POST', '/sesmt/servicos', { token: tk.admin, body: { nome: 'SESMT RS', modalidade: 'regionalizado', filial_sede_id: ids.A, inicio: INICIO, filiais_atendidas: [ids.B, ids.C] } });
  assert.equal(outraUf.status, 409);
  assert.match(outraUf.body.error, /mesma UF/);
  assert.equal((await api('GET', '/sesmt/servicos', { token: tk.admin })).body.length, 0, 'a recusa não deixa nada gravado');

  const s = await api('POST', '/sesmt/servicos', { token: tk.admin, body: { nome: 'SESMT RS', modalidade: 'regionalizado', filial_sede_id: ids.A, inicio: INICIO, filiais_atendidas: [ids.B] } });
  assert.equal(s.status, 201, JSON.stringify(s.body));
  ids.servico = s.body.id;
  assert.equal(s.body.uf, 'RS');
  assert.equal(s.body.dimensionamento.trabalhadores, 138);
  assert.equal(s.body.dimensionamento.grau_risco, 3, 'o maior grau de risco entre as filiais atendidas');
  assert.deepEqual(s.body.dimensionamento.faltas, ['Técnico de segurança do trabalho: falta(m) 1 com 44 h por semana']);
  assert.equal((await api('POST', `/sesmt/servicos/${ids.servico}/filiais`, { token: tk.admin, body: { filial_id: ids.B, inicio: INICIO } })).status, 409, 'B já é atendida');

  let p = await pendencias();
  assert.deepEqual(situacoesDa(p, ids.A), ['equipe_incompleta', 'registro_gov_pendente']);
  assert.deepEqual(situacoesDa(p, ids.B), ['em_dia'], 'B está atendida; as faltas do serviço aparecem na sede');

  const meio = await api('POST', `/sesmt/servicos/${ids.servico}/profissionais`, { token: tk.admin, body: { nome: 'Técnico Exemplo', funcao: 'tecnico_seguranca', horas_semanais: 30, inicio: INICIO } });
  assert.equal(meio.status, 400);
  assert.match(meio.body.error, /44 h/);
  const tec = await api('POST', `/sesmt/servicos/${ids.servico}/profissionais`, { token: tk.admin, body: { nome: 'Técnico Exemplo', funcao: 'tecnico_seguranca', horas_semanais: 44, inicio: INICIO } });
  assert.equal(tec.status, 201);
  assert.deepEqual(tec.body.dimensionamento.faltas, []);
  ids.tecnico = tec.body.profissionais[0].id;
  p = await pendencias();
  assert.deepEqual(situacoesDa(p, ids.A), ['profissional_sem_registro', 'registro_gov_pendente', 'sem_coordenador']);

  assert.equal((await api('PUT', `/sesmt-profissionais/${ids.tecnico}`, { token: tk.admin, body: { cpf: '529.982.247-25', registro_numero: 'RS-000123', coordenador: true } })).status, 200);
  assert.equal((await api('POST', `/sesmt/servicos/${ids.servico}/registro`, { token: tk.admin, body: { registro_gov_em: somarDias(HOJE, 1) } })).status, 400, 'registro no futuro');
  const reg = await api('POST', `/sesmt/servicos/${ids.servico}/registro`, { token: tk.admin, body: { registro_gov_em: INICIO, protocolo: 'PROTO-1' } });
  assert.equal(reg.status, 200);
  p = await pendencias();
  assert.deepEqual(situacoesDa(p, ids.A), ['em_dia']);
  assert.deepEqual(situacoesDa(p, ids.B), ['em_dia']);

  // Mudou a equipe depois do registro: precisa atualizar o gov.br (4.6.1.1)
  const med = await api('POST', `/sesmt/servicos/${ids.servico}/profissionais`, { token: tk.admin, body: { nome: 'Médica Exemplo', funcao: 'medico', horas_semanais: 15, inicio: somarDias(HOJE, -5), cpf: '12345678909', registro_numero: 'CRM 1' } });
  assert.equal(med.status, 201);
  assert.deepEqual(situacoesDa(await pendencias(), ids.A), ['registro_gov_pendente']);
  await api('POST', `/sesmt/servicos/${ids.servico}/registro`, { token: tk.admin, body: { registro_gov_em: HOJE } });
  assert.deepEqual(situacoesDa(await pendencias(), ids.A), ['em_dia']);
});

test('grau de risco maior aumenta a equipe exigida; saída do profissional e fim do atendimento', async () => {
  assert.equal((await api('PUT', `/filiais/${ids.A}`, { token: tk.admin, body: { grau_risco: 4 } })).status, 200);
  const s = (await api('GET', `/sesmt/servicos/${ids.servico}`, { token: tk.admin })).body;
  assert.equal(s.dimensionamento.grau_risco, 4);
  assert.deepEqual(s.dimensionamento.faltas, [
    'Técnico de segurança do trabalho: falta(m) 1 com 44 h por semana',
    'Engenheiro de segurança do trabalho: 1 em tempo parcial (15 h por semana; há 0 h)'
  ]);
  assert.ok(situacoesDa(await pendencias(), ids.A).includes('equipe_incompleta'));
  await api('PUT', `/filiais/${ids.A}`, { token: tk.admin, body: { grau_risco: 3 } });

  const sede = s.filiais_atendidas.find((a) => a.filial_id === ids.A);
  assert.equal((await api('POST', `/sesmt-servico-filiais/${sede.id}/encerrar`, { token: tk.admin, body: { fim: HOJE } })).status, 409, 'a sede não sai');
  const b = s.filiais_atendidas.find((a) => a.filial_id === ids.B);
  // Registro de 3 dias atrás (a mudança de equipe mais recente foi há 5): em dia até mexer nas filiais
  await api('POST', `/sesmt/servicos/${ids.servico}/registro`, { token: tk.admin, body: { registro_gov_em: somarDias(HOJE, -3) } });
  assert.ok(!situacoesDa(await pendencias(), ids.A).includes('registro_gov_pendente'));
  assert.equal((await api('POST', `/sesmt-servico-filiais/${b.id}/encerrar`, { token: tk.admin, body: { fim: somarDias(HOJE, -1) } })).status, 200);
  const p = await pendencias();
  assert.deepEqual(situacoesDa(p, ids.B), ['filial_nao_atendida']);
  assert.ok(situacoesDa(p, ids.A).includes('registro_gov_pendente'), 'mudar as filiais atendidas também pede atualizar o registro');
  // Volta a atender B
  assert.equal((await api('POST', `/sesmt/servicos/${ids.servico}/filiais`, { token: tk.admin, body: { filial_id: ids.B, inicio: HOJE } })).status, 201);
  await api('POST', `/sesmt/servicos/${ids.servico}/registro`, { token: tk.admin, body: { registro_gov_em: HOJE } });

  const saida = await api('POST', `/sesmt-profissionais/${ids.tecnico}/saida`, { token: tk.admin, body: { fim: HOJE, motivo: 'Pedido de demissão' } });
  assert.equal(saida.status, 200);
  // O técnico ainda conta hoje (saída no fim do dia); amanhã não. Hoje o serviço segue sem coordenador.
  assert.ok(situacoesDa(await pendencias(), ids.A).includes('sem_coordenador'));
});

test('como estava em: antes do serviço a filial estava sem SESMT', async () => {
  const p = await pendencias(tk.admin, `&data_base=${somarDias(HOJE, -60)}`);
  assert.equal(p.data_base, somarDias(HOJE, -60));
  assert.deepEqual(situacoesDa(p, ids.A), ['sem_sesmt']);
  assert.deepEqual(situacoesDa(p, ids.B), ['filial_nao_atendida']);
});

test('semáforo, relatório e opções incluem o SESMT', async () => {
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.sesmt.nome, 'SESMT (NR-4)');
  assert.notEqual(painel.filiais[0].modulos.sesmt.cor, 'cinza');
  const pdf = await api('GET', '/relatorios/sesmt?formato=pdf&todas=true', { token: tk.admin });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const xlsx = await api('GET', '/relatorios/sesmt?formato=xlsx', { token: tk.admin });
  assert.equal(xlsx.status, 200);
  const opcoes = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(opcoes.sesmt.funcoes.medico, 'Médico do trabalho');
  assert.equal(opcoes.sesmt.situacoes.equipe_incompleta, 'Equipe abaixo do Anexo II');
});

test('permissões: só a matriz cadastra; a filial atendida consulta, com o CPF mascarado', async () => {
  assert.equal((await api('POST', '/sesmt/servicos', { token: tk.tecB, body: { nome: 'X', modalidade: 'individual', filial_sede_id: ids.B, inicio: HOJE } })).status, 403);
  assert.equal((await api('POST', `/sesmt/servicos/${ids.servico}/registro`, { token: tk.tecB, body: { registro_gov_em: HOJE } })).status, 403);
  const lista = (await api('GET', '/sesmt/servicos', { token: tk.tecB })).body;
  assert.deepEqual(lista.map((s) => s.id), [ids.servico], 'B é atendida pelo serviço');
  const s = (await api('GET', `/sesmt/servicos/${ids.servico}`, { token: tk.tecB })).body;
  assert.ok(s.profissionais.filter((p) => p.cpf).every((p) => p.cpf.startsWith('***')));
  const p = await pendencias(tk.tecB);
  assert.ok(p.itens.every((i) => i.filial_id === ids.B), 'só a filial dele');
  const dim = (await api('GET', '/sesmt/dimensionamento', { token: tk.tecB })).body;
  assert.deepEqual(dim.map((u) => u.uf), ['RS']);
  assert.deepEqual(dim[0].filiais.map((f) => f.filial_id), [ids.B]);
  assert.equal(dim[0].trabalhadores_somados, 138, 'a soma da UF continua a da organização');
});
