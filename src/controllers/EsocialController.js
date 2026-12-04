// eSocial SST: configuração da filial, geração dos eventos S-2210, S-2220 e S-2240 (XML guardado com a impressão
// digital), retificação, retorno do envio (enviado, aceito com recibo, rejeitado) e pendências.
// S-2220 (ASO) é dado de saúde: gerar, baixar e informar retorno só com o perfil de saúde (ou a matriz).
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { podeAcessarFilial, noEscopo } = require('../utils/escopo');
const { hoje, dataValida, dataLocal } = require('../utils/datas');
const { idValido, UFS } = require('../utils/validacao');
const { sha256 } = require('../utils/hash');
const { paginar } = require('../utils/paginacao');
const { lerDataBase, filtrarPendencias, lerDias } = require('../services/historico');
const { prazoCat } = require('../services/ocorrencias');
const E = require('../services/esocial');

const PODE_SAUDE = ['admin', 'saude'];
const CAMPOS_CONFIG = ['resp_monit_nome', 'resp_monit_cpf', 'resp_monit_crm', 'resp_monit_uf', 'resp_reg_nome', 'resp_reg_cpf', 'resp_reg_ide_oc', 'resp_reg_dsc_oc', 'resp_reg_nr_oc', 'resp_reg_uf'];

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}
function exigirSaude(req, tipo) {
  if (tipo === 'S-2220' && !PODE_SAUDE.includes(req.usuario.perfil)) throw new ErroDeNegocio(403, 'S-2220 tem dados do ASO: só o perfil de saúde');
}

async function configDa(db, filialId) {
  return db('esocial_config').where({ filial_id: filialId }).first();
}

// Próximo sequencial do Id no mesmo segundo
async function novoId(trx, cnpj) {
  const agora = new Date();
  const prefixo = E.idEvento(cnpj, agora, 0).slice(0, 31);
  const { n } = await trx('esocial_eventos').where('id_evento', 'like', `${prefixo}%`).count('* as n').first();
  return E.idEvento(cnpj, agora, Number(n) + 1);
}

async function eventoNoEscopo(db, req, id) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Evento não encontrado');
  const e = await db('esocial_eventos').where({ id: Number(id) }).first();
  if (!e || !podeAcessarFilial(req, e.filial_id)) throw new ErroDeNegocio(404, 'Evento não encontrado');
  return e;
}

async function carregarEvento(db, e) {
  const retornos = await db('esocial_retornos as r').join('usuarios as u', 'u.id', 'r.registrado_por').where('r.evento_id', e.id).orderBy('r.id')
    .select('r.id', 'r.situacao', 'r.recibo', 'r.mensagem', 'r.created_at', 'u.nome as registrado_por');
  const { xml, ...resto } = e;
  return { ...resto, retornos, situacao: retornos.length ? retornos[retornos.length - 1].situacao : 'gerado' };
}

const SITUACAO_FIXA = /^[A-Z]\d{2,3}$/;

