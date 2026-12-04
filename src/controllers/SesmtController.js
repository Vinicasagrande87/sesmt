// SESMT (NR-4): dimensionamento pelo Anexo II, serviços (individual, regionalizado, estadual, compartilhado),
// filiais atendidas, profissionais com registro e carga horária, registro no gov.br e pendências.
// O SESMT é da organização: só a matriz (admin) cadastra; os demais consultam o que atende as suas filiais.
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { ehAdmin } = require('../utils/escopo');
const { hoje, dataValida } = require('../utils/datas');
const { idValido, somenteDigitos, cpfValido } = require('../utils/validacao');
const { lerDataBase, filtrarPendencias } = require('../services/historico');
const S = require('../services/sesmt');

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}
function lerData(valor, nome, { obrigatoria = true } = {}) {
  if ((valor === undefined || valor === null || valor === '') && !obrigatoria) return null;
  if (!dataValida(valor)) throw new ErroDeNegocio(400, `${nome} no formato AAAA-MM-DD`);
  return valor;
}
function lerHoras(valor, funcao) {
  const h = Number(valor);
  if (!Number.isInteger(h) || h < 1 || h > 60) throw new ErroDeNegocio(400, 'horas_semanais deve ser um inteiro entre 1 e 60');
  const minimo = ['tecnico_seguranca', 'aux_tec_enfermagem'].includes(funcao) ? S.HORAS.integral_44 : S.HORAS.parcial;
  if (h < minimo) throw new ErroDeNegocio(400, `${S.FUNCOES[funcao]} precisa de pelo menos ${minimo} h por semana no SESMT (NR-4, ${minimo === 44 ? '4.3.5' : '4.3.7'})`);
  return h;
}
function lerCpf(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  const cpf = somenteDigitos(valor);
  if (!cpfValido(cpf)) throw new ErroDeNegocio(400, 'CPF inválido');
  return cpf;
}
const mascararCpf = (req, p) => (ehAdmin(req) || !p.cpf ? p : { ...p, cpf: `***.${p.cpf.slice(3, 6)}.${p.cpf.slice(6, 9)}-**` });
const visiveis = (req) => (ehAdmin(req) ? null : req.usuario.filiais);

async function servicoNoEscopo(db, req, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Serviço não encontrado');
  const q = db('sesmt_servicos').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const s = await q.first();
  if (!s) throw new ErroDeNegocio(404, 'Serviço não encontrado');
  if (!ehAdmin(req)) {
    const atende = await db('sesmt_servico_filiais').where('servico_id', s.id).whereIn('filial_id', req.usuario.filiais).first('id');
    if (!atende && !req.usuario.filiais.includes(s.filial_sede_id)) throw new ErroDeNegocio(404, 'Serviço não encontrado');
  }
  return s;
}

// A filial só pode ser atendida por um serviço por vez; fora do compartilhado, tem de ser da mesma UF (4.4.1.1)
async function conferirFilialAtendida(trx, servico, filialId, inicio) {
  const f = await trx('filiais').where({ id: filialId, ativa: true }).first('id', 'uf', 'nome');
  if (!f) throw new ErroDeNegocio(400, 'Filial não encontrada ou inativa');
  if (servico.modalidade !== 'compartilhado' && f.uf !== servico.uf) {
    throw new ErroDeNegocio(409, `A filial ${f.nome} é de ${f.uf}: o SESMT atende só estabelecimentos da mesma UF, salvo o compartilhado (NR-4, 4.4.1.1)`);
  }
  const outro = await trx('sesmt_servico_filiais as a').join('sesmt_servicos as s', 's.id', 'a.servico_id')
    .where('a.filial_id', filialId).whereNot('a.servico_id', servico.id)
    .andWhere((w) => w.whereNull('a.fim').orWhere('a.fim', '>=', inicio)).first('s.nome');
  if (outro) throw new ErroDeNegocio(409, `A filial ${f.nome} já é atendida pelo serviço "${outro.nome}": encerre o atendimento lá antes`);
  const jaAqui = await trx('sesmt_servico_filiais').where({ servico_id: servico.id, filial_id: filialId }).whereNull('fim').first('id');
  if (jaAqui) throw new ErroDeNegocio(409, `A filial ${f.nome} já é atendida por este serviço`);
  return f;
}

