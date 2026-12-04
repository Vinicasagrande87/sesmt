// Ocorrências, plano de ação, permissões de trabalho, CIPA, SESMT, eSocial e DDS
import { P, filial, motivo, observacao, arquivo, hoje, anular, baixar } from './comum';

const agoraLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const daquiHoras = (h) => {
  const d = new Date(Date.now() + h * 3600000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const situacao = (cores) => ({ titulo: 'Situação', valor: (l, c) => (c.opcoes && c.opcoes.situacoes[l.situacao]) || l.situacao || l.status, cor: (l) => cores[l.situacao || l.status] || 'cinza' });

// ---------- Ocorrências ----------
const vitimaSub = [
  { nome: 'vinculo', rotulo: 'Vínculo', tipo: 'select', opcoes: 'ocorrencias.vinculos', obrigatorio: true, padrao: 'empregado' },
  { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', mostrar: (v) => v.vinculo === 'empregado', obrigatorio: true },
  { nome: 'nome', rotulo: 'Nome', mostrar: (v) => v.vinculo && v.vinculo !== 'empregado', obrigatorio: true },
  { nome: 'documento', rotulo: 'Documento', mostrar: (v) => v.vinculo && v.vinculo !== 'empregado' },
  { nome: 'empresa', rotulo: 'Empresa', mostrar: (v) => v.vinculo === 'terceiro' },
  { nome: 'houve_lesao', rotulo: 'Houve lesão', tipo: 'checkbox', padrao: true },
  { nome: 'parte_corpo', rotulo: 'Parte do corpo', mostrar: (v) => v.houve_lesao },
  { nome: 'parte_corpo_codigo', rotulo: 'Código da parte (tabela 13)', mostrar: (v) => v.houve_lesao },
  { nome: 'lateralidade', rotulo: 'Lado', tipo: 'select', opcoes: { esquerda: 'Esquerda', direita: 'Direita', ambas: 'Ambas', nao_aplica: 'Não se aplica' }, mostrar: (v) => v.houve_lesao },
  { nome: 'natureza_lesao', rotulo: 'Natureza da lesão', mostrar: (v) => v.houve_lesao },
  { nome: 'natureza_lesao_codigo', rotulo: 'Código da natureza (tabela 17)', mostrar: (v) => v.houve_lesao },
  { nome: 'agente_causador', rotulo: 'Agente causador' },
  { nome: 'agente_causador_codigo', rotulo: 'Código do agente (tabela 14/15)' },
  { nome: 'situacao_geradora', rotulo: 'Situação geradora' },
  { nome: 'situacao_geradora_codigo', rotulo: 'Código da situação (tabela 16)' },
  { nome: 'houve_afastamento', rotulo: 'Houve afastamento', tipo: 'checkbox' },
  { nome: 'data_afastamento', rotulo: 'Afastado desde', tipo: 'data', mostrar: (v) => v.houve_afastamento },
  { nome: 'obito', rotulo: 'Óbito', tipo: 'checkbox' },
  { nome: 'data_obito', rotulo: 'Data do óbito', tipo: 'data', mostrar: (v) => v.obito }
];
const camposOcorrencia = [
  filial,
  { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'ocorrencias.tipos', obrigatorio: true },
  { nome: 'data_hora', rotulo: 'Data e hora', tipo: 'datahora', obrigatorio: true, padrao: agoraLocal },
  { nome: 'gravidade', rotulo: 'Gravidade', tipo: 'select', opcoes: 'ocorrencias.gravidades' },
  { nome: 'gravidade_potencial', rotulo: 'Gravidade potencial', tipo: 'select', opcoes: 'ocorrencias.gravidades' },
  { nome: 'predio_id', rotulo: 'Prédio', tipo: 'select', fonte: 'predios' },
  { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores' },
  { nome: 'local_descricao', rotulo: 'Local', obrigatorio: true },
  { nome: 'tipo_local', rotulo: 'Tipo de local (eSocial)', tipo: 'select', opcoes: 'ocorrencias.tipos_local' },
  { nome: 'atividade', rotulo: 'Atividade no momento' },
  { nome: 'horas_trabalhadas_antes', rotulo: 'Horas trabalhadas antes', tipo: 'hora' },
  { nome: 'descricao', rotulo: 'O que aconteceu', tipo: 'textarea', obrigatorio: true },
  { nome: 'danos_materiais', rotulo: 'Danos materiais', tipo: 'textarea' },
  { nome: 'comunicou_policia', rotulo: 'Houve registro policial', tipo: 'checkbox' }
];
export const ocorrencias = {
  titulo: 'Ocorrências',
  lista: { rota: '/ocorrencias', paginada: true },
  colunas: [
    { titulo: 'Nº', campo: 'numero' }, { titulo: 'Data', campo: 'data_hora', tipo: 'datahora' },
    { titulo: 'Tipo', campo: 'tipo', tipo: 'opcao', opcoes: 'ocorrencias.tipos' }, { titulo: 'Local', campo: 'local_descricao' },
    { titulo: 'Gravidade', campo: 'gravidade', tipo: 'opcao', opcoes: 'ocorrencias.gravidades' }, { titulo: 'Vítimas', campo: 'vitimas' },
    { titulo: 'Situação', campo: 'status', cor: (l) => ({ concluida: 'verde', em_investigacao: 'amarelo', aberta: 'amarelo', cancelada: 'cinza' })[l.status] || 'amarelo' }
  ],
  novo: {
    rotulo: 'Registrar ocorrência', quem: P.CADASTRO, largo: true,
    explicacao: 'Acidente e doença do trabalho com empregado exigem CAT até o 1º dia útil seguinte (imediato em caso de óbito).',
    campos: [
      ...camposOcorrencia,
      { nome: 'vitimas', rotulo: 'Vítimas', tipo: 'lista', adicionar: 'Vítima', ajuda: 'Em acidente ou doença do trabalho, informe ao menos uma vítima com lesão', subcampos: vitimaSub },
      { nome: 'testemunhas', rotulo: 'Testemunhas', tipo: 'lista', adicionar: 'Testemunha', subcampos: [
        { nome: 'funcionario_id', rotulo: 'Funcionário (se for)', tipo: 'select', fonte: 'funcionarios' },
        { nome: 'nome', rotulo: 'Nome (se não for funcionário)' },
        { nome: 'contato', rotulo: 'Contato' },
        { nome: 'relato', rotulo: 'Relato', tipo: 'textarea' }
      ] }
    ]
  },
  acoes: [
    baixar('PDF', (l) => `/ocorrencias/${l.id}/pdf`),
    { rotulo: 'Investigação', soNoDetalhe: true, quem: P.OPERACAO, mostrar: (l) => !['concluida', 'cancelada'].includes(l.status), metodo: 'PUT', rota: (l) => `/ocorrencias/${l.id}/investigacao`, largo: true,
      campos: [
        { nome: 'metodo', rotulo: 'Método', tipo: 'select', opcoes: 'ocorrencias.metodos', obrigatorio: true },
        { nome: 'data_inicio', rotulo: 'Início da investigação', tipo: 'data', padrao: hoje },
        { nome: 'equipe', rotulo: 'Equipe', tipo: 'tags', obrigatorio: true, dica: 'nome – função; separe as pessoas por vírgula' },
        { nome: 'descricao_fatos', rotulo: 'Descrição dos fatos', tipo: 'textarea' },
        { nome: 'causas', rotulo: 'Causas', tipo: 'lista', adicionar: 'Causa', subcampos: [
          { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'ocorrencias.tipos_causa', obrigatorio: true },
          { nome: 'categoria', rotulo: 'Categoria (6M)', tipo: 'select', opcoes: 'ocorrencias.categorias_causa' },
          { nome: 'descricao', rotulo: 'Descrição', obrigatorio: true, largura: 'inteira' }
        ] },
        { nome: 'medidas_recomendadas', rotulo: 'Medidas recomendadas', tipo: 'textarea' },
        { nome: 'conclusao', rotulo: 'Conclusão', tipo: 'textarea' }
      ],
      inicial: (l) => {
        const i = l.investigacao || {};
        return { ...i, data_inicio: i.data_inicio || hoje(), equipe: (i.equipe || []).join(', '), causas: (i.causas || []).map((c) => ({ tipo: c.tipo, categoria: c.categoria || '', descricao: c.descricao })) };
      } },
    { rotulo: 'Abrir ação', soNoDetalhe: true, quem: P.OPERACAO, mostrar: (l) => l.status !== 'cancelada', rota: () => '/acoes',
      campos: [
        { nome: 'titulo', rotulo: 'Ação', obrigatorio: true }, { nome: 'prazo', rotulo: 'Prazo', tipo: 'data', obrigatorio: true },
        { nome: 'tipo_medida', rotulo: 'Tipo de medida', tipo: 'select', opcoes: 'acoes.tipos_medida', obrigatorio: true },
        { nome: 'prioridade', rotulo: 'Prioridade', tipo: 'select', opcoes: 'acoes.prioridades', padrao: 'media' },
        { nome: 'responsavel_id', rotulo: 'Responsável', tipo: 'select', fonte: 'usuarios' }, { nome: 'responsavel_nome', rotulo: 'Responsável (nome)' }
      ],
      transformar: (c, v, l) => ({ ...c, filial_id: l.filial_id, origem_tipo: 'ocorrencia', origem_id: l.id }) },
    { rotulo: 'Anexar', soNoDetalhe: true, quem: P.CADASTRO, mostrar: (l) => l.status !== 'cancelada', rota: (l) => `/ocorrencias/${l.id}/anexos`,
      campos: [{ nome: 'descricao', rotulo: 'Descrição', obrigatorio: true }, arquivo()] },
    { rotulo: 'Concluir', soNoDetalhe: true, quem: P.OPERACAO, mostrar: (l) => !['concluida', 'cancelada'].includes(l.status), rota: (l) => `/ocorrencias/${l.id}/concluir`,
      confirmar: 'Concluir a ocorrência? É preciso ter investigação com causa e conclusão, e CAT de cada empregado com lesão.' },
    { rotulo: 'Cancelar', perigo: true, soNoDetalhe: true, quem: P.GESTAO, mostrar: (l) => !['concluida', 'cancelada'].includes(l.status), rota: (l) => `/ocorrencias/${l.id}/cancelar`, campos: [motivo] }
  ],
  detalhe: {
    rota: (l) => `/ocorrencias/${l.id}`, titulo: (l) => `Ocorrência ${l.numero}`,
    sub: {
      vitimas: { titulo: 'Vítimas', colunas: ['nome', 'vinculo', 'houve_lesao', 'parte_corpo', 'houve_afastamento', 'dias_perdidos', 'obito'], acoes: [
        { rotulo: 'Registrar CAT', quem: P.CADASTRO, mostrar: (v) => v.vinculo === 'empregado' && v._pai.status !== 'cancelada', rota: (v) => `/ocorrencia-vitimas/${v.id}/cats`,
          campos: [
            { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: 'ocorrencias.tipos_cat', obrigatorio: true, padrao: 'inicial' },
            { nome: 'numero', rotulo: 'Nº da CAT (recibo)', obrigatorio: true },
            { nome: 'data_emissao', rotulo: 'Emitida em', tipo: 'data', obrigatorio: true, padrao: hoje },
            { nome: 'emitente', rotulo: 'Emitente', tipo: 'select', opcoes: { empregador: 'Empregador', sindicato: 'Sindicato', medico: 'Médico', segurado: 'Segurado/dependente', autoridade: 'Autoridade pública' }, padrao: 'empregador' },
            observacao, arquivo(false, 'CAT (PDF)')
          ] },
        { rotulo: 'Retorno / afastamento', quem: P.CADASTRO, mostrar: (v) => v._pai.status !== 'cancelada', metodo: 'PUT', rota: (v) => `/ocorrencia-vitimas/${v.id}`,
          campos: [
            { nome: 'houve_afastamento', rotulo: 'Houve afastamento', tipo: 'checkbox' },
            { nome: 'data_afastamento', rotulo: 'Afastado desde', tipo: 'data' },
            { nome: 'data_retorno', rotulo: 'Retornou em', tipo: 'data' },
            { nome: 'dias_debitados', rotulo: 'Dias debitados (NBR 14280)', tipo: 'numero' }
          ],
          inicial: (v) => v }
      ] },
      cats: { titulo: 'CATs', acoes: [baixar('Arquivo', (c) => `/cats/${c.id}/arquivo`, (c) => c.arquivo_id), anular((c) => `/cats/${c.id}/anular`)] },
      acoes: { titulo: 'Ações do plano', colunas: ['numero', 'titulo', 'prazo', 'status'] }
    }
  }
};

export const indicadores = {
  titulo: 'Indicadores',
  lista: { rota: '/ocorrencias/indicadores', extrair: (d) => d.filiais || [] },
  rodape: 'Taxas pela NBR 14280: frequência por milhão de horas trabalhadas. Informe as horas em Administração',
  colunas: [
    { titulo: 'Filial', campo: 'filial' }, { titulo: 'Horas', campo: 'horas' },
    { titulo: 'Acidentes c/ afast.', campo: 'com_afastamento' }, { titulo: 'Sem afast.', campo: 'sem_afastamento' },
    { titulo: 'Dias perdidos', campo: 'dias_perdidos' }, { titulo: 'Taxa de frequência', campo: 'taxa_frequencia' }, { titulo: 'Taxa de gravidade', campo: 'taxa_gravidade' }
  ]
};

// ---------- Plano de ação ----------
export const acoes = {
  titulo: 'Plano de ação',
  lista: { rota: '/acoes', paginada: true },
  filtros: [{ nome: 'status', rotulo: 'Status', opcoes: 'acoes.status' }],
  colunas: [
    { titulo: 'Nº', campo: 'numero' }, { titulo: 'Ação', campo: 'titulo' }, { titulo: 'Origem', campo: 'origem_tipo', tipo: 'opcao', opcoes: 'acoes.origens' },
    { titulo: 'Prioridade', campo: 'prioridade', tipo: 'opcao', opcoes: 'acoes.prioridades' }, { titulo: 'Responsável', campo: 'responsavel' },
    { titulo: 'Prazo', campo: 'prazo', tipo: 'data' },
    { titulo: 'Situação', valor: (l, c) => (l.atrasada ? 'Atrasada' : (c.opcoes && c.opcoes.acoes.status[l.status]) || l.status),
      cor: (l) => (l.atrasada ? 'vermelho' : ({ verificada: 'verde', concluida: 'verde', cancelada: 'cinza' })[l.status] || 'amarelo') }
  ],
  novo: {
    rotulo: 'Nova ação', quem: P.OPERACAO,
    campos: [
      filial,
      { nome: 'titulo', rotulo: 'Ação', obrigatorio: true },
      { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea' },
      { nome: 'origem_tipo', rotulo: 'Origem', tipo: 'select', opcoes: 'acoes.origens', obrigatorio: true, padrao: 'manual' },
      { nome: 'origem_descricao', rotulo: 'De onde veio', mostrar: (v) => v.origem_tipo === 'manual', obrigatorio: true },
      { nome: 'origem_id', rotulo: 'Prédio', tipo: 'select', fonte: 'predios', mostrar: (v) => v.origem_tipo === 'predio', obrigatorio: true },
      { nome: 'origem_num', rotulo: 'Nº interno do registro de origem', tipo: 'numero', mostrar: (v) => !['manual', 'predio', ''].includes(v.origem_tipo || ''), obrigatorio: true,
        ajuda: 'O código que aparece no registro (ocorrência, inspeção, simulado, PGR)' },
      { nome: 'prazo', rotulo: 'Prazo', tipo: 'data', obrigatorio: true },
      { nome: 'tipo_medida', rotulo: 'Tipo de medida (NR-1)', tipo: 'select', opcoes: 'acoes.tipos_medida', obrigatorio: true },
      { nome: 'prioridade', rotulo: 'Prioridade', tipo: 'select', opcoes: 'acoes.prioridades', padrao: 'media' },
      { nome: 'responsavel_id', rotulo: 'Responsável (usuário)', tipo: 'select', fonte: 'usuarios' },
      { nome: 'responsavel_nome', rotulo: 'Responsável (nome, se não for usuário)' },
      { nome: 'custo_estimado', rotulo: 'Custo estimado (R$)', tipo: 'numero' }
    ],
    transformar: ({ origem_num: n, ...c }) => (n ? { ...c, origem_id: n } : c)
  },
  editar: {
    quem: P.OPERACAO, mostrar: (l) => ['aberta', 'em_andamento'].includes(l.status), nome: (l) => l.numero,
    campos: [
      { nome: 'titulo', rotulo: 'Ação', obrigatorio: true }, { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea' },
      { nome: 'tipo_medida', rotulo: 'Tipo de medida', tipo: 'select', opcoes: 'acoes.tipos_medida' },
      { nome: 'prioridade', rotulo: 'Prioridade', tipo: 'select', opcoes: 'acoes.prioridades' },
      { nome: 'responsavel_id', rotulo: 'Responsável (usuário)', tipo: 'select', fonte: 'usuarios' },
      { nome: 'responsavel_nome', rotulo: 'Responsável (nome)' }, { nome: 'custo_estimado', rotulo: 'Custo estimado (R$)', tipo: 'numero' }
    ],
    inicial: (l) => ({ ...l, responsavel_id: l.responsavel_id ? String(l.responsavel_id) : '' })
  },
  acoes: [
    { rotulo: 'Andamento', mostrar: (l) => ['aberta', 'em_andamento'].includes(l.status), rota: (l) => `/acoes/${l.id}/andamento`,
      campos: [{ nome: 'texto', rotulo: 'O que foi feito', tipo: 'textarea', obrigatorio: true }, arquivo(false, 'Evidência')] },
    { rotulo: 'Concluir', mostrar: (l) => ['aberta', 'em_andamento'].includes(l.status), rota: (l) => `/acoes/${l.id}/concluir`,
      campos: [{ nome: 'texto', rotulo: 'Como foi resolvido', tipo: 'textarea', obrigatorio: true }, { nome: 'custo_real', rotulo: 'Custo real (R$)', tipo: 'numero' }, arquivo(false, 'Evidência')] },
    { rotulo: 'Verificar eficácia', quem: P.OPERACAO, mostrar: (l) => l.status === 'concluida', rota: (l) => `/acoes/${l.id}/verificar`,
      campos: [{ nome: 'eficaz', rotulo: 'A ação foi eficaz', tipo: 'checkbox', padrao: true }, { nome: 'texto', rotulo: 'Comentário', tipo: 'textarea', obrigatorio: true }, arquivo(false, 'Evidência')] },
    { rotulo: 'Novo prazo', quem: P.GESTAO, mostrar: (l) => ['aberta', 'em_andamento'].includes(l.status), rota: (l) => `/acoes/${l.id}/prazo`,
      campos: [{ nome: 'prazo', rotulo: 'Novo prazo', tipo: 'data', obrigatorio: true }, motivo] },
    { rotulo: 'Cancelar', perigo: true, quem: P.GESTAO, mostrar: (l) => ['aberta', 'em_andamento'].includes(l.status), rota: (l) => `/acoes/${l.id}/cancelar`, campos: [motivo] }
  ],
  detalhe: { rota: (l) => `/acoes/${l.id}`, titulo: (l) => `Ação ${l.numero}`,
    sub: { registros: { titulo: 'Histórico', colunas: ['created_at', 'tipo', 'texto', 'usuario'], acoes: [baixar('Evidência', (r) => `/acao-registros/${r.id}/arquivo`, (r) => r.arquivo_id)] } } }
};
export const minhasAcoes = { ...acoes, titulo: 'Minhas ações', lista: { rota: '/acoes/minhas', porFilial: false, extrair: (b) => b.map((a) => ({ ...a, id: a.acao_id })) }, editar: acoes.editar && { ...acoes.editar, rota: (l) => `/acoes/${l.id}` }, filtros: [], novo: null };

// ---------- Permissões de trabalho ----------
const camposPt = (ctx) => {
  const config = (ctx.opcoes && ctx.opcoes.permissoes_trabalho.configuracao) || {};
  const checklist = Object.entries(config).flatMap(([tipo, c]) => c.checklist.map((i) => ({
    nome: `ck_${tipo}_${i.chave}`, rotulo: i.texto, tipo: 'simnao', permiteNa: true, obrigatorio: true, mostrar: (v) => v.tipo === tipo, largura: 'inteira'
  })));
  const mede = (v) => config[v.tipo] && config[v.tipo].medicao;
  return [
    filial,
    { nome: 'tipo', rotulo: 'Tipo de trabalho', tipo: 'select', opcoes: 'permissoes_trabalho.tipos', obrigatorio: true },
    { nome: 'predio_id', rotulo: 'Prédio', tipo: 'select', fonte: 'predios' },
    { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores' },
    { nome: 'local_descricao', rotulo: 'Local', obrigatorio: true },
    { nome: 'inicio', rotulo: 'Início', tipo: 'datahora', obrigatorio: true, padrao: agoraLocal },
    { nome: 'fim', rotulo: 'Fim (máx. 12 h)', tipo: 'datahora', obrigatorio: true, padrao: () => daquiHoras(8) },
    { nome: 'servico', rotulo: 'Serviço', tipo: 'textarea', obrigatorio: true },
    { nome: 'epis', rotulo: 'EPIs exigidos', tipo: 'textarea', linhas: 2 },
    { nome: 'participantes', rotulo: 'Participantes', tipo: 'lista', adicionar: 'Participante', obrigatorio: true,
      ajuda: 'O sistema confere ASO, treinamentos exigidos e, para terceirizados, contrato e documentos', subcampos: [
        { nome: 'papel', rotulo: 'Papel', tipo: 'select', opcoes: 'permissoes_trabalho.papeis', obrigatorio: true, padrao: 'executante' },
        { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios' }
      ] },
    { nome: 'secao_ck', rotulo: 'Checklist (todos os itens precisam estar atendidos)', tipo: 'secao', mostrar: (v) => !!v.tipo },
    ...checklist,
    { nome: 'medidas_adicionais', rotulo: 'Medidas adicionais', tipo: 'textarea', ajuda: 'Obrigatório se algum item for "não se aplica"' },
    { nome: 'secao_med', rotulo: 'Medição inicial da atmosfera', tipo: 'secao', mostrar: mede },
    { nome: 'med_o2', rotulo: 'O₂ (%)', tipo: 'numero', mostrar: mede, obrigatorio: true },
    { nome: 'med_lie', rotulo: 'LIE (%)', tipo: 'numero', mostrar: mede, obrigatorio: true },
    { nome: 'med_h2s', rotulo: 'H₂S (ppm)', tipo: 'numero', mostrar: mede, obrigatorio: true },
    { nome: 'med_co', rotulo: 'CO (ppm)', tipo: 'numero', mostrar: mede, obrigatorio: true },
    { nome: 'med_equipamento', rotulo: 'Detector usado', mostrar: mede }
  ];
};
const medicaoCampos = [
  { nome: 'o2', rotulo: 'O₂ (%)', tipo: 'numero', obrigatorio: true }, { nome: 'lie', rotulo: 'LIE (%)', tipo: 'numero', obrigatorio: true },
  { nome: 'h2s', rotulo: 'H₂S (ppm)', tipo: 'numero', obrigatorio: true }, { nome: 'co', rotulo: 'CO (ppm)', tipo: 'numero', obrigatorio: true },
  { nome: 'equipamento', rotulo: 'Detector usado' }, observacao
];
export const permissoes = {
  titulo: 'Permissões de trabalho',
  lista: { rota: '/permissoes-trabalho', paginada: true },
  colunas: [
    { titulo: 'Nº', campo: 'numero' }, { titulo: 'Tipo', campo: 'tipo', tipo: 'opcao', opcoes: 'permissoes_trabalho.tipos' },
    { titulo: 'Local', campo: 'local_descricao' }, { titulo: 'Início', campo: 'inicio', tipo: 'datahora' }, { titulo: 'Fim', campo: 'fim', tipo: 'datahora' },
    situacao({ liberada: 'verde', encerrada: 'cinza', programada: 'amarelo', aguardando_assinaturas: 'vermelho', vencida_sem_encerramento: 'vermelho' })
  ],
  novo: {
    rotulo: 'Emitir permissão', quem: P.OPERACAO, largo: true, campos: camposPt,
    transformar: (c, v, ctx) => {
      const corpo = {};
      const checklist = {};
      const medicao = {};
      for (const [k, val] of Object.entries(c)) {
        if (k.startsWith(`ck_${v.tipo}_`)) checklist[k.slice(`ck_${v.tipo}_`.length)] = val;
        else if (k.startsWith('med_')) medicao[k.slice(4)] = val;
        else if (!k.startsWith('ck_')) corpo[k] = val;
      }
      corpo.checklist = checklist;
      if (Object.keys(medicao).length) corpo.medicao_inicial = medicao;
      corpo.inicio = new Date(v.inicio).toISOString();
      corpo.fim = new Date(v.fim).toISOString();
      return corpo;
    }
  },
  acoes: [
    baixar('PDF', (l) => `/permissoes-trabalho/${l.id}/pdf`),
    { rotulo: 'Medição', quem: P.OPERACAO, mostrar: (l) => l.tipo === 'espaco_confinado' && l.status !== 'encerrada', rota: (l) => `/permissoes-trabalho/${l.id}/medicoes`, campos: medicaoCampos },
    { rotulo: 'Encerrar', quem: P.OPERACAO, mostrar: (l) => l.status === 'liberada', rota: (l) => `/permissoes-trabalho/${l.id}/encerrar`,
      campos: [{ ...observacao, rotulo: 'Como a área foi deixada', obrigatorio: true, dica: 'ex.: todos saíram, área limpa e liberada' }] },
    { rotulo: 'Cancelar', perigo: true, quem: P.OPERACAO, mostrar: (l) => !['encerrada', 'cancelada'].includes(l.status), rota: (l) => `/permissoes-trabalho/${l.id}/cancelar`, campos: [motivo] }
  ],
  detalhe: {
    rota: (l) => `/permissoes-trabalho/${l.id}`, titulo: (l) => `Permissão ${l.numero}`,
    sub: { participantes: { titulo: 'Participantes', colunas: ['funcionario', 'empresa', 'papel', 'assinado_em', 'metodo_assinatura'], acoes: [
      { rotulo: 'Assinatura manual', quem: P.OPERACAO, mostrar: (p) => !p.assinado_em && !['encerrada', 'cancelada'].includes(p._pai.status), rota: (p) => `/pt-participantes/${p.id}/assinatura-manual`,
        explicacao: 'Sem o crachá: justifique (funcionário próprio só a gestão pode).', campos: [{ nome: 'observacao', rotulo: 'Justificativa', tipo: 'textarea', obrigatorio: true }] }
    ] } }
  }
};

export const exigenciasPt = {
  titulo: 'Treinamentos exigidos por papel',
  lista: { rota: '/permissoes-trabalho/exigencias', porFilial: false, extrair: (d) => d.flatMap((t) => t.papeis.map((p) => ({ ...p, tipo: t.tipo, tipo_nome: t.nome, nr_padrao: t.nr_padrao }))) },
  colunas: [
    { titulo: 'Trabalho', campo: 'tipo_nome' }, { titulo: 'Papel', campo: 'nome' }, { titulo: 'Mínimo', campo: 'minimo' },
    { titulo: 'Treinamentos exigidos', valor: (l) => l.treinamentos.map((t) => t.nome_treinamento).join(', ') || (l.nr_padrao ? `${l.nr_padrao} (padrão)` : '—') }
  ],
  acoes: [{
    rotulo: 'Definir', quem: P.MATRIZ, metodo: 'PUT', rota: () => '/permissoes-trabalho/exigencias',
    campos: [{ nome: 'treinamento_ids', rotulo: 'Treinamentos', tipo: 'multi', fonte: 'treinamentos' }],
    inicial: (l) => ({ treinamento_ids: l.treinamentos.map((t) => String(t.treinamento_id)) }),
    transformar: (c, v, l) => ({ ...c, tipo: l.tipo, papel: l.papel })
  }]
};

// ---------- CIPA ----------
export const mandatos = {
  titulo: 'Mandatos',
  lista: { rota: '/cipa/mandatos' },
  colunas: [
    { titulo: 'Filial', campo: 'filial' }, { titulo: 'Tipo', valor: (l) => (l.tipo === 'designado' ? 'Designado' : 'CIPA') },
    { titulo: 'Início', campo: 'inicio', tipo: 'data' }, { titulo: 'Fim', campo: 'fim', tipo: 'data' },
    { titulo: 'Exigido (efetivos + suplentes)', valor: (l) => `${l.efetivos_exigidos ?? 0} + ${l.suplentes_exigidos ?? 0}` }, { titulo: 'Membros ativos', campo: 'membros_ativos' },
    { titulo: 'Situação', valor: (l) => (l.fim < new Date().toLocaleDateString('en-CA') ? 'Encerrado' : 'Vigente'), cor: (l) => (l.fim < new Date().toLocaleDateString('en-CA') ? 'cinza' : 'verde') }
  ],
  novo: {
    rotulo: 'Novo mandato', quem: P.GESTAO,
    explicacao: 'O tamanho da CIPA vem do Quadro I da NR-5 (grau de risco e número de empregados da filial).',
    campos: [
      filial,
      { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: { cipa: 'CIPA', designado: 'Designado (abaixo do mínimo do Quadro I)' } },
      { nome: 'inicio', rotulo: 'Início', tipo: 'data', obrigatorio: true },
      { nome: 'fim', rotulo: 'Fim', tipo: 'data', ajuda: 'Vazio = 1 ano' },
      observacao
    ]
  },
  acoes: [
    { rotulo: 'Incluir membro', soNoDetalhe: true, quem: P.GESTAO, rota: (l) => `/cipa/mandatos/${l.id}/membros`,
      campos: (l) => [
        { nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true },
        { nome: 'representacao', rotulo: 'Representação', tipo: 'select', obrigatorio: true,
          opcoes: l.tipo === 'designado' ? { designado: 'Designado' } : { empregador: 'Do empregador (indicado)', empregados: 'Dos empregados (eleito)' } },
        { nome: 'condicao', rotulo: 'Condição', tipo: 'select', opcoes: { titular: 'Titular', suplente: 'Suplente' }, padrao: 'titular' },
        { nome: 'cargo', rotulo: 'Cargo', tipo: 'select', opcoes: 'cipa.cargos', vazio: 'Sem cargo' },
        { nome: 'inicio', rotulo: 'Desde', tipo: 'data', padrao: l.inicio }
      ] },
    { rotulo: 'Reunião', soNoDetalhe: true, quem: P.OPERACAO, mostrar: (l) => l.tipo === 'cipa', rota: (l) => `/cipa/mandatos/${l.id}/reunioes`, largo: true,
      campos: (l) => [
        { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: { ordinaria: 'Ordinária (mensal)', extraordinaria: 'Extraordinária' }, obrigatorio: true, padrao: 'ordinaria' },
        { nome: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true, padrao: hoje },
        { nome: 'presentes', rotulo: 'Membros presentes', tipo: 'multi', numerico: true, obrigatorio: true,
          opcoes: (l.membros || []).filter((m) => !m.fim).map((m) => ({ valor: String(m.id), rotulo: m.funcionario || m.nome })) },
        { nome: 'pauta', rotulo: 'Pauta', tipo: 'textarea', obrigatorio: true },
        { nome: 'ata', rotulo: 'Ata', tipo: 'textarea', obrigatorio: true, linhas: 6 },
        arquivo(false, 'Ata assinada')
      ] },
    { rotulo: 'Eleição', soNoDetalhe: true, quem: P.GESTAO, mostrar: (l) => l.tipo === 'cipa' && !l.eleicao, rota: (l) => `/cipa/mandatos/${l.id}/eleicao`,
      explicacao: 'Para o próximo mandato: edital com 60 dias de antecedência do fim (NR-5).',
      campos: [
        { nome: 'edital_em', rotulo: 'Edital publicado em', tipo: 'data', obrigatorio: true },
        { nome: 'inscricoes_inicio', rotulo: 'Inscrições — início', tipo: 'data', obrigatorio: true },
        { nome: 'inscricoes_fim', rotulo: 'Inscrições — fim', tipo: 'data', obrigatorio: true },
        { nome: 'data_eleicao', rotulo: 'Data da eleição', tipo: 'data', obrigatorio: true }
      ] },
    { rotulo: 'Inscrever candidato', soNoDetalhe: true, quem: P.OPERACAO, mostrar: (l) => l.eleicao && l.eleicao.resultado !== 'apurada', rota: (l) => `/cipa/eleicoes/${l.eleicao.id}/candidatos`,
      campos: [{ nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true }, { nome: 'inscrito_em', rotulo: 'Inscrito em', tipo: 'data', padrao: hoje }] },
    { rotulo: 'Apurar eleição', soNoDetalhe: true, quem: P.GESTAO, mostrar: (l) => l.eleicao && l.eleicao.resultado !== 'apurada', rota: (l) => `/cipa/eleicoes/${l.eleicao.id}/apuracao`, largo: true,
      campos: [
        { nome: 'total_empregados', rotulo: 'Empregados aptos a votar', tipo: 'numero', obrigatorio: true },
        { nome: 'votantes', rotulo: 'Votantes', tipo: 'numero', obrigatorio: true },
        { nome: 'votos', rotulo: 'Votos por candidato', tipo: 'lista', fixo: true, subcampos: [
          { nome: 'candidato_id', tipo: 'oculto' }, { nome: 'nome', rotulo: 'Candidato', somenteLeitura: true }, { nome: 'votos', rotulo: 'Votos', tipo: 'numero', obrigatorio: true }
        ] },
        { nome: 'ata', rotulo: 'Ata da eleição', tipo: 'arquivo' }
      ],
      inicial: (l) => ({ votos: ((l.eleicao && l.eleicao.candidatos) || []).map((c) => ({ candidato_id: c.id, nome: c.funcionario || c.nome, votos: 0 })) }) }
  ],
  detalhe: {
    rota: (l) => `/cipa/mandatos/${l.id}`, titulo: (l) => `Mandato ${l.filial}`,
    sub: {
      membros: { titulo: 'Membros', colunas: ['funcionario', 'nome', 'representacao', 'condicao', 'cargo', 'inicio', 'fim', 'treinado'], acoes: [
        { rotulo: 'Cargo', quem: P.GESTAO, mostrar: (m) => !m.fim, metodo: 'PUT', rota: (m) => `/cipa-membros/${m.id}`,
          campos: [{ nome: 'cargo', rotulo: 'Cargo', tipo: 'select', opcoes: 'cipa.cargos', vazio: 'Sem cargo' }], inicial: (m) => ({ cargo: m.cargo || '' }), transformar: (c) => ({ cargo: c.cargo || null }) },
        { rotulo: 'Saída', perigo: true, quem: P.GESTAO, mostrar: (m) => !m.fim, rota: (m) => `/cipa-membros/${m.id}/saida`,
          campos: [{ nome: 'fim', rotulo: 'Saiu em', tipo: 'data', obrigatorio: true, padrao: hoje }, motivo] }
      ] },
      reunioes: { titulo: 'Reuniões', colunas: ['tipo', 'data', 'pauta', 'presentes', 'anulada'], acoes: [anular((r) => `/cipa-reunioes/${r.id}/anular`)] }
    }
  }
};

export const dimensionamentoCipa = {
  titulo: 'Dimensionamento (Quadro I)',
  lista: { rota: '/cipa/dimensionamento' },
  colunas: [
    { titulo: 'Filial', campo: 'filial' }, { titulo: 'Grau de risco', campo: 'grau_risco' }, { titulo: 'Empregados', campo: 'empregados' },
    { titulo: 'Exige', valor: (l) => ({ cipa: 'CIPA', designado: 'Designado', nenhum: 'Nada' })[l.tipo] || l.tipo },
    { titulo: 'Efetivos', campo: 'efetivos' }, { titulo: 'Suplentes', campo: 'suplentes' }, { titulo: 'Treinamento (h)', campo: 'carga_horaria' }
  ]
};

export const estabilidades = {
  titulo: 'Estabilidades',
  lista: { rota: '/cipa/estabilidades' },
  rodape: 'Membros eleitos têm estabilidade até 1 ano após o fim do mandato (ADCT, art. 10)',
  vazio: 'Nenhum funcionário com estabilidade de CIPA.',
  colunas: [{ titulo: 'Funcionário', campo: 'funcionario' }, { titulo: 'Filial', campo: 'filial' }, { titulo: 'Estável até', campo: 'estavel_ate', tipo: 'data' }]
};

// ---------- SESMT ----------
export const servicosSesmt = {
  titulo: 'Serviços (SESMT)',
  lista: { rota: '/sesmt/servicos', porFilial: false },
  colunas: [
    { titulo: 'Serviço', campo: 'nome' }, { titulo: 'Modalidade', campo: 'modalidade', tipo: 'opcao', opcoes: 'sesmt.modalidades' },
    { titulo: 'Sede', campo: 'filial_sede' }, { titulo: 'Filiais atendidas', campo: 'filiais_atendidas' },
    { titulo: 'Profissionais', campo: 'profissionais_ativos' },
    { titulo: 'Registro gov.br', valor: (l) => (l.registro_gov_em ? 'Registrado' : 'Pendente'), cor: (l) => (l.registro_gov_em ? 'verde' : 'amarelo') }
  ],
  novo: {
    rotulo: 'Novo SESMT', quem: P.MATRIZ,
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'modalidade', rotulo: 'Modalidade (NR-4)', tipo: 'select', opcoes: 'sesmt.modalidades', obrigatorio: true },
      { nome: 'filial_sede_id', rotulo: 'Filial sede', tipo: 'select', fonte: 'filiais', obrigatorio: true },
      { nome: 'inicio', rotulo: 'Início', tipo: 'data', obrigatorio: true, padrao: hoje },
      { nome: 'filiais_atendidas', rotulo: 'Filiais atendidas', tipo: 'multi', fonte: 'filiais' },
      observacao
    ]
  },
  editar: { quem: P.MATRIZ, nome: (l) => l.nome, campos: [{ nome: 'nome', rotulo: 'Nome', obrigatorio: true }, observacao, { nome: 'fim', rotulo: 'Encerrado em', tipo: 'data' }] },
  acoes: [
    { rotulo: 'Atender filial', quem: P.MATRIZ, mostrar: (l) => !l.fim && l.modalidade !== 'individual', rota: (l) => `/sesmt/servicos/${l.id}/filiais`,
      campos: [filial, { nome: 'inicio', rotulo: 'Desde', tipo: 'data', obrigatorio: true, padrao: hoje }] },
    { rotulo: 'Profissional', quem: P.MATRIZ, rota: (l) => `/sesmt/servicos/${l.id}/profissionais`,
      campos: [
        { nome: 'funcao', rotulo: 'Função', tipo: 'select', opcoes: 'sesmt.funcoes', obrigatorio: true },
        { nome: 'funcionario_id', rotulo: 'Funcionário (se for do quadro)', tipo: 'select', fonte: 'funcionarios' },
        { nome: 'nome', rotulo: 'Nome', obrigatorio: true }, { nome: 'cpf', rotulo: 'CPF' },
        { nome: 'registro_numero', rotulo: 'Registro profissional' },
        { nome: 'horas_semanais', rotulo: 'Horas semanais', tipo: 'numero', obrigatorio: true, ajuda: 'O mínimo depende da função e do dimensionamento (NR-4, 4.3.5)' },
        { nome: 'inicio', rotulo: 'Desde', tipo: 'data', obrigatorio: true, padrao: hoje },
        { nome: 'coordenador', rotulo: 'Coordenador do SESMT', tipo: 'checkbox' }
      ] },
    { rotulo: 'Registro gov.br', quem: P.MATRIZ, mostrar: (l) => !l.registro_gov_em, rota: (l) => `/sesmt/servicos/${l.id}/registro`,
      campos: [{ nome: 'registro_gov_em', rotulo: 'Registrado em', tipo: 'data', obrigatorio: true, padrao: hoje }, { nome: 'protocolo', rotulo: 'Protocolo' }] }
  ],
  detalhe: {
    rota: (l) => `/sesmt/servicos/${l.id}`, titulo: (l) => l.nome,
    sub: {
      filiais_atendidas: { titulo: 'Filiais atendidas', colunas: ['filial', 'uf', 'inicio', 'fim'], acoes: [
        { rotulo: 'Encerrar', perigo: true, quem: P.MATRIZ, mostrar: (f) => !f.fim && f.filial_id !== f._pai.filial_sede_id, rota: (f) => `/sesmt-servico-filiais/${f.id}/encerrar`,
          campos: [{ nome: 'fim', rotulo: 'Até', tipo: 'data', obrigatorio: true, padrao: hoje }] }
      ] },
      profissionais: { titulo: 'Profissionais', colunas: ['nome', 'funcao', 'horas_semanais', 'registro_numero', 'coordenador', 'inicio', 'fim'], acoes: [
        { rotulo: 'Editar', quem: P.MATRIZ, mostrar: (p) => !p.fim, metodo: 'PUT', rota: (p) => `/sesmt-profissionais/${p.id}`, inicial: (p) => p,
          campos: [{ nome: 'cpf', rotulo: 'CPF' }, { nome: 'registro_numero', rotulo: 'Registro' }, { nome: 'horas_semanais', rotulo: 'Horas semanais', tipo: 'numero' }, { nome: 'coordenador', rotulo: 'Coordenador', tipo: 'checkbox' }] },
        { rotulo: 'Saída', perigo: true, quem: P.MATRIZ, mostrar: (p) => !p.fim, rota: (p) => `/sesmt-profissionais/${p.id}/saida`,
          campos: [{ nome: 'fim', rotulo: 'Saiu em', tipo: 'data', obrigatorio: true, padrao: hoje }, motivo] }
      ] }
    }
  }
};

export const dimensionamentoSesmt = {
  titulo: 'Dimensionamento (Anexo II)',
  lista: { rota: '/sesmt/dimensionamento', porFilial: false },
  colunas: [
    { titulo: 'UF', campo: 'uf' }, { titulo: 'Modalidade exigida', campo: 'modalidade_exigida', tipo: 'opcao', opcoes: 'sesmt.modalidades' },
    { titulo: 'Trabalhadores somados', campo: 'trabalhadores_somados' },
    { titulo: 'Filiais', valor: (l) => (l.filiais || []).map((f) => `${f.filial || f.nome} (grau ${f.grau_risco ?? '?'}, ${f.empregados ?? f.trabalhadores ?? 0})`).join('; ') }
  ]
};

// ---------- eSocial ----------
const EPI_COMPL = { medProtecao: 'Tentou medidas de proteção coletiva antes do EPI', condFuncto: 'Observadas as condições de funcionamento do EPI', usoInint: 'Uso ininterrupto', przValid: 'Prazo de validade do CA observado', periodicTroca: 'Periodicidade de troca observada', higienizacao: 'Higienização observada' };
export const obrigacoesEsocial = {
  titulo: 'Obrigações',
  lista: { rota: '/esocial/pendencias', params: () => ({ todas: 'true' }), extrair: (d) => d.itens },
  vazio: 'Nada a enviar. Configure o eSocial da filial na aba Configuração para começar.',
  colunas: [
    { titulo: 'Evento', campo: 'tipo' }, { titulo: 'Funcionário', campo: 'funcionario' }, { titulo: 'Filial', campo: 'filial' },
    { titulo: 'Referência', campo: 'data_referencia', tipo: 'data' }, { titulo: 'Prazo', campo: 'vencimento', tipo: 'data' },
    situacao({ em_dia: 'verde', aguardando_retorno: 'amarelo', a_enviar: 'amarelo', envio_atrasado: 'vermelho', rejeitado: 'vermelho', dados_incompletos: 'vermelho' }),
    { titulo: 'Detalhe', campo: 'detalhe' }
  ],
  acoes: [{
    rotulo: 'Gerar XML', quem: [...P.OPERACAO, 'saude'], mostrar: (l) => ['a_enviar', 'envio_atrasado', 'rejeitado'].includes(l.situacao), rota: () => '/esocial/eventos',
    titulo: (l) => `${l.tipo} — ${l.funcionario}`,
    explicacao: 'O XML é gerado e guardado. Envie pelo programa do eSocial e registre o retorno na aba Eventos.',
    campos: (l) => [
      ...(l.tipo === 'S-2210' ? [{ nome: 'tipo_cat', rotulo: 'Tipo de CAT', tipo: 'select', opcoes: 'ocorrencias.tipos_cat', padrao: 'inicial' },
        { nome: 'cat_origem_recibo', rotulo: 'Recibo da CAT inicial', mostrar: (v) => v.tipo_cat && v.tipo_cat !== 'inicial' }] : []),
      ...(l.tipo === 'S-2240' ? [
        { nome: 'epis', rotulo: 'CAs dos EPIs usados', tipo: 'tags', dica: '31469, 28011' },
        { nome: 'secao_epi', rotulo: 'Requisitos da NR-6 (se houver EPI no LTCAT)', tipo: 'secao' },
        ...Object.entries(EPI_COMPL).map(([k, r]) => ({ nome: `epi_${k}`, rotulo: r, tipo: 'checkbox', padrao: true }))
      ] : [])
    ],
    transformar: (c, v, l) => {
      const corpo = { tipo: l.tipo, origem_id: l.origem_id };
      const epi = {};
      for (const [k, val] of Object.entries(c)) if (k.startsWith('epi_')) epi[k.slice(4)] = val; else corpo[k] = val;
      if (l.tipo === 'S-2240') corpo.epi_compl = epi;
      if (l.evento_id && l.situacao !== 'rejeitado') corpo.retificar_evento_id = l.evento_id;
      return corpo;
    }
  }]
};

export const eventosEsocial = {
  titulo: 'Eventos',
  lista: { rota: '/esocial/eventos' },
  colunas: [
    { titulo: 'Evento', campo: 'tipo' }, { titulo: 'Funcionário', campo: 'funcionario' }, { titulo: 'ID', campo: 'id_evento' },
    { titulo: 'Referência', campo: 'data_referencia', tipo: 'data' }, { titulo: 'Prazo', campo: 'prazo', tipo: 'data' },
    { titulo: 'Retorno', valor: (l, c) => (l.retorno ? (c.opcoes && c.opcoes.esocial.retornos[l.retorno]) || l.retorno : 'Não enviado'),
      cor: (l) => ({ aceito: 'verde', enviado: 'amarelo', rejeitado: 'vermelho' })[l.retorno] || 'cinza' },
    { titulo: 'Recibo', campo: 'recibo' }
  ],
  acoes: [
    baixar('XML', (l) => `/esocial/eventos/${l.id}/xml`),
    { rotulo: 'Registrar retorno', quem: [...P.OPERACAO, 'saude'], mostrar: (l) => l.retorno !== 'aceito', rota: (l) => `/esocial/eventos/${l.id}/retorno`,
      campos: [
        { nome: 'situacao', rotulo: 'Retorno', tipo: 'select', opcoes: 'esocial.retornos', obrigatorio: true },
        { nome: 'recibo', rotulo: 'Nº do recibo', mostrar: (v) => v.situacao === 'aceito', obrigatorio: true },
        { nome: 'mensagem', rotulo: 'Mensagem do eSocial', tipo: 'textarea', mostrar: (v) => v.situacao === 'rejeitado', obrigatorio: true }
      ] }
  ],
  detalhe: { rota: (l) => `/esocial/eventos/${l.id}`, titulo: (l) => `${l.tipo} ${l.id_evento}` }
};

export const configEsocial = {
  titulo: 'Configuração por filial',
  lista: { rota: '/filiais', porFilial: false },
  colunas: [{ titulo: 'Filial', campo: 'nome' }, { titulo: 'CNPJ', campo: 'cnpj' }],
  acoes: [{
    rotulo: 'Configurar', quem: P.GESTAO, metodo: 'PUT', rota: (l) => `/esocial/config/${l.id}`, carregar: (l) => `/esocial/config/${l.id}`, largo: true,
    titulo: (l) => `eSocial — ${l.nome}`,
    campos: [
      { nome: 'inicio_obrigatoriedade', rotulo: 'Início da obrigatoriedade', tipo: 'data', obrigatorio: true },
      { nome: 'tp_amb', rotulo: 'Ambiente', tipo: 'select', opcoes: { 1: 'Produção', 2: 'Produção restrita (testes)' }, numerico: true, obrigatorio: true, padrao: '2' },
      { nome: 's1', rotulo: 'Médico responsável pelo PCMSO (S-2220)', tipo: 'secao' },
      { nome: 'resp_monit_nome', rotulo: 'Nome' }, { nome: 'resp_monit_cpf', rotulo: 'CPF' },
      { nome: 'resp_monit_crm', rotulo: 'CRM' }, { nome: 'resp_monit_uf', rotulo: 'UF do CRM', tipo: 'select', opcoes: 'ufs' },
      { nome: 's2', rotulo: 'Responsável pelos registros ambientais (S-2240)', tipo: 'secao' },
      { nome: 'resp_reg_nome', rotulo: 'Nome' }, { nome: 'resp_reg_cpf', rotulo: 'CPF' },
      { nome: 'resp_reg_ide_oc', rotulo: 'Órgão de classe', tipo: 'select', opcoes: { 1: 'CRM', 4: 'CREA', 9: 'Outros' } },
      { nome: 'resp_reg_dsc_oc', rotulo: 'Descrição do órgão (se outros)' },
      { nome: 'resp_reg_nr_oc', rotulo: 'Nº de inscrição' }, { nome: 'resp_reg_uf', rotulo: 'UF', tipo: 'select', opcoes: 'ufs' }
    ],
    inicial: (l, d) => (d ? { ...d, tp_amb: d.tp_amb ? String(d.tp_amb) : '2', resp_reg_ide_oc: d.resp_reg_ide_oc ? String(d.resp_reg_ide_oc) : '' } : {})
  }]
};

// ---------- DDS ----------
export const dds = {
  titulo: 'DDS',
  lista: { rota: '/dds', paginada: true },
  colunas: [
    { titulo: 'Nº', campo: 'numero' }, { titulo: 'Data', campo: 'data', tipo: 'data' }, { titulo: 'Tema', campo: 'tema' },
    { titulo: 'Setor', campo: 'setor' }, { titulo: 'Condutor', campo: 'condutor' }, { titulo: 'Presentes', campo: 'presentes' },
    { titulo: 'Situação', campo: 'status', cor: (l) => ({ encerrado: 'verde', aberto: 'amarelo', cancelado: 'cinza' })[l.status] || 'amarelo' }
  ],
  extras: [{ rotulo: 'Presença por QR', link: () => '/dds.html' }],
  novo: {
    rotulo: 'Novo DDS', quem: P.OPERACAO,
    campos: [
      filial,
      { nome: 'data', rotulo: 'Data', tipo: 'data', padrao: hoje },
      { nome: 'tema_id', rotulo: 'Tema do catálogo', tipo: 'select', fonte: 'temas_dds' },
      { nome: 'tema', rotulo: 'Ou tema livre', obrigatorio: true, mostrar: (v) => !v.tema_id },
      { nome: 'setor_id', rotulo: 'Setor', tipo: 'select', fonte: 'setores' },
      { nome: 'local', rotulo: 'Local' },
      { nome: 'condutor_nome', rotulo: 'Condutor', ajuda: 'Vazio = você' },
      { nome: 'duracao_min', rotulo: 'Duração (min)', tipo: 'numero' }
    ]
  },
  acoes: [
    baixar('PDF', (l) => `/dds/${l.id}/pdf`),
    { rotulo: 'Presença manual', quem: P.GESTAO, mostrar: (l) => l.status === 'aberto', rota: (l) => `/dds/${l.id}/presencas/manual`,
      campos: [{ nome: 'funcionario_id', rotulo: 'Funcionário', tipo: 'select', fonte: 'funcionarios', obrigatorio: true }, { nome: 'observacao', rotulo: 'Justificativa', tipo: 'textarea', obrigatorio: true }] },
    { rotulo: 'Encerrar', quem: P.OPERACAO, mostrar: (l) => l.status === 'aberto', rota: (l) => `/dds/${l.id}/encerrar`,
      campos: [{ nome: 'resumo', rotulo: 'Resumo do que foi falado', tipo: 'textarea', obrigatorio: true }, { nome: 'duracao_min', rotulo: 'Duração (min)', tipo: 'numero' }] },
    { rotulo: 'Cancelar', perigo: true, quem: P.GESTAO, mostrar: (l) => l.status === 'aberto', rota: (l) => `/dds/${l.id}/cancelar`, campos: [motivo] }
  ],
  detalhe: { rota: (l) => `/dds/${l.id}`, titulo: (l) => `DDS ${l.numero}`, sub: { presencas: { titulo: 'Presenças', acoes: [anular((p) => `/dds-presencas/${p.id}/anular`)] } } }
};

export const temasDds = {
  titulo: 'Temas',
  lista: { rota: '/dds/temas', porFilial: false },
  colunas: [{ titulo: 'Tema', campo: 'titulo' }, { titulo: 'NR', campo: 'nr_referencia' }, { titulo: 'Situação', valor: (l) => (l.ativo === false ? 'Inativo' : 'Ativo'), cor: (l) => (l.ativo === false ? 'cinza' : 'verde') }],
  novo: { rotulo: 'Novo tema', quem: P.OPERACAO, campos: [{ nome: 'titulo', rotulo: 'Título', obrigatorio: true }, { nome: 'nr_referencia', rotulo: 'NR' }, { nome: 'conteudo', rotulo: 'Roteiro', tipo: 'textarea', linhas: 6 }] },
  editar: { quem: P.OPERACAO, nome: (l) => l.titulo, campos: [{ nome: 'titulo', rotulo: 'Título', obrigatorio: true }, { nome: 'nr_referencia', rotulo: 'NR' }, { nome: 'conteudo', rotulo: 'Roteiro', tipo: 'textarea', linhas: 6 }, { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' }] }
};

export const metasDds = {
  titulo: 'Metas',
  lista: { rota: '/dds/metas' },
  colunas: [{ titulo: 'Filial', campo: 'filial' }, { titulo: 'Setor', valor: (l) => l.setor || 'Todos' }, { titulo: 'Frequência', campo: 'frequencia', tipo: 'opcao', opcoes: 'dds.frequencias' },
    { titulo: 'Situação', valor: (l) => (l.ativa === false ? 'Inativa' : 'Ativa'), cor: (l) => (l.ativa === false ? 'cinza' : 'verde') }],
  novo: {
    rotulo: 'Definir meta', quem: P.GESTAO, metodo: 'PUT', rota: () => '/dds/metas',
    campos: [filial, { nome: 'setor_id', rotulo: 'Setor (vazio = filial toda)', tipo: 'select', fonte: 'setores' },
      { nome: 'frequencia', rotulo: 'Frequência', tipo: 'select', opcoes: 'dds.frequencias', obrigatorio: true }, { nome: 'ativa', rotulo: 'Ativa', tipo: 'checkbox', padrao: true }]
  }
};

export const pendenciasDds = {
  titulo: 'Pendências',
  lista: { rota: '/dds/pendencias', params: () => ({ todas: 'true' }), extrair: (d) => d.itens },
  vazio: 'Defina as metas de DDS para acompanhar aqui.',
  colunas: [{ titulo: 'Filial', campo: 'filial' }, { titulo: 'Setor', valor: (l) => l.setor || 'Todos' }, { titulo: 'Último DDS', campo: 'ultimo', tipo: 'data' },
    situacao({ em_dia: 'verde', atrasado: 'amarelo', sem_dds: 'vermelho' })]
};

export const indicadoresDds = {
  titulo: 'Participação',
  lista: { rota: '/dds/indicadores' },
  colunas: [{ titulo: 'Filial', campo: 'filial' }, { titulo: 'Mês', campo: 'mes' }, { titulo: 'DDS', campo: 'dds' }, { titulo: 'Presenças', campo: 'presencas' },
    { titulo: 'Minutos', campo: 'minutos' }, { titulo: 'Participação', valor: (l) => (l.participacao === null || l.participacao === undefined ? null : `${l.participacao}%`) }]
};