module.exports = {
  // GET /esocial/config/:filial_id
  async config(req, res) {
    if (!idValido(req.params.filial_id) || !podeAcessarFilial(req, req.params.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
    const c = await configDa(knex, Number(req.params.filial_id));
    return res.json(c || null);
  },

  // PUT /esocial/config/:filial_id { tp_amb, inicio_obrigatoriedade, resp_monit_*, resp_reg_* } — gestão
  async salvarConfig(req, res) {
    const b = req.body || {};
    if (!idValido(req.params.filial_id) || !podeAcessarFilial(req, req.params.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
    const filialId = Number(req.params.filial_id);
    const d = {};
    if (b.tp_amb !== undefined) {
      if (![1, 2].includes(b.tp_amb)) throw new ErroDeNegocio(400, 'tp_amb deve ser 1 (produção) ou 2 (produção restrita)');
      d.tp_amb = b.tp_amb;
    }
    if (b.inicio_obrigatoriedade !== undefined) {
      if (!dataValida(b.inicio_obrigatoriedade)) throw new ErroDeNegocio(400, 'inicio_obrigatoriedade no formato AAAA-MM-DD');
      d.inicio_obrigatoriedade = b.inicio_obrigatoriedade;
    }
    for (const c of CAMPOS_CONFIG) {
      if (b[c] === undefined) continue;
      let v = b[c] === null ? null : String(b[c]).trim();
      if (v && /_cpf$/.test(c)) {
        v = v.replace(/\D/g, '');
        if (v.length !== 11) throw new ErroDeNegocio(400, `${c}: CPF com 11 dígitos`);
      }
      if (v && /_uf$/.test(c) && !UFS.includes(v.toUpperCase())) throw new ErroDeNegocio(400, `${c}: UF inválida`);
      if (v && /_uf$/.test(c)) v = v.toUpperCase();
      if (c === 'resp_reg_ide_oc' && v !== null) {
        if (![1, 4, 9].includes(Number(v))) throw new ErroDeNegocio(400, 'resp_reg_ide_oc deve ser 1 (CRM), 4 (CREA) ou 9 (outro)');
        v = Number(v);
      }
      if (typeof v === 'string' && v.length > (c.endsWith('_nome') ? 160 : 20)) throw new ErroDeNegocio(400, `${c}: muito longo`);
      d[c] = v || null;
    }
    const salvo = await knex.transaction(async (trx) => {
      const atual = await trx('esocial_config').where({ filial_id: filialId }).forUpdate().first();
      if (!atual && !d.inicio_obrigatoriedade) throw new ErroDeNegocio(400, 'Informe inicio_obrigatoriedade (a partir de quando a filial envia os eventos de SST)');
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [c] = atual
        ? await trx('esocial_config').where({ id: atual.id }).update({ ...d, atualizado_por: req.usuario.id, updated_at: trx.fn.now() }).returning('*')
        : await trx('esocial_config').insert({ filial_id: filialId, ...d, atualizado_por: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'configurar_esocial', tabela: 'esocial_config', registro_id: c.id, filial_id: filialId, antes: atual || null, depois: c });
      return c;
    });
    return res.json(salvo);
  },

  // GET /esocial/eventos?filial_id=&tipo=&funcionario_id= (paginação opcional; sem o XML)
  async index(req, res) {
    const q = noEscopo(knex('esocial_eventos as e'), req, 'e.filial_id').join('funcionarios as f', 'f.id', 'e.funcionario_id').join('filiais as fi', 'fi.id', 'e.filial_id')
      .orderBy('e.id', 'desc')
      .select('e.id', 'e.filial_id', 'fi.nome as filial', 'e.tipo', 'e.origem_tipo', 'e.origem_id', 'e.funcionario_id', 'f.nome as funcionario', 'e.id_evento', 'e.ind_retif',
        'e.retifica_id', 'e.data_referencia', 'e.prazo', 'e.hash_xml', 'e.created_at',
        knex.raw('(select r.situacao from esocial_retornos r where r.evento_id = e.id order by r.id desc limit 1) as situacao'),
        knex.raw('(select r.recibo from esocial_retornos r where r.evento_id = e.id and r.situacao = \'aceito\' order by r.id desc limit 1) as recibo'));
    for (const c of ['filial_id', 'tipo', 'funcionario_id']) if (req.query[c]) q.where(`e.${c}`, req.query[c]);
    return res.json((await paginar(q, req, res, { limiteAntigo: 500 })).map((e) => ({ ...e, situacao: e.situacao || 'gerado' })));
  },

  async show(req, res) {
    return res.json(await carregarEvento(knex, await eventoNoEscopo(knex, req, req.params.id)));
  },

  // GET /esocial/eventos/:id/xml
  async baixarXml(req, res) {
    const e = await eventoNoEscopo(knex, req, req.params.id);
    exigirSaude(req, e.tipo);
    await auditar(knex, req, { acao: 'baixar_xml_esocial', tabela: 'esocial_eventos', registro_id: e.id, filial_id: e.filial_id });
    res.set('X-Arquivo-SHA256', e.hash_xml);
    res.set('Content-Disposition', `attachment; filename="${e.tipo}-${e.id_evento}.xml"`);
    return res.type('application/xml').send(e.xml);
  },

  // POST /esocial/eventos { tipo, origem_id (vítima | ASO | funcionário), retificar_evento_id?,
  //   S-2210: tipo_cat? (inicial|reabertura|obito), cat_origem_recibo?; S-2220: exames? [{ codigo, data, ordem, observacao? }];
  //   S-2240: avaliacoes? { [codigo]: {...} }, epis? [CA], epi_compl? { medProtecao, condFuncto, usoInint, przValid, periodicTroca, higienizacao } }
  async gerar(req, res) {
    const b = req.body || {};
    if (!E.TIPOS[b.tipo]) throw new ErroDeNegocio(400, `tipo deve ser: ${Object.keys(E.TIPOS).join(', ')}`);
    exigirSaude(req, b.tipo);
    if (!idValido(b.origem_id)) throw new ErroDeNegocio(400, 'Informe origem_id');
    const origemId = Number(b.origem_id);
    const criado = await knex.transaction(async (trx) => {
      // Dados, conferência e montagem por tipo
      let filialId; let funcionarioId; let dataRef; let prazo; let chave = null; let montar; let faltas; let cnpj;
      if (b.tipo === 'S-2210') {
        const v = await E.dadosVitima(trx, origemId);
        if (!v || !podeAcessarFilial(req, v.filial_id)) throw new ErroDeNegocio(404, 'Vítima não encontrada (precisa ser um empregado cadastrado)');
        if (v.status_ocorrencia === 'cancelada' || v.vinculo !== 'empregado' || !['acidente_tipico', 'acidente_trajeto', 'doenca_ocupacional'].includes(v.tipo_ocorrencia)) {
          throw new ErroDeNegocio(409, 'Esta vítima não gera CAT (ocorrência cancelada, não é empregado ou não é acidente/doença do trabalho)');
        }
        const tipoCat = b.tipo_cat || 'inicial';
        if (!E.TP_CAT[tipoCat]) throw new ErroDeNegocio(400, 'tipo_cat deve ser inicial, reabertura ou obito');
        if (tipoCat !== 'inicial' && !texto(b.cat_origem_recibo, 40)) throw new ErroDeNegocio(400, 'Reabertura ou óbito: informe cat_origem_recibo (recibo da CAT inicial)');
        if (tipoCat === 'obito' && !v.obito) throw new ErroDeNegocio(400, 'CAT de óbito: registre o óbito na vítima da ocorrência');
        filialId = v.filial_id; funcionarioId = v.funcionario_id; cnpj = v.cnpj; dataRef = dataLocal(v.data_hora); prazo = prazoCat(dataRef, v.obito);
        faltas = E.faltasS2210(v);
        montar = (o) => E.montarS2210(v, { ...o, tipoCat, catOrigemRecibo: texto(b.cat_origem_recibo, 40) });
      } else if (b.tipo === 'S-2220') {
        const a = await E.dadosAso(trx, origemId);
        if (!a || !podeAcessarFilial(req, a.filial_id)) throw new ErroDeNegocio(404, 'ASO não encontrado');
        if (await trx('aso_anulacoes').where({ aso_id: a.id }).first('id')) throw new ErroDeNegocio(409, 'ASO anulado');
        const cfg = await configDa(trx, a.filial_id);
        let exames = null;
        if (b.exames !== undefined) {
          if (!Array.isArray(b.exames) || !b.exames.length || b.exames.length > 99) throw new ErroDeNegocio(400, 'exames: lista de 1 a 99 exames { codigo, data, ordem }');
          exames = b.exames.map((x, i) => {
            if (!/^\d{4}$/.test(String(x && x.codigo))) throw new ErroDeNegocio(400, `Exame ${i + 1}: código da tabela 27 com 4 dígitos`);
            if (!dataValida(x.data) || x.data > a.data_exame) throw new ErroDeNegocio(400, `Exame ${i + 1}: data inválida ou depois do ASO`);
            if (x.ordem !== undefined && ![1, 2].includes(x.ordem)) throw new ErroDeNegocio(400, `Exame ${i + 1}: ordem 1 (referencial) ou 2 (sequencial)`);
            return { codigo: String(x.codigo), data: x.data, ordem: x.ordem || 1, observacao: texto(x.observacao, 999) };
          });
          if (!exames.some((x) => x.codigo === E.EXAME_CLINICO)) throw new ErroDeNegocio(400, `Inclua a avaliação clínica (código ${E.EXAME_CLINICO})`);
        }
        filialId = a.filial_id; funcionarioId = a.funcionario_id; cnpj = a.cnpj; dataRef = a.data_exame; prazo = E.dia15DoMesSeguinte(a.data_exame);
        faltas = E.faltasS2220(a, cfg);
        montar = (o) => E.montarS2220(a, cfg, { ...o, exames });
      } else {
        const f = await trx('funcionarios').where({ id: origemId }).first('id', 'filial_id', 'status');
        if (!f || !podeAcessarFilial(req, f.filial_id)) throw new ErroDeNegocio(404, 'Funcionário não encontrado');
        if (f.status !== 'Ativo') throw new ErroDeNegocio(409, 'Funcionário desligado');
        const [c] = await E.condicoes(trx, req, { funcionario_id: f.id });
        const cfg = await configDa(trx, c.filial_id);
        const temEpi = c.agentes.some((a) => a.epi_eficaz !== null);
        let epiCompl = null;
        if (temEpi) {
          if (!b.epi_compl || E.EPI_COMPL.some((k) => typeof b.epi_compl[k] !== 'boolean')) {
            throw new ErroDeNegocio(400, `Agente com EPI no LTCAT: informe epi_compl com ${E.EPI_COMPL.join(', ')} (true/false), conforme a NR-6`);
          }
          epiCompl = b.epi_compl;
        }
        const epis = Array.isArray(b.epis) ? b.epis.map((x) => String(x).trim()).filter(Boolean).slice(0, 50) : [];
        if (epis.some((ca) => !/^\d{1,12}$/.test(ca))) throw new ErroDeNegocio(400, 'epis: números de CA');
        filialId = c.filial_id; funcionarioId = f.id; cnpj = c.cnpj; chave = c.chave;
        dataRef = [c.inicio, cfg && cfg.inicio_obrigatoriedade].filter(Boolean).sort().pop();
        prazo = E.dia15DoMesSeguinte(dataRef);
        faltas = E.faltasS2240(c, cfg);
        montar = (o) => E.montarS2240(c, cfg, { ...o, dtIni: dataRef, avaliacoes: b.avaliacoes || {}, epis, epiCompl });
      }
      const cfg = await configDa(trx, filialId);
      if (!cfg) throw new ErroDeNegocio(409, 'Configure o eSocial da filial antes (PUT /esocial/config/:filial_id)');
      if (faltas.length) throw new ErroDeNegocio(400, `Faltam dados para o ${b.tipo}`, { faltas });

      // Retificação: de um evento aceito da mesma obrigação
      let indRetif = 1; let nrRecibo = null; let retificaId = null;
      if (b.retificar_evento_id !== undefined && b.retificar_evento_id !== null) {
        const orig = await eventoNoEscopo(trx, req, b.retificar_evento_id);
        if (orig.tipo !== b.tipo || orig.funcionario_id !== funcionarioId || (b.tipo !== 'S-2240' && orig.origem_id !== origemId)) throw new ErroDeNegocio(400, 'Retificação: o evento original é de outra obrigação');
        const aceito = await trx('esocial_retornos').where({ evento_id: orig.id, situacao: 'aceito' }).orderBy('id', 'desc').first('recibo');
        if (!aceito) throw new ErroDeNegocio(409, 'Só se retifica evento aceito (com recibo)');
        indRetif = 2; nrRecibo = aceito.recibo; retificaId = orig.id;
        if (b.tipo === 'S-2240') { dataRef = orig.data_referencia; prazo = orig.prazo; }
      }
      const idEvento = await novoId(trx, cnpj);
      const conteudo = montar({ id: idEvento, tpAmb: cfg.tp_amb, indRetif, nrRecibo });
      const [e] = await trx('esocial_eventos').insert({
        filial_id: filialId, tipo: b.tipo, origem_tipo: E.ORIGEM[b.tipo], origem_id: origemId, funcionario_id: funcionarioId, id_evento: idEvento,
        ind_retif: indRetif, retifica_id: retificaId, data_referencia: dataRef, prazo, chave_condicao: chave, xml: conteudo, hash_xml: sha256(conteudo), gerado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'gerar_evento_esocial', tabela: 'esocial_eventos', registro_id: e.id, filial_id: filialId, depois: { ...e, xml: undefined } });
      return e;
    });
    return res.status(201).json({ ...(await carregarEvento(knex, criado)), xml: criado.xml });
  },

  // POST /esocial/eventos/:id/retorno { situacao: enviado|aceito|rejeitado, recibo? (aceito), mensagem? (rejeitado) }
  async retorno(req, res) {
    const b = req.body || {};
    if (!E.RETORNOS[b.situacao]) throw new ErroDeNegocio(400, `situacao deve ser: ${Object.keys(E.RETORNOS).join(', ')}`);
    const recibo = texto(b.recibo, 40);
    if (b.situacao === 'aceito' && !/^[0-9.\-]{10,40}$/.test(recibo || '')) throw new ErroDeNegocio(400, 'Aceito: informe o número do recibo');
    const mensagem = texto(b.mensagem, 2000);
    if (b.situacao === 'rejeitado' && !mensagem) throw new ErroDeNegocio(400, 'Rejeitado: informe a mensagem de erro do eSocial');
    const r = await knex.transaction(async (trx) => {
      const e = await eventoNoEscopo(trx, req, req.params.id);
      exigirSaude(req, e.tipo);
      await trx.raw('select id from esocial_eventos where id = ? for update', [e.id]);
      const ultimo = await trx('esocial_retornos').where({ evento_id: e.id }).orderBy('id', 'desc').first();
      if (ultimo && ultimo.situacao !== 'enviado') throw new ErroDeNegocio(409, `Evento já ${ultimo.situacao}: gere um novo (ou uma retificação)`);
      if (ultimo && b.situacao === 'enviado') throw new ErroDeNegocio(409, 'Evento já marcado como enviado');
      const [novo] = await trx('esocial_retornos').insert({ evento_id: e.id, situacao: b.situacao, recibo: b.situacao === 'aceito' ? recibo : null, mensagem, registrado_por: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'retorno_esocial', tabela: 'esocial_retornos', registro_id: novo.id, filial_id: e.filial_id, depois: novo });
      // CAT aceita (original): fica registrada na ocorrência com o recibo
      if (e.tipo === 'S-2210' && b.situacao === 'aceito' && e.ind_retif === 1) {
        const tpCat = Number((/<tpCat>(\d)<\/tpCat>/.exec(e.xml) || [])[1]);
        const tipo = { 1: 'inicial', 2: 'reabertura', 3: 'obito' }[tpCat];
        const [cat] = await trx('cats').insert({ vitima_id: e.origem_id, filial_id: e.filial_id, tipo, numero: recibo, data_emissao: hoje(), emitente: 'empregador',
          observacao: `S-2210 ${e.id_evento}`, registrado_por: req.usuario.id }).returning('*');
        await auditar(trx, req, { acao: 'registrar_cat', tabela: 'cats', registro_id: cat.id, filial_id: e.filial_id, depois: cat });
      }
      return novo;
    });
    return res.status(201).json(r);
  },

  // GET /esocial/pendencias?filial_id=&tipo=&situacao=&todas=&dias=30&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    let itens = await E.situacaoEsocial(knex, req, req.query, { dias: lerDias(req.query, 'dias', 30), dataBase });
    if (req.query.tipo) itens = itens.filter((i) => i.tipo === req.query.tipo);
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, E.SITUACOES, req.query) });
  }
};
