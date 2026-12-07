// Regras dos laudos: qual está vigente (o mais recente não anulado de cada tipo na filial), os adicionais de cada
// funcionário pelo setor + função e as pendências (sem LTCAT, revisão vencida/vencendo, setor/função sem avaliação).
const { hoje, somarDias } = require('../utils/datas');
const { noEscopo } = require('../utils/escopo');
const { funcionariosNaData } = require('./historico');

const TIPOS = { ltcat: 'LTCAT', insalubridade: 'Laudo de insalubridade (NR-15)', periculosidade: 'Laudo de periculosidade (NR-16)' };
// NR-15, 15.2: 40%, 20% e 10% do salário mínimo regional
const GRAUS = { minimo: { nome: 'Grau mínimo', percentual: 10 }, medio: { nome: 'Grau médio', percentual: 20 }, maximo: { nome: 'Grau máximo', percentual: 40 } };
const ORDEM_GRAU = ['minimo', 'medio', 'maximo'];
// NR-16, anexos (CLT art. 193: 30% sobre o salário)
const PERICULOSIDADE = {
  explosivos: 'Anexo 1 — Explosivos',
  inflamaveis: 'Anexo 2 — Inflamáveis',
  seguranca_patrimonial: 'Anexo 3 — Roubos ou violência (segurança patrimonial)',
  energia_eletrica: 'Anexo 4 — Energia elétrica',
  motocicleta: 'Anexo 5 — Motocicleta',
  radiacoes_ionizantes: 'Radiações ionizantes ou substâncias radioativas'
};
const PERCENTUAL_PERICULOSIDADE = 30;
const APOSENTADORIA = [15, 20, 25];
const SITUACOES = ['sem_ltcat', 'revisao_vencida', 'funcao_sem_avaliacao', 'revisao_vencendo', 'em_dia'];

