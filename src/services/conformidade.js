// Painel de conformidade (semáforo) por filial e por módulo, hoje ou como estava numa data-base.
// vermelho = há item vencido/faltando (ação imediata); amarelo = só itens vencendo ou para conferir;
// verde = tudo em dia; cinza = nada a verificar (ex.: filial sem prédio cadastrado).
const { situacaoTreinamentos } = require('./treinamentos');
const { situacaoAsos } = require('./asos');
const { situacaoOrdensServico } = require('./ordensServico');
const { situacaoPpci, DIAS_EQUIPAMENTO, DIAS_ALVARA } = require('./ppci');
const { situacaoOcorrencias } = require('./ocorrencias');
const { situacaoAcoes } = require('./acoes');
const { situacaoPermissoes } = require('./permissoes');
const { situacaoTerceiros } = require('./terceiros');
const { situacaoCipa } = require('./cipa');
const { situacaoSesmt } = require('./sesmt');
const { situacaoLaudos } = require('./laudos');
const { situacaoNr13 } = require('./nr13');
const { situacaoChecklists } = require('./checklists');
const { situacaoBrigada } = require('./brigada');
const { situacaoProdutos } = require('./produtosQuimicos');
const { situacaoEsocial } = require('./esocial');

const chaveSesmt = (i) => `${['em_dia', 'nao_obrigado'].includes(i.situacao) ? 'ok' : i.situacao}:${i.servico_id || ''}:${i.profissional_id || ''}`;

const chaveLaudo = (i) => (i.situacao === 'funcao_sem_avaliacao' ? `sf${i.setor_id}:${i.funcao_id}` : i.laudo_id && i.situacao !== 'em_dia' ? `l${i.laudo_id}` : i.situacao === 'sem_ltcat' ? 'ltcat' : 'ok');
const ORDEM_COR = ['cinza', 'verde', 'amarelo', 'vermelho'];
const pior = (a, b) => (ORDEM_COR.indexOf(a) >= ORDEM_COR.indexOf(b) ? a : b);

