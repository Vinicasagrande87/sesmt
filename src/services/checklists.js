// Inspeções configuráveis (checklists): situação de cada rotina (em dia, vencendo, atrasada) e das
// não conformidades encontradas que ainda não viraram ação no plano de ação.
const { hoje, somarDias, fimDoDia } = require('../utils/datas');
const { noEscopo } = require('../utils/escopo');

const RESPOSTAS = { conforme: 'Conforme', nao_conforme: 'Não conforme', na: 'Não se aplica' };
const SITUACOES = ['atrasada', 'nao_conformidade_sem_acao', 'vencendo', 'em_dia'];
const DIAS_AVULSAS = 365; // inspeções avulsas com não conformidade entram por um ano

const br = (d) => d.split('-').reverse().join('/');

// Janela do "vencendo": os dias pedidos, mas nunca mais que 1/4 da periodicidade (uma rotina semanal não fica sempre amarela)
const janela = (periodicidade, dias) => Math.max(1, Math.min(dias, Math.floor(periodicidade / 4)));

async function situacaoChecklists(db, req, filtros = {}, { dias = 30, dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const rq = noEscopo(db('checklist_rotinas as r'), req, 'r.filial_id').join('filiais as f', 'f.id', 'r.filial_id')
    .join('checklist_modelos as m', 'm.id', 'r.modelo_id').leftJoin('usuarios as u', 'u.id', 'r.responsavel_id')
    .where('r.ativo', true).where('r.inicio', '<=', dataRef)
    .orderBy([{ column: 'f.nome' }, { column: 'm.nome' }, { column: 'r.local_descricao' }])
    .select('r.*', 'f.nome as filial', 'm.nome as modelo', 'u.nome as responsavel');
  if (filtros.filial_id) rq.where('r.filial_id', filtros.filial_id);
  const rotinas = await rq;

  // Inspeções válidas até a data: a última de cada rotina e as avulsas recentes
  const iq = noEscopo(db('checklist_inspecoes as i'), req, 'i.filial_id').join('filiais as f', 'f.id', 'i.filial_id')
    .leftJoin('checklist_inspecao_anulacoes as n', 'n.inspecao_id', 'i.id').whereNull('n.id').where('i.data', '<=', dataRef)
    .where((w) => w.whereIn('i.rotina_id', rotinas.length ? rotinas.map((r) => r.id) : [0])
      .orWhere((a) => a.whereNull('i.rotina_id').where('i.nao_conformidades', '>', 0).where('i.data', '>', somarDias(dataRef, -DIAS_AVULSAS))))
    .orderBy([{ column: 'i.data', order: 'desc' }, { column: 'i.id', order: 'desc' }])
    .select('i.id', 'i.rotina_id', 'i.filial_id', 'f.nome as filial', 'i.modelo_nome', 'i.local_descricao', 'i.data', 'i.nao_conformidades', 'i.criticas');
  if (filtros.filial_id) iq.where('i.filial_id', filtros.filial_id);
  const inspecoes = await iq;

  const ultima = new Map();
  for (const i of inspecoes) if (i.rotina_id && !ultima.has(i.rotina_id)) ultima.set(i.rotina_id, i);
  const comNc = [...ultima.values(), ...inspecoes.filter((i) => !i.rotina_id)].filter((i) => i.nao_conformidades > 0);

  // Ações abertas para as não conformidades (qualquer status menos cancelada; na data-base, as já criadas)
  const comAcao = new Set();
  if (comNc.length) {
    const aq = db('acoes').where('origem_tipo', 'inspecao').whereIn('origem_id', comNc.map((i) => i.id)).whereNot('status', 'cancelada');
    if (dataBase) aq.where('created_at', '<', fimDoDia(dataBase));
    for (const id of await aq.pluck('origem_id')) comAcao.add(Number(id));
  }

  const itens = [];
  for (const r of rotinas) {
    const base = { filial_id: r.filial_id, filial: r.filial, rotina_id: r.id, modelo: r.modelo, local: r.local_descricao, responsavel: r.responsavel || null, periodicidade_dias: r.periodicidade_dias };
    const u = ultima.get(r.id);
    const vencimento = somarDias(u ? u.data : r.inicio, r.periodicidade_dias);
    const detalhe = u ? `última em ${br(u.data)}` : 'nenhuma inspeção ainda';
    let situacao = 'em_dia';
    if (vencimento < dataRef) situacao = 'atrasada';
    else if (vencimento <= somarDias(dataRef, janela(r.periodicidade_dias, dias))) situacao = 'vencendo';
    const temNc = u && u.nao_conformidades > 0 && !comAcao.has(u.id);
    if (situacao !== 'em_dia' || !temNc) itens.push({ ...base, situacao, vencimento, detalhe, inspecao_id: u ? u.id : null, data_fato: u ? u.data : null });
    if (temNc) itens.push({ ...base, situacao: 'nao_conformidade_sem_acao', vencimento: null, inspecao_id: u.id, criticas: u.criticas, data_fato: u.data,
      detalhe: `${u.nao_conformidades} não conformidade(s)${u.criticas ? `, ${u.criticas} crítica(s)` : ''} na inspeção de ${br(u.data)}` });
  }
  for (const i of inspecoes.filter((x) => !x.rotina_id && x.nao_conformidades > 0 && !comAcao.has(x.id))) {
    itens.push({ filial_id: i.filial_id, filial: i.filial, rotina_id: null, modelo: i.modelo_nome, local: i.local_descricao, responsavel: null,
      situacao: 'nao_conformidade_sem_acao', vencimento: null, inspecao_id: i.id, criticas: i.criticas, data_fato: i.data,
      detalhe: `inspeção avulsa de ${br(i.data)}: ${i.nao_conformidades} não conformidade(s)${i.criticas ? `, ${i.criticas} crítica(s)` : ''}` });
  }
  return itens;
}

module.exports = { RESPOSTAS, SITUACOES, janela, situacaoChecklists };
