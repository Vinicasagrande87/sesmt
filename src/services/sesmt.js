// Regras do SESMT (NR-4, Portaria MTP 2.318/2022): dimensionamento pelo Anexo II, modalidade exigida por UF,
// carga horária dos profissionais e a situação de cada serviço e filial (hoje ou numa data-base).
const { hoje } = require('../utils/datas');
const { funcionariosNaData } = require('./historico');

const COMO_MATRIZ = { usuario: { perfil: 'admin', filiais: null } }; // o dimensionamento olha a organização inteira

const FUNCOES = {
  tecnico_seguranca: 'Técnico de segurança do trabalho',
  engenheiro_seguranca: 'Engenheiro de segurança do trabalho',
  aux_tec_enfermagem: 'Auxiliar/técnico de enfermagem do trabalho',
  enfermeiro: 'Enfermeiro do trabalho',
  medico: 'Médico do trabalho'
};
const MODALIDADES = {
  individual: 'Individual (4.4.2)',
  regionalizado: 'Regionalizado (4.4.3)',
  estadual: 'Estadual (4.4.4)',
  compartilhado: 'Compartilhado (4.4.5)'
};
const PORTES = { me: 'Microempresa (ME)', epp: 'Empresa de pequeno porte (EPP)', demais: 'Demais' };

// 4.3.5: técnico e auxiliar/técnico de enfermagem, 44 h por semana.
// 4.3.7: engenheiro, médico e enfermeiro, 15 h (parcial) ou 30 h (integral); o integral pode ser dividido
// entre profissionais com pelo menos metade da carga cada um (4.3.7.1).
const HORAS = { integral_44: 44, parcial: 15, integral: 30 };
const DE_44_HORAS = ['tecnico_seguranca', 'aux_tec_enfermagem'];

// Anexo II. Faixas de trabalhadores no estabelecimento: 50-100, 101-250, 251-500, 501-1.000, 1.001-2.000,
// 2.001-3.500, 3.501-5.000; a última coluna vale para cada grupo de 4.000 (ou fração acima de 2.000) acima de 5.000.
// '1*' = tempo parcial; '1***' = o empregador pode trocar por um enfermeiro do trabalho em tempo parcial.
const FAIXAS = [100, 250, 500, 1000, 2000, 3500, 5000];
const MINIMO = 50;
const QUADRO = {
  1: {
    tecnico_seguranca:    ['', '', '', '1', '1', '1', '2', '1'],
    engenheiro_seguranca: ['', '', '', '', '', '1*', '1', '1*'],
    aux_tec_enfermagem:   ['', '', '', '', '', '1***', '1', '1'],
    enfermeiro:           ['', '', '', '', '', '', '1*', ''],
    medico:               ['', '', '', '', '1*', '1*', '1', '1*']
  },
  2: {
    tecnico_seguranca:    ['', '', '', '1', '1', '2', '5', '1'],
    engenheiro_seguranca: ['', '', '', '', '1*', '1', '1', '1*'],
    aux_tec_enfermagem:   ['', '', '', '', '1***', '1***', '1', '1'],
    enfermeiro:           ['', '', '', '', '', '', '1', ''],
    medico:               ['', '', '', '', '1*', '1', '1', '1']
  },
  3: {
    tecnico_seguranca:    ['', '1', '2', '3', '4', '6', '8', '3'],
    engenheiro_seguranca: ['', '', '', '1*', '1', '1', '2', '1'],
    aux_tec_enfermagem:   ['', '', '', '', '1***', '1', '1', '1'],
    enfermeiro:           ['', '', '', '', '', '1', '1', ''],
    medico:               ['', '', '', '1*', '1', '1', '2', '1']
  },
  4: {
    tecnico_seguranca:    ['1', '2', '3', '4', '5', '8', '10', '3'],
    engenheiro_seguranca: ['', '1*', '1*', '1', '1', '2', '3', '1'],
    aux_tec_enfermagem:   ['', '', '', '1***', '1***', '1', '1', '1'],
    enfermeiro:           ['', '', '', '', '', '1', '1', ''],
    medico:               ['', '1*', '1*', '1', '1', '2', '3', '1']
  }
};

function lerCelula(celula) {
  if (!celula) return { integral: 0, parcial: 0, substituivel: false };
  const n = parseInt(celula, 10);
  const parcial = celula.endsWith('*') && !celula.endsWith('***');
  return { integral: parcial ? 0 : n, parcial: parcial ? n : 0, substituivel: celula.endsWith('***') };
}

