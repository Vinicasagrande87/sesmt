// Proteção para bancos que expõem o schema public por uma API automática (ex.: Supabase, com os
// papéis anon e authenticated). O sistema acessa o banco só pelo servidor, então:
// - liga o RLS em todas as tabelas, sem política nenhuma: pela API ninguém lê nem grava;
// - tira desses papéis qualquer permissão, inclusive nas tabelas criadas depois.
// O dono das tabelas (o usuário do servidor) não é afetado pelo RLS.
// Em Postgres comum (sem esses papéis), só fixa o search_path das funções de gatilho.

const FUNCOES = ['sesmt_somente_inclusao()', 'sesmt_auditoria_selagem()'];

exports.up = async function (knex) {
  for (const f of FUNCOES) await knex.raw(`alter function public.${f} set search_path = public, pg_temp`);

  const { rows } = await knex.raw("select count(*)::int as n from pg_roles where rolname in ('anon', 'authenticated')");
  if (rows[0].n < 2) return;

  await knex.raw(`
    do $$
    declare t record;
    begin
      for t in select tablename from pg_tables where schemaname = 'public' loop
        execute format('alter table public.%I enable row level security', t.tablename);
      end loop;
    end $$;
  `);
  for (const tipo of ['tables', 'sequences', 'functions']) {
    await knex.raw(`revoke all on all ${tipo} in schema public from anon, authenticated`);
    await knex.raw(`alter default privileges in schema public revoke all on ${tipo} from anon, authenticated`);
  }
};

// Só tira o search_path fixo; o RLS e as permissões ficam como estão (desfazer abriria a API).
exports.down = async function (knex) {
  for (const f of FUNCOES) await knex.raw(`alter function public.${f} reset search_path`);
};
