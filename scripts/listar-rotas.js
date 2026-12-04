// Gera docs/API.md com todas as rotas da API: método, caminho, quem pode usar e o comentário da seção.
// Lê as rotas do próprio Express (perfis de verdade) e os comentários do src/routes.js (os títulos das seções).
//   npm run api:rotas            -> grava docs/API.md
//   npm run api:rotas -- --checar -> só confere se docs/API.md está em dia (sai com erro se não estiver)
process.env.JWT_SECRET = process.env.JWT_SECRET || 'so-para-listar-rotas';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const ARQUIVO = path.join(RAIZ, 'docs', 'API.md');
const TODOS = ['admin', 'gestor', 'tecnico', 'saude', 'consulta'];

function rotasDoExpress() {
  const router = require('../src/routes');
  const lista = [];
  let autenticado = false;
  for (const camada of router.stack) {
    if (!camada.route) {
      if (camada.name === 'autenticar') autenticado = true;
      continue;
    }
    const perfis = camada.route.stack.map((c) => c.handle.perfis).find(Boolean);
    for (const metodo of Object.keys(camada.route.methods)) {
      lista.push({ metodo: metodo.toUpperCase(), caminho: camada.route.path, autenticado, perfis });
    }
  }
  return lista;
}

// Título da seção (o último comentário de linha inteira antes da rota) e o comentário no fim da linha
function comentariosDoArquivo() {
  const linhas = fs.readFileSync(path.join(RAIZ, 'src', 'routes.js'), 'utf8').split(/\r?\n/);
  const mapa = new Map();
  let secao = 'Geral';
  let anteriorEraComentario = false;
  for (const linha of linhas) {
    const titulo = /^\/\/\s?(.+)$/.exec(linha.trim());
    if (titulo) {
      if (!anteriorEraComentario) secao = titulo[1].replace(/[.:]$/, ''); // comentário de várias linhas: vale a primeira
      anteriorEraComentario = true;
      continue;
    }
    anteriorEraComentario = false;
    const rota = /^routes\.(get|post|put|patch|delete)\('([^']+)'.*?\);\s*(?:\/\/\s*(.+))?$/.exec(linha.trim());
    if (rota) mapa.set(`${rota[1].toUpperCase()} ${rota[2]}`, { secao, nota: rota[3] || '' });
  }
  return mapa;
}

function quemPode(rota) {
  if (!rota.autenticado) return 'público';
  if (!rota.perfis) return 'qualquer perfil logado';
  if (TODOS.every((p) => rota.perfis.includes(p))) return 'qualquer perfil logado';
  return rota.perfis.join(', ');
}

function gerar() {
  const comentarios = comentariosDoArquivo();
  const secoes = [];
  for (const rota of rotasDoExpress()) {
    const { secao, nota } = comentarios.get(`${rota.metodo} ${rota.caminho}`) || { secao: 'Geral', nota: '' };
    let grupo = secoes.find((s) => s.titulo === secao);
    if (!grupo) secoes.push(grupo = { titulo: secao, rotas: [] });
    grupo.rotas.push({ ...rota, nota });
  }
  const total = secoes.reduce((s, g) => s + g.rotas.length, 0);

  const partes = [
    '# API do SESMT: lista de rotas',
    '',
    '> Gerado por `npm run api:rotas` a partir de `src/routes.js`. Não edite à mão.',
    '',
    `São ${total} rotas. O front chama todas com o prefixo \`/api\` (ex.: \`GET /api/funcionarios\`); sem o prefixo elas também funcionam, para as páginas de celular antigas.`,
    '',
    '## Combinados para o front',
    '',
    '- **Login:** `POST /api/auth/login { email, senha }` devolve `{ token, usuario }`. As outras rotas exigem `Authorization: Bearer <token>`.',
    '- **Quem está logado:** `GET /api/auth/me` devolve o perfil e as filiais em que a pessoa atua. Administrador vê todas as filiais.',
    '- **Erros:** sempre em JSON, no formato `{ "error": "mensagem para mostrar ao usuário" }`, às vezes com campos extras.',
    '  - `400`: dado inválido;',
    '  - `401`: sem login ou sessão expirada (voltar à tela de login);',
    '  - `403`: perfil ou filial sem acesso;',
    '  - `404`: não encontrado;',
    '  - `409`: conflito com a regra (ex.: CA vencido, registro duplicado);',
    '  - `429`: muitas tentativas (o cabeçalho `Retry-After` traz os segundos de espera).',
    '- **Listas e paginação:** as listas devolvem um array.',
    '  - Nas listas grandes (funcionários, entregas, movimentações, auditoria, ocorrências, ações, permissões, DDS e relatórios emitidos), `?pagina=1&por_pagina=50` pagina o resultado, com máximo de 500 por página.',
    '  - O total vem no cabeçalho `X-Total-Count`.',
    '  - Sem `?pagina`, a resposta é a mesma de antes.',
    '- **Listas dos formulários:** `GET /api/opcoes` traz tipos, motivos, situações e os rótulos de cada um.',
    '- **Datas:** `AAAA-MM-DD`. Data e hora vêm em ISO 8601 (UTC).',
    '- **Arquivos enviados** (fotos, PDFs): vão no JSON como *data URL* em base64 (`data:application/pdf;base64,...`), até 15 MB.',
    '- **PDFs e planilhas baixados:** o nome do arquivo vem no cabeçalho `Content-Disposition`.',
    '- **Telas:** o React fica em `/app`; em desenvolvimento, o Vite repassa `/api` para a API.',
    '- **Quem pode:** `qualquer perfil logado` só enxerga as filiais da pessoa (o filtro é feito na API). Algumas rotas ainda conferem regras extras no controller, por exemplo o responsável pela ação.',
    ''
  ];
  for (const s of secoes) {
    partes.push(`## ${s.titulo}`, '', '| Método | Rota | Quem pode | Observação |', '|---|---|---|---|');
    for (const r of s.rotas) {
      partes.push(`| ${r.metodo} | \`/api${r.caminho}\` | ${quemPode(r)} | ${r.nota.replace(/\|/g, '\\|')} |`);
    }
    partes.push('');
  }
  return partes.join('\n');
}

const conteudo = gerar();
if (process.argv.includes('--checar')) {
  // O git no Windows pode trocar \n por \r\n: compara sem diferenciar
  const atual = fs.existsSync(ARQUIVO) ? fs.readFileSync(ARQUIVO, 'utf8').replace(/\r\n/g, '\n') : '';
  if (atual !== conteudo) {
    console.error('docs/API.md está desatualizado. Rode: npm run api:rotas');
    process.exit(1);
  }
  console.log('docs/API.md em dia.');
} else {
  fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
  fs.writeFileSync(ARQUIVO, conteudo);
  console.log(`docs/API.md gravado (${conteudo.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Método')).length} rotas).`);
}
process.exit(0);
