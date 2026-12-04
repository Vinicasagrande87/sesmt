// Produtos químicos (NR-26): catálogo do grupo com a classificação GHS, FDS versionadas (PDF), locais de uso
// e armazenamento por filial, consulta pública da FDS pelo QR do local e pendências.
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { podeAcessarFilial, noEscopo } = require('../utils/escopo');
const { hoje, dataValida } = require('../utils/datas');
const { idValido } = require('../utils/validacao');
const { salvarArquivo } = require('../utils/arquivos');
const { gerarCodigo } = require('../utils/codigo');
const { lerDataBase, filtrarPendencias, lerDias } = require('../services/historico');
const P = require('../services/produtosQuimicos');

const MAX_ARQUIVO = 10 * 1024 * 1024;

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}

// Classificação e componentes; só valida o que veio no corpo
function lerClassificacao(b) {
  const d = {};
  if (b.perigoso !== undefined) {
    if (typeof b.perigoso !== 'boolean') throw new ErroDeNegocio(400, 'perigoso deve ser true ou false');
    d.perigoso = b.perigoso;
  }
  if (b.estado_fisico !== undefined) {
    if (b.estado_fisico !== null && !P.ESTADOS[b.estado_fisico]) throw new ErroDeNegocio(400, `estado_fisico deve ser: ${Object.keys(P.ESTADOS).join(', ')}`);
    d.estado_fisico = b.estado_fisico;
  }
  if (b.palavra_advertencia !== undefined) {
    if (b.palavra_advertencia !== null && !P.PALAVRAS[b.palavra_advertencia]) throw new ErroDeNegocio(400, 'palavra_advertencia deve ser perigo ou atencao');
    d.palavra_advertencia = b.palavra_advertencia;
  }
  if (b.pictogramas !== undefined) {
    if (!Array.isArray(b.pictogramas) || b.pictogramas.some((g) => !P.PICTOGRAMAS[g])) throw new ErroDeNegocio(400, 'pictogramas: lista com GHS01 a GHS09');
    d.pictogramas = JSON.stringify([...new Set(b.pictogramas)].sort());
  }
  if (b.frases_h !== undefined) {
    if (!Array.isArray(b.frases_h) || b.frases_h.length > 60 || b.frases_h.some((h) => !P.fraseHValida(h))) throw new ErroDeNegocio(400, 'frases_h: lista de frases de perigo (ex.: H225, H314, H302+H312)');
    d.frases_h = JSON.stringify([...new Set(b.frases_h.map(String))]);
  }
  if (b.componentes !== undefined) {
    if (!Array.isArray(b.componentes) || b.componentes.length > 50) throw new ErroDeNegocio(400, 'componentes: lista de { nome, cas }');
    d.componentes = JSON.stringify(b.componentes.map((c, i) => {
      const nome = texto(c && c.nome, 200);
      if (!nome) throw new ErroDeNegocio(400, `Componente ${i + 1}: informe o nome`);
      const cas = c.cas ? String(c.cas).trim() : null;
      if (cas && !P.casValido(cas)) throw new ErroDeNegocio(400, `Componente ${i + 1}: número CAS inválido (${cas})`);
      return { nome, cas };
    }));
  }
  if (d.palavra_advertencia && d.perigoso === false) throw new ErroDeNegocio(400, 'Produto não perigoso não tem palavra de advertência');
  return d;
}

async function produtoExistente(db, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Produto não encontrado');
  const q = db('produtos_quimicos').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const p = await q.first();
  if (!p) throw new ErroDeNegocio(404, 'Produto não encontrado');
  return p;
}

async function localNoEscopo(db, req, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Local não encontrado');
  const q = db('produto_locais').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const l = await q.first();
  if (!l || !podeAcessarFilial(req, l.filial_id)) throw new ErroDeNegocio(404, 'Local não encontrado');
  return l;
}

