// Laudos (LTCAT, insalubridade, periculosidade): registro com PDF e conclusões por setor + função, anulação,
// arquivo, pendências e os adicionais de cada funcionário (para a folha e para o S-2240).
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { podeAcessarFilial, noEscopo } = require('../utils/escopo');
const { hoje, dataValida } = require('../utils/datas');
const { idValido } = require('../utils/validacao');
const { salvarArquivo } = require('../utils/arquivos');
const { lerDataBase, filtrarPendencias, lerDias, funcionariosNaData } = require('../services/historico');
const { buscarNoEscopo } = require('./FuncionarioController');
const L = require('../services/laudos');

const MAX_ARQUIVO = 10 * 1024 * 1024; // em base64 cabe no limite de 15 MB do corpo
const MAX_CONCLUSOES = 2000;

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}

async function laudoNoEscopo(db, req, id) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Laudo não encontrado');
  const l = await db('laudos').where({ id: Number(id) }).first();
  if (!l || !podeAcessarFilial(req, l.filial_id)) throw new ErroDeNegocio(404, 'Laudo não encontrado');
  return l;
}

// Valida as conclusões: setor da filial, função do catálogo e campos que fazem sentido para o tipo de laudo
async function validarConclusoes(trx, filialId, tipo, lista) {
  if (!Array.isArray(lista) || !lista.length) throw new ErroDeNegocio(400, 'Informe as conclusões por setor e função (conclusoes: [...])');
  if (lista.length > MAX_CONCLUSOES) throw new ErroDeNegocio(400, `No máximo ${MAX_CONCLUSOES} conclusões por laudo`);
  const setores = new Set((await trx('setores').where({ filial_id: filialId }).pluck('id')).map(Number));
  const funcoes = new Set((await trx('funcoes').pluck('id')).map(Number));
  return lista.map((c, i) => {
    const n = `Conclusão ${i + 1}`;
    if (!c || !setores.has(Number(c.setor_id))) throw new ErroDeNegocio(400, `${n}: setor_id não é desta filial`);
    if (!funcoes.has(Number(c.funcao_id))) throw new ErroDeNegocio(400, `${n}: funcao_id não encontrada`);
    const linha = { setor_id: Number(c.setor_id), funcao_id: Number(c.funcao_id), sem_exposicao: c.sem_exposicao === true, observacao: texto(c.observacao) };
    if (linha.sem_exposicao) {
      for (const campo of ['agente', 'insalubridade', 'periculosidade', 'aposentadoria_especial']) {
        if (c[campo] !== undefined && c[campo] !== null && c[campo] !== '') throw new ErroDeNegocio(400, `${n}: "sem exposição" não leva ${campo}`);
      }
      return linha;
    }
    linha.agente = texto(c.agente, 200);
    if (!linha.agente) throw new ErroDeNegocio(400, `${n}: informe o agente avaliado (ou sem_exposicao: true)`);
    if (c.codigo_agente !== undefined && c.codigo_agente !== null && c.codigo_agente !== '') {
      if (!/^\d{2}\.\d{2}\.\d{3}$/.test(String(c.codigo_agente))) throw new ErroDeNegocio(400, `${n}: codigo_agente no formato 00.00.000 (tabela 24 do eSocial)`);
      linha.codigo_agente = String(c.codigo_agente);
    }
    if (c.epi_eficaz !== undefined && c.epi_eficaz !== null) {
      if (typeof c.epi_eficaz !== 'boolean') throw new ErroDeNegocio(400, `${n}: epi_eficaz deve ser true ou false`);
      linha.epi_eficaz = c.epi_eficaz;
    }
    if (c.nr15_anexo !== undefined && c.nr15_anexo !== null && c.nr15_anexo !== '') {
      const a = Number(c.nr15_anexo);
      if (!Number.isInteger(a) || a < 1 || a > 14) throw new ErroDeNegocio(400, `${n}: nr15_anexo deve ser de 1 a 14`);
      linha.nr15_anexo = a;
    }
    const proibido = (campo, tipos) => {
      if (c[campo] !== undefined && c[campo] !== null && c[campo] !== '' && !tipos.includes(tipo)) {
        throw new ErroDeNegocio(400, `${n}: ${campo} não se aplica a ${L.TIPOS[tipo]}`);
      }
    };
    proibido('insalubridade', ['insalubridade']);
    proibido('periculosidade', ['periculosidade']);
    proibido('aposentadoria_especial', ['ltcat']);
    if (c.insalubridade) {
      if (!L.GRAUS[c.insalubridade]) throw new ErroDeNegocio(400, `${n}: insalubridade deve ser ${Object.keys(L.GRAUS).join(', ')}`);
      if (!linha.nr15_anexo) throw new ErroDeNegocio(400, `${n}: informe o anexo da NR-15 que caracteriza a insalubridade`);
      linha.insalubridade = c.insalubridade;
    }
    if (c.periculosidade) {
      if (!L.PERICULOSIDADE[c.periculosidade]) throw new ErroDeNegocio(400, `${n}: periculosidade deve ser ${Object.keys(L.PERICULOSIDADE).join(', ')}`);
      linha.periculosidade = c.periculosidade;
    }
    if (c.aposentadoria_especial) {
      const anos = Number(c.aposentadoria_especial);
      if (!L.APOSENTADORIA.includes(anos)) throw new ErroDeNegocio(400, `${n}: aposentadoria_especial deve ser 15, 20 ou 25`);
      linha.aposentadoria_especial = anos;
    }
    return linha;
  });
}

