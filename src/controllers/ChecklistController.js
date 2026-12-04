// Inspeções configuráveis (checklists): modelos com itens (globais = matriz; da filial = gestão), rotinas
// por local com periodicidade e responsável, inspeções feitas (com fotos e código de verificação),
// anulação, pendências e ligação com o plano de ação (origem "inspecao").
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { podeAcessarFilial, noEscopo, ehAdmin } = require('../utils/escopo');
const { hoje, dataValida, somarDias } = require('../utils/datas');
const { idValido } = require('../utils/validacao');
const { salvarArquivo } = require('../utils/arquivos');
const { gerarCodigo } = require('../utils/codigo');
const { hashCanonico } = require('../utils/hash');
const { paginar } = require('../utils/paginacao');
const { lerDataBase, filtrarPendencias, lerDias } = require('../services/historico');
const C = require('../services/checklists');

const MAX_ITENS = 200;
const MAX_FOTO = 8 * 1024 * 1024;
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}
function periodicidade(valor, { obrigatoria = false } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatoria) throw new ErroDeNegocio(400, 'Informe periodicidade_dias (1 a 730)');
    return null;
  }
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1 || n > 730) throw new ErroDeNegocio(400, 'periodicidade_dias deve ser um número inteiro de 1 a 730');
  return n;
}
function booleano(valor, nome) {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'boolean') throw new ErroDeNegocio(400, `${nome} deve ser true ou false`);
  return valor;
}

// Itens do modelo: [{ texto, critico?, orientacao? }]; o id de cada item é a posição (i1, i2...) desta versão
function lerItens(lista) {
  if (!Array.isArray(lista) || !lista.length) throw new ErroDeNegocio(400, 'Informe os itens do checklist (lista com pelo menos 1 item)');
  if (lista.length > MAX_ITENS) throw new ErroDeNegocio(400, `Máximo de ${MAX_ITENS} itens por checklist`);
  return lista.map((it, n) => {
    const t = texto(it && it.texto, 300);
    if (!t) throw new ErroDeNegocio(400, `Item ${n + 1}: informe o texto`);
    return { id: `i${n + 1}`, texto: t, critico: booleano(it.critico, `item ${n + 1}: critico`) || false, orientacao: texto(it.orientacao, 500) };
  });
}

async function modeloVisivel(db, req, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Modelo não encontrado');
  const q = db('checklist_modelos').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const m = await q.first();
  if (!m || (m.filial_id !== null && !podeAcessarFilial(req, m.filial_id))) throw new ErroDeNegocio(404, 'Modelo não encontrado');
  return m;
}
// Modelo global só a matriz altera; modelo da filial, a gestão da filial (a rota já exige gestão)
function podeAlterarModelo(req, m) {
  if (m.filial_id === null && !ehAdmin(req)) throw new ErroDeNegocio(403, 'Modelo global: só a matriz altera');
}

async function rotinaNoEscopo(db, req, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Rotina não encontrada');
  const q = db('checklist_rotinas').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const r = await q.first();
  if (!r || !podeAcessarFilial(req, r.filial_id)) throw new ErroDeNegocio(404, 'Rotina não encontrada');
  return r;
}

async function inspecaoNoEscopo(db, req, id) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Inspeção não encontrada');
  const i = await db('checklist_inspecoes').where({ id: Number(id) }).first();
  if (!i || !podeAcessarFilial(req, i.filial_id)) throw new ErroDeNegocio(404, 'Inspeção não encontrada');
  return i;
}

// Setor/prédio da filial e responsável (usuário ativo que atua na filial)
async function validarVinculos(trx, filialId, b) {
  const d = {};
  if (b.setor_id !== undefined) {
    if (b.setor_id === null) d.setor_id = null;
    else {
      const s = idValido(b.setor_id) && await trx('setores').where({ id: Number(b.setor_id), filial_id: filialId }).first('id');
      if (!s) throw new ErroDeNegocio(400, 'Setor não é desta filial');
      d.setor_id = s.id;
    }
  }
  if (b.predio_id !== undefined) {
    if (b.predio_id === null) d.predio_id = null;
    else {
      const p = idValido(b.predio_id) && await trx('predios').where({ id: Number(b.predio_id), filial_id: filialId }).first('id');
      if (!p) throw new ErroDeNegocio(400, 'Prédio não é desta filial');
      d.predio_id = p.id;
    }
  }
  if (b.responsavel_id !== undefined) {
    if (b.responsavel_id === null) d.responsavel_id = null;
    else {
      const u = idValido(b.responsavel_id) && await trx('usuarios').where({ id: Number(b.responsavel_id), ativo: true }).first('id', 'perfil');
      const naFilial = u && (u.perfil === 'admin' || await trx('usuario_filiais').where({ usuario_id: u.id, filial_id: filialId }).first('usuario_id'));
      if (!naFilial) throw new ErroDeNegocio(400, 'Responsável não encontrado ou sem acesso a esta filial');
      d.responsavel_id = u.id;
    }
  }
  return d;
}

