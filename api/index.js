// Entrada no Vercel: a mesma aplicação Express, como função sem servidor fixo.
// As tarefas periódicas (selagem e avisos) rodam pelo Vercel Cron em /cron/diario.
module.exports = require('../src/app');
