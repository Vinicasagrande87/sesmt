require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const routes = require('./routes');
const knex = require('./database/db');
const { tratarErros } = require('./utils/erros');
const crypto = require('crypto');
const { agendarSelagem, selarAuditoria } = require('./services/integridade');
const { verificarAvisos } = require('./services/avisos');

const app = express();

app.set('trust proxy', 1); // atrás do proxy HTTPS da nuvem: req.ip passa a ser o IP real

// O front (React) chama a API sempre com o prefixo /api: /api/funcionarios = /funcionarios.
// Assim as telas (/app/...) nunca se confundem com as rotas da API, e as rotas antigas continuam valendo.
app.use((req, res, next) => {
  if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) {
    const resto = req.url.slice(4);
    req.url = resto.startsWith('/') ? resto : `/${resto}`;
  }
  next();
});

// Cabeçalhos de segurança. As páginas de celular usam script na própria página e o leitor de QR do unpkg.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      mediaSrc: ["'self'", 'blob:'],
      workerSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null // em http://localhost não força https
    }
  },
  crossOriginEmbedderPolicy: false
}));

// CORS: as páginas do próprio sistema não precisam. Outro site (ex.: um front-end separado) só se
// estiver em CORS_ORIGINS (lista separada por vírgula).
const origensPermitidas = (process.env.CORS_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors({
  origin: (origem, ok) => ok(null, !!origem && origensPermitidas.includes(origem)),
  // Cabeçalhos que o front precisa ler: total da paginação, nome do arquivo baixado, hash do relatório e espera do limite de tentativas
  exposedHeaders: ['X-Total-Count', 'X-Pagina', 'X-Por-Pagina', 'Content-Disposition', 'X-Arquivo-SHA256', 'Retry-After']
}));
// Corpo maior só nas rotas que recebem arquivo (foto da entrega, termo de adesão); o resto fica pequeno
app.use(['/entregas', '/funcionarios/:id/termo', '/certificados', '/asos', '/pgrs', '/ordens-servico', '/ppcis', '/alvaras', '/equipamentos-incendio', '/ocorrencias', '/ocorrencia-vitimas', '/acoes', '/terceiros', '/cipa', '/laudos', '/nr13', '/inspecoes', '/brigadas', '/produtos-quimicos', '/campanhas', '/auth/foto'], express.json({ limit: '15mb' }));
app.use(express.json({ limit: '200kb' }));

// Arquivos estáticos (ex.: /leitor.html)
app.use(express.static(path.join(__dirname, '..', 'public')));

// Telas do sistema (React, pasta web/). Depois de "npm run web:build", ficam em /app.
// Qualquer endereço /app/... devolve o index.html, e o React escolhe a tela.
const pastaDoFront = path.join(__dirname, '..', 'web', 'dist');
if (fs.existsSync(path.join(pastaDoFront, 'index.html'))) {
  app.use('/app', express.static(pastaDoFront, { index: false }));
  // index.html nunca em cache: no Vercel todo arquivo tem a mesma data e o mesmo tamanho a cada versão,
  // então o ETag não muda e o navegador ficaria com a página antiga (os assets têm hash no nome e podem ficar em cache)
  app.get(['/app', '/app/{*tela}'], (req, res) => res.sendFile(path.join(pastaDoFront, 'index.html'), {
    etag: false, lastModified: false, headers: { 'Cache-Control': 'no-store' }
  }));
}

app.get('/', (req, res) => {
  res.send('servidor ativo👌');
});

// Saúde do serviço (usada pelo monitoramento da hospedagem): não exige login e não expõe detalhes
app.get('/status', async (req, res) => {
  try {
    await knex.raw('select 1');
    return res.json({ api: 'ok', banco: 'ok' });
  } catch (error) {
    return res.status(503).json({ api: 'ok', banco: 'indisponível' });
  }
});

// Logo da instituição (sem login, aparece na tela de entrada). Fica no banco, fora do repositório:
// gravado com "npm run enviar-marca -- logo.png simbolo.png". Sem logo gravado: 404 e o front mostra o escudo.
const CONTEXTO_MARCA = { logo: 'marca_logo', simbolo: 'marca_simbolo' };
app.get('/marca/:tipo', async (req, res, next) => {
  const contexto = CONTEXTO_MARCA[req.params.tipo];
  if (!contexto) return res.status(404).end();
  try {
    const arq = await knex('arquivos').where({ contexto }).orderBy('created_at', 'desc').first('tipo_mime', 'conteudo', 'sha256');
    if (!arq || !arq.conteudo) return res.status(404).end();
    res.set({ 'Content-Type': arq.tipo_mime, 'Cache-Control': 'public, max-age=86400', ETag: `"${arq.sha256}"` });
    if (req.headers['if-none-match'] === `"${arq.sha256}"`) return res.status(304).end();
    return res.send(arq.conteudo);
  } catch (erro) {
    return next(erro);
  }
});

// Tarefa diária na hospedagem sem servidor fixo (Vercel Cron): sela a auditoria pendente e manda os avisos da semana.
// Só com o segredo CRON_SECRET (o Vercel manda em Authorization: Bearer <segredo>).
app.get('/cron/diario', async (req, res, next) => {
  const segredo = process.env.CRON_SECRET;
  const recebido = Buffer.from(String(req.headers.authorization || ''));
  const esperado = Buffer.from(`Bearer ${segredo}`);
  if (!segredo || recebido.length !== esperado.length || !crypto.timingSafeEqual(recebido, esperado)) return res.status(401).json({ error: 'Não autorizado' });
  try {
    await selarAuditoria(knex);
    await verificarAvisos(knex);
    return res.json({ ok: true });
  } catch (erro) {
    return next(erro);
  }
});

// Terminada a requisição, sela na cadeia de hash o que ela gravou na auditoria
app.use((req, res, next) => {
  res.on('finish', () => { agendarSelagem(knex); });
  next();
});

app.use(routes);
app.use(tratarErros);

module.exports = app;