async function carregar(db, req, s) {
  const atendidas = await db('sesmt_servico_filiais as a').join('filiais as f', 'f.id', 'a.filial_id').where('a.servico_id', s.id)
    .orderBy([{ column: 'a.fim', order: 'desc', nulls: 'first' }, { column: 'f.nome' }]).select('a.*', 'f.nome as filial', 'f.uf');
  const profissionais = await db('sesmt_profissionais').where('servico_id', s.id)
    .orderBy([{ column: 'fim', order: 'desc', nulls: 'first' }, { column: 'nome' }]);
  const [vigente] = (await S.servicosNaData(db)).filter((x) => x.id === s.id);
  let dimensionamento = null;
  if (vigente) {
    const filiais = await S.trabalhadoresPorFilial(db);
    const exigido = S.exigidoDoServico(vigente, filiais);
    dimensionamento = { ...exigido, ...S.conferirEquipe(exigido.exigido, vigente.profissionais) };
  }
  return { ...s, filiais_atendidas: atendidas, profissionais: profissionais.map((p) => mascararCpf(req, p)), dimensionamento };
}

module.exports = {
  // GET /sesmt/dimensionamento?uf= — o que a NR-4 exige por UF e por filial (empregados + terceirizados não eventuais)
  async dimensionamento(req, res) {
    const filiais = await S.trabalhadoresPorFilial(knex);
    let lista = S.dimensionamentoPorUf(filiais);
    if (req.query.uf) lista = lista.filter((u) => u.uf === String(req.query.uf).toUpperCase());
    if (!ehAdmin(req)) {
      // Fora da matriz: só as UFs onde a pessoa atua, e só as suas filiais detalhadas (a soma da UF continua valendo)
      lista = lista.filter((u) => u.filiais.some((f) => req.usuario.filiais.includes(f.filial_id)))
        .map((u) => ({ ...u, filiais: u.filiais.filter((f) => req.usuario.filiais.includes(f.filial_id)) }));
    }
    return res.json(lista);
  },

  // GET /sesmt/pendencias?filial_id=&situacao=&todas=&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    const itens = await S.situacaoSesmt(knex, visiveis(req), req.query, { dataBase });
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, S.SITUACOES, req.query, { emDia: (i) => ['em_dia', 'nao_obrigado'].includes(i.situacao) }) });
  },

  // GET /sesmt/servicos?ativos=true
  async servicos(req, res) {
    const q = knex('sesmt_servicos as s').join('filiais as f', 'f.id', 's.filial_sede_id').orderBy('s.nome')
      .select('s.*', 'f.nome as filial_sede',
        knex.raw('(select count(*)::int from sesmt_profissionais p where p.servico_id = s.id and p.fim is null) as profissionais_ativos'),
        knex.raw('(select count(*)::int from sesmt_servico_filiais a where a.servico_id = s.id and a.fim is null) as filiais_atendidas'));
    if (req.query.ativos === 'true') q.where((w) => w.whereNull('s.fim').orWhere('s.fim', '>=', hoje()));
    if (!ehAdmin(req)) {
      q.where((w) => w.whereIn('s.filial_sede_id', req.usuario.filiais)
        .orWhereExists(knex('sesmt_servico_filiais as a').whereRaw('a.servico_id = s.id').whereIn('a.filial_id', req.usuario.filiais)));
    }
    return res.json(await q);
  },

  async servico(req, res) {
    return res.json(await carregar(knex, req, await servicoNoEscopo(knex, req, req.params.id)));
  },

  // POST /sesmt/servicos { nome, modalidade, filial_sede_id, inicio, filiais_atendidas?: [ids], observacao? } — matriz
  async criarServico(req, res) {
    const b = req.body || {};
    const nome = texto(b.nome, 120);
    if (!nome) throw new ErroDeNegocio(400, 'Informe o nome do serviço');
    if (!S.MODALIDADES[b.modalidade]) throw new ErroDeNegocio(400, `modalidade deve ser: ${Object.keys(S.MODALIDADES).join(', ')}`);
    const inicio = lerData(b.inicio, 'inicio');
    const outras = Array.isArray(b.filiais_atendidas) ? [...new Set(b.filiais_atendidas.map(Number))] : [];
    if (outras.some((id) => !idValido(id))) throw new ErroDeNegocio(400, 'filiais_atendidas deve ser uma lista de ids');
    const novo = await knex.transaction(async (trx) => {
      const sede = idValido(b.filial_sede_id) && await trx('filiais').where({ id: Number(b.filial_sede_id), ativa: true }).first('id', 'uf');
      if (!sede) throw new ErroDeNegocio(400, 'Filial sede não encontrada ou inativa');
      if (b.modalidade === 'individual' && outras.some((id) => id !== sede.id)) {
        throw new ErroDeNegocio(400, 'O SESMT individual atende só o próprio estabelecimento; para atender outras filiais use o regionalizado (NR-4, 4.4.3)');
      }
      const [s] = await trx('sesmt_servicos').insert({
        nome, modalidade: b.modalidade, uf: sede.uf, filial_sede_id: sede.id, inicio, observacao: texto(b.observacao), criado_por: req.usuario.id
      }).returning('*');
      for (const filialId of [sede.id, ...outras.filter((id) => id !== sede.id)]) {
        await conferirFilialAtendida(trx, s, filialId, inicio);
        await trx('sesmt_servico_filiais').insert({ servico_id: s.id, filial_id: filialId, inicio, registrado_por: req.usuario.id });
      }
      await auditar(trx, req, { acao: 'criar_sesmt', tabela: 'sesmt_servicos', registro_id: s.id, filial_id: s.filial_sede_id, depois: { ...s, filiais_atendidas: outras } });
      return s;
    });
    return res.status(201).json(await carregar(knex, req, novo));
  },

  // PUT /sesmt/servicos/:id { nome?, observacao?, fim? } — matriz. Encerrar = informar o fim.
  async alterarServico(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const s = await servicoNoEscopo(trx, req, req.params.id, { travar: true });
      const d = {};
      if (b.nome !== undefined) { d.nome = texto(b.nome, 120); if (!d.nome) throw new ErroDeNegocio(400, 'nome não pode ser vazio'); }
      if (b.observacao !== undefined) d.observacao = texto(b.observacao);
      if (b.fim !== undefined) {
        d.fim = lerData(b.fim, 'fim', { obrigatoria: false });
        if (d.fim && d.fim < s.inicio) throw new ErroDeNegocio(400, 'fim antes do início');
      }
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [novo] = await trx('sesmt_servicos').where({ id: s.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      if (d.fim) {
        // Encerrar o serviço encerra também o atendimento das filiais e os profissionais ainda ativos
        await trx('sesmt_servico_filiais').where({ servico_id: s.id }).whereNull('fim').update({ fim: d.fim });
        await trx('sesmt_profissionais').where({ servico_id: s.id }).whereNull('fim').update({ fim: d.fim, motivo_saida: 'Serviço encerrado', updated_at: trx.fn.now() });
      }
      await auditar(trx, req, { acao: 'alterar_sesmt', tabela: 'sesmt_servicos', registro_id: s.id, filial_id: s.filial_sede_id, antes: s, depois: novo });
      return novo;
    });
    return res.json(await carregar(knex, req, depois));
  },

  // POST /sesmt/servicos/:id/filiais { filial_id, inicio } — matriz
  async atenderFilial(req, res) {
    const b = req.body || {};
    const inicio = lerData(b.inicio, 'inicio');
    const s = await knex.transaction(async (trx) => {
      const servico = await servicoNoEscopo(trx, req, req.params.id, { travar: true });
      if (servico.fim && servico.fim < hoje()) throw new ErroDeNegocio(409, 'Serviço encerrado');
      if (servico.modalidade === 'individual') throw new ErroDeNegocio(400, 'O SESMT individual atende só o próprio estabelecimento; use o regionalizado (NR-4, 4.4.3)');
      if (!idValido(b.filial_id)) throw new ErroDeNegocio(400, 'filial_id é obrigatório');
      if (inicio < servico.inicio) throw new ErroDeNegocio(400, 'inicio antes do início do serviço');
      await conferirFilialAtendida(trx, servico, Number(b.filial_id), inicio);
      const [a] = await trx('sesmt_servico_filiais').insert({ servico_id: servico.id, filial_id: Number(b.filial_id), inicio, registrado_por: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'sesmt_atender_filial', tabela: 'sesmt_servico_filiais', registro_id: a.id, filial_id: a.filial_id, depois: a });
      return servico;
    });
    return res.status(201).json(await carregar(knex, req, s));
  },

  // POST /sesmt-servico-filiais/:id/encerrar { fim } — matriz. A sede não sai (encerre o serviço).
  async encerrarAtendimento(req, res) {
    const fim = lerData(req.body && req.body.fim, 'fim');
    const s = await knex.transaction(async (trx) => {
      const a = idValido(req.params.id) && await trx('sesmt_servico_filiais').where({ id: Number(req.params.id) }).forUpdate().first();
      if (!a) throw new ErroDeNegocio(404, 'Atendimento não encontrado');
      const servico = await servicoNoEscopo(trx, req, a.servico_id);
      if (a.fim) throw new ErroDeNegocio(409, 'Atendimento já encerrado');
      if (a.filial_id === servico.filial_sede_id) throw new ErroDeNegocio(409, 'A sede não deixa de ser atendida: para isso, encerre o serviço');
      if (fim < a.inicio) throw new ErroDeNegocio(400, 'fim antes do início');
      const [depois] = await trx('sesmt_servico_filiais').where({ id: a.id }).update({ fim }).returning('*');
      await auditar(trx, req, { acao: 'sesmt_encerrar_atendimento', tabela: 'sesmt_servico_filiais', registro_id: a.id, filial_id: a.filial_id, antes: a, depois });
      return servico;
    });
    return res.json(await carregar(knex, req, s));
  },

  // POST /sesmt/servicos/:id/profissionais { nome, funcao, horas_semanais, inicio, cpf?, registro_numero?, funcionario_id?, coordenador? } — matriz
  async adicionarProfissional(req, res) {
    const b = req.body || {};
    if (!S.FUNCOES[b.funcao]) throw new ErroDeNegocio(400, `funcao deve ser: ${Object.keys(S.FUNCOES).join(', ')}`);
    const horas = lerHoras(b.horas_semanais, b.funcao);
    const inicio = lerData(b.inicio, 'inicio');
    const s = await knex.transaction(async (trx) => {
      const servico = await servicoNoEscopo(trx, req, req.params.id, { travar: true });
      if (servico.fim && servico.fim < hoje()) throw new ErroDeNegocio(409, 'Serviço encerrado');
      let nome = texto(b.nome, 200);
      let cpf = lerCpf(b.cpf);
      let funcionarioId = null;
      if (b.funcionario_id !== undefined && b.funcionario_id !== null) {
        const f = idValido(b.funcionario_id) && await trx('funcionarios').where({ id: Number(b.funcionario_id) }).first('id', 'nome', 'cpf', 'status');
        if (!f || f.status === 'Desligado') throw new ErroDeNegocio(400, 'Funcionário não encontrado ou desligado');
        funcionarioId = f.id;
        nome = nome || f.nome;
        cpf = cpf || f.cpf;
      }
      if (!nome) throw new ErroDeNegocio(400, 'Informe o nome do profissional');
      if (cpf) {
        const repetido = await trx('sesmt_profissionais').where({ servico_id: servico.id, cpf, funcao: b.funcao }).whereNull('fim').first('id');
        if (repetido) throw new ErroDeNegocio(409, 'Este profissional já está ativo neste serviço, nesta função');
      }
      const coordenador = b.coordenador === true;
      if (coordenador) await trx('sesmt_profissionais').where({ servico_id: servico.id, coordenador: true }).whereNull('fim').update({ coordenador: false, updated_at: trx.fn.now() });
      const [p] = await trx('sesmt_profissionais').insert({
        servico_id: servico.id, funcionario_id: funcionarioId, nome, cpf, funcao: b.funcao, registro_numero: texto(b.registro_numero, 40),
        horas_semanais: horas, coordenador, inicio, registrado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'sesmt_adicionar_profissional', tabela: 'sesmt_profissionais', registro_id: p.id, filial_id: servico.filial_sede_id, depois: p });
      return servico;
    });
    return res.status(201).json(await carregar(knex, req, s));
  },

  // PUT /sesmt-profissionais/:id { registro_numero?, cpf?, horas_semanais?, coordenador? } — matriz
  async alterarProfissional(req, res) {
    const b = req.body || {};
    const s = await knex.transaction(async (trx) => {
      const p = idValido(req.params.id) && await trx('sesmt_profissionais').where({ id: Number(req.params.id) }).forUpdate().first();
      if (!p) throw new ErroDeNegocio(404, 'Profissional não encontrado');
      const servico = await servicoNoEscopo(trx, req, p.servico_id);
      if (p.fim) throw new ErroDeNegocio(409, 'Profissional já saiu do serviço');
      const d = {};
      if (b.registro_numero !== undefined) d.registro_numero = texto(b.registro_numero, 40);
      if (b.cpf !== undefined) d.cpf = lerCpf(b.cpf);
      if (b.horas_semanais !== undefined) d.horas_semanais = lerHoras(b.horas_semanais, p.funcao);
      if (b.coordenador !== undefined) {
        if (typeof b.coordenador !== 'boolean') throw new ErroDeNegocio(400, 'coordenador deve ser true ou false');
        d.coordenador = b.coordenador;
        if (b.coordenador) await trx('sesmt_profissionais').where({ servico_id: p.servico_id, coordenador: true }).whereNull('fim').whereNot('id', p.id).update({ coordenador: false, updated_at: trx.fn.now() });
      }
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [depois] = await trx('sesmt_profissionais').where({ id: p.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'sesmt_alterar_profissional', tabela: 'sesmt_profissionais', registro_id: p.id, filial_id: servico.filial_sede_id, antes: p, depois });
      return servico;
    });
    return res.json(await carregar(knex, req, s));
  },

  // POST /sesmt-profissionais/:id/saida { fim, motivo } — matriz
  async saidaProfissional(req, res) {
    const b = req.body || {};
    const fim = lerData(b.fim, 'fim');
    const motivo = texto(b.motivo, 500);
    if (!motivo) throw new ErroDeNegocio(400, 'Informe o motivo da saída');
    const s = await knex.transaction(async (trx) => {
      const p = idValido(req.params.id) && await trx('sesmt_profissionais').where({ id: Number(req.params.id) }).forUpdate().first();
      if (!p) throw new ErroDeNegocio(404, 'Profissional não encontrado');
      const servico = await servicoNoEscopo(trx, req, p.servico_id);
      if (p.fim) throw new ErroDeNegocio(409, 'Profissional já saiu do serviço');
      if (fim < p.inicio) throw new ErroDeNegocio(400, 'fim antes do início');
      const [depois] = await trx('sesmt_profissionais').where({ id: p.id }).update({ fim, motivo_saida: motivo, coordenador: false, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'sesmt_saida_profissional', tabela: 'sesmt_profissionais', registro_id: p.id, filial_id: servico.filial_sede_id, antes: p, depois });
      return servico;
    });
    return res.json(await carregar(knex, req, s));
  },

  // POST /sesmt/servicos/:id/registro { registro_gov_em, protocolo? } — o serviço foi registrado/atualizado no gov.br (4.6.1)
  async registrar(req, res) {
    const b = req.body || {};
    const data = lerData(b.registro_gov_em, 'registro_gov_em');
    if (data > hoje()) throw new ErroDeNegocio(400, 'registro_gov_em não pode ser futura');
    const s = await knex.transaction(async (trx) => {
      const servico = await servicoNoEscopo(trx, req, req.params.id, { travar: true });
      const [depois] = await trx('sesmt_servicos').where({ id: servico.id })
        .update({ registro_gov_em: data, registro_protocolo: texto(b.protocolo, 60), updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'sesmt_registro_gov', tabela: 'sesmt_servicos', registro_id: servico.id, filial_id: servico.filial_sede_id, antes: servico, depois });
      return depois;
    });
    return res.json(await carregar(knex, req, s));
  }
};