// Cada módulo: como calcular, a gravidade de cada item e a "unidade" que ele afeta.
// dataPeriodo: campo do item com a data do fato/realização usada pelo filtro De/Até dos
// relatórios (nunca o vencimento); rotuloPeriodo diz qual data é essa. Item sem essa
// data não entra no relatório quando há período.
const MODULOS = {
  treinamentos: {
    nome: 'Treinamentos',
    dataPeriodo: 'ultima_realizacao', rotuloPeriodo: 'realização',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoTreinamentos(db, req, filtros, o);
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `${i.funcionario_id}:${i.treinamento_id}` })) };
    },
    chave: (i) => `${i.funcionario_id}:${i.treinamento_id}`,
    gravidade: (i) => (['faltando', 'vencido'].includes(i.situacao) ? 'vermelho' : i.situacao === 'vencendo' ? 'amarelo' : null)
  },
  asos: {
    nome: 'ASOs',
    dataPeriodo: 'ultimo_exame', rotuloPeriodo: 'exame',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoAsos(db, req, filtros, o);
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: String(i.funcionario_id) })) };
    },
    chave: (i) => String(i.funcionario_id),
    gravidade: (i) => (['faltando', 'inapto', 'vencido', 'demissional_pendente'].includes(i.situacao) ? 'vermelho' : i.situacao === 'vencendo' ? 'amarelo' : null)
  },
  ordens_servico: {
    nome: 'Ordens de serviço',
    dataPeriodo: 'ciencia_em', rotuloPeriodo: 'ciência',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoOrdensServico(db, req, filtros, o);
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: String(i.funcionario_id) })) };
    },
    chave: (i) => String(i.funcionario_id),
    gravidade: (i) => (i.situacao !== 'em_dia' || i.pgr_vencido ? 'vermelho' : (i.epis_nunca_entregues || []).length ? 'amarelo' : null)
  },
  ppci: {
    nome: 'PPCI',
    dataPeriodo: 'data_fato', rotuloPeriodo: 'inspeção ou serviço',
    calcular: (db, req, filtros, o) => situacaoPpci(db, req, filtros, o),
    chave: (i) => (i.nivel === 'predio' ? `p${i.predio_id}` : `e${i.equipamento_id}`),
    gravidade: (i) => (i.situacao.endsWith('_vencendo') ? 'amarelo' : 'vermelho')
  },
  // Ocorrências abertas ou dos últimos 12 meses: CAT fora do prazo ou investigação atrasada = vermelho
  ocorrencias: {
    nome: 'Ocorrências (CAT e investigação)',
    dataPeriodo: 'data', rotuloPeriodo: 'ocorrência',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoOcorrencias(db, req, filtros, { dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `o${i.ocorrencia_id}` })) };
    },
    chave: (i) => `o${i.ocorrencia_id}`,
    gravidade: (i) => (['cat_pendente', 'investigacao_atrasada'].includes(i.situacao) ? 'vermelho' : i.situacao === 'cat_a_emitir' ? 'amarelo' : null)
  },
  // Plano de ação: atrasada = vermelho; vence em até 30 dias = amarelo
  acoes: {
    nome: 'Plano de ação',
    dataPeriodo: 'criada_em', rotuloPeriodo: 'criação',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoAcoes(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `a${i.acao_id}` })) };
    },
    chave: (i) => `a${i.acao_id}`,
    gravidade: (i) => (i.situacao === 'atrasada' ? 'vermelho' : i.situacao === 'vence_em_breve' ? 'amarelo' : null)
  },
  // Permissões de trabalho dos últimos 30 dias: vencida sem encerramento = vermelho; já começou sem todas as assinaturas = amarelo
  permissoes: {
    nome: 'Permissões de trabalho',
    dataPeriodo: 'data', rotuloPeriodo: 'início',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoPermissoes(db, req, filtros, { dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `pt${i.pt_id}` })) };
    },
    chave: (i) => `pt${i.pt_id}`,
    gravidade: (i) => (i.situacao === 'vencida_sem_encerramento' ? 'vermelho' : i.situacao === 'aguardando_assinaturas' ? 'amarelo' : null)
  },
  // Terceirizadas: cada exigência de cada contrato ativo (PGR/PCMSO da empresa; ASO, integração e treinamentos de quem está alocado)
  terceiros: {
    nome: 'Terceirizadas',
    dataPeriodo: 'data_documento', rotuloPeriodo: 'documento',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoTerceiros(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `${i.contrato_id}:${i.trabalhador_id || 'e'}:${i.exigencia}` })) };
    },
    chave: (i) => `${i.contrato_id}:${i.trabalhador_id || 'e'}:${i.exigencia}`,
    gravidade: (i) => (['faltando', 'vencido', 'inapto'].includes(i.situacao) ? 'vermelho' : i.situacao === 'vencendo' || i.com_restricao ? 'amarelo' : null)
  },
  // CIPA: cada filial tem os seus itens (ou um "em dia"); edital chegando e grau de risco não informado = amarelo
  cipa: {
    nome: 'CIPA',
    dataPeriodo: 'data_fato', rotuloPeriodo: 'mandato',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoCipa(db, req, filtros, { dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `${i.situacao === 'em_dia' ? 'ok' : i.situacao}:${i.membro_id || ''}` })) };
    },
    chave: (i) => `${i.situacao === 'em_dia' ? 'ok' : i.situacao}:${i.membro_id || ''}`,
    gravidade: (i) => (i.situacao === 'em_dia' ? null : ['edital_proximo', 'grau_risco_nao_informado'].includes(i.situacao) ? 'amarelo' : 'vermelho')
  },
  // SESMT (NR-4): cada filial tem os seus itens; equipe/coordenação/registro ficam na sede do serviço.
  // Filial obrigada sem SESMT, ou SESMT com equipe abaixo do Anexo II = vermelho; registro e cadastro incompletos = amarelo.
  sesmt: {
    nome: 'SESMT (NR-4)',
    dataPeriodo: 'data_fato', rotuloPeriodo: 'início do serviço',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoSesmt(db, req.usuario.perfil === 'admin' ? null : req.usuario.filiais, filtros, { dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: chaveSesmt(i) })) };
    },
    chave: (i) => chaveSesmt(i),
    gravidade: (i) => (['em_dia', 'nao_obrigado'].includes(i.situacao) ? null
      : ['sem_sesmt', 'filial_nao_atendida', 'equipe_incompleta'].includes(i.situacao) ? 'vermelho' : 'amarelo')
  },
  // Laudos: sem LTCAT ou revisão vencida = vermelho; setor/função fora do LTCAT ou revisão chegando = amarelo
  laudos: {
    nome: 'Laudos (LTCAT, insalubridade, periculosidade)',
    dataPeriodo: 'data_emissao', rotuloPeriodo: 'emissão',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoLaudos(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: chaveLaudo(i) })) };
    },
    chave: (i) => chaveLaudo(i),
    gravidade: (i) => (i.situacao === 'em_dia' ? null : ['sem_ltcat', 'revisao_vencida'].includes(i.situacao) ? 'vermelho' : 'amarelo')
  },
  // NR-13: cada equipamento ativo; inapto, sem inicial, extraordinária, vencida ou sem operador treinado = vermelho
  nr13: {
    nome: 'NR-13 (caldeiras, vasos, tubulações, tanques)',
    dataPeriodo: 'ultima_inspecao', rotuloPeriodo: 'última inspeção',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoNr13(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `q${i.equipamento_id}` })) };
    },
    chave: (i) => `q${i.equipamento_id}`,
    gravidade: (i) => (i.situacao === 'em_dia' ? null : ['inspecao_vencendo', 'avaliacao_integridade_pendente', 'prazo_nao_definido'].includes(i.situacao) ? 'amarelo' : 'vermelho')
  },
  // Inspeções configuráveis: rotina atrasada ou não conformidade crítica sem ação = vermelho
  checklists: {
    nome: 'Inspeções (checklists)',
    dataPeriodo: 'data_fato', rotuloPeriodo: 'inspeção',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoChecklists(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: i.rotina_id ? `r${i.rotina_id}` : `i${i.inspecao_id}` })) };
    },
    chave: (i) => (i.rotina_id ? `r${i.rotina_id}` : `i${i.inspecao_id}`),
    gravidade: (i) => (i.situacao === 'em_dia' ? null : i.situacao === 'atrasada' || (i.situacao === 'nao_conformidade_sem_acao' && i.criticas > 0) ? 'vermelho' : 'amarelo')
  },
  // Brigada: prédio sem brigada exigida, abaixo do mínimo, brigadista sem treinamento ou simulado atrasado = vermelho
  brigada: {
    nome: 'Brigada de incêndio e simulados',
    dataPeriodo: 'data_fato', rotuloPeriodo: 'treinamento ou simulado',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoBrigada(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `p${i.predio_id}` })) };
    },
    chave: (i) => `p${i.predio_id}`,
    gravidade: (i) => (i.situacao === 'em_dia' ? null : ['treinamento_vencendo', 'simulado_vencendo'].includes(i.situacao) ? 'amarelo' : 'vermelho')
  },
  // Produtos químicos: produto perigoso sem FDS = vermelho; classificação incompleta, FDS antiga ou não perigoso sem FDS = amarelo
  produtos_quimicos: {
    nome: 'Produtos químicos (FDS)',
    dataPeriodo: 'data_revisao', rotuloPeriodo: 'revisão da FDS',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoProdutos(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `l${i.local_id}` })) };
    },
    chave: (i) => `l${i.local_id}`,
    gravidade: (i) => (i.situacao === 'em_dia' ? null : i.situacao === 'sem_fds' && i.perigoso ? 'vermelho' : 'amarelo')
  },
  // eSocial SST (só filiais configuradas): envio atrasado, rejeitado ou dados faltando depois do prazo = vermelho
  esocial: {
    nome: 'eSocial SST (S-2210, S-2220, S-2240)',
    dataPeriodo: 'data_referencia', rotuloPeriodo: 'referência',
    async calcular(db, req, filtros, o) {
      const itens = await situacaoEsocial(db, req, filtros, { dias: o.dias, dataBase: o.dataBase });
      return { itens, unidades: itens.map((i) => ({ filial_id: i.filial_id, chave: `${i.tipo}:${i.origem_id}` })) };
    },
    chave: (i) => `${i.tipo}:${i.origem_id}`,
    gravidade: (i) => (i.situacao === 'em_dia' ? null : i.situacao === 'envio_atrasado' || i.situacao === 'rejeitado' || (i.situacao === 'dados_incompletos' && i.atrasado) ? 'vermelho' : 'amarelo')
  },
  // DDS não entra no semáforo: é feito conforme a necessidade, sem obrigatoriedade (ver services/dds.js)
};

