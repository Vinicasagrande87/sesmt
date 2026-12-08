// Laudos, produtos químicos (NR-26) e inspeções configuráveis
import { P, filial, observacao, arquivo, hoje, anular, baixar, abrirAcao, colAnulado, colAtivo } from './comum';

// ---------- Laudos ----------
export const laudos = {
  titulo: 'Laudos',
  lista: { rota: '/laudos' },
  colunas: [
    { titulo: 'Tipo', campo: 'tipo', tipo: 'opcao', opcoes: 'laudos.tipos' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Emissão', campo: 'data_emissao', tipo: 'data' }, { titulo: 'Revisar até', campo: 'revisar_ate', tipo: 'data' },
    { titulo: 'Responsável', campo: 'responsavel_nome' }, { titulo: 'Conclusões', valor: (l) => (Array.isArray(l.conclusoes) ? l.conclusoes.length : l.conclusoes) },
    { titulo: 'Situação', valor: (l) => (l.anulado ? 'Anulado' : l.vigente ? 'Vigente' : 'Substituído'), cor: (l) => (l.anulado ? 'cinza' : l.vigente ? 'verde' : 'cinza') }
  ],
  novo: {
    rotulo: 'Novo laudo', quem: P.OPERACAO, largo: true,
    explicacao: 'O laudo novo substitui o anterior do mesmo tipo na filial. As conclusões definem os adicionais de cada funcionário (por setor e função).',
    campos: [
      filial,
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'laudos.tipos', obrigatorio: true },
      { nome: 'data_emissao', rotulo: 'Emissão', tipo: 'data', obrigatorio: true },
      { nome: 'revisar_ate', rotulo: 'Revisar até', tipo: 'data' },
      { nome: 'responsavel_nome', rotulo: 'Responsável técnico', obrigatorio: true },
      { nome: 'responsavel_registro', rotulo: 'Registro (CREA/CRM)', obrigatorio: true },
      { nome: 'art_numero', rotulo: 'Nº da ART' },
      observacao,
      arquivo(true, 'Laudo assinado (PDF)'),
      { nome: 'conclusoes', rotulo: 'Conclusões por setor e função', tipo: 'lista', adicionar: 'Conclusão', obrigatorio: true, subcampos: [
        { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores', obrigatorio: true },
        { nome: 'funcao_id', rotulo: 'Função', tipo: 'select', fonte: 'funcoes', obrigatorio: true },
        { nome: 'sem_exposicao', rotulo: 'Sem exposição', tipo: 'checkbox' },
        { nome: 'agente', rotulo: 'Agente', obrigatorio: true, mostrar: (v) => !v.sem_exposicao },
        { nome: 'codigo_agente', rotulo: 'Código (tabela 24 eSocial)', mostrar: (v) => !v.sem_exposicao },
        { nome: 'nr15_anexo', rotulo: 'Anexo da NR-15', mostrar: (v) => !v.sem_exposicao },
        { nome: 'insalubridade', rotulo: 'Insalubridade', tipo: 'select', opcoes: 'laudos.insalubridade', vazio: 'Não', mostrar: (v) => !v.sem_exposicao },
        { nome: 'periculosidade', rotulo: 'Periculosidade', tipo: 'select', opcoes: 'laudos.periculosidade', vazio: 'Não', mostrar: (v) => !v.sem_exposicao },
        { nome: 'aposentadoria_especial', rotulo: 'Aposentadoria especial (anos)', tipo: 'select', opcoes: 'laudos.aposentadoria_especial', numerico: true, vazio: 'Não', mostrar: (v) => !v.sem_exposicao },
        { nome: 'epi_eficaz', rotulo: 'EPI eficaz', tipo: 'simnao', permiteNa: true, mostrar: (v) => !v.sem_exposicao },
        { nome: 'observacao', rotulo: 'Observação' }
      ] }
    ]
  },
  acoes: [baixar('Arquivo', (l) => `/laudos/${l.id}/arquivo`), anular((l) => `/laudos/${l.id}/anular`)],
  detalhe: { rota: (l) => `/laudos/${l.id}`, titulo: () => 'Laudo', sub: { conclusoes: { titulo: 'Conclusões', colunas: ['setor', 'funcao', 'agente', 'insalubridade', 'periculosidade', 'aposentadoria_especial', 'epi_eficaz'] } } }
};

export const adicionais = {
  titulo: 'Adicionais por funcionário',
  lista: { rota: '/laudos/adicionais' },
  rodape: 'Insalubridade e periculosidade não se acumulam: o funcionário escolhe a mais vantajosa',
  colunas: [
    { titulo: 'Funcionário', campo: 'nome' }, { titulo: 'Matrícula', campo: 'matricula' }, { titulo: 'Setor', campo: 'setor' }, { titulo: 'Função', campo: 'funcao' },
    { titulo: 'Insalubridade', campo: 'insalubridade', tipo: 'opcao', opcoes: 'laudos.insalubridade' },
    { titulo: 'Periculosidade', campo: 'periculosidade', tipo: 'opcao', opcoes: 'laudos.periculosidade' },
    { titulo: 'No LTCAT', valor: (l) => (l.avaliado_no_ltcat ? 'Avaliado' : 'Fora do laudo'), cor: (l) => (l.avaliado_no_ltcat ? 'verde' : 'amarelo') }
  ]
};

// ---------- Produtos químicos ----------
const camposProduto = [
  { nome: 'nome', rotulo: 'Nome comercial', obrigatorio: true },
  { nome: 'fabricante', rotulo: 'Fabricante' },
  { nome: 'finalidade', rotulo: 'Finalidade de uso' },
  { nome: 'estado_fisico', rotulo: 'Estado físico', tipo: 'select', opcoes: 'produtos_quimicos.estados' },
  { nome: 'perigoso', rotulo: 'Classificado como perigoso (GHS)', tipo: 'checkbox', padrao: true },
  { nome: 'pictogramas', rotulo: 'Pictogramas GHS', tipo: 'multi', opcoes: 'produtos_quimicos.pictogramas', mostrar: (v) => v.perigoso },
  { nome: 'palavra_advertencia', rotulo: 'Palavra de advertência', tipo: 'select', opcoes: 'produtos_quimicos.palavras', mostrar: (v) => v.perigoso },
  { nome: 'frases_h', rotulo: 'Frases H', tipo: 'tags', dica: 'H225, H319', mostrar: (v) => v.perigoso },
  { nome: 'componentes', rotulo: 'Componentes perigosos', tipo: 'lista', adicionar: 'Componente', subcampos: [
    { nome: 'nome', rotulo: 'Substância', obrigatorio: true },
    { nome: 'cas', rotulo: 'Nº CAS', dica: '64-17-5' },
    { nome: 'concentracao', rotulo: 'Concentração' }
  ] }
];
export const produtos = {
  titulo: 'Produtos',
  lista: { rota: '/produtos-quimicos', porFilial: false },
  colunas: [
    { titulo: 'Produto', campo: 'nome' }, { titulo: 'Fabricante', campo: 'fabricante' },
    { titulo: 'Estado', campo: 'estado_fisico', tipo: 'opcao', opcoes: 'produtos_quimicos.estados' },
    { titulo: 'Pictogramas', campo: 'pictogramas', tipo: 'lista' },
    { titulo: 'Advertência', campo: 'palavra_advertencia', tipo: 'opcao', opcoes: 'produtos_quimicos.palavras' }, colAtivo()
  ],
  novo: { rotulo: 'Novo produto', quem: P.GESTAO, largo: true, campos: camposProduto },
  editar: { quem: P.GESTAO, largo: true, nome: (l) => l.nome, campos: [...camposProduto, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] },
  acoes: [{
    rotulo: 'Incluir FDS', quem: P.OPERACAO, rota: (l) => `/produtos-quimicos/${l.id}/fds`,
    explicacao: 'A nova FDS passa a ser a vigente. A antiga continua guardada.',
    campos: [{ nome: 'revisao', rotulo: 'Revisão' }, { nome: 'data_revisao', rotulo: 'Data da revisão', tipo: 'data', obrigatorio: true }, arquivo(true, 'FDS (PDF)')]
  }],
  detalhe: {
    rota: (l) => `/produtos-quimicos/${l.id}`, titulo: (l) => l.nome,
    sub: {
      fds: { titulo: 'FDS', acoes: [baixar('PDF', (f) => `/produto-fds/${f.id}/arquivo`), anular((f) => `/produto-fds/${f.id}/anular`)] },
      componentes: { titulo: 'Componentes' },
      locais: { titulo: 'Locais de uso', colunas: ['filial', 'local_descricao', 'quantidade_maxima', 'unidade', 'codigo_acesso', 'fim'] }
    }
  }
};

export const locaisProdutos = {
  titulo: 'Locais de uso e armazenamento',
  lista: { rota: '/produtos-quimicos/locais' },
  rodape: 'Cada local tem um QR público que abre a FDS vigente, sem login',
  colunas: [
    { titulo: 'Produto', campo: 'produto' }, { titulo: 'Filial', campo: 'filial' }, { titulo: 'Local', campo: 'local_descricao' },
    { titulo: 'Setor', campo: 'setor' }, { titulo: 'Qtd. máxima', valor: (l) => (l.quantidade_maxima ? `${l.quantidade_maxima} ${l.unidade || ''}` : null) },
    { titulo: 'Situação', valor: (l) => (l.fim ? 'Encerrado' : 'Em uso'), cor: (l) => (l.fim ? 'cinza' : 'verde') }
  ],
  novo: {
    rotulo: 'Novo local', quem: P.OPERACAO,
    campos: [
      filial,
      { nome: 'produto_id', rotulo: 'Produto', tipo: 'select', fonte: 'produtos', obrigatorio: true },
      { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores' },
      { nome: 'predio_id', rotulo: 'Prédio', tipo: 'select', fonte: 'predios' },
      { nome: 'local_descricao', rotulo: 'Local', obrigatorio: true, dica: 'ex.: almoxarifado, prateleira 3' },
      { nome: 'quantidade_maxima', rotulo: 'Quantidade máxima', tipo: 'numero' },
      { nome: 'unidade', rotulo: 'Unidade', tipo: 'select', opcoes: 'produtos_quimicos.unidades' },
      { nome: 'inicio', rotulo: 'Desde', tipo: 'data', padrao: hoje }
    ]
  },
  acoes: [
    { rotulo: 'Página do QR', link: (l) => `/fds/${l.codigo_acesso}`, mostrar: (l) => !l.fim },
    { rotulo: 'Encerrar', perigo: true, quem: P.OPERACAO, mostrar: (l) => !l.fim, metodo: 'PUT', rota: (l) => `/produtos-quimicos/locais/${l.id}`,
      corpo: () => ({ encerrar: true }), confirmar: 'O produto não é mais usado neste local?' }
  ]
};

// ---------- Inspeções configuráveis ----------
const itensModelo = { nome: 'itens', rotulo: 'Itens do checklist', tipo: 'lista', adicionar: 'Item', obrigatorio: true, subcampos: [
  { nome: 'id', tipo: 'oculto' },
  { nome: 'texto', rotulo: 'Pergunta', obrigatorio: true, largura: 'inteira' },
  { nome: 'critico', rotulo: 'Crítico', tipo: 'checkbox', ajuda: 'Não conforme vira prioridade' },
  { nome: 'orientacao', rotulo: 'Orientação para quem inspeciona' }
] };
export const modelos = {
  titulo: 'Modelos de checklist',
  lista: { rota: '/inspecoes/modelos' },
  colunas: [
    { titulo: 'Modelo', campo: 'nome' }, { titulo: 'Versão', campo: 'versao' }, { titulo: 'Itens', valor: (l) => (l.itens || []).length },
    { titulo: 'Periodicidade (dias)', campo: 'periodicidade_dias' }, { titulo: 'Vale para', valor: (l) => l.filial || 'Todas as filiais' }, colAtivo()
  ],
  novo: {
    rotulo: 'Novo modelo', quem: P.GESTAO, largo: true,
    campos: [
      { ...filial, obrigatorio: false, vazio: 'Todas as filiais (só administrador)' },
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'descricao', rotulo: 'Descrição' },
      { nome: 'periodicidade_dias', rotulo: 'Periodicidade sugerida (dias)', tipo: 'numero' },
      itensModelo
    ]
  },
  editar: {
    quem: P.GESTAO, largo: true, nome: (l) => l.nome,
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'descricao', rotulo: 'Descrição' },
      { nome: 'periodicidade_dias', rotulo: 'Periodicidade sugerida (dias)', tipo: 'numero' },
      { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }, itensModelo
    ]
  }
};

