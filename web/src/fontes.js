// De onde vêm as opções dos campos de escolha ligados a cadastros.
// porFilial: a lista é da filial escolhida no formulário (ou a do topo).
const nomeMatricula = (x) => `${x.nome}${x.matricula ? ` (${x.matricula})` : ''}`;

export const FONTES = {
  filiais: { rota: '/filiais', rotulo: (x) => x.nome },
  predios: { rota: '/predios', porFilial: true, rotulo: (x) => x.nome },
  setores: { rota: '/setores', porFilial: true, rotulo: (x) => x.nome },
  funcoes: { rota: '/funcoes', rotulo: (x) => x.nome },
  funcionarios: { rota: '/funcionarios', porFilial: true, rotulo: nomeMatricula, filtro: (x) => x.status !== 'Desligado' },
  treinamentos: { rota: '/treinamentos', rotulo: (x) => `${x.nome_treinamento}${x.nr_referencia ? ` (${x.nr_referencia})` : ''}` },
  itens_epi: {
    rota: '/epis',
    expandir: (lista) => lista.flatMap((e) => (e.itens || []).filter((i) => i.ativo !== false).map((i) => ({ id: i.id, nome: `${e.nome}${i.tamanho ? ` — ${i.tamanho}` : ''}` }))),
    rotulo: (x) => x.nome
  },
  epis: { rota: '/epis', rotulo: (x) => x.nome },
  fornecedores: { rota: '/fornecedores', porFilial: true, rotulo: (x) => x.nome },
  lotes: { rota: '/estoque/lotes', porFilial: true, rotulo: (x) => `${x.epi}${x.tamanho ? ` ${x.tamanho}` : ''} — lote ${x.id} (saldo ${x.saldo})`, filtro: (x) => Number(x.saldo) > 0 },
  usuarios: { rota: '/usuarios', rotulo: (x) => x.nome, filtro: (x) => x.ativo !== false },
  empresas: { rota: '/terceiros/empresas', rotulo: (x) => x.razao_social },
  trabalhadores: { rota: '/terceiros/trabalhadores', dependeDe: 'empresa_id', rotulo: (x) => x.nome },
  contratos: { rota: '/terceiros/contratos', porFilial: true, rotulo: (x) => `${x.empresa} — ${x.objeto}` },
  modelos: { rota: '/inspecoes/modelos', rotulo: (x) => `${x.nome} (v${x.versao})`, filtro: (x) => x.ativo !== false },
  temas_dds: { rota: '/dds/temas', rotulo: (x) => x.titulo, filtro: (x) => x.ativo !== false },
  produtos: { rota: '/produtos-quimicos', rotulo: (x) => x.nome, filtro: (x) => x.ativo !== false },
  ppcis: { rota: '/ppcis', porFilial: true, rotulo: (x) => `${x.predio} — aprovado em ${x.data_aprovacao}`, filtro: (x) => !x.anulado }
};
