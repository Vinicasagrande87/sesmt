// Laudos técnicos por filial: LTCAT (aposentadoria especial), insalubridade (NR-15) e periculosidade (NR-16).
// O PDF assinado é a fonte; as conclusões por setor + função alimentam os adicionais e o S-2240.
// Laudo, conclusões e anulações só aceitam inclusão: corrige-se anulando e lançando outro.
const SOMENTE_INCLUSAO = ['laudos', 'laudo_conclusoes', 'laudo_anulacoes'];

exports.up = async function(knex) {
  await knex.schema.createTable('laudos', (table) => {
    table.increments('id').primary();
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.string('tipo', 15).notNullable();                    // ltcat, insalubridade, periculosidade
    table.date('data_emissao').notNullable();
    table.date('revisar_ate');                                 // revisão prevista (opcional)
    table.string('responsavel_nome', 160).notNullable();
    table.string('responsavel_registro', 60).notNullable();    // CREA ou CRM
    table.string('art_numero', 60);                            // ART / RRT
    table.uuid('arquivo_id').notNullable().references('id').inTable('arquivos').onDelete('RESTRICT');
    table.text('observacao');
    table.integer('registrado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['filial_id', 'tipo', 'data_emissao']);
  });

  // Uma linha por agente avaliado em cada setor + função (ou "sem exposição")
  await knex.schema.createTable('laudo_conclusoes', (table) => {
    table.increments('id').primary();
    table.integer('laudo_id').unsigned().notNullable().references('id').inTable('laudos').onDelete('RESTRICT');
    table.integer('setor_id').unsigned().notNullable().references('id').inTable('setores').onDelete('RESTRICT');
    table.integer('funcao_id').unsigned().notNullable().references('id').inTable('funcoes').onDelete('RESTRICT');
    table.boolean('sem_exposicao').notNullable().defaultTo(false);
    table.string('agente', 200);                               // ex.: Ruído contínuo 88 dB(A)
    table.string('codigo_agente', 12);                         // tabela 24 do eSocial (ex.: 02.01.001)
    table.integer('nr15_anexo');                               // 1 a 14
    table.string('insalubridade', 7);                          // minimo, medio, maximo
    table.string('periculosidade', 25);                        // anexo da NR-16
    table.integer('aposentadoria_especial');                   // 15, 20 ou 25 anos
    table.boolean('epi_eficaz');
    table.text('observacao');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['laudo_id']);
    table.index(['setor_id', 'funcao_id']);
  });

  await knex.schema.createTable('laudo_anulacoes', (table) => {
    table.increments('id').primary();
    table.integer('laudo_id').unsigned().notNullable().unique().references('id').inTable('laudos').onDelete('RESTRICT');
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
  await knex.schema.dropTableIfExists('laudo_anulacoes');
  await knex.schema.dropTableIfExists('laudo_conclusoes');
  await knex.schema.dropTableIfExists('laudos');
};
