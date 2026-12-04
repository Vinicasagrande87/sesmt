// PPCI, alvarás, equipamentos de combate a incêndio e brigada
import { P, motivo, observacao, arquivo, hoje, anular, baixar, colAnulado, colAtivo, corVencimento, rotuloVencimento, checklistParaObjeto } from './comum';

const predio = { nome: 'predio_id', rotulo: 'Prédio', tipo: 'select', fonte: 'predios', obrigatorio: true };

export const ppcis = {
  titulo: 'PPCI',
  lista: { rota: '/ppcis' },
  colunas: [
    { titulo: 'Prédio', campo: 'predio' }, { titulo: 'Aprovado em', campo: 'data_aprovacao', tipo: 'data' },
    { titulo: 'Processo', campo: 'numero_processo' }, { titulo: 'Órgão', campo: 'orgao' }, { titulo: 'Responsável', campo: 'responsavel_nome' }, colAnulado
  ],
  novo: {
    rotulo: 'Novo PPCI', quem: P.OPERACAO, largo: true,
    explicacao: 'Informe o que o projeto aprovado prevê: o sistema compara com o que está instalado no prédio.',
    campos: [
      predio,
      { nome: 'data_aprovacao', rotulo: 'Aprovado em', tipo: 'data', obrigatorio: true },
      { nome: 'numero_processo', rotulo: 'Nº do processo' },
      { nome: 'orgao', rotulo: 'Órgão', dica: 'ex.: Corpo de Bombeiros' },
      { nome: 'responsavel_nome', rotulo: 'Responsável técnico' },
      { nome: 'responsavel_registro', rotulo: 'Registro' },
      observacao,
      arquivo(true, 'Projeto aprovado (PDF)'),
      { nome: 'medidas', rotulo: 'Medidas previstas no projeto', tipo: 'lista', obrigatorio: true, adicionar: 'Medida', subcampos: [
        { nome: 'tipo', rotulo: 'Medida', tipo: 'select', obrigatorio: true, opcoes: (v, o) => ({ ...(o && o.ppci.equipamentos), ...(o && o.ppci.outras_medidas) }) },
        { nome: 'agente', rotulo: 'Agente extintor', tipo: 'select', obrigatorio: true, opcoes: 'ppci.agentes', mostrar: (v) => v.tipo === 'extintor' },
        { nome: 'quantidade', rotulo: 'Quantidade (obrigatória para equipamentos)', tipo: 'numero' },
        { nome: 'especificacao', rotulo: 'Especificação' }
      ] }
    ]
  },
  acoes: [baixar('Projeto', (l) => `/ppcis/${l.id}/arquivo`), anular((l) => `/ppcis/${l.id}/anular`)],
  detalhe: { rota: (l) => `/ppcis/${l.id}`, titulo: (l) => `PPCI — ${l.predio}` }
};

export const alvaras = {
  titulo: 'Alvarás',
  lista: { rota: '/alvaras' },
  colunas: [
    { titulo: 'Prédio', campo: 'predio' }, { titulo: 'Documento', campo: 'tipo_documento' }, { titulo: 'Número', campo: 'numero' },
    { titulo: 'Emissão', campo: 'data_emissao', tipo: 'data' }, { titulo: 'Validade', campo: 'data_validade', tipo: 'data' },
    { titulo: 'Situação', valor: (l) => (l.anulado ? 'Anulado' : rotuloVencimento(l.data_validade, 60)), cor: (l) => (l.anulado ? 'cinza' : corVencimento(l.data_validade, 60)) }
  ],
  novo: {
    rotulo: 'Novo alvará', quem: P.OPERACAO,
    campos: [
      predio,
      { nome: 'ppci_id', rotulo: 'PPCI', tipo: 'select', fonte: 'ppcis' },
      { nome: 'tipo_documento', rotulo: 'Documento', dica: 'ex.: APPCI, AVCB, CLCB' },
      { nome: 'numero', rotulo: 'Número' },
      { nome: 'data_emissao', rotulo: 'Emissão', tipo: 'data', obrigatorio: true },
      { nome: 'data_validade', rotulo: 'Validade', tipo: 'data', obrigatorio: true },
      observacao,
      arquivo(true, 'Alvará (PDF ou imagem)')
    ]
  },
  acoes: [baixar('Arquivo', (l) => `/alvaras/${l.id}/arquivo`), anular((l) => `/alvaras/${l.id}/anular`)]
};

