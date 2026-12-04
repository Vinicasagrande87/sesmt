// Módulos do sistema, na ordem do menu. "relatorio" é o tipo em /relatorios/:tipo (e a chave no painel de conformidade).
export const GRUPOS = [
  {
    nome: 'Pessoas',
    modulos: [
      { chave: 'treinamentos', nome: 'Treinamentos' },
      { chave: 'asos', nome: 'ASOs (NR-7)' },
      { chave: 'ordens_servico', nome: 'Ordens de serviço' },
      { chave: 'terceiros', nome: 'Terceirizadas' }
    ]
  },
  {
    nome: 'Riscos e laudos',
    modulos: [
      { chave: 'laudos', nome: 'Laudos (LTCAT, NR-15, NR-16)' },
      { chave: 'produtos_quimicos', nome: 'Produtos químicos (FDS)' },
      { chave: 'nr13', nome: 'NR-13' },
      { chave: 'checklists', nome: 'Inspeções (checklists)' }
    ]
  },
  {
    nome: 'Emergência',
    modulos: [
      { chave: 'ppci', nome: 'PPCI e equipamentos' },
      { chave: 'brigada', nome: 'Brigada e simulados' }
    ]
  },
  {
    nome: 'Gestão',
    modulos: [
      { chave: 'ocorrencias', nome: 'Ocorrências e CAT' },
      { chave: 'acoes', nome: 'Plano de ação' },
      { chave: 'permissoes', nome: 'Permissões de trabalho' },
      { chave: 'cipa', nome: 'CIPA (NR-5)' },
      { chave: 'sesmt', nome: 'SESMT (NR-4)' },
      { chave: 'esocial', nome: 'eSocial SST' }
    ]
  }
];

export const MODULOS = GRUPOS.flatMap((g) => g.modulos);
export const moduloPorChave = (chave) => MODULOS.find((m) => m.chave === chave);