function consolidar(modulo, itens, unidades) {
  const porUnidade = new Map();
  for (const i of itens) {
    const g = modulo.gravidade(i);
    if (g) porUnidade.set(modulo.chave(i), pior(porUnidade.get(modulo.chave(i)) || 'verde', g));
  }
  const total = new Set(unidades.map((u) => u.chave)).size;
  const vermelho = [...porUnidade.values()].filter((c) => c === 'vermelho').length;
  const amarelo = [...porUnidade.values()].filter((c) => c === 'amarelo').length;
  const resumo = {};
  for (const i of itens) if (modulo.gravidade(i)) resumo[i.situacao] = (resumo[i.situacao] || 0) + 1;
  return {
    cor: !total ? 'cinza' : vermelho ? 'vermelho' : amarelo ? 'amarelo' : 'verde',
    total, em_dia: total - vermelho - amarelo, amarelo, vermelho,
    percentual: total ? Math.round(((total - vermelho - amarelo) / total) * 1000) / 10 : null,
    resumo
  };
}

function somar(blocos) {
  const total = blocos.reduce((t, b) => t + b.total, 0);
  const emDia = blocos.reduce((t, b) => t + b.em_dia, 0);
  return {
    cor: blocos.reduce((c, b) => pior(c, b.cor), 'cinza'),
    total, em_dia: emDia,
    amarelo: blocos.reduce((t, b) => t + b.amarelo, 0),
    vermelho: blocos.reduce((t, b) => t + b.vermelho, 0),
    percentual: total ? Math.round((emDia / total) * 1000) / 10 : null
  };
}

