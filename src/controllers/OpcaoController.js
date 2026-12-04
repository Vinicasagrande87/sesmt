// GET /opcoes — as listas fixas que o front usa nos formulários e filtros (tipos, motivos, situações e seus rótulos).
// Vêm das mesmas constantes que a API usa para validar: o front não precisa repetir nenhuma lista.
const { PERFIS } = require('../middlewares/auth');
const { UFS } = require('../utils/validacao');
const { MOTIVOS } = require('./EntregaController');
const { STATUS: STATUS_FUNCIONARIO } = require('./FuncionarioController');
const acoes = require('../services/acoes');
const asos = require('../services/asos');
const cipa = require('../services/cipa');
const conformidade = require('../services/conformidade');
const dds = require('../services/dds');
const ocorrencias = require('../services/ocorrencias');
const permissoes = require('../services/permissoes');
const pgr = require('../services/pgr');
const ppci = require('../services/ppci');
const terceiros = require('../services/terceiros');
const sesmt = require('../services/sesmt');
const laudos = require('../services/laudos');
const nr13 = require('../services/nr13');
const checklists = require('../services/checklists');
const brigada = require('../services/brigada');
const produtos = require('../services/produtosQuimicos');
const esocial = require('../services/esocial');
const { RELATORIOS, SITUACOES, CORES } = require('../relatorios/definicoes');

const ROTULOS_PERFIL = {
  admin: 'Administrador (matriz)',
  gestor: 'Gestor da filial',
  tecnico: 'Técnico de segurança',
  saude: 'Saúde ocupacional',
  consulta: 'Somente consulta'
};

const ROTULOS_ASO = {
  tipos: { admissional: 'Admissional', periodico: 'Periódico', retorno_trabalho: 'Retorno ao trabalho', mudanca_risco: 'Mudança de riscos', demissional: 'Demissional' },
  resultados: { apto: 'Apto', apto_restricao: 'Apto com restrição', inapto: 'Inapto' }
};

// Lista ["a","b"] vira { a: "rótulo" }, usando o rótulo conhecido ou o próprio código
const comRotulos = (lista, rotulos = SITUACOES) => Object.fromEntries(lista.map((c) => [c, rotulos[c] || c]));

function montarOpcoes() {
  const opcoes = {
    perfis: comRotulos(PERFIS, ROTULOS_PERFIL),
    ufs: UFS,
    funcionarios: { status: comRotulos(STATUS_FUNCIONARIO, {}) },
    entregas: { motivos: MOTIVOS },
    asos: { tipos: comRotulos(asos.TIPOS, ROTULOS_ASO.tipos), resultados: comRotulos(asos.RESULTADOS, ROTULOS_ASO.resultados), situacoes: comRotulos(asos.SITUACOES) },
    pgr: { categorias: pgr.CATEGORIAS, partes_corpo: pgr.PARTES_CORPO, niveis: pgr.NIVEIS },
    ppci: {
      agentes: ppci.AGENTES,
      equipamentos: Object.fromEntries(Object.entries(ppci.EQUIPAMENTOS).map(([k, v]) => [k, v.nome])),
      outras_medidas: ppci.OUTRAS_MEDIDAS,
      manutencoes: comRotulos(ppci.MANUTENCOES, { recarga: 'Recarga', teste_hidrostatico: 'Teste hidrostático', manutencao: 'Manutenção' })
    },
    ocorrencias: {
      tipos: ocorrencias.TIPOS,
      vinculos: ocorrencias.VINCULOS,
      gravidades: ocorrencias.GRAVIDADES,
      metodos: ocorrencias.METODOS,
      tipos_causa: ocorrencias.TIPOS_CAUSA,
      categorias_causa: ocorrencias.CATEGORIAS_CAUSA,
      tipos_cat: ocorrencias.TIPOS_CAT,
      tipos_local: ocorrencias.TIPOS_LOCAL,
      exige_cat: ocorrencias.EXIGE_CAT
    },
    acoes: { origens: acoes.ORIGENS, tipos_medida: acoes.TIPOS_MEDIDA, prioridades: acoes.PRIORIDADES, status: acoes.STATUS },
    permissoes_trabalho: {
      tipos: Object.fromEntries(Object.entries(permissoes.TIPOS).map(([k, v]) => [k, v.nome])),
      papeis: permissoes.PAPEIS,
      // Para o formulário: itens do checklist, papéis exigidos e se mede a atmosfera, por tipo
      configuracao: Object.fromEntries(Object.entries(permissoes.TIPOS).map(([k, v]) => [k,
        { checklist: v.checklist.map(([chave, texto]) => ({ chave, texto })), papeis: v.papeis, medicao: !!v.medicao }])),
      validade_max_horas: permissoes.VALIDADE_MAX_HORAS,
      limites_atmosfera: permissoes.LIMITES
    },
    terceiros: { docs_empresa: terceiros.DOCS_EMPRESA, docs_trabalhador: terceiros.DOCS_TRABALHADOR },
    cipa: { cargos: cipa.CARGOS },
    dds: { frequencias: dds.FREQUENCIAS },
    laudos: {
      tipos: laudos.TIPOS,
      insalubridade: Object.fromEntries(Object.entries(laudos.GRAUS).map(([k, v]) => [k, `${v.nome} (${v.percentual}%)`])),
      periculosidade: laudos.PERICULOSIDADE,
      aposentadoria_especial: laudos.APOSENTADORIA,
      situacoes: comRotulos(laudos.SITUACOES)
    },
    nr13: { tipos: nr13.TIPOS, tipos_inspecao: nr13.TIPOS_INSPECAO, resultados: nr13.RESULTADOS, classes_fluido: nr13.CLASSES_FLUIDO, situacoes: comRotulos(nr13.SITUACOES) },
    checklists: { respostas: checklists.RESPOSTAS, situacoes: comRotulos(checklists.SITUACOES) },
    brigada: { funcoes: brigada.FUNCOES, tipos_simulado: brigada.TIPOS_SIMULADO, situacoes: comRotulos(brigada.SITUACOES) },
    produtos_quimicos: { pictogramas: produtos.PICTOGRAMAS, palavras: produtos.PALAVRAS, estados: produtos.ESTADOS, unidades: produtos.UNIDADES, situacoes: comRotulos(produtos.SITUACOES) },
    esocial: { eventos: esocial.TIPOS, retornos: esocial.RETORNOS, versao_leiaute: esocial.VERSAO_LEIAUTE, epi_compl: esocial.EPI_COMPL, situacoes: comRotulos(esocial.SITUACOES) },
    sesmt: { funcoes: sesmt.FUNCOES, modalidades: sesmt.MODALIDADES, portes: sesmt.PORTES, situacoes: comRotulos(sesmt.SITUACOES) },
    relatorios: Object.fromEntries(Object.entries(RELATORIOS).map(([k, v]) => [k, v.titulo])),
    conformidade: { modulos: Object.fromEntries(Object.entries(conformidade.MODULOS).map(([k, v]) => [k, v.nome])), cores: CORES },
    situacoes: SITUACOES
  };
  return opcoes;
}

let cache;

module.exports = {
  montarOpcoes,
  index(req, res) {
    cache = cache || montarOpcoes();
    res.set('Cache-Control', 'private, max-age=3600');
    return res.json(cache);
  }
};
