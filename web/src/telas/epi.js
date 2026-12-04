// EPI: entregas, catálogo com CA, estoque (PEPS), lotes, movimentações, transferências e fornecedores
import { P, filial, motivo, observacao, hoje, colAtivo, corVencimento, rotuloVencimento } from './comum';

export const entregas = {
  titulo: 'Entregas',
  lista: { rota: '/entregas', paginada: true },
  filtros: [{ nome: 'incluir_estornadas', rotulo: 'Incluir estornadas', tipo: 'checkbox', valor: 'true' }],
  colunas: [
    { titulo: 'Data', campo: 'data_entrega', tipo: 'data' },
    { titulo: 'Funcionário', campo: 'funcionario' },
    { titulo: 'EPI', valor: (l) => `${l.epi}${l.tamanho ? ` (${l.tamanho})` : ''}` },
    { titulo: 'Qtd.', campo: 'quantidade' },
    { titulo: 'Motivo', campo: 'motivo', tipo: 'opcao', opcoes: 'entregas.motivos' },
    { titulo: 'CA', campo: 'ca_numero' },
    { titulo: 'Assinatura', valor: (l) => (l.metodo_assinatura === 'manual' ? 'Manual (justificada)' : 'QR + PIN') },
    { titulo: 'Custo', campo: 'custo_total', tipo: 'moeda' },
    { titulo: 'Situação', valor: (l) => (l.estornada ? 'Estornada' : 'Válida'), cor: (l) => (l.estornada ? 'cinza' : 'verde') }
  ],
  extras: [{ rotulo: 'Entrega por QR', link: () => '/leitor.html' }],
  novo: {
    rotulo: 'Entrega manual', quem: P.GESTAO,
    explicacao: 'O normal é entregar pelo QR do crachá com PIN. A entrega manual fica marcada e exige justificativa.',
    campos: [
      { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true },
      { nome: 'item_id', rotulo: 'EPI / tamanho', tipo: 'select', fonte: 'itens_epi', obrigatorio: true },
      { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', padrao: 1, obrigatorio: true },
      { nome: 'motivo', rotulo: 'Motivo', tipo: 'select', opcoes: 'entregas.motivos', padrao: 'troca_periodica', obrigatorio: true },
      { nome: 'observacao', rotulo: 'Justificativa (por que sem QR/PIN)', tipo: 'textarea', obrigatorio: true, ajuda: 'Pelo menos 10 caracteres' }
    ]
  },
  acoes: [
    { rotulo: 'Estornar', perigo: true, quem: P.GESTAO, mostrar: (l) => !l.estornada, rota: (l) => `/entregas/${l.id}/estorno`,
      explicacao: 'O item volta ao estoque e a entrega fica marcada como estornada.', campos: [motivo] },
    { rotulo: 'Foto', baixar: (l) => `/entregas/${l.id}/foto`, mostrar: (l) => l.metodo_assinatura === 'manual', nomeArquivo: 'foto-entrega.jpg' },
    { rotulo: 'Verificar', link: (l) => `/verificar/${l.codigo_verificacao}`, mostrar: (l) => l.codigo_verificacao }
  ]
};

const camposEpi = [
  { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
  { nome: 'categoria', rotulo: 'Categoria', dica: 'ex.: proteção da cabeça' },
  { nome: 'unidade', rotulo: 'Unidade', padrao: 'un' },
  { nome: 'fabricante', rotulo: 'Fabricante' },
  { nome: 'validade_dias', rotulo: 'Troca a cada (dias)', tipo: 'numero', obrigatorio: true },
  { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea' }
];
export const catalogoEpi = {
  titulo: 'Catálogo de EPIs',
  lista: { rota: '/epis', porFilial: false },
  colunas: [
    { titulo: 'EPI', campo: 'nome' }, { titulo: 'Categoria', campo: 'categoria' },
    { titulo: 'Tamanhos', valor: (l) => (l.itens || []).filter((i) => i.ativo).map((i) => i.tamanho || 'único').join(', ') },
    { titulo: 'CA', valor: (l) => l.ca_vigente && l.ca_vigente.numero },
    { titulo: 'Validade do CA', valor: (l) => l.ca_vigente && rotuloVencimento(l.ca_vigente.validade, 60), cor: (l) => corVencimento(l.ca_vigente && l.ca_vigente.validade, 60) },
    { titulo: 'Troca (dias)', campo: 'validade_dias' }, colAtivo()
  ],
  novo: {
    rotulo: 'Novo EPI', quem: P.MATRIZ,
    campos: [
      ...camposEpi,
      { nome: 'ca_numero', rotulo: 'Número do CA', obrigatorio: true },
      { nome: 'ca_validade', rotulo: 'Validade do CA', tipo: 'data', obrigatorio: true },
      { nome: 'tamanhos', rotulo: 'Tamanhos', tipo: 'tags', dica: 'P, M, G (vazio = tamanho único)' }
    ],
    transformar: ({ ca_numero, ca_validade, ...c }) => ({ ...c, ca: { numero: ca_numero, validade: ca_validade } })
  },
  editar: { quem: P.MATRIZ, nome: (l) => l.nome, campos: [...camposEpi, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] },
  acoes: [
    { rotulo: 'Renovar CA', quem: P.MATRIZ, rota: (l) => `/epis/${l.id}/cas`,
      campos: [{ nome: 'numero', rotulo: 'Número do CA', obrigatorio: true }, { nome: 'validade', rotulo: 'Validade', tipo: 'data', obrigatorio: true }] },
    { rotulo: 'Novo tamanho', quem: P.MATRIZ, rota: (l) => `/epis/${l.id}/itens`,
      campos: [{ nome: 'tamanho', rotulo: 'Tamanho', obrigatorio: true }, { nome: 'codigo', rotulo: 'Código interno' }] }
  ],
  detalhe: {
    rota: (l) => `/epis/${l.id}`, titulo: (l) => l.nome,
    sub: { itens: { titulo: 'Tamanhos', colunas: ['tamanho', 'codigo', 'ativo'], acoes: [
      { rotulo: 'Desativar', quem: P.MATRIZ, mostrar: (i) => i.ativo, metodo: 'PUT', rota: (i) => `/epi-itens/${i.id}`, corpo: () => ({ ativo: false }), confirmar: 'Desativar este tamanho?' },
      { rotulo: 'Reativar', quem: P.MATRIZ, mostrar: (i) => !i.ativo, metodo: 'PUT', rota: (i) => `/epi-itens/${i.id}`, corpo: () => ({ ativo: true }) }
    ] }, cas: { titulo: 'Histórico de CAs', colunas: ['numero', 'validade'] } }
  }
};

const entrada = {
  rotulo: 'Entrada (nota fiscal)', quem: P.OPERACAO, rota: () => '/estoque/entradas', largo: true,
  campos: [
    filial,
    { nome: 'item_id', rotulo: 'EPI / tamanho', tipo: 'select', fonte: 'itens_epi', obrigatorio: true },
    { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', obrigatorio: true },
    { nome: 'valor_unitario', rotulo: 'Valor unitário (R$)', tipo: 'numero', obrigatorio: true },
    { nome: 'data_entrada', rotulo: 'Data de entrada', tipo: 'data', padrao: hoje },
    { nome: 'fornecedor_id', rotulo: 'Fornecedor', tipo: 'select', fonte: 'fornecedores' },
    { nome: 'nota_numero', rotulo: 'Nº da nota' },
    { nome: 'nota_data', rotulo: 'Data da nota', tipo: 'data' },
    { nome: 'data_fabricacao', rotulo: 'Fabricação', tipo: 'data' },
    { nome: 'data_validade', rotulo: 'Validade do lote', tipo: 'data' },
    { nome: 'lote_fabricante', rotulo: 'Lote do fabricante' },
    observacao
  ]
};

export const estoque = {
  titulo: 'Saldos',
  lista: { rota: '/estoque/saldos' },
  colunas: [
    { titulo: 'Filial', campo: 'filial' }, { titulo: 'EPI', campo: 'epi' }, { titulo: 'Tamanho', campo: 'tamanho' },
    { titulo: 'Disponível', campo: 'saldo_disponivel' }, { titulo: 'Vencido', campo: 'saldo_vencido' },
    { titulo: 'Mínimo', campo: 'minimo' }, { titulo: 'Valor em estoque', campo: 'valor', tipo: 'moeda' },
    { titulo: 'Situação', valor: (l) => (l.abaixo_minimo ? 'Abaixo do mínimo' : 'OK'), cor: (l) => (l.abaixo_minimo ? 'vermelho' : 'verde') }
  ],
  extras: [entrada],
  acoes: [{
    rotulo: 'Definir mínimo', quem: P.GESTAO, metodo: 'PUT', rota: () => '/estoque/minimos',
    campos: [{ nome: 'minimo', rotulo: 'Estoque mínimo', tipo: 'numero', obrigatorio: true }],
    inicial: (l) => ({ minimo: l.minimo ?? '' }),
    transformar: (c, v, l) => ({ ...c, filial_id: l.filial_id, item_id: l.item_id })
  }]
};

export const lotes = {
  titulo: 'Lotes',
  lista: { rota: '/estoque/lotes' },
  colunas: [
    { titulo: 'Entrada', campo: 'data_entrada', tipo: 'data' }, { titulo: 'EPI', valor: (l) => `${l.epi}${l.tamanho ? ` (${l.tamanho})` : ''}` },
    { titulo: 'Filial', campo: 'filial' }, { titulo: 'Fornecedor', campo: 'fornecedor' }, { titulo: 'Nota', campo: 'nota_numero' },
    { titulo: 'Inicial', campo: 'quantidade_inicial' }, { titulo: 'Saldo', campo: 'saldo' },
    { titulo: 'Valor unit.', campo: 'valor_unitario', tipo: 'moeda' },
    { titulo: 'Validade', valor: (l) => (l.data_validade ? rotuloVencimento(l.data_validade) : null), cor: (l) => corVencimento(l.data_validade) }
  ],
  extras: [entrada],
  acoes: [
    { rotulo: 'Descartar', quem: P.OPERACAO, mostrar: (l) => Number(l.saldo) > 0, rota: () => '/estoque/descartes',
      campos: [{ nome: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', obrigatorio: true }, motivo], transformar: (c, v, l) => ({ ...c, lote_id: l.id }) },
    { rotulo: 'Ajustar', quem: P.GESTAO, rota: () => '/estoque/ajustes', explicacao: 'Correção de inventário: use número negativo para baixar.',
      campos: [{ nome: 'quantidade', rotulo: 'Quantidade (+ ou −)', tipo: 'numero', obrigatorio: true }, motivo], transformar: (c, v, l) => ({ ...c, lote_id: l.id }) }
  ]
};

export const movimentacoes = {
  titulo: 'Movimentações',
  lista: { rota: '/estoque/movimentacoes', paginada: true },
  colunas: [
    { titulo: 'Quando', campo: 'created_at', tipo: 'datahora' }, { titulo: 'Tipo', campo: 'tipo' },
    { titulo: 'EPI', valor: (l) => `${l.epi}${l.tamanho ? ` (${l.tamanho})` : ''}` }, { titulo: 'Qtd.', campo: 'quantidade' },
    { titulo: 'Valor', campo: 'valor_total', tipo: 'moeda' }, { titulo: 'Motivo', campo: 'motivo' }, { titulo: 'Por', campo: 'usuario' }
  ],
  acoes: [{
    rotulo: 'Estornar', perigo: true, quem: P.GESTAO, mostrar: (l) => ['entrada', 'descarte', 'ajuste'].includes(l.tipo) && !l.estorno_de_id,
    rota: (l) => `/estoque/movimentacoes/${l.id}/estorno`, campos: [motivo]
  }]
};

export const transferencias = {
  titulo: 'Transferências',
  lista: { rota: '/transferencias' },
  colunas: [
    { titulo: 'Enviada em', campo: 'created_at', tipo: 'datahora' }, { titulo: 'De', campo: 'origem' }, { titulo: 'Para', campo: 'destino' },
    { titulo: 'EPI', valor: (l) => `${l.epi || ''}${l.tamanho ? ` (${l.tamanho})` : ''}` }, { titulo: 'Qtd.', campo: 'quantidade' },
    { titulo: 'Situação', campo: 'status', cor: (l) => ({ recebida: 'verde', enviada: 'amarelo' })[l.status] || 'cinza' }
  ],
  novo: {
    rotulo: 'Nova transferência', quem: P.OPERACAO,
    campos: [
      { nome: 'origem_filial_id', rotulo: 'De (filial)', tipo: 'select', fonte: 'filiais', obrigatorio: true, padrao: (c) => (c.filialId ? String(c.filialId) : '') },
      { nome: 'destino_filial_id', rotulo: 'Para (filial)', tipo: 'select', fonte: 'filiais', obrigatorio: true },
      { nome: 'item_id', rotulo: 'EPI / tamanho', tipo: 'select', fonte: 'itens_epi', obrigatorio: true },
      { nome: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', obrigatorio: true },
      observacao
    ]
  },
  acoes: [
    { rotulo: 'Receber', quem: P.OPERACAO, mostrar: (l) => l.status === 'enviada', rota: (l) => `/transferencias/${l.id}/receber`, confirmar: 'Confirmar o recebimento? O saldo entra no estoque da filial de destino.' },
    { rotulo: 'Cancelar', perigo: true, quem: P.OPERACAO, mostrar: (l) => l.status === 'enviada', rota: (l) => `/transferencias/${l.id}/cancelar`, campos: [motivo] }
  ]
};

const camposFornecedor = [
  { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
  { nome: 'cnpj', rotulo: 'CNPJ' },
  { nome: 'contato', rotulo: 'Contato' }
];
export const fornecedores = {
  titulo: 'Fornecedores',
  lista: { rota: '/fornecedores' },
  colunas: [{ titulo: 'Fornecedor', campo: 'nome' }, { titulo: 'CNPJ', campo: 'cnpj' }, { titulo: 'Filial', campo: 'filial' }, { titulo: 'Contato', campo: 'contato' }, colAtivo()],
  novo: { rotulo: 'Novo fornecedor', quem: P.GESTAO, campos: [filial, ...camposFornecedor] },
  editar: { quem: P.GESTAO, nome: (l) => l.nome, campos: [...camposFornecedor, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] }
};
