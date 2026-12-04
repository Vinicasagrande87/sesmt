// SESMT (NR-4): os serviços da organização (individual, regionalizado, estadual ou compartilhado), as filiais que
// cada um atende, os profissionais com registro e carga horária e o registro no sistema do gov.br (4.6).
// Também: porte da filial (ME/EPP contam pela metade, 4.5.3.1) e, no contrato de terceirizada, se o trabalho é
// eventual ou se os trabalhadores já são atendidos pelo SESMT da contratada (4.5.2).
exports.up = async function(knex) {
  await knex.schema.alterTable('filiais', (table) => {
    table.string('porte', 6);                                  // me, epp, demais (vazio = demais)
  });
  await knex.schema.alterTable('terceiro_contratos', (table) => {
    table.boolean('trabalho_eventual').notNullable().defaultTo(false);       // 4.5.2.1: não entra no dimensionamento
    table.boolean('atendido_sesmt_contratada').notNullable().defaultTo(false); // 4.5.2.2: idem
  });

  await knex.schema.createTable('sesmt_servicos', (table) => {
    table.increments('id').primary();
    table.string('nome', 120).notNullable();
    table.string('modalidade', 15).notNullable();              // individual, regionalizado, estadual, compartilhado
    table.string('uf', 2).notNullable();
    table.integer('filial_sede_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.date('inicio').notNullable();
    table.date('fim');
    table.date('registro_gov_em');                             // última atualização do registro no gov.br (4.6.1)
    table.string('registro_protocolo', 60);
    table.text('observacao');
    table.integer('criado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
  });

  // Filiais atendidas por cada serviço, com período (a sede também entra aqui)
  await knex.schema.createTable('sesmt_servico_filiais', (table) => {
    table.increments('id').primary();
    table.integer('servico_id').unsigned().notNullable().references('id').inTable('sesmt_servicos').onDelete('RESTRICT');
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.date('inicio').notNullable();
    table.date('fim');
    table.integer('registrado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['servico_id']);
    table.index(['filial_id']);
  });

  await knex.schema.createTable('sesmt_profissionais', (table) => {
    table.increments('id').primary();
    table.integer('servico_id').unsigned().notNullable().references('id').inTable('sesmt_servicos').onDelete('RESTRICT');
    table.integer('funcionario_id').unsigned().references('id').inTable('funcionarios').onDelete('RESTRICT'); // se for empregado cadastrado
    table.string('nome', 200).notNullable();
    table.string('cpf', 11);
    table.string('funcao', 25).notNullable();                  // tecnico_seguranca, engenheiro_seguranca, aux_tec_enfermagem, enfermeiro, medico
    table.string('registro_numero', 40);                       // registro profissional (MTE, CREA, COREN, CRM...)
    table.integer('horas_semanais').notNullable();
    table.boolean('coordenador').notNullable().defaultTo(false); // 4.3.4
    table.date('inicio').notNullable();
    table.date('fim');
    table.text('motivo_saida');
    table.integer('registrado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
    table.index(['servico_id']);
  });
};

exports.down = async function(knex) {
  await knex.schema.dropTableIfExists('sesmt_profissionais');
  await knex.schema.dropTableIfExists('sesmt_servico_filiais');
  await knex.schema.dropTableIfExists('sesmt_servicos');
  await knex.schema.alterTable('terceiro_contratos', (table) => {
    table.dropColumn('trabalho_eventual');
    table.dropColumn('atendido_sesmt_contratada');
  });
  await knex.schema.alterTable('filiais', (table) => table.dropColumn('porte'));
};
