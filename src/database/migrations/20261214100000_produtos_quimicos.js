// Produtos químicos (NR-26, GHS / ABNT NBR 14725): catálogo do grupo com a classificação de perigo,
// FDS versionadas em PDF (só inclusão, correção por anulação) e onde cada produto é usado ou armazenado
// em cada filial, com um código para o QR do local abrir a FDS sem login.
const SOMENTE_INCLUSAO = ['produto_fds', 'produto_fds_anulacoes'];

exports.up = async function(knex) {
  await knex.schema.createTable('produtos_quimicos', (table) => {
    table.increments('id').primary();
    table.string('nome', 160).notNullable();                   // nome comercial
    table.string('fabricante', 160);
    table.string('finalidade', 200);
    table.string('estado_fisico', 10);                         // solido, liquido, gas, aerossol
    table.boolean('perigoso').notNullable().defaultTo(true);   // classificado como perigoso pelo GHS
    table.jsonb('pictogramas').notNullable().defaultTo('[]');  // GHS01 a GHS09
    table.string('palavra_advertencia', 10);                   // perigo, atencao
    table.jsonb('frases_h').notNullable().defaultTo('[]');     // H225, H314...
    table.jsonb('componentes').notNullable().defaultTo('[]');  // [{ nome, cas }]
    table.boolean('ativo').notNullable().defaultTo(true);
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.unique(['nome', 'fabricante']);
  });

  await knex.schema.createTable('produto_fds', (table) => {
    table.increments('id').primary();
    table.integer('produto_id').unsigned().notNullable().references('id').inTable('produtos_quimicos').onDelete('RESTRICT');
    table.string('revisao', 30);
    table.date('data_revisao').notNullable();
    table.uuid('arquivo_id').notNullable().references('id').inTable('arquivos').onDelete('RESTRICT');
    table.integer('registrado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['produto_id', 'data_revisao']);
  });

  await knex.schema.createTable('produto_fds_anulacoes', (table) => {
    table.increments('id').primary();
    table.integer('fds_id').unsigned().notNullable().unique().references('id').inTable('produto_fds').onDelete('RESTRICT');
    table.text('motivo').notNullable();
    table.integer('usuario_id').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('produto_locais', (table) => {
    table.increments('id').primary();
    table.integer('produto_id').unsigned().notNullable().references('id').inTable('produtos_quimicos').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.integer('setor_id').unsigned().references('id').inTable('setores').onDelete('RESTRICT');
    table.integer('predio_id').unsigned().references('id').inTable('predios').onDelete('RESTRICT');
    table.string('local_descricao', 200).notNullable();
    table.decimal('quantidade_maxima', 12, 3);
    table.string('unidade', 5);                                // L, mL, kg, g, un
    table.string('codigo_acesso', 8).notNullable().unique();   // QR do local: FDS sem login
    table.date('inicio').notNullable();
    table.date('fim');
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.index(['filial_id']);
  });

  for (const t of SOMENTE_INCLUSAO) {
    await knex.raw(`create trigger ${t}_somente_inclusao before update or delete on ${t} for each row execute function sesmt_somente_inclusao()`);
    await knex.raw(`create trigger ${t}_sem_truncate before truncate on ${t} for each statement execute function sesmt_somente_inclusao()`);
  }
};

exports.down = async function(knex) {
  for (const t of SOMENTE_INCLUSAO) {
    await knex.raw(`drop trigger if exists ${t}_somente_inclusao on ${t}`);
    await knex.raw(`drop trigger if exists ${t}_sem_truncate on ${t}`);
  }
  await knex.schema.dropTableIfExists('produto_locais');
  await knex.schema.dropTableIfExists('produto_fds_anulacoes');
  await knex.schema.dropTableIfExists('produto_fds');
  await knex.schema.dropTableIfExists('produtos_quimicos');
};
