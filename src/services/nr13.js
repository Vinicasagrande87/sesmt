// Regras da NR-13 (Portaria MTP 1.846/2022): categoria de caldeiras e vasos, prazos máximos das inspeções de segurança
// (com e sem SPIE), tubulações pelo equipamento mais crítico interligado, tanques pelo programa de inspeção, operadores
// treinados e a situação de cada equipamento (hoje ou numa data-base).
const { hoje, somarDias, somarMeses } = require('../utils/datas');
const { noEscopo } = require('../utils/escopo');
const { capacitacoesValidas } = require('./treinamentos');

const TIPOS = { caldeira: 'Caldeira', vaso_pressao: 'Vaso de pressão', tubulacao: 'Tubulação', tanque: 'Tanque metálico de armazenamento' };
const TIPOS_INSPECAO = { inicial: 'Inicial', periodica: 'Periódica', extraordinaria: 'Extraordinária', teste_valvulas: 'Teste das válvulas de segurança' };
const RESULTADOS = { apto: 'Apto', apto_com_restricoes: 'Apto com restrições', inapto: 'Inapto (fora de operação)' };
const CLASSES_FLUIDO = {
  A: 'A — inflamáveis, combustíveis ≥ 200 °C, tóxicos com LT ≤ 20 ppm, hidrogênio, acetileno',
  B: 'B — combustíveis < 200 °C, tóxicos com LT > 20 ppm',
  C: 'C — vapor de água, gases asfixiantes simples, ar comprimido',
  D: 'D — outros fluidos'
};
// 13.4.4.10, 13.5.4.10, 13.6.2.4 e 13.7.3.3: parado por mais tempo que isso, só volta com inspeção extraordinária
const MESES_INATIVO = { caldeira: 6, vaso_pressao: 12, tubulacao: 12, tanque: 24 };
const SITUACOES = ['inapto', 'sem_inspecao_inicial', 'extraordinaria_pendente', 'inspecao_vencida', 'sem_operador_treinado',
  'inspecao_vencendo', 'avaliacao_integridade_pendente', 'prazo_nao_definido', 'em_dia'];

// 13.4.1.1: A ≥ 1.960 kPa; B acima de 60 kPa e abaixo de 1.960 kPa. Até 60 kPa não é caldeira da NR-13.
function categoriaCaldeira(pressaoKpa) {
  const p = Number(pressaoKpa);
  if (!(p > 60)) return null;
  return p >= 1960 ? 'A' : 'B';
}

// 13.5.1.1.3: grupo pelo produto P (MPa) × V (m³)
function grupoDeRisco(pressaoKpa, volumeM3) {
  const pv = (Math.abs(Number(pressaoKpa)) / 1000) * Number(volumeM3);
  if (pv >= 100) return 1;
  if (pv >= 30) return 2;
  if (pv >= 2.5) return 3;
  if (pv >= 1) return 4;
  return 5;
}
// Tabela 1: classe do fluido × grupo de potencial de risco
const TABELA_1 = {
  A: ['I', 'I', 'II', 'III', 'III'],
  B: ['I', 'II', 'III', 'IV', 'IV'],
  C: ['I', 'II', 'III', 'IV', 'V'],
  D: ['II', 'III', 'IV', 'V', 'V']
};
const categoriaVaso = (classe, pressaoKpa, volumeM3) => (TABELA_1[classe] ? TABELA_1[classe][grupoDeRisco(pressaoKpa, volumeM3) - 1] : null);

// Tabela 2 (anos): [externo, interno] sem SPIE e com SPIE; null = a critério (o PLH define)
const TABELA_2 = {
  I: { sem: [1, 3], com: [3, 6] },
  II: { sem: [2, 4], com: [4, 8] },
  III: { sem: [3, 6], com: [5, 10] },
  IV: { sem: [4, 8], com: [6, 12] },
  V: { sem: [5, 10], com: [7, null] }
};

// Prazos máximos em meses: { externo, interno }. Caldeira e tubulação: externo e interno no mesmo prazo.
function prazosMeses(eq, { spie = false, equipamentos = [] } = {}) {
  if (eq.tipo === 'caldeira') {
    let m;
    if (spie) m = eq.recuperacao_alcalis ? 24 : eq.categoria === 'A' ? (eq.possui_sis ? 48 : 30) : 24; // 13.4.4.5
    else m = eq.recuperacao_alcalis ? 18 : eq.categoria === 'B' && eq.possui_sgc ? 30 : 12;          // 13.4.4.4
    return { externo: m, interno: m };
  }
  if (eq.tipo === 'vaso_pressao') {
    const t = TABELA_2[eq.categoria];
    if (!t) return { externo: null, interno: null };
    const [ext, int] = spie ? t.com : t.sem;
    return { externo: ext && ext * 12, interno: int && int * 12 };
  }
  if (eq.tipo === 'tubulacao') {
    // 13.6.2.2: o prazo da inspeção interna do vaso ou caldeira mais crítico interligado
    const ligados = equipamentos.filter((e) => (eq.ligada_a || []).includes(e.id) && e.tipo !== 'tubulacao');
    const internos = ligados.map((e) => prazosMeses(e, { spie }).interno).filter(Boolean);
    const m = internos.length ? Math.min(...internos) : eq.prazo_meses || null;
    return { externo: m, interno: m };
  }
  return { externo: eq.prazo_meses || null, interno: eq.prazo_meses || null }; // tanque: programa de inspeção (13.7.3.2)
}