async function vinculosDoLocal(trx, filialId, b) {
  const d = {};
  for (const [campo, tabela, nome] of [['setor_id', 'setores', 'Setor'], ['predio_id', 'predios', 'Prédio']]) {
    if (b[campo] === undefined) continue;
    if (b[campo] === null) { d[campo] = null; continue; }
    const r = idValido(b[campo]) && await trx(tabela).where({ id: Number(b[campo]), filial_id: filialId }).first('id');
    if (!r) throw new ErroDeNegocio(400, `${nome} não é desta filial`);
    d[campo] = r.id;
  }
  if (b.quantidade_maxima !== undefined) {
    const n = b.quantidade_maxima === null ? null : Number(b.quantidade_maxima);
    if (n !== null && (!Number.isFinite(n) || n <= 0 || n > 1e8)) throw new ErroDeNegocio(400, 'quantidade_maxima inválida');
    d.quantidade_maxima = n;
  }
  if (b.unidade !== undefined) {
    if (b.unidade !== null && !P.UNIDADES[b.unidade]) throw new ErroDeNegocio(400, `unidade deve ser: ${Object.keys(P.UNIDADES).join(', ')}`);
    d.unidade = b.unidade;
  }
  if (b.local_descricao !== undefined) {
    d.local_descricao = texto(b.local_descricao, 200);
    if (!d.local_descricao) throw new ErroDeNegocio(400, 'Informe o local (local_descricao)');
  }
  return d;
}

async function enviarPdf(res, arquivoId, nome) {
  const arquivo = await knex('arquivos').where({ id: arquivoId }).first();
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Arquivo-SHA256', arquivo.sha256);
  res.set('Content-Disposition', `inline; filename="${nome}.pdf"`);
  return res.type(arquivo.tipo_mime).send(arquivo.conteudo);
}

async function carregar(db, req, p) {
  const fds = await db('produto_fds as d').leftJoin('produto_fds_anulacoes as n', 'n.fds_id', 'd.id').where('d.produto_id', p.id)
    .orderBy([{ column: 'd.data_revisao', order: 'desc' }, { column: 'd.id', order: 'desc' }])
    .select('d.id', 'd.revisao', 'd.data_revisao', 'd.created_at', knex.raw('(n.id is not null) as anulada'), 'n.motivo as anulacao_motivo');
  const vigente = (await P.fdsVigentes(db, [p.id])).get(p.id) || null;
  const locais = await noEscopo(db('produto_locais as l'), req, 'l.filial_id').join('filiais as f', 'f.id', 'l.filial_id').where('l.produto_id', p.id)
    .orderBy([{ column: 'f.nome' }, { column: 'l.local_descricao' }]).select('l.*', 'f.nome as filial');
  return { ...p, classificacao_completa: P.classificacaoCompleta(p), fds_vigente_id: vigente ? vigente.id : null, fds, locais };
}

