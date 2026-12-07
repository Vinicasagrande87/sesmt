// Cadastros básicos (filiais, prédios, setores, funções, funcionários) e administração
import { P, filial, motivo, arquivo, hoje, colAtivo } from './comum';

const GRAUS = { 1: 'Grau 1', 2: 'Grau 2', 3: 'Grau 3', 4: 'Grau 4' };

export const funcionarios = {
  titulo: 'Funcionários',
  lista: { rota: '/funcionarios', paginada: true },
  filtros: [{ nome: 'status', rotulo: 'Situação', opcoes: 'funcionarios.status', padrao: 'Ativo' }],
  colunas: [
    { titulo: 'Matrícula', campo: 'matricula' },
    { titulo: 'Nome', campo: 'nome' },
    { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Setor', campo: 'setor' },
    { titulo: 'Função', campo: 'funcao' },
    { titulo: 'Admissão', campo: 'data_admissao', tipo: 'data' },
    { titulo: 'Situação', campo: 'status', cor: (l) => ({ Ativo: 'verde', Afastado: 'amarelo' })[l.status] || 'cinza' }
  ],
  novo: {
    rotulo: 'Novo funcionário', quem: P.GESTAO,
    campos: [
      { nome: 'matricula', rotulo: 'Matrícula', obrigatorio: true },
      { nome: 'nome', rotulo: 'Nome completo', obrigatorio: true },
      { nome: 'cpf', rotulo: 'CPF', obrigatorio: true, dica: 'só números' },
      { nome: 'data_nascimento', rotulo: 'Nascimento', tipo: 'data', obrigatorio: true },
      { nome: 'data_admissao', rotulo: 'Admissão', tipo: 'data', obrigatorio: true },
      filial,
      { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores', obrigatorio: true },
      { nome: 'funcao_id', rotulo: 'Função', tipo: 'select', fonte: 'funcoes', obrigatorio: true }
    ]
  },
  editar: {
    quem: P.GESTAO, nome: (l) => l.nome,
    campos: [
      { nome: 'matricula', rotulo: 'Matrícula', obrigatorio: true },
      { nome: 'nome', rotulo: 'Nome completo', obrigatorio: true },
      { nome: 'status', rotulo: 'Situação', tipo: 'select', opcoes: 'funcionarios.status', obrigatorio: true },
      { nome: 'data_demissao', rotulo: 'Data do desligamento', tipo: 'data', mostrar: (v) => v.status === 'Desligado', obrigatorio: true },
      { nome: 'secao_lotacao', rotulo: 'Lotação (mudar gera histórico)', tipo: 'secao' },
      filial,
      { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores', obrigatorio: true },
      { nome: 'funcao_id', rotulo: 'Função', tipo: 'select', fonte: 'funcoes', obrigatorio: true },
      { nome: 'data_mudanca', rotulo: 'Data da mudança de lotação', tipo: 'data', ajuda: 'Só se mudou filial, setor ou função' },
      { nome: 'ciente_estabilidade_cipa', rotulo: 'Ciente da estabilidade de membro da CIPA', tipo: 'checkbox', ajuda: 'Marque só se o sistema pedir ao desligar' }
    ],
    inicial: (l) => ({ ...l, filial_id: String(l.filial_id), setor_id: String(l.setor_id), funcao_id: String(l.funcao_id) })
  },
  acoes: [
    { rotulo: 'Crachá (QR)', quem: P.CADASTRO, baixar: (l) => `/funcionarios/${l.id}/qrcode`, nomeArquivo: 'cracha.png' },
    { rotulo: 'Ficha de EPI', baixar: (l) => `/funcionarios/${l.id}/ficha-epi`, nomeArquivo: 'ficha-epi.pdf' },
    { rotulo: 'Termo de EPI', quem: P.GESTAO, rota: (l) => `/funcionarios/${l.id}/termo`, explicacao: 'Termo de responsabilidade assinado (NR-6).',
      campos: [{ nome: 'data', rotulo: 'Data da assinatura', tipo: 'data', obrigatorio: true, padrao: hoje }, arquivo()] },
    { rotulo: 'Zerar PIN', quem: P.GESTAO, metodo: 'DELETE', rota: (l) => `/funcionarios/${l.id}/pin`,
      confirmar: (l) => `Zerar o PIN de ${l.nome}? No próximo uso do crachá a pessoa cadastra um novo.` }
  ],
  detalhe: { rota: (l) => `/funcionarios/${l.id}/lotacoes`, titulo: (l) => `Histórico de lotação — ${l.nome}` }
};

export const setores = {
  titulo: 'Setores',
  lista: { rota: '/setores' },
  colunas: [{ titulo: 'Setor', campo: 'nome' }, { titulo: 'Filial', campo: 'filial' }, { titulo: 'Centro de custo', campo: 'centro_custo' }, colAtivo()],
  novo: { rotulo: 'Novo setor', quem: P.GESTAO, campos: [filial, { nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'centro_custo', rotulo: 'Centro de custo' }] },
  editar: { quem: P.GESTAO, nome: (l) => l.nome, campos: [{ nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'centro_custo', rotulo: 'Centro de custo' }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] }
};

const camposPredio = [
  { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
  { nome: 'area_m2', rotulo: 'Área (m²)', tipo: 'numero' },
  { nome: 'altura_m', rotulo: 'Altura (m)', tipo: 'numero' },
  { nome: 'ocupacao', rotulo: 'Ocupação', dica: 'ex.: escritório, depósito' },
  { nome: 'cep', rotulo: 'CEP' },
  { nome: 'logradouro', rotulo: 'Logradouro' },
  { nome: 'numero', rotulo: 'Número' },
  { nome: 'bairro', rotulo: 'Bairro' }
];
export const predios = {
  titulo: 'Prédios',
  lista: { rota: '/predios' },
  colunas: [
    { titulo: 'Prédio', campo: 'nome' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Área (m²)', campo: 'area_m2' }, { titulo: 'Ocupação', campo: 'ocupacao' }, colAtivo()
  ],
  novo: { rotulo: 'Novo prédio', quem: P.GESTAO, campos: [filial, ...camposPredio] },
  editar: { quem: P.GESTAO, nome: (l) => l.nome, campos: [...camposPredio, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] },
  detalhe: { rota: (l) => `/predios/${l.id}/ppci`, titulo: (l) => `PPCI do prédio ${l.nome}` }
};

const camposFuncao = [
  { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
  { nome: 'cbo', rotulo: 'CBO' },
  { nome: 'periodicidade_aso_meses', rotulo: 'ASO periódico a cada (meses)', tipo: 'numero', ajuda: 'Conforme o PCMSO' },
  { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea' }
];
export const funcoes = {
  titulo: 'Funções',
  lista: { rota: '/funcoes', porFilial: false },
  colunas: [{ titulo: 'Função', campo: 'nome' }, { titulo: 'CBO', campo: 'cbo' }, { titulo: 'ASO (meses)', campo: 'periodicidade_aso_meses' }, colAtivo('ativa')],
  novo: { rotulo: 'Nova função', quem: P.MATRIZ, campos: camposFuncao },
  editar: { quem: P.MATRIZ, nome: (l) => l.nome, campos: [...camposFuncao, { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }] },
  acoes: [{
    rotulo: 'Treinamentos exigidos', quem: P.MATRIZ, metodo: 'PUT', rota: (l) => `/funcoes/${l.id}/treinamentos`, carregar: (l) => `/funcoes/${l.id}/treinamentos`,
    titulo: (l) => `Treinamentos exigidos — ${l.nome}`,
    campos: [{ nome: 'treinamento_ids', rotulo: 'Treinamentos', tipo: 'multi', fonte: 'treinamentos' }],
    inicial: (l, d) => ({ treinamento_ids: d.treinamentos.map((t) => String(t.id)) })
  }],
  detalhe: { rota: (l) => `/funcoes/${l.id}/treinamentos`, titulo: (l) => `Função ${l.nome}` }
};

const camposFilial = [
  { nome: 'nome', rotulo: 'Nome', obrigatorio: true, max: 255 },
  { nome: 'tipo', rotulo: 'Tipo', dica: 'ex.: Unidade, Sede', max: 30 },
  { nome: 'cnpj', rotulo: 'CNPJ', obrigatorio: true },
  { nome: 'razao_social', rotulo: 'Razão social', max: 255 },
  { nome: 'uf', rotulo: 'UF', tipo: 'select', opcoes: 'ufs', obrigatorio: true },
  { nome: 'cidade', rotulo: 'Cidade', obrigatorio: true, max: 255 },
  { nome: 'bairro', rotulo: 'Bairro', obrigatorio: true, max: 255 },
  { nome: 'cep', rotulo: 'CEP' },
  { nome: 'logradouro', rotulo: 'Logradouro', max: 255 },
  { nome: 'numero', rotulo: 'Número', max: 20 },
  { nome: 'complemento', rotulo: 'Complemento', max: 255 },
  { nome: 'grau_risco', rotulo: 'Grau de risco (NR-4)', tipo: 'select', opcoes: GRAUS, numerico: true },
  { nome: 'porte', rotulo: 'Porte', tipo: 'select', opcoes: 'sesmt.portes' },
  { nome: 'matriz', rotulo: 'É a matriz', tipo: 'checkbox' },
  { nome: 'possui_spie', rotulo: 'Possui SPIE (NR-13)', tipo: 'checkbox' }
];
export const filiais = {
  titulo: 'Filiais',
  lista: { rota: '/filiais', porFilial: false },
  colunas: [
    { titulo: 'Filial', campo: 'nome' }, { titulo: 'Cidade', valor: (l) => `${l.cidade}/${l.uf}` }, { titulo: 'CNPJ', campo: 'cnpj' },
    { titulo: 'Grau de risco', campo: 'grau_risco' }, { titulo: 'Matriz', campo: 'matriz', tipo: 'simnao' }, colAtivo('ativa')
  ],
  novo: { rotulo: 'Nova filial', quem: P.MATRIZ, campos: camposFilial },
  editar: { quem: P.MATRIZ, nome: (l) => l.nome, campos: [...camposFilial, { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }],
    inicial: (l) => ({ ...l, grau_risco: l.grau_risco ? String(l.grau_risco) : '' }) },
  // "Excluir" não apaga: o backend só inativa (PUT { ativa: false }) e a filial pode ser reativada.
  acoes: [
    { rotulo: 'Excluir', perigo: true, quem: P.MATRIZ, mostrar: (l) => l.ativa !== false, metodo: 'PUT', rota: (l) => `/filiais/${l.id}`,
      corpo: () => ({ ativa: false }),
      confirmar: (l) => `Excluir a filial ${l.nome}? Ela não é apagada, só fica inativa (não aparece nos cadastros novos) e pode ser reativada depois.` },
    { rotulo: 'Reativar', quem: P.MATRIZ, mostrar: (l) => l.ativa === false, metodo: 'PUT', rota: (l) => `/filiais/${l.id}`,
      corpo: () => ({ ativa: true }) }
  ]
};

// ---------- Administração ----------
export const usuarios = {
  titulo: 'Usuários',
  lista: { rota: '/usuarios', porFilial: false },
  colunas: [
    { titulo: 'Nome', campo: 'nome' }, { titulo: 'E-mail', campo: 'email' },
    { titulo: 'Perfil', campo: 'perfil', tipo: 'opcao', opcoes: 'perfis' },
    { titulo: 'Filiais', valor: (l) => (l.perfil === 'admin' ? 'Todas' : (l.filiais || []).map((f) => f.nome).join(', ')) },
    colAtivo()
  ],
  novo: {
    rotulo: 'Novo usuário', quem: P.MATRIZ,
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'email', rotulo: 'E-mail', tipo: 'email', obrigatorio: true },
      { nome: 'senha', rotulo: 'Senha inicial', tipo: 'senha', obrigatorio: true, ajuda: 'A pessoa pode trocar depois' },
      { nome: 'perfil', rotulo: 'Perfil', tipo: 'select', opcoes: 'perfis', obrigatorio: true },
      { nome: 'filiais', rotulo: 'Filiais em que atua', tipo: 'multi', fonte: 'filiais', mostrar: (v) => v.perfil !== 'admin' }
    ]
  },
  editar: {
    quem: P.MATRIZ, nome: (l) => l.nome,
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'perfil', rotulo: 'Perfil', tipo: 'select', opcoes: 'perfis', obrigatorio: true },
      { nome: 'filiais', rotulo: 'Filiais em que atua', tipo: 'multi', fonte: 'filiais', mostrar: (v) => v.perfil !== 'admin' },
      { nome: 'senha', rotulo: 'Nova senha', tipo: 'senha', ajuda: 'Deixe em branco para manter' },
      { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }
    ],
    inicial: (l) => ({ ...l, filiais: (l.filiais || []).map((f) => String(f.id)) })
  },
  acoes: [{ rotulo: 'Encerrar sessões', quem: P.MATRIZ, mostrar: (l, ctx) => l.id !== ctx.usuario.id, rota: (l) => `/usuarios/${l.id}/encerrar-sessoes`, confirmar: (l) => `Desconectar ${l.nome} de todos os aparelhos?` }]
};

export const destinatarios = {
  titulo: 'Destinatários dos avisos',
  lista: { rota: '/avisos/destinatarios', porFilial: false, extrair: (d) => [...(d.admins || []).map((a) => ({ ...a, admin: true })), ...(d.extras || [])] },
  rodape: 'Todos os administradores recebem os avisos semanais de vencimento',
  colunas: [
    { titulo: 'Nome', campo: 'nome' }, { titulo: 'E-mail', campo: 'email' },
    { titulo: 'Recebe de', valor: (l) => (l.admin ? 'Todas (administrador)' : (l.filiais || []).map((f) => f.nome || f).join(', ') || 'Todas as filiais') },
    colAtivo()
  ],
  novo: {
    rotulo: 'Novo destinatário', quem: P.MATRIZ,
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'email', rotulo: 'E-mail', tipo: 'email', obrigatorio: true },
      { nome: 'filial_ids', rotulo: 'Só destas filiais (vazio = todas)', tipo: 'multi', fonte: 'filiais', vazioNulo: true }
    ]
  },
  editar: {
    quem: P.MATRIZ, mostrar: (l) => !l.admin, nome: (l) => l.nome,
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'filial_ids', rotulo: 'Só destas filiais (vazio = todas)', tipo: 'multi', fonte: 'filiais', vazioNulo: true },
      { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }
    ],
    rota: (l) => `/avisos/destinatarios/${l.id}`,
    inicial: (l) => ({ ...l, filial_ids: (l.filiais || []).map((f) => String(f.id || f)) })
  },
  extras: [{ rotulo: 'Enviar avisos agora', quem: P.MATRIZ, rota: () => '/avisos/enviar', confirmar: 'Enviar agora o e-mail de vencimentos para todos os destinatários?' }]
};