// Grupos de 4.000 acima de 5.000; a sobra conta como mais um grupo se passar de 2.000
function gruposAcima(trabalhadores) {
  if (trabalhadores <= 5000) return 0;
  const excesso = trabalhadores - 5000;
  return Math.floor(excesso / 4000) + (excesso % 4000 > 2000 ? 1 : 0);
}

// { enquadra, grau_risco, trabalhadores, exigido: { funcao: { integral, parcial, substituivel } } }
function dimensionar(grauRisco, trabalhadores) {
  const quadro = QUADRO[grauRisco];
  const exigido = Object.fromEntries(Object.keys(FUNCOES).map((f) => [f, { integral: 0, parcial: 0, substituivel: false }]));
  if (!quadro) return { enquadra: null, grau_risco: grauRisco || null, trabalhadores, exigido };
  if (trabalhadores >= MINIMO) {
    const i = trabalhadores > 5000 ? 6 : FAIXAS.findIndex((limite) => trabalhadores <= limite);
    const grupos = gruposAcima(trabalhadores);
    for (const f of Object.keys(FUNCOES)) {
      const base = lerCelula(quadro[f][i]);
      const extra = lerCelula(quadro[f][7]);
      exigido[f] = { integral: base.integral + grupos * extra.integral, parcial: base.parcial + grupos * extra.parcial, substituivel: base.substituivel };
    }
  }
  const enquadra = Object.values(exigido).some((e) => e.integral || e.parcial);
  return { enquadra, grau_risco: grauRisco, trabalhadores, exigido };
}

// Compara o exigido com os profissionais ativos. Devolve as faltas por função (texto) e a cobertura.
function conferirEquipe(exigido, profissionais) {
  const porFuncao = (f) => profissionais.filter((p) => p.funcao === f);
  const faltas = [];
  const cobertura = {};
  // Horas de enfermeiro que sobram depois do exigido: podem substituir o auxiliar marcado com *** (um parcial cada)
  const horasValidas = (f) => porFuncao(f).filter((p) => p.horas_semanais >= HORAS.parcial).reduce((s, p) => s + p.horas_semanais, 0);
  const enf = exigido.enfermeiro;
  const sobraEnfermeiro = Math.max(0, horasValidas('enfermeiro') - (enf.integral * HORAS.integral + enf.parcial * HORAS.parcial));

  for (const [f, e] of Object.entries(exigido)) {
    if (!e.integral && !e.parcial) { cobertura[f] = { exigido: e, atende: true }; continue; }
    if (DE_44_HORAS.includes(f)) {
      const tem = porFuncao(f).filter((p) => p.horas_semanais >= HORAS.integral_44).length;
      let falta = Math.max(0, e.integral - tem);
      let substituido = false;
      if (falta && e.substituivel && sobraEnfermeiro >= falta * HORAS.parcial) { falta = 0; substituido = true; }
      cobertura[f] = { exigido: e, profissionais: tem, atende: !falta, substituido_por_enfermeiro: substituido };
      if (falta) faltas.push(`${FUNCOES[f]}: falta(m) ${falta} com ${HORAS.integral_44} h por semana`);
    } else {
      const precisa = e.integral * HORAS.integral + e.parcial * HORAS.parcial;
      const tem = horasValidas(f);
      cobertura[f] = { exigido: e, horas_exigidas: precisa, horas: tem, atende: tem >= precisa };
      if (tem < precisa) {
        const tipo = e.integral ? `${e.integral} em tempo integral` : `${e.parcial} em tempo parcial`;
        faltas.push(`${FUNCOES[f]}: ${tipo} (${precisa} h por semana; há ${tem} h)`);
      }
    }
  }
  return { faltas, cobertura };
}

// Metade dos trabalhadores de ME/EPP grau de risco 1 e 2 na soma do regionalizado/estadual (4.5.3.1)
const pesoNaSoma = (f) => (['me', 'epp'].includes(f.porte) && [1, 2].includes(f.grau_risco) ? 0.5 : 1);
const somar = (filiais) => Math.ceil(filiais.reduce((s, f) => s + f.trabalhadores * pesoNaSoma(f), 0));
const maiorGrau = (filiais) => filiais.reduce((g, f) => Math.max(g, f.grau_risco || 0), 0) || null;
const vigente = (dataRef) => (q, prefixo = '') => q.where(`${prefixo}inicio`, '<=', dataRef).andWhere((w) => w.whereNull(`${prefixo}fim`).orWhere(`${prefixo}fim`, '>=', dataRef));

