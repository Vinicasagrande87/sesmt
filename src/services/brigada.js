// Brigada de incêndio: prédio cujo PPCI prevê brigada e não tem, brigada abaixo do mínimo de treinados,
// brigadista sem o treinamento válido e simulados atrasados.
const { hoje, somarDias, somarMeses } = require('../utils/datas');
const { noEscopo } = require('../utils/escopo');
const { capacitacoesValidas } = require('./treinamentos');
const { ppcisVigentes } = require('./ppci');

const FUNCOES = { brigadista: 'Brigadista', lider: 'Líder', chefe: 'Chefe da brigada', coordenador: 'Coordenador geral' };
const TIPOS_SIMULADO = { parcial: 'Parcial', completo: 'Completo (com abandono)' };
const SITUACOES = ['sem_brigada', 'brigada_insuficiente', 'brigadista_sem_treinamento', 'simulado_atrasado', 'treinamento_vencendo', 'simulado_vencendo', 'em_dia'];

const br = (d) => d.split('-').reverse().join('/');

// Membros que estavam na brigada na data (e ainda na empresa)
function membrosNaData(db, brigadaIds, dataRef) {
  if (!brigadaIds.length) return [];
  return db('brigada_membros as m').join('funcionarios as f', 'f.id', 'm.funcionario_id').whereIn('m.brigada_id', brigadaIds)
    .where('m.inicio', '<=', dataRef).where((w) => w.whereNull('m.fim').orWhere('m.fim', '>', dataRef))
    .where((w) => w.whereNull('f.data_demissao').orWhere('f.data_demissao', '>', dataRef))
    .orderBy([{ column: 'f.nome' }, { column: 'm.id' }])
    .select('m.id', 'm.brigada_id', 'm.funcionario_id', 'm.funcao', 'm.inicio', 'f.nome', 'f.matricula');
}

async function situacaoBrigada(db, req, filtros = {}, { dias = 30, dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const limite = somarDias(dataRef, dias);
  const pq = noEscopo(db('predios as p'), req, 'p.filial_id').join('filiais as f', 'f.id', 'p.filial_id').select('p.id', 'p.nome', 'p.filial_id', 'f.nome as filial');
  if (filtros.filial_id) pq.where('p.filial_id', filtros.filial_id);
  const predios = await pq;
  if (!predios.length) return [];
  const doPredio = new Map(predios.map((p) => [p.id, p]));

  // Prédios cujo PPCI vigente prevê brigada
  const ppcis = await ppcisVigentes(db, predios.map((p) => p.id), { dataBase });
  const comBrigadaNoProjeto = new Set();
  if (ppcis.size) {
    const ids = [...ppcis.values()].map((p) => p.id);
    const porPpci = new Map([...ppcis.values()].map((p) => [p.id, p.predio_id]));
    for (const m of await db('ppci_medidas').whereIn('ppci_id', ids).where('tipo', 'brigada').select('ppci_id')) comBrigadaNoProjeto.add(porPpci.get(m.ppci_id));
  }

  const brigadas = await db('brigadas as b').join('treinamentos as t', 't.id', 'b.treinamento_id').whereIn('b.predio_id', predios.map((p) => p.id))
    .where('b.inicio', '<=', dataRef).select('b.*', 't.nome_treinamento');
  const membros = await membrosNaData(db, brigadas.map((b) => b.id), dataRef);
  const validas = await capacitacoesValidas(db, [...new Set(membros.map((m) => m.funcionario_id))], { dataBase });
  const simulados = brigadas.length ? await db('brigada_simulados as s').leftJoin('brigada_simulado_anulacoes as n', 'n.simulado_id', 's.id').whereNull('n.id')
    .whereIn('s.brigada_id', brigadas.map((b) => b.id)).where('s.data', '<=', dataRef)
    .orderBy([{ column: 's.data', order: 'desc' }, { column: 's.id', order: 'desc' }]).select('s.id', 's.brigada_id', 's.data') : [];

  const itens = [];
  const comBrigada = new Set(brigadas.map((b) => b.predio_id));
  for (const p of predios) {
    if (comBrigadaNoProjeto.has(p.id) && !comBrigada.has(p.id)) {
      itens.push({ filial_id: p.filial_id, filial: p.filial, predio_id: p.id, predio: p.nome, brigada_id: null, situacao: 'sem_brigada', data_fato: null, detalhe: 'o PPCI vigente prevê brigada de incêndio' });
    }
  }
  for (const b of brigadas.sort((x, y) => doPredio.get(x.predio_id).filial.localeCompare(doPredio.get(y.predio_id).filial) || doPredio.get(x.predio_id).nome.localeCompare(doPredio.get(y.predio_id).nome))) {
    const p = doPredio.get(b.predio_id);
    const base = { filial_id: b.filial_id, filial: p.filial, predio_id: p.id, predio: p.nome, brigada_id: b.id };
    const doB = [];
    const daqui = membros.filter((m) => m.brigada_id === b.id);
    let treinados = 0;
    for (const m of daqui) {
      const c = validas.get(`${m.funcionario_id}:${b.treinamento_id}`);
      const venc = c ? c.data_vencimento : null;
      const pessoa = { membro_id: m.id, funcionario_id: m.funcionario_id, funcionario: m.nome, funcao: m.funcao };
      if (!c || (venc && venc < dataRef)) {
        doB.push({ ...base, ...pessoa, situacao: 'brigadista_sem_treinamento', vencimento: venc, data_fato: c ? c.data_realizacao : null, detalhe: venc ? `${b.nome_treinamento} venceu em ${br(venc)}` : `sem ${b.nome_treinamento}` });
        continue;
      }
      treinados++;
      if (venc && venc <= limite) doB.push({ ...base, ...pessoa, situacao: 'treinamento_vencendo', vencimento: venc, data_fato: c.data_realizacao, detalhe: `${b.nome_treinamento} vence em ${br(venc)}` });
    }
    if (treinados < b.minimo_brigadistas) doB.push({ ...base, situacao: 'brigada_insuficiente', data_fato: null, detalhe: `${treinados} brigadista(s) treinado(s) de ${b.minimo_brigadistas} exigido(s)` });
    const ultimo = simulados.find((s) => s.brigada_id === b.id);
    const vencSim = somarMeses(ultimo ? ultimo.data : b.inicio, b.simulado_meses);
    const detSim = ultimo ? `último em ${br(ultimo.data)}` : 'nenhum simulado ainda';
    if (vencSim < dataRef) doB.push({ ...base, situacao: 'simulado_atrasado', vencimento: vencSim, data_fato: ultimo ? ultimo.data : null, detalhe: detSim });
    else if (vencSim <= limite) doB.push({ ...base, situacao: 'simulado_vencendo', vencimento: vencSim, data_fato: ultimo ? ultimo.data : null, detalhe: detSim });
    if (!doB.length) doB.push({ ...base, situacao: 'em_dia', vencimento: vencSim, data_fato: ultimo ? ultimo.data : null, detalhe: `${treinados} treinado(s); próximo simulado até ${br(vencSim)}` });
    itens.push(...doB);
  }
  return itens;
}

module.exports = { FUNCOES, TIPOS_SIMULADO, SITUACOES, membrosNaData, situacaoBrigada };
