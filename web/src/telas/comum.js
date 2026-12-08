// Peças reaproveitadas nas configurações das telas
export const P = {
  MATRIZ: ['admin'],
  GESTAO: ['admin', 'gestor'],
  OPERACAO: ['admin', 'gestor', 'tecnico'],
  CADASTRO: ['admin', 'gestor', 'tecnico', 'saude'],
  SAUDE: ['admin', 'saude']
};

export const filial = { nome: 'filial_id', rotulo: 'Filial', tipo: 'select', fonte: 'filiais', obrigatorio: true };
export const motivo = { nome: 'motivo', rotulo: 'Motivo', tipo: 'textarea', obrigatorio: true, linhas: 2 };
export const observacao = { nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', linhas: 2 };
export const arquivo = (obrigatorio = true, rotulo = 'Arquivo (PDF ou imagem)') => ({ nome: 'arquivo', rotulo, tipo: 'arquivo', obrigatorio });
export const hoje = () => new Date().toLocaleDateString('en-CA');

// Ações que se repetem
export const anular = (rota, quem = P.GESTAO) => ({
  rotulo: 'Anular', perigo: true, quem, mostrar: (l) => !l.anulado && !l.anulada && !l.anulacao, rota,
  explicacao: 'O registro não é apagado: fica marcado como anulado, com o motivo, e sai das contas.',
  campos: [motivo]
});
export const baixar = (rotulo, rota, mostrar) => ({ rotulo, baixar: rota, mostrar });
// "Abrir ação" no detalhe de um registro: cria a ação no plano de ação já ligada à origem (ocorrência, inspeção...)
export const abrirAcao = (origemTipo, mostrar) => ({
  rotulo: 'Abrir ação', soNoDetalhe: true, quem: P.OPERACAO, mostrar, rota: () => '/acoes',
  campos: [
    { nome: 'titulo', rotulo: 'Ação', obrigatorio: true }, { nome: 'prazo', rotulo: 'Prazo', tipo: 'data', obrigatorio: true },
    { nome: 'tipo_medida', rotulo: 'Tipo de medida', tipo: 'select', opcoes: 'acoes.tipos_medida', obrigatorio: true },
    { nome: 'prioridade', rotulo: 'Prioridade', tipo: 'select', opcoes: 'acoes.prioridades', padrao: 'media' },
    { nome: 'responsavel_id', rotulo: 'Responsável', tipo: 'select', fonte: 'usuarios' }, { nome: 'responsavel_nome', rotulo: 'Responsável (nome)' }
  ],
  transformar: (c, v, l) => ({ ...c, filial_id: l.filial_id, origem_tipo: origemTipo, origem_id: l.id })
});

// Colunas que se repetem
export const colAnulado = { titulo: 'Situação', valor: (l) => (l.anulado || l.anulada || l.anulacao ? 'Anulado' : 'Válido'), cor: (l) => (l.anulado || l.anulada || l.anulacao ? 'cinza' : 'verde') };
export const colAtivo = (campo = 'ativo') => ({ titulo: 'Situação', valor: (l) => (l[campo] === false ? 'Inativo' : 'Ativo'), cor: (l) => (l[campo] === false ? 'cinza' : 'verde') });

// Situação de vencimento por data (para listas que não trazem a situação pronta)
export function corVencimento(data, aviso = 30) {
  if (!data) return 'cinza';
  const dias = Math.round((new Date(`${String(data).slice(0, 10)}T00:00:00`) - new Date(`${hoje()}T00:00:00`)) / 86400000);
  if (dias < 0) return 'vermelho';
  if (dias <= aviso) return 'amarelo';
  return 'verde';
}
export const rotuloVencimento = (data, aviso = 30) => ({ vermelho: 'Vencido', amarelo: 'Vencendo', verde: 'Em dia', cinza: 'Sem data' })[corVencimento(data, aviso)];

// Checklist em forma de objeto { chave: true | false | null } a partir de linhas fixas
// (sem resposta: a chave fica de fora e o backend avisa o que falta)
export const checklistParaObjeto = (linhas) => Object.fromEntries((linhas || []).filter((l) => l.resposta !== undefined).map((l) => [l.chave, l.resposta]));
