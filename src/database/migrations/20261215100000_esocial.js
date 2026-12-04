// eSocial SST: configuração por filial (ambiente, início da obrigatoriedade, responsáveis), eventos gerados
// (S-2210 CAT, S-2220 monitoramento da saúde, S-2240 condições ambientais) com o XML e a impressão digital,
// e os retornos informados (enviado, aceito com recibo, rejeitado). Eventos e retornos só aceitam inclusão.
const SOMENTE_INCLUSAO = ['esocial_eventos', 'esocial_retornos'];

exports.up = async function(knex) {
  await knex.schema.createTable('esocial_config', (table) => {
    table.increments('id').primary();
    table.integer('filial_id').unsigned().notNullable().unique().references('id').inTable('filiais').onDelete('RESTRICT');
    table.integer('tp_amb').notNullable().defaultTo(2);        // 1 produção, 2 produção restrita (testes)
    table.date('inicio_obrigatoriedade').notNullable();        // eventos de SST antes desta data não são cobrados
    table.string('resp_monit_nome', 160);                      // S-2220: médico responsável pelo PCMSO
    table.string('resp_monit_cpf', 11);
    table.string('resp_monit_crm', 10);
    table.string('resp_monit_uf', 2);
    table.string('resp_reg_nome', 160);                        // S-2240: responsável pelos registros ambientais
    table.string('resp_reg_cpf', 11);
    table.integer('resp_reg_ide_oc');                          // 1 CRM, 4 CREA, 9 outro
    table.string('resp_reg_dsc_oc', 20);
    table.string('resp_reg_nr_oc', 14);
    table.string('resp_reg_uf', 2);
    table.integer('atualizado_por').unsigned().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamps(true, true);
  });

  await knex.schema.createTable('esocial_eventos', (table) => {
    table.increments('id').primary();
    table.integer('filial_id').unsigned().notNullable().references('id').inTable('filiais').onDelete('RESTRICT');
    table.string('tipo', 6).notNullable();                     // S-2210, S-2220, S-2240
    table.string('origem_tipo', 12).notNullable();             // vitima, aso, exposicao
    table.integer('origem_id').notNullable();                  // vítima da ocorrência, ASO ou funcionário
    table.integer('funcionario_id').unsigned().notNullable().references('id').inTable('funcionarios').onDelete('RESTRICT');
    table.string('id_evento', 36).notNullable().unique();      // atributo Id do evento
    table.integer('ind_retif').notNullable();                  // 1 original, 2 retificação
    table.integer('retifica_id').unsigned().references('id').inTable('esocial_eventos').onDelete('RESTRICT');
    table.date('data_referencia').notNullable();               // acidente, ASO ou início da condição
    table.date('prazo').notNullable();
    table.string('chave_condicao', 64);                        // S-2240: impressão digital da condição informada
    table.text('xml').notNullable();
    table.string('hash_xml', 64).notNullable();
    table.integer('gerado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['tipo', 'origem_id']);
    table.index(['funcionario_id']);
  });

  await knex.schema.createTable('esocial_retornos', (table) => {
    table.increments('id').primary();
    table.integer('evento_id').unsigned().notNullable().references('id').inTable('esocial_eventos').onDelete('RESTRICT');
    table.string('situacao', 10).notNullable();                // enviado, aceito, rejeitado
    table.string('recibo', 40);
    table.text('mensagem');
    table.integer('registrado_por').unsigned().notNullable().references('id').inTable('usuarios').onDelete('RESTRICT');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['evento_id']);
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
  await knex.schema.dropTableIfExists('esocial_retornos');
  await knex.schema.dropTableIfExists('esocial_eventos');
  await knex.schema.dropTableIfExists('esocial_config');
};
