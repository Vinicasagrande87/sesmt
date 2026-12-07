// Pasta de saída do Vercel: tudo é servido pela função api/index.js (rewrite), mas o Vercel exige a pasta não vazia.
// O robots.txt pede aos buscadores que não indexem o sistema.
const fs = require('fs');
const path = require('path');

const pasta = path.join(__dirname, '..', '.vercel-estatico');
fs.mkdirSync(pasta, { recursive: true });
fs.writeFileSync(path.join(pasta, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
