// Campanhas e divulgações da página inicial: todos veem as vigentes da sua filial (e as gerais);
// gestão cadastra e altera. Campanha geral (sem filial) só o admin.
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { ehAdmin, exigirFilial } = require('../utils/escopo');
const { hoje, dataValida } = require('../utils/datas');
const { idValido } = require('../utils/validacao');
const { salvarArquivo } = require('../utils/arquivos');

const TIPOS_IMAGEM = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGEM = 3 * 1024 * 1024;

function texto(valor, max) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}

function link(valor) {
  const l = texto(valor, 500);
  if (l && !/^https?:\/\/[^\s]+$/i.test(l)) throw new ErroDeNegocio(400, 'O link precisa começar com http:// ou https://');
  return l;
}

function data(valor, campo) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (!dataValida(valor)) throw new ErroDeNegocio(400, `${campo} inválida`);
  return valor;
}

// Campanhas que o usuário enxerga: as gerais e as das suas filiais
function visiveis(req) {
  const q = knex('campanhas as c').leftJoin('filiais as f', 'f.id', 'c.filial_id').leftJoin('usuarios as u', 'u.id', 'c.criado_por')
    .select('c.*', 'f.nome as filial', 'u.nome as criado_por_nome');
  if (!ehAdmin(req)) q.where((w) => w.whereNull('c.filial_id').orWhereIn('c.filial_id', req.usuario.filiais));
  return q;
}

function exigirPodePublicar(req, filialId) {
  if (filialId === null) {
    if (!ehAdmin(req)) throw new ErroDeNegocio(403, 'Só o administrador publica campanha para todas as filiais');
  } else {
    exigirFilial(req, filialId);
  }
}

async function filialDoCorpo(trx, valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (!idValido(valor) || !(await trx('filiais').where({ id: Number(valor) }).first('id'))) throw new ErroDeNegocio(400, 'Filial não encontrada');
  return Number(valor);
}

module.exports = {
  // GET /campanhas/vigentes?filial_id= — o que aparece na página inicial
  async vigentes(req, res) {
    const d = hoje();
    const q = visiveis(req).where('c.ativa', true).where('c.inicio', '<=', d).where((w) => w.whereNull('c.fim').orWhere('c.fim', '>=', d))
      .orderBy([{ column: 'c.inicio', order: 'desc' }, { column: 'c.id', order: 'desc' }]);
    if (req.query.filial_id) {
      if (!idValido(req.query.filial_id)) throw new ErroDeNegocio(400, 'filial_id inválido');
      q.where((w) => w.whereNull('c.filial_id').orWhere('c.filial_id', Number(req.query.filial_id)));
    }
    return res.json(await q);
  },

  // GET /campanhas — todas (para a gestão)
  async index(req, res) {
    return res.json(await visiveis(req).orderBy([{ column: 'c.inicio', order: 'desc' }, { column: 'c.id', order: 'desc' }]));
  },

  // POST /campanhas { titulo, texto?, link?, filial_id?, inicio?, fim?, imagem? (base64) }
  async create(req, res) {
    const b = req.body || {};
    const titulo = texto(b.titulo, 150);
    if (!titulo) throw new ErroDeNegocio(400, 'titulo é obrigatório');
    const inicio = data(b.inicio, 'Data de início') || hoje();
    const fim = data(b.fim, 'Data de fim');
    if (fim && fim < inicio) throw new ErroDeNegocio(400, 'A data de fim não pode ser antes do início');
    const nova = await knex.transaction(async (trx) => {
      const filial_id = await filialDoCorpo(trx, b.filial_id);
      exigirPodePublicar(req, filial_id);
      let imagem_id = null;
      if (b.imagem) {
        imagem_id = (await salvarArquivo(trx, req, { base64: b.imagem, contexto: 'campanha', tipos: TIPOS_IMAGEM, maxBytes: MAX_IMAGEM, filial_id })).id;
      }
      const [c] = await trx('campanhas').insert({
        titulo, texto: texto(b.texto, 1000), link: link(b.link), imagem_id, filial_id, inicio, fim, criado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'criar_campanha', tabela: 'campanhas', registro_id: c.id, filial_id, depois: c });
      return c;
    });
    return res.status(201).json(nova);
  },

  // PUT /campanhas/:id { titulo?, texto?, link?, inicio?, fim?, ativa?, imagem? (base64), remover_imagem? }
  async update(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const c = idValido(req.params.id) && await trx('campanhas').where({ id: Number(req.params.id) }).forUpdate().first();
      if (!c || (c.filial_id !== null && !ehAdmin(req) && !req.usuario.filiais.includes(c.filial_id))) throw new ErroDeNegocio(404, 'Campanha não encontrada');
      exigirPodePublicar(req, c.filial_id);
      const d = {};
      if (b.titulo !== undefined) { d.titulo = texto(b.titulo, 150); if (!d.titulo) throw new ErroDeNegocio(400, 'titulo não pode ser vazio'); }
      if (b.texto !== undefined) d.texto = texto(b.texto, 1000);
      if (b.link !== undefined) d.link = link(b.link);
      if (b.inicio !== undefined) { d.inicio = data(b.inicio, 'Data de início'); if (!d.inicio) throw new ErroDeNegocio(400, 'Data de início é obrigatória'); }
      if (b.fim !== undefined) d.fim = data(b.fim, 'Data de fim');
      if (b.ativa !== undefined) { if (typeof b.ativa !== 'boolean') throw new ErroDeNegocio(400, 'ativa deve ser true ou false'); d.ativa = b.ativa; }
      if (b.remover_imagem === true) d.imagem_id = null;
      if (b.imagem) {
        d.imagem_id = (await salvarArquivo(trx, req, { base64: b.imagem, contexto: 'campanha', tipos: TIPOS_IMAGEM, maxBytes: MAX_IMAGEM, filial_id: c.filial_id })).id;
      }
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const inicio = d.inicio || c.inicio;
      const fim = d.fim !== undefined ? d.fim : c.fim;
      if (fim && String(fim) < String(inicio)) throw new ErroDeNegocio(400, 'A data de fim não pode ser antes do início');
      const [novo] = await trx('campanhas').where({ id: c.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_campanha', tabela: 'campanhas', registro_id: c.id, filial_id: c.filial_id, antes: c, depois: novo });
      return novo;
    });
    return res.json(depois);
  }
};