// Laudo vigente de cada filial + tipo na data: o mais recente emitido até a data e não anulado
async function laudosVigentes(db, { filialIds = null, tipos = Object.keys(TIPOS), dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const q = db('laudos as l').leftJoin('laudo_anulacoes as n', 'n.laudo_id', 'l.id').whereNull('n.id')
    .where('l.data_emissao', '<=', dataRef).whereIn('l.tipo', tipos)
    .distinctOn('l.filial_id', 'l.tipo')
    .orderBy([{ column: 'l.filial_id' }, { column: 'l.tipo' }, { column: 'l.data_emissao', order: 'desc' }, { column: 'l.id', order: 'desc' }])
    .select('l.*');
  if (filialIds) q.whereIn('l.filial_id', filialIds);
  const laudos = await q;
  if (!laudos.length) return [];
  const conclusoes = await db('laudo_conclusoes').whereIn('laudo_id', laudos.map((l) => l.id)).orderBy('id');
  const corte = dataBase ? new Date(`${dataBase}T23:59:59.999-03:00`) : null;
  return laudos.map((l) => ({ ...l, lancado_depois: !!corte && new Date(l.created_at) > corte, conclusoes: conclusoes.filter((c) => c.laudo_id === l.id) }));
}

// Adicionais e aposentadoria especial de quem está no setor + função, pelos laudos vigentes da filial
function adicionaisDe(laudos, { filial_id: filialId, setor_id: setorId, funcao_id: funcaoId }) {
  const daFilial = laudos.filter((l) => l.filial_id === filialId);
  const conclusoes = (tipos) => daFilial.filter((l) => tipos.includes(l.tipo))
    .flatMap((l) => l.conclusoes.filter((c) => c.setor_id === setorId && c.funcao_id === funcaoId).map((c) => ({ ...c, laudo_tipo: l.tipo })));
  const adicional = conclusoes(['insalubridade', 'periculosidade']);
  const grau = adicional.map((c) => c.insalubridade).filter(Boolean).sort((a, b) => ORDEM_GRAU.indexOf(b) - ORDEM_GRAU.indexOf(a))[0] || null;
  const perigos = [...new Set(adicional.map((c) => c.periculosidade).filter(Boolean))];
  const ltcat = conclusoes(['ltcat']);
  const anos = ltcat.map((c) => c.aposentadoria_especial).filter(Boolean).sort((a, b) => a - b)[0] || null;
  return {
    insalubridade: grau ? { grau, ...GRAUS[grau], agentes: adicional.filter((c) => c.insalubridade).map((c) => c.agente) } : null,
    periculosidade: perigos.length ? { percentual: PERCENTUAL_PERICULOSIDADE, anexos: perigos.map((p) => PERICULOSIDADE[p]) } : null,
    // CLT, art. 193, § 2º: não se acumulam; o empregado escolhe o mais vantajoso
    opcao_entre_adicionais: !!grau && perigos.length > 0,
    aposentadoria_especial: anos ? { anos, agentes: ltcat.filter((c) => c.aposentadoria_especial).map((c) => c.agente) } : null,
    avaliado_no_ltcat: ltcat.length > 0,
    agentes_ltcat: ltcat.filter((c) => !c.sem_exposicao).map((c) => ({ agente: c.agente, codigo_agente: c.codigo_agente, epi_eficaz: c.epi_eficaz }))
  };
}

async function situacaoLaudos(db, req, filtros = {}, { dias = 30, dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const q = noEscopo(db('filiais'), req, 'id').where('ativa', true).orderBy('nome').select('id', 'nome');
  if (filtros.filial_id) q.where('id', filtros.filial_id);
  const filiais = await q;
  if (!filiais.length) return [];
  const laudos = await laudosVigentes(db, { filialIds: filiais.map((f) => f.id), dataBase });
  const pessoas = await funcionariosNaData(db, req, filtros.filial_id ? { filial_id: filtros.filial_id } : {}, { dataBase });
  const limite = somarDias(dataRef, dias);
  const itens = [];
  for (const f of filiais) {
    const doFilial = [];
    const add = (situacao, extra = {}) => doFilial.push({ filial_id: f.id, filial: f.nome, situacao, ...extra });
    const daFilial = laudos.filter((l) => l.filial_id === f.id);
    const quem = pessoas.filter((p) => p.filial_id === f.id);
    const ltcat = daFilial.find((l) => l.tipo === 'ltcat');
    if (!ltcat && quem.length) add('sem_ltcat', { detalhe: `${quem.length} empregado(s) sem LTCAT vigente` });
    for (const l of daFilial) {
      const base = { laudo_id: l.id, tipo: l.tipo, laudo: TIPOS[l.tipo], vencimento: l.revisar_ate, lancado_depois: l.lancado_depois,
        data_emissao: l.data_emissao }; // data do fato para o filtro De/Até dos relatórios
      if (l.revisar_ate && l.revisar_ate < dataRef) add('revisao_vencida', base);
      else if (l.revisar_ate && l.revisar_ate <= limite) add('revisao_vencendo', base);
    }
    if (ltcat) {
      // Cada setor + função com gente trabalhando precisa estar avaliado no LTCAT (nem que seja "sem exposição")
      const avaliados = new Set(ltcat.conclusoes.map((c) => `${c.setor_id}:${c.funcao_id}`));
      const grupos = new Map();
      for (const p of quem) {
        const chave = `${p.setor_id}:${p.funcao_id}`;
        if (avaliados.has(chave)) continue;
        if (!grupos.has(chave)) grupos.set(chave, { setor_id: p.setor_id, setor: p.setor, funcao_id: p.funcao_id, funcao: p.funcao, empregados: 0 });
        grupos.get(chave).empregados++;
      }
      for (const g of grupos.values()) add('funcao_sem_avaliacao', { laudo_id: ltcat.id, ...g, detalhe: `${g.setor} / ${g.funcao}: ${g.empregados} empregado(s)` });
    }
    if (!doFilial.length) add('em_dia', ltcat ? { laudo_id: ltcat.id } : { detalhe: 'sem empregados' });
    itens.push(...doFilial);
  }
  return itens.sort((a, b) => SITUACOES.indexOf(a.situacao) - SITUACOES.indexOf(b.situacao) || a.filial.localeCompare(b.filial));
}

module.exports = { TIPOS, GRAUS, PERICULOSIDADE, PERCENTUAL_PERICULOSIDADE, APOSENTADORIA, SITUACOES, laudosVigentes, adicionaisDe, situacaoLaudos };