export const envios = {
  titulo: 'Envios de avisos',
  lista: { rota: '/avisos/envios', porFilial: false },
  colunas: [
    { titulo: 'Quando', campo: 'created_at', tipo: 'datahora' }, { titulo: 'Referência', campo: 'referencia' },
    { titulo: 'Para', campo: 'destinatario' }, { titulo: 'Itens', campo: 'total_itens' }, { titulo: 'Situação', campo: 'status' }
  ]
};

export const fechamentos = {
  titulo: 'Fechamentos mensais',
  lista: { rota: '/fechamentos', extrair: (d) => d.fechamentos || d },
  rodape: 'O fechamento sela o mês: o resumo e o hash ficam guardados e qualquer alteração posterior aparece na conferência',
  colunas: [
    { titulo: 'Competência', campo: 'competencia' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Data-base', campo: 'data_base', tipo: 'data' }, { titulo: 'Fechado em', campo: 'created_at', tipo: 'datahora' }
  ],
  novo: {
    rotulo: 'Fechar mês', quem: P.GESTAO,
    campos: [filial, { nome: 'competencia', rotulo: 'Competência (AAAA-MM)', obrigatorio: true, dica: 'ex.: 2026-11' }]
  },
  detalhe: { rota: (l) => `/fechamentos/${l.id}/conferencia`, titulo: (l) => `Conferência do fechamento ${l.competencia}` }
};

export const auditoria = {
  titulo: 'Auditoria',
  lista: { rota: '/auditoria', paginada: true },
  colunas: [
    { titulo: 'Quando', campo: 'created_at', tipo: 'datahora' }, { titulo: 'Usuário', campo: 'usuario' },
    { titulo: 'Ação', campo: 'acao' }, { titulo: 'Tabela', campo: 'tabela' }, { titulo: 'Registro', campo: 'registro_id' }
  ],
  detalhe: { titulo: (l) => `Auditoria nº ${l.sequencia || l.id}` }
};

export const relatoriosEmitidos = {
  titulo: 'Relatórios emitidos',
  lista: { rota: '/relatorios-emitidos', paginada: true },
  colunas: [
    { titulo: 'Emitido em', campo: 'created_at', tipo: 'datahora' }, { titulo: 'Relatório', campo: 'tipo', tipo: 'opcao', opcoes: 'relatorios' },
    { titulo: 'Formato', campo: 'formato' }, { titulo: 'Código', campo: 'codigo_verificacao' }, { titulo: 'Por', campo: 'usuario' }
  ],
  acoes: [{ rotulo: 'Verificar', link: (l) => `/verificar/${l.codigo_verificacao}` }]
};

export const horas = {
  titulo: 'Horas trabalhadas',
  lista: { rota: '/horas-trabalhadas' },
  rodape: 'Base das taxas de frequência e gravidade (NBR 14280)',
  colunas: [{ titulo: 'Competência', campo: 'competencia' }, { titulo: 'Filial', campo: 'filial' }, { titulo: 'Horas', campo: 'horas' }],
  novo: {
    rotulo: 'Informar horas', quem: P.GESTAO, metodo: 'PUT',
    campos: [filial, { nome: 'competencia', rotulo: 'Competência (AAAA-MM)', obrigatorio: true }, { nome: 'horas', rotulo: 'Horas trabalhadas no mês', tipo: 'numero', obrigatorio: true }]
  }
};

export { motivo };

// Campanhas e divulgações que aparecem na página inicial
const camposCampanha = [
  { nome: 'titulo', rotulo: 'Título', obrigatorio: true },
  { nome: 'texto', rotulo: 'Texto', tipo: 'textarea', linhas: 3, inteira: true },
  { nome: 'link', rotulo: 'Link (opcional)', dica: 'https://…' },
  { nome: 'inicio', rotulo: 'Aparece a partir de', tipo: 'data' },
  { nome: 'fim', rotulo: 'Até (vazio = sem prazo)', tipo: 'data' }
];
export const campanhas = {
  titulo: 'Campanhas',
  lista: { rota: '/campanhas', porFilial: false },
  rodape: 'Aparecem na página inicial durante o período informado',
  colunas: [
    { titulo: 'Título', campo: 'titulo' },
    { titulo: 'Filial', valor: (l) => l.filial || 'Todas' },
    { titulo: 'Início', campo: 'inicio', tipo: 'data' },
    { titulo: 'Fim', campo: 'fim', tipo: 'data' },
    { titulo: 'Imagem', valor: (l) => (l.imagem_id ? 'Sim' : '—') },
    colAtivo('ativa')
  ],
  novo: {
    rotulo: 'Nova campanha', quem: P.GESTAO,
    campos: [
      ...camposCampanha,
      { nome: 'filial_id', rotulo: 'Filial (vazio = todas, só admin)', tipo: 'select', fonte: 'filiais', vazioNulo: true },
      { nome: 'imagem', rotulo: 'Imagem (JPG, PNG ou WEBP, até 3 MB)', tipo: 'arquivo' }
    ],
    inicial: () => ({ inicio: hoje() })
  },
  editar: {
    quem: P.GESTAO, nome: (l) => l.titulo,
    campos: [
      ...camposCampanha,
      { nome: 'imagem', rotulo: 'Trocar imagem', tipo: 'arquivo' },
      { nome: 'remover_imagem', rotulo: 'Remover a imagem', tipo: 'checkbox' },
      { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }
    ],
    rota: (l) => `/campanhas/${l.id}`
  },
  // "Excluir" não apaga: o backend só inativa (PUT { ativa: false }) e o anúncio sai da home.
  acoes: [
    { rotulo: 'Excluir', perigo: true, quem: P.GESTAO, mostrar: (l) => l.ativa !== false, metodo: 'PUT', rota: (l) => `/campanhas/${l.id}`,
      corpo: () => ({ ativa: false }),
      confirmar: (l) => `Excluir o anúncio "${l.titulo}"? Ele sai da página inicial e pode ser reativado depois em Administração › Campanhas.` },
    { rotulo: 'Reativar', quem: P.GESTAO, mostrar: (l) => l.ativa === false, metodo: 'PUT', rota: (l) => `/campanhas/${l.id}`,
      corpo: () => ({ ativa: true }) }
  ]
};