// Próximo vencimento de um exame: a partir da última inspeção com aquele exame, pelo menor entre a NR e o PLH
function proximo(inspecoes, exame, meses, campoPlh) {
  const ultima = inspecoes.find((i) => i[exame]);
  if (!ultima) return null;
  const datas = [meses ? somarMeses(ultima.data_inspecao, meses) : null, ultima[campoPlh]].filter(Boolean).sort();
  return datas.length ? { data: datas[0], desde: ultima.data_inspecao, inspecao_id: ultima.id } : { data: null, desde: ultima.data_inspecao, inspecao_id: ultima.id };
}

async function situacaoNr13(db, req, filtros = {}, { dias = 30, dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const limite = somarDias(dataRef, dias);
  const q = noEscopo(db('nr13_equipamentos as e'), req, 'e.filial_id').join('filiais as f', 'f.id', 'e.filial_id')
    .where('e.ativo', true).orderBy([{ column: 'f.nome' }, { column: 'e.identificacao' }]).select('e.*', 'f.nome as filial', 'f.possui_spie');
  if (filtros.filial_id) q.where('e.filial_id', filtros.filial_id);
  // Na data-base: o equipamento conta se já estava instalado (sem data de instalação, considera que sim)
  if (dataBase) q.where((w) => w.whereNull('e.data_instalacao').orWhere('e.data_instalacao', '<=', dataBase));
  const equipamentos = await q;
  if (!equipamentos.length) return [];
  const ids = equipamentos.map((e) => e.id);
  const inspecoes = await db('nr13_inspecoes as i').leftJoin('nr13_inspecao_anulacoes as n', 'n.inspecao_id', 'i.id').whereNull('n.id')
    .whereIn('i.equipamento_id', ids).where('i.data_inspecao', '<=', dataRef)
    .orderBy([{ column: 'i.data_inspecao', order: 'desc' }, { column: 'i.id', order: 'desc' }]).select('i.*');

  // Operadores treinados (NR-13): certificado válido de um treinamento com NR de referência 13
  const operadores = [...new Set(equipamentos.flatMap((e) => e.operadores || []))];
  const treinosNr13 = new Set((await db('treinamentos').select('id', 'nr_referencia'))
    .filter((t) => String(t.nr_referencia || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^NR0*/, '') === '13').map((t) => t.id));
  const validas = await capacitacoesValidas(db, operadores, { dataBase });
  const ativos = new Set((await db('funcionarios').whereIn('id', operadores.length ? operadores : [0]).where('status', 'Ativo').pluck('id')).map(Number));
  const treinado = (fid) => ativos.has(fid) && [...validas.values()].some((c) => c.funcionario_id === fid && treinosNr13.has(c.treinamento_id) && (!c.data_vencimento || c.data_vencimento >= dataRef));

  const itens = [];
  for (const eq of equipamentos) {
    const base = { filial_id: eq.filial_id, filial: eq.filial, equipamento_id: eq.id, identificacao: eq.identificacao, tipo: eq.tipo, categoria: eq.categoria };
    const doEq = [];
    const add = (situacao, extra = {}) => doEq.push({ ...base, situacao, ...extra });
    const daqui = inspecoes.filter((i) => i.equipamento_id === eq.id);
    base.ultima_inspecao = daqui[0] ? daqui[0].data_inspecao : null; // data do fato para o filtro De/Até dos relatórios
    const prazos = prazosMeses(eq, { spie: eq.possui_spie, equipamentos });
    const exames = daqui.filter((i) => i.tipo !== 'teste_valvulas');

    if (daqui[0] && daqui[0].resultado === 'inapto') add('inapto', { vencimento: null, detalhe: `inspeção de ${daqui[0].data_inspecao.split('-').reverse().join('/')}: não pode operar` });
    if (eq.requer_extraordinaria) add('extraordinaria_pendente', { detalhe: `ficou parado por mais de ${MESES_INATIVO[eq.tipo]} meses` });

    if (!exames.length) {
      // Vaso IV/V seriado e certificado: dispensa a inicial; o prazo conta da instalação (13.5.4.4)
      if (eq.tipo === 'vaso_pressao' && eq.producao_seriada_ocp && ['IV', 'V'].includes(eq.categoria) && eq.data_instalacao) {
        const venc = prazos.externo ? somarMeses(eq.data_instalacao, prazos.externo) : null;
        if (venc && venc < dataRef) add('inspecao_vencida', { vencimento: venc, detalhe: 'exame externo (contado da instalação)' });
        else if (venc && venc <= limite) add('inspecao_vencendo', { vencimento: venc, detalhe: 'exame externo (contado da instalação)' });
      } else add('sem_inspecao_inicial');
    } else {
      if (!prazos.externo && !prazos.interno && ['tanque', 'tubulacao'].includes(eq.tipo)) add('prazo_nao_definido', { detalhe: eq.tipo === 'tanque' ? 'informe o prazo do programa de inspeção' : 'ligue a tubulação a um vaso ou caldeira, ou informe o prazo' });
      let ext = proximo(exames, 'exame_externo', prazos.externo, 'proxima_externa');
      let int = proximo(exames, 'exame_interno', prazos.interno, 'proxima_interna');
      // Caldeira A sem SPIE: 24 meses se as válvulas forem testadas aos 12 (13.4.4.4, "c")
      if (eq.tipo === 'caldeira' && eq.categoria === 'A' && !eq.possui_spie && !eq.recuperacao_alcalis) {
        const estender = (v, campoPlh) => {
          if (!v) return v;
          const aos12 = somarMeses(v.desde, 12);
          const testou = daqui.some((i) => i.teste_valvulas && i.data_inspecao > v.desde && i.data_inspecao <= aos12);
          const plh = exames.find((i) => i.id === v.inspecao_id)[campoPlh];
          return testou ? { ...v, data: [somarMeses(v.desde, 24), plh].filter(Boolean).sort()[0] } : v;
        };
        ext = estender(ext, 'proxima_externa');
        int = estender(int, 'proxima_interna');
      }
      const vencimentos = [];
      if (ext && ext.data) vencimentos.push({ data: ext.data, exame: eq.tipo === 'vaso_pressao' ? 'exame externo' : 'inspeção periódica' });
      if (int && int.data && (eq.tipo === 'vaso_pressao' || !ext || int.data !== ext.data)) vencimentos.push({ data: int.data, exame: eq.tipo === 'vaso_pressao' ? 'exame interno' : 'inspeção periódica' });
      if (!int && ['caldeira', 'vaso_pressao'].includes(eq.tipo)) add('inspecao_vencida', { detalhe: 'nenhum exame interno registrado' });
      if (!ext && ['caldeira', 'vaso_pressao'].includes(eq.tipo)) add('inspecao_vencida', { detalhe: 'nenhum exame externo registrado' });
      for (const v of vencimentos.sort((a, b) => a.data.localeCompare(b.data))) {
        if (v.data < dataRef) add('inspecao_vencida', { vencimento: v.data, detalhe: v.exame });
        else if (v.data <= limite) add('inspecao_vencendo', { vencimento: v.data, detalhe: v.exame });
      }
    }

    // Caldeira e vaso I/II: operação só por quem tem o treinamento da NR-13 (Anexo I)
    const exigeOperador = eq.tipo === 'caldeira' || (eq.tipo === 'vaso_pressao' && ['I', 'II'].includes(eq.categoria));
    if (exigeOperador && !(eq.operadores || []).some(treinado)) {
      add('sem_operador_treinado', { detalhe: eq.tipo === 'caldeira' ? 'operador de caldeira com o treinamento do Anexo I' : 'operador com o treinamento de unidades de processo (Anexo I)' });
    }
    // 13.4.4.6: caldeira com 25 anos de uso precisa da avaliação de integridade (vida remanescente)
    if (eq.tipo === 'caldeira' && eq.ano_fabricacao && Number(dataRef.slice(0, 4)) - eq.ano_fabricacao >= 25 && !daqui.some((i) => i.avaliacao_integridade)) {
      add('avaliacao_integridade_pendente', { detalhe: `fabricada em ${eq.ano_fabricacao}: avaliar a vida remanescente na próxima inspeção` });
    }
    if (!doEq.length) add('em_dia', { vencimento: null });
    itens.push(...doEq);
  }
  return itens.sort((a, b) => SITUACOES.indexOf(a.situacao) - SITUACOES.indexOf(b.situacao) || a.filial.localeCompare(b.filial) || a.identificacao.localeCompare(b.identificacao));
}

module.exports = {
  TIPOS, TIPOS_INSPECAO, RESULTADOS, CLASSES_FLUIDO, MESES_INATIVO, SITUACOES, TABELA_1, TABELA_2,
  categoriaCaldeira, grupoDeRisco, categoriaVaso, prazosMeses, situacaoNr13
};