module.exports = {
  // GET /laudos?filial_id=&tipo=&incluir_anulados=true
  async index(req, res) {
    const q = noEscopo(knex('laudos as l'), req, 'l.filial_id').join('filiais as f', 'f.id', 'l.filial_id')
      .leftJoin('laudo_anulacoes as n', 'n.laudo_id', 'l.id')
      .orderBy([{ column: 'l.data_emissao', order: 'desc' }, { column: 'l.id', order: 'desc' }])
      .select('l.*', 'f.nome as filial', knex.raw('(n.id is not null) as anulado'), 'n.motivo as anulacao_motivo',
        knex.raw('(select count(*)::int from laudo_conclusoes c where c.laudo_id = l.id) as conclusoes'));
    if (req.query.filial_id) q.where('l.filial_id', req.query.filial_id);
    if (req.query.tipo) q.where('l.tipo', req.query.tipo);
    if (req.query.incluir_anulados !== 'true') q.whereNull('n.id');
    const vigentes = new Set((await L.laudosVigentes(knex)).map((l) => l.id));
    return res.json((await q).map((l) => ({ ...l, vigente: vigentes.has(l.id) })));
  },

  async show(req, res) {
    const l = await laudoNoEscopo(knex, req, req.params.id);
    const conclusoes = await knex('laudo_conclusoes as c').join('setores as s', 's.id', 'c.setor_id').join('funcoes as fn', 'fn.id', 'c.funcao_id')
      .where('c.laudo_id', l.id).orderBy([{ column: 's.nome' }, { column: 'fn.nome' }, { column: 'c.id' }]).select('c.*', 's.nome as setor', 'fn.nome as funcao');
    const anulacao = await knex('laudo_anulacoes').where({ laudo_id: l.id }).first();
    const vigente = (await L.laudosVigentes(knex, { filialIds: [l.filial_id], tipos: [l.tipo] })).some((v) => v.id === l.id);
    return res.json({ ...l, vigente, conclusoes, anulacao: anulacao || null });
  },

  // POST /laudos { filial_id, tipo, data_emissao, arquivo, responsavel_nome, responsavel_registro, conclusoes: [...],
  //                art_numero?, revisar_ate?, observacao? }
  async create(req, res) {
    const b = req.body || {};
    if (!idValido(b.filial_id) || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
    if (!L.TIPOS[b.tipo]) throw new ErroDeNegocio(400, `tipo deve ser: ${Object.keys(L.TIPOS).join(', ')}`);
    if (!dataValida(b.data_emissao) || b.data_emissao > hoje()) throw new ErroDeNegocio(400, 'data_emissao inválida ou futura');
    let revisarAte = null;
    if (b.revisar_ate !== undefined && b.revisar_ate !== null && b.revisar_ate !== '') {
      if (!dataValida(b.revisar_ate) || b.revisar_ate <= b.data_emissao) throw new ErroDeNegocio(400, 'revisar_ate inválida: deve ser posterior à emissão');
      revisarAte = b.revisar_ate;
    }
    const responsavel = texto(b.responsavel_nome, 160);
    const registro = texto(b.responsavel_registro, 60);
    if (!responsavel || !registro) throw new ErroDeNegocio(400, 'Informe o responsável técnico e o registro (CREA ou CRM)');
    if (!b.arquivo) throw new ErroDeNegocio(400, 'Anexe o PDF assinado do laudo');
    const resultado = await knex.transaction(async (trx) => {
      const filial = await trx('filiais').where({ id: Number(b.filial_id), ativa: true }).first('id');
      if (!filial) throw new ErroDeNegocio(409, 'Filial inativa');
      const conclusoes = await validarConclusoes(trx, filial.id, b.tipo, b.conclusoes);
      const arquivo = await salvarArquivo(trx, req, { base64: b.arquivo, contexto: 'laudo', tipos: ['application/pdf'], maxBytes: MAX_ARQUIVO, filial_id: filial.id });
      const [laudo] = await trx('laudos').insert({
        filial_id: filial.id, tipo: b.tipo, data_emissao: b.data_emissao, revisar_ate: revisarAte, responsavel_nome: responsavel,
        responsavel_registro: registro, art_numero: texto(b.art_numero, 60), arquivo_id: arquivo.id, observacao: texto(b.observacao), registrado_por: req.usuario.id
      }).returning('*');
      const gravadas = await trx('laudo_conclusoes').insert(conclusoes.map((c) => ({ ...c, laudo_id: laudo.id }))).returning('*');
      await auditar(trx, req, { acao: 'registrar_laudo', tabela: 'laudos', registro_id: laudo.id, filial_id: laudo.filial_id, depois: { ...laudo, conclusoes: gravadas.length, sha256: arquivo.sha256 } });
      return { ...laudo, conclusoes: gravadas };
    });
    return res.status(201).json(resultado);
  },

  // POST /laudos/:id/anular { motivo } — gestão
  async anular(req, res) {
    const motivo = texto(req.body && req.body.motivo);
    if (!motivo || motivo.length < 5) throw new ErroDeNegocio(400, 'Informe o motivo (pelo menos 5 caracteres)');
    const resultado = await knex.transaction(async (trx) => {
      const l = await laudoNoEscopo(trx, req, req.params.id);
      if (await trx('laudo_anulacoes').where({ laudo_id: l.id }).first('id')) throw new ErroDeNegocio(409, 'Laudo já anulado');
      const [a] = await trx('laudo_anulacoes').insert({ laudo_id: l.id, motivo, usuario_id: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'anular_laudo', tabela: 'laudos', registro_id: l.id, filial_id: l.filial_id, antes: l, depois: a });
      return a;
    });
    return res.status(201).json(resultado);
  },

  async arquivo(req, res) {
    const l = await laudoNoEscopo(knex, req, req.params.id);
    const arquivo = await knex('arquivos').where({ id: l.arquivo_id }).first();
    await auditar(knex, req, { acao: 'baixar_laudo', tabela: 'laudos', registro_id: l.id, filial_id: l.filial_id });
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Arquivo-SHA256', arquivo.sha256);
    res.set('Content-Disposition', `inline; filename="laudo-${l.tipo}-${l.id}.pdf"`);
    return res.type(arquivo.tipo_mime).send(arquivo.conteudo);
  },

  // GET /laudos/pendencias?filial_id=&situacao=&todas=&dias=30&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    const itens = await L.situacaoLaudos(knex, req, req.query, { dias: lerDias(req.query, 'dias', 30), dataBase });
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, L.SITUACOES, req.query) });
  },

  // GET /funcionarios/:id/adicionais — insalubridade, periculosidade e aposentadoria especial pelos laudos vigentes
  async doFuncionario(req, res) {
    const f = await buscarNoEscopo(req, req.params.id);
    const laudos = await L.laudosVigentes(knex, { filialIds: [f.filial_id] });
    return res.json({ funcionario_id: f.id, filial_id: f.filial_id, setor_id: f.setor_id, funcao_id: f.funcao_id, ...L.adicionaisDe(laudos, f) });
  },

  // GET /laudos/adicionais?filial_id= — quem tem adicional ou aposentadoria especial (para a folha)
  async adicionais(req, res) {
    const filtros = req.query.filial_id ? { filial_id: req.query.filial_id } : {};
    const pessoas = await funcionariosNaData(knex, req, filtros);
    const laudos = await L.laudosVigentes(knex, { filialIds: [...new Set(pessoas.map((p) => p.filial_id))] });
    const lista = pessoas.map((p) => ({ funcionario_id: p.id, nome: p.nome, matricula: p.matricula, filial_id: p.filial_id, filial: p.filial, setor: p.setor, funcao: p.funcao, ...L.adicionaisDe(laudos, p) }))
      .filter((p) => p.insalubridade || p.periculosidade || p.aposentadoria_especial);
    return res.json(lista);
  }
};
