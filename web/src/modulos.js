// Módulos do sistema. "chave" é o tipo em /relatorios/:tipo (e a chave no painel de conformidade).
// "ilustracao" é o desenho do painel lateral; "descricao" é o subtítulo da tela.
export const GRUPOS = [
  {
    nome: 'Pessoas',
    modulos: [
      { chave: 'treinamentos', nome: 'Treinamentos', descricao: 'Treinamentos exigidos por função e vencimentos' },
      { chave: 'asos', nome: 'ASO', descricao: 'Exames ocupacionais (NR-7) e vencimentos', ilustracao: 'saude' },
      { chave: 'ordens_servico', nome: 'PGR', descricao: 'Ordens de serviço com ciência do funcionário (NR-1)' },
      { chave: 'terceiros', nome: 'Terceirizadas', descricao: 'Documentos e trabalhadores das contratadas' }
    ]
  },
  {
    nome: 'Riscos e laudos',
    modulos: [
      { chave: 'laudos', nome: 'Laudos', descricao: 'LTCAT, insalubridade (NR-15) e periculosidade (NR-16)' },
      { chave: 'produtos_quimicos', nome: 'FDS', descricao: 'Produtos químicos e fichas de segurança (NR-26)' },
      { chave: 'nr13', nome: 'NR-13', descricao: 'Caldeiras, vasos de pressão, tubulações e tanques' },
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
      { chave: 'ocorrencias', nome: 'Ocorrências', descricao: 'Acidentes, CAT e investigação' },
      { chave: 'acoes', nome: 'Plano de ação', descricao: 'Ações corretivas e prazos' },
      { chave: 'permissoes', nome: 'Permissões de trabalho', descricao: 'Altura, espaço confinado, a quente e elétrica' },
      { chave: 'cipa', nome: 'CIPA', descricao: 'Mandato, reuniões e treinamento (NR-5)' },
      { chave: 'sesmt', nome: 'SESMT', descricao: 'Dimensionamento e equipe (NR-4)' },
      { chave: 'esocial', nome: 'eSocial', descricao: 'Eventos S-2210, S-2220 e S-2240' }
    ]
  }
];

export const MODULOS = GRUPOS.flatMap((g) => g.modulos);
export const moduloPorChave = (chave) => MODULOS.find((m) => m.chave === chave);

// Abas fixas no topo; o resto fica em "Mais"
export const ABAS = [
  { to: '/', nome: 'Painel' },
  { to: '/epi', nome: 'EPI' },
  ...['treinamentos', 'asos', 'ordens_servico', 'ppci', 'ocorrencias'].map((c) => ({ to: `/modulo/${c}`, nome: moduloPorChave(c).nome }))
];