export const rotinas = {
  titulo: 'Rotinas de inspeção',
  lista: { rota: '/inspecoes/rotinas' },
  colunas: [
    { titulo: 'Checklist', campo: 'modelo' }, { titulo: 'Local', campo: 'local_descricao' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'A cada (dias)', campo: 'periodicidade_dias' }, { titulo: 'Responsável', campo: 'responsavel' }, colAtivo()
  ],
  novo: {
    rotulo: 'Nova rotina', quem: P.GESTAO,
    campos: [
      filial,
      { nome: 'modelo_id', rotulo: 'Checklist', tipo: 'select', fonte: 'modelos', obrigatorio: true },
      { nome: 'local_descricao', rotulo: 'Local', obrigatorio: true },
      { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores' },
      { nome: 'predio_id', rotulo: 'Prédio', tipo: 'select', fonte: 'predios' },
      { nome: 'periodicidade_dias', rotulo: 'A cada (dias)', tipo: 'numero', obrigatorio: true },
      { nome: 'responsavel_id', rotulo: 'Responsável', tipo: 'select', fonte: 'usuarios' },
      { nome: 'inicio', rotulo: 'Início', tipo: 'data', padrao: hoje }
    ]
  },
  editar: {
    quem: P.GESTAO, nome: (l) => l.local_descricao,
    campos: [
      { nome: 'local_descricao', rotulo: 'Local', obrigatorio: true },
      { nome: 'periodicidade_dias', rotulo: 'A cada (dias)', tipo: 'numero', obrigatorio: true },
      { nome: 'responsavel_id', rotulo: 'Responsável', tipo: 'select', fonte: 'usuarios' },
      { nome: 'ativo', rotulo: 'Ativa', tipo: 'checkbox' }
    ],
    inicial: (l) => ({ ...l, responsavel_id: l.responsavel_id ? String(l.responsavel_id) : '' })
  },
  acoes: [{
    rotulo: 'Inspecionar', quem: P.OPERACAO, mostrar: (l) => l.ativo !== false, rota: () => '/inspecoes', carregar: (l) => `/inspecoes/modelos/${l.modelo_id}`, largo: true,
    titulo: (l) => `${l.modelo} — ${l.local_descricao}`,
    explicacao: 'Não conforme exige observação. Itens críticos não conformes viram ação no plano de ação.',
    campos: [
      { nome: 'data', rotulo: 'Data', tipo: 'data', padrao: hoje },
      { nome: 'respostas', rotulo: 'Itens', tipo: 'lista', fixo: true, subcampos: [
        { nome: 'item_id', tipo: 'oculto' },
        { nome: 'texto', rotulo: 'Item', somenteLeitura: true, largura: 'inteira' },
        { nome: 'resposta', rotulo: 'Resposta', tipo: 'select', opcoes: 'checklists.respostas', obrigatorio: true },
        { nome: 'observacao', rotulo: 'Observação', mostrar: (v) => v.resposta === 'nao_conforme' },
        { nome: 'foto', rotulo: 'Foto', tipo: 'arquivo', aceita: 'image/jpeg,image/png,image/webp', mostrar: (v) => v.resposta === 'nao_conforme' }
      ] }
    ],
    inicial: (l, d) => ({ respostas: (d.itens || []).map((i) => ({ item_id: i.id, texto: `${i.texto}${i.critico ? ' (crítico)' : ''}`, resposta: 'conforme' })) }),
    transformar: (c, v, l) => ({ ...c, rotina_id: l.id })
  }]
};

export const inspecoesFeitas = {
  titulo: 'Inspeções realizadas',
  lista: { rota: '/inspecoes' },
  colunas: [
    { titulo: 'Data', campo: 'data', tipo: 'data' }, { titulo: 'Checklist', valor: (l) => l.modelo_nome || l.modelo }, { titulo: 'Local', campo: 'local_descricao' },
    { titulo: 'Por', valor: (l) => l.usuario || l.inspetor }, { titulo: 'Não conformidades', campo: 'nao_conformidades' },
    { titulo: 'Resultado', valor: (l) => (l.anulada ? 'Anulada' : Number(l.nao_conformidades) ? 'Com não conformidade' : 'Conforme'),
      cor: (l) => (l.anulada ? 'cinza' : Number(l.nao_conformidades) ? 'amarelo' : 'verde') }
  ],
  acoes: [abrirAcao('inspecao', (l) => !l.anulada), anular((l) => `/inspecoes/${l.id}/anular`)],
  detalhe: { rota: (l) => `/inspecoes/${l.id}`, titulo: (l) => `Inspeção de ${String(l.data).split('-').reverse().join('/')}` }
};
