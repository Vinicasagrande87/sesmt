// Brigada de incêndio por prédio: mínimo de brigadistas, treinamento exigido, membros com função e período,
// plano de emergência, simulados (com ata, anulação e ligação com o plano de ação) e pendências.
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { podeAcessarFilial, noEscopo } = require('../utils/escopo');
const { hoje, dataValida } = require('../utils/datas');
const { idValido } = require('../utils/validacao');
const { salvarArquivo } = require('../utils/arquivos');
const { lerDataBase, filtrarPendencias, lerDias } = require('../services/historico');
const B = require('../services/brigada');

const MAX_ARQUIVO = 10 * 1024 * 1024;

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}
function inteiro(valor, nome, { min = 0, max = 100000, obrigatorio = false } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) throw new ErroDeNegocio(400, `Informe ${nome}`);
    return null;
  }
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) throw new ErroDeNegocio(400, `${nome} deve ser um número inteiro de ${min} a ${max}`);
  return n;
}
const pdf = (trx, req, base64, filialId) => salvarArquivo(trx, req, { base64, contexto: 'brigada', tipos: ['application/pdf'], maxBytes: MAX_ARQUIVO, filial_id: filialId });

async function brigadaNoEscopo(db, req, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Brigada não encontrada');
  const q = db('brigadas').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const b = await q.first();
  if (!b || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Brigada não encontrada');
  return b;
}

async function treinamentoValido(trx, id) {
  const t = idValido(id) && await trx('treinamentos').where({ id: Number(id), ativo: true }).first('id');
  if (!t) throw new ErroDeNegocio(400, 'treinamento_id: treinamento não encontrado ou inativo no catálogo');
  return t.id;
}

async function carregar(db, req, b) {
  const predio = await db('predios').where({ id: b.predio_id }).first('nome');
  const treinamento = await db('treinamentos').where({ id: b.treinamento_id }).first('nome_treinamento', 'validade_meses');
  const membros = await db('brigada_membros as m').join('funcionarios as f', 'f.id', 'm.funcionario_id').where('m.brigada_id', b.id)
    .orderBy([{ column: 'm.fim', order: 'desc', nulls: 'first' }, { column: 'f.nome' }])
    .select('m.*', 'f.nome as funcionario', 'f.matricula');
  const simulados = await db('brigada_simulados as s').leftJoin('brigada_simulado_anulacoes as n', 'n.simulado_id', 's.id').where('s.brigada_id', b.id)
    .orderBy([{ column: 's.data', order: 'desc' }, { column: 's.id', order: 'desc' }])
    .select('s.*', knex.raw('(n.id is not null) as anulado'), 'n.motivo as anulacao_motivo');
  const situacao = (await B.situacaoBrigada(db, req, { filial_id: b.filial_id })).filter((i) => i.brigada_id === b.id);
  return { ...b, predio: predio.nome, treinamento, membros, simulados, situacao };
}

module.exports = {
  // GET /brigadas?filial_id=
  async index(req, res) {
    const q = noEscopo(knex('brigadas as b'), req, 'b.filial_id').join('filiais as f', 'f.id', 'b.filial_id').join('predios as p', 'p.id', 'b.predio_id')
      .orderBy([{ column: 'f.nome' }, { column: 'p.nome' }])
      .select('b.*', 'f.nome as filial', 'p.nome as predio',
        knex.raw('(select count(*)::int from brigada_membros m where m.brigada_id = b.id and m.fim is null) as membros'));
    if (req.query.filial_id) q.where('b.filial_id', req.query.filial_id);
    return res.json(await q);
  },

  async show(req, res) {
    return res.json(await carregar(knex, req, await brigadaNoEscopo(knex, req, req.params.id)));
  },

  // POST /brigadas { predio_id, minimo_brigadistas, treinamento_id, simulado_meses? (12), inicio?, plano_emergencia? (PDF) }
  async create(req, res) {
    const b = req.body || {};
    const minimo = inteiro(b.minimo_brigadistas, 'minimo_brigadistas', { min: 1, max: 1000, obrigatorio: true });
    // Padrão de 12 meses: IT 17/2025 do CBPMESP, 4.7.3.1 (no mínimo um simulado a cada 12 meses, com toda a população).
    // A RT CBMRS nº 15 não fixa periodicidade; onde a norma estadual pedir menos (ex.: 6 meses), ajustar por brigada.
    const meses = inteiro(b.simulado_meses, 'simulado_meses', { min: 1, max: 12 }) || 12;
    if (b.inicio !== undefined && (!dataValida(b.inicio) || b.inicio > hoje())) throw new ErroDeNegocio(400, 'inicio inválido ou futuro');
    const nova = await knex.transaction(async (trx) => {
      const p = idValido(b.predio_id) && await trx('predios').where({ id: Number(b.predio_id) }).first('id', 'filial_id');
      if (!p || !podeAcessarFilial(req, p.filial_id)) throw new ErroDeNegocio(404, 'Prédio não encontrado');
      if (await trx('brigadas').where({ predio_id: p.id }).first('id')) throw new ErroDeNegocio(409, 'Este prédio já tem brigada cadastrada');
      const treinamentoId = await treinamentoValido(trx, b.treinamento_id);
      const plano = b.plano_emergencia ? await pdf(trx, req, b.plano_emergencia, p.filial_id) : null;
      const [nova] = await trx('brigadas').insert({
        filial_id: p.filial_id, predio_id: p.id, minimo_brigadistas: minimo, treinamento_id: treinamentoId, simulado_meses: meses,
        inicio: b.inicio || hoje(), plano_emergencia_arquivo_id: plano ? plano.id : null, criado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'criar_brigada', tabela: 'brigadas', registro_id: nova.id, filial_id: nova.filial_id, depois: nova });
      return nova;
    });
    return res.status(201).json(await carregar(knex, req, nova));
  },

  // PUT /brigadas/:id { minimo_brigadistas?, treinamento_id?, simulado_meses?, plano_emergencia? }
  async update(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const atual = await brigadaNoEscopo(trx, req, req.params.id, { travar: true });
      const d = {};
      if (b.minimo_brigadistas !== undefined) d.minimo_brigadistas = inteiro(b.minimo_brigadistas, 'minimo_brigadistas', { min: 1, max: 1000, obrigatorio: true });
      if (b.simulado_meses !== undefined) d.simulado_meses = inteiro(b.simulado_meses, 'simulado_meses', { min: 1, max: 12, obrigatorio: true });
      if (b.treinamento_id !== undefined) d.treinamento_id = await treinamentoValido(trx, b.treinamento_id);
      if (b.plano_emergencia) d.plano_emergencia_arquivo_id = (await pdf(trx, req, b.plano_emergencia, atual.filial_id)).id;
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [nova] = await trx('brigadas').where({ id: atual.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_brigada', tabela: 'brigadas', registro_id: atual.id, filial_id: atual.filial_id, antes: atual, depois: nova });
      return nova;
    });
    return res.json(await carregar(knex, req, depois));
  },

  // GET /brigadas/:id/plano — plano de emergência (PDF)
  async plano(req, res) {
    const b = await brigadaNoEscopo(knex, req, req.params.id);
    if (!b.plano_emergencia_arquivo_id) throw new ErroDeNegocio(404, 'Plano de emergência não anexado');
    const arquivo = await knex('arquivos').where({ id: b.plano_emergencia_arquivo_id }).first();
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Arquivo-SHA256', arquivo.sha256);
    res.set('Content-Disposition', `inline; filename="plano-emergencia-${b.id}.pdf"`);
    return res.type(arquivo.tipo_mime).send(arquivo.conteudo);
  },

  // POST /brigadas/:id/membros { funcionario_id, funcao, inicio? }
  async incluirMembro(req, res) {
    const b = req.body || {};
    if (!B.FUNCOES[b.funcao]) throw new ErroDeNegocio(400, `funcao deve ser: ${Object.keys(B.FUNCOES).join(', ')}`);
    if (b.inicio !== undefined && (!dataValida(b.inicio) || b.inicio > hoje())) throw new ErroDeNegocio(400, 'inicio inválido ou futuro');
    const membro = await knex.transaction(async (trx) => {
      const brigada = await brigadaNoEscopo(trx, req, req.params.id, { travar: true });
      const f = idValido(b.funcionario_id) && await trx('funcionarios').where({ id: Number(b.funcionario_id), filial_id: brigada.filial_id, status: 'Ativo' }).first('id');
      if (!f) throw new ErroDeNegocio(400, 'Funcionário não encontrado nesta filial ou desligado');
      if (await trx('brigada_membros').where({ brigada_id: brigada.id, funcionario_id: f.id }).whereNull('fim').first('id')) throw new ErroDeNegocio(409, 'Funcionário já está nesta brigada');
      const [m] = await trx('brigada_membros').insert({
        brigada_id: brigada.id, filial_id: brigada.filial_id, funcionario_id: f.id, funcao: b.funcao, inicio: b.inicio || hoje(), criado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'incluir_membro_brigada', tabela: 'brigada_membros', registro_id: m.id, filial_id: brigada.filial_id, depois: m });
      return m;
    });
    return res.status(201).json(membro);
  },

  // POST /brigada-membros/:id/saida { motivo, fim? }
  async saida(req, res) {
    const b = req.body || {};
    const motivo = texto(b.motivo, 300);
    if (!motivo) throw new ErroDeNegocio(400, 'Informe o motivo da saída');
    const fim = b.fim === undefined ? hoje() : b.fim;
    if (!dataValida(fim) || fim > hoje()) throw new ErroDeNegocio(400, 'fim inválido ou futuro');
    const m = await knex.transaction(async (trx) => {
      const atual = idValido(req.params.id) && await trx('brigada_membros').where({ id: Number(req.params.id) }).forUpdate().first();
      if (!atual || !podeAcessarFilial(req, atual.filial_id)) throw new ErroDeNegocio(404, 'Membro não encontrado');
      if (atual.fim) throw new ErroDeNegocio(409, 'Membro já saiu da brigada');
      if (fim < atual.inicio) throw new ErroDeNegocio(400, 'fim antes do início');
      const [novo] = await trx('brigada_membros').where({ id: atual.id }).update({ fim, motivo_saida: motivo, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'saida_membro_brigada', tabela: 'brigada_membros', registro_id: atual.id, filial_id: atual.filial_id, antes: atual, depois: novo });
      return novo;
    });
    return res.json(m);
  },

  // POST /brigadas/:id/simulados { data, tipo, cenario, participantes: [membro_id], populacao_envolvida?, tempo_abandono_seg?, pontos_melhoria?, arquivo? (ata PDF) }
  async simulado(req, res) {
    const b = req.body || {};
    if (!dataValida(b.data) || b.data > hoje()) throw new ErroDeNegocio(400, 'data inválida ou futura');
    if (!B.TIPOS_SIMULADO[b.tipo]) throw new ErroDeNegocio(400, `tipo deve ser: ${Object.keys(B.TIPOS_SIMULADO).join(', ')}`);
    const cenario = texto(b.cenario, 300);
    if (!cenario) throw new ErroDeNegocio(400, 'Descreva o cenário do simulado');
    if (!Array.isArray(b.participantes) || !b.participantes.length) throw new ErroDeNegocio(400, 'Informe os participantes da brigada (ids dos membros)');
    const populacao = inteiro(b.populacao_envolvida, 'populacao_envolvida', { min: 0, max: 100000 });
    const tempo = inteiro(b.tempo_abandono_seg, 'tempo_abandono_seg', { min: 1, max: 86400 });
    if (b.tipo === 'completo' && !tempo) throw new ErroDeNegocio(400, 'Simulado completo: informe o tempo de abandono (tempo_abandono_seg)');
    const criado = await knex.transaction(async (trx) => {
      const brigada = await brigadaNoEscopo(trx, req, req.params.id, { travar: true });
      const ids = [...new Set(b.participantes.map(Number))];
      const naData = (await B.membrosNaData(trx, [brigada.id], b.data)).map((m) => m.id);
      if (ids.some((i) => !naData.includes(i))) throw new ErroDeNegocio(400, 'Participante que não era membro da brigada na data do simulado');
      const arquivo = b.arquivo ? await pdf(trx, req, b.arquivo, brigada.filial_id) : null;
      const [s] = await trx('brigada_simulados').insert({
        brigada_id: brigada.id, filial_id: brigada.filial_id, data: b.data, tipo: b.tipo, cenario, participantes: JSON.stringify(ids.sort((x, y) => x - y)),
        populacao_envolvida: populacao, tempo_abandono_seg: tempo, pontos_melhoria: texto(b.pontos_melhoria, 5000),
        arquivo_id: arquivo ? arquivo.id : null, registrado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'registrar_simulado', tabela: 'brigada_simulados', registro_id: s.id, filial_id: brigada.filial_id, depois: { ...s, sha256: arquivo && arquivo.sha256 } });
      return s;
    });
    return res.status(201).json(criado);
  },

  // POST /brigada-simulados/:id/anular { motivo } — gestão
  async anular(req, res) {
    const motivo = texto(req.body && req.body.motivo);
    if (!motivo || motivo.length < 5) throw new ErroDeNegocio(400, 'Informe o motivo (pelo menos 5 caracteres)');
    const a = await knex.transaction(async (trx) => {
      const s = idValido(req.params.id) && await trx('brigada_simulados').where({ id: Number(req.params.id) }).first();
      if (!s || !podeAcessarFilial(req, s.filial_id)) throw new ErroDeNegocio(404, 'Simulado não encontrado');
      if (await trx('brigada_simulado_anulacoes').where({ simulado_id: s.id }).first('id')) throw new ErroDeNegocio(409, 'Simulado já anulado');
      const [nova] = await trx('brigada_simulado_anulacoes').insert({ simulado_id: s.id, motivo, usuario_id: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'anular_simulado', tabela: 'brigada_simulados', registro_id: s.id, filial_id: s.filial_id, antes: s, depois: nova });
      return nova;
    });
    return res.status(201).json(a);
  },

  async arquivoSimulado(req, res) {
    const s = idValido(req.params.id) && await knex('brigada_simulados').where({ id: Number(req.params.id) }).first();
    if (!s || !podeAcessarFilial(req, s.filial_id)) throw new ErroDeNegocio(404, 'Simulado não encontrado');
    if (!s.arquivo_id) throw new ErroDeNegocio(404, 'Simulado sem ata anexada');
    const arquivo = await knex('arquivos').where({ id: s.arquivo_id }).first();
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Arquivo-SHA256', arquivo.sha256);
    res.set('Content-Disposition', `inline; filename="simulado-${s.id}.pdf"`);
    return res.type(arquivo.tipo_mime).send(arquivo.conteudo);
  },

  // GET /brigadas/pendencias?filial_id=&situacao=&todas=&dias=30&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    const itens = await B.situacaoBrigada(knex, req, req.query, { dias: lerDias(req.query, 'dias', 30), dataBase });
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, B.SITUACOES, req.query) });
  }
};
