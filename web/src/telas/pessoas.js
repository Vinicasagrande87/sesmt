// Treinamentos, ASOs, PGR / ordens de serviço e terceirizadas
import { P, filial, motivo, observacao, arquivo, hoje, anular, baixar, colAnulado, colAtivo, corVencimento } from './comum';

// ---------- Treinamentos ----------
const camposTreinamento = [
  { nome: 'nome_treinamento', rotulo: 'Nome', obrigatorio: true },
  { nome: 'nr_referencia', rotulo: 'NR de referência', dica: 'ex.: NR-35' },
  { nome: 'carga_horaria', rotulo: 'Carga horária (h)', tipo: 'numero', obrigatorio: true },
  { nome: 'validade_meses', rotulo: 'Validade (meses)', tipo: 'numero', ajuda: 'Vazio = não vence' },
  { nome: 'conteudo_programatico', rotulo: 'Conteúdo programático', tipo: 'textarea' }
];
export const catalogoTreinamentos = {
  titulo: 'Catálogo de treinamentos',
  lista: { rota: '/treinamentos', porFilial: false },
  colunas: [
    { titulo: 'Treinamento', campo: 'nome_treinamento' }, { titulo: 'NR', campo: 'nr_referencia' },
    { titulo: 'Carga (h)', campo: 'carga_horaria' }, { titulo: 'Validade (meses)', campo: 'validade_meses' }, colAtivo()
  ],
  novo: { rotulo: 'Novo treinamento', quem: P.MATRIZ, campos: camposTreinamento },
  editar: { quem: P.MATRIZ, nome: (l) => l.nome_treinamento, campos: [...camposTreinamento, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] }
};

const camposTurma = [
  { nome: 'data_fim', rotulo: 'Término', tipo: 'data', obrigatorio: true },
  { nome: 'carga_horaria', rotulo: 'Carga horária (h)', tipo: 'numero' },
  { nome: 'local', rotulo: 'Local' },
  { nome: 'instrutor_nome', rotulo: 'Instrutor', obrigatorio: true },
  { nome: 'instrutor_qualificacao', rotulo: 'Qualificação do instrutor' },
  observacao
];
export const turmas = {
  titulo: 'Turmas',
  lista: { rota: '/turmas' },
  colunas: [
    { titulo: 'Início', campo: 'data_inicio', tipo: 'data' }, { titulo: 'Treinamento', valor: (l) => l.nome_treinamento || l.treinamento },
    { titulo: 'Filial', campo: 'filial' }, { titulo: 'Instrutor', campo: 'instrutor_nome' }, { titulo: 'Presenças', valor: (l) => l.presentes ?? l.total_presencas },
    { titulo: 'Situação', campo: 'status', cor: (l) => ({ encerrada: 'verde', aberta: 'amarelo' })[l.status] || 'cinza' }
  ],
  extras: [{ rotulo: 'Presença por QR', link: () => '/presenca.html' }],
  novo: {
    rotulo: 'Nova turma', quem: P.OPERACAO,
    campos: [
      { nome: 'treinamento_id', rotulo: 'Treinamento', tipo: 'select', fonte: 'treinamentos', obrigatorio: true },
      filial,
      { nome: 'data_inicio', rotulo: 'Início', tipo: 'data', obrigatorio: true, padrao: hoje },
      ...camposTurma
    ]
  },
  editar: { quem: P.OPERACAO, mostrar: (l) => l.status === 'aberta', nome: () => 'turma', campos: camposTurma },
  acoes: [
    baixar('Lista de presença', (l) => `/turmas/${l.id}/lista-presenca`),
    { rotulo: 'Presença manual', quem: P.GESTAO, mostrar: (l) => l.status === 'aberta', rota: (l) => `/turmas/${l.id}/presencas/manual`,
      explicacao: 'Sem o crachá: a presença fica marcada como manual e precisa de justificativa.',
      campos: [
        { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true },
        { nome: 'data_presenca', rotulo: 'Data', tipo: 'data', obrigatorio: true, padrao: hoje },
        { nome: 'observacao', rotulo: 'Justificativa', tipo: 'textarea', obrigatorio: true, ajuda: 'Pelo menos 10 caracteres' }
      ] },
    { rotulo: 'Encerrar', quem: P.OPERACAO, mostrar: (l) => l.status === 'aberta', rota: (l) => `/turmas/${l.id}/encerrar`, carregar: (l) => `/turmas/${l.id}`, largo: true,
      explicacao: 'Os aprovados recebem o certificado com código de verificação.',
      campos: [{ nome: 'resultados', rotulo: 'Resultado de cada participante', tipo: 'lista', fixo: true, subcampos: [
        { nome: 'funcionario_id', tipo: 'oculto' },
        { nome: 'nome', rotulo: 'Participante', somenteLeitura: true },
        { nome: 'aprovado', rotulo: 'Aprovado', tipo: 'checkbox' }
      ] }],
      inicial: (l, d) => {
        const vistos = new Map();
        for (const p of (d.presencas || []).filter((x) => !x.anulada)) if (!vistos.has(p.funcionario_id)) vistos.set(p.funcionario_id, { funcionario_id: p.funcionario_id, nome: p.funcionario || p.nome, aprovado: true });
        return { resultados: [...vistos.values()] };
      } },
    { rotulo: 'Cancelar', perigo: true, quem: P.GESTAO, mostrar: (l) => l.status === 'aberta', rota: (l) => `/turmas/${l.id}/cancelar`, campos: [motivo] }
  ],
  detalhe: {
    rota: (l) => `/turmas/${l.id}`, titulo: () => 'Turma',
    sub: { presencas: { titulo: 'Presenças', acoes: [anular((p) => `/presencas/${p.id}/anular`)] } }
  }
};