module.exports = {
  // GET /produtos-quimicos?busca=&ativo=&perigoso=
  async index(req, res) {
    const q = knex('produtos_quimicos as p').orderBy([{ column: 'p.nome' }, { column: 'p.id' }]).select('p.*');
    if (req.query.busca) q.where((w) => w.whereILike('p.nome', `%${req.query.busca}%`).orWhereILike('p.fabricante', `%${req.query.busca}%`));
    if (req.query.ativo !== undefined) q.where('p.ativo', req.query.ativo === 'true');
    if (req.query.perigoso !== undefined) q.where('p.perigoso', req.query.perigoso === 'true');
    return res.json(await q);
  },

  async show(req, res) {
    return res.json(await carregar(knex, req, await produtoExistente(knex, req.params.id)));
  },

  // POST /produtos-quimicos { nome, fabricante?, finalidade?, estado_fisico?, perigoso?, pictogramas?, palavra_advertencia?, frases_h?, componentes? }
  async create(req, res) {
    const b = req.body || {};
    const nome = texto(b.nome, 160);
    if (!nome) throw new ErroDeNegocio(400, 'Informe o nome comercial do produto');
    const classificacao = lerClassificacao(b);
    const novo = await knex.transaction(async (trx) => {
      const fabricante = texto(b.fabricante, 160);
      if (await trx('produtos_quimicos').whereRaw('lower(nome) = lower(?)', [nome]).whereRaw('coalesce(lower(fabricante), \'\') = coalesce(lower(?), \'\')', [fabricante]).first('id')) {
        throw new ErroDeNegocio(409, 'Produto já cadastrado (mesmo nome e fabricante)');
      }
      const [p] = await trx('produtos_quimicos').insert({ nome, fabricante, finalidade: texto(b.finalidade, 200), ...classificacao, criado_por: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'criar_produto_quimico', tabela: 'produtos_quimicos', registro_id: p.id, depois: p });
      return p;
    });
    return res.status(201).json(await carregar(knex, req, novo));
  },

  // PUT /produtos-quimicos/:id { ...mesmos campos, ativo? }
  async update(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const p = await produtoExistente(trx, req.params.id, { travar: true });
      const d = lerClassificacao(b);
      if (b.nome !== undefined) {
        d.nome = texto(b.nome, 160);
        if (!d.nome) throw new ErroDeNegocio(400, 'Informe o nome comercial do produto');
      }
      for (const [c, max] of [['fabricante', 160], ['finalidade', 200]]) if (b[c] !== undefined) d[c] = texto(b[c], max);
      if (b.ativo !== undefined) {
        if (typeof b.ativo !== 'boolean') throw new ErroDeNegocio(400, 'ativo deve ser true ou false');
        d.ativo = b.ativo;
      }
      const perigoso = d.perigoso !== undefined ? d.perigoso : p.perigoso;
      if (!perigoso && d.palavra_advertencia) throw new ErroDeNegocio(400, 'Produto não perigoso não tem palavra de advertência');
      if (!perigoso && p.palavra_advertencia && d.palavra_advertencia === undefined) d.palavra_advertencia = null; // deixou de ser perigoso
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [novo] = await trx('produtos_quimicos').where({ id: p.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_produto_quimico', tabela: 'produtos_quimicos', registro_id: p.id, antes: p, depois: novo });
      return novo;
    });
    return res.json(await carregar(knex, req, depois));
  },

  // POST /produtos-quimicos/:id/fds { data_revisao, revisao?, arquivo (PDF) }
  async incluirFds(req, res) {
    const b = req.body || {};
    if (!dataValida(b.data_revisao) || b.data_revisao > hoje()) throw new ErroDeNegocio(400, 'data_revisao inválida ou futura');
    if (!b.arquivo) throw new ErroDeNegocio(400, 'Anexe a FDS em PDF');
    const p = await knex.transaction(async (trx) => {
      const produto = await produtoExistente(trx, req.params.id, { travar: true });
      const arquivo = await salvarArquivo(trx, req, { base64: b.arquivo, contexto: 'fds', tipos: ['application/pdf'], maxBytes: MAX_ARQUIVO, filial_id: null });
      const [d] = await trx('produto_fds').insert({ produto_id: produto.id, revisao: texto(b.revisao, 30), data_revisao: b.data_revisao, arquivo_id: arquivo.id, registrado_por: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'incluir_fds', tabela: 'produto_fds', registro_id: d.id, depois: { ...d, sha256: arquivo.sha256 } });
      return produto;
    });
    return res.status(201).json(await carregar(knex, req, p));
  },

  // POST /produto-fds/:id/anular { motivo } — gestão
  async anularFds(req, res) {
    const motivo = texto(req.body && req.body.motivo);
    if (!motivo || motivo.length < 5) throw new ErroDeNegocio(400, 'Informe o motivo (pelo menos 5 caracteres)');
    const a = await knex.transaction(async (trx) => {
      const d = idValido(req.params.id) && await trx('produto_fds').where({ id: Number(req.params.id) }).first();
      if (!d) throw new ErroDeNegocio(404, 'FDS não encontrada');
      if (await trx('produto_fds_anulacoes').where({ fds_id: d.id }).first('id')) throw new ErroDeNegocio(409, 'FDS já anulada');
      const [nova] = await trx('produto_fds_anulacoes').insert({ fds_id: d.id, motivo, usuario_id: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'anular_fds', tabela: 'produto_fds', registro_id: d.id, antes: d, depois: nova });
      return nova;
    });
    return res.status(201).json(a);
  },

  // GET /produto-fds/:id/arquivo
  async arquivoFds(req, res) {
    const d = idValido(req.params.id) && await knex('produto_fds').where({ id: Number(req.params.id) }).first();
    if (!d) throw new ErroDeNegocio(404, 'FDS não encontrada');
    return enviarPdf(res, d.arquivo_id, `fds-${d.produto_id}-${d.id}`);
  },

  // ---------- Locais (inventário por filial) ----------
  // GET /produtos-quimicos/locais?filial_id=&produto_id=&ativos=true
  async locais(req, res) {
    const q = noEscopo(knex('produto_locais as l'), req, 'l.filial_id').join('filiais as f', 'f.id', 'l.filial_id').join('produtos_quimicos as p', 'p.id', 'l.produto_id')
      .leftJoin('setores as s', 's.id', 'l.setor_id').orderBy([{ column: 'f.nome' }, { column: 'p.nome' }, { column: 'l.local_descricao' }])
      .select('l.*', 'f.nome as filial', 'p.nome as produto', 'p.fabricante', 'p.perigoso', 'p.pictogramas', 'p.palavra_advertencia', 's.nome as setor');
    for (const c of ['filial_id', 'produto_id']) if (req.query[c]) q.where(`l.${c}`, req.query[c]);
    if (req.query.ativos === 'true') q.whereNull('l.fim');
    return res.json(await q);
  },

  // POST /produtos-quimicos/locais { produto_id, filial_id, local_descricao, setor_id?, predio_id?, quantidade_maxima?, unidade?, inicio? }
  async criarLocal(req, res) {
    const b = req.body || {};
    if (!idValido(b.filial_id) || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
    if (b.inicio !== undefined && (!dataValida(b.inicio) || b.inicio > hoje())) throw new ErroDeNegocio(400, 'inicio inválido ou futuro');
    if (b.local_descricao === undefined) throw new ErroDeNegocio(400, 'Informe o local (local_descricao)');
    const novo = await knex.transaction(async (trx) => {
      const filialId = Number(b.filial_id);
      const p = await produtoExistente(trx, b.produto_id);
      if (!p.ativo) throw new ErroDeNegocio(409, 'Produto inativo no catálogo');
      const d = await vinculosDoLocal(trx, filialId, b);
      const [l] = await trx('produto_locais').insert({ produto_id: p.id, filial_id: filialId, ...d, inicio: b.inicio || hoje(), codigo_acesso: gerarCodigo(), criado_por: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'criar_local_produto', tabela: 'produto_locais', registro_id: l.id, filial_id: filialId, depois: l });
      return l;
    });
    return res.status(201).json(novo);
  },

  // PUT /produtos-quimicos/locais/:id { local_descricao?, setor_id?, predio_id?, quantidade_maxima?, unidade?, encerrar? (deixou de usar) }
  async alterarLocal(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const l = await localNoEscopo(trx, req, req.params.id, { travar: true });
      if (l.fim) throw new ErroDeNegocio(409, 'Local encerrado');
      const d = await vinculosDoLocal(trx, l.filial_id, b);
      if (b.encerrar === true) d.fim = hoje();
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [novo] = await trx('produto_locais').where({ id: l.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_local_produto', tabela: 'produto_locais', registro_id: l.id, filial_id: l.filial_id, antes: l, depois: novo });
      return novo;
    });
    return res.json(depois);
  },

  // GET /produtos-quimicos/pendencias?filial_id=&produto_id=&situacao=&todas=&dias=30&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    const itens = await P.situacaoProdutos(knex, req, req.query, { dias: lerDias(req.query, 'dias', 30), dataBase });
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, P.SITUACOES, req.query) });
  },

  // ---------- Público (QR do local) ----------
  // GET /fds/:codigo — o que está no local, a classificação e a FDS vigente (sem login)
  async publico(req, res) {
    const l = await localPublico(req.params.codigo);
    const p = await knex('produtos_quimicos').where({ id: l.produto_id }).first();
    const d = (await P.fdsVigentes(knex, [p.id])).get(p.id);
    const filial = await knex('filiais').where({ id: l.filial_id }).first('nome');
    return res.json({
      produto: p.nome, fabricante: p.fabricante, perigoso: p.perigoso, palavra_advertencia: p.palavra_advertencia ? P.PALAVRAS[p.palavra_advertencia] : null,
      pictogramas: p.pictogramas.map((g) => ({ codigo: g, nome: P.PICTOGRAMAS[g] })), frases_h: p.frases_h,
      local: l.local_descricao, filial: filial.nome, fds: d ? { revisao: d.revisao, data_revisao: d.data_revisao, pdf: `/fds/${l.codigo_acesso}/pdf` } : null
    });
  },

  // GET /fds/:codigo/pdf
  async publicoPdf(req, res) {
    const l = await localPublico(req.params.codigo);
    const d = (await P.fdsVigentes(knex, [l.produto_id])).get(l.produto_id);
    if (!d) throw new ErroDeNegocio(404, 'Produto sem FDS anexada');
    return enviarPdf(res, d.arquivo_id, `fds-${l.produto_id}`);
  }
};

async function localPublico(codigo) {
  const c = String(codigo || '').toUpperCase();
  const l = /^[A-Z0-9]{8}$/.test(c) && await knex('produto_locais').where({ codigo_acesso: c }).whereNull('fim').first();
  if (!l) throw new ErroDeNegocio(404, 'Código não encontrado');
  return l;
}
