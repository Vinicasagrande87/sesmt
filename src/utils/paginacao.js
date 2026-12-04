// Paginação opcional das listas, para o front.
// Sem ?pagina= a resposta continua igual (a lista inteira, com o limite antigo da rota, se houver).
// Com ?pagina=1&por_pagina=50 a resposta continua sendo uma lista, e o total vem no cabeçalho X-Total-Count.
const knex = require('../database/db');

const POR_PAGINA_PADRAO = 50;
const POR_PAGINA_MAX = 500;

function lerPagina(req) {
  if (req.query.pagina === undefined) return null;
  const pagina = Math.max(1, Math.trunc(Number(req.query.pagina)) || 1);
  const porPagina = Math.min(POR_PAGINA_MAX, Math.max(1, Math.trunc(Number(req.query.por_pagina)) || POR_PAGINA_PADRAO));
  return { pagina, porPagina };
}

// query: a consulta já filtrada e ordenada, sem .limit(). limiteAntigo: o limite da rota sem paginação.
async function paginar(query, req, res, { limiteAntigo } = {}) {
  const p = lerPagina(req);
  if (!p) return limiteAntigo ? query.limit(limiteAntigo) : query;

  const contagem = await knex.from(query.clone().clearOrder().as('t')).count('* as total').first();
  const total = Number(contagem.total);
  res.set({
    'X-Total-Count': String(total),
    'X-Pagina': String(p.pagina),
    'X-Por-Pagina': String(p.porPagina)
  });
  return query.limit(p.porPagina).offset((p.pagina - 1) * p.porPagina);
}

module.exports = { paginar, lerPagina, POR_PAGINA_PADRAO, POR_PAGINA_MAX };