export const certificados = {
  titulo: 'Certificados',
  lista: { rota: '/certificados' },
  colunas: [
    { titulo: 'Funcionário', campo: 'funcionario' }, { titulo: 'Treinamento', campo: 'nome_treinamento' },
    { titulo: 'Realizado', campo: 'data_realizacao', tipo: 'data' },
    { titulo: 'Vence', valor: (l) => l.data_vencimento, tipo: 'data' },
    { titulo: 'Origem', valor: (l) => (l.origem === 'externo' ? `Externo (${l.instituicao || ''})` : 'Turma interna') },
    { titulo: 'Situação', valor: (l) => (l.anulado ? 'Anulado' : l.data_vencimento ? ({ vermelho: 'Vencido', amarelo: 'Vencendo', verde: 'Válido' })[corVencimento(l.data_vencimento)] : 'Válido'),
      cor: (l) => (l.anulado ? 'cinza' : l.data_vencimento ? corVencimento(l.data_vencimento) : 'verde') }
  ],
  novo: {
    rotulo: 'Certificado externo', quem: P.OPERACAO,
    explicacao: 'Treinamento feito fora (outra escola ou empresa): anexe o certificado.',
    campos: [
      { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true },
      { nome: 'treinamento_id', rotulo: 'Treinamento', tipo: 'select', fonte: 'treinamentos', obrigatorio: true },
      { nome: 'data_realizacao', rotulo: 'Realizado em', tipo: 'data', obrigatorio: true },
      { nome: 'instituicao', rotulo: 'Instituição', obrigatorio: true },
      { nome: 'carga_horaria', rotulo: 'Carga horária (h)', tipo: 'numero' },
      { nome: 'instrutor', rotulo: 'Instrutor' },
      arquivo()
    ]
  },
  acoes: [baixar('PDF', (l) => `/certificados/${l.id}/pdf`, (l) => !l.anulado), anular((l) => `/certificados/${l.id}/anular`)]
};