// Trabalhadores por filial na data: empregados + terceirizados não eventuais que não têm SESMT da contratada (4.5.2)
async function trabalhadoresPorFilial(db, { dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const filiais = await db('filiais').where('ativa', true).orderBy('nome').select('id', 'nome', 'uf', 'grau_risco', 'porte');
  const empregados = await funcionariosNaData(db, COMO_MATRIZ, {}, { dataBase });
  const terceiros = await db('terceiro_alocacoes as a').join('terceiro_contratos as c', 'c.id', 'a.contrato_id')
    .where('c.trabalho_eventual', false).where('c.atendido_sesmt_contratada', false)
    .where('c.inicio', '<=', dataRef).andWhere((w) => w.whereNull('c.fim').orWhere('c.fim', '>=', dataRef))
    .andWhere((w) => w.whereNull('c.encerrado_em').orWhere('c.encerrado_em', '>', `${dataRef}T23:59:59.999-03:00`))
    .modify(vigente(dataRef), 'a.')
    .groupBy('c.filial_id').select('c.filial_id', db.raw('count(distinct a.trabalhador_id)::int as n'));
  return filiais.map((f) => {
    const proprios = empregados.filter((p) => p.filial_id === f.id).length;
    const t = terceiros.find((x) => x.filial_id === f.id);
    const terceirizados = t ? t.n : 0;
    return { filial_id: f.id, filial: f.nome, uf: f.uf, grau_risco: f.grau_risco, porte: f.porte || 'demais', empregados: proprios, terceirizados, trabalhadores: proprios + terceirizados };
  });
}

// Serviços vigentes na data, com as filiais atendidas e os profissionais
async function servicosNaData(db, { dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const servicos = await db('sesmt_servicos').modify(vigente(dataRef)).orderBy('id');
  if (!servicos.length) return [];
  const ids = servicos.map((s) => s.id);
  const atendidas = await db('sesmt_servico_filiais').whereIn('servico_id', ids).modify(vigente(dataRef));
  const profissionais = await db('sesmt_profissionais').whereIn('servico_id', ids).modify(vigente(dataRef));
  // Última mudança de equipe ou de filiais atendidas até a data (entrada ou saída): o registro no gov.br precisa ser posterior
  const datas = await db.raw(`
    select servico_id, max(d) as ultima from (
      select servico_id, inicio as d from sesmt_profissionais union all select servico_id, fim from sesmt_profissionais
      union all select servico_id, inicio from sesmt_servico_filiais union all select servico_id, fim from sesmt_servico_filiais
    ) x where d is not null and d <= ? and servico_id = any(?) group by servico_id`, [dataRef, ids]);
  return servicos.map((s) => ({
    ...s,
    ultima_mudanca: [s.inicio, (datas.rows.find((r) => r.servico_id === s.id) || {}).ultima].filter(Boolean).sort().at(-1),
    filiais_atendidas: atendidas.filter((a) => a.servico_id === s.id).map((a) => a.filial_id),
    profissionais: profissionais.filter((p) => p.servico_id === s.id)
  }));
}

// O que o serviço precisa ter, pelas filiais que atende
function exigidoDoServico(servico, filiais) {
  const atendidas = filiais.filter((f) => servico.filiais_atendidas.includes(f.filial_id));
  const trabalhadores = servico.modalidade === 'individual' ? atendidas.reduce((s, f) => s + f.trabalhadores, 0) : somar(atendidas);
  return { ...dimensionar(maiorGrau(atendidas), trabalhadores), filiais: atendidas.map((f) => f.filial_id) };
}

// Dimensionamento por UF: quem se enquadra sozinho (individual) e se a soma da UF obriga um SESMT estadual (4.4.4)
function dimensionamentoPorUf(filiais) {
  const ufs = [...new Set(filiais.map((f) => f.uf))].sort();
  return ufs.map((uf) => {
    const daUf = filiais.filter((f) => f.uf === uf).map((f) => ({ ...f, ...dimensionar(f.grau_risco, f.trabalhadores) }));
    const enquadradas = daUf.filter((f) => f.enquadra);
    const soma = somar(daUf);
    const estadual = !enquadradas.length ? dimensionar(maiorGrau(daUf), soma) : null;
    let modalidade = 'nenhuma';
    if (enquadradas.length) modalidade = enquadradas.length < daUf.length ? 'regionalizado' : 'individual';
    else if (estadual && estadual.enquadra) modalidade = 'estadual';
    return { uf, modalidade_exigida: modalidade, trabalhadores_somados: soma, filiais: daUf, estadual: estadual && estadual.enquadra ? estadual : null };
  });
}

const SITUACOES = ['grau_risco_nao_informado', 'sem_sesmt', 'filial_nao_atendida', 'equipe_incompleta', 'sem_coordenador',
  'profissional_sem_registro', 'registro_gov_pendente', 'em_dia', 'nao_obrigado'];

// Itens por filial (para o semáforo e as pendências). filiaisVisiveis: ids que o usuário enxerga (null = todas)
async function situacaoSesmt(db, filiaisVisiveis, filtros = {}, { dataBase = null } = {}) {
  const filiais = await trabalhadoresPorFilial(db, { dataBase });
  const servicos = await servicosNaData(db, { dataBase });
  const porUf = dimensionamentoPorUf(filiais);
  const itens = [];
  const add = (f, situacao, extra = {}) => itens.push({ filial_id: f.filial_id, filial: f.filial, uf: f.uf, trabalhadores: f.trabalhadores, situacao, ...extra });
  const servicoDa = (filialId) => servicos.find((s) => s.filiais_atendidas.includes(filialId));

  for (const uf of porUf) {
    for (const f of uf.filiais) {
      if (!f.grau_risco) { add(f, 'grau_risco_nao_informado'); continue; }
      const s = servicoDa(f.filial_id);
      const precisa = f.enquadra || uf.modalidade_exigida === 'regionalizado' || uf.modalidade_exigida === 'estadual';
      if (precisa && !s) {
        if (f.enquadra) add(f, 'sem_sesmt', { detalhe: `a filial se enquadra no Anexo II (${f.trabalhadores} trabalhadores, grau de risco ${f.grau_risco})` });
        else add(f, 'filial_nao_atendida', { detalhe: uf.modalidade_exigida === 'estadual' ? 'a soma da UF obriga um SESMT estadual (4.4.4)' : 'deve ser atendida pelo SESMT regionalizado da UF (4.4.3)' });
      }
    }
  }

  for (const s of servicos) {
    const sede = filiais.find((f) => f.filial_id === s.filial_sede_id);
    if (!sede) continue;
    const base = { servico_id: s.id, servico: s.nome, modalidade: s.modalidade, data_fato: s.inicio }; // data do fato para o filtro De/Até dos relatórios
    const exigido = exigidoDoServico(s, filiais);
    const { faltas } = conferirEquipe(exigido.exigido, s.profissionais);
    if (faltas.length) add(sede, 'equipe_incompleta', { ...base, detalhe: faltas.join('; ') });
    if (s.profissionais.length && !s.profissionais.some((p) => p.coordenador)) add(sede, 'sem_coordenador', { ...base, detalhe: 'o SESMT deve ser coordenado por um dos seus profissionais (4.3.4)' });
    for (const p of s.profissionais.filter((x) => !x.registro_numero || !x.cpf)) {
      add(sede, 'profissional_sem_registro', { ...base, profissional_id: p.id, profissional: p.nome, detalhe: 'informe o CPF e o número do registro profissional (4.6.1.1)' });
    }
    // Registro no gov.br: tem de existir e ser posterior à última mudança de equipe ou de filiais atendidas
    if (!s.registro_gov_em || s.registro_gov_em < s.ultima_mudanca) {
      add(sede, 'registro_gov_pendente', { ...base, detalhe: s.registro_gov_em ? `registro de ${s.registro_gov_em.split('-').reverse().join('/')} anterior à última mudança` : 'serviço ainda não registrado no gov.br (4.6.1)' });
    }
  }

  // Filial sem nenhum item: em dia (atendida) ou não obrigada
  for (const f of filiais) {
    if (itens.some((i) => i.filial_id === f.filial_id)) continue;
    const s = servicoDa(f.filial_id);
    add(f, s ? 'em_dia' : 'nao_obrigado', s ? { servico_id: s.id, servico: s.nome, modalidade: s.modalidade, data_fato: s.inicio } : {});
  }

  return itens
    .filter((i) => !filiaisVisiveis || filiaisVisiveis.includes(i.filial_id))
    .filter((i) => !filtros.filial_id || i.filial_id === Number(filtros.filial_id))
    .sort((a, b) => SITUACOES.indexOf(a.situacao) - SITUACOES.indexOf(b.situacao) || a.filial.localeCompare(b.filial));
}

module.exports = {
  FUNCOES, MODALIDADES, PORTES, HORAS, FAIXAS, MINIMO, QUADRO, SITUACOES,
  dimensionar, gruposAcima, conferirEquipe, trabalhadoresPorFilial, servicosNaData, exigidoDoServico, dimensionamentoPorUf, situacaoSesmt
};
