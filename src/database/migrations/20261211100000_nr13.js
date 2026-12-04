// NR-13 (Portaria MTP 1.846/2022): caldeiras, vasos de pressão, tubulações e tanques metálicos por filial,
// categoria calculada, operadores, inspeções de segurança (inicial, periódica, extraordinária, teste de válvulas)
// com relatório do PLH e próximos prazos. Inspeções e anulações só aceitam inclusão (registro de segurança).
const SOMENTE_INCLUSAO = ['nr13_inspecoes', 'nr13_inspecao_anulacoes'];

exports.up = async function(knex) {
  await knex.schema.alterTable('filiais', (table) => {
    table.boolean('possui_spie').notNullable().defaultTo(false); // Serviço Próprio de Inspeção de Equipamentos (Anexo II)
  });

  await knex.schema.createTable('nr13_equipamentos', (table) => {
    table.increments('id').primary();
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.integer('predio_id').unsigned().references('id').inTable('predios').onDelete('RESTRICT');
    table.string('tipo', 15).notNullable();                    // caldeira, vaso_pressao, tubulacao, tanque
    table.string('identificacao', 60).notNullable();           // TAG / número de identificação
    table.string('descricao', 200);
    table.string('fabricante', 120);
    table.string('numero_serie', 60);
    table.integer('ano_fabricacao');
    table.date('data_instalacao');
    table.decimal('pmta_kpa', 12, 2);                          // pressão máxima de trabalho admissível
    table.decimal('pressao_operacao_kpa', 12, 2);              // caldeira: define a categoria (13.4.1.1)
    table.string('classe_fluido', 1);                          // vaso: A, B, C ou D (13.5.1.1.1)
    table.decimal('volume_m3', 12, 4);                         // vaso: com a pressão, o grupo de potencial de risco
    table.string('categoria', 3);                              // calculada: A/B (caldeira), I a V (vaso)
    table.boolean('recuperacao_alcalis').notNullable().defaultTo(false);
    table.boolean('possui_sgc').notNullable().defaultTo(false); // caldeira B com sistema de gerenciamento de combustão (Anexo IV)
    table.boolean('possui_sis').notNullable().defaultTo(false); // caldeira A com sistema instrumentado de segurança (Anexo IV)
    table.boolean('producao_seriada_ocp').notNullable().defaultTo(false); // vaso IV/V certificado: dispensa a inspeção inicial
    table.jsonb('ligada_a').notNullable().defaultTo('[]');     // tubulação: ids dos vasos/caldeiras interligados
    table.integer('prazo_meses');                              // tanque (programa de inspeção) ou tubulação sem vínculo
    table.jsonb('operadores').notNullable().defaultTo('[]');   // ids dos funcionários que operam
    table.uuid('prontuario_arquivo_id').references('id').inTable('arquivos').onDelete('RESTRICT');
    table.boolean('ativo').notNullable().defaultTo(true);
    table.date('inativo_desde');
    table.boolean('requer_extraordinaria').notNullable().defaultTo(false); // reativado depois de muito tempo parado
    table.integer('criado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.unique(['filial_id', 'identificacao']);
  });

  await knex.schema.createTable('nr13_inspecoes', (table) => {
    table.increments('id').primary();
    table.integer('equipamento_id').unsigned().notNullable().references('id').inTable('nr13_equipamentos').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.string('tipo', 15).notNullable();                    // inicial, periodica, extraordinaria, teste_valvulas
    table.date('data_inspecao').notNullable();
    table.boolean('exame_externo').notNullable().defaultTo(false);
    table.boolean('exame_interno').notNullable().defaultTo(false);
    table.boolean('teste_hidrostatico').notNullable().defaultTo(false);
    table.boolean('teste_valvulas').notNullable().defaultTo(false);
    table.boolean('avaliacao_integridade').notNullable().defaultTo(false); // vida remanescente (caldeira com 25 anos, 13.4.4.6)
    table.string('resultado', 20).notNullable();               // apto, apto_com_restricoes, inapto
    table.date('proxima_externa');                             // como ficou: o menor entre o prazo da NR e o do PLH
    table.date('proxima_interna');
    table.string('plh_nome', 160).notNullable();               // profissional legalmente habilitado
    table.string('plh_registro', 60).notNullable();
    table.text('recomendacoes');
    table.uuid('arquivo_id').notNullable().references('id').inTable('arquivos').onDelete('RESTRICT');
    table.integer('registrado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['equipamento_id', 'data_inspecao']);
  });

  await knex.schema.createTable('nr13_inspecao_anulacoes', (table) => {
    table.increments('id').primary();
    table.integer('inspecao_id').unsigned().notNullable().unique().references('id').inTable('nr13_inspecoes').onDelete('RESTRICT');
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
  await knex.schema.dropTableIfExists('nr13_inspecao_anulacoes');
  await knex.schema.dropTableIfExists('nr13_inspecoes');
  await knex.schema.dropTableIfExists('nr13_equipamentos');
  await knex.schema.alterTable('filiais', (table) => table.dropColumn('possui_spie'));
};
