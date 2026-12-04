// NR-13: cadastro de caldeiras, vasos de pressão, tubulações e tanques (categoria calculada), prontuário,
// operadores, inspeções de segurança com relatório do PLH (registro de segurança), anulação e pendências.
const knex = require('../database/db');
const { ErroDeNegocio } = require('../utils/erros');
const { auditar } = require('../utils/auditoria');
const { podeAcessarFilial, noEscopo } = require('../utils/escopo');
const { hoje, dataValida, somarMeses } = require('../utils/datas');
const { idValido } = require('../utils/validacao');
const { salvarArquivo } = require('../utils/arquivos');
const { lerDataBase, filtrarPendencias, lerDias } = require('../services/historico');
const N = require('../services/nr13');

const MAX_ARQUIVO = 10 * 1024 * 1024;

function texto(valor, max = 2000) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  if (t.length > max) throw new ErroDeNegocio(400, `Texto muito longo (máximo ${max} caracteres)`);
  return t.length ? t : null;
}
function numero(valor, nome, { min = 0, max = 1e9, inteiro = false } = {}) {
  if (valor === undefined || valor === null || valor === '') return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max || (inteiro && !Number.isInteger(n))) throw new ErroDeNegocio(400, `${nome} inválido`);
  return n;
}
function booleano(valor, nome) {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'boolean') throw new ErroDeNegocio(400, `${nome} deve ser true ou false`);
  return valor;
}

async function equipamentoNoEscopo(db, req, id, { travar = false } = {}) {
  if (!idValido(id)) throw new ErroDeNegocio(404, 'Equipamento não encontrado');
  const q = db('nr13_equipamentos').where({ id: Number(id) });
  if (travar) q.forUpdate();
  const e = await q.first();
  if (!e || !podeAcessarFilial(req, e.filial_id)) throw new ErroDeNegocio(404, 'Equipamento não encontrado');
  return e;
}

async function validarOperadores(trx, filialId, lista) {
  if (lista === undefined) return undefined;
  if (!Array.isArray(lista)) throw new ErroDeNegocio(400, 'operadores deve ser uma lista de ids de funcionários');
  const ids = [...new Set(lista.map(Number))];
  if (ids.some((i) => !idValido(i))) throw new ErroDeNegocio(400, 'operadores deve ser uma lista de ids de funcionários');
  const achados = ids.length ? (await trx('funcionarios').whereIn('id', ids).where({ filial_id: filialId, status: 'Ativo' }).pluck('id')).map(Number) : [];
  if (achados.length !== ids.length) throw new ErroDeNegocio(400, 'Operador não encontrado nesta filial ou desligado');
  return ids;
}

async function validarLigacoes(trx, filialId, lista, proprioId = null) {
  if (lista === undefined) return undefined;
  if (!Array.isArray(lista)) throw new ErroDeNegocio(400, 'ligada_a deve ser uma lista de ids de vasos ou caldeiras');
  const ids = [...new Set(lista.map(Number))].filter((i) => i !== proprioId);
  const achados = ids.length ? (await trx('nr13_equipamentos').whereIn('id', ids).where({ filial_id: filialId }).whereIn('tipo', ['caldeira', 'vaso_pressao']).pluck('id')).map(Number) : [];
  if (achados.length !== ids.length) throw new ErroDeNegocio(400, 'ligada_a: só vasos de pressão ou caldeiras desta filial');
  return ids;
}

// Categoria e campos técnicos conforme o tipo
function dadosTecnicos(tipo, b, atual = {}) {
  const d = {};
  for (const [campo, nome] of [['pmta_kpa', 'pmta_kpa'], ['pressao_operacao_kpa', 'pressao_operacao_kpa'], ['volume_m3', 'volume_m3']]) {
    const v = numero(b[campo], nome);
    if (v !== null || b[campo] === null) d[campo] = v;
  }
  if (b.classe_fluido !== undefined) {
    if (b.classe_fluido !== null && !N.CLASSES_FLUIDO[b.classe_fluido]) throw new ErroDeNegocio(400, 'classe_fluido deve ser A, B, C ou D');
    d.classe_fluido = b.classe_fluido;
  }
  for (const c of ['recuperacao_alcalis', 'possui_sgc', 'possui_sis', 'producao_seriada_ocp']) {
    const v = booleano(b[c], c);
    if (v !== undefined) d[c] = v;
  }
  const prazo = numero(b.prazo_meses, 'prazo_meses', { min: 1, max: 240, inteiro: true });
  if (prazo !== null || b.prazo_meses === null) d.prazo_meses = prazo;
  const m = { ...atual, ...d };
  if (tipo === 'caldeira') {
    d.categoria = N.categoriaCaldeira(m.pressao_operacao_kpa);
    if (!d.categoria) throw new ErroDeNegocio(400, 'Caldeira: informe pressao_operacao_kpa acima de 60 kPa (abaixo disso não é caldeira da NR-13)');
  } else if (tipo === 'vaso_pressao') {
    if (!m.classe_fluido || !(m.pressao_operacao_kpa > 0) || !(m.volume_m3 > 0)) throw new ErroDeNegocio(400, 'Vaso de pressão: informe classe_fluido, pressao_operacao_kpa e volume_m3 (para a categoria da Tabela 1)');
    d.categoria = N.categoriaVaso(m.classe_fluido, m.pressao_operacao_kpa, m.volume_m3);
  } else if (tipo === 'tanque') {
    if (!m.prazo_meses) throw new ErroDeNegocio(400, 'Tanque: informe prazo_meses do programa de inspeção (13.7.3.2)');
  }
  return d;
}

