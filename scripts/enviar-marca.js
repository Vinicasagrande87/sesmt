// Grava o logo da instituição no banco (tabela arquivos), servido sem login em /marca/logo e /marca/simbolo.
// O logo não vai para o repositório. Uso: npm run enviar-marca -- <logo-completo.png> [simbolo.png]
// Para trocar, rode de novo: vale sempre o último enviado.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const knex = require('../src/database/db');
const { salvarArquivo } = require('../src/utils/arquivos');

async function enviar(arquivo, contexto) {
  const base64 = fs.readFileSync(arquivo).toString('base64');
  return salvarArquivo(knex, { usuario: { id: null } }, {
    base64, contexto, tipos: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 1024 * 1024, nome: path.basename(arquivo)
  });
}

(async () => {
  const [logo, simbolo] = process.argv.slice(2);
  if (!logo) {
    console.error('Uso: npm run enviar-marca -- <logo-completo.png> [simbolo.png]');
    process.exit(1);
  }
  try {
    await enviar(logo, 'marca_logo');
    console.log('Logo completo gravado: /marca/logo');
    if (simbolo) {
      await enviar(simbolo, 'marca_simbolo');
      console.log('Símbolo gravado: /marca/simbolo');
    }
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  } finally {
    await knex.destroy();
  }
})();
