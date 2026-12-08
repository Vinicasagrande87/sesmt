// Abas de cada página. "pendencias: true" usa a lista do relatório oficial do módulo (mesmo conteúdo do PDF).
import * as E from './estrutura';
import * as EPI from './epi';
import * as PS from './pessoas';
import * as R from './riscos';
import * as EM from './emergencia';
import * as G from './gestao';

const pend = { nome: 'Pendências', pendencias: true };

export const PAGINAS = {
  epi: { abas: [{ nome: 'Trocas', componente: 'trocasEpi' }, { nome: 'Entregas', cadastro: EPI.entregas }, { nome: 'Catálogo', cadastro: EPI.catalogoEpi },
    { nome: 'Estoque', cadastro: EPI.estoque }, { nome: 'Lotes', cadastro: EPI.lotes }, { nome: 'Movimentações', cadastro: EPI.movimentacoes },
    { nome: 'Transferências', cadastro: EPI.transferencias }, { nome: 'Fornecedores', cadastro: EPI.fornecedores }] },
  treinamentos: { abas: [pend, { nome: 'Turmas', cadastro: PS.turmas }, { nome: 'Certificados', cadastro: PS.certificados }, { nome: 'Catálogo', cadastro: PS.catalogoTreinamentos }] },
  asos: { abas: [pend, { nome: 'ASOs', cadastro: PS.asos }] },
  ordens_servico: { abas: [pend, { nome: 'Ordens de serviço', cadastro: PS.ordensServico }, { nome: 'PGR', cadastro: PS.pgrs }] },
  terceiros: { abas: [pend, { nome: 'Empresas', cadastro: PS.empresas }, { nome: 'Contratos', cadastro: PS.contratos }, { nome: 'Consulta de acesso', cadastro: PS.acessoTerceiro }] },
  laudos: { abas: [pend, { nome: 'Laudos', cadastro: R.laudos }, { nome: 'Adicionais', cadastro: R.adicionais }] },
  produtos_quimicos: { abas: [pend, { nome: 'Produtos', cadastro: R.produtos }, { nome: 'Locais e QR', cadastro: R.locaisProdutos }] },
  checklists: { abas: [pend, { nome: 'Rotinas', cadastro: R.rotinas }, { nome: 'Realizadas', cadastro: R.inspecoesFeitas }, { nome: 'Modelos', cadastro: R.modelos }] },
  ppci: { abas: [pend, { nome: 'Equipamentos', cadastro: EM.equipamentos }, { nome: 'PPCI', cadastro: EM.ppcis }, { nome: 'Alvarás', cadastro: EM.alvaras }, { nome: 'Prédios', cadastro: E.predios }] },
  brigada: { abas: [pend, { nome: 'Brigadas', cadastro: EM.brigadas }] },
  acoes: { abas: [pend, { nome: 'Plano de ação', cadastro: G.acoes }, { nome: 'Minhas ações', cadastro: G.minhasAcoes }] },
  ocorrencias: { abas: [pend, { nome: 'Ocorrências', cadastro: G.ocorrencias }, { nome: 'Indicadores', cadastro: G.indicadores }] },
  cipa: { abas: [pend, { nome: 'Mandatos', cadastro: G.mandatos }, { nome: 'Dimensionamento', cadastro: G.dimensionamentoCipa }, { nome: 'Estabilidades', cadastro: G.estabilidades }] },
  sesmt: { abas: [pend, { nome: 'Serviços', cadastro: G.servicosSesmt }, { nome: 'Dimensionamento', cadastro: G.dimensionamentoSesmt }] },
  esocial: { abas: [pend, { nome: 'Obrigações', cadastro: G.obrigacoesEsocial }, { nome: 'Eventos', cadastro: G.eventosEsocial }, { nome: 'Configuração', cadastro: G.configEsocial }] },
  relatorios: { abas: [{ nome: 'Relatórios', componente: 'relatorios' }, { nome: 'Relatórios emitidos', cadastro: E.relatoriosEmitidos }] },
  dds: { abas: [{ nome: 'DDS', cadastro: G.dds }, { nome: 'Pendências', cadastro: G.pendenciasDds }, { nome: 'Participação', cadastro: G.indicadoresDds }, { nome: 'Temas', cadastro: G.temasDds }, { nome: 'Metas', cadastro: G.metasDds }] },
  cadastros: { abas: [{ nome: 'Funcionários', cadastro: E.funcionarios }, { nome: 'Setores', cadastro: E.setores }, { nome: 'Prédios', cadastro: E.predios },
    { nome: 'Funções', cadastro: E.funcoes }, { nome: 'Filiais', cadastro: E.filiais }] },
  filiais: { abas: [{ nome: 'Filiais', cadastro: E.filiais }] },
  administracao: { abas: [{ nome: 'Campanhas', cadastro: E.campanhas }, { nome: 'Usuários', cadastro: E.usuarios }, { nome: 'Avisos por e-mail', cadastro: E.destinatarios }, { nome: 'Envios', cadastro: E.envios },
    { nome: 'Horas trabalhadas', cadastro: E.horas }, { nome: 'Fechamentos', cadastro: E.fechamentos }, { nome: 'Relatórios emitidos', cadastro: E.relatoriosEmitidos },
    { nome: 'Auditoria', cadastro: E.auditoria }] }
};