// ---------- ASOs ----------
export const asos = {
  titulo: 'ASOs',
  lista: { rota: '/asos' },
  colunas: [
    { titulo: 'Funcionário', campo: 'funcionario' }, { titulo: 'Tipo', campo: 'tipo', tipo: 'opcao', opcoes: 'asos.tipos' },
    { titulo: 'Exame', campo: 'data_exame', tipo: 'data' },
    { titulo: 'Resultado', campo: 'resultado', tipo: 'opcao', opcoes: 'asos.resultados' },
    { titulo: 'Vence', campo: 'data_vencimento', tipo: 'data' }, { titulo: 'Médico', campo: 'medico_nome' }, colAnulado
  ],
  novo: {
    rotulo: 'Registrar ASO', quem: P.SAUDE, largo: true,
    campos: [
      { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true },
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'asos.tipos', obrigatorio: true },
      { nome: 'data_exame', rotulo: 'Data do exame', tipo: 'data', obrigatorio: true, padrao: hoje },
      { nome: 'resultado', rotulo: 'Resultado', tipo: 'select', opcoes: 'asos.resultados', obrigatorio: true },
      { nome: 'restricoes', rotulo: 'Restrições', tipo: 'textarea', mostrar: (v) => v.resultado === 'apto_restricao', obrigatorio: true },
      { nome: 'medico_nome', rotulo: 'Médico', obrigatorio: true },
      { nome: 'medico_crm', rotulo: 'CRM', obrigatorio: true, max: 20 },
      { nome: 'medico_uf', rotulo: 'UF do CRM', tipo: 'select', opcoes: 'ufs' },
      { nome: 'clinica', rotulo: 'Clínica' },
      { nome: 'data_proximo_exame', rotulo: 'Próximo exame', tipo: 'data', ajuda: 'Vazio = calcula pela periodicidade da função' },
      { nome: 'riscos', rotulo: 'Riscos ocupacionais', tipo: 'textarea' },
      { nome: 'exames_complementares', rotulo: 'Exames complementares', tipo: 'textarea' },
      observacao,
      arquivo(true, 'ASO assinado (PDF ou imagem)')
    ]
  },
  acoes: [baixar('Arquivo', (l) => `/asos/${l.id}/arquivo`), anular((l) => `/asos/${l.id}/anular`, P.SAUDE)]
};

