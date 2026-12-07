// Produtos químicos (NR-26 / GHS): classificação, FDS vigente e situação de cada local de uso ou armazenamento.
const { hoje, somarDias, somarMeses } = require('../utils/datas');
const { noEscopo } = require('../utils/escopo');

const PICTOGRAMAS = {
  GHS01: 'Explosivo', GHS02: 'Inflamável', GHS03: 'Oxidante', GHS04: 'Gás sob pressão', GHS05: 'Corrosivo',
  GHS06: 'Toxicidade aguda', GHS07: 'Irritante / nocivo', GHS08: 'Perigo à saúde', GHS09: 'Perigo ao meio ambiente'
};
const PALAVRAS = { perigo: 'Perigo', atencao: 'Atenção' };
const ESTADOS = { solido: 'Sólido', liquido: 'Líquido', gas: 'Gás', aerossol: 'Aerossol' };
const UNIDADES = { L: 'litros', mL: 'mililitros', kg: 'quilos', g: 'gramas', un: 'unidades' };
const SITUACOES = ['sem_fds', 'classificacao_incompleta', 'fds_revisao_antiga', 'fds_revisao_chegando', 'em_dia'];
const MESES_REVISAO_FDS = 60; // FDS com mais de 5 anos: pedir ao fornecedor a revisão atual

// CAS: 2 a 7 dígitos, 2 dígitos e o dígito verificador (soma ponderada da direita para a esquerda, módulo 10)
function casValido(cas) {
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(String(cas || ''));
  if (!m) return false;
  const digitos = (m[1] + m[2]).split('').reverse();
  const soma = digitos.reduce((s, d, i) => s + Number(d) * (i + 1), 0);
  return soma % 10 === Number(m[3]);
}
const fraseHValida = (h) => /^(EU)?H\d{3}[A-Za-z]{0,2}(\+H\d{3}[A-Za-z]{0,2})*$/.test(String(h || ''));

// Classificação suficiente para o rótulo (NR-26, 26.4.2): pictograma, palavra de advertência e frases de perigo
const classificacaoCompleta = (p) => !p.perigoso || ((p.pictogramas || []).length > 0 && !!p.palavra_advertencia && (p.frases_h || []).length > 0);

// FDS vigente de cada produto: a revisão mais recente não anulada (até a data-base)
async function fdsVigentes(db, produtoIds, { dataBase = null } = {}) {
  if (!produtoIds.length) return new Map();
  const q = db('produto_fds as d').leftJoin('produto_fds_anulacoes as n', 'n.fds_id', 'd.id').whereNull('n.id').whereIn('d.produto_id', produtoIds)
    .distinctOn('d.produto_id').orderBy([{ column: 'd.produto_id' }, { column: 'd.data_revisao', order: 'desc' }, { column: 'd.id', order: 'desc' }])
    .select('d.id', 'd.produto_id', 'd.revisao', 'd.data_revisao', 'd.arquivo_id');
  if (dataBase) q.where('d.data_revisao', '<=', dataBase);
  return new Map((await q).map((d) => [d.produto_id, d]));
}

async function situacaoProdutos(db, req, filtros = {}, { dias = 30, dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const limite = somarDias(dataRef, dias);
  const q = noEscopo(db('produto_locais as l'), req, 'l.filial_id').join('filiais as f', 'f.id', 'l.filial_id')
    .join('produtos_quimicos as p', 'p.id', 'l.produto_id').leftJoin('setores as s', 's.id', 'l.setor_id')
    .where('l.inicio', '<=', dataRef).where((w) => w.whereNull('l.fim').orWhere('l.fim', '>', dataRef))
    .orderBy([{ column: 'f.nome' }, { column: 'p.nome' }, { column: 'l.local_descricao' }])
    .select('l.id as local_id', 'l.filial_id', 'f.nome as filial', 'l.local_descricao', 's.nome as setor', 'p.id as produto_id', 'p.nome as produto',
      'p.fabricante', 'p.perigoso', 'p.pictogramas', 'p.palavra_advertencia', 'p.frases_h');
  if (filtros.filial_id) q.where('l.filial_id', filtros.filial_id);
  if (filtros.produto_id) q.where('l.produto_id', filtros.produto_id);
  const locais = await q;
  const fds = await fdsVigentes(db, [...new Set(locais.map((l) => l.produto_id))], { dataBase });

  const itens = [];
  for (const l of locais) {
    const base = { filial_id: l.filial_id, filial: l.filial, local_id: l.local_id, local: l.local_descricao, setor: l.setor, produto_id: l.produto_id,
      produto: l.produto, fabricante: l.fabricante, perigoso: l.perigoso };
    const doLocal = [];
    const d = fds.get(l.produto_id);
    base.data_revisao = d ? d.data_revisao : null; // data do fato para o filtro De/Até dos relatórios
    if (!d) doLocal.push({ ...base, situacao: 'sem_fds', vencimento: null, detalhe: 'nenhuma FDS anexada ao produto' });
    if (!classificacaoCompleta(l)) doLocal.push({ ...base, situacao: 'classificacao_incompleta', vencimento: null, detalhe: 'faltam pictograma, palavra de advertência ou frases H (rótulo)' });
    if (d) {
      const revisar = somarMeses(d.data_revisao, MESES_REVISAO_FDS);
      const det = `FDS ${d.revisao ? `rev. ${d.revisao} ` : ''}de ${d.data_revisao.split('-').reverse().join('/')}`;
      if (revisar < dataRef) doLocal.push({ ...base, situacao: 'fds_revisao_antiga', vencimento: revisar, detalhe: det });
      else if (revisar <= limite) doLocal.push({ ...base, situacao: 'fds_revisao_chegando', vencimento: revisar, detalhe: det });
      else if (!doLocal.length) doLocal.push({ ...base, situacao: 'em_dia', vencimento: revisar, detalhe: det });
    }
    itens.push(...doLocal);
  }
  return itens;
}

module.exports = { PICTOGRAMAS, PALAVRAS, ESTADOS, UNIDADES, SITUACOES, MESES_REVISAO_FDS, casValido, fraseHValida, classificacaoCompleta, fdsVigentes, situacaoProdutos };
