// Remove os módulos NR-13 e Permissões de trabalho, que não serão usados.
// Nada com histórico é apagado: antes de remover, confere se cada tabela está vazia (e se nenhuma filial marcou SPIE).
// Se houver qualquer registro, para com erro e não remove nada (a migration roda numa transação só).
// O down() recria as tabelas vazias, com a mesma estrutura de antes.

// Na ordem de remoção: primeiro quem aponta para as outras
const TABELAS = [
  'nr13_inspecao_anulacoes', 'nr13_inspecoes', 'nr13_equipamentos',
  'pt_exigencias', 'pt_medicoes', 'pt_assinaturas', 'pt_participantes', 'permissoes_trabalho'
];

exports.up = async function (knex) {
  const comRegistros = [];
  for (const t of TABELAS) {
    const { n } = await knex(t).count('* as n').first();
    if (Number(n) > 0) comRegistros.push(`${t} (${n})`);
  }
  // possui_spie só servia para os prazos da NR-13
  const { n: spie } = await knex('filiais').where('possui_spie', true).count('* as n').first();
  if (Number(spie) > 0) comRegistros.push(`filiais com possui_spie marcado (${spie})`);
  if (comRegistros.length) {
    throw new Error(`Remoção da NR-13 e das permissões de trabalho cancelada: há registros em ${comRegistros.join(', ')}. Nada foi apagado.`);
  }

  for (const t of TABELAS) await knex.schema.dropTable(t);
  await knex.schema.alterTable('filiais', (table) => table.dropColumn('possui_spie'));
};

exports.down = async function (knex) {
  // As migrations originais recriam tabelas, gatilhos de "só inclusão" e a coluna possui_spie
  await require('./20261205100000_permissoes_trabalho').up(knex);
  await require('./20261211100000_nr13').up(knex);

  // O que a migration das terceirizadas acrescentou: participante pode ser funcionário ou terceirizado
  await knex.schema.alterTable('pt_participantes', (table) => {
    table.integer('funcionario_id').unsigned().nullable().alter();
    table.integer('terceiro_trabalhador_id').unsigned().references('id').inTable('terceiro_trabalhadores').onDelete('RESTRICT');
    table.unique(['pt_id', 'terceiro_trabalhador_id']);
  });
  await knex.raw('alter table pt_participantes add constraint pt_participantes_um_participante check (num_nonnulls(funcionario_id, terceiro_trabalhador_id) = 1)');

  // Mesma proteção da API automática (Supabase) que as demais tabelas têm
  const { rows } = await knex.raw("select count(*)::int as n from pg_roles where rolname in ('anon', 'authenticated')");
  if (rows[0].n === 2) {
    for (const t of TABELAS) {
      await knex.raw(`alter table ${t} enable row level security`);
      await knex.raw(`revoke all on ${t} from anon, authenticated`);
    }
  }
};