const camposEquip = [
  { nome: 'identificacao', rotulo: 'Identificação', obrigatorio: true, dica: 'ex.: EXT-01' },
  { nome: 'localizacao', rotulo: 'Localização', obrigatorio: true },
  { nome: 'agente', rotulo: 'Agente extintor', tipo: 'select', obrigatorio: true, opcoes: 'ppci.agentes', mostrar: (v) => !v.tipo || v.tipo === 'extintor' },
  { nome: 'capacidade', rotulo: 'Capacidade', dica: 'ex.: 6 kg' },
  { nome: 'fabricante', rotulo: 'Fabricante' },
  { nome: 'numero_serie', rotulo: 'Nº de série' },
  { nome: 'ano_fabricacao', rotulo: 'Ano de fabricação', tipo: 'numero' }
];
export const equipamentos = {
  titulo: 'Equipamentos',
  lista: { rota: '/equipamentos-incendio' },
  colunas: [
    { titulo: 'Identificação', campo: 'identificacao' }, { titulo: 'Tipo', campo: 'tipo', tipo: 'opcao', opcoes: 'ppci.equipamentos' },
    { titulo: 'Agente', campo: 'agente', tipo: 'opcao', opcoes: 'ppci.agentes' }, { titulo: 'Prédio', campo: 'predio' }, { titulo: 'Local', campo: 'localizacao' },
    { titulo: 'Situação', valor: (l, c) => (l.ativo === false ? 'Baixado' : (l.pendencias || []).length ? (l.pendencias || []).map((p) => (c.opcoes && c.opcoes.situacoes[p.situacao || p]) || p.situacao || p).join('; ') : 'Em dia'),
      cor: (l) => (l.ativo === false ? 'cinza' : (l.pendencias || []).length ? 'vermelho' : 'verde') }
  ],
  extras: [{ rotulo: 'Inspeção por QR', link: () => '/inspecao.html' }],
  novo: {
    rotulo: 'Novo equipamento', quem: P.OPERACAO,
    campos: [predio, { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'ppci.equipamentos', obrigatorio: true }, ...camposEquip]
  },
  editar: {
    quem: P.OPERACAO, nome: (l) => l.identificacao,
    campos: [
      { ...predio, obrigatorio: false }, ...camposEquip,
      { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' },
      { nome: 'motivo_baixa', rotulo: 'Motivo da baixa', mostrar: (v) => !v.ativo, obrigatorio: true }
    ],
    inicial: (l) => ({ ...l, predio_id: String(l.predio_id) })
  },
  acoes: [
    baixar('Etiqueta QR', (l) => `/equipamentos-incendio/${l.id}/qrcode`),
    { rotulo: 'Manutenção', quem: P.OPERACAO, mostrar: (l) => l.ativo !== false, rota: (l) => `/equipamentos-incendio/${l.id}/manutencoes`,
      campos: [
        { nome: 'tipo', rotulo: 'Serviço', tipo: 'select', opcoes: 'ppci.manutencoes', obrigatorio: true },
        { nome: 'data_servico', rotulo: 'Data do serviço', tipo: 'data', obrigatorio: true, padrao: hoje },
        { nome: 'data_proxima', rotulo: 'Próxima', tipo: 'data', ajuda: 'Vazio = prazo padrão do serviço' },
        { nome: 'empresa', rotulo: 'Empresa' }, { nome: 'numero_selo', rotulo: 'Nº do selo (Inmetro)' },
        observacao, arquivo(false, 'Nota / certificado')
      ] },
    { rotulo: 'Inspeção manual', quem: P.OPERACAO, mostrar: (l) => l.ativo !== false, rota: (l) => `/equipamentos-incendio/${l.id}/inspecoes`,
      carregar: (l) => `/equipamentos-incendio/${l.id}`, largo: true,
      explicacao: 'Sem ler o QR: explique na observação por que (pelo menos 10 caracteres).',
      campos: [
        { nome: 'itens', rotulo: 'Checklist', tipo: 'lista', fixo: true, subcampos: [
          { nome: 'chave', tipo: 'oculto' },
          { nome: 'descricao', rotulo: 'Item', somenteLeitura: true, largura: 'inteira' },
          { nome: 'resposta', rotulo: 'Conforme', tipo: 'simnao', permiteNa: true, obrigatorio: true }
        ] },
        { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', obrigatorio: true }
      ],
      inicial: (l, d) => ({ itens: (d.checklist || []).map((c) => ({ chave: c.chave, descricao: c.descricao, resposta: 'sim' })) }),
      transformar: (c) => ({ ...c, itens: checklistParaObjeto(c.itens) }) }
  ],
  detalhe: {
    rota: (l) => `/equipamentos-incendio/${l.id}`, titulo: (l) => l.identificacao,
    sub: {
      manutencoes: { titulo: 'Manutenções', colunas: ['tipo', 'data_servico', 'data_proxima', 'empresa', 'numero_selo', 'anulada'], acoes: [anular((m) => `/equipamento-manutencoes/${m.id}/anular`)] },
      inspecoes: { titulo: 'Inspeções', acoes: [anular((i) => `/equipamento-inspecoes/${i.id}/anular`)] },
      checklist: { titulo: 'Itens da inspeção mensal' }
    }
  }
};

export const brigadas = {
  titulo: 'Brigadas',
  lista: { rota: '/brigadas' },
  colunas: [
    { titulo: 'Prédio', campo: 'predio' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Membros', valor: (l) => `${l.membros ?? 0} de ${l.minimo_brigadistas} (mínimo)` },
    { titulo: 'Simulado a cada', valor: (l) => `${l.simulado_meses} meses` }, { titulo: 'Desde', campo: 'inicio', tipo: 'data' },
    { titulo: 'Situação', valor: (l) => (Number(l.membros) >= Number(l.minimo_brigadistas) ? 'Completa' : 'Abaixo do mínimo'), cor: (l) => (Number(l.membros) >= Number(l.minimo_brigadistas) ? 'verde' : 'vermelho') }
  ],
  novo: {
    rotulo: 'Nova brigada', quem: P.GESTAO,
    campos: [
      predio,
      { nome: 'minimo_brigadistas', rotulo: 'Mínimo de brigadistas', tipo: 'numero', obrigatorio: true },
      { nome: 'treinamento_id', rotulo: 'Treinamento exigido', tipo: 'select', fonte: 'treinamentos', obrigatorio: true },
      { nome: 'simulado_meses', rotulo: 'Simulado a cada (meses)', tipo: 'numero', padrao: 12, ajuda: 'No máximo 12 (IT 17)' },
      { nome: 'inicio', rotulo: 'Desde', tipo: 'data', padrao: hoje },
      { nome: 'plano_emergencia', rotulo: 'Plano de emergência (PDF)', tipo: 'arquivo' }
    ]
  },
  editar: {
    quem: P.GESTAO, nome: (l) => l.predio,
    campos: [
      { nome: 'minimo_brigadistas', rotulo: 'Mínimo de brigadistas', tipo: 'numero', obrigatorio: true },
      { nome: 'treinamento_id', rotulo: 'Treinamento exigido', tipo: 'select', fonte: 'treinamentos', obrigatorio: true },
      { nome: 'simulado_meses', rotulo: 'Simulado a cada (meses)', tipo: 'numero' },
      { nome: 'plano_emergencia', rotulo: 'Novo plano de emergência (PDF)', tipo: 'arquivo' }
    ],
    inicial: (l) => ({ ...l, treinamento_id: String(l.treinamento_id) })
  },
  acoes: [
    { rotulo: 'Incluir membro', quem: P.GESTAO, rota: (l) => `/brigadas/${l.id}/membros`,
      campos: [
        { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true },
        { nome: 'funcao', rotulo: 'Função na brigada', tipo: 'select', opcoes: 'brigada.funcoes', padrao: 'brigadista' },
        { nome: 'inicio', rotulo: 'Desde', tipo: 'data', padrao: hoje }
      ] },
    { rotulo: 'Registrar simulado', quem: P.OPERACAO, rota: (l) => `/brigadas/${l.id}/simulados`, carregar: (l) => `/brigadas/${l.id}`, largo: true,
      campos: (l, d) => [
        { nome: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true, padrao: hoje },
        { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'brigada.tipos_simulado', obrigatorio: true },
        { nome: 'cenario', rotulo: 'Cenário', obrigatorio: true },
        { nome: 'participantes', rotulo: 'Brigadistas que participaram', tipo: 'multi', numerico: true, obrigatorio: true,
          opcoes: (d.membros || []).filter((m) => !m.fim).map((m) => ({ valor: String(m.id), rotulo: m.funcionario || m.nome })) },
        { nome: 'tempo_abandono_seg', rotulo: 'Tempo de abandono (segundos)', tipo: 'numero', mostrar: (v) => v.tipo === 'completo', obrigatorio: true },
        { nome: 'populacao_envolvida', rotulo: 'Pessoas envolvidas', tipo: 'numero' },
        { nome: 'pontos_melhoria', rotulo: 'Pontos de melhoria', tipo: 'textarea' },
        arquivo(false, 'Ata do simulado')
      ] },
    baixar('Plano de emergência', (l) => `/brigadas/${l.id}/plano`, (l) => l.plano_emergencia_arquivo_id)
  ],
  detalhe: {
    rota: (l) => `/brigadas/${l.id}`, titulo: (l) => `Brigada — ${l.predio}`,
    sub: {
      membros: { titulo: 'Membros', acoes: [{ rotulo: 'Saída', perigo: true, quem: P.GESTAO, mostrar: (m) => !m.fim, rota: (m) => `/brigada-membros/${m.id}/saida`,
        campos: [{ nome: 'fim', rotulo: 'Saiu em', tipo: 'data', obrigatorio: true, padrao: hoje }, motivo] }] },
      simulados: { titulo: 'Simulados', acoes: [baixar('Ata', (s) => `/brigada-simulados/${s.id}/arquivo`, (s) => s.arquivo_id), anular((s) => `/brigada-simulados/${s.id}/anular`)] },
      situacao: { titulo: 'Pendências', colunas: ['situacao', 'detalhe'] }
    }
  }
};
export { colAtivo };
