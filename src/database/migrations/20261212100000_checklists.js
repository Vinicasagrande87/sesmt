// Inspeções configuráveis (checklists): modelos com itens (globais da matriz ou da filial, versionados),
// rotinas (modelo + local + periodicidade + responsável) e inspeções feitas, com as respostas e a cópia do
// checklist daquela versão. Inspeções e anulações só aceitam inclusão (registro com código de verificação).
const SOMENTE_INCLUSAO = ['checklist_inspecoes', 'checklist_inspecao_anulacoes'];

exports.up = async function(knex) {
  await knex.schema.createTable('checklist_modelos', (table) => {
    table.increments('id').primary();
    table.integer('filial_id').unsigned().references('id').inTable('filiais').onDelete('RESTRICT'); // nulo = modelo global (matriz)
    table.string('nome', 120).notNullable();
    table.text('descricao');
    table.integer('periodicidade_dias');                       // sugestão para as rotinas
    table.integer('versao').notNullable().defaultTo(1);        // sobe a cada mudança nos itens
    table.jsonb('itens').notNullable();                        // [{ id, texto, critico, orientacao }]
    table.boolean('ativo').notNullable().defaultTo(true);
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
  });

  await knex.schema.createTable('checklist_rotinas', (table) => {
    table.increments('id').primary();
    table.integer('modelo_id').unsigned().notNullable().references('id').inTable('checklist_modelos').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.integer('setor_id').unsigned().references('id').inTable('setores').onDelete('RESTRICT');
    table.integer('predio_id').unsigned().references('id').inTable('predios').onDelete('RESTRICT');
    table.string('local_descricao', 200).notNullable();
    table.integer('periodicidade_dias').notNullable();
    table.integer('responsavel_id').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.date('inicio').notNullable();                        // a primeira inspeção vence em inicio + periodicidade
    table.boolean('ativo').notNullable().defaultTo(true);
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.index(['filial_id', 'ativo']);
  });

  await knex.schema.createTable('checklist_inspecoes', (table) => {
    table.increments('id').primary();
    table.integer('rotina_id').unsigned().references('id').inTable('checklist_rotinas').onDelete('RESTRICT'); // nulo = avulsa
    table.integer('modelo_id').unsigned().notNullable().references('id').inTable('checklist_modelos').onDelete('RESTRICT');
    table.integer('modelo_versao').notNullable();
    table.string('modelo_nome', 120).notNullable();
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.string('local_descricao', 200).notNullable();
    table.date('data').notNullable();
    table.timestamp('data_hora').notNullable().defaultTo(knex.fn.now());
    table.integer('inspetor_id').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.jsonb('itens').notNullable();                        // cópia do checklist com a resposta de cada item
    table.integer('nao_conformidades').notNullable();
    table.integer('criticas').notNullable();                   // não conformidades em itens críticos
    table.text('observacao');
    table.string('hash_conteudo', 64).notNullable();
    table.string('codigo_verificacao', 8).notNullable().unique();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['rotina_id', 'data']);
    table.index(['filial_id', 'data']);
  });

  await knex.schema.createTable('checklist_inspecao_anulacoes', (table) => {
    table.increments('id').primary();
    table.integer('inspecao_id').unsigned().notNullable().unique().references('id').inTable('checklist_inspecoes').onDelete('RESTRICT');
    table.text('motivo').notNullable();
    table.integer('usuario_id').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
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
  await knex.schema.dropTableIfExists('checklist_inspecao_anulacoes');
  await knex.schema.dropTableIfExists('checklist_inspecoes');
  await knex.schema.dropTableIfExists('checklist_rotinas');
  await knex.schema.dropTableIfExists('checklist_modelos');
};
