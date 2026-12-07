// Foto e favoritos do usuário (usuarios.foto_id, usuarios.favoritos) e campanhas e divulgações mostradas na página inicial (ex.: SIPAT, vacinação, campanha de EPI).
// filial_id nulo = todas as filiais (só admin publica assim). Aparece de "inicio" até "fim" (fim nulo = sem prazo).
exports.up = async function (knex) {
  await knex.schema.createTable('campanhas', (table) => {
    table.increments('id').primary();
    table.string('titulo', 150).notNullable();
    table.text('texto');
    table.string('link', 500);
    table.uuid('imagem_id').references('id').inTable('arquivos').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().references('id').inTable('filiais').onDelete('RESTRICT');
    table.date('inicio').notNullable();
    table.date('fim');
    table.boolean('ativa').notNullable().defaultTo(true);
    table.integer('criado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.index(['ativa', 'inicio']);
  });
  await knex.raw('alter table campanhas add constraint campanhas_periodo check (fim is null or fim >= inicio)');

  // Foto do usuário, mostrada no alto da tela
  await knex.schema.alterTable('usuarios', (table) => {
    table.uuid('foto_id').references('id').inTable('arquivos').onDelete('SET NULL');
    table.jsonb('favoritos').notNullable().defaultTo(JSON.stringify(['epi'])); // atalhos da barra lateral (chaves dos módulos)
  });

  // Mesma proteção da migration anterior, para bancos com API automática (Supabase)
  const { rows } = await knex.raw("select count(*)::int as n from pg_roles where rolname in ('anon', 'authenticated')");
  if (rows[0].n === 2) {
    await knex.raw('alter table campanhas enable row level security');
    await knex.raw('revoke all on campanhas from anon, authenticated');
  }
};

exports.down = async function (knex) {
  await knex.schema.alterTable('usuarios', (table) => { table.dropColumn('foto_id'); table.dropColumn('favoritos'); });
  await knex.schema.dropTableIfExists('campanhas');
};
