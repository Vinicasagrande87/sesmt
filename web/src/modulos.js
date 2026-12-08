// Módulos do sistema. "chave" é o tipo em /relatorios/:tipo (e a chave no painel de conformidade).
// "ilustracao" é o desenho do painel lateral; "descricao" é o subtítulo da tela.
export const GRUPOS = [
  {
    nome: 'Pessoas',
    modulos: [
      { chave: 'filiais', nome: 'Filiais', descricao: 'Unidades e filiais: cadastro, edição e desativação' },
      { chave: 'treinamentos', nome: 'Treinamentos', descricao: 'Treinamentos exigidos por função e vencimentos' },
      { chave: 'asos', nome: 'ASO', descricao: 'Exames ocupacionais (NR-7) e vencimentos', ilustracao: 'saude' },
      { chave: 'ordens_servico', nome: 'PGR', descricao: 'Ordens de serviço com ciência do funcionário (NR-1)' },
      { chave: 'terceiros', nome: 'Terceirizadas', descricao: 'Documentos e trabalhadores das contratadas' },
      { chave: 'dds', nome: 'DDS', descricao: 'Diálogo diário de segurança: registro, presença e metas', semRelatorio: true },
      { chave: 'cadastros', nome: 'Funcionários e cadastros', descricao: 'Funcionários, setores, prédios, funções e filiais', semRelatorio: true }
    ]
  },
  {
    nome: 'Riscos e laudos',
    modulos: [
      { chave: 'laudos', nome: 'Laudos', descricao: 'LTCAT, insalubridade (NR-15) e periculosidade (NR-16)' },
      { chave: 'produtos_quimicos', nome: 'FDS', descricao: 'Produtos químicos e fichas de segurança (NR-26)' },
      { chave: 'checklists', nome: 'Inspeções', descricao: 'Rotinas de inspeção com checklist' }
    ]
  },
  {
    nome: 'Emergência',
    modulos: [
      { chave: 'ppci', nome: 'PPCI', descricao: 'Alvará, extintores e inspeções por prédio', ilustracao: 'fogo' },
      { chave: 'brigada', nome: 'Brigada', descricao: 'Brigadistas treinados e simulados', ilustracao: 'fogo' }
    ]
  },
  {
    nome: 'Gestão',
    modulos: [
      { chave: 'relatorios', nome: 'Relatórios', descricao: 'PDF e Excel de todas as áreas, com código de verificação', semRelatorio: true },
      { chave: 'ocorrencias', nome: 'Ocorrências', descricao: 'Acidentes, CAT e investigação' },
      { chave: 'acoes', nome: 'Plano de ação', descricao: 'Ações corretivas, responsáveis e prazos' },
      { chave: 'cipa', nome: 'CIPA', descricao: 'Mandato, reuniões e treinamento (NR-5)' },
      { chave: 'sesmt', nome: 'SESMT', descricao: 'Dimensionamento e equipe (NR-4)' },
      { chave: 'esocial', nome: 'eSocial', descricao: 'Eventos S-2210, S-2220 e S-2240' }
    ]
  },
  {
    nome: 'Sistema',
    modulos: [
      { chave: 'administracao', nome: 'Administração', descricao: 'Usuários, avisos, fechamentos, auditoria', semRelatorio: true, quem: ['admin', 'gestor'] }
    ]
  }
];

export const MODULOS = GRUPOS.flatMap((g) => g.modulos);
// EPI tem aba própria no topo (não é módulo do painel de conformidade)
export const EPI = { chave: 'epi', nome: 'EPI', descricao: 'Entregas por QR, troca programada, estoque e CA', semRelatorio: true, ilustracao: 'epi' };

export const moduloPorChave = (chave) => (chave === 'epi' ? EPI : MODULOS.find((m) => m.chave === chave));

// Abas fixas no topo; o resto fica em "Mais"
export const ABAS = [
  { to: '/', nome: 'Painel' },
  { to: '/epi', nome: 'EPI' },
  ...['treinamentos', 'asos', 'ordens_servico', 'ppci', 'ocorrencias'].map((c) => ({ to: `/modulo/${c}`, nome: moduloPorChave(c).nome }))
];
