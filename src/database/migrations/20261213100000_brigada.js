// Brigada de incêndio por prédio: quantidade mínima (do projeto/PPCI), treinamento exigido do catálogo,
// periodicidade dos simulados, membros com função e período, e simulados (registro com ata).
// Simulados e anulações só aceitam inclusão.
const SOMENTE_INCLUSAO = ['brigada_simulados', 'brigada_simulado_anulacoes'];

exports.up = async function(knex) {
  await knex.schema.createTable('brigadas', (table) => {
    table.increments('id').primary();
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.integer('predio_id').unsigned().notNullable().unique().references('id').inTable('predios').onDelete('RESTRICT');
    table.integer('minimo_brigadistas').notNullable();         // do projeto aprovado / cálculo da norma técnica
    table.integer('treinamento_id').unsigned().notNullable().references('id').inTable('treinamentos').onDelete('RESTRICT');
    table.integer('simulado_meses').notNullable().defaultTo(12);
    table.date('inicio').notNullable();                        // o primeiro simulado vence em inicio + simulado_meses
    table.uuid('plano_emergencia_arquivo_id').references('id').inTable('arquivos').onDelete('RESTRICT');
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
  });

  await knex.schema.createTable('brigada_membros', (table) => {
    table.increments('id').primary();
    table.integer('brigada_id').unsigned().notNullable().references('id').inTable('brigadas').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.integer('funcionario_id').unsigned().notNullable().references('id').inTable('funcionarios').onDelete('RESTRICT');
    table.string('funcao', 15).notNullable();                  // brigadista, lider, chefe, coordenador
    table.date('inicio').notNullable();
    table.date('fim');
    table.string('motivo_saida', 300);
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.index(['brigada_id']);
  });
  await knex.raw('create unique index brigada_membros_um_ativo on brigada_membros (brigada_id, funcionario_id) where fim is null');

  await knex.schema.createTable('brigada_simulados', (table) => {
    table.increments('id').primary();
    table.integer('brigada_id').unsigned().notNullable().references('id').inTable('brigadas').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.date('data').notNullable();
    table.string('tipo', 10).notNullable();                    // parcial, completo
    table.string('cenario', 300).notNullable();
    table.jsonb('participantes').notNullable();                // ids dos membros da brigada que participaram
    table.integer('populacao_envolvida');
    table.integer('tempo_abandono_seg');
    table.text('pontos_melhoria');
    table.uuid('arquivo_id').references('id').inTable('arquivos').onDelete('RESTRICT'); // ata / relatório
    table.integer('registrado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['brigada_id', 'data']);
  });

  await knex.schema.createTable('brigada_simulado_anulacoes', (table) => {
    table.increments('id').primary();
    table.integer('simulado_id').unsigned().notNullable().unique().references('id').inTable('brigada_simulados').onDelete('RESTRICT');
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
  await knex.schema.dropTableIfExists('brigada_simulado_anulacoes');
  await knex.schema.dropTableIfExists('brigada_simulados');
  await knex.schema.dropTableIfExists('brigada_membros');
  await knex.schema.dropTableIfExists('brigadas');
};