// filiais: [{ id, nome }] já filtradas pelo escopo do usuário
async function painelConformidade(db, req, filiais, { dias = 30, diasAlvara = DIAS_ALVARA, diasEquipamento = DIAS_EQUIPAMENTO, dataBase = null } = {}) {
  const filtros = filiais.length === 1 ? { filial_id: filiais[0].id } : {};
  const calculados = {};
  for (const [chave, modulo] of Object.entries(MODULOS)) {
    const opcoes = chave === 'ppci' ? { dias: diasEquipamento, diasAlvara, dataBase } : { dias, dataBase };
    calculados[chave] = await modulo.calcular(db, req, filtros, opcoes);
  }

  const porFilial = filiais.map((f) => {
    const modulos = {};
    for (const [chave, modulo] of Object.entries(MODULOS)) {
      const { itens, unidades } = calculados[chave];
      modulos[chave] = { nome: modulo.nome, ...consolidar(modulo, itens.filter((i) => i.filial_id === f.id), unidades.filter((u) => u.filial_id === f.id)) };
    }
    return { filial_id: f.id, filial: f.nome, ...somar(Object.values(modulos)), modulos };
  });

  const geralModulos = {};
  for (const [chave, modulo] of Object.entries(MODULOS)) {
    geralModulos[chave] = { nome: modulo.nome, ...somar(porFilial.map((f) => f.modulos[chave])) };
  }
  return { filiais: porFilial, geral: { ...somar(Object.values(geralModulos)), modulos: geralModulos } };
}

module.exports = { MODULOS, painelConformidade, consolidar, ORDEM_COR };