// ---------- PGR e ordens de serviço ----------
const riscoSub = [
  { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', opcoes: 'pgr.categorias', obrigatorio: true },
  { nome: 'agente', rotulo: 'Agente / perigo', obrigatorio: true },
  { nome: 'fonte_geradora', rotulo: 'Fonte geradora' },
  { nome: 'referencia', rotulo: 'Referência', dica: 'ex.: NR 15 anexo 1' },
  { nome: 'medicao', rotulo: 'Medição' },
  { nome: 'exposicao', rotulo: 'Exposição' },
  { nome: 'epc', rotulo: 'EPC' },
  { nome: 'probabilidade', rotulo: 'Probabilidade (1–5)', tipo: 'numero' },
  { nome: 'efeito', rotulo: 'Severidade (1–5)', tipo: 'numero' }
];
const camposGrupo = [
  { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores', obrigatorio: true },
  { nome: 'atividade', rotulo: 'Atividade / GHE', obrigatorio: true },
  { nome: 'funcao_ids', rotulo: 'Funções do grupo', tipo: 'multi', fonte: 'funcoes' },
  { nome: 'descricao_atividades', rotulo: 'Descrição das atividades', tipo: 'textarea' },
  { nome: 'medidas_controle', rotulo: 'Medidas de controle', tipo: 'textarea' },
  { nome: 'unidade_fisica', rotulo: 'Unidade física' },
  { nome: 'riscos', rotulo: 'Riscos', tipo: 'lista', adicionar: 'Risco', subcampos: riscoSub },
  { nome: 'epis', rotulo: 'EPIs indicados', tipo: 'lista', adicionar: 'EPI', subcampos: [
    { nome: 'parte_corpo', rotulo: 'Parte do corpo', tipo: 'select', opcoes: 'pgr.partes_corpo', obrigatorio: true },
    { nome: 'descricao', rotulo: 'EPI', obrigatorio: true }
  ] }
];
export const pgrs = {
  titulo: 'PGR',
  lista: { rota: '/pgrs' },
  colunas: [
    { titulo: 'Título', campo: 'titulo' }, { titulo: 'Vigência', valor: (l) => `${(l.data_inicio || '').split('-').reverse().join('/')} a ${(l.data_fim || '').split('-').reverse().join('/')}` },
    { titulo: 'Responsável', campo: 'responsavel_nome' }, { titulo: 'Grupos', valor: (l) => l.total_grupos ?? (l.grupos || []).length },
    { titulo: 'Situação', campo: 'status', cor: (l) => ({ publicado: 'verde', rascunho: 'amarelo' })[l.status] || 'cinza' }
  ],
  novo: {
    rotulo: 'Novo PGR', quem: P.OPERACAO,
    explicacao: 'O PGR começa como rascunho: inclua os grupos (GHE) e publique. Ao publicar, as ordens de serviço são geradas.',
    campos: [
      { nome: 'titulo', rotulo: 'Título', obrigatorio: true },
      { nome: 'data_inicio', rotulo: 'Vigência — início', tipo: 'data', obrigatorio: true },
      { nome: 'data_fim', rotulo: 'Vigência — fim', tipo: 'data', obrigatorio: true },
      { nome: 'filial_ids', rotulo: 'Filiais cobertas', tipo: 'multi', fonte: 'filiais', obrigatorio: true },
      { nome: 'responsavel_nome', rotulo: 'Responsável técnico', obrigatorio: true },
      { nome: 'responsavel_registro', rotulo: 'Registro (CREA/MTE)', obrigatorio: true },
      { nome: 'responsavel_titulacao', rotulo: 'Titulação' },
      arquivo(true, 'Documento do PGR (PDF)')
    ]
  },
  editar: {
    quem: P.OPERACAO, mostrar: (l) => l.status === 'rascunho', nome: (l) => l.titulo,
    campos: [
      { nome: 'titulo', rotulo: 'Título', obrigatorio: true },
      { nome: 'data_inicio', rotulo: 'Vigência — início', tipo: 'data' },
      { nome: 'data_fim', rotulo: 'Vigência — fim', tipo: 'data' }
    ]
  },
  acoes: [
    { rotulo: 'Incluir grupo (GHE)', quem: P.OPERACAO, mostrar: (l) => l.status === 'rascunho', rota: (l) => `/pgrs/${l.id}/grupos`, largo: true, campos: camposGrupo },
    { rotulo: 'Publicar', quem: P.OPERACAO, mostrar: (l) => l.status === 'rascunho', rota: (l) => `/pgrs/${l.id}/publicar`,
      confirmar: 'Publicar o PGR? Depois de publicado ele não muda mais: as ordens de serviço são geradas e os funcionários precisam dar ciência.' },
    { rotulo: 'Nova revisão', quem: P.OPERACAO, mostrar: (l) => l.status === 'publicado', rota: (l) => `/pgrs/${l.id}/revisar`,
      confirmar: 'Criar uma revisão (cópia em rascunho) deste PGR?' },
    baixar('Documento', (l) => `/pgrs/${l.id}/arquivo`)
  ],
  detalhe: {
    rota: (l) => `/pgrs/${l.id}`, titulo: (l) => l.titulo,
    sub: { grupos: { titulo: 'Grupos (GHE)', colunas: ['setor', 'atividade', 'medidas_controle'], acoes: [
      { rotulo: 'Medidas', quem: P.OPERACAO, mostrar: (g) => g._pai.status === 'rascunho', metodo: 'PUT', rota: (g) => `/pgr-grupos/${g.id}`,
        campos: [{ nome: 'medidas_controle', rotulo: 'Medidas de controle', tipo: 'textarea', obrigatorio: true }], inicial: (g) => ({ medidas_controle: g.medidas_controle }),
        transformar: (c, v, g) => ({ setor_id: g.setor_id, atividade: g.atividade, funcao_ids: (g.funcoes || []).map((f) => f.id || f), riscos: g.riscos, epis: g.epis, ...c }) },
      { rotulo: 'Remover', perigo: true, quem: P.OPERACAO, mostrar: (g) => g._pai.status === 'rascunho', metodo: 'DELETE', rota: (g) => `/pgr-grupos/${g.id}`, confirmar: 'Remover este grupo do rascunho?' }
    ] } }
  }
};

export const ordensServico = {
  titulo: 'Ordens de serviço',
  lista: { rota: '/ordens-servico/pendencias', params: () => ({ todas: 'true' }), extrair: (d) => d.itens },
  rodape: 'A ciência normal é pelo crachá (QR + PIN) no leitor',
  colunas: [
    { titulo: 'Funcionário', campo: 'funcionario' }, { titulo: 'Matrícula', campo: 'matricula' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Setor', campo: 'setor' }, { titulo: 'Função', campo: 'funcao' },
    { titulo: 'Situação', valor: (l, c) => (c.opcoes && c.opcoes.situacoes[l.situacao]) || l.situacao, cor: (l) => ({ em_dia: 'verde', ciencia_pendente: 'amarelo' })[l.situacao] || 'vermelho' }
  ],
  extras: [{ rotulo: 'Ciência por QR', link: () => '/leitor.html' }],
  acoes: [
    { rotulo: 'OS em PDF', mostrar: (l) => ['em_dia', 'ciencia_pendente'].includes(l.situacao), carregar: (l) => `/funcionarios/${l.funcionario_id}/ordem-servico`,
      baixar: (l, c, d) => `/ordens-servico/${d.os.id}/pdf`, nomeArquivo: 'ordem-servico.pdf' },
    { rotulo: 'Ciência manual', quem: P.GESTAO, mostrar: (l) => l.situacao === 'ciencia_pendente', carregar: (l) => `/funcionarios/${l.funcionario_id}/ordem-servico`,
      rota: (l, c, d) => `/ordens-servico/${d.os.id}/ciencias/manual`,
      explicacao: 'Sem o crachá: anexe a OS assinada em papel e justifique.',
      campos: [
        { nome: 'data_ciencia', rotulo: 'Data da ciência', tipo: 'data', obrigatorio: true, padrao: hoje },
        { nome: 'observacao', rotulo: 'Justificativa', tipo: 'textarea', obrigatorio: true, ajuda: 'Pelo menos 10 caracteres' },
        arquivo(true, 'OS assinada')
      ],
      transformar: (c, v, l) => ({ ...c, funcionario_id: l.funcionario_id }) }
  ],
  detalhe: { rota: (l) => `/funcionarios/${l.funcionario_id}/ordem-servico`, titulo: (l) => `Ordem de serviço — ${l.funcionario}`,
    sub: { historico: { titulo: 'Ciências', acoes: [anular((x) => `/os-ciencias/${x.id}/anular`)] } } }
};

// ---------- Terceirizadas ----------
const camposEmpresa = [
  { nome: 'razao_social', rotulo: 'Razão social', obrigatorio: true },
  { nome: 'nome_fantasia', rotulo: 'Nome fantasia' },
  { nome: 'contato_nome', rotulo: 'Contato' },
  { nome: 'contato_email', rotulo: 'E-mail do contato', tipo: 'email' },
  { nome: 'contato_telefone', rotulo: 'Telefone' }
];
const documento = (alvo) => ({
  rotulo: alvo === 'empresa' ? 'Documento da empresa' : 'Documento',
  quem: P.CADASTRO, rota: () => '/terceiros/documentos',
  campos: [
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: alvo === 'empresa' ? 'terceiros.docs_empresa' : 'terceiros.docs_trabalhador', obrigatorio: true },
    { nome: 'treinamento_id', rotulo: 'Treinamento', tipo: 'select', fonte: 'treinamentos', mostrar: (v) => v.tipo === 'treinamento' },
    { nome: 'resultado', rotulo: 'Resultado do ASO', tipo: 'select', opcoes: 'asos.resultados', mostrar: (v) => v.tipo === 'aso' },
    { nome: 'data_documento', rotulo: 'Data do documento', tipo: 'data', obrigatorio: true },
    { nome: 'data_vencimento', rotulo: 'Vencimento', tipo: 'data' },
    { nome: 'descricao', rotulo: 'Descrição' },
    arquivo()
  ],
  transformar: (c, v, l) => ({ ...c, ...(alvo === 'empresa' ? { empresa_id: l.id } : { trabalhador_id: l.id }) })
});
export const empresas = {
  titulo: 'Empresas',
  lista: { rota: '/terceiros/empresas', porFilial: false },
  colunas: [
    { titulo: 'Empresa', campo: 'razao_social' }, { titulo: 'CNPJ', campo: 'cnpj' }, { titulo: 'Contato', campo: 'contato_nome' },
    { titulo: 'Telefone', campo: 'contato_telefone' }, colAtivo('ativa')
  ],
  novo: { rotulo: 'Nova empresa', quem: P.OPERACAO, campos: [{ nome: 'cnpj', rotulo: 'CNPJ', obrigatorio: true }, ...camposEmpresa] },
  editar: { quem: P.OPERACAO, nome: (l) => l.razao_social, campos: [...camposEmpresa, { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox' }] },
  acoes: [
    { rotulo: 'Novo trabalhador', quem: P.OPERACAO, rota: () => '/terceiros/trabalhadores',
      campos: [{ nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'cpf', rotulo: 'CPF', obrigatorio: true }, { nome: 'funcao', rotulo: 'Função' }],
      transformar: (c, v, l) => ({ ...c, empresa_id: l.id }) },
    documento('empresa')
  ],
  detalhe: {
    rota: (l) => `/terceiros/empresas/${l.id}`, titulo: (l) => l.razao_social,
    sub: {
      trabalhadores: { titulo: 'Trabalhadores', colunas: ['nome', 'cpf', 'funcao', 'ativo'], acoes: [
        documento('trabalhador'),
        { rotulo: 'Desativar', quem: P.OPERACAO, mostrar: (t) => t.ativo, metodo: 'PUT', rota: (t) => `/terceiros/trabalhadores/${t.id}`, corpo: () => ({ ativo: false }), confirmar: 'Desativar este trabalhador?' }
      ] },
      documentos: { titulo: 'Documentos', acoes: [baixar('Arquivo', (d) => `/terceiro-documentos/${d.id}/arquivo`), anular((d) => `/terceiro-documentos/${d.id}/anular`)] },
      contratos: { titulo: 'Contratos', colunas: ['numero', 'objeto', 'filial', 'inicio', 'fim', 'encerrado_em'] }
    }
  }
};

export const contratos = {
  titulo: 'Contratos',
  lista: { rota: '/terceiros/contratos' },
  colunas: [
    { titulo: 'Empresa', campo: 'empresa' }, { titulo: 'Filial', campo: 'filial' }, { titulo: 'Objeto', campo: 'objeto' },
    { titulo: 'Início', campo: 'inicio', tipo: 'data' }, { titulo: 'Fim', campo: 'fim', tipo: 'data' },
    { titulo: 'Alocados', campo: 'trabalhadores_alocados' },
    { titulo: 'Situação', valor: (l) => (l.encerrado_em ? 'Encerrado' : 'Ativo'), cor: (l) => (l.encerrado_em ? 'cinza' : 'verde') }
  ],
  novo: {
    rotulo: 'Novo contrato', quem: P.OPERACAO,
    campos: [
      { nome: 'empresa_id', rotulo: 'Empresa', tipo: 'select', fonte: 'empresas', obrigatorio: true },
      filial,
      { nome: 'numero', rotulo: 'Nº do contrato' },
      { nome: 'objeto', rotulo: 'Objeto (serviço)', obrigatorio: true },
      { nome: 'inicio', rotulo: 'Início', tipo: 'data', obrigatorio: true },
      { nome: 'fim', rotulo: 'Fim', tipo: 'data' },
      { nome: 'responsavel_id', rotulo: 'Responsável (usuário)', tipo: 'select', fonte: 'usuarios' },
      { nome: 'responsavel_nome', rotulo: 'Responsável (nome)' },
      { nome: 'treinamentos_exigidos', rotulo: 'Treinamentos exigidos dos trabalhadores', tipo: 'multi', fonte: 'treinamentos' },
      { nome: 'trabalho_eventual', rotulo: 'Trabalho eventual', tipo: 'checkbox' },
      { nome: 'atendido_sesmt_contratada', rotulo: 'Atendido pelo SESMT da contratada', tipo: 'checkbox' }
    ]
  },
  editar: {
    quem: P.OPERACAO, mostrar: (l) => !l.encerrado_em, nome: (l) => l.objeto,
    campos: [
      { nome: 'numero', rotulo: 'Nº do contrato' }, { nome: 'objeto', rotulo: 'Objeto', obrigatorio: true },
      { nome: 'fim', rotulo: 'Fim', tipo: 'data' }, { nome: 'responsavel_nome', rotulo: 'Responsável' },
      { nome: 'treinamentos_exigidos', rotulo: 'Treinamentos exigidos', tipo: 'multi', fonte: 'treinamentos' },
      { nome: 'atendido_sesmt_contratada', rotulo: 'Atendido pelo SESMT da contratada', tipo: 'checkbox' }
    ],
    inicial: (l) => ({ ...l, treinamentos_exigidos: (l.treinamentos_exigidos || []).map((t) => String(t.id || t)) })
  },
  acoes: [
    { rotulo: 'Alocar trabalhador', quem: P.OPERACAO, mostrar: (l) => !l.encerrado_em, rota: (l) => `/terceiros/contratos/${l.id}/alocacoes`,
      campos: [
        { nome: 'empresa_id', tipo: 'oculto' },
        { nome: 'trabalhador_id', rotulo: 'Trabalhador', tipo: 'select', fonte: 'trabalhadores', obrigatorio: true },
        { nome: 'inicio', rotulo: 'Início', tipo: 'data', obrigatorio: true, padrao: hoje }
      ],
      inicial: (l) => ({ empresa_id: l.empresa_id }), transformar: ({ empresa_id: _e, ...c }) => c },
    { rotulo: 'Encerrar', perigo: true, quem: P.GESTAO, mostrar: (l) => !l.encerrado_em, rota: (l) => `/terceiros/contratos/${l.id}/encerrar`,
      campos: [{ nome: 'encerrado_em', rotulo: 'Encerrado em', tipo: 'data', obrigatorio: true, padrao: hoje }, motivo] }
  ]
};

export const acessoTerceiro = {
  titulo: 'Consulta de acesso',
  lista: { rota: '/terceiros/acesso', exige: ['cpf'], mensagemExige: 'Informe o CPF para saber se o terceirizado pode entrar hoje.', extrair: (d) => (Array.isArray(d) ? d : [d]) },
  filtros: [{ nome: 'cpf', rotulo: 'CPF', tipo: 'texto' }],
  colunas: [
    { titulo: 'Trabalhador', valor: (l) => l.nome || (l.trabalhador && l.trabalhador.nome) },
    { titulo: 'Empresa', valor: (l) => l.empresa || (l.trabalhador && l.trabalhador.empresa) },
    { titulo: 'Pode entrar', valor: (l) => (l.liberado ? 'Sim' : 'Não'), cor: (l) => (l.liberado ? 'verde' : 'vermelho') },
    { titulo: 'Pendências', valor: (l) => (l.pendencias || l.problemas || []).map((p) => p.detalhe || p.descricao || p).join('; ') }
  ]
};
