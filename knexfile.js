require('dotenv').config();

// PostgreSQL em todos os ambientes (dev usa um banco online; testes usam um Postgres local temporário).
// DATABASE_URL: postgres://usuario:senha@host:5432/banco
// DB_SSL=false desliga o SSL (ex.: Postgres local). DB_SSL_REJECT_UNAUTHORIZED=false aceita
// certificado não verificado (só se o provedor exigir).
// DB_SSL_CA: certificado raiz do provedor (PEM; aceita "\n" escrito numa linha só), para conferir o
// certificado de quem não usa uma autoridade pública (ex.: pooler do Supabase) sem desligar a verificação.
function conexao() {
  const usarSsl = process.env.DB_SSL !== 'false';
  const ca = process.env.DB_SSL_CA ? process.env.DB_SSL_CA.replace(/\\n/g, '\n') : undefined;
  return {
    connectionString: process.env.DATABASE_URL,
    ssl: usarSsl ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false', ...(ca ? { ca } : {}) } : false
  };
}

const base = {
  client: 'pg',
  pool: { min: 0, max: Number(process.env.DB_POOL_MAX || 10) },
  migrations: {
    directory: './src/database/migrations',
    tableName: 'knex_migrations'
  },
  seeds: {
    directory: './src/database/seeds'
  }
};

module.exports = {
  development: { ...base, connection: conexao() },
  test: { ...base, connection: conexao() },
  production: { ...base, connection: conexao() }
};