async function carregarInspecao(db, i) {
  const anulacao = await db('checklist_inspecao_anulacoes').where({ inspecao_id: i.id }).first('motivo', 'created_at');
  const inspetor = await db('usuarios').where({ id: i.inspetor_id }).first('nome');
  const acoes = await db('acoes').where({ origem_tipo: 'inspecao', origem_id: i.id }).orderBy('id')
    .select('id', 'ano', 'sequencial', 'titulo', 'status', 'prazo');
  return { ...i, inspetor: inspetor && inspetor.nome, anulada: !!anulacao, anulacao: anulacao || null, acoes };
}

module.exports = {
  // ---------- Modelos ----------
  // GET /inspecoes/modelos?filial_id=&ativo= — globais e os das filiais que o usuário enxerga
  async modelos(req, res) {
    const q = knex('checklist_modelos as m').leftJoin('filiais as f', 'f.id', 'm.filial_id').orderBy([{ column: 'm.nome' }, { column: 'm.id' }])
      .select('m.*', 'f.nome as filial');
    if (!ehAdmin(req)) q.where((w) => w.whereNull('m.filial_id').orWhereIn('m.filial_id', req.usuario.filiais));
    if (req.query.filial_id) q.where((w) => w.whereNull('m.filial_id').orWhere('m.filial_id', req.query.filial_id));
    if (req.query.ativo !== undefined) q.where('m.ativo', req.query.ativo === 'true');
    return res.json(await q);
  },

  async modelo(req, res) {
    return res.json(await modeloVisivel(knex, req, req.params.id));
  },

  // POST /inspecoes/modelos { nome, itens, filial_id? (sem = global, só matriz), descricao?, periodicidade_dias? }
  async criarModelo(req, res) {
    const b = req.body || {};
    let filialId = null;
    if (b.filial_id !== undefined && b.filial_id !== null) {
      if (!idValido(b.filial_id) || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
      filialId = Number(b.filial_id);
    } else if (!ehAdmin(req)) throw new ErroDeNegocio(403, 'Modelo global: só a matriz cria. Informe filial_id para um modelo da filial');
    const nome = texto(b.nome, 120);
    if (!nome) throw new ErroDeNegocio(400, 'Informe o nome do modelo');
    const itens = lerItens(b.itens);
    const novo = await knex.transaction(async (trx) => {
      const [m] = await trx('checklist_modelos').insert({
        filial_id: filialId, nome, descricao: texto(b.descricao, 2000), periodicidade_dias: periodicidade(b.periodicidade_dias),
        itens: JSON.stringify(itens), criado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'criar_modelo_checklist', tabela: 'checklist_modelos', registro_id: m.id, filial_id: filialId, depois: m });
      return m;
    });
    return res.status(201).json(novo);
  },

  // PUT /inspecoes/modelos/:id { nome?, descricao?, periodicidade_dias?, itens? (nova versão), ativo? }
  async alterarModelo(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const m = await modeloVisivel(trx, req, req.params.id, { travar: true });
      podeAlterarModelo(req, m);
      const d = {};
      if (b.nome !== undefined) {
        d.nome = texto(b.nome, 120);
        if (!d.nome) throw new ErroDeNegocio(400, 'Informe o nome do modelo');
      }
      if (b.descricao !== undefined) d.descricao = texto(b.descricao, 2000);
      if (b.periodicidade_dias !== undefined) d.periodicidade_dias = periodicidade(b.periodicidade_dias);
      const ativo = booleano(b.ativo, 'ativo');
      if (ativo !== undefined) d.ativo = ativo;
      if (b.itens !== undefined) {
        const itens = lerItens(b.itens);
        if (hashCanonico(itens) !== hashCanonico(m.itens)) { d.itens = JSON.stringify(itens); d.versao = m.versao + 1; }
      }
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [novo] = await trx('checklist_modelos').where({ id: m.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_modelo_checklist', tabela: 'checklist_modelos', registro_id: m.id, filial_id: m.filial_id, antes: m, depois: novo });
      return novo;
    });
    return res.json(depois);
  },

  // ---------- Rotinas ----------
  // GET /inspecoes/rotinas?filial_id=&modelo_id=&ativo=
  async rotinas(req, res) {
    const q = noEscopo(knex('checklist_rotinas as r'), req, 'r.filial_id').join('filiais as f', 'f.id', 'r.filial_id')
      .join('checklist_modelos as m', 'm.id', 'r.modelo_id').leftJoin('usuarios as u', 'u.id', 'r.responsavel_id')
      .orderBy([{ column: 'f.nome' }, { column: 'm.nome' }, { column: 'r.local_descricao' }])
      .select('r.*', 'f.nome as filial', 'm.nome as modelo', 'u.nome as responsavel');
    for (const c of ['filial_id', 'modelo_id']) if (req.query[c]) q.where(`r.${c}`, req.query[c]);
    if (req.query.ativo !== undefined) q.where('r.ativo', req.query.ativo === 'true');
    return res.json(await q);
  },

  // POST /inspecoes/rotinas { modelo_id, filial_id, local_descricao, periodicidade_dias? (padrão: a do modelo), setor_id?, predio_id?, responsavel_id?, inicio? }
  async criarRotina(req, res) {
    const b = req.body || {};
    if (!idValido(b.filial_id) || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
    const local = texto(b.local_descricao, 200);
    if (!local) throw new ErroDeNegocio(400, 'Informe o local (local_descricao)');
    if (b.inicio !== undefined && !dataValida(b.inicio)) throw new ErroDeNegocio(400, 'inicio no formato AAAA-MM-DD');
    const nova = await knex.transaction(async (trx) => {
      const filialId = Number(b.filial_id);
      const m = await modeloVisivel(trx, req, b.modelo_id);
      if (m.filial_id !== null && m.filial_id !== filialId) throw new ErroDeNegocio(400, 'Modelo é de outra filial');
      if (!m.ativo) throw new ErroDeNegocio(409, 'Modelo inativo');
      const per = periodicidade(b.periodicidade_dias) || m.periodicidade_dias;
      if (!per) throw new ErroDeNegocio(400, 'Informe periodicidade_dias (o modelo não tem uma sugerida)');
      const vinculos = await validarVinculos(trx, filialId, b);
      const [r] = await trx('checklist_rotinas').insert({
        modelo_id: m.id, filial_id: filialId, local_descricao: local, periodicidade_dias: per, inicio: b.inicio || hoje(), ...vinculos, criado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'criar_rotina_checklist', tabela: 'checklist_rotinas', registro_id: r.id, filial_id: filialId, depois: r });
      return r;
    });
    return res.status(201).json(nova);
  },

  // PUT /inspecoes/rotinas/:id { local_descricao?, periodicidade_dias?, setor_id?, predio_id?, responsavel_id?, ativo? }
  async alterarRotina(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const r = await rotinaNoEscopo(trx, req, req.params.id, { travar: true });
      const d = await validarVinculos(trx, r.filial_id, b);
      if (b.local_descricao !== undefined) {
        d.local_descricao = texto(b.local_descricao, 200);
        if (!d.local_descricao) throw new ErroDeNegocio(400, 'Informe o local (local_descricao)');
      }
      if (b.periodicidade_dias !== undefined) d.periodicidade_dias = periodicidade(b.periodicidade_dias, { obrigatoria: true });
      const ativo = booleano(b.ativo, 'ativo');
      if (ativo !== undefined) d.ativo = ativo;
      // Reativada: o prazo volta a contar de hoje se não houver inspeção recente
      if (ativo === true && !r.ativo) d.inicio = hoje();
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [nova] = await trx('checklist_rotinas').where({ id: r.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_rotina_checklist', tabela: 'checklist_rotinas', registro_id: r.id, filial_id: r.filial_id, antes: r, depois: nova });
      return nova;
    });
    return res.json(depois);
  },

  // ---------- Inspeções ----------
  // GET /inspecoes?filial_id=&rotina_id=&modelo_id=&de=&ate=&com_nc=true (paginação opcional)
  async index(req, res) {
    const q = noEscopo(knex('checklist_inspecoes as i'), req, 'i.filial_id').join('filiais as f', 'f.id', 'i.filial_id')
      .join('usuarios as u', 'u.id', 'i.inspetor_id').leftJoin('checklist_inspecao_anulacoes as n', 'n.inspecao_id', 'i.id')
      .orderBy([{ column: 'i.data', order: 'desc' }, { column: 'i.id', order: 'desc' }])
      .select('i.id', 'i.rotina_id', 'i.modelo_id', 'i.modelo_nome', 'i.modelo_versao', 'i.filial_id', 'f.nome as filial', 'i.local_descricao', 'i.data',
        'i.data_hora', 'u.nome as inspetor', 'i.nao_conformidades', 'i.criticas', 'i.codigo_verificacao', knex.raw('(n.id is not null) as anulada'));
    for (const c of ['filial_id', 'rotina_id', 'modelo_id']) if (req.query[c]) q.where(`i.${c}`, req.query[c]);
    if (req.query.de) q.where('i.data', '>=', req.query.de);
    if (req.query.ate) q.where('i.data', '<=', req.query.ate);
    if (req.query.com_nc === 'true') q.where('i.nao_conformidades', '>', 0);
    return res.json(await paginar(q, req, res, { limiteAntigo: 500 }));
  },

  async show(req, res) {
    return res.json(await carregarInspecao(knex, await inspecaoNoEscopo(knex, req, req.params.id)));
  },

  // POST /inspecoes { rotina_id | (modelo_id, filial_id, local_descricao), data?, observacao?,
  //   respostas: [{ item_id, resposta: conforme|nao_conforme|na, observacao?, foto? }] } — todos os itens respondidos
  async create(req, res) {
    const b = req.body || {};
    const data = b.data === undefined ? hoje() : b.data;
    if (!dataValida(data) || data > hoje()) throw new ErroDeNegocio(400, 'data inválida ou futura');
    if (data < somarDias(hoje(), -30)) throw new ErroDeNegocio(400, 'data: só até 30 dias para trás');
    if (!Array.isArray(b.respostas)) throw new ErroDeNegocio(400, 'Informe respostas (uma para cada item do checklist)');
    const criada = await knex.transaction(async (trx) => {
      let rotina = null;
      let modelo;
      let filialId;
      let local;
      if (b.rotina_id !== undefined && b.rotina_id !== null) {
        rotina = await rotinaNoEscopo(trx, req, b.rotina_id, { travar: true });
        if (!rotina.ativo) throw new ErroDeNegocio(409, 'Rotina inativa');
        modelo = await trx('checklist_modelos').where({ id: rotina.modelo_id }).first();
        filialId = rotina.filial_id;
        local = rotina.local_descricao;
        if (await trx('checklist_inspecoes as i').leftJoin('checklist_inspecao_anulacoes as n', 'n.inspecao_id', 'i.id').whereNull('n.id')
          .where({ 'i.rotina_id': rotina.id, 'i.data': data }).first('i.id')) throw new ErroDeNegocio(409, 'Esta rotina já tem inspeção nesta data');
      } else {
        if (!idValido(b.filial_id) || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
        filialId = Number(b.filial_id);
        modelo = await modeloVisivel(trx, req, b.modelo_id);
        if (modelo.filial_id !== null && modelo.filial_id !== filialId) throw new ErroDeNegocio(400, 'Modelo é de outra filial');
        local = texto(b.local_descricao, 200);
        if (!local) throw new ErroDeNegocio(400, 'Inspeção avulsa: informe o local (local_descricao)');
      }
      if (!modelo.ativo) throw new ErroDeNegocio(409, 'Modelo inativo');

      const porItem = new Map();
      for (const r of b.respostas) {
        if (!r || typeof r.item_id !== 'string') throw new ErroDeNegocio(400, 'Cada resposta precisa de item_id');
        if (porItem.has(r.item_id)) throw new ErroDeNegocio(400, `Item ${r.item_id} respondido duas vezes`);
        porItem.set(r.item_id, r);
      }
      const desconhecido = [...porItem.keys()].find((k) => !modelo.itens.some((it) => it.id === k));
      if (desconhecido) throw new ErroDeNegocio(400, `Item ${desconhecido} não existe na versão ${modelo.versao} do modelo`);
      const itens = [];
      for (const it of modelo.itens) {
        const r = porItem.get(it.id);
        if (!r) throw new ErroDeNegocio(400, `Responda o item "${it.texto}" (${it.id})`);
        if (!C.RESPOSTAS[r.resposta]) throw new ErroDeNegocio(400, `Item ${it.id}: resposta deve ser ${Object.keys(C.RESPOSTAS).join(', ')}`);
        const observacao = texto(r.observacao, 1000);
        if (r.resposta === 'nao_conforme' && !observacao) throw new ErroDeNegocio(400, `Item ${it.id}: descreva a não conformidade (observacao)`);
        const foto = r.foto ? await salvarArquivo(trx, req, { base64: r.foto, contexto: 'inspecao_checklist', tipos: TIPOS_FOTO, maxBytes: MAX_FOTO, filial_id: filialId }) : null;
        itens.push({ ...it, resposta: r.resposta, observacao, foto_arquivo_id: foto ? foto.id : null, foto_sha256: foto ? foto.sha256 : null });
      }
      const ncs = itens.filter((it) => it.resposta === 'nao_conforme');
      const conteudo = { filial_id: filialId, rotina_id: rotina ? rotina.id : null, modelo_id: modelo.id, modelo_versao: modelo.versao,
        local_descricao: local, data, inspetor_id: req.usuario.id, itens, observacao: texto(b.observacao, 2000) };
      const [i] = await trx('checklist_inspecoes').insert({
        ...conteudo, itens: JSON.stringify(itens), modelo_nome: modelo.nome, nao_conformidades: ncs.length, criticas: ncs.filter((it) => it.critico).length,
        hash_conteudo: hashCanonico(conteudo), codigo_verificacao: gerarCodigo()
      }).returning('*');
      await auditar(trx, req, { acao: 'registrar_inspecao_checklist', tabela: 'checklist_inspecoes', registro_id: i.id, filial_id: filialId, depois: i });
      return i;
    });
    return res.status(201).json(await carregarInspecao(knex, criada));
  },

  // POST /inspecoes/:id/anular { motivo } — gestão
  async anular(req, res) {
    const motivo = texto(req.body && req.body.motivo);
    if (!motivo || motivo.length < 5) throw new ErroDeNegocio(400, 'Informe o motivo (pelo menos 5 caracteres)');
    const a = await knex.transaction(async (trx) => {
      const i = await inspecaoNoEscopo(trx, req, req.params.id);
      if (await trx('checklist_inspecao_anulacoes').where({ inspecao_id: i.id }).first('id')) throw new ErroDeNegocio(409, 'Inspeção já anulada');
      const [nova] = await trx('checklist_inspecao_anulacoes').insert({ inspecao_id: i.id, motivo, usuario_id: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'anular_inspecao_checklist', tabela: 'checklist_inspecoes', registro_id: i.id, filial_id: i.filial_id, antes: i, depois: nova });
      return nova;
    });
    return res.status(201).json(a);
  },

  // GET /inspecoes/:id/fotos/:item — foto de um item
  async foto(req, res) {
    const i = await inspecaoNoEscopo(knex, req, req.params.id);
    const item = i.itens.find((it) => it.id === req.params.item);
    if (!item || !item.foto_arquivo_id) throw new ErroDeNegocio(404, 'Foto não encontrada');
    const arquivo = await knex('arquivos').where({ id: item.foto_arquivo_id }).first();
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Arquivo-SHA256', arquivo.sha256);
    return res.type(arquivo.tipo_mime).send(arquivo.conteudo);
  },

  // GET /inspecoes/pendencias?filial_id=&situacao=&todas=&dias=30&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    const itens = await C.situacaoChecklists(knex, req, req.query, { dias: lerDias(req.query, 'dias', 30), dataBase });
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, C.SITUACOES, req.query) });
  }
};