async function carregar(db, req, e) {
  const inspecoes = await db('nr13_inspecoes as i').leftJoin('nr13_inspecao_anulacoes as n', 'n.inspecao_id', 'i.id').where('i.equipamento_id', e.id)
    .orderBy([{ column: 'i.data_inspecao', order: 'desc' }, { column: 'i.id', order: 'desc' }])
    .select('i.*', knex.raw('(n.id is not null) as anulada'), 'n.motivo as anulacao_motivo');
  const filial = await db('filiais').where({ id: e.filial_id }).first('possui_spie');
  const ligados = (e.ligada_a || []).length ? await db('nr13_equipamentos').whereIn('id', e.ligada_a) : [];
  const situacao = (await N.situacaoNr13(db, req, { filial_id: e.filial_id })).filter((i) => i.equipamento_id === e.id);
  return { ...e, possui_spie: filial.possui_spie, prazos_meses: N.prazosMeses(e, { spie: filial.possui_spie, equipamentos: ligados }), inspecoes, situacao };
}

module.exports = {
  // GET /nr13/equipamentos?filial_id=&tipo=&ativo=
  async index(req, res) {
    const q = noEscopo(knex('nr13_equipamentos as e'), req, 'e.filial_id').join('filiais as f', 'f.id', 'e.filial_id')
      .orderBy([{ column: 'f.nome' }, { column: 'e.identificacao' }]).select('e.*', 'f.nome as filial');
    for (const c of ['filial_id', 'tipo']) if (req.query[c]) q.where(`e.${c}`, req.query[c]);
    if (req.query.ativo !== undefined) q.where('e.ativo', req.query.ativo === 'true');
    return res.json(await q);
  },

  async show(req, res) {
    return res.json(await carregar(knex, req, await equipamentoNoEscopo(knex, req, req.params.id)));
  },

  // POST /nr13/equipamentos { filial_id, tipo, identificacao, ...dados técnicos, operadores?, ligada_a?, prontuario? }
  async create(req, res) {
    const b = req.body || {};
    if (!idValido(b.filial_id) || !podeAcessarFilial(req, b.filial_id)) throw new ErroDeNegocio(404, 'Filial não encontrada');
    if (!N.TIPOS[b.tipo]) throw new ErroDeNegocio(400, `tipo deve ser: ${Object.keys(N.TIPOS).join(', ')}`);
    const identificacao = texto(b.identificacao, 60);
    if (!identificacao) throw new ErroDeNegocio(400, 'Informe a identificação (TAG) do equipamento');
    const tecnicos = dadosTecnicos(b.tipo, b);
    if (b.data_instalacao !== undefined && b.data_instalacao !== null && !dataValida(b.data_instalacao)) throw new ErroDeNegocio(400, 'data_instalacao no formato AAAA-MM-DD');
    const novo = await knex.transaction(async (trx) => {
      const filialId = Number(b.filial_id);
      let predioId = null;
      if (b.predio_id) {
        const p = idValido(b.predio_id) && await trx('predios').where({ id: Number(b.predio_id), filial_id: filialId }).first('id');
        if (!p) throw new ErroDeNegocio(400, 'Prédio não é desta filial');
        predioId = p.id;
      }
      const operadores = (await validarOperadores(trx, filialId, b.operadores)) || [];
      const ligadaA = (await validarLigacoes(trx, filialId, b.ligada_a)) || [];
      if (b.tipo === 'tubulacao' && !ligadaA.length && !tecnicos.prazo_meses) throw new ErroDeNegocio(400, 'Tubulação: ligue a um vaso ou caldeira (ligada_a) ou informe prazo_meses');
      const prontuario = b.prontuario ? await salvarArquivo(trx, req, { base64: b.prontuario, contexto: 'nr13', tipos: ['application/pdf'], maxBytes: MAX_ARQUIVO, filial_id: filialId }) : null;
      const [e] = await trx('nr13_equipamentos').insert({
        filial_id: filialId, predio_id: predioId, tipo: b.tipo, identificacao, descricao: texto(b.descricao, 200), fabricante: texto(b.fabricante, 120),
        numero_serie: texto(b.numero_serie, 60), ano_fabricacao: numero(b.ano_fabricacao, 'ano_fabricacao', { min: 1900, max: Number(hoje().slice(0, 4)), inteiro: true }),
        data_instalacao: b.data_instalacao || null, ...tecnicos, operadores: JSON.stringify(operadores), ligada_a: JSON.stringify(ligadaA),
        prontuario_arquivo_id: prontuario ? prontuario.id : null, criado_por: req.usuario.id
      }).returning('*');
      await auditar(trx, req, { acao: 'criar_equipamento_nr13', tabela: 'nr13_equipamentos', registro_id: e.id, filial_id: e.filial_id, depois: e });
      return e;
    });
    return res.status(201).json(await carregar(knex, req, novo));
  },

  // PUT /nr13/equipamentos/:id — dados técnicos, operadores, ligações, prontuário, ativo (desativar/reativar)
  async update(req, res) {
    const b = req.body || {};
    const depois = await knex.transaction(async (trx) => {
      const e = await equipamentoNoEscopo(trx, req, req.params.id, { travar: true });
      const d = dadosTecnicos(e.tipo, b, e);
      if (e.tipo !== 'caldeira' && e.tipo !== 'vaso_pressao') delete d.categoria;
      for (const [c, max] of [['descricao', 200], ['fabricante', 120], ['numero_serie', 60]]) if (b[c] !== undefined) d[c] = texto(b[c], max);
      const operadores = await validarOperadores(trx, e.filial_id, b.operadores);
      if (operadores) d.operadores = JSON.stringify(operadores);
      const ligadaA = await validarLigacoes(trx, e.filial_id, b.ligada_a, e.id);
      if (ligadaA) d.ligada_a = JSON.stringify(ligadaA);
      if (b.prontuario) d.prontuario_arquivo_id = (await salvarArquivo(trx, req, { base64: b.prontuario, contexto: 'nr13', tipos: ['application/pdf'], maxBytes: MAX_ARQUIVO, filial_id: e.filial_id })).id;
      const ativo = booleano(b.ativo, 'ativo');
      if (ativo === false && e.ativo) { d.ativo = false; d.inativo_desde = hoje(); }
      if (ativo === true && !e.ativo) {
        d.ativo = true;
        // Parado além do limite: só volta a operar depois da inspeção extraordinária
        if (e.inativo_desde && somarMeses(e.inativo_desde, N.MESES_INATIVO[e.tipo]) < hoje()) d.requer_extraordinaria = true;
        d.inativo_desde = null;
      }
      if (!Object.keys(d).length) throw new ErroDeNegocio(400, 'Nada para alterar');
      const [novo] = await trx('nr13_equipamentos').where({ id: e.id }).update({ ...d, updated_at: trx.fn.now() }).returning('*');
      await auditar(trx, req, { acao: 'alterar_equipamento_nr13', tabela: 'nr13_equipamentos', registro_id: e.id, filial_id: e.filial_id, antes: e, depois: novo });
      return novo;
    });
    return res.json(await carregar(knex, req, depois));
  },

  // POST /nr13/equipamentos/:id/inspecoes { tipo, data_inspecao, resultado, plh_nome, plh_registro, arquivo,
  //   exame_externo?, exame_interno?, teste_hidrostatico?, teste_valvulas?, avaliacao_integridade?, proxima_externa?, proxima_interna?, recomendacoes? }
  async inspecao(req, res) {
    const b = req.body || {};
    if (!N.TIPOS_INSPECAO[b.tipo]) throw new ErroDeNegocio(400, `tipo deve ser: ${Object.keys(N.TIPOS_INSPECAO).join(', ')}`);
    if (!dataValida(b.data_inspecao) || b.data_inspecao > hoje()) throw new ErroDeNegocio(400, 'data_inspecao inválida ou futura');
    if (!N.RESULTADOS[b.resultado]) throw new ErroDeNegocio(400, `resultado deve ser: ${Object.keys(N.RESULTADOS).join(', ')}`);
    const plh = texto(b.plh_nome, 160);
    const registro = texto(b.plh_registro, 60);
    if (!plh || !registro) throw new ErroDeNegocio(400, 'Informe o profissional legalmente habilitado (PLH) e o registro no conselho');
    if (!b.arquivo) throw new ErroDeNegocio(400, 'Anexe o relatório de inspeção em PDF');
    const exames = {};
    for (const c of ['exame_externo', 'exame_interno', 'teste_hidrostatico', 'teste_valvulas', 'avaliacao_integridade']) exames[c] = booleano(b[c], c) || false;
    if (b.tipo === 'teste_valvulas') exames.teste_valvulas = true;
    else if (!exames.exame_externo && !exames.exame_interno && !exames.teste_hidrostatico) throw new ErroDeNegocio(400, 'Marque o que foi feito: exame_externo, exame_interno ou teste_hidrostatico');
    if (b.tipo === 'inicial' && (!exames.exame_externo || !exames.exame_interno)) throw new ErroDeNegocio(400, 'A inspeção inicial compreende exame interno e externo (13.4.4.2 e 13.5.4.2)');
    for (const c of ['proxima_externa', 'proxima_interna']) {
      if (b[c] !== undefined && b[c] !== null && (!dataValida(b[c]) || b[c] <= b.data_inspecao)) throw new ErroDeNegocio(400, `${c} deve ser posterior à inspeção`);
    }
    const resultado = await knex.transaction(async (trx) => {
      const e = await equipamentoNoEscopo(trx, req, req.params.id, { travar: true });
      if (!e.ativo) throw new ErroDeNegocio(409, 'Equipamento inativo: reative antes de lançar a inspeção');
      const arquivo = await salvarArquivo(trx, req, { base64: b.arquivo, contexto: 'nr13', tipos: ['application/pdf'], maxBytes: MAX_ARQUIVO, filial_id: e.filial_id });
      const [i] = await trx('nr13_inspecoes').insert({
        equipamento_id: e.id, filial_id: e.filial_id, tipo: b.tipo, data_inspecao: b.data_inspecao, ...exames, resultado: b.resultado,
        proxima_externa: b.proxima_externa || null, proxima_interna: b.proxima_interna || null, plh_nome: plh, plh_registro: registro,
        recomendacoes: texto(b.recomendacoes, 5000), arquivo_id: arquivo.id, registrado_por: req.usuario.id
      }).returning('*');
      if (b.tipo === 'extraordinaria' && e.requer_extraordinaria) await trx('nr13_equipamentos').where({ id: e.id }).update({ requer_extraordinaria: false, updated_at: trx.fn.now() });
      await auditar(trx, req, { acao: 'registrar_inspecao_nr13', tabela: 'nr13_inspecoes', registro_id: i.id, filial_id: e.filial_id, depois: { ...i, sha256: arquivo.sha256 } });
      return e;
    });
    return res.status(201).json(await carregar(knex, req, resultado));
  },

  // POST /nr13-inspecoes/:id/anular { motivo } — gestão
  async anular(req, res) {
    const motivo = texto(req.body && req.body.motivo);
    if (!motivo || motivo.length < 5) throw new ErroDeNegocio(400, 'Informe o motivo (pelo menos 5 caracteres)');
    const a = await knex.transaction(async (trx) => {
      const i = idValido(req.params.id) && await trx('nr13_inspecoes').where({ id: Number(req.params.id) }).first();
      if (!i || !podeAcessarFilial(req, i.filial_id)) throw new ErroDeNegocio(404, 'Inspeção não encontrada');
      if (await trx('nr13_inspecao_anulacoes').where({ inspecao_id: i.id }).first('id')) throw new ErroDeNegocio(409, 'Inspeção já anulada');
      const [nova] = await trx('nr13_inspecao_anulacoes').insert({ inspecao_id: i.id, motivo, usuario_id: req.usuario.id }).returning('*');
      await auditar(trx, req, { acao: 'anular_inspecao_nr13', tabela: 'nr13_inspecoes', registro_id: i.id, filial_id: i.filial_id, antes: i, depois: nova });
      return nova;
    });
    return res.status(201).json(a);
  },

  async arquivo(req, res) {
    const i = idValido(req.params.id) && await knex('nr13_inspecoes').where({ id: Number(req.params.id) }).first();
    if (!i || !podeAcessarFilial(req, i.filial_id)) throw new ErroDeNegocio(404, 'Inspeção não encontrada');
    const arquivo = await knex('arquivos').where({ id: i.arquivo_id }).first();
    await auditar(knex, req, { acao: 'baixar_inspecao_nr13', tabela: 'nr13_inspecoes', registro_id: i.id, filial_id: i.filial_id });
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Arquivo-SHA256', arquivo.sha256);
    res.set('Content-Disposition', `inline; filename="nr13-inspecao-${i.id}.pdf"`);
    return res.type(arquivo.tipo_mime).send(arquivo.conteudo);
  },

  // GET /nr13/pendencias?filial_id=&situacao=&todas=&dias=30&data_base=
  async pendencias(req, res) {
    const { dataBase } = lerDataBase(req.query);
    const itens = await N.situacaoNr13(knex, req, req.query, { dias: lerDias(req.query, 'dias', 30), dataBase });
    return res.json({ data_base: dataBase || hoje(), ...filtrarPendencias(itens, N.SITUACOES, req.query) });
  }
};
